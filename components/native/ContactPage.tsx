import type { NativeRouteProps } from "./registry";
import { Section, Points, Closing, Container } from "../Layout";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { siteConfig } from "@/lib/site-config";
import { ContactForm } from "../site/ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderCopy } from "@/components/site/prose";

// The contact page: the form is where the eye lands — the visitor came to
// reach a person. Its own anatomy: form first at reading width, then what to
// write (the four subjects), what happens next, and what the site cannot do.
export default function ContactPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  const byId = Object.fromEntries((content.sections ?? []).map((s) => [s.id, s]));

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="tool-hero" data-band>
          <Container>
            <p className="hero-eyebrow">Contact</p>
            <h1 className="hero-title">{content.h1}</h1>
            <p className="hero-lede">{renderCopy(content.heroText)}</p>
          </Container>
        </div>
        <div className="tool-stage" data-band>
          <Container>
            <div className="contact-wrap">
              <h2 id="write-form">{strings.contactFormHeading}</h2>
              <ContactForm strings={strings} />
            </div>
          </Container>
        </div>
        {byId["what-to-write"] ? (
          <Section id="what-to-write" title={byId["what-to-write"].title} lead={byId["what-to-write"].body}>
            <Points items={byId["what-to-write"].items ?? []} />
          </Section>
        ) : null}
        {byId["response-time"] ? (
          <Section id="response-time" title={byId["response-time"].title} lead={byId["response-time"].body} band />
        ) : null}
        {byId["not-supported"] ? (
          <Section id="not-supported" title={byId["not-supported"].title} lead={byId["not-supported"].body} />
        ) : null}
        <Closing
          id="back-to-tool"
          title={content.ctas?.[0]?.label ?? "Back to the generator"}
          line="The citation generator is on the home page, free and without sign-up."
          action={
            <a className="btn-primary" href={content.ctas?.[0]?.href ?? "/"}>
              {content.ctas?.[0]?.label ?? "Back to the generator"}
            </a>
          }
        />
      </main>
      <SiteFooter />
    </>
  );
}
