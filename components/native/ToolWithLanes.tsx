"use client";

// The tool block with its lane switcher (owner rules orq_r1gu86881a +
// orq_r50pjfh1pl): the single generator is the default and the whole first
// screen; the Pro bulk entry is a secondary tab rendered by the host at the
// end of the tool section — below the tool card, its lede and its calls to
// action — never above or beside the tool. The host passes the section's
// below-the-tool content (lede, CTAs, transparency row) as children so the
// switcher lands after them, and switching to the bulk lane scrolls the tool
// back into view, since the switcher sits at the section's end. While the
// bulk lane is open the workbench renders the switcher in-frame at the top,
// so the way back is always in view.

import { useState } from "react";
import type { ReactNode } from "react";
import { CitationWorkbench } from "./CitationWorkbench";
import { LaneTabs } from "./LaneTabs";
import type { UiStrings } from "../../lib/ui-strings";

export function ToolWithLanes({
  strings,
  initialStyle,
  initialSourceType,
  scrollTargetId,
  children,
}: {
  strings: UiStrings;
  initialStyle?: Parameters<typeof CitationWorkbench>[0]["initialStyle"];
  initialSourceType?: Parameters<typeof CitationWorkbench>[0]["initialSourceType"];
  /** The host tool-section's id, used to scroll the tool into view when the
      bulk lane opens from the switcher at the section's end. */
  scrollTargetId?: string;
  children?: ReactNode;
}) {
  const [lane, setLaneState] = useState<"single" | "bulk">("single");
  const setLane = (next: "single" | "bulk") => {
    setLaneState(next);
    if (next === "bulk" && typeof document !== "undefined") {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const target =
        (scrollTargetId ? document.getElementById(scrollTargetId) : null) ??
        document.getElementById("bulk-panel");
      target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  };
  return (
    <>
      <CitationWorkbench
        strings={strings}
        initialStyle={initialStyle}
        initialSourceType={initialSourceType}
        lane={lane}
        onLaneChange={setLane}
      />
      {children}
      {lane === "single" && <LaneTabs strings={strings} lane={lane} onLaneChange={setLane} />}
    </>
  );
}
