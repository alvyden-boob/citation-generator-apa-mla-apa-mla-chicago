// Unit gate for the citation engine: replays the tool's acceptance-sample
// expectations against the real formatters, exporters and recogniser.
// Run: npx tsx checks/citation-samples.ts  (exit 1 on any failure)

import { formatCitation, parseAuthorLines } from "../lib/citation/format";
import { recognizeQuery } from "../lib/citation/recognize";
import { exportList } from "../lib/citation/export";
import { dedupeByIdentity, sameSource, sourceIdentity, upsertEntry } from "../lib/citation/store";
import type { ListEntry, SourceFields } from "../lib/citation/types";

let failed = 0;
function check(name: string, ok: boolean, got?: unknown) {
  if (!ok) {
    failed += 1;
    console.log("FAIL", name, "->", JSON.stringify(got ?? ""));
  } else {
    console.log("ok  ", name);
  }
}

const fields = (over: Partial<SourceFields> = {}): SourceFields => ({
  authors: [],
  title: "",
  container: "",
  year: "",
  volume: "",
  issue: "",
  pages: "",
  urlDoi: "",
  ...over,
});

// apa-journal-manual — defaults style=apa, source-type=journal
const apaJournal = formatCitation(
  fields({
    authors: parseAuthorLines("Smith, Jane"),
    title: "Reading in public",
    container: "Journal of Media Studies",
    year: "2020",
    volume: "12",
    issue: "3",
    pages: "45-58",
  }),
  "apa",
  "journal",
);
check("apa: starts 'Smith, J. (2020)'", apaJournal.text.startsWith("Smith, J. (2020)"), apaJournal.text);
check("apa: 'Journal of Media Studies, 12(3), 45-58'", apaJournal.text.includes("Journal of Media Studies, 12(3), 45-58"), apaJournal.text);
check("apa: in-text '(Smith, 2020)'", apaJournal.inText === "(Smith, 2020)", apaJournal.inText);

// mla-book-manual
const mlaBook = formatCitation(
  fields({
    authors: parseAuthorLines("Okoro, Amara"),
    title: "Cities of Glass",
    container: "Riverhead Press",
    year: "2019",
  }),
  "mla",
  "book",
);
check("mla: starts 'Okoro, Amara.'", mlaBook.text.startsWith("Okoro, Amara."), mlaBook.text);
check("mla: 'Riverhead Press, 2019'", mlaBook.text.includes("Riverhead Press, 2019"), mlaBook.text);

// mla-website-manual (QA claim probe): title in quotation marks, site name
// italicised, URL without the https:// scheme
const mlaWeb = formatCitation(
  fields({
    authors: parseAuthorLines("Reyes, Ana"),
    title: "Harbor Lights",
    container: "Harbor Quarterly",
    urlDoi: "https://harbors.example/lights",
  }),
  "mla",
  "website",
);
check("mla website: title in quotation marks", mlaWeb.text.includes("\u201CHarbor Lights.\u201D"), mlaWeb.text);
check(
  "mla website: container in italic runs",
  mlaWeb.runs.some((r) => r.italic && r.text.includes("Harbor Quarterly")),
  mlaWeb.runs,
);
check(
  "mla website: URL without scheme",
  mlaWeb.text.includes("harbors.example/lights") && !mlaWeb.text.includes("https://"),
  mlaWeb.text,
);
check(
  "mla website: no stray period before the URL",
  !mlaWeb.text.includes(".,") && mlaWeb.text.includes(", harbors.example/lights."),
  mlaWeb.text,
);

// chicago-website-manual
const chiWeb = formatCitation(
  fields({
    authors: parseAuthorLines("Lee, Min"),
    title: "Quiet skies",
    container: "The Field Report",
    year: "2021",
    urlDoi: "https://fieldreport.example/quiet-skies",
  }),
  "chicago",
  "website",
);
check("chicago: 'Min Lee'", chiWeb.text.includes("Min Lee"), chiWeb.text);
check("chicago: 'Quiet skies'", chiWeb.text.includes("Quiet skies"), chiWeb.text);
check("chicago: 'The Field Report, 2021'", chiWeb.text.includes("The Field Report, 2021"), chiWeb.text);

// doi-paste-recognised — the fake DOI falls back to an assumed entry that still cites
const doiEntry: ListEntry = {
  id: "t1",
  style: "apa",
  sourceType: "journal",
  fields: fields({ title: "Placeholder title", urlDoi: "https://doi.org/10.1000/xyz-123" }),
  provenance: { "url-doi": "assumed" },
  addedAt: 1,
};
const apaDoi = formatCitation(doiEntry.fields, "apa", "journal");
check("doi fallback: success text has DOI", apaDoi.text.includes("doi.org/10.1000/xyz-123"), apaDoi.text);
check("doi fallback: no author puts title first", apaDoi.text.startsWith("Placeholder title."), apaDoi.text);

// exports
const bibtex = exportList([doiEntry], "bibtex");
check("bibtex: '@article' + pasted title", bibtex.includes("@article") && bibtex.includes("Placeholder title"), bibtex);
const csl = exportList([doiEntry], "csljson");
check("csljson: parses as JSON array", Array.isArray(JSON.parse(csl)), csl.slice(0, 80));
check("clipboard equals plain text", exportList([doiEntry], "clipboard") === exportList([doiEntry], "plain"));

// export-csljson — a book entry titled Cities of Glass
const bookEntry: ListEntry = {
  id: "t2",
  style: "mla",
  sourceType: "book",
  fields: fields({
    authors: parseAuthorLines("Okoro, Amara"),
    title: "Cities of Glass",
    container: "Riverhead Press",
    year: "2019",
  }),
  provenance: {},
  addedAt: 2,
};
const cslBook = exportList([bookEntry], "csljson");
check("csljson: 'Cities of Glass'", cslBook.includes("Cities of Glass"), cslBook);
check("bibtex: '@book' for book source", exportList([bookEntry], "bibtex").includes("@book"), exportList([bookEntry], "bibtex"));

// repair round: the list is keyed by source identity — the same source cited
// in another style folds into its existing row, stored duplicates collapse,
// and BibTeX entry keys stay unique across the export.
const smithApa: ListEntry = {
  id: "r1",
  style: "apa",
  sourceType: "journal",
  fields: fields({
    authors: parseAuthorLines("Smith, Jane"),
    title: "Reading in public",
    container: "Journal of Media Studies",
    year: "2020",
    volume: "12",
    issue: "3",
    pages: "357-362",
    urlDoi: "https://doi.org/10.1000/abc-123",
  }),
  provenance: {},
  addedAt: 1,
};
const smithMla: ListEntry = { ...smithApa, id: "r2", style: "mla", addedAt: 2 };
check("identity: same DOI is the same source across styles", sameSource(smithApa, smithMla));
const folded = upsertEntry([smithApa], smithMla);
check(
  "identity: regenerating folds into the existing row",
  folded.length === 1 && folded[0].id === "r1" && folded[0].style === "mla",
  folded.map((e) => [e.id, e.style]),
);
check(
  "identity: a stored list holding both styles collapses to one",
  dedupeByIdentity([smithApa, smithMla]).length === 1,
);
const bibDup = exportList([smithApa, smithMla], "bibtex");
const bibKeys = [...bibDup.matchAll(/^@\w+\{([^,]+),/gm)].map((m) => m[1]);
check(
  "bibtex: repeated source yields unique entry keys",
  bibKeys.length === 2 && new Set(bibKeys).size === 2,
  bibKeys,
);
check("bibtex: first key keeps its natural form", bibKeys[0] === "smith2020", bibKeys);
check(
  "identity: one address, with and without scheme and trailing slash",
  sourceIdentity(fields({ title: "Harbor lights", urlDoi: "https://harbor.example/lights" })) ===
    sourceIdentity(fields({ title: "Harbor lights", urlDoi: "http://harbor.example/lights/" })),
);
check(
  "identity: different DOIs are different sources",
  sourceIdentity(fields({ urlDoi: "10.1000/abc" })) !== sourceIdentity(fields({ urlDoi: "10.2000/def" })),
);

// repair round — paste-ready punctuation
const numpy = {
  authors: parseAuthorLines("Oliphant, T. E."),
  title: "Array programming with NumPy",
  container: "Nature",
  year: "2020",
  volume: "585",
  issue: "7825",
  pages: "357-362",
  urlDoi: "https://doi.org/10.1038/s41586-020-2649-2",
};
const apaNumpy = formatCitation(numpy, "apa", "journal");
check(
  "apa: sentence period before the DOI",
  apaNumpy.text.includes("357-362. https://doi.org/10.1038/s41586-020-2649-2"),
  apaNumpy.text,
);
const chiNumpy = formatCitation(numpy, "chicago", "journal");
check(
  "chicago: sentence period before the DOI",
  chiNumpy.text.includes("357-362. https://doi.org/10.1038/s41586-020-2649-2"),
  chiNumpy.text,
);
const mlaThree = formatCitation(
  fields({
    authors: [
      { family: "Harris", given: "Charles R." },
      { family: "Millman", given: "K. J." },
      { family: "Van der Walt", given: "Stefan" },
    ],
    title: "Array programming with NumPy",
    container: "Nature",
    year: "2020",
    volume: "585",
    issue: "7825",
    pages: "357-362",
    urlDoi: "https://doi.org/10.1038/s41586-020-2649-2",
  }),
  "mla",
  "journal",
);
check(
  "mla: one period after 'et al.'",
  mlaThree.text.includes("et al. \u201C") && !mlaThree.text.includes("et al.."),
  mlaThree.text,
);

// recogniser
check("recognise: bare DOI", recognizeQuery("10.1000/xyz-123").kind === "doi");
check("recognise: doi.org URL", recognizeQuery("https://doi.org/10.1000/xyz-123").kind === "doi");
check("recognise: ISBN-13", recognizeQuery("978-0-14-032872-1").kind === "isbn");
check("recognise: bare ISBN-13", recognizeQuery("9780140328721").kind === "isbn");
check("recognise: URL", recognizeQuery("https://fieldreport.example/quiet-skies").kind === "url");
check("recognise: title words", recognizeQuery("reading in public smith media studies").kind === "title");
check("recognise: empty query", recognizeQuery("   ").kind === "none");
check("recognise: junk stays title", recognizeQuery("!!!").kind === "title");

// missing title is the error path (the component raises it; formatter still safe)
const noTitle = formatCitation(fields({ authors: parseAuthorLines("Smith, Jane") }), "apa", "website");
check("no title: still renders text without crash", typeof noTitle.text === "string");

if (failed > 0) {
  console.log(`CITATION SAMPLES FAILED: ${failed}`);
  process.exit(1);
}
console.log("ALL CITATION SAMPLE CHECKS PASS");
