"use client";

// The site's shared header and footer. The page passes the site's config
// (read on the server from lib/site-config) plus the visitor's path; this
// client file never imports site-config itself.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

export type SiteHeaderProps = {
  config: SiteConfig;
  /** The page's own path, when the router's pathname is not authoritative. */
  currentPath?: string;
};

export type SiteFooterProps = {
  config: SiteConfig;
};

function isActive(pathname: string, href: string): boolean {
  const a = pathname.endsWith("/") ? pathname : pathname + "/";
  const b = href.endsWith("/") ? href : href + "/";
  return a === b || (b !== "/" && a.startsWith(b));
}

function ChromeLink({ link, current }: { link: { label: string; href: string }; current: boolean }) {
  return (
    <Link href={link.href} aria-current={current ? "page" : undefined}>
      {link.label}
    </Link>
  );
}

export function SiteHeader({ config, currentPath }: SiteHeaderProps) {
  const routerPath = usePathname();
  const pathname = currentPath ?? routerPath ?? "/";
  const strings = uiStringsFor(config.language);
  const [open, setOpen] = useState(false);
  const ctaHref = "/#generator";
  const allLinks = [...config.nav, { label: strings.citeNow, href: ctaHref }];
  return (
    <header className="site-header">
      <div className="container header-row">
        <Link href="/" className="brand" aria-label={config.brandName}>
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" width={28} height={28} />
          ) : null}
          <span className="brand-name">{config.brandName}</span>
        </Link>
        <nav className="nav-links" aria-label="Main">
          {config.nav.map((link) => (
            <ChromeLink key={link.href} link={link} current={isActive(pathname, link.href)} />
          ))}
        </nav>
        <div className="header-cta">
          <Link href={ctaHref} className="btn btn-primary header-cta-link">{strings.citeNow}</Link>
        </div>
        <button
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? strings.menuClose : strings.menuOpen}
        </button>
      </div>
      {open ? (
        <nav className="mobile-menu" id="mobile-menu" aria-label="Main">
          {allLinks.map((link) => (
            <ChromeLink key={link.href} link={link} current={isActive(pathname, link.href)} />
          ))}
        </nav>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: SiteFooterProps) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-cols">
          {groups.map((group) => (
            <div key={group.title} className="footer-col">
              <h3>{group.title}</h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="footer-smallprint">
          <p>© {new Date().getFullYear()} {config.brandName}. {config.footerNote}</p>
        </div>
      </div>
    </footer>
  );
}
