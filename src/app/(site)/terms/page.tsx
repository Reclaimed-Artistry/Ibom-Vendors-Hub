import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { LegalMarkdown } from "@/components/legal-markdown";

export const metadata = publicMetadata({
  title: "Terms of Service · Ibom Vendors Hub",
  description:
    "Read the Terms of Service for using Ibom Vendors Hub as a shopper, merchant, artisan, real estate agent or loan applicant in Akwa Ibom State.",
  url: siteUrl("/terms"),
});

export default async function TermsPage() {
  const settings = await getSettings();
  /**
   * Resolved in `src/lib/settings.ts`, which substitutes the database's own copy
   * only when it is at least 800 characters long and otherwise falls back to
   * DEFAULT_TERMS_OF_SERVICE. Keeping that floor in one place is what stops the four legal pages
   * from drifting apart — three of them publishing a lawyer's revision while the
   * fourth still shows the built-in document, with nothing on screen to say so.
   */
  const termsOfService = settings.terms_markdown;

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">Legal &amp; Governance</p>
        <h1 className="mt-2 font-display text-3xl text-ink-900">Terms of Service</h1>
        <p className="mt-1 text-xs text-ink-400">
          Effective December 2026 · {settings.platform_name}
        </p>
        <div className="mt-6 border-t border-ink-100 pt-2">
          <LegalMarkdown markdown={termsOfService} />
        </div>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink-100 pt-5 text-xs text-ink-500">
          <Link href="/privacy" className="font-semibold text-brand-800 hover:underline">
            Read Privacy Policy →
          </Link>
          <Link href="/cookie-policy" className="font-semibold text-brand-800 hover:underline">
            Read the Cookie Policy →
          </Link>
          <Link href="/refunds" className="font-semibold text-brand-800 hover:underline">
            Read the Refund Policy →
          </Link>
          <Link href="/contact" className="font-semibold text-brand-800 hover:underline">
            Contact Support →
          </Link>
        </div>
      </div>
    </div>
  );
}
