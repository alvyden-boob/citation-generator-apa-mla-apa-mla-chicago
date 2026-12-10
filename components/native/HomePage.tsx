import { Section, Points, Closing, Container } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { CitationWorkbench } from "@/components/native/CitationWorkbench";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderCopy } from "@/components/site/prose";
import type { NativeRouteProps } from "@/components/native/registry";
import type { ReactNode } from "react";

// Section bodies render through the site's prose renderer (inline links as JSX).
import { paragraphs } from "@/components/site/prose";

export default function HomePage({ content }: NativeRouteProps) {
  const strings = uiStringsFor("en");
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        {/* First screen: headline, one sentence, the tool. */}
        <div className="hero">
          <Container>
            <h1>{content.h1}</h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
            <p className="prov-line">
              Every field is labelled <span className="prov-chip prov-found">Found</span>{" "}
              (checked in a real database), <span className="prov-chip prov-assumed">Assumed</span>{" "}
              (the tool's guess — check it) or <span className="prov-chip prov-manual">Typed</span>{" "}
              (you entered it).
            </p>
          </Container>
        </div>
        <Container className="tool-anchor">
          <div id="tool" data-tool-section>
            <CitationWorkbench strings={strings} />
          </div>
        </Container>

        {content.sections.map((section) => {
          if (section.id === "generator") {
            return (
              <Section
                key={section.id}
                id={section.id}
                title={section.title}
                lead={section.body}
                aside={
                  section.image ? (
                    <figure className="section-figure">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={section.image.src} alt={section.image.alt} loading="lazy" />
                      <figcaption>
                        {section.image.alt} — {section.image.credit}
                      </figcaption>
                    </figure>
                  ) : undefined
                }
              >
                <Points items={section.items ?? []} />
              </Section>
            );
          }
          if (section.id === "how-it-works") {
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                <Points items={section.steps ?? []} ordered />
              </Section>
            );
          }
          if (section.id === "styles") {
            const table = section.table;
            return (
              <Section key={section.id} id={section.id} title={section.title}>
                {paragraphs(section.body)}
                {table ? (
                  <div className="table-wrap">
                    <table className="data-table">
                      <caption>{table.caption}</caption>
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
                              <td key={j}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="table-note">
                      Last checked <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
                    </p>
                  </div>
                ) : null}
              </Section>
            );
          }
          if (section.id === "start-citing") {
            return (
              <Closing key={section.id} id={section.id} title={section.title} line={section.body}
                action={<a className="button button-primary" href="#tool">Cite a source now</a>} />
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
            <dl className="faq">
              {content.faq.map((item) => (
                <div key={item.question} className="faq-item">
                  <dt>{item.question}</dt>
                  <dd>{renderCopy(item.answer)}</dd>
                </div>
              ))}
            </dl>
          </Section>
        ) : null}
      </main>
      <SiteFooter />
    </>
  );
}
