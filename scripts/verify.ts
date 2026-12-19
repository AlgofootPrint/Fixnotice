// Keyless verification: replay each recorded Nexus run, recompute everything locally, check it against
// the stored live result and against the evidence and statutes themselves, then run every failure drill.
// Exit code 0 = all checks pass. Usage: npm run verify
import { readFile } from "node:fs/promises";
import { locate } from "../src/lib/law";
import { checkSentence } from "../src/lib/letter";
import { PACKS, PROVISIONS } from "../src/lib/packs";
import { DRILLS, type Drill } from "../src/lib/replay";
import { caseSha, execute, loadRecording, loadSampleInput, sha256 } from "../src/lib/run";
import { SAMPLES } from "../src/lib/samples";
import { norm } from "../src/lib/text";
import type { CaseResult } from "../src/lib/types";

const checks: [string, boolean, string][] = [];
const ok = (name: string, pass: boolean, detail = "") => checks.push([name, pass, detail]);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

for (const s of SAMPLES) {
  const recording = await loadRecording(s.id);
  if (!recording) {
    ok(`[${s.id}] recording exists`, false, `run "npm run live -- ${s.id}" with a key first`);
    continue;
  }
  const stored = JSON.parse(await readFile(`data/results/${s.id}.result.json`, "utf8")) as CaseResult;
  const input = await loadSampleInput(s.id);
  const { result } = await execute({ input, mode: "replay", recording, emit: () => {} });
  const t = `[${s.id}]`;

  ok(`${t} recording was made from these exact files`, recording.inputSha === caseSha(input), recording.inputSha.slice(0, 16) + "…");
  ok(`${t} every Nexus call answered from the recording`, result.summary.failedCalls === 0, `${result.summary.calls} calls`);
  ok(`${t} same findings and second-look verdicts as live`, same(result.findings, stored.findings), `${result.findings.length} findings`);
  ok(`${t} same transcription, dates and thread as live`, same([result.messages, result.thread, result.firstNotice], [stored.messages, stored.thread, stored.firstNotice]), `${result.messages.length} messages`);
  ok(`${t} same issues, clocks, heat checks and letter as live`, same([result.issues, result.clocks, result.heat, result.letter], [stored.issues, stored.clocks, stored.heat, stored.letter]));
  {
    const live = result.summary.recordedLive;
    const cost = stored.ledger.reduce((a, e) => a + (e.costUsd ?? 0), 0);
    ok(`${t} recorded live timing and cost match the stored run`, !!live && live.wallMs === stored.summary.wallMs && Math.abs((live.costUsd ?? 0) - cost) < 1e-6, live ? `${(live.wallMs / 1000).toFixed(1)}s, ${live.calls} calls, $${live.costUsd}` : "missing");
  }

  // Independent of the pipeline:
  const hashes = await Promise.all(s.files.map(async (f) => sha256(new Uint8Array(await readFile(`public/samples/${s.id}/${f.file}`)))));
  ok(`${t} every exhibit hash matches the file on disk`, result.exhibits.every((e, i) => e.sha256 === hashes[i]), `${hashes.length} files`);
  const quotesOk = result.thread.every((f) => norm(result.messages.find((m) => m.id === f.messageId)!.text).includes(norm(f.quote)));
  ok(`${t} every thread quote is in its message`, quotesOk, `${result.thread.length} facts`);
  const provs = result.issues.flatMap((i) => i.provisions.map((p) => PROVISIONS.find((x) => x.id === p.id)));
  ok(`${t} every cited provision is curated, in this pack, and its quote is in the statute text`, provs.every((p) => p && p.pack === s.pack && locate(p.quote, PACKS[s.pack].sections)?.pinpoint === p.pinpoint), `${provs.length} provisions`);
  const confirmedOnly = result.issues.every((i) => i.findingIds.every((id) => result.findings.find((f) => f.id === id)?.agreement === "agreed"));
  ok(`${t} issues rest only on findings a second look confirmed`, confirmedOnly);
  if (result.letter) {
    const allowed = {
      pinpoints: provs.map((p) => p!.pinpoint),
      exhibits: result.exhibits.map((e) => e.id),
      dates: [...new Set([result.asOf, ...result.messages.map((m) => m.date), ...result.clocks.flatMap((c) => [c.start, c.end]), ...s.files.map((f) => f.takenAt.slice(0, 10)), ...result.heat.map((h) => h.reading.at.slice(0, 10)), new Date(Date.parse(result.asOf) + 7 * 864e5).toISOString().slice(0, 10)].filter((d): d is string => !!d))],
      sections: PACKS[s.pack].sections,
      messageTexts: result.messages.map((m) => m.text),
      asOf: result.asOf,
    };
    const bad = result.letter.paragraphs.flatMap((p) => p.split(/(?<=[.!?]["”’)]?)\s+(?=["“(]?[A-Z0-9])/)).filter((x) => checkSentence(x, allowed));
    ok(`${t} every sentence of the final letter passes the checker again`, bad.length === 0, bad[0] ?? `${result.letter.paragraphs.length} paragraphs`);
  }

  // Drills: each fault must be caught and visible, never silently absorbed.
  for (const drill of Object.keys(DRILLS) as Drill[]) {
    const r = await execute({ input, mode: "replay", recording, drill, emit: () => {} }).then((x) => x.result).catch((e: Error) => e);
    if (r instanceof Error) {
      ok(`${t} drill ${drill}`, false, r.message);
      continue;
    }
    const caught: Record<Drill, () => [boolean, string]> = {
      "second-look-disagrees": () => [r.findings.some((f) => f.agreement === "disputed") && r.rejected.some((x) => x.where === "verify"), `${r.findings.filter((f) => f.agreement === "disputed").length} held for the tenant`],
      "misread-date": () => [r.messages.some((m) => m.dateAgreement === "disputed") && r.warnings.some((w) => /date stamp/.test(w)), "date excluded from clocks"],
      "invented-law": () => [r.rejected.some((x) => x.where === "law" && /1950\.5/.test(x.claim)) && !r.issues.some((i) => i.provisions.some((p) => p.id.includes("1950"))), "unoffered provision ignored"],
      "letter-overreach": () => [r.rejected.some((x) => x.where === "letter") && !(r.letter?.paragraphs.join(" ") ?? "").includes("1950.5"), `${r.letter?.removed.length ?? 0} sentence(s) removed`],
      "malformed-json": () => [r.ledger.some((e) => e.status === "failed") && r.warnings.length > 0, r.warnings[0]?.slice(0, 60) ?? ""],
      "invented-quote": () => [r.rejected.some((x) => x.where === "thread" && /by Friday/.test(x.claim)) && !r.thread.some((f) => /by Friday/.test(f.quote)), "fabricated landlord quote rejected"],
      "rate-limit": () => [r.summary.failedCalls === 0 && r.ledger.some((e) => e.attempts > 1), "recovered after backoff"],
      "nexus-down": () => [r.summary.failedCalls === r.summary.calls && r.warnings.length > 0, `${r.warnings.length} warnings`],
      "bad-key": () => [r.summary.failedCalls > 0 && r.ledger.every((e) => e.attempts === 1 || e.status !== "failed"), "no pointless retries"],
    };
    const [pass, detail] = caught[drill]();
    ok(`${t} drill ${drill}: caught`, pass, detail);
  }
}

let failed = 0;
for (const [name, pass, detail] of checks) {
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}
console.log(`\n${checks.length - failed}/${checks.length} checks passed.`);
process.exit(failed ? 1 : 0);
