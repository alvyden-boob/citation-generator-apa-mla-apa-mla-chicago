import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ToolAnchor, ToolHashFocus } from "../site/ToolAnchor";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import AccountAccess from "../site/AccountAccess";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The home page: one compact H1 that reads as the tool's title, then the
// citation workbench as the page's subject — the lede, calls to action,
// account strip and transparency line all read below the tool. The approved
// sections follow in content.sections order: the four steps beside the
// study-desk photograph, then the formats prose and its table, the questions,
// and one closing action back to the tool. Body prose renders through the
// shared copy renderer.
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
      {/* A load or navigation landing on #tool puts the caret in the tool's
          source input (finding chg_ux_bc626d669fe766ec). */}
      <ToolHashFocus />
      <main id="main">
        <div className="shell">
          {/* Post-launch finding: at 1440 the first screen keeps one thing as
              its subject — a one-line headline directly under the header, then
              the tool. The transparency line, badges, account strip and the
              photograph sit below the tool (not cut). */}
          <section className="hero">
            <h1 className="hero-title">{content.h1}</h1>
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
                <ToolAnchor className="btn-primary" href={primaryCta.href}>
                  {primaryCta.label}
                </ToolAnchor>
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
                    {/* The four steps run down a 7-column col; the study-desk
                        photograph sits beside them (span 5), full-width below
                        on a phone — the plan's how-it-works row. */}
                    <div className="steps-layout">
                      <ol className="steps-grid">
                        {(section.steps ?? []).map((step) => (
                          <li className="step-card" key={step.title}>
                            <h3>{step.title}</h3>
                            <p>{renderCopy(step.body)}</p>
                          </li>
                        ))}
                      </ol>
                      <figure className="steps-media">
                        <img
                          src="/images/derived/hero-desk-photo.w960.webp"
                          alt={t.heroPhotoAlt}
                          loading="lazy"
                        />
                      </figure>
                    </div>
                  </section>
                );
              default:
                /* A plain content section (the formats prose and its manual
                   table): heading and body, with pipe tables through the
                   shared renderer. */
                return (
                  <section className="section" id={section.id} key={section.id}>
                    <h2 className="section-h2">{section.title}</h2>
                    {section.body ? (
                      <div className="section-body">{renderCopyBlocks(section.body)}</div>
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
            <ToolAnchor className="btn-primary" href="#tool">
              {t.closingCta}
            </ToolAnchor>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
