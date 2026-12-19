// Text normalisation and verbatim-grounding helpers.
// A model "quote" counts as grounded only if, after the same normalisation is
// applied to both sides, it appears as a contiguous substring of the source.

const QUOTE_MAP: Record<string, string> = {
  "\u2018": "'", "\u2019": "'", "\u201A": "'", "\u201B": "'",
  "\u201C": '"', "\u201D": '"', "\u201E": '"', "\u201F": '"',
  "\u2010": "-", "\u2011": "-", "\u2013": "-", "\u2014": "-", "\u2012": "-", "\u2212": "-",
  "\u00A0": " ", "\u2009": " ", "\u202F": " ",
  "\u2022": " ", "\u25E6": " ", "\u25AA": " ", "\u2023": " ", "\uF0B7": " ",
  "\u2026": "...",
};

/** Canonical form used for all matching. Lowercase, unified punctuation, no hyphen line-breaks, single spaces. */
export function norm(s: string): string {
  let t = s.replace(/[\u2018-\u201F\u2010-\u2014\u2212\u00A0\u2009\u202F\u2022\u25E6\u25AA\u2023\uF0B7\u2026]/g, (c) => QUOTE_MAP[c] ?? c);
  t = t.replace(/(\w)-\s*\n\s*(\w)/g, "$1$2"); // de-hyphenate line wraps
  t = t.toLowerCase();
  t = t.replace(/[“”"'`]/g, ""); // quotes are often dropped or changed by models
  t = t.replace(/[^\p{L}\p{N}%$.,;:()/&-]+/gu, " ");
  t = t.replace(/\s+/g, " ").trim();
  // trailing punctuation differences should not break a match
  t = t.replace(/[.,;:]+$/g, "");
  return t;
}

export function words(s: string): string[] {
  return norm(s).split(" ").filter((w) => w.length > 0);
}

export interface GroundHit {
  ok: boolean;
  page: number | null;
}

/**
 * Verify that `quote` occurs in the given pages (verbatim after normalisation).
 * Quotes may span a page boundary, so adjacent pages are also checked joined.
 * Ellipses inside a quote are treated as separators: every fragment must occur, in order, on the same page window.
 */
export function ground(quote: string, pages: { page: number; text: string }[]): GroundHit {
  const parts = quote.split(/\.\.\.|…|\[\.\.\.\]/).map((f) => norm(f)).filter((f) => f.length > 0);
  // A single short quote ("Hospitals.") is allowed (min 4 chars); with ellipses each fragment must be substantial.
  const fragments = parts.length === 1 ? parts.filter((f) => f.length >= 4) : parts.filter((f) => f.length >= 8);
  if (fragments.length === 0) return { ok: false, page: null };
  const normPages = pages.map((p) => ({ page: p.page, n: norm(p.text) }));
  for (let i = 0; i < normPages.length; i++) {
    const windows = [normPages[i].n];
    if (i + 1 < normPages.length) windows.push(norm(pages[i].text + "\n" + pages[i + 1].text));
    for (const w of windows) {
      let from = 0;
      let all = true;
      for (const f of fragments) {
        const at = w.indexOf(f, from);
        if (at < 0) { all = false; break; }
        from = at + f.length;
      }
      if (all) {
        // page of the first fragment
        const first = fragments[0];
        // starts on page i unless it lies wholly on the next page
        const onNext = i + 1 < normPages.length && !normPages[i].n.includes(first) && normPages[i + 1].n.includes(first);
        const page = onNext ? normPages[i + 1].page : normPages[i].page;
        return { ok: true, page };
      }
    }
  }
  return { ok: false, page: null };
}

/** Share of `sentence` tokens that appear, in sequence-insensitive fashion, in `quote`. Used for coverage. */
export function overlap(sentence: string, quote: string): number {
  const a = words(sentence);
  if (a.length === 0) return 0;
  const qn = norm(quote);
  const sn = norm(sentence);
  if (qn.includes(sn) || (sn.length > 40 && sn.includes(qn) && qn.length / sn.length > 0.6)) return 1;
  const b = new Set(words(quote));
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  return hit / a.length;
}

/** Extract the first JSON object from a model reply (tolerates think blocks, code fences, prose). */
export function parseJsonObject(raw: string): unknown {
  let s = raw.replace(/<think>[\s\S]*?<\/think>/gi, "");
  s = s.replace(/```(?:json)?/gi, "");
  const start = s.indexOf("{");
  if (start < 0) throw new Error("no JSON object in reply");
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return JSON.parse(s.slice(start, i + 1));
    }
  }
  throw new Error("unterminated JSON object in reply");
}

export function clip(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}

/** Stable short hash (FNV-1a, hex) for request keys in recordings. */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
