import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";

// The legal pages (privacy policy, terms of use, cookie policy, refunds and
// cancellations): one quiet reading page each — the h1 and its lede, the
// page's own call when the copy carries one, then the policy's sections in
// order down a single centred reading column, and the questions where the
// copy has them. All four share this skeleton by design; their approved copy
// differs.
export default function LegalPage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="legal-hero">
          <div className="shell">
            <h1 className="legal-title">{content.h1}</h1>
            <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
            {primaryCta ? (
              <div className="hero-ctas">
                <a className="btn-primary" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              </div>
            ) : null}
          </div>
        </header>
        <article className="legal-article">
        {content.sections.map((section) => (
          <section key={section.id} id={section.id} className="legal-section" aria-labelledby={`legal-h-${section.id}`}>
            <div className="shell">
              <div className="legal-col">
                <h2 id={`legal-h-${section.id}`} className="section-h2">
                  {section.title}
                </h2>
                <div className="section-body legal-body">{renderCopyBlocks(section.body)}</div>
                {section.items?.length ? (
                  <ul className="guide-list">
                    {section.items.map((item) => (
                      <li key={item.title}>
                        <strong>{item.title}{" "}</strong>
                        <span>{renderCopy(item.body)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </section>
        ))}
        {content.faq?.length ? (
          <section id="faq" className="legal-section" aria-labelledby="legal-h-faq">
            <div className="shell">
              <div className="legal-col">
                <h2 id="legal-h-faq" className="section-h2">
                  {t.faqHeading}
                </h2>
                <div className="faq-list">
                  {content.faq.map((item) => (
                    <div className="faq-item" key={item.question}>
                      <h3>{item.question}</h3>
                      <div className="faq-answer">{renderCopyBlocks(item.answer)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        ) : null}
        </article>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
