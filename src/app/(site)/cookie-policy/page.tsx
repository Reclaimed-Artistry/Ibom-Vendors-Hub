import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { LegalMarkdown } from "@/components/legal-markdown";
import { CookieChoicesTrigger } from "@/components/cookie-consent";

export const metadata = publicMetadata({
  title: "Cookie Policy · Ibom Vendors Hub",
  description:
    "Every cookie and storage key Ibom Vendors Hub uses, what essential storage does, how first-party visit statistics work, and how to opt out of Google AdSense personalisation.",
  url: siteUrl("/cookie-policy"),
});

export default async function CookiePolicyPage() {
  const settings = await getSettings();
  /**
   * Migration 0050 added a database column for this document, so a lawyer's
   * revision no longer needs a deploy. The 800-character floor is the same one
   * /privacy and /terms use: a database value only replaces the published
   * document when it *is* a document, so a stray "TBD" or a half-written draft
   * cannot go live over the real policy. `getSettings()` already applies that
   * floor and falls back to DEFAULT_COOKIE_POLICY, so the page cannot render an empty policy.
   */
  const cookiePolicy = settings.cookie_policy_markdown;

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">Legal &amp; Compliance</p>
        <h1 className="mt-2 font-display text-3xl text-ink-900">Cookie Policy</h1>
        <p className="mt-1 text-xs text-ink-500">
          Effective December 2026 · {settings.platform_name}
        </p>
        <div className="mt-4 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm leading-6 text-brand-900">
          <p className="font-semibold">Change what this site stores on your device</p>
          <p className="mt-1">
            Essential storage is always on. Visit statistics and advertising are off until you allow
            them, and you can switch either off again at any time.
          </p>
          <CookieChoicesTrigger className="btn btn-secondary btn-sm mt-3" />
        </div>
        <div className="mt-6 border-t border-ink-100 pt-2">
          <LegalMarkdown markdown={cookiePolicy} />
        </div>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink-100 pt-5 text-xs text-ink-500">
          <Link href="/privacy" className="font-semibold text-brand-800 hover:underline">
            Read the Privacy Policy →
          </Link>
          <Link href="/terms" className="font-semibold text-brand-800 hover:underline">
            Read the Terms of Service →
          </Link>
          <Link href="/contact" className="font-semibold text-brand-800 hover:underline">
            Contact Support →
          </Link>
        </div>
      </div>
    </div>
  );
}
