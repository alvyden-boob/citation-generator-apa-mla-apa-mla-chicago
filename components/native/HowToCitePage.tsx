// The how-to-cite hub: what each source type needs, then the directory of
// source formats the tool recognises, then the FAQ. A guide: it links to the
// tool rather than carrying it again.

import Link from "next/link";
import { uiStringsFor } from "@/lib/ui-strings";
import { DataTable, FaqBlock, PageShell, SectionBlock, renderCopy } from "./page-parts";
import type { NativeRouteProps } from "./registry";

// The directory table was scraped from a repository listing; rows whose name
// is a file path are machine artifacts, not source formats.
function isArtifact(cells: string[]): boolean {
  const name = (cells[0] ?? "").trim();
  return name.includes("/") || name.startsWith(".") || /\.(md|ya?ml|mjs|json|txt|tsx|ts)$/i.test(name);
}

export default function HowToCitePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const directory = content.sections.find((s) => s.id === "how-to-cite-directory");
  return (
    <PageShell config={config}>
      <section className="container guide-head" aria-labelledby="page-h1">
        <h1 id="page-h1">{content.h1}</h1>
        <p className="legal-lede">{renderCopy(content.heroText)}</p>
      </section>
      {content.sections.map((section) => {
        if (section.id === "how-to-cite-directory") return null;
        return <SectionBlock key={section.id} section={section} />;
      })}
      {directory?.table ? (
        <section className="container section" id={directory.id} aria-labelledby={`h-${directory.id}`}>
          <h2 id={`h-${directory.id}`}>{directory.title}</h2>
          {directory.body ? <p className="section-lead">{renderCopy(directory.body)}</p> : null}
          <DataTable
            table={{ ...directory.table, columns: ["Source type", "Category"] }}
            skipRows={isArtifact}
          />
        </section>
      ) : null}
      <section className="container closing" aria-label={strings.citeNow}>
        <Link href="/#generator" className="btn btn-primary">{strings.citeNow}</Link>
      </section>
      <FaqBlock faq={content.faq ?? []} />
    </PageShell>
  );
}
