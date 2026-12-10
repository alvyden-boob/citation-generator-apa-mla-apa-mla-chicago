"use client";

import { useEffect, useState } from "react";

// Reads the visitor's current plan from the site's own pay API and renders a
// small status line with a billing-portal link when a paid plan is active.
// Renders nothing while unknown, so an anonymous visitor sees no noise.
type PlanState = { plan: string | null; paid: boolean; status?: string };

export default function PlanStatus() {
  const [state, setState] = useState<PlanState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/pay/plan", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("plan_unavailable"))))
      .then((d: PlanState) => {
        if (alive) setState(d);
      })
      .catch(() => {
        if (alive) setError("plan_unavailable");
      });
    return () => {
      alive = false;
    };
  }, []);

  if (error) {
    return (
      <p className="pricing-planstatus" role="status">
        Could not check your plan right now.{" "}
        <a href="/api/pay/portal" data-shipsite-billing-portal data-shipsite-restore-purchase>
          Open the billing portal
        </a>
        .
      </p>
    );
  }
  if (!state) return null;
  if (state.paid && state.plan) {
    return (
      <p className="pricing-planstatus" role="status">
        <strong>Pro is active.</strong> Your cloud backup is on.{" "}
        <a href="/api/pay/portal" data-shipsite-billing-portal data-shipsite-restore-purchase>
          Manage billing or restore a purchase
        </a>
        .
      </p>
    );
  }
  if (state.status === "canceled") {
    return (
      <p className="pricing-planstatus" role="status">
        Your previous subscription is canceled. You can subscribe again below.
      </p>
    );
  }
  return null;
}
