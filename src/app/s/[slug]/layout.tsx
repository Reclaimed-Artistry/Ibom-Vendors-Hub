import { storeFeatures } from "@/lib/category-policy";
import { StoreImage } from "@/components/store-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MapPin, ShieldCheck } from "lucide-react";
import { CartButton, CartDrawer } from "@/components/cart";
import { resolveStore } from "@/lib/storefront";
import { storeBase } from "@/lib/storefront-base";
import { Logo } from "@/components/logo";
import { CustomerAnnouncements } from "@/components/announcement-strip";
import { StoreSlugSetter } from "@/components/store-slug-setter";
import { ChristmasBanner, ChristmasSnowfall } from "@/components/christmas-theme";
import { NO_INDEX, publicMetadata, seoDescription, storeUrl } from "@/lib/seo";
import { withPublic } from "@/lib/db";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { store, category, live } = await resolveStore(slug);
  if (!store) return { title: "Store not found", robots: NO_INDEX };
  const hasListings = live
    ? Boolean(
        await withPublic((db) =>
          db.maybeOne<{ ok: number }>(
            `select 1 as ok from products where store_id = $1 and is_available limit 1`,
            [store.id],
          ),
        ),
      )
    : false;
  return publicMetadata({
    title: `${store.name} · ${store.city || "Akwa Ibom"} | Ibom Vendors Hub`,
    description: seoDescription(store.description || store.tagline, `Explore ${category?.name.toLowerCase() || "products and services"} from ${store.name} in ${store.city || "Akwa Ibom"}, Nigeria.`),
    url: storeUrl(store.slug),
    image: store.cover_url || store.logo_url,
    index: live && hasListings,
  });
}

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { store, category, live } = await resolveStore(slug);
  if (!store) notFound();
  const base = await storeBase(slug);
  const features = storeFeatures(store.business_categories ?? [], category);

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col bg-ink-50">
      <StoreSlugSetter slug={slug} />
      <header className="sticky top-0 z-40 border-b border-ink-100 bg-white/95 backdrop-blur">
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Link href={base || "/"} className="flex min-w-0 items-center gap-2.5">
            <StoreImage kind="logo" src={store.logo_url} alt="" className="size-10 shrink-0 rounded-xl border border-ink-100 object-cover" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-ink-900 sm:text-base">{store.name}</span>
              <span className="flex items-center gap-1 text-[11px] text-ink-400">
                <MapPin className="size-3 shrink-0" /> <span className="truncate">{store.city ?? store.state ?? store.country}</span>
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            <Link href={base || "/"} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-100">Home</Link>
            <Link href={`${base}/products`} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-100">
              {features.serviceBooking && !features.cart ? "Services" : "Shop"}
            </Link>
            {features.cart ? (
              <Link href="/track" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-100">Track order</Link>
            ) : null}
            <Link href="/browse" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-ink-100">Marketplace</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {features.cart ? <CartButton /> : null}
          </div>
        </div>
        {!live ? (
          <div className="bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-900">
            {store.status === "pending"
              ? "This storefront is currently undergoing 48-hour merchant verification and will open for orders once approved."
              : store.status === "rejected"
                ? "This storefront is currently closed."
                : "This storefront is currently offline. You can view the catalogue but new orders are disabled."}
          </div>
        ) : null}
      </header>
      <ChristmasBanner variant="storefront" storeName={store.name} storeHref={`${base}/products`} />
      <CustomerAnnouncements storeId={store.id} />
      <main id="main-content" tabIndex={-1} className="flex-1">{children}</main>
      <footer className="border-t border-ink-100 bg-white py-8">
        <div className="container-page flex flex-col items-center justify-between gap-3 text-xs text-ink-400 sm:flex-row">
          <p className="flex min-w-0 max-w-full items-start justify-center gap-1.5 text-center leading-5 sm:justify-start sm:text-left">
            <ShieldCheck className="mt-[3px] size-3.5 shrink-0 text-brand-600" aria-hidden="true" />
            <span className="min-w-0 break-words">
              {store.name} is a verified vendor on{" "}
              <span className="inline-block whitespace-nowrap">Ibom Vendors Hub</span>
            </span>
          </p>
          <p className="flex shrink-0 items-center gap-2">
            Powered by
            <Logo height={22} />
          </p>
        </div>
      </footer>
      <CartDrawer base={base} />
      <ChristmasSnowfall />
    </div>
  );
}
