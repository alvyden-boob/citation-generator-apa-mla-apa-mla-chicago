import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import PlanStatus from "@/components/site/PlanStatus";
import siteConfig from "@/lib/site-config.json";
import type { SiteConfig } from "@/lib/site-config";

// The pricing contract (offer-decisions.md): one paid tier, Pro, $4.99/month
// with a 7-day free trial. The entry offer leads; the Free tier is the
// comparison, not a second product. Every number here is what checkout
// actually charges — /api/pay/checkout?plan=pro creates the Waffo checkout
// for the product tagged shipsite_tier_id=pro at $4.99/month.
const PRO_MONTHLY = "$4.99";
const TRIAL_DAYS = 7;

export default function PricingPage() {
  const config = siteConfig as SiteConfig;
  return (
    <div className="site-shell">
      <SiteHeader config={config} currentPath="/pricing/" />
      <main id="main" className="pricing-main">
        <section className="pricing-hero">
          <h1>Pricing</h1>
          <p className="pricing-lede">
            The citation generator is free and unlimited — five styles, every source type, no
            account. Pro adds cloud backup of your reference list, so your library survives a
            cleared browser and follows you to another device.
          </p>
          <PlanStatus />
        </section>

        <section className="pricing-cards" aria-label="Plans">
          <article className="pricing-card">
            <h2>Free</h2>
            <p className="pricing-price">
              <span className="pricing-amount">$0</span>
              <span className="pricing-period">forever</span>
            </p>
            <ul>
              <li>All five styles: APA 7, MLA 9, Chicago 17, IEEE, Harvard</li>
              <li>Every source type, including AI chatbots, YouTube and theses</li>
              <li>Rich-text and plain-text copy, JSON backup you export yourself</li>
              <li>Reference list stored on this device only</li>
            </ul>
          </article>

          <article className="pricing-card pricing-card-featured">
            <h2>Pro</h2>
            <p className="pricing-price">
              <span className="pricing-amount">{PRO_MONTHLY}</span>
              <span className="pricing-period">/month</span>
            </p>
            <p className="pricing-terms-line">
              Free for {TRIAL_DAYS} days, then {PRO_MONTHLY}/month. Cancel anytime.
            </p>
            <ul>
              <li>Cloud backup of your reference list — restore it by email link on any device</li>
              <li>No ads, on any page of the tool</li>
              <li>Everything in Free, unchanged and unlimited</li>
            </ul>
            <a
              className="button-primary pricing-buy"
              href="/api/pay/checkout?plan=pro"
              data-shipsite-checkout
              data-product="pro"
            >
              Start your free 7-day trial
            </a>
            <p className="pricing-fineprint">
              You are not charged during the trial. After it ends the subscription is
              {PRO_MONTHLY}/month until you cancel in the billing portal.
            </p>
          </article>
        </section>

        <section className="pricing-faq">
          <h2>Questions about billing</h2>
          <dl>
            <dt>What does the free trial cost?</dt>
            <dd>
              Nothing. Checkout asks for a payment method so the subscription can start after
              {" "}{TRIAL_DAYS} days, but the first charge only happens if you keep Pro past the
              trial, at {PRO_MONTHLY}/month.
            </dd>
            <dt>How do I cancel?</dt>
            <dd>
              In the billing portal, reached from this page while your plan is active. Cancelling
              stops the next charge; the trial and any paid period you already started are not
              refunded.
            </dd>
            <dt>Do I need an account to buy Pro?</dt>
            <dd>
              No. Checkout takes your email only, so the cloud backup can be restored by an email
              link on any device.
            </dd>
            <dt>Does the generator itself ever go behind the paywall?</dt>
            <dd>
              No. Everything that runs in your browser — generating, formatting, copying,
              exporting — stays free and unlimited. Pro is the cloud backup and the ad-free
              reading, nothing else.
            </dd>
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
