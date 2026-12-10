"use client";

import { useEffect } from "react";
import { recordEvent } from "@/lib/analytics";

export default function PageViewTracker({ path }: { path: string }) {
  useEffect(() => {
    void recordEvent("page_view", { path });
  }, [path]);
  return null;
}
