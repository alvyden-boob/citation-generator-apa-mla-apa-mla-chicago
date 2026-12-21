import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import PricingStatus from "../site/PricingStatus";
import BillingRetryNotice from "../site/BillingRetryNotice";
import AccountAccess from "../site/AccountAccess";
import type { NativeRouteProps } from "./registry";

// The pricing page: the free promise up front, then the two plan cards side by
// side (Free and Pro — Pro featured, $4.99/month, full refund if you cancel
// within 7 days) with their prices on the first screen, the refund policy,
// the Free-vs-Pro comparison, then the FAQ. Copy is the approved
// content/pricing.json, rendered verbatim; the buy control is the site's own
// checkout link (/api/pay/checkout, handled by backend/pay.mjs — Waffo).
const CHECKOUT_HREF = "/api/pay/checkout?plan=pro";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const planSection = content.sections.find((section) => section.id === "plan");
  const otherSections = content.sections.filter((section) => section.id !== "plan");
  const freePlan = content.freePlan;
  const buyCta = (
    <a className="ss-primary" data-shipsite-checkout data-product="pro" href={CHECKOUT_HREF} rel="nofollow">
      Get Pro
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
        <header className="legal-hero">
          <div className="shell">
            <h1 className="legal-title">{content.h1}</h1>
            <p className="hero-lede legal-lede">{renderCopy(content.heroText)}</p>
            <div className="ss-action">
              {buyCta}
              {" "}
              {portalLink}
            </div>
            <AccountAccess returnPath={route.path} />
            <BillingRetryNotice />
            <PricingStatus />
          </div>
        </header>
        <article className="legal-article">
          {planSection ? (
            <section id={planSection.id} className="legal-section" aria-labelledby={`legal-h-${planSection.id}`}>
              <div className="shell">
                <h2 id={`legal-h-${planSection.id}`} className="section-h2">
                  {planSection.title}
                </h2>
                {/* The convention buyers know: the two plan cards side by side
                    with their prices on the first screen, Pro highlighted. */}
                <div className="ss-plans">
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
                  <div className="ss-plan" data-featured="" data-shipsite-paywall>
                    <h3 className="ss-plan-name">Pro</h3>
                    <div className="ss-plan-price">
                      <span className="ss-plan-amount">$4.99</span>
                      <span className="ss-plan-period">USD per month</span>
                    </div>
                    <p className="ss-plan-terms">Billed monthly. Full refund if you cancel within 7 days — no questions asked.</p>
                    <ul className="ss-plan-features">
                      {(planSection.items ?? []).map((item) => (
                        <li key={item.title}>
                          <span>
                            <strong>{item.title}.</strong> {renderCopy(item.body)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {planSection.spec ? <p className="ss-plan-spec">{renderCopy(planSection.spec)}</p> : null}
                    <div className="ss-plan-action">
                      {buyCta}
                      {" "}
                      {portalLink}
                    </div>
                  </div>
                </div>
                <div className="legal-col">
                  <p className="section-body legal-body">{renderCopy(planSection.body)}</p>
                </div>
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
                  {section.compare && section.compare.length > 0 ? (
                    <div className="ss-scroll pricing-compare-wrap">
                      <table className="pricing-compare">
                        <thead>
                          <tr>
                            <th scope="col">What you get</th>
                            <th scope="col">Free</th>
                            <th scope="col">Pro</th>
                          </tr>
                        </thead>
                        <tbody>
                          {section.compare.map((row) => (
                            <tr key={row.row}>
                              <th scope="row">{row.row}</th>
                              <td>{row.free}</td>
                              <td>{row.pro}</td>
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
