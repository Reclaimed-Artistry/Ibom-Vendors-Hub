/**
 * Content-quality gates for indexable marketplace pages.
 *
 * AdSense reviewed ibomvendorshub.com and returned "Low value content". The
 * measurable cause on this codebase is thin listing pages: of 70 live listings,
 * 14 carried no merchant description at all and 24 carried fewer than 40
 * characters, so 53 indexable URLs whose only unique prose was a phrase such as
 * "Quality watch". Everything else on those pages (buyer protection, sign-in
 * prompts, vendor card) is boilerplate shared by every listing, which is exactly
 * the pattern Google's reviewers flag.
 *
 * The fix is not to hide those listings from shoppers — they stay fully
 * browsable and buyable — but to stop asking Google to index a page that has
 * nothing unique to say. The gate is deliberately derived from merchant-written
 * text only, so it self-heals: the moment a vendor writes a real description the
 * listing becomes indexable again with no code change, and re-enters the sitemap
 * on the next crawl.
 */

/** Unique merchant prose a listing needs before it is worth putting in the index. */
export const INDEXABLE_LISTING_PROSE_CHARS = 120;

/**
 * Length a storefront description should reach to describe a real business
 * properly. Used only as the target in the vendor description builder — it is
 * deliberately not an indexing gate, because a storefront with a short
 * description but live listings is still a genuine, useful page. All 28 live
 * storefronts currently sit between 22 and 617 characters, so this is the gap
 * the builder exists to close with the merchant's own words.
 */
export const TARGET_STORE_DESCRIPTION_WORDS = 300;

interface ListingProse {
  short_description?: string | null;
  description?: string | null;
}

/** Collapses the merchant-written fields into the one string that is unique to this listing. */
export function listingProse(listing: ListingProse): string {
  return [listing.short_description, listing.description]
    .map((value) => (value ?? "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}

export function listingProseLength(listing: ListingProse): number {
  return listingProse(listing).length;
}

/**
 * True when a live listing carries enough of its own words to be indexed.
 * Boilerplate, prices and photos are not counted: they do not distinguish one
 * page from another.
 */
export function listingIsIndexable(listing: ListingProse): boolean {
  return listingProseLength(listing) >= INDEXABLE_LISTING_PROSE_CHARS;
}

/**
 * How much more merchant prose is needed, for vendor-facing guidance. Returns 0
 * once the listing clears the gate.
 */
export function listingProseGap(listing: ListingProse): number {
  return Math.max(0, INDEXABLE_LISTING_PROSE_CHARS - listingProseLength(listing));
}
