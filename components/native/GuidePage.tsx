import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";

// The guide page (/how-to-cite/website/): the approved hero with its real
// generator sample, the four approved sections, the questions and one closing
// line back to the tool. The words render exactly as written in
// content/how-to-cite-website.json — this component only turns the copy's own
// \n\n breaks into paragraphs and lays the approved sections out with the home
// page's section system (hero, styles-section, style-cards, steps-grid,
// faq-section, closing-section). A card whose body carries more than one
// paragraph is a before/after evidence pair: the first paragraph is the
// generated citation, set in the tool's result look, the rest are its notes.
type GuideItem = { title: string; body: string };

function paragraphs(text: string): string[] {
  return text
    .split("\n\n")
    .map((para) => para.trim())
    .filter(Boolean);
}

function StyleCard({ item }: { item: GuideItem }) {
  const paras = paragraphs(item.body);
  return (
    <div className="style-card">
      <h3>{item.title}</h3>
      {paras.length > 1 ? (
        <>
          <div className="citation-sample">
            <p>{paras[0]}</p>
          </div>
          {paras.slice(1).map((para, index) => (
            <p key={index}>{renderCopy(para)}</p>
          ))}
        </>
      ) : (
        <p>{renderCopy(item.body)}</p>
      )}
    </div>
  );
}

export default function GuidePage({ content, route, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary);
  const secondaryCta = content.ctas?.find((cta) => !cta.primary);
  const heroParas = paragraphs(content.heroText);
  const tintAt = content.h1.indexOf("Website");

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          <section className="hero">
            <h1 className="hero-title">
              {tintAt > 0 ? (
                <>
                  {content.h1.slice(0, tintAt)}
                  <span className="tint">{content.h1.slice(tintAt)}</span>
                </>
              ) : (
                content.h1
              )}
            </h1>
            {heroParas.map((para, index) =>
              index === 1 && heroParas.length > 2 ? (
                // The copy's own sample citation, set in the tool's result look.
                <blockquote className="citation-sample" key={index}>
                  <p>{para}</p>
                </blockquote>
              ) : (
                <p className="hero-lede" key={index}>
                  {renderCopy(para)}
                </p>
              ),
            )}
            <div className="hero-ctas">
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
            if (section.id === "three-steps") {
              return (
                <section className="steps-section" id={section.id} key={section.id}>
                  <h2 className="section-h2">{section.title}</h2>
                  {section.body ? (
                    <p className="section-body">{renderCopy(section.body)}</p>
                  ) : null}
                  <ol className="steps-grid">
                    {(section.items ?? []).map((item) => (
                      <li className="step-card" key={item.title}>
                        <h3>{item.title}</h3>
                        <p>{renderCopy(item.body)}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            }
            return (
              <section className="styles-section" id={section.id} key={section.id}>
                <h2 className="section-h2">{section.title}</h2>
                {section.body ? (
                  <p className="section-body">{renderCopy(section.body)}</p>
                ) : null}
                <div className="style-cards">
                  {(section.items ?? []).map((item) => (
                    <StyleCard key={item.title} item={item} />
                  ))}
                </div>
              </section>
            );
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
            {/* The page's last action points at the tool, the way the home
                page's closing does; on this page the anchor lives on "/". */}
            <a className="btn-primary" href="/#generator">
              {t.closingCta}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
