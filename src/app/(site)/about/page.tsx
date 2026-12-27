import Link from "next/link";
import { BookOpen, CheckCircle2, FileText, Lock, ShieldCheck, Store, Truck } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/structured-data";
import { normalisePhone } from "@/lib/utils";

export const metadata = publicMetadata({
  title: "About Our Akwa Ibom Marketplace · Ibom Vendors Hub",
  description:
    "Learn how Ibom Vendors Hub verifies local Akwa Ibom merchants, protects buyers with 6-digit Delivery PINs, supports 31 LGAs and connects SMEs to working capital.",
  url: siteUrl("/about"),
});

export default async function AboutPage() {
  const [user, settings] = await Promise.all([getCurrentUser(), getSettings()]);

  return (
    <div className="container-page max-w-4xl py-12">
      <JsonLd
        data={breadcrumbStructuredData([
          { name: "Ibom Vendors Hub", url: siteUrl() },
          { name: "About", url: siteUrl("/about") },
        ])}
      />

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
          About {settings.platform_name}
        </p>
        <h1 className="mt-2 font-display text-3xl text-ink-900 sm:text-4xl">
          A marketplace and storefront platform built for Akwa Ibom commerce
        </h1>
        <p className="mt-4 text-base leading-7 text-ink-600">
          {settings.platform_name} gives serious businesses across Uyo, Ikot Ekpene, Eket, Oron, Abak, and all 31 Local
          Government Areas of Akwa Ibom State their own dedicated storefront—on a clean, shareable web address, equipped
          with real order management, service booking, and local fulfilment tools.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-ink-100 bg-ink-50/70 p-5">
            <ShieldCheck className="size-5 text-brand-700" />
            <h2 className="mt-3 text-base font-bold text-ink-900">Why we built the hub</h2>
            <p className="mt-2 text-sm leading-6 text-ink-600">
              For years, buyers and merchants across Akwa Ibom relied on fragmented social media DMs and status posts.
              Shoppers could rarely confirm whether a seller was authentic, what dispatch would cost to their LGA, or
              when made-to-order goods would arrive. Meanwhile, genuine merchants struggled to display structured
              catalogues, track production milestones, or earn searchable Google visibility.
            </p>
          </div>
          <div className="rounded-2xl border border-ink-100 bg-ink-50/70 p-5">
            <Lock className="size-5 text-brand-700" />
            <h2 className="mt-3 text-base font-bold text-ink-900">How buyers stay protected</h2>
            <p className="mt-2 text-sm leading-6 text-ink-600">
              Every vendor storefront submits National Identification Number (NIN) and Proof of Residence documentation
              for 48-hour review prior to approval. Protected checkout orders also generate a secret 6-digit Delivery
              PIN so vendor payouts wait until you physically inspect and confirm delivery or shop pickup.
            </p>
          </div>
        </div>

        <section className="mt-10 space-y-4">
          <h2 className="font-display text-2xl text-ink-900">Tools built for different local industries</h2>
          <p className="text-sm leading-7 text-ink-600">
            Not every Akwa Ibom business sells packaged items from a shelf. Our platform adapts automatically to how each
            trade operates:
          </p>
          <ul className="grid gap-3 text-sm leading-6 text-ink-700 sm:grid-cols-2">
            {[
              ["Food kitchens & caterers", "Publish menus with portion sizes, prep times, and intra-Uyo delivery or pickup."],
              ["Fashion designers & cobblers", "Collect customer measurements, accept quotation requests, and track production stages."],
              ["Electronics & household shops", "Display specifications, brand warranty notes, variants, and real-time inventory."],
              ["Skilled artisans & trades", "Collect site-readiness checklists upfront for electricians, solar technicians, plumbers, and carpenters."],
              ["Real estate agents", "List verified properties for rent or sale with scheduled inspection windows and transparent inspection fees."],
              ["Working-capital MSME loans", "Partnering with Money Steward to provide verified businesses 1 to 12 month loans at a flat 10% monthly rate on the amount approved (a nominal 120% APR)."],
            ].map(([title, copy]) => (
              <li key={title} className="flex items-start gap-2.5 rounded-xl border border-ink-100 p-4">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <div>
                  <p className="font-semibold text-ink-900">{title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-600">{copy}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10 rounded-2xl border border-brand-200 bg-brand-50/50 p-6">
          <h2 className="font-display text-xl text-ink-900">How storefront onboarding works</h2>
          <ol className="mt-4 space-y-2.5 text-sm leading-6 text-ink-700">
            <li>1. Create a customer account or sign in, then register your business and select your categories.</li>
            <li>2. Receive an independent storefront address such as <code className="break-all rounded bg-white px-1.5 py-0.5 text-xs">yourbusiness.{settings.main_domain}</code>.</li>
            <li>3. Add authentic product photography, pricing (fixed, starting-from, or quote), and LGA delivery rates.</li>
            <li>4. Accept orders, share tracking updates, and confirm Delivery PINs—with free store ownership and zero setup fees.</li>
          </ol>
        </section>

        <section className="mt-10 grid gap-4 border-t border-ink-100 pt-8 sm:grid-cols-2">
          <div>
            <h2 className="text-base font-bold text-ink-900">Helpful marketplace links</h2>
            <ul className="mt-3 space-y-2 text-sm text-brand-800">
              <li>
                <Link href="/guides" className="inline-flex items-center gap-1.5 hover:underline">
                  <BookOpen className="size-4" /> Read shopping &amp; business guides
                </Link>
              </li>
              <li>
                <Link href="/sell" className="inline-flex items-center gap-1.5 hover:underline">
                  <Store className="size-4" /> Open your free vendor storefront
                </Link>
              </li>
              <li>
                <Link href="/loan" className="inline-flex items-center gap-1.5 hover:underline">
                  <FileText className="size-4" /> Apply for an SME business loan
                </Link>
              </li>
              <li>
                <Link href="/track" className="inline-flex items-center gap-1.5 hover:underline">
                  <Truck className="size-4" /> Track an order reference
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-base font-bold text-ink-900">Support &amp; office contact</h2>
            <p className="mt-3 text-sm leading-6 text-ink-600">
              Email:{" "}
              <a className="font-medium text-brand-800 underline" href={`mailto:${settings.support_email}`}>
                {settings.support_email}
              </a>
              <br />
              Phone:{" "}
              <a className="font-medium text-brand-800 underline" href={`tel:${normalisePhone(settings.support_phone)}`}>
                {settings.support_phone}
              </a>
              <br />
              Hours: Monday – Saturday, 8:00 – 18:00 WAT
            </p>
            <p className="mt-3 text-sm">
              {!user ? (
                <Link href="/register/customer" className="font-semibold text-brand-800 underline">
                  Sign in or create an account today →
                </Link>
              ) : user.role === "customer" ? (
                <Link href="/register" className="font-semibold text-brand-800 underline">
                  Create your storefront today →
                </Link>
              ) : (
                <Link href={user.role === "vendor" ? "/vendor" : "/admin"} className="font-semibold text-brand-800 underline">
                  Go to your dashboard →
                </Link>
              )}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
