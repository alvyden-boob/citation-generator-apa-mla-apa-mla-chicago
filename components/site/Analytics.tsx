"use client";

// The owner's connected analytics (lib/site-config.json's analyticsTags),
// production builds only: each tag becomes its vendor's script, appended
// after mount so it never blocks a first paint. The preview and dev builds
// render nothing at all; no tag here sets a cookie from this site's own code.

import { useEffect } from "react";

type VendorTag = { vendor: string; id: string };

export function AnalyticsTags({ tags }: { tags: unknown }) {
  if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return null;
  const list: VendorTag[] = Array.isArray(tags)
    ? (tags as { vendor?: unknown; id?: unknown }[])
        .filter(
          (tag): tag is { vendor: string; id: string } =>
            !!tag && typeof tag.vendor === "string" && typeof tag.id === "string"
        )
        .map((tag) => ({ vendor: tag.vendor, id: tag.id }))
    : [];
  if (list.length === 0) return null;
  return <AnalyticsLoader tags={list} />;
}

function loadTag(tag: VendorTag) {
  if (document.querySelector(`script[data-analytics-vendor="${tag.vendor}"]`)) return;
  const script = document.createElement("script");
  script.async = true;
  script.dataset.analyticsVendor = tag.vendor;
  if (tag.vendor === "ga4") {
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tag.id)}`;
    script.addEventListener("load", () => {
      const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
      w.dataLayer = w.dataLayer || [];
      const gtag = (...args: unknown[]) => {
        w.dataLayer?.push(args);
      };
      w.gtag = gtag;
      gtag("js", new Date());
      gtag("config", tag.id);
    });
  } else if (tag.vendor === "plausible") {
    script.src = "https://plausible.io/js/script.js";
    script.dataset.domain = tag.id;
  } else if (tag.vendor === "cloudflare") {
    script.src = "https://static.cloudflareinsights.com/beacon.min.js";
    script.dataset.cfBeacon = JSON.stringify({ token: tag.id });
  } else if (tag.vendor === "clarity") {
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(tag.id)}`;
  } else {
    return;
  }
  document.head.appendChild(script);
}

function AnalyticsLoader({ tags }: { tags: VendorTag[] }) {
  useEffect(() => {
    for (const tag of tags) loadTag(tag);
  }, [tags]);
  return null;
}
