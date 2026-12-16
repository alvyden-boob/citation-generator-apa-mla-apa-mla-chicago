"use client";

// The contact page's form: the site's one way for a visitor to write to the
// owner. It posts JSON to the site's own Worker (/api/_site/contact), which
// stores the message in its D1 table and answers ok; the status line under
// the button says whether the message was stored. Every word comes from
// lib/ui-strings.ts via props.

import { useState, type FormEvent } from "react";
import type { UiStrings } from "../../lib/ui-strings";

type SendState = "idle" | "sending" | "sent" | "invalid" | "error";

export function ContactForm({ strings: s }: { strings: UiStrings }) {
  const [sendState, setSendState] = useState<SendState>("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
      setSendState("invalid");
      return;
    }
    setSendState("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, message, path: window.location.pathname }),
      });
      if (response.ok) {
        setSendState("sent");
        form.reset();
      } else {
        setSendState("error");
      }
    } catch {
      setSendState("error");
    }
  }

  const statusText =
    sendState === "sent"
      ? s.contactStatusSent
      : sendState === "invalid"
        ? s.contactStatusInvalid
        : sendState === "error"
          ? s.contactStatusError
          : "";
  const statusKind = sendState === "sent" ? "ok" : sendState === "idle" || sendState === "sending" ? "quiet" : "error";

  return (
    <form className="contact-form" data-shipsite-contact onSubmit={handleSubmit} noValidate>
      <div className="form-grid">
        <div className="form-row">
          <label className="field-label" htmlFor="contact-name">
            {s.contactNameLabel}
          </label>
          <input className="form-input" id="contact-name" name="name" type="text" autoComplete="name" />
        </div>
        <div className="form-row">
        <label className="field-label" htmlFor="contact-email">
          {s.contactEmailLabel}
        </label>
        <input
          className="form-input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={s.contactEmailPlaceholder}
        />
        </div>
      </div>
      <div className="form-row">
        <label className="field-label" htmlFor="contact-message">
          {s.contactMessageLabel}
        </label>
        <textarea
          className="form-input form-textarea"
          id="contact-message"
          name="message"
          rows={6}
          required
          placeholder={s.contactMessagePlaceholder}
        />
      </div>
      <div className="contact-actions">
        <button className="btn-primary" type="submit" disabled={sendState === "sending"}>
          {sendState === "sending" ? s.contactStatusSending : s.contactSubmit}
        </button>
      </div>
      <p className="form-status" data-shipsite-status role="status" aria-live="polite" data-kind={statusKind}>
        {statusText}
      </p>
      <p className="form-note">{s.contactPrivacyNote}</p>
    </form>
  );
}
