// The citation engine: detect what the visitor pasted, resolve its metadata
// with keyless browser-side lookups (Crossref, Open Library; links are read
// from the address itself), then format APA 7 / MLA 9 / Chicago 17.
// Pure logic, no React, no site-config import — safe from any client component.

export type CiteStyle = "apa" | "mla" | "chicago";

export type FieldStatus = "found" | "assumed" | "missing";

export type SourceRecord = {
  kind: "doi" | "isbn" | "url" | "title";
  query: string;
  authors: { given: string; family: string }[];
  title: string;
  container: string;
  year: string;
  publisher: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
  accessDate: string;
};

export type CitationResult = {
  record: SourceRecord;
  fields: { key: keyof SourceRecord | "authors"; label: string; status: FieldStatus }[];
  citation: string;
  style: CiteStyle;
};

export type CitationError = { error: true; message: string };
export type CitationOutcome = CitationResult | CitationError;

const FIELD_LABELS: { key: keyof SourceRecord | "authors"; label: string }[] = [
  { key: "authors", label: "Author" },
  { key: "title", label: "Title" },
  { key: "container", label: "Source / journal" },
  { key: "year", label: "Year" },
  { key: "publisher", label: "Publisher" },
  { key: "volume", label: "Volume" },
  { key: "issue", label: "Issue" },
  { key: "pages", label: "Pages" },
  { key: "url", label: "Link" },
];

// ---------- Detection ----------

/** Rebuild a citation from an edited record (the workbench's Rebuild button). */
export function rebuildCitation(record: SourceRecord, style: CiteStyle): CitationResult {
  return { record, fields: fieldStatuses(record), citation: formatCitation(record, style), style };
}

export function detectKind(raw: string): SourceRecord["kind"] | null {
  const input = raw.trim();
  if (!input) return null;
  if (/^https?:\/\/\S+$/i.test(input) || /^www\.\S+$/i.test(input)) return "url";
  if (/^10\.\d{4,9}\//.test(input)) return "doi";
  if (/^https?:\/\/(dx\.)?doi\.org\//i.test(input)) return "doi";
  const digits = input.replace(/[^0-9Xx]/g, "");
  if (digits.length === 13 && /^97[89]/.test(digits) && !/\s/.test(input.trim())) return "isbn";
  if (digits.length === 10 && /^[0-9]{9}[0-9Xx]$/.test(digits) && !/\s/.test(input.trim())) return "isbn";
  return "title";
}

// ---------- Lookups ----------

type CrossrefAuthor = { given?: string; family?: string };

async function resolveDoi(doi: string): Promise<SourceRecord> {
  const res = await fetchJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`crossref-${res.status}`);
  const body = (await res.json()) as {
    message: {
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
  };
  const m = body.message;
  const year = m.issued?.["date-parts"]?.[0]?.[0];
  return {
    kind: "doi",
    query: doi,
    authors: (m.author ?? []).map((a) => ({ given: a.given ?? "", family: a.family ?? "" })),
    title: m.title?.[0] ?? "",
    container: m["container-title"]?.[0] ?? "",
    year: year ? String(year) : "",
    publisher: m.publisher ?? "",
    volume: m.volume ?? "",
    issue: m.issue ?? "",
    pages: m.page ?? "",
    url: m.URL ?? `https://doi.org/${doi}`,
    accessDate: "",
  };
}

type OlDoc = {
  title?: string;
  authors?: { key: string }[];
  publishers?: string[];
  publish_date?: string;
  number_of_pages?: number;
  key?: string;
};

async function resolveIsbn(isbn: string): Promise<SourceRecord> {
  const digits = isbn.replace(/[^0-9Xx]/g, "");
  // The "data" flavour of Open Library's books API gives authors with names
  // resolved, so one request carries the whole record.
  const res = await fetchJson(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${digits}&format=json&jscmd=data`,
  );
  if (!res.ok) throw new Error(`openlibrary-${res.status}`);
  const body = (await res.json()) as Record<string, OlDataBook | undefined>;
  const doc = body[`ISBN:${digits}`];
  if (!doc) throw new Error("openlibrary-empty");
  const authors: { given: string; family: string }[] = (doc.authors ?? [])
    .map((a) => splitName(a.name ?? ""))
    .filter((a) => a.family);
  return {
    kind: "isbn",
    query: isbn,
    authors,
    title: doc.title ?? "",
    container: "",
    year: doc.publish_date ? String(doc.publish_date).match(/\d{4}/)?.[0] ?? "" : "",
    publisher: doc.publishers?.[0]?.name ?? "",
    volume: "",
    issue: "",
    pages: doc.number_of_pages ? String(doc.number_of_pages) : "",
    url: "",
    accessDate: "",
  };
}

type OlDataBook = {
  title?: string;
  authors?: { name?: string }[];
  publishers?: { name?: string }[];
  publish_date?: string;
  number_of_pages?: number;
};

/** A link is read from the address itself: no page is fetched, so no request
 * leaves the browser for the site behind the link. */
function resolveUrl(raw: string): SourceRecord {
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let host = "";
  let path = "";
  try {
    const u = new URL(normalized);
    host = u.hostname;
    path = u.pathname;
  } catch {
    host = raw;
  }
  const site = host.replace(/^www\./, "");
  const parts = path.split("/").filter((p) => p && p !== "index.html" && p !== "index.htm");
  const slug = parts[parts.length - 1] ?? "";
  const title = slug
    .replace(/\.(html?|php|aspx?)$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/%20/g, " ")
    .trim();
  return {
    kind: "url",
    query: raw,
    authors: [],
    title: title ? title.replace(/\b\w/g, (c) => c.toUpperCase()) : "",
    container: site ? site.split(".").slice(0, -1).join(" ").replace(/\b\w/g, (c) => c.toUpperCase()) || site : "",
    year: "",
    publisher: "",
    volume: "",
    issue: "",
    pages: "",
    url: normalized,
    accessDate: todayForAccess(),
  };
}

function resolveTitle(raw: string): SourceRecord {
  // A pasted reference line often begins "Family, G. Title..." — keep the
  // whole input as the title unless a comma clearly splits an author off.
  let authors: { given: string; family: string }[] = [];
  let title = raw.trim();
  const commaSplit = raw.match(/^([A-Z][a-zA-Z'’-]+),\s*([A-Z](?:\.\s*[A-Z])*\.?)\s+(.{15,})$/);
  if (commaSplit) {
    authors = [{ family: commaSplit[1], given: commaSplit[2].replace(/\./g, ". ").trim() }];
    title = commaSplit[3].trim();
  }
  return {
    kind: "title",
    query: raw,
    authors,
    title,
    container: "",
    year: "",
    publisher: "",
    volume: "",
    issue: "",
    pages: "",
    url: "",
    accessDate: "",
  };
}

function todayForAccess(): string {
  return new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function splitName(name: string): { given: string; family: string } {
  const parts = name.trim().split(/\s+/);
  const family = parts.pop() ?? "";
  return { given: parts.join(" "), family };
}

// ---------- Formatting ----------

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

function apaAuthor(a: { given: string; family: string }): string {
  const initials = a.given
    .split(/\s+/)
    .filter(Boolean)
    .map((g) => `${g.replace(/\./g, "").charAt(0).toUpperCase()}.`)
    .join(" ");
  return initials ? `${a.family}, ${initials}` : `${a.family}.`;
}

function apaAuthors(authors: { given: string; family: string }[]): string {
  if (authors.length === 0) return "";
  if (authors.length === 1) return `${apaAuthor(authors[0])}`;
  if (authors.length === 2) return `${apaAuthor(authors[0])}, & ${apaAuthor(authors[1])}`;
  if (authors.length <= 20) {
    const head = authors.slice(0, -1).map(apaAuthor).join(", ");
    return `${head}, & ${apaAuthor(authors[authors.length - 1])}`;
  }
  const first = authors.slice(0, 19).map(apaAuthor).join(", ");
  return `${first}, … ${apaAuthor(authors[authors.length - 1])}`;
}

function mlaAuthor(a: { given: string; family: string }): string {
  return a.given ? `${a.family}, ${a.given}` : `${a.family}.`;
}

function mlaAuthors(authors: { given: string; family: string }[]): string {
  if (authors.length === 0) return "";
  if (authors.length === 1) return `${mlaAuthor(authors[0])}.`;
  if (authors.length === 2) return `${mlaAuthor(authors[0])}, and ${mlaAuthor(authors[1])}.`;
  return `${mlaAuthor(authors[0])}, et al.`;
}

function chicagoAuthors(authors: { given: string; family: string }[]): string {
  if (authors.length === 0) return "";
  if (authors.length === 1) return `${mlaAuthor(authors[0])} `;
  if (authors.length <= 3) {
    const all = authors.map(mlaAuthor);
    return `${all.slice(0, -1).join(", ")}, and ${all[all.length - 1]} `;
  }
  return `${mlaAuthor(authors[0])}, et al. `;
}

function cleanTitle(t: string): string {
  return t.replace(/\s+/g, " ").replace(/[.]+$/, "").trim();
}

function toSentenceCase(t: string): string {
  const cleaned = cleanTitle(t);
  if (!cleaned) return "";
  if (/[:—–-]/.test(cleaned)) {
    // Keep known proper nouns' capitalisation; only lowercase long words after
    // the first when the source is all-caps or title-cased throughout.
    const words = cleaned.split(/\s+/);
    const small = new Set(["a", "an", "the", "and", "or", "of", "in", "on", "for", "to", "with", "at", "by", "from"]);
    return words
      .map((w, i) => {
        const lower = w.toLowerCase();
        if (i > 0 && small.has(lower)) return lower;
        if (i > 0 && w.length > 1 && w === w[0].toUpperCase() + w.slice(1).toLowerCase() && !small.has(lower) && w.length > 3 && w === capitalize(lower)) {
          return lower.length > 0 && words.length > 3 && w !== "I" ? lower : w;
        }
        return w;
      })
      .join(" ");
  }
  return cleaned;
}

function capitalize(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1);
}

/** Headline case for MLA/Chicago quoted titles, as their style guides ask.
 * Small words stay lowercase unless they open or close the title; words the
 * source already capitalises mid-word (proper nouns the lookup cannot know)
 * are left as the source wrote them. */
function headlineCase(t: string): string {
  const cleaned = cleanTitle(t);
  if (!cleaned) return "";
  const small = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "nor", "of", "on", "or", "so", "the", "to", "up", "yet", "with"]);
  const words = cleaned.split(/\s+/);
  return words
    .map((w, i) => {
      const bare = w.replace(/^[“"'(\[]+|[”"'\])]+$/g, "");
      if (i > 0 && i < words.length - 1 && small.has(bare.toLowerCase()) && bare === bare.toLowerCase()) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

/** A lookup that always answers: a hanging request resolves as a timeout so
 * the workbench reaches its error state instead of waiting forever. */
async function fetchJson(url: string, init?: RequestInit, ms = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function formatCitation(record: SourceRecord, style: CiteStyle): string {
  const a = record.authors;
  const title = cleanTitle(record.title);
  const year = record.year || "n.d.";
  const container = record.container;
  const dot = (s: string) => (s ? (s.endsWith(".") ? s : `${s}.`) : "");

  if (style === "apa") {
    const authorsPart = apaAuthors(a);
    let s = authorsPart
      ? `${authorsPart} (${year}). ${title}.`
      : `${title}. (${year}).`;
    if (container) {
      s += ` ${toSentenceCase(container)}`;
      if (record.volume) s += `, ${record.volume}`;
      if (record.issue) s += `(${record.issue})`;
      if (record.pages) s += `, ${record.pages}`;
      s += ".";
    } else if (record.publisher) {
      s += ` ${record.publisher}.`;
    }
    if (record.url) s += ` ${record.url}`;
    return s;
  }

  if (style === "mla") {
    const authorsPart = mlaAuthors(a);
    const quoted = title ? `"${headlineCase(title)}."` : "";
    let s = [authorsPart, quoted].filter(Boolean).join(" ");
    if (container) {
      s += ` ${toSentenceCase(container)},`;
      if (a.length === 0 && record.publisher) s += ` ${record.publisher},`;
      if (record.volume) s += ` vol. ${record.volume}`;
      if (record.issue) s += `, no. ${record.issue}`;
      if (record.pages) s += `, pp. ${record.pages}`;
      if (year !== "n.d.") s += `, ${year},`;
      if (record.url) s += ` ${record.url}.`;
    } else if (record.publisher || record.year !== "n.d.") {
      if (record.publisher) s += ` ${record.publisher},`;
      if (year !== "n.d.") s += ` ${year}.`;
      else s = s.replace(/,$/, ".");
    } else {
      s = dot(s);
    }
    if (record.kind === "url" && record.accessDate && record.url) {
      s += ` Accessed ${record.accessDate}.`;
    }
    return s || title;
  }

  // chicago
  const authorsPart = chicagoAuthors(a);
  const titlePart = title ? `“${headlineCase(title)}.”` : "";
  let s = [authorsPart, titlePart].filter(Boolean).join("");
  if (container) {
    s += ` ${container}`;
    if (record.volume) s += ` ${record.volume}`;
    if (record.issue) s += `, no. ${record.issue}`;
    if (year !== "n.d.") s += ` (${year})`;
    if (record.pages) s += `: ${record.pages}`;
    s += ".";
    if (record.url) s += ` ${record.url}.`;
  } else {
    if (record.publisher) s += ` ${record.publisher}`;
    if (year !== "n.d.") s += `, ${year}.`;
    else s = dot(s);
    if (record.url) s += ` ${record.url}.`;
    if (record.kind === "url" && record.accessDate) s += ` Accessed ${record.accessDate}.`;
  }
  return s;
}

// ---------- Field audit ----------

function fieldStatuses(record: SourceRecord): CitationResult["fields"] {
  return FIELD_LABELS.map(({ key, label }) => {
    let status: FieldStatus;
    if (key === "authors") {
      status = record.authors.length > 0 ? "found" : record.kind === "url" ? "missing" : "missing";
    } else if (key === "url") {
      status = record.url ? "found" : "missing";
    } else if (key === "container") {
      status = record.container ? (record.kind === "url" ? "assumed" : "found") : "missing";
    } else if (key === "title") {
      status = record.title ? (record.kind === "url" ? "assumed" : "found") : "missing";
    } else if (key === "year" && record.kind === "url") {
      status = "missing";
    } else {
      const value = record[key] as string;
      status = value ? "found" : "missing";
    }
    return { key, label, status };
  });
}

// ---------- Public entry point ----------

export async function generateCitation(rawInput: string, style: CiteStyle): Promise<CitationOutcome> {
  const input = rawInput.trim();
  if (!input) {
    return { error: true, message: "Paste a URL, DOI, ISBN or a few words of a title first." };
  }
  const kind = detectKind(input);
  if (!kind) {
    return { error: true, message: "Paste a URL, DOI, ISBN or a few words of a title first." };
  }
  let record: SourceRecord;
  try {
    if (kind === "doi") record = await resolveDoi(normalizeDoi(input));
    else if (kind === "isbn") record = await resolveIsbn(input);
    else if (kind === "url") record = resolveUrl(input);
    else record = resolveTitle(input);
  } catch (err) {
    const service = kind === "doi" ? "Crossref" : "Open Library";
    return { error: true, message: `Could not reach the lookup service for ${service}. Check your connection and try again.` };
  }
  const citation = formatCitation(record, style);
  const fields = fieldStatuses(record);
  return { record, fields, citation, style };
}

function normalizeDoi(input: string): string {
  const m = input.match(/10\.\d{4,9}\/\S+/);
  return m ? m[0].replace(/^https?:\/\/(dx\.)?doi\.org\//i, "") : input;
}

export { MONTHS };
