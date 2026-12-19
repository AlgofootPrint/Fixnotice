// Legal clocks and the NYC heat rule, computed in code (never by a model).
// Each result names the provision it implements; the UI shows that provision's exact text beside it.
import type { PackId } from "./law";

/** Calendar date "YYYY-MM-DD" plus n days (UTC arithmetic on dates only, so time zones cannot shift a day). */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function addYears(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y + n, m - 1, d));
  if (t.getUTCMonth() !== m - 1) t.setUTCDate(0); // Feb 29 + 1 year -> Feb 28
  return t.toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export type ClockStatus = "running" | "passed" | "waiting";
export interface Clock {
  id: string;
  label: string;
  provisionIds: string[];
  start: string | null; // date the clock starts
  end: string | null; // last day of the window (or the day the presumption begins)
  status: ClockStatus;
  daysLeft: number | null; // days until `end` (negative = passed)
  plain: string; // one sentence, plain English, with the dates in it
}

export interface ClockInput {
  pack: PackId;
  asOf: string; // today's date, YYYY-MM-DD
  firstNotice: string | null; // date the landlord was first notified in writing
  inspectionNotice?: string | null; // CA: date an inspector's written notice was served on the landlord
}

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

function clock(id: string, label: string, provisionIds: string[], start: string | null, end: string | null, asOf: string, plain: (s: { start: string; end: string; left: number }) => string, waiting: string): Clock {
  if (!start || !end) return { id, label, provisionIds, start, end, status: "waiting", daysLeft: null, plain: waiting };
  const left = daysBetween(asOf, end);
  return { id, label, provisionIds, start, end, status: left >= 0 ? "running" : "passed", daysLeft: left, plain: plain({ start, end, left }) };
}

export function clocks(input: ClockInput): Clock[] {
  const { pack, asOf, firstNotice } = input;
  if (pack === "ca") {
    // § 1942(b): acting "after the 30th day following notice" is presumed reasonable -> day 31 onward.
    const reasonable = firstNotice ? addDays(firstNotice, 30) : null;
    const retaliation = firstNotice ? addDays(firstNotice, 180) : null;
    const inspected = input.inspectionNotice ?? null;
    return [
      clock("ca-reasonable-time", "Reasonable time to repair", ["ca-30-days", "ca-repair-deduct"], firstNotice, reasonable, asOf,
        ({ start, end, left }) => left >= 0
          ? `Notice was given on ${fmt(start)}. The 30th day after notice is ${fmt(end)}; after that, a repair-and-deduct is presumed to come after a reasonable time (${left} day${left === 1 ? "" : "s"} to go).`
          : `Notice was given on ${fmt(start)}. The 30th day after notice was ${fmt(end)}, ${-left} day${left === -1 ? "" : "s"} ago, so a repair-and-deduct now is presumed to come after a reasonable time.`,
        "Starts when the landlord is notified. Send written notice and keep a copy: Tenantable drafts it for you."),
      clock("ca-retaliation", "Protection from retaliation", ["ca-retaliation", "ca-retaliation-notice"], firstNotice, retaliation, asOf,
        ({ start, end, left }) => left >= 0
          ? `For 180 days after your notice of ${fmt(start)} (through ${fmt(end)}, ${left} days left), the landlord may not evict you, raise the rent or cut services in retaliation, if you are not behind on rent.`
          : `The 180-day window after your notice of ${fmt(start)} ended on ${fmt(end)}. A new good-faith notice or complaint starts a new one (once in any 12 months).`,
        "Starts on the date of your good-faith notice to the landlord."),
      clock("ca-no-rent", "Rent cannot be demanded (after an inspection)", ["ca-no-rent"], inspected, inspected ? addDays(inspected, 35) : null, asOf,
        ({ start, end, left }) => left >= 0
          ? `An inspector notified the landlord on ${fmt(start)}. If the conditions are still not fixed 35 days later (${fmt(end)}), without good cause, the landlord may not demand or collect rent until they are.`
          : `An inspector notified the landlord on ${fmt(start)}; the 35 days ended on ${fmt(end)}. If the conditions are still not fixed without good cause, the landlord may not demand or collect rent.`,
        `Starts only after a housing inspector inspects and notifies the landlord in writing. Ask ${"your city or county code enforcement office"} for an inspection.`),
    ];
  }
  const presumption = firstNotice ? addYears(firstNotice, 1) : null;
  return [
    clock("nyc-retaliation", "Presumption of retaliation", ["nyc-retaliation", "nyc-retaliation-year"], firstNotice, presumption, asOf,
      ({ start, end, left }) => left >= 0
        ? `If the landlord moves to evict you or substantially change your tenancy within one year of your good-faith complaint of ${fmt(start)} (through ${fmt(end)}), the law presumes it is retaliation and the landlord must prove otherwise.`
        : `The one-year presumption after your complaint of ${fmt(start)} ended on ${fmt(end)}. A new good-faith complaint starts a new one.`,
      "Starts on the date of your good-faith complaint to the landlord or to HPD/311."),
  ];
}

// ---------------- NYC heat rule (§ 27-2029(a)) ----------------

export interface HeatReading {
  at: string; // local date-time "YYYY-MM-DDTHH:MM" in the apartment's time zone
  indoorF: number;
  outdoorF?: number | null; // hourly outdoor temperature for that hour, if known
}
export type HeatVerdict = "below_minimum" | "meets_minimum" | "depends_on_outdoor" | "out_of_season";
export interface HeatCheck {
  reading: HeatReading;
  period: "day" | "night";
  minimumF: number | null;
  verdict: HeatVerdict;
  provisionId: "nyc-heat-day" | "nyc-heat-night";
  plain: string;
}

export function checkHeat(r: HeatReading): HeatCheck {
  const [date, time] = r.at.split("T");
  const month = Number(date.slice(5, 7));
  const hour = Number(time.slice(0, 2));
  const day = hour >= 6 && hour < 22;
  const provisionId = day ? "nyc-heat-day" : "nyc-heat-night";
  const period = day ? "day" : "night";
  const when = new Date(`${r.at}:00Z`).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  if (month > 5 && month < 10) {
    return { reading: r, period, minimumF: null, verdict: "out_of_season", provisionId, plain: `${when}: outside heat season (October 1 – May 31); the heat rule does not apply.` };
  }
  if (!day) {
    const below = r.indoorF < 62;
    return { reading: r, period, minimumF: 62, verdict: below ? "below_minimum" : "meets_minimum", provisionId,
      plain: `${when} (night): ${r.indoorF}°F inside; the minimum from 10 p.m. to 6 a.m. is 62°F${below ? `, so it was ${62 - r.indoorF}°F short.` : "."}` };
  }
  if (r.outdoorF == null) {
    return { reading: r, period, minimumF: 68, verdict: r.indoorF >= 68 ? "meets_minimum" : "depends_on_outdoor", provisionId,
      plain: r.indoorF >= 68 ? `${when} (day): ${r.indoorF}°F inside meets the 68°F daytime minimum.` : `${when} (day): ${r.indoorF}°F inside is below 68°F; that breaks the rule if it was below 55°F outside, which Tenantable could not confirm for this hour.` };
  }
  if (r.outdoorF >= 55) {
    return { reading: r, period, minimumF: null, verdict: "meets_minimum", provisionId, plain: `${when} (day): it was ${r.outdoorF}°F outside, at or above 55°F, so the daytime minimum did not apply.` };
  }
  const below = r.indoorF < 68;
  return { reading: r, period, minimumF: 68, verdict: below ? "below_minimum" : "meets_minimum", provisionId,
    plain: `${when} (day): ${r.outdoorF}°F outside and ${r.indoorF}°F inside; the daytime minimum is 68°F when it is below 55°F outside${below ? `, so it was ${68 - r.indoorF}°F short.` : "."}` };
}
