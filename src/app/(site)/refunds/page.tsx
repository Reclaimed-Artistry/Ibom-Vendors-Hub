import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { LegalMarkdown } from "@/components/legal-markdown";

export const metadata = publicMetadata({
  title: "Refund and Cancellation Policy · Ibom Vendors Hub",
  description:
    "What you can return on Ibom Vendors Hub, who is responsible for a refund, how to raise a claim with evidence, and how long a refund takes to reach your bank or wallet.",
  url: siteUrl("/refunds"),
});

export default async function RefundsPage() {
  const settings = await getSettings();
  /**
   * Migration 0050 added a database column for this document, so a lawyer's
   * revision no longer needs a deploy. The 800-character floor is the same one
   * /privacy and /terms use: a database value only replaces the published
   * document when it *is* a document, so a stray "TBD" or a half-written draft
   * cannot go live over the real policy. `getSettings()` already applies that
   * floor and falls back to DEFAULT_REFUND_POLICY, so the page cannot render an empty policy.
   */
  const refundPolicy = settings.refund_policy_markdown;

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">Legal &amp; Compliance</p>
        <h1 className="mt-2 font-display text-3xl text-ink-900">Refund and Cancellation Policy</h1>
        <p className="mt-1 text-xs text-ink-500">
          Effective December 2026 · {settings.platform_name}
        </p>
        <div className="mt-4 rounded-xl border border-gold-300/50 bg-gold-100 p-4 text-sm leading-6 text-ink-800">
          <p className="font-semibold text-ink-900">Raising a claim now?</p>
          <p className="mt-1">
            Have your order reference ready — it starts{" "}
            <code className="rounded bg-white/70 px-1 font-mono text-xs">IVH-</code>. Attach
            photographs of the item as it arrived; that is what makes a decision fast. Never share
            your secret 6-digit Delivery PIN before you have the goods in your hands.
          </p>
          <Link href="/track" className="btn btn-secondary btn-sm mt-3">
            Track an order
          </Link>
        </div>
        <div className="mt-6 border-t border-ink-100 pt-2">
          <LegalMarkdown markdown={refundPolicy} />
        </div>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink-100 pt-5 text-xs text-ink-500">
          <Link href="/terms" className="font-semibold text-brand-800 hover:underline">
            Read the Terms of Service →
          </Link>
          <Link href="/privacy" className="font-semibold text-brand-800 hover:underline">
            Read the Privacy Policy →
          </Link>
          <Link href="/contact" className="font-semibold text-brand-800 hover:underline">
            Contact Support →
          </Link>
        </div>
      </div>
    </div>
  );
}
