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
          {/* Post-launch finding: at 1440 the first screen keeps one thing as
              its subject — a one-line headline directly under the header, then
              the tool. The transparency line, badges and photo are moved below
              the tool (not cut); the lede already read there. */}
          <section className="hero">
            <h1 className="hero-title">{(() => { const h = content.h1; const i = h.indexOf("APA"); return i > 0 ? (<>{h.slice(0, i)}<span className="tint">{h.slice(i)}</span></>) : h; })()}</h1>
          </section>
          <section className="tool-section" id="tool" aria-label={t.instrumentLabel}>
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
            {/* Owner request orq_rltrtfc1ps: the hero states the site's
                source-transparency promise in one line and three small
                provenance badges (Found / Assumed / Typed) — read below the
                tool so the first screen stays the workbench itself. */}
            <div className="hero-transparency">
              <p className="hero-transparency-line">{t.heroTransparencyLine}</p>
              <div className="hero-prov-badges">
                <span className="prov-chip prov-found"><span className="prov-label">{t.heroProvBadgeFound}</span><span className="prov-note">{t.heroProvFoundNote}</span></span>
                <span className="prov-chip prov-assumed"><span className="prov-label">{t.heroProvBadgeAssumed}</span><span className="prov-note">{t.heroProvAssumedNote}</span></span>
                <span className="prov-chip prov-manual"><span className="prov-label">{t.heroProvBadgeTyped}</span><span className="prov-note">{t.heroProvTypedNote}</span></span>
              </div>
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
                    <div className="split-row steps-split">
                      <ol className="steps-list">
                        {(section.steps ?? []).map((step) => (
                          <li key={step.title}>
                            <h3>{step.title}</h3>
                            <p>{renderCopy(step.body)}</p>
                          </li>
                        ))}
                      </ol>
                      <figure className="media-figure">
                        <img
                          src="/images/derived/how-it-works-cards.w960.webp"
                          alt={t.stepsMediaAlt}
                          loading="lazy"
                        />
                        <figcaption className="media-caption">{t.stepsMediaCaption}</figcaption>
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
                      <figure className="why-media media-figure">
                        <img
                          src="/images/derived/hero-study-desk.w960.webp"
                          alt={t.whyMediaAlt}
                          loading="lazy"
                        />
                        <figcaption className="media-caption">{t.whyMediaCaption}</figcaption>
                      </figure>
                    </div>
                  </section>
                );
              case "accuracy":
                return (
                  <section className="accuracy-section" id={section.id} key={section.id}>
                    <div className="split-row accuracy-split">
                      <div className="accuracy-prose">
                        <h2 className="section-h2">{section.title}</h2>
                        <p>{renderCopy(section.body)}</p>
                      </div>
                      <figure className="accuracy-figure media-figure">
                        <img
                          src="/images/derived/why-this-reading-room.w960.webp"
                          alt={t.accuracyMediaAlt}
                          loading="lazy"
                        />
                        <figcaption className="media-caption">{t.accuracyMediaCaption}</figcaption>
                      </figure>
                    </div>
                  </section>
                );
              default:
                return (
                  /* The copy block below the tool carries the frozen
                   `generator` anchor its internal links point at. */
                  <section
                    className="section generator-section"
                    id={section.id}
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
            {/* The page's last action: the tool's own verb, pointing at the tool
                above (QA closing-entry: the closing action stays on this page). */}
            <a className="btn-primary" href="#tool">
              {t.closingCta}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
