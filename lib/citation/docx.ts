// The Word (.docx) export, built entirely in the browser: a minimal OOXML
// document assembled with fflate (already a dependency). One paragraph per
// reference, Word's default hanging indent (0.5" = 720 twips, matching the
// rich-text copy) and the italics every citation style prints carried as
// real italic runs. Downloads as references.docx and opens in Word, Google
// Docs and Pages. Pure function: no DOM, safe to unit-test offline.

import { strToU8, zipSync } from "fflate";
import { formatCitation } from "./format";
import type { ListEntry, Run, StyleKey } from "./types";

export const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** 0.5 inch in twentieths of a point — the hanging indent Word itself uses. */
const HANGING_TWIPS = 720;

function xmlEscape(text: string): string {
  return text.replace(/[&<>"']/g, (ch) =>
    ch === "&"
      ? "&amp;"
      : ch === "<"
        ? "&lt;"
        : ch === ">"
          ? "&gt;"
          : ch === '"'
            ? "&quot;"
            : "&apos;",
  );
}

function runsXml(runs: readonly Run[]): string {
  return runs
    .filter((run) => run.text.length > 0)
    .map((run) => {
      const rPr = run.italic ? "<w:rPr><w:i/><w:iCs/></w:rPr>" : "";
      return `<w:r>${rPr}<w:t xml:space="preserve">${xmlEscape(run.text)}</w:t></w:r>`;
    })
    .join("");
}

function paragraphXml(runs: readonly Run[]): string {
  if (!runs.some((run) => run.text.trim().length > 0)) return "";
  return (
    "<w:p><w:pPr>" +
    '<w:spacing w:after="160"/>' +
    `<w:ind w:left="${HANGING_TWIPS}" w:hanging="${HANGING_TWIPS}"/>` +
    "</w:pPr>" +
    runsXml(runs) +
    "</w:p>"
  );
}

export function buildDocx(entries: readonly ListEntry[], style: StyleKey): ArrayBuffer {
  const body = entries
    .map((entry) => paragraphXml(formatCitation(entry.fields, style, entry.sourceType).runs))
    .filter(Boolean)
    .join("");
  const document =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    "<w:body>" +
    (body || "<w:p/>") +
    `<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>` +
    `<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>` +
    "</w:body></w:document>";
  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
    `</Types>`;
  const rels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
    `</Relationships>`;
  // A plain ArrayBuffer (not the fflate view) so Blob([bytes]) type-checks
  // whatever lib.dom's ArrayBufferLike generics say about zipSync's return.
  const zipped = zipSync(
    {
      "[Content_Types].xml": strToU8(contentTypes),
      "_rels/.rels": strToU8(rels),
      "word/document.xml": strToU8(document),
    },
    { level: 0 },
  );
  const out = new ArrayBuffer(zipped.byteLength);
  new Uint8Array(out).set(zipped);
  return out;
}
