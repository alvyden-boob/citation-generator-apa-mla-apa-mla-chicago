import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import { SectionTable } from "../site/SectionTable";
import PricingStatus from "../site/PricingStatus";
import type { NativeRouteProps } from "./registry";

// The pricing page: the free promise up front, the one Pro supporter plan
// ($4.99/month, 7-day free trial) as a plan card with its own checkout link,
// how the trial works, free-vs-Pro, then the FAQ. Copy is the approved
// content/pricing.json, rendered verbatim; the buy control is the site's own
// checkout link (/api/pay/checkout, handled by backend/pay.mjs — Waffo).
const CHECKOUT_HREF = "/api/pay/checkout?plan=pro";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const planSection = content.sections.find((section) => section.id === "plans");
  const otherSections = content.sections.filter((section) => section.id !== "plans");
  const buyCta = (
    <a
      className="ss-primary"
      data-shipsite-checkout
      data-product="pro"
      data-shipsite-cta
      data-shipsite-moment="page"
      data-shipsite-offer="pro"
      href={CHECKOUT_HREF}
      rel="nofollow"
    >
      Start your free trial
    </a>
  );
  const portalLink = (
    <a className="ss-secondary" href="/api/pay/portal">
      Manage or cancel your plan
    </a>
  );
  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="legal-hero pricing-hero">
          <div className="shell">
            <div className="legal-col">
              <h1 className="legal-title">{content.h1}</h1>
              <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
              <div className="ss-action">
                {buyCta}
                {" "}
                {portalLink}
              </div>
              <PricingStatus />
            </div>
          </div>
        </header>
        <article className="legal-article pricing-article">
          {planSection ? (
            <section id={planSection.id} className="legal-section" aria-labelledby={`legal-h-${planSection.id}`}>
              <div className="shell">
                <div className="legal-col">
                  <h2 id={`legal-h-${planSection.id}`} className="section-h2">
                    {planSection.title}
                  </h2>
                  <p className="section-body legal-body">{renderCopy(planSection.body)}</p>
                </div>
                <div className="ss-plans">
                  {(planSection.items ?? []).map((item) => {
                    const isPro = item.title.startsWith("Pro");
                    return (
                      <div className="ss-plan" key={item.title} data-featured={isPro ? "" : undefined}>
                        <h3 className="ss-plan-name">{item.title.split(" — ")[0]}</h3>
                        <div className="ss-plan-price">
                          <span className="ss-plan-amount">{isPro ? "$4.99" : "$0"}</span>
                          <span className="ss-plan-period">{isPro ? "USD per month" : "forever, no account"}</span>
                        </div>
                        {isPro ? (
                          <p className="ss-plan-terms">Your first 7 days are a free trial, and the trial charges nothing.</p>
                        ) : null}
                        <p className="ss-plan-body">{renderCopy(item.body)}</p>
                        {isPro ? (
                          <div className="ss-plan-action">
                            {buyCta}
                            {" "}
                            {portalLink}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <SectionTable table={planSection.table} />
              </div>
            </section>
          ) : null}
          {otherSections.map((section) => (
            <section key={section.id} id={section.id} className="legal-section" aria-labelledby={`legal-h-${section.id}`}>
              <div className="shell">
                <div className="legal-col">
                  <h2 id={`legal-h-${section.id}`} className="section-h2">
                    {section.title}
                  </h2>
                  {renderCopyBlocks(section.body)}
                  {section.steps?.length ? (
                    <ol className="buy-steps">
                      {section.steps.map((step) => (
                        <li key={step.title}>
                          <strong>{step.title}.</strong> {renderCopy(step.body)}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                </div>
              </div>
            </section>
          ))}
          {content.faq && content.faq.length > 0 ? (
            <section id="faq" className="legal-section" aria-labelledby="legal-h-faq">
              <div className="shell">
                <div className="legal-col">
                  <h2 id="legal-h-faq" className="section-h2">
                    Frequently asked questions
                  </h2>
                  <div className="faq-list">
                    {content.faq.map((item) => (
                      <div className="faq-item" key={item.question}>
                        <h3>{item.question}</h3>
                        {renderCopyBlocks(item.answer)}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
