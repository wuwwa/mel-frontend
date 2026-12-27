/**
 * mel-form-api — the one piece of runtime the Mel site has.
 *
 * WHY THIS EXISTS. The site is `output: "export"` served by nginx, so until now there was no
 * server anywhere and `lib/contact.ts` POSTed to a third-party form endpoint. Storing
 * submissions in MongoDB cannot work that way: a browser cannot speak MongoDB's wire
 * protocol, and a database credential shipped to the browser is public by construction —
 * anything inlined as NEXT_PUBLIC_* is readable in the JS bundle by anyone who opens
 * devtools. So the write happens here, server-side, and the connection string never leaves
 * the machine.
 *
 * It listens on loopback only; nginx proxies POST /api/contact to it (see nginx.conf) and is
 * the only thing that can reach it.
 *
 * FAILS HONESTLY, like the client does. With no MONGODB_URI the endpoint answers 503 and the
 * form shows its error branch with the direct-email fallback. Nothing pretends to succeed —
 * an unconfigured deploy must not swallow a real request.
 */
import { createServer } from "node:http";
// The mongodb driver is imported LAZILY, inside collection(). Importing it at module scope
// cost ~5s of startup, and this app runs with auto_stop_machines + min_machines_running=0,
// so every visit after an idle period is a cold start: nginx bound in milliseconds and
// proxied to a socket nothing was listening on yet, and the first /api/ request of each
// cold start returned a raw nginx 502. Now the server binds immediately and pays the
// driver's load cost on the first submission instead. (nginx also serves a JSON 503 if it
// ever races again — see the /api/ block in nginx.conf.)

const PORT = Number(process.env.FORM_API_PORT || 3001);
const URI = process.env.MONGODB_URI || "";
const DB_NAME = process.env.MONGODB_DB || "mel";
const COLLECTION = process.env.MONGODB_COLLECTION || "submissions";

const MAX_BODY = 16 * 1024;                 // a contact form is never larger than this
const LIMITS = { email: 320, name: 200, message: 5000, source: 500 };

/** One client for the process; the driver pools internally. Connected lazily so a deploy
 *  without a URI still boots and serves 503 rather than crash-looping the machine. */
let client = null;
let connecting = null;
async function collection() {
  if (!URI) return null;
  if (!client) {
    if (!connecting) {
      connecting = (async () => {
        const { MongoClient } = await import("mongodb");
        const c = new MongoClient(URI, {
          serverSelectionTimeoutMS: 8000,
          connectTimeoutMS: 8000,
          retryWrites: true,
          appName: "mel-site",
        });
        await c.connect();
        return c;
      })().catch((e) => { connecting = null; throw e; });
    }
    client = await connecting;
  }
  return client.db(DB_NAME).collection(COLLECTION);
}

const send = (res, code, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(body);
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let n = 0;
    const chunks = [];
    req.on("data", (c) => {
      n += c.length;
      if (n > MAX_BODY) { reject(new Error("body too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
// Deliberately permissive: this is a shape check so obvious junk does not reach the
// database, not an attempt to decide which addresses exist. The client validates too.
const looksLikeEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

/** Crude fixed-window limiter, per IP. In-memory on purpose — one small machine, and the
 *  point is to blunt a script, not to be a rate-limiting service. */
const WINDOW_MS = 60_000, MAX_PER_WINDOW = 5;
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now - rec.start > WINDOW_MS) { hits.set(ip, { start: now, n: 1 }); return false; }
  rec.n += 1;
  if (hits.size > 5000) hits.clear();     // unbounded map = a slow memory leak
  return rec.n > MAX_PER_WINDOW;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");

  if (url.pathname === "/api/health") {
    return send(res, 200, { ok: true, configured: !!URI });
  }
  if (url.pathname !== "/api/contact") return send(res, 404, { ok: false, error: "not found" });
  if (req.method !== "POST") return send(res, 405, { ok: false, error: "method not allowed" });

  // Fly-Client-IP FIRST. Behind fly's proxy, nginx's $remote_addr — and therefore the
  // X-Real-IP it sets — is the PROXY's address, not the visitor's. Keying the limiter on it
  // put every visitor on earth in one bucket (so five submissions a minute site-wide, from
  // anyone, locked everyone out) and wrote a useless address into every stored document.
  // fly's proxy sets Fly-Client-IP itself and overwrites any client-supplied copy, and the
  // app is only reachable through that proxy, so it is trustworthy here.
  // X-Real-IP stays as the fallback for a direct/local run where nginx sets it from a real
  // peer. X-Forwarded-For is deliberately NOT consulted: it is client-appendable.
  const ip = String(req.headers["fly-client-ip"] || req.headers["x-real-ip"] || req.socket.remoteAddress || "")
    .split(",")[0].trim();
  if (rateLimited(ip)) return send(res, 429, { ok: false, error: "too many submissions, try again shortly" });

  let doc;
  try {
    doc = JSON.parse(await readBody(req));
  } catch {
    return send(res, 400, { ok: false, error: "malformed request" });
  }
  if (!doc || typeof doc !== "object") return send(res, 400, { ok: false, error: "malformed request" });

  // The honeypot. The client already pretends success when it is filled; a bot that skips
  // the client and posts straight here gets the same treatment — 200, and nothing stored.
  if (str(doc.company, 100)) return send(res, 200, { ok: true });

  const email = str(doc.email, LIMITS.email);
  if (!looksLikeEmail(email)) return send(res, 400, { ok: false, error: "a valid email is required" });

  const record = {
    email,
    name: str(doc.name, LIMITS.name) || null,
    message: str(doc.message, LIMITS.message) || null,
    source: str(doc.source, LIMITS.source) || null,
    ip: ip || null,
    userAgent: str(req.headers["user-agent"], 300) || null,
    receivedAt: new Date(),
  };

  let col;
  try {
    col = await collection();
  } catch (e) {
    // Never echo the driver's message: it contains the connection string, credentials and all.
    console.error("[form-api] mongo connect failed:", e && e.name);
    return send(res, 503, { ok: false, error: "storage unavailable" });
  }
  if (!col) {
    console.error("[form-api] MONGODB_URI is not set — refusing to accept the submission");
    return send(res, 503, { ok: false, error: "storage not configured" });
  }

  try {
    await col.insertOne(record);
  } catch (e) {
    console.error("[form-api] insert failed:", e && e.name);
    return send(res, 503, { ok: false, error: "storage unavailable" });
  }
  return send(res, 200, { ok: true });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("[form-api] listening on 127.0.0.1:" + PORT + (URI ? " (mongo configured)" : " (NO MONGODB_URI — will answer 503)"));
});
