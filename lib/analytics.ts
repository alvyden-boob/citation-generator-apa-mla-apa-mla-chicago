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
    clarity?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
    plausible?: (name: string, options?: { props?: Record<string, string | number | boolean> }) => void;
    __shipsiteEvents?: Array<{ name: string; path: string; props: EventProps; at: number }>;
  }
}

export function recordEvent(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const cleanProps = Object.fromEntries(
    Object.entries(props).filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
  );
  const body = JSON.stringify({
    name,
    path: window.location.pathname,
    props: cleanProps,
  });
  // First way: the in-memory mirror, read by diagnostics and QA on both the
  // preview and production, capped so a long session cannot grow it.
  try {
    const mirror = (window.__shipsiteEvents = window.__shipsiteEvents ?? []);
    mirror.push({ name, path: window.location.pathname, props: cleanProps, at: Date.now() });
    if (mirror.length > 200) mirror.splice(0, mirror.length - 200);
  } catch {
    // a frozen mirror never stops the event
  }
  // Second way: the vendor tags the site carries, each guarded so a missing
  // tag never bothers the visitor. Clarity gets the event and the funnel step,
  // so its recordings can be found by what the visitor did.
  try {
    window.clarity?.("event", name);
    window.clarity?.("set", "funnel_step", name);
  } catch {
    // clarity not loaded
  }
  try {
    window.gtag?.("event", name, cleanProps);
  } catch {
    // gtag not loaded
  }
  try {
    window.plausible?.(name, { props: cleanProps });
  } catch {
    // plausible not loaded
  }
  // Third way: the site's own Worker route into D1, best-effort.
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
