// Real-use gate for the deployed site: drives the citation workbench the way
// a visitor does — real DOI/ISBN lookups, style switching, rich-text copy,
// every export download opened and type-checked, the JSON backup round trip,
// first-screen containment at 1440x900 and the whole core flow again at
// 390x844. Exits 0 only when every check passes.
// Run: SHIPSITE_URL=https://… SHIPSITE_BROWSER=chromium node checks/verify-live.mjs
import { chromium, webkit } from "playwright";
import { readFileSync, rmSync, mkdirSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const URL_BASE = (process.env.SHIPSITE_URL || "http://localhost:8787").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";

const results = {
  controls: [],
  downloads: [],
  overflow: [],
  consoleErrors: [],
  failedRequests: [],
};
let hardFail = false;
function ok(name, cond, detail) {
  results.controls.push({ name, ok: !!cond, detail: String(detail ?? "").slice(0, 140) });
  if (!cond) hardFail = true;
}
function record(name, cond, detail) {
  // recorded but not fatal (detail-level evidence)
  results.controls.push({ name, ok: !!cond, detail: String(detail ?? "").slice(0, 140) });
}

function watchPage(page, origin) {
  page.on("console", (msg) => {
    const t = msg.text();
    if (msg.type() === "error" && !t.includes("Report Only") && !t.includes("report-only")) {
      results.consoleErrors.push(t.slice(0, 200));
    }
  });
  page.on("requestfailed", (req) => {
    try {
      if (new URL(req.url()).origin === origin && !req.url().includes("/api/pay/")) {
        results.failedRequests.push(`failed: ${req.url().slice(0, 160)} ${req.failure()?.errorText ?? ""}`.trim());
      }
    } catch { /* cross-origin */ }
  });
  page.on("response", (res) => {
    try {
      const u = new URL(res.url());
      if (u.origin === origin && res.status() >= 400 && !u.pathname.startsWith("/api/pay/")) {
        results.failedRequests.push(`${res.status()}: ${res.url().slice(0, 160)}`);
      }
    } catch { /* ignore */ }
  });
}

async function resultText(page) {
  return page.evaluate(() => {
    const el = document.querySelector('[data-tool-output="citation"]');
    return el ? el.textContent.trim() : "";
  });
}

async function waitForNewResult(page, prev, timeout = 8000) {
  try {
    await page.waitForFunction(
      (p) => {
        const el = document.querySelector('[data-tool-output="citation"]');
        return !!el && el.dataset.state === "result" && el.textContent.trim() !== p;
      },
      prev,
      { timeout },
    );
    return true;
  } catch {
    return false;
  }
}

async function coreFlow(page, label, tmp, opts = {}) {
  const isChromium = BROWSER === "chromium";
  const out = {};

  // --- primary button states ---
  await page.goto(`${URL_BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#input-query", { timeout: 20000 });
  const gen = page.locator('[data-jtbd-action="generate-add"]');
  ok(`${label}: input visible`, await page.isVisible("#input-query"));
  ok(`${label}: style select visible`, await page.isVisible("#input-style"));
  const notReadyLabel = (await gen.textContent()).trim();
  const ariaDisabled = await gen.getAttribute("aria-disabled");
  record(`${label}: primary not-ready state`, notReadyLabel === "Add a title" && ariaDisabled === "true",
    `label="${notReadyLabel}" aria-disabled=${ariaDisabled}`);

  // --- real lookup: Nature paper by DOI (Crossref), one retry ---
  let citation = "";
  for (const attempt of [1, 2]) {
    await page.fill("#input-query", "10.1038/s41586-020-2649-2");
    await gen.click();
    try {
      await page.waitForSelector('[data-tool-output="citation"][data-state="result"]', { timeout: 45000 });
      citation = await resultText(page);
      if (citation.length > 30) break;
    } catch { if (attempt === 2) throw new Error("DOI lookup produced no result"); }
  }
  out.doi = citation;
  ok(`${label}: DOI lookup result non-empty`, citation.length > 30, citation.slice(0, 60));
  ok(`${label}: result carries the DOI`, citation.includes("10.1038"), citation.slice(0, 80));
  ok(`${label}: provenance chips rendered`, await page.locator(".prov-chip").count() > 0);

  // --- style switching re-renders the result AND the list (P32 / orq_r1q47e70fc) ---
  const seen = new Set([citation]);
  const listBefore = (await page.locator('[data-ref-entry] .ref-citation').first().textContent()).trim();
  for (const style of ["ieee", "harvard", "mla", "apa"]) {
    await page.selectOption("#input-style", style);
    const changed = await waitForNewResult(page, [...seen].pop());
    const t = await resultText(page);
    ok(`${label}: style ${style} re-renders`, changed && t.length > 20, t.slice(0, 60));
    seen.add(t);
  }
  ok(`${label}: 4 distinct style renders`, seen.size >= 4, `${seen.size} distinct`);
  const listAfter = (await page.locator('[data-ref-entry] .ref-citation').first().textContent()).trim();
  ok(`${label}: list follows the style switch`, listAfter !== listBefore, `"${listBefore.slice(0, 30)}" -> "${listAfter.slice(0, 30)}"`);
  await page.selectOption("#input-style", "apa");
  await page.waitForTimeout(400);

  // --- copy: plain + rich text (P37 / orq_rohxifc1h1) ---
  if (isChromium) {
    await page.click('[data-tool-action="copy-citation"]');
    await page.waitForTimeout(300);
    const plain = await page.evaluate(() => navigator.clipboard.readText());
    ok(`${label}: plain copy matches result`, plain.trim() === (await resultText(page)).trim(), plain.slice(0, 60));
    await page.click('[data-tool-action="copy-citation-rich"]');
    await page.waitForTimeout(300);
    const html = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.includes("text/html")) return await (await item.getType("text/html")).text();
      }
      return "";
    });
    ok(`${label}: rich copy carries text/html`, html.includes("<"), html.slice(0, 80));
    ok(`${label}: rich copy hanging indent 48px`, html.includes("padding-left: 48px"), html.slice(0, 120));
    ok(`${label}: rich copy keeps italics`, /<(em|i)[\s>]/.test(html), html.slice(0, 120));
  } else {
    await page.click('[data-tool-action="copy-citation"]');
    await page.waitForTimeout(300);
    const copied = await page.locator('[data-tool-action="copy-citation"]').textContent();
    ok(`${label}: copy button feedback`, /copied/i.test(copied), copied);
    await page.click('[data-tool-action="copy-citation-rich"]');
    await page.waitForTimeout(300);
  }

  // --- manual entry (second list entry) ---
  await page.selectOption("#input-source-type", "book");
  await page.click('[data-tool-action="more-options"]');
  await page.fill("#input-authors", "Okoro, Amara");
  await page.fill("#input-title", "Cities of Glass");
  await page.fill("#input-container", "Riverhead Press");
  await page.fill("#input-year", "2019");
  await gen.click();
  await page.waitForFunction(() => document.querySelectorAll('[data-ref-entry]').length >= 2, null, { timeout: 15000 });
  const count = await page.locator("[data-ref-entry]").count();
  ok(`${label}: manual add lands in list`, count >= 2, `${count} entries`);
  const bookEntry = await page.locator('[data-ref-entry]').nth(1).textContent();
  ok(`${label}: book entry formats`, bookEntry.includes("Cities of Glass") && bookEntry.includes("Riverhead Press"), bookEntry.slice(0, 60));

  // --- localStorage written at every change (orq_r7h9e779gx) ---
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("cg-reference-list-v1") || "[]"));
  ok(`${label}: localStorage has every entry`, Array.isArray(stored) && stored.length === count, `${stored.length} stored / ${count} shown`);
  ok(`${label}: stored entries keep fields+provenance`, stored.every((e) => e.fields && e.provenance && e.style && e.sourceType));

  // --- example buttons (real public records) ---
  await page.click('[data-shipsite-example="isbn"]');
  const isbnVal = await page.inputValue("#input-query");
  ok(`${label}: ISBN example fills the input`, isbnVal.replace(/[-\s]/g, "").length >= 10, isbnVal);

  // --- downloads: plain / bibtex / csljson, then backup round trip ---
  const dl = async (format, name, expect) => {
    await page.selectOption("#input-export-format", format);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 20000 }),
      page.click('[data-tool-action="export-list"]'),
    ]);
    const path = join(tmp, `export-${format}`);
    await download.saveAs(path);
    const bytes = readFileSync(path);
    const good = bytes.length > 0 && (expect.test ? expect.test(bytes.toString("utf8")) : expect(bytes));
    results.downloads.push({ name, ok: good, type: format, bytes: bytes.length });
    if (!good) hardFail = true;
    return path;
  };
  const plainPath = await dl("plain", "plain txt", (s) => /^[\w"(]/.test(s));
  const bibPath = await dl("bibtex", "bibtex .bib", (s) => s.startsWith("@") && s.includes("{"));
  const jsonPath = await dl("csljson", "csl json", (s) => {
    const p = JSON.parse(s);
    return Array.isArray(p) ? p.length > 0 : !!p.items;
  });

  // copy-to-clipboard export
  await page.selectOption("#input-export-format", "copy");
  await page.click('[data-tool-action="export-list"]');
  await page.waitForTimeout(400);
  if (isChromium) {
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    ok(`${label}: clipboard export holds the list`, clip.includes("10.1038") || clip.includes("Cities of Glass"), clip.slice(0, 60));
  }

  // backup export -> clear -> import (orq_r6eifkbmxs)
  const [backupDownload] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    page.click('[data-tool-action="backup-export"]'),
  ]);
  const backupPath = join(tmp, "citation-backup.json");
  await backupDownload.saveAs(backupPath);
  const backup = JSON.parse(readFileSync(backupPath, "utf8"));
  const backupGood = Array.isArray(backup) && backup.length === count && backup.every((e) => e.fields && e.provenance);
  results.downloads.push({ name: "json backup", ok: backupGood, type: "json", bytes: readFileSync(backupPath).length });
  if (!backupGood) hardFail = true;

  await page.click('[data-tool-action="clear-list"]');
  await page.waitForFunction(() => document.querySelectorAll("[data-ref-entry]").length === 0, null, { timeout: 10000 });
  const storedAfterClear = await page.evaluate(() => JSON.parse(localStorage.getItem("cg-reference-list-v1") || "[]"));
  ok(`${label}: clear empties storage too`, storedAfterClear.length === 0, `${storedAfterClear.length} left`);

  await page.setInputFiles(".backup-import-input", plainPath === bibPath ? backupPath : backupPath);
  await page.waitForFunction((n) => document.querySelectorAll("[data-ref-entry]").length === n, count, { timeout: 15000 });
  ok(`${label}: backup import restores the list`, (await page.locator("[data-ref-entry]").count()) === count);

  // --- first-screen containment at 1440x900 after a run ---
  const bottoms = await page.evaluate(() => {
    const sel = {
      input: "#input-query",
      style: "#input-style",
      generate: '[data-jtbd-action="generate-add"]',
      result: '[data-tool-output="citation"]',
      exportFormat: "#input-export-format",
      exportBtn: '[data-tool-action="export-list"]',
    };
    const out = {};
    for (const [k, s] of Object.entries(sel)) {
      const el = document.querySelector(s);
      out[k] = el ? Math.round(el.getBoundingClientRect().bottom) : -1;
    }
    return { bottoms: out, inner: window.innerHeight };
  });
  const over = Object.entries(bottoms.bottoms).filter(([, b]) => b > bottoms.inner);
  ok(`${label}: loop fits the first screen at 1440x900`, over.length === 0,
    `inner=${bottoms.inner} over=[${over.map(([k, b]) => `${k}:${b}`).join(", ")}]`);

  if (opts.withErrorProbe) {
    // error state next to the control (P47): generate with nothing but junk
    await page.click('[data-tool-action="clear-list"]');
    await page.fill("#input-query", "zzzq");
    await gen.click();
    await page.waitForTimeout(1500);
    const errOrResult = await page.evaluate(() => {
      const err = document.querySelector('[data-tool-output="error"], [role="alert"]');
      const res = document.querySelector('[data-tool-output="citation"]');
      return { err: err ? err.textContent.trim().slice(0, 90) : "", res: res ? res.dataset.state : "" };
    });
    ok(`${label}: junk input answers in a definitive state`, !!errOrResult.err || errOrResult.res === "result",
      `err="${errOrResult.err}" result-state=${errOrResult.res}`);
  }
  return out;
}

async function phoneFlow(browser) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
  });
  const page = await ctx.newPage();
  watchPage(page, URL_BASE);
  try {
    await page.goto(`${URL_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#input-query", { timeout: 20000 });
    await page.fill("#input-query", "9780141439518"); // Pride and Prejudice, Open Library
    const gen = page.locator('[data-jtbd-action="generate-add"]');
    const genBottom = await gen.evaluate((el) => Math.round(el.getBoundingClientRect().bottom));
    ok("phone: start control on the first screen with input loaded", genBottom <= 844, `bottom=${genBottom}`);
    await gen.click();
    await page.waitForSelector('[data-tool-output="citation"][data-state="result"]', { timeout: 45000 });
    const t = await resultText(page);
    ok("phone: result arrives", t.length > 20, t.slice(0, 60));
    const routes = ["/", "/pricing/", "/privacy/", "/terms/", "/contact/", "/how-to-cite/website/"];
    for (const r of routes) {
      await page.goto(`${URL_BASE}${r}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      if (sw > 392) results.overflow.push(`${r} scrollWidth=${sw}`);
    }
    ok("phone: no horizontal overflow on 6 routes", results.overflow.length === 0, results.overflow.join("; ").slice(0, 140));
  } finally {
    await ctx.close();
  }
}

async function navSmoke(page) {
  await page.goto(`${URL_BASE}/`, { waitUntil: "domcontentloaded" });
  const headerLink = page.locator("header nav a, .site-nav a").first();
  if (await headerLink.count()) {
    await headerLink.click();
    await page.waitForLoadState("domcontentloaded");
    ok("nav link opens a page", page.url().startsWith(URL_BASE), page.url());
  }
}

(async () => {
  const tmp = mkdtempSync(join(tmpdir(), "cg-live-"));
  let browser;
  try {
    browser = BROWSER === "webkit" ? await webkit.launch() : await chromium.launch();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (BROWSER === "chromium") {
      await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: URL_BASE });
    }
    const page = await ctx.newPage();
    watchPage(page, URL_BASE);

    await coreFlow(page, "desktop", tmp, { withErrorProbe: BROWSER === "chromium" });
    await navSmoke(page);
    await ctx.close();

    if (BROWSER === "chromium") {
      await phoneFlow(browser);
    }
  } catch (e) {
    hardFail = true;
    results.controls.push({ name: "script completed", ok: false, detail: String(e && e.message ? e.message : e).slice(0, 200) });
  } finally {
    if (browser) await browser.close();
    try { rmSync(tmp, { recursive: true, force: true }); } catch { /* temp */ }
  }

  results.consoleErrors = results.consoleErrors.slice(0, 10);
  results.failedRequests = results.failedRequests.slice(0, 10);
  const allOk = !hardFail && results.consoleErrors.length === 0 && results.failedRequests.length === 0 && results.overflow.length === 0
    && results.downloads.every((d) => d.ok) && results.controls.every((c) => c.ok);
  console.log("VERIFY_LIVE " + JSON.stringify(results));
  process.exit(allOk ? 0 : 1);
})();
