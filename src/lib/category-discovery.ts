/**
 * Which marketplace categories buyers are invited to browse.
 *
 * AdSense reviewed ibomvendorshub.com and returned "Low value content". 12 of
 * the 31 active categories had not one live storefront behind them, so every
 * navigation surface — homepage tiles, the badge rows on /browse and /stores,
 * the footer — offered a link labelled "0 vendors" that led to a page with
 * nothing to buy. For a shopper that is a dead end; for a reviewer it is a thin
 * page one click from the homepage.
 *
 * This filters discovery lists only. It deliberately does NOT:
 *
 *   - hide the category page itself. `/browse?category=hotels-shortlets` still
 *     resolves, still renders its editorial panel from src/lib/category-guides.ts
 *     and still explains the trade, so a direct visit or a crawl lands on
 *     substantive copy rather than a bare empty box.
 *   - filter the merchant category picker. A trade hidden from onboarding can
 *     never gain its first vendor, which would make the emptiness permanent.
 *   - change any count that describes the platform. The hero "Categories" stat
 *     keeps the full taxonomy, because 31 categories is a true claim about what
 *     Ibom Vendors Hub supports.
 *
 * The rule is self-healing in both directions: the first live vendor in a
 * category returns it to every discovery list on the next render, and a category
 * whose vendors all go offline leaves them again, with no code change either way.
 *
 * Kept free of imports so scripts/test-content-quality.ts can exercise it — that
 * guard is filesystem-only and must not pull in the database or next/cache.
 */

/** The two fields the filter needs from `getCategoriesWithCounts()`. */
interface CountedCategory {
  slug: string;
  /** Live storefronts assigned to this category, whether or not they have stock. */
  store_count: number;
}

/**
 * Categories worth showing a buyer, in the order the database returned them.
 *
 * `activeSlug` is the category the current page is filtered by. It always stays
 * in the list even when it has no vendor, so a vendor-less category reached by
 * its own URL never loses its highlighted badge — losing it would leave the page
 * showing results for a filter the visitor cannot see.
 */
export function discoverableCategories<T extends CountedCategory>(
  categories: T[],
  activeSlug?: string | null,
): T[] {
  return categories.filter((category) => category.store_count > 0 || category.slug === activeSlug);
}
