import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import Apa7thGenGeneratorPage from "./Apa7thGenGeneratorPage";
import AboutPage from "./AboutPage";
import StyleGeneratorPage from "./StyleGeneratorPage";
import ContactPage from "./ContactPage";
import LegalPage from "./LegalPage";
import CiteSourcesGuidePage from "./CiteSourcesGuidePage";
import GuidePage from "./GuidePage";
import SourceGuidePage from "./SourceGuidePage";
import PricingPage from "./PricingPage";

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
  "/apa-7th-gen-citation-generator/": Apa7thGenGeneratorPage,
  "/apa-format-citation-generator/": StyleGeneratorPage,
  "/bibtex-generator/": StyleGeneratorPage,
  "/about/": AboutPage,
  "/book-citation-generator/": StyleGeneratorPage,
  "/citation-generator-no-ads/": StyleGeneratorPage,
  "/citation-machine-online/": StyleGeneratorPage,
  "/contact/": ContactPage,
  "/cookies/": LegalPage,
  "/doi-citation-generator/": StyleGeneratorPage,
  "/harvard-citation-generator/": StyleGeneratorPage,
  "/how-to-cite/": CiteSourcesGuidePage,
  "/how-to-cite/apa-access-date/": GuidePage,
  "/how-to-cite/apa-in-text-citation-period/": GuidePage,
  "/how-to-cite/bluebook/": GuidePage,
  "/how-to-cite/mla-citation-structure/": GuidePage,
  "/how-to-cite/movie/": SourceGuidePage,
  "/how-to-cite/news-article-citation/": SourceGuidePage,
  "/how-to-cite/thesis/": SourceGuidePage,
  "/how-to-cite/website/": GuidePage,
  "/how-to-cite/youtube-video/": SourceGuidePage,
  "/ieee-citation-generator/": StyleGeneratorPage,
  "/pricing/": PricingPage,
  "/privacy/": LegalPage,
  "/refund/": LegalPage,
  "/terms/": LegalPage,
};

