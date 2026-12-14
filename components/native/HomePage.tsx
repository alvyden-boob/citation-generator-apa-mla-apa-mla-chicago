import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import { formatCitation } from "../../lib/citation/format";
import { EMPTY_FIELDS } from "../../lib/citation/types";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { Run, SourceFields, StyleKey } from "../../lib/citation/types";

// The WHO heat-and-health fact sheet — the same real record the guide and the
// fields table use — runs through the engine for the styles figure. Container
// stays empty because the author is also the site: APA drops the repeated
// site name, and that is exactly the entry the guide prints.
const DEMO_FIELDS: SourceFields = {
  ...EMPTY_FIELDS,
  authors: [{ family: "World Health Organization", given: "" }],
  title: "Heat and health",
  year: "2026",
  date: "July 31, 2026",
  urlDoi:
    "https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health",
};

// A citation's runs as the engine hands them over: italic runs render as
// <em>, so the container titles keep their italics on the page.
function CiteRuns({ runs }: { runs: Run[] }) {
  return (
    <>
      {runs.map((run, i) =>
        run.italic ? <em key={i}>{run.text}</em> : <span key={i}>{run.text}</span>,
      )}
    </>
  );
}

// The home page: the approved first screen (one headline line, the workbench,
// the calls to action and the source-transparency line), then the approved
// sections in content.sections order. Each prose column sits beside a figure
// the page computes from the real engine — the fields table, one entry
// rendered in the three styles, the export formats. No stock photos: every
// picture below the tool is the product's own output.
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

  // One source, three styles: the same entry the fields table draws,
  // formatted by the engine the tool runs (server-rendered, pure function).
  const styleRenderings = (
    [
      { label: t.styleApa, style: "apa" },
      { label: t.styleMla, style: "mla" },
      { label: t.styleChicago, style: "chicago" },
    ] as { label: string; style: StyleKey }[]
  ).map(({ label, style }) => ({
    label,
    cite: formatCitation(DEMO_FIELDS, style, "website"),
  }));

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          {/* Post-launch finding: at 1440 the first screen keeps one thing as
              its subject — a one-line headline directly under the header, then
              the tool. The transparency line and badges are moved below the
              tool (not cut); the lede already read there. */}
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
              case "generator":
                return (
                  /* The copy block below the tool carries the frozen
                     `generator` anchor its internal links point at. The
                     fields table — the tool's own field list, filled with the
                     guide's real WHO entry — sits beside the prose as the
                     section's figure (approved composition: 7 + 5). */
                  <section
                    className="section generator-section"
                    id={section.id}
                    key={section.id}
                  >
                    <div className="split-row">
                      <div className="split-prose">
                        <h2 className="section-h2">{section.title}</h2>
                        <p className="section-body">{renderCopy(section.body)}</p>
                        {/* The three source-type marks (original icons) sit
                            under the tool's copy: a quiet label of what the
                            tool takes. */}
                        <div className="source-icon-row">
                          <span className="source-chip"><img src="/images/icons/source-website.svg" alt="Website icon" />{t.sourceWebsite}</span>
                          <span className="source-chip"><img src="/images/icons/source-book.svg" alt="Book icon" />{t.sourceBook}</span>
                          <span className="source-chip"><img src="/images/icons/source-journal.svg" alt="Journal article icon" />{t.sourceJournal}</span>
                        </div>
                      </div>
                      <figure className="fields-figure split-media">
                        <table className="fields-table">
                          <caption>{t.fieldsTableCaption}</caption>
                          <thead>
                            <tr><th scope="col">{t.fieldsTableColField}</th><th scope="col">{t.fieldsTableColExample}</th></tr>
                          </thead>
                          <tbody>
                            <tr><th scope="row">Author</th><td>World Health Organization</td></tr>
                            <tr><th scope="row">Date</th><td>(2026, July 31)</td></tr>
                            <tr><th scope="row">Title</th><td>Heat and health</td></tr>
                            <tr><th scope="row">Site name</th><td>World Health Organization</td></tr>
                            <tr><th scope="row">URL</th><td>https://www.who.int/news-room/fact-sheets/detail/climate-change-heat-and-health</td></tr>
                          </tbody>
                        </table>
                        <figcaption>{t.fieldsFigureCaption}</figcaption>
                      </figure>
                    </div>
                  </section>
                );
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
                  /* Approved composition (flip: figure first). The figure is
                     not a photo — it is the engine's own rendering of one
                     entry in the three styles, italics and in-text forms
                     included, so the section's claim is shown by the
                     product's output itself. */
                  <section className="styles-section" id={section.id} key={section.id}>
                    <div className="split-row flip">
                      <figure className="split-media styles-figure">
                        <div className="style-cite-cards">
                          {styleRenderings.map(({ label, cite }) => (
                            <div className="cite-card" key={label}>
                              <p className="style-cite-label">{label}</p>
                              <p className="style-cite-text">
                                <CiteRuns runs={cite.runs} />
                              </p>
                              <p className="style-cite-intext">
                                {t.resultInText}: {cite.inText}
                              </p>
                            </div>
                          ))}
                        </div>
                        <figcaption>{t.stylesFigureCaption}</figcaption>
                      </figure>
                      <div className="split-prose">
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
                      </div>
                    </div>
                  </section>
                );
              case "why-this-one":
                return (
                  /* Approved composition: prose beside the export figure —
                     the three formats the list actually leaves in, chips
                     drawn from the workbench's own export menu. */
                  <section className="why-section" id={section.id} key={section.id}>
                    <div className="split-row">
                      <div className="split-prose">
                        <h2 className="section-h2">{section.title}</h2>
                        <p className="section-body">{renderCopy(section.body)}</p>
                        <ul className="why-points">
                          {(section.items ?? []).map((item) => (
                            <li key={item.title}>
                              <span className="why-point-title">{item.title}</span>
                              <span>{renderCopy(item.body)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <figure className="split-media exports-figure">
                        <ul className="export-target-list">
                          <li>
                            <span className="export-chip">{t.exportFormatPlain}</span>
                            <span className="export-target">{t.exportTargetPlain}</span>
                          </li>
                          <li>
                            <span className="export-chip">{t.exportFormatBibtex}</span>
                            <span className="export-target">{t.exportTargetBibtex}</span>
                          </li>
                          <li>
                            <span className="export-chip">{t.exportFormatCsljson}</span>
                            <span className="export-target">{t.exportTargetCsljson}</span>
                          </li>
                        </ul>
                        <figcaption>{t.exportsFigureCaption}</figcaption>
                      </figure>
                    </div>
                  </section>
                );
              case "accuracy":
                return (
                  <section className="accuracy-section" id={section.id} key={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    <p className="section-body">{renderCopy(section.body)}</p>
                  </section>
                );
              default:
                return (
                  <section className="section" id={section.id} key={section.id}>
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
