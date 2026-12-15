import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import { formatCitation } from "../../lib/citation/format";
import { EMPTY_FIELDS } from "../../lib/citation/types";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The home page, per the approved drawing: the headline line and the tool
// panel sit on a deep reading-room green field; the page returns to its own
// ground below the field (the limits lede, the two calls to action), then the
// approved sections in content.sections order — the steps row with the
// index-card photograph beside it, the styles band whose three cards cite the
// same real book through the generator's own formatter, the why row with the
// study-desk photograph, the accuracy boundary in plain lines, the questions,
// and one closing action back to the tool. Body prose renders through the
// shared copy renderer.

// The style band's comparison sample: one real book, cited by the tool's own
// formatter in each style, so the three cards show the same entry three ways
// (the drawing's "the same Mantel book citation"). Rendered server-side with
// the same function the workbench runs in the browser.
const STYLE_SAMPLE_FIELDS = {
  ...EMPTY_FIELDS,
  authors: [{ family: "Mantel", given: "Hilary" }],
  title: "Wolf Hall",
  container: "Fourth Estate",
  year: "2009",
};

type Sample = ReturnType<typeof formatCitation>;

function styleSampleOf(itemTitle: string): Sample | null {
  const key = itemTitle.trim().toLowerCase();
  const style = key.startsWith("apa")
    ? "apa"
    : key.startsWith("mla")
      ? "mla"
      : key.startsWith("chicago")
        ? "chicago"
        : null;
  return style ? formatCitation(STYLE_SAMPLE_FIELDS, style, "book") : null;
}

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
        {/* The approved drawing: the green field carries the headline and the
            tool panel and nothing else. The title sits left on the field; the
            workbench is its centred paper-white panel. */}
        <div className="hero-field">
          <div className="shell">
            <section className="hero">
              <h1 className="hero-title">{(() => { const h = content.h1; const i = h.indexOf("APA"); return i > 0 ? (<>{h.slice(0, i)}<span className="tint">{h.slice(i)}</span></>) : h; })()}</h1>
            </section>
            <section className="tool-section" id="tool" aria-label={t.instrumentLabel}>
              <CitationWorkbench strings={t} />
              {/* Owner request orq_rltrtfc1ps: the hero states the site's
                  source-transparency promise in one line and three small
                  provenance badges (Found / Assumed / Typed), on the field
                  beside the tool they describe. */}
              <div className="hero-transparency">
                <p className="hero-transparency-line">{t.heroTransparencyLine}</p>
                <div className="hero-prov-badges">
                  <span className="prov-chip prov-found"><span className="prov-label">{t.heroProvBadgeFound}</span><span className="prov-note">{t.heroProvFoundNote}</span></span>
                  <span className="prov-chip prov-assumed"><span className="prov-label">{t.heroProvBadgeAssumed}</span><span className="prov-note">{t.heroProvAssumedNote}</span></span>
                  <span className="prov-chip prov-manual"><span className="prov-label">{t.heroProvBadgeTyped}</span><span className="prov-note">{t.heroProvTypedNote}</span></span>
                </div>
              </div>
            </section>
          </div>
        </div>
        {/* Back on the page ground: the limits-and-privacy lede reads after
            the tool, not before it (owner request), then the hero's two calls
            to action render below the tool for the same reason
            (owner request orq_rirl5rc1sv). */}
        <div className="shell">
          <p className="hero-lede tool-lede">{renderCopy(content.heroText)}</p>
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
        </div>
        {content.sections.map((section) => {
          switch (section.id) {
            case "how-it-works":
              return (
                <div className="shell" key={section.id}>
                  <section className="steps-section" id={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    {section.body ? (
                      <p className="section-body">{renderCopy(section.body)}</p>
                    ) : null}
                    <div className="steps-row">
                      <ol className="steps-list">
                        {(section.steps ?? []).map((step) => (
                          <li key={step.title}>
                            <h3>{step.title}</h3>
                            <p>{renderCopy(step.body)}</p>
                          </li>
                        ))}
                      </ol>
                      <figure className="steps-media">
                        <img
                          src="/images/derived/how-it-works-cards.w960.webp"
                          alt={t.stepsImageAlt}
                          loading="lazy"
                        />
                      </figure>
                    </div>
                  </section>
                </div>
              );
            case "styles":
              return (
                <section className="styles-band" id={section.id} key={section.id}>
                  <div className="shell">
                    <h2 className="section-h2">{section.title}</h2>
                    <p className="section-body">{renderCopy(section.body)}</p>
                    <p className="style-sample-note">{t.stylesSampleNote}</p>
                    <div className="style-cards">
                      {(section.items ?? []).map((item) => {
                        const sample = styleSampleOf(item.title);
                        return (
                          <div className="style-card" key={item.title}>
                            <h3>{item.title}</h3>
                            <p>{renderCopy(item.body)}</p>
                            {sample ? (
                              <div className="style-sample">
                                <p className="style-sample-cite">
                                  {sample.runs.map((run, i) =>
                                    run.italic ? (
                                      <em key={i}>{run.text}</em>
                                    ) : (
                                      <span key={i}>{run.text}</span>
                                    ),
                                  )}
                                </p>
                                <p className="style-sample-intext">
                                  <strong>{t.stylesSampleInTextLabel}</strong> {sample.inText}
                                </p>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>
              );
            case "why-this-one":
              return (
                <div className="shell" key={section.id}>
                  <section className="why-section" id={section.id}>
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
                          src="/images/derived/hero-study-desk.w960.webp"
                          alt={t.heroBandAlt}
                          loading="lazy"
                        />
                        <figcaption className="why-media-caption">{t.whyFigureCaption}</figcaption>
                      </figure>
                    </div>
                  </section>
                </div>
              );
            case "accuracy":
              return (
                <div className="shell" key={section.id}>
                  <section className="accuracy-section" id={section.id}>
                    <div className="accuracy-prose">
                      <h2 className="section-h2">{section.title}</h2>
                      <p>{renderCopy(section.body)}</p>
                    </div>
                  </section>
                </div>
              );
            default:
              return (
                /* The copy block below the tool carries the frozen
                 `generator` anchor its internal links point at. */
                <div className="shell" key={section.id}>
                  <section
                    className="section generator-section"
                    id={section.id}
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
                </div>
              );
          }
        })}
        <div className="shell">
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
