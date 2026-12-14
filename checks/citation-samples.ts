// Unit gate for the citation engine: replays the tool's acceptance-sample
// expectations against the real formatters, exporters and recogniser.
// Run: npx tsx checks/citation-samples.ts  (exit 1 on any failure)

import { formatCitation, parseAuthorLines } from "../lib/citation/format";
import { recognizeQuery } from "../lib/citation/recognize";
import { exportList } from "../lib/citation/export";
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
  date: "",
  channel: "",
  degree: "",
  database: "",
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

// ai-manual (APA 7: company as author, tool names the text in brackets)
const aiApa = formatCitation(
  fields({
    authors: parseAuthorLines("OpenAI"),
    title: "Trade tariff effects",
    channel: "ChatGPT",
    date: "2023",
    urlDoi: "https://chat.openai.com/share/tariffs",
  }),
  "apa",
  "ai",
);
check("ai apa: 'OpenAI. (2023). Trade tariff effects [ChatGPT].'", aiApa.text.includes("OpenAI. (2023). Trade tariff effects [ChatGPT]."), aiApa.text);
check("ai apa: in-text '(OpenAI, 2023)'", aiApa.inText === "(OpenAI, 2023)", aiApa.inText);
check(
  "ai apa: url printed exactly once",
  aiApa.text.split("https://chat.openai.com/share/tariffs").length - 1 === 1,
  aiApa.text,
);

// ai-manual, APA: no author and no tool — the title moves to the author
// position and prints exactly once (regression: it used to print twice).
const aiApaNoAuthor = formatCitation(
  fields({ title: "Tariff study", date: "2023", urlDoi: "https://example.com/tariffs" }),
  "apa",
  "ai",
);
check("ai apa no-author: starts 'Tariff study. (2023).'", aiApaNoAuthor.text.startsWith("Tariff study. (2023)."), aiApaNoAuthor.text);
check("ai apa no-author: title printed once", aiApaNoAuthor.text.split("Tariff study").length - 1 === 1, aiApaNoAuthor.text);

// ai-manual, APA: only the tool typed — the tool takes the author slot and
// is not repeated in brackets.
const aiApaToolOnly = formatCitation(
  fields({ title: "Trade tariff effects", channel: "ChatGPT", date: "2023", urlDoi: "https://example.com/tariffs" }),
  "apa",
  "ai",
);
check("ai apa tool-only: starts 'ChatGPT. (2023). Trade tariff effects.'", aiApaToolOnly.text.startsWith("ChatGPT. (2023). Trade tariff effects. "), aiApaToolOnly.text);
check("ai apa tool-only: no bracket repeat", !aiApaToolOnly.text.includes("[ChatGPT]"), aiApaToolOnly.text);

// thesis, APA: no author — the italic title takes the author slot and the
// date follows the bracketed description (regression: title used to
// duplicate as "Title. (2023). Title [Doctoral dissertation]."").
const thesisApaNoAuthor = formatCitation(
  fields({ title: "Deforestation in Brazil", year: "2023", database: "ProQuest" }),
  "apa",
  "thesis",
);
check("thesis apa no-author: '[Doctoral dissertation]. (2023). ProQuest.'", thesisApaNoAuthor.text.includes("[Doctoral dissertation]. (2023). ProQuest."), thesisApaNoAuthor.text);
check("thesis apa no-author: title printed once", thesisApaNoAuthor.text.split("Deforestation in Brazil").length - 1 === 1, thesisApaNoAuthor.text);

// ai-manual, MLA 9
const aiMla = formatCitation(
  fields({
    authors: parseAuthorLines("OpenAI"),
    title: "Trade tariff effects",
    channel: "ChatGPT",
    date: "2023",
    urlDoi: "https://chat.openai.com/share/tariffs",
  }),
  "mla",
  "ai",
);
check("ai mla: '\u201CTrade tariff effects.\u201D ChatGPT, 2023'", aiMla.text.includes("\u201CTrade tariff effects.\u201D ChatGPT, 2023"), aiMla.text);

// ai-manual, Chicago note
const aiChi = formatCitation(
  fields({
    authors: parseAuthorLines("OpenAI"),
    title: "Trade tariff effects",
    channel: "ChatGPT",
    date: "2023",
    urlDoi: "https://chat.openai.com/share/tariffs",
  }),
  "chicago",
  "ai",
);
check("ai chicago: '\u201CTrade tariff effects,\u201D ChatGPT, 2023'", aiChi.text.includes("\u201CTrade tariff effects,\u201D ChatGPT, 2023"), aiChi.text);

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

// — IEEE (IEEE Editorial Style Manual) —
const ieeeBook = formatCitation(
  fields({
    authors: parseAuthorLines("Smith, John"),
    title: "Book Title",
    container: "City, State, USA: Publisher",
    year: "2023",
  }),
  "ieee",
  "book",
);
check("ieee: book 'J. Smith, Book Title'", ieeeBook.text.startsWith("J. Smith, Book Title"), ieeeBook.text);
check("ieee: book 'City, State, USA: Publisher, 2023.'", ieeeBook.text.includes("City, State, USA: Publisher, 2023."), ieeeBook.text);
check("ieee: in-text is the list number", ieeeBook.inText === "[1]", ieeeBook.inText);

const ieeeJournal = formatCitation(
  fields({
    authors: parseAuthorLines("Author, Anne"),
    title: "Reading in public",
    container: "Journal of Media Studies",
    year: "2020",
    volume: "12",
    issue: "3",
    pages: "45-58",
  }),
  "ieee",
  "journal",
);
check("ieee: journal 'A. Author, 'Reading in public,''", ieeeJournal.text.startsWith("A. Author, 'Reading in public,' Journal of Media Studies"), ieeeJournal.text);
check("ieee: journal 'vol. 12, no. 3, pp. 45-58, 2020.'", ieeeJournal.text.includes(", vol. 12, no. 3, pp. 45-58, 2020."), ieeeJournal.text);

const ieeeNews = formatCitation(
  fields({
    authors: parseAuthorLines("Author, A."),
    title: "Article title",
    container: "The Daily Gazette",
    pages: "5",
    date: "Jun. 14, 2023",
  }),
  "ieee",
  "newspaper",
);
check("ieee: newspaper manual example", ieeeNews.text === "A. Author, 'Article title,' The Daily Gazette, p. 5, Jun. 14, 2023.", ieeeNews.text);

const ieeeWeb = formatCitation(
  fields({
    authors: parseAuthorLines("Lee, Min"),
    title: "Quiet skies",
    container: "The Field Report",
    year: "2021",
    urlDoi: "https://fieldreport.example/quiet-skies",
  }),
  "ieee",
  "website",
);
check("ieee: website 'M. Lee, 'Quiet skies,' The Field Report, 2021.'", ieeeWeb.text.startsWith("M. Lee, 'Quiet skies,' The Field Report, 2021."), ieeeWeb.text);
check("ieee: website online marker + URL", ieeeWeb.text.includes("[Online]. Available: https://fieldreport.example/quiet-skies"), ieeeWeb.text);

const ieeeYt = formatCitation(
  fields({ channel: "Veritasium", title: "How engines work", year: "2023", urlDoi: "https://youtu.be/abc" }),
  "ieee",
  "youtube",
);
check("ieee: youtube channel, quoted title, YouTube, year", ieeeYt.text.startsWith("Veritasium, 'How engines work,' YouTube, 2023. [Online Video]. Available: https://youtu.be/abc"), ieeeYt.text);

const ieeeThesis = formatCitation(
  fields({
    authors: parseAuthorLines("Doe, Jane"),
    title: "Thesis title",
    degree: "Ph.D. dissertation",
    container: "MIT",
    year: "2019",
  }),
  "ieee",
  "thesis",
);
check("ieee: thesis manual example", ieeeThesis.text === "J. Doe, 'Thesis title,' Ph.D. dissertation, MIT, 2019.", ieeeThesis.text);

// — Harvard (official Harvard guidance / Cite Them Right forms) —
const harvardBook = formatCitation(
  fields({
    authors: parseAuthorLines("Smith, Jane"),
    title: "Book Title",
    container: "City: Publisher",
    year: "2023",
  }),
  "harvard",
  "book",
);
check("harvard: book 'Smith, J. (2023) Book Title. City: Publisher.'", harvardBook.text === "Smith, J. (2023) Book Title. City: Publisher.", harvardBook.text);
check("harvard: in-text '(Smith, 2023)'", harvardBook.inText === "(Smith, 2023)", harvardBook.inText);

const harvardJournal = formatCitation(
  fields({
    authors: parseAuthorLines("Smith, Jane"),
    title: "Reading in public",
    container: "Journal of Media Studies",
    year: "2020",
    volume: "12",
    issue: "3",
    pages: "45-58",
  }),
  "harvard",
  "journal",
);
check("harvard: journal manual example", harvardJournal.text === "Smith, J. (2020) 'Reading in public', Journal of Media Studies, 12(3), pp. 45-58.", harvardJournal.text);
check("harvard: journal name is an italic run", harvardJournal.runs.some((r) => r.italic && r.text === "Journal of Media Studies"), harvardJournal.runs);

const harvardWeb = formatCitation(
  fields({
    authors: parseAuthorLines("Lee, Min"),
    title: "Quiet skies",
    container: "The Field Report",
    year: "2021",
    urlDoi: "https://fieldreport.example/quiet-skies",
  }),
  "harvard",
  "website",
);
check("harvard: website 'Lee, M. (2021) 'Quiet skies', The Field Report.'", harvardWeb.text.startsWith("Lee, M. (2021) 'Quiet skies', The Field Report."), harvardWeb.text);
check("harvard: website 'Available at:' URL", harvardWeb.text.includes("Available at: https://fieldreport.example/quiet-skies."), harvardWeb.text);

const harvardYt = formatCitation(
  fields({ channel: "ChannelName", title: "Video title", year: "2023", urlDoi: "https://youtu.be/x" }),
  "harvard",
  "youtube",
);
check("harvard: youtube manual example", harvardYt.text === "ChannelName (2023) 'Video title' [Online video]. Available at: https://youtu.be/x.", harvardYt.text);

const harvardNews = formatCitation(
  fields({
    authors: parseAuthorLines("Author, A."),
    title: "Article title",
    container: "The Gazette",
    date: "14 June",
    pages: "5",
    year: "2023",
  }),
  "harvard",
  "newspaper",
);
check("harvard: newspaper 'Author, A. (2023) 'Article title', The Gazette, 14 June, p. 5.'", harvardNews.text === "Author, A. (2023) 'Article title', The Gazette, 14 June, p. 5.", harvardNews.text);

const harvardThesis = formatCitation(
  fields({
    authors: parseAuthorLines("Raza, Aisha B."),
    title: "Language and identity",
    container: "University of Toronto",
    degree: "PhD thesis",
    database: "ProQuest",
    year: "2021",
  }),
  "harvard",
  "thesis",
);
check("harvard: thesis 'Raza, A. B. (2021) Language and identity. PhD thesis. University of Toronto. ProQuest.'", harvardThesis.text === "Raza, A. B. (2021) Language and identity. PhD thesis. University of Toronto. ProQuest.", harvardThesis.text);

// — newspaper / YouTube / thesis in the three existing styles —
const apaNews = formatCitation(
  fields({
    authors: parseAuthorLines("Author, A."),
    title: "Article title",
    container: "The Daily Gazette",
    date: "June 14, 2023",
    pages: "5",
  }),
  "apa",
  "newspaper",
);
check("apa: newspaper '(2023, June 14). Article title. The Daily Gazette, p. 5.'", apaNews.text.includes("(2023, June 14). Article title. The Daily Gazette, p. 5."), apaNews.text);

const apaYt = formatCitation(
  fields({ channel: "Veritasium", title: "How engines work", date: "June 1, 2023", container: "YouTube", urlDoi: "https://youtu.be/abc" }),
  "apa",
  "youtube",
);
check("apa: youtube 'Veritasium (2023, June 1). How engines work [Video]. YouTube.'", apaYt.text.includes("(2023, June 1). How engines work [Video]. YouTube."), apaYt.text);

const apaThesis = formatCitation(
  fields({
    authors: parseAuthorLines("Raza, Aisha B."),
    title: "Language and identity",
    container: "University of Toronto",
    database: "ProQuest",
    year: "2021",
  }),
  "apa",
  "thesis",
);
check("apa: thesis manual example", apaThesis.text === "Raza, A. B. (2021). Language and identity [Doctoral dissertation, University of Toronto]. ProQuest.", apaThesis.text);

const mlaNews = formatCitation(
  fields({
    authors: parseAuthorLines("Author, A."),
    title: "Article title",
    container: "The Daily Gazette",
    date: "Jun. 14, 2023",
    pages: "5",
  }),
  "mla",
  "newspaper",
);
check("mla: newspaper 'The Daily Gazette, Jun. 14, 2023, p. 5.'", mlaNews.text.includes("The Daily Gazette, Jun. 14, 2023, p. 5."), mlaNews.text);

const mlaYt = formatCitation(
  fields({ channel: "Veritasium", title: "How engines work", container: "YouTube", date: "3 May 2023", urlDoi: "https://youtu.be/abc" }),
  "mla",
  "youtube",
);
check("mla: youtube 'Veritasium. 'How engines work.' YouTube, 3 May 2023.'", mlaYt.text.startsWith("Veritasium. ") && mlaYt.text.includes("YouTube, 3 May 2023."), mlaYt.text);

const mlaThesis = formatCitation(
  fields({
    authors: parseAuthorLines("Okoro, Amara"),
    title: "Language and identity",
    container: "MIT",
    degree: "PhD dissertation",
    year: "2019",
  }),
  "mla",
  "thesis",
);
check("mla: thesis '2019, MIT, PhD dissertation.'", mlaThesis.text.includes("2019, MIT, PhD dissertation."), mlaThesis.text);

const chiNews = formatCitation(
  fields({
    authors: parseAuthorLines("Author, A."),
    title: "Article title",
    container: "The Daily Gazette",
    date: "Jun. 14, 2023",
    pages: "5",
  }),
  "chicago",
  "newspaper",
);
check("chicago: newspaper 'A. Author, 'Article title,' The Daily Gazette, Jun. 14, 2023, p. 5.'", chiNews.text.startsWith("A. Author, ") && chiNews.text.includes("The Daily Gazette, Jun. 14, 2023, p. 5."), chiNews.text);

const chiYt = formatCitation(
  fields({ channel: "Veritasium", title: "How engines work", container: "YouTube", date: "3 May 2023" }),
  "chicago",
  "youtube",
);
check("chicago: youtube 'Veritasium, 'How engines work,' YouTube, 3 May 2023.'", chiYt.text.startsWith("Veritasium, ") && chiYt.text.includes("YouTube, 3 May 2023."), chiYt.text);

const chiThesis = formatCitation(
  fields({
    authors: parseAuthorLines("Okoro, Amara"),
    title: "Language and identity",
    container: "MIT",
    degree: "PhD dissertation",
    year: "2019",
  }),
  "chicago",
  "thesis",
);
check("chicago: thesis 'PhD dissertation, MIT, 2019.'", chiThesis.text.includes("PhD dissertation, MIT, 2019."), chiThesis.text);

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
