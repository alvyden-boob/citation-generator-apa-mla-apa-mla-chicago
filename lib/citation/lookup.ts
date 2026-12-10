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

async function fetchJson(url: string): Promise<unknown> {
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
  if (!response.ok) throw new Error(`http-${response.status}`);
  return await withTimeout(response.json());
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
      `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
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

/** The watch URL behind any YouTube address shape (watch?v=, youtu.be/,
 * shorts/live/embed), or null when the address is not a video page.
 * Mirrored in worker.mjs (youTubeWatchUrl) for the /api/oembed route. */
function youTubeWatchUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (parsed.pathname === "/watch") {
        const id = parsed.searchParams.get("v") ?? "";
        return /^[A-Za-z0-9_-]{6,}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
      }
      const special = parsed.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{6,})/);
      return special ? `https://www.youtube.com/watch?v=${special[1]}` : null;
    }
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return /^[A-Za-z0-9_-]{6,}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

async function lookupYouTube(url: string): Promise<LookupResult> {
  // Owner decision (orq_re36hul97p): a YouTube title is fetched, never
  // guessed from the address — a watch page's path word is "watch", which as
  // a title is a lie. The read goes through the site's own Worker
  // (/api/oembed), so it works where YouTube itself is unreachable (no CORS,
  // or a network that blocks it). When it fails, the title stays empty and
  // is marked assumed in the field panel: better empty than false.
  const fields: Partial<SourceFields> = {};
  const provenance: FieldProvenance = {};
  (fields.urlDoi = url), (provenance["url-doi"] = "assumed");
  (fields.container = "YouTube"), (provenance.container = "assumed");
  const videoUrl = youTubeWatchUrl(url);
  if (videoUrl) {
    try {
      const json = (await fetchJson(`/api/oembed?url=${encodeURIComponent(videoUrl)}`)) as {
        title?: string;
        author?: string;
      };
      if (json.title) (fields.title = json.title), (provenance.title = "found");
      if (json.author) (fields.channel = json.author), (provenance.channel = "found");
      if (fields.title) return { fields, provenance, noteKey: null, stageKey: "stageAddress" };
    } catch {
      // Fall through to the honest empty state below.
    }
  }
  provenance.title = "assumed";
  return { fields, provenance, noteKey: "noteYoutubeTitleMissing", stageKey: "stageAddress" };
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
    case "url": {
      if (youTubeWatchUrl(recognition.url)) return lookupYouTube(recognition.url);
      return lookupAddress(recognition.url, recognition.host, recognition.slug);
    }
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
