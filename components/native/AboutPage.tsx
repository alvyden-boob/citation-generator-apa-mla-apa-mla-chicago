import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ToolAnchor } from "../site/ToolAnchor";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The /about/ trust page. Same reading-page family as the guides: hero with
// the tinted headline, sections in copy order (item sections as style
// cards), the questions, and one closing line back to the tool. Every word
// comes from the page's own content/about.json.
type GuideSection = PageContent["sections"][number];

function itemSection(section: GuideSection) {
  return (
    <section className="guide-section" id={section.id} key={section.id}>
      <h2 className="section-h2">{section.title}</h2>
      {section.body ? <div className="section-body">{renderCopyBlocks(section.body)}</div> : null}
      {section.items?.length ? (
        <div className="style-cards guide-cards">
          {section.items.map((item) => (
            <div className="style-card" key={item.title}>
              <h3>{item.title}</h3>
              {item.body.split("\n\n").map((para, pi) => (
                <p key={pi}>{renderCopy(para)}</p>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export default function AboutPage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  const secondaryCtas = ctas.filter((cta) => cta !== primaryCta);
  const h = content.h1;
  // Tint the product name in the headline, as the guide family tints its keyword.
  const tintAt = h.toLowerCase().indexOf("citation generator");
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          <section className="hero guide-hero">
            <h1 className="hero-title">
              {tintAt > 0 ? (
                <>
                  {h.slice(0, tintAt)}
                  <span className="tint">{h.slice(tintAt)}</span>
                </>
              ) : (
                h
              )}
            </h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
            {ctas.length ? (
              <div className="hero-ctas">
                {primaryCta ? (
                  <ToolAnchor className="btn-primary" href={primaryCta.href || "/#tool"}>
                    {primaryCta.label}
                  </ToolAnchor>
                ) : null}
                {secondaryCtas.map((cta) => (
                  <a className="btn-outline" href={cta.href} key={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </section>

          {content.sections.map((section) => itemSection(section))}

          {content.faq?.length ? (
            <section className="guide-section faq-section" id="faq" aria-label={t.faqHeading}>
              <h2 className="section-h2">{t.faqHeading}</h2>
              <div className="faq-list">
                {content.faq.map((item) => (
                  <div className="faq-item" key={item.question}>
                    <h3>{item.question}</h3>
                    <p>{renderCopy(item.answer)}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <div className="shell closing-row">
            <p className="closing-line">{t.closingLine}</p>
            <ToolAnchor className="btn-primary" href={primaryCta?.href || "/#tool"}>
              {primaryCta?.label ?? t.closingCta}
            </ToolAnchor>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
