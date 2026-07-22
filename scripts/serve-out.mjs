// Minimal static server for the exported ./out (robust — no HMR/compile to crash, unlike next dev).
// Serves clean URLs (/how-it-works -> out/how-it-works.html). Usage: node scripts/serve-out.mjs [port]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../out/", import.meta.url));
const PORT = +(process.argv[2] ?? 3333);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".woff2": "font/woff2", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml",
};
const ext = (p) => { const i = p.lastIndexOf("."); return i < 0 ? "" : p.slice(i).toLowerCase(); };

async function resolve(pathname) {
  let p = decodeURIComponent(pathname.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const candidates = ext(p) ? [p] : [p + ".html", p + "/index.html", p];
  for (const c of candidates) {
    const abs = OUT + c.replace(/^\/+/, "");
    try { if ((await stat(abs)).isFile()) return abs; } catch { /* next */ }
  }
  return null;
}

createServer(async (req, res) => {
  let abs = await resolve(req.url || "/");
  if (!abs) { abs = await resolve("/404.html"); res.statusCode = abs ? 404 : 404; }
  if (!abs) { res.statusCode = 404; res.end("Not found"); return; }
  try {
    const body = await readFile(abs);
    res.setHeader("Content-Type", TYPES[ext(abs)] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(body);
  } catch { res.statusCode = 500; res.end("Error"); }
}).listen(PORT, () => console.log(`serving ./out at http://localhost:${PORT}`));
