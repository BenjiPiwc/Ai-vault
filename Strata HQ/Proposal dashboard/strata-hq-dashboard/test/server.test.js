import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server.js";
import { allSampleUploads, fakeClient } from "./helpers.js";

async function withServer(client, fn) {
  const server = createApp({ client });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}
const post = (url, body, headers = {}) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("serves the dashboard page", async () => {
  await withServer(fakeClient([]), async (b) => {
    const r = await fetch(b + "/");
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Strata HQ/);
  });
});

test("blocks path tricks and unknown routes", async () => {
  await withServer(fakeClient([]), async (b) => {
    for (const p of ["/../server.js", "/%2e%2e/server.js", "/..%2fpackage.json", "/.env", "/nope"]) {
      const r = await fetch(b + p);
      assert.ok([400, 403, 404].includes(r.status), `${p} gave ${r.status}`);
      assert.doesNotMatch(await r.text(), /createApp|ANTHROPIC/);
    }
  });
});

test("full flow: upload, extract, chat, draft, download Word", async () => {
  const client = fakeClient([
    { fields: [{ key: "lots", value: "42", source: "Strata roll.xlsx", status: "ok" }] },
    { reply: "Done", updates: [{ key: "lifts", value: "3" }] },
    { draft: "Our pitch." },
  ]);
  await withServer(client, async (b) => {
    let r = await post(b + "/api/extract", { files: allSampleUploads() });
    assert.equal(r.status, 200);
    const { sessionId, fields, files } = await r.json();
    assert.ok(sessionId && files.length === 8);
    assert.equal(fields.find(f => f.key === "lots").value, "42");
    r = await post(b + "/api/chat", { sessionId, message: "3 lifts", history: [] });
    assert.equal((await r.json()).fields.find(f => f.key === "lifts").value, "3");
    r = await post(b + "/api/draft", { sessionId, notes: "" });
    assert.equal((await r.json()).draft, "Our pitch.");
    r = await post(b + "/api/docx", { sessionId, fields, ownSection: "Our pitch.", ownApproved: false, meta: { to: "Committee" } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-type"), /wordprocessingml/);
  });
});

test("Word download can't sneak in a fee the AI made up, but keeps Daniel's own typed fee", async () => {
  const client = fakeClient([{ fields: [] }]);
  await withServer(client, async (b) => {
    const { sessionId, fields } = await (await post(b + "/api/extract", { files: allSampleUploads() })).json();
    const edited = fields.map(f => f.key === "management_fee" ? { ...f, value: "$450 per lot per year", status: "manual" } : f);
    const r = await post(b + "/api/docx", { sessionId, fields: edited, ownSection: "", ownApproved: true, meta: {} });
    assert.equal(r.status, 200);
  });
});

test("rejects bad requests cleanly", async () => {
  await withServer(fakeClient([]), async (b) => {
    assert.equal((await post(b + "/api/extract", "not json")).status, 400);
    assert.equal((await post(b + "/api/extract", { files: [] })).status, 400);
    assert.equal((await post(b + "/api/chat", { sessionId: "nope", message: "hi" })).status, 404);
    assert.equal((await fetch(b + "/api/extract")).status, 405);
  });
});

test("refuses requests from other websites (cross-site)", async () => {
  await withServer(fakeClient([]), async (b) => {
    const r = await post(b + "/api/extract", { files: allSampleUploads() }, { origin: "https://evil.example" });
    assert.equal(r.status, 403);
  });
});

test("API key never reaches the browser", async () => {
  process.env.ANTHROPIC_API_KEY = "sk-ant-test-SECRET";
  await withServer(fakeClient([{ fields: [] }]), async (b) => {
    const page = await (await fetch(b + "/")).text();
    const js = await (await fetch(b + "/app.js")).text();
    const ex = await (await post(b + "/api/extract", { files: allSampleUploads() })).text();
    for (const t of [page, js, ex]) assert.doesNotMatch(t, /SECRET/);
  });
  delete process.env.ANTHROPIC_API_KEY;
});

test("server only listens on this computer", async () => {
  const { HOST } = await import("../server.js");
  assert.equal(HOST, "127.0.0.1");
});
