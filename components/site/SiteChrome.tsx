"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

const t = uiStringsFor("en");

type NavLink = { label: string; href: string };

function navLinks(config: SiteConfig): NavLink[] {
  return (config.nav ?? []) as NavLink[];
}

function guidesLinks(): NavLink[] {
  return [
    { label: "How to cite a source", href: "/how-to-cite/" },
    { label: "Website citations", href: "/how-to-cite/website/" },
  ];
}

function contactLink(): NavLink {
  return { label: "Contact", href: "/contact/" };
}

export function SiteHeader({
  config = siteConfig,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const path = currentPath ?? pathname ?? "/";
  const [open, setOpen] = useState(false);
  const links = navLinks(config);
  const guides = guidesLinks();
  const isCurrent = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href.replace(/\/$/, "") + "/") || path === href;

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">{t.skipToContent}</a>
      <div className="header-inner">
        <a className="brand-mark" href="/" aria-label={config.brandName}>
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" />
          ) : (
            <span className="brand-lamp" aria-hidden="true"></span>
          )}
          <span>{config.brandName}</span>
        </a>
        <nav className="main-nav" aria-label={t.navAriaLabel}>
          {links.map((l) => (
            <a key={l.href} href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined}>
              {l.label}
            </a>
          ))}
          <div className="nav-sub">
            <button type="button" className="nav-top" aria-haspopup="true">Guides</button>
            <ul className="nav-menu">
              {guides.map((l) => (
                <li key={l.href}>
                  <a href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined}>{l.label}</a>
                </li>
              ))}
            </ul>
          </div>
          <a href={contactLink().href} aria-current={isCurrent(contactLink().href) ? "page" : undefined}>
            {contactLink().label}
          </a>
        </nav>
        <span className="header-cta">
          <a className="button-primary" href="/#cite">{t.headerAction}</a>
        </span>
        <button
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="phone-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? t.menuClose : t.menuOpen}
        </button>
      </div>
      <div id="phone-menu" className={open ? "phone-menu open" : "phone-menu"}>
        <ul>
          {links.concat(guides).concat([contactLink()]).map((l) => (
            <li key={l.href}>
              <a href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined}>{l.label}</a>
            </li>
          ))}
        </ul>
      </div>
    </header>
  );
}

export function SiteFooter({ config = siteConfig }: { config?: SiteConfig }) {
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <ul className="footer-groups">
          {groups.map((g) => (
            <li key={g.title}>
              <h2>{g.title}</h2>
              <ul>
                {g.links.map((l: NavLink) => (
                  <li key={l.href}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <div className="footer-smallprint">
          <p>{config.footerNote}</p>
        </div>
      </div>
    </footer>
  );
}
