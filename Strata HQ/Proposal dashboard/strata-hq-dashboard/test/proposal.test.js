import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { buildDocx } from "../lib/proposal.js";
import { sanitizeExtraction, applyUpdates } from "../lib/sanitize.js";

async function docText(buf) {
  const zip = await JSZip.loadAsync(buf);
  return (await zip.file("word/document.xml").async("string")).replace(/<[^>]+>/g, " ")
    .replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
const fields = applyUpdates(sanitizeExtraction({ fields: [{ key: "address", value: "14 Harbour View Rd", source: "roll", status: "ok" }] }),
  [{ key: "lots", value: "42" }]);

test("builds a real Word file with the facts in it", async () => {
  const buf = await buildDocx({ fields, ownSection: "We know Lane Cove.", ownApproved: true, meta: { to: "The Committee" } });
  assert.equal(buf.subarray(0, 2).toString(), "PK");
  const t = await docText(buf);
  assert.match(t, /14 Harbour View Rd/);
  assert.match(t, /We know Lane Cove/);
});

test("missing facts show as [to confirm], never blank or invented", async () => {
  const t = await docText(await buildDocx({ fields, ownSection: "", ownApproved: true, meta: {} }));
  assert.match(t, /\[to confirm\]/);
});

test("unapproved own section is stamped DRAFT", async () => {
  const t = await docText(await buildDocx({ fields, ownSection: "Draft words", ownApproved: false, meta: {} }));
  assert.match(t, /DRAFT/);
});

/* ---------- multi-page proposal ---------- */
async function docXml(buf) {
  const zip = await JSZip.loadAsync(buf);
  return { zip, xml: await zip.file("word/document.xml").async("string") };
}
const HEADINGS = ["Strata Management Proposal", "About Strata HQ", "The building", "Finances and insurance", "What we heard",
  "Why Strata HQ", "Our services", "Your package and fee", "Next steps and contact"];

test("proposal is multi-page: page breaks between the major parts", async () => {
  const { xml } = await docXml(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} }));
  const breaks = (xml.match(/w:type="page"/g) || []).length;
  assert.ok(breaks >= 6, `expected at least 6 page breaks, got ${breaks}`);
});

test("every section heading is in the proposal", async () => {
  const t = await docText(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} }));
  for (const h of HEADINGS) assert.ok(t.includes(h), `missing heading: ${h}`);
});

test("cover page shows building, who it's for and the date", async () => {
  const t = await docText(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: { to: "The SP 41X87 Committee", date: "16 December 2026" } }));
  assert.match(t, /Prepared for/);
  assert.match(t, /The SP 41X87 Committee/);
  assert.match(t, /16 December 2026/);
});

test("Daniel's fixed wording is clearly marked as placeholder", async () => {
  const t = await docText(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} }));
  assert.match(t, /\[Daniel's standard wording\]/);
  assert.match(t, /\[from Daniel's template\]/);
});

test("DRAFT stamp only when the own section is not approved", async () => {
  const draft = await docText(await buildDocx({ fields, ownSection: "Words", ownApproved: false, meta: {} }));
  const done = await docText(await buildDocx({ fields, ownSection: "Words", ownApproved: true, meta: {} }));
  assert.match(draft, /DRAFT/);
  assert.doesNotMatch(done, /DRAFT/);
});

test("gaps show as [to confirm] in the package and fee section", async () => {
  const t = await docText(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} }));
  const fee = t.slice(t.indexOf("Your package and fee"), t.indexOf("Next steps and contact"));
  assert.match(fee, /\[to confirm\]/);
});

test("no fee value appears unless Daniel typed one", async () => {
  const none = await docText(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} }));
  assert.doesNotMatch(none, /\$/, "no dollar figure should appear when no fee or figures were supplied");
  const typed = fields.map(f => f.key === "management_fee" ? { ...f, value: "$4,200 + GST a year" } : f);
  const withFee = await docText(await buildDocx({ fields: typed, ownSection: "x", ownApproved: true, meta: {} }));
  assert.match(withFee, /\$4,200 \+ GST a year/);
});

test("Strata HQ logo is embedded as an image", async () => {
  const { zip, xml } = await docXml(await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} }));
  assert.ok(Object.keys(zip.files).some(n => /^word\/media\/.+\.png$/.test(n)), "no PNG in word/media");
  assert.match(xml, /<w:drawing>/);
});

test("uses Strata HQ red and Lato", async () => {
  const buf = await buildDocx({ fields, ownSection: "x", ownApproved: true, meta: {} });
  const { zip, xml } = await docXml(buf);
  const styles = await zip.file("word/styles.xml").async("string");
  assert.match(xml, /E62F43/i);
  assert.match(styles + xml, /Lato/);
  const fonts = await zip.file("word/fontTable.xml").async("string");
  assert.match(fonts, /w:name="Lato"[\s\S]*w:family w:val="swiss"/, "Lato must fall back to a sans-serif font");
});
