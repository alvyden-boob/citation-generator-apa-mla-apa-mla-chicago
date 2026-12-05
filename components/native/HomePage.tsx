import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { MediaImage } from "../site/Media";
import { CitationWorkbench } from "./CitationWorkbench";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The home page: the approved first screen (headline, lede, the two calls to
// action), the citation workbench as the page's subject, then the approved
// sections in content.sections order, the questions, and one closing line
// back to the tool. Body prose renders through the shared copy renderer.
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
          <section className="hero hero-with-media">
            <div className="hero-copy">
              <h1 className="hero-title">{(() => { const h = content.h1; const i = h.indexOf("APA"); return i > 0 ? (<>{h.slice(0, i)}<span className="tint">{h.slice(i)}</span></>) : h; })()}</h1>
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
            </div>
            {/* The big hero photo (owner request): one of the site's own real
                photos, beside the headline, never above the tool. It hides on
                narrow screens so the tool keeps the mobile first screen. */}
            <figure className="hero-media">
              <MediaImage src="/images/hero-study-desk.png" alt={t.heroImageAlt} sizes="(min-width: 881px) 42vw, 92vw" loading="eager" />
            </figure>
          </section>
          <section className="tool-section" id="generator" aria-label={t.instrumentLabel}>
            <CitationWorkbench strings={t} />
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
                    <div className="steps-split">
                      <ol className="steps-grid">
                        {(section.steps ?? []).map((step) => (
                          <li className="step-card" key={step.title}>
                            <h3>{step.title}</h3>
                            <p>{renderCopy(step.body)}</p>
                          </li>
                        ))}
                      </ol>
                      <figure className="section-figure steps-figure">
                        <MediaImage
                          src="/images/how-it-works-cards.png"
                          alt={t.stepsImageAlt}
                          sizes="(min-width: 881px) 40vw, 92vw"
                          loading="lazy"
                        />
                      </figure>
                    </div>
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
                    <figure className="section-figure">
                      <MediaImage
                        src="/images/styles-shelf.png"
                        alt={t.stylesImageAlt}
                        sizes="(min-width: 881px) 46vw, 92vw"
                        loading="lazy"
                      />
                    </figure>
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
                              <span className="why-point-title">{item.title}: </span>
                              <span>{renderCopy(item.body)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <figure className="why-media">
                        <MediaImage
                          src="/images/why-this-reading-room.png"
                          alt={t.whyImageAlt}
                          sizes="(min-width: 881px) 40vw, 92vw"
                          loading="lazy"
                        />
                      </figure>
                    </div>
                  </section>
                );
              case "accuracy":
                return (
                  <section className="accuracy-section" id={section.id} key={section.id}>
                    <div className="accuracy-grid">
                      <div className="accuracy-prose">
                        <h2 className="section-h2">{section.title}</h2>
                        <p>{renderCopy(section.body)}</p>
                        <ul className="why-points accuracy-points">
                          {(section.items ?? []).map((item) => (
                            <li key={item.title}>
                              <span className="why-point-title">{item.title}: </span>
                              <span>{renderCopy(item.body)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {/* The library's newest real photo (CC0, Wikimedia Commons):
                          the card catalog that held citations before databases. */}
                      <figure className="section-figure accuracy-figure">
                        <MediaImage
                          src="/images/source/accuracy-catalog.jpg"
                          alt={t.accuracyImageAlt}
                          sizes="(min-width: 881px) 40vw, 92vw"
                          loading="lazy"
                        />
                      </figure>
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
                    {section.id === "generator" ? (
                      <div className="source-trio">
                        <figure className="trio-figure">
                          <MediaImage src="/images/source-website.svg" width={960} height={640} alt={t.trioWebsiteAlt} />
                          <figcaption className="figure-caption">{t.trioWebsiteCaption}</figcaption>
                        </figure>
                        <figure className="trio-figure">
                          <MediaImage src="/images/source-book.svg" width={960} height={640} alt={t.trioBookAlt} />
                          <figcaption className="figure-caption">{t.trioBookCaption}</figcaption>
                        </figure>
                        <figure className="trio-figure">
                          <MediaImage src="/images/source-journal.svg" width={960} height={640} alt={t.trioJournalAlt} />
                          <figcaption className="figure-caption">{t.trioJournalCaption}</figcaption>
                        </figure>
                      </div>
                    ) : null}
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
            {/* Related reading: the site's website-citation guide. */}
            <p className="guide-related">
              {t.guideRelatedLead}{" "}
              <a href="/how-to-cite/website/">How to Cite a Website in APA, MLA &amp; Chicago</a>
              {t.guideRelatedRest}
            </p>
            <figure className="faq-figure">
              <MediaImage src="/images/hanging-indent.svg" width={960} height={640} alt={t.hangingIndentAlt} loading="lazy" />
              <figcaption className="figure-caption">{t.hangingIndentCaption}</figcaption>
            </figure>
          </section>
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <figure className="closing-band">
            <MediaImage src="/images/banner-citation-desk.svg" width={1440} height={480} alt={t.bannerAlt} loading="lazy" />
          </figure>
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
