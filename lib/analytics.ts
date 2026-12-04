// The site's one event helper. Everything the site records about its own
// funnel goes through recordEvent: anonymous first-party events to the site's
// own Worker (/api/_site/events), which keeps them in its D1 shipsite_events
// table. No visitor id, no cookie, no third party. Delivery is best-effort by
// design: three ways, so a page unloading never loses the event and a failed
// send never bothers the visitor.

export type EventProps = Record<string, string | number | boolean | undefined>;

const EVENTS_ENDPOINT = "/api/_site/events";

export function recordEvent(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify({
    name,
    path: window.location.pathname,
    props: Object.fromEntries(
      Object.entries(props).filter((entry): entry is [string, string | number | boolean] => entry[1] !== undefined)
    ),
  });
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

// One recording per page load, for funnel steps that happen once when a
// surface becomes visible or a flow confirms (a paywall shown, a checkout
// completed). The guard is in-memory on the page: a reload starts a fresh
// page load and may record again.
const onceKeys = typeof window === "undefined" ? null : new Set<string>();

export function recordEventOnce(name: string, key: string, props: EventProps = {}): void {
  if (!onceKeys || onceKeys.has(key)) return;
  onceKeys.add(key);
  recordEvent(name, props);
}
