// The site's own functional gate, run against the deployed copy by verify_live
// (SHIPSITE_URL + SHIPSITE_BROWSER) and by hand before a hand-in. It drives
// every control a visitor can use with a real input and checks the visible
// result, opens every download and checks its bytes, replays the real-fixture
// job first (the platform's openly licensed short story pasted whole, the way
// the platform's real-use run and a real visitor do it), checks the first
// screen after a run at 1440x900, repeats the core job on a phone context
// without WebGPU, and measures overflow on every page. It prints one
// VERIFY_LIVE line and exits 0 only when everything passed.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const base = process.env.SHIPSITE_URL || "http://localhost:4173";
const browserKind = process.env.SHIPSITE_BROWSER || "chromium";
const out = { controls: [], downloads: [], realInput: [], share: undefined, overflow: [], consoleErrors: [], failedRequests: [] };
let ok = true;
const pass = (name, detail) => out.controls.push({ name, ok: true, detail });
const fail = (name, detail) => { ok = false; out.controls.push({ name, ok: false, detail }); };

const norm = (s) => s.replace(/[\u2013\u2014]/g, "-").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\s+/g, " ").trim();

// The real fixture: the manifest verify_live provides points at the platform's
// openly licensed story for citation-lookup's query input.
function readFixture() {
  const p = process.env.SHIPSITE_FIXTURES;
  if (!p) return null;
  try {
    const m = JSON.parse(readFileSync(p, "utf8"));
    const a = (m.assignments || []).find((x) => x.tool === "citation-lookup");
    if (!a) return null;
    const f = (m.fixtures || {})[a.fixture];
    if (!f) return null;
    return { id: a.fixture, text: readFileSync(join(process.cwd(), m.dir, f.file), "utf8"), truth: f.truth || null };
  } catch (e) {
    return null;
  }
}

const browser = await (browserKind === "webkit" ? webkit : chromium).launch();
try {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    // A fresh QA visit key per run: the Worker rate-limits contact POSTs at
    // 5 per visitor per 24h, and a fixed test address would exhaust it.
    extraHTTPHeaders: { "x-shipsite-qa-visit": `vl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
  });
  if (browserKind === "chromium") {
    // A real visitor's clipboard permission: headless needs it granted to
    // exercise the copy controls.
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
  }
  const page = await ctx.newPage();
  const consoleErrors = [];
  const failed = [];
  page.on("console", (msg) => {
    const t = msg.text();
    if (msg.type() === "error" && !t.includes("[Report Only]") && !t.includes("delivered in report-only mode")) consoleErrors.push(t.slice(0, 200));
  });
  page.on("requestfailed", (r) => {
    if (new URL(r.url()).origin !== new URL(base).origin) return;
    const err = r.failure()?.errorText || "";
    // WebKit reports in-flight fetches (site.webmanifest, analytics beacons)
    // still running at page close as "Load request cancelled" — harness
    // teardown noise, not a request a visitor saw fail. Real aborts count.
    if (err === "Load request cancelled") return;
    failed.push(`${r.url()} ${err}`.slice(0, 200));
  });
  page.on("response", (r) => { if (r.url().startsWith(base) && r.status() >= 400 && !r.url().includes("/api/_site/events")) failed.push(`${r.url()} ${r.status()}`.slice(0, 200)); });

  // ---- the real fixture job first, timed from the paste
  const fx = readFixture();
  if (fx) {
    const t0 = Date.now();
    await page.goto(`${base}/`, { waitUntil: "load" });
    // Let React finish hydrating, and give the first press a verification:
    // a click on the pre-hydration markup submits the form natively and
    // reloads the page, losing the paste (seen once in the dry run).
    await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const query = page.locator('[data-tool-input="query"]');
    await query.fill(fx.text);
    await page.locator('[data-jtbd-action="generate-add"]').click();
    const started = await page
      .locator('[data-tool-output="citation"], [data-tool-output="error"], .tool-progress')
      .first()
      .waitFor({ state: "visible", timeout: 10000 })
      .then(() => true)
      .catch(() => false);
    if (!started) {
      await query.fill(fx.text);
      await page.locator('[data-jtbd-action="generate-add"]').click();
    }
    let finished = false;
    try {
      await page.locator('[data-tool-output="citation"]').first().waitFor({ state: "visible", timeout: 480000 });
      finished = true;
    } catch { /* still working at the limit */ }
    const seconds = Math.round((Date.now() - t0) / 1000);
    let detail = `pasted ${fx.text.length} chars, ${seconds}s, finished=${finished}`;
    let good = finished;
    if (finished) {
      const citation = norm(await page.locator('[data-tool-output="citation"]').first().innerText());
      detail += `; citation "${citation.slice(0, 80)}"`;
      const want = fx.truth && (fx.truth.title || fx.truth.words ? fx.truth.title : null);
      if (want && !citation.toLowerCase().replace(/[^a-z ]/g, " ").includes(String(want).toLowerCase().replace(/[^a-z ]/g, " ").trim())) {
        good = false;
        detail += `; MISSING truth title "${want}"`;
      }
      // An English paste must never come back as a foreign-language record
      // that merely mentions the title phrase (the Saidova failure).
      if (/[\u0400-\u04FF\u4e00-\u9fff\u3040-\u30ff]/.test(citation)) {
        good = false;
        detail += "; foreign-script record cited for an English paste";
      }
      // the job must also have left its entry in the reference list
      const entries = await page.locator("[data-ref-entry]").count();
      if (entries < 1) { good = false; detail += "; no list entry"; }
    }
    out.realInput.push({ tool: "citation-lookup", fixtures: [fx.id], ok: good, finished, seconds, detail: detail.slice(0, 300) });
    if (!good) ok = false;
    await page.locator('[data-tool-action="clear-list"]').click();
  } else {
    out.realInput.push({ tool: "citation-lookup", fixtures: [], ok: true, finished: false, seconds: 0, detail: "no fixture manifest (SHIPSITE_FIXTURES unset)" });
  }

  // ---- lookup: a real DOI (the panel may still show the fixture's citation,
  // so wait for the text to actually become the fresh Nature 2013 record)
  const beforeDoi = norm(await page.locator('[data-tool-output="citation"]').first().innerText().catch(() => ""));
  await page.locator('[data-tool-input="query"]').fill("https://doi.org/10.1038/nature12373");
  await page.locator('[data-jtbd-action="generate-add"]').click();
  try {
    await page.waitForFunction((prev) => {
      const el = document.querySelector('[data-tool-output="citation"]');
      const t = el ? (el.textContent || "").trim() : "";
      return t !== "" && t !== prev && /nature/i.test(t) && /\(2013\)/.test(t) && /thermometry/i.test(t);
    }, beforeDoi, { timeout: 60000 });
    pass("doi-lookup", norm(await page.locator('[data-tool-output="citation"]').first().innerText()).slice(0, 90));
  } catch (e) {
    const t = norm(await page.locator('[data-tool-output="citation"]').first().innerText().catch(() => ""));
    fail("doi-lookup", `no fresh Nature 2013 citation (${e.message.slice(0, 60)}); shown: "${t.slice(0, 100)}"`);
  }

  // ---- style switch re-renders the same record in the other style — and must
  // not drag the previous query's title into it (the stale-title merge bug)
  const before = norm(await page.locator('[data-tool-output="citation"]').first().innerText());
  await page.locator('[data-tool-input="style"]').selectOption("mla");
  await page.waitForTimeout(300);
  const after = norm(await page.locator('[data-tool-output="citation"]').first().innerText());
  const fresh = /thermometry/i.test(after) && !/magi/i.test(after);
  if (after && after !== before && /"/.test(after) && fresh) pass("style-switch", `APA → MLA re-rendered, record fresh: ${after.slice(0, 70)}`);
  else fail("style-switch", `re-render or stale record (fresh=${fresh}): ${after.slice(0, 80)}`);
  await page.locator('[data-tool-input="style"]').selectOption("apa");

  // ---- source type change keeps the citation valid
  await page.locator('[data-tool-input="source-type"]').selectOption("journal");
  await page.waitForTimeout(200);
  const st = norm(await page.locator('[data-tool-output="citation"]').first().innerText());
  if (st) pass("source-type-switch", st.slice(0, 60)); else fail("source-type-switch", "citation vanished");

  // ---- example button fills and generates
  const ex = page.locator('[data-shipsite-example]');
  if (await ex.count()) {
    await ex.first().click();
    try {
      await page.locator('[data-tool-output="citation"]').first().waitFor({ state: "visible", timeout: 60000 });
      pass("example-button", norm(await page.locator('[data-tool-output="citation"]').first().innerText()).slice(0, 70));
    } catch (e) { fail("example-button", `no result after example: ${e.message.slice(0, 60)}`); }
  } else fail("example-button", "no [data-shipsite-example] control");

  // ---- manual full entry (journal, known fields)
  await page.locator('[data-tool-action="clear-list"]').click();
  for (const [k, v] of [["query", ""], ["authors", "Grace Hopper"], ["title", "The education of a computer"], ["container", "Proceedings of the 1952 ACM national meeting (Pittsburgh)"], ["year", "1952"], ["volume", ""], ["issue", ""], ["pages", "243-255"], ["url-doi", ""]]) {
    await page.locator(`[data-tool-input="${k}"]`).fill(v);
  }
  await page.locator('[data-tool-input="source-type"]').selectOption("journal");
  await page.locator('[data-jtbd-action="generate-add"]').click();
  try {
    await page.locator('[data-tool-output="citation"]').first().waitFor({ state: "visible", timeout: 15000 });
    const t = norm(await page.locator('[data-tool-output="citation"]').first().innerText());
    if (/Hopper, G\. \(1952\)/.test(t)) pass("manual-generate", t.slice(0, 90)); else fail("manual-generate", `APA wrong: ${t.slice(0, 120)}`);
  } catch (e) { fail("manual-generate", `no result: ${e.message.slice(0, 60)}`); }

  // ---- second manual entry, same author + year (BibTeX key uniqueness)
  for (const [k, v] of [["authors", "Grace Hopper"], ["title", "The education of a computer II"], ["year", "1952"]]) {
    await page.locator(`[data-tool-input="${k}"]`).fill(v);
  }
  await page.locator('[data-jtbd-action="generate-add"]').click();
  await page.waitForTimeout(500);
  const entries = await page.locator("[data-ref-entry]").count();
  if (entries === 2) pass("list-two-entries", "2 [data-ref-entry] after two distinct sources"); else fail("list-two-entries", `${entries} entries, expected 2`);

  // ---- copy citation: the answer is the control's own state (Copy → Copied)
  await page.locator('[data-tool-action="copy-citation"]').click();
  try {
    await page.waitForFunction(() => /copied/i.test(document.querySelector('[data-tool-action="copy-citation"]')?.textContent || ""), null, { timeout: 5000 });
    pass("copy-citation", norm(await page.locator('[data-tool-action="copy-citation"]').innerText()).slice(0, 40));
  } catch (e) { fail("copy-citation", `label did not switch to Copied: "${norm(await page.locator('[data-tool-action="copy-citation"]').innerText().catch(() => "")).slice(0, 40)}"`); }

  // ---- first screen after a run: inputs, start, result, adjust, export all above the fold
  const fold = await page.evaluate(() => {
    const ids = ['[data-tool-input="query"]', '[data-jtbd-action="generate-add"]', '[data-tool-input="style"]', '[data-tool-output="citation"]', '[data-tool-action="export-list"]', '[data-tool-input="export-format"]'];
    return ids.map((s) => { const el = document.querySelector(s); if (!el) return { s, missing: true }; const r = el.getBoundingClientRect(); return { s, bottom: Math.round(r.bottom) }; });
  });
  const below = fold.filter((f) => !f.missing && f.bottom > 900);
  if (below.length === 0) pass("first-screen-after-run", fold.map((f) => `${f.s}:${f.missing ? "MISSING" : f.bottom}`).join(" ")); else fail("first-screen-after-run", `below fold: ${JSON.stringify(below)}`);

  // ---- exports: every format downloads and checks by bytes
  const formats = [["bibtex", /^[.@]/, ".bib"], ["csljson", /^\s*[\[{]/, ".json"], ["plain", /\S/, ".txt"]];
  for (const [value, bytesOk, ext] of formats) {
    await page.locator('[data-tool-input="export-format"]').selectOption(value);
    await page.waitForTimeout(200);
    try {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator('[data-tool-action="export-list"]').click()]);
      const fp = await dl.path();
      const head = readFileSync(fp).subarray(0, 200).toString("utf8");
      const size = readFileSync(fp).byteLength;
      if (size > 0 && bytesOk.test(head)) {
        let extra = `${size}B ${head.slice(0, 40).replace(/\n/g, " ")}`;
        if (value === "bibtex") {
          const keys = [...head.matchAll(/@\w+\{([^,]+),/g)].map((m) => m[1]);
          if (keys.length !== new Set(keys).size) { fail(`export-${value}`, `duplicate BibTeX keys: ${keys.join(",")}`); continue; }
          extra += `; keys unique (${keys.length})`;
        }
        if (value === "csljson") {
          const data = JSON.parse(readFileSync(fp, "utf8"));
          if (!Array.isArray(data) || data.length !== 2 || data.some((d) => !d.id || !d.type || !d.title)) { fail(`export-${value}`, `CSL shape wrong: ${JSON.stringify(data).slice(0, 80)}`); continue; }
          extra += `; valid CSL, ${data.length} items`;
        }
        pass(`export-${value}`, extra);
        out.downloads.push({ name: value + ext, ok: true, type: head.slice(0, 12).replace(/\n/g, " "), bytes: size });
      } else fail(`export-${value}`, `bad file: ${size}B "${head.slice(0, 40)}"`);
    } catch (e) { fail(`export-${value}`, `download failed: ${e.message.slice(0, 60)}`); }
    if (!out.controls.at(-1).ok) { ok = false; out.downloads.push({ name: value + ext, ok: false }); }
  }
  const block = await page.locator("[data-export-block]").count();
  if (block >= 1) pass("export-block", "[data-export-block] rendered"); else fail("export-block", "no export block after export");

  // ---- copy export: the button answers Copy → Copied (clipboard write)
  await page.locator('[data-tool-action="copy-export"]').click();
  try {
    await page.waitForFunction(() => /copied/i.test(document.querySelector('[data-tool-action="copy-export"]')?.textContent || ""), null, { timeout: 5000 });
    pass("copy-export", norm(await page.locator('[data-tool-action="copy-export"]').innerText()).slice(0, 40));
  } catch (e) { fail("copy-export", `label did not switch to Copied: "${norm(await page.locator('[data-tool-action="copy-export"]').innerText().catch(() => "")).slice(0, 40)}"`); }
  await page.locator('[data-tool-action="remove-entry"]').first().click();
  await page.waitForTimeout(200);
  if ((await page.locator("[data-ref-entry]").count()) === 1) pass("remove-entry", "1 entry after remove"); else fail("remove-entry", "entry not removed");
  await page.locator('[data-tool-action="clear-list"]').click();
  await page.waitForTimeout(200);
  if ((await page.locator("[data-ref-entry]").count()) === 0) pass("clear-list", "list empty after clear"); else fail("clear-list", "list not cleared");

  // ---- not-ready state: export with nothing in the list answers, not silently
  // (the control keeps its shape: aria-disabled + "No entries yet" — asserted,
  // never clicked, so the driver does not stall on a not-ready control)
  const exBtn = page.locator('[data-tool-action="export-list"]');
  const exDisabled = (await exBtn.getAttribute("aria-disabled")) === "true";
  const exLabel = norm(await exBtn.innerText());
  if (exDisabled && /no entries|add/i.test(exLabel)) pass("export-not-ready", `"${exLabel}", aria-disabled=true`); else fail("export-not-ready", `aria-disabled=${exDisabled}, label "${exLabel.slice(0, 60)}"`);

  // ---- contact form on its own page
  await page.goto(`${base}/contact/`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="email"]').fill("verify-live@example.com");
  await page.locator('textarea[name="message"]').fill("Automated end-to-end check of the contact form.");
  await Promise.all([
    page.waitForFunction(() => { const el = document.querySelector("[data-shipsite-status]"); return el && /stored|thank|sent|received/i.test(el.textContent || ""); }, null, { timeout: 20000 }),
    page.locator('button[type="submit"], form[data-shipsite-contact] button').last().click(),
  ]);
  pass("contact-form", norm(await page.locator("[data-shipsite-status]").innerText()).slice(0, 80));

  // ---- overflow on every page (desktop widths)
  for (const route of ["/", "/contact/", "/privacy/", "/terms/"]) {
    await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    if (w <= 1440) pass(`overflow-1440 ${route}`, `scrollWidth ${w}`); else fail(`overflow-1440 ${route}`, `scrollWidth ${w} > 1440`);
  }

  // ---- the core job again on a phone context, WebGPU removed as on most phones
  const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await pctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const ppage = await pctx.newPage();
  await ppage.goto(`${base}/`, { waitUntil: "load" });
  await ppage.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await ppage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await ppage.locator('[data-tool-input="query"]').fill("9780140328721");
  await ppage.locator('[data-jtbd-action="generate-add"]').click();
  const pstarted = await ppage
    .locator('[data-tool-output="citation"], [data-tool-output="error"], .tool-progress')
    .first()
    .waitFor({ state: "visible", timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  if (!pstarted) {
    await ppage.locator('[data-tool-input="query"]').fill("9780140328721");
    await ppage.locator('[data-jtbd-action="generate-add"]').click();
  }
  try {
    await ppage.locator('[data-tool-output="citation"]').first().waitFor({ state: "visible", timeout: 60000 });
    const t = norm(await ppage.locator('[data-tool-output="citation"]').first().innerText());
    // ISBN 9780140328721 is Dahl's Fantastic Mr Fox (Puffin 1988) — the Open
    // Library record the lookup returns (checked against the live API).
    if (/dahl|fantastic/i.test(t)) pass("phone-core-job", t.slice(0, 80)); else fail("phone-core-job", `unexpected: ${t.slice(0, 100)}`);
  } catch (e) { fail("phone-core-job", `no result on phone: ${e.message.slice(0, 60)}`); }
  for (const route of ["/", "/contact/", "/privacy/", "/terms/"]) {
    await ppage.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
    const w = await ppage.evaluate(() => document.documentElement.scrollWidth);
    if (w <= 390) pass(`overflow-390 ${route}`, `scrollWidth ${w}`); else { fail(`overflow-390 ${route}`, `scrollWidth ${w} > 390`); out.overflow.push(`${route} ${w}px`); }
  }
  await pctx.close();

  out.consoleErrors = consoleErrors.slice(0, 10);
  out.failedRequests = failed.slice(0, 10);
  if (consoleErrors.length) { ok = false; }
  if (failed.length) { ok = false; }
  await ctx.close();
} catch (e) {
  ok = false;
  out.controls.push({ name: "fatal", ok: false, detail: String(e).slice(0, 300) });
} finally {
  await browser.close();
}
console.log("VERIFY_LIVE " + JSON.stringify(out));
process.exit(ok ? 0 : 1);
