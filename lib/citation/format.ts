// Citation formatters: APA 7, MLA 9, Chicago (note style), IEEE and Harvard.
// Each returns runs (text + italic flags) so the UI can italicise container
// names, plus the plain text and the in-text form.
//
// These functions are the product: every acceptance sample checks their
// output. Run checks/citation-samples.ts after any change here.
// Style rules follow the official manuals: the Publication Manual of the APA
// (7th ed.), the MLA Handbook (9th ed.), the Chicago Manual of Style (notes),
// the IEEE Editorial Style Manual and Harvard's official guidance.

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

// APA: the author element closes with a period. Initials carry their own
// ("Smith, J. M."); an organisation name with none gains one —
// "World Health Organization. (2026, July 31). Heat and health."
function withFullStop(name: string): string {
  return name && !name.endsWith(".") ? `${name}.` : name;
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

// IEEE: initials before the family name — "J. Smith"; "and" before the second
// of two, a comma list with ", and" before the last of up to six, "et al."
// beyond (IEEE Editorial Style Manual, editorial names section).
export function authorsIeee(authors: AuthorName[]): string {
  const names = authors.map((a) => (a.given ? `${initialsOf(a.given)} ${a.family}` : a.family));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  if (names.length <= 6) return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
  return `${names[0]} et al.`;
}

// Harvard: family + initials, ampersand before the last name with no comma
// before it — "Smith, J., Jones, K. & Lee, L."
export function authorsHarvard(authors: AuthorName[]): string {
  const names = authors.map((a) => (a.given ? `${a.family}, ${initialsOf(a.given)}` : a.family));
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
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

// IEEE closes an online source with "[Online]. Available: <url>".
function ieeeOnline(runs: Run[], url: string): void {
  if (!url) return;
  const last = runs[runs.length - 1];
  if (last) {
    const t = last.text.trimEnd();
    if (!/[.!?]$/.test(t)) last.text = `${t}.`;
  }
  runs.push({ text: ` [Online]. Available: ${url}` });
}

// Harvard closes an online source with "Available at: <url>.".
function harvardAvailable(runs: Run[], url: string): void {
  if (!url) return;
  const last = runs[runs.length - 1];
  if (last) {
    const t = last.text.trimEnd();
    if (!/[.!?]$/.test(t)) last.text = `${t}.`;
  }
  runs.push({ text: ` Available at: ${url}.` });
}

// APA's running date: "(2023, June 14)" from a typed "June 14, 2023".
function apaDateOf(date: string, year: string): string {
  const d = date.trim();
  // A bare year typed into the date field ("2023") is still a date.
  if (/^\d{4}$/.test(d)) return d;
  const m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(d);
  return m ? `${m[3]}, ${m[1].replace(/\.$/, "")} ${m[2]}` : year || ND;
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
  const date = fields.date.trim();
  const channel = fields.channel.trim();
  const degree = fields.degree.trim();
  const database = fields.database.trim();

  if (style === "apa") {
    // A typed full date is part of the reference for dated web pages too
    // (APA 7: "World Health Organization. (2026, July 31). …"); sites without
    // one keep the year alone, because apaDateOf falls back to the year.
    const y =
      sourceType === "newspaper" || sourceType === "youtube" || sourceType === "website" || sourceType === "ai"
        ? apaDateOf(date, year)
        : year || ND;
    // withFullStop: the author element always ends in a period (APA 7) —
    // "Lin, M." already does; "World Health Organization" gains one.
    const authorPart = withFullStop(authorsApa(authors));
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
    } else if (sourceType === "newspaper") {
      if (authorPart) pushPlain(runs, `${authorPart} (${y}). ${title}. `);
      else pushPlain(runs, `${title}. (${y}). `);
      if (container) pushItalic(runs, container);
      pushPlain(runs, pages ? `, p. ${pages}. ` : ". ");
    } else if (sourceType === "youtube") {
      const who = channel ? withFullStop(channel) : authorPart;
      if (who) pushPlain(runs, `${who} (${y}). `);
      else pushPlain(runs, `${title}. (${y}). `);
      pushItalic(runs, title);
      pushPlain(runs, " [Video]. ");
      pushItalic(runs, container || "YouTube");
      pushPlain(runs, ". ");
    } else if (sourceType === "thesis") {
      if (authorPart) pushPlain(runs, `${authorPart} (${y}). `);
      // The italic title always follows (or leads when no author was
      // identified — printed exactly once). With no author the title takes
      // the author position, so APA 7 puts the date after the bracket.
      pushItalic(runs, title);
      pushPlain(runs, ` [${degree || "Doctoral dissertation"}${container ? `, ${container}` : ""}].`);
      if (!authorPart) pushPlain(runs, ` (${y}).`);
      if (database) pushPlain(runs, ` ${database}.`);
    } else if (sourceType === "ai") {
      // APA 7: the company is the author and the tool names the generated
      // text in brackets — OpenAI. (2023). Trade tariff effects [ChatGPT]. URL
      const who = authorPart || (channel ? withFullStop(channel) : "");
      if (who) pushPlain(runs, `${who} (${y}). `);
      if (!who) {
        // APA 7, no author and no tool typed: the title moves to the author
        // position — Title. (2023). URL — printed exactly once.
        pushPlain(runs, `${title}. (${y}). `);
      } else if (authorPart && channel) {
        // The bracket names the tool only when the tool is not already the
        // author slot (an author-less entry with just a tool typed would
        // otherwise read "ChatGPT. (2023). Title [ChatGPT].").
        pushPlain(runs, `${title} [${channel}]. `);
      } else {
        pushPlain(runs, `${title}. `);
      }
      // The URL is appended once for every APA source by the shared
      // appendUrl after this chain — calling it here printed it twice.
    } else {
      // website and journal article (unchanged APA behaviour)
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
    if (sourceType === "book") {
      if (authorPart) pushPlain(runs, `${authorPart}. `);
      pushItalic(runs, title);
      pushPlain(runs, ".");
      if (container) pushPlain(runs, ` ${container},`);
      if (year) pushPlain(runs, ` ${year}.`);
    } else if (sourceType === "newspaper") {
      if (authorPart) pushPlain(runs, `${authorPart}. `);
      pushPlain(runs, `\u201C${title}.\u201D `);
      if (container) pushItalic(runs, container);
      const segs: string[] = [];
      if (date || year) segs.push(date || year);
      if (pages) segs.push(`p. ${pages}`);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
      appendUrl(runs, url);
    } else if (sourceType === "youtube") {
      const who = channel || authorPart;
      if (who) pushPlain(runs, `${who}. `);
      pushPlain(runs, `\u201C${title}.\u201D `);
      pushItalic(runs, container || "YouTube");
      pushPlain(runs, date || year ? `, ${date || year}.` : ".");
      appendUrl(runs, url);
    } else if (sourceType === "thesis") {
      if (authorPart) pushPlain(runs, `${authorPart}. `);
      pushItalic(runs, title);
      const segs: string[] = [];
      if (year) segs.push(year);
      if (container) segs.push(container);
      segs.push(degree || "PhD dissertation");
      pushPlain(runs, `. ${segs.join(", ")}.`);
      appendUrl(runs, url);
    } else if (sourceType === "ai") {
      // MLA 9, simplified: OpenAI. "Trade tariff effects." ChatGPT, 2023, URL
      if (authorPart) pushPlain(runs, `${authorPart}. `);
      pushPlain(runs, `\u201C${title}.\u201D `);
      const segs: string[] = [];
      if (channel) segs.push(channel);
      if (date || year) segs.push(date || year);
      if (url) segs.push(url);
      pushPlain(runs, segs.length ? `${segs.join(", ")}.` : ".");
    } else {
      // website and journal article (unchanged MLA behaviour)
      if (authorPart) pushPlain(runs, `${authorPart}. `);
      pushPlain(runs, `\u201C${title}.\u201D `);
      if (container) pushItalic(runs, container);
      // Assemble the tail so an empty field never leaves a stray comma
      // (an AI chat or a bare web page has no container, volume or pages).
      const segs: string[] = [];
      if (volume) segs.push(`vol. ${volume}`);
      if (issue) segs.push(`no. ${issue}`);
      // A web page's typed full date ("31 July 2026") outranks the bare year.
      if (date || year) segs.push(date || year);
      if (pages) segs.push(`pp. ${pages}`);
      if (url) segs.push(url);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
    }
  } else if (style === "chicago") {
    // Chicago note style: the form pasted into a footnote.
    const natural = authorsNatural(authors);
    if (sourceType === "book") {
      if (natural) pushPlain(runs, `${natural}, `);
      pushItalic(runs, title);
      const tail = [container, year].filter(Boolean).join(", ");
      pushPlain(runs, tail ? ` (${tail}).` : ".");
    } else if (sourceType === "newspaper") {
      if (natural) pushPlain(runs, `${natural}, `);
      pushPlain(runs, `\u201C${title},\u201D `);
      if (container) pushItalic(runs, container);
      const segs: string[] = [];
      if (date || year) segs.push(date || year);
      if (pages) segs.push(`p. ${pages}`);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
    } else if (sourceType === "youtube") {
      const who = channel || natural;
      if (who) pushPlain(runs, `${who}, `);
      pushPlain(runs, `\u201C${title},\u201D `);
      pushItalic(runs, container || "YouTube");
      pushPlain(runs, date || year ? `, ${date || year}.` : ".");
    } else if (sourceType === "thesis") {
      if (natural) pushPlain(runs, `${natural}, `);
      pushItalic(runs, title);
      const segs = [degree || "PhD dissertation", container, year].filter(Boolean);
      pushPlain(runs, segs.length ? `, ${segs.join(", ")}.` : ".");
    } else if (sourceType === "ai") {
      // Chicago note, simplified: OpenAI, "Trade tariff effects," ChatGPT,
      // 2023, URL. The quoted title keeps its comma while elements follow.
      if (natural) pushPlain(runs, `${natural}, `);
      const tail: string[] = [];
      if (channel) tail.push(channel);
      if (date || year) tail.push(date || year);
      if (url) tail.push(url);
      pushPlain(runs, tail.length ? `\u201C${title},\u201D ` : `\u201C${title}.\u201D `);
      pushPlain(runs, `${tail.join(", ")}.`);
    } else {
      // website and journal article (unchanged behaviour)
      if (natural) pushPlain(runs, `${natural}, `);
      // A bare source (an AI chat reply, a page with no container or year)
      // closes the quoted title with its full stop; anything after it takes
      // the comma before the next element.
      const hasTail = Boolean(container || date || year);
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
        pushPlain(runs, `${date || year ? `, ${date || year}` : ""}.`);
      } else if (date || year) {
        pushPlain(runs, `${date || year}.`);
      }
    }
    appendUrl(runs, url);
  } else if (style === "ieee") {
    // IEEE Editorial Style Manual: initials-before-family authors, quoted
    // article and chapter titles, italic book and journal titles, full
    // "vol. / no. / pp." tails. Reference lists number the entries "[1]",
    // which the list renderer supplies — the entry text itself starts at
    // the author.
    const a = authorsIeee(authors);
    if (sourceType === "book") {
      if (a) pushPlain(runs, `${a}, `);
      pushItalic(runs, title);
      const segs = [container, year].filter(Boolean);
      pushPlain(runs, segs.length ? `, ${segs.join(", ")}.` : ".");
      ieeeOnline(runs, url);
    } else if (sourceType === "journal") {
      if (a) pushPlain(runs, `${a}, `);
      pushPlain(runs, `'${title},' `);
      if (container) pushItalic(runs, container);
      const segs = [volume ? `vol. ${volume}` : "", issue ? `no. ${issue}` : "", pages ? `pp. ${pages}` : "", year].filter(
        Boolean,
      );
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
      ieeeOnline(runs, url);
    } else if (sourceType === "newspaper") {
      if (a) pushPlain(runs, `${a}, `);
      pushPlain(runs, `'${title},' `);
      if (container) pushPlain(runs, container);
      const segs = [pages ? `p. ${pages}` : "", date || year].filter(Boolean);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
    } else if (sourceType === "youtube") {
      const who = channel || a;
      if (who) pushPlain(runs, `${who}, `);
      pushPlain(runs, `'${title},' `);
      pushItalic(runs, container || "YouTube");
      pushPlain(runs, date || year ? `, ${date || year}.` : ".");
      if (url) {
        pushPlain(runs, " [Online Video].");
        pushPlain(runs, ` Available: ${url}`);
      }
    } else if (sourceType === "thesis") {
      if (a) pushPlain(runs, `${a}, `);
      pushPlain(runs, `'${title},' `);
      const segs = [degree || "Ph.D. dissertation", container, year].filter(Boolean);
      pushPlain(runs, segs.length ? `${segs.join(", ")}.` : ".");
    } else {
      // website and AI chatbot reply
      if (a) pushPlain(runs, `${a}, `);
      pushPlain(runs, `'${title},' `);
      if (container) pushItalic(runs, container);
      pushPlain(runs, year ? `, ${year}.` : ".");
      ieeeOnline(runs, url);
    }
  } else {
    // Harvard: family + initials, "(year)" after the authors, single-quoted
    // article titles, italic book and journal titles, "Available at:" URLs.
    const a = authorsHarvard(authors);
    const y = year || ND;
    if (sourceType === "book") {
      if (a) pushPlain(runs, `${a} (${y}) `);
      pushItalic(runs, title);
      if (!a) pushPlain(runs, ` (${y})`);
      pushPlain(runs, ".");
      if (container) pushPlain(runs, ` ${container}.`);
    } else if (sourceType === "journal") {
      if (a) pushPlain(runs, `${a} (${y}) `);
      pushPlain(runs, `'${title}'`);
      if (container) {
        pushPlain(runs, ", ");
        pushItalic(runs, container);
      }
      const volPart = volume ? `${volume}${issue ? `(${issue})` : ""}` : "";
      const segs = [volPart, pages ? `pp. ${pages}` : ""].filter(Boolean);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
    } else if (sourceType === "newspaper") {
      if (a) pushPlain(runs, `${a} (${y}) `);
      pushPlain(runs, `'${title}'`);
      if (container) {
        pushPlain(runs, ", ");
        pushItalic(runs, container);
      }
      const segs = [date, pages ? `p. ${pages}` : ""].filter(Boolean);
      pushPlain(runs, segs.length ? `${container ? ", " : " "}${segs.join(", ")}.` : ".");
    } else if (sourceType === "youtube") {
      const who = channel || a;
      if (who) pushPlain(runs, `${who} (${y}) `);
      pushPlain(runs, `'${title}' [Online video].`);
      harvardAvailable(runs, url);
    } else if (sourceType === "thesis") {
      if (a) pushPlain(runs, `${a} (${y}) `);
      pushItalic(runs, title);
      pushPlain(runs, ".");
      const segs = [degree || "PhD thesis", container, database].filter(Boolean);
      pushPlain(runs, segs.map((s) => ` ${s}.`).join(""));
      harvardAvailable(runs, url);
    } else {
      // website and AI chatbot reply
      if (a) pushPlain(runs, `${a} (${y}) `);
      pushPlain(runs, `'${title}'`);
      if (container) {
        pushPlain(runs, ", ");
        pushItalic(runs, container);
      }
      pushPlain(runs, ".");
      harvardAvailable(runs, url);
    }
  }

  const text = joinRuns(runs);
  const runsOut: Run[] = [];
  let buffer = "";
  for (const run of runs) {
    // re-join with single spaces but keep italic boundaries
    if (run.italic) {
      if (buffer) {
        pushPlain(runsOut, buffer);
        buffer = "";
      }
      pushItalic(runsOut, run.text);
    } else {
      buffer += run.text;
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
    // The in-text date follows the reference: a typed full date counts.
    const y = apaDateOf(date, year);
    inText = fams ? `(${fams}, ${y})` : `(${shortenTitle(title)}, ${y})`;
  } else if (style === "mla") {
    inText = fams ? `(${fams}${p1 ? ` ${p1}` : ""})` : `("${shortenTitle(title)}"${p1 ? ` ${p1}` : ""})`;
  } else if (style === "chicago") {
    const y = year || ND;
    inText = fams ? `(${fams}, ${y}${p1 ? `, ${p1}` : ""})` : `(${shortenTitle(title)}, ${y})`;
  } else if (style === "ieee") {
    // IEEE in-text citations are numbers: "[1]", "[2]" — the list renderer
    // numbers the entries, so the first reference is "[1]".
    inText = "[1]";
  } else {
    const y = year || ND;
    inText = fams ? `(${fams}, ${y})` : `(${shortenTitle(title)}, ${y})`;
  }

  return { runs: merged, text, inText };
}
