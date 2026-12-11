import Link from "next/link";
import { CheckCircle2, ShieldCheck, Store as StoreIcon } from "lucide-react";
import { categoryGuideFor } from "@/lib/category-guides";

interface CategoryGuidePanelProps {
  slug?: string | null;
  name: string;
  /** True when the category currently has no live listings to show. */
  empty?: boolean;
  /** Optional cross-link shown when the category does have listings. */
  relatedHref?: string;
  relatedLabel?: string;
}

/**
 * Editorial panel for a marketplace category.
 *
 * Written for the AdSense "Low value content" finding: category pages used to
 * carry at most a one-line database description, and the 22 categories with no
 * live listings rendered nothing but an empty box. This gives every category
 * page its own substantive, trade-specific content — what the trade covers in
 * Akwa Ibom, what a buyer should confirm before paying, and how fulfilment
 * actually runs — and gives an empty category something real to say instead of
 * an apology.
 *
 * Renders nothing for a slug with no guide, so an unknown or newly added
 * category degrades to the previous layout rather than to a blank panel.
 */
export function CategoryGuidePanel({ slug, name, empty, relatedHref, relatedLabel }: CategoryGuidePanelProps) {
  const guide = categoryGuideFor(slug);
  if (!guide) return null;
  const trade = name.toLowerCase();

  return (
    <section className="mt-8 rounded-3xl border border-ink-100 bg-white p-6 sm:p-8">
      <h2 className="font-display text-xl text-ink-900">Buying {trade} in Akwa Ibom</h2>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-ink-600">{guide.intro}</p>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink-900">
            <ShieldCheck className="size-4 text-brand-700" />
            Check these before you pay
          </h3>
          <ul className="mt-3 grid gap-2">
            {guide.buyerChecklist.map((item) => (
              <li key={item} className="flex items-start gap-2 text-xs leading-6 text-ink-600">
                <CheckCircle2 className="mt-1 size-3.5 shrink-0 text-brand-700" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold text-ink-900">How ordering and fulfilment work</h3>
          <p className="mt-3 text-xs leading-6 text-ink-600">{guide.fulfilment}</p>

          {empty ? (
            <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
              <p className="flex items-start gap-2 text-xs font-bold text-brand-900">
                <StoreIcon className="mt-0.5 size-4 shrink-0 text-brand-700" />
                No {trade} listings are live here yet
              </p>
              <p className="mt-2 text-xs leading-6 text-ink-600">{guide.sellerNote}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/register" className="btn-primary text-xs">Open a free storefront</Link>
                <Link href="/browse" className="btn-ghost text-xs">Browse all listings</Link>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs font-semibold">
              {relatedHref ? (
                <Link href={relatedHref} className="text-brand-800 underline">
                  {relatedLabel ?? `See ${trade} vendors in Akwa Ibom →`}
                </Link>
              ) : (
                <Link href="/guides/safe-online-shopping-guide-akwa-ibom" className="text-brand-800 underline">
                  Read the safe shopping guide →
                </Link>
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
