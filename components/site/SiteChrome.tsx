"use client";

// The site's shared header and footer. Every word comes in through props from
// the page (the page reads lib/site-config on the server); this client file
// never imports site-config itself.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type ChromeLink = { label: string; href: string };
export type ChromeGroup = { title: string; links: ChromeLink[] };

type HeaderProps = {
  brandName: string;
  nav: ChromeLink[];
  cta: { label: string; href: string };
  menuLabels: { open: string; close: string };
};

type FooterProps = {
  brandName: string;
  groups: ChromeGroup[];
  note: string | null;
};

function isActive(pathname: string, href: string): boolean {
  const a = pathname.endsWith("/") ? pathname : pathname + "/";
  const b = href.endsWith("/") ? href : href + "/";
  return a === b || (b !== "/" && a.startsWith(b));
}

function NormalizedLink({ link, current, className, children }: {
  link: ChromeLink; current: boolean; className?: string; children?: React.ReactNode;
}) {
  return (
    <Link href={link.href} className={className} aria-current={current ? "page" : undefined}>
      {children ?? link.label}
    </Link>
  );
}

export function SiteHeader({ brandName, nav, cta, menuLabels }: HeaderProps) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const allLinks = [...nav, cta];
  return (
    <header className="site-header">
      <div className="container header-row">
        <Link href="/" className="brand" aria-label={brandName}>
          {brandName}
          <span className="brand-tick" aria-hidden="true">✓</span>
        </Link>
        <nav className="nav-links" aria-label="Main">
          {nav.map((link) => (
            <NormalizedLink key={link.href} link={link} current={isActive(pathname, link.href)} />
          ))}
        </nav>
        <div className="header-cta">
          <Link href={cta.href} className="btn btn-primary">{cta.label}</Link>
        </div>
        <button
          type="button"
          className="btn btn-secondary menu-btn"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? menuLabels.close : menuLabels.open}
        </button>
      </div>
      {open && (
        <nav className="mobile-menu" id="mobile-menu" aria-label="Main">
          {allLinks.map((link) => (
            <NormalizedLink key={link.href} link={link} current={isActive(pathname, link.href)} />
          ))}
        </nav>
      )}
    </header>
  );
}

export function SiteFooter({ brandName, groups, note }: FooterProps) {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-cols">
          {groups.map((group) => (
            <div key={group.title}>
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
          <p>
            © {new Date().getFullYear()} {brandName}. {note}
          </p>
        </div>
      </div>
    </footer>
  );
}
