"use client";

// The contact form: the site's own way for a visitor to reach the owner.
// Posts to the site's Worker, which stores the message in D1 and answers
// with whether it was stored; the status line says so.

import { useState } from "react";
import type { UiStrings } from "@/lib/ui-strings";

export default function ContactForm({ strings }: { strings: UiStrings }) {
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");
  const [status, setStatus] = useState(strings.contactStatusIdle);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "");
    setState("sending");
    setStatus(strings.contactSending);
    try {
      const answer = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(data.get("name") ?? ""),
          email,
          message: String(data.get("message") ?? ""),
          path: window.location.pathname,
        }),
      });
      const body = (await answer.json()) as { ok?: boolean };
      if (answer.ok && body.ok) {
        setState("done");
        setStatus(strings.contactThanks.replace("{email}", email));
        form.reset();
      } else {
        setState("failed");
        setStatus(strings.contactFail);
      }
    } catch {
      setState("failed");
      setStatus(strings.contactFail);
    }
  };

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={(event) => { void submit(event); }}>
      <label className="gen-field">
        <span>{strings.contactName}</span>
        <input className="gen-input" type="text" name="name" autoComplete="name" />
      </label>
      <label className="gen-field">
        <span>{strings.contactEmail}</span>
        <input className="gen-input" type="email" name="email" required autoComplete="email" />
      </label>
      <label className="gen-field">
        <span>{strings.contactMessage}</span>
        <textarea className="gen-input" name="message" rows={6} required />
      </label>
      <button type="submit" className="btn btn-primary" disabled={state === "sending"} aria-busy={state === "sending"}>
        {state === "sending" ? strings.contactSending : strings.contactSend}
      </button>
      <p className="contact-status" data-shipsite-status role="status" aria-live="polite">{status}</p>
    </form>
  );
}
