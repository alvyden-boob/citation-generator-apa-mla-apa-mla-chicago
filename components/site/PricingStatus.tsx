"use client";

import { useEffect, useState } from "react";

// The pricing page's checkout feedback island. The payment backend sends the
// buyer back to /pricing/ with a marker in the query (?checkout=success after
// the provider's hosted page, ?billing=… when checkout could not start,
// ?portal=… when the billing portal could not open); this island turns the
// marker into a visible status line and reports an active plan on the device
// (GET /api/pay/plan, keyed by the cg_buyer cookie). Never blocks the page:
// with no marker and no active plan it renders nothing.
const NOTICES: Record<string, string> = {
  "checkout=success": "Thanks — checkout is complete. Your Pro plan is being activated on this device.",
  "billing=unavailable": "Checkout is not available right now. Please try again later.",
  "billing=error": "Something went wrong starting checkout. Please try again.",
  "billing=unknown-plan": "That plan is not offered.",
  "portal=none": "No active plan was found on this device.",
  "portal=error": "The billing portal could not be opened. Please try again.",
};

// A failed checkout start (?billing=error or ?billing=unavailable — e.g. the
// payment channel's own outage) is not a quiet notice: it is shown as a
// prominent alert with a retry control, so a buyer sent back mid-purchase is
// not left on an ordinary-looking pricing page.
const RETRY_KEYS = new Set(["billing=error", "billing=unavailable"]);

export default function PricingStatus() {
  const [notice, setNotice] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const [retry, setRetry] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const key = ["checkout", "billing", "portal"]
      .map((name) => `${name}=${params.get(name)}`)
      .find((entry) => !entry.endsWith("=null"));
    if (RETRY_KEYS.has(key ?? "")) {
      setRetry(true);
    } else if (key && NOTICES[key]) setNotice(NOTICES[key]);
    let cancelled = false;
    fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { paid?: boolean } | null) => {
        if (!cancelled && data) setPaid(Boolean(data.paid));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (paid) {
    return (
      <p className="ss-hint" role="status">
        Pro is active on this device — thank you for supporting the site.
      </p>
    );
  }
  if (retry) {
    return (
      <div className="billing-alert" role="alert">
        <p className="billing-alert-text">
          Payment is temporarily unavailable — this was a temporary
          payment-channel outage. Click Retry to start checkout again.
        </p>
        {/* A plain anchor: the browser performs the real checkout request
            (302 to the payment channel) itself. If the channel is still down
            the backend sends ?billing=error back and this alert stays. */}
        <a className="ss-primary" href="/api/pay/checkout?plan=pro">
          Retry checkout
        </a>
      </div>
    );
  }
  if (notice) {
    return (
      <p className="ss-hint" role="status">
        {notice}
      </p>
    );
  }
  return null;
}
