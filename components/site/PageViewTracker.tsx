"use client";

// One anonymous page_view per page open, through the site's one event helper
// (lib/analytics.ts). No sid: this site keeps no consent mechanism and no
// visitor ids, so every event stays anonymous (owner-accounts.md, Analytics).

import { useEffect } from "react";
import { recordEvent } from "../../lib/analytics";

export function PageViewTracker() {
  useEffect(() => {
    recordEvent("page_view", {});
  }, []);
  return null;
}
