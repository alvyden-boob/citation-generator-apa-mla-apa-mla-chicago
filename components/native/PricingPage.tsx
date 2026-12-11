"use client";

// The pricing page: the plan card with the checkout button is the page's
// action and sits where the eye lands. Checkout runs on the site's own pay
// backend (POST /api/pay/checkout?plan=pro), which 303-redirects the browser
// to the payment provider's hosted checkout. /api/pay/return sends the buyer
// back here with ?checkout=success; this page then polls /api/pay/plan for
// the purchase row (it lands with the webhook) and shows the plan state, so
// the visitor never lands on a frozen empty state.

import { useEffect, useRef, useState } from "react";
import { SkipLink, SiteHeader, SiteFooter } from "../site/SiteChrome";
import { renderCopy, renderCopyBlocks } from "../site/Prose";
import type { NativeRouteProps } from "./registry";

type PlanState = "unknown" | "free" | "pro";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const [planState, setPlanState] = useState<PlanState>("unknown");
  const [notice, setNotice] = useState("");
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const params = new URLSearchParams(window.location.search);
    const billing = params.get("billing");
    const portal = params.get("portal");
    const checkout = params.get("checkout");
    if (billing === "unknown-plan") {
      setNotice("That plan is not available. Pro is the plan below.");
    } else if (billing === "unavailable") {
      setNotice("Checkout is not available right now. Please try again later.");
    } else if (billing === "error") {
      setNotice("Checkout could not be started. Please try again — if it keeps failing, write to us through the contact page.");
    } else if (portal === "none") {
      setNotice("No active plan was found on this device. Start the trial below, or open this page on the device you subscribed with.");
    } else if (portal === "error") {
      setNotice("The billing portal could not be opened. Please try again shortly.");
    }

    async function checkPlan(sessionId: string | null): Promise<boolean> {
      try {
        const res = await fetch(
          `/api/pay/plan${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ""}`,
          { headers: { Accept: "application/json" } }
        );
        if (!res.ok) return false;
        const data = (await res.json()) as { paid?: boolean };
        if (!mounted.current) return true;
        if (data && data.paid) {
          setPlanState("pro");
          return true;
        }
        setPlanState("free");
        return false;
      } catch {
        return false;
      }
    }

    async function run() {
      const sessionId = params.get("session_id");
      if (checkout === "success") {
        // The purchase row arrives with the provider's webhook, which can
        // trail the buyer's return: poll briefly, then say where things stand.
        for (let attempt = 0; attempt < 15; attempt += 1) {
          if (await checkPlan(sessionId)) {
            if (mounted.current) setNotice("Welcome to Pro — your 7-day free trial is running on this device.");
            return;
          }
          if (!mounted.current) return;
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
        if (mounted.current) {
          setNotice("Thanks for subscribing! Your plan shows here as active as soon as the payment provider confirms the trial.");
        }
      } else {
        await checkPlan(sessionId);
      }
    }
    void run();
    return () => {
      mounted.current = false;
    };
  }, []);

  const [plan, trial, freeVsPro] = content.sections;
  const isPro = planState === "pro";

  return (
    <>
      <SkipLink config={config} />
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <header className="contact-hero">
          <div className="shell">
            <h1 className="hero-title">{content.h1}</h1>
            <p className="hero-lede contact-lede">{renderCopy(content.heroText)}</p>
            {notice ? (
              <p className="section-body" role="status">
                {notice}
              </p>
            ) : null}
          </div>
        </header>

        {plan && (
          <section id={plan.id} className="contact-main" aria-labelledby={`section-h-${plan.id}`}>
            <div className="shell contact-grid">
              <div className="contact-form-card" data-shipsite-paywall data-shipsite-moment="page" data-shipsite-offer="pro-monthly">
                <h2 id={`section-h-${plan.id}`} className="form-heading">
                  {plan.title}
                </h2>
                <p className="section-body">{renderCopy(plan.body)}</p>
                <p className="section-body">
                  <strong>USD $4.99 / month</strong> · first 7 days free
                </p>
                {isPro ? (
                  <>
                    <p className="section-body" role="status">
                      <strong>Pro is active on this device.</strong> Thank you for supporting the site.
                    </p>
                    <a className="btn-primary" href="/api/pay/portal" data-shipsite-billing-portal>
                      Manage billing
                    </a>
                  </>
                ) : (
                  <a
                    className="btn-primary"
                    href="/api/pay/checkout?plan=pro"
                    data-shipsite-checkout
                    data-product="pro"
                    data-shipsite-cta
                    data-shipsite-moment="page"
                    data-shipsite-offer="pro-monthly"
                    rel="nofollow"
                  >
                    Start the 7-day free trial
                  </a>
                )}
                <p className="section-body backup-note">
                  <a data-shipsite-restore-purchase href="/api/pay/portal">Already paid? Restore your purchase</a>{" "}
                  — the plan is tied to this device. On another device, <a href="/contact/">contact us</a> with the
                  email on your receipt and we will restore it.
                </p>
              </div>
              <div role="group" className="contact-guides" aria-label="What Pro includes">
                <ul className="guide-list">
                  {plan.items?.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}{" "}</strong>
                      <span>{renderCopy(item.body)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {trial && (
          <section id={trial.id} className="legal-section" aria-labelledby={`section-h-${trial.id}`}>
            <div className="shell">
              <div className="legal-col">
                <h2 id={`section-h-${trial.id}`} className="section-h2">
                  {trial.title}
                </h2>
                <p className="section-body legal-body">{renderCopy(trial.body)}</p>
                {trial.table ? (
                  <table className="copy-table">
                    <thead>
                      <tr>
                        {trial.table.columns.map((col) => (
                          <th key={col} scope="col">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {trial.table.rows.map((row) => (
                        <tr key={row.cells[0]}>
                          {row.cells.map((cell, ci) =>
                            ci === 0 ? (
                              <th scope="row" key={ci}>{renderCopy(cell)}</th>
                            ) : (
                              <td key={ci}>{renderCopy(cell)}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </div>
            </div>
          </section>
        )}

        {freeVsPro && (
          <section id={freeVsPro.id} className="legal-section" aria-labelledby={`section-h-${freeVsPro.id}`}>
            <div className="shell">
              <div className="legal-col">
                <h2 id={`section-h-${freeVsPro.id}`} className="section-h2">
                  {freeVsPro.title}
                </h2>
                <div className="section-body legal-body prose-blocks">{renderCopyBlocks(freeVsPro.body)}</div>
              </div>
            </div>
          </section>
        )}

        {content.faq && content.faq.length > 0 && (
          <section id="pricing-faq" className="legal-section" aria-label="Pricing questions and answers">
            <div className="shell">
              <div className="legal-col">
                {content.faq.map((entry) => (
                  <div key={entry.question}>
                    <h2 className="section-h2">{entry.question}</h2>
                    <p className="section-body legal-body">{renderCopy(entry.answer)}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
      <SiteFooter config={config} updated={route.lastModified} />
    </>
  );
}
