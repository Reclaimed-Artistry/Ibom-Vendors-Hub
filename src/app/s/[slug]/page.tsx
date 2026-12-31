import { ListingMedia } from "@/components/listing-media";
import { directBooking, listingActionLabel, storeFeatures } from "@/lib/category-policy";
import { JsonLd } from "@/components/json-ld";
import { storeStructuredData } from "@/lib/structured-data";
import { StoreImage } from "@/components/store-image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, ExternalLink, Mail, MapPin, Phone, Star, Store as StoreIcon, CalendarClock, FileText, ClipboardCheck, CheckCircle2 } from "lucide-react";
import { resolveStore, getStoreProducts, getStoreReviews, storeOpenState } from "@/lib/storefront";
import { appUrl } from "@/lib/domains";
import { getSettings } from "@/lib/settings";
import { storeBase } from "@/lib/storefront-base";
import { formatMoney, formatDate, truncate, normalisePhone } from "@/lib/utils";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { ContactForm } from "@/components/contact-form";
import { getCategoryBookingProfile } from "@/lib/artisan-bookings";
import { buyerGuides } from "@/lib/guides";
import { distinctAboutCopy, listingAltText } from "@/lib/listing-presentation";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function StorefrontHome({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { store, category, live, reason } = await resolveStore(slug);
  if (!store) notFound();

  const [settings, base, reviews] = await Promise.all([getSettings(), storeBase(slug), getStoreReviews(store.id, 3)]);
  const { products } = await getStoreProducts({ storeId: store.id, limit: 48, includeUnavailable: false });
  const categories = await (await import("@/lib/db")).withPublic(async (db) =>
    db.query<{ id: string; name: string; slug: string; sort_order: number }>(
      `select id, name, slug, sort_order from product_categories where store_id = $1 and is_active order by sort_order, name`,
      [store.id],
    ),
  );
  const openState = storeOpenState(store.operating_hours);
  const businessCategories = store.business_categories ?? (category ? [category] : []);
  const features = storeFeatures(businessCategories, category);
  const propertyOnly = businessCategories.length === 1 && features.propertyListings;
  const money = (value: number) => formatMoney(value, settings.currency, settings.currency_symbol);

  if (!live) {
    return (
      <div className="container-page py-20">
        <div className="mx-auto max-w-xl text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <StoreIcon className="size-7" />
          </div>
          <h1 className="mt-4 text-balance break-words font-display text-3xl text-ink-900">{store.name} is offline</h1>
          <p className="mt-2 text-sm leading-7 text-ink-500">{reason ?? "This storefront is not available right now."}</p>
          <p className="mt-2 text-xs text-ink-400">Products, order history and customer records are safe — nothing has been deleted.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <ButtonLink href="/browse">Browse other vendors</ButtonLink>
            <ButtonLink href="/vendor/subscription" variant="secondary">Store owner? Renew here</ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  const bookingProfile = getCategoryBookingProfile(category?.slug);
  const aboutCopy = distinctAboutCopy(store);
  const guides = buyerGuides({
    property: propertyOnly,
    artisan: bookingProfile.isArtisan,
    quotation: products.some((product) => product.pricing_type === "quotation"),
  });

  // A storefront may organise its catalogue into its own groups, or show a flat
  // grid — never both, and never twice on one page. The two used to be rendered
  // independently of each other and of a carousel above them, and since the
  // carousel showed every available listing while the grid showed a slice of the
  // same ones, 20 of the 28 indexable storefronts (every store with four or
  // fewer listings) repeated their entire catalogue on a single page. On a
  // one-listing storefront the whole page was the same card twice. A reviewer
  // does not need a tool to see that, and it is the clearest form of the
  // self-duplication AdSense means by low value content.
  const groupsWithProducts = categories
    .map((group) => ({ group, items: products.filter((product) => product.category_id === group.id) }))
    .filter((entry) => entry.items.length > 0);
  const featured = products.filter((product) => product.is_featured);
  const showcase = (featured.length ? featured : products).slice(0, 8);

  return (
    <div>
      <JsonLd data={storeStructuredData(store, category)} />
      {/* Cover */}
      <section className="relative">
        <div className="h-56 w-full overflow-hidden bg-ink-800 sm:h-72">
          <StoreImage kind="cover" src={store.cover_url} alt="" className="size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-900/70 via-ink-900/10 to-transparent" />
        </div>
        <div className="container-page relative -mt-16 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-white p-4 shadow-lg">
            <div className="flex w-full min-w-0 flex-col items-start gap-3 sm:w-auto sm:min-w-[18rem] sm:flex-1 sm:flex-row sm:items-end sm:gap-4">
              <StoreImage kind="logo" src={store.logo_url} alt={store.name} className="size-20 shrink-0 rounded-2xl border-4 border-white bg-white object-cover shadow-lg sm:size-24" />
              <div className="w-full min-w-0 pb-1 sm:w-auto sm:flex-1">
                <h1 className="text-balance break-words hyphens-auto font-display text-xl leading-snug text-ink-900 sm:text-3xl">{store.name}</h1>
                <p className="text-sm text-ink-500">{store.tagline}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-ink-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-gold-700">
                    <Star className="size-3.5 fill-current" /> {store.rating_count > 0 ? `${store.rating_avg} (${store.rating_count} reviews)` : "New vendor"}
                  </span>
                  <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" /> {store.address ? `${store.address}, ` : ""}{store.city}, {store.state}</span>
                  <span className={`inline-flex items-center gap-1 font-medium ${openState.open ? "text-brand-700" : "text-red-600"}`}>
                    <Clock className="size-3.5" /> {openState.label}
                  </span>
                  <Link href={appUrl()} className="inline-flex items-center gap-1 text-xs text-brand-700 underline hover:text-brand-800"><ExternalLink className="size-3" /> View Ibom Vendors Hub</Link>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pb-1">
              {features.prepTime && store.prep_time_minutes ? (
                <span className="badge-neutral"><Clock className="size-3.5" /> ~{store.prep_time_minutes} min prep</span>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-8 pb-12 lg:grid-cols-[1fr_320px]">
        <div className="space-y-8">
          {businessCategories.length ? (
            <div className="flex flex-wrap gap-2">
              {businessCategories.map(item => <Badge key={item.id} tone="info">{item.name}</Badge>)}
              {features.madeToOrder ? <Badge tone="warning">Made to order</Badge> : null}
              {features.productionTracking ? <Badge tone="neutral">Production tracking</Badge> : null}
              {features.quotations ? <Badge tone="neutral">Quotations</Badge> : null}
              {features.appointments ? <Badge tone="neutral">Appointments</Badge> : null}
            </div>
          ) : null}

          {(() => {
            if (!bookingProfile.isArtisan) return null;
            return (
              <Card className="border-brand-200 bg-brand-50/60 p-5">
                <div className="flex items-start gap-3">
                  <ClipboardCheck className="mt-0.5 size-5 shrink-0 text-brand-700" />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm font-bold text-ink-900">{bookingProfile.requirementsTitle}</h2>
                    <p className="mt-1 text-xs text-ink-600">
                      Before booking a site visit, repair or installation with {store.name}, please note:
                    </p>
                    <ul className="mt-2.5 grid gap-1.5 text-xs leading-5 text-ink-800 sm:grid-cols-2">
                      {bookingProfile.requirements.map((req, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>
            );
          })()}

          {groupsWithProducts.length === 0 ? (
          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl text-ink-900">{propertyOnly ? "Available properties" : features.serviceBooking && !features.cart ? "Popular services" : "Featured items"}</h2>
              <Link href={`${base}/products`} className="text-sm font-semibold text-brand-800 hover:text-brand-900">View all →</Link>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {showcase.map((product) => (
                <Link key={product.id} href={directBooking(product, category) ? `${base}/book/${product.slug}` : `${base}/products/${product.slug}`} className="group card overflow-hidden">
                  <div className="relative aspect-[4/3] overflow-hidden bg-ink-100">
                    <ListingMedia src={product.images?.[0]?.url ?? "/images/seed/product-jollof.svg"} mimeType={product.images?.[0]?.mime_type} alt={listingAltText({ name: product.name, storeName: store.name, categoryName: category?.name })} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    {product.made_to_order ? (
                      <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-brand-800">Made to order</span>
                    ) : null}
                  </div>
                  <div className="p-4">
                    <p className="line-clamp-1 text-sm font-semibold text-ink-900">{product.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-ink-500">{truncate(product.short_description ?? product.description, 80)}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-ink-900">
                        {product.pricing_type === "quotation" ? "Request quote" : `${product.pricing_type === "from" ? "From " : ""}${money(product.price)}`}
                      </span>
                      {product.service_duration_minutes ? <span className="text-[11px] text-ink-400">{product.service_duration_minutes} min</span> : null}
                      {product.kind === "service" ? <span className="rounded-lg bg-brand-800 px-3 py-2 text-xs font-semibold text-white">{listingActionLabel(product, category)}</span> : null}
                    </div>
                  </div>
                </Link>
              ))}
              {showcase.length === 0 ? <p className="text-sm text-ink-500">This vendor has not published any listings yet.</p> : null}
            </div>
          </section>
          ) : null}

          {groupsWithProducts.map(({ group, items: groupProducts }) => {
            return (
              <section key={group.id}>
                <h2 className="font-display text-xl text-ink-900">{group.name}</h2>
                <div className="mt-4 divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-100 bg-white">
                  {groupProducts.map((product) => (
                    <Link key={product.id} href={`${base}/products/${product.slug}`} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-ink-50">
                      <ListingMedia autoPlayInView={false} src={product.images?.[0]?.url ?? "/images/seed/product-jollof.svg"} mimeType={product.images?.[0]?.mime_type} alt={listingAltText({ name: product.name, storeName: store.name, categoryName: group.name })} className="size-14 shrink-0 rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-900">{product.name}</p>
                        <p className="line-clamp-1 text-xs text-ink-400">{truncate(product.description, 70)}</p>
                      </div>
                      <span className="whitespace-nowrap text-sm font-semibold text-ink-900">
                        {product.pricing_type === "quotation" ? "Quote" : money(product.price)}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}

          {/*
            Only printed when the description adds something to the tagline
            already shown under the store name. On 12 of the 13 thinly-described
            live storefronts the two columns are byte-identical, so this section
            used to repeat the page's only original sentence verbatim and read as
            three words under a heading — duplication a reviewer can see
            unaided. `distinctAboutCopy` returns null there and the section is
            omitted; nothing is lost, because the tagline is already on the page.
          */}
          {aboutCopy ? (
            <section>
              <h2 className="text-balance break-words font-display text-xl text-ink-900">About {store.name}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-ink-600">{aboutCopy}</p>
            </section>
          ) : null}

          {guides.length ? (
            <section>
              <h2 className="font-display text-xl text-ink-900">Buying safely in Akwa Ibom</h2>
              <div className="mt-4 space-y-2">
                {guides.map((guide) => (
                  <Link key={guide.slug} href={`/guides/${guide.slug}`} className="block rounded-2xl border border-ink-100 bg-white px-4 py-3 transition-colors hover:bg-ink-50">
                    <p className="text-sm font-semibold text-ink-900">{guide.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-ink-500">{guide.summary}</p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {reviews.length ? (
            <section>
              <h2 className="font-display text-xl text-ink-900">Customer reviews</h2>
              <div className="mt-4 space-y-3">
                {reviews.map((review) => (
                  <Card key={review.id} className="card-pad">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-ink-900">{review.customer_name}</p>
                      <span className="text-xs text-gold-700">{"★".repeat(review.rating)}<span className="text-ink-200">{"★".repeat(5 - review.rating)}</span></span>
                    </div>
                    {review.title ? <p className="mt-1 text-sm font-medium text-ink-800">{review.title}</p> : null}
                    <p className="mt-1 text-sm leading-6 text-ink-600">{review.comment}</p>
                    <p className="mt-2 text-[11px] text-ink-400">{formatDate(review.created_at)}</p>
                    {review.vendor_response ? (
                      <div className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-900">
                        <span className="font-semibold">Vendor response: </span>{review.vendor_response}
                      </div>
                    ) : null}
                  </Card>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <Card className="card-pad">
            <h2 className="text-sm font-semibold text-ink-900">Store details</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-ink-600">
              {store.phone ? <li className="flex items-center gap-2"><Phone className="size-4 shrink-0 text-ink-400" /> <a className="min-w-0 break-all hover:text-brand-800" href={`tel:${normalisePhone(store.phone)}`}>{store.phone}</a></li> : null}
              {store.email ? <li className="flex items-center gap-2 break-all"><Mail className="size-4 shrink-0 text-ink-400" /> <span className="min-w-0">{store.email}</span></li> : null}
              <li className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" /> <span className="min-w-0">{store.address ? `${store.address}, ` : ""}{store.city}, {store.state}</span></li>
              {features.operatingHours ? <li className="flex items-start gap-2"><CalendarClock className="mt-0.5 size-4 shrink-0 text-ink-400" /> <span className="min-w-0">{openState.label}</span></li> : null}
              {store.minimum_order > 0 ? <li className="text-xs text-ink-500">Minimum order: {money(store.minimum_order)}</li> : null}
            </ul>
            <div className="mt-4 grid gap-2">
              <ButtonLink href={`${base}/products`} variant="secondary">Browse catalogue</ButtonLink>
              {features.quotations ? <ButtonLink href={`${base}/quote`} variant="ghost"><FileText className="size-4" /> Request a quotation</ButtonLink> : null}
            </div>
          </Card>

          <Card className="card-pad">
            <h2 className="text-sm font-semibold text-ink-900">Contact {store.name}</h2>
            <p className="mt-1 text-xs text-ink-500">Send a message — the vendor replies by email.</p>
            <div className="mt-3">
              <ContactForm storeId={store.id} storeName={store.name} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
