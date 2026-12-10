import type { NativeRouteProps } from "./registry";
import { Container } from "../Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { renderCopy, paragraphs } from "../site/prose";
import type { PageContent } from "@/lib/content";

// The legal documents (privacy, terms, cookies): a reading page. Narrow
// reading measure, the document's sections in order, the date it was last
// revised where the content carries one, and the way back to the tool.
export default function LegalDoc({ content }: { content: PageContent }) {
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-hero" data-band>
          <Container>
            <h1 className="hero-title">{content.h1}</h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
          </Container>
        </div>
        <Container>
          <div className="doc-body">
            {(content.sections ?? []).map((section) => (
              <section key={section.id} id={section.id}>
                <h2>{section.title}</h2>
                {paragraphs(section.body)}
              </section>
            ))}
          </div>
          <div className="doc-close">
            <a className="text-link" href="/">Back to the citation generator</a>
          </div>
        </Container>
      </main>
      <SiteFooter />
    </>
  );
}
