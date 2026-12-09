// The three style pages (APA, MLA, Chicago) share one composition: the
// workbench first with the style preselected, then the approved copy —
// templates, in-text rules — and the page closing back at the tool.

import { uiStringsFor } from "@/lib/ui-strings";
import type { CiteStyle } from "./cite-engine";
import CitationWorkbench from "./CitationWorkbench";
import { FaqBlock, PageShell, SectionFlow, renderCopy } from "./page-parts";
import type { NativeRouteProps } from "./registry";

export default function StyleToolPage({ content, config, defaultStyle }: NativeRouteProps & { defaultStyle: CiteStyle }) {
  const strings = uiStringsFor(config.language);
  const generator = content.sections.find((s) => s.id === "generator");
  return (
    <PageShell config={config}>
      <section id={generator?.id} className="hero container tool-hero" aria-labelledby="page-h1">
        <h1 id="page-h1">{content.h1}</h1>
        <p className="hero-lede">{renderCopy(content.heroText)}</p>
        <CitationWorkbench strings={strings} defaultStyle={defaultStyle} />
        {generator?.body ? <p className="hero-note">{renderCopy(generator.body)}</p> : null}
      </section>
      <SectionFlow
        sections={content.sections}
        tool="generator"
        closing="start"
        strings={strings}
      />
      <FaqBlock faq={content.faq ?? []} />
    </PageShell>
  );
}
