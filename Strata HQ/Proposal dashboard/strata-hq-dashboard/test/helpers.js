import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
export const SAMPLE_DIR = path.join(here, "..", "sample-building", "14 Harbour View Rd");
export function sampleUpload(name) {
  return { name, dataBase64: fs.readFileSync(path.join(SAMPLE_DIR, name)).toString("base64") };
}
export function allSampleUploads() {
  return fs.readdirSync(SAMPLE_DIR).filter(f => !f.startsWith(".")).map(sampleUpload);
}
// Fake Anthropic client: returns queued JSON replies, records requests.
export function fakeClient(replies) {
  const calls = [];
  return {
    calls,
    messages: {
      create: async (params) => {
        calls.push(params);
        const r = replies.shift();
        if (r instanceof Error) throw r;
        return { stop_reason: r?.stop_reason || "end_turn", content: [{ type: "text", text: typeof r === "string" ? r : JSON.stringify(r) }], usage: { input_tokens: 1000, output_tokens: 200 } };
      },
    },
  };
}
