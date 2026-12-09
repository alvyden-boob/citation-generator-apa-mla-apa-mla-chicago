// Shared page primitives: the shell (skip link, header, main, footer), the
// generic section renderer (items / steps / tables / images), the FAQ block
// and the closing call back to the tool. Pages compose these; no two pages
// of a different kind share a whole layout.

import Link from "next/link";
import type { ReactNode } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection } from "@/lib/content";

export function renderCopy(value: unknown): ReactNode {
  const text = String(value ?? "");
  const chunks = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return chunks.map((chunk, index) => {
    const bold = /^\*\*([^*]+)\*\*$/.exec(chunk);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(chunk);
    if (!link) return chunk;
    const [, label, href] = link;
    if (href.startsWith("https://")) {
      return <a key={index} href={href} rel="nofollow noopener" target="_blank">{label}</a>;
    }
    return <a key={index} href={href}>{label}</a>;
  });
}

export function PageShell({ config, children }: { config: SiteConfig; children: ReactNode }) {
  const strings = uiStringsFor(config.language);
  return (
    <>
      <a href="#main" className="skip-link">{strings.skipToContent}</a>
      <SiteHeader config={config} />
      <main id="main">{children}</main>
      <SiteFooter config={config} />
    </>
  );
}

export function DataTable({ table, skipRows }: {
  table: NonNullable<PageSection["table"]>;
  skipRows?: (cells: string[]) => boolean;
}) {
  const rows = table.rows.filter((row) => !(skipRows && skipRows(row.cells)));
  return (
    <div className="table-wrap">
      <table className="data-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>{table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>{row.cells.map((cell, i) => <td key={i}>{renderCopy(cell)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SectionBlock({ section, variant }: { section: PageSection; variant?: string }) {
  return (
    <section
      className={`container section${variant ? ` ${variant}` : ""}`}
      id={section.id}
      aria-labelledby={`h-${section.id}`}
    >
      <h2 id={`h-${section.id}`}>{section.title}</h2>
      {section.body ? <p className="section-lead">{renderCopy(section.body)}</p> : null}
      {section.items?.length ? (
        <ul className="points">
          {section.items.map((item) => (
            <li key={item.title}>
              <strong>{item.title}</strong>
              <span>{renderCopy(item.body)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {section.steps?.length ? (
        <ol className="steps">
          {section.steps.map((step) => (
            <li key={step.title}>
              <strong>{step.title}</strong>
              <p>{renderCopy(step.body)}</p>
            </li>
          ))}
        </ol>
      ) : null}
      {section.table ? <DataTable table={section.table} /> : null}
      {section.image ? (
        <figure className="section-figure">
          <img src={section.image.src} alt={section.image.alt} loading="lazy" />
          {section.image.caption ? <figcaption>{section.image.caption}</figcaption> : null}
        </figure>
      ) : null}
    </section>
  );
}

/** Render a page's sections in the approved order. `tool` names the section
 * that carries the live tool (rendered by the page itself); `closing` names
 * the section that ends back at it. */
export function SectionFlow({ sections, tool, closing, strings, variantFor }: {
  sections: PageSection[];
  tool?: string;
  closing?: string;
  strings: UiStrings;
  variantFor?: (id: string) => string | undefined;
}) {
  return (
    <>
      {sections.map((section) => {
        if (section.id === tool) return null;
        if (section.id === closing) {
          return (
            <section className="container closing" key={section.id} id={section.id} aria-labelledby={`h-${section.id}`}>
              <h2 id={`h-${section.id}`}>{section.title}</h2>
              {section.body ? <p className="section-lead">{renderCopy(section.body)}</p> : null}
              <Link href="#generator" className="btn btn-primary">{strings.citeNow}</Link>
            </section>
          );
        }
        return <SectionBlock key={section.id} section={section} variant={variantFor?.(section.id)} />;
      })}
    </>
  );
}

export function FaqBlock({ faq, title }: {
  faq: { question: string; answer: string }[];
  title?: string;
}) {
  if (!faq?.length) return null;
  return (
    <section className="container faq" aria-labelledby="faq-h">
      <h2 id="faq-h">{title ?? "Frequently asked questions"}</h2>
      {faq.map((item) => (
        <details key={item.question} className="faq-item">
          <summary>{item.question}</summary>
          <p>{renderCopy(item.answer)}</p>
        </details>
      ))}
    </section>
  );
}
