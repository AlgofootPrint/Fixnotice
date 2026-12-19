// Run a bundled sample live on Fireworks Nexus and record it.
// Usage: npm run live -- la      (or nyc)
import { mkdir, writeFile } from "node:fs/promises";
import { loadEnv } from "./env";
import { execute, loadSampleInput } from "../src/lib/run";

loadEnv();
const id = process.argv[2] ?? "la";
const apiKey = process.env.FIREWORKS_API_KEY;
if (!apiKey) throw new Error("Set FIREWORKS_API_KEY in .env");
const input = await loadSampleInput(id);
const t0 = Date.now();
const { result, recording } = await execute({
  input,
  mode: "live",
  apiKey,
  emit: (e) => {
    if (e.type === "stage") console.log(`[${e.stage}] ${e.detail}`);
    if (e.type === "warning") console.log(`  ! ${e.message}`);
    if (e.type === "ledger") console.log(`  nexus #${e.entry.id} ${e.entry.task.padEnd(6)} ${e.entry.label.padEnd(28)} → ${e.entry.servedModel ?? "-"} ${e.entry.ms}ms ${e.entry.status}${e.entry.notes.length ? " ↻ " + e.entry.notes.join("; ") : ""}`);
  },
});
await mkdir("data/recordings", { recursive: true });
await mkdir("data/results", { recursive: true });
if (recording) await writeFile(`data/recordings/${id}.recording.json`, JSON.stringify(recording, null, 1));
await writeFile(`data/results/${id}.result.json`, JSON.stringify(result, null, 1));
const s = result.summary;
console.log(`\nDone in ${((Date.now() - t0) / 1000).toFixed(1)}s: ${result.findings.length} findings (${result.findings.filter((f) => f.agreement === "agreed").length} confirmed, ${result.findings.filter((f) => f.agreement === "disputed").length} need you), ${result.messages.length} messages, ${result.issues.length} problems, ${s.calls} Nexus calls (${s.failedCalls} failed)`);
console.log("Models:", s.modelsServed, "Cost:", recording?.live?.costUsd);
console.log("First notice:", result.firstNotice, "Rejected:", result.rejected.length, "Warnings:", result.warnings.length);
