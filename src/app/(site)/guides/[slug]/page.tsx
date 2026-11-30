import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Users } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { getGuideBySlug, MARKETPLACE_GUIDES } from "@/lib/guides";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/structured-data";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) {
    return publicMetadata({
      title: "Guide Not Found · Ibom Vendors Hub",
      description: "Marketplace and business guides for Akwa Ibom State.",
      url: siteUrl("/guides"),
      index: false,
    });
  }
  return publicMetadata({
    title: `${guide.title} · Ibom Vendors Hub`,
    description: guide.summary,
    url: siteUrl(`/guides/${guide.slug}`),
  });
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) notFound();

  const related = MARKETPLACE_GUIDES.filter((item) => item.slug !== guide.slug).slice(0, 3);
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.summary,
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    author: { "@type": "Organization", name: "Ibom Vendors Hub Editorial Team" },
    publisher: { "@type": "Organization", name: "Ibom Vendors Hub", url: siteUrl() },
    mainEntityOfPage: siteUrl(`/guides/${guide.slug}`),
  };
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  return (
    <div className="container-page max-w-4xl py-10">
      <JsonLd
        data={breadcrumbStructuredData([
          { name: "Ibom Vendors Hub", url: siteUrl() },
          { name: "Guides", url: siteUrl("/guides") },
          { name: guide.title, url: siteUrl(`/guides/${guide.slug}`) },
        ])}
      />
      <JsonLd data={articleSchema} />
      <JsonLd data={faqSchema} />

      <Link
        href="/guides"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-800 hover:underline"
      >
        <ArrowLeft className="size-3.5" /> Back to all guides
      </Link>

      <article className="mt-4 rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <header className="border-b border-ink-100 pb-6">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-full bg-brand-50 px-3 py-1 font-semibold text-brand-800">
              {guide.category}
            </span>
            <span className="inline-flex items-center gap-1 text-ink-500">
              <Clock className="size-3.5" /> {guide.readingTime}
            </span>
            <span className="inline-flex items-center gap-1 text-ink-500">
              <Users className="size-3.5" /> {guide.audience}
            </span>
            <span className="text-ink-400">Updated {guide.updatedAt}</span>
          </div>
          <h1 className="mt-4 font-display text-3xl leading-tight text-ink-900 sm:text-4xl">
            {guide.title}
          </h1>
          <p className="mt-4 text-base leading-7 text-ink-600">{guide.summary}</p>

          <div className="mt-6 rounded-2xl border border-brand-200 bg-brand-50/60 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-900">Key takeaways</p>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-ink-800">
              {guide.keyTakeaways.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-1 size-4 shrink-0 text-brand-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </header>

        <nav aria-label="Guide sections" className="my-6 rounded-2xl bg-ink-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">In this guide</p>
          <ul className="mt-2 grid gap-1.5 text-sm sm:grid-cols-2">
            {guide.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="font-medium text-brand-800 hover:underline">
                  {section.heading}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="space-y-8">
          {guide.sections.map((section) => (
            <section key={section.id} id={section.id}>
              <h2 className="font-display text-2xl text-ink-900">{section.heading}</h2>
              <div className="mt-3 space-y-4 text-sm leading-7 text-ink-700">
                {section.paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
              {section.bullets?.length ? (
                <ul className="mt-4 space-y-2 rounded-2xl border border-ink-100 bg-ink-50/70 p-4 text-sm leading-6 text-ink-800">
                  {section.bullets.map((bullet, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-1 size-4 shrink-0 text-brand-700" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>

        <section className="mt-10 border-t border-ink-100 pt-8">
          <h2 className="font-display text-2xl text-ink-900">Frequently asked questions</h2>
          <dl className="mt-4 divide-y divide-ink-100">
            {guide.faqs.map((faq) => (
              <div key={faq.question} className="py-4">
                <dt className="text-sm font-semibold text-ink-900">{faq.question}</dt>
                <dd className="mt-2 text-sm leading-7 text-ink-600">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="mt-8 flex flex-wrap gap-3 rounded-2xl bg-ink-900 p-6 text-white">
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl">Put this guide into action</p>
            <p className="mt-1 text-xs leading-6 text-ink-300">
              Explore live verified Akwa Ibom businesses or start using our storefront and lending tools.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={guide.ctaHref} className="btn-gold">
              {guide.ctaLabel} <ArrowRight className="size-4" />
            </Link>
            <Link href={guide.secondaryHref} className="btn-secondary border-white/20 bg-transparent text-white hover:bg-white/10">
              {guide.secondaryLabel}
            </Link>
          </div>
        </div>
      </article>

      <section className="mt-10">
        <h2 className="font-display text-2xl text-ink-900">More Akwa Ibom guides</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {related.map((item) => (
            <Link key={item.slug} href={`/guides/${item.slug}`} className="card p-5 hover:border-brand-200">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">{item.category}</p>
              <p className="mt-2 text-sm font-semibold leading-snug text-ink-900">{item.title}</p>
              <p className="mt-2 text-xs text-ink-500">{item.readingTime}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
