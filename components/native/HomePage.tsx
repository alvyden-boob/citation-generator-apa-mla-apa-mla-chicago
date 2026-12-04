import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The home page: the headline, then the citation workbench as the page's
// subject (the first screen is the tool), then the approved lede and the two
// calls to action, the approved sections in content.sections order, the
// questions, and one closing line back to the tool. Body prose renders
// through the shared copy renderer.
export default function HomePage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary);
  const secondaryCta = content.ctas?.find((cta) => !cta.primary);

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          <section className="hero">
            <h1 className="hero-title">{(() => { const h = content.h1; const i = h.indexOf("APA"); return i > 0 ? (<>{h.slice(0, i)}<span className="tint">{h.slice(i)}</span></>) : h; })()}</h1>
          </section>
          <section className="tool-section" id="generator" aria-label={t.instrumentLabel}>
            <CitationWorkbench strings={t} />
          </section>
          {/* The approved lede and calls to action read below the tool: the
              first screen is the headline and the working generator alone,
              with no paragraph competing for the visitor's first look. */}
          <section className="hero-lede-section">
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
            <div className="hero-ctas">
              {primaryCta ? (
                <a className="btn-primary" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              ) : null}
              {secondaryCta ? (
                <a className="btn-quiet" href={secondaryCta.href}>
                  {secondaryCta.label}
                </a>
              ) : null}
            </div>
          </section>
          {content.sections.map((section) => {
            switch (section.id) {
              case "how-it-works":
                return (
                  <section className="steps-section" id={section.id} key={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    {section.body ? (
                      <p className="section-body">{renderCopy(section.body)}</p>
                    ) : null}
                    <ol className="steps-grid">
                      {(section.steps ?? []).map((step) => (
                        <li className="step-card" key={step.title}>
                          <h3>{step.title}</h3>
                          <p>{renderCopy(step.body)}</p>
                        </li>
                      ))}
                    </ol>
                  </section>
                );
              case "styles":
                return (
                  <section className="styles-section" id={section.id} key={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    <p className="section-body">{renderCopy(section.body)}</p>
                    <div className="style-cards">
                      {(section.items ?? []).map((item) => (
                        <div className="style-card" key={item.title}>
                          <h3>{item.title}</h3>
                          <p>{renderCopy(item.body)}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              case "why-this-one":
                return (
                  <section className="why-section" id={section.id} key={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    <div className="why-grid">
                      <div className="why-prose">
                        {section.body ? <p>{renderCopy(section.body)}</p> : null}
                        <ul className="why-points">
                          {(section.items ?? []).map((item) => (
                            <li key={item.title}>
                              <span className="why-point-title">{item.title}</span>
                              <span>{renderCopy(item.body)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <figure className="why-media">
                        <img
                          src="/images/derived/why-this-reading-room.w960.webp"
                          alt={t.whyImageAlt}
                          loading="lazy"
                        />
                      </figure>
                    </div>
                  </section>
                );
              case "accuracy":
                return (
                  <section className="accuracy-section" id={section.id} key={section.id}>
                    <div className="accuracy-prose">
                      <h2 className="section-h2">{section.title}</h2>
                      <p>{renderCopy(section.body)}</p>
                      {/* The tool's own provenance panel, turned into the check
                          a visitor runs before handing the list in: a real
                          table, the anchor this stretch of prose needs. */}
                      <table className="check-table">
                        <caption className="check-table-lead">{t.checkTableLead}</caption>
                        <thead>
                          <tr>
                            <th scope="col">{t.checkTableHeadCheck}</th>
                            <th scope="col">{t.checkTableHeadWhy}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {([1, 2, 3, 4] as const).map((n) => (
                            <tr key={n}>
                              <th scope="row">{t[`checkRow${n}Label`]}</th>
                              <td>{t[`checkRow${n}Why`]}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              default:
                return (
                  /* The tool section already owns the `generator` anchor; this copy
                     block sits right below it, so it must not take a second id. */
                  <section
                    className="section generator-section"
                    id={section.id === "generator" ? undefined : section.id}
                    key={section.id}
                  >
                    <h2 className="section-h2">{section.title}</h2>
                    <p className="section-body">{renderCopy(section.body)}</p>
                  </section>
                );
            }
          })}
          <section className="faq-section" id="faq" aria-label={t.faqHeading}>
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
            {/* The page's last action: the tool's own verb, pointing at the tool. */}
            <a className="btn-primary" href="#generator">
              {t.closingCta}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
