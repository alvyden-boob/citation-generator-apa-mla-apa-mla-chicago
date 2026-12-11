import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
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
          <section className="hero">
            <div className="hero-grid">
              <div className="hero-main">
                <h1 className="hero-title">{(() => { const h = content.h1; const i = h.indexOf("APA"); return i > 0 ? (<>{h.slice(0, i)}<span className="tint">{h.slice(i)}</span></>) : h; })()}</h1>
                {/* Owner request orq_rltrtfc1ps: the hero states the site's
                    source-transparency promise in one line and three small
                    provenance badges (Found / Assumed / Typed). */}
                <div className="hero-transparency">
                  <p className="hero-transparency-line">{t.heroTransparencyLine}</p>
                  <div className="hero-prov-badges">
                    <span className="prov-chip prov-found"><span className="prov-label">{t.heroProvBadgeFound}</span><span className="prov-note">{t.heroProvFoundNote}</span></span>
                    <span className="prov-chip prov-assumed"><span className="prov-label">{t.heroProvBadgeAssumed}</span><span className="prov-note">{t.heroProvAssumedNote}</span></span>
                    <span className="prov-chip prov-manual"><span className="prov-label">{t.heroProvBadgeTyped}</span><span className="prov-note">{t.heroProvTypedNote}</span></span>
                  </div>
                </div>
              </div>
              <figure className="hero-photo">
                <img src="/images/derived/hero-desk-photo.w960.webp" alt={t.heroPhotoAlt} />
              </figure>
            </div>
          </section>
          <section className="tool-section" id="generator" aria-label={t.instrumentLabel}>
            <CitationWorkbench strings={t} />
            {/* The limits-and-privacy lede reads after the tool, not before
                it (owner request): the first screen stays the tool. */}
            <p className="hero-lede tool-lede">{renderCopy(content.heroText)}</p>
            {/* The hero's two calls to action render below the tool rather
                than above it (owner request orq_rirl5rc1sv): the first screen
                keeps the input, the two settings and the generate button. */}
            <div className="tool-ctas">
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
                    <figure className="section-figure">
                      <img
                        src="/images/derived/how-it-works-cards.w960.webp"
                        alt={t.stepsImageAlt}
                        loading="lazy"
                      />
                    </figure>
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
                      <img
                        src="/images/derived/styles-shelf.w960.webp"
                        alt={t.stylesImageAlt}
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
                      <figure className="section-figure accuracy-figure">
                        <img
                          src="/images/derived/accuracy-checked-entries.w960.webp"
                          alt={t.accuracyImageAlt}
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
                    {/* The three source-type marks (original icons) sit under
                        the tool's copy: a quiet label of what the tool takes. */}
                    <div className="source-icon-row">
                      <span className="source-chip"><img src="/images/icons/source-website.svg" alt="Website icon" />{t.sourceWebsite}</span>
                      <span className="source-chip"><img src="/images/icons/source-book.svg" alt="Book icon" />{t.sourceBook}</span>
                      <span className="source-chip"><img src="/images/icons/source-journal.svg" alt="Journal article icon" />{t.sourceJournal}</span>
                    </div>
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
              Citing web sources? Read the guide:{" "}
              <a href="/how-to-cite/website/">How to Cite a Website in APA, MLA &amp; Chicago</a>
              , with worked citation examples for every style. For a journal article citation, book or news source, the same lookup works here.
            </p>
          </section>
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <figure className="closing-band">
            <img src="/images/derived/hero-study-desk.w1440.webp" alt={t.heroBandAlt} loading="lazy" />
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
