"use client";

// The citation workbench: the site's one tool, on the home page and on the
// three style pages. Paste a source, pick a style, press Generate; the result
// lands in this same card with a field audit, editable fields and rebuild.

import { useCallback, useMemo, useRef, useState } from "react";
import type { CiteStyle, CitationResult } from "./cite-engine";
import { generateCitation, rebuildCitation } from "./cite-engine";
import { recordEvent } from "@/lib/analytics";
import type { UiStrings } from "@/lib/ui-strings";

export type WorkbenchProps = {
  strings: UiStrings;
  defaultStyle?: CiteStyle;
};

const STYLE_OPTIONS: { value: CiteStyle; label: string }[] = [
  { value: "apa", label: "APA 7" },
  { value: "mla", label: "MLA 9" },
  { value: "chicago", label: "Chicago 17" },
];

const DEFAULT_SOURCE = "";
const EXAMPLE_DOI = "10.1038/nature14539";

function fieldValue(result: CitationResult, key: CitationResult["fields"][number]["key"]): string {
  const record = result.record;
  if (key === "authors") return (record.authors ?? []).join("; ");
  const value = (record as Record<string, unknown>)[key as string];
  return value == null ? "" : String(value);
}

export default function CitationWorkbench({ strings, defaultStyle = "apa" }: WorkbenchProps) {
  const [source, setSource] = useState(DEFAULT_SOURCE);
  const [style, setStyle] = useState<CiteStyle>(defaultStyle);
  const [state, setState] = useState<"empty" | "working" | "done">("empty");
  const [result, setResult] = useState<CitationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lastCopied, setLastCopied] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const outputRef = useRef<HTMLDivElement>(null);

  const ready = source.trim().length > 0;

  const generate = useCallback(async (text?: string) => {
    const query = (text ?? source).trim();
    if (!query) {
      setError(strings.emptyInputError);
      setState("empty");
      return;
    }
    setError(null);
    setNotice(null);
    setState("working");
    recordEvent("task_start", { tool: "cite-generator", kind: "lookup" });
    const started = Date.now();
    try {
      const outcome = await generateCitation(query, style);
      if ("error" in outcome) {
        setError(outcome.message);
        setState("empty");
        recordEvent("task_complete", { tool: "cite-generator", ok: false, reason: outcome.message });
        return;
      }
      setResult(outcome);
      setEdits({});
      setState("done");
      recordEvent("task_complete", {
        tool: "cite-generator", ok: true, style, kind: outcome.record.kind,
        seconds: Math.round((Date.now() - started) / 100) / 10,
      });
      // Keep the answer where the visitor already is.
      outputRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch {
      setError(strings.errorGeneric);
      setState("empty");
      recordEvent("task_complete", { tool: "cite-generator", ok: false, reason: "exception" });
    }
  }, [ready, source, style, strings]);

  const rebuild = useCallback(() => {
    if (!result) return;
    const record = { ...result.record } as Record<string, unknown>;
    for (const [key, value] of Object.entries(edits)) {
      if (key === "authors") {
        record.authors = value.split(";").map((part) => part.trim()).filter(Boolean);
      } else {
        record[key] = value.trim();
      }
    }
    const next = rebuildCitation(record as CitationResult["record"], style);
    setResult(next);
    setNotice(strings.statusEdited);
    recordEvent("task_complete", { tool: "cite-generator", ok: true, style, kind: "rebuild" });
  }, [edits, result, style, strings]);

  const copy = useCallback(async () => {
    if (!result) return;
    try {
      let done = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(result.citation);
          done = true;
        }
      } catch {}
      if (!done) {
        const area = document.createElement("textarea");
        area.value = result.citation;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        done = document.execCommand("copy");
        document.body.removeChild(area);
        if (!done) throw new Error("copy refused");
      }
      setNotice(strings.copied);
      setLastCopied(result.citation.slice(0, 160));
      recordEvent("export", { tool: "cite-generator", format: "clipboard" });
    } catch {
      setNotice(strings.copyFailed);
    }
  }, [result, strings]);

  const loadExample = useCallback(() => {
    setSource(EXAMPLE_DOI);
    setError(null);
    recordEvent("example_load", { tool: "cite-generator", example: "nature14539" });
    void generate(EXAMPLE_DOI);
  }, [generate]);

  const download = useCallback(() => {
    if (!result) return;
    const blob = new Blob([result.citation + "\n"], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `citation-${style}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(strings.downloaded);
    recordEvent("export", { tool: "cite-generator", format: "txt" });
  }, [result, style, strings]);

  const statusLine = useMemo(() => {
    if (state === "working") return strings.statusWorking.replace("{summary}", source.trim().slice(0, 40));
    if (state === "done" && !notice) return strings.statusDone.replace("{style}", style.toUpperCase());
    return notice ?? strings.statusReady.replace("{button}", strings.generate);
  }, [notice, source, state, strings, style]);

  const buttonLabel = !ready ? strings.generateNotReady : state === "working" ? strings.generateWorking : strings.generate;
  const detected = useMemo(() => {
    const value = source.trim();
    if (/^10\.\d{4,9}\//.test(value)) return strings.inputDetectedDoi;
    if (/^(?:https?:\/\/|www\.)\S+/i.test(value)) return strings.inputDetectedUrl;
    if (/^(?:97[89]\d{10}|\d{9}[\dXx])$/.test(value.replace(/[- ]/g, ""))) return strings.inputDetectedIsbn;
    if (value) return strings.inputDetectedTitle;
    return null;
  }, [source, strings]);

  return (
    <section className="gen-card" id="generator" data-capability="cite-generator" data-operation="tool-spec" data-last-copied={lastCopied ?? undefined} data-state={error ? "error" : state === "done" ? "success" : state}>
      <div className="gen-input-block">
        <label htmlFor="cite-source" className="gen-label">{strings.sourceLabel}</label>
        <textarea
          id="cite-source"
          className="gen-textarea"
          data-tool-input="source"
          data-field="query"
          rows={3}
          value={source}
          onChange={(event) => { setSource(event.target.value); setError(null); }}
          placeholder={strings.sourcePlaceholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "cite-error" : detected ? "cite-detected" : undefined}
        />
        {error ? <p className="gen-error" id="cite-error" role="alert">{error}</p> : null}
        {!error && detected ? <p className="gen-hint" id="cite-detected">{detected}</p> : null}
        {!error && !detected ? <p className="gen-hint">{strings.sourceHint}</p> : null}

        <div className="gen-row">
          <div className="gen-style">
            <label htmlFor="cite-style" className="gen-label">{strings.styleLabel}</label>
            <select
              id="cite-style"
              className="gen-select"
              data-tool-input="style"
              value={style}
              onChange={(event) => {
                const next = event.target.value as CiteStyle;
                setStyle(next);
                if (result) setResult(rebuildCitation(result.record, next));
              }}
            >
              {STYLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="capability-actions">
            <button
              type="button"
              className={`generate-btn primary${!ready ? " not-ready" : ""}`}
              aria-busy={state === "working" ? true : undefined}
              onClick={() => { void generate(); }}
            >
              {buttonLabel}
            </button>
          </div>
        </div>
        <p className="gen-status" role="status" aria-live="polite">{statusLine}</p>
        {state === "empty" ? (
          <p className="gen-example-line">
            <button type="button" className="gen-example" data-shipsite-example data-shipsite-example-credit="LeCun, Bengio & Hinton, Nature 2015 (DOI 10.1038/nature14539)" onClick={loadExample}>
              {strings.exampleLabel}
            </button>
          </p>
        ) : null}
        {state !== "done" ? <p className="gen-privacy">{strings.privacyLine}</p> : null}
      </div>

      {state === "done" && result ? (
        <div className="gen-result" ref={outputRef} data-tool-output data-state="success">
          <h3 className="gen-result-heading">{strings.resultHeading}</h3>
          <pre className="gen-citation">{result.citation}</pre>
          <div className="gen-audit">
            <span className="gen-audit-title">{strings.fieldsFound}</span>
            {result.fields.map((field) => (
              <span key={field.key} className="gen-chip" data-status={field.status}>
                {field.label} · {strings[field.status]}
              </span>
            ))}
          </div>

          <details className="gen-edit" open>
            <summary>{strings.editFields}</summary>
            <div className="gen-fields">
              {result.fields.map((field) => (
                <label key={field.key} className="gen-field">
                  <span>{field.label}</span>
                  <input
                    className="gen-input"
                    data-field={field.key}
                    value={edits[field.key as string] ?? fieldValue(result, field.key)}
                    onChange={(event) => setEdits((prev) => ({ ...prev, [field.key as string]: event.target.value }))}
                  />
                </label>
              ))}
            </div>
            <button type="button" className="btn-secondary" onClick={rebuild}>{strings.rebuild}</button>
          </details>

          <div className="gen-actions">
            <button type="button" className="btn-secondary" onClick={copy}>{strings.copy}</button>
            <button type="button" className="btn-secondary" onClick={download}>{strings.download}</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
