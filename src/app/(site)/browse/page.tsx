import { ListingMedia } from "@/components/listing-media";
import type { Metadata } from "next";
import { JsonLd } from "@/components/json-ld";
import { listingCanonical, listingPage, publicMetadata, seoDescription, siteUrl } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/structured-data";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, ClipboardCheck, Search, SlidersHorizontal } from "lucide-react";
import { getCategoriesWithCounts, searchMarketplace } from "@/lib/storefront";
import { discoverableCategories, publicCategory, unfilteredListingPath } from "@/lib/category-discovery";
import { listingAltText } from "@/lib/listing-presentation";
import { getSettings } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";
import { Badge, EmptyState, Pagination } from "@/components/ui";
import { SmartSearch } from "@/components/smart-search";
import { CategoryGuidePanel } from "@/components/category-guide-panel";
import { getCategoryBookingProfile, isArtisanCategorySlug } from "@/lib/artisan-bookings";

interface BrowseParams { q?: string; category?: string; sort?: string; kind?: string; page?: string }

export async function generateMetadata({ searchParams }: { searchParams: Promise<BrowseParams> }): Promise<Metadata> {
  const sp = await searchParams;
  const categories = await getCategoriesWithCounts();
  // Thrown here so that no metadata is ever produced for a category that is not a
  // public destination. Left to fall through, this would emit a title, a
  // description and — worst of all — a canonical pointing at a URL we are
  // actively telling crawlers not to visit. A canonical for `?category=bogus-slug`
  // is worse than none, because it asserts the URL is the preferred copy of itself.
  //
  // This does NOT change the HTTP status line, and neither does the identical
  // check in the page body. Both were verified against a running server: the
  // response is a 200 carrying the site shell and a redirect, never a 3xx. The
  // reason and the three fixes that were tried are documented at the top of
  // src/lib/category-discovery.ts. The body check is still needed because this
  // one does not fire on a client-side navigation, where metadata is not
  // re-requested.
  if (sp.category && !publicCategory(categories, sp.category)) {
    redirect(unfilteredListingPath("/browse", { q: sp.q, sort: sp.sort, kind: sp.kind }));
  }
  const category = categories.find((item) => item.slug === sp.category);
  const subject = category?.name || (sp.kind === "service" ? "Local Services" : "Products & Services");
  const page = listingPage(sp.page);
  return publicMetadata({
    title: `${sp.q ? `Search: ${seoDescription(sp.q, "", 60)}` : `${subject} in Akwa Ibom`}${page > 1 ? ` — Page ${page}` : ""} · Ibom Vendors Hub`,
    description: category?.description || `Browse ${subject.toLowerCase()} from verified vendors in Uyo and across Akwa Ibom, Nigeria. Compare listings, visit local storefronts and contact vendors.`,
    url: listingCanonical(siteUrl("/browse"), { ...sp, category: category?.slug }),
    // Page 1 of a view is what the sitemap lists, so page 1 is what the index
    // gets. Deeper pages are the same card grid with a different offset and no
    // words of their own — exactly the near-duplicate padding a reviewer counts
    // as low value — so they stay crawlable and browsable but unlisted. `kind`
    // permutations are treated the same way for the same reason, which also
    // brings the robots decision back into agreement with the sitemap, which
    // never emitted a `kind` URL.
    index: !sp.q && page === 1 && !sp.kind
      && (!sp.category || Boolean(category && category.product_count > 0)),
  });
}
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<BrowseParams>;
}) {
  const sp = await searchParams;
  const categories = await getCategoriesWithCounts();

  // Categories are fetched first and the redirect happens before the listing
  // query, and that ordering is worth keeping: a redirecting URL never pays for a
  // marketplace search it is about to throw away. The loader is wrapped in React
  // `cache()` and `generateMetadata` above has already resolved it for this
  // request, so fetching it ahead of the rest is a cache hit rather than an extra
  // round trip.
  //
  // A category with no live vendor is not a public destination, and neither is a
  // slug that does not exist. Both used to resolve here and render the unfiltered
  // list behind a category heading, which left `?category=anything-at-all` as an
  // unbounded set of crawlable URLs and kept vendor-less trades publicly readable
  // even though no surface linked to them any more.
  //
  // What this delivers is a redirect inside a 200 response, not an HTTP 3xx. The
  // (site) shell is synchronous, so Next flushes the status line and the document
  // head before any page code runs and a later `redirect()` cannot retract them;
  // React falls back to a `NEXT_REDIRECT` marker in the RSC payload plus a
  // `<meta http-equiv="refresh">`. A browser leaves immediately either way. The
  // ordering above was tried specifically to win that race and does not — see the
  // header of src/lib/category-discovery.ts for the three attempts and for why a
  // true 307 would need middleware, which cannot reach Postgres on the edge
  // runtime. The response carries `noindex, nofollow, noarchive` and no category
  // content whatsoever, and nothing links to it or lists it in the sitemap.
  //
  // The redirect is deliberately temporary. Whether a category is public depends
  // on live vendor data, so the first vendor to join a trade makes this same URL
  // valid again; a permanent redirect would be cached by crawlers and the CDN and
  // would keep suppressing it after the category came back. `permanentRedirect`
  // must not be used here.
  if (sp.category && !publicCategory(categories, sp.category)) {
    redirect(unfilteredListingPath("/browse", { q: sp.q, sort: sp.sort, kind: sp.kind }));
  }

  const page = listingPage(sp.page);
  const limit = 24;
  const [{ products, total }, settings] = await Promise.all([
    searchMarketplace({
      search: sp.q,
      categorySlug: sp.category,
      sort: (sp.sort as "newest" | "price_asc" | "price_desc" | "rating") ?? "newest",
      kind: sp.kind === "service" ? "service" : sp.kind === "product" ? "product" : undefined,
      limit,
      offset: (page - 1) * limit,
    }),
    getSettings(),
  ]);

  // Resolved from the unfiltered list, and guaranteed public by the redirect
  // above: past this point a present `sp.category` always has a live vendor.
  const activeCategory = categories.find((category) => category.slug === sp.category);
  // Badges list public categories only. The active one is always among them now,
  // so the list no longer needs an exception to keep its own badge highlighted.
  const visibleCategories = discoverableCategories(categories);
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  const buildHref = (nextPage: number) => {
    const params = new URLSearchParams();
    if (sp.q) params.set("q", sp.q);
    if (sp.category) params.set("category", sp.category);
    if (sp.sort) params.set("sort", sp.sort);
    if (sp.kind) params.set("kind", sp.kind);
    params.set("page", String(nextPage));
    return `/browse?${params.toString()}`;
  };

  return (
    <div className="container-page py-10">
      {!sp.q ? <JsonLd data={breadcrumbStructuredData([
        { name: "Ibom Vendors Hub", url: siteUrl() },
        { name: "Marketplace", url: siteUrl("/browse") },
        ...(activeCategory ? [{ name: activeCategory.name, url: listingCanonical(siteUrl("/browse"), { category: activeCategory.slug }) }] : []),
      ])} /> : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink-900">
            {sp.q ? `Results for “${sp.q}”` : sp.category ? categories.find((c) => c.slug === sp.category)?.name ?? "Browse" : "Browse the marketplace"}
          </h1>
          <p className="mt-1 text-sm text-ink-500">{total} listing{total === 1 ? "" : "s"} from verified Akwa Ibom vendors</p>
        </div>
        <SmartSearch
          action="/browse"
          marketplace
          placeholder="Search products or services"
          initialQuery={sp.q ?? ""}
          hiddenFields={sp.category ? { category: sp.category } : undefined}
          className="w-full max-w-md"
        />
      </div>

      {!sp.q && activeCategory ? <div className="mt-4 max-w-3xl text-sm leading-7 text-ink-600">
        {activeCategory.description ? <p>{activeCategory.description}</p> : null}
        <Link href={`/stores?category=${activeCategory.slug}`} className="font-semibold text-brand-800 underline">Discover {activeCategory.name.toLowerCase()} vendors in Akwa Ibom →</Link>
      </div> : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Link href="/browse" className={`badge ${!sp.category ? "bg-brand-800 text-white" : "bg-white text-ink-600 border border-ink-200"}`}>
          All categories
        </Link>
        {visibleCategories.map((category) => (
          <Link
            key={category.id}
            href={`/browse?category=${category.slug}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`}
            className={`badge ${sp.category === category.slug ? "bg-brand-800 text-white" : "bg-white text-ink-600 border border-ink-200"}`}
          >
            {category.name}
            <span className="opacity-60">{category.store_count}</span>
          </Link>
        ))}
      </div>

      {isArtisanCategorySlug(sp.category) ? (() => {
        const artisanProfile = getCategoryBookingProfile(sp.category);
        return (
          <div className="mt-6 rounded-2xl border border-brand-200 bg-brand-50/70 p-5">
            <div className="flex flex-col items-start justify-between gap-4 lg:flex-row">
              <div className="flex w-full min-w-0 items-start gap-3 lg:w-auto lg:flex-1">
                <ClipboardCheck className="mt-0.5 size-5 shrink-0 text-brand-700" />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div>
                    <h2 className="text-sm font-bold text-ink-900">{artisanProfile.requirementsTitle}</h2>
                    <p className="mt-0.5 text-xs text-ink-600">
                      Every artisan in this category collects these service &amp; site readiness details during booking:
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {artisanProfile.tradesCovered.map((trade) => (
                      <span key={trade} className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-brand-900 ring-1 ring-brand-200">
                        {trade}
                      </span>
                    ))}
                  </div>
                  <ul className="grid gap-1.5 text-xs leading-5 text-ink-800 sm:grid-cols-2">
                    {artisanProfile.requirements.map((req, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <Link href="/register" className="btn-secondary btn-sm shrink-0">
                Work in this trade? Open storefront →
              </Link>
            </div>
          </div>
        );
      })() : null}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-100 bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-sm text-ink-500">
          <SlidersHorizontal className="size-4" /> Refine
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
          {[
            { key: "newest", label: "Newest" },
            { key: "rating", label: "Top rated" },
            { key: "price_asc", label: "Price: low to high" },
            { key: "price_desc", label: "Price: high to low" },
          ].map((option) => {
            const params = new URLSearchParams();
            if (sp.q) params.set("q", sp.q);
            if (sp.category) params.set("category", sp.category);
            if (sp.kind) params.set("kind", sp.kind);
            params.set("sort", option.key);
            const active = (sp.sort ?? "newest") === option.key;
            return (
              <Link key={option.key} href={`/browse?${params.toString()}`} className={active ? "rounded-lg bg-ink-900 px-2.5 py-1.5 text-white" : "rounded-lg px-2.5 py-1.5 text-ink-500 hover:bg-ink-100"}>
                {option.label}
              </Link>
            );
          })}
          <span className="mx-1 hidden h-5 w-px bg-ink-200 sm:block" />
          {[
            { key: "", label: "Everything" },
            { key: "product", label: "Products" },
            { key: "service", label: "Services" },
          ].map((option) => {
            const params = new URLSearchParams();
            if (sp.q) params.set("q", sp.q);
            if (sp.category) params.set("category", sp.category);
            if (sp.sort) params.set("sort", sp.sort);
            if (option.key) params.set("kind", option.key);
            const active = (sp.kind ?? "") === option.key;
            return (
              <Link key={option.label} href={`/browse?${params.toString()}`} className={active ? "rounded-lg bg-ink-900 px-2.5 py-1.5 text-white" : "rounded-lg px-2.5 py-1.5 text-ink-500 hover:bg-ink-100"}>
                {option.label}
              </Link>
            );
          })}
        </div>
      </div>

      {products.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title={sp.q ? "Nothing matched that search" : activeCategory ? `No ${activeCategory.name.toLowerCase()} listings are live yet` : "No listings match those filters"}
            description={sp.q ? "Try a different keyword, another category, or browse every vendor on the platform." : activeCategory ? "Verified vendors in this trade have not published listings yet. What to check when they do is set out below." : "Try a different filter, or browse every vendor on the platform."}
            action={<Link href={sp.q ? "/browse" : "/register"} className="btn-primary">{sp.q ? "Clear filters" : "Open a free storefront"}</Link>}
          />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <Link key={product.id} href={`/s/${product.store_slug}/products/${product.slug}`} className="group card overflow-hidden">
              <div className="relative aspect-square overflow-hidden bg-ink-100">
                <ListingMedia src={product.images?.[0]?.url ?? "/images/seed/product-jollof.svg"} mimeType={product.images?.[0]?.mime_type} alt={listingAltText({ name: product.name, storeName: product.store_name, categoryName: product.category_name })} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                {!product.is_available ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-bold uppercase tracking-wide text-ink-700">Unavailable</span>
                ) : null}
                {product.made_to_order ? (
                  <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-800">Made to order</span>
                ) : null}
              </div>
              <div className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">{product.store_name}</p>
                <p className="mt-1 line-clamp-1 text-sm font-semibold text-ink-900">{product.name}</p>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-sm font-bold text-ink-900">
                    {product.pricing_type === "quotation" ? "Request quote" : `${product.pricing_type === "from" ? "From " : ""}${formatMoney(product.price, product.currency, settings.currency_symbol)}`}
                  </span>
                  {product.compare_at_price ? (
                    <span className="text-xs text-ink-400 line-through">{formatMoney(product.compare_at_price, product.currency, settings.currency_symbol)}</span>
                  ) : null}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  {product.kind === "service" ? <Badge tone="info">{product.attributes?.listing_type ?? "Service"}</Badge> : null}
                  {product.condition ? <Badge tone="neutral">{product.condition}</Badge> : null}
                  {product.rating_count > 0 ? <span className="text-[11px] text-gold-700">★ {product.rating_avg} ({product.rating_count})</span> : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {activeCategory ? (
        <CategoryGuidePanel
          slug={activeCategory.slug}
          name={activeCategory.name}
          empty={products.length === 0}
          relatedHref={`/stores?category=${activeCategory.slug}`}
          relatedLabel={`See ${activeCategory.name.toLowerCase()} vendors in Akwa Ibom →`}
        />
      ) : null}

      <Pagination page={page} totalPages={totalPages} buildHref={buildHref} />

      <section className="mt-12 rounded-3xl border border-ink-100 bg-white p-6 sm:p-8">
        <div className="grid gap-6 md:grid-cols-[1.4fr_0.6fr] md:items-center">
          <div>
            <h2 className="font-display text-xl text-ink-900">
              Buying safely across Uyo and Akwa Ibom&apos;s 31 LGAs
            </h2>
            <p className="mt-2 text-sm leading-7 text-ink-600">
              Every vendor listed in our marketplace directory undergoes NIN and proof-of-residence review prior to approval. Compare fixed prices, starting-from estimates, and made-to-order timelines—and keep your secret 6-digit Delivery PIN private until your item physically arrives or you collect it at the merchant&apos;s shop.
            </p>
          </div>
          <div className="flex flex-col gap-2 text-xs font-semibold">
            <Link href="/guides/safe-online-shopping-guide-akwa-ibom" className="btn-secondary justify-center">
              Safe online shopping guide →
            </Link>
            <Link href="/guides/akwa-ibom-delivery-pickup-zones-guide" className="btn-ghost justify-center">
              Delivery &amp; shop pickup guide →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
