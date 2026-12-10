import type { NativeRouteProps } from "./registry";
import { Section, Points, Closing, Container } from "../Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { renderCopy, paragraphs, Figure, DataTable, FaqList } from "../site/prose";

// The website-citation guide: the visitor wants the exact reference for a
// website in their style. Its anatomy: what to gather first, then one worked
// example per style (the example itself is the proof, set as a citation
// block), the in-text form, the hanging indent, the worked table, and the
// last action hands them to the generator on the home page.
export default function HowToCiteWebsitePage({ content }: NativeRouteProps) {
  const byId = Object.fromEntries((content.sections ?? []).map((s) => [s.id, s]));
  const order = content.sections ?? [];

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

        {order.map((section) => {
          const isExample = section.id === "apa" || section.id === "mla" || section.id === "chicago";
          if (isExample) {
            return (
              <Section key={section.id} id={section.id} title={section.title}>
                {paragraphs(section.body)}
              </Section>
            );
          }
          if (section.id === "what-you-need" || section.id === "mistakes") {
            return (
              <Section
                key={section.id}
                id={section.id}
                title={section.title}
                lead={section.body}
                aside={<Figure image={section.image} />}
              >
                <Points items={section.items ?? []} />
              </Section>
            );
          }
          if (section.id === "examples") {
            return (
              <Section key={section.id} id={section.id} title={section.title}>
                {paragraphs(section.body)}
                <DataTable table={section.table} />
              </Section>
            );
          }
          if (section.id === "try-it") {
            return (
              <Closing
                key={section.id}
                id={section.id}
                title={section.title}
                line={section.body}
                action={<a className="button button-primary" href="/">Cite a website now</a>}
              />
            );
          }
          return (
            <Section key={section.id} id={section.id} title={section.title}>
              {paragraphs(section.body)}
            </Section>
          );
        })}

        {content.faq?.length ? (
          <Section id="faq" title="Frequently asked questions">
            <FaqList items={content.faq} />
          </Section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
