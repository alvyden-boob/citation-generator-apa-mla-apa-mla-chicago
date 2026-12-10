import LongTailGuide from "./LongTailGuide";
import type { PageContent } from "../../lib/content";
import type { SiteConfig } from "../../lib/site-config";

// The source-type guides under /how-to-cite/ (youtube-video, movie,
// news-article-citation, thesis): the same long-tail reading page, with the
// worked examples carried entirely in the page's own content JSON. No
// embedded workbench; the one primary call leads to the tool on the home
// page.
export default function SourceGuidePage({
  content,
  route,
  config,
}: {
  content: PageContent;
  route: { path: string; lastModified?: string };
  config: SiteConfig;
}) {
  return <LongTailGuide content={content} route={route} config={config} />;
}
