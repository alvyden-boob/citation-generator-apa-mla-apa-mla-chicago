// The lookup half of the engine. It runs in the visitor's browser and talks
// to the two public library services the plan chose, both keyless and
// CORS-open: Crossref (api.crossref.org) for DOIs and title search, the
// Open Library (openlibrary.org) for ISBNs. A web address cannot be scraped
// from a browser (no CORS on arbitrary sites), so it is read from the
// address itself and every field it fills is marked "assumed".
// This module never shows words to a visitor: it returns note/stage keys
// that the tool maps to lib/ui-strings.ts.

import type { FieldProvenance, NoteKey, SourceFields, StageKey } from "./types";
import { recognizeQuery, siteNameFromHost, titleFromSlug, type Recognition } from "./recognize";

export type LookupResult = {
  fields: Partial<SourceFields>;
  provenance: FieldProvenance;
  noteKey: NoteKey | null;
  stageKey: StageKey | null;
};

const LOOKUP_TIMEOUT_MS = 8000;
// Crossref's polite pool: named lookups are throttled far less aggressively
// than anonymous ones. This is the site's own contact address.
const CROSSREF_MAILTO = "hello@citationgeneratoronline.com";

function withTimeout<T>(promise: Promise<T>, ms = LOOKUP_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("lookup-timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function fetchJsonOnce(url: string): Promise<unknown> {
  const response = await withTimeout(
    fetch(url, { headers: { Accept: "application/json" }, mode: "cors" }),
  );
  if (!response.ok) throw new Error(`http-${response.status}`);
  return response.json();
}

async function fetchJson(url: string): Promise<unknown> {
  // Crossref's anonymous pool rate-limits bursts (429) — and its 429 carries
  // no CORS header, so the browser surfaces it as a rejected fetch, not a
  // status. One retry after a short backoff makes a single lookup reliable.
  // A status that does answer (a DOI with no record, a bad query) is a
  // result, not a failure, and is not retried.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fetchJsonOnce(url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const answered = /^http-\d+$/.test(message);
      const retryable = !answered || message === "http-429" || /^http-5/.test(message);
      if (!retryable || attempt === 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 900));
    }
  }
  throw new Error("lookup-failed");
}

type CrossrefAuthor = { given?: string; family?: string; name?: string };
type CrossrefWork = {
  DOI?: string;
  title?: string[];
  author?: CrossrefAuthor[];
  "container-title"?: string[];
  publisher?: string;
  issued?: { "date-parts"?: number[][] };
  volume?: string;
  issue?: string;
  page?: string;
  URL?: string;
};

function authorsFromCrossref(author: CrossrefAuthor[] | undefined) {
  return (author ?? [])
    .slice(0, 30)
    .map((a) => ({
      family: a.family ?? a.name ?? "",
      given: a.given ?? "",
    }))
    .filter((a) => a.family);
}

function yearFromCrossref(work: CrossrefWork): string {
  const parts = work.issued?.["date-parts"]?.[0];
  return parts && parts[0] ? String(parts[0]) : "";
}

function fieldsFromCrossref(work: CrossworkFields, doiUrl: string) {
  const fields: Partial<SourceFields> = {};
  const provenance: FieldProvenance = {};
  const authors = authorsFromCrossref(work.author);
  const title = work.title?.[0] ?? "";
  const container = work["container-title"]?.[0] ?? work.publisher ?? "";
  const year = yearFromCrossref(work);
  if (authors.length) (fields.authors = authors), (provenance.authors = "found");
  if (title) (fields.title = title), (provenance.title = "found");
  if (container) (fields.container = container), (provenance.container = "found");
  if (year) (fields.year = year), (provenance.year = "found");
  if (work.volume) (fields.volume = work.volume), (provenance.volume = "found");
  if (work.issue) (fields.issue = work.issue), (provenance.issue = "found");
  if (work.page) (fields.pages = work.page), (provenance.pages = "found");
  if (doiUrl) (fields.urlDoi = doiUrl), (provenance["url-doi"] = "found");
  return { fields, provenance };
}
type CrossworkFields = CrossrefWork;

async function lookupDoi(doi: string): Promise<LookupResult> {
  const doiUrl = `https://doi.org/${doi}`;
  try {
    const json = (await fetchJson(
      `https://api.crossref.org/works/${encodeURIComponent(doi)}?mailto=${CROSSREF_MAILTO}`,
    )) as { message?: CrossrefWork };
    const work = json.message;
    if (!work) throw new Error("no-message");
    const { fields, provenance } = fieldsFromCrossref(work, doiUrl);
    if (!Object.keys(fields).length) throw new Error("empty-record");
    return { fields, provenance, noteKey: null, stageKey: "stageCrossrefDoi" };
  } catch {
    // No record (or the service is unreachable): the DOI itself is still
    // usable — an assumed field the visitor keeps or corrects.
    return {
      fields: { urlDoi: doiUrl },
      provenance: { "url-doi": "assumed" },
      noteKey: "noteNoDoiRecord",
      stageKey: "stageCrossrefDoi",
    };
  }
}

type OpenLibraryBook = {
  title?: string;
  authors?: { name: string }[];
  publishers?: { name: string }[];
  publish_date?: string;
};

function splitPersonName(name: string): { family: string; given: string } {
  const tokens = name.trim().split(/\s+/).filter(Boolean);
  if (tokens.length <= 1) return { family: name.trim(), given: "" };
  const family = tokens[tokens.length - 1];
  return { family, given: tokens.slice(0, -1).join(" ") };
}

async function lookupIsbn(isbn: string): Promise<LookupResult> {
  const key = `ISBN:${isbn}`;
  try {
    const json = (await fetchJson(
      `https://openlibrary.org/api/books?bibkeys=${key}&format=json&jscmd=data`,
    )) as Record<string, OpenLibraryBook>;
    const book = json[key];
    if (!book || !book.title) throw new Error("no-record");
    const fields: Partial<SourceFields> = {};
    const provenance: FieldProvenance = {};
    const authors = (book.authors ?? []).slice(0, 30).map((a) => splitPersonName(a.name));
    const publisher = book.publishers?.[0]?.name ?? "";
    const yearMatch = (book.publish_date ?? "").match(/\d{4}/);
    if (authors.length) (fields.authors = authors), (provenance.authors = "found");
    (fields.title = book.title), (provenance.title = "found");
    if (publisher) (fields.container = publisher), (provenance.container = "found");
    if (yearMatch) (fields.year = yearMatch[0]), (provenance.year = "found");
    (fields.urlDoi = `https://openlibrary.org/isbn/${isbn}`), (provenance["url-doi"] = "found");
    return { fields, provenance, noteKey: null, stageKey: "stageOpenLibrary" };
  } catch {
    return {
      fields: {},
      provenance: {},
      noteKey: "noteNoIsbnRecord",
      stageKey: "stageOpenLibrary",
    };
  }
}

function lookupAddress(url: string, host: string, slug: string): LookupResult {
  const fields: Partial<SourceFields> = {};
  const provenance: FieldProvenance = {};
  const site = siteNameFromHost(host);
  const guessed = titleFromSlug(slug);
  if (guessed) (fields.title = guessed), (provenance.title = "assumed");
  if (site) (fields.container = site), (provenance.container = "assumed");
  (fields.urlDoi = url), (provenance["url-doi"] = "assumed");
  return { fields, provenance, noteKey: "noteFromAddress", stageKey: "stageAddress" };
}

function titleTokens(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

// Share of `a`'s words that also appear in `b` — directional, so a short
// query hiding inside a much longer title does not score as a full match.
function tokenShare(a: string, b: string): number {
  const setA = new Set(titleTokens(a));
  const setB = new Set(titleTokens(b));
  if (!setA.size || !setB.size) return 0;
  let shared = 0;
  for (const w of setA) if (setB.has(w)) shared += 1;
  return shared / setA.size;
}

async function lookupTitle(query: string): Promise<LookupResult> {
  try {
    const url =
      "https://api.crossref.org/works?rows=3&select=DOI,title,author,container-title,publisher,issued,volume,issue,page,URL&query.bibliographic=" +
      encodeURIComponent(query.slice(0, 300)) +
      `&mailto=${CROSSREF_MAILTO}`;
    const json = (await fetchJson(url)) as { message?: { items?: CrossrefWork[] } };
    const items = json.message?.items ?? [];
    if (!items.length) return { fields: {}, provenance: {}, noteKey: null, stageKey: "stageCrossrefTitle" };
    const best = items[0];
    const foundTitle = best.title?.[0] ?? "";
    // Both directions: the found title must cover the query's words (it is
    // about this work) and be mostly composed of them (it is this work, not
    // another paper that merely mentions the phrase inside a longer,
    // foreign-language title of its own).
    const coverage = tokenShare(query, foundTitle);
    const precision = tokenShare(foundTitle, query);
    const close = foundTitle !== "" && coverage >= 0.5 && precision >= 0.5;
    if (!close) {
      return { fields: {}, provenance: {}, noteKey: null, stageKey: "stageCrossrefTitle" };
    }
    const { fields, provenance } = fieldsFromCrossref(best, best.URL ?? "");
    return { fields, provenance, noteKey: "noteTitleMatch", stageKey: "stageCrossrefTitle" };
  } catch {
    return {
      fields: {},
      provenance: {},
      noteKey: "noteLookupUnavailable",
      stageKey: "stageCrossrefTitle",
    };
  }
}

export async function lookupSource(query: string): Promise<LookupResult> {
  const recognition: Recognition = recognizeQuery(query);
  switch (recognition.kind) {
    case "doi":
      return lookupDoi(recognition.doi);
    case "isbn":
      return lookupIsbn(recognition.isbn);
    case "url":
      return lookupAddress(recognition.url, recognition.host, recognition.slug);
    case "title": {
      const result = await lookupTitle(recognition.text);
      if (recognition.fromLongPaste && !result.fields.title) {
        // A long paste with no library match: its first line is the title.
        result.fields.title = recognition.text;
        result.provenance.title = "assumed";
        if (!result.noteKey) result.noteKey = "noteLongPaste";
      }
      return result;
    }
    default:
      return { fields: {}, provenance: {}, noteKey: null, stageKey: null };
  }
}

export function stageKeyFor(query: string): StageKey | null {
  const recognition = recognizeQuery(query);
  switch (recognition.kind) {
    case "doi":
      return "stageCrossrefDoi";
    case "isbn":
      return "stageOpenLibrary";
    case "url":
      return "stageAddress";
    case "title":
      return "stageCrossrefTitle";
    default:
      return null;
  }
}
