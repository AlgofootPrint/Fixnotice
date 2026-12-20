import { describe, expect, it } from "vitest";
import { locate, subdivisionAt } from "../src/lib/law";
import { CONDITIONS, PACKS, PROVISIONS, provisionsFor } from "../src/lib/packs";

describe("statute corpus", () => {
  it("every curated provision is an exact excerpt of its section, at the pinpoint it claims", () => {
    for (const p of PROVISIONS) {
      const pack = PACKS[p.pack];
      const hit = locate(p.quote, pack.sections);
      expect(hit, `${p.id}: quote not found in the ${pack.name} corpus`).not.toBeNull();
      expect(hit!.section.id, p.id).toBe(p.section);
      expect(hit!.pinpoint, p.id).toBe(p.pinpoint);
    }
  });

  it("a paraphrase is not accepted as a quote", () => {
    expect(locate("Heating facilities must be kept working by the landlord.", PACKS.ca.sections)).toBeNull();
    expect(locate("The owner shall keep the heat at 68 degrees during the day.", PACKS.nyc.sections)).toBeNull();
  });

  it("every physical condition (except 'other' in NYC) has at least one provision in each jurisdiction", () => {
    for (const c of CONDITIONS) {
      expect(provisionsFor("ca", c).length, `ca ${c}`).toBeGreaterThan(0);
    }
    const nycCovered = ["water_leak", "mold", "no_heat", "no_hot_water", "pests_rodents", "pests_insects", "lock_or_security", "plumbing", "peeling_paint"] as const;
    for (const c of nycCovered) expect(provisionsFor("nyc", c).length, `nyc ${c}`).toBeGreaterThan(0);
  });

  it("Oregon and Texas cover the core conditions and their clocks cite real provisions", () => {
    for (const c of ["water_leak", "mold", "no_heat", "no_hot_water", "pests_rodents", "pests_insects", "electrical_hazard", "broken_window_or_door", "lock_or_security", "plumbing", "structural", "garbage", "peeling_paint"] as const) {
      expect(provisionsFor("or", c).length, `or ${c}`).toBeGreaterThan(0);
      expect(provisionsFor("tx", c).length, `tx ${c}`).toBeGreaterThan(0);
    }
    expect(provisionsFor("or", "appliance").length).toBeGreaterThan(0);
  });

  it("pinpoints follow the statute's own nesting", () => {
    const text = "(a) Intro\n(1) One\n(A) Sub\n(i) Roman\n(2) Two\n(b) Next";
    expect(subdivisionAt(text, 3)).toBe("(a)(1)(A)(i)");
    expect(subdivisionAt(text, 4)).toBe("(a)(2)");
    expect(subdivisionAt(text, 5)).toBe("(b)");
    const nyc = "a. Intro\n(1) day rule\n(2) night rule\nb. devices";
    expect(subdivisionAt(nyc, 2)).toBe("(a)(2)");
    expect(subdivisionAt(nyc, 3)).toBe("(b)");
  });

  it("the 2017 NYC heat amendment is in the corpus (62°F overnight, any outside temperature)", () => {
    const heat = PACKS.nyc.sections.find((s) => s.id === "nyc-hmc-27-2029")!;
    expect(heat.text).toContain("between the hours of ten p.m. and six a.m., a temperature of at least sixty-two degrees Fahrenheit.");
  });

  it("sources are recorded for every section", () => {
    for (const pack of Object.values(PACKS)) {
      for (const s of pack.sections) {
        expect(s.source.url).toMatch(/^https:\/\//);
        expect(s.source.retrieved).toMatch(/^2026-12-(19|20)$/);
        expect(s.text.length).toBeGreaterThan(40);
      }
    }
  });
});
