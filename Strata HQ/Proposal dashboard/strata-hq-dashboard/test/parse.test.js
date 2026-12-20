import test from "node:test";
import assert from "node:assert/strict";
import { parseUpload, validateUploads, LIMITS } from "../lib/parse.js";
import { sampleUpload, allSampleUploads } from "./helpers.js";

test("Word file becomes text with its content", async () => {
  const d = await parseUpload(sampleUpload("AGM minutes 2026.docx"));
  assert.equal(d.kind, "text");
  assert.match(d.text, /19 March 2026/);
});

test("Excel file becomes readable rows", async () => {
  const d = await parseUpload(sampleUpload("Strata roll.xlsx"));
  assert.equal(d.kind, "text");
  assert.match(d.text, /SP 41X87/);
  assert.match(d.text, /Parking only/);
});

test("PDF (including scans) is passed through as a PDF for the AI to read", async () => {
  const d = await parseUpload(sampleUpload("Defects report (scan).pdf"));
  assert.equal(d.kind, "pdf");
  assert.ok(d.base64.length > 1000);
});

test("unsupported file types are refused", async () => {
  await assert.rejects(parseUpload({ name: "virus.exe", dataBase64: "TVqQAAMAAAAEAAAA" }), /not supported/i);
  await assert.rejects(parseUpload({ name: "page.html", dataBase64: Buffer.from("<script>").toString("base64") }), /not supported/i);
});

test("a file pretending to be a PDF is refused", async () => {
  await assert.rejects(parseUpload({ name: "fake.pdf", dataBase64: Buffer.from("hello").toString("base64") }), /not a real PDF/i);
});

test("a corrupt Word file gives a clear error, not a crash", async () => {
  await assert.rejects(parseUpload({ name: "broken.docx", dataBase64: Buffer.from("nope").toString("base64") }), /could not read/i);
});

test("upload limits: too many files, too big, bad names", () => {
  const many = Array.from({ length: LIMITS.maxFiles + 1 }, (_, i) => ({ name: `f${i}.pdf`, dataBase64: "JVBERi0=" }));
  assert.throws(() => validateUploads(many), /too many files/i);
  const big = [{ name: "big.pdf", dataBase64: "A".repeat(Math.ceil(LIMITS.maxFileBytes * 4 / 3) + 100) }];
  assert.throws(() => validateUploads(big), /too big/i);
  assert.throws(() => validateUploads([{ name: 123, dataBase64: "x" }]), /invalid/i);
  assert.throws(() => validateUploads("nope"), /invalid/i);
  assert.throws(() => validateUploads([]), /no files/i);
  assert.doesNotThrow(() => validateUploads(allSampleUploads()));
});

test("file names are cleaned (no paths, no control characters)", async () => {
  const d = await parseUpload({ ...sampleUpload("AGM minutes 2026.docx"), name: "../../etc/AGM\u0000minutes.docx" });
  assert.ok(!d.name.includes("/") && !d.name.includes("\u0000"));
});
