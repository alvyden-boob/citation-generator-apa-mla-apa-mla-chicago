// Shared types for the citation engine. Pure data: no imports, safe on the
// server and inside "use client" components.

export type StyleKey = "apa" | "mla" | "chicago";
export type SourceTypeKey = "website" | "book" | "journal" | "ai";
export type Provenance = "manual" | "found" | "assumed";

/** The fields one citation is built from. Keyed by the tool spec's input ids. */
export type FieldKey =
  | "authors"
  | "title"
  | "container"
  | "year"
  | "volume"
  | "issue"
  | "pages"
  | "url-doi";

export type FieldProvenance = Partial<Record<FieldKey, Provenance>>;

export type AuthorName = { family: string; given: string };

export type SourceFields = {
  authors: AuthorName[];
  title: string;
  container: string;
  year: string;
  volume: string;
  issue: string;
  pages: string;
  urlDoi: string;
};

export const EMPTY_FIELDS: SourceFields = {
  authors: [],
  title: "",
  container: "",
  year: "",
  volume: "",
  issue: "",
  pages: "",
  urlDoi: "",
};

/** A piece of the formatted citation: plain text, or italic (a container,
 * a book title — the parts every style prints in italics). */
export type Run = { text: string; italic?: boolean };

export type FormattedCitation = {
  /** Renderable segments (italic runs render as <em>). */
  runs: Run[];
  /** The same citation as one plain string (copy, export). */
  text: string;
  /** The parenthetical in-text form. */
  inText: string;
};

/** Words the code writes for a visitor; each maps to a key in lib/ui-strings.ts. */
export type NoteKey =
  | "noteNoDoiRecord"
  | "noteNoIsbnRecord"
  | "noteFromAddress"
  | "noteTitleMatch"
  | "noteLongPaste"
  | "noteLookupUnavailable"
  | "noteAlreadyListed"
  | "errorTitleMissing";

export type StageKey =
  | "stageCrossrefDoi"
  | "stageCrossrefTitle"
  | "stageOpenLibrary"
  | "stageAddress";

/** One saved row of the reference list (browser storage only). */
export type ListEntry = {
  id: string;
  style: StyleKey;
  sourceType: SourceTypeKey;
  fields: SourceFields;
  provenance: FieldProvenance;
  addedAt: number;
};

export type ExportFormatKey = "plain" | "clipboard" | "copy" | "bibtex" | "csljson";
