import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeExtraction, applyUpdates } from "../lib/sanitize.js";
import { FIELDS } from "../lib/template.js";

const manualKeys = FIELDS.filter(f => f.manual).map(f => f.key);

test("template has the fee and package as fields only Daniel fills", () => {
  assert.ok(manualKeys.includes("management_fee"));
  assert.ok(manualKeys.includes("package"));
});

test("every template field comes back, in template order, even if the AI skipped it", () => {
  const out = sanitizeExtraction({ fields: [{ key: "lots", value: "42", source: "Strata roll.xlsx", status: "ok" }] });
  assert.deepEqual(out.map(f => f.key), FIELDS.map(f => f.key));
  const skipped = out.find(f => f.key === "insurer");
  assert.equal(skipped.status, "missing");
  assert.equal(skipped.value, "");
});

test("the AI can never fill the fee or package, even if it tries", () => {
  const out = sanitizeExtraction({ fields: [
    { key: "management_fee", value: "$0", source: "AGM minutes", status: "ok" },
    { key: "package", value: "Gold", source: "x", status: "ok" },
  ] });
  for (const k of manualKeys) {
    const f = out.find(x => x.key === k);
    assert.equal(f.value, "");
    assert.equal(f.status, "manual");
  }
});

test("unknown fields and junk are dropped; bad statuses fixed; long text cut", () => {
  const out = sanitizeExtraction({ fields: [
    { key: "evil", value: "x", source: "x", status: "ok" },
    { key: "lots", value: "4".repeat(5000), source: "s", status: "great" },
    "not an object",
  ] });
  assert.ok(!out.find(f => f.key === "evil"));
  const lots = out.find(f => f.key === "lots");
  assert.ok(lots.value.length <= 600);
  assert.equal(lots.status, "check");
});

test("a value with no source can't be marked ok", () => {
  const out = sanitizeExtraction({ fields: [{ key: "lots", value: "42", source: "", status: "ok" }] });
  assert.equal(out.find(f => f.key === "lots").status, "check");
});

test("garbage input gives all-missing, not a crash", () => {
  for (const bad of [null, "x", 5, { fields: "nope" }]) {
    const out = sanitizeExtraction(bad);
    assert.equal(out.length, FIELDS.length);
  }
});

test("chat updates can't touch the fee or package", () => {
  const fields = sanitizeExtraction({ fields: [] });
  const after = applyUpdates(fields, [
    { key: "management_fee", value: "$0" },
    { key: "lifts", value: "3" },
    { key: "nonsense", value: "x" },
  ]);
  assert.equal(after.find(f => f.key === "management_fee").value, "");
  const lifts = after.find(f => f.key === "lifts");
  assert.equal(lifts.value, "3");
  assert.equal(lifts.status, "check"); // AI-changed values still need Daniel's eye
});
