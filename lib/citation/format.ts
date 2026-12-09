// Citation formatters: APA 7, MLA 9, Chicago (note style, the form you paste
// into a footnote). Each returns runs (text + italic flags) so the UI can
// italicise container names, plus the plain text and the in-text form.
//
// These three functions are the product: every acceptance sample checks their
// output. Run checks/citation-samples.ts after any change here.

import { parseAuthors } from "./parse";
import type { AuthorName, FormattedCitation, Run, SourceFields, SourceTypeKey, StyleKey } from "./types";

export function parseAuthorLines(raw: string): AuthorName[] {
  return parseAuthors(raw);
}

const ND = "n.d.";

function initialsOf(given: string): string {
  return given
    .split(/[\s.]+/)
    .filter(Boolean)
    .map((token) => `${token[0].toUpperCase()}.`)
    .join(" ");
}

// APA: family + initials — "Smith, J. M."
export function authorsApa(authors: AuthorName[]): string {
  const names = authors.map((a) => {
    const initials = initialsOf(a.given);
    return initials ? `${a.family}, ${initials}` : a.family;
  });
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]}, & ${names[1]}`;
  if (names.length <= 20) return `${names.slice(0, -1).join(", ")}, & ${names[names.length - 1]}`;
  return `${names.slice(0, 19).join(", ")}, \u2026 ${names[names.length - 1]}`;
}

// MLA: family + full given — "Smith, Jane"; two authors joined with "and";
// three or more take et al.
export function authorsMla(authors: AuthorName[]): string {
  if (authors.length === 0) return "";
  const first = authors[0];
  const inverted = first.given ? `${first.family}, ${first.given}` : first.family;
  if (authors.length === 1) return inverted;
  if (authors.length === 2) {
    const second = authors[1];
    const natural = second.given ? `${second.given} ${second.family}` : second.family;
    return `${inverted}, and ${natural}`;
  }
  return `${inverted}, et al`;
}

// Chicago note style lists authors in natural order — "Jane Smith and Kip Jones"
export function authorsNatural(authors: AuthorName[]): string {
  const natural = authors.map((a) => (a.given ? `${a.given} ${a.family}` : a.family));
  if (natural.length === 0) return "";
  if (natural.length === 1) return natural[0];
  if (natural.length === 2) return `${natural[0]} and ${natural[1]}`;
  if (natural.length <= 10) return `${natural.slice(0, -1).join(", ")}, and ${natural[natural.length - 1]}`;
  return `${natural[0]} et al.`;
}

// In-text family names: "Smith", "Smith & Jones", "Smith et al."
function inTextAuthors(authors: AuthorName[]): string {
  if (authors.length === 0) return "";
  if (authors.length === 1) return authors[0].family;
  if (authors.length === 2) return `${authors[0].family} & ${authors[1].family}`;
  return `${authors[0].family} et al.`;
}

function shortenTitle(title: string, maxWords = 4): string {
  const words = title.replace(/["\u201C\u201D.]/g, "").split(/\s+/).filter(Boolean);
  if (words.length && /^(the|a|an)$/i.test(words[0])) words.shift();
  return words.slice(0, maxWords).join(" ");
}

function firstPage(pages: string): string {
  const m = /\d+/.exec(pages);
  return m ? m[0] : "";
}

function pushPlain(runs: Run[], text: string): void {
  if (text) runs.push({ text });
}
function pushItalic(runs: Run[], text: string): void {
  if (text) runs.push({ text, italic: true });
}

function joinRuns(runs: Run[]): string {
  return runs
    .map((r) => r.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function appendUrl(runs: Run[], url: string): void {
  if (!url) return;
  // The URL follows the entry's closing period: "…, 45-58. https://doi.org/…".
  const last = runs[runs.length - 1];
  if (!last) {
    runs.push({ text: `. ${url}` });
    return;
  }
  const trimmed = last.text.trimEnd();
  // A closing quote after the full stop still counts as terminal
  // punctuation ("…garden." not "…garden.”.").
  if (!/[.!?”’]$/.test(trimmed)) last.text = `${trimmed}.`;
  else last.text = trimmed;
  runs.push({ text: ` ${url}` });
}

export function formatCitation(fields: SourceFields, style: StyleKey, sourceType: SourceTypeKey): FormattedCitation {
  const runs: Run[] = [];
  const authors = fields.authors;
  const title = fields.title.trim();
  const container = fields.container.trim();
  const year = fields.year.trim();
  const volume = fields.volume.trim();
  const issue = fields.issue.trim();
  const pages = fields.pages.trim();
  const url = fields.urlDoi.trim();

  if (style === "apa") {
    const y = year || ND;
    const authorPart = authorsApa(authors);
    if (sourceType === "book") {
      if (authorPart) {
        pushPlain(runs, `${authorPart} (${y}). `);
        pushItalic(runs, title);
        pushPlain(runs, container ? ` ${container}.` : ".");
      } else {
        pushItalic(runs, title);
        pushPlain(runs, `. (${y}).`);
        if (container) pushPlain(runs, ` ${container}.`);
      }
    } else {
      if (authorPart) {
        pushPlain(runs, `${authorPart} (${y}). `);
        pushPlain(runs, `${title}. `);
      } else {
        pushPlain(runs, `${title}. (${y}). `);
      }
      if (container) {
        if (volume && issue) {
          pushItalic(runs, `${container}, ${volume}`);
          pushPlain(runs, `(${issue})${pages ? `, ${pages}` : ""}. `);
        } else if (volume) {
          pushItalic(runs, `${container}, ${volume}`);
          pushPlain(runs, `${pages ? `, ${pages}` : ""}. `);
        } else if (issue) {
          pushItalic(runs, container);
          pushPlain(runs, `(${issue})${pages ? `, ${pages}` : ""}. `);
        } else {
          pushItalic(runs, container);
          pushPlain(runs, pages ? `, ${pages}. ` : ". ");
        }
      }
    }
    appendUrl(runs, url);
  } else if (style === "mla") {
    const authorPart = authorsMla(authors);
    if (authorPart) pushPlain(runs, `${authorPart}. `);
    if (sourceType === "book") {
      pushItalic(runs, title);
      pushPlain(runs, ".");
      if (container) pushPlain(runs, ` ${container},`);
      if (year) pushPlain(runs, ` ${year}.`);
    } else {
      pushPlain(runs, `\u201C${title}.\u201D `);
      if (container) pushItalic(runs, container);
      // Assemble the tail so an empty field never leaves a stray comma
      // (an AI chat or a bare web page has no container, volume or pages).
      const segs: string[] = [];
      if (volume) segs.push(`vol. ${volume}`);
      if (issue) segs.push(`no. ${issue}`);
      if (year) segs.push(year);
      if (pages) segs.push(`pp. ${pages}`);
      if (url) segs.push(url);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
    }
  } else {
    // Chicago note style: the form pasted into a footnote.
    const natural = authorsNatural(authors);
    if (sourceType === "book") {
      if (natural) pushPlain(runs, `${natural}, `);
      pushItalic(runs, title);
      const tail = [container, year].filter(Boolean).join(", ");
      pushPlain(runs, tail ? ` (${tail}).` : ".");
    } else {
      if (natural) pushPlain(runs, `${natural}, `);
      // A bare source (an AI chat reply, a page with no container or year)
      // closes the quoted title with its full stop; anything after it takes
      // the comma before the next element.
      const hasTail = Boolean(container || year);
      pushPlain(runs, `\u201C${title}${hasTail ? "," : "."}\u201D `);
      if (sourceType === "journal") {
        if (container) {
          pushItalic(runs, container);
          pushPlain(
            runs,
            `${volume ? ` ${volume}` : ""}${issue ? `, no. ${issue}` : ""}${year ? ` (${year})` : ""}${
              pages ? `: ${pages}` : ""
            }.`,
          );
        } else if (year) {
          pushPlain(runs, `${year}.`);
        }
      } else if (container) {
        pushItalic(runs, container);
        pushPlain(runs, `${year ? `, ${year}` : ""}.`);
      } else if (year) {
        pushPlain(runs, `${year}.`);
      }
    }
    appendUrl(runs, url);
  }

  const text = joinRuns(runs);
  const runsOut: Run[] = [];
  let buffer = "";
  for (const run of runs) {
    // re-join with single spaces but keep italic boundaries
    buffer += run.text;
    if (run.italic) {
      const trimmedStart = buffer.replace(/^\s+/, "");
      const lead = buffer.slice(0, buffer.length - trimmedStart.length);
      if (lead) pushPlain(runsOut, lead);
      pushItalic(runsOut, trimmedStart);
      buffer = "";
    }
  }
  if (buffer) pushPlain(runsOut, buffer);
  // merge adjacent plain runs
  const merged: Run[] = [];
  for (const run of runsOut) {
    const prev = merged[merged.length - 1];
    if (prev && !prev.italic && !run.italic) prev.text += run.text;
    else merged.push({ ...run });
  }

  const fams = inTextAuthors(authors);
  const p1 = firstPage(pages);
  let inText = "";
  if (style === "apa") {
    const y = year || ND;
    inText = fams ? `(${fams}, ${y})` : `(${shortenTitle(title)}, ${y})`;
  } else if (style === "mla") {
    inText = fams ? `(${fams}${p1 ? ` ${p1}` : ""})` : `("${shortenTitle(title)}"${p1 ? ` ${p1}` : ""})`;
  } else {
    const y = year || ND;
    inText = fams ? `(${fams}, ${y}${p1 ? `, ${p1}` : ""})` : `(${shortenTitle(title)}, ${y})`;
  }

  return { runs: merged, text, inText };
}
