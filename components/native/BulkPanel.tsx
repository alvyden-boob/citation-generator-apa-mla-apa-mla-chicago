"use client";

// The Pro bulk tab: paste a list of DOIs / ISBNs (one per line, up to 50),
// every line is looked up with the same Crossref / Open Library fetches and
// found-vs-assumed provenance the single generator uses, and the whole run is
// generated in the style chosen on the tool and exported as plain text or
// rich text with a hanging indent. For a visitor without Pro this renders one
// plain explanation card with the price link — no popup, no upsell pressure.

import { useEffect, useState } from "react";
import { lookupSource } from "../../lib/citation/lookup";
import { recognizeQuery } from "../../lib/citation/recognize";
import { newListEntry } from "../../lib/citation/store";
import { formatCitation } from "../../lib/citation/format";
import type { FieldKey, FieldProvenance, ListEntry, Run, SourceFields, SourceTypeKey, StyleKey } from "../../lib/citation/types";
import { EMPTY_FIELDS } from "../../lib/citation/types";

const MAX_SOURCES = 50;
const FIELD_KEYS: FieldKey[] = ["authors", "title", "container", "year", "volume", "issue", "pages", "url-doi", "date", "channel", "degree", "database"];

type SessionInfo = { signedIn: boolean; email?: string; isPro?: boolean };
type BulkLine =
  | { line: string; status: "ok"; entry: ListEntry; found: number; assumed: number }
  | { line: string; status: "failed"; reason: string };

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function richTextHtml(runs: Run[]): string {
  const body = runs.map((r) => (r.italic ? `<em>${escapeHtml(r.text)}</em>` : escapeHtml(r.text))).join("");
  // The same hanging indent the single-citation rich copy uses (48px ≈ 36pt).
  return `<p style="margin: 0 0 8px 0; padding-left: 48px; text-indent: -48px;">${body}</p>`;
}

function sourceTypeFor(kind: string): SourceTypeKey {
  return kind === "isbn" ? "book" : "journal";
}

export function BulkPanel({ style }: { style: StyleKey }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [lines, setLines] = useState<BulkLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedRich, setCopiedRich] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let alive = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: SessionInfo) => {
        if (alive) setSession(data);
      })
      .catch(() => {
        if (alive) setSession({ signedIn: false });
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const okEntries = lines.filter((l): l is Extract<BulkLine, { status: "ok" }> => l.status === "ok");
  const isPro = Boolean(session?.signedIn && session.isPro);

  async function generateAll() {
    setError(null);
    const all = input.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (all.length === 0) {
      setError("Paste at least one DOI, ISBN or URL — one per line.");
      return;
    }
    const results: BulkLine[] = [];
    const over = all.slice(MAX_SOURCES);
    const batch = all.slice(0, MAX_SOURCES);
    setRunning(true);
    setLines([]);
    setDone(0);
    for (const line of batch) {
      try {
        const recognized = recognizeQuery(line);
        if (recognized.kind === "none") {
          results.push({ line, status: "failed", reason: "Not recognised as a DOI, ISBN or URL." });
        } else {
          const lookup = await lookupSource(line);
          const filled = FIELD_KEYS.filter((k) => String(lookup.fields[k] ?? "").trim() !== "");
          if (lookup.noteKey === "noteLookupUnavailable") {
            // A service outage is not a missing record: say so plainly and let
            // the visitor retry the line, never "No record found" for a 429.
            results.push({
              line,
              status: "failed",
              reason: "Crossref or Open Library could not be reached just now — check your connection and run this line again.",
            });
          } else if (filled.length === 0) {
            results.push({ line, status: "failed", reason: "No record found in Crossref or Open Library for this identifier." });
          } else {
            const fields = { ...EMPTY_FIELDS, ...lookup.fields } as SourceFields;
            const provenance: FieldProvenance = {};
            for (const k of FIELD_KEYS) {
              if (String(fields[k] ?? "").trim() !== "") {
                provenance[k] = lookup.provenance[k] ?? "manual";
              }
            }
            const entry = newListEntry({ style, sourceType: sourceTypeFor(recognized.kind), fields, provenance });
            const found = FIELD_KEYS.filter((k) => provenance[k] === "found").length;
            const assumed = FIELD_KEYS.filter((k) => provenance[k] === "assumed").length;
            results.push({ line, status: "ok", entry, found, assumed });
          }
        }
      } catch {
        results.push({ line, status: "failed", reason: "Lookup failed or timed out — try this line again." });
      }
      setDone(results.length);
      setLines([...results]);
    }
    for (const line of over) {
      results.push({ line, status: "failed", reason: "Over the 50-source limit for one run — cite this line in a second run." });
    }
    setLines(results);
    setRunning(false);
  }

  function exportPlain() {
    const text = okEntries
      .map((l) => formatCitation(l.entry.fields, style, l.entry.sourceType).text)
      .sort((a, b) => a.localeCompare(b))
      .join("\n\n");
    try {
      const blob = new Blob([text], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "bulk-citations.txt";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      // The download anchor can be blocked; the result list above stays readable.
    }
  }

  async function copyRichText() {
    const html = okEntries
      .map((l) => richTextHtml(formatCitation(l.entry.fields, style, l.entry.sourceType).runs))
      .join("");
    const plain = okEntries
      .map((l) => formatCitation(l.entry.fields, style, l.entry.sourceType).text)
      .sort((a, b) => a.localeCompare(b))
      .join("\n\n");
    let ok = false;
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        await navigator.clipboard.writeText(plain);
        ok = true;
      } catch {
        ok = false;
      }
    }
    setCopiedRich(ok);
    window.setTimeout(() => setCopiedRich(false), 2000);
  }

  const signInHref = `/api/auth/google/start?return=${encodeURIComponent(typeof window === "undefined" ? "/" : window.location.pathname)}`;

  if (!session) {
    return (
      <section className="bulk-panel" aria-label="Bulk citation processing">
        <p className="tool-hint">Checking sign-in…</p>
      </section>
    );
  }

  if (!isPro) {
    return (
      <section className="bulk-panel" aria-label="Bulk citation processing" data-shipsite-paywall data-bulk-state={session.signedIn ? "no-pro" : "signed-out"}>
        <h3 className="result-heading">Bulk citations — Pro exclusive</h3>
        <p className="section-body">
          Paste a list of up to 50 DOIs or ISBNs and generate every citation in one run — with the same
          found-vs-assumed field labels as the single generator, exported as plain text or rich text with a
          hanging indent. Bulk processing is part of Pro at $4.99/month.
        </p>
        {session.signedIn && session.email ? (
          <p className="tool-note" role="status">
            Signed in as {session.email}, but no Pro purchase is recorded on this email. If you bought Pro, please
            sign in with the email you purchased with.
          </p>
        ) : null}
        <div className="capability-actions">
          <a className="btn-primary primary" href="/api/pay/checkout?plan=pro" data-shipsite-checkout data-product="pro" data-tool-action="bulk-get-pro" data-shipsite-cta>Get Pro — $4.99/month</a>
          <a className="btn-secondary" href="/pricing/" data-tool-action="bulk-see-pro">What Pro includes</a>
          <a className="btn-secondary" href={signInHref} data-tool-action="bulk-sign-in">
            Sign in with Google
          </a>
        </div>
        <p className="tool-hint">Pro is recognised automatically when you sign in with the email you purchased with.</p>
      </section>
    );
  }

  const failed = lines.length - okEntries.length;

  return (
    <section className="bulk-panel" aria-label="Bulk citation processing" data-bulk-state="pro" data-bulk-result={lines.length ? "result" : "empty"}>
      <h3 className="result-heading">Bulk citations — up to 50 sources per run</h3>
      <label className="field-label" htmlFor="bulk-input">
        One DOI, ISBN or URL per line ({okEntries.length} of up to {MAX_SOURCES} generated)
      </label>
      <textarea
        id="bulk-input"
        className="field input bulk-input"
        data-bulk-input
        data-tool-input="bulk"
        rows={8}
        value={input}
        disabled={running}
        onChange={(e) => setInput(e.target.value)}
        placeholder={"10.1234/example.one\n9780140328721"}
      />
      <div className="capability-actions">
        <button type="button" className="btn-primary primary generate-btn" data-bulk-action="generate" onClick={() => void generateAll()} disabled={running}>
          {running ? `Generating… ${done}/${batchSize(input)}` : "Generate all citations"}
        </button>
        <button type="button" className="btn-secondary export-btn" data-bulk-action="export-plain" onClick={exportPlain} disabled={running || okEntries.length === 0}>
          Download .txt
        </button>
        <button type="button" className="btn-ghost export-btn" data-bulk-action="export-rich" onClick={() => void copyRichText()} disabled={running || okEntries.length === 0}>
          {copiedRich ? "Copied rich text" : "Copy rich text"}
        </button>
      </div>
      {error && (
        <p className="tool-error" role="alert">
          {error}
        </p>
      )}
      {lines.length > 0 && (
        <ol className="bulk-results" data-bulk-results>
          {lines.map((l, i) =>
            l.status === "ok" ? (
              <li key={i} className="bulk-line bulk-ok" data-bulk-line="ok">
                <p className="ref-citation">
                  {formatCitation(l.entry.fields, style, l.entry.sourceType).runs.map((run, j) =>
                    run.italic ? <em key={j}>{run.text}</em> : <span key={j}>{run.text}</span>,
                  )}
                </p>
                <p className="tool-hint">
                  {l.found} field{l.found === 1 ? "" : "s"} found
                  {l.assumed > 0 ? `, ${l.assumed} assumed` : ""}
                </p>
              </li>
            ) : (
              <li key={i} className="bulk-line bulk-failed" data-bulk-line="failed">
                <p className="ref-citation">{l.line}</p>
                <p className="tool-error">{l.reason}</p>
              </li>
            ),
          )}
        </ol>
      )}
      {lines.length > 0 && failed > 0 && (
        <p className="tool-note" role="status">
          {failed} line{failed === 1 ? "" : "s"} could not be generated — the reasons are listed above; everything else exported fine.
        </p>
      )}
    </section>
  );
}

function batchSize(input: string): number {
  const lines = input.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  return Math.min(lines.length, MAX_SOURCES);
}
