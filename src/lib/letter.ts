// The letter checker: a sentence may only cite provisions, exhibits and dates that are in the case,
// and may only quote text that exists in the statute corpus or the message thread. Anything else is
// removed and listed for the tenant, so the letter never carries a claim the case cannot back.
import { resolveStamp } from "./dates";
import { locate, type LawSection } from "./law";
import { norm } from "./text";
import type { LetterOut } from "./types";

export interface LetterAllowed {
  pinpoints: string[]; // e.g. "Cal. Civ. Code § 1941.1(a)(4)"
  exhibits: string[]; // e.g. "E3"
  dates: string[]; // YYYY-MM-DD
  sections: LawSection[];
  messageTexts: string[];
  asOf: string;
}

const ABBREV = /\b(Cal|Civ|Admin|Prop|Stat|Code|Apt|St|No|Mr|Ms|Mrs|Dr|N\.Y\.C|N\.Y|U\.S|a\.m|p\.m|e\.g|i\.e)\./g;

export function sentences(paragraph: string): string[] {
  const protectedText = paragraph.replace(ABBREV, (m) => m.replace(/\./g, "\u0000"));
  return protectedText
    .split(/(?<=[.!?]["”’)]?)\s+(?=["“(]?[A-Z0-9])/)
    .map((s) => s.replace(/\u0000/g, ".").trim())
    .filter(Boolean);
}

/** "§ 1941.1(a)(4)" -> "1941.1(a)(4)"; also "Section 1942" -> "1942". */
function citedSections(s: string): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/§§?\s*([0-9][0-9A-Za-z.-]*(?:\([0-9A-Za-z]+\))*)/g)) out.push(m[1].replace(/\.$/, ""));
  for (const m of s.matchAll(/\bSections?\s+([0-9][0-9.-]*[0-9](?:\([0-9A-Za-z]+\))*)/g)) out.push(m[1]);
  return out;
}

const MONTH_DATE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?/g;
const NUMERIC_DATE = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g;

export function checkSentence(s: string, allowed: LetterAllowed): string | null {
  const allowedSecs = allowed.pinpoints.map((p) => p.replace(/^.*§\s*/, ""));
  for (const c of citedSections(s)) {
    // a parent of an allowed pinpoint is fine ("§ 1941.1" when "§ 1941.1(a)(4)" is in the case)
    if (!allowedSecs.some((a) => a === c || a.startsWith(c + "("))) return `cites § ${c}, which is not among the provisions matched to this case`;
  }
  for (const m of s.matchAll(/\bE(\d{1,3})\b/g)) {
    if (!allowed.exhibits.includes(`E${m[1]}`)) return `refers to Exhibit E${m[1]}, which does not exist`;
  }
  for (const m of [...s.matchAll(MONTH_DATE), ...s.matchAll(NUMERIC_DATE)]) {
    const d = resolveStamp(m[0], allowed.asOf).date;
    if (!d || !allowed.dates.includes(d)) return `mentions the date "${m[0]}", which is not a date in this case`;
  }
  for (const m of s.matchAll(/["“]([^"”]{20,})["”]/g)) {
    const q = m[1];
    const inLaw = locate(q, allowed.sections) !== null;
    const inThread = allowed.messageTexts.some((t) => norm(t).includes(norm(q)));
    if (!inLaw && !inThread) return "quotes words that are not in the law or the message thread";
  }
  return null;
}

export function checkLetter(raw: { subject?: unknown; paragraphs?: unknown }, allowed: LetterAllowed): LetterOut {
  const removed: LetterOut["removed"] = [];
  const paragraphs: string[] = [];
  for (const p of Array.isArray(raw.paragraphs) ? raw.paragraphs : []) {
    if (typeof p !== "string") continue;
    const clean = p.replace(/\\"/g, "'").replace(/\s+/g, " ").trim(); // models sometimes leave JSON escapes in quoted law
    const kept = sentences(clean).filter((s) => {
      const why = checkSentence(s, allowed);
      if (why) removed.push({ sentence: s, reason: why });
      return !why;
    });
    if (kept.length) paragraphs.push(kept.join(" "));
  }
  const subject = typeof raw.subject === "string" && raw.subject.trim() ? raw.subject.trim() : "Request for repairs";
  return { subject: checkSentence(subject, allowed) ? "Request for repairs" : subject, paragraphs, removed };
}
