import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { MediaImage } from "../site/Media";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The website-citation guide: a reading page in the site's own design
// system — hero with the tinted headline and the one primary call to the
// tool, then the approved sections in order (item sections render as style
// cards), the worked examples (same sample source cited three ways, marked
// as a sample), the questions, and one closing line back to the tool.
// All words come from content/how-to-cite-website.json and render as they
// are; only the example entries themselves are derived from the sample
// source the copy names (Rivera, GreenCity Report, 14 June 2023).

type GuideSection = PageContent["sections"][number];

const sampleExamples: { style: string; entry: string }[] = [
  {
    style: "APA 7",
    entry:
      "Rivera, D. (2023, June 14). How urban gardens support pollinators. GreenCity Report. https://greencityreport.example/urban-gardens",
  },
  {
    style: "MLA 9",
    entry:
      'Rivera, Dana. "How Urban Gardens Support Pollinators." GreenCity Report, 14 June 2023, greencityreport.example/urban-gardens.',
  },
  {
    style: "Chicago",
    entry:
      'Rivera, Dana. "How Urban Gardens Support Pollinators." GreenCity Report, June 14, 2023. https://greencityreport.example/urban-gardens.',
  },
];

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
              <p>{renderCopy(item.body)}</p>
            </div>
          ))}
        </div>
      ) : null}
      {section.id === "reference-list" ? (
        <figure className="section-figure guide-figure">
          <MediaImage
            src="/images/library-stacks.svg"
            width={960}
            height={640}
            alt="Library stacks: bound journal volumes lined up on archive shelves"
          />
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
          <section className="hero">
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
                <a className="btn-primary" href="/#generator">
                  {primaryCta.label}
                </a>
              ) : null}
            </div>
          </section>

          {content.sections.map((section) =>
            section.id === "examples" ? (
              <section className="guide-section" id={section.id} key={section.id}>
                <h2 className="section-h2">{section.title}</h2>
                {section.body ? (
                  <p className="section-body">{renderCopy(section.body)}</p>
                ) : null}
                <div className="style-cards guide-cards">
                  {sampleExamples.map((example) => (
                    <figure className="style-card cite-card" key={example.style}>
                      <figcaption className="cite-style">{example.style}</figcaption>
                      <blockquote className="cite-entry">
                        <p>{example.entry}</p>
                      </blockquote>
                    </figure>
                  ))}
                </div>
                <p className="guide-sample-note">
                  Sample source: Rivera, “How urban gardens support pollinators,”
                  GreenCity Report, 14 June 2023 — shown here for format only.
                </p>
              </section>
            ) : (
              itemSection(section)
            ),
          )}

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
