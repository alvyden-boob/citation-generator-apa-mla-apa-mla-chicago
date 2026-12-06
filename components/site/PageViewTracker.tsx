"use client";

// One anonymous page_view per page open, through the site's one event helper
// (lib/analytics.ts). No sid: this site keeps no consent mechanism and no
// visitor ids, so every event stays anonymous (owner-accounts.md, Analytics).

import { useEffect } from "react";
import { recordEvent } from "../../lib/analytics";

export function PageViewTracker() {
  useEffect(() => {
    // Entrance: the first page view of this browser tab, or a landing from
    // another host (owner-accounts.md, Events) — this is how the owner counts
    // visits. Session-only flag, no visitor id.
    let entrance = document.referrer ? new URL(document.referrer).host !== window.location.host : true;
    try {
      if (!sessionStorage.getItem("page-view-seen")) entrance = true;
      sessionStorage.setItem("page-view-seen", "1");
    } catch {
      // storage unavailable (private mode): the referrer check above still applies
    }
    recordEvent("page_view", { entrance });
  }, []);
  return null;
}
