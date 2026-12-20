import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle,
  AlignmentType, PageBreak, ImageRun, Footer, PageNumber, ShadingType,
} from "docx";
import JSZip from "jszip";
import { clean } from "./sanitize.js";

const RED = "E62F43", NAVY = "161922", GREY = "666666";
const LOGO = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "logo.png"));
const val = (fields, k) => fields.find(f => f.key === k)?.value || "[to confirm]";
const label = (fields, k) => fields.find(f => f.key === k)?.label || k;

// PLACEHOLDER layout until we have Daniel's real template. Sections, in order (the on-screen preview in public/app.js mirrors this).
export const SECTIONS = [
  { title: "About Strata HQ", placeholder: "[Daniel's standard wording]", text: [
    "Who Strata HQ is, how long the business has been managing buildings on the Lower North Shore, licences and memberships, and the team who would look after this building.",
  ] },
  { title: "The building", facts: ["address", "strata_plan", "lots", "year_built", "lifts", "committee_members", "committee_chair", "last_agm", "current_agency_end"] },
  { title: "Finances and insurance", sameP: true, facts: ["admin_budget", "capital_works_balance", "insurer", "sum_insured", "insurance_renewal"] },
  { title: "What we heard", facts: ["owner_concerns", "open_defects", "special_bylaws"] },
  { title: "Why Strata HQ", own: true },
  { title: "Our services", placeholder: "[from Daniel's template]", list: [
    "Meetings: AGM and committee meetings, notices, agendas and minutes",
    "Financial management: levies, budgets, trust accounting, arrears follow-up",
    "Insurance: renewals, valuations and claims",
    "Repairs and maintenance: quotes, contractors, defects tracking",
    "Compliance: fire safety statements, WHS, by-law registration",
    "Communication: owner and committee enquiries, building notices",
  ] },
  { title: "Your package and fee", facts: ["package", "management_fee"], note: "Fees are set by Strata HQ and confirmed in the agency agreement." },
  { title: "Next steps and contact", sameP: true, list: [
    "The committee reviews this proposal and sends any questions to Daniel.",
    "Strata HQ meets the committee (on site or online) to walk through the handover.",
    "The owners corporation appoints Strata HQ at a general meeting and signs the agency agreement.",
    "Strata HQ collects the records from the current agent and takes over day to day.",
  ], contact: true },
];

function row(lab, value) {
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const bottom = { style: BorderStyle.SINGLE, size: 4, color: "DDDDDD" };
  const borders = { top: none, left: none, right: none, bottom };
  const gap = value === "[to confirm]";
  return new TableRow({ children: [
    new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, borders, margins: { top: 80, bottom: 80 },
      children: [new Paragraph({ children: [new TextRun({ text: lab, bold: true, color: NAVY })] })] }),
    new TableCell({ width: { size: 65, type: WidthType.PERCENTAGE }, borders, margins: { top: 80, bottom: 80 },
      children: value.split("\n").map(line => new Paragraph({ children: [new TextRun({ text: line, color: gap ? RED : undefined, bold: gap })] })) }),
  ] });
}
const h = (text) => new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 0, after: 200 },
  border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: RED, space: 6 } },
  children: [new TextRun({ text, color: NAVY, bold: true, size: 36 })] });
const p = (text, opts = {}) => new Paragraph({ spacing: { after: 160, line: 300 }, children: [new TextRun({ text, ...opts })] });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });
const marker = (text) => new Paragraph({ spacing: { after: 160 }, shading: { type: ShadingType.CLEAR, fill: "FDE8EA", color: "auto" },
  children: [new TextRun({ text: text + " ", bold: true, color: RED }), new TextRun({ text: "Placeholder until we have Daniel's template.", italics: true, color: GREY })] });

export async function buildDocx({ fields, ownSection, ownApproved, meta = {} }) {
  const own = clean(ownSection || "", 4000);
  const to = clean(meta.to || "", 200) || "The Strata Committee";
  const date = clean(meta.date || "", 40) || new Date().toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" });
  const facts = (keys) => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: keys.map(k => row(label(fields, k), val(fields, k))) });

  const cover = [
    new Paragraph({ spacing: { before: 1200, after: 600 }, children: [new ImageRun({ type: "png", data: LOGO, transformation: { width: 171, height: 125 } })] }),
    new Paragraph({ children: [new TextRun({ text: "STRATA HQ", bold: true, color: RED, size: 28, characterSpacing: 60 })] }),
    new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 400 }, children: [new TextRun({ text: "Strata Management Proposal", color: NAVY, bold: true, size: 64 })] }),
    new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: val(fields, "address"), bold: true, size: 32, color: NAVY })] }),
    new Paragraph({ spacing: { after: 600 }, children: [new TextRun({ text: val(fields, "strata_plan"), size: 26, color: GREY })] }),
    new Paragraph({ children: [new TextRun({ text: "Prepared for  ", color: GREY }), new TextRun({ text: to, bold: true, color: NAVY })] }),
    new Paragraph({ children: [new TextRun({ text: "Date  ", color: GREY }), new TextRun({ text: date, bold: true, color: NAVY })] }),
  ];

  const body = [];
  for (const s of SECTIONS) {
    if (!s.sameP) body.push(pageBreak()); else body.push(new Paragraph({ spacing: { before: 400 }, children: [] }));
    body.push(h(s.title));
    if (s.placeholder) body.push(marker(s.placeholder));
    (s.text || []).forEach(t => body.push(p(t)));
    (s.list || []).forEach(t => body.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 100 }, children: [new TextRun(t)] })));
    if (s.facts) body.push(facts(s.facts));
    if (s.note) body.push(new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: s.note, italics: true, color: GREY })] }));
    if (s.own) {
      if (!ownApproved) body.push(new Paragraph({ spacing: { after: 200 }, shading: { type: ShadingType.CLEAR, fill: RED, color: "auto" },
        children: [new TextRun({ text: " DRAFT - not yet approved by Daniel ", bold: true, color: "FFFFFF" })] }));
      (own || "[to confirm]").split(/\n\s*\n/).forEach(t => body.push(p(t.trim())));
    }
    if (s.contact) body.push(
      new Paragraph({ spacing: { before: 300 }, children: [new TextRun({ text: "Daniel", bold: true, color: NAVY, size: 26 })] }),
      p("Strata Manager · Strata HQ · Lane Cove NSW", { color: GREY }),
      p("Phone [to confirm]   ·   Email [to confirm]", { color: GREY }),
    );
  }

  const doc = new Document({
    creator: "Strata HQ",
    title: `Strata management proposal - ${val(fields, "address")}`,
    styles: { default: { document: { run: { font: "Lato", size: 22, color: NAVY } } } },
    sections: [{
      properties: { page: { margin: { top: 1300, bottom: 1300, left: 1300, right: 1300 } }, titlePage: true },
      footers: {
        default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [
          new TextRun({ text: `Strata HQ  ·  ${val(fields, "address")}  ·  Page `, color: GREY, size: 16 }),
          new TextRun({ children: [PageNumber.CURRENT], color: GREY, size: 16 }),
        ] })] }),
        first: new Footer({ children: [] }),
      },
      children: [...cover, ...body],
    }],
  });
  return withLatoFallback(await Packer.toBuffer(doc));
}

// Tell Word that Lato is a sans-serif font and to use Arial where Lato isn't installed (instead of a serif fallback).
const LATO = '<w:font w:name="Lato"><w:altName w:val="Arial"/><w:panose1 w:val="020F0502020204030203"/><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font>';
async function withLatoFallback(buf) {
  const zip = await JSZip.loadAsync(buf);
  const f = zip.file("word/fontTable.xml");
  if (!f) return buf;
  let xml = await f.async("string");
  if (xml.includes('w:name="Lato"')) return buf;
  xml = /<w:fonts([^>]*)\/>/.test(xml) ? xml.replace(/<w:fonts([^>]*)\/>/, `<w:fonts$1>${LATO}</w:fonts>`) : xml.replace("</w:fonts>", LATO + "</w:fonts>");
  zip.file("word/fontTable.xml", xml);
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
