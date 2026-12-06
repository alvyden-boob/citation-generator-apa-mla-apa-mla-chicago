import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { ContactForm } from "../site/ContactForm";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";

// The contact page: a visitor arrives to write to the owner, so the form is
// the page's action and sits where the eye lands, with the "what to write"
// guidance beside it; what the site cannot help with closes the page in the
// reading column. The sections render in content.sections' order.
export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const [whatToWrite, cannotHelp] = content.sections;
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="contact-hero">
          <div className="shell">
            <h1 className="hero-title">{content.h1}</h1>
            <p className="hero-lede contact-lede">{renderCopy(content.heroText)}</p>
          </div>
        </header>
        {whatToWrite && (
          <section id={whatToWrite.id} className="contact-main">
            <div className="shell contact-grid">
              <div className="contact-form-card">
                <h2 id="contact-form-heading" className="form-heading">
                  {s.contactFormHeading}
                </h2>
                <ContactForm strings={s} />
              </div>
              <div className="contact-guides" aria-labelledby={`section-h-${whatToWrite.id}`}>
                <h2 id={`section-h-${whatToWrite.id}`} className="section-h2">
                  {whatToWrite.title}
                </h2>
                <p className="section-body">{renderCopy(whatToWrite.body)}</p>
                {whatToWrite.items && (
                  <ul className="guide-list">
                    {whatToWrite.items.map((item) => (
                      <li key={item.title}>
                        <strong>{item.title}{" "}</strong>
                        <span>{renderCopy(item.body)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}
        {cannotHelp && (
          <section id={cannotHelp.id} className="legal-section contact-cannot" aria-labelledby={`section-h-${cannotHelp.id}`}>
            <div className="shell">
              <div className="legal-col">
                <h2 id={`section-h-${cannotHelp.id}`} className="section-h2">
                  {cannotHelp.title}
                </h2>
                <p className="section-body legal-body">{renderCopy(cannotHelp.body)}</p>
              </div>
            </div>
          </section>
        )}
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
