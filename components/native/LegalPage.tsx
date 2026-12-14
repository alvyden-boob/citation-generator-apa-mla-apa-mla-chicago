import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";

// The legal pages (privacy policy, terms of use): the h1 and its lede, then
// the policy's sections in content order down a reading column, with one
// sticky summary card beside the text — on privacy, the visitor's choices in
// short; on terms, the accuracy boundary as a reminder. Both share this
// skeleton; the aside variant follows the page.
export default function LegalPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const path = route.path ?? "";
  const isPrivacy = path.includes("privacy");
  const isTerms = !isPrivacy && path.includes("terms");
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="legal-hero">
          <div className="shell">
            <h1 className="legal-title">{content.h1}</h1>
            <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
          </div>
        </header>
        <article className="legal-article">
          <div className="shell legal-grid">
            <div className="legal-flow">
              {content.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="legal-section"
                  aria-labelledby={`legal-h-${section.id}`}
                >
                  <h2 id={`legal-h-${section.id}`} className="section-h2">
                    {section.title}
                  </h2>
                  <div className="section-body legal-body">{renderCopyBlocks(section.body)}</div>
                </section>
              ))}
            </div>
            {isPrivacy && (
              <aside className="legal-aside" aria-label={s.legalAsideChoicesAria}>
                <div className="aside-card">
                  <h2 className="aside-title">{s.legalChoicesTitle}</h2>
                  <dl className="aside-list">
                    <div className="aside-row">
                      <dt>{s.legalChoicesFilesLabel}</dt>
                      <dd>{s.legalChoicesFilesValue}</dd>
                    </div>
                    <div className="aside-row">
                      <dt>{s.legalChoicesDeleteLabel}</dt>
                      <dd>{s.legalChoicesDeleteValue}</dd>
                    </div>
                    <div className="aside-row">
                      <dt>{s.legalChoicesAskLabel}</dt>
                      <dd>
                        <a className="aside-link" href="/contact/">
                          {s.legalChoicesAskValue}
                        </a>
                      </dd>
                    </div>
                  </dl>
                </div>
              </aside>
            )}
            {isTerms && (
              <aside className="legal-aside" aria-label={s.legalAsideBoundaryAria}>
                <div className="aside-card">
                  <h2 className="aside-title">{s.legalBoundaryTitle}</h2>
                  <p className="aside-body">{s.legalBoundaryCheck}</p>
                  <p className="aside-body">{s.legalBoundaryChips}</p>
                  <a className="aside-link" href="#accuracy-boundary">
                    {s.legalBoundaryLink}
                  </a>
                </div>
              </aside>
            )}
          </div>
        </article>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
