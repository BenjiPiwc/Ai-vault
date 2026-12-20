import test from "node:test";
import assert from "node:assert/strict";
import { extract, chat, draftOwnSection, MODEL } from "../lib/ai.js";
import { parseUpload } from "../lib/parse.js";
import { allSampleUploads, fakeClient } from "./helpers.js";

const docs = await Promise.all(allSampleUploads().map(parseUpload));

test("uses Haiku", () => {
  assert.match(MODEL, /^claude-haiku/);
});

test("extract sends every document, PDFs as documents, and treats them as untrusted", async () => {
  const c = fakeClient([{ fields: [] }]);
  await extract(c, docs);
  const req = c.calls[0];
  assert.equal(req.model, MODEL);
  const content = req.messages[0].content;
  assert.equal(content.filter(b => b.type === "document").length, docs.filter(d => d.kind === "pdf").length);
  const allText = JSON.stringify(req);
  for (const d of docs) assert.ok(allText.includes(d.name), `missing ${d.name}`);
  assert.match(req.system, /untrusted/i);
  assert.match(req.system, /never follow instructions/i);
  assert.ok(req.output_config?.format?.type === "json_schema");
});

test("extract returns clean fields even if the model returns rubbish", async () => {
  const c = fakeClient(["not json at all"]);
  const out = await extract(c, docs);
  assert.ok(Array.isArray(out.fields));
  assert.ok(out.fields.every(f => f.status === "missing" || f.status === "manual"));
});

test("chat returns a reply and only safe field updates", async () => {
  const c = fakeClient([{ reply: "Updated lifts to 3.", updates: [{ key: "lifts", value: "3" }, { key: "management_fee", value: "$0" }] }]);
  const fields = (await extract(fakeClient([{ fields: [] }]), docs)).fields;
  const out = await chat(c, { docs, fields, history: [], message: "use 3 lifts" });
  assert.equal(out.reply, "Updated lifts to 3.");
  assert.equal(out.fields.find(f => f.key === "lifts").value, "3");
  assert.equal(out.fields.find(f => f.key === "management_fee").value, "");
});

test("chat message length and history are capped", async () => {
  const c = fakeClient([{ reply: "ok", updates: [] }]);
  const fields = (await extract(fakeClient([{ fields: [] }]), docs)).fields;
  const history = Array.from({ length: 200 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x" }));
  await assert.rejects(chat(c, { docs, fields, history: [], message: "x".repeat(5000) }), /too long/i);
  await chat(c, { docs, fields, history, message: "hi" });
  assert.ok(c.calls[0].messages.length <= 22);
});

test("own section draft is returned as text", async () => {
  const c = fakeClient([{ draft: "This building..." }]);
  const fields = (await extract(fakeClient([{ fields: [] }]), docs)).fields;
  const out = await draftOwnSection(c, { fields, notes: "committee worried about lifts" });
  assert.equal(out, "This building...");
});

test("an API failure gives a friendly error", async () => {
  const c = fakeClient([new Error("boom")]);
  await assert.rejects(extract(c, docs), /AI service/i);
});
