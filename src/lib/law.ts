// Statute corpus types and pinpoint citations.
// Section texts live in data/law/<pack>.json (built by scripts/build-law.ts) and are never edited by hand.
import { norm } from "./text";

export type PackId = "ca" | "nyc" | "or" | "tx";

export interface LawSection {
  id: string;
  pack: PackId;
  cite: string; // e.g. "Cal. Civ. Code § 1941.1"
  title: string;
  text: string; // verbatim; one subdivision per line
  source: { url: string; official: string; publisher: string; retrieved: string };
}

type Style = "paren-lower" | "paren-digit" | "paren-upper" | "paren-roman" | "dot-lower" | "dot-digit";
const ROMAN = /^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)$/;

function marker(line: string, prevLower: string | undefined): { style: Style; label: string } | null {
  let m = /^\(([a-z]{1,4})\)/.exec(line);
  if (m) {
    const l = m[1];
    // "(i)" after "(h)" is the letter i; otherwise roman numerals are sub-items
    const isLetter = l.length === 1 && (!ROMAN.test(l) || (prevLower !== undefined && l.charCodeAt(0) === prevLower.charCodeAt(0) + 1));
    return isLetter ? { style: "paren-lower", label: l } : { style: "paren-roman", label: l };
  }
  if ((m = /^\((\d{1,2})\)/.exec(line))) return { style: "paren-digit", label: m[1] };
  if ((m = /^\(([A-Z])\)/.exec(line))) return { style: "paren-upper", label: m[1] };
  if ((m = /^([a-z])\.\s/.exec(line))) return { style: "dot-lower", label: m[1] };
  if ((m = /^(\d{1,2}(?:-[a-z])?)\.\s/.exec(line))) return { style: "dot-digit", label: m[1] };
  return null;
}

/** Subdivision path ("(a)(4)") of the line at `lineIndex`, from the markers that open it and its parents. */
export function subdivisionAt(text: string, lineIndex: number): string {
  const lines = text.split("\n");
  const stack: { style: Style; label: string }[] = [];
  let prevLower: string | undefined;
  for (let i = 0; i <= lineIndex && i < lines.length; i++) {
    const mk = marker(lines[i], prevLower);
    if (!mk) continue;
    // A capital letter that continues a lowercase list: "(k)" then "(L)" then "(m)" (ORS 90.320 skips lowercase l).
    if (mk.style === "paren-upper") {
      // an upper marker that does not continue the upper list closes that list (A, B, then L is not C)
      while (stack.length && stack[stack.length - 1].style === "paren-upper" && String.fromCharCode(stack[stack.length - 1].label.charCodeAt(0) + 1) !== mk.label) stack.pop();
      const top = stack[stack.length - 1];
      if (top && top.style === "paren-lower" && top.label.length === 1 && String.fromCharCode(top.label.charCodeAt(0) + 1).toUpperCase() === mk.label) {
        stack.pop();
        mk.style = "paren-lower";
      }
    }
    if (mk.style === "paren-lower" || mk.style === "dot-lower") prevLower = mk.label;
    const at = stack.findIndex((s) => s.style === mk.style);
    if (at >= 0) stack.splice(at);
    stack.push(mk);
  }
  return stack.map((s) => `(${s.label})`).join("");
}

export interface Located {
  section: LawSection;
  pinpoint: string; // e.g. "Cal. Civ. Code § 1941.1(a)(4)"
}

/**
 * Find the section a quote comes from (verbatim after normalisation) and its pinpoint citation.
 * Ellipses split the quote into fragments that must appear in order. Returns null if the quote is not in the corpus.
 */
export function locate(quote: string, sections: LawSection[]): Located | null {
  const fragments = quote.split(/\.\.\.|…/).map(norm).filter((f) => f.length >= 8);
  if (fragments.length === 0) return null;
  for (const section of sections) {
    const whole = norm(section.text.replace(/\n/g, " "));
    let from = 0;
    let ok = true;
    for (const f of fragments) {
      const at = whole.indexOf(f, from);
      if (at < 0) { ok = false; break; }
      from = at + f.length;
    }
    if (!ok) continue;
    const head = fragments[0].slice(0, 40);
    const lines = section.text.split("\n");
    // prefer the line holding the whole first fragment: sibling subdivisions can share their opening words
    let lineIndex = lines.findIndex((l) => norm(l).includes(fragments[0]));
    if (lineIndex < 0) lineIndex = lines.findIndex((l) => norm(l).includes(head));
    if (lineIndex < 0) {
      // the quote starts across a line join: take the last line whose text begins the fragment
      lineIndex = lines.findIndex((l, i) => norm(lines.slice(i, i + 2).join(" ")).includes(head));
    }
    return { section, pinpoint: section.cite + subdivisionAt(section.text, Math.max(0, lineIndex)) };
  }
  return null;
}
