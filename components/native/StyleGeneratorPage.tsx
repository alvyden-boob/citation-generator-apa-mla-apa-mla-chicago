import LongTailGuide from "./LongTailGuide";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey } from "../../lib/citation/types";

// /ieee-citation-generator/ and /harvard-citation-generator/: the two
// style-specific generator pages. One long-tail renderer; the workbench
// style comes from the page's own route path, so the generator on each page
// opens pre-set to that style and the visitor can still switch.
export default function StyleGeneratorPage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  const workbenchStyle: StyleKey = route.path.startsWith("/ieee") ? "ieee" : "harvard";
  return <LongTailGuide content={content} route={route} config={config} workbenchStyle={workbenchStyle} />;
}
