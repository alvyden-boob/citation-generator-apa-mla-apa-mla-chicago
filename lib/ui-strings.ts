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
  queryPlaceholder: "https://…, 10.1000/xyz, 9780140328721, or a few title words",
  styleLabel: "Style",
  styleApa: "APA 7",
  styleMla: "MLA 9",
  styleChicago: "Chicago",
  styleIeee: "IEEE",
  styleHarvard: "Harvard",
  sourceTypeLabel: "Source type",
  sourceWebsite: "Website",
  sourceBook: "Book",
  sourceJournal: "Journal article",
  sourceAi: "AI chatbot (ChatGPT, Claude, Gemini)",
  sourceNewspaper: "Newspaper article",
  sourceYoutube: "YouTube video",
  sourceThesis: "Thesis / dissertation",
  containerLabelNewspaper: "Newspaper name",
  containerLabelThesis: "University",
  dateLabel: "Date",
  dateLabelUpload: "Upload date",
  datePlaceholder: "June 14, 2023",
  channelLabel: "Channel name",
  channelPlaceholder: "e.g. Veritasium",
  degreeLabel: "Degree type",
  degreePlaceholder: "e.g. PhD or Master's",
  databaseLabel: "Database",
  databasePlaceholder: "e.g. ProQuest",
  authorsLabel: "Author(s)",
  authorsPlaceholder: "One per line — Smith, Jane",
  authorsHelp: "One name per line, family name first (or just as printed).",
  titleLabel: "Title",
  titlePlaceholder: "The title as printed",
  containerLabel: "Publisher / site / journal",
  containerPlaceholder: "e.g. Riverhead Press",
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

  // Citation lookup — the one-click examples (real public records)
  exampleButtonDoi: "Try a Nature paper (DOI)",
  exampleButtonIsbn: "Try a Penguin book (ISBN)",
  exampleButtonUrl: "Try a website (URL)",
  exampleCredit:
    "Real public records: a Nature paper by DOI, a Penguin book by ISBN, a website read from its own address.",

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
  copyRichButton: "Copy rich text",
  shareButton: "Share",
  sharedButton: "Link copied",
  richCopiedButton: "Rich text copied",
  provenanceHeading: "Where each field came from",
  provFound: "found",
  provAssumed: "assumed",
  provManual: "you typed",
  heroTransparencyLine: "Every field tells you where it came from:",
  heroProvBadgeFound: "Found",
  heroProvFoundNote: "verified in a source database",
  heroProvBadgeAssumed: "Assumed",
  heroProvAssumedNote: "the system's guess — check it",
  heroProvBadgeTyped: "Typed",
  heroProvTypedNote: "you entered it",
  fieldNameAuthors: "Author(s)",
  fieldNameTitle: "Title",
  fieldNameContainer: "Publisher / site / journal",
  fieldNameYear: "Year",
  fieldNameVolume: "Volume",
  fieldNameIssue: "Issue",
  fieldNamePages: "Pages",
  fieldNameUrlDoi: "URL / DOI",
  fieldNameDate: "Date",
  fieldNameChannel: "Channel",
  fieldNameDegree: "Degree type",
  fieldNameDatabase: "Database",

  // Citation lookup — notes and errors
  errorLabel: "Error",
  heroPhotoAlt: "A student working through notes at a library desk, books within reach",
  accuracyImageAlt: "Open books and checked notes on a desk — the entry-by-entry review this section describes",
  errorTitleMissing: "Add a title — it is the one field every citation needs. Type it in the highlighted field and generate again.",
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
  exportFormatClipboard: "Copy to clipboard",
  exportFormatBibtex: "BibTeX (.bib)",
  exportFormatCsljson: "CSL JSON (.json)",
  exportTargetPlain: "Pastes straight into your document or any text editor.",
  exportTargetBibtex: "Drops into LaTeX editors such as Overleaf.",
  exportTargetCsljson: "Imports into reference tools such as Zotero.",
  exportReady: "Export the list",
  exportEmpty: "Export the empty list",
  exportCopiedStatus: "Copied to your clipboard.",
  exportSavedTxt: "Saved reference-list.txt to your downloads.",
  exportSavedBib: "Saved reference-list.bib to your downloads.",
  exportSavedJson: "Saved reference-list.csl.json to your downloads.",
  exportBlockLabel: "Export output",
  exportCopy: "Copy",
  exportCopied: "Copied",
  removeEntry: "Remove",
  removeEntryLabel: "Remove from the list",
  clearList: "Clear the list",
  backupExportButton: "Export JSON backup",
  backupImportButton: "Import JSON backup",
  backupImportError: "That file is not a valid backup — export a new JSON backup from this site and try again.",
  backupExported: "Backup downloaded — keep the file somewhere safe.",
  backupImported: "Backup restored — your reference list is back.",
  backupLeaveWarning: "Download your backup before closing the page",
  backupExport: "Export JSON backup",
  backupImport: "Import JSON backup",
  backupSaved: "Saved citation-backup.json to your downloads.",
  backupRestored: "Backup imported — {count} entries restored.",
  backupInvalid: "That file is not a valid JSON backup — export one from this page first, then import it.",
  backupPrompt: "Download your backup before closing the page",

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

  // Legal pages' sticky summary cards, one variant per page (privacy: the
  // visitor's choices in short; terms: the accuracy boundary as a reminder
  // beside the text). Terse on purpose — the sections carry the policy's
  // own words.
  legalAsideChoicesAria: "Your choices at a glance",
  legalChoicesTitle: "Your choices",
  legalChoicesFilesLabel: "Your files",
  legalChoicesFilesValue: "never uploaded",
  legalChoicesDeleteLabel: "Delete your list",
  legalChoicesDeleteValue: "clear your browser's site data",
  legalChoicesAskLabel: "Questions",
  legalChoicesAskValue: "use the contact form",
  legalAsideBoundaryAria: "Accuracy boundary",
  legalBoundaryTitle: "Before you submit",
  legalBoundaryCheck: "Check every field against your actual source before you submit.",
  legalBoundaryChips: "The chip on each field says whether its value was found, assumed or typed by you.",
  legalBoundaryLink: "Jump to the accuracy section",
  whyImageAlt: "A university reading room: the desks and open books this generator is built for",
  menuOpen: "Menu",
  menuClose: "Close",
  manualFieldsHeading: "Fill in anything the lookup missed",
  moreOptionsLabel: "More options",
  closingLine: "The next source on your list is one paste away.",
  stepsImageAlt: "Step-by-step cards: paste a source, check the details, generate, add to your list",
  stylesImageAlt: "A shelf of style manuals: APA, MLA, Chicago, IEEE and Harvard side by side",
  heroBandAlt: "A study desk with books and notes open beside a laptop, ready for citing",
  closingCta: "Generate & add to list",

  // Home figures: the page computes its own evidence from the engine — the
  // fields table, one entry rendered in the three styles, the export formats.
  fieldsTableCaption: "The five fields, one entry: a web page in APA 7",
  fieldsTableColField: "Field",
  fieldsTableColExample: "Example",
  fieldsFigureCaption:
    "The same fields the generator fills — and labels Found, Assumed or Typed — assembled into the APA 7 entry the WHO heat-and-health fact sheet produces.",
  stylesFigureCaption:
    "One source, three styles: the WHO heat-and-health fact sheet as the generator renders it in APA 7, MLA 9 and Chicago — italics and the in-text form included.",
  exportsFigureCaption:
    "The reference list exports in one click, from your browser: plain text for a document, BibTeX for LaTeX, CSL JSON for Zotero.",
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
