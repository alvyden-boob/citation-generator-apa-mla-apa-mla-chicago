// The site's one event helper. Everything the site records about its own
// funnel goes through recordEvent: anonymous first-party events to the site's
// own Worker (/api/_site/events), which keeps them in its D1 shipsite_events
// table. No visitor id, no cookie, no third party. Delivery is best-effort by
// design: three ways, so a page unloading never loses the event and a failed
// send never bothers the visitor.

export type EventProps = Record<string, string | number | boolean | undefined>;

const EVENTS_ENDPOINT = "/api/_site/events";

declare global {
  interface Window {
    // The helper's in-page mirror (owner-accounts.md "Events", way 1): every
    // event the page records lands here as {name, path, at}, preview and
    // production, so Studio's data view and QA can read the funnel live.
    __shipsiteEvents?: Array<{ name: string; path: string; at: string }>;
    // The analytics platforms the page loads (components/site/AnalyticsTags,
    // production builds only): each forward below is a no-op where the tag
    // is absent, which keeps way 2 naturally production-only.
    gtag?: (...args: unknown[]) => void;
    plausible?: (name: string, options?: { props?: Record<string, string | number | boolean> }) => void;
    clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

export function recordEvent(name: string, path: string, at: string): void;
export function recordEvent(name: string, props?: EventProps): void;
export function recordEvent(name: string, propsOrPath: EventProps | string = {}, atArg?: string): void {
  if (typeof window === "undefined") return;
  // Overload kept private: the site always calls (name, props).
  const props: EventProps = typeof propsOrPath === "string" ? {} : propsOrPath;
  const path = typeof propsOrPath === "string" ? propsOrPath : window.location.pathname;
  const at = atArg ?? new Date().toISOString();
  const clean = Object.fromEntries(
    Object.entries(props).filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
  );

  // Way 1: the in-page mirror, on preview and production.
  try {
    if (!Array.isArray(window.__shipsiteEvents)) window.__shipsiteEvents = [];
    if (window.__shipsiteEvents.length < 200) {
      window.__shipsiteEvents.push({ name, path, at });
    }
  } catch {
    // the mirror never bothers the visitor
  }

  // Way 2: forward to every analytics platform the page loads.
  try {
    window.gtag?.("event", name, clean);
  } catch {
    // best-effort
  }
  try {
    window.plausible?.(name, { props: clean });
  } catch {
    // best-effort
  }
  try {
    if (typeof window.clarity === "function") {
      window.clarity("event", name);
      window.clarity("set", "funnel_step", name);
    }
  } catch {
    // best-effort
  }

  // Way 3: the site's own Worker keeps it in D1.
  const body = JSON.stringify({ name, path, props: clean });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon(EVENTS_ENDPOINT, new Blob([body], { type: "application/json" }))) return;
    }
  } catch {
    // fall through to fetch
  }
  fetch(EVENTS_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    keepalive: true,
  })
    .then((response) => {
      response.body?.cancel().catch(() => {});
    })
    .catch(() => {});
}

// One in-memory attempt id per visitor attempt: task_start, task_complete and
// task_error of the same attempt carry it, so the funnel rows join.
export function newAttemptId(): string {
  return `att_${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16).slice(-4)}`;
}
