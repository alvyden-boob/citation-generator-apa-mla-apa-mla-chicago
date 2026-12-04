// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to content",
  navAriaLabel: "Site",
  headerAction: "Open the generator",
  footerColophon: "© {year} {brand}. Free to use, no account, nothing to install.",
  lastUpdatedLabel: "Content last updated",

  // Citation lookup — inputs
  instrumentLabel: "Citation generator",
  queryLabel: "The source to cite",
  queryPlaceholder: "https://…, DOI, ISBN, or a few title words",
  styleLabel: "Style",
  styleApa: "APA 7",
  styleMla: "MLA 9",
  styleChicago: "Chicago",
  sourceTypeLabel: "Source type",
  sourceWebsite: "Website",
  sourceBook: "Book",
  sourceJournal: "Journal article",
  authorsLabel: "Author(s)",
  authorsPlaceholder: "One per line — Smith, Jane",
  authorsHelp: "One name per line, family name first (or just as printed).",
  titleLabel: "Title",
  titlePlaceholder: "As printed",
  containerLabel: "Publisher / site / journal",
  containerPlaceholder: "e.g. Nature",
  yearLabel: "Year",
  yearPlaceholder: "2020",
  volumeLabel: "Volume",
  volumePlaceholder: "12",
  issueLabel: "Issue",
  issuePlaceholder: "3",
  pagesLabel: "Pages",
  pagesPlaceholder: "45-58",
  urlDoiLabel: "URL / DOI",
  urlDoiPlaceholder: "https://… or 10.1000/xyz",
  exportFormatLabel: "Export format",

  // Citation lookup — the one button, its states
  generateReady: "Generate & add to list",
  generateNotReady: "Add a title",

  // Citation lookup — the one-click example (real public records)
  exampleButton: "Try a real example",
  exampleCredit: "Real records: a Nature paper by DOI, a Penguin book by ISBN.",

  // Citation lookup — progress
  progressLabel: "Looking up your source",
  stageCrossrefDoi: "Looking up the DOI in Crossref…",
  stageCrossrefTitle: "Searching Crossref for that title…",
  stageOpenLibrary: "Checking the Open Library for that ISBN…",
  stageAddress: "Reading the address…",

  // Citation lookup — result
  resultHeading: "Your citation",
  resultInText: "In-text",
  copyButton: "Copy",
  copiedButton: "Copied",
  provenanceHeading: "Where each field came from",
  provFound: "found",
  provAssumed: "assumed",
  provManual: "you typed",
  fieldNameAuthors: "Author(s)",
  fieldNameTitle: "Title",
  fieldNameContainer: "Publisher / site / journal",
  fieldNameYear: "Year",
  fieldNameVolume: "Volume",
  fieldNameIssue: "Issue",
  fieldNamePages: "Pages",
  fieldNameUrlDoi: "URL / DOI",

  // Accuracy section — the hand-in check table: the tool's provenance panel,
  // turned into what to verify before the list goes in
  checkTableLead: "The four things citation checkers catch most:",
  checkTableHeadCheck: "What to check",
  checkTableHeadWhy: "Why it matters",
  checkRow1Label: "Title, spelled as the source prints it",
  checkRow1Why: "Every style needs the title first; a typo here is the most common hand-in error.",
  checkRow2Label: "Author names, in the order the source prints them",
  checkRow2Why: "The citation keeps the source's own order — a swapped order reads as a different source.",
  checkRow3Label: "The year: copyright year, not a site's latest post date",
  checkRow3Why: "APA and Chicago put the year early, so a wrong year runs through the whole citation.",
  checkRow4Label: "The DOI or URL, opened in a new tab",
  checkRow4Why: "It should land on the source itself; a dead link fails an automated checker.",

  // Citation lookup — notes and errors
  errorTitleMissing: "Add a title — it is the one field every citation needs. Type it above and generate again.",
  noteNoDoiRecord: "Crossref has no record for this DOI, so the citation uses the DOI as you pasted it, marked assumed below.",
  noteNoIsbnRecord: "No Open Library record for this ISBN — check the number, or fill the details by hand.",
  noteFromAddress: "Filled from the address only — check the page itself and correct anything below.",
  noteTitleMatch: "This is the closest Crossref record for that title — check it is your exact source.",
  noteLongPaste: "That was a long paste — its first line became the title.",
  noteLookupUnavailable: "The lookup service could not be reached just now — the citation is built from the fields below.",
  noteAlreadyListed: "Already in your list — nothing added twice.",
  lookupFailed: "The lookup did not finish — the citation is built from the fields below.",

  // Reference list & export
  listHeading: "Your reference list",
  listEmpty: "Nothing here yet.",
  listCountLabel: "{count} entries",
  exportFormatPlain: "Plain text",
  exportFormatClipboard: "Clipboard text",
  exportFormatBibtex: "BibTeX (.bib)",
  exportFormatCsljson: "CSL JSON (.json)",
  exportReady: "Export the list",
  exportNotReady: "No entries yet",
  exportCopiedStatus: "Copied to your clipboard.",
  exportSavedTxt: "Saved reference-list.txt to your downloads.",
  exportSavedBib: "Saved reference-list.bib to your downloads.",
  exportSavedJson: "Saved reference-list-csl.json to your downloads.",
  exportBlockLabel: "Export output",
  exportCopy: "Copy",
  exportCopied: "Copied",
  removeEntry: "Remove",
  removeEntryLabel: "Remove from the list",
  clearList: "Clear the list",

  // Contact form
  contactMessageLabel: "Your message",
  contactMessagePlaceholder: "What you pasted, what you expected, what happened…",
  contactEmailLabel: "Your email, for the reply",
  contactEmailPlaceholder: "you@example.edu",
  contactSubmit: "Send message",
  contactStatusSending: "Sending…",
  contactStatusSent: "Thank you — your message reached us and we will reply by email.",
  contactStatusError: "That did not go through — please try again in a moment.",
  contactStatusMissing: "Write a few words so we can act on it.",
  contactCharCount: "{count} characters",
  faqHeading: "Frequently asked questions",
  contactFormHeading: "Write to us",
  contactNameLabel: "Your name (optional)",
  contactStatusInvalid: "Add your reply address and a message, then send it again.",
  contactPrivacyNote: "This form stores your message and your reply address so the owner can answer you. Nothing else is collected on this site.",
  whyImageAlt: "A university reading room: the desks and open books this generator is built for",
  menuOpen: "Menu",
  menuClose: "Close",
  manualFieldsHeading: "Fill in anything the lookup missed",
  closingLine: "The next source on your list is one paste away.",
  closingCta: "Generate & add your next citation",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}
