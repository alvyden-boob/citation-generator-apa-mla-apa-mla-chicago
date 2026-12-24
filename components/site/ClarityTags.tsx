"use client";

// Microsoft Clarity, mounted from the root layout beside AnalyticsTags so the
// owner's Clarity project loads on every page, alongside the GA4/GTM loaders.
// Same rules as components/site/Analytics.tsx: the id is a config value
// (lib/site-config.json analyticsTags.clarity — Shipsite keeps that key
// current from the owner's settings), it loads on the production build only,
// and the vendor bootstrap is ordinary code, never script text. Renders
// nothing; its effect appends the loader to document.head.

import { useEffect } from "react";
import { isPreviewDeployment, siteConfig } from "../../lib/site-config";

type ClarityConfig = { clarity?: string };
type ClarityStub = ((...args: unknown[]) => void) & { q?: unknown[] };

export function ClarityTags() {
  useEffect(() => {
    if (isPreviewDeployment()) return;
    const projectId = ((siteConfig.analyticsTags ?? {}) as ClarityConfig).clarity;
    if (!projectId) return;
    const win = window as Window;

    // One loader per document: the data-analytics-tag attribute is what
    // AnalyticsTags.appendLoader checks, and script[src*="clarity.ms/tag/"]
    // covers a loader any other path created, so this effect, AnalyticsTags'
    // effect and a remount of either can never install a twin.
    if (document.head.querySelector('script[data-analytics-tag="clarity"], script[src*="clarity.ms/tag/"]')) return;

    // The standard Clarity bootstrap: a queue stub on window.clarity (typing
    // declared in lib/analytics.ts and components/site/Analytics.tsx), then
    // the loader tag.
    if (!win.clarity) {
      win.clarity = function clarity(...args: unknown[]) {
        const stub = win.clarity as unknown as ClarityStub;
        stub.q = stub.q || [];
        (stub.q as unknown[]).push(args);
      };
    }
    const stub = win.clarity as unknown as ClarityStub;
    stub.q = stub.q || [];

    const script = document.createElement("script");
    script.id = "ms-clarity";
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
    script.async = true;
    script.dataset.analyticsTag = "clarity";
    document.head.appendChild(script);
  }, []);

  return null;
}
