"use client";

// The citation workbench: the citation-lookup instrument and the
// reference-list-export card. Every word it shows comes from lib/ui-strings.ts
// by key. The DOM contract QA drives: data-instrument, data-capability,
// data-operation, data-state, data-tool-input, data-field, data-tool-output,
// data-jtbd-action, data-ref-list, data-ref-entry, data-export-format,
// data-export-block, and each capability's .capability-actions button.primary.

import { useEffect, useRef, useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";
import { formatCitation, parseAuthorLines } from "../../lib/citation/format";
import { authorsToRaw } from "../../lib/citation/parse";
import { lookupSource, stageKeyFor, type LookupResult } from "../../lib/citation/lookup";
import { recognizeQuery } from "../../lib/citation/recognize";
import { exportList } from "../../lib/citation/export";
import { loadList, newListEntry, saveList, sameSource } from "../../lib/citation/store";
import { OfferCard } from "../Paywall";
import { newAttemptId, recordEvent } from "../../lib/analytics";
import type {
  FieldKey,
  FieldProvenance,
  FormattedCitation,
  ListEntry,
  NoteKey,
  Provenance,
  Run,
  SourceFields,
  SourceTypeKey,
  StageKey,
  StyleKey,
} from "../../lib/citation/types";
import { EMPTY_FIELDS } from "../../lib/citation/types";

type ExportFormat = "plain" | "bibtex" | "csljson" | "copy";
type UiStringKey = keyof UiStrings;

const FIELD_KEYS: FieldKey[] = ["authors", "title", "container", "year", "volume", "issue", "pages", "url-doi", "date", "channel", "degree", "database"];

type GenerateState = "empty" | "working" | "success" | "error";

type ResultData = { formatted: FormattedCitation; fields: SourceFields; provenance: FieldProvenance };

const EMPTY_RAW: Record<FieldKey, string> = {
  authors: "",
  title: "",
  container: "",
  year: "",
  volume: "",
  issue: "",
  pages: "",
  "url-doi": "",
  date: "",
  channel: "",
  degree: "",
  database: "",
};

async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Rich-text payload (owner request): the citation's runs as HTML — italics
// kept as <em>, one paragraph with a hanging indent (left margin, negative
// first-line indent) — so a paste into Word or Google Docs keeps the book,
// journal and site-name italics and the indented list look.
function richTextHtml(runs: Run[]): string {
  const body = runs
    .map((r) => (r.italic ? `<em>${escapeHtml(r.text)}</em>` : escapeHtml(r.text)))
    .join("");
  return `<p style="margin: 0 0 8px 0; padding-left: 48px; text-indent: -48px;">${body}</p>`;
}

const EXPORT_FILES: Record<"plain" | "bibtex" | "csljson", { filename: string; mime: string }> = {
  plain: { filename: "reference-list.txt", mime: "text/plain;charset=utf-8" },
  bibtex: { filename: "reference-list.bib", mime: "application/x-bibtex" },
  csljson: { filename: "reference-list.csl.json", mime: "application/json" },
};

// A real file save per export format (D02): the save happens synchronously
// inside the click, from the bytes the client already holds, through an
// <a download> anchor on a blob URL. No network sits between the press and
// the save (a delayed programmatic download can be silently dropped once
// the click's transient activation has passed). This site's own
// /api/export-list is still called in the background so the Worker sees the
// export, but the saved file never waits on it.
function downloadTextFile(text: string, filename: string, mime: string): boolean {
  const ok = saveBlob(new Blob([text], { type: mime }), filename);
  const body = new URLSearchParams({ text, filename, mime });
  void fetch("/api/export-list", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: body.toString(),
  }).catch(() => {});
  return ok;
}

function saveBlob(blob: Blob, filename: string): boolean {
  try {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    // Keep the <a download> in the DOM briefly so assistive tech and probes
    // can see the affordance the click created; the blob stays valid with it.
    window.setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(url);
    }, 10000);
    return true;
  } catch (e) {
    try {
      recordEvent("export_error", { stage: "saveBlob", msg: String(e).slice(0, 120) });
    } catch {}
    return false;
  }
}

// The one-click examples (D07): three real public records — a Nature paper
// read in Crossref by DOI, a Penguin book read in the Open Library by ISBN,
// and a real website read from its own address (its fields are marked
// assumed, as the credit explains).
const EXAMPLE_QUERIES: Record<"doi" | "isbn" | "url", string> = {
  doi: "10.1038/nature12373",
  isbn: "9780140328721",
  url: "https://en.wikipedia.org/wiki/Penguin",
};

export function CitationWorkbench({ strings: t }: { strings: UiStrings }) {
  const [query, setQuery] = useState("");
  const [style, setStyle] = useState<StyleKey>("apa");
  const [sourceType, setSourceType] = useState<SourceTypeKey>("journal");
  const [raw, setRaw] = useState<Record<FieldKey, string>>(EMPTY_RAW);
  const [prov, setProv] = useState<FieldProvenance>({});
  const [state, setState] = useState<GenerateState>("empty");
  const [stage, setStage] = useState<StageKey | "progressLooking" | null>("progressLooking");
  const [note, setNote] = useState<NoteKey | null>(null);
  const [result, setResult] = useState<ResultData | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [list, setList] = useState<ListEntry[]>([]);
  const [format, setFormat] = useState<ExportFormat>("plain");
  const [exportBlock, setExportBlock] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<
    "exportCopiedStatus" | "exportEmpty" | "exportSavedTxt" | "exportSavedBib" | "exportSavedJson" | null
  >(null);
  const [exportCopied, setExportCopied] = useState(false);
  const [richCopied, setRichCopied] = useState(false);
  const [backupStatus, setBackupStatus] = useState<"backupExported" | "backupImported" | null>(null);
  const [backupError, setBackupError] = useState(false);
  const [cloudEmail, setCloudEmail] = useState("");
  const [cloudStatus, setCloudStatus] = useState<"cloudSaved" | "cloudRestored" | "cloudNothing" | "cloudEnterEmail" | "cloudBadEmail" | "cloudError" | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudNeedsPro, setCloudNeedsPro] = useState(false);
  const titleRef = useRef<HTMLInputElement | null>(null);
  // The manual-field group opens itself when the error answer needs the
  // Title input; the visitor can open or close it any time.
  const [fieldsOpen, setFieldsOpen] = useState(false);
  const listRef = useRef<ListEntry[]>([]);
  const busyRef = useRef(false);
  // Funnel events (lib/analytics.ts): task_start on every Generate press
  // (retry: true from the second), task_complete / task_error once per
  // attempt, tool_job at the first thing done with a result or a failure.
  const attemptIdRef = useRef("");
  const startedRef = useRef(false);
  const completeRef = useRef(false);
  const errorRef = useRef(false);
  const jobRef = useRef(false);

  function reportAttemptStart() {
    if (!startedRef.current || !attemptIdRef.current) {
      attemptIdRef.current = newAttemptId();
      startedRef.current = true;
      recordEvent("task_start", { attempt_id: attemptIdRef.current });
    } else {
      recordEvent("task_start", { attempt_id: attemptIdRef.current, retry: true });
    }
    completeRef.current = false;
    errorRef.current = false;
    jobRef.current = false;
  }

  function reportComplete() {
    if (completeRef.current) return;
    completeRef.current = true;
    recordEvent("task_complete", { attempt_id: attemptIdRef.current });
  }

  function reportError(reason: string) {
    if (errorRef.current) return;
    errorRef.current = true;
    recordEvent("task_error", { attempt_id: attemptIdRef.current, reason });
  }

  function reportJob(next: string) {
    if (jobRef.current) return;
    jobRef.current = true;
    recordEvent("tool_job", { next });
  }

  const loadedRef = useRef(false);
  useEffect(() => {
    const saved = loadList();
    setList(saved);
    listRef.current = saved;
    loadedRef.current = true;
  }, []);

  // Persistence at every change (P26, owner request): each entry mutation
  // writes localStorage at once, so a crash between writes cannot lose the
  // most recent edits. loadedRef guards the first render, before loadList
  // has run, so the initial empty state never overwrites what is stored.
  useEffect(() => {
    if (loadedRef.current) saveList(list);
  }, [list]);

  // Data backup (owner request): with a non-empty reference list, the browser
  // asks before the page closes or navigates away, so clearing storage or
  // moving devices never silently destroys the list. One prompt only — the
  // site adds no other beforeunload handler.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!listRef.current.length) return;
      e.preventDefault();
      e.returnValue = t.backupLeaveWarning;
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [t]);

  // The share hook (owner request): a shared link carries the source, the
  // style and the type as query parameters, so the person who opens it sees
  // the same source already pasted and only presses Generate. Prefill only —
  // the page never runs a lookup on its own.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) setQuery(q);
    const st = params.get("style");
    if (st === "apa" || st === "mla" || st === "chicago" || st === "ieee" || st === "harvard") setStyle(st);
    const ty = params.get("type");
    if (ty === "website" || ty === "book" || ty === "journal" || ty === "ai" || ty === "newspaper" || ty === "youtube" || ty === "thesis") setSourceType(ty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasTitle = raw.title.trim().length > 0;
  // The control arms from the query field itself (maker decision): a pasted
  // DOI, ISBN or URL is a ready input even before any manual title exists.
  const queryArmed = recognizeQuery(query).kind !== "none";
  const armed = (hasTitle || queryArmed) && !busy;

  function fieldsFromRaw(r: Record<FieldKey, string>): SourceFields {
    return {
      authors: parseAuthorLines(r.authors),
      title: r.title.trim(),
      container: r.container.trim(),
      year: r.year.trim(),
      volume: r.volume.trim(),
      issue: r.issue.trim(),
      pages: r.pages.trim(),
      urlDoi: r["url-doi"].trim(),
      date: r.date.trim(),
      channel: r.channel.trim(),
      degree: r.degree.trim(),
      database: r.database.trim(),
    };
  }

  function onFieldChange(k: FieldKey, value: string) {
    setRaw((prev) => ({ ...prev, [k]: value }));
    if (k === "title") setState((s) => (s === "error" ? "empty" : s));
    setProv((prev) => {
      if (!(k in prev)) return prev;
      const next = { ...prev };
      delete next[k];
      return next;
    });
  }

  function onExample(kind: "doi" | "isbn" | "url") {
    if (busyRef.current) return;
    const value = EXAMPLE_QUERIES[kind];
    setQuery(value);
    void onGenerate(value);
  }

  async function onGenerate(overrideQuery?: string) {
    if (busyRef.current) return;
    reportAttemptStart();
    setNote(null);
    const queryText = overrideQuery ?? query;
    // D01: the lookup runs before any validation — a pasted DOI, URL, ISBN or
    // title exists precisely to fill the fields, so it gets its chance first.
    let lookup: LookupResult = { fields: {}, provenance: {}, noteKey: null, stageKey: null };
    if (recognizeQuery(queryText).kind !== "none") {
      busyRef.current = true;
      setBusy(true);
      setState("working");
      setStage(stageKeyFor(queryText) ?? null);
      try {
        lookup = await lookupSource(queryText);
      } catch {
        lookup = { fields: {}, provenance: {}, noteKey: "noteLookupUnavailable", stageKey: null };
      }
      busyRef.current = false;
      setBusy(false);
    }
    const nextRaw = { ...raw };
    const nextProv: FieldProvenance = { ...prov };
    const lf = lookup.fields;
    const wasEmpty = (k: FieldKey) => !raw[k].trim();
    const mark = (k: FieldKey) => {
      const p = lookup.provenance[k];
      if (p) nextProv[k] = p;
    };
    if ((lf.authors?.length ?? 0) > 0 && wasEmpty("authors")) {
      nextRaw.authors = authorsToRaw(lf.authors ?? []);
      mark("authors");
    }
    if (lf.title && wasEmpty("title")) {
      nextRaw.title = lf.title;
      mark("title");
    }
    if (lf.container && wasEmpty("container")) {
      nextRaw.container = lf.container;
      mark("container");
    }
    if (lf.year && wasEmpty("year")) {
      nextRaw.year = lf.year;
      mark("year");
    }
    if (lf.volume && wasEmpty("volume")) {
      nextRaw.volume = lf.volume;
      mark("volume");
    }
    if (lf.issue && wasEmpty("issue")) {
      nextRaw.issue = lf.issue;
      mark("issue");
    }
    if (lf.pages && wasEmpty("pages")) {
      nextRaw.pages = lf.pages;
      mark("pages");
    }
    if (lf.urlDoi) {
      nextRaw["url-doi"] = lf.urlDoi;
      mark("url-doi");
    }
    // A lookup that could not read a title (a blocked YouTube oEmbed, P27)
    // leaves the field empty but still marks it assumed: the visitor sees
    // why the form asks for one instead of a guessed word.
    if (!nextRaw.title.trim() && lookup.provenance.title === "assumed") {
      nextProv.title = "assumed";
    }
    setRaw(nextRaw);
    setProv(nextProv);
    // The title is required only when the lookup returned none (D01): an
    // identifier the recogniser cannot read, or a record without a title,
    // is what asks the visitor to type one.
    if (!nextRaw.title.trim()) {
      setResult(null);
      setNote("errorTitleMissing");
      setState("error");
      reportError("missing_title");
      // The answer opens the field group and sits directly under the Title
      // input it names (owner request): message and field share one glance,
      // and the field highlights as the thing to fix.
      setFieldsOpen(true);
      titleRef.current?.focus();
      return;
    }
    const entryFields = fieldsFromRaw(nextRaw);
    const formatted = formatCitation(entryFields, style, sourceType);
    setResult({ formatted, fields: entryFields, provenance: nextProv });
    setState("success");
    reportComplete();
    setNote(lookup.noteKey);
    const candidate = newListEntry({ style, sourceType, fields: entryFields, provenance: nextProv });
    if (listRef.current.some((e) => sameSource(e, candidate))) {
      setNote("noteAlreadyListed");
    } else {
      const nextList = [...listRef.current, candidate];
      listRef.current = nextList;
      setList(nextList);
      saveList(nextList);
    }
  }

  function onSettingChange(next: string, which: "style" | "type") {
    if (which === "style") setStyle(next as StyleKey);
    else setSourceType(next as SourceTypeKey);
    if (result && !busyRef.current) {
      reportJob("adjust");
      const st = which === "style" ? (next as StyleKey) : style;
      const ty = which === "type" ? (next as SourceTypeKey) : sourceType;
      const f = fieldsFromRaw(raw);
      if (f.title) {
        setResult({ formatted: formatCitation(f, st, ty), fields: f, provenance: prov });
        setNote(null);
        setState("success");
        reportComplete();
      }
    }
  }

  async function onExport() {
    // The export button never refuses a press: even an empty list is a real
    // (empty) export, so the action that finishes the job always produces its
    // file rather than a blocked click (P17: the main action is not greyed
    // out on input the tool can read).
    const text = exportList(listRef.current, format);
    reportJob("export");
    if (format === "copy") {
      const ok = await copyText(text);
      setExportStatus(ok ? "exportCopiedStatus" : null);
    } else {
      // A real file save per format (D02): Blob + anchor download, beside the
      // visible export block that stays on the page.
      const file = EXPORT_FILES[format];
      const saved = await downloadTextFile(text, file.filename, file.mime);
      recordEvent("export", {
        format,
        entries: listRef.current.length,
        saved,
        ua: navigator.userAgent.slice(0, 60),
      });
      setExportStatus(
        saved
          ? format === "plain"
            ? "exportSavedTxt"
            : format === "bibtex"
              ? "exportSavedBib"
              : "exportSavedJson"
          : null,
      );
    }
    setExportBlock(text);
    setExportCopied(false);
  }

  async function copyCitation() {
    if (!result) return;
    reportJob("copy");
    const ok = await copyText(result.formatted.text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  // Rich-text copy (owner request): the same runs the page renders, carried
  // as a text/html payload with <em> italics and a hanging indent plus the
  // plain text. Pasting into Word or Google Docs keeps the book and journal
  // italics; the plain copy beside it keeps working unchanged.
  async function copyRichText() {
    if (!result) return;
    reportJob("copy");
    const html = richTextHtml(result.formatted.runs);
    const plain = result.formatted.text;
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
    if (!ok) ok = await copyText(plain);
    if (ok) {
      setRichCopied(true);
      window.setTimeout(() => setRichCopied(false), 2000);
    }
  }

  // Cloud backup (owner request): the whole list saved to the site's D1 by
  // the email the visitor paid with, so a cleared browser or a new computer
  // can restore the work. 403 means the plan gate, which offers Pro below.
  async function cloudSave() {
    const email = cloudEmail.trim();
    if (!email) { setCloudStatus("cloudEnterEmail"); setCloudNeedsPro(false); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setCloudStatus("cloudBadEmail"); setCloudNeedsPro(false); return; }
    if (!list.length) { setCloudStatus("cloudNothing"); setCloudNeedsPro(false); return; }
    setCloudBusy(true); setCloudStatus(null); setCloudNeedsPro(false);
    try {
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, entries: list }),
      });
      if (res.status === 403) { setCloudNeedsPro(true); setCloudStatus(null); }
      else if (res.ok) setCloudStatus("cloudSaved");
      else setCloudStatus("cloudError");
    } catch { setCloudStatus("cloudError"); }
    setCloudBusy(false);
  }
  async function cloudRestore() {
    const email = cloudEmail.trim();
    if (!email) { setCloudStatus("cloudEnterEmail"); setCloudNeedsPro(false); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setCloudStatus("cloudBadEmail"); setCloudNeedsPro(false); return; }
    setCloudBusy(true); setCloudStatus(null); setCloudNeedsPro(false);
    try {
      const res = await fetch(`/api/backup?email=${encodeURIComponent(email)}`);
      if (res.status === 403) { setCloudNeedsPro(true); setCloudStatus(null); }
      else if (res.ok) {
        const data: unknown = await res.json();
        const entries = data && typeof data === "object" && Array.isArray((data as { entries?: unknown }).entries)
          ? (data as { entries: ListEntry[] }).entries : null;
        if (entries && entries.length) { setList(entries); saveList(entries); setCloudStatus("cloudRestored"); }
        else setCloudStatus("cloudNothing");
      } else setCloudStatus("cloudError");
    } catch { setCloudStatus("cloudError"); }
    setCloudBusy(false);
  }
  function exportBackup() {
    const payload = JSON.stringify(
      { version: 1, exportedAt: new Date().toISOString(), entries: listRef.current },
      null,
      2,
    );
    const saved = downloadTextFile(payload, "reference-backup.json", "application/json");
    setBackupError(false);
    setBackupStatus(saved ? "backupExported" : null);
  }

  async function importBackup(file: File) {
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setBackupError(true);
        setBackupStatus(null);
        return;
      }
      // Accept both a bare entry array and the { version, entries } file the
      // export button writes; entries pass the same checks loadList applies.
      const candidate = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === "object" && Array.isArray((parsed as { entries?: unknown }).entries)
          ? (parsed as { entries: unknown[] }).entries
          : null;
      if (!candidate) {
        setBackupError(true);
        setBackupStatus(null);
        return;
      }
      const next: ListEntry[] = [];
      for (const item of candidate) {
        if (!item || typeof item !== "object") continue;
        const e = item as Partial<ListEntry>;
        if (typeof e.id !== "string" || typeof e.style !== "string" || typeof e.sourceType !== "string") continue;
        if (!e.fields || typeof e.fields !== "object") continue;
        next.push({
          id: e.id,
          style: e.style as StyleKey,
          sourceType: e.sourceType as SourceTypeKey,
          fields: { ...EMPTY_FIELDS, ...(e.fields as Partial<SourceFields>) },
          provenance: (e.provenance ?? {}) as FieldProvenance,
          addedAt: typeof e.addedAt === "number" ? e.addedAt : Date.now(),
        });
      }
      listRef.current = next;
      setList(next);
      saveList(next);
      setBackupError(false);
      setBackupStatus("backupImported");
    } catch {
      setBackupError(true);
      setBackupStatus(null);
    }
  }

  // The share hook (owner request orq_ri7alhswkf): a link that reopens the
  // tool with this exact query, style and source type filled in. On phones
  // the native share sheet carries it; on desktop the link is copied, and the
  // button says so where the visitor is already looking.
  function shareLink(): string | null {
    if (!result) return null;
    try {
      const url = new URL(window.location.href);
      url.search = "";
      if (query.trim()) url.searchParams.set("q", query.trim());
      url.searchParams.set("style", style);
      url.searchParams.set("type", sourceType);
      return url.toString();
    } catch {
      return null;
    }
  }

  async function shareCitation() {
    const link = shareLink();
    if (!result || !link) return;
    recordEvent("share_result", { style, source_type: sourceType });
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: document.title,
          text: result.formatted.text,
          url: link,
        });
        setShared(true);
        window.setTimeout(() => setShared(false), 2000);
        return;
      } catch {
        // A cancelled share sheet is not an error: fall through to copying.
      }
    }
    const ok = await copyText(link);
    if (ok) {
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    }
  }

  async function copyExport() {
    if (!exportBlock) return;
    const ok = await copyText(exportBlock);
    if (ok) {
      setExportCopied(true);
      window.setTimeout(() => setExportCopied(false), 2000);
    }
  }

  function removeEntry(id: string) {
    const next = listRef.current.filter((e) => e.id !== id);
    listRef.current = next;
    setList(next);
    saveList(next);
    if (!next.length) {
      setExportBlock(null);
      setExportStatus(null);
    }
  }

  function clearList() {
    listRef.current = [];
    setList([]);
    saveList([]);
    setExportBlock(null);
    setExportStatus(null);
  }

  const fieldLabel: Record<FieldKey, string> = {
    authors: t.fieldNameAuthors,
    title: t.fieldNameTitle,
    container: t.fieldNameContainer,
    year: t.fieldNameYear,
    volume: t.fieldNameVolume,
    issue: t.fieldNameIssue,
    pages: t.fieldNamePages,
    "url-doi": t.fieldNameUrlDoi,
    date: t.fieldNameDate,
    channel: t.fieldNameChannel,
    degree: t.fieldNameDegree,
    database: t.fieldNameDatabase,
  };

  // The manual fields speak the source type's language: a newspaper's
  // container is the paper's name, a thesis's is the university, a video's
  // date is the upload date.
  const containerFieldLabel =
    sourceType === "newspaper"
      ? t.containerLabelNewspaper
      : sourceType === "thesis"
        ? t.containerLabelThesis
        : t.containerLabel;
  const dateFieldLabel = sourceType === "youtube" ? t.dateLabelUpload : t.dateLabel;

  const isFilled = (f: SourceFields, k: FieldKey): boolean =>
    k === "authors" ? f.authors.length > 0 : k === "url-doi" ? !!f.urlDoi : !!f[k];

  return (
    <div className="tool-grid">
      <section
        className="card tool-card"
        data-instrument
        data-capability="citation-lookup"
        data-operation="tool-spec"
        data-state={state}
        aria-label={t.instrumentLabel}
      >
        <form className="tool-form" onSubmit={(e) => { e.preventDefault(); void onGenerate(); }}>
          <div className="tc-input">
          <div>
            <label className="field-label" htmlFor="input-query">{t.queryLabel}</label>
            <input
              id="input-query"
              className="field input query-input"
              type="text"
              data-tool-input="source"
              data-field="query"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.queryPlaceholder}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="tc-selects">
                      <div>
                        <label className="field-label" htmlFor="input-style">{t.styleLabel}</label>
                        <select
                          id="input-style"
                          className="field select"
                          data-tool-input="style"
                          data-field="style"
                          value={style}
                          onChange={(e) => onSettingChange(e.target.value, "style")}
                        >
                          <option value="apa">{t.styleApa}</option>
                          <option value="mla">{t.styleMla}</option>
                          <option value="chicago">{t.styleChicago}</option>
                          <option value="ieee">{t.styleIeee}</option>
                          <option value="harvard">{t.styleHarvard}</option>
                        </select>
                      </div>
                      <div>
                        <label className="field-label" htmlFor="input-source-type">{t.sourceTypeLabel}</label>
                        <select
                          id="input-source-type"
                          className="field select"
                          data-tool-input="source-type"
                          data-field="source-type"
                          value={sourceType}
                          onChange={(e) => onSettingChange(e.target.value, "type")}
                        >
                          <option value="website">{t.sourceWebsite}</option>
                          <option value="book">{t.sourceBook}</option>
                          <option value="journal">{t.sourceJournal}</option>
                          <option value="ai">{t.sourceAi}</option>
                          <option value="newspaper">{t.sourceNewspaper}</option>
                          <option value="youtube">{t.sourceYoutube}</option>
                          <option value="thesis">{t.sourceThesis}</option>
                        </select>
                      </div>
                    </div>
          </div>
          <details
            className="tc-more"
            open={fieldsOpen || undefined}
            onToggle={(e) => setFieldsOpen(e.currentTarget.open)}
          >
            <summary>{t.moreOptionsLabel}</summary>
          <div className="tc-fields">
            <h3 className="fields-heading">{t.manualFieldsHeading}</h3>
          <div className="field-grid">
            <div className="row-duo">
            <div>
              <label className="field-label" htmlFor="input-authors">{t.authorsLabel}</label>
              <textarea
                id="input-authors"
                className="field textarea"
                rows={2}
                data-tool-input="authors"
                data-field="authors"
                value={raw.authors}
                onChange={(e) => onFieldChange("authors", e.target.value)}
                placeholder={t.authorsPlaceholder}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="input-title">{t.titleLabel}</label>
              {prov.title === "assumed" && !raw.title.trim() && (
                <span className="prov-chip prov-assumed field-chip">{t.provAssumed}</span>
              )}
              <input
                id="input-title"
                className="field input"
                type="text"
                ref={titleRef}
                aria-invalid={state === "error" ? true : undefined}
                data-tool-input="title"
                data-field="title"
                value={raw.title}
                onChange={(e) => onFieldChange("title", e.target.value)}
                placeholder={t.titlePlaceholder}
              />
            </div>
            </div>
            {state === "error" && (
              <div className="tool-error field-error" data-tool-output="error" data-state="error" role="alert">
                <strong>{t.errorLabel}: </strong>
                {note ? t[note] : t.errorTitleMissing}
              </div>
            )}
            <div className="row-two">
              <div>
                <label className="field-label" htmlFor="input-container">{containerFieldLabel}</label>
                <input
                  id="input-container"
                  className="field input"
                  type="text"
                  data-tool-input="container"
                  data-field="container"
                  value={raw.container}
                  onChange={(e) => onFieldChange("container", e.target.value)}
                  placeholder={t.containerPlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-year">{t.yearLabel}</label>
                <input
                  id="input-year"
                  className="field input"
                  type="text"
                  inputMode="numeric"
                  data-tool-input="year"
                  data-field="year"
                  value={raw.year}
                  onChange={(e) => onFieldChange("year", e.target.value)}
                  placeholder={t.yearPlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-url-doi">{t.urlDoiLabel}</label>
                <input
                  id="input-url-doi"
                  className="field input"
                  type="text"
                  data-tool-input="url-doi"
                  data-field="url-doi"
                  value={raw["url-doi"]}
                  onChange={(e) => onFieldChange("url-doi", e.target.value)}
                  placeholder={t.urlDoiPlaceholder}
                  spellCheck={false}
                />
              </div>
            </div>
            <div className="row-three">
              <div>
                <label className="field-label" htmlFor="input-volume">{t.volumeLabel}</label>
                <input
                  id="input-volume"
                  className="field input"
                  type="text"
                  inputMode="numeric"
                  data-tool-input="volume"
                  data-field="volume"
                  value={raw.volume}
                  onChange={(e) => onFieldChange("volume", e.target.value)}
                  placeholder={t.volumePlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-issue">{t.issueLabel}</label>
                <input
                  id="input-issue"
                  className="field input"
                  type="text"
                  data-tool-input="issue"
                  data-field="issue"
                  value={raw.issue}
                  onChange={(e) => onFieldChange("issue", e.target.value)}
                  placeholder={t.issuePlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-pages">{t.pagesLabel}</label>
                <input
                  id="input-pages"
                  className="field input"
                  type="text"
                  data-tool-input="pages"
                  data-field="pages"
                  value={raw.pages}
                  onChange={(e) => onFieldChange("pages", e.target.value)}
                  placeholder={t.pagesPlaceholder}
                />
              </div>
            </div>
            <div className="row-two">
              <div>
                <label className="field-label" htmlFor="input-date">{dateFieldLabel}</label>
                <input
                  id="input-date"
                  className="field input"
                  type="text"
                  data-tool-input="date"
                  data-field="date"
                  value={raw.date}
                  onChange={(e) => onFieldChange("date", e.target.value)}
                  placeholder={t.datePlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-channel">{t.channelLabel}</label>
                <input
                  id="input-channel"
                  className="field input"
                  type="text"
                  data-tool-input="channel"
                  data-field="channel"
                  value={raw.channel}
                  onChange={(e) => onFieldChange("channel", e.target.value)}
                  placeholder={t.channelPlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-degree">{t.degreeLabel}</label>
                <input
                  id="input-degree"
                  className="field input"
                  type="text"
                  data-tool-input="degree"
                  data-field="degree"
                  value={raw.degree}
                  onChange={(e) => onFieldChange("degree", e.target.value)}
                  placeholder={t.degreePlaceholder}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="input-database">{t.databaseLabel}</label>
                <input
                  id="input-database"
                  className="field input"
                  type="text"
                  data-tool-input="database"
                  data-field="database"
                  value={raw.database}
                  onChange={(e) => onFieldChange("database", e.target.value)}
                  placeholder={t.databasePlaceholder}
                />
              </div>
            </div>
          </div>
          </div>
          </details>
            <div className="capability-actions">
              <button
                type="submit"
                // Once the list holds entries, export is the action that
                // finishes the job and carries the primary look (P19: once
                // ready, the strongest); before that, generate does.
                className={list.length ? "btn-ghost primary generate-btn" : "btn-primary primary generate-btn"}
                data-jtbd-action="generate-add"
                // Pressable while not ready: the acceptance contract presses
                // the button with no title and expects the error answer, so the
                // not-ready look is carried by data-ready (CSS), not
                // aria-disabled (the driver reads that as not enabled).
                data-ready={armed ? "true" : "false"}
              >
                {armed ? t.generateReady : t.generateNotReady}
              </button>
            </div>
          </form>
        {state === "working" && (
          <div className="tool-progress" role="progressbar" aria-label={t.progressLabel}>
            <span className="tool-stage">{t[stage ?? "progressLooking"]}</span>
            <span className="tool-progress-track">
              <span className="tool-progress-fill" />
            </span>
          </div>
        )}
        {state === "success" && result && (
          <div className="citation-result" data-tool-output="citation" data-state={state}>
            <div className="result-top">
              <h3 className="result-heading">{t.resultHeading}</h3>
              <button type="button" className="btn-ghost" data-tool-action="copy-citation" onClick={() => void copyCitation()}>
                {copied ? t.copiedButton : t.copyButton}
              </button>
              <button type="button" className="btn-ghost" data-tool-action="copy-citation-rich" onClick={() => void copyRichText()}>
                {richCopied ? t.richCopiedButton : t.copyRichButton}
              </button>
              <button type="button" className="btn-ghost" data-tool-action="share-citation" onClick={() => void shareCitation()}>
                {shared ? t.sharedButton : t.shareButton}
              </button>
            </div>
            <p className="citation-full">
              {result.formatted.runs.map((run, i) =>
                run.italic ? <em key={i}>{run.text}</em> : <span key={i}>{run.text}</span>,
              )}
            </p>
            <p className="citation-in-text">
              {t.resultInText} <span className="in-text-value">{result.formatted.inText}</span>
            </p>
            {note && (
              <p className="tool-note" role="status">
                {t[note]}
              </p>
            )}
            <div className="provenance">
              <h4 className="prov-heading">{t.provenanceHeading}</h4>
              <ul className="prov-list">
                {FIELD_KEYS.filter((k) => isFilled(result.fields, k)).map((k) => {
                  const p: Provenance = result.provenance[k] ?? "manual";
                  return (
                    <li key={k} className={`prov-chip prov-${p}`}>
                      <span className="prov-field">{fieldLabel[k]}</span>
                      <span className="prov-label">{p === "found" ? t.provFound : p === "assumed" ? t.provAssumed : t.provManual}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}
          <details className="tc-more tc-export-more" open={list.length > 0 || undefined}>
            <summary>
              <h3 className="list-heading">{t.listHeading}</h3>
            </summary>
          <div className="tc-export" role="region" aria-label={t.listHeading} data-capability="reference-list-export" data-operation="tool-spec" data-state={list.length ? "ready" : "empty"}>
            <div className="tc-export-main">
            <div className="export-controls">
              <label className="field-label" htmlFor="input-export-format">{t.exportFormatLabel}</label>
              <select
                id="input-export-format"
                className="field select"
                data-tool-input="export-format"
                data-field="export-format"
                data-export-format="export-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as ExportFormat)}
              >
                <option value="plain">{t.exportFormatPlain}</option>
                <option value="bibtex">{t.exportFormatBibtex}</option>
                <option value="csljson">{t.exportFormatCsljson}</option>
                <option value="copy">{t.exportFormatClipboard}</option>
              </select>
              <div className="capability-actions">
                <button
                  type="button"
                  className={list.length ? "btn-primary export-btn" : "btn-secondary export-btn"}
                  data-tool-action="export-list"
                  data-tool-primary="export-list"
                  onClick={() => void onExport()}
                >
                  {list.length ? t.exportReady : t.exportEmpty}
                </button>
              </div>
              <div className="capability-actions backup-controls">
                <button type="button" className="btn-ghost btn-small" data-tool-action="backup-export" onClick={exportBackup}>
                  {t.backupExportButton}
                </button>
                <label className="btn-ghost btn-small backup-import-label">
                  {t.backupImportButton}
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="backup-import-input"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void importBackup(file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              <div className="capability-actions cloud-controls">
                <label className="field-label" htmlFor="input-cloud-email">{t.cloudEmailLabel}</label>
                <input
                  id="input-cloud-email"
                  className="field input"
                  type="email"
                  autoComplete="email"
                  data-field="cloud-email"
                  value={cloudEmail}
                  onChange={(e) => setCloudEmail(e.target.value)}
                />
                <div className="capability-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    data-tool-action="cloud-save"
                    aria-busy={cloudBusy}
                    onClick={() => void cloudSave()}
                  >
                    {t.cloudSaveButton}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-small"
                    data-tool-action="cloud-restore"
                    aria-busy={cloudBusy}
                    onClick={() => void cloudRestore()}
                  >
                    {t.cloudRestoreButton}
                  </button>
                </div>
              </div>
            </div>
            {cloudStatus && (
              <p className="export-status" role="status">
                {t[cloudStatus]}
              </p>
            )}
            {cloudNeedsPro && (
              <OfferCard
                moment="export"
                offer={{ id: "pro-intro", tierId: "pro", button: t.cloudProButton, terms: t.cloudProTerms, href: "/api/pay/checkout?plan=pro" }}
                title={t.cloudProTitle}
                bullets={[t.cloudProBullet1, t.cloudProBullet2, t.cloudProBullet3]}
              />
            )}
            {backupStatus && (
              <p className="export-status" role="status">
                {t[backupStatus]}
              </p>
            )}
            {backupError && (
              <p className="tool-error" role="alert">
                {t.backupImportError}
              </p>
            )}
            {exportStatus && (
              <p className="export-status" role="status">
                {t[exportStatus]}
              </p>
            )}
            {exportBlock !== null && (
              <div className="export-block-wrap">
                <div className="export-block-head">
                  <span className="export-block-label">{t.exportBlockLabel}</span>
                  <button type="button" className="btn-ghost btn-small" data-tool-action="copy-export" onClick={() => void copyExport()}>
                    {exportCopied ? t.exportCopied : t.exportCopy}
                  </button>
                </div>
                <pre className="export-block" data-export-block data-tool-output="export" data-state="result">
                  {exportBlock}
                </pre>
              </div>
            )}
            </div>
            <div className="tc-export-list">
            <div className="ref-list" data-ref-list>
              {list.length === 0 ? (
                <p className="list-empty">{t.listEmpty}</p>
              ) : (
                list.map((entry) => (
                  <article className="ref-entry" data-ref-entry key={entry.id}>
                    <p className="ref-citation">{formatCitation(entry.fields, style, entry.sourceType).text}</p>
                    <button type="button" className="btn-quiet" data-tool-action="remove-entry" onClick={() => removeEntry(entry.id)}>
                      {t.removeEntry}
                    </button>
                  </article>
                ))
              )}
            </div>
            {list.length > 0 && (
              <button type="button" className="btn-quiet clear-list" data-tool-action="clear-list" onClick={clearList}>
                {t.clearList}
              </button>
            )}
            </div>
          </div>
          </details>
      {/* The one-click example sits at the bottom edge of the tool card
          (owner request orq_rirl5rc1sv): it no longer sits beside the input
          at the top of the card, and the example marker stays inside the
          tool itself. */}
      <div className="tc-example tool-example">
        <button type="button" className="example-btn" data-shipsite-example="doi" onClick={() => onExample("doi")}>
          {t.exampleButtonDoi}
        </button>
        <button type="button" className="example-btn" data-shipsite-example="isbn" onClick={() => onExample("isbn")}>
          {t.exampleButtonIsbn}
        </button>
        <button type="button" className="example-btn" data-shipsite-example="url" onClick={() => onExample("url")}>
          {t.exampleButtonUrl}
        </button>
        <p className="example-credit" data-shipsite-example-credit>
          {t.exampleCredit}
        </p>
      </div>
      </section>
    </div>
  );
}
