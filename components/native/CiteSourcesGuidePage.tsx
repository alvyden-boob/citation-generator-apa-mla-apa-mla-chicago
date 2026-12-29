import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { ToolAnchor } from "../site/ToolAnchor";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// /how-to-cite/ — the beginner's guide, in the website guide's reading-page
// family: the tinted h1 over the approved lede, one primary call to the tool,
// the approved sections as cards, the worked examples straight from the copy
// (one card per source type, the three styles inside), the questions, a
// related link to the website guide, and one closing line back to the tool.
// Every word comes from content/how-to-cite.json and renders as it is.

type GuideSection = PageContent["sections"][number];

// The worked example cards each show one source type; each card carries the
// matching vignette mark (original artwork in the site's palette).
const VIGNETTES: { match: RegExp; src: string }[] = [
  { match: /journal/i, src: "/images/vignette-journal.svg" },
  { match: /book/i, src: "/images/vignette-book.svg" },
  { match: /web|site/i, src: "/images/vignette-website.svg" },
];

function vignetteFor(title: string): string | null {
  const found = VIGNETTES.find((v) => v.match.test(title));
  return found ? found.src : null;
}
type GuideItem = NonNullable<GuideSection["items"]>[number];

// Leading labels the design sets in weight. The words stay as the copy wrote
// them; only the label takes the emphasis.
const ENTRY_PREFIXES = [
  "APA 7:",
  "MLA 9:",
  "Chicago:",
  "In text:",
  "Reference list:",
  "Works Cited:",
  "Footnote:",
  "Bibliography:",
];
const WEBSITE_GUIDE_PATH = "/how-to-cite/website/";

// One paragraph of an item's copy: as written, with the style label in
// weight. The copy carries its own links as markdown ([label](href)); where
// it names the website guide's path as plain text, that path links to its
// page. Nothing is reworded, reordered or merged. The generator-per-style
// paths the copy names (/apa-citation-generator/ …) have no pages on this
// site, so they stay plain text rather than dead links.
function EntryParagraph({ text }: { text: string }) {
  const prefix = ENTRY_PREFIXES.find((p) => text.startsWith(p));
  const rest = prefix ? text.slice(prefix.length) : text;
  const at = rest.indexOf(WEBSITE_GUIDE_PATH);
  // A markdown link in the copy is a real link already; renderCopy turns it
  // into an anchor. The bare-path form below only handles the unwrapped
  // mention, so the two never fight over the same occurrence.
  const hasMarkdownLink = /\[[^\]]+\]\([^)\s]+\)/.test(rest);
  return (
    <p>
      {prefix ? <strong>{prefix}</strong> : null}
      {at >= 0 && !hasMarkdownLink ? (
        <>
          {rest.slice(0, at)}
          {/* The copy names the path itself, so the words stay the path; the
              underline keeps the link readable without relying on colour. */}
          <a className="inline-link" href={WEBSITE_GUIDE_PATH}>{WEBSITE_GUIDE_PATH}</a>
          {rest.slice(at + WEBSITE_GUIDE_PATH.length)}
        </>
      ) : (
        renderCopy(rest)
      )}
    </p>
  );
}

function itemParagraphs(item: GuideItem) {
  return item.body.split("\n\n").map((para, i) => <EntryParagraph key={i} text={para} />);
}

export default function CiteSourcesGuidePage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  const t = uiStringsFor(config.language);
  const cta = content.ctas?.find((one) => one.primary) ?? content.ctas?.[0];
  const h1 = content.h1;
  const tintAt = h1.indexOf("APA");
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
                  {h1.slice(0, tintAt)}
                  <span className="tint">{h1.slice(tintAt)}</span>
                </>
              ) : (
                h1
              )}
            </h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
            <div className="hero-ctas">
              {cta ? (
                <a className="btn-primary" href={cta.href}>
                  {cta.label}
                </a>
              ) : null}
            </div>
            <div className="source-icon-row">
              <span className="source-chip"><img src="/images/icons/source-website.svg" alt="Website icon" />{t.sourceWebsite}</span>
              <span className="source-chip"><img src="/images/icons/source-book.svg" alt="Book icon" />{t.sourceBook}</span>
              <span className="source-chip"><img src="/images/icons/source-journal.svg" alt="Journal article icon" />{t.sourceJournal}</span>
            </div>
            {content.hero ? (
              <figure className="section-figure guide-hero-figure">
                <img src={content.hero.src} alt={content.hero.alt} />
              </figure>
            ) : null}
          </section>
          {content.sections.map((section) => {
            const worked =
              section.id === "examples" || section.id === "in-text-vs-reference-list";
            return (
              <section className="guide-section" id={section.id} key={section.id}>
                <h2 className="section-h2">{section.title}</h2>
                {section.body ? (
                  /* Bodies render through the shared block renderer, as the
                     website guide's do: a body carrying a paragraph and a
                     pipe table renders as those blocks, not as one run-on
                     paragraph. */
                  <div className="section-body">{renderCopyBlocks(section.body)}</div>
                ) : null}
                {section.table ? (
                  /* The hub's own directory (the "Guides by source type"
                     table) renders through the same table block as the other
                     guides', so every source-type row the copy carries is on
                     the page and linked, not left in the JSON. */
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
                {section.items?.length ? (
                  <div className="style-cards">
                    {section.items.map((item) => {
                      const vignette = worked ? vignetteFor(item.title) : null;
                      return worked ? (
                        <figure className="style-card cite-card" key={item.title}>
                          {vignette ? <img className="cite-vignette" src={vignette} alt={`Illustration for the ${item.title} worked example`} /> : null}
                          <figcaption className="cite-style">{item.title}</figcaption>
                          <blockquote className="cite-entry">{itemParagraphs(item)}</blockquote>
                        </figure>
                      ) : (
                        <div className="style-card" key={item.title}>
                          <h3>{item.title}</h3>
                          {itemParagraphs(item)}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
                {section.image ? (
                  <figure className="section-figure guide-figure">
                    <img src={section.image.src} alt={section.image.alt} loading="lazy" />
                  </figure>
                ) : null}
              </section>
            );
          })}
          {/* One entry per source type: the website guide is linked from the
              "Going deeper on websites" card in the page's own content, so no
              second link block is rendered here. */}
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
