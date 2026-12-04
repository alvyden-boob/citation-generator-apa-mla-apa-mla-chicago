// Independent measurement: the citation styles recomputed here from the style
// manuals (not from the site's formatter) for fully specified inputs, then
// compared with what the deployed tool renders, plus export-shape checks
// (unique BibTeX keys, valid CSL JSON). One MEASURE line per measurement;
// exits 0 only when every one is within bounds. Runs against SHIPSITE_URL.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const base = process.env.SHIPSITE_URL || "http://localhost:4173";
const norm = (s) => s.replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, " ").trim();
let ok = true;
const measure = (name, good, value, unit, detail) => { if (!good) ok = false; console.log(`MEASURE ${JSON.stringify({ name, ok: good, value, unit, detail })}`); };

// The manual's forms for one fully specified journal article and one book.
const CASES = [
  {
    name: "journal apa7",
    fields: { authors: "Grace Hopper", title: "The education of a computer", container: "Proceedings of the 1952 ACM national meeting (Pittsburgh)", year: "1952", volume: "", issue: "", pages: "243-255", "url-doi": "" },
    style: "apa", type: "journal",
    expect: "Hopper, G. (1952). The education of a computer. Proceedings of the 1952 ACM national meeting (Pittsburgh), 243-255.",
    bounds: "exact after dash/quote/whitespace normalisation",
  },
  {
    name: "journal mla9",
    fields: { authors: "Grace Hopper", title: "The education of a computer", container: "Proceedings of the 1952 ACM national meeting (Pittsburgh)", year: "1952", volume: "", issue: "", pages: "243-255", "url-doi": "" },
    style: "mla", type: "journal",
    expect: 'Hopper, Grace. "The Education of a Computer." Proceedings of the 1952 ACM national meeting (Pittsburgh), 1952, pp. 243-255.',
    bounds: "exact after normalisation",
  },
  {
    name: "book apa7",
    fields: { authors: "Umberto Eco", title: "The Name of the Rose", container: "", year: "1983", volume: "", issue: "", pages: "", "url-doi": "" },
    style: "apa", type: "book",
    expect: "Eco, U. (1983). The Name of the Rose.",
    bounds: "exact; publisher omitted from input so none may be invented",
  },
  {
    name: "book chicago",
    fields: { authors: "Umberto Eco", title: "The Name of the Rose", container: "", year: "1983", volume: "", issue: "", pages: "", "url-doi": "" },
    style: "chicago", type: "book",
    expect: "Umberto Eco, The Name of the Rose (1983).",
    bounds: "Chicago note form (the site's Chicago contract, note style; the frozen Chicago samples pin it); publisher omitted from input so none may be invented; exact after normalisation",
  },
];

const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  for (const c of CASES) {
    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-tool-input="source-type"]').selectOption(c.type);
    await page.locator('[data-tool-input="style"]').selectOption(c.style);
    for (const [k, v] of Object.entries(c.fields)) await page.locator(`[data-tool-input="${k}"]`).fill(v);
    await page.locator('[data-jtbd-action="generate-add"]').click();
    let got = "";
    try {
      await page.locator('[data-tool-output="citation"]').first().waitFor({ state: "visible", timeout: 20000 });
      // The citation line itself (.citation-full), not the whole result
      // panel (which also carries the heading, Copy button, in-text line
      // and provenance chips).
      got = norm(await page.locator('[data-tool-output="citation"] .citation-full').first().innerText());
    } catch { /* measured below */ }
    measure(c.name, got === norm(c.expect), got.slice(0, 120) || "(no output)", "chars", `${c.bounds}; expected: ${c.expect}`);
    await page.locator('[data-tool-action="remove-entry"]').last().click().catch(() => {});
  }

  // export shapes: two same-author/same-year entries must yield unique keys
  await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  await page.locator('[data-tool-input="source-type"]').selectOption("journal");
  await page.locator('[data-tool-input="authors"]').fill("Grace Hopper");
  await page.locator('[data-tool-input="title"]').fill("The education of a computer");
  await page.locator('[data-tool-input="year"]').fill("1952");
  await page.locator('[data-jtbd-action="generate-add"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-tool-input="title"]').fill("The education of a computer, revisited");
  await page.locator('[data-jtbd-action="generate-add"]').click();
  await page.waitForTimeout(300);
  await page.locator('[data-tool-input="export-format"]').selectOption("bibtex");
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator('[data-tool-action="export-list"]').click()]);
  const bib = readFileSync(await dl.path(), "utf8");
  const keys = [...bib.matchAll(/@\w+\{([^,]+),/g)].map((m) => m[1]);
  measure("bibtex unique keys", keys.length === 2 && new Set(keys).size === 2, keys.join(","), "keys", "two same-author same-year sources must not share a key");
  await page.locator('[data-tool-input="export-format"]').selectOption("csljson");
  const [dl2] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator('[data-tool-action="export-list"]').click()]);
  const csl = JSON.parse(readFileSync(await dl2.path(), "utf8"));
  const cslOk = Array.isArray(csl) && csl.length === 2 && csl.every((d) => d.id && d.type && d.title && d.author?.length);
  measure("csl json valid", cslOk, JSON.stringify(csl).slice(0, 120), "items", "CSL-JSON array with id, type, title, author on each item");
} catch (e) {
  ok = false;
  console.log(`MEASURE ${JSON.stringify({ name: "fatal", ok: false, value: "", unit: "", detail: String(e).slice(0, 200) })}`);
} finally {
  await browser.close();
}
process.exit(ok ? 0 : 1);
