"use strict";
// All text from the AI or documents is put on the page with textContent only (never innerHTML).
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); kids.forEach(k => e.append(k)); return e; };
const OK_EXT = ["pdf", "docx", "xlsx", "txt", "csv"];
const STATUS_LABEL = { ok: "Checked", check: "Check", missing: "Missing", manual: "You fill in" };

const state = { files: [], sessionId: null, fields: [], history: [], building: "" };

function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("show"), 3500); }

async function api(path, body, raw = false) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) { let m = "Something went wrong."; try { m = (await r.json()).error || m; } catch {} throw new Error(m); }
  return raw ? r : r.json();
}

/* ---------- usage + history (kept in this browser only) ---------- */
const monthKey = () => new Date().toISOString().slice(0, 7);
function usage() { return JSON.parse(localStorage.getItem("shq-usage") || "{}")[monthKey()] || 0; }
function bumpUsage() { const u = JSON.parse(localStorage.getItem("shq-usage") || "{}"); u[monthKey()] = (u[monthKey()] || 0) + 1; localStorage.setItem("shq-usage", JSON.stringify(u)); showUsage(); }
function showUsage() { const n = usage(); $("#usageNum").textContent = n; $("#usageBar").style.width = Math.min(100, n / 20 * 100) + "%"; }
function history() { return JSON.parse(localStorage.getItem("shq-hist") || "[]"); }
function addHistory(building) { const h = history(); h.unshift({ building, made: new Date().toLocaleDateString("en-AU"), status: "Made" }); localStorage.setItem("shq-hist", JSON.stringify(h.slice(0, 100))); showHistory(); }
function showHistory() {
  const tb = $("#hist"); tb.replaceChildren();
  history().forEach(h => tb.append(el("tr", {}, [el("td", { textContent: h.building }), el("td", { textContent: h.made }), el("td", {}, [el("span", { className: "pill ok", textContent: h.status })])])));
  $("#histEmpty").hidden = history().length > 0;
}

/* ---------- tabs + steps ---------- */
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("active", x === b));
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== "tab-" + b.dataset.tab);
});
function step(n) {
  for (let i = 1; i <= 4; i++) { $("#step" + i).hidden = i !== n; $("#st" + i).className = i < n ? "done" : i === n ? "on" : ""; }
  chips(n);
}

/* ---------- step 1: files ---------- */
function addFiles(list) {
  for (const f of list) {
    if (f.name.startsWith(".")) continue;
    if (state.files.some(x => x.name === f.name && x.size === f.size)) continue;
    state.files.push(f);
  }
  showFiles();
}
function showFiles() {
  const ul = $("#fileList"); ul.replaceChildren();
  state.files.forEach(f => {
    const ok = OK_EXT.includes(f.name.split(".").pop().toLowerCase());
    ul.append(el("li", { className: ok ? "" : "skip" }, [el("span", { textContent: f.name }), el("span", { textContent: ok ? `${Math.max(1, Math.round(f.size / 1024))} KB` : "will be skipped (type not supported)" })]));
  });
  $("#readRow").hidden = state.files.length === 0;
}
async function entryFiles(entry) {
  if (entry.isFile) return new Promise(res => entry.file(f => res([f]), () => res([])));
  if (!entry.isDirectory) return [];
  const reader = entry.createReader(); const all = [];
  for (;;) { const batch = await new Promise(res => reader.readEntries(res, () => res([]))); if (!batch.length) break; all.push(...batch); }
  return (await Promise.all(all.map(entryFiles))).flat();
}
const drop = $("#drop");
drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", async e => {
  e.preventDefault(); drop.classList.remove("over");
  const entries = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (entries.length) addFiles((await Promise.all(entries.map(entryFiles))).flat()); else addFiles(e.dataTransfer.files);
});
$("#pick").onchange = e => addFiles(e.target.files);
$("#pickFolder").onclick = () => $("#pickDir").click();
$("#pickDir").onchange = e => addFiles(e.target.files);
$("#clearBtn").onclick = () => { state.files = []; showFiles(); };

const toB64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(f); });

$("#readBtn").onclick = async () => {
  const usable = state.files.filter(f => OK_EXT.includes(f.name.split(".").pop().toLowerCase()));
  if (!usable.length) return toast("None of these files can be read. Use PDF, Word or Excel.");
  const btn = $("#readBtn"); btn.classList.add("busy");
  $("#readMsg").replaceChildren(el("span", { className: "spin" }), `Reading ${usable.length} files. This takes about 30-60 seconds…`);
  aiSay(`Reading ${usable.length} files now. I'll check every fact against its source.`);
  try {
    const files = await Promise.all(usable.map(async f => ({ name: f.name, dataBase64: await toB64(f) })));
    const out = await api("/api/extract", { files });
    state.sessionId = out.sessionId; state.fields = out.fields; state.history = [];
    state.building = (out.fields.find(f => f.key === "address") || {}).value || "Building";
    renderFields(); step(2);
    const need = out.fields.filter(f => f.status === "check" || f.status === "missing");
    aiSay(`Done. ${out.fields.filter(f => f.status === "ok").length} facts found and checked.` +
      (need.length ? `\n\nI need you on ${need.length}:\n` + need.map(f => `• ${f.label}${f.note ? ": " + f.note : ""}`).join("\n") : "") +
      `\n\nPackage and fee are yours to fill in. I never pick those.`);
  } catch (e) { toast(e.message); aiSay("I couldn't read the folder: " + e.message); }
  finally { btn.classList.remove("busy"); $("#readMsg").textContent = ""; }
};

/* ---------- step 2: facts ---------- */
function renderFields() {
  const tb = $("#fields"); tb.replaceChildren();
  state.fields.forEach((f, i) => {
    const ta = el("textarea", { value: f.value, rows: Math.min(4, Math.max(1, Math.ceil(f.value.length / 48))), placeholder: f.status === "manual" ? "You type this" : "Type the answer" });
    ta.oninput = () => { f.value = ta.value; if (f.status !== "manual") { f.status = ta.value.trim() ? "ok" : "missing"; f.source = ta.value.trim() ? "Typed by you" : ""; f.note = ""; } paint(); };
    const pill = el("span"); const src = el("td"); const label = el("td", { textContent: f.label }); const note = el("div", { className: "note" });
    label.append(note);
    const tr = el("tr", {}, [label, el("td", {}, [ta]), src, el("td", {}, [pill])]);
    function paint() {
      pill.className = "pill " + f.status; pill.textContent = STATUS_LABEL[f.status];
      src.textContent = f.source || (f.status === "manual" ? "You" : "Not found");
      note.textContent = f.note || ""; tr.className = f.status === "check" || f.status === "missing" ? "flag" : "";
      count();
    }
    paint(); tb.append(tr);
  });
}
function count() {
  for (const [k, id] of [["ok", "#cOk"], ["check", "#cCheck"], ["missing", "#cMissing"], ["manual", "#cManual"]])
    $(id).textContent = state.fields.filter(f => f.status === k).length;
}
$("#to3").onclick = () => {
  const open = state.fields.filter(f => f.status === "check" || f.status === "missing").length;
  if (open) toast(`${open} facts still need a look. They'll show as [to confirm] in the proposal.`);
  step(3);
};
$("#back2").onclick = () => step(2);

/* ---------- step 3: own section ---------- */
$("#draftBtn").onclick = async () => {
  const b = $("#draftBtn"); b.classList.add("busy"); b.textContent = "Drafting…";
  try {
    const { draft } = await api("/api/draft", { sessionId: state.sessionId, fields: state.fields, notes: $("#notes").value });
    $("#own").value = draft; $("#ownOk").checked = false; tag();
    aiSay("I've drafted the \"Why Strata HQ\" section. It's marked DRAFT until you tick that you've approved it.");
  } catch (e) { toast(e.message); }
  finally { b.classList.remove("busy"); b.textContent = "Draft it for me"; }
};
function tag() { const ok = $("#ownOk").checked; $("#draftTag").textContent = ok ? "APPROVED" : "DRAFT"; $("#draftTag").classList.toggle("approved", ok); }
$("#ownOk").onchange = tag;
$("#own").oninput = () => { $("#ownOk").checked = false; tag(); };

/* ---------- step 4: proposal ---------- */
const v = (k) => (state.fields.find(f => f.key === k) || {}).value || "[to confirm]";
const lbl = (k) => (state.fields.find(f => f.key === k) || {}).label || k;
function factTable(keys) { return el("table", {}, keys.map(k => el("tr", {}, [el("td", { textContent: lbl(k) }), el("td", { textContent: v(k) })]))); }
// Mirrors SECTIONS in lib/proposal.js (the Word file). Placeholder layout until we have Daniel's template.
const SECTIONS = [
  { title: "About Strata HQ", placeholder: "[Daniel's standard wording]", text: ["Who Strata HQ is, how long the business has been managing buildings on the Lower North Shore, licences and memberships, and the team who would look after this building."] },
  { title: "The building", facts: ["address", "strata_plan", "lots", "year_built", "lifts", "committee_members", "committee_chair", "last_agm", "current_agency_end"] },
  { title: "Finances and insurance", sameP: true, facts: ["admin_budget", "capital_works_balance", "insurer", "sum_insured", "insurance_renewal"] },
  { title: "What we heard", facts: ["owner_concerns", "open_defects", "special_bylaws"] },
  { title: "Why Strata HQ", own: true },
  { title: "Our services", placeholder: "[from Daniel's template]", list: ["Meetings: AGM and committee meetings, notices, agendas and minutes", "Financial management: levies, budgets, trust accounting, arrears follow-up", "Insurance: renewals, valuations and claims", "Repairs and maintenance: quotes, contractors, defects tracking", "Compliance: fire safety statements, WHS, by-law registration", "Communication: owner and committee enquiries, building notices"] },
  { title: "Your package and fee", facts: ["package", "management_fee"], note: "Fees are set by Strata HQ and confirmed in the agency agreement." },
  { title: "Next steps and contact", sameP: true, list: ["The committee reviews this proposal and sends any questions to Daniel.", "Strata HQ meets the committee (on site or online) to walk through the handover.", "The owners corporation appoints Strata HQ at a general meeting and signs the agency agreement.", "Strata HQ collects the records from the current agent and takes over day to day."], contact: true },
];
function renderPreview() {
  const p = $("#preview"); p.replaceChildren();
  const to = $("#toWho").value.trim() || "The Strata Committee";
  const own = $("#own").value.trim() || "[to confirm]";
  p.append(el("div", { className: "cover" }, [
    el("img", { src: "/logo.png", className: "logo", alt: "Strata HQ" }),
    el("div", { className: "brand", textContent: "STRATA HQ" }),
    el("h1", { textContent: "Strata Management Proposal" }),
    el("p", { className: "bld", textContent: v("address") }),
    el("p", { className: "meta", textContent: v("strata_plan") }),
    el("p", { className: "meta", textContent: `Prepared for ${to} · ${new Date().toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}` }),
  ]));
  for (const s of SECTIONS) {
    if (!s.sameP) p.append(el("div", { className: "pgbreak", textContent: "new page" }));
    p.append(el("h2", { textContent: s.title }));
    if (s.placeholder) p.append(el("p", { className: "ph", textContent: `${s.placeholder} Placeholder until we have Daniel's template.` }));
    (s.text || []).forEach(t => p.append(el("p", { textContent: t })));
    if (s.list) p.append(el("ul", {}, s.list.map(t => el("li", { textContent: t }))));
    if (s.facts) p.append(factTable(s.facts));
    if (s.note) p.append(el("p", { className: "meta", textContent: s.note }));
    if (s.own) {
      if (!$("#ownOk").checked) p.append(el("p", { className: "stamp", textContent: "DRAFT - not yet approved by Daniel" }));
      own.split(/\n\s*\n/).forEach(t => p.append(el("p", { textContent: t.trim() })));
    }
    if (s.contact) p.append(el("p", { className: "bld", textContent: "Daniel" }), el("p", { className: "meta", textContent: "Strata Manager · Strata HQ · Lane Cove NSW" }), el("p", { className: "meta", textContent: "Phone [to confirm] · Email [to confirm]" }));
  }
}
$("#to4").onclick = () => { renderPreview(); step(4); bumpUsage(); addHistory(state.building);
  aiSay("Proposal ready. Download the Word file to edit, or save as PDF to send.\n\nWhen you're done, press Finish and the building's documents are deleted from this app."); };
$("#dlWord").onclick = async () => {
  try {
    const r = await api("/api/docx", { sessionId: state.sessionId, fields: state.fields, ownSection: $("#own").value, ownApproved: $("#ownOk").checked, meta: { to: $("#toWho").value } }, true);
    const url = URL.createObjectURL(await r.blob());
    el("a", { href: url, download: `Proposal - ${state.building.slice(0, 60)}.docx` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e) { toast(e.message); }
};
$("#dlPdf").onclick = () => { toast("In the print window, choose 'Save as PDF'."); setTimeout(() => window.print(), 300); };
$("#finish").onclick = async () => {
  try { await api("/api/finish", { sessionId: state.sessionId }); } catch {}
  Object.assign(state, { files: [], sessionId: null, fields: [], history: [] });
  showFiles(); $("#own").value = ""; $("#notes").value = ""; $("#toWho").value = ""; $("#ownOk").checked = false; tag();
  step(1); aiSay("Documents deleted. Ready for the next building.");
};

/* ---------- chat ---------- */
function add(t, who) { const d = el("div", { className: "m " + who, textContent: t }); $("#msgs").append(d); $("#msgs").scrollTop = 1e9; return d; }
function aiSay(t) { add(t, "ai"); }
async function send(text) {
  text = (text || "").trim(); if (!text) return;
  if (!state.sessionId) { add(text, "me"); return aiSay("Drop a building folder in first, then I can answer questions about it."); }
  add(text, "me"); $("#chatIn").value = "";
  const wait = add("Thinking…", "ai wait"); $("#sendBtn").classList.add("busy");
  try {
    const out = await api("/api/chat", { sessionId: state.sessionId, fields: state.fields, history: state.history, message: text });
    wait.remove(); aiSay(out.reply);
    state.history.push({ role: "user", content: text }, { role: "assistant", content: out.reply });
    const changed = out.fields.filter((f, i) => f.value !== state.fields[i].value).length;
    state.fields = out.fields; renderFields();
    if (changed) toast(`${changed} field${changed > 1 ? "s" : ""} updated. Marked "Check" for you to confirm.`);
  } catch (e) { wait.remove(); aiSay("Sorry: " + e.message); }
  finally { $("#sendBtn").classList.remove("busy"); }
}
$("#chatForm").onsubmit = (e) => { e.preventDefault(); send($("#chatIn").value); };
function chips(n) {
  const sets = { 2: ["What do you still need from me?", "Any conflicts between documents?", "Summarise the defects"], 3: ["What should I mention in my section?"], 4: ["What's still marked to confirm?"] };
  const c = $("#chips"); c.replaceChildren();
  (sets[n] || []).forEach(t => c.append(el("button", { type: "button", textContent: t, onclick: () => send(t) })));
}

aiSay("Hi Daniel. Drop a building folder in and I'll pull out everything the proposal needs, show where each fact came from, and flag anything missing or conflicting.");
showUsage(); showHistory(); step(1);
