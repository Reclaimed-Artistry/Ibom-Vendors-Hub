import type { MetadataRoute } from "next";
import { withPublic } from "@/lib/db";
import { listingIsIndexable, shadowDuplicateSlugs } from "@/lib/content-quality";
import { MARKETPLACE_GUIDES } from "@/lib/guides";
import { crawlerContext, listingCanonical, siteUrl, storeUrl } from "@/lib/seo";

interface SitemapStore { id: string; slug: string; updated_at: string | Date }
interface SitemapProduct {
  slug: string;
  name: string;
  updated_at: string | Date;
  created_at: string | Date;
  short_description: string | null;
  description: string | null;
  image_count: number;
}

/** One sitemap per origin: never put unverified cross-host URLs in an XML file. */
export async function sitemapForHost(host: string | null): Promise<MetadataRoute.Sitemap> {
  const context = crawlerContext(host);
  if (!context.indexable) return [];

  return withPublic(async (db) => {
    if (context.slug) {
      const store = await db.maybeOne<SitemapStore>(
        `select id, slug, updated_at from stores where slug = $1 and store_is_live(id)`,
        [context.slug],
      );
      if (!store) return [];
      const products = await db.query<SitemapProduct>(
        `select p.slug, p.name, p.short_description, p.description, p.created_at,
                (select count(*)::int from product_images pi where pi.product_id = p.id) as image_count,
                greatest(p.updated_at, s.updated_at) as updated_at
           from products p join stores s on s.id = p.store_id
          where p.store_id = $1 and p.is_available and store_is_live(s.id)
          order by p.slug`,
        [store.id],
      );
      if (products.length === 0) return [];
      // Mirror the per-listing robots decision: a page we ask Google not to index
      // must not also be offered to it through the sitemap. Two gates apply — the
      // listing needs enough of its own words, and it must not repeat a better
      // sibling in the same store. Both are computed over the whole store at once,
      // which is why the query above is not paginated.
      const duplicates = shadowDuplicateSlugs(products);
      const indexable = products.filter(
        (product) => listingIsIndexable(product) && !duplicates.has(product.slug),
      );
      return [
        { url: storeUrl(store.slug), lastModified: store.updated_at },
        { url: storeUrl(store.slug, "/products") },
        ...indexable.map((product) => ({
          url: storeUrl(store.slug, `/products/${encodeURIComponent(product.slug)}`),
          lastModified: product.updated_at,
        })),
      ];
    }

    const categories = await db.query<{ slug: string; vendor_count: number; product_count: number; store_count: number }>(
      `select c.slug,
              (select count(*)::int from store_category_assignments a join stores s on s.id = a.store_id
                where a.category_id = c.id and store_is_live(s.id)) as vendor_count,
              (select count(*)::int from store_category_assignments a join stores s on s.id = a.store_id
                where a.category_id = c.id and store_is_live(s.id)
                  and exists (select 1 from products p where p.store_id = s.id and p.is_available)) as store_count,
              (select count(*)::int from products p join stores s on s.id = p.store_id
                where coalesce(p.marketplace_category_id, s.category_id) = c.id and p.is_available and store_is_live(s.id)) as product_count
         from store_categories c where c.is_active order by c.sort_order, c.slug`,
    );
    const entries: MetadataRoute.Sitemap = [
      "/",
      "/browse",
      "/stores",
      "/guides",
      ...MARKETPLACE_GUIDES.map((guide) => `/guides/${guide.slug}`),
      "/about",
      "/contact",
      "/sell",
      "/loan",
      "/loan/terms",
      "/terms",
      "/privacy",
    ].map((path) => ({ url: siteUrl(path) }));
    // Only the first page of each view is listed, which mirrors the robots
    // decision in browse/page.tsx and stores/page.tsx. Paginated offsets used to
    // be listed here and indexed there, but page 2 of a card grid carries no
    // words that page 1 does not already carry, so it is near-duplicate padding
    // rather than content — a reviewer counting "low value" pages finds them
    // here first. The unfiltered page 1 is the bare `/browse` and `/stores`
    // already listed above, so nothing is lost by not repeating them.
    for (const category of categories) {
      // Empty filters are not search landing pages. They enter automatically
      // when approved vendors/listings are published, and leave when offline.
      //
      // `vendor_count` is the same rule the pages redirect on, and it has to be
      // checked here as well: `product_count` attributes a listing by
      // coalesce(marketplace_category_id, store category), so a listing can be
      // counted against a category no live store is assigned to. Without this
      // gate the sitemap would list a URL that the browse page redirects away
      // from, which is a worse signal than not listing it at all.
      if (category.vendor_count > 0 && category.product_count > 0) {
        entries.push({ url: listingCanonical(siteUrl("/browse"), { category: category.slug }) });
      }
      // A stocked store is by definition an assigned live store, so this already
      // implies vendor presence; the count is spelled out to keep the two
      // conditions visibly the same rule.
      if (category.vendor_count > 0 && category.store_count > 0) {
        entries.push({ url: listingCanonical(siteUrl("/stores"), { category: category.slug }) });
      }
    }
    return entries;
  });
}
