import Link from "next/link";
import { Logo } from "@/components/logo";
import { ChristmasFooterGreeting } from "@/components/christmas-theme";
import { CookieChoicesTrigger } from "@/components/cookie-consent";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import type { ResolvedSettings } from "@/lib/settings";
import { getCategoriesWithCounts } from "@/lib/storefront";
import { discoverableCategories } from "@/lib/category-discovery";
import { normalisePhone } from "@/lib/utils";

/**
 * The registered business identity a Nigerian consumer is entitled to see before
 * handing over money or personal data: who they are actually contracting with,
 * the CAC registration behind that name, a street address that is not a PO box,
 * and — because this platform advertises loans at 10% per month — the money
 * lender's licence that authorises it.
 *
 * Every value comes from `platform_settings` (migration 0050) and each one is
 * nullable with no default. The list is built by filtering, so an unfilled detail
 * renders nothing at all rather than an empty label, a dash, or a guess. That is
 * deliberate: inventing a plausible RC number or street address would publish
 * false registration details on a site that takes loan applications, which is
 * worse than publishing what is known and nothing more. When none of them have
 * been filled in the section does not render, and the footer still carries the
 * trading name, support email, support phone and service region it can prove.
 */
function businessDetails(settings: ResolvedSettings): Array<[string, string]> {
  const candidates: Array<[string, string | null]> = [
    ["Registered as", settings.registered_business_name],
    ["CAC registration", settings.registration_number],
    ["Registered address", settings.registered_address],
    ["Tax ID", settings.tax_identification_number],
    ["Money lender's licence", settings.lending_licence_number],
    ["Licence issued by", settings.lending_licence_authority],
    ["FCCPC registration", settings.fccpc_registration_number],
    ["Data protection contact", settings.data_protection_officer],
  ];
  return candidates.flatMap(([label, value]) => {
    const text = value?.trim() ?? "";
    return text.length > 0 ? ([[label, text]] as Array<[string, string]>) : [];
  });
}

export async function SiteFooter() {
  const [user, settings, categories] = await Promise.all([
    getCurrentUser(),
    getSettings(),
    getCategoriesWithCounts(),
  ]);
  const details = businessDetails(settings);
  return (
    <footer className="mt-16 border-t border-ink-100 bg-white">
      <div data-scroll-reveal className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo height={54} />
          <p className="mt-4 max-w-xs text-sm leading-6 text-ink-500">{settings.tagline}</p>
          <p className="mt-4 text-sm text-ink-500">
            <a className="hover:text-brand-800" href={`mailto:${settings.support_email}`}>{settings.support_email}</a>
            <br />
            <a className="hover:text-brand-800" href={`tel:${normalisePhone(settings.support_phone)}`}>{settings.support_phone}</a>
          </p>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Marketplace</h3>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            <li><Link className="hover:text-brand-800" href="/browse">All products</Link></li>
            <li><Link className="hover:text-brand-800" href="/stores">All vendors</Link></li>
            <li><Link className="hover:text-brand-800" href="/guides">Shopping &amp; business guides</Link></li>
            <li><Link className="hover:text-brand-800" href="/sell">Sell online — free storefront</Link></li>
            <li><Link className="hover:text-brand-800" href="/loan">Take a loan</Link></li>
            <li><Link className="hover:text-brand-800" href="/track">Track an order</Link></li>
            {!user ? (
              <li><Link className="hover:text-brand-800" href="/register/customer">Sign in / Create account</Link></li>
            ) : user.role === "customer" ? (
              <li><Link className="font-medium text-brand-800 hover:text-brand-900" href="/register">Create a storefront</Link></li>
            ) : user.role === "vendor" ? (
              <li><Link className="hover:text-brand-800" href="/vendor">Vendor dashboard</Link></li>
            ) : (
              <li><Link className="hover:text-brand-800" href="/admin">Admin console</Link></li>
            )}
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Categories</h3>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            {discoverableCategories(categories).slice(0, 5).map((category) => (
              <li key={category.id}>
                <Link className="hover:text-brand-800" href={`/browse?category=${category.slug}`}>
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-400">Company</h3>
          <ul className="mt-3 space-y-2 text-sm text-ink-600">
            <li><Link className="hover:text-brand-800" href="/about">About</Link></li>
            <li><Link className="hover:text-brand-800" href="/contact">Contact support</Link></li>
            <li><Link className="hover:text-brand-800" href="/terms">Terms of service</Link></li>
            <li><Link className="hover:text-brand-800" href="/privacy">Privacy policy</Link></li>
            <li><Link className="hover:text-brand-800" href="/cookie-policy">Cookie policy</Link></li>
            <li><Link className="hover:text-brand-800" href="/refunds">Refunds &amp; cancellations</Link></li>
            <li><CookieChoicesTrigger className="text-left text-sm text-ink-600 hover:text-brand-800" /></li>
          </ul>
        </div>
      </div>
      {details.length > 0 ? (
        <div className="border-t border-ink-100 py-6">
          <div className="container-page">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-400">
              Registered business details
            </h3>
            <dl className="mt-3 grid gap-x-8 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {details.map(([label, value]) => (
                <div key={label} className="flex gap-1.5">
                  <dt className="shrink-0 text-ink-500">{label}:</dt>
                  <dd className="text-ink-600">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      ) : null}
      <div className="border-t border-ink-100 py-5">
        <div className="container-page flex flex-col items-center justify-between gap-2 text-center text-xs text-ink-400 sm:flex-row sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-ink-400">
            <span className="text-ink-500">Loan partners:</span>
            <span className="font-semibold text-ink-700">MONEY STEWARD</span>
          </div>
          <p>© {new Date().getFullYear()} <span className="whitespace-nowrap">{settings.platform_name}</span>. All rights reserved.</p>
          <p>Built for Akwa Ibom businesses · Powered by <span className="whitespace-nowrap">{settings.platform_name}</span></p>
        </div>
      </div>
      <ChristmasFooterGreeting />
    </footer>
  );
}
