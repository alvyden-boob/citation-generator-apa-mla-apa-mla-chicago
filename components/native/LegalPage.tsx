import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import type { NativeRouteProps } from "./registry";

// The legal pages (privacy policy, terms of use): one quiet reading page
// each — the h1 and its lede, then the policy's sections in order down a
// single centred reading column. Both share this skeleton by design; their
// approved copy differs.
export default function LegalPage({ route, content, config }: NativeRouteProps) {
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="legal-hero">
          <div className="shell">
            <div className="legal-col">
              <h1 className="legal-title">{content.h1}</h1>
              <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
            </div>
          </div>
        </header>
        <article className="legal-article">
        {content.sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className={"legal-section" + (section.id === "accuracy-boundary" ? " legal-emphasis" : "")}
            aria-labelledby={`legal-h-${section.id}`}
          >
            <div className="shell">
              <div className="legal-col">
                <h2 id={`legal-h-${section.id}`} className="section-h2">
                  {section.title}
                </h2>
                <div className="section-body legal-body">{renderCopyBlocks(section.body)}</div>
              </div>
            </div>
          </section>
        ))}
        </article>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
