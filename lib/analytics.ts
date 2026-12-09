// The site's own event recorder. Every event is delivered all three ways
// (owner decision, 2026-12-07): the window.__shipsiteEvents mirror QA and the
// owner's dashboards read, the guarded vendor calls (gtag / plausible /
// clarity), and the site's Worker, which stores it in D1.

export type ShipsiteEvent = {
  name: string;
  ts: number;
  props?: Record<string, string | number | boolean | undefined>;
};

type WindowWithEvents = Window & {
  __shipsiteEvents?: ShipsiteEvent[];
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  plausible?: (name: string, options?: { props?: Record<string, unknown> }) => void;
  clarity?: (action: string, key: string, value: string) => void;
};

const MAX_MIRROR = 200;

function mirror(name: string, props?: Record<string, string | number | boolean | undefined>) {
  if (typeof window === "undefined") return;
  const w = window as WindowWithEvents;
  if (!Array.isArray(w.__shipsiteEvents)) w.__shipsiteEvents = [];
  w.__shipsiteEvents.push({ name, ts: Date.now(), props });
  if (w.__shipsiteEvents.length > MAX_MIRROR) w.__shipsiteEvents.splice(0, w.__shipsiteEvents.length - MAX_MIRROR);
}

function vendors(name: string, props: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const w = window as WindowWithEvents;
  try {
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ event: name, ...props });
    if (typeof w.gtag === "function") w.gtag("event", name, props);
  } catch { /* vendor guard: never break the tool */ }
  try {
    if (typeof w.plausible === "function") w.plausible(name, { props });
  } catch { /* vendor guard */ }
  try {
    if (typeof w.clarity === "function") w.clarity("set", name, String(props.step ?? props.where ?? name));
  } catch { /* vendor guard */ }
}

function toWorker(name: string, props: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  try {
    void fetch("/api/_site/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, props, path: window.location.pathname, ts: Date.now() }),
      keepalive: true,
    }).catch(() => { /* the tool never waits on analytics */ });
  } catch { /* fetch unavailable */ }
}

/** Record one funnel event, all three ways, best-effort. */
export function recordEvent(name: string, props?: Record<string, string | number | boolean | undefined>) {
  const clean = props ?? {};
  mirror(name, clean);
  vendors(name, clean);
  toWorker(name, clean);
}
