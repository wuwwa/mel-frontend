// Dev preview harness for the procedural ocean (docs/VOICES-PROCEDURAL-OCEAN.md).
// Renders ONE deterministic frame of lib/ocean-shader.ts to a static file:// page and captures it
// over the Chrome DevTools Protocol (Node 25 has global WebSocket+fetch). CDP is used instead of
// chrome's `--screenshot` flag, which hangs in this sandbox. No dev server, no network, single
// synchronous WebGL draw (preserveDrawingBuffer) → reliable. The page composites the canvas under
// the SAME grade/scrim/vignette overlays + a dark orb placeholder + a caption, so the capture is
// the real graded look the orb floats over — a tight edit→capture→adjust loop for tuning.
//
// Usage:  node scripts/ocean-preview.mjs [t] [name] [w] [h]
import { readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { tmpdir } from "node:os";

// Where the captured preview frame is written. Override with OCEAN_SCRATCH.
const SCRATCH = process.env.OCEAN_SCRATCH || tmpdir();
const CHROME = process.env.OCEAN_CHROME
  || "C:/Users/wilso/AppData/Local/ms-playwright/chromium-1223/chrome-win64/chrome.exe";

const t = process.argv[2] ?? "9";
const name = process.argv[3] ?? `ocean-t${t}`;
const W = +(process.argv[4] ?? 1440);
const H = +(process.argv[5] ?? 900);

const shaderSrc = readFileSync(fileURLToPath(new URL("../lib/ocean-shader.ts", import.meta.url)), "utf8");
const grab = (k) => {
  // ^-anchored + multiline so a mention of the marker inside a comment can't match.
  const m = shaderSrc.match(new RegExp("^export const " + k + " = `([\\s\\S]*?)`;", "m"));
  if (!m) throw new Error("could not extract " + k + " from lib/ocean-shader.ts");
  return m[1];
};
const FRAG = process.env.OCEAN_TESTFRAG === "1"
  ? `#version 300 es
precision highp float; out vec4 outColor; uniform vec2 u_res;
void main(){ vec2 uv = gl_FragCoord.xy / u_res; outColor = vec4(uv.x, uv.y, 0.5, 1.0); }`
  : process.env.OCEAN_TESTFRAG === "2"
  ? `#version 300 es
precision highp float; out vec4 outColor; uniform vec2 u_res;
vec3 permute(vec3 x){ return mod(((x * 34.0) + 1.0) * x, 289.0); }
float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy)); vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m; vec3 x = 2.0 * fract(p * C.www) - 1.0; vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5); vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g; g.x = a0.x * x0.x + h.x * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
void main(){ vec2 uv = gl_FragCoord.xy / u_res; float n = snoise(uv * 6.0) * 0.5 + 0.5; outColor = vec4(n, n*0.8, n*0.6, 1.0); }`
  : grab("OCEAN_FRAG");
// swiftshader (headless software GL) won't rasterize an attribute-LESS gl_VertexID draw, so the
// harness uses a buffer-backed fullscreen triangle. Production uses OCEAN_VERT (gl_VertexID, like
// the orb) on real GPUs. Only the vertex path differs; the FRAGMENT shader being tuned is the real one.
const VERT = "#version 300 es\nin vec2 a_pos;\nvoid main(){ gl_Position = vec4(a_pos, 0.0, 1.0); }";

const RAW = process.env.OCEAN_RAW === "1"; // bare shader, no overlays/orb (diagnostic)
const overlays = RAW ? "" : `
  <div class="grade"></div><div class="scrim"></div><div class="vig"></div>
  <div class="well"></div><div class="halo"></div><div class="orb"></div>
  <div class="cap">I was just thinking about you, actually.</div>`;
const html = `<!doctype html><html><head><meta charset="utf8"><style>
  html,body{margin:0;background:#0f0d0d;overflow:hidden}
  .stage{position:fixed;inset:0;overflow:hidden}
  #c{position:absolute;inset:0;width:100%;height:100%;${RAW ? "" : "filter:saturate(.95) blur(0.4px)"}}
  .grade{position:absolute;inset:0;mix-blend-mode:multiply;background:linear-gradient(180deg,rgba(18,52,68,.45) 0%,rgba(12,28,38,.28) 45%,rgba(15,13,13,.62) 100%)}
  .scrim{position:absolute;inset:0;background:radial-gradient(125% 80% at 50% 26%,rgba(15,13,13,0) 0%,rgba(15,13,13,.20) 48%,rgba(15,13,13,.58) 78%,rgba(15,13,13,.88) 100%),linear-gradient(to bottom,rgba(15,13,13,.92) 0%,rgba(15,13,13,.34) 18%,rgba(15,13,13,.22) 46%,rgba(15,13,13,.55) 74%,rgba(15,13,13,.98) 100%)}
  .vig{position:absolute;inset:0;box-shadow:inset 0 0 200px 60px rgba(15,13,13,.85),inset 0 0 70px 0 rgba(15,13,13,.40);background:radial-gradient(135% 95% at 50% 30%,transparent 34%,rgba(15,13,13,.55) 100%)}
  .well{position:absolute;left:50%;top:266px;transform:translate(-50%,-50%);width:580px;height:580px;border-radius:50%;background:radial-gradient(circle,#0f0d0d 30%,rgba(15,13,13,.86) 46%,rgba(15,13,13,0) 72%)}
  .halo{position:absolute;left:50%;top:266px;transform:translate(-50%,-50%);width:440px;height:440px;border-radius:50%;background:radial-gradient(circle,rgba(255,241,222,.16) 0%,rgba(255,241,222,.05) 40%,rgba(255,255,255,0) 66%);filter:blur(26px)}
  .orb{position:absolute;left:50%;top:266px;transform:translate(-50%,-50%);width:340px;height:340px;border-radius:50%;background:radial-gradient(circle,#241b16 55%,#0f0d0d 100%)}
  .cap{position:absolute;left:0;right:0;top:520px;text-align:center;color:rgba(255,255,255,.85);font:300 26px Georgia,serif;text-shadow:0 1px 28px rgba(0,0,0,.55)}
  .whales{position:absolute;inset:0;overflow:hidden}
  .whale{position:absolute;top:24%;left:6%;width:42%;opacity:${process.env.OCEAN_WHALE_OP ?? "0.4"};filter:blur(${process.env.OCEAN_WHALE_BLUR ?? "12"}px)}
  .whale.far{top:54%;left:52%;width:26%;opacity:${(+(process.env.OCEAN_WHALE_OP ?? "0.4") * 0.6).toFixed(3)};filter:blur(${(+(process.env.OCEAN_WHALE_BLUR ?? "12") + 6)}px)}
</style></head><body>
<div class="stage">
  <canvas id="c"></canvas>${RAW ? "" : `
  <div class="whales">
    <svg class="whale" viewBox="0 0 220 110" preserveAspectRatio="xMidYMid meet"><g fill="#061015"><ellipse cx="118" cy="56" rx="84" ry="27"/><path d="M50,56 C28,38 12,32 2,26 C11,43 11,51 2,70 C12,58 30,55 50,56 Z"/><path d="M150,80 C150,92 158,101 168,107 C162,89 160,82 148,76 Z"/></g></svg>
    <svg class="whale far" viewBox="0 0 220 110" preserveAspectRatio="xMidYMid meet"><g fill="#061015"><ellipse cx="118" cy="56" rx="84" ry="27"/><path d="M50,56 C28,38 12,32 2,26 C11,43 11,51 2,70 C12,58 30,55 50,56 Z"/><path d="M150,80 C150,92 158,101 168,107 C162,89 160,82 148,76 Z"/></g></svg>
  </div>`}${overlays}
</div>
<script>
const VERT=${JSON.stringify(VERT)}, FRAG=${JSON.stringify(FRAG)};
const T=${t}, W=${W}, H=${H};
const c=document.getElementById('c');
c.width=Math.round(W*1.0); c.height=Math.round(H*1.0);
const gl=c.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
if(!gl){document.title='NO_WEBGL2';} else {
  let diag='';
  const sh=(ty,s,nm)=>{const o=gl.createShader(ty);gl.shaderSource(o,s);gl.compileShader(o);
    if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)){diag+=nm+'_COMPILE['+gl.getShaderInfoLog(o).trim()+'] ';}return o;};
  const p=gl.createProgram();
  gl.attachShader(p,sh(gl.VERTEX_SHADER,VERT,'VS'));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,FRAG,'FS'));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)){diag+='LINK['+gl.getProgramInfoLog(p).trim()+'] ';}
  if(diag){document.title='['+gl.getParameter(gl.VERSION)+' / '+gl.getParameter(gl.SHADING_LANGUAGE_VERSION)+'] '+diag;}
  gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const buf=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1, 3,-1, -1,3]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(p,'a_pos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  gl.uniform2f(gl.getUniformLocation(p,'u_res'),c.width,c.height);
  gl.uniform1f(gl.getUniformLocation(p,'u_time'),T);
  gl.uniform1f(gl.getUniformLocation(p,'u_aspect'),c.width/c.height);
  gl.uniform1f(gl.getUniformLocation(p,'u_fade'),1.0);
  gl.viewport(0,0,c.width,c.height);
  gl.clearColor(0.0,0.0,0.0,1.0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(!document.title.startsWith('SHADER')&&!document.title.startsWith('LINK')) document.title='OCEAN_OK';
}
</script></body></html>`;

const htmlPath = `${SCRATCH}/ocean-preview.html`;
const pngPath = `${SCRATCH}/${name}.png`;
writeFileSync(htmlPath, html);

const PORT = 9000 + (process.pid % 1500);
const proc = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-setuid-sandbox", "--hide-scrollbars",
  "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  `--window-size=${W},${H}`, `--remote-debugging-port=${PORT}`, "--remote-allow-origins=*",
  `--user-data-dir=${SCRATCH}/ocean-cprofile`, "about:blank",
], { stdio: "ignore" });
const hardKill = setTimeout(() => { try { proc.kill("SIGKILL"); } catch {} }, 28000);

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
  let id = 0; const pend = new Map(); const loadWaiters = []; let loaded = false;
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Page.loadEventFired") { loaded = true; loadWaiters.splice(0).forEach((w) => w()); }
  };
  const cmd = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await cmd("Page.enable");
  await cmd("Runtime.enable");
  await cmd("Page.navigate", { url: `file:///${htmlPath}` });
  await new Promise((r) => { if (loaded) return r(); loadWaiters.push(r); setTimeout(r, 8000); });
  await sleep(1600); // let the synchronous WebGL draw (bigger buffer in software GL) + overlays composite

  const titleRes = await cmd("Runtime.evaluate", { expression: "document.title", returnByValue: true });
  console.log("page title:", titleRes?.result?.result?.value);

  const shot = await cmd("Page.captureScreenshot", { format: "png" });
  const data = shot?.result?.data;
  if (!data) throw new Error("no screenshot data: " + JSON.stringify(shot).slice(0, 240));
  writeFileSync(pngPath, Buffer.from(data, "base64"));
  console.log("PNG:", pngPath);
  ws.close();
}

main().catch((e) => console.error("ERR", e.message)).finally(() => { clearTimeout(hardKill); try { proc.kill("SIGKILL"); } catch {} });
