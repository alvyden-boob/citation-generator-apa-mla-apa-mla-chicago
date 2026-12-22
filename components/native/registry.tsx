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
import PricingPage from "./PricingPage";
import AboutPage from "./AboutPage";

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
  "/pricing/": PricingPage,
  "/about/": AboutPage,
  "/privacy/": LegalPage,
  "/terms/": LegalPage,
  "/how-to-cite/website/": GuidePage,
  "/how-to-cite/": CiteSourcesGuidePage,
  "/ieee-citation-generator/": StyleGeneratorPage,
  "/harvard-citation-generator/": StyleGeneratorPage,
  "/citation-machine-online/": StyleGeneratorPage,
  "/citation-generator-no-ads/": StyleGeneratorPage,
  "/book-citation-generator/": StyleGeneratorPage,
  "/doi-citation-generator/": StyleGeneratorPage,
  "/how-to-cite/youtube-video/": SourceGuidePage,
  "/how-to-cite/movie/": SourceGuidePage,
  "/how-to-cite/news-article-citation/": SourceGuidePage,
  "/how-to-cite/thesis/": SourceGuidePage,
  "/how-to-cite/mla-citation-structure/": GuidePage,
  "/how-to-cite/apa-access-date/": GuidePage,
  "/how-to-cite/bluebook/": GuidePage,
};

