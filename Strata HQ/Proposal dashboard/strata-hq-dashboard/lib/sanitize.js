import { FIELDS, FIELD_KEYS, MANUAL_KEYS, STATUSES } from "./template.js";

const MAX_VALUE = 600, MAX_SOURCE = 200, MAX_NOTE = 300;
export function clean(s, max) {
  if (typeof s !== "string") return "";
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

function blank(f) {
  return { key: f.key, label: f.label, value: "", source: "", note: f.manual ? "You fill this in." : "", status: f.manual ? "manual" : "missing" };
}

// Turn whatever the model returned into exactly one safe entry per template field.
export function sanitizeExtraction(raw) {
  const list = Array.isArray(raw?.fields) ? raw.fields : [];
  const byKey = new Map();
  for (const item of list) {
    if (!item || typeof item !== "object" || !FIELD_KEYS.has(item.key) || byKey.has(item.key)) continue;
    byKey.set(item.key, item);
  }
  return FIELDS.map(f => {
    const out = blank(f);
    const item = byKey.get(f.key);
    if (!item || f.manual) return out;
    out.value = clean(item.value, MAX_VALUE);
    out.source = clean(item.source, MAX_SOURCE);
    out.note = clean(item.note, MAX_NOTE);
    let status = STATUSES.includes(item.status) && item.status !== "manual" ? item.status : "check";
    if (!out.value) status = "missing";
    else if (status === "ok" && !out.source) status = "check";
    else if (status === "missing") status = "check";
    out.status = status;
    return out;
  });
}

// Updates suggested by the chat. Manual fields are never touched; changed values need a check.
export function applyUpdates(fields, updates) {
  const list = Array.isArray(updates) ? updates.slice(0, 30) : [];
  const next = fields.map(f => ({ ...f }));
  for (const u of list) {
    if (!u || !FIELD_KEYS.has(u.key) || MANUAL_KEYS.has(u.key)) continue;
    const f = next.find(x => x.key === u.key);
    const v = clean(u.value, MAX_VALUE);
    if (!v) continue;
    f.value = v;
    f.status = "check";
    f.note = clean(u.note, MAX_NOTE) || "Changed in chat. Please check.";
    if (u.source) f.source = clean(u.source, MAX_SOURCE);
  }
  return next;
}

// Fields coming back from the browser (Daniel may have typed). Keep shape, cap sizes.
export function fieldsFromClient(input) {
  const list = Array.isArray(input) ? input : [];
  return FIELDS.map(f => {
    const item = list.find(x => x && x.key === f.key) || {};
    return { key: f.key, label: f.label, value: clean(item.value, MAX_VALUE), source: clean(item.source, MAX_SOURCE),
      status: STATUSES.includes(item.status) ? item.status : "check", note: "" };
  });
}
