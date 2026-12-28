// Shared reaction for the site's "Open the generator" calls to action whose
// href ends in "#tool" (finding chg_ux_bc626d669fe766ec): a plain anchor jump
// gave no visible reaction, so visitors read the button as dead. Same-page
// anchors now smooth-scroll to the tool section and put the caret in the
// source input; cross-page links keep their navigation, and the page that
// loads with the #tool hash focuses the input itself (ToolHashFocus).

export const TOOL_SECTION_ID = "tool";
export const TOOL_INPUT_ID = "input-source";

function normalizePath(path: string): string {
  if (!path || path === "/") return "/";
  const trimmed = path.endsWith("/") ? path.slice(0, -1) : path;
  return trimmed === "" ? "/" : trimmed;
}

// Moves the caret into the tool's source input without moving the page
// (the smooth scroll is already running); text fields show :focus-visible
// whenever they hold focus, so the outline is visible.
export function focusToolInput(): void {
  const input = document.getElementById(TOOL_INPUT_ID);
  if (input) input.focus({ preventScroll: true });
}

export function scrollToTool(): void {
  document
    .getElementById(TOOL_SECTION_ID)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}

// The shared onClick for #tool anchors. Links to the current page take the
// smooth-scroll + focus reaction; cross-page links (/#tool from a guide,
// header on another route) keep the browser's navigation, and the loaded
// page focuses the input when its hash is #tool.
export function handleToolAnchorClick(event: {
  preventDefault(): void;
  currentTarget: HTMLAnchorElement;
}): void {
  const href = event.currentTarget.getAttribute("href") ?? "";
  if (!href.endsWith("#tool")) return;
  const targetPath = normalizePath(href.slice(0, -"#tool".length) || "/");
  if (targetPath !== normalizePath(window.location.pathname)) return;
  event.preventDefault();
  scrollToTool();
  focusToolInput();
}

// Run on mount (ToolHashFocus): the browser has already jumped to #tool on
// load — put the caret in the input once the page has settled.
export function focusToolInputOnHashLoad(): void {
  if (window.location.hash !== "#tool") return;
  window.setTimeout(focusToolInput, 400);
}
