// What did the visitor paste? A DOI, an ISBN, a web address, or title words.
// Pure string work — no network, no imports.

export type Recognition =
  | { kind: "doi"; doi: string }
  | { kind: "isbn"; isbn: string }
  | { kind: "url"; url: string; host: string; slug: string }
  | { kind: "title"; text: string; fromLongPaste: boolean }
  | { kind: "none" };

function stripTrailingPunctuation(s: string): string {
  return s.replace(/[.,;)\]]+$/, "");
}

export function normalizeDoi(raw: string): string | null {
  let s = raw.trim();
  s = s.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  s = s.replace(/^https?:\/\/doi\.org\//i, "");
  s = s.replace(/^doi\s*:?\s*/i, "");
  s = s.replace(/^info\s*:\s*doi\s*:\s*/i, "");
  const m = s.match(/^(10\.\d{4,9}\/\S+)$/i);
  return m ? stripTrailingPunctuation(m[1]) : null;
}

export function isValidIsbn10(s: string): boolean {
  if (!/^[0-9]{9}[0-9Xx]$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = s[i];
    const value = ch === "X" || ch === "x" ? 10 : Number(ch);
    sum += (10 - i) * value;
  }
  return sum % 11 === 0;
}

export function isValidIsbn13(s: string): boolean {
  if (!/^[0-9]{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

export function normalizeIsbn(raw: string): string | null {
  const s = raw.trim().replace(/^isbn\s*:?/i, "").replace(/[\s-]/g, "");
  if (s.length === 10 && isValidIsbn10(s)) return s.toUpperCase();
  if (s.length === 13 && isValidIsbn13(s)) return s;
  return null;
}

export function recognizeUrl(raw: string): { url: string; host: string; slug: string } | null {
  let s = raw.trim();
  if (/\s/.test(s)) return null;
  if (!/^https?:\/\//i.test(s) && !/^www\./i.test(s)) {
    // A bare domain with a dot and a plausible TLD, optionally with a path.
    if (!/^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(s)) return null;
    // Reject things that only look like domains (e.g. "10.5/journal.x").
    if (/^10\./.test(s)) return null;
  }
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  let host = "";
  let path = "";
  try {
    const parsed = new URL(url);
    host = parsed.hostname.toLowerCase();
    path = parsed.pathname;
  } catch {
    return null;
  }
  const segments = path.split("/").filter(Boolean);
  const last = segments.length ? segments[segments.length - 1] : "";
  const slug = decodeURIComponent(last)
    .replace(/\.(html?|php|aspx?|jsp)$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return { url, host, slug };
}

function titleCaseFromSlug(slug: string): string {
  return slug
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

const LONG_PASTE_CHARS = 240;

/** Classify the query. A very long paste (a whole page of text) is treated as
 * a title source: its first non-empty line becomes the title guess. */
export function recognizeQuery(raw: string): Recognition {
  const query = raw.trim();
  if (!query) return { kind: "none" };

  const doi = normalizeDoi(query);
  if (doi) return { kind: "doi", doi };

  const isbn = normalizeIsbn(query);
  if (isbn) return { kind: "isbn", isbn };

  const url = recognizeUrl(query);
  if (url) return { kind: "url", ...url };

  const fromLongPaste = query.length > LONG_PASTE_CHARS || /\n\s*\S/.test(query);
  if (fromLongPaste) {
    const firstLine =
      query
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean) ?? query;
    let text = firstLine.length > LONG_PASTE_CHARS ? firstLine.slice(0, LONG_PASTE_CHARS) : firstLine;
    // Cut at a sentence end so the guess reads as a title, not a fragment.
    const sentenceEnd = text.match(/^(.{20,}?[.!?])\s/);
    if (sentenceEnd) text = sentenceEnd[1];
    return { kind: "title", text: text.replace(/\s+/g, " ").trim(), fromLongPaste: true };
  }
  return { kind: "title", text: query, fromLongPaste: false };
}

/** The site name a host suggests ("www.nature.com" → "Nature"). Assumed only:
 * the visitor checks it against the real page. */
export function siteNameFromHost(host: string): string {
  const clean = host.replace(/^www\./, "");
  const parts = clean.split(".").filter(Boolean);
  const core = parts.length >= 2 ? parts[parts.length - 2] : parts[0] ?? clean;
  return titleCaseFromSlug(core.replace(/[-_]+/g, " "));
}

export function titleFromSlug(slug: string): string {
  return titleCaseFromSlug(slug);
}
