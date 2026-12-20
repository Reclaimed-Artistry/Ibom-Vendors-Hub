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

/* -------------------------------------------------------------------------- *
 * Duplicate listings within one store                                        *
 * -------------------------------------------------------------------------- */

/**
 * A listing is a shadow duplicate when another live listing in the SAME store
 * already says the same thing. Two vendors selling the same product is not
 * duplication: different storefront, different subdomain, different address,
 * price, photos and store description, and the Product JSON-LD already carries a
 * distinct per-store `seller`. What a reviewer flags is one merchant publishing
 * nine pages titled "Pygamas/ Nighties" whose descriptions differ by a verb.
 *
 * Measured on production: 33 of 96 live listings shared a name with a sibling in
 * their own store, against exactly one name shared between two different vendors.
 *
 * The test is prose similarity, not name equality, because the two cases in live
 * data point in opposite directions. JahGroup Properties lists four buildings all
 * named "Self-contained" and every one is a genuinely different page — a different
 * street, a different inspection fee, 200+ characters of the agent's own words —
 * so all four stay indexable. Work Community Nigeria lists two "Perfume" combos
 * whose 117- and 121-character descriptions differ by one stray "and", so one of
 * them is a shadow of the other.
 *
 * Like the character gate above, this is self-healing and reversible: the moment
 * a merchant writes something genuinely different, the sibling re-enters the
 * index on the next render with no code change.
 */

/** Similarity at or above which two listings are the same page for indexing. */
export const DUPLICATE_PROSE_SIMILARITY = 0.85;

/**
 * Longest prose prefix compared. Levenshtein is O(n²) and `description` allows
 * 6000 characters, so the comparison is capped; the length-ratio floor below is
 * what stops two long listings that merely share an opening from scoring as
 * though the rest matched too.
 */
const SIMILARITY_CHAR_CAP = 300;

/** Below this shorter/longer ratio, one listing says far more than the other. */
const SIMILARITY_LENGTH_RATIO_FLOOR = 0.6;

/** The fields the duplicate test reads. Deliberately narrower than `Product`. */
export interface DuplicateCheckListing {
  /** Stable identity, used for tie-breaking the order and for the result set. */
  slug: string;
  name: string;
  short_description?: string | null;
  description?: string | null;
  image_count?: number | null;
  created_at?: string | number | Date | null;
}

/** Collapses merchant-written text into the form compared for similarity. */
export function normaliseProse(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Reduces a listing name to the words that identify it, so "Pygamas/ Nighties"
 * and "pygamas  nighties" group together and punctuation or capitalisation
 * cannot be used to escape the group.
 */
export function normaliseListingName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

function createdTime(value: DuplicateCheckListing["created_at"]): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

/**
 * 0 (nothing in common) to 1 (identical) for two merchant descriptions.
 *
 * Empty prose scores 0, not 1: two listings with no description are not
 * duplicates of each other, they are both already excluded by the character
 * gate, and scoring them identical would elect an arbitrary "representative"
 * from among blank pages.
 */
export function proseSimilarity(a: string, b: string): number {
  const x = normaliseProse(a);
  const y = normaliseProse(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  const ratio = Math.min(x.length, y.length) / Math.max(x.length, y.length);
  if (ratio < SIMILARITY_LENGTH_RATIO_FLOOR) return 0;
  const xs = x.slice(0, SIMILARITY_CHAR_CAP);
  const ys = y.slice(0, SIMILARITY_CHAR_CAP);
  return Math.max(0, 1 - levenshtein(xs, ys) / Math.max(xs.length, ys.length));
}

/**
 * Best representative first: most merchant prose, then most photos, then oldest,
 * then slug. Deterministic so a store always keeps the same listing indexable
 * and its sitemap cannot flicker between crawls.
 */
function duplicateCheckOrder(a: DuplicateCheckListing, b: DuplicateCheckListing): number {
  const prose = listingProseLength(b) - listingProseLength(a);
  if (prose !== 0) return prose;
  const images = (b.image_count ?? 0) - (a.image_count ?? 0);
  if (images !== 0) return images;
  const created = createdTime(a.created_at) - createdTime(b.created_at);
  if (created !== 0) return created;
  return a.slug.localeCompare(b.slug);
}

/**
 * Slugs of the listings in one store that should stay out of the index because a
 * better sibling already says the same thing. Pass every live listing of a single
 * store; a listing is only ever compared with its own siblings.
 *
 * Greedy, but order-independent because the group is sorted first: each listing
 * is kept unless it shadows one already kept, so every genuinely distinct
 * description in a group survives and only the repetitions are dropped.
 */
export function shadowDuplicateSlugs(listings: DuplicateCheckListing[]): Set<string> {
  const groups = new Map<string, DuplicateCheckListing[]>();
  for (const listing of listings) {
    const key = normaliseListingName(listing.name);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(listing);
    else groups.set(key, [listing]);
  }

  const suppressed = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const kept: DuplicateCheckListing[] = [];
    for (const listing of [...group].sort(duplicateCheckOrder)) {
      const shadows = kept.some(
        (other) => proseSimilarity(listingProse(listing), listingProse(other)) >= DUPLICATE_PROSE_SIMILARITY,
      );
      if (shadows) suppressed.add(listing.slug);
      else kept.push(listing);
    }
  }
  return suppressed;
}

/** Whether one listing is a shadow of a better sibling among `listings`. */
export function isShadowDuplicate(
  listing: DuplicateCheckListing,
  listings: DuplicateCheckListing[],
): boolean {
  return shadowDuplicateSlugs(listings).has(listing.slug);
}
