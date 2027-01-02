import LongTailGuide from "./LongTailGuide";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";
import type { StyleKey } from "../../lib/citation/types";

// The APA 7th gen variant page (/apa-7th-gen-citation-generator/). It serves
// the "apa 7th gen citation generator" search wording — "7th gen" is how many
// course pages and forums shorten "7th edition" — and opens the same browser
// workbench the style generator family uses, preset to APA 7. The approved
// /apa-format-citation-generator/ page keeps its own "APA format" keyword
// untouched: this page claims only the generation/edition variant phrasing
// and links to that page and the home generator instead of rewording either.
export default function Apa7thGenGeneratorPage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  const workbenchStyle: StyleKey = "apa";
  return (
    <LongTailGuide
      content={content}
      route={route}
      config={config}
      workbenchStyle={workbenchStyle}
    />
  );
}
