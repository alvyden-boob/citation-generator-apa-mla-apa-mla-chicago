"use client";

// One paid plan card with the annual/monthly billing toggle the subscription
// convention expects: annual selected by default (it is the cheaper deal and
// carries the save badge). BOTH checkout anchors are in the HTML at all times,
// one per billing period; the toggle only switches which one is hidden, so
// every plan (monthly and annual alike) always has its own link, each
// data-product matching its own checkout URL and its own price.

import { useState } from "react";
import { renderCopy } from "./Prose";

export type PlanPrice = {
  amount: string;
  period: string;
  href: string;
  save?: string;
  /** What this period charges per cycle, shown in the billing switch when the
   *  big figure is a per-month equivalent ("49" for a $49-yearly annual). */
  button?: string;
};

export type PaidPlan = {
  id: string;
  name: string;
  featured?: boolean;
  tagline?: string;
  monthly: PlanPrice;
  annual: PlanPrice;
  /** One-time plans (the $6 Bulk Pack) carry a single price instead of the
   *  monthly/annual pair; they render inline, not through the toggle card. */
  price?: PlanPrice;
  annualDefault?: boolean;
  /** The yearly-vs-monthly sentence shown under the annual price: the saving
   *  is always stated against the monthly billing price it replaces. */
  annualNote?: string;
  hook?: string;
  terms?: string;
  spec?: string;
  features?: { title: string; body: string }[];
};

type Billing = "annual" | "monthly";

export default function PaidPlanCard({ plan }: { plan: PaidPlan }) {
  const defaultBilling: Billing = plan.annualDefault === false ? "monthly" : "annual";
  const [billing, setBilling] = useState<Billing>(defaultBilling);
  const price = billing === "annual" ? plan.annual : plan.monthly;
  const other = billing === "annual" ? plan.monthly : plan.annual;
  // Each checkout anchor names the tier its own href charges (pro,
  // pro-annual, studio, studio-annual); data-product derives from that same
  // href, never from the card's display id.
  const productFor = (href: string): string =>
    /plan=([\w-]+)/.exec(href)?.[1] ?? plan.id;
  const monthlyProduct = productFor(plan.monthly.href);
  const annualProduct = productFor(plan.annual.href);

  const priceRow = (p: PlanPrice, strong: boolean) => (
    <>
      <span className="ss-plan-amount">{p.amount}</span>
      <span className="ss-plan-period">{p.period}</span>
      {strong && p.save ? <span className="ss-plan-save">{p.save}</span> : null}
    </>
  );

  return (
    <div className="ss-plan" data-featured={plan.featured ? "" : undefined} data-shipsite-paywall data-plan-id={plan.id}>
      <h3 className="ss-plan-name">{plan.name}</h3>
      {plan.tagline ? <p className="ss-plan-tagline">{plan.tagline}</p> : null}
      <div className="ss-plan-price">{priceRow(price, true)}</div>
      {other ? (
        <p className="ss-plan-altprice">
          {other === plan.annual
            ? `or ${plan.annual.button ?? plan.annual.amount} per year${plan.annual.save ? ` — ${plan.annual.save.toLowerCase()}` : ""}`
            : `or ${other.amount} ${other.period}`}
        </p>
      ) : null}
      {billing === "annual" && plan.annualNote ? (
        <p className="ss-plan-altprice ss-plan-annualnote">{plan.annualNote}</p>
      ) : null}
      <div
        className="ss-plan-billing"
        role="group"
        aria-label={`${plan.name} billing period`}
        data-plan-billing={billing}
      >
        <button
          type="button"
          className="ss-billing-option"
          aria-pressed={billing === "annual"}
          onClick={() => setBilling("annual")}
        >
          Annual {plan.annual.button ?? plan.annual.amount}/yr
        </button>
        <button
          type="button"
          className="ss-billing-option"
          aria-pressed={billing === "monthly"}
          onClick={() => setBilling("monthly")}
        >
          Monthly {plan.monthly.amount}/mo
        </button>
      </div>
      {plan.hook ? <p className="ss-plan-hook">{plan.hook}</p> : null}
      {plan.terms ? <p className="ss-plan-terms">{plan.terms}</p> : null}
      <ul className="ss-plan-features">
        {(plan.features ?? []).map((item) => (
          <li key={item.title}>
            <span>
              <strong>{item.title}.</strong> {renderCopy(item.body)}
            </span>
          </li>
        ))}
      </ul>
      {plan.spec ? <p className="ss-plan-spec">{renderCopy(plan.spec)}</p> : null}
      <div className="ss-plan-action">
        <a
          className="ss-primary"
          data-shipsite-checkout
          data-product={annualProduct}
          href={plan.annual.href}
          rel="nofollow"
          hidden={billing === "monthly" ? true : undefined}
        >
          Get {plan.name}
        </a>
        <a
          className="ss-primary"
          data-shipsite-checkout
          data-product={monthlyProduct}
          href={plan.monthly.href}
          rel="nofollow"
          hidden={billing === "annual" ? true : undefined}
        >
          Get {plan.name}
        </a>
      </div>
    </div>
  );
}
