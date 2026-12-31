/**
 * Which marketplace categories are public.
 *
 * AdSense reviewed ibomvendorshub.com and returned "Low value content". Twelve
 * of the active categories had not one live storefront behind them, so every
 * navigation surface — homepage tiles, the badge rows on /browse and /stores,
 * the footer — offered a link labelled "0 vendors" that led to a page with
 * nothing to buy. For a shopper that is a dead end; for a reviewer it is a thin
 * page one click from the homepage.
 *
 * The rule is that a category is public when at least one live vendor is
 * assigned to it, and that single rule now governs two things:
 *
 *   - Discovery lists show public categories only, so no surface advertises a
 *     trade nobody has joined yet.
 *   - A category URL that is not public redirects to the unfiltered list. It
 *     used to resolve and render its editorial panel, which kept a stale or
 *     hand-typed `/browse?category=hotels-shortlets` publicly readable and
 *     crawlable even though nothing linked to it.
 *
 * A public category with no listings yet is a different case and is untouched:
 * it has a vendor, so it stays listed and its URL still resolves, rendering the
 * editorial panel from src/lib/category-guides.ts and an honest "no listings are
 * live yet" state rather than a bare empty box. Indexing is decided separately,
 * in src/lib/seo.ts, by whether there is anything to index.
 *
 * This deliberately does NOT:
 *
 *   - filter the merchant category picker. A trade hidden from onboarding can
 *     never gain its first vendor, which would make the emptiness permanent.
 *   - change any count that describes the platform. The hero "Categories" stat
 *     keeps the full taxonomy, because the number of categories the marketplace
 *     supports is a true claim even where a trade has nobody in it yet.
 *
 * Both directions are self-healing with no code change: the first live vendor in
 * a category returns it to every list and makes its URL resolve again, and a
 * category whose vendors all go offline leaves them. That is why the redirect
 * must stay temporary — see `unfilteredListingPath`'s callers.
 *
 * How the redirect actually reaches the visitor — read this before assuming it
 * is an HTTP 3xx, because on these routes it is not. Both /browse and /stores
 * are force-dynamic under the (site) shell, and that shell is synchronous:
 * src/app/layout.tsx and src/app/(site)/layout.tsx are plain `function`
 * components, so Next flushes the document head and the 200 status line before
 * any page code runs. A `redirect()` thrown afterwards cannot retract a status
 * that has already gone out, so React degrades it to what it can still do
 * inside the streamed body: a `NEXT_REDIRECT` marker in the RSC payload, which
 * the client router honours instantly, plus a `<meta http-equiv="refresh">`
 * fallback for anything that does not run JS. layout.tsx documents the same
 * flush ordering as the reason the AdSense tags are written into an explicit
 * <head> rather than emitted through the Metadata API.
 *
 * Three ways of getting a true 307 from here were tried and all still returned
 * 200: moving the throw ahead of the listing fetch, repeating it in
 * generateMetadata (which Next resolves before any byte is sent), and making
 * the root layout async. The redirects that DO produce a 307 in this app —
 * /vendor, /account, /welcome — are thrown from an async *layout*, which runs
 * before its children, and a layout cannot see search params. Emitting a real
 * 3xx for a query-string condition therefore means deciding it in middleware,
 * and middleware runs on the edge runtime where src/lib/db.ts (pg's Pool plus
 * node:async_hooks) cannot be imported. That trade was put to the product owner
 * and the shell-level redirect was accepted: the response a crawler receives
 * carries no category content at all — only the site chrome and the redirect —
 * alongside `noindex, nofollow, noarchive`, and nothing links to the URL or
 * lists it in the sitemap, so it is not discoverable except by guessing.
 *
 * Kept free of imports so scripts/test-content-quality.ts can exercise it — that
 * guard is filesystem-only and must not pull in the database or next/cache.
 */

/** The two fields the public-category rule needs from `getCategoriesWithCounts()`. */
interface CountedCategory {
  slug: string;
  /** Live storefronts assigned to this category, whether or not they have stock. */
  store_count: number;
}

/**
 * Categories worth showing a buyer, in the order the database returned them.
 *
 * The caller's array is not mutated.
 */
export function discoverableCategories<T extends CountedCategory>(categories: T[]): T[] {
  return categories.filter((category) => category.store_count > 0);
}

/**
 * The category a public URL may filter by, or null when no URL may.
 *
 * Null covers both ways a slug fails to be a public destination: a slug that
 * does not exist at all, and a real category with no live vendor. Callers treat
 * the two alike, because `?category=anything-at-all` is otherwise an unbounded
 * set of crawlable URLs that all render the same unfiltered list.
 */
export function publicCategory<T extends CountedCategory>(
  categories: T[],
  slug?: string | null,
): T | null {
  if (!slug) return null;
  return categories.find((category) => category.slug === slug && category.store_count > 0) ?? null;
}

/**
 * The unfiltered list URL a non-public category redirects to.
 *
 * Only the parameters that still mean something without a category filter are
 * carried over. `category` goes because it is the thing being dropped, and
 * `page` goes with it: page numbers are relative to the filtered result set, so
 * preserving one would land the visitor on an arbitrary offset of an unrelated
 * list, or past the end of it. A search term, a sort and a product/service split
 * all still describe what the visitor wanted, so they survive.
 */
export function unfilteredListingPath(path: string, keep: Record<string, string | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(keep)) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
