import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import PaidPlanCard, { type PaidPlan, type PlanPrice } from "../site/PaidPlanCard";
import PricingStatus from "../site/PricingStatus";
import BillingRetryNotice from "../site/BillingRetryNotice";
import AccountAccess from "../site/AccountAccess";
import type { NativeRouteProps } from "./registry";

// The pricing page: the free promise up front, then the four tier cards —
// Free, Pro (featured, annual $49/yr selected by default with the save badge
// and the $1 first-month hook), Studio (annual $99/yr, Word .docx export) and
// the one-time $6 Bulk Pack — then the refund policy, the tier comparison and
// the FAQ. Copy is content/pricing.json, rendered verbatim; each paid card's
// buy control is the site's own checkout link (/api/pay/checkout, handled by
// backend/pay.mjs — Waffo), following the billing period shown.
export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const paidPlans = (content.paidPlans ?? []) as PaidPlan[];
  const subscriptionPlans = paidPlans.filter((p) => p.monthly && p.annual);
  const bulkPlan = paidPlans.find(
    (p): p is PaidPlan & { price: PlanPrice } => Boolean(p.price) && !p.monthly,
  );
  const freePlan = content.freePlan;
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
        <header className="legal-hero">
          <div className="shell">
            <h1 className="legal-title">{content.h1}</h1>
            <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
            <div className="ss-action">
              <a className="ss-primary" href="#plan">
                Compare the plans
              </a>
              {" "}
              {portalLink}
            </div>
            <AccountAccess returnPath={route.path} />
            <BillingRetryNotice />
            <PricingStatus />
          </div>
        </header>
        <article className="legal-article">
          <section id="plan" className="legal-section" aria-label="Plans">
            <div className="shell">
              {/* The convention buyers know: the plan cards side by side with
                  their prices on the first screen, the featured tier (Pro)
                  highlighted, annual billing selected by default. */}
              <div className="ss-plans ss-plans-4">
                {freePlan ? (
                  <div className="ss-plan" data-shipsite-free-plan>
                    <h3 className="ss-plan-name">{freePlan.name}</h3>
                    <div className="ss-plan-price">
                      <span className="ss-plan-amount">{freePlan.amount}</span>
                      <span className="ss-plan-period">{freePlan.period}</span>
                    </div>
                    {freePlan.terms ? <p className="ss-plan-terms">{freePlan.terms}</p> : null}
                    <ul className="ss-plan-features">
                      {(freePlan.features ?? []).map((item) => (
                        <li key={item.title}>
                          <span>
                            <strong>{item.title}.</strong> {renderCopy(item.body)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="ss-plan-action">
                      <a className="ss-secondary" href={freePlan.cta?.href ?? "/#tool"}>
                        {freePlan.cta?.label ?? "Use the generator"}
                      </a>
                    </div>
                  </div>
                ) : null}
                {subscriptionPlans.map((plan) => (
                  <PaidPlanCard key={plan.id} plan={plan} />
                ))}
                {bulkPlan ? (
                  <div className="ss-plan" data-shipsite-paywall data-plan-id={bulkPlan.id}>
                    <h3 className="ss-plan-name">{bulkPlan.name}</h3>
                    {bulkPlan.tagline ? <p className="ss-plan-tagline">{bulkPlan.tagline}</p> : null}
                    <div className="ss-plan-price">
                      <span className="ss-plan-amount">{bulkPlan.price.amount}</span>
                      <span className="ss-plan-period">{bulkPlan.price.period}</span>
                    </div>
                    {bulkPlan.terms ? <p className="ss-plan-terms">{bulkPlan.terms}</p> : null}
                    <ul className="ss-plan-features">
                      {(bulkPlan.features ?? []).map((item) => (
                        <li key={item.title}>
                          <span>
                            <strong>{item.title}.</strong> {renderCopy(item.body)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {bulkPlan.spec ? <p className="ss-plan-spec">{renderCopy(bulkPlan.spec)}</p> : null}
                    <div className="ss-plan-action">
                      <a className="ss-primary" data-shipsite-checkout data-product={bulkPlan.id} href={bulkPlan.price.href} rel="nofollow">
                        Buy the {bulkPlan.name}
                      </a>
                    </div>
                  </div>
                ) : null}
              </div>
              {/* Post-launch advice (route-2 page-order): after the plan
                  cards' spec prose, give the eye one tier summary to land on
                  before the prose sections begin. */}
              <div className="ss-scroll ss-plan-glance">
                <table className="pricing-compare">
                  <thead>
                    <tr>
                      <th scope="col">Plan</th>
                      <th scope="col">Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {freePlan ? (
                      <tr>
                        <th scope="row">{freePlan.name}</th>
                        <td>
                          {freePlan.amount} {freePlan.period}
                        </td>
                      </tr>
                    ) : null}
                    {subscriptionPlans.map((plan) => (
                      <tr key={plan.id}>
                        <th scope="row">{plan.name}</th>
                        <td>
                          {plan.annual.amount} {plan.annual.period}
                        </td>
                      </tr>
                    ))}
                    {bulkPlan ? (
                      <tr>
                        <th scope="row">{bulkPlan.name}</th>
                        <td>
                          {bulkPlan.price.amount} {bulkPlan.price.period}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
              {content.grandfatherNote ? (
                <div className="legal-col">
                  <p className="section-body legal-body" data-grandfathered>{renderCopy(content.grandfatherNote)}</p>
                </div>
              ) : null}
            </div>
          </section>
          {content.sections.map((section) => (
            <section key={section.id} id={section.id} className="legal-section" aria-labelledby={`legal-h-${section.id}`}>
              <div className="shell">
                <div className="legal-col">
                  <h2 id={`legal-h-${section.id}`} className="section-h2">
                    {section.title}
                  </h2>
                  {renderCopyBlocks(section.body)}
                  {section.compare && section.compare.length > 0 ? (
                    <div className="ss-scroll pricing-compare-wrap">
                      <table className="pricing-compare">
                        <thead>
                          <tr>
                            <th scope="col">What you get</th>
                            <th scope="col">Free</th>
                            <th scope="col">Pro</th>
                            <th scope="col">Studio</th>
                            <th scope="col">Bulk Pack</th>
                          </tr>
                        </thead>
                        <tbody>
                          {section.compare.map((row) => (
                            <tr key={row.row}>
                              <th scope="row">{row.row}</th>
                              <td>{row.free}</td>
                              <td>{row.pro}</td>
                              <td>{row.studio}</td>
                              <td>{row.bulk}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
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
                  <div className="ss-faq">
                    {content.faq.map((item) => (
                      <details key={item.question} className="ss-faq-item">
                        <summary>{item.question}</summary>
                        <div className="ss-faq-answer">{renderCopyBlocks(item.answer)}</div>
                      </details>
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
