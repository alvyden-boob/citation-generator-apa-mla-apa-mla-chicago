// The legal pages (privacy, terms, cookies) share one reading layout: a
// narrow measure, the display-level h1, each section's paragraphs. Their
// content is approved copy; nothing here paraphrases it.

import { PageShell, renderCopy } from "./page-parts";
import type { NativeRouteProps } from "./registry";

export default function LegalDoc({ content, config }: NativeRouteProps) {
  return (
    <PageShell config={config}>
      <article className="container legal">
        <h1 className="legal-title">{content.h1}</h1>
        {content.heroText ? <p className="legal-lede">{renderCopy(content.heroText)}</p> : null}
        <div className="legal-body">
          {content.sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`legal-${section.id}`}>
              <h2 id={`legal-${section.id}`}>{section.title}</h2>
              {String(section.body ?? "")
                .split("\n\n")
                .map((paragraph, index) => (
                  <p key={index}>{renderCopy(paragraph)}</p>
                ))}
            </section>
          ))}
        </div>
      </article>
    </PageShell>
  );
}
