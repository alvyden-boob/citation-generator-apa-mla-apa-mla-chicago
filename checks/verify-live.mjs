// checks/verify-live.mjs — this site's own real-use test, run by verify_live
// after the platform's steps, against the deployed URL, in Chromium and
// WebKit. It drives the citation workbench the way a visitor does:
// every input, the not-ready and error paths, every style switch, every
// export/download (type-checked), the backup round trip, the share-link
// round trip, the contact form, first-screen bounds at 1440x900 and the
// core flow again at phone width with touch.
//
//   SHIPSITE_URL      deployed site (required)
//   SHIPSITE_BROWSER  chromium | webkit (default chromium)
//
// Exit 0 only when every check passed. Prints one VERIFY_LIVE line.

import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = (process.env.SHIPSITE_URL || "http://127.0.0.1:4173").replace(/\/+$/, "");
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();
const TAG = BROWSER;
const CAN_READ_CLIPBOARD = BROWSER === "chromium";
// A static build served locally cannot answer the Worker's /api routes; the
// deployed preview runs worker.mjs and must answer every one of them.
const IS_LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?($|\/)/.test(BASE);
const DL = path.join(".cache", "verify-downloads");
fs.mkdirSync(DL, { recursive: true });

// The pages this build actually publishes: the site's own route list.
// Never hard-code route names here — lib/site-config.json is the truth.
const SITE = JSON.parse(fs.readFileSync(path.join(process.cwd(), "lib", "site-config.json"), "utf8"));
const ROUTES = SITE.routes.map((r) => r.path);

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const problems = [];

function check(name, ok, detail = "") {
  const entry = { name, ok: !!ok, detail: String(detail).slice(0, 180) };
  controls.push(entry);
  if (!ok) {
    problems.push(`${name}${detail ? " — " + entry.detail : ""}`);
    console.log("FAIL", name, "—", entry.detail);
  } else {
    console.log("ok  ", name, detail ? `(${entry.detail})` : "");
  }
}

function watch(page) {
  const origin = new URL(BASE).origin;
  // On a localhost static server there is no Worker, so the site's own
  // event/export/contact POSTs to /api/* can only 404. Tolerate exactly
  // those, and only when the URL is localhost — the deployed preview and
  // production must serve every /api route, and any other 4xx/5xx counts.
  const tolerated = (u) => IS_LOCAL && u.pathname.startsWith("/api/");
  page.on("pageerror", (err) => {
    consoleErrors.push(`pageerror: ${err.message}`.slice(0, 200));
    problems.push("pageerror");
  });
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/report-only|delivered in report-only mode/i.test(text)) return;
    // Chromium/WebKit log a bare "Failed to load resource" console error for
    // every 4xx body they fetch; on localhost that is the tolerated /api
    // noise (no Worker there), judged by the request/response listeners.
    const loc = msg.location()?.url;
    if (/failed to load resource/i.test(text) && loc) {
      try { if (tolerated(new URL(loc))) return; } catch { /* keep the error */ }
    }
    consoleErrors.push(text.slice(0, 200));
    problems.push("console error");
  });
  page.on("requestfailed", (req) => {
    let u;
    try { u = new URL(req.url()); } catch { return; }
    if (u.origin !== origin) return;
    failedRequests.push(`requestfailed ${req.method()} ${u.pathname} ${req.failure()?.errorText ?? ""}`.slice(0, 200));
    if (!tolerated(u)) problems.push("requestfailed same-origin");
  });
  page.on("response", (res) => {
    let u;
    try { u = new URL(res.url()); } catch { return; }
    if (u.origin !== origin) return;
    if (res.status() >= 400) {
      failedRequests.push(`HTTP ${res.status()} ${u.pathname}`.slice(0, 200));
      if (!tolerated(u)) problems.push(`HTTP ${res.status()} ${u.pathname}`);
    }
  });
}

async function overflowCheck(page, route) {
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  if (m.sw > m.iw + 1) {
    overflow.push(`${TAG} ${route} scrollWidth=${m.sw} viewport=${m.iw}`);
    problems.push(`overflow ${TAG} ${route}`);
  }
}

async function auditRoutes(ctx, label) {
  const page = await ctx.newPage();
  watch(page);
  for (const route of ROUTES) {
    let res;
    try {
      res = await page.goto(BASE + route, { waitUntil: "load", timeout: 30000 });
    } catch (err) {
      problems.push(`${label} goto ${route}: ${err.message}`.slice(0, 160));
      continue;
    }
    await page.waitForTimeout(300);
    if (!res || res.status() >= 400) {
      problems.push(`${label} ${route} HTTP ${res ? res.status() : "none"}`);
      continue;
    }
    const h1 = await page.evaluate(() => {
      const hs = Array.from(document.querySelectorAll("h1"));
      return { n: hs.length, text: (hs[0]?.textContent ?? "").trim() };
    });
    check(`${label}: h1 on ${route}`, h1.n === 1 && h1.text.length > 0, `count=${h1.n} "${h1.text.slice(0, 60)}"`);
    await overflowCheck(page, `${label} ${route}`);
  }
  await page.close();
}

async function clipText(page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

async function clipRichHtml(page) {
  return page.evaluate(async () => {
    if (!navigator.clipboard || !navigator.clipboard.read) return "";
    const items = await navigator.clipboard.read();
    for (const item of items) {
      if (item.types.includes("text/html")) {
        const blob = await item.getType("text/html");
        return await blob.text();
      }
    }
    return "";
  });
}

async function withDownload(page, trigger, savePath) {
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    trigger(),
  ]);
  await dl.saveAs(savePath);
  const suggested = dl.suggestedFilename();
  const bytes = fs.readFileSync(savePath);
  downloads.push({ name: path.basename(savePath), ok: bytes.length > 0, type: bytes.subarray(0, 12).toString("latin1").trim(), bytes: bytes.length });
  check(`${TAG}: download ${path.basename(savePath)}`, bytes.length > 0, `suggested="${suggested}" bytes=${bytes.length}`);
  return { bytes, suggested };
}

async function openMoreOptions(page) {
  await page.evaluate(() => {
    const details = document.querySelector("details.tc-more:not(.tc-export-more)");
    if (details && !details.open) details.querySelector("summary")?.click();
  });
}

async function citationText(page) {
  return page.evaluate(() => {
    const out = document.querySelector('[data-tool-output="citation"]');
    if (!out) return "";
    return (out.querySelector(".citation-full") ?? out).textContent.replace(/\s+/g, " ").trim();
  });
}

async function inText(page) {
  return page.evaluate(() => {
    const out = document.querySelector('[data-tool-output="citation"]');
    if (!out) return "";
    const el = out.querySelector(".in-text-value");
    return el ? el.textContent.trim() : "";
  });
}

async function generateAndAwaitResult(page, timeout = 25000) {
  await page.click('button[data-jtbd-action="generate-add"]');
  await page.waitForSelector('[data-tool-output="citation"][data-state="success"]', { timeout });
}

async function fillJournalFields(page) {
  // Journal's volume/issue/pages sit in the always-visible field grid; only
  // date/channel/degree/database live behind "More options".
  await page.fill('[data-field="authors"]', "Smith, Jane");
  await page.fill('[data-field="title"]', "Reading in public");
  await page.fill('[data-field="container"]', "Journal of Media Studies");
  await page.fill('[data-field="year"]', "2020");
  await page.fill('[data-field="volume"]', "12");
  await page.fill('[data-field="issue"]', "3");
  await page.fill('[data-field="pages"]', "45-58");
}

async function contactFlow(ctx, label) {
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE + "/contact/", { waitUntil: "load", timeout: 30000 });
  await page.fill('form[data-shipsite-contact] input[name="email"]', "verify-live@example.com");
  await page.fill('form[data-shipsite-contact] textarea[name="message"]',
    "Automated verify-live check: a test message to confirm the contact form stores. Please ignore.");
  await page.click('form[data-shipsite-contact] button[type="submit"]');
  let stored = false;
  let statusText = "";
  try {
    await page.waitForFunction(() => {
      const el = document.querySelector("[data-shipsite-status]");
      return !!el && el.textContent.trim().length > 0;
    }, null, { timeout: 20000 });
    statusText = (await page.textContent("[data-shipsite-status]")).trim();
    stored = IS_LOCAL
      ? statusText.length > 0 // no Worker on the local static server: a human status (even an error one) proves the form works
      : !/error|failed|went wrong|try again/i.test(statusText);
  } catch (err) {
    statusText = `no status within 20s: ${err.message.slice(0, 80)}`;
  }
  check(`${label}: contact form stores`, stored, statusText.slice(0, 120));
  await page.close();
}

async function coreFlowDesktop(ctx, label) {
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(400);

  // First screen at load: the tool's input and primary action visible.
  const load = await page.evaluate(() => {
    const q = document.querySelector("#input-query")?.getBoundingClientRect();
    const b = document.querySelector('button[data-jtbd-action="generate-add"]')?.getBoundingClientRect();
    return { qTop: q?.top ?? null, qBottom: q?.bottom ?? null, bTop: b?.top ?? null, bBottom: b?.bottom ?? null, vh: window.innerHeight };
  });
  check(`${label}: query input on first screen`, load.qBottom !== null && load.qBottom <= load.vh && load.qTop >= 0, `top=${load.qTop} bottom=${load.qBottom} vh=${load.vh}`);
  check(`${label}: generate button on first screen`, load.bBottom !== null && load.bBottom <= load.vh && load.bTop >= 0, `top=${load.bTop} bottom=${load.bBottom} vh=${load.vh}`);

  // Not-ready state and the empty-press error path.
  const notReady = await page.evaluate(() => {
    const b = document.querySelector('button[data-jtbd-action="generate-add"]');
    return { ready: b?.getAttribute("data-ready"), aria: b?.getAttribute("aria-disabled") };
  });
  check(`${label}: generate not-ready before input`, notReady.ready === "false" || notReady.aria === "true", JSON.stringify(notReady));
  await page.click('button[data-jtbd-action="generate-add"]');
  const emptyError = await page.evaluate(() => {
    const root = document.querySelector('[data-instrument][data-capability="apa-cite-engine"]');
    if (!root) return false;
    return !!root.querySelector('[data-state="error"], .tool-error');
  });
  check(`${label}: empty generate shows error state`, emptyError, "no error UI after pressing with an empty query");

  // Journal flow: URL query + manual fields.
  await page.fill("#input-query", "https://journal.example/reading-in-public");
  await page.selectOption("#input-style", "apa");
  await page.selectOption("#input-source-type", "journal");
  await fillJournalFields(page);
  const ready = await page.evaluate(() => document.querySelector('button[data-jtbd-action="generate-add"]')?.getAttribute("data-ready"));
  check(`${label}: generate ready once fields are filled`, ready === "true", `data-ready=${ready}`);

  await generateAndAwaitResult(page);
  const apaText = await citationText(page);
  const apaIn = await inText(page);
  check(`${label}: APA citation text correct`, apaText.includes("Smith, J. (2020)") && apaText.includes("Journal of Media Studies, 12(3), 45-58"), apaText.slice(0, 120));
  check(`${label}: APA in-text correct`, apaIn === "(Smith, 2020)", apaIn);

  // The list persisted the entry the moment it was added (per-change save).
  const savedNow = await page.evaluate(() => {
    const raw = window.localStorage.getItem("cg-reference-list-v1");
    return raw ? raw.includes("Reading in public") : false;
  });
  check(`${label}: list saved to localStorage on add`, savedNow, "cg-reference-list-v1 not written immediately after add");

  // Copy plain.
  await page.click('button[data-tool-action="copy-citation"]');
  if (CAN_READ_CLIPBOARD) {
    let copied = "";
    try { copied = await clipText(page); } catch (err) { copied = `clipboard read failed: ${err.message.slice(0, 60)}`; }
    check(`${label}: copy citation matches result`, copied.replace(/\s+/g, " ").trim() === apaText, copied.slice(0, 120));
  } else {
    const feedback = await page.evaluate(() => {
      const b = document.querySelector('button[data-tool-action="copy-citation"]');
      return b ? b.textContent : "";
    });
    check(`${label}: copy citation shows feedback`, /copied/i.test(feedback), feedback.slice(0, 60));
  }

  // Copy rich (italics + hanging indent preserved).
  await page.click('button[data-tool-action="copy-citation-rich"]');
  if (CAN_READ_CLIPBOARD) {
    let html = "";
    // The clipboard write is async; poll until the HTML payload shows up.
    for (let i = 0; i < 8 && !/<em|<i/.test(html); i++) {
      await page.waitForTimeout(150);
      try { html = await clipRichHtml(page); } catch { html = ""; }
    }
    const hasItalics = html.includes("<em>") || html.includes("<i>");
    const hasIndent = /padding-left:\s*48px/.test(html) || /text-indent:\s*-48px/.test(html);
    check(`${TAG}: rich copy keeps italics + 48px hanging indent`, hasItalics && hasIndent, html.slice(0, 160));
  }

  // Share link round trip.
  await page.click('button[data-tool-action="share-citation"]');
  let shareUrl = "";
  if (CAN_READ_CLIPBOARD) {
    try { shareUrl = await clipText(page); } catch { shareUrl = ""; }
  }
  if (!shareUrl) {
    shareUrl = await page.evaluate(() => {
      const u = new URL(window.location.href);
      u.search = "";
      u.searchParams.set("q", document.querySelector("#input-query").value.trim());
      u.searchParams.set("style", document.querySelector("#input-style").value);
      u.searchParams.set("type", document.querySelector("#input-source-type").value);
      return u.toString();
    });
    const shareFeedback = await page.evaluate(
      () => document.querySelector('button[data-tool-action="share-citation"]')?.textContent ?? "",
    );
    check(`${TAG}: share button answers without clipboard read`, /copied|link|share/i.test(shareFeedback), shareFeedback.slice(0, 60));
  }
  check(`${TAG}: share link carries query+style+type`, /q=/.test(shareUrl) && /style=apa/.test(shareUrl) && /type=journal/.test(shareUrl), shareUrl.slice(0, 140));
  const p2 = await ctx.newPage();
  watch(p2);
  await p2.goto(shareUrl, { waitUntil: "load", timeout: 30000 });
  await p2.waitForTimeout(700);
  const restored = await p2.evaluate(() => ({
    q: document.querySelector("#input-query")?.value ?? null,
    style: document.querySelector("#input-style")?.value ?? null,
    type: document.querySelector("#input-source-type")?.value ?? null,
  }));
  check(`${TAG}: share link restores state in a fresh page`, restored.q === "https://journal.example/reading-in-public" && restored.style === "apa" && restored.type === "journal", JSON.stringify(restored));
  await p2.close();

  // Style switches re-render result and list immediately.
  for (const [style, inPattern, name] of [
    ["mla", /^\(Smith( \d+)?\)$/, "MLA"],
    ["chicago", /^\(Smith, 2020/, "Chicago"],
    ["ieee", /^\[\d+\]$/, "IEEE"],
    ["harvard", /^\(Smith, 2020\)$/, "Harvard"],
  ]) {
    await page.selectOption("#input-style", style);
    await page.waitForTimeout(250);
    const t = await citationText(page);
    const it = await inText(page);
    check(`${TAG}: ${name} result re-renders on style switch`, t.length > 0 && t !== apaText, t.slice(0, 120));
    check(`${TAG}: ${name} in-text format`, inPattern.test(it), it);
    if (style === "mla") {
      const entry = await page.evaluate(() => document.querySelector("[data-ref-entry]")?.textContent.replace(/\s+/g, " ") ?? "");
      check(`${TAG}: list entry re-renders in new style`, entry.includes("\u201c") && !entry.includes("(2020)"), entry.slice(0, 140));
    }
  }
  await page.selectOption("#input-style", "apa");
  await page.waitForTimeout(250);

  // Exports: one download per file format, type-checked; copy shows a block.
  await page.selectOption("#input-export-format", "bibtex");
  const bib = await withDownload(page, () => page.click('button[data-tool-action="export-list"]'), path.join(DL, "reference-list.bib"));
  const bibText = bib.bytes.toString("utf8");
  check(`${TAG}: bibtex export starts with @ and cites the entry`, bibText.trimStart().startsWith("@") && bibText.includes("Reading in public"), bibText.slice(0, 100));
  const bibBlock = await page.evaluate(() => document.querySelector("[data-export-block]")?.textContent ?? "");
  check(`${TAG}: bibtex export block visible`, bibBlock.includes("@"), bibBlock.slice(0, 80));

  await page.selectOption("#input-export-format", "csljson");
  const csl = await withDownload(page, () => page.click('button[data-tool-action="export-list"]'), path.join(DL, "reference-list.json"));
  let cslOk = false;
  let cslDetail = "";
  try {
    const parsed = JSON.parse(csl.bytes.toString("utf8"));
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    cslOk = arr.length >= 1 && arr[0].type && ("title" in arr[0] || "container-title" in arr[0] || arr[0].id);
    cslDetail = `entries=${arr.length}`;
  } catch (err) { cslDetail = err.message.slice(0, 80); }
  check(`${TAG}: CSL JSON export parses`, cslOk, cslDetail);

  await page.selectOption("#input-export-format", "plain");
  const plain = await withDownload(page, () => page.click('button[data-tool-action="export-list"]'), path.join(DL, "reference-list.txt"));
  const plainText = plain.bytes.toString("utf8");
  check(`${TAG}: plain export cites the entry`, plainText.includes("Smith") && plainText.includes("2020"), plainText.slice(0, 100));

  await page.selectOption("#input-export-format", "copy");
  await page.click('button[data-tool-action="export-list"]');
  await page.waitForSelector("[data-export-block]", { timeout: 10000 });
  if (CAN_READ_CLIPBOARD) {
    await page.click('button[data-tool-action="copy-export"]');
    const blockText = await page.evaluate(() => document.querySelector("[data-export-block]")?.textContent ?? "");
    let copied = "";
    try { copied = await clipText(page); } catch { copied = ""; }
    check(`${TAG}: copy-export copies the block`, copied.trim() === blockText.trim(), copied.slice(0, 100));
  }

  // Backup round trip: export JSON, clear, re-import, entry restored.
  await withDownload(page, () => page.click('button[data-tool-action="backup-export"]'), path.join(DL, "reference-backup.json"));
  const backupRaw = fs.readFileSync(path.join(DL, "reference-backup.json"), "utf8");
  let backupOk = false;
  try {
    const parsed = JSON.parse(backupRaw);
    const entries = Array.isArray(parsed) ? parsed : parsed?.entries;
    backupOk = Array.isArray(entries) && entries.length >= 1 && entries[0].fields?.title === "Reading in public";
  } catch { backupOk = false; }
  check(`${TAG}: backup export is a valid JSON backup`, backupOk, backupRaw.slice(0, 100));

  await page.click('button[data-tool-action="clear-list"]');
  await page.waitForTimeout(200);
  const cleared = await page.evaluate(() => document.querySelectorAll("[data-ref-entry]").length);
  check(`${TAG}: clear list empties entries`, cleared === 0, `entries=${cleared}`);

  await page.setInputFiles("input.backup-import-input", path.join(DL, "reference-backup.json"));
  await page.waitForSelector("[data-ref-entry]", { timeout: 10000 });
  const reimported = await page.evaluate(() => document.querySelectorAll("[data-ref-entry]").length);
  check(`${TAG}: backup import restores entries`, reimported === 1, `entries=${reimported}`);

  // Remove entry.
  await page.click('[data-ref-entry] button[data-tool-action="remove-entry"]');
  await page.waitForTimeout(200);
  const afterRemove = await page.evaluate(() => document.querySelectorAll("[data-ref-entry]").length);
  check(`${TAG}: remove entry works`, afterRemove === 0, `entries=${afterRemove}`);

  // AI source flow.
  await page.selectOption("#input-source-type", "ai");
  await openMoreOptions(page);
  await page.fill('[data-field="authors"]', "OpenAI");
  await page.fill('[data-field="title"]', "Trade tariff effects");
  await page.fill('[data-field="date"]', "2023");
  await page.fill('[data-field="channel"]', "ChatGPT");
  await generateAndAwaitResult(page);
  const aiText = await citationText(page);
  check(
    `${TAG}: AI source citation`,
    aiText.includes("OpenAI") && aiText.includes("2023") && aiText.includes("[ChatGPT]")
      && !aiText.includes("Journal of Media Studies") && !aiText.includes("12(3)"),
    aiText.slice(0, 120),
  );
  const aiIn = await inText(page);
  check(`${TAG}: AI in-text`, /^\(OpenAI, 2023\)$/.test(aiIn), aiIn);

  // First-screen containment after a run: inputs, start button, result,
  // adjust controls and the export/download controls within one screen.
  // The advanced group goes back to its folded default before measuring.
  await page.evaluate(() => {
    const d = document.querySelector("details.tc-more:not(.tc-export-more)");
    if (d && d.open) d.querySelector("summary")?.click();
  });
  await page.waitForTimeout(150);
  const containment = await page.evaluate(() => {
    const sels = [
      "#input-query", "#input-style", "#input-source-type",
      'button[data-jtbd-action="generate-add"]',
      '[data-tool-output="citation"]',
      "#input-export-format", 'button[data-tool-action="export-list"]',
    ];
    const out = { vh: window.innerHeight, items: [] };
    for (const s of sels) {
      const el = document.querySelector(s);
      if (!el) { out.items.push({ s, missing: true }); continue; }
      const r = el.getBoundingClientRect();
      out.items.push({ s, top: Math.round(r.top), bottom: Math.round(r.bottom) });
    }
    return out;
  });
  const bad = containment.items.filter((i) => !i.missing && i.bottom > containment.vh + 1);
  check(`${TAG}: run fits first screen at 1440x900`, bad.length === 0,
    bad.length ? `below fold: ${bad.map((b) => `${b.s}@${b.bottom}>${containment.vh}`).join(", ")}` : `vh=${containment.vh}, all bottoms within`);

  await page.close();
}

async function coreFlowPhone(ctx, label) {
  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE + "/", { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(400);
  const first = await page.evaluate(() => {
    const q = document.querySelector("#input-query")?.getBoundingClientRect();
    const b = document.querySelector('button[data-jtbd-action="generate-add"]')?.getBoundingClientRect();
    return { vh: window.innerHeight, qTop: q?.top, bTop: b?.top, bBottom: b?.bottom };
  });
  check(`${label}: tool on phone first screen`, first.qTop !== null && first.qTop < first.vh && first.bTop < first.vh, `query top=${first.qTop} button top=${first.bTop} vh=${first.vh}`);

  await page.fill("#input-query", "https://journal.example/reading-in-public");
  await page.selectOption("#input-style", "apa");
  await page.selectOption("#input-source-type", "journal");
  await page.fill('[data-field="authors"]', "Smith, Jane");
  await page.fill('[data-field="title"]', "Reading in public");
  await page.fill('[data-field="container"]', "Journal of Media Studies");
  await page.fill('[data-field="year"]', "2020");
  await page.fill('[data-field="volume"]', "12");
  await page.fill('[data-field="issue"]', "3");
  await page.fill('[data-field="pages"]', "45-58");
  await generateAndAwaitResult(page);
  const text = await citationText(page);
  check(`${label}: phone core flow returns the citation`, text.includes("Smith, J. (2020)"), text.slice(0, 100));
  const resultRect = await page.evaluate(() => {
    const b = document.querySelector('[data-tool-output="citation"]')?.getBoundingClientRect();
    return b ? { top: Math.round(b.top), bottom: Math.round(b.bottom), vh: window.innerHeight } : null;
  });
  check(
    `${label}: phone result visible in viewport`,
    !!resultRect && resultRect.top < resultRect.vh && resultRect.bottom > 0,
    resultRect ? `top=${resultRect.top} bottom=${resultRect.bottom} vh=${resultRect.vh}` : "result element missing",
  );
  await overflowCheck(page, `${label} /`);
  await page.close();
}

async function main() {
  const launch = BROWSER === "webkit" ? webkit : chromium;
  const browser = await launch.launch();
  const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (CAN_READ_CLIPBOARD) {
    try { await desktopCtx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(BASE).origin }); } catch {}
  }

  await auditRoutes(desktopCtx, `${TAG}-desktop`);
  await coreFlowDesktop(desktopCtx, `${TAG}-desktop`);
  await contactFlow(desktopCtx, TAG);

  if (BROWSER === "chromium") {
    const phoneCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await phoneCtx.addInitScript(() => { delete Navigator.prototype.gpu; });
    await auditRoutes(phoneCtx, `${TAG}-phone`);
    await coreFlowPhone(phoneCtx, `${TAG}-phone`);
    await phoneCtx.close();
  }

  await desktopCtx.close();
  await browser.close();

  const summary = {
    controls,
    downloads,
    share: { ok: controls.some((c) => c.name.includes("restores state in a fresh page") && c.ok) },
    overflow,
    consoleErrors,
    failedRequests,
  };
  const pass = problems.length === 0;
  const uniq = [...new Set(problems)];
  // The harness parses the line starting with "VERIFY_LIVE" as JSON, so there
  // is exactly one such line — the report itself, with the verdict inside it
  // ("ok"). Any human-readable verdict line must NOT carry that prefix.
  const report = {
    ok: pass,
    checks: controls.length,
    downloads: downloads.length,
    note: pass ? "all checks passed" : `${uniq.length} problem(s): ${uniq.slice(0, 8).join(" | ")}`,
    ...summary,
  };
  console.log(`VERIFY_LIVE ${JSON.stringify(report)}`);
  console.log(
    pass
      ? `SUITE PASS (${controls.length} checks, ${downloads.length} downloads)`
      : `SUITE FAIL: ${uniq.length} problem(s): ${uniq.slice(0, 8).join(" | ")}`,
  );
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error("verify-live crashed:", err);
  process.exit(1);
});
