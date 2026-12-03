// The four export shapes of the reference list: plain text, clipboard text
// (same content, delivered straight to the clipboard), BibTeX and CSL JSON.
// A reference list is submitted alphabetized, so every export sorts first.

import type { ExportFormatKey, ListEntry } from "./types";
import { formatCitation } from "./format";

function sortKey(entry: ListEntry): string {
  const family = entry.fields.authors[0]?.family ?? "";
  return (family || entry.fields.title || "").toLowerCase();
}

export function alphabetized(entries: ListEntry[]): ListEntry[] {
  return [...entries].sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);
    return ka.localeCompare(kb, "en");
  });
}

export function exportPlain(entries: ListEntry[]): string {
  return alphabetized(entries)
    .map((entry) => formatCitation(entry.fields, entry.style, entry.sourceType).text)
    .join("\n\n");
}

export function exportClipboardText(entries: ListEntry[]): string {
  return exportPlain(entries);
}

function bibtexType(entry: ListEntry): string {
  if (entry.sourceType === "journal") return "article";
  if (entry.sourceType === "book") return "book";
  return "misc";
}

function bibtexKey(entry: ListEntry): string {
  const stem = entry.fields.authors[0]?.family || entry.fields.title.split(/\s+/)[0] || "source";
  const year = entry.fields.year || "nd";
  return `${stem.toLowerCase().replace(/[^a-z0-9]/g, "")}${year}`;
}

function bibtexAuthors(entry: ListEntry): string {
  return entry.fields.authors
    .map((a) => (a.given ? `${a.family}, ${a.given}` : a.family))
    .join(" and ");
}

function bibField(name: string, value: string): string {
  return value ? `  ${name} = {${value}},\n` : "";
}

// BibTeX rejects a file whose entry keys repeat (the same source exported
// twice, or two Smiths in one year), so every key is made unique across the
// export: smith2020, smith2020a, smith2020b, …
function uniqueBibtexKey(base: string, used: Set<string>): string {
  if (!used.has(base)) return base;
  for (const letter of "abcdefghijklmnopqrstuvwxyz") {
    if (!used.has(`${base}${letter}`)) return `${base}${letter}`;
  }
  let n = 1;
  while (used.has(`${base}${n + 1}`)) n += 1;
  return `${base}${n + 1}`;
}

export function exportBibtex(entries: ListEntry[]): string {
  const used = new Set<string>();
  return (
    alphabetized(entries)
      .map((entry) => {
        const key = uniqueBibtexKey(bibtexKey(entry), used);
        used.add(key);
        let body = "";
        body += bibField("author", bibtexAuthors(entry));
        body += bibField("title", entry.fields.title);
        if (entry.sourceType === "journal") body += bibField("journal", entry.fields.container);
        if (entry.sourceType === "book") body += bibField("publisher", entry.fields.container);
        if (entry.sourceType === "website") body += bibField("howpublished", entry.fields.container);
        body += bibField("year", entry.fields.year);
        body += bibField("volume", entry.fields.volume);
        body += bibField("number", entry.fields.issue);
        body += bibField("pages", entry.fields.pages);
        const doi = entry.fields.urlDoi.match(/^(10\.\d{4,9}\/\S+)$/i)?.[1]
          ?? entry.fields.urlDoi.match(/doi\.org\/(10\.\d{4,9}\/\S+)$/i)?.[1]
          ?? "";
        body += bibField("doi", doi);
        body += bibField("url", entry.fields.urlDoi.startsWith("http") ? entry.fields.urlDoi : "");
        const trimmed = body.replace(/,\n$/, "\n");
        return `@${bibtexType(entry)}{${key},\n${trimmed}}`;
      })
      .join("\n\n") + "\n"
  );
}

function cslType(entry: ListEntry): string {
  if (entry.sourceType === "journal") return "article-journal";
  if (entry.sourceType === "book") return "book";
  return "webpage";
}

export function exportCslJson(entries: ListEntry[]): string {
  const items = alphabetized(entries).map((entry) => {
    const item: Record<string, unknown> = {
      id: entry.id,
      type: cslType(entry),
      title: entry.fields.title,
    };
    if (entry.fields.authors.length) {
      item.author = entry.fields.authors.map((a) => ({ family: a.family, given: a.given }));
    }
    if (entry.sourceType === "journal" && entry.fields.container) {
      item["container-title"] = entry.fields.container;
    }
    if (entry.sourceType !== "journal" && entry.fields.container) {
      item.publisher = entry.fields.container;
    }
    if (entry.fields.year) {
      const year = Number(entry.fields.year);
      if (Number.isFinite(year)) item.issued = { "date-parts": [[year]] };
    }
    if (entry.fields.volume) item.volume = entry.fields.volume;
    if (entry.fields.issue) item.issue = entry.fields.issue;
    if (entry.fields.pages) item.page = entry.fields.pages;
    const doi = entry.fields.urlDoi.match(/doi\.org\/(10\.\d{4,9}\/\S+)$/i)?.[1]
      ?? entry.fields.urlDoi.match(/^(10\.\d{4,9}\/\S+)$/i)?.[1];
    if (doi) item.DOI = doi;
    if (entry.fields.urlDoi.startsWith("http")) item.URL = entry.fields.urlDoi;
    return item;
  });
  return JSON.stringify(items, null, 2) + "\n";
}

export function exportList(entries: ListEntry[], format: ExportFormatKey): string {
  switch (format) {
    case "bibtex":
      return exportBibtex(entries);
    case "csljson":
      return exportCslJson(entries);
    case "clipboard":
    case "plain":
    default:
      return exportPlain(entries);
  }
}
