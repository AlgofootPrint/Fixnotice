// Resolving message time stamps ("Tue, Nov 3, 9:14 AM", "11/20/26", "Yesterday") to calendar dates.
// Done in code so a model can never move a legal deadline by misreading or inventing a year.
import { addDays } from "./clocks";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const iso = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
};
/** A date without a year is the latest such date on or before the reference date. */
const withoutYear = (m: number, d: number, ref: string) => {
  const y = Number(ref.slice(0, 4));
  const same = iso(y, m, d);
  return same && same <= ref ? same : iso(y - 1, m, d);
};

export interface Resolved {
  date: string | null;
  how: "explicit" | "year inferred" | "relative" | "unresolved";
}

/**
 * @param stamp text as shown on screen
 * @param ref the date the screenshot was taken (or the case date): resolves "Today", "Yesterday", weekdays and missing years
 */
export function resolveStamp(stamp: string | null, ref: string): Resolved {
  if (!stamp) return { date: null, how: "unresolved" };
  const s = stamp.toLowerCase().replace(/[,.]/g, " ").replace(/\s+/g, " ").trim();
  let m: RegExpExecArray | null;
  if ((m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s))) return { date: iso(+m[1], +m[2], +m[3]), how: "explicit" };
  if ((m = /\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/.exec(s))) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return { date: iso(y, +m[1], +m[2]), how: "explicit" }; // US month/day/year
  }
  const monthRe = new RegExp(`\\b(${MONTHS.join("|")})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s+(\\d{4}))?`);
  if ((m = monthRe.exec(s))) {
    const mo = MONTHS.indexOf(m[1]) + 1;
    if (m[3]) return { date: iso(+m[3], mo, +m[2]), how: "explicit" };
    return { date: withoutYear(mo, +m[2], ref), how: "year inferred" };
  }
  if ((m = /\b(\d{1,2})\/(\d{1,2})\b/.exec(s))) return { date: withoutYear(+m[1], +m[2], ref), how: "year inferred" };
  if (/\btoday\b/.test(s)) return { date: ref, how: "relative" };
  if (/\byesterday\b/.test(s)) return { date: addDays(ref, -1), how: "relative" };
  const day = DAYS.findIndex((d) => new RegExp(`\\b${d}`).test(s));
  if (day >= 0) {
    const refDay = new Date(`${ref}T00:00:00Z`).getUTCDay();
    const back = (refDay - day + 7) % 7 || 7; // a bare weekday is within the last week, not today
    return { date: addDays(ref, -back), how: "relative" };
  }
  return { date: null, how: "unresolved" };
}

/** Loose comparison of two renderings of the same stamp (spacing, punctuation and case ignored). */
export function sameStamp(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const n = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const x = n(a);
  const y = n(b);
  return x.length > 0 && (x === y || (x.length >= 4 && y.includes(x)) || (y.length >= 4 && x.includes(y)));
}
