// Builds data/law/*.json from statute sources downloaded by hand.
// Usage: npm run law -- <downloads-dir>
//
// Sources (retrieved 2026-12-19 for California and New York; 2026-12-20 for Oregon and Texas):
//   California: california.public.law mirror of the official California Legislative Information text
//               (leginfo.legislature.ca.gov blocks automated downloads).
//   New York State: newyork.public.law mirror of the official New York Real Property Law text.
//   New York City: the Housing Maintenance Code PDF published by the City at
//               https://www.nyc.gov/assets/buildings/pdf/HousingMaintenanceCode.pdf
//   Oregon: oregon.public.law mirror of the Oregon Revised Statutes, ORS chapter 90 (pl-or-*.html).
//   Texas: texas.public.law mirror of the Texas Property Code, chapter 92 (pl-tx-*.html).
//
// Every section's text is stored verbatim (line-wrapping undone). The app quotes only from here,
// and every quote it shows is string-matched against this text.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import type { LawSection } from "../src/lib/law";

const dir = process.argv[2];
if (!dir) throw new Error("usage: npm run law -- <downloads-dir>");
const RETRIEVED = "2026-12-19";

const decode = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

/** public.law pages put each subdivision marker on its own line and split cross-reference links onto separate lines. */
async function publicLaw(file: string, heading: RegExp): Promise<string> {
  const html = await readFile(path.join(dir, file), "utf8");
  let t = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "");
  t = decode(t.replace(/<[^>]+>/g, "\n")).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n");
  const m = heading.exec(t);
  if (!m) throw new Error(`heading not found in ${file}`);
  const end = t.indexOf("\nSource:", m.index + m[0].length);
  const lines = t.slice(m.index + m[0].length, end > 0 ? end : undefined).split("\n").map((l) => l.trim()).filter(Boolean);
  // Rebuild paragraphs: a marker line "(a)" or "1." starts a new paragraph; anything else continues the current one.
  const paras: string[] = [];
  for (const line of lines) {
    if (/^(?:\([a-zA-Z0-9]{1,4}\)|\d{1,2}(?:-[a-z])?\.|[a-z]\.)$/.test(line)) paras.push(line);
    else if (/^\d{1,2}-[a-z]\.\s/.test(line)) paras.push(line);
    else if (/^\([A-Za-z0-9]{1,4}\)\S/.test(line)) paras.push(line.replace(/^(\([A-Za-z0-9]{1,4}\))/, "$1 "));
    else if (paras.length === 0) paras.push(line);
    else {
      const last = paras[paras.length - 1];
      const markerOnly = /^(?:\([a-zA-Z0-9]{1,4}\)|\d{1,2}(?:-[a-z])?\.|[a-z]\.)$/.test(last);
      paras[paras.length - 1] = markerOnly || /^[,.;:)]/.test(line) ? `${last}${markerOnly ? " " : ""}${line}` : `${last} ${line}`;
    }
  }
  return paras
    .filter((p) => !/^Mentioned in /.test(p)) // public.law editorial annotation, not statute text
    .map((p) => p.replace(/\s+([,.;:])/g, "$1").replace(/\s{2,}/g, " "))
    .join("\n");
}

/** NYC HMC: text between "§ 27-NNNN " and the next section heading, running headers and page numbers removed. */
function hmcSection(all: string, num: string): { title: string; text: string } {
  const start = all.indexOf(`§ 27-${num} `);
  if (start < 0) throw new Error(`HMC § 27-${num} not found`);
  const next = all.slice(start + 8).search(/\n§ 27-\d{4}/);
  const raw = all.slice(start, next > 0 ? start + 8 + next : undefined);
  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^<<<PAGE \d+>>>$/.test(l) && !/^TITLE 27 . CHAPTER 2$/.test(l) && l !== "NEW YORK CITY HOUSING MAINTENANCE CODE" && !/^\d{1,3}$/.test(l));
  const head = lines.shift()!;
  let title = head.replace(`§ 27-${num} `, "");
  while (!/\.$/.test(title) && lines.length) title += " " + lines.shift();
  const paras: string[] = [];
  for (const line of lines) {
    if (/^(?:[a-z]\.\s|\(\d{1,2}\)\s)/.test(line) || paras.length === 0) paras.push(line);
    else {
      const last = paras[paras.length - 1];
      // a word broken by a line wrap ("pro-" / "vided") is rejoined; a suspended hyphen ("one- or two-family") is kept
      const wrapped = /[a-z]-$/.test(last) && /^[a-z]/.test(line) && !/^(?:or|and|to)\b/.test(line);
      paras[paras.length - 1] = wrapped ? last + line : `${last} ${line}`;
    }
  }
  return { title: title.replace(/\.$/, ""), text: paras.join("\n") };
}

/** public.law pages for Oregon and Texas: a heading line, title lines, a "Text" tab, then the body. */
async function publicLawState(file: string, heading: RegExp): Promise<string> {
  const html = await readFile(path.join(dir, file), "utf8");
  let t = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "");
  t = decode(t.replace(/<[^>]+>/g, "\n")).replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n");
  const m = heading.exec(t);
  if (!m) throw new Error(`heading not found in ${file}`);
  let lines = t.slice(m.index + m[0].length).split("\n").map((l) => l.trim()).filter(Boolean);
  const tab = lines.slice(0, 40).indexOf("Text");
  if (tab >= 0) lines = lines.slice(tab + 1);
  else lines = lines.slice(1);
  if (lines[0] === "Annotations") lines.shift();
  if (/^\d+$/.test(lines[0] ?? "")) lines.shift();
  const end = lines.findIndex((l) => l.startsWith("Source:") || /^(Acts \d{4}|Added by|Amended by|History)/.test(l));
  if (end >= 0) lines = lines.slice(0, end);
  const paras: string[] = [];
  for (const line of lines) {
    if (/^(?:\([a-zA-Z0-9]{1,4}\)|\d{1,2}(?:-[a-z])?\.|[a-z]\.)$/.test(line)) paras.push(line);
    else if (/^\d{1,2}-[a-z]\.\s/.test(line)) paras.push(line);
    else if (/^\([A-Za-z0-9]{1,4}\)\s/.test(line)) paras.push(line.replace(/^(\([A-Za-z0-9]{1,4}\))/, "$1 "));
    else if (paras.length === 0) paras.push(line);
    else {
      const last = paras[paras.length - 1];
      const markerOnly = /^(?:\([a-zA-Z0-9]{1,4}\)|\d{1,2}(?:-[a-z])?\.|[a-z]\.)$/.test(last);
      paras[paras.length - 1] = markerOnly || /^[,.;:)]/.test(line) ? `${last}${markerOnly ? " " : ""}${line}` : `${last} ${line}`;
    }
  }
  return paras
    .filter((p) => !/^Mentioned in /.test(p))
    .map((p) => p.replace(/\s+([,.;:])/g, "$1").replace(/\s{2,}/g, " "))
    .join("\n");
}

const sections: LawSection[] = [];
const ca = (n: string, code: "CIV" | "HSC", title: string) => ({ n, code, title });
for (const s of [
  ca("1941", "CIV", "Landlord's duty to put and keep a dwelling fit for occupation"),
  ca("1941.1", "CIV", "When a dwelling is untenantable"),
  ca("1941.3", "CIV", "Locks on entry doors and windows"),
  ca("1942", "CIV", "Repair and deduct; 30-day presumption"),
  ca("1942.4", "CIV", "No rent while cited conditions go unrepaired"),
  ca("1942.5", "CIV", "Retaliation prohibited"),
  ca("17920.3", "HSC", "Substandard buildings"),
]) {
  const file = s.code === "CIV" ? `pl-civ-${s.n}.html` : `pl-hsc-${s.n}.html`;
  const codeName = s.code === "CIV" ? "Civil Code" : "Health and Safety Code";
  const text = await publicLaw(file, new RegExp(`\\n${codeName} section ${s.n.replace(".", "\\.")}\\n`));
  sections.push({
    id: `ca-${s.code.toLowerCase()}-${s.n}`,
    pack: "ca",
    cite: s.code === "CIV" ? `Cal. Civ. Code § ${s.n}` : `Cal. Health & Safety Code § ${s.n}`,
    title: s.title,
    text,
    source: { url: `https://california.public.law/codes/${s.code === "CIV" ? "civil_code" : "health_and_safety_code"}_section_${s.n}`, official: `https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=${s.code}&sectionNum=${s.n}`, publisher: "California.Public.Law (mirror of California Legislative Information)", retrieved: RETRIEVED },
  });
}
for (const s of [
  { n: "235-b", title: "Warranty of habitability" },
  { n: "223-b", title: "Retaliation by landlord against tenant" },
]) {
  const text = await publicLaw(`pl-ny-rpl-${s.n}.html`, new RegExp(`\\nReal Property Law Section ${s.n.toUpperCase()}\\n[^\\n]*\\n`, "i"));
  sections.push({
    id: `nyc-rpl-${s.n}`,
    pack: "nyc",
    cite: `N.Y. Real Prop. Law § ${s.n}`,
    title: s.title,
    text,
    source: { url: `https://newyork.public.law/laws/n.y._real_property_law_section_${s.n}`, official: `https://www.nysenate.gov/legislation/laws/RPP/${s.n.toUpperCase()}`, publisher: "NewYork.Public.Law (mirror of the New York State Senate text)", retrieved: RETRIEVED },
  });
}
const pdf = await getDocumentProxy(new Uint8Array(await readFile(path.join(dir, "nyc-hmc.pdf"))));
const { text: pages } = await extractText(pdf, { mergePages: false });
const all = pages.map((t, i) => `\n<<<PAGE ${i + 1}>>>\n${t}`).join("");
for (const n of ["2005", "2013", "2017", "2017.1", "2026", "2029", "2031", "2043"]) {
  const { title, text } = hmcSection(all, n);
  sections.push({
    id: `nyc-hmc-27-${n}`,
    pack: "nyc",
    cite: `N.Y.C. Admin. Code § 27-${n}`,
    title,
    text,
    source: { url: "https://www.nyc.gov/assets/buildings/pdf/HousingMaintenanceCode.pdf", official: "https://www.nyc.gov/assets/buildings/pdf/HousingMaintenanceCode.pdf", publisher: "City of New York, Housing Maintenance Code (Title 27, Chapter 2)", retrieved: RETRIEVED },
  });
}

const NEW_RETRIEVED = "2026-12-20";
for (const s of [
  { n: "90.320", title: "Landlord to maintain premises in habitable condition" },
  { n: "90.360", title: "Effect of landlord noncompliance with rental agreement or obligation to maintain premises" },
  { n: "90.365", title: "Failure of landlord to supply essential services; remedies" },
  { n: "90.385", title: "Retaliatory conduct by landlord; tenant remedies and defenses" },
]) {
  const text = await publicLawState(`pl-or-${s.n}.html`, new RegExp(`\\nORS ${s.n.replace(".", "\\.")}\\n`));
  sections.push({
    id: `or-${s.n}`,
    pack: "or",
    cite: `ORS ${s.n}`,
    title: s.title,
    text,
    source: { url: `https://oregon.public.law/ors/${s.n}`, official: "https://www.oregonlegislature.gov/bills_laws/ors/ors090.html", publisher: "Oregon.Public.Law (mirror of the Oregon Revised Statutes)", retrieved: NEW_RETRIEVED },
  });
}
for (const s of [
  { n: "92.052", title: "Landlord's duty to repair or remedy" },
  { n: "92.056", title: "Landlord liability and tenant remedies; notice and time for repair" },
  { n: "92.0561", title: "Tenant's repair and deduct remedies" },
  { n: "92.331", title: "Retaliation by landlord" },
]) {
  const text = await publicLawState(`pl-tx-${s.n}.html`, new RegExp(`\\nProp\\. Code Section ${s.n.replace(".", "\\.")}\\n`));
  sections.push({
    id: `tx-${s.n}`,
    pack: "tx",
    cite: `Tex. Prop. Code § ${s.n}`,
    title: s.title,
    text,
    source: { url: `https://texas.public.law/statutes/tex._prop._code_section_${s.n}`, official: "https://statutes.capitol.texas.gov/Docs/PR/htm/PR.92.htm", publisher: "Texas.Public.Law (mirror of the Texas Constitution and Statutes)", retrieved: NEW_RETRIEVED },
  });
}

for (const pack of ["ca", "nyc", "or", "tx"] as const) {
  const list = sections.filter((s) => s.pack === pack);
  await writeFile(`data/law/${pack}.json`, JSON.stringify(list, null, 1) + "\n");
  console.log(`${pack}: ${list.length} sections, ${list.reduce((a, s) => a + s.text.length, 0).toLocaleString()} characters`);
}
