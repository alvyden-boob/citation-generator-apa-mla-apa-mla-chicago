import type { NativeRouteProps } from "./registry";
import { Section, Points, Closing, Container } from "../Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { renderCopy, paragraphs, Figure, DataTable, FaqList } from "../site/prose";

// The "how to cite" hub: the visitor came to find the rule for one source
// type. Its anatomy: a short intro, the source-type list with its worked
// examples table, then the directory of per-type guides, then the questions
// that remain — and the last action hands the reader to the generator.
export default function HowToCitePage({ content }: NativeRouteProps) {
  const byId = Object.fromEntries((content.sections ?? []).map((s) => [s.id, s]));
  const intro = byId["intro"];
  const list = byId["source-type-list"];
  const directory = byId["how-to-cite-directory"];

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

        {intro ? (
          <Section id={intro.id} title={intro.title} lead={intro.body} aside={<Figure image={intro.image} />}>
            <Points items={intro.items ?? []} />
          </Section>
        ) : null}

        {list ? (
          <Section id={list.id} title={list.title} band>
            {paragraphs(list.body)}
            <Points items={list.items ?? []} />
            <DataTable table={list.table} />
          </Section>
        ) : null}

        {directory ? (
          <Section id={directory.id} title={directory.title}>
            {paragraphs(directory.body)}
            <DataTable table={directory.table} />
          </Section>
        ) : null}

        {content.faq?.length ? (
          <Section id="faq" title="Frequently asked questions">
            <FaqList items={content.faq} />
          </Section>
        ) : null}

        <Closing
          id="generate"
          title="Skip the typing"
          line="Paste a DOI, ISBN or URL into the citation generator and the reference comes out in APA, MLA, Chicago, IEEE or Harvard."
          action={<a className="button button-primary" href="/">Open the citation generator</a>}
        />
      </main>
      <SiteFooter />
    </>
  );
}
