"use client";

// The owner's connected measurement, from lib/site-config.json's analyticsTags
// (key analyticsTags). Shipsite keeps that key current from the owner's
// settings, so an id change never needs a code change: this component only
// reads it. It renders nothing; its effect appends each vendor's loader to
// document.head — on the production build only (NEXT_PUBLIC_BUILD_ENV=production),
// never on a preview. Each vendor loads only when its key is there, and every
// vendor bootstrap is ordinary code, never script text.

import { useEffect } from "react";
import { isPreviewDeployment, siteConfig } from "../../lib/site-config";

type AnalyticsTagsConfig = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

type DataLayerEntry = Record<string, unknown>;
type ClarityStub = ((...args: unknown[]) => void) & { q?: unknown[] };

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
  }
}

// One loader per vendor per document, marked so a remount never appends a twin.
function appendLoader(src: string, vendor: string, attrs: Record<string, string> = {}): void {
  if (document.head.querySelector(`script[data-analytics-tag="${vendor}"]`)) return;
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  script.dataset.analyticsTag = vendor;
  for (const [name, value] of Object.entries(attrs)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

export function AnalyticsTags() {
  useEffect(() => {
    if (isPreviewDeployment()) return;
    const tags = (siteConfig.analyticsTags ?? {}) as AnalyticsTagsConfig;
    const win = window as Window;

    // GA4 (gtag.js): the vendor's bootstrap as ordinary code, then its loader.
    if (tags.ga4) {
      win.dataLayer = win.dataLayer || [];
      win.gtag = win.gtag || function gtag() {
        (win.dataLayer as DataLayerEntry[]).push(arguments as unknown as DataLayerEntry);
      };
      win.gtag("js", new Date());
      win.gtag("config", tags.ga4);
      appendLoader(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`, "ga4");
    }

    // Microsoft Clarity.
    if (tags.clarity) {
      win.clarity = win.clarity || function clarity() {
        const stub = win.clarity as unknown as ClarityStub;
        stub.q = stub.q || [];
        (stub.q as unknown[]).push(arguments);
      };
      appendLoader(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`, "clarity");
    }

    // Google Tag Manager.
    if (tags.gtm) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      appendLoader(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`, "gtm");
    }

    // Cloudflare Web Analytics: the beacon carries the token as its attribute.
    if (tags.cloudflare) {
      appendLoader("https://static.cloudflareinsights.com/beacon.min.js", "cloudflare", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: its src and domain come from the config, never written here.
    if (tags.plausible?.src) {
      const attrs: Record<string, string> = {};
      if (tags.plausible.domain) attrs["data-domain"] = tags.plausible.domain;
      appendLoader(tags.plausible.src, "plausible", attrs);
    }
  }, []);

  return null;
}
