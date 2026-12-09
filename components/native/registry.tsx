import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ApaCitationGeneratorPage from "./ApaCitationGeneratorPage";
import ChicagoCitationGeneratorPage from "./ChicagoCitationGeneratorPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import HowToCitePage from "./HowToCitePage";
import HowToCiteWebsitePage from "./HowToCiteWebsitePage";
import MlaCitationGeneratorPage from "./MlaCitationGeneratorPage";
import PrivacyPage from "./PrivacyPage";
import TermsPage from "./TermsPage";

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
  "/apa-citation-generator/": ApaCitationGeneratorPage,
  "/chicago-citation-generator/": ChicagoCitationGeneratorPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/how-to-cite/": HowToCitePage,
  "/how-to-cite/website/": HowToCiteWebsitePage,
  "/mla-citation-generator/": MlaCitationGeneratorPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
};

