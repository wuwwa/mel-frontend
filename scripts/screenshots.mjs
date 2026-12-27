#!/usr/bin/env node
/**
 * screenshots.mjs — render the static export (./out) in headless Chrome and
 * save a screenshot grid: every route × every width. Zero npm dependencies —
 * drives the browser over the raw DevTools protocol using Node's built-in
 * WebSocket client (Node >= 21).
 *
 *   node scripts/screenshots.mjs                          # default grid → ./shots
 *   node scripts/screenshots.mjs --routes /,/careers --widths 375,1440
 *   node scripts/screenshots.mjs --exe "C:\Program Files\Google\Chrome\Application\chrome.exe"
 *   node scripts/screenshots.mjs --tile 1600              # viewport-stepped tiles instead of one tall PNG
 *   node scripts/screenshots.mjs --stub-remote            # offline: grey-stub remote images, drop remote fonts/media
 *
 * Options:
 *   --routes a,b,c   routes to capture           (default: representative set below)
 *   --widths n,n     viewport widths             (default: 375,810,1440,1920)
 *   --out dir        output directory            (default: ./shots)
 *   --exe path       chrome/chromium binary      (default: $SHOTS_BROWSER, then common locations)
 *   --tile px        emit viewport tiles of this height instead of one full-page PNG
 *   --settle ms      extra wait after load       (default: 900; raise if media looks unloaded)
 *   --stub-remote    intercept requests to other hosts: images → grey placeholder,
 *                    fonts/media → aborted. Keeps layout testable without the network.
 *
 * The browser profile goes in a temp folder that is deleted on exit. It must never
 * land in the output folder: a profile holds cookies and login data.
 *
 * The static server maps clean URLs the same way most hosts serve `next export`
 * output: /x → out/x.html (or x/index.html), unknown → 404.html.
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, extname } from "node:path";

const ARGS = process.argv.slice(2);
const flag = (n) => ARGS.includes(`--${n}`);
const opt = (n, d) => { const i = ARGS.indexOf(`--${n}`); return i >= 0 && ARGS[i + 1] ? ARGS[i + 1] : d; };

const OUT_DIR = resolve(opt("out", "shots"));
const EXPORT_DIR = resolve("out");
const WIDTHS = opt("widths", "375,810,1440,1920").split(",").map(Number);
const ROUTES = opt("routes", "/,/how-it-works,/studio,/request").split(",");
const SETTLE = Number(opt("settle", "900"));
const TILE = Number(opt("tile", "0"));
const STUB = flag("stub-remote");
const HEIGHT_BY_WIDTH = { 375: 812, 810: 1080, 1440: 900, 1920: 1080 };

// ---------------------------------------------------------------- browser
function findBrowser() {
  const cli = opt("exe", process.env.SHOTS_BROWSER);
  if (cli) return cli;
  const home = process.env.HOME || process.env.USERPROFILE || "";
  const candidates = [
    // playwright cache (any platform)
    ...globCache(join(home, ".cache", "ms-playwright")),
    // linux
    "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/tmp/chromium",
    // windows
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // macos
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const c of candidates) if (c && existsSync(c)) return c;
  throw new Error("No Chrome/Chromium found — pass --exe <path> or set SHOTS_BROWSER");
}
function globCache(dir) {
  try {
    return readdirSync(dir)
      .filter((d) => d.startsWith("chromium"))
      .map((d) => ["chrome-linux/headless_shell", "chrome-linux/chrome", "chrome-win/chrome.exe", "chrome-mac/Chromium.app/Contents/MacOS/Chromium"]
        .map((p) => join(dir, d, p)).find(existsSync))
      .filter(Boolean);
  } catch { return []; }
}

// ---------------------------------------------------------------- static server
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".txt": "text/plain", ".xml": "application/xml", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".mp4": "video/mp4" };
function serveExport() {
  const srv = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const tries = p.endsWith("/")
      ? [p + "index.html"]
      : [p, `${p}.html`, `${p}/index.html`];
    for (const t of tries) {
      const f = join(EXPORT_DIR, t);
      if (f.startsWith(EXPORT_DIR) && existsSync(f) && !f.endsWith("/")) {
        try {
          const body = readFileSync(f);
          res.writeHead(200, { "content-type": MIME[extname(f)] || "application/octet-stream" });
          return res.end(body);
        } catch { /* directory hit etc. — fall through */ }
      }
    }
    const nf = join(EXPORT_DIR, "404.html");
    res.writeHead(404, { "content-type": "text/html" });
    res.end(existsSync(nf) ? readFileSync(nf) : "not found");
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok(srv)));
}

// ---------------------------------------------------------------- minimal CDP client
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.listeners = new Map();
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { const { ok, err } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? err(new Error(m.error.message)) : ok(m.result); }
      else if (m.method) (this.listeners.get(m.method) || []).forEach((f) => f(m.params, m.sessionId));
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((ok, err) => { this.pending.set(id, { ok, err }); this.ws.send(JSON.stringify({ id, method, params, sessionId })); });
  }
  on(method, fn) { const a = this.listeners.get(method) || []; a.push(fn); this.listeners.set(method, a); }
  once(method, pred = () => true) { return new Promise((ok) => { const fn = (p, s) => { if (pred(p, s)) ok(p); }; this.on(method, fn); }); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1×1 dark-grey PNG (stub for hotlinked images when offline)
const GREY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkOHfmPwAFJgJueSUNaAAAAABJRU5ErkJggg==";

const PROFILE_DIR = mkdtempSync(join(tmpdir(), "mel-shots-"));
async function launch(exe) {
  const args = ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--disable-extensions", "--mute-audio", "--remote-debugging-port=0", "--user-data-dir=" + PROFILE_DIR];
  const proc = spawn(exe, args, { stdio: ["ignore", "pipe", "pipe"] });
  const wsUrl = await new Promise((ok, err) => {
    let buf = "";
    proc.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); });
    proc.on("exit", () => err(new Error("browser exited during startup:\n" + buf.slice(-800))));
    setTimeout(() => err(new Error("browser startup timeout:\n" + buf.slice(-800))), 20000);
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, err) => { ws.onopen = ok; ws.onerror = err; });
  return { proc, cdp: new CDP(ws) };
}

async function main() {
  if (!existsSync(join(EXPORT_DIR, "index.html"))) throw new Error("out/index.html missing — run `npx next build` first");
  mkdirSync(OUT_DIR, { recursive: true });
  const exe = findBrowser();
  const srv = await serveExport();
  const base = `http://127.0.0.1:${srv.address().port}`;
  console.log(`serving out/ at ${base}\nbrowser: ${exe}\n`);
  const { proc, cdp } = await launch(exe);

  try {
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => cdp.send(m, p, sessionId);
    await s("Page.enable");
    await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    if (STUB) {
      await s("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
      cdp.on("Fetch.requestPaused", (p, sess) => {
        const u = p.request.url;
        const external = !u.startsWith(base) && !u.startsWith("data:");
        if (!external) return cdp.send("Fetch.continueRequest", { requestId: p.requestId }, sess);
        if (p.resourceType === "Image")
          return cdp.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: "image/png" }], body: GREY_PNG }, sess);
        return cdp.send("Fetch.failRequest", { requestId: p.requestId, errorReason: "BlockedByClient" }, sess);
      });
    }

    for (const width of WIDTHS) {
      const height = HEIGHT_BY_WIDTH[width] || 1000;
      for (const route of ROUTES) {
        const slug = route === "/" ? "home" : route.replace(/^\//, "").replace(/\//g, "-");
        await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 810 });
        const nav = s("Page.navigate", { url: base + route });
        await cdp.once("Page.loadEventFired");
        await nav;
        await sleep(SETTLE);
        if (TILE > 0) {
          const { result } = await s("Runtime.evaluate", { expression: "document.documentElement.scrollHeight", returnByValue: true });
          const total = result.value;
          for (let y = 0, i = 0; y < total; y += TILE, i++) {
            await s("Runtime.evaluate", { expression: `window.scrollTo(0, ${y})` });
            await sleep(120);
            const shot = await s("Page.captureScreenshot", { format: "png" });
            writeFileSync(join(OUT_DIR, `${slug}@${width}.${String(i).padStart(2, "0")}.png`), Buffer.from(shot.data, "base64"));
          }
          console.log(`✓ ${slug}@${width} (${Math.ceil(total / TILE)} tiles, ${total}px)`);
        } else {
          const shot = await s("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
          writeFileSync(join(OUT_DIR, `${slug}@${width}.png`), Buffer.from(shot.data, "base64"));
          console.log(`✓ ${slug}@${width}`);
        }
      }
    }
  } finally {
    proc.kill();
    srv.close();
    // the browser holds the profile open for a moment after kill
    await sleep(500);
    try { rmSync(PROFILE_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp dir; the OS cleans it */ }
  }
  console.log(`\ndone → ${OUT_DIR}`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
