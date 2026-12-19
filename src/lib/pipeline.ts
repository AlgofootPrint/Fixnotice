// The case pipeline. Nexus does the looking and the wording; code does the checking, the dates and the law.
import { addDays, checkHeat, clocks as computeClocks, type HeatCheck, type HeatReading } from "./clocks";
import { resolveStamp, sameStamp } from "./dates";
import { checkLetter } from "./letter";
import type { ContentPart, NexusClient } from "./nexus";
import { CONDITIONS, CONDITION_LABEL, PACKS, PROVISIONS, provisionsFor, type Condition } from "./packs";
import { DATES_SYSTEM, LAW_SYSTEM, LETTER_SYSTEM, LOOK_SYSTEM, THREAD_SYSTEM, VERIFY_SYSTEM, lawUser, lookUser, threadUser, verifyUser } from "./prompts";
import type { WeatherHour } from "./replay";
import { clip, norm, parseJsonObject } from "./text";
import type { Agreement, CaseEvent, CaseInput, CaseResult, Finding, Issue, Message, RejectedClaim, Severity, ThreadFact } from "./types";

export interface WeatherSource {
  /** Hourly outdoor temperatures (°F) covering the given local date-times, or null if unavailable. */
  hours(at: string[]): Promise<{ hours: WeatherHour[]; source: string; place: string } | null>;
}

export interface CaseOptions {
  input: CaseInput;
  client: NexusClient;
  weather: WeatherSource | null;
  emit: (e: CaseEvent) => void;
  drill?: string | null;
  recordedLive?: CaseResult["summary"]["recordedLive"];
}

type Kind = CaseResult["exhibits"][number]["kind"];
const KINDS: Kind[] = ["defect", "message_screenshot", "document", "other"];
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
const str = (v: unknown, n = 400): string | null => (typeof v === "string" && v.trim() ? clip(v.trim(), n) : null);
const image = (url: string): ContentPart => ({ type: "image_url", image_url: { url } });
const text = (t: string): ContentPart => ({ type: "text", text: t });

interface Look {
  kind: Kind;
  findings: { condition: Condition; observed: string; where: string | null; severity: Severity; confidence: Finding["confidence"]; reading: string | null }[];
  messages: { sender: Message["sender"]; stamp: string | null; text: string }[];
}

function parseLook(content: string): Look {
  const o = parseJsonObject(content) as Record<string, unknown>;
  const kind = pick(o.kind, KINDS, "other");
  const findings = (Array.isArray(o.findings) ? o.findings : []).flatMap((f: Record<string, unknown>) => {
    const observed = str(f?.observed, 300);
    if (!observed) return [];
    return [{
      condition: pick(f.condition, CONDITIONS, "other"),
      observed,
      where: str(f.where, 80),
      severity: pick(f.severity, ["minor", "moderate", "severe"] as const, "moderate"),
      confidence: pick(f.confidence, ["high", "medium", "low"] as const, "medium"),
      reading: str(f.reading, 20),
    }];
  });
  const messages = (Array.isArray(o.messages) ? o.messages : []).flatMap((m: Record<string, unknown>) => {
    const t = str(m?.text, 2000);
    return t ? [{ sender: pick(m.sender, ["tenant", "landlord", "unknown"] as const, "unknown"), stamp: str(m.stamp, 60), text: t }] : [];
  });
  if (!Array.isArray(o.findings) && !Array.isArray(o.messages)) throw new Error("missing findings/messages");
  return { kind, findings: kind === "defect" ? findings : [], messages: kind === "message_screenshot" ? messages : [] };
}

/** "58°F" -> 58; "14.5 °C" -> 58.1; anything else -> null. */
export function readingToF(reading: string | null): number | null {
  if (!reading) return null;
  const m = /(-?\d+(?:\.\d+)?)\s*°?\s*([FC])\b/i.exec(reading);
  if (!m) return null;
  const v = Number(m[1]);
  return m[2].toUpperCase() === "F" ? v : Math.round((v * 9) / 5 + 32);
}

export async function runCase({ input, client, weather, emit, drill = null, recordedLive = null }: CaseOptions): Promise<CaseResult> {
  const t0 = Date.now();
  const pack = PACKS[input.pack];
  const warnings: string[] = [];
  const rejected: RejectedClaim[] = [];
  const warn = (m: string) => {
    warnings.push(m);
    emit({ type: "warning", message: m });
  };
  const hint = `The tenant is ${input.tenant.name || "the phone's owner"}; the landlord is ${input.landlord.name || "the other party"}.`;

  // ---------- 1. look at every image (in parallel) ----------
  emit({ type: "stage", stage: "look", detail: `Looking at ${input.files.length} image${input.files.length === 1 ? "" : "s"} with Nexus Auto` });
  let done = 0;
  const looks = await Promise.all(
    input.files.map(async (f) => {
      const res = await client.chat(
        { task: "look", label: `look ${f.id}`, maxTokens: 2500, reasoning: "none", messages: [{ role: "system", content: LOOK_SYSTEM }, { role: "user", content: [text(lookUser(hint)), image(f.image)] }] },
        parseLook,
      );
      emit({ type: "progress", stage: "look", done: ++done, total: input.files.length });
      if (!res) warn(`Exhibit ${f.id} (${f.name}) could not be analysed after retries; it is kept in the log but has no findings.`);
      return res?.value ?? null;
    }),
  );

  const exhibits: CaseResult["exhibits"] = input.files.map((f, i) => {
    const { image: _image, ...meta } = f;
    void _image;
    return { ...meta, kind: looks[i]?.kind ?? "other" };
  });
  const findings: Finding[] = [];
  const messages: Message[] = [];
  const photoReadings: HeatReading[] = [];
  input.files.forEach((f, i) => {
    const look = looks[i];
    if (!look) return;
    for (const x of look.findings) {
      const finding: Finding = { id: `F${findings.length + 1}`, fileId: f.id, condition: x.condition, observed: x.observed, where: x.where, severity: x.severity, confidence: x.confidence, agreement: "unchecked", secondLook: null };
      findings.push(finding);
      const tempF = readingToF(x.reading);
      if (tempF !== null && f.takenAt) photoReadings.push({ at: f.takenAt, indoorF: tempF });
    }
    const ref = f.takenAt?.slice(0, 10) ?? input.asOf;
    for (const m of look.messages) {
      const r = resolveStamp(m.stamp, ref);
      messages.push({ id: `M${messages.length + 1}`, fileId: f.id, sender: m.sender, stamp: m.stamp, date: r.date, dateAgreement: "unchecked", text: m.text });
    }
  });
  for (const f of findings) emit({ type: "finding", finding: f });

  // ---------- 2. second looks: every finding, and every screenshot's date stamps ----------
  const screenshots = input.files.filter((f) => messages.some((m) => m.fileId === f.id));
  emit({ type: "stage", stage: "verify", detail: `Second look at ${findings.length} finding${findings.length === 1 ? "" : "s"} and the date stamps on ${screenshots.length} screenshot${screenshots.length === 1 ? "" : "s"}, in separate calls` });
  done = 0;
  const totalVerify = findings.length + screenshots.length;
  const fileById = new Map(input.files.map((f) => [f.id, f]));
  await Promise.all([
    ...findings.map(async (fd) => {
      const res = await client.chat(
        { task: "verify", label: `second look ${fd.id} (${fd.fileId})`, maxTokens: 600, reasoning: "none", messages: [{ role: "system", content: VERIFY_SYSTEM }, { role: "user", content: [text(verifyUser(fd.condition, fd.where)), image(fileById.get(fd.fileId)!.image)] }] },
        (c) => {
          const o = parseJsonObject(c) as Record<string, unknown>;
          return { visible: pick(o.visible, ["yes", "no", "unsure"] as const, "unsure"), what: str(o.what, 300) };
        },
      );
      fd.agreement = !res ? "unchecked" : res.value.visible === "yes" ? "agreed" : "disputed";
      fd.secondLook = res?.value.what ?? null;
      emit({ type: "progress", stage: "verify", done: ++done, total: totalVerify });
    }),
    ...screenshots.map(async (f) => {
      const res = await client.chat(
        { task: "dates", label: `date stamps ${f.id}`, maxTokens: 600, reasoning: "none", messages: [{ role: "system", content: DATES_SYSTEM }, { role: "user", content: [text("Screenshot:"), image(f.image)] }] },
        (c) => {
          const o = parseJsonObject(c) as Record<string, unknown>;
          if (!Array.isArray(o.stamps)) throw new Error("missing stamps");
          return o.stamps.filter((s): s is string => typeof s === "string");
        },
      );
      for (const m of messages.filter((x) => x.fileId === f.id)) {
        m.dateAgreement = !res || !m.stamp ? "unchecked" : res.value.some((s) => sameStamp(m.stamp, s)) ? "agreed" : "disputed";
      }
      emit({ type: "progress", stage: "verify", done: ++done, total: totalVerify });
    }),
  ]);
  for (const f of findings.filter((x) => x.agreement === "disputed")) {
    rejected.push({ where: "verify", claim: `${f.id}: ${f.observed}`, reason: `A second, independent look did not confirm it${f.secondLook ? ` ("${f.secondLook}")` : ""}. Kept out of the letter until you confirm it.` });
  }
  for (const m of messages.filter((x) => x.dateAgreement === "disputed")) {
    warn(`The date stamp on message ${m.id} ("${m.stamp}") was read differently the second time, so it is not used for any legal clock.`);
  }
  for (const m of messages) emit({ type: "message", message: m });

  // ---------- 3. the thread: notices and landlord replies ----------
  const confirmed = findings.filter((f) => f.agreement === "agreed");
  const conditions = [...new Set(confirmed.map((f) => f.condition))];
  let thread: ThreadFact[] = [];
  if (messages.length) {
    emit({ type: "stage", stage: "thread", detail: `Reading the ${messages.length}-message thread for notices and promises` });
    const res = await client.chat(
      { task: "thread", label: "thread", maxTokens: 2500, reasoning: "none", messages: [{ role: "system", content: THREAD_SYSTEM }, { role: "user", content: threadUser(messages.map((m) => ({ id: m.id, sender: m.sender, date: m.date, text: m.text })), conditions) }] },
      (c) => {
        const o = parseJsonObject(c) as Record<string, unknown>;
        if (!Array.isArray(o.facts)) throw new Error("missing facts");
        return o.facts as Record<string, unknown>[];
      },
    );
    if (!res) warn("The message thread could not be read after retries; notices and promises are missing.");
    for (const f of res?.value ?? []) {
      const msg = messages.find((m) => m.id === f.messageId);
      const quote = str(f.quote, 400);
      if (!msg || !quote) continue;
      if (!norm(msg.text).includes(norm(quote))) {
        rejected.push({ where: "thread", claim: `${msg.id}: "${quote}"`, reason: "These words are not in that message." });
        continue;
      }
      const kind = pick(f.kind, ["notice", "promise", "refusal", "blame", "entry", "other"] as const, "other");
      if (kind === "notice" && msg.sender === "landlord") {
        rejected.push({ where: "thread", claim: `${msg.id}: "${quote}"`, reason: "Labelled a tenant notice, but the landlord sent this message." });
        continue;
      }
      thread.push({ messageId: msg.id, kind, conditions: (Array.isArray(f.conditions) ? f.conditions : []).filter((c): c is Condition => (CONDITIONS as readonly string[]).includes(c as string)), quote });
    }
    const order = new Map(messages.map((m, i) => [m.id, i]));
    thread = thread.sort((a, b) => order.get(a.messageId)! - order.get(b.messageId)!);
  }
  const usableNotices = thread
    .filter((t) => t.kind === "notice")
    .map((t) => ({ t, m: messages.find((m) => m.id === t.messageId)! }))
    .filter(({ m }) => m.date && m.dateAgreement !== "disputed")
    .sort((a, b) => a.m.date!.localeCompare(b.m.date!));
  const firstNotice = usableNotices[0] ? { date: usableNotices[0].m.date!, messageId: usableNotices[0].m.id } : null;
  if (thread.some((t) => t.kind === "notice") && !firstNotice) warn("A notice to the landlord was found, but its date could not be confirmed, so the legal clocks have not started.");

  // ---------- 4. the law for each confirmed condition ----------
  const byCondition = new Map<Condition, Finding[]>();
  for (const f of confirmed) if (f.condition !== "other") byCondition.set(f.condition, [...(byCondition.get(f.condition) ?? []), f]);
  const unclassified = confirmed.filter((f) => f.condition === "other");
  if (unclassified.length) warn(`${unclassified.length} finding${unclassified.length === 1 ? "" : "s"} did not fit a known housing condition (${unclassified.map((f) => f.id).join(", ")}); shown in the evidence log but kept out of the letter.`);
  emit({ type: "stage", stage: "law", detail: `Matching ${byCondition.size} confirmed problem${byCondition.size === 1 ? "" : "s"} to ${pack.name} law` });
  const issues: Issue[] = await Promise.all(
    [...byCondition.entries()].map(async ([condition, fs]) => {
      const candidates = provisionsFor(input.pack, condition);
      const noticed = usableNotices.find(({ t }) => t.conditions.includes(condition));
      const issue: Issue = { condition, findingIds: fs.map((f) => f.id), exhibits: [...new Set(fs.map((f) => f.fileId))], provisions: [], noticedOn: noticed?.m.date ?? null };
      if (!candidates.length) return issue;
      const res = await client.chat(
        { task: "law", label: `law: ${condition}`, maxTokens: 1500, reasoning: "none", messages: [{ role: "system", content: LAW_SYSTEM }, { role: "user", content: lawUser(CONDITION_LABEL[condition], fs.map((f) => f.observed), candidates.map((p) => ({ id: p.id, cite: p.pinpoint, text: p.quote, ...(p.note ? { note: p.note } : {}) }))) }] },
        (c) => {
          const o = parseJsonObject(c) as Record<string, unknown>;
          if (!Array.isArray(o.chosen)) throw new Error("missing chosen");
          return o.chosen as Record<string, unknown>[];
        },
      );
      for (const ch of res?.value ?? []) {
        const id = typeof ch.id === "string" ? ch.id : "";
        if (!candidates.some((p) => p.id === id)) {
          rejected.push({ where: "law", claim: `${CONDITION_LABEL[condition]}: "${id}"`, reason: "Not one of the provisions offered for this problem; ignored." });
          continue;
        }
        if (!issue.provisions.some((p) => p.id === id)) issue.provisions.push({ id, why: str(ch.why, 240) ?? "", chosenBy: "model" });
      }
      if (!issue.provisions.length) {
        if (res) warn(`For "${CONDITION_LABEL[condition]}" Nexus chose no provision; all ${candidates.length} listed for it are shown instead.`);
        issue.provisions = candidates.map((p) => ({ id: p.id, why: "", chosenBy: "fallback" as const }));
      }
      return issue;
    }),
  );
  const conditionOrder = (c: Condition) => CONDITIONS.indexOf(c);
  issues.sort((a, b) => conditionOrder(a.condition) - conditionOrder(b.condition));

  // ---------- 5. clocks and the heat rule (code) ----------
  emit({ type: "stage", stage: "clocks", detail: firstNotice ? `First written notice: ${firstNotice.date}. Computing the legal clocks.` : "No dated notice to the landlord yet: the clocks will start when you send one." });
  const clockList = computeClocks({ pack: input.pack, asOf: input.asOf, firstNotice: firstNotice?.date ?? null });
  const readings = [...input.heatLog, ...photoReadings].sort((a, b) => a.at.localeCompare(b.at));
  let heat: HeatCheck[] = [];
  let weatherMeta: CaseResult["weather"] = null;
  if (input.pack === "nyc" && readings.length) {
    const w = weather ? await weather.hours(readings.map((r) => r.at)).catch(() => null) : null;
    if (w) weatherMeta = { source: w.source, place: w.place };
    else if (weather) warn("Outdoor temperatures could not be fetched; daytime readings below 68°F are marked as depending on the outside temperature.");
    heat = readings.map((r) => checkHeat({ ...r, outdoorF: r.outdoorF ?? w?.hours.find((h) => h.at === r.at.slice(0, 13) + ":00")?.tempF ?? null }));
  }

  const failing = heat.filter((h) => h.verdict === "below_minimum");
  if (failing.length) {
    const ids = [...new Set(failing.map((h) => h.provisionId))].sort();
    const noticed = usableNotices.find(({ t }) => t.conditions.includes("no_heat"));
    let issue = issues.find((i) => i.condition === "no_heat");
    if (!issue) {
      issue = { condition: "no_heat", findingIds: [], exhibits: [], provisions: [], noticedOn: noticed?.m.date ?? null };
      issues.unshift(issue);
    }
    issue.heatLog = true;
    for (const id of ids) {
      const n = failing.filter((h) => h.provisionId === id).length;
      if (!issue.provisions.some((p) => p.id === id)) issue.provisions.push({ id, why: `${n} logged reading${n === 1 ? "" : "s"} below this minimum (checked in code against the hourly outdoor temperature).`, chosenBy: "code" });
    }
    issues.sort((a, b) => conditionOrder(a.condition) - conditionOrder(b.condition));
  }

  // ---------- 6. the letter (Nexus writes, code checks) ----------
  let letter: CaseResult["letter"] = null;
  const respondBy = addDays(input.asOf, 7);
  if (issues.length) {
    emit({ type: "stage", stage: "letter", detail: "Drafting the repair letter; every citation, exhibit and date in it is checked" });
    const promises = thread.filter((t) => t.kind !== "notice" && t.kind !== "other");
    const facts = {
      tenant: input.tenant.name || "the tenant",
      landlord: input.landlord.name || "the landlord",
      address: input.tenant.address || null,
      today: input.asOf,
      respond_by: respondBy,
      problems: issues.map((i) => ({
        problem: CONDITION_LABEL[i.condition],
        what_photos_show: i.findingIds.map((id) => findings.find((f) => f.id === id)!.observed),
        exhibits: i.heatLog ? [...i.exhibits, "heat log"] : i.exhibits,
        first_reported_on: i.noticedOn,
        citations: i.provisions.map((p) => {
          const pr = PROVISIONS.find((x) => x.id === p.id)!;
          return { cite: pr.pinpoint, text: pr.quote };
        }),
      })),
      earlier_notices: usableNotices.map(({ t, m }) => ({ date: m.date, words: t.quote })),
      landlord_replies: promises.map((t) => ({ date: messages.find((m) => m.id === t.messageId)?.date ?? null, kind: t.kind, words: t.quote })),
      heat_log_readings_below_minimum: failing.map((h) => h.plain),
    };
    const res = await client.chat(
      { task: "letter", label: "letter", maxTokens: 3000, reasoning: "none", messages: [{ role: "system", content: LETTER_SYSTEM }, { role: "user", content: `Facts:\n${JSON.stringify(facts, null, 1)}` }] },
      (c) => {
        const o = parseJsonObject(c) as Record<string, unknown>;
        if (!Array.isArray(o.paragraphs)) throw new Error("missing paragraphs");
        return o;
      },
    );
    if (!res) warn("The letter could not be drafted after retries. Everything else in the case file is complete.");
    else {
      const dates = new Set<string>([input.asOf, respondBy]);
      for (const m of messages) if (m.date) dates.add(m.date);
      for (const c of clockList) for (const d of [c.start, c.end]) if (d) dates.add(d);
      for (const f of input.files) if (f.takenAt) dates.add(f.takenAt.slice(0, 10));
      for (const h of heat) dates.add(h.reading.at.slice(0, 10));
      letter = checkLetter(res.value, {
        pinpoints: issues.flatMap((i) => i.provisions.map((p) => PROVISIONS.find((x) => x.id === p.id)!.pinpoint)),
        exhibits: input.files.map((f) => f.id),
        dates: [...dates],
        sections: pack.sections,
        messageTexts: messages.map((m) => m.text),
        asOf: input.asOf,
      });
      for (const r of letter.removed) rejected.push({ where: "letter", claim: r.sentence, reason: `Removed from the letter: it ${r.reason}.` });
    }
  }

  const modelsServed: Record<string, number> = {};
  for (const e of client.ledger) if (e.servedModel) modelsServed[e.servedModel] = (modelsServed[e.servedModel] ?? 0) + 1;
  const result: CaseResult = {
    pack: input.pack,
    asOf: input.asOf,
    tenant: input.tenant,
    landlord: input.landlord,
    exhibits,
    findings,
    messages,
    thread,
    firstNotice,
    issues,
    clocks: clockList,
    heat,
    weather: weatherMeta,
    letter,
    rejected,
    warnings,
    ledger: client.ledger,
    summary: {
      mode: client.transport.mode,
      drill,
      wallMs: Date.now() - t0,
      calls: client.ledger.length,
      failedCalls: client.ledger.filter((e) => e.status === "failed").length,
      modelsServed,
      recordedLive,
    },
  };
  emit({ type: "stage", stage: "done", detail: `${findings.length} findings, ${issues.length} confirmed problems, ${client.ledger.length} Nexus calls` });
  emit({ type: "result", result });
  return result;
}

export const agreementLabel: Record<Agreement, string> = { agreed: "confirmed by a second look", disputed: "not confirmed: needs you", unchecked: "not checked" };
