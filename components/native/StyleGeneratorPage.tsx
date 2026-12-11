import LongTailGuide from "./LongTailGuide";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey } from "../../lib/citation/types";

// The style-specific generator pages (/ieee-citation-generator/,
// /harvard-citation-generator/) and the tool-variant landing
// (/citation-machine-online/). One long-tail renderer; the workbench style
// comes from the page's own route path, so the generator on each page opens
// pre-set to that style and the visitor can still switch. The citation
// machine page is a landing variant for its own search need, preset to
// APA 7 — the style most of its visitors ask for first.
const styleByRoute: Record<string, StyleKey> = {
  "/ieee-citation-generator/": "ieee",
  "/harvard-citation-generator/": "harvard",
};

export default function StyleGeneratorPage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  const workbenchStyle: StyleKey = styleByRoute[route.path] ?? "apa";
  // A page that embeds the tool closes back to its own generator, not the
  // home page's.
  const closingHref = route.path === "/citation-machine-online/" ? "#generator" : undefined;
  return (
    <LongTailGuide
      content={content}
      route={route}
      config={config}
      workbenchStyle={workbenchStyle}
      closingHref={closingHref}
    />
  );
}
