"use client";

// The site's shared chrome: header and footer every page renders, plus the
// skip link. All words come from lib/ui-strings.ts; routes, nav links, footer
// groups and the brand come from lib/site-config.json. On a phone the nav
// collapses into one menu button whose panel sits under the bar.

import { useState } from "react";
import { usePathname } from "next/navigation";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";
import { PageViewTracker } from "./PageViewTracker";
import { AccountArea } from "../AccountArea";

type NavLink = { label: string; href: string };

function normalizePath(path: string): string {
  if (!path) return "/";
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

// The full brand line is long; the wordmark shows the part before the
// em-dash ("Citation Generator (APA/MLA)") and the whole line stays the
// link's accessible name.
function shortBrand(name: string): string {
  const cut = name.indexOf(" — ");
  return cut > 0 ? name.slice(0, cut) : name;
}

function BrandMark({ config }: { config: SiteConfig }) {
  return (
    <a className="brand" href="/" aria-label={config.brandName}>
      {config.brandLogo ? (
        <img src={config.brandLogo} alt="" width={28} height={28} />
      ) : null}
      <span className="brand-name">{shortBrand(config.brandName)}</span>
    </a>
  );
}

function navItems(links: NavLink[] | undefined, here: string) {
  return (links ?? []).map((link) => {
    const target = normalizePath(link.href.split("#")[0] || "/");
    const current = target === here;
    return { link, current };
  });
}

export function SkipLink({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  return (
    <a className="skip-link" href="#main">
      {t.skipToContent}
    </a>
  );
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const t = uiStringsFor(config.language);
  const [menuOpen, setMenuOpen] = useState(false);
  // aria-current must not depend on each page passing currentPath: the
  // router's own path is the source of truth; the prop only overrides it.
  const pathname = usePathname();
  const here = normalizePath(currentPath ?? pathname ?? "/");
  const items = navItems(config.nav, here);

  return (
    <header className="site-header">
      <div className="shell header-row">
        <BrandMark config={config} />
        <nav className="site-nav" aria-label={t.navAriaLabel}>
          <ul className="nav-list">
            {items.map(({ link, current }) => (
              <li key={link.href}>
                <a href={link.href} aria-current={current ? "page" : undefined}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a className="btn-outline header-action" href="/#tool">
          {t.headerAction}
        </a>
        {/* The account control at the header's right end (Owner,
            2026-12-04: "Sign-in usually sits at the top right"). The slot
            wrapper lets the phone rule hide the whole control without
            fighting the kit's inline display style. */}
        <div className="header-account-slot">
          <AccountArea className="header-account" />
        </div>
        <button
          type="button"
          className="menu-btn"
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            {menuOpen ? (
              <path
                d="M2.5 2.5l11 11M13.5 2.5l-11 11"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            ) : (
              <path
                d="M1.5 4h13M1.5 8h13M1.5 12h13"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            )}
          </svg>
          <span>{menuOpen ? t.menuClose : t.menuOpen}</span>
        </button>
      </div>
      {/* Always in the DOM (aria-controls target); hidden until toggled. */}
      <nav
        className={menuOpen ? "menu-panel" : "menu-panel menu-panel-hidden"}
        id="site-menu"
        aria-label={t.navAriaLabel}
        hidden={!menuOpen}
      >
          <ul className="menu-list">
            {items.map(({ link, current }) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  aria-current={current ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <a className="btn-primary menu-action" href="/#tool" onClick={() => setMenuOpen(false)}>
            {t.headerAction}
          </a>
          <AccountArea layout="list" />
      </nav>
    </header>
  );
}

export function SiteFooter({
  config,
  updated,
}: {
  config: SiteConfig;
  /** The page's last content change (YYYY-MM-DD); renders the footer's freshness line. */
  updated?: string;
}) {
  const t = uiStringsFor(config.language);
  const year = new Date().getFullYear();
  const updatedDate = updated ? new Date(updated) : null;
  const updatedText =
    updatedDate && !Number.isNaN(updatedDate.getTime())
      ? new Intl.DateTimeFormat(config.language === "en" ? "en-GB" : config.language, {
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(updatedDate)
      : null;
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-grid">
          <div className="footer-brand">
            <BrandMark config={config} />
            {config.footerNote ? (
              <p className="footer-note">{config.footerNote}</p>
            ) : null}
          </div>
          {(config.footerGroups ?? []).map((group) => (
            <nav className="footer-group" key={group.title} aria-label={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="footer-smallprint">
          © {year} {shortBrand(config.brandName)}
          {updatedText ? (
            <>
              {". "}
              {t.lastUpdatedLabel} <time dateTime={updated}>{updatedText}</time>.
            </>
          ) : null}
        </p>
      </div>
      <PageViewTracker />
    </footer>
  );
}
