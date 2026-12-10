import type { ReactNode } from "react";

import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey } from "../../lib/citation/types";

// The style-specific generator pages (/ieee-citation-generator/ and
// /harvard-citation-generator/): the same reading page as GuidePage —
// hero, approved sections, questions, closing line — but the section with
// id "generator" embeds the site's own workbench, preset to the page's
// style, exactly where the copy promises "the generator below". All words
// come from the route's content JSON and render as they are.

type GuideSection = PageContent["sections"][number];

function itemSection(section: GuideSection) {
  return (
    <section className="guide-section" id={section.id} key={section.id}>
      <h2 className="section-h2">{section.title}</h2>
      {section.body ? (
        <p className="section-body">{renderCopy(section.body)}</p>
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
      {section.image ? (
        <figure className="section-figure guide-figure">
          <img src={section.image.src} alt={section.image.alt} loading="lazy" />
        </figure>
      ) : null}
    </section>
  );
}

// The hero's tinted word is the page's style name ("IEEE Citation
// Generator", "Harvard Citation Generator"): tint the word itself when the
// h1 opens with it, everything after it when it sits later in the line.
function tintedH1(h1: string, tintWord: string) {
  const i = h1.indexOf(tintWord);
  if (i > 0) {
    return (
      <>
        {h1.slice(0, i)}
        <span className="tint">{h1.slice(i)}</span>
      </>
    );
  }
  if (i === 0) {
    return (
      <>
        <span className="tint">{tintWord}</span>
        {h1.slice(tintWord.length)}
      </>
    );
  }
  return h1;
}

export default function StyleToolPage({
  content,
  route,
  config,
  presetStyle,
  tintWord,
  related,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
  presetStyle: StyleKey;
  tintWord: string;
  related: ReactNode;
}) {
  const t = uiStringsFor(config.language);
  const generator = content.sections.find((section) => section.id === "generator");

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          <section className="hero guide-hero">
            <h1 className="hero-title">{tintedH1(content.h1, tintWord)}</h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
          </section>

          <section
            className="tool-section style-tool-section"
            id="generator"
            aria-label={t.instrumentLabel}
          >
            {generator?.title ? <h2 className="section-h2">{generator.title}</h2> : null}
            <CitationWorkbench strings={t} initialStyle={presetStyle} />
            {generator?.body ? (
              <p className="section-body tool-lede">{renderCopy(generator.body)}</p>
            ) : null}
            {generator?.items?.length ? (
              <div className="style-cards guide-cards">
                {generator.items.map((item) => (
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

          {content.sections.map((section) =>
            section.id === "generator" ? null : itemSection(section),
          )}

          <p className="guide-related">{related}</p>

          <section className="guide-section faq-section" id="faq" aria-label={t.faqHeading}>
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
