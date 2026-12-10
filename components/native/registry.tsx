import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import LegalPage from "./LegalPage";
import GuidePage from "./GuidePage";
import CiteSourcesGuidePage from "./CiteSourcesGuidePage";
import StyleToolPage from "./StyleToolPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/privacy/": LegalPage,
  "/terms/": LegalPage,
  "/how-to-cite/website/": GuidePage,
  "/ieee-citation-generator/": (props) => (
    <StyleToolPage
      {...props}
      presetStyle="ieee"
      tintWord="IEEE"
      related={
        <>
          Need Harvard's author–date style instead? The{" "}
          <a href="/harvard-citation-generator/">Harvard Citation Generator</a> works the same way, preset to
          Harvard, and the{" "}
          <a href="/how-to-cite/">beginner's guide</a> explains when a citation is required at all.
        </>
      }
    />
  ),
  "/harvard-citation-generator/": (props) => (
    <StyleToolPage
      {...props}
      presetStyle="harvard"
      tintWord="Harvard"
      related={
        <>
          Working in a numbered engineering style? The{" "}
          <a href="/ieee-citation-generator/">IEEE Citation Generator</a> is preset to IEEE, and the{" "}
          <a href="/how-to-cite/website/">website citation guide</a> breaks down the fields a web source needs.
        </>
      }
    />
  ),
  "/how-to-cite/youtube-video/": GuidePage,
  "/how-to-cite/movie/": GuidePage,
  "/how-to-cite/news-article-citation/": GuidePage,
  "/how-to-cite/thesis/": GuidePage,
  "/how-to-cite/": CiteSourcesGuidePage,
};

