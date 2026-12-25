import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import PricingStatus from "../site/PricingStatus";
import BillingRetryNotice from "../site/BillingRetryNotice";
import type { NativeRouteProps } from "./registry";

// The pricing page renders content/pricing.json: the hero with the entry
// offer (Pro Annual, the contract's yearly default), the four plan cards
// (Free, Pro, Studio, Bulk Export Pack) with a yearly/monthly toggle that
// opens on yearly, the plan comparison table and the billing FAQ (from the
// page's FAQPage schema). Copy is rendered verbatim; every paid card's buy
// control is the site's own checkout link (/api/pay/checkout, handled by
// backend/pay.mjs — Waffo) for the exact tier and period shown, and the
// monthly and the annual anchors are both in the HTML — the toggle only
// switches which set shows.

type PricingCta = {
  label: string;
  href: string;
  primary?: boolean;
  action?: string;
  product?: string;
};

const REFUND_HREF = "/refund/";

// The FAQ answer words are approved copy; the refund-policy sentence links to
// /refund/ as the plan requires (same words, just linked).
function FaqAnswer({ text }: { text: string }) {
  const parts = text.split("refund policy");
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts[0]}
      <a href={REFUND_HREF}>refund policy</a>
      {parts.slice(1).join("refund policy")}
    </>
  );
}

function checkoutCta(product: string, fallback: PricingCta) {
  return (
    <a
      className="ss-primary ss-plan-cta"
      href={`/api/pay/checkout?plan=${product}`}
      data-shipsite-checkout
      data-product={product}
      data-shipsite-cta
      data-shipsite-moment="page"
      data-shipsite-offer={product}
    >
      {fallback.label}
    </a>
  );
}

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const sections = (content.sections ?? []) as Array<{
    id: string;
    title: string;
    body: string;
    items?: Array<{ title: string; body: string }>;
    table?: {
      caption?: string;
      columns: string[];
      rows: Array<{ cells: string[] }>;
      lastCheckedAt?: string;
    };
  }>;
  const plans = sections.find((s) => s.id === "plans");
  const comparison = sections.find((s) => s.id === "comparison");
  const faqSection = sections.find((s) => s.id === "faq");
  const faqGraph = (content.schema?.["@graph"] ?? []) as Array<{
    "@type": string;
    mainEntity?: Array<{ name: string; acceptedAnswer: { text: string } }>;
  }>;
  const faq = (faqGraph.find((n) => n["@type"] === "FAQPage")?.mainEntity ?? []) as Array<{
    name: string;
    acceptedAnswer: { text: string };
  }>;

  const ctas = (content.ctas ?? []) as PricingCta[];
  const heroCheckout = ctas.filter((c) => c.action === "checkout");
  const freeCta = ctas.find((c) => !c.action && c.primary !== true) ?? {
    label: "Generate citations free",
    href: "/",
  };
  const heroPrimary = heroCheckout[0];

  const planItems = plans?.items ?? [];

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="legal-hero">
          <div className="shell">
            <h1 className="legal-title">{content.h1}</h1>
            <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
            <div className="ss-action">
              {heroPrimary ? (
                <a
                  className="ss-primary"
                  href={`/api/pay/checkout?plan=${heroPrimary.product}`}
                  data-shipsite-checkout
                  data-product={heroPrimary.product}
                  data-shipsite-cta
                  data-shipsite-moment="page"
                  data-shipsite-offer={heroPrimary.product}
                >
                  {heroPrimary.label}
                </a>
              ) : null}{" "}
              <a className="ss-secondary" href={freeCta.href}>
                {freeCta.label}
              </a>
            </div>
            <PricingStatus />
            <BillingRetryNotice />
          </div>
        </header>
        <article className="legal-article">
          {plans ? (
            <section id="plan" className="legal-section" aria-label={plans.title}>
              <div className="shell">
                <h2>{plans.title}</h2>
                <p>{renderCopy(plans.body)}</p>
                <fieldset className="ss-billing">
                  <legend className="ss-billing-legend">Billing period</legend>
                  <input
                    type="radio"
                    id="billing-yearly"
                    name="billing"
                    defaultChecked
                    className="ss-billing-input"
                  />
                  <label className="ss-billing-label" htmlFor="billing-yearly">
                    Yearly{" "}
                    <span className="ss-billing-note">save up to 18%</span>
                  </label>
                  <input
                    type="radio"
                    id="billing-monthly"
                    name="billing"
                    className="ss-billing-input"
                  />
                  <label className="ss-billing-label" htmlFor="billing-monthly">
                    Monthly
                  </label>
                  <div className="ss-plans ss-plans-4">
                    {planItems.map((item, index) => {
                      const isFree = index === 0;
                      const isPack = item.title.startsWith("Bulk Export Pack");
                      const isStudio = item.title.startsWith("Studio");
                      const isPro = item.title.startsWith("Pro");
                      const featured = isPro;
                      return (
                        <div
                          key={item.title}
                          className={`ss-plan${isFree ? " ss-plan-free" : ""}${
                            isPack ? " ss-plan-bulk" : ""
                          }${featured ? " ss-plan-featured" : ""}`}
                          data-shipsite-free-plan={isFree ? "" : undefined}
                        >
                          {featured ? <span className="ss-plan-flag">Most popular</span> : null}
                          <h3 className="ss-plan-name">{item.title}</h3>
                          {isFree ? (
                            <div className="ss-plan-price">
                              <span className="ss-plan-amount">$0</span>
                              <span className="ss-plan-period">forever</span>
                            </div>
                          ) : null}
                          {isPro ? (
                            <>
                              <div className="ss-plan-price price-annual">
                                <span className="ss-plan-amount">$49</span>
                                <span className="ss-plan-period">/year</span>
                                <span className="ss-plan-save">Save 18%</span>
                              </div>
                              <p className="ss-plan-terms price-annual">
                                ≈ $4.08 a month, billed once a year
                              </p>
                              <div className="ss-plan-price price-monthly">
                                <span className="ss-plan-amount">$4.99</span>
                                <span className="ss-plan-period">/month</span>
                              </div>
                              <p className="ss-plan-terms price-monthly">
                                $0.99 for your first month, then $4.99/mo — first month
                                for new customers
                              </p>
                            </>
                          ) : null}
                          {isStudio ? (
                            <>
                              <div className="ss-plan-price price-annual">
                                <span className="ss-plan-amount">$99</span>
                                <span className="ss-plan-period">/year</span>
                                <span className="ss-plan-save">Save 17%</span>
                              </div>
                              <p className="ss-plan-terms price-annual">
                                ≈ $8.25 a month, billed once a year
                              </p>
                              <div className="ss-plan-price price-monthly">
                                <span className="ss-plan-amount">$9.99</span>
                                <span className="ss-plan-period">/month</span>
                              </div>
                            </>
                          ) : null}
                          {isPack ? (
                            <div className="ss-plan-price">
                              <span className="ss-plan-amount">$9.99</span>
                              <span className="ss-plan-period">once</span>
                            </div>
                          ) : null}
                          <div className="ss-plan-body">{renderCopyBlocks(item.body)}</div>
                          {isPro ? (
                            <>
                              {checkoutCta("pro-annual", {
                                label: "Get Pro Annual",
                                href: "/pricing/",
                              })}
                              {checkoutCta("pro", { label: "Get Pro Monthly", href: "/pricing/" })}
                            </>
                          ) : null}
                          {isStudio ? (
                            <>
                              {checkoutCta("studio-annual", {
                                label: "Get Studio Annual",
                                href: "/pricing/",
                              })}
                              {checkoutCta("studio", {
                                label: "Get Studio Monthly",
                                href: "/pricing/",
                              })}
                            </>
                          ) : null}
                          {isPack
                            ? checkoutCta("bulk-pack", {
                                label: "Buy Bulk Export Pack",
                                href: "/pricing/",
                              })
                            : null}
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            </section>
          ) : null}
          {comparison?.table ? (
            <section id="comparison" className="legal-section" aria-label={comparison.title}>
              <div className="shell">
                <h2>{comparison.title}</h2>
                <p>{renderCopy(comparison.body)}</p>
                <div className="ss-scroll">
                  <table className="ss-compare">
                    {comparison.table.caption ? <caption>{comparison.table.caption}</caption> : null}
                    <thead>
                      <tr>
                        {comparison.table.columns.map((column) => (
                          <th scope="col" key={column}>
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.table.rows.map((row, index) => (
                        <tr key={index}>
                          <th scope="row">{row.cells[0]}</th>
                          {row.cells.slice(1).map((cell, cellIndex) => (
                            <td key={cellIndex}>{cell}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {comparison.table.lastCheckedAt ? (
                  <p className="ss-checked">
                    Checked{" "}
                    <time dateTime={comparison.table.lastCheckedAt}>
                      {comparison.table.lastCheckedAt}
                    </time>
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}
          {faqSection && faq.length > 0 ? (
            <section id="faq" className="legal-section" aria-label={faqSection.title}>
              <div className="shell">
                <h2>{faqSection.title}</h2>
                <p>{renderCopy(faqSection.body)}</p>
                <div className="ss-faq">
                  {faq.map((entry) => (
                    <details key={entry.name}>
                      <summary>{entry.name}</summary>
                      <div className="ss-faq-answer">
                        <FaqAnswer text={entry.acceptedAnswer.text} />
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            </section>
          ) : null}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
