"use client";

import { useEffect, useState } from "react";

const MESSAGES: Record<string, string> = {
  error: "the payment page could not be opened",
  "unknown-plan": "the payment page did not recognize the plan",
  unavailable: "checkout is temporarily unavailable",
};

// The pricing page's retry hint. The Worker sends a failed checkout back to
// this page with ?billing=… (backend/pay.mjs); without this notice the visitor
// only sees the ordinary page again and retries blindly — the reported
// "checkout bounce loop". No modal, no urgency: one plain line.
export default function BillingRetryNotice() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get("billing");
    if (billing && MESSAGES[billing]) {
      setMessage(MESSAGES[billing]);
    } else if (params.get("portal") === "error") {
      setMessage("plan management could not be opened");
    }
  }, []);
  if (!message) return null;
  return (
    <p className="billing-retry" role="status">
      We could not open checkout — {message}. This is usually temporary: try the
      button again in a moment, and if it keeps happening, try another browser or{" "}
      <a href="/contact/">tell us</a>.
    </p>
  );
}
