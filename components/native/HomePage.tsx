import { SkipLink, SiteFooter, SiteHeader } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { CitationWorkbench } from "./CitationWorkbench";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The home page: one compact headline directly under the header, then the
// workbench as the page's subject. Below the tool the sections follow the
// visitor's questions in the order the design draws them — how to use it
// beside the worked examples (each quoted citation shown as a real
// hanging-indent entry), then the honest limits beside why this one — each
// fact once, then the questions and one closing line back to the tool. Body
// prose renders through the shared copy renderer.

// The worked-example cards quote a citation inside the body copy (nested
// curly quotes included). The card shows that quoted citation as its own
// hanging-indent entry; the explanation stays prose. The longest
// quotation-mark span in the body is the citation; anything else is prose.
function splitCitation(body: string): { before: string; citation: string | null; after: string } {
  let best: { start: number; end: number } | null = null;
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] !== "“") continue;
    let depth = 1;
    for (let j = i + 1; j < body.length; j += 1) {
      if (body[j] === "“") depth += 1;
      else if (body[j] === "”") {
        depth -= 1;
        if (depth === 0) {
          if (!best || j - i > best.end - best.start) best = { start: i, end: j };
          break;
        }
      }
    }
  }
  if (!best) return { before: body, citation: null, after: "" };
  return {
    before: body.slice(0, best.start),
    citation: body.slice(best.start + 1, best.end),
    after: body.slice(best.end + 1),
  };
}

export default function HomePage({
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
  const secondaryCta = content.ctas?.find((cta) => !cta.primary);
  const sections = content.sections ?? [];
  const find = (id: string) => sections.find((section) => section.id === id);
  const howToUse = find("how-to-use");
  const examples = find("examples");
  const limitations = find("limitations");
  const whyThis = find("why-this");
  const drawnIds = ["how-to-use", "examples", "limitations", "why-this"];
  const rest = sections.filter((section) => !drawnIds.includes(section.id));

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <div className="shell">
          {/* First screen: one compact headline line directly under the
              header, then the tool. The transparency line, badges and photos
              moved below the tool (kept, not cut). */}
          <section className="hero">
            <h1 className="hero-title">{content.h1}</h1>
            {/* One short hint after the H1 (owner request): what the visitor
                does with this page's tool. The lede still reads below the tool,
                so the first screen keeps the workbench as its subject. */}
            {content.toolHint ? (
              <p className="hero-lede">{renderCopy(content.toolHint)}</p>
            ) : null}
          </section>
          <section className="tool-section" id="tool" aria-label={t.instrumentLabel}>
            <CitationWorkbench strings={t} />
            {/* The limits-and-privacy lede reads after the tool, not before
                it (owner request): the first screen stays the tool. */}
            <p className="hero-lede tool-lede">{renderCopy(content.heroText)}</p>
          </section>
          {/* Row 1: the steps beside the worked examples — the page's proof
              sits where the visitor decides. */}
          <div className="row-split">
            {howToUse ? (
              <section className="section steps-section" id={howToUse.id} key={howToUse.id}>
                <h2 className="section-h2">{howToUse.title}</h2>
                {howToUse.body ? (
                  <div className="section-body">{renderCopyBlocks(howToUse.body)}</div>
                ) : null}
                <ol className="steps-list">
                  {(howToUse.steps ?? []).map((step, index) => (
                    <li className="step-card" key={step.title}>
                      <span className="step-num" aria-hidden="true">{index + 1}</span>
                      <div>
                        <h3>{step.title}</h3>
                        <p>{renderCopy(step.body)}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            <div className="side-stack">
              {examples ? (
                <section className="section examples-section" id={examples.id} key={examples.id}>
                  <h2 className="section-h2">{examples.title}</h2>
                  {examples.body ? (
                    <div className="section-body">{renderCopyBlocks(examples.body)}</div>
                  ) : null}
                  <div className="style-cards example-cards">
                    {(examples.items ?? []).map((item) => {
                      const parts = splitCitation(item.body);
                      return (
                        <figure className="style-card cite-card" key={item.title}>
                          <figcaption className="cite-style">{item.title}</figcaption>
                          {parts.before.trim() ? (
                            <p className="cite-note">{renderCopy(parts.before)}</p>
                          ) : null}
                          {parts.citation ? (
                            <blockquote className="cite-entry">
                              <p>{parts.citation}</p>
                            </blockquote>
                          ) : null}
                          {parts.after.trim() ? (
                            <p className="cite-note">{renderCopy(parts.after)}</p>
                          ) : null}
                        </figure>
                      );
                    })}
                  </div>
                </section>
              ) : null}
              {/* The page's one photograph — the desk the work sits on (the
                  direction's basis), placed where the drawing puts it, beside
                  the worked examples; credited as its licence asks. */}
              <figure className="section-figure">
                <img src="/images/derived/hero-desk-photo.w960.webp" alt={t.heroPhotoAlt} loading="lazy" />
                <figcaption>
                  {t.homeDeskPhotoCaption}
                  <a
                    className="photo-credit"
                    href="https://www.flickr.com/photos/eastla/43649784895"
                    target="_blank"
                    rel="noopener"
                  >
                    {t.homeDeskPhotoCredit}
                  </a>
                </figcaption>
              </figure>
            </div>
          </div>
          {/* Row 2: the honest limits beside why this one. */}
          <div className="row-split">
            {limitations ? (
              <section className="section limits-section" id={limitations.id} key={limitations.id}>
                <h2 className="section-h2">{limitations.title}</h2>
                {limitations.body ? (
                  <div className="section-body">{renderCopyBlocks(limitations.body)}</div>
                ) : null}
                <div className="limit-cards">
                  {(limitations.items ?? []).map((item) => (
                    <div className="style-card limit-card" key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{renderCopy(item.body)}</p>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            {whyThis ? (
              <section className="section why-section" id={whyThis.id} key={whyThis.id}>
                <h2 className="section-h2">{whyThis.title}</h2>
                {whyThis.body ? (
                  <div className="section-body">{renderCopyBlocks(whyThis.body)}</div>
                ) : null}
                <ul className="why-points">
                  {(whyThis.items ?? []).map((item) => (
                    <li key={item.title}>
                      <span className="why-point-title">{item.title}</span>
                      <span>{renderCopy(item.body)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
          {rest.map((section) => (
            <section className="section" id={section.id} key={section.id}>
              <h2 className="section-h2">{section.title}</h2>
              {section.body ? (
                <div className="section-body">{renderCopyBlocks(section.body)}</div>
              ) : null}
            </section>
          ))}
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
            {/* Related reading: the site's website-citation guide. */}
            <p className="guide-related">
              Citing web sources? Read the guide:{" "}
              <a href="/how-to-cite/website/">How to Cite a Website in APA, MLA &amp; Chicago</a>.
            </p>
          </section>
        </div>
        <section className="closing-section" aria-label={t.closingLine}>
          <div className="shell closing-row">
            <p className="closing-line">{t.closingLine}</p>
            {/* The page's last action: the tool's own verb, pointing at the
                tool above (QA closing-entry: the closing action stays on this page). */}
            {primaryCta ? (
              <a className="btn-primary" href="#tool">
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
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
