import type { ReactNode } from "react";

// Shared copy-rendering helpers: paragraph bodies with inline links, the FAQ
// list and the data tables the approved copy carries. Every page renders its
// approved copy through these so links and tables are real, never lost.
// Inline markup is tokenised into React elements — no raw HTML injection.

const COPY_LINK_RE = /\[([^\]]+)\]\(([^)]+)\)/;
const COPY_BOLD_RE = /\*\*([^*]+)\*\*/;
const COPY_EM_RE = /\*([^*]+)\*/;

function inlineNodes(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let rest = text;
  let k = 0;
  while (rest.length > 0) {
    const link = COPY_LINK_RE.exec(rest);
    const bold = COPY_BOLD_RE.exec(rest);
    const em = COPY_EM_RE.exec(rest);
    // Whichever pattern comes first in the string wins.
    let first = -1;
    let kind: "link" | "bold" | "em" | null = null;
    for (const [m, kk] of [
      [link, "link"],
      [bold, "bold"],
      [em, "em"],
    ] as [RegExpExecArray | null, "link" | "bold" | "em"][]) {
      if (m && (first === -1 || m.index < first)) {
        first = m.index;
        kind = kk;
      }
    }
    if (!kind || first === -1) {
      nodes.push(rest);
      break;
    }
    if (first > 0) nodes.push(rest.slice(0, first));
    const m = kind === "link" ? link : kind === "bold" ? bold : em;
    const inner = m![1];
    const key = `${keyBase}-${k++}`;
    if (kind === "link") {
      const href = m![2];
      nodes.push(
        href.startsWith("/")
          ? <a key={key} href={href}>{inlineNodes(inner, key)}</a>
          : <a key={key} href={href} target="_blank" rel="noopener">{inlineNodes(inner, key)}</a>,
      );
    } else if (kind === "bold") {
      nodes.push(<strong key={key}>{inlineNodes(inner, key)}</strong>);
    } else {
      nodes.push(<em key={key}>{inlineNodes(inner, key)}</em>);
    }
    rest = rest.slice(first + m![0].length);
  }
  return nodes;
}

// One shared copy renderer: every page prints approved copy through this so
// [label](href) links and **bold** runs are real elements, never raw brackets.
export function renderCopy(text: string): ReactNode {
  return <>{inlineNodes(text, "copy")}</>;
}

export function paragraphs(body: string): ReactNode[] {
  return body.split(/\n\n+/).map((para, i) => (
    <p key={i}>{inlineNodes(para, `p${i}`)}</p>
  ));
}

export function Figure({ image }: { image?: { src: string; alt: string; credit?: string } }) {
  if (!image) return null;
  return (
    <figure className="section-figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image.src} alt={image.alt} loading="lazy" />
      <figcaption>
        {image.alt}
        {image.credit ? ` — ${image.credit}` : ""}
      </figcaption>
    </figure>
  );
}

type PageTable = {
  caption?: string;
  columns: string[];
  rows: { cells: string[] }[];
  lastCheckedAt?: string;
};

export function DataTable({ table }: { table?: PageTable }) {
  if (!table) return null;
  return (
    <div className="table-wrap">
      <table className="data-table">
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((col) => (
              <th key={col} scope="col">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.cells.map((cell, j) => (
                <td key={j}>{inlineNodes(cell, `c${i}-${j}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.lastCheckedAt ? (
        <p className="table-note">
          Last checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
        </p>
      ) : null}
    </div>
  );
}

export function FaqList({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <dl className="faq">
      {items.map((item) => (
        <div key={item.question} className="faq-item">
          <dt>{item.question}</dt>
          <dd>{inlineNodes(item.answer, "faq")}</dd>
        </div>
      ))}
    </dl>
  );
}
