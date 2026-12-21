import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import AccountAccess from "../site/AccountAccess";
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
            {/* One short hint after the H1 (owner request): what the visitor
                does with this page's tool. The lede still reads below the tool,
                so the first screen keeps the workbench as its subject. */}
            {content.toolHint ? (
              <p className="hero-lede">{renderCopy(content.toolHint)}</p>
            ) : null}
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
            {/* Post-launch finding: a visible, working sign-in (and, for
                guests who bought without an account, restore-purchase) lives
                here on the tool page. It never gates the free tools — it is
                one strip below the free calls to action. */}
            <AccountAccess returnPath={route.path} />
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
            <figure className="hero-photo">
              <img src="/images/derived/hero-desk-photo.w960.webp" alt={t.heroPhotoAlt} />
            </figure>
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
                /* A plain content section (the post-growth answers): heading
                   and body, with pipe tables through the shared renderer. */
                return (
                  <section className="section" id={section.id} key={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    {section.body ? (
                      <div className="section-body">{renderCopyBlocks(section.body)}</div>
                    ) : null}
                  </section>
                );
              case "generator":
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
                    {/* Post-launch finding: the reading run that follows the
                        tool held over a screen of plain text with nothing to
                        land on. This table draws the product's own result —
                        the same entry the generator builds — field by field,
                        so every screen of the section has something the eye
                        can rest on. The example values are the guide's real
                        WHO fact-sheet entry, not a made-up record. */}
                    <figure className="fields-figure">
                      <table className="fields-table">
                        <caption>The five fields, one entry: a web page in APA 7</caption>
                        <thead>
                          <tr><th scope="col">Field</th><th scope="col">Example</th></tr>
                        </thead>
                        <tbody>
                          <tr><th scope="row">Author</th><td>World Health Organization</td></tr>
                          <tr><th scope="row">Date</th><td>(2026, July 31)</td></tr>
                          <tr><th scope="row">Title</th><td>Heat and health</td></tr>
                          <tr><th scope="row">Site name</th><td>World Health Organization</td></tr>
                          <tr><th scope="row">URL</th><td>https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health</td></tr>
                        </tbody>
                      </table>
                      <figcaption>
                        The same fields the generator fills — and labels Found,
                        Assumed or Typed — assembled into the APA 7 entry the
                        WHO heat-and-health fact sheet produces.
                      </figcaption>
                    </figure>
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
              <a href="/how-to-cite/website/">How to Cite a Website in APA, MLA &amp; Chicago</a>.
            </p>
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
