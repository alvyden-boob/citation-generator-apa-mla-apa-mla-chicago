import LongTailGuide from "./LongTailGuide";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey, SourceTypeKey } from "../../lib/citation/types";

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

// The book page presets the same engine's source-type select to "book" (the
// engine's ISBN lookup covers it); every other page in the family keeps the
// workbench's own "journal" default.
const sourceTypeByRoute: Record<string, SourceTypeKey> = {
  "/apa-website-citation-generator/": "website",
  "/book-citation-generator/": "book",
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
  const workbenchSourceType = sourceTypeByRoute[route.path];
  // The citation machine page's approved copy names its questions section
  // "FAQ"; the other tool pages keep the shared heading.
  const faqHeading = route.path === "/citation-machine-online/" ? "FAQ" : undefined;
  // A page that embeds the tool closes back to its own generator; LongTailGuide
  // defaults the closing action to "#generator" whenever it embeds the workbench.
  return (
    <LongTailGuide
      content={content}
      route={route}
      config={config}
      workbenchStyle={workbenchStyle}
      workbenchSourceType={workbenchSourceType}
      faqHeading={faqHeading}
    />
  );
}
