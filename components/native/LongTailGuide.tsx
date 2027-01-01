import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { uiStringsFor } from "../../lib/ui-strings";
import { CitationWorkbench } from "./CitationWorkbench";
import type { ExportFormat } from "./CitationWorkbench";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey, SourceTypeKey } from "../../lib/citation/types";

// One renderer for the long-tail pages of batch 2: the two style-specific
// generator pages (/ieee-citation-generator/, /harvard-citation-generator/)
// and the four source-type guides under /how-to-cite/. It follows the
// website guide's reading-page family: hero with the tinted headline, the
// sections in copy order (item sections as style cards, the "examples"
// section as cite cards straight from the copy), the questions, and one
// closing line back to the tool. When `workbenchStyle` is set the page
// embeds the citation workbench directly under the hero, pre-set to that
// style, exactly as the home page embeds it.
// Every word comes from the page's own content/<name>.json.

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
      {section.items?.length ? (
        <div className="style-cards guide-cards">
          {section.items.map((item) => (
            <div className="style-card" key={item.title}>
              <h3>{item.title}</h3>
              {/* A card body carrying a pipe table renders through the same
                  block renderer as section bodies (the shared copy-table
                  markup); plain card bodies render exactly as they always
                  did. Gate keeps every page without tables byte-identical. */}
              {item.body.includes("\n|") ? (
                renderCopyBlocks(item.body)
              ) : (
                item.body.split("\n\n").map((para, pi) => (
                  <p key={pi}>{renderCopy(para)}</p>
                ))
              )}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export default function LongTailGuide({
  content,
  route,
  config,
  workbenchStyle,
  workbenchSourceType,
  workbenchQuery,
  workbenchExportFormat,
  closingHref,
  faqHeading,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
  workbenchStyle?: StyleKey;
  /** Preset the workbench's source-type select for a source-specific page. */
  workbenchSourceType?: SourceTypeKey;
  /** Preset the workbench's query input for an identifier-specific page. */
  workbenchQuery?: string;
  /** Preset the workbench's export-format select for a format-specific page. */
  workbenchExportFormat?: ExportFormat;
  /** Where the closing action points; pages with their own tool point at it. */
  closingHref?: string;
  /** The FAQ heading override; unset keeps the shared "Frequently asked questions". */
  faqHeading?: string;
}) {
  const t = uiStringsFor(config.language);
  const primaryCta = content.ctas?.find((cta) => cta.primary) ?? content.ctas?.[0];
  const h = content.h1;
  // Tint the keyword tail of the headline, as the website guide tints "APA...".
  // "citation machine" is tried first so the tool-variant headline tints its
  // own phrase; every other headline in the family tints "generator" as before.
  const low = h.toLowerCase();
  const machineAt = low.indexOf("citation machine");
  const tintAt = machineAt > 0 ? machineAt : low.indexOf("generator");
  // A content section whose id matches the embedded tool's anchor ("generator")
  // belongs under the tool itself, not beside it: its words render inside the
  // tool section and its id is never duplicated.
  const toolNote = workbenchStyle
    ? content.sections.find(
        (section) => section.id === "generator" || section.id === "tool",
      )
    : undefined;
  // The embedded tool's section carries the content's own anchor: pages whose
  // copy calls the section "generator" keep that id, the no-ads landing
  // variant's copy links "#tool" and its tool section renders as id="tool".
  const toolSectionId = toolNote?.id ?? "generator";
  // The tool page's closing section renders once, at the end of the body, by
  // its stable id — wherever the copy order puts it; every other section keeps
  // its body order, including the sections that come after it in the copy.
  const closingSection = content.sections.find(
    (section) => section.id === "generate-your-entry",
  );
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
            {/* One short hint after the H1 (owner request): what the visitor
                does with this page's tool, whether the tool sits on this page
                or the call to action leads to it. */}
            {content.toolHint ? (
              <p className="hero-lede">{renderCopy(content.toolHint)}</p>
            ) : null}
            {/* On tool pages the lede and the call to action read below the
                tool, not above it (QA first-screen-text / first-screen-load):
                the first screen is the headline and the tool itself. */}
            {!workbenchStyle ? (
              <>
                <p className="hero-lede">{renderCopy(content.heroText)}</p>
                {primaryCta ? (
                  <div className="hero-ctas">
                    <a className="btn-primary" href={primaryCta.href || "#generator"}>
                      {primaryCta.label}
                    </a>
                  </div>
                ) : null}
              </>
            ) : null}
          </section>

          {workbenchStyle ? (
            <section className="tool-section" id={toolSectionId}>
              <CitationWorkbench
                strings={t}
                initialStyle={workbenchStyle}
                initialSourceType={workbenchSourceType}
                initialQuery={workbenchQuery}
                initialExportFormat={workbenchExportFormat}
              />
              <p className="hero-lede tool-lede">{renderCopy(content.heroText)}</p>
              {primaryCta ? (
                <div className="hero-ctas tool-ctas">
                  <a className="btn-primary" href={primaryCta.href || "#generator"}>
                    {primaryCta.label}
                  </a>
                </div>
              ) : null}
              {toolNote ? (
                <>
                  <h2 className="section-h2">{toolNote.title}</h2>
                  {toolNote.body ? (
                    <p className="section-body">{renderCopy(toolNote.body)}</p>
                  ) : null}
                </>
              ) : null}
            </section>
          ) : null}

          {content.sections.map((section) => {
            if (workbenchStyle && toolNote && (section.id === "generator" || section.id === "tool")) {
              return null;
            }
            if (section.id === "related") {
              return (
                <p className="guide-related" key={section.id}>
                  {renderCopy(section.body)}
                </p>
              );
            }
            if (section.id === "examples") {
              return (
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
              );
            }
            if (closingSection && section.id === closingSection.id) {
              return null;
            }
            return itemSection(section);
          })}

          <section className="guide-section faq-section" id="faq" aria-label={t.faqHeading}>
            <h2 className="section-h2">{faqHeading ?? t.faqHeading}</h2>
            <div className="faq-list">
              {(content.faq ?? []).map((item) => (
                <div className="faq-item" key={item.question}>
                  <h3>{item.question}</h3>
                  {/* The same block renderer as section bodies: an answer that
                      carries a second paragraph, a bullet list or a copy table
                      renders as those blocks; a one-paragraph answer renders
                      exactly the one <p> it always did. */}
                  <div className="faq-answer">{renderCopyBlocks(item.answer)}</div>
                </div>
              ))}
            </div>
          </section>

          {closingSection ? itemSection(closingSection) : null}
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <div className="shell closing-row">
            <p className="closing-line">{t.closingLine}</p>
            {/* A page with its own tool closes with that tool's own verb,
                pointing at the tool on this page (QA closing-entry). */}
            <a
              className="btn-primary"
              href={closingHref ?? (workbenchStyle ? `#${toolSectionId}` : "/#tool")}
            >
              {primaryCta?.label ?? t.closingCta}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
