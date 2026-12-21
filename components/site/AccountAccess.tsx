"use client";

import { useEffect, useState } from "react";

// The account strip: a visible sign-in (and, for guests, restore-purchase)
// control on the pages a buyer lands on. Pro entitlement is never granted
// from a URL — restore works by matching the signed-in email to the purchase
// record server-side (backend/auth.mjs, shipsite_purchases.buyer_email), so
// the same Pro plan returns on any device the visitor signs in on.
type SessionState = {
  loaded: boolean;
  signedIn: boolean;
  email?: string;
  isPro?: boolean;
  googleConfigured?: boolean;
};

export default function AccountAccess({ returnPath }: { returnPath: string }) {
  const [session, setSession] = useState<SessionState>({ loaded: false, signedIn: false });
  useEffect(() => {
    let alive = true;
    fetch("/api/auth/session", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data) {
          setSession({
            loaded: true,
            signedIn: Boolean(data.signedIn),
            email: typeof data.email === "string" ? data.email : undefined,
            isPro: Boolean(data.isPro),
            googleConfigured: data.googleConfigured !== false,
          });
        } else if (alive) {
          setSession({ loaded: true, signedIn: false });
        }
      })
      .catch(() => {
        if (alive) setSession({ loaded: true, signedIn: false });
      });
    return () => {
      alive = false;
    };
  }, []);

  // Rendered before the session check resolves, too: the static page and any
  // visitor without JavaScript must still see the sign-in / restore controls
  // (they point at the same /api/auth/google/start route either way). When the
  // session comes back signed-in, this swaps to the status line below.
  const start = `/api/auth/google/start?return=${encodeURIComponent(returnPath)}`;

  if (session.signedIn) {
    return (
      <p className="account-access" role="status">
        Signed in as {session.email}.{" "}
        {session.isPro
          ? "Pro is active on this account."
          : "No Pro plan is matched to this email — sign in with the email you bought Pro with, or start Pro above."}{" "}
        <a className="account-access-signout" href="/api/auth/signout">
          Sign out
        </a>
      </p>
    );
  }

  if (session.googleConfigured === false) return null;

  return (
    <div className="account-access">
      <div className="ss-action account-access-actions">
        <a className="ss-secondary" data-shipsite-google-login href={start}>
          Sign in with Google
        </a>
        <a className="ss-secondary" data-shipsite-restore-purchase href={start}>
          Restore purchase
        </a>
      </div>
      <p className="account-access-hint">
        Bought Pro? Sign in with the email you paid with — the site matches your login to the
        purchase on its server and restores Pro automatically, on any device. No password, and the
        free tools never ask you to sign in.
      </p>
    </div>
  );
}
