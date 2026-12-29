import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck, Store, Truck, Wrench } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/structured-data";

export const metadata = publicMetadata({
  title: "Sell Online in Akwa Ibom — Free Storefront · Ibom Vendors Hub",
  description:
    "Open a free online store for your Akwa Ibom business. List products, accept service bookings, manage custom orders and reach customers across Uyo and all 31 LGAs.",
  url: siteUrl("/sell"),
});

const faqs = [
  {
    question: "Is registering and owning a store free?",
    answer:
      "Yes. Registering and owning a store on Ibom Vendors Hub is absolutely free. No setup fee, trial countdown, or monthly subscription payment is required.",
  },
  {
    question: "Who can open a storefront?",
    answer:
      "Genuine businesses, artisans, service providers, and real estate agents operating in Akwa Ibom, Nigeria can apply. Create an account, provide your business details alongside NIN and Proof of Residence verification, and your storefront opens publicly after review.",
  },
  {
    question: "What can I sell or offer?",
    answer:
      "You can list physical retail products, food menus, made-to-order fashion and footwear, bookable artisan trades, digital and content-creation services, agriculture produce, and verified property inspections across 32 supported categories.",
  },
  {
    question: "Will my business have its own website address?",
    answer:
      "Yes. Approved storefronts automatically receive a dedicated web address such as yourbusiness.ibomvendorshub.com that you can share on WhatsApp, Instagram, flyers, and business cards.",
  },
  {
    question: "How do customer payments and Delivery PIN protection work?",
    answer:
      "Customers can pay via bank transfer receipt upload, card/Paystack where enabled, or wallet balance. On protected deliveries, payouts unlock cleanly once the buyer shares their 6-digit Delivery PIN or confirms receipt.",
  },
];

export default function SellPage() {
  return (
    <div className="container-page max-w-4xl py-12">
      <JsonLd
        data={breadcrumbStructuredData([
          { name: "Ibom Vendors Hub", url: siteUrl() },
          { name: "Sell online", url: siteUrl("/sell") },
        ])}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        }}
      />

      <div className="rounded-3xl bg-ink-900 p-7 text-white sm:p-12">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-200">
          <Store className="size-4" /> Built for Akwa Ibom businesses
        </p>
        <h1 className="mt-4 font-display text-3xl leading-tight sm:text-4xl">
          Sell online in Akwa Ibom with your own free storefront
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-ink-200">
          Bring your products and services to customers in Uyo and across Akwa Ibom State. Ibom Vendors Hub gives your
          business a dedicated storefront subdomain, variant &amp; quote management, verified customer reviews, and live
          order tracking in one place.
        </p>
        <p className="mt-4 text-sm font-semibold text-brand-200">
          Registering and owning a store is free—no trial countdown or subscription payment required.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/register" className="btn-gold">
            Create your free storefront <ArrowRight className="size-4" />
          </Link>
          <Link href="/stores" className="btn-secondary">
            Explore existing vendors
          </Link>
        </div>
      </div>

      <section className="rounded-3xl border border-ink-100 bg-white p-6 sm:p-8">
        <h2 className="font-display text-2xl text-ink-900">Storefront workflows for every business model</h2>
        <p className="mt-2 text-sm leading-6 text-ink-600">
          Your dashboard unlocks category-specific selling modes so customers know exactly how to buy or book from you:
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-ink-50 p-4">
            <Truck className="size-5 text-brand-700" />
            <h3 className="mt-2.5 text-sm font-bold text-ink-900">Direct retail &amp; food</h3>
            <p className="mt-1.5 text-xs leading-6 text-ink-600">
              Instant shopping cart checkout, inventory stock tracking, prep-time notices, shop pickup, and Uyo/LGA dispatch fees.
            </p>
          </div>
          <div className="rounded-2xl bg-ink-50 p-4">
            <Wrench className="size-5 text-brand-700" />
            <h3 className="mt-2.5 text-sm font-bold text-ink-900">Artisans &amp; custom quotes</h3>
            <p className="mt-1.5 text-xs leading-6 text-ink-600">
              Collect site-visit details, custom tailoring measurements, or starting-from service quotes without miscommunication.
            </p>
          </div>
          <div className="rounded-2xl bg-ink-50 p-4">
            <ShieldCheck className="size-5 text-brand-700" />
            <h3 className="mt-2.5 text-sm font-bold text-ink-900">Verified property viewings</h3>
            <p className="mt-1.5 text-xs leading-6 text-ink-600">
              List houses, shops, and land with clear location details, price basis, and scheduled physical inspection booking slots.
            </p>
          </div>
        </div>
        <div className="mt-5">
          <Link
            href="/guides/start-your-online-storefront-akwa-ibom"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800 hover:underline"
          >
            <BookOpen className="size-4" /> Read the complete merchant storefront playbook →
          </Link>
        </div>
      </section>

      <section className="py-10">
        <h2 className="font-display text-2xl text-ink-900">From onboarding to paid deliveries</h2>
        <ol className="mt-5 grid gap-4 sm:grid-cols-3">
          {[
            [
              "1. Create & verify your account",
              "Register your business, choose primary and additional categories, and upload NIN plus proof of residence for 48-hour verification.",
            ],
            [
              "2. Build your structured catalogue",
              "Upload crisp daylight photos or product videos, configure sizes/variants, set Uyo vs outer-LGA delivery rates, and publish clear descriptions.",
            ],
            [
              "3. Fulfil orders & build ratings",
              "Share your store URL everywhere, manage production stages or appointments in your vendor dashboard, and collect verified buyer reviews.",
            ],
          ].map(([title, text]) => (
            <li key={title} className="card p-5">
              <CheckCircle2 className="size-5 text-brand-700" />
              <h3 className="mt-3 text-sm font-bold text-ink-900">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="py-10">
        <h2 className="font-display text-2xl text-ink-900">Questions about selling on Ibom Vendors Hub</h2>
        <dl className="mt-5 divide-y divide-ink-100">
          {faqs.map((faq) => (
            <div key={faq.question} className="py-5">
              <dt className="text-base font-semibold text-ink-900">{faq.question}</dt>
              <dd className="mt-2 text-sm leading-7 text-ink-600">{faq.answer}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 text-sm text-ink-600">
          Need help?{" "}
          <Link href="/contact" className="font-semibold text-brand-800 underline">
            Contact our support team
          </Link>
          ,{" "}
          <Link href="/guides" className="font-semibold text-brand-800 underline">
            read our business guides
          </Link>{" "}
          or{" "}
          <Link href="/browse" className="font-semibold text-brand-800 underline">
            browse the marketplace
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
