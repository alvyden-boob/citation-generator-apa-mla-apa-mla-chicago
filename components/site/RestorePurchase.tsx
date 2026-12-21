"use client";

// The pricing page's restore action for guest sales. A buyer who checked out
// without an account gets Pro on the device the purchase was made on; this
// action lets them bring the same entitlement to another device: signing in
// with Google proves the identity server-side, and the payment backend then
// matches the verified email against the purchase record's buyer_email.
// Nothing is ever granted from a return URL — the grant always comes from the
// database match. Never blocks the page: renders nothing until the session
// check has answered, and nothing at all when sign-in is not configured.
import { useEffect, useState } from "react";

type SessionState = {
  signedIn: boolean;
  email?: string;
  isPro?: boolean;
  googleConfigured?: boolean;
};

export default function RestorePurchase() {
  const [session, setSession] = useState<SessionState | null>(null);

  useEffect(() => {
    fetch("/api/auth/session", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: SessionState | null) => {
        if (data) setSession(data);
      })
      .catch(() => {});
  }, []);

  if (!session || session.googleConfigured !== true) return null;
  if (session.signedIn && session.isPro) return null;
  if (session.signedIn) {
    return (
      <p className="ss-hint restore-note" role="status">
        Signed in as {session.email}. No Pro purchase is linked to this email —
        if you bought Pro, sign in with the email you paid with to restore it on
        this device.
      </p>
    );
  }
  return (
    <div className="restore-block">
      <a
        className="ss-secondary"
        data-shipsite-restore-purchase
        href="/api/auth/google/start?return=%2Fpricing%2F"
      >
        Restore purchase
      </a>
      <p className="ss-hint">
        Bought Pro without an account? Sign in with Google using the email you
        paid with and Pro is recognised on this device.
      </p>
    </div>
  );
}
