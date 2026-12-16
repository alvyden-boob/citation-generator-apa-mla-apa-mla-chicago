// The site's own functional gate: drives every control a visitor can use on the
// deployed site (the citation workbench on /, the contact form on /contact/),
// checks the visible result of each input, opens every download and checks its
// bytes, loads the share link in a fresh page, repeats the core job in a phone
// context (Chromium run), and measures overflow on every page at both widths.
// Print one VERIFY_LIVE line; exit 0 only when everything passed.
import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/$/, "");
const origin = new URL(BASE).origin;
const ENGINE = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const problems = [];
const seenErrors = new Set();

function ctl(name, ok, detail) {
  controls.push({ name, ok: !!ok, detail: String(detail ?? "").slice(0, 120) });
  if (!ok) problems.push(name);
}

function wire(page, label) {
  page.on("console", (m) => {
    const t = m.text();
    if (m.type() === "error" && !/\[Report Only\]|report-only/i.test(t)) {
      const line = `${label}: ${t.slice(0, 200)}`;
      if (!seenErrors.has(line)) { seenErrors.add(line); consoleErrors.push(line); }
    }
  });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.startsWith(origin)) {
      const line = `${label}: ${r.failure()?.errorText || "failed"} ${u.slice(0, 160)}`;
      if (!seenErrors.has(line)) { seenErrors.add(line); failedRequests.push(line); }
    }
  });
  page.on("response", (res) => {
    const u = res.url();
    if (u.startsWith(origin) && res.status() >= 400) {
      const line = `${label}: HTTP ${res.status()} ${u.slice(0, 160)}`;
      if (!seenErrors.has(line)) { seenErrors.add(line); failedRequests.push(line); }
    }
  });
}

async function grantClipboard(ctx) {
  // WebKit accepts the grant but then refuses it lazily: ctx.newPage() throws
  // "Unknown permission: clipboard-write". Only Chromium grants; WebKit falls
  // back to the button-label checks below.
  if (ENGINE !== "chromium") return;
  try { await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin }); } catch { /* label checks still apply */ }
}

async function overflowOn(page, route, label) {
  await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(350);
  const d = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  overflow.push({ route, width: label, delta: d, ok: d <= 1 });
  if (d > 1) problems.push(`overflow ${route}@${label}`);
}

async function checkDownload(page, trigger, expect) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), trigger()]);
  const p = await dl.path();
  const bytes = fs.readFileSync(p);
  const name = dl.suggestedFilename();
  const res = expect(bytes, name);
  downloads.push({ name, ok: !!res.ok, type: res.type, bytes: bytes.length });
  if (!res.ok) problems.push(`download ${name}`);
  return p;
}

async function desktopFlow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await grantClipboard(ctx);
  const page = await ctx.newPage();
  wire(page, "home");

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#input-query", { timeout: 20000 });

  // Not-ready start: same shape and hue, the not-ready look carried by
  // data-ready (CSS) — no aria-disabled, by decision: the acceptance contract
  // presses the not-ready button and expects an answer, and drivers treat
  // aria-disabled="true" as not enabled. The label names what is missing.
  const ready0 = await page.getAttribute(".generate-btn", "data-ready");
  const label0 = ((await page.textContent(".generate-btn")) || "").trim();
  ctl("start-not-ready", ready0 === "false" && /add a title/i.test(label0), `data-ready=${ready0} label="${label0}"`);
  await page.click(".generate-btn");
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
  ctl("empty-press-focuses-input", focused === "input-title", `activeElement=${focused}`);

  // Style + source-type selects (adjust controls).
  await page.selectOption("#input-style", "mla");
  await page.selectOption("#input-source-type", "book");
  ctl("style-select", (await page.inputValue("#input-style")) === "mla", "mla selected");
  ctl("source-type-select", (await page.inputValue("#input-source-type")) === "book", "book selected");

  // The example button runs the real lookup path (Crossref) and lands a result.
  const ex = page.locator('[data-shipsite-example="doi"]');
  ctl("example-present", (await ex.count()) >= 1, "doi example button");
  await ex.click();
  await page.waitForSelector('[data-tool-output="citation"]', { timeout: 35000 });
  const queryUsed = (await page.inputValue("#input-query")).trim();
  const cite0 = ((await page.textContent(".citation-full")) || "").trim();
  ctl("example-lookup-result", cite0.length > 30, cite0.slice(0, 70));
  const inText = ((await page.textContent(".in-text-value")) || "").trim();
  ctl("in-text-citation", inText.length > 2, inText.slice(0, 50));
  ctl("provenance-chips", (await page.locator(".prov-list li").count()) >= 1, "chips render");

  // Copy plain citation.
  await page.click('[data-tool-action="copy-citation"]');
  let clip = null;
  try { clip = await page.evaluate(() => navigator.clipboard.readText()); } catch { /* label fallback */ }
  const copyLabel = ((await page.textContent('[data-tool-action="copy-citation"]')) || "").trim();
  ctl("copy-citation", (clip != null && clip.trim() === cite0) || /copied/i.test(copyLabel), clip ? `clip ${clip.length}B` : copyLabel.slice(0, 30));

  // Copy rich text (italic runs preserved as text/html).
  await page.click('[data-tool-action="copy-citation-rich"]');
  const richLabel = ((await page.textContent('[data-tool-action="copy-citation-rich"]')) || "").trim();
  let richHtml = null;
  try {
    richHtml = await page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      for (const it of items) if (it.types.includes("text/html")) { const b = await it.getType("text/html"); return await b.text(); }
      return null;
    });
  } catch { /* label fallback */ }
  ctl("copy-rich", /copied/i.test(richLabel) && (richHtml == null || /<em|font-style/i.test(richHtml)), richLabel.slice(0, 30));

  // Share: link with q/style/type lands in clipboard (or label), restores in a fresh page.
  await page.click('[data-tool-action="share-citation"]');
  let shareHref = null;
  try {
    clip = await page.evaluate(() => navigator.clipboard.readText());
    if (clip && /^https?:/i.test(clip.trim())) shareHref = clip.trim();
  } catch { /* label fallback */ }
  const shareLabel = ((await page.textContent('[data-tool-action="share-citation"]')) || "").trim();
  const sharedOk = /copied|shared/i.test(shareLabel) || shareHref != null;
  ctl("share-copied", sharedOk, shareHref ? "link in clipboard" : shareLabel.slice(0, 30));
  // The example set the type select to its own kind (doi→journal), so read the
  // live select value for the fallback link and the restore expectation.
  const sharedType = await page.inputValue("#input-source-type");
  if (!shareHref) {
    shareHref = `${origin}/?q=${encodeURIComponent(queryUsed)}&style=mla&type=${sharedType}`;
  }
  const sp = await ctx.newPage();
  wire(sp, "share");
  await sp.goto(shareHref, { waitUntil: "domcontentloaded" });
  await sp.waitForSelector("#input-query", { timeout: 15000 });
  const rq = (await sp.inputValue("#input-query")).trim();
  const rs = await sp.inputValue("#input-style");
  const rt = await sp.inputValue("#input-source-type");
  ctl("share-restores", rq === queryUsed && rs === "mla" && rt === sharedType, `q=${rq.slice(0, 30)} style=${rs} type=${rt}`);
  await sp.close();

  // Output-wide setting changes re-render the produced citation at once (P32).
  await page.selectOption("#input-style", "chicago");
  await page.waitForTimeout(120);
  const cite2 = ((await page.textContent(".citation-full")) || "").trim();
  ctl("style-rerender", cite2.length > 30 && cite2 !== cite0, `mla→chicago differs (${cite2.length}B)`);

  // First-screen loop at 1440x900 after a run: inputs, start, result, adjust + download controls.
  const vh = await page.evaluate(() => window.innerHeight);
  const geo = await page.evaluate(() =>
    ["#input-query", "#input-style", "#input-source-type", ".generate-btn", '[data-tool-output="citation"]', "#input-export-format", '[data-tool-action="export-list"]'].map((sel) => {
      const el = document.querySelector(sel);
      if (!el) return [sel, -1];
      return [sel, Math.round(el.getBoundingClientRect().bottom)];
    }),
  );
  ctl("first-screen-1440", geo.every(([, b]) => b >= 0 && b <= vh), JSON.stringify(geo));

  // Export every format from the list card (now ready with entries).
  await page.waitForSelector('[data-capability="reference-list-export"][data-state="ready"]', { timeout: 10000 });
  const fmts = [
    ["plain", (b, n) => ({ ok: b.length > 20 && /\.txt$/i.test(n), type: "text", })],
    ["bibtex", (b, n) => ({ ok: b.length > 20 && b[0] === 0x40 && /\.bib$/i.test(n), type: "BibTeX @" })],
    ["csljson", (b, n) => { let ok = false; try { const j = JSON.parse(b.toString("utf8")); ok = Array.isArray(j) ? j.length >= 1 : !!j.items; } catch {} return { ok: ok && /\.json$/i.test(n), type: "CSL JSON" }; }],
  ];
  for (const [val, expect] of fmts) {
    await page.selectOption("#input-export-format", val);
    await checkDownload(page, () => page.click('[data-tool-action="export-list"]'), expect);
  }

  // Backup export (JSON), then import it back after clearing the list.
  const backupPath = await checkDownload(
    page,
    () => page.click('[data-tool-action="backup-export"]'),
    (b, n) => {
      let ok = false;
      try { const j = JSON.parse(b.toString("utf8")); ok = j.version === 1 && Array.isArray(j.entries) && j.entries.length >= 1; } catch {}
      return { ok: ok && /\.json$/i.test(n), type: "backup JSON v1" };
    },
  );
  fs.mkdirSync(".cache/fixtures", { recursive: true });
  const fixture = ".cache/fixtures/backup.json";
  const backup = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  backup.entries = backup.entries.slice(0, 1);
  if (backup.entries[0] && backup.entries[0].fields) {
    backup.entries[0].fields.title = "Imported Test Title";
    // A second entry, with its own id: after remove-entry one must remain, so
    // the export card is still mounted when clear-list runs.
    const second = JSON.parse(JSON.stringify(backup.entries[0]));
    second.id = "imported-second";
    second.fields.title = "Second Imported Entry";
    backup.entries.push(second);
  }
  fs.writeFileSync(fixture, JSON.stringify(backup));

  const count0 = await page.locator('[data-tool-action="remove-entry"]').count();
  ctl("list-entries", count0 >= 1, `${count0} entries`);
  await page.setInputFiles('input[type="file"]', fixture);
  await page.waitForSelector('[data-capability="reference-list-export"][data-state="ready"]', { timeout: 10000 });
  const bodyTxt = ((await page.textContent('[data-capability="reference-list-export"]')) || "");
  ctl("backup-import", /Imported Test Title/i.test(bodyTxt), "imported entry visible");

  // Remove one entry, then clear the rest: the card detaches with the list.
  await page.click('[data-tool-action="remove-entry"]');
  await page.waitForTimeout(150);
  const count1 = await page.locator('[data-tool-action="remove-entry"]').count();
  ctl("remove-entry", count1 === count0 - 1, `${count1} after remove`);
  await page.click('[data-tool-action="clear-list"]');
  await page.waitForSelector('[data-capability="reference-list-export"]', { state: "detached", timeout: 10000 });
  ctl("clear-list", true, "export card detached");

  // Error path: an unreachable URL fails honestly, the manual group opens itself,
  // and a manual build succeeds with manual provenance.
  await page.fill("#input-query", "https://example.invalid/nonexistent-page-xyz");
  await page.click(".generate-btn");
  await page.waitForSelector('[data-tool-action="more-options"][aria-expanded="true"]', { timeout: 25000 });
  ctl("error-opens-manual", true, "fields auto-open on lookup failure");
  await page.click('[data-tool-action="more-options"]'); // close
  await page.waitForTimeout(100);
  const closed = await page.getAttribute('[data-tool-action="more-options"]', "aria-expanded");
  await page.click('[data-tool-action="more-options"]'); // open again
  await page.waitForTimeout(100);
  const open2 = await page.getAttribute('[data-tool-action="more-options"]', "aria-expanded");
  ctl("more-options-toggle", closed === "false" && open2 === "true", `closed=${closed} open=${open2}`);
  await page.fill("#input-query", "");
  await page.fill("#input-authors", "Charles Darwin");
  await page.fill("#input-title", "On the Origin of Species");
  await page.fill("#input-year", "1859");
  await page.click(".generate-btn");
  await page.waitForSelector('[data-tool-output="citation"]', { timeout: 15000 });
  const manual = ((await page.textContent(".citation-full")) || "");
  ctl("manual-result", /Darwin/.test(manual) && /1859/.test(manual), manual.slice(0, 70));
  ctl("manual-provenance", (await page.locator(".prov-list li.prov-manual").count()) >= 1, "manual chips");

  // Overflow on every page at desktop width.
  await overflowOn(page, "/", "1440");
  await overflowOn(page, "/contact/", "1440");
  await overflowOn(page, "/privacy/", "1440");
  await overflowOn(page, "/terms/", "1440");

  // Contact form: invalid submit shows a status, valid submit stores and reports sent.
  const cpage = await ctx.newPage();
  wire(cpage, "contact");
  await cpage.goto(BASE + "/contact/", { waitUntil: "domcontentloaded" });
  await cpage.waitForSelector("form[data-shipsite-contact]", { timeout: 15000 });
  await cpage.click('form[data-shipsite-contact] button[type="submit"]');
  await cpage.waitForFunction(() => ((document.querySelector("[data-shipsite-status]") || {}).textContent || "").trim().length > 3, null, { timeout: 10000 });
  const invalidTxt = ((await cpage.textContent("[data-shipsite-status]")) || "").trim();
  ctl("contact-invalid", /add|reply|message|again/i.test(invalidTxt), invalidTxt.slice(0, 60));
  const respP = cpage.waitForResponse((r) => r.url().includes("/api/_site/contact"), { timeout: 20000 });
  await cpage.fill("#contact-name", "QA Engineer");
  await cpage.fill("#contact-email", "qa@example.com");
  await cpage.fill("#contact-message", "verify-live contact storage test — please ignore.");
  await cpage.click('form[data-shipsite-contact] button[type="submit"]');
  const resp = await respP;
  ctl("contact-api-2xx", resp.status() >= 200 && resp.status() < 400, `HTTP ${resp.status()}`);
  await cpage.waitForFunction(() => /sent|stored|received|thank|back to you/i.test(((document.querySelector("[data-shipsite-status]") || {}).textContent || "")), null, { timeout: 15000 });
  ctl("contact-sent", true, ((await cpage.textContent("[data-shipsite-status]")) || "").trim().slice(0, 60));

  await ctx.close();
}

async function phoneFlow(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { delete Navigator.prototype.gpu; });
  const page = await ctx.newPage();
  wire(page, "phone");

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#input-query", { timeout: 20000 });
  await page.fill("#input-query", "9780140328721");
  const vh = await page.evaluate(() => window.innerHeight);
  const genBottom = await page.evaluate(() => Math.round(document.querySelector(".generate-btn").getBoundingClientRect().bottom));
  ctl("phone-start-on-screen", genBottom > 0 && genBottom <= vh, `generate bottom ${genBottom}/${vh}`);
  await page.click(".generate-btn");
  await page.waitForSelector('[data-tool-output="citation"]', { timeout: 35000 });
  const cite = ((await page.textContent(".citation-full")) || "").trim();
  ctl("phone-lookup-result", cite.length > 30, cite.slice(0, 60));

  await overflowOn(page, "/", "390");
  await overflowOn(page, "/contact/", "390");
  await overflowOn(page, "/privacy/", "390");
  await overflowOn(page, "/terms/", "390");

  await ctx.close();
}

const browser = ENGINE === "webkit" ? await webkit.launch() : await chromium.launch();
try {
  await desktopFlow(browser);
  if (ENGINE === "chromium") await phoneFlow(browser);
} finally {
  await browser.close();
}

const summary = {
  controls,
  downloads,
  share: { ok: controls.find((c) => c.name === "share-restores")?.ok === true },
  overflow: overflow.filter((o) => !o.ok).map((o) => `${o.route}@${o.width} +${o.delta}px`),
  consoleErrors,
  failedRequests,
};
console.log("VERIFY_LIVE " + JSON.stringify(summary));
if (problems.length > 0) {
  console.error("FAILED: " + problems.join(", "));
  process.exit(1);
}
process.exit(0);
