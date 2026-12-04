"use client";

// The page-renderer side of the two funnel picks (paywall_shown,
// checkout_completed), recorded through lib/analytics.ts — anonymous
// first-party events to the site's own Worker, nothing else. A route's
// content may declare a CTA with action "checkout" (lib/content.ts PageCta);
// PageRenderer passes here the paid CTA card it renders and the checkout
// flow's confirmed-success point:
//   - paywall_shown — the paid card became visible, exactly once per page
//     load;
//   - checkout_completed — that card's flow confirmed its payment, carrying
//     the plan/tier id the CTA names (PageCta.product) when one is set.
// This build sells nothing: no route's content carries a checkout CTA and
// there is no payment confirmation to report, so both values arrive null,
// neither recording is reached, and the steps read 0 until a checkout path
// exists. Renders nothing.
import { useEffect } from "react";
import { recordEventOnce } from "../../lib/analytics";

export function CheckoutFunnelWatcher({
  paidPlacement,
  confirmedPlacement,
  planId,
}: {
  paidPlacement: string | null;
  confirmedPlacement: string | null;
  planId?: string | null;
}) {
  useEffect(() => {
    if (!paidPlacement) return;
    recordEventOnce("paywall_shown", `paywall_shown:${paidPlacement}`, { placement: paidPlacement });
  }, [paidPlacement]);

  useEffect(() => {
    if (!confirmedPlacement) return;
    recordEventOnce("checkout_completed", `checkout_completed:${confirmedPlacement}`, {
      placement: confirmedPlacement,
      plan: planId ?? undefined,
    });
  }, [confirmedPlacement, planId]);

  return null;
}
