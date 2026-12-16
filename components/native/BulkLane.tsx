"use client";

// The workbench's bulk lane (Pro). The owner's spec: a secondary tab below the
// single generator — paste up to 50 DOIs or ISBNs, one per line; every line is
// resolved in the visitor's browser against Crossref or the Open Library with
// the same found/assumed provenance as the single generator; the whole list is
// generated in the chosen style and exports as plain text and as rich text
// with a hanging indent; failed entries are listed separately with the reason.
// Visitors without Pro who open the tab see the Pro entry card — no popup, no
// nagging. The list persists to localStorage on every change, never only on
// pagehide. Every word comes from lib/ui-strings.ts by key.

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";
import { formatCitation } from "../../lib/citation/format";
import { lookupSource } from "../../lib/citation/lookup";
import { recognizeQuery } from "../../lib/citation/recognize";
import { newAttemptId, recordEvent } from "../../lib/analytics";
import { EMPTY_FIELDS } from "../../lib/citation/types";
import type { Run, SourceTypeKey, StyleKey } from "../../lib/citation/types";

const BULK_STORAGE_KEY = "cg-bulk-v1";
const BULK_MAX = 50;

// The bulk select carries the tool spec's option values (apa7 / mla9 /
// chicago) and maps them onto the engine's StyleKey; ieee / harvard stay so
// the source pages that preset them keep working.
const STYLE_SPECS: Array<{ value: string; style: StyleKey }> = [
  { value: "apa7", style: "apa" },
  { value: "mla9", style: "mla" },
  { value: "chicago", style: "chicago" },
  { value: "ieee", style: "ieee" },
  { value: "harvard", style: "harvard" },
];

type BulkRow = {
  line: string;
  status: "found" | "failed";
  citation: string;
  runs: Run[];
  found: number;
  assumed: number;
  /** Why the row failed: not an identifier, not in the databases, or a
   * network error — shown on the row and in every export. */
  reason?: string;
};

type BulkState = { text: string; rows: BulkRow[]; done: boolean };

// What the panel shows before a run: the plan gate (guest / noPro /
// wrongEmail), the loading beat, or the working tool.
type EntryState = "loading" | "guest" | "noPro" | "wrongEmail" | "pro";

const EMPTY_BULK: BulkState = { text: "", rows: [], done: false };

function countProvenance(provenance: Record<string, string | undefined>, value: "found" | "assumed"): number {
  let count = 0;
  for (const key of Object.keys(provenance)) {
    if (provenance[key] === value) count += 1;
  }
  return count;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function runsToHtml(runs: Run[]): string {
  return runs.map((run) => (run.italic ? `<em>${escapeHtml(run.text)}</em>` : escapeHtml(run.text))).join("");
}

function escapeRtf(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 32;
    if (ch === "\\" || ch === "{" || ch === "}") out += `\\${ch}`;
    else if (code < 128) out += ch;
    else out += `\\u${code > 32767 ? code - 65536 : code}?`;
  }
  return out;
}

/** The hanging-indent rich text: the same convention the single result's
 * rich copy uses (padding-left 48px, negative text-indent, <em> italics). */
function bibliographyHtml(foundRows: BulkRow[], failedRows: BulkRow[], failedReason: string): string {
  const items = foundRows
    .map((row, index) => `<p style="margin: 0 0 8px 0; padding-left: 48px; text-indent: -48px;">${index + 1}. ${runsToHtml(row.runs)}</p>`)
    .join("");
  const failures = failedRows.length
    ? `<p style="margin: 12px 0 4px 0;"><strong>Failed entries</strong></p>` +
      failedRows.map((row) => `<p style="margin: 0 0 6px 0;">${escapeHtml(row.line)} — ${escapeHtml(row.reason ?? failedReason)}</p>`).join("")
    : "";
  return `<div>${items}${failures}</div>`;
}

function bibliographyRtf(foundRows: BulkRow[]): string {
  const paragraphs = foundRows
    .map((row, index) => `{\\pard\\fi-720\\li720 ${index + 1}. ${escapeRtf(row.citation)}\\par}`)
    .join("\n");
  return `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0\\froman Times New Roman;}}\\fs24\n${paragraphs}}`;
}

export function BulkLane({
  strings: t,
  style,
  onStyleChange,
}: {
  strings: UiStrings;
  style: StyleKey;
  onStyleChange: (style: StyleKey) => void;
}) {
  const [bulk, setBulk] = useState<BulkState>(EMPTY_BULK);
  const [entry, setEntry] = useState<EntryState>("loading");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, count: 0 });
  const [copyNote, setCopyNote] = useState<"bulkCopied" | "bulkSavedTxt" | "bulkSavedRtf" | "bulkSavedHtml" | null>(null);
  const hydrated = useRef(false);
  const attemptRef = useRef("");
  const startedRef = useRef(false);
  const listRef = useRef<HTMLTextAreaElement | null>(null);
  const [returnTo, setReturnTo] = useState("");

  // Restore the persisted list once on mount (hydration-safe: reads after
  // the first client render, writes only from visitor actions).
  useEffect(() => {
    hydrated.current = true;
    setReturnTo(window.location.pathname);
    try {
      const raw = window.localStorage.getItem(BULK_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<BulkState>;
      if (saved && typeof saved.text === "string") {
        setBulk({ text: saved.text, rows: Array.isArray(saved.rows) ? (saved.rows as BulkRow[]) : [], done: Boolean(saved.done) });
      }
    } catch {
      // a broken draft never blocks the panel
    }
  }, []);

  // The plan gate reads the site's own entitlement answer, which looks at the
  // session cookie (the signed-in account's grant or its email matching the
  // purchase record) and the device purchase.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const response = await fetch("/api/pay/plan", { headers: { Accept: "application/json" } });
        const data = (await response.json()) as { signed_in?: boolean; paid?: boolean; tier?: string };
        if (!alive) return;
        if (data.signed_in && data.tier && data.tier !== "free") setEntry("pro");
        else if (data.signed_in && data.paid) setEntry("wrongEmail");
        else if (data.signed_in) setEntry("noPro");
        else setEntry("guest");
      } catch {
        if (alive) setEntry("guest");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function update(next: BulkState) {
    setBulk(next);
    if (hydrated.current) {
      try {
        window.localStorage.setItem(BULK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // storage may be full or blocked; the run itself still works
      }
    }
  }

  const lines = useMemo(() => bulk.text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean), [bulk.text]);
  const tooMany = lines.length > BULK_MAX;
  const foundRows = useMemo(() => bulk.rows.filter((row) => row.status === "found"), [bulk.rows]);
  const failedRows = useMemo(() => bulk.rows.filter((row) => row.status === "failed"), [bulk.rows]);
  const assumedCount = foundRows.reduce((sum, row) => sum + row.assumed, 0);
  const ready = lines.length > 0 && !tooMany && entry === "pro";

  const panelState = entry !== "pro" ? `entry-${entry}` : running ? "working" : bulk.done ? (foundRows.length ? "result" : "error") : "ready";

  function reportStart() {
    if (!attemptRef.current) attemptRef.current = newAttemptId();
    if (!startedRef.current) {
      startedRef.current = true;
      recordEvent("task_start", { attempt_id: attemptRef.current, lane: "bulk" });
    } else {
      recordEvent("task_start", { attempt_id: attemptRef.current, retry: true, lane: "bulk" });
    }
  }

  async function run() {
    if (!ready || running) return;
    const text = bulk.text;
    const reportStartId = attemptRef.current || newAttemptId();
    attemptRef.current = reportStartId;
    reportStart();
    setRunning(true);
    setCopyNote(null);
    update({ text, rows: [], done: false });
    const rows: BulkRow[] = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      setProgress({ done: index, count: lines.length });
      const kind = recognizeQuery(line).kind;
      const sourceType: SourceTypeKey = kind === "isbn" ? "book" : "journal";
      if (kind !== "doi" && kind !== "isbn") {
        // Not a DOI or ISBN (a pasted title, URL or stray text): name the
        // problem instead of sending the line to the network.
        rows.push({ line, status: "failed", citation: "", runs: [], found: 0, assumed: 0, reason: t.bulkNotIdentifier });
        setProgress({ done: index + 1, count: lines.length });
        update({ text, rows: [...rows], done: false });
        continue;
      }
      let row: BulkRow;
      try {
        const result = await lookupSource(line);
        const provenance = result.provenance as Record<string, string | undefined>;
        if (result.fields.title) {
          const fields = { ...EMPTY_FIELDS, ...result.fields };
          const formatted = formatCitation(fields, style, sourceType);
          row = {
            line,
            status: "found",
            citation: formatted.text,
            runs: formatted.runs ?? [],
            found: countProvenance(provenance, "found"),
            assumed: countProvenance(provenance, "assumed"),
          };
        } else {
          row = { line, status: "failed", citation: "", runs: [], found: 0, assumed: 0, reason: t.bulkNotFoundReason };
        }
      } catch {
        row = { line, status: "failed", citation: "", runs: [], found: 0, assumed: 0, reason: t.bulkNetworkReason };
      }
      rows.push(row);
      setProgress({ done: index + 1, count: lines.length });
      // Persist after every entry (P33): a crash mid-run keeps what is done.
      update({ text, rows: [...rows], done: false });
    }
    const ok = rows.some((row) => row.status === "found");
    setRunning(false);
    update({ text, rows, done: true });
    if (ok) recordEvent("task_complete", { attempt_id: attemptRef.current, lane: "bulk" });
    else recordEvent("task_error", { attempt_id: attemptRef.current, reason: "bulk_all_failed", lane: "bulk" });
  }

  function plainText(): string {
    const items = foundRows.map((row, index) => `${index + 1}. ${row.citation}`).join("\n");
    const failures = failedRows.length
      ? `\n\n${t.bulkFailedHeading}\n${failedRows.map((row) => `- ${row.line} — ${row.reason ?? t.bulkNotFoundReason}`).join("\n")}`
      : "";
    return items + failures;
  }

  async function copyWithFallback(html: string, text: string, note: "bulkSavedHtml" | "bulkCopied") {
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopyNote(note);
    } catch {
      setCopyNote("bulkCopied");
    }
  }

  // "Copy all" is the plain-text copy: one clipboard write, text only, so a
  // paste into any editor is just the citations. The rich text with italics
  // and hanging indent stays on the next button (P40).
  async function copyPlain() {
    const text = plainText();
    try {
      await navigator.clipboard.writeText(text);
      setCopyNote("bulkCopied");
    } catch {
      // Clipboard API blocked: the one synchronous fallback browsers keep.
      const helper = document.createElement("textarea");
      helper.value = text;
      helper.setAttribute("readonly", "");
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.appendChild(helper);
      helper.select();
      const ok = document.execCommand("copy");
      helper.remove();
      if (ok) setCopyNote("bulkCopied");
    }
  }

  function download(name: string, blob: Blob) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    document.body.appendChild(anchor);
    anchor.click();
    window.setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(url);
    }, 10000);
  }

  function exportTxt() {
    download("bulk-citations.txt", new Blob([plainText()], { type: "text/plain;charset=utf-8" }));
    setCopyNote("bulkSavedTxt");
  }

  function exportRtf() {
    download("bulk-citations.rtf", new Blob([bibliographyRtf(foundRows)], { type: "application/rtf" }));
    setCopyNote("bulkSavedRtf");
  }

  const signInHref = returnTo ? `/api/auth/google/start?returnTo=${encodeURIComponent(returnTo)}` : "/api/auth/google/start";

  // ---- The entry cards: what a visitor without Pro sees. No popup, no
  // nagging — the card replaces the panel, with one price link and, for a
  // signed-out visitor, the sign-in action.
  if (entry !== "pro") {
    const body = entry === "wrongEmail" ? t.bulkEntryWrongEmail : entry === "noPro" ? t.bulkEntryNoPro : t.bulkEntryProBody;
    return (
      <section
        className="bulk-card bulk-entry"
        data-capability="bulk-citations"
        data-operation="bulk-citations"
        data-state={`entry-${entry}`}
        id="bulk-panel"
        role="tabpanel"
        aria-labelledby="lane-tab-bulk"
      >
        <h3 className="bulk-title">{t.bulkEntryProTitle}</h3>
        <p className="bulk-body">{body}</p>
        <div className="bulk-entry-actions">
          <a className="btn-outline bulk-entry-link" href="/pricing/" data-shipsite-cta data-shipsite-moment="page">
            {t.bulkEntrySeePro}
          </a>
          {entry === "guest" ? (
            <a className="btn-primary bulk-entry-link" href={signInHref} data-shipsite-google-login>
              {t.bulkEntrySignIn}
            </a>
          ) : null}
        </div>
      </section>
    );
  }

  // ---- The working panel (Pro only).
  const styleValue = STYLE_SPECS.find((spec) => spec.style === style)?.value ?? "apa7";
  const styleLabel = (key: StyleKey): string =>
    key === "mla" ? t.styleMla : key === "chicago" ? t.styleChicago : key === "ieee" ? t.styleIeee : key === "harvard" ? t.styleHarvard : t.styleApa;

  return (
    <section
      className="bulk-card"
      data-capability="bulk-citations"
      data-operation="bulk-citations"
      data-state={panelState}
      id="bulk-panel"
      role="tabpanel"
      aria-labelledby="lane-tab-bulk"
    >
      <h3 className="bulk-title">{t.bulkHeading}</h3>
      <p className="bulk-body">{t.bulkIntro}</p>
      <div className="bulk-form">
        <div className="bulk-field">
          <label className="field-label" htmlFor="bulk-style">
            {t.styleLabel}
          </label>
          <select
            id="bulk-style"
            className="field select"
            data-tool-input="style"
            data-field="style"
            value={styleValue}
            onChange={(event) => {
              const spec = STYLE_SPECS.find((candidate) => candidate.value === event.target.value);
              if (spec) onStyleChange(spec.style);
            }}
          >
            {STYLE_SPECS.map((spec) => (
              <option key={spec.value} value={spec.value}>
                {styleLabel(spec.style)}
              </option>
            ))}
          </select>
        </div>
        <div className="bulk-field bulk-field-list">
          <label className="field-label" htmlFor="bulk-list">
            {t.bulkListLabel}
          </label>
          <textarea
            id="bulk-list"
            ref={listRef}
            className="field bulk-textarea"
            data-tool-input="bulk-list"
            data-field="bulk-list"
            rows={8}
            placeholder={t.bulkListPlaceholder}
            value={bulk.text}
            spellCheck={false}
            onChange={(event) => update({ text: event.target.value, rows: [], done: false })}
          />
          <p className={"tool-hint" + (tooMany ? " tool-error" : "")} role={tooMany ? "alert" : undefined}>
            {tooMany
              ? t.bulkTooMany.replace("{count}", String(lines.length))
              : `${lines.length} / ${BULK_MAX} · ${t.bulkListSaved}`}
          </p>
        </div>
        <div className="bulk-actions">
          <button
            type="button"
            className="btn-primary generate-btn bulk-generate"
            data-ready={ready && !running ? "true" : "false"}
            data-tool-action="bulk-generate"
            data-tool-primary="bulk"
            aria-disabled={ready && !running ? undefined : "true"}
            onClick={() => {
              if (ready && !running) void run();
              else listRef.current?.focus();
            }}
          >
            {running ? t.bulkProcessing.replace("{count}", String(progress.count)) : !lines.length ? t.bulkNotReady : t.bulkGenerate}
          </button>
          {running ? (
            <div
              className="bulk-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.count}
              aria-valuenow={progress.done}
              aria-valuetext={t.bulkProgressOf.replace("{done}", String(progress.done)).replace("{count}", String(progress.count))}
            >
              <div
                className="bulk-progress-bar"
                style={{ width: progress.count ? `${Math.round((progress.done / progress.count) * 100)}%` : "0%" }}
              />
            </div>
          ) : null}
          {running ? (
            <p className="tool-hint" role="status">
              {t.bulkProgressOf.replace("{done}", String(progress.done)).replace("{count}", String(progress.count))}
            </p>
          ) : null}
        </div>
      </div>
      {bulk.done ? (
        <div className="bulk-result" data-tool-output="bulk" data-state={foundRows.length ? "result" : "error"}>
          {foundRows.length ? (
            <>
              <h4 className="bulk-result-heading">{t.bulkResultHeading}</h4>
              <ol className="bulk-list" start={1}>
                {foundRows.map((row, index) => (
                  <li className="bulk-row" data-bulk-row key={`${index}-${row.line.slice(0, 40)}`}>
                    {row.runs.length ? (
                      <span className="bulk-cite">
                        {row.runs.map((run, i) =>
                          run.italic ? <em key={i}>{run.text}</em> : <Fragment key={i}>{run.text}</Fragment>,
                        )}
                      </span>
                    ) : (
                      <span className="bulk-cite">{row.citation}</span>
                    )}
                    {row.found ? <span className="prov-chip prov-found">{t.provFound}</span> : null}
                    {row.assumed ? <span className="prov-chip prov-assumed">{t.provAssumed}</span> : null}
                  </li>
                ))}
              </ol>
              <p className="tool-hint">
                {t.bulkDone.replace("{count}", String(foundRows.length)).replace("{assumed}", String(assumedCount))}
              </p>
            </>
          ) : (
            <p className="tool-hint" role="status">
              {t.bulkEmptyResult}
            </p>
          )}
          {failedRows.length ? (
            <div className="bulk-failed">
              <h4 className="bulk-result-heading">{t.bulkFailedHeading}</h4>
              <ul className="bulk-failed-list">
                {failedRows.map((row, index) => (
                  <li className="bulk-failed-row" key={`${index}-${row.line.slice(0, 40)}`}>
                    <code className="bulk-failed-line">{row.line}</code>
                    <span className="bulk-failed-reason">{row.reason ?? t.bulkNotFoundReason}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="bulk-export" role="region" aria-label={t.bulkResultHeading}>
            <button
              type="button"
              className="btn-secondary bulk-export-btn"
              data-tool-action="bulk-copy-all"
              onClick={() => void copyPlain()}
            >
              {t.bulkCopyAll}
            </button>
            <button
              type="button"
              className="btn-secondary bulk-export-btn"
              data-tool-action="bulk-copy-rich"
              onClick={() => void copyWithFallback(bibliographyHtml(foundRows, failedRows, t.bulkNotFoundReason), plainText(), "bulkSavedHtml")}
            >
              {t.bulkCopyRich}
            </button>
            <button type="button" className="btn-secondary bulk-export-btn" data-tool-action="bulk-export-txt" onClick={exportTxt}>
              {t.bulkExportTxt}
            </button>
            <button type="button" className="btn-secondary bulk-export-btn" data-tool-action="bulk-export-rtf" onClick={exportRtf}>
              {t.bulkExportRtf}
            </button>
            <button
              type="button"
              className="btn-quiet bulk-clear"
              data-tool-action="bulk-clear"
              onClick={() => update({ text: "", rows: [], done: false })}
            >
              {t.bulkClearList}
            </button>
          </div>
          {copyNote ? (
            <p className="export-status" role="status">
              {t[copyNote]}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
