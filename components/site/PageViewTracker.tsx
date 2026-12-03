"use client";

// One anonymous page_view per page open, through the site's one event helper
// (lib/analytics.ts). No sid: this site keeps no consent mechanism and no
// visitor ids, so every event stays anonymous (owner-accounts.md, Analytics).

import { useEffect } from "react";
import { recordEvent } from "../../lib/analytics";

export function PageViewTracker() {
  useEffect(() => {
    // Entrance: the first page view of this browser tab (sessionStorage is
    // per-tab, so a new tab starts empty), or any view arriving from another
    // host. The props land on the event route for the funnel read.
    let entrance = false;
    try {
      const referrer = document.referrer ? new URL(document.referrer).host : null;
      entrance = referrer !== location.host;
    } catch {
      entrance = true;
    }
    if (!entrance) {
      try {
        if (!sessionStorage.getItem("page_view_seen")) {
          entrance = true;
          sessionStorage.setItem("page_view_seen", "1");
        }
      } catch {
        // Storage blocked: the referrer check above already answered.
      }
    }
    recordEvent("page_view", entrance ? { entrance: true } : {});
  }, []);
  return null;
}
