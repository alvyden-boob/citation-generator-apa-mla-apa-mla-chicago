"use client";

// Client wrappers around lib/focus-tool.ts for pages rendered as server
// components (server pages cannot pass onClick handlers directly).

import { useEffect, type ReactNode } from "react";
import { focusToolInputOnHashLoad, handleToolAnchorClick } from "../../lib/focus-tool";

export function ToolAnchor({
  className,
  href,
  children,
}: {
  className?: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <a className={className} href={href} onClick={handleToolAnchorClick}>
      {children}
    </a>
  );
}

// Mount once on the page that owns #tool (the home page): focuses the tool's
// source input when the page was opened with the #tool hash.
export function ToolHashFocus() {
  useEffect(() => {
    focusToolInputOnHashLoad();
  }, []);
  return null;
}
