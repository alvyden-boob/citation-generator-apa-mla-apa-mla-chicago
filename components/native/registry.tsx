import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import LegalPage from "./LegalPage";
import GuidePage from "./GuidePage";
import CiteSourcesGuidePage from "./CiteSourcesGuidePage";
import StyleGeneratorPage from "./StyleGeneratorPage";
import SourceGuidePage from "./SourceGuidePage";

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
  "/apa-in-text-citation-before-period/": GuidePage,
  "/how-to-cite/": CiteSourcesGuidePage,
  "/ieee-citation-generator/": StyleGeneratorPage,
  "/harvard-citation-generator/": StyleGeneratorPage,
  "/citation-machine-online/": StyleGeneratorPage,
  "/how-to-cite/youtube-video/": SourceGuidePage,
  "/how-to-cite/movie/": SourceGuidePage,
  "/how-to-cite/news-article-citation/": SourceGuidePage,
  "/how-to-cite/thesis/": SourceGuidePage,
};

