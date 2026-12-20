import { describe, expect, it } from "vitest";
import { addDays, addMonths, addYears, checkHeat, clocks, daysBetween } from "../src/lib/clocks";
import { PROVISIONS } from "../src/lib/packs";

describe("date arithmetic", () => {
  it("adds calendar days across months, years and leap days", () => {
    expect(addDays("2026-11-03", 30)).toBe("2026-12-03");
    expect(addDays("2026-11-03", 180)).toBe("2027-05-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addYears("2028-02-29", 1)).toBe("2029-02-28");
    expect(daysBetween("2026-12-19", "2027-05-02")).toBe(134);
  });
});

describe("California clocks", () => {
  const c = clocks({ pack: "ca", asOf: "2026-12-19", firstNotice: "2026-11-03" });
  it("30th day after notice (§ 1942(b)) has passed", () => {
    const r = c.find((x) => x.id === "ca-reasonable-time")!;
    expect(r.end).toBe("2026-12-03");
    expect(r.status).toBe("passed");
    expect(r.daysLeft).toBe(-16);
    expect(r.plain).toContain("December 3, 2026");
  });
  it("retaliation protection (§ 1942.5(a)) runs 180 days from notice", () => {
    const r = c.find((x) => x.id === "ca-retaliation")!;
    expect(r.end).toBe("2027-05-02");
    expect(r.status).toBe("running");
    expect(r.daysLeft).toBe(134);
    expect(r.plain).toMatch(/not behind on rent/);
  });
  it("the § 1942.4 rent clock waits for an inspector's notice", () => {
    expect(c.find((x) => x.id === "ca-no-rent")!.status).toBe("waiting");
    const after = clocks({ pack: "ca", asOf: "2026-12-19", firstNotice: "2026-11-03", inspectionNotice: "2026-12-01" });
    expect(after.find((x) => x.id === "ca-no-rent")!.end).toBe("2027-01-05");
  });
  it("with no notice yet, every clock is waiting", () => {
    expect(clocks({ pack: "ca", asOf: "2026-12-19", firstNotice: null }).every((x) => x.status === "waiting")).toBe(true);
  });
  it("every clock cites provisions that exist", () => {
    const ids = new Set(PROVISIONS.map((p) => p.id));
    for (const pack of ["ca", "nyc", "or", "tx"].filter((p) => p !== "nyc") as ("ca" | "or" | "tx")[]) for (const x of clocks({ pack, asOf: "2026-12-19", firstNotice: "2026-11-03" })) for (const id of x.provisionIds) expect(ids.has(id), id).toBe(true);
  });
});

describe("New York City clocks", () => {
  it("retaliation presumption (RPL § 223-b(5)) runs one year from the complaint", () => {
    const r = clocks({ pack: "nyc", asOf: "2026-12-19", firstNotice: "2026-11-03" })[0];
    expect(r.end).toBe("2027-11-03");
    expect(r.status).toBe("running");
  });
});

describe("NYC heat rule (§ 27-2029(a))", () => {
  it("night minimum is 62°F regardless of the outside temperature", () => {
    const r = checkHeat({ at: "2026-12-02T23:30", indoorF: 59, outdoorF: 60 });
    expect(r.period).toBe("night");
    expect(r.verdict).toBe("below_minimum");
    expect(r.plain).toContain("3°F short");
  });
  it("day minimum is 68°F only when it is below 55°F outside", () => {
    expect(checkHeat({ at: "2026-12-02T07:40", indoorF: 61, outdoorF: 41 }).verdict).toBe("below_minimum");
    expect(checkHeat({ at: "2026-12-02T14:00", indoorF: 61, outdoorF: 58 }).verdict).toBe("meets_minimum");
    expect(checkHeat({ at: "2026-12-02T14:00", indoorF: 61 }).verdict).toBe("depends_on_outdoor");
  });
  it("boundaries: 6 a.m. starts the day rule, 10 p.m. starts the night rule", () => {
    expect(checkHeat({ at: "2026-12-02T06:00", indoorF: 65, outdoorF: 30 }).period).toBe("day");
    expect(checkHeat({ at: "2026-12-02T05:59", indoorF: 65, outdoorF: 30 }).period).toBe("night");
    expect(checkHeat({ at: "2026-12-02T22:00", indoorF: 65, outdoorF: 30 }).verdict).toBe("meets_minimum");
  });
  it("outside heat season (June–September) the rule does not apply", () => {
    expect(checkHeat({ at: "2026-07-02T23:00", indoorF: 55 }).verdict).toBe("out_of_season");
    expect(checkHeat({ at: "2026-05-31T23:00", indoorF: 55 }).verdict).toBe("below_minimum");
    expect(checkHeat({ at: "2026-10-01T07:00", indoorF: 60, outdoorF: 50 }).verdict).toBe("below_minimum");
  });
});

describe("Oregon clocks", () => {
  const c = clocks({ pack: "or", asOf: "2026-12-19", firstNotice: "2026-11-03" });
  it("30-day notice clock (ORS 90.360(1)(a))", () => {
    const r = c.find((x) => x.id === "or-notice")!;
    expect(r.end).toBe("2026-12-03");
    expect(r.status).toBe("passed");
    expect(r.daysLeft).toBe(-16);
  });
  it("48-hour essential service clock (ORS 90.365(2))", () => {
    const r = c.find((x) => x.id === "or-essential-48h")!;
    expect(r.end).toBe("2026-11-05");
    expect(r.status).toBe("passed");
  });
  it("retaliation protection has no fixed end", () => {
    expect(c.find((x) => x.id === "or-retaliation")!.status).toBe("waiting");
  });
});

describe("Texas clocks", () => {
  const c = clocks({ pack: "tx", asOf: "2026-12-19", firstNotice: "2026-11-03" });
  it("seven-day reasonable time presumption (§ 92.056(d))", () => {
    const r = c.find((x) => x.id === "tx-reasonable-time")!;
    expect(r.end).toBe("2026-11-10");
    expect(r.status).toBe("passed");
  });
  it("six-month retaliation window (§ 92.331(b))", () => {
    const r = c.find((x) => x.id === "tx-retaliation")!;
    expect(r.end).toBe("2027-05-03");
    expect(r.status).toBe("running");
  });
  it("addMonths clamps to the end of a shorter month", () => {
    expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
  });
});
