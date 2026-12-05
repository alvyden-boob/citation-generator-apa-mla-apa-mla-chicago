"use client";

// The owner's connected analytics (lib/site-config.json's analyticsTags),
// production builds only: each tag becomes its vendor's script, appended
// after mount so it never blocks a first paint. The preview and dev builds
// render nothing at all. Every address here is one of the vendor hosts the
// production CSP allows (scripts/csp-script-hosts.mjs); ids and the Plausible
// src come from the config, never written here, so a later id change needs
// no code change.

import { useEffect } from "react";

type AnalyticsTags = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

export function AnalyticsTags({ tags }: { tags: AnalyticsTags | null | undefined }) {
  if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return null;
  if (!tags || typeof tags !== "object") return null;
  return <AnalyticsLoader tags={tags} />;
}

function loadScript(src: string, attrs: Record<string, string> = {}) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

function AnalyticsLoader({ tags }: { tags: AnalyticsTags }) {
  useEffect(() => {
    const w = window as unknown as {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
    };

    // GA4 — gtag.js bootstrap, then the loader script.
    if (typeof tags.ga4 === "string" && tags.ga4) {
      w.dataLayer = w.dataLayer || [];
      w.gtag = function gtag() {
        w.dataLayer?.push(arguments);
      };
      w.gtag("js", new Date());
      w.gtag("config", tags.ga4);
      loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity.
    if (typeof tags.clarity === "string" && tags.clarity) {
      w.clarity =
        w.clarity ||
        function clarity(...args: unknown[]) {
          (w.clarity!.q = w.clarity!.q || []).push(args);
        };
      loadScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager — dataLayer gtm.start, then the container script.
    if (typeof tags.gtm === "string" && tags.gtm) {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics.
    if (typeof tags.cloudflare === "string" && tags.cloudflare) {
      loadScript("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible — src read from the config (self-hosted or plausible.io).
    if (tags.plausible && typeof tags.plausible.src === "string" && tags.plausible.src) {
      loadScript(tags.plausible.src, {
        "data-domain": typeof tags.plausible.domain === "string" ? tags.plausible.domain : "",
      });
    }
  }, [tags]);
  return null;
}
