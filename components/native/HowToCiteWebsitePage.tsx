// How to cite a website: what to gather, then the worked example for each of
// the three styles, what to do when a field is missing, and back to the tool.

import Link from "next/link";
import { uiStringsFor } from "@/lib/ui-strings";
import { FaqBlock, PageShell, SectionBlock, renderCopy } from "./page-parts";
import type { NativeRouteProps } from "./registry";

const EXAMPLE_IDS = ["apa-example", "mla-example", "chicago-example"];

export default function HowToCiteWebsitePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  return (
    <PageShell config={config}>
      <section className="container guide-head" aria-labelledby="page-h1">
        <h1 id="page-h1">{content.h1}</h1>
        <p className="legal-lede">{renderCopy(content.heroText)}</p>
      </section>
      {content.sections.map((section) => (
        <SectionBlock
          key={section.id}
          section={section}
          variant={EXAMPLE_IDS.includes(section.id) ? "example-block" : undefined}
        />
      ))}
      <section className="container closing" aria-label={strings.citeNow}>
        <Link href="/#generator" className="btn btn-primary">{strings.citeNow}</Link>
      </section>
      <FaqBlock faq={content.faq ?? []} />
    </PageShell>
  );
}
