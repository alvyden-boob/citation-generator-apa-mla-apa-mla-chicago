"use client";

// One paid plan card with the annual/monthly billing toggle the subscription
// convention expects: annual selected by default (it is the cheaper deal and
// carries the save badge), the CTA's checkout link following the selection.
// Server-rendered first paint shows the annual price already selected, so the
// year price is the first thing on the card.

import { useState } from "react";
import { renderCopy } from "./Prose";

export type PlanPrice = {
  amount: string;
  period: string;
  href: string;
  save?: string;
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
  // The checkout link names the tier the button actually charges (pro,
  // pro-annual, studio, studio-annual); the data-product attribute must
  // match that link, not the card's display id.
  const checkoutPlan = /plan=([\w-]+)/.exec(price.href)?.[1] ?? plan.id;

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
          {other.period === "per year"
            ? `or ${other.amount} ${other.period}${other.save ? ` — ${other.save.toLowerCase()}` : ""}`
            : `or ${other.amount} ${other.period}`}
        </p>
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
          Annual {plan.annual.amount}/yr{plan.annual.save ? ` · ${plan.annual.save}` : ""}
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
          data-product={checkoutPlan}
          href={price.href}
          rel="nofollow"
        >
          Get {plan.name}
        </a>
      </div>
    </div>
  );
}
