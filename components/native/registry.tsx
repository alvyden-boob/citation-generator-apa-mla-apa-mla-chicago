import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import PricingPage from "./PricingPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import HowToCitePage from "./HowToCitePage";
import HowToCiteWebsitePage from "./HowToCiteWebsitePage";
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
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/how-to-cite/": HowToCitePage,
  "/how-to-cite/website/": HowToCiteWebsitePage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  // Owner decision orq_r1299bo51q (offer-decisions.md, newer than pricing.md's
  // "no pricing page"): the approved Pro pass gets a live /pricing page.
  // register_route refused while the frozen plan list lacks the route, so the
  // entry is hand-written against the composition contract site-config already
  // carries for /pricing/.
  "/pricing/": PricingPage,
};

