import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { parseUpload, validateUploads } from "./lib/parse.js";
import { extract, chat, draftOwnSection } from "./lib/ai.js";
import { fieldsFromClient } from "./lib/sanitize.js";
import { buildDocx } from "./lib/proposal.js";

export const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT) || 3456;
const here = path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 45 * 1024 * 1024;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/logo.png": ["logo.png", "image/png"],
};
const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; frame-ancestors 'none'",
};

function send(res, status, body, type = "application/json; charset=utf-8", extra = {}) {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", ...SECURITY_HEADERS, ...extra });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const fail = (res, status, error) => send(res, status, { error });

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error("Upload too big."), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { reject(Object.assign(new Error("Bad request."), { status: 400 })); } });
    req.on("error", reject);
  });
}

// Only accept requests made by this page on this computer (blocks other websites and DNS rebinding).
function allowed(req) {
  const host = (req.headers.host || "").split(":")[0];
  if (!["127.0.0.1", "localhost"].includes(host)) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try { const u = new URL(origin); return ["127.0.0.1", "localhost"].includes(u.hostname) && u.host === req.headers.host; } catch { return false; }
}

export function createApp({ client } = {}) {
  const sessions = new Map(); // sessionId -> { docs, fields, createdAt }  (memory only, never written to disk)
  const ai = () => client || (client = new Anthropic());
  const getSession = (id) => {
    const s = typeof id === "string" && sessions.get(id);
    if (!s) return null;
    if (Date.now() - s.createdAt > SESSION_TTL_MS) { sessions.delete(id); return null; }
    return s;
  };

  return http.createServer(async (req, res) => {
    try {
      if (!allowed(req)) return fail(res, 403, "Not allowed.");
      const url = new URL(req.url, "http://x");
      if (req.method === "GET" && STATIC[url.pathname]) {
        const [file, type] = STATIC[url.pathname];
        return send(res, 200, fs.readFileSync(path.join(here, "public", file)), type);
      }
      if (!url.pathname.startsWith("/api/")) return fail(res, 404, "Not found.");
      if (req.method !== "POST") return fail(res, 405, "Use POST.");
      const body = await readJson(req);

      if (url.pathname === "/api/extract") {
        validateUploads(body.files);
        const docs = await Promise.all(body.files.map(parseUpload));
        const { fields, usage } = await extract(ai(), docs);
        const sessionId = crypto.randomUUID();
        sessions.set(sessionId, { docs, fields, createdAt: Date.now() });
        return send(res, 200, { sessionId, fields, usage, files: docs.map(d => ({ name: d.name, kind: d.kind })) });
      }
      const s = getSession(body.sessionId);
      if (!s) return fail(res, 404, "This proposal has expired. Please drop the folder in again.");

      if (url.pathname === "/api/chat") {
        const out = await chat(ai(), { docs: s.docs, fields: fieldsFromClient(body.fields || s.fields), history: body.history, message: body.message });
        s.fields = out.fields;
        return send(res, 200, out);
      }
      if (url.pathname === "/api/draft") {
        const draft = await draftOwnSection(ai(), { fields: fieldsFromClient(body.fields || s.fields), notes: body.notes });
        return send(res, 200, { draft });
      }
      if (url.pathname === "/api/docx") {
        const buf = await buildDocx({ fields: fieldsFromClient(body.fields), ownSection: body.ownSection, ownApproved: body.ownApproved === true, meta: body.meta || {} });
        return send(res, 200, buf, "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          { "content-disposition": 'attachment; filename="Strata HQ proposal.docx"' });
      }
      if (url.pathname === "/api/finish") {
        sessions.delete(body.sessionId);
        return send(res, 200, { deleted: true });
      }
      return fail(res, 404, "Not found.");
    } catch (e) {
      const status = e.status || (/AI service/.test(e.message) ? 502 : 400);
      if (status >= 500) console.error(e.cause || e);
      return fail(res, status, e.message || "Something went wrong.");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("\nMissing ANTHROPIC_API_KEY. Copy .env.example to .env and paste your key in it.\n");
    process.exit(1);
  }
  createApp().listen(PORT, HOST, () => console.log(`\nStrata HQ dashboard running: http://localhost:${PORT}\n(Only this computer can open it. Press Ctrl+C to stop.)\n`));
}
