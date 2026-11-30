import Link from "next/link";
import { ArrowRight, BookOpen, Clock, ShieldCheck } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { MARKETPLACE_GUIDES } from "@/lib/guides";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/structured-data";

export const metadata = publicMetadata({
  title: "Akwa Ibom Business & Shopping Guides · Ibom Vendors Hub",
  description:
    "Practical guides on safe online shopping in Uyo, Delivery PIN protection, hiring verified artisans, local LGA logistics, property inspections, and MSME business loan readiness.",
  url: siteUrl("/guides"),
});

export default function GuidesIndexPage() {
  const [featured, ...rest] = MARKETPLACE_GUIDES;

  return (
    <div className="container-page py-12">
      <JsonLd
        data={breadcrumbStructuredData([
          { name: "Ibom Vendors Hub", url: siteUrl() },
          { name: "Guides", url: siteUrl("/guides") },
        ])}
      />

      <div className="max-w-3xl">
        <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-brand-700">
          <BookOpen className="size-4" /> Resource Library
        </p>
        <h1 className="mt-2 font-display text-3xl text-ink-900 sm:text-4xl">
          Akwa Ibom Commerce &amp; Buyer Guides
        </h1>
        <p className="mt-3 text-base leading-7 text-ink-600">
          Original practical guides written for shoppers, small business owners, artisans, and property seekers in Uyo and across Akwa Ibom State. Learn how local verification, delivery protection, storefront growth, and working-capital financing work in practice.
        </p>
      </div>

      {/* Featured Guide */}
      <article className="mt-8 rounded-3xl border border-brand-200 bg-gradient-to-br from-white via-white to-brand-50/60 p-6 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
          <span className="rounded-full bg-brand-800 px-3 py-1 text-white">Featured guide</span>
          <span className="rounded-full bg-brand-100 px-3 py-1 text-brand-900">{featured.category}</span>
          <span className="inline-flex items-center gap-1 text-ink-500">
            <Clock className="size-3.5" /> {featured.readingTime}
          </span>
        </div>
        <h2 className="mt-4 font-display text-2xl text-ink-900 sm:text-3xl">
          <Link href={`/guides/${featured.slug}`} className="hover:text-brand-800">
            {featured.title}
          </Link>
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-ink-600">{featured.summary}</p>
        <ul className="mt-5 grid gap-2 text-xs leading-6 text-ink-700 sm:grid-cols-3">
          {featured.keyTakeaways.map((point) => (
            <li key={point} className="flex items-start gap-2 rounded-xl border border-ink-100 bg-white p-3">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
        <div className="mt-6">
          <Link href={`/guides/${featured.slug}`} className="btn-primary inline-flex items-center gap-2">
            Read full guide <ArrowRight className="size-4" />
          </Link>
        </div>
      </article>

      {/* Remaining Guides Grid */}
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {rest.map((guide) => (
          <article key={guide.slug} className="card flex flex-col justify-between p-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="rounded-full bg-brand-50 px-2.5 py-1 font-semibold text-brand-800">
                  {guide.category}
                </span>
                <span className="inline-flex items-center gap-1 text-ink-400">
                  <Clock className="size-3.5" /> {guide.readingTime}
                </span>
              </div>
              <h2 className="mt-4 font-display text-xl leading-snug text-ink-900">
                <Link href={`/guides/${guide.slug}`} className="hover:text-brand-800">
                  {guide.title}
                </Link>
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-ink-600">{guide.summary}</p>
              <p className="mt-3 text-xs font-medium text-ink-400">For: {guide.audience}</p>
            </div>
            <div className="mt-5 border-t border-ink-100 pt-4">
              <Link
                href={`/guides/${guide.slug}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-800 hover:text-brand-900"
              >
                Read guide <ArrowRight className="size-4" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
