import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import { CitationWorkbench } from "./CitationWorkbench";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey } from "../../lib/citation/types";

// One renderer for the long-tail pages of batch 2: the two style-specific
// generator pages (/ieee-citation-generator/, /harvard-citation-generator/)
// and the four source-type guides under /how-to-cite/. It follows the
// website guide's reading-page family: hero with the tinted headline, the
// sections in copy order (item sections as style cards, the "examples"
// section as cite cards straight from the copy), the questions, and one
// closing line back to the tool. When `workbenchStyle` is set the page
// embeds the citation workbench directly under the hero, pre-set to that
// style, exactly as the home page embeds it.
// Every word comes from the page's own content/<name>.json.

type GuideSection = PageContent["sections"][number];

function itemSection(section: GuideSection) {
  return (
    <section className="guide-section" id={section.id} key={section.id}>
      <h2 className="section-h2">{section.title}</h2>
      {section.body ? (
        <p className="section-body">{renderCopy(section.body)}</p>
      ) : null}
      {section.items?.length ? (
        <div className="style-cards guide-cards">
          {section.items.map((item) => (
            <div className="style-card" key={item.title}>
              <h3>{item.title}</h3>
              {item.body.split("\n\n").map((para, pi) => (
                <p key={pi}>{renderCopy(para)}</p>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export default function LongTailGuide({
  content,
  route,
  config,
  workbenchStyle,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
  workbenchStyle?: StyleKey;
}) {
  const t = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const h = content.h1;
  // Tint the keyword tail of the headline, as the website guide tints "APA...".
  const tintAt = h.toLowerCase().indexOf("generator");
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          <section className="hero guide-hero">
            <h1 className="hero-title">
              {tintAt > 0 ? (
                <>
                  {h.slice(0, tintAt)}
                  <span className="tint">{h.slice(tintAt)}</span>
                </>
              ) : (
                h
              )}
            </h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
            {primaryCta ? (
              <div className="hero-ctas">
                <a className="btn-primary" href={primaryCta.href || "#generator"}>
                  {primaryCta.label}
                </a>
              </div>
            ) : null}
          </section>

          {workbenchStyle ? (
            <section className="tool-section" id="generator">
              <CitationWorkbench strings={t} initialStyle={workbenchStyle} />
            </section>
          ) : null}

          {content.sections.map((section) => {
            if (section.id === "related") {
              return (
                <p className="guide-related" key={section.id}>
                  {renderCopy(section.body)}
                </p>
              );
            }
            if (section.id === "examples") {
              return (
                <section className="guide-section" id={section.id} key={section.id}>
                  <h2 className="section-h2">{section.title}</h2>
                  {section.body ? (
                    <p className="section-body">{renderCopy(section.body)}</p>
                  ) : null}
                  <div className="style-cards guide-cards">
                    {(section.items ?? []).map((item) => (
                      <figure className="style-card cite-card" key={item.title}>
                        <figcaption className="cite-style">{item.title}</figcaption>
                        <blockquote className="cite-entry">
                          {item.body.split("\n\n").map((para, i) => (
                            <p key={i}>{para}</p>
                          ))}
                        </blockquote>
                      </figure>
                    ))}
                  </div>
                </section>
              );
            }
            return itemSection(section);
          })}

          <section className="guide-section faq-section" id="faq" aria-label={t.faqHeading}>
            <h2 className="section-h2">{t.faqHeading}</h2>
            <div className="faq-list">
              {(content.faq ?? []).map((item) => (
                <div className="faq-item" key={item.question}>
                  <h3>{item.question}</h3>
                  <p>{renderCopy(item.answer)}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <div className="shell closing-row">
            <p className="closing-line">{t.closingLine}</p>
            <a className="btn-primary" href="/#generator">
              {t.closingCta}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
