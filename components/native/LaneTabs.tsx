"use client";

// The workbench's lane switcher (owner rule orq_r50pjfh1pl: the Pro bulk
// entry is a secondary tab that never occupies the tool's first screen).
// The host page renders it at the end of the tool section while the single
// lane is open; the workbench renders the in-frame variant at the top of the
// tool grid while the bulk lane is open. Exactly one switcher is in the page
// at a time, so there are never duplicate controls.

import type { UiStrings } from "../../lib/ui-strings";

export function LaneTabs({
  strings: t,
  lane,
  onLaneChange,
  variant,
}: {
  strings: UiStrings;
  lane: "single" | "bulk";
  onLaneChange: (lane: "single" | "bulk") => void;
  /** "inframe": rendered at the top of the tool grid while bulk is open. */
  variant?: "inframe";
}) {
  return (
    <div
      className={"lane-row" + (variant === "inframe" ? " lane-row-inframe" : "")}
      role="tablist"
      aria-label={t.bulkLaneLabel}
    >
      <button
        type="button"
        id="lane-tab-single"
        className={"lane-tab" + (lane === "single" ? " is-active" : "")}
        role="tab"
        aria-selected={lane === "single"}
        aria-controls="single-panel"
        data-lane-tab="single"
        onClick={() => onLaneChange("single")}
      >
        {t.bulkTabSingle}
      </button>
      <button
        type="button"
        id="lane-tab-bulk"
        className={"lane-tab" + (lane === "bulk" ? " is-active" : "")}
        role="tab"
        aria-selected={lane === "bulk"}
        aria-controls="bulk-panel"
        data-lane-tab="bulk"
        onClick={() => onLaneChange("bulk")}
      >
        {t.bulkTabBulk}
        <span className="lane-pro-mark">{t.bulkTabProMark}</span>
      </button>
    </div>
  );
}
