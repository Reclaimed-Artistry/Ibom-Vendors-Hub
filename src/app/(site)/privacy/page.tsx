import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { DEFAULT_PRIVACY_POLICY } from "@/lib/legal-defaults";
import { LegalMarkdown } from "@/components/legal-markdown";

export const metadata = publicMetadata({
  title: "Privacy Policy · Ibom Vendors Hub",
  description:
    "Learn how Ibom Vendors Hub handles personal information, Google AdSense advertising cookies, customer accounts, vendor verification and orders.",
  url: siteUrl("/privacy"),
});

export default async function PrivacyPage() {
  const settings = await getSettings();
  const markdown =
    settings.privacy_markdown && settings.privacy_markdown.trim().length >= 800
      ? settings.privacy_markdown
      : DEFAULT_PRIVACY_POLICY;

  return (
    <div className="container-page max-w-3xl py-12">
      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">Legal &amp; Compliance</p>
        <h1 className="mt-2 font-display text-3xl text-ink-900">Privacy Policy</h1>
        <p className="mt-1 text-xs text-ink-400">
          Effective November 2026 · {settings.platform_name}
        </p>
        <div className="mt-6 border-t border-ink-100 pt-2">
          <LegalMarkdown markdown={markdown} />
        </div>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-ink-100 pt-5 text-xs text-ink-500">
          <Link href="/terms" className="font-semibold text-brand-800 hover:underline">
            Read Terms of Service →
          </Link>
          <Link href="/contact" className="font-semibold text-brand-800 hover:underline">
            Contact Support →
          </Link>
        </div>
      </div>
    </div>
  );
}
