import { describe, expect, it } from "vitest";
import { resolveStamp, sameStamp } from "../src/lib/dates";
import { checkLetter, sentences, type LetterAllowed } from "../src/lib/letter";
import { PACKS } from "../src/lib/packs";

describe("message time stamps", () => {
  const ref = "2026-12-19";
  it("explicit dates", () => {
    expect(resolveStamp("Nov 3, 2026 at 9:14 AM", ref)).toEqual({ date: "2026-11-03", how: "explicit" });
    expect(resolveStamp("11/20/26", ref).date).toBe("2026-11-20");
    expect(resolveStamp("2026-11-03", ref).date).toBe("2026-11-03");
  });
  it("a missing year is the latest such date on or before the screenshot", () => {
    expect(resolveStamp("Tue, Nov 3, 9:14 AM", ref)).toEqual({ date: "2026-11-03", how: "year inferred" });
    expect(resolveStamp("Dec 28, 4:02 PM", ref).date).toBe("2025-12-28");
  });
  it("relative stamps resolve against the screenshot's date", () => {
    expect(resolveStamp("Yesterday 8:15 PM", ref).date).toBe("2026-12-18");
    expect(resolveStamp("Today 7:02 AM", ref).date).toBe("2026-12-19");
    expect(resolveStamp("Tue 9:14 AM", ref).date).toBe("2026-12-15"); // Dec 19 2026 is a Saturday
  });
  it("unreadable stamps stay unresolved instead of guessed", () => {
    expect(resolveStamp("9:14 AM", ref).date).toBeNull();
    expect(resolveStamp(null, ref).date).toBeNull();
    expect(resolveStamp("Feb 30", ref).date).toBeNull();
  });
  it("compares two readings of the same stamp loosely", () => {
    expect(sameStamp("Tue, Nov 3, 9:14 AM", "Tue Nov 3 9:14 AM")).toBe(true);
    expect(sameStamp("Nov 3, 9:14 AM", "Jan 1, 2020 9:00 AM")).toBe(false);
  });
});

describe("letter checker", () => {
  const allowed: LetterAllowed = {
    pinpoints: ["Cal. Civ. Code § 1941.1(a)(4)", "Cal. Health & Safety Code § 17920.3(a)(13)"],
    exhibits: ["E1", "E2", "E3"],
    dates: ["2026-11-03", "2026-12-26"],
    sections: PACKS.ca.sections,
    messageTexts: ["Hi, the heater has stopped working and there is mold spreading on the bathroom ceiling."],
    asOf: "2026-12-19",
  };
  it("keeps abbreviations inside one sentence", () => {
    expect(sentences("Under Cal. Civ. Code § 1941.1(a)(4), heating must work. See Exhibit E1.")).toHaveLength(2);
  });
  it("keeps sentences that cite only what is in the case", () => {
    const out = checkLetter({ subject: "Repairs", paragraphs: ["On November 3, 2026 I told you the heater stopped working (Exhibit E2). Cal. Civ. Code § 1941.1(a)(4) requires \"Heating facilities that conformed with applicable law at the time of installation, maintained in good working order.\" Please begin repairs by December 26, 2026."] }, allowed);
    expect(out.removed).toEqual([]);
    expect(out.paragraphs[0]).toContain("Exhibit E2");
  });
  it("removes a sentence citing a statute that is not in the case", () => {
    const out = checkLetter({ paragraphs: ["The heater is broken. You also violated Cal. Civ. Code § 1950.5."] }, allowed);
    expect(out.paragraphs).toEqual(["The heater is broken."]);
    expect(out.removed[0].reason).toMatch(/1950\.5/);
  });
  it("accepts a parent section of a matched pinpoint, rejects a sibling", () => {
    expect(checkLetter({ paragraphs: ["Section 1941.1 lists what a home must have."] }, allowed).removed).toEqual([]);
    expect(checkLetter({ paragraphs: ["See § 1941.1(a)(6) as well."] }, allowed).removed).toHaveLength(1);
  });
  it("removes invented exhibits, dates and quotes", () => {
    const out = checkLetter({ paragraphs: ["See Exhibit E99.", "I first wrote on October 2, 2026.", "You told me \"I will fix everything by Friday, I promise you\"."] }, allowed);
    expect(out.paragraphs).toEqual([]);
    expect(out.removed.map((r) => r.reason)).toEqual([expect.stringMatching(/E99/), expect.stringMatching(/October 2/), expect.stringMatching(/not in the law or the message thread/)]);
  });
  it("splits after a closing quote and tolerates JSON-escaped inner quotes", () => {
    expect(sentences('It says "Heating facilities." Then more.')).toHaveLength(2);
    const nyc: LetterAllowed = { ...allowed, pinpoints: ["N.Y.C. Admin. Code § 27-2017"], sections: PACKS.nyc.sections };
    const out = checkLetter({ paragraphs: ['Under N.Y.C. Admin. Code § 27-2017, "The term \\"indoor allergen hazard\\" means any indoor infestation of cockroaches, mice, or rats or conditions conducive to such infestation, or an indoor mold hazard." I ask for repairs.'] }, nyc);
    expect(out.removed).toEqual([]);
    expect(out.paragraphs[0]).toContain("'indoor allergen hazard'");
  });
  it("accepts a quote from the tenant's own message", () => {
    expect(checkLetter({ paragraphs: ["I wrote: \"the heater has stopped working and there is mold spreading\"."] }, allowed).removed).toEqual([]);
  });
});
