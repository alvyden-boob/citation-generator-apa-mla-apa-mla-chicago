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

function lookupUnavailable(error: unknown): boolean {
  // fetch's own network failure rejects with TypeError, a bounded fetch times
  // out with "lookup-timeout", and fetchJson throws http-429 / http-5xx. None
  // of those is a missing record, so the visitor gets the honest reason.
  const message = error instanceof Error ? error.message : "";
  return error instanceof TypeError || /lookup-timeout|http-(429|5\d\d)/.test(message);
}

async function fetchJson(url: string, attempt = 0, viaRelay = false): Promise<unknown> {
  // The lookup stays browser-side and keyless as the plan chose it. But a
  // visitor's browser can be walled off from the open catalogues (a restricted
  // network, a privacy extension, an offline CDN route): such a fetch fails
  // fast as a network error and the citation would always stop on the
  // empty-title error. When the browser cannot reach the catalogue itself,
  // the same keyless GET is relayed once through this site's own /api/lookup
  // worker route, which holds no credentials and stores nothing. The direct
  // browser request is always tried first, so the normal path never changes.
  try {
    return await fetchJsonDirect(url, attempt);
  } catch (error) {
    if (viaRelay || !lookupUnavailable(error)) throw error;
    const relay = await withTimeout(
      fetch(`/api/lookup?u=${encodeURIComponent(url)}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS + 4000),
      }),
    );
    if (!relay.ok) throw new Error(`http-${relay.status}`);
    return await relay.json();
  }
}

async function fetchJsonDirect(url: string, attempt: number): Promise<unknown> {
  // Both the connection and the body read are bounded: a service that accepts
  // the request but stalls the body must never hang the generate step, or the
  // visitor is left in "working" forever with nothing to export.
  const response = await withTimeout(
    fetch(url, {
      headers: { Accept: "application/json" },
      mode: "cors",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    }),
  );
  // A burst (a bulk run especially) can trip Crossref's rate limiter or hit a
  // momentary 5xx; one back-off-and-retry turns that into a real answer
  // instead of a false "not found".
  if ((response.status === 429 || response.status >= 500) && attempt < 1) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return fetchJson(url, attempt + 1);
  }
  if (!response.ok) throw new Error(`http-${response.status}`);
  return await withTimeout(response.json());
}

// Crossref's polite pool: requests that carry a contact mailto get steadier
// rate limits than anonymous ones.
const CROSSREF_MAILTO = "mailto=support%40citationgeneratoronline.com";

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
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
    )) as { message?: CrossrefWork };
    const work = json.message;
    if (!work) throw new Error("no-message");
    const { fields, provenance } = fieldsFromCrossref(work, doiUrl);
    if (!Object.keys(fields).length) throw new Error("empty-record");
    return { fields, provenance, noteKey: null, stageKey: "stageCrossrefDoi" };
  } catch (error) {
    // No record (or the service is unreachable — a different answer, kept
    // separate so the visitor is never told "No record found" during an
    // outage): the DOI itself is still usable — an assumed field the visitor
    // keeps or corrects.
    return {
      fields: { urlDoi: doiUrl },
      provenance: { "url-doi": "assumed" },
      noteKey: lookupUnavailable(error) ? "noteLookupUnavailable" : "noteNoDoiRecord",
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
  } catch (error) {
    return {
      fields: {},
      provenance: {},
      noteKey: lookupUnavailable(error) ? "noteLookupUnavailable" : "noteNoIsbnRecord",
      stageKey: "stageOpenLibrary",
    };
  }
}

function isYouTubeHost(host: string): boolean {
  const clean = host.toLowerCase().replace(/^(www|m|music)\./, "");
  return clean === "youtube.com" || clean === "youtu.be" || clean === "youtube-nocookie.com";
}

function lookupAddress(url: string, host: string, slug: string): LookupResult {
  const fields: Partial<SourceFields> = {};
  const provenance: FieldProvenance = {};
  const site = siteNameFromHost(host);
  if (isYouTubeHost(host)) {
    // A YouTube address carries no title we can trust: the slug is "watch"
    // or a video id, and youtube.com's oEmbed endpoint sends no CORS header
    // so the browser cannot read the real title either. Leave the title
    // unset and mark it assumed — better an empty field the visitor types
    // than a fake one like "Watch" (owner request orq_re36hul97p).
    provenance.title = "assumed";
  } else {
    const guessed = titleFromSlug(slug);
    if (guessed) (fields.title = guessed), (provenance.title = "assumed");
  }
  if (site) (fields.container = site), (provenance.container = "assumed");
  (fields.urlDoi = url), (provenance["url-doi"] = "assumed");
  return { fields, provenance, noteKey: "noteFromAddress", stageKey: "stageAddress" };
}

function tokenOverlap(a: string, b: string): number {
  const words = (s: string) =>
    s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);
  const setA = new Set(words(a));
  const setB = words(b);
  if (!setA.size || !setB.length) return 0;
  let shared = 0;
  for (const w of setA) if (setB.includes(w)) shared += 1;
  return shared / Math.min(setA.size, setB.length);
}

async function lookupTitle(query: string): Promise<LookupResult> {
  try {
    const url =
      "https://api.crossref.org/works?rows=3&select=DOI,title,author,container-title,publisher,issued,volume,issue,page,URL&query.bibliographic=" +
      encodeURIComponent(query.slice(0, 300));
    const json = (await fetchJson(url)) as { message?: { items?: CrossrefWork[] } };
    const items = json.message?.items ?? [];
    if (!items.length) return { fields: {}, provenance: {}, noteKey: null, stageKey: "stageCrossrefTitle" };
    const best = items[0];
    const foundTitle = best.title?.[0] ?? "";
    const close = tokenOverlap(query, foundTitle) >= 0.5;
    if (!foundTitle || !close) {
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
