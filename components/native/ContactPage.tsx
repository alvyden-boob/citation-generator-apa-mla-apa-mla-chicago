// The contact page: the form is the first thing, the address visible where
// the eye lands, with what to write beside it. Approved copy from
// content/contact.json renders in order.

import ContactForm from "./ContactForm";
import { PageShell, SectionFlow } from "./page-parts";
import type { NativeRouteProps } from "./registry";
import { uiStringsFor } from "@/lib/ui-strings";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const strings = uiStringsFor(config.language);
  return (
    <PageShell config={config}>
      <section className="container contact-head">
        <h1 id="page-h1">{content.h1}</h1>
        {content.heroText ? <p className="hero-lede">{content.heroText}</p> : null}
        <ContactForm strings={strings} />
      </section>
      <SectionFlow sections={content.sections.filter((s) => s.id !== "contact-form")} strings={strings} />
    </PageShell>
  );
}
