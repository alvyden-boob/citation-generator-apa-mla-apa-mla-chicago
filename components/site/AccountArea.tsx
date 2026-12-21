"use client";

// The header's account slot. Renders once the session check has answered:
//  - Google sign-in configured and signed out: a visible "Sign in" action
//    carrying [data-shipsite-google-login] that starts the Worker's own
//    Google OAuth flow and returns to the page the visitor is on.
//  - Signed in: the verified email, a Pro chip when the purchase matches,
//    and a sign-out link.
//  - Sign-in not configured on the Worker (no GOOGLE_CLIENT_ID/SECRET): the
//    slot stays empty — free use never requires an account.
import { useEffect, useState } from "react";

type SessionState = {
  signedIn: boolean;
  email?: string;
  isPro?: boolean;
  googleConfigured?: boolean;
};

export default function AccountArea() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(null);

  useEffect(() => {
    setReturnTo(`${window.location.pathname}${window.location.search}` || "/");
    fetch("/api/auth/session", { headers: { accept: "application/json" } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: SessionState | null) => {
        if (data) setSession(data);
      })
      .catch(() => {});
  }, []);

  if (!session) return null;
  if (session.signedIn) {
    return (
      <div className="header-account" data-shipsite-account>
        <span className="account-email">{session.email}</span>
        {session.isPro ? <span className="pro-chip">Pro</span> : null}
        <a className="account-signout" href="/api/auth/signout">
          Sign out
        </a>
      </div>
    );
  }
  if (session.googleConfigured !== true || !returnTo) return null;
  return (
    <div className="header-account" data-shipsite-account>
      <a
        className="btn-outline header-login"
        data-shipsite-google-login
        href={`/api/auth/google/start?return=${encodeURIComponent(returnTo)}`}
      >
        Sign in
      </a>
    </div>
  );
}
