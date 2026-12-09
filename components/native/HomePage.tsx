// The home page: the citation workbench first, then the reading-room copy —
// how it works, the three styles, why it is free — each from the approved copy.

import Link from "next/link";
import type { NativeRouteProps } from "./registry";
import CitationWorkbench from "./CitationWorkbench";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageSection } from "@/lib/content";

export default function HomePage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const brandName = config.brandName;
  const section = (id: string) => content.sections.find((s) => s.id === id);

  const chromeProps = {
    brandName,
    nav: config.nav.map((link) => ({ label: link.label, href: link.href })),
    cta: strings.citeNow ? { label: strings.citeNow, href: "#generator" } : { label: strings.citeNow, href: "#generator" },
    menuLabels: { open: strings.menuOpen, close: strings.menuClose },
    groups: (config as unknown as { footerGroups?: { title: string; links: { label: string; href: string }[] }[] }).footerGroups ?? [],
    note: config.footerNote ?? null,
  };

  const howItWorks = section("how-it-works");
  const styles = section("styles");
  const whyFree = section("why-free");
  const start = section("start");
  const rest = content.sections.filter(
    (s) => !["generator", "how-it-works", "styles", "why-free", "start"].includes(s.id),
  );

  return (
    <>
      <a href="#generator" className="skip-link">{strings.skipToContent}</a>
      <SiteHeader
        brandName={chromeProps.brandName}
        nav={chromeProps.nav}
        cta={chromeProps.cta}
        menuLabels={chromeProps.menuLabels}
      />
      <main>
        <section className="hero container" aria-labelledby="page-h1">
          <div className="hero-tool">
            <h1 id="page-h1">{content.h1}</h1>
            <p className="hero-lede">{content.heroText}</p>
            <CitationWorkbench strings={strings} />
          </div>
          {content.hero ? (
            <aside className="hero-aside">
              <figure className="hero-figure">
                <img src={content.hero.src} alt={content.hero.alt} width={1200} height={1500} loading="eager" />
                {content.hero.caption ? <figcaption>{content.hero.caption}</figcaption> : null}
              </figure>
            </aside>
          ) : null}
        </section>

        {howItWorks ? (
          <section className="container section" id={howItWorks.id} aria-labelledby={`h-${howItWorks.id}`}>
            <h2 id={`h-${howItWorks.id}`}>{howItWorks.title}</h2>
            <div className="section-split">
              <ol className="steps">
                {(howItWorks.steps ?? []).map((step) => (
                  <li key={step.title}>
                    <strong>{step.title}</strong>
                    <p>{step.body}</p>
                  </li>
                ))}
              </ol>
              {howItWorks.image ? (
                <figure className="section-figure">
                  <img src={howItWorks.image.src} alt={howItWorks.image.alt} loading="lazy" />
                  {howItWorks.image.caption ? <figcaption>{howItWorks.image.caption}</figcaption> : null}
                </figure>
              ) : null}
            </div>
          </section>
        ) : null}

        {styles ? (
          <section className="container section styles-section" id={styles.id} aria-labelledby={`h-${styles.id}`}>
            <h2 id={`h-${styles.id}`}>{styles.title}</h2>
            <p className="section-lead">{styles.body}</p>
            <div className="section-split">
              {styles.table ? (
                <table className="styles-table">
                  {styles.table.caption ? <caption>{styles.table.caption}</caption> : null}
                  <thead>
                    <tr>{styles.table.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
                  </thead>
                  <tbody>
                    {styles.table.rows.map((row, index) => (
                      <tr key={index}>{row.cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              {styles.image ? (
                <figure className="section-figure">
                  <img src={styles.image.src} alt={styles.image.alt} loading="lazy" />
                  {styles.image.caption ? <figcaption>{styles.image.caption}</figcaption> : null}
                </figure>
              ) : null}
            </div>
          </section>
        ) : null}

        {whyFree ? (
          <section className="container section why-band" id={whyFree.id} aria-labelledby={`h-${whyFree.id}`}>
            <div className="section-split">
              <div>
                <h2 id={`h-${whyFree.id}`}>{whyFree.title}</h2>
                <p className="section-lead">{whyFree.body}</p>
                <ul className="points">
                  {(whyFree.items ?? []).map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong>
                      <span>{item.body}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {whyFree.image ? (
                <figure className="section-figure">
                  <img src={whyFree.image.src} alt={whyFree.image.alt} loading="lazy" />
                  {whyFree.image.caption ? <figcaption>{whyFree.image.caption}</figcaption> : null}
                </figure>
              ) : null}
            </div>
          </section>
        ) : null}

        {rest.map((s: PageSection) => (
          <section className="container section" key={s.id} id={s.id} aria-labelledby={`h-${s.id}`}>
            <h2 id={`h-${s.id}`}>{s.title}</h2>
            <p className="section-lead">{s.body}</p>
          </section>
        ))}

        {start ? (
          <section className="container closing" id={start.id} aria-labelledby={`h-${start.id}`}>
            <h2 id={`h-${start.id}`}>{start.title}</h2>
            <p className="section-lead">{start.body}</p>
            <Link href="#generator" className="btn-primary">{strings.citeNow}</Link>
          </section>
        ) : null}

        {content.faq?.length ? (
          <section className="container faq" aria-labelledby="faq-h">
            <h2 id="faq-h">Frequently asked questions</h2>
            {content.faq.map((item) => (
              <details key={item.question} className="faq-item">
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </section>
        ) : null}
      </main>
      <SiteFooter brandName={chromeProps.brandName} groups={chromeProps.groups} note={chromeProps.note} />
    </>
  );
}
