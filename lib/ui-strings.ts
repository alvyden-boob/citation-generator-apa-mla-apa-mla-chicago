// The words the site's own code writes, in every language the site serves.
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: the tool's labels, buttons, states and errors, the chrome's words.

/** Every string the site's own code uses, in the primary language. */
const primary = {
  skipToContent: "Skip to the generator",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  citeNow: "Cite a source",
  generatorHeading: "Citation Generator",

  sourceLabel: "Paste a URL, DOI, ISBN or title",
  sourcePlaceholder: "e.g. https://example.com/article  ·  10.1038/nature14539  ·  9780262033848  ·  A Study of Tides",
  sourceHint: "Anything from a browser address bar works. Nothing is uploaded: the lookup runs in this tab.",
  styleLabel: "Style",
  exampleLabel: "Try a real example (a published paper's DOI)",
  generate: "Generate citation",
  generateNotReady: "Paste a source first",
  generateWorking: "Looking up your source…",
  emptyInputError: "Paste a URL, DOI, ISBN or a few words of a title first.",
  lookupFailed: "Could not reach the lookup service for {kind}. Check your connection and try again.",
  noResult: "No usable metadata came back for this one. Edit the fields below and rebuild the citation.",

  resultHeading: "Your citation",
  fieldsFound: "Fields found",
  found: "found",
  assumed: "assumed",
  missing: "missing",
  editFields: "Check the fields before you copy",
  rebuild: "Rebuild citation",
  copy: "Copy citation",
  copied: "Copied",
  copyFailed: "Copy failed — select the text and copy it by hand.",
  download: "Download .txt",
  downloaded: "Saved",
  inputDetectedUrl: "Detected a link — details will be read from the address itself.",
  inputDetectedDoi: "Detected a DOI — looking it up in Crossref.",
  inputDetectedIsbn: "Detected an ISBN — looking it up in Open Library.",
  inputDetectedTitle: "Detected a title — fill the author and year yourself below.",

  statusReady: "Ready — paste your source and press {button}.",
  statusWorking: "Looking up {summary}…",
  statusDone: "Citation ready in {style}. Copy it or download it as .txt.",
  statusEdited: "Rebuilt from your edits.",

  privacyLine: "Runs in your browser. No account, no uploads, no ads.",

  // Chrome + shared words
  footerFreeNote: "Free to use, no sign-up. APA 7, MLA 9 and Chicago 17 from one source.",
  errorGeneric: "Something went wrong. Please try again.",
  contactFormLabel: "Send us a message",
  contactName: "Your name",
  contactEmail: "Your email",
  contactMessage: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactThanks: "Thanks — your message is stored and we will reply to {email}.",
  contactFail: "Your message could not be stored. Please try again in a moment.",
  contactStatusIdle: "We read every message and usually reply within a few days.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code. A key left out shows the
 * primary text. This site serves English only today. */
const translations: Record<string, Partial<UiStrings>> = {};

export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_slot, name: string) => (name in values ? String(values[name]) : _slot));
}
