/**
 * Content-quality regression guard.
 *
 * AdSense reviewed ibomvendorshub.com and returned "Low value content". Two
 * things caused it, and neither is visible to the type system or to any other
 * test in this suite:
 *
 *   1. Listing pages whose only unique prose was a merchant phrase such as
 *      "Quality watch" were offered to the index anyway — 53 of 70 live
 *      listings carried fewer than 80 characters of their own words. The fix
 *      gates indexing on merchant-written text (src/lib/content-quality.ts) and
 *      keeps the sitemap in step with it. If a refactor drops that gate, thin
 *      pages re-enter the index and the finding returns.
 *   2. Category pages carried at most a one-line database description, and the
 *      22 categories with no live listings rendered a bare empty box behind a
 *      link from the main navigation. The fix is the editorial layer in
 *      src/lib/category-guides.ts. If a category is added without an entry, or
 *      an entry is thinned out, that page goes low-value again.
 *   3. Twelve of those categories had no live vendor at all, yet every
 *      navigation surface still linked to them, so a buyer one click from the
 *      homepage was handed a tile reading "0 vendors". The fix is
 *      src/lib/category-discovery.ts: a category is public only when a live
 *      vendor is assigned to it, discovery lists show public categories only,
 *      and a category URL that is not public redirects to the unfiltered list
 *      rather than resolving. The merchant picker stays unfiltered. If a surface
 *      reverts to the unfiltered list, if the redirect goes away or is made
 *      permanent, or if the picker starts filtering, the dead ends come back —
 *      or a trade can never gain its first vendor.
 *   4. Merchants duplicated themselves rather than each other: 33 of 96 live
 *      listings shared a name with a sibling in the same store, and one store
 *      had nine pages titled "Pygamas/ Nighties" that differed only by which
 *      photos were uploaded. The fix is the shadow-duplicate gate, which keeps
 *      the best-written listing of a same-named group and leaves the rest out of
 *      the index while they stay browsable and buyable, plus a warning in the
 *      vendor form so the next one is caught before it is published. If the
 *      similarity test is loosened, or the election stops being deterministic, a
 *      store can flood the index with near-identical pages.
 *
 * The floors below are recorded at the values the content actually has. They are
 * not aspirational targets: they exist so that deleting copy cannot pass
 * unnoticed. Shrinking a category entry or a guide therefore requires a
 * deliberate edit to the table here, which is the point.
 *
 * This script is deliberately static (filesystem only: no database, no network)
 * so it can gate `npm run build`, `vercel-build` and CI alike.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  DUPLICATE_PROSE_SIMILARITY,
  INDEXABLE_LISTING_PROSE_CHARS,
  TARGET_STORE_DESCRIPTION_WORDS,
  isShadowDuplicate,
  listingIsIndexable,
  listingProse,
  listingProseGap,
  listingProseLength,
  normaliseListingName,
  proseSimilarity,
  shadowDuplicateSlugs,
} from "../src/lib/content-quality";
import { composeDescription, countWords } from "../src/components/store-description-builder";
import { CATEGORY_GUIDES, CATEGORY_GUIDE_SLUGS, categoryGuideFor } from "../src/lib/category-guides";
import { discoverableCategories, publicCategory, unfilteredListingPath } from "../src/lib/category-discovery";
import { MARKETPLACE_GUIDES, buyerGuides, featuredGuides } from "../src/lib/guides";
import {
  ALT_TEXT_MAX_CHARS,
  attributeRows,
  attributeValueText,
  distinctAboutCopy,
  listingAltText,
} from "../src/lib/listing-presentation";

const read = (path: string) => readFileSync(path, "utf8");
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Active marketplace categories as configured in production. A new category must
 * be added here, to CATEGORY_GUIDES and to CATEGORY_COPY_FLOOR in the same
 * change, or its pages render without the editorial layer that keeps them
 * substantive.
 */
const ACTIVE_CATEGORY_SLUGS = [
  "fashion-clothing",
  "food-restaurants",
  "beauty-personal-care",
  "electronics-gadgets",
  "general-retail",
  "house-agents-realtors",
  "shoes-footwear",
  "services-professionals",
  "counseling-guidance",
  "artisans-carpentry-woodwork",
  "artisans-electrical-solar",
  "artisans-plumbing-water",
  "artisans-pop-painting-finishing",
  "artisans-masonry-welding-construction",
  "artisans-ac-auto-mechanical",
  "artisans-home-domestic-trades",
  "agriculture-livestock",
  "events-rentals",
  "hotels-shortlets",
  "transport-logistics",
  "groceries-foodstuff",
  "building-materials-hardware",
  "education-training",
  "printing-branding",
  "automobiles-vehicle-sales",
  "digital-online-services",
  "wines-drinks",
  "security-service",
  "branding-packaging",
  "private-tutor",
  "household-products",
  "content-creation",
];

/** Per-field minimum substance for one category page's editorial layer. */
const MIN_INTRO = 182;
const MIN_FULFILMENT = 183;
const MIN_SELLER_NOTE = 132;
const MIN_BULLET = 64;
const REQUIRED_BULLETS = 4;

/**
 * Recorded total length (characters) of intro + fulfilment + seller note +
 * buyer checklist for each category. A per-slug floor rather than one shared
 * minimum, so thinning a long entry is caught as surely as thinning a short one.
 */
const CATEGORY_COPY_FLOOR: Record<string, number> = {
  "fashion-clothing": 1501,
  "food-restaurants": 1323,
  "beauty-personal-care": 1271,
  "electronics-gadgets": 1300,
  "general-retail": 1218,
  "house-agents-realtors": 1257,
  "shoes-footwear": 1147,
  "services-professionals": 1104,
  "counseling-guidance": 1044,
  "artisans-carpentry-woodwork": 1183,
  "artisans-electrical-solar": 1173,
  "artisans-plumbing-water": 1007,
  "artisans-pop-painting-finishing": 1156,
  "artisans-masonry-welding-construction": 1073,
  "artisans-ac-auto-mechanical": 1043,
  "artisans-home-domestic-trades": 970,
  "agriculture-livestock": 1087,
  "events-rentals": 999,
  "hotels-shortlets": 1054,
  "transport-logistics": 946,
  "groceries-foodstuff": 1060,
  "building-materials-hardware": 960,
  "education-training": 948,
  "printing-branding": 1023,
  "automobiles-vehicle-sales": 1088,
  "digital-online-services": 1068,
  "wines-drinks": 1006,
  "security-service": 1011,
  "branding-packaging": 999,
  "private-tutor": 938,
  "household-products": 923,
  "content-creation": 1631,
};

/**
 * Recorded section word counts for the guides library — the site's substantial
 * original content, and a large part of why it can be approved at all.
 */
const GUIDE_BODY_WORD_FLOOR: Record<string, number> = {
  "safe-online-shopping-guide-akwa-ibom": 392,
  "start-your-online-storefront-akwa-ibom": 296,
  "hiring-verified-artisans-akwa-ibom": 266,
  "akwa-ibom-delivery-pickup-zones-guide": 338,
  "msme-business-loan-readiness-akwa-ibom": 282,
  "property-inspection-safety-guide-akwa-ibom": 335,
  "how-delivery-pin-escrow-works-akwa-ibom": 780,
  "vendor-payouts-and-balances-akwa-ibom": 740,
  "writing-listing-descriptions-that-sell-akwa-ibom": 880,
  "fixed-price-from-price-or-quotation-akwa-ibom": 655,
  "photographing-products-with-your-phone-akwa-ibom": 790,
  "order-status-stages-explained-akwa-ibom": 740,
};

/**
 * Same, for the whole guide including FAQs and key takeaways. Without this a
 * body-only floor lets an FAQ be hollowed out while the sections stay intact.
 */
const GUIDE_TOTAL_WORD_FLOOR: Record<string, number> = {
  "safe-online-shopping-guide-akwa-ibom": 586,
  "start-your-online-storefront-akwa-ibom": 462,
  "hiring-verified-artisans-akwa-ibom": 403,
  "akwa-ibom-delivery-pickup-zones-guide": 534,
  "msme-business-loan-readiness-akwa-ibom": 423,
  "property-inspection-safety-guide-akwa-ibom": 549,
  "how-delivery-pin-escrow-works-akwa-ibom": 1100,
  "vendor-payouts-and-balances-akwa-ibom": 1060,
  "writing-listing-descriptions-that-sell-akwa-ibom": 1255,
  "fixed-price-from-price-or-quotation-akwa-ibom": 1030,
  "photographing-products-with-your-phone-akwa-ibom": 1150,
  "order-status-stages-explained-akwa-ibom": 1095,
};

/** Minimum substance for one FAQ pair. */
const MIN_FAQ_QUESTION = 41;
const MIN_FAQ_ANSWER = 128;

/** Total length of every field that makes a category page substantive. */
function categoryCopyChars(guide: (typeof CATEGORY_GUIDES)[string]): number {
  return (
    guide.intro.length
    + guide.fulfilment.length
    + guide.sellerNote.length
    + guide.buyerChecklist.join(" ").length
  );
}

async function main() {
  // --- the index gate itself -------------------------------------------------
  assert.equal(listingProse({ description: "  Quality   watch " }), "Quality watch",
    "listing prose must collapse whitespace so the threshold measures real words");
  assert.equal(listingProse({ short_description: "Soft glam", description: "Full face" }), "Soft glam Full face",
    "listing prose must count both merchant fields");
  assert.equal(listingProse({ short_description: null, description: null }), "",
    "a listing with no merchant copy has no unique prose at all");

  const thin = { description: "Quality watch" };
  assert.equal(listingIsIndexable(thin), false,
    "a 13-character description must not be offered to the index");
  assert.equal(listingIsIndexable({ description: "" }), false, "an empty description must not be indexed");
  assert.equal(listingIsIndexable({}), false, "a listing with no description fields must not be indexed");

  const exact = { description: "x".repeat(INDEXABLE_LISTING_PROSE_CHARS) };
  assert.equal(listingIsIndexable(exact), true,
    `exactly ${INDEXABLE_LISTING_PROSE_CHARS} characters clears the gate`);
  assert.equal(listingIsIndexable({ description: "x".repeat(INDEXABLE_LISTING_PROSE_CHARS - 1) }), false,
    "one character below the gate stays unindexed");

  // Self-healing: prose from both fields counts, and the gap shrinks as the
  // vendor writes more.
  assert.equal(listingIsIndexable({ short_description: "x".repeat(60), description: "y".repeat(60) }), true,
    "short_description and description count together");
  assert.equal(listingProseGap(thin), INDEXABLE_LISTING_PROSE_CHARS - listingProseLength(thin));
  assert.equal(listingProseGap(exact), 0, "a listing at the gate needs no more prose");
  assert.ok(INDEXABLE_LISTING_PROSE_CHARS >= 100,
    "the gate must stay high enough that a phrase cannot pass for content");

  // --- category editorial coverage ------------------------------------------
  assert.deepEqual([...CATEGORY_GUIDE_SLUGS].sort(), [...ACTIVE_CATEGORY_SLUGS].sort(),
    "every active category needs an editorial entry, and entries must not linger for removed categories");
  assert.deepEqual(Object.keys(CATEGORY_COPY_FLOOR).sort(), [...ACTIVE_CATEGORY_SLUGS].sort(),
    "every category needs a recorded copy floor");

  for (const slug of ACTIVE_CATEGORY_SLUGS) {
    const guide = categoryGuideFor(slug);
    assert.ok(guide, `${slug} has no category guide`);
    assert.equal(guide!.buyerChecklist.length, REQUIRED_BULLETS,
      `${slug}: expected ${REQUIRED_BULLETS} buyer checks`);
    assert.ok(guide!.intro.length >= MIN_INTRO,
      `${slug}: intro is ${guide!.intro.length} chars, needs at least ${MIN_INTRO}`);
    assert.ok(guide!.fulfilment.length >= MIN_FULFILMENT,
      `${slug}: fulfilment copy is ${guide!.fulfilment.length} chars, needs at least ${MIN_FULFILMENT}`);
    assert.ok(guide!.sellerNote.length >= MIN_SELLER_NOTE,
      `${slug}: seller note is ${guide!.sellerNote.length} chars, needs at least ${MIN_SELLER_NOTE}`);
    for (const bullet of guide!.buyerChecklist) {
      assert.ok(bullet.length >= MIN_BULLET,
        `${slug}: a buyer check is only ${bullet.length} chars, needs at least ${MIN_BULLET}`);
    }
    const total = categoryCopyChars(guide!);
    assert.ok(total >= CATEGORY_COPY_FLOOR[slug],
      `${slug}: editorial copy shrank to ${total} chars, floor is ${CATEGORY_COPY_FLOOR[slug]}`);
    // The copy must not read as filler: every entry names the local market.
    assert.match(guide!.intro + guide!.fulfilment + guide!.sellerNote, /Akwa Ibom|Uyo/,
      `${slug}: editorial copy must stay specific to the local market`);
  }

  assert.equal(categoryGuideFor(undefined), undefined, "no slug, no panel");
  assert.equal(categoryGuideFor(null), undefined, "null slug, no panel");
  assert.equal(categoryGuideFor("category-that-was-deleted"), undefined,
    "an unknown slug must render nothing rather than another category's copy");

  // --- wiring: the gate and the panel must actually be in the render path ----
  // Each pattern below matches the live call site, not merely the presence of an
  // import, so stubbing the call out fails the guard.
  const productPage = read("src/app/s/[slug]/products/[productSlug]/page.tsx");
  assert.match(productPage, /index:\s*live\s*&&\s*listingIsIndexable\(product\)\s*&&\s*!duplicate/,
    "the listing page must index only when the store is live, the listing carries its own prose, and it does not duplicate a better sibling");
  assert.match(productPage, /isShadowDuplicate\(product, await getStoreListingPeers\(store\.id\)\)/,
    "the robots decision must be made against the whole store, not the one listing in isolation");
  assert.match(productPage, /const distinguisher = typeof location === "string"/,
    "a property listing's street must reach the title: it is what tells four flats all named 'Self-contained' apart");

  const sitemap = read("src/lib/seo-data.ts");
  assert.match(sitemap, /select p\.slug, p\.name, p\.short_description, p\.description, p\.created_at,/,
    "the sitemap query must select merchant prose plus the fields the duplicate election orders by");
  assert.match(sitemap, /const duplicates = shadowDuplicateSlugs\(products\);/,
    "the sitemap must compute the store's duplicate groups over every live listing at once");
  assert.match(sitemap, /\.filter\(\s*\(product\) => listingIsIndexable\(product\) && !duplicates\.has\(product\.slug\),?\s*\)/,
    "the sitemap must filter out the same listings the robots decision excludes");

  // The sitemap must not list a category URL the pages redirect away from. Its
  // own `store_count` already requires stock, so it cannot express "has a
  // vendor", and `product_count` attributes a listing by
  // coalesce(marketplace_category_id, store category) — a listing can therefore
  // be counted against a category no live store is assigned to. Without a
  // separate vendor-presence count the sitemap would advertise a redirect.
  assert.match(sitemap, /where a\.category_id = c\.id and store_is_live\(s\.id\)\) as vendor_count,/,
    "the sitemap must count vendor presence separately from stocked stores");
  assert.match(sitemap, /if \(category\.vendor_count > 0 && category\.product_count > 0\) \{\s*entries\.push\(\{ url: listingCanonical\(siteUrl\("\/browse"\), \{ category: category\.slug \}\) \}\);/,
    "the sitemap must list a category browse URL only where a live vendor has listings in it");
  assert.match(sitemap, /if \(category\.vendor_count > 0 && category\.store_count > 0\) \{/,
    "the sitemap must list a category vendor URL only where a live vendor is assigned to it");

  const browse = read("src/app/(site)/browse/page.tsx");
  assert.match(browse, /\{activeCategory \? \(\s*<CategoryGuidePanel/,
    "category browse pages must render the editorial panel for the active category");
  assert.match(browse, /listings are live yet/,
    "an empty category must not claim a search found nothing");
  assert.match(browse, /empty=\{products\.length === 0\}/,
    "the browse panel must be told when a category has no listings so it can carry the page");

  const stores = read("src/app/(site)/stores/page.tsx");
  assert.match(stores, /\{activeCategory \? \(\s*<CategoryGuidePanel/,
    "category vendor pages must render the editorial panel for the active category");
  assert.match(stores, /empty=\{stores\.length === 0\}/,
    "the stores panel must be told when a category has no storefronts");

  // --- a listing must not shadow a better sibling in the same store ----------
  // Two vendors selling the same thing is not duplication: different storefront,
  // subdomain, address, price, photos and seller entity. One merchant publishing
  // nine pages titled "Pygamas/ Nighties" that differ only by which photos were
  // uploaded is. 33 of 96 live listings shared a name with a sibling in their own
  // store; exactly one name was shared between two different vendors.
  //
  // The strings below are the merchants' own, taken from production, and the
  // scores are measured rather than assumed: real duplicates land at 0.87-1.00
  // and genuinely different listings at 0.00-0.34, so the threshold sits in a
  // wide empty gap. Any change to the similarity function has to move one of
  // these across the line to pass, which is the point.
  const perfume = "Perfume combo at affordable rate. Comprises of perfume oil, alcoholic base perfume, body spray and body mist, Rollon.";
  const perfumeTypo = "Perfume combo at affordable rate. Comprises of perfume oil, alcoholic base perfume, body spray and body and mist, Rollon.";
  const oronRoad = "*NOW AVAILABLE FOR RENT* Standard Self-Contained Apartment Location: Off Oron Road near Kilimanjaro, Uyo Rent: N600K Legal Fee: 10% Agency Fee: 10% Caution: N100K Tarred Street Fenced & Gated Band A Electricity Call or DM for inspection.";
  const johnLinus = "*TO LET* Clean self contained Tile with water On the tarred street *Location* : mbierebe side by John Linus Rd Renting value:400k Cautious fee 30k Agency fee 40k Only Call for inspection";

  assert.ok(proseSimilarity(perfume, perfumeTypo) >= DUPLICATE_PROSE_SIMILARITY,
    "two listings whose descriptions differ by one stray word are the same page to a reviewer");
  assert.equal(proseSimilarity(perfume, perfume), 1, "identical prose scores 1");
  assert.ok(proseSimilarity(oronRoad, johnLinus) < DUPLICATE_PROSE_SIMILARITY,
    "four buildings all named 'Self-contained' are four different pages and must all stay indexable");
  assert.equal(proseSimilarity("Stainless industrial 12.5kg", "Standard 12.5kg"), 0,
    "an industrial cylinder and a standard cylinder are different products, not duplicates");
  assert.ok(proseSimilarity("I sales quality pygamas", "I sell quality pygamas") >= DUPLICATE_PROSE_SIMILARITY,
    "a verb typo is not a distinction");
  assert.equal(proseSimilarity("", ""), 0,
    "two blank listings are not duplicates of each other; the character gate already excludes both");
  assert.equal(proseSimilarity("", perfume), 0, "no prose cannot shadow prose");
  assert.ok(proseSimilarity("x".repeat(INDEXABLE_LISTING_PROSE_CHARS), "x".repeat(600)) < DUPLICATE_PROSE_SIMILARITY,
    "a listing carrying five times more prose is not a shadow of its sibling");

  assert.equal(normaliseListingName("Pygamas/ Nighties"), normaliseListingName("pygamas  nighties"),
    "punctuation and capitalisation must not let a listing escape its group");
  assert.notEqual(normaliseListingName("Cylinders"), normaliseListingName("Slippers"),
    "different listing names are never compared");

  // Election is deterministic and keeps the best-written listing, whichever
  // order the database happened to return the group in.
  // "longest" carries the most prose but the fewest photos, so it can only win
  // if prose is compared before photos. That ordering is the invariant here: a
  // merchant who writes more must not lose the slot to a sibling with more
  // pictures and one sentence.
  const pyjamas = [
    { slug: "short", name: "Pygamas/ Nighties", description: "Quality pygamas is available. Size L, XL, XXL, XXXL, 4XL. Long enough to clear the gate by a wide margin and then some.", image_count: 10, created_at: "2026-01-01" },
    { slug: "longest", name: "Pygamas/ Nighties", description: "Quality pygamas is available. Size L, XL, XXL, XXXL, 4XL. Long enough to clear the gate by a wide margin and then some. Cotton.", image_count: 1, created_at: "2026-01-02" },
    { slug: "different", name: "Pygamas/ Nighties", description: "A completely different thing: bespoke satin nightwear sewn to order in Uyo, sizes 8 to 16, with a three week lead time.", image_count: 5, created_at: "2026-01-03" },
  ];
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 0, 2]] as const) {
    assert.deepEqual(shadowDuplicateSlugs(order.map((index) => pyjamas[index])), new Set(["short"]),
      `the same listing must be suppressed whatever order the group arrived in (${order.join(",")})`);
  }
  assert.equal(isShadowDuplicate(pyjamas[1], pyjamas), false,
    "the best-written listing of a group stays indexable, even when a sibling has more photos");
  assert.equal(isShadowDuplicate(pyjamas[0], pyjamas), true, "its near-identical sibling does not");
  assert.equal(isShadowDuplicate(pyjamas[2], pyjamas), false, "a genuinely different listing in the same group is untouched");
  // The tie-breaks are pinned as well as the winner: equal prose falls back to
  // photos, then to age, then to slug. Without them a store could flip which
  // listing represents it between two crawls. Each fixture varies exactly one
  // variable, so removing a tie-break has to change the winner: here the
  // photo-rich listing is deliberately the NEWER one, because if it were also the
  // older one, dropping the photo comparison would fall through to age and pick
  // the same listing, and the assertion would prove nothing.
  const sameProseLength = [
    { slug: "few-photos", name: "Slippers", description: "Handmade slippers in Uyo, all sizes and colours, five working days.", image_count: 2, created_at: "2026-02-01" },
    { slug: "many-photos", name: "Slippers", description: "Handmade slippers in Uyo, all sizes and colours, five working days?", image_count: 9, created_at: "2026-02-02" },
  ];
  assert.deepEqual(shadowDuplicateSlugs(sameProseLength), new Set(["few-photos"]),
    "with equal prose the better-photographed listing represents the store");
  const samePhotos = [
    { slug: "newer", name: "Cylinders", description: "Standard 12.5kg cylinder, delivered filled in Uyo.", image_count: 3, created_at: "2026-03-05" },
    { slug: "older", name: "Cylinders", description: "Standard 12.5kg cylinder, delivered filled in Uyo!", image_count: 3, created_at: "2026-03-01" },
  ];
  assert.deepEqual(shadowDuplicateSlugs(samePhotos), new Set(["newer"]),
    "with equal prose and equal photos the older listing represents the store");

  assert.deepEqual(shadowDuplicateSlugs([pyjamas[1]]), new Set(), "a listing with no sibling is never a duplicate");
  assert.deepEqual(shadowDuplicateSlugs([]), new Set(), "no listings, no crash");
  assert.deepEqual(shadowDuplicateSlugs([
    { slug: "cyl", name: "Cylinders", description: perfume },
    { slug: "slip", name: "Slippers", description: perfumeTypo },
  ]), new Set(), "listings with different names never compete, however similar their prose");

  // The warning at the source: the form must tell a merchant before they publish
  // a second page that repeats one they already have, not after Google has seen it.
  const guidedForm = read("src/components/guided-product-form.tsx");
  assert.match(guidedForm, /normaliseListingName/,
    "the form must group names the same way the index gate does");
  assert.match(guidedForm, /nameClashes\.length > 0 \? \(/,
    "the form must warn when a merchant repeats a listing name they already have");
  assert.match(guidedForm, /onChange=\{e=>setNameDraft\(e\.target\.value\)\}/,
    "the name input must feed the warning while staying uncontrolled, so submission is untouched");
  for (const path of ["src/app/vendor/products/new/page.tsx", "src/app/vendor/products/[id]/page.tsx"]) {
    assert.match(read(path), /siblingListings=\{siblingListings\}/,
      `${path} must tell the form about the store's other listings`);
    assert.match(read(path), /getStoreListingPeers\(store\.id\)/,
      `${path} must load those listings from the store`);
  }
  assert.match(read("src/app/vendor/products/[id]/page.tsx"), /\.filter\(\(listing\) => listing\.slug !== product\.slug\)/,
    "the edit page must not warn a merchant about the very listing they are editing");

  // --- a category is public only when a live vendor is assigned to it --------
  // 12 of the active categories had not one live storefront behind them, so
  // every navigation surface offered a link labelled "0 vendors" that led to a
  // page with nothing to buy. One rule now governs both the lists and the URLs:
  // `store_count > 0`. Three invariants matter — every buyer-facing surface
  // applies it, a non-public category URL redirects instead of resolving, and
  // the merchant picker never applies it, because a trade hidden from onboarding
  // can never gain its first vendor and would stay empty forever.
  const stocked = { slug: "fashion-clothing", store_count: 11 };
  const emptyTrade = { slug: "hotels-shortlets", store_count: 0 };
  assert.deepEqual(discoverableCategories([stocked, emptyTrade]), [stocked],
    "a category with no live vendor must leave buyer-facing discovery lists");
  assert.deepEqual(discoverableCategories([]), [], "no categories, no crash");
  const inOrder = [emptyTrade, stocked, { slug: "food-restaurants", store_count: 9 }];
  assert.deepEqual(discoverableCategories(inOrder).map((category) => category.slug),
    ["fashion-clothing", "food-restaurants"], "the database sort order must survive the filter");
  assert.deepEqual(inOrder, [emptyTrade, stocked, { slug: "food-restaurants", store_count: 9 }],
    "the filter must not mutate the caller's array");

  // The same rule decides whether a category URL may resolve at all.
  assert.equal(publicCategory([stocked, emptyTrade], "fashion-clothing"), stocked,
    "a category with a live vendor is a public destination");
  assert.equal(publicCategory([stocked, emptyTrade], "hotels-shortlets"), null,
    "a category with no live vendor is not a public destination");
  assert.equal(publicCategory([stocked, emptyTrade], "slug-that-was-deleted"), null,
    "an unknown slug is not a public destination either, or ?category=anything becomes crawlable");
  assert.equal(publicCategory([stocked, emptyTrade], undefined), null,
    "no slug means no category filter, which the caller handles before redirecting");
  assert.equal(publicCategory([stocked, emptyTrade], ""), null, "an empty slug is not public");

  // The redirect target keeps what still means something without a category and
  // drops what does not. Carrying `page` over would land the visitor on an
  // offset of an unrelated list, or past its end.
  assert.equal(unfilteredListingPath("/browse", {}), "/browse",
    "with nothing to preserve the visitor lands on the plain list");
  assert.equal(unfilteredListingPath("/browse", { q: undefined, sort: undefined, kind: undefined }), "/browse",
    "absent parameters must not appear as empty ones");
  assert.equal(unfilteredListingPath("/browse", { q: "shoes" }), "/browse?q=shoes",
    "a search term still describes what the visitor wanted, so it survives");
  assert.equal(unfilteredListingPath("/browse", { q: "shoes", sort: "price_asc", kind: "service" }),
    "/browse?q=shoes&sort=price_asc&kind=service", "sort and kind survive, in a stable order");
  assert.equal(unfilteredListingPath("/stores", { q: "uyo" }), "/stores?q=uyo",
    "the stores list carries its own search term across");

  // Each pattern below matches the live call site, not merely an import, so
  // reverting one surface to the unfiltered list fails the guard.
  for (const [label, path, pattern] of [
    ["homepage tiles", "src/app/(site)/page.tsx", /const visibleCategories = discoverableCategories\(categories\);[\s\S]*\{visibleCategories\.map\(\(category\) => \{/],
    ["browse badges", "src/app/(site)/browse/page.tsx", /const visibleCategories = discoverableCategories\(categories\);[\s\S]*\{visibleCategories\.map\(\(category\) => \(/],
    ["stores badges", "src/app/(site)/stores/page.tsx", /const visibleCategories = discoverableCategories\(categories\);[\s\S]*\{visibleCategories\.map\(\(category\) => \(/],
    ["footer links", "src/components/site-footer.tsx", /discoverableCategories\(categories\)\.slice\(0, 5\)\.map/],
  ] as const) {
    assert.match(read(path), pattern, `${label} must list only categories that have a live vendor`);
  }

  assert.ok(!read("src/app/(auth)/register/page.tsx").includes("discoverableCategories"),
    "the merchant category picker must never be filtered");
  assert.ok(!read("src/app/vendor/store/page.tsx").includes("discoverableCategories"),
    "the vendor store profile must keep every category selectable");

  // A non-public category URL must redirect, and must do so before the page
  // builds anything else, so no surface can render a heading for a trade that
  // has no vendor behind it.
  for (const [label, source, path] of [
    ["browse", browse, "/browse"],
    ["stores", stores, "/stores"],
  ] as const) {
    assert.match(source, new RegExp(
      `if \\(sp\\.category && !publicCategory\\(categories, sp\\.category\\)\\) \\{\\s*redirect\\(unfilteredListingPath\\("${path}"`,
    ), `${label} must redirect a category that is not public`);
    assert.match(source, /redirect\(unfilteredListingPath\([\s\S]*?const visibleCategories = discoverableCategories\(categories\);/,
      `${label} must redirect before it builds the badge list`);
    assert.match(source, /const activeCategory = categories\.find\(\(category\) => category\.slug === sp\.category\);/,
      `${label} must resolve its active category from the unfiltered list`);
    // Whether a category is public depends on live vendor data, so the first
    // vendor to join a trade makes this URL valid again. A permanent redirect
    // would be cached by crawlers and the CDN and would keep suppressing it.
    // Matched as a call rather than as a bare word: the pages carry a comment
    // naming `permanentRedirect` to say why it must not be used, and a plain
    // substring check fails on its own explanation.
    assert.ok(!/\bpermanentRedirect\s*\(/.test(source),
      `${label} must not permanently redirect: the rule is self-healing once a vendor joins`);
    assert.match(source, /\bredirect\(unfilteredListingPath/,
      `${label} must redirect with the temporary form, not a permanent one`);
    // Exactly two copies, because each one covers a path the other cannot. The
    // copy in generateMetadata stops Next emitting a title and a canonical for a
    // URL we are telling crawlers not to visit; a canonical for a non-public
    // category is worse than none, since it asserts the URL is the preferred copy
    // of itself. The copy in the page body is what fires on a client-side
    // navigation, where metadata is not re-requested. Dropping either one is a
    // silent regression with no visible symptom on the happy path.
    //
    // Neither copy produces an HTTP 3xx: the (site) shell is synchronous and Next
    // flushes the 200 before page code runs, so React degrades the throw to a
    // NEXT_REDIRECT marker plus a meta refresh. Verified against a running server
    // after trying three ways to win that race. See the header of
    // src/lib/category-discovery.ts. This guard checks the source shape, not the
    // status line, because the status line is not ours to choose here.
    assert.strictEqual(
      (source.match(/redirect\(unfilteredListingPath/g) ?? []).length, 2,
      `${label} must redirect from both generateMetadata and the page body`);
  }

  // A public category with no listings yet is a different case: it has a vendor,
  // so it stays listed and still renders its editorial panel rather than a bare
  // empty box. Only indexing is withheld, and only until there is something to
  // index.
  assert.match(browse, /activeCategory \? `No \$\{activeCategory\.name\.toLowerCase\(\)\} listings are live yet`/,
    "a stocked category with no listings must say so honestly rather than claiming a search failed");
  assert.match(read("src/app/(site)/page.tsx"), /\{categories\.length\}/,
    "the hero category stat must keep counting the full taxonomy, not the filtered list");

  const vendorForm = read("src/components/guided-product-form.tsx");
  assert.match(vendorForm, /listingProseGap\(\{\s*description\s*\}\)/,
    "the vendor form must measure the merchant's live description against the gate");
  assert.match(vendorForm, /\{INDEXABLE_LISTING_PROSE_CHARS\}/,
    "the vendor form must quote the same threshold the index gate uses");
  assert.match(vendorForm, /descriptionGap > 0 \? \(/,
    "the vendor form must warn while a listing is too thin and confirm once it clears the gate");

  // --- the storefront description builder must not invent anything -----------
  // The platform holds almost no facts about its vendors (delivery_areas is
  // empty for all 28 live storefronts, prep time is the default for 27, 27 have
  // no reviews), so anything a builder added of its own would be a fabricated
  // claim about a real, named business published where buyers spend money. The
  // invariant below is structural: the composed text is the verified opening
  // sentence plus the merchant's own answers verbatim, and nothing else.
  const builderContext = {
    storeName: "FONZY Pygamas",
    city: "Uyo",
    state: "Akwa Ibom",
    categoryNames: ["Fashion & Clothing"],
  };
  const factsOnly = composeDescription({}, builderContext);
  assert.equal(
    factsOnly,
    "FONZY Pygamas is a storefront on Ibom Vendors Hub in Uyo, Akwa Ibom. It is listed under Fashion & Clothing.",
    "with no answers the builder must produce only the store name, city and categories the platform already holds",
  );
  for (const claim of ["best", "guarantee", "years of experience", "highest quality", "no. 1", "affordable", "trusted by thousands"]) {
    assert.ok(!factsOnly.toLowerCase().includes(claim),
      `the builder must never add an unevidenced claim such as "${claim}"`);
  }

  const answers = {
    offering: "I sew ladies' nightwear and pyjamas in cotton and satin, sizes S to XXL",
    difference: "Everything is cut and sewn by me in Uyo rather than imported.",
    customers: "Mostly women in Uyo and Ikot Ekpene, plus bulk orders for boutiques.",
    extra: "I take wholesale orders of 10 pieces and above.",
  };
  const composed = composeDescription(answers, builderContext);
  assert.ok(composed.startsWith(factsOnly),
    "the opening must stay the platform facts, so merchant answers can be separated from them");
  assert.deepEqual(
    composed.slice(factsOnly.length).trim().split("\n\n"),
    [
      "I sew ladies' nightwear and pyjamas in cotton and satin, sizes S to XXL.",
      "Everything is cut and sewn by me in Uyo rather than imported.",
      "Mostly women in Uyo and Ikot Ekpene, plus bulk orders for boutiques.",
      "I take wholesale orders of 10 pieces and above.",
    ],
    "every paragraph after the opening must be a merchant answer, verbatim, in question order",
  );

  // Blank and whitespace-only answers are omitted rather than padded out.
  assert.equal(composeDescription({ offering: "   ", difference: "" }, builderContext), factsOnly,
    "blank answers must be skipped, not turned into filler sentences");
  assert.equal(composeDescription({ offering: "  Ready   stock  in  Uyo  " }, builderContext),
    `${factsOnly} Ready stock in Uyo.`,
    "the first answer joins the opening sentence, whitespace-collapsed and given one full stop");
  assert.equal(composeDescription({ difference: "I sew everything myself" }, builderContext),
    `${factsOnly}\n\nI sew everything myself.`,
    "later answers become their own paragraphs and are punctuated");
  assert.equal(composeDescription({ difference: "I sew everything myself." }, builderContext),
    `${factsOnly}\n\nI sew everything myself.`,
    "an answer that already ends in a full stop must not gain a second one");
  assert.ok(composeDescription({ offering: "x".repeat(20) }, { ...builderContext, categoryNames: [] })
    .includes("is a storefront on Ibom Vendors Hub in Uyo, Akwa Ibom."),
    "a storefront with no chosen categories still gets a truthful opening");

  assert.ok(TARGET_STORE_DESCRIPTION_WORDS >= 200,
    "the description target must stay high enough to describe a real business");
  assert.equal(countWords("I sales quality pygamas in the city of uyo."), 9);
  assert.equal(countWords("  "), 0, "whitespace is not content");
  assert.ok(countWords(composed) > countWords(factsOnly),
    "merchant answers must increase the word count");

  const settingsForm = read("src/components/store-settings-form.tsx");
  assert.match(settingsForm, /<StoreDescriptionBuilder/,
    "the store profile form must offer the description builder");
  assert.ok(!/\{\s*false\s*&&\s*<StoreDescriptionBuilder/.test(settingsForm),
    "the builder must actually render in the store profile form, not be stubbed out");
  assert.match(settingsForm, /onApply=\{setDescription\}/,
    "the builder must write into the merchant's own description field, so they review and save it themselves");

  // --- the original editorial content must not be eroded ---------------------
  // Twelve guides, roughly ten thousand words, are what the www origin actually
  // offers a reviewer in the way of original writing. AdSense rejected the site
  // for low value content when the library was six guides deep; the count is
  // pinned here so the remedy cannot quietly erode back to where it started.
  assert.ok(MARKETPLACE_GUIDES.length >= 12,
    `the guides library is the site's substantial original content; expected at least 12, found ${MARKETPLACE_GUIDES.length}`);

  // Depth is worthless if nothing links to it. The homepage used to show the
  // three oldest guides, so every guide written afterwards sat behind the
  // /guides index; a reviewer starting at "/" never met the new writing.
  const featured = featuredGuides(6);
  assert.equal(featured.length, 6, "the homepage guide section should offer six cards");
  const half = Math.ceil(MARKETPLACE_GUIDES.length / 2);
  const olderHalf = new Set(MARKETPLACE_GUIDES.slice(0, half).map((guide) => guide.slug));
  assert.ok(featured.some((guide) => olderHalf.has(guide.slug)),
    "the homepage must still surface the library's established guides");
  assert.ok(featured.some((guide) => !olderHalf.has(guide.slug)),
    "the homepage must surface guides from the newer half too, not only its oldest entries");
  assert.equal(new Set(featured.map((guide) => guide.slug)).size, 6,
    "the homepage cards must be six distinct guides");
  const homepage = read("src/app/(site)/page.tsx");
  assert.match(homepage, /featuredGuides\(6\)/,
    "the homepage must select its guide cards through featuredGuides");
  assert.ok(!/MARKETPLACE_GUIDES\.slice\(/.test(homepage),
    "the homepage must not hardcode a slice of the guides array, which strands new guides behind /guides");
  assert.deepEqual(Object.keys(GUIDE_BODY_WORD_FLOOR).sort(), MARKETPLACE_GUIDES.map((guide) => guide.slug).sort(),
    "every guide needs a recorded word floor");
  assert.deepEqual(Object.keys(GUIDE_TOTAL_WORD_FLOOR).sort(), MARKETPLACE_GUIDES.map((guide) => guide.slug).sort(),
    "every guide needs a recorded overall word floor");
  for (const guide of MARKETPLACE_GUIDES) {
    const body = words(
      guide.sections.flatMap((section) => [...section.paragraphs, ...(section.bullets ?? [])]).join(" "),
    );
    const total = words(
      [
        guide.summary,
        ...guide.sections.flatMap((section) => [...section.paragraphs, ...(section.bullets ?? [])]),
        ...guide.faqs.flatMap((faq) => [faq.question, faq.answer]),
        ...guide.keyTakeaways,
      ].join(" "),
    );
    assert.ok(body >= GUIDE_BODY_WORD_FLOOR[guide.slug],
      `${guide.slug}: guide body shrank to ${body} words, floor is ${GUIDE_BODY_WORD_FLOOR[guide.slug]}`);
    assert.ok(total >= GUIDE_TOTAL_WORD_FLOOR[guide.slug],
      `${guide.slug}: guide shrank to ${total} words overall, floor is ${GUIDE_TOTAL_WORD_FLOOR[guide.slug]}`);
    assert.ok(total > body,
      `${guide.slug}: FAQs and key takeaways must add substance beyond the section body`);
    assert.ok(guide.faqs.length >= 2, `${guide.slug}: expected at least 2 FAQs`);
    for (const faq of guide.faqs) {
      assert.ok(faq.question.length >= MIN_FAQ_QUESTION,
        `${guide.slug}: an FAQ question is only ${faq.question.length} chars, needs at least ${MIN_FAQ_QUESTION}`);
      assert.ok(faq.answer.length >= MIN_FAQ_ANSWER,
        `${guide.slug}: an FAQ answer is only ${faq.answer.length} chars, needs at least ${MIN_FAQ_ANSWER}`);
    }
  }


  /* ------------------------------------------------------------------ *
   * Legibility of the content a page already has                       *
   * ------------------------------------------------------------------ */

  // Most of what makes this site thin is merchant data that code cannot invent:
  // 14 of 98 live listings have no description at all and the median listing has
  // 39 characters of prose. The assertions below cover the other half — places
  // where real, unique, merchant-supplied facts were rendered so badly that they
  // stopped reading as content to a person, a screen reader or a crawler.

  // A merchant may put an entire description in the product name field: the form
  // allows 160 characters and one live listing uses 159 of them, emoji included.
  // That string was the alt attribute of every photo on the page.
  const longName = "Treat yourself and your guests to our delicious and freshly prepared small chops! \u{1F60B} We offer tasty, crunchy, and satisfying bites, perfect for birthdays, weddi";
  const bounded = listingAltText({ name: longName, storeName: "Creamy tasty treats", categoryName: "Events & Rentals" });
  assert.ok(bounded.length <= ALT_TEXT_MAX_CHARS,
    `alt text is ${bounded.length} characters, the ceiling is ${ALT_TEXT_MAX_CHARS}`);
  assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(bounded),
    "alt text must not carry emoji, which a screen reader announces by name mid-sentence");
  // A second case, because the one above is not sensitive to the stripping on its
  // own: its emoji sits at character 81, so the ceiling cut removes it whether or
  // not stripPictographs runs. This one has the emoji first, where only the
  // stripping can get rid of it. Sabotage-tested: deleting stripPictographs fails
  // here and did not fail above.
  const earlyEmoji = listingAltText({ name: "\u{1F60B} Freshly baked meat pie", storeName: "Mamaput Kitchen" });
  assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(earlyEmoji),
    "an emoji at the start of a product name must not reach the alt attribute");
  assert.equal(earlyEmoji, "Freshly baked meat pie from Mamaput Kitchen");
  assert.ok(!/\s$/.test(bounded), "alt text must not end in whitespace left by a mid-word cut");
  assert.match(bounded, /^Treat yourself/, "a bounded alt must still identify the listing");

  // A normal-length name keeps its vendor, which is what tells two live listings
  // both called "Perfume" apart.
  assert.equal(listingAltText({ name: "Perfume", storeName: "Work Community Nigeria", categoryName: "Beauty & Personal Care" }),
    "Perfume from Work Community Nigeria");
  // A product photo is a listing's only visual identification, so it never gets an
  // empty alt even when the merchant left the name unusable.
  assert.ok(listingAltText({ name: "", storeName: "DailyZlay" }).length > 0,
    "a listing photo must not fall back to an empty alt");

  // React renders an array child with no separator at all, so a three-option
  // multi-select printed "SmallMediumLarge"; adjacent badge spans printed
  // "offering type: Trouserssizes colours: Size 6-16".
  assert.equal(attributeValueText(["Small", "Medium", "Large"]), "Small, Medium, Large");
  assert.equal(attributeValueText(true), "Yes");
  assert.equal(attributeValueText(false), "No");
  assert.equal(attributeValueText(null), "");
  assert.equal(attributeValueText("  Size   6-16 "), "Size 6-16");

  const declaredFields = [
    { key: "deliverables", label: "What you receive" },
    { key: "turnaround", label: "Turnaround" },
    { key: "coverage_area" },
  ];
  const rows = attributeRows(
    { turnaround: "3 days", deliverables: ["20 edited photos", "1 reel"], coverage_area: "", shoot_location: "Uyo" },
    declaredFields,
  );
  assert.deepEqual(rows.map((row) => row.key), ["deliverables", "turnaround", "shoot_location"],
    "declared attributes come first in the order the vendor form asked them, the rest follow");
  assert.equal(rows[0].label, "What you receive");
  assert.equal(rows[0].value, "20 edited photos, 1 reel");
  assert.equal(rows[2].label, "Shoot location", "an undeclared key is humanised, not printed as snake_case");
  assert.ok(!rows.some((row) => row.key === "coverage_area"),
    "an unanswered attribute must not render as a label with nothing after it");
  assert.deepEqual(attributeRows(null), []);
  assert.deepEqual(attributeRows({}), []);

  // 12 of the 13 thinly-described live storefronts hold the same string in
  // `tagline` and `description`, so the page printed its only original sentence
  // twice and the About section read as three words under a heading.
  assert.equal(distinctAboutCopy({ description: "Counseling and podcast", tagline: "Counseling and podcast" }), null);
  assert.equal(distinctAboutCopy({ description: "Counseling and podcast.", tagline: "counseling and podcast" }), null,
    "a copy-paste differing only by case and a full stop is still the same sentence");
  assert.equal(
    distinctAboutCopy({ description: "Counseling and podcast. Ten years with clients in Uyo.", tagline: "Counseling and podcast" }),
    "Counseling and podcast. Ten years with clients in Uyo.",
    "prose that goes past the tagline is worth printing");
  assert.equal(distinctAboutCopy({ description: "We bake cakes.", tagline: "" }), "We bake cakes.");
  assert.equal(distinctAboutCopy({ description: "", tagline: "We bake cakes." }), null);
  assert.equal(distinctAboutCopy({ description: "   ", tagline: null }), null);

  // The guide library is the only substantial original prose the site owns, and
  // listing and storefront pages linked to none of it, so the pages Google
  // indexes were dead ends for the site's best content.
  const merchantGuideSlugs = new Set(MARKETPLACE_GUIDES.filter((g) => g.category === "Merchant Growth").map((g) => g.slug));
  assert.ok(merchantGuideSlugs.size >= 3, "expected several merchant-facing guides to exclude");
  for (const context of [
    {}, { property: true }, { artisan: true }, { quotation: true },
    { property: true, artisan: true, quotation: true },
  ]) {
    const picked = buyerGuides(context, 3);
    assert.ok(picked.length > 0 && picked.length <= 3,
      `buyerGuides returned ${picked.length} guides for ${JSON.stringify(context)}`);
    assert.equal(new Set(picked.map((g) => g.slug)).size, picked.length, "a page must not link the same guide twice");
    for (const guide of picked) {
      assert.ok(!merchantGuideSlugs.has(guide.slug),
        `${guide.slug} is written for vendors; a shopper reading a listing page is not its audience`);
    }
    assert.deepEqual(buyerGuides(context, 3).map((g) => g.slug), picked.map((g) => g.slug),
      "outbound links must be deterministic, so a page does not change between crawls");
  }
  assert.equal(buyerGuides({ property: true }, 1)[0].slug, "property-inspection-safety-guide-akwa-ibom",
    "a property listing leads with the inspection and fee guide");
  assert.equal(buyerGuides({ artisan: true }, 1)[0].slug, "hiring-verified-artisans-akwa-ibom",
    "an artisan listing leads with the hiring checklist");
  assert.ok(buyerGuides({}, 7).some((g) => g.slug === "how-delivery-pin-escrow-works-akwa-ibom"),
    "every buyer page offers the Delivery PIN escrow guide, the protection this marketplace promises");

  // Source shape, for the duplications these helpers exist to prevent.
  const storefrontPage = read("src/app/s/[slug]/page.tsx");
  assert.ok(!storefrontPage.includes("StoreStockCarousel"),
    "the storefront carousel must stay removed: it showed one listing at a time while the grid below repeated the same ones");
  assert.ok(!existsSync("src/components/store-stock-carousel.tsx"),
    "the carousel component must not return, unused or otherwise");
  assert.match(storefrontPage, /groupsWithProducts\.length === 0 \? \(/,
    "the flat grid and a store's own grouped sections must be mutually exclusive, or a listing renders twice on one page");
  assert.match(storefrontPage, /\.slice\(0, 8\)/, "the storefront grid stays capped");
  assert.ok(!storefrontPage.includes("{store.description}"),
    "About must go through distinctAboutCopy rather than print a description identical to the tagline above it");
  assert.match(storefrontPage, /distinctAboutCopy\(store\)/, "About prints only prose that adds something");
  assert.match(storefrontPage, /buyerGuides\(/, "a storefront page must link into the guide library");
  assert.match(storefrontPage, /\{guides\.length \? \(/,
    "a storefront page must actually render the guides it picks, not merely compute them");
  assert.match(storefrontPage, /href=\{`\/guides\/\$\{guide\.slug\}`\}/,
    "each storefront guide must be a real link into /guides");

  const listingPage = read("src/app/s/[slug]/products/[productSlug]/page.tsx");
  assert.match(listingPage, /attributeRows\(product\.attributes, category\?\.attributes\)/,
    "listing attributes must be rendered as labelled rows");
  assert.ok(!listingPage.includes("Object.entries(product.attributes)"),
    "attributes must not go back to adjacent badge spans with no separator between them");
  assert.match(listingPage, /<dl className/, "attributes render as a definition list, legible to anything that does not apply CSS");
  assert.match(listingPage, /buyerGuides\(/, "a listing page must link into the guide library");
  assert.match(listingPage, /\{guides\.length \? \(/,
    "a listing page must actually render the guides it picks, not merely compute them");
  assert.match(listingPage, /href=\{`\/guides\/\$\{guide\.slug\}`\}/,
    "each listing guide must be a real link into /guides");

  const homePage = read("src/app/(site)/page.tsx");
  assert.match(homePage, /HOMEPAGE_SHOWCASE_LIMIT = 12/, "the homepage discovery grid stays capped at twelve cards");
  assert.match(homePage, /searchMarketplace\(\{ showcaseAll: true, limit: HOMEPAGE_SHOWCASE_LIMIT \}\)/,
    "the homepage must ask the database for a capped showcase rather than fetch every live listing");
  assert.match(homePage, /Browse all \$\{featuredProducts\.total\} listings/,
    "a capped grid must still tell the visitor how large the catalogue really is");

  for (const [label, path] of [
    ["the homepage grid", "src/app/(site)/page.tsx"],
    ["the browse grid", "src/app/(site)/browse/page.tsx"],
    ["the storefront page", "src/app/s/[slug]/page.tsx"],
    ["the store catalogue", "src/app/s/[slug]/products/page.tsx"],
    ["the booking page", "src/app/s/[slug]/book/[productSlug]/page.tsx"],
  ] as const) {
    const source = read(path);
    assert.ok(!source.includes("alt={product.name}"),
      `${label} must not use the raw product name as alt text: merchants put whole descriptions in that field`);
    assert.match(source, /listingAltText\(/, `${label} must compose a bounded alt`);
  }

  console.log(
    `PASS: listings are indexed only with ${INDEXABLE_LISTING_PROSE_CHARS}+ characters of merchant prose `
    + "(and the sitemap agrees), "
    + `all ${ACTIVE_CATEGORY_SLUGS.length} active categories carry a substantive editorial panel at their recorded floors, `
    + "only categories with a live vendor are public, and the rest redirect out of the index, "
    + "a stocked category with no listings yet explains the trade instead of rendering a bare box, "
    + "buyer discovery lists skip categories with no live vendor while the merchant picker keeps all of them, "
    + "no listing shadows a better-written sibling in the same store, "
    + "the vendor form measures a live description against the gate, "
    + "the storefront description builder composes only verified facts plus the merchant's own answers, "
    + `and ${MARKETPLACE_GUIDES.length} original guides remain substantial, `
    + "no storefront renders the same listing twice or repeats its tagline as an About section, "
    + "listing attributes and image alt text stay legible as text, "
    + "the homepage grid stays capped, "
    + "and every listing and storefront page links into the guide library",
  );
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
