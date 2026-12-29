import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ToolAnchor } from "../site/ToolAnchor";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The website-citation guide: a reading page in the site's own design
// system — hero with the tinted headline and the one primary call to the
// tool, then the sections in order (item sections render as style cards),
// the worked examples rendered straight from the copy (one cite card per
// real web page), the questions, and one closing line back to the tool.
// All words come from content/how-to-cite-website.json and render as they
// are; nothing about the examples is hard-coded here.

type GuideSection = PageContent["sections"][number];

function itemSection(section: GuideSection) {
  return (
    <section className="guide-section" id={section.id} key={section.id}>
      {section.anchors?.map((anchor) => (
        <span key={anchor} id={anchor} className="anchor-target" aria-hidden="true" />
      ))}
      <h2 className="section-h2">{section.title}</h2>
      {section.body ? (
        <div className="section-body">{renderCopyBlocks(section.body)}</div>
      ) : null}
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
      {section.steps?.length ? (
        <ol className="guide-steps">
          {section.steps.map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <div className="section-body">{renderCopyBlocks(step.body)}</div>
            </li>
          ))}
        </ol>
      ) : null}
      {section.table ? (
        <div className="ss-scroll guide-table">
          <table className="copy-table">
            {section.table.caption ? (
              <caption className="table-caption">{section.table.caption}</caption>
            ) : null}
            <thead>
              <tr>
                {section.table.columns.map((cell, ci) => (
                  <th key={ci} scope="col">
                    {renderCopy(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(section.table.rows ?? []).map((row, ri) => (
                <tr key={ri}>
                  {row.cells.map((cell, ci) => (
                    <td key={ci}>{renderCopy(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {section.image ? (
        <figure className="section-figure guide-figure">
          <img src={section.image.src} alt={section.image.alt} loading="lazy" />
        </figure>
      ) : null}
    </section>
  );
}

export default function GuidePage({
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

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          <section className="hero guide-hero">
            <h1 className="hero-title">{(() => {
              const h = content.h1;
              const i = h.indexOf("APA");
              return i > 0 ? (
                <>
                  {h.slice(0, i)}
                  <span className="tint">{h.slice(i)}</span>
                </>
              ) : (
                h
              );
            })()}</h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
            <div className="hero-ctas">
              {primaryCta ? (
                <ToolAnchor className="btn-primary" href="/#tool">
                  {primaryCta.label}
                </ToolAnchor>
              ) : null}
              {(content.ctas ?? [])
                .filter((cta) => !cta.primary)
                .map((cta) =>
                  cta.href.startsWith("/#") ? (
                    <ToolAnchor key={cta.label} className="btn-ghost" href={cta.href}>
                      {cta.label}
                    </ToolAnchor>
                  ) : (
                    <a key={cta.label} className="btn-ghost" href={cta.href}>
                      {cta.label}
                    </a>
                  ),
                )}
            </div>
            {content.hero ? (
              <figure className="section-figure guide-hero-figure">
                <img src={content.hero.src} alt={content.hero.alt} />
              </figure>
            ) : null}
          </section>

          {content.sections.map((section) =>
            section.id === "examples" ? (
              <section className="guide-section" id={section.id} key={section.id}>
                {section.anchors?.map((anchor) => (
                  <span key={anchor} id={anchor} className="anchor-target" aria-hidden="true" />
                ))}
                <h2 className="section-h2">{section.title}</h2>
                {section.body ? (
                  <p className="section-body">{renderCopy(section.body)}</p>
                ) : null}
                <div className="style-cards guide-cards">
                  {(section.items ?? []).map((item) => (
                    <figure className="style-card cite-card" key={item.title}>
                      <figcaption className="cite-style">{item.title}</figcaption>
                      <blockquote className="cite-entry">
                        {item.body.split("\n\n").map((para, i) => (
                          <p key={i}>{renderCopy(para)}</p>
                        ))}
                      </blockquote>
                    </figure>
                  ))}
                </div>
              </section>
            ) : (
              itemSection(section)
            ),
          )}

          <p className="guide-related">
            New to citing altogether? The beginner's guide <a href="/how-to-cite/">How to Cite Sources</a>{" "}
            covers what every citation needs and when a citation is required, across APA 7, MLA 9 and Chicago.
          </p>

          <section className="guide-section faq-section" id="faq" aria-label={t.faqHeading}>
            <h2 className="section-h2">{t.faqHeading}</h2>
            <div className="faq-list">
              {(content.faq ?? []).map((item) => (
                <div className="faq-item" key={item.question}>
                  <h3>{item.question}</h3>
                  <div className="faq-answer">{renderCopyBlocks(item.answer)}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <div className="shell closing-row">
            <p className="closing-line">{t.closingLine}</p>
            <ToolAnchor className="btn-primary" href="/#tool">
              {t.closingCta}
            </ToolAnchor>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
