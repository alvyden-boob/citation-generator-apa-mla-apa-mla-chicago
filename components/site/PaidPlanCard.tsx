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
  /** First-period intro price ($0.99 first month): the card's big figure,
   *  with the regular price struck through beside it. */
  intro?: { amount: string; period: string };
  /** The line under an intro price ("then $4.99/mo"). */
  then?: string;
  /** The monthly equivalent of a yearly price — shown as the card's big
   *  figure, so the deal reads against the monthly plan it replaces. */
  perMonth?: string;
  /** The billing note under a yearly plan's monthly figure ("billed $49 yearly"). */
  billed?: string;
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

  // The card's big figure is what the visitor compares: an annual plan shows
  // its monthly equivalent, a first-month intro price shows the amount the
  // buyer pays today with the regular price struck through beside it (the
  // struck price keeps its own leading space, so the two never read as one).
  const priceRow = (p: PlanPrice) => {
    if (p.intro) {
      return (
        <>
          <span className="ss-plan-amount">{p.intro.amount}</span>
          <span className="ss-plan-period">{p.intro.period}</span>
          <s className="ss-plan-regular"> {p.amount}</s>
        </>
      );
    }
    return (
      <>
        <span className="ss-plan-amount">{p.perMonth ?? p.amount}</span>
        <span className="ss-plan-period">{p.perMonth ? "/mo" : p.period}</span>
      </>
    );
  };

  return (
    <div className="ss-plan" data-featured={plan.featured ? "" : undefined} data-shipsite-paywall data-plan-id={plan.id}>
      <h3 className="ss-plan-name">{plan.name}</h3>
      {plan.tagline ? <p className="ss-plan-tagline">{plan.tagline}</p> : null}
      <div className="ss-plan-price">{priceRow(price)}</div>
      <p className="ss-plan-altprice">
        {price.intro
          ? price.then
          : billing === "annual"
            ? [price.save, price.billed ?? `or ${other.amount} ${other.period}`]
                .filter(Boolean)
                .join(" · ")
            : `or ${other.amount} ${other.period}`}
      </p>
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
          Annual {plan.annual.amount}/yr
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
