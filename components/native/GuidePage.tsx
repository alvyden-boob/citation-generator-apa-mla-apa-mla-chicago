import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The website-citation guide: a reading page in the site's own design
// system — hero with the tinted headline and the one primary call to the
// tool, then the approved sections in order (item sections render as style
// cards), the worked examples (a fictional sample source per style, marked
// as samples), the questions, and one closing line back to the tool.
// All words come from content/how-to-cite-website.json and render as they
// are; only the example entries themselves are sample data written for the
// style each card shows.

type GuideSection = PageContent["sections"][number];

const sampleExamples: { style: string; entry: string }[] = [
  {
    style: "APA 7",
    entry:
      "Rivera, D. (2023, June 14). How urban gardens support pollinators. GreenCity Report. [the page's full URL]",
  },
  {
    style: "MLA 9",
    entry:
      "Okafor, Lena. \"The Quiet Rise of Neighborhood Repair Cafes.\" The Harbor Times, 3 Mar. 2024, [the page's URL without https://]",
  },
  {
    style: "Chicago",
    entry:
      "Chen, Marcus. \"Reading a City Through Its Bus Stops.\" Field Notes Blog, June 21, 2023. [the page's full URL]",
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
                <a className="btn-primary" href="/#generator">
                  {primaryCta.label}
                </a>
              ) : null}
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
                  Sample sources: each example is a fictional source, shown
                  here for format only. Copy the format, not the source.
                </p>
              </section>
            ) : (
              itemSection(section)
            ),
          )}

          <p className="guide-related">
            {(() => {
              // A guide page can carry its own related-pages note in its
              // content JSON ("related"); the website guide keeps the
              // site-wide default below.
              const rel = (content as PageContent & { related?: string }).related;
              return rel ? (
                renderCopy(rel)
              ) : (
                <>
                  New to citing altogether? The beginner's guide <a href="/how-to-cite/">How to Cite Sources</a>{" "}
                  covers what every citation needs and when a citation is required, across APA 7, MLA 9 and Chicago. Working in IEEE format? The{" "}
                  <a href="/ieee-citation-generator/">IEEE Citation Generator</a> gives that numbered engineering style its own page, with worked IEEE examples.
                </>
              );
            })()}
          </p>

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
