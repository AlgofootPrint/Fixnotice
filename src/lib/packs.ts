// Jurisdiction packs: which statute passages can be cited for which housing condition.
// Every `quote` is an exact excerpt of data/law/<pack>.json and `pinpoint` is where it sits;
// tests/law.test.ts proves both for every provision. The model never writes legal text: it only
// chooses among these provisions for a finding and explains the fit in plain words.
import caLaw from "../../data/law/ca.json";
import nycLaw from "../../data/law/nyc.json";
import orLaw from "../../data/law/or.json";
import txLaw from "../../data/law/tx.json";
import type { LawSection, PackId } from "./law";

export const CONDITIONS = [
  "water_leak",
  "mold",
  "no_heat",
  "no_hot_water",
  "pests_rodents",
  "pests_insects",
  "electrical_hazard",
  "broken_window_or_door",
  "lock_or_security",
  "plumbing",
  "gas",
  "structural",
  "garbage",
  "peeling_paint",
  "appliance",
  "other",
] as const;
export type Condition = (typeof CONDITIONS)[number];

export const CONDITION_LABEL: Record<Condition, string> = {
  water_leak: "Water leak or water damage",
  mold: "Mold",
  no_heat: "No heat or inadequate heat",
  no_hot_water: "No hot water",
  pests_rodents: "Mice or rats",
  pests_insects: "Cockroaches or other insects",
  electrical_hazard: "Electrical hazard",
  broken_window_or_door: "Broken window or door",
  lock_or_security: "Broken lock or entry door",
  plumbing: "Plumbing failure",
  gas: "Gas problem",
  structural: "Floors, stairs, ceilings or walls unsafe",
  garbage: "Garbage or debris",
  peeling_paint: "Peeling paint or plaster",
  appliance: "Stove or refrigerator broken",
  other: "Other condition",
};

export type ProvisionRole = "duty" | "condition" | "remedy" | "clock" | "retaliation";

export interface Provision {
  id: string;
  pack: PackId;
  section: string; // LawSection id
  pinpoint: string; // full citation, e.g. "Cal. Civ. Code § 1941.1(a)(4)"
  quote: string; // exact excerpt
  role: ProvisionRole;
  conditions: Condition[]; // empty for clocks and remedies that apply to every case
  note?: string; // a limit the tenant must know (shown beside the quote)
}

const P = (p: Provision) => p;

export const PROVISIONS: Provision[] = [
  // ---------------- California ----------------
  P({ id: "ca-duty", pack: "ca", section: "ca-civ-1941", pinpoint: "Cal. Civ. Code § 1941", role: "duty", conditions: [],
    quote: "The lessor of a building intended for the occupation of human beings must, in the absence of an agreement to the contrary, put it into a condition fit for such occupation, and repair all subsequent dilapidations thereof, which render it untenantable" }),
  P({ id: "ca-weather", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(1)", role: "condition", conditions: ["water_leak", "broken_window_or_door", "mold"],
    quote: "Effective waterproofing and weather protection of roof and exterior walls, including unbroken windows and doors." }),
  P({ id: "ca-plumbing", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(2)", role: "condition", conditions: ["plumbing", "gas", "water_leak"],
    quote: "Plumbing or gas facilities that conformed to applicable law in effect at the time of installation, maintained in good working order." }),
  P({ id: "ca-water", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(3)", role: "condition", conditions: ["no_hot_water"],
    quote: "capable of producing hot and cold running water" }),
  P({ id: "ca-heat", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(4)", role: "condition", conditions: ["no_heat"],
    quote: "Heating facilities that conformed with applicable law at the time of installation, maintained in good working order." }),
  P({ id: "ca-electric", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(5)", role: "condition", conditions: ["electrical_hazard"],
    quote: "Electrical lighting, with wiring and electrical equipment that conformed with applicable law at the time of installation, maintained in good working order." }),
  P({ id: "ca-clean", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(6)", role: "condition", conditions: ["pests_rodents", "pests_insects", "garbage"],
    quote: "kept in every part clean, sanitary, and free from all accumulations of debris, filth, rubbish, garbage, rodents, and vermin." }),
  P({ id: "ca-receptacles", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(7)", role: "condition", conditions: ["garbage"],
    quote: "An adequate number of appropriate receptacles for garbage and rubbish" }),
  P({ id: "ca-floors", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(8)", role: "condition", conditions: ["structural"],
    quote: "Floors, stairways, and railings maintained in good repair." }),
  P({ id: "ca-deadbolt", pack: "ca", section: "ca-civ-1941.3", pinpoint: "Cal. Civ. Code § 1941.3(a)(1)", role: "condition", conditions: ["lock_or_security", "broken_window_or_door"],
    quote: "Install and maintain an operable dead bolt lock on each main swinging entry door of a dwelling unit." }),
  P({ id: "ca-window-locks", pack: "ca", section: "ca-civ-1941.3", pinpoint: "Cal. Civ. Code § 1941.3(a)(2)", role: "condition", conditions: ["lock_or_security", "broken_window_or_door"],
    quote: "Install and maintain operable window security or locking devices for windows that are designed to be opened." }),
  P({ id: "ca-stove", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(10)", role: "condition", conditions: ["appliance"],
    quote: "a stove that is maintained in good working order and capable of safely generating heat for cooking purposes",
    note: "Applies only to a lease entered into, amended, or extended on or after January 1, 2026." }),
  P({ id: "ca-fridge", pack: "ca", section: "ca-civ-1941.1", pinpoint: "Cal. Civ. Code § 1941.1(a)(11)(A)", role: "condition", conditions: ["appliance"],
    quote: "a refrigerator that is maintained in good working order and capable of safely storing food",
    note: "Applies only to a lease entered into, amended, or extended on or after January 1, 2026, unless the lease says the tenant provides the refrigerator." }),
  P({ id: "ca-hs-heat", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(a)(6)", role: "condition", conditions: ["no_heat"],
    quote: "Lack of adequate heating." }),
  P({ id: "ca-hs-hotwater", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(a)(5)", role: "condition", conditions: ["no_hot_water"],
    quote: "Lack of hot and cold running water to plumbing fixtures in a dwelling unit." }),
  P({ id: "ca-hs-damp", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(a)(11)", role: "condition", conditions: ["water_leak", "mold"],
    quote: "Dampness of habitable rooms." }),
  P({ id: "ca-hs-pests", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(a)(12)", role: "condition", conditions: ["pests_rodents", "pests_insects"],
    quote: "Infestation of insects, vermin, or rodents as determined by a health officer" }),
  P({ id: "ca-hs-mold", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(a)(13)", role: "condition", conditions: ["mold"],
    quote: "Visible mold growth, as determined by a health officer or a code enforcement officer",
    note: "Excludes minor mold on surfaces that collect moisture in normal use (for example, a shower)." }),
  P({ id: "ca-hs-dilapidation", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(a)(14)", role: "condition", conditions: ["structural", "peeling_paint", "other"],
    quote: "General dilapidation or improper maintenance." }),
  P({ id: "ca-hs-wiring", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(d)", role: "condition", conditions: ["electrical_hazard"],
    quote: "All wiring, except that which conformed with all applicable laws in effect at the time of installation if it is currently in good and safe condition and working properly." }),
  P({ id: "ca-hs-ceiling", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(b)(6)", role: "condition", conditions: ["structural"],
    quote: "Members of ceilings, roofs, ceiling and roof supports, or other horizontal members that sag, split, or buckle due to defective material or deterioration." }),
  P({ id: "ca-hs-plaster", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(g)(1)", role: "condition", conditions: ["peeling_paint", "water_leak"],
    quote: "Deteriorated, crumbling, or loose plaster." }),
  P({ id: "ca-hs-waterproofing", pack: "ca", section: "ca-hsc-17920.3", pinpoint: "Cal. Health & Safety Code § 17920.3(g)(2)", role: "condition", conditions: ["water_leak", "broken_window_or_door"],
    quote: "Deteriorated or ineffective waterproofing of exterior walls, roofs, foundations, or floors, including broken windows or doors." }),
  P({ id: "ca-repair-deduct", pack: "ca", section: "ca-civ-1942", pinpoint: "Cal. Civ. Code § 1942(a)", role: "remedy", conditions: [],
    quote: "the tenant may repair the same himself where the cost of such repairs does not require an expenditure more than one month’s rent of the premises and deduct the expenses of such repairs from the rent when due",
    note: "Not available more than twice in any 12-month period, or if the tenant caused the condition." }),
  P({ id: "ca-30-days", pack: "ca", section: "ca-civ-1942", pinpoint: "Cal. Civ. Code § 1942(b)", role: "clock", conditions: [],
    quote: "if a tenant acts to repair and deduct after the 30th day following notice, he is presumed to have acted after a reasonable time" }),
  P({ id: "ca-retaliation", pack: "ca", section: "ca-civ-1942.5", pinpoint: "Cal. Civ. Code § 1942.5(a)", role: "retaliation", conditions: [],
    quote: "the lessor may not recover possession of a dwelling in any action or proceeding, cause the lessee to quit involuntarily, increase the rent, or decrease any services within 180 days of any of the following",
    note: "Applies only if the tenant is not behind on rent, and may be invoked once in any 12-month period (§ 1942.5(b))." }),
  P({ id: "ca-retaliation-notice", pack: "ca", section: "ca-civ-1942.5", pinpoint: "Cal. Civ. Code § 1942.5(a)(1)", role: "clock", conditions: [],
    quote: "After the date upon which the lessee, in good faith, has given notice pursuant to Section 1942" }),
  P({ id: "ca-no-rent", pack: "ca", section: "ca-civ-1942.4", pinpoint: "Cal. Civ. Code § 1942.4(a)(3)", role: "clock", conditions: [],
    quote: "The conditions have existed and have not been abated 35 days beyond the date of service of the notice specified in paragraph (2)",
    note: "Starts only after a housing inspector has inspected and notified the landlord in writing (§ 1942.4(a)(2))." }),

  // ---------------- New York City ----------------
  P({ id: "nyc-warranty", pack: "nyc", section: "nyc-rpl-235-b", pinpoint: "N.Y. Real Prop. Law § 235-b(1)", role: "duty", conditions: [],
    quote: "the landlord or lessor shall be deemed to covenant and warrant that the premises so leased or rented and all areas used in connection therewith in common with other tenants or residents are fit for human habitation" }),
  P({ id: "nyc-repair", pack: "nyc", section: "nyc-hmc-27-2005", pinpoint: "N.Y.C. Admin. Code § 27-2005(a)", role: "duty", conditions: [],
    quote: "The owner of a multiple dwelling shall keep the premises in good repair." }),
  P({ id: "nyc-allergen-def", pack: "nyc", section: "nyc-hmc-27-2017", pinpoint: "N.Y.C. Admin. Code § 27-2017", role: "condition", conditions: ["mold", "pests_rodents", "pests_insects"],
    quote: "The term \"indoor allergen hazard\" means any indoor infestation of cockroaches, mice, or rats or conditions conducive to such infestation, or an indoor mold hazard." }),
  P({ id: "nyc-allergen-duty", pack: "nyc", section: "nyc-hmc-27-2017.1", pinpoint: "N.Y.C. Admin. Code § 27-2017.1", role: "condition", conditions: ["mold", "pests_rodents", "pests_insects", "water_leak"],
    quote: "An owner of a dwelling shall keep the premises free from pests and other indoor allergen hazards and from any condition conducive to indoor allergen hazards" }),
  P({ id: "nyc-plumbing", pack: "nyc", section: "nyc-hmc-27-2026", pinpoint: "N.Y.C. Admin. Code § 27-2026", role: "condition", conditions: ["plumbing", "water_leak"],
    quote: "The owner of a dwelling shall properly maintain and keep in good repair the plumbing and drainage system, including water closets, toilets, sinks and other fixtures." }),
  P({ id: "nyc-heat-day", pack: "nyc", section: "nyc-hmc-27-2029", pinpoint: "N.Y.C. Admin. Code § 27-2029(a)(1)", role: "condition", conditions: ["no_heat"],
    quote: "between the hours of six a.m. and ten p.m., a temperature of at least sixty-eight degrees Fahrenheit whenever the outside temperature falls below fifty-five degrees",
    note: "Heat season runs October 1 through May 31." }),
  P({ id: "nyc-heat-night", pack: "nyc", section: "nyc-hmc-27-2029", pinpoint: "N.Y.C. Admin. Code § 27-2029(a)(2)", role: "condition", conditions: ["no_heat"],
    quote: "between the hours of ten p.m. and six a.m., a temperature of at least sixty-two degrees Fahrenheit.",
    note: "Heat season runs October 1 through May 31." }),
  P({ id: "nyc-hot-water", pack: "nyc", section: "nyc-hmc-27-2031", pinpoint: "N.Y.C. Admin. Code § 27-2031", role: "condition", conditions: ["no_hot_water"],
    quote: "shall be supplied at all times between the hours of six a.m. and midnight with hot water at a constant minimum temperature of one hundred twenty degrees Fahrenheit" }),
  P({ id: "nyc-locks", pack: "nyc", section: "nyc-hmc-27-2043", pinpoint: "N.Y.C. Admin. Code § 27-2043(a)", role: "condition", conditions: ["lock_or_security"],
    quote: "The owner of a dwelling shall provide a key lock in the entrance door to each dwelling unit and at least one key." }),
  P({ id: "nyc-good-repair", pack: "nyc", section: "nyc-hmc-27-2005", pinpoint: "N.Y.C. Admin. Code § 27-2005(a)", role: "condition", conditions: ["peeling_paint", "structural", "water_leak", "broken_window_or_door", "plumbing", "electrical_hazard", "appliance", "gas"],
    quote: "The owner of a multiple dwelling shall keep the premises in good repair." }),
  P({ id: "nyc-paint", pack: "nyc", section: "nyc-hmc-27-2013", pinpoint: "N.Y.C. Admin. Code § 27-2013(b)(2)", role: "condition", conditions: ["peeling_paint"],
    quote: "Repaint or re-cover the walls and ceilings with wallpaper or other acceptable wall covering every three years",
    note: "A three-year repainting cycle for the whole unit; damage to one area is a repair under § 27-2005(a)." }),
  P({ id: "nyc-retaliation", pack: "nyc", section: "nyc-rpl-223-b", pinpoint: "N.Y. Real Prop. Law § 223-b(1)(a)", role: "retaliation", conditions: [],
    quote: "A good faith complaint, by or in behalf of the tenant, to the landlord, the landlord’s agent or a governmental authority of the landlord’s alleged violation of any health or safety law",
    note: "Does not apply to owner-occupied buildings with fewer than four units, or if the tenant caused the condition (§ 223-b(6))." }),
  P({ id: "nyc-retaliation-year", pack: "nyc", section: "nyc-rpl-223-b", pinpoint: "N.Y. Real Prop. Law § 223-b(5)", role: "clock", conditions: [],
    quote: "a rebuttable presumption that the landlord is acting in retaliation shall be created if the tenant establishes that the landlord served a notice to quit, or instituted an action or proceeding to recover possession, or attempted to substantially alter the terms of the tenancy, within one year after" }),
  // ---------------- Oregon ----------------
  P({ id: "or-duty", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)", role: "duty", conditions: [],
    quote: "A landlord shall at all times during the tenancy maintain the dwelling unit in a habitable condition. For purposes of this section, a dwelling unit shall be considered unhabitable if it substantially lacks:" }),
  P({ id: "or-weather", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(a)", role: "condition", conditions: ["water_leak", "broken_window_or_door", "mold"],
    quote: "Effective waterproofing and weather protection of roof and exterior walls, including windows and doors;" }),
  P({ id: "or-plumbing", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(b)", role: "condition", conditions: ["plumbing", "water_leak"],
    quote: "Plumbing facilities that conform to applicable law in effect at the time of installation and are maintained in good working order;" }),
  P({ id: "or-hotwater", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(c)(A)", role: "condition", conditions: ["no_hot_water"],
    quote: "Under the control of the tenant or landlord and is capable of producing hot and cold running water;" }),
  P({ id: "or-heat", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(d)", role: "condition", conditions: ["no_heat"],
    quote: "Adequate heating facilities that conform to applicable law at the time of installation and are maintained in good working order;" }),
  P({ id: "or-electric", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(e)", role: "condition", conditions: ["electrical_hazard"],
    quote: "Electrical lighting with wiring and electrical equipment that conform to applicable law at the time of installation and is maintained in good working order;" }),
  P({ id: "or-clean", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(f)", role: "condition", conditions: ["pests_rodents", "pests_insects", "garbage"],
    quote: "clean, sanitary and free from all accumulations of debris, filth, rubbish, garbage, rodents and vermin" }),
  P({ id: "or-receptacles", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(g)", role: "condition", conditions: ["garbage"],
    quote: "an adequate number of appropriate receptacles for garbage and rubbish in clean condition and good repair" }),
  P({ id: "or-floors", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(h)", role: "condition", conditions: ["structural", "peeling_paint", "mold"],
    quote: "Floors, walls, ceilings, stairways and railings maintained in good repair;",
    note: "Oregon has no mold-specific provision for rentals; interior mold on a wall or ceiling rests on this general repair duty and on the weatherproofing duty in § 90.320(1)(a)." }),
  P({ id: "or-appliances", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(i)", role: "condition", conditions: ["appliance"],
    quote: "Ventilating, air conditioning and other facilities and appliances, including elevators, maintained in good repair if supplied or required to be supplied by the landlord;" }),
  P({ id: "or-locks", pack: "or", section: "or-90.320", pinpoint: "ORS 90.320(1)(L)", role: "condition", conditions: ["lock_or_security", "broken_window_or_door"],
    quote: "Working locks for all dwelling entrance doors and latches for all windows, by which access may be had to the dwelling unit;" }),
  P({ id: "or-notice-terminate", pack: "or", section: "or-90.360", pinpoint: "ORS 90.360(1)(a)", role: "clock", conditions: [],
    quote: "the tenant may deliver a written notice to the landlord specifying the acts and omissions constituting the breach and that the rental agreement will terminate upon a date not less than 30 days after delivery of the notice if the breach is not remedied in seven days in the case of an essential service or 30 days in all other cases",
    note: "If the breach is remedied before the date in the notice, the tenancy does not end (§ 90.360(1)(b))." }),
  P({ id: "or-damages", pack: "or", section: "or-90.360", pinpoint: "ORS 90.360(2)", role: "remedy", conditions: [],
    quote: "the tenant may recover damages and obtain injunctive relief for any noncompliance by the landlord with the rental agreement",
    note: "Not available for a condition caused by the tenant, or one the landlord neither knew nor should have known about." }),
  P({ id: "or-essential", pack: "or", section: "or-90.365", pinpoint: "ORS 90.365(1)(a)", role: "remedy", conditions: [],
    quote: "Procure reasonable amounts of the essential service during the period of the landlord’s noncompliance and deduct their actual and reasonable cost from the rent",
    note: "After written notice and a reasonable time to supply the essential service. Essential services include heat, plumbing, hot and cold running water, gas, electricity, locks and latches, and any cooking appliance or refrigerator the landlord supplies." }),
  P({ id: "or-essential-48h", pack: "or", section: "or-90.365", pinpoint: "ORS 90.365(2)", role: "clock", conditions: [],
    quote: "the tenant may give written notice to the landlord specifying the breach and that the rental agreement shall terminate in not less than 48 hours unless the breach is remedied within that period",
    note: "Only when the lack of an essential service poses an imminent and serious threat to the tenant’s health, safety or property." }),
  P({ id: "or-retaliation", pack: "or", section: "or-90.385", pinpoint: "ORS 90.385(1)", role: "retaliation", conditions: [],
    quote: "a landlord may not retaliate by increasing rent or decreasing services, by serving a notice to terminate the tenancy or by bringing or threatening to bring an action for possession after:",
    note: "The landlord may still bring an eviction case in the situations listed in § 90.385(4), for example if the tenant is in default in rent." }),
  P({ id: "or-retaliation-complaint", pack: "or", section: "or-90.385", pinpoint: "ORS 90.385(1)(b)", role: "retaliation", conditions: [],
    quote: "The tenant has made any complaint to the landlord that is in good faith and related to the tenancy;" }),
  P({ id: "or-retaliation-agency", pack: "or", section: "or-90.385", pinpoint: "ORS 90.385(1)(a)(A)", role: "retaliation", conditions: [],
    quote: "A building, health or housing code materially affecting health or safety;" }),

  // ---------------- Texas ----------------
  P({ id: "tx-duty", pack: "tx", section: "tx-92.052", pinpoint: "Tex. Prop. Code § 92.052(a)", role: "duty", conditions: [],
    quote: "A landlord shall make a diligent effort to repair or remedy a condition if:",
    note: "Only if the tenant is not behind on rent when notice is given, and not for a condition caused by the tenant, a member of the tenant’s family, or a guest (§ 92.052(b))." }),
  P({ id: "tx-health-safety", pack: "tx", section: "tx-92.052", pinpoint: "Tex. Prop. Code § 92.052(a)(3)(A)", role: "condition", conditions: ["water_leak", "mold", "no_heat", "pests_rodents", "pests_insects", "electrical_hazard", "broken_window_or_door", "lock_or_security", "plumbing", "gas", "structural", "garbage", "peeling_paint", "other"],
    quote: "materially affects the physical health or safety of an ordinary tenant;",
    note: "Texas has no itemised habitability list: the condition must materially affect the physical health or safety of an ordinary tenant. No duty applies to a condition caused by the tenant, a member of the tenant’s family, or a guest (§ 92.052(b))." }),
  P({ id: "tx-hotwater", pack: "tx", section: "tx-92.052", pinpoint: "Tex. Prop. Code § 92.052(a)(3)(B)", role: "condition", conditions: ["no_hot_water"],
    quote: "arises from the landlord’s failure to provide and maintain in good operating condition a device to supply hot water of a minimum temperature of 120 degrees Fahrenheit." }),
  P({ id: "tx-seven-days", pack: "tx", section: "tx-92.056", pinpoint: "Tex. Prop. Code § 92.056(d)", role: "clock", conditions: [],
    quote: "in determining whether a period of time is a reasonable time to repair or remedy a condition, there is a rebuttable presumption that seven days is a reasonable time",
    note: "The tenant must give a subsequent written notice after a reasonable time, or send the first notice by certified or registered mail or another tracked mail (§ 92.056(b)(3))." }),
  P({ id: "tx-repair-deduct", pack: "tx", section: "tx-92.0561", pinpoint: "Tex. Prop. Code § 92.0561(a)", role: "remedy", conditions: [],
    quote: "the tenant may have the condition repaired or remedied and may deduct the cost from a subsequent rent payment as provided in this section.",
    note: "The deduction may not exceed one month’s rent or $500, whichever is greater (§ 92.0561(b)). Repair and deduct is allowed only in the situations listed in § 92.0561(d)(3), for example a housing official’s written notice that the condition materially affects health or safety, and the notice must say the tenant intends to repair." }),
  P({ id: "tx-retaliation", pack: "tx", section: "tx-92.331", pinpoint: "Tex. Prop. Code § 92.331(a)(2)", role: "retaliation", conditions: [],
    quote: "gives a landlord a notice to repair or exercise a remedy under this chapter;" }),
  P({ id: "tx-retaliation-six-months", pack: "tx", section: "tx-92.331", pinpoint: "Tex. Prop. Code § 92.331(b)", role: "clock", conditions: [],
    quote: "A landlord may not, within six months after the date of the tenant’s action under Subsection (a), retaliate against the tenant by:",
    note: "Includes filing an eviction case, cutting services, raising the rent or terminating the lease, except on the grounds listed in § 92.332." }),
];

export interface Pack {
  id: PackId;
  name: string;
  sections: LawSection[];
  complaint: { agency: string; how: string; url: string };
}

export const PACKS: Record<PackId, Pack> = {
  ca: {
    id: "ca",
    name: "California",
    sections: caLaw as LawSection[],
    complaint: { agency: "your city or county code enforcement office", how: "Ask for a housing inspection; an inspector's written notice to the landlord starts the 35-day period in Civil Code § 1942.4.", url: "https://oag.ca.gov/consumers/general/landlord-tenant" },
  },
  nyc: {
    id: "nyc",
    name: "New York City",
    sections: nycLaw as LawSection[],
    complaint: { agency: "NYC Housing Preservation and Development (HPD), through 311", how: "File a complaint at portal.311.nyc.gov or call 311; HPD can inspect and issue violations.", url: "https://portal.311.nyc.gov/" },
  },
  or: {
    id: "or",
    name: "Oregon",
    sections: orLaw as LawSection[],
    complaint: { agency: "your city or county building or housing code enforcement office", how: "Ask for a housing inspection. Oregon has no statewide housing inspector; local code enforcement handles habitability complaints. For legal help, Oregon Law Center and Legal Aid Services of Oregon give free advice to low-income tenants.", url: "https://oregonlawhelp.org/" },
  },
  tx: {
    id: "tx",
    name: "Texas",
    sections: txLaw as LawSection[],
    complaint: { agency: "your city or county code enforcement office", how: "Ask for a housing inspection. Texas has no statewide housing inspector, and many cities do not inspect rental interiors; a local housing or health official’s written notice is also what unlocks the repair-and-deduct remedy in § 92.0561(d)(3)(D).", url: "https://www.texasattorneygeneral.gov/consumer-protection" },
  },
};

export const provisionsFor = (pack: PackId, condition: Condition) =>
  PROVISIONS.filter((p) => p.pack === pack && p.role === "condition" && p.conditions.includes(condition));
