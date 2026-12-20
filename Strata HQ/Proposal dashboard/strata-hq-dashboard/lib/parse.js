import mammoth from "mammoth";
import JSZip from "jszip";

export const LIMITS = { maxFiles: 30, maxFileBytes: 15 * 1024 * 1024, maxTotalBytes: 30 * 1024 * 1024, maxTextChars: 200000 };
const TYPES = { pdf: "pdf", docx: "docx", xlsx: "xlsx", txt: "txt", csv: "txt" };

export function cleanName(name) {
  return String(name).split(/[\\/]/).pop().replace(/[\u0000-\u001F\u007F<>"]/g, "").slice(0, 120) || "file";
}
const bytesOf = (b64) => Math.floor(b64.length * 3 / 4);

export function validateUploads(files) {
  if (!Array.isArray(files)) throw new Error("Invalid upload.");
  if (files.length === 0) throw new Error("No files were uploaded.");
  if (files.length > LIMITS.maxFiles) throw new Error(`Too many files (max ${LIMITS.maxFiles}).`);
  let total = 0;
  for (const f of files) {
    if (!f || typeof f.name !== "string" || typeof f.dataBase64 !== "string") throw new Error("Invalid upload.");
    const n = bytesOf(f.dataBase64);
    if (n > LIMITS.maxFileBytes) throw new Error(`${cleanName(f.name)} is too big (max 15 MB).`);
    total += n;
  }
  if (total > LIMITS.maxTotalBytes) throw new Error("Folder is too big (max 30 MB in total).");
}

async function xlsxToText(buf) {
  const zip = await JSZip.loadAsync(buf);
  const shared = [];
  const ss = zip.file("xl/sharedStrings.xml");
  if (ss) {
    const xml = await ss.async("string");
    for (const si of xml.match(/<si>[\s\S]*?<\/si>/g) || []) shared.push((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, "")).join(""));
  }
  const sheets = Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort();
  const out = [];
  for (const s of sheets) {
    out.push(`# ${s.split("/").pop()}`);
    const xml = await zip.file(s).async("string");
    for (const row of xml.match(/<row[\s\S]*?<\/row>/g) || []) {
      const cells = [];
      for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
        const type = (c.match(/\bt="(\w+)"/) || [])[1];
        const v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        const inline = (c.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1];
        cells.push(type === "s" ? (shared[+v] ?? "") : type === "inlineStr" ? (inline ?? "") : (v ?? ""));
      }
      out.push(cells.join(" | "));
    }
  }
  return decode(out.join("\n"));
}
const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// Returns { name, kind: "pdf", base64 } or { name, kind: "text", text }.
export async function parseUpload({ name, dataBase64 }) {
  const safe = cleanName(name);
  const ext = (safe.split(".").pop() || "").toLowerCase();
  const type = TYPES[ext];
  if (!type) throw new Error(`${safe}: file type not supported (use PDF, Word .docx, Excel .xlsx or .txt).`);
  const buf = Buffer.from(dataBase64, "base64");
  if (type === "pdf") {
    if (buf.subarray(0, 5).toString() !== "%PDF-") throw new Error(`${safe} is not a real PDF.`);
    return { name: safe, kind: "pdf", base64: buf.toString("base64") };
  }
  let text;
  try {
    if (type === "docx") text = (await mammoth.extractRawText({ buffer: buf })).value;
    else if (type === "xlsx") text = await xlsxToText(buf);
    else text = buf.toString("utf8");
  } catch {
    throw new Error(`Could not read ${safe}. Is it a valid file?`);
  }
  return { name: safe, kind: "text", text: text.slice(0, LIMITS.maxTextChars) };
}
