// Tuning harness for the procedural foil band (lib/foil-shader.ts, the closing
// band on the homepage). Renders deterministic frames of the shader to static
// file:// pages and captures them over the Chrome DevTools Protocol, the same
// plumbing as scripts/ocean-preview.mjs (CDP instead of chrome's --screenshot
// flag, which hangs in the sandbox; buffer-backed triangle because swiftshader
// will not rasterize an attribute-less gl_VertexID draw).
//
// Each frame is composited under the REAL CtaSection veil on paper-white, at the
// real 320px band height, so the capture is what a visitor actually sees — not
// the raw shader, which is far louder than the veiled result. The frames are
// then stacked into one strip with ffmpeg, so a single image shows the range.
//
//   node scripts/foil-preview.mjs                     # 4 frames, veiled, → scratchpad
//   node scripts/foil-preview.mjs --raw               # no veil (see the shader itself)
//   node scripts/foil-preview.mjs --times 0,12,40     # pick the time samples
//   node scripts/foil-preview.mjs --w 1440 --h 320    # band size
//   node scripts/foil-preview.mjs --name try-b        # output filename stem
//   node scripts/foil-preview.mjs --scale 1           # full-res (slow: see below)
//   node scripts/foil-preview.mjs --ref a.png,b.png   # veil the given images instead
//
// --ref is the comparison arm: it puts still frames through the SAME veil and the
// same capture path, so the shader can be judged against the clip it replaces
// rather than against a memory of it. Crop the frames the way object-cover does
// before passing them in, e.g. for a 1080x1080 source in a 1440x320 band:
//   ffmpeg -ss 7 -i footer-ambient.mp4 -frames:v 1 -vf "crop=1080:240:0:420,scale=1440:320" ref.png
//
// --scale is the canvas backing store as a fraction of the CSS band. It defaults
// to 0.5 because this runs on swiftshader (software GL) and the shader costs ~17
// simplex evaluations per pixel: one full-res 1440x320 band is ~8M of them, and
// four of those outrun the capture. Half-res is plenty for judging colour, scale
// and composition, and the browser upscales it into the same band box.
//
// ONE BAND PER PAGE, one navigation each. Four live WebGL2 contexts on one
// software-GL page makes Page.captureScreenshot never return.
//
// FOIL_SCRATCH / FOIL_CHROME override the output dir and the browser binary.
import { readFileSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const ARGS = process.argv.slice(2);
const flag = (n) => ARGS.includes(`--${n}`);
const opt = (n, d) => { const i = ARGS.indexOf(`--${n}`); return i >= 0 && ARGS[i + 1] ? ARGS[i + 1] : d; };

const SCRATCH = process.env.FOIL_SCRATCH || "shots";
const CHROME = process.env.FOIL_CHROME || "chrome";

const RAW = flag("raw");
const REFS = opt("ref", "") ? opt("ref", "").split(",") : [];
const TIMES = REFS.length ? REFS.map((_, i) => i) : opt("times", "0,11,23,37").split(",").map(Number);
const W = +opt("w", 1440);
const H = +opt("h", 320);
const NAME = opt("name", REFS.length ? "foil-ref" : RAW ? "foil-raw" : "foil-veiled");
const SCALE = +opt("scale", 0.5);
const SETTLE = +opt("settle", 3500);

const shaderSrc = readFileSync(fileURLToPath(new URL("../lib/foil-shader.ts", import.meta.url)), "utf8");
const grab = (k) => {
  // ^-anchored + multiline so a mention of the marker inside a comment can't match.
  const m = shaderSrc.match(new RegExp("^export const " + k + " = `([\\s\\S]*?)`;", "m"));
  if (!m) throw new Error("could not extract " + k + " from lib/foil-shader.ts");
  return m[1];
};
const FRAG = grab("FOIL_FRAG");
// Production uses FOIL_VERT (gl_VertexID). Only the vertex path differs here; the
// FRAGMENT shader being tuned is the real one.
const VERT = "#version 300 es\nin vec2 a_pos;\nvoid main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }";

// The real veil from components/home/CtaSection.tsx. Both ends solid white, so the
// band has no visible edge: it surfaces out of the paper and sinks back into it.
const VEIL = "linear-gradient(to bottom, #fff 0%, rgba(255,255,255,0.72) 45%, #fff 100%)";

const pageFor = (t, i) => `<!doctype html><html><head><meta charset="utf8"><style>
  html,body{margin:0;background:#fff;overflow:hidden;width:${W}px;height:${H}px}
  .band{position:relative;width:${W}px;height:${H}px;overflow:hidden}
  canvas,img.ref{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:cover}
  .veil{position:absolute;inset:0;background:${VEIL}}
  .tag{position:absolute;left:10px;top:8px;font:11px ui-monospace,monospace;color:#b0b0b0}
</style></head><body>
<div class="band">
  ${REFS.length ? `<img class="ref" src="file:///${REFS[i]}">` : '<canvas id="c"></canvas>'}
  ${RAW ? "" : '<div class="veil"></div>'}
  <div class="tag">${REFS.length ? "clip: " + REFS[i].split("/").pop() : `t = ${t}s${RAW ? " (raw)" : ""}`}</div>
</div>
<script>
if (${REFS.length ? "true" : "false"}) { document.title = 'FOIL_OK'; } else {
const VERT=${JSON.stringify(VERT)}, FRAG=${JSON.stringify(FRAG)};
let diag='';
const c=document.getElementById('c');
c.width=Math.max(1,Math.round(${W}*${SCALE})); c.height=Math.max(1,Math.round(${H}*${SCALE}));
const gl=c.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true});
if(!gl){diag+='NO_WEBGL2 ';} else {
  const sh=(ty,s,nm)=>{const o=gl.createShader(ty);gl.shaderSource(o,s);gl.compileShader(o);
    if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)){diag+=nm+'_COMPILE['+gl.getShaderInfoLog(o).trim()+'] ';}return o;};
  const p=gl.createProgram();
  gl.attachShader(p,sh(gl.VERTEX_SHADER,VERT,'VS'));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FRAG,'FS'));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){diag+='LINK['+gl.getProgramInfoLog(p).trim()+'] ';}
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const buf=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 3,-1, -1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(p,'a_pos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.uniform2f(gl.getUniformLocation(p,'u_res'),c.width,c.height);
  gl.uniform1f(gl.getUniformLocation(p,'u_time'),${t});
  gl.uniform1f(gl.getUniformLocation(p,'u_aspect'),c.width/c.height);
  gl.viewport(0,0,c.width,c.height);
  gl.drawArrays(gl.TRIANGLES,0,3);
}
document.title = diag ? diag : 'FOIL_OK';
}
</script></body></html>`;

const PORT = 9000 + (process.pid % 1500);
const proc = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars",
  "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  `--window-size=${W},${H}`, `--remote-debugging-port=${PORT}`, "--remote-allow-origins=*",
  `--user-data-dir=${SCRATCH}/foil-cprofile`, "about:blank",
], { stdio: "ignore" });
const hardKill = setTimeout(() => { try { proc.kill("SIGKILL"); } catch {} }, 240000);

async function main() {
  let ver = null;
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); if (r.ok) { ver = await r.json(); break; } } catch {}
    await sleep(250);
  }
  if (!ver) throw new Error("devtools endpoint never came up");

  let pageWs = null;
  for (let i = 0; i < 20; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      const page = list.find((x) => x.type === "page");
      if (page?.webSocketDebuggerUrl) { pageWs = page.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(200);
  }
  if (!pageWs) throw new Error("no page target");

  const ws = new WebSocket(pageWs);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("ws error")); });
  let id = 0; const pend = new Map(); let loadWaiters = []; let loaded = false;
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Page.loadEventFired") { loaded = true; loadWaiters.splice(0).forEach((w) => w()); }
  };
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await cmd("Page.enable");
  await cmd("Runtime.enable");
  await cmd("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });

  const parts = [];
  for (let i = 0; i < TIMES.length; i++) {
    const t = TIMES[i];
    const htmlPath = `${SCRATCH}/foil-preview-${i}.html`;
    writeFileSync(htmlPath, pageFor(t, i));
    loaded = false; loadWaiters = [];
    await cmd("Page.navigate", { url: `file:///${htmlPath}` });
    await new Promise((r) => { if (loaded) return r(); loadWaiters.push(r); setTimeout(r, 12000); });
    await sleep(SETTLE); // the WebGL draw is synchronous and slow in software GL

    const titleRes = await cmd("Runtime.evaluate", { expression: "document.title", returnByValue: true });
    const title = titleRes?.result?.result?.value;
    if (title !== "FOIL_OK") console.log(`  t=${t} title:`, title);

    const shot = await cmd("Page.captureScreenshot", { format: "png" });
    const data = shot?.result?.data;
    if (!data) throw new Error(`no screenshot data at t=${t}`);
    const part = `${SCRATCH}/${NAME}-${i}.png`;
    writeFileSync(part, Buffer.from(data, "base64"));
    parts.push(part);
    console.log(`  t=${t} captured`);
  }
  ws.close();

  if (parts.length === 1) { console.log("PNG:", parts[0]); return; }
  const out = `${SCRATCH}/${NAME}.png`;
  const inputs = parts.flatMap((p) => ["-i", p]);
  const chain = parts.map((_, i) => `[${i}]`).join("") + `vstack=inputs=${parts.length}`;
  const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", chain, out], { encoding: "utf8" });
  if (r.status !== 0) { console.log("stack failed, frames are at:", parts.join(" ")); return; }
  console.log("PNG:", out);
}

main().catch((e) => console.error("ERR", e.message)).finally(() => { clearTimeout(hardKill); try { proc.kill("SIGKILL"); } catch {} });
