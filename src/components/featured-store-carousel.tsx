"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play, Star } from "lucide-react";
import { StoreImage } from "@/components/store-image";
import { DECK_AUTOPLAY_MS, deckInitials, deckOffset, deckPose, deckTintGradient } from "@/lib/store-deck";

export interface FeaturedStoreSlide {
  id: string;
  slug: string;
  name: string;
  cover_url: string | null;
  logo_url: string | null;
  category_name: string | null;
  city: string | null;
  state: string | null;
  summary: string;
  rating_avg: number;
  product_count: number;
}

export function FeaturedStoreCarousel({ stores, label = "Featured stores" }: { stores: FeaturedStoreSlide[]; label?: string }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(media.matches);
    const updateVisibility = () => setHidden(document.hidden);
    updateMotion();
    updateVisibility();
    media.addEventListener("change", updateMotion);
    document.addEventListener("visibilitychange", updateVisibility);
    return () => {
      media.removeEventListener("change", updateMotion);
      document.removeEventListener("visibilitychange", updateVisibility);
    };
  }, []);
  useEffect(() => {
    if (stores.length < 2 || paused || hovered || focused || hidden || reducedMotion) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % stores.length), DECK_AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [stores.length, paused, hovered, focused, hidden, reducedMotion]);

  if (!stores.length) return null;
  const active = index % stores.length;
  const move = (direction: number) => setIndex((current) => (current + direction + stores.length) % stores.length);
  return (
    <section
      aria-label={label}
      aria-roledescription="carousel"
      className="min-w-0"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false); }}
    >
      <div
        className="ivh-deck relative h-[352px]"
        // The flanking cards ignore pointer events, so a click on either of them
        // lands here: the left flank steps back, the right flank steps forward.
        onClick={(event) => {
          if (stores.length < 2 || (event.target as HTMLElement).closest('[data-pos="front"]')) return;
          const box = event.currentTarget.getBoundingClientRect();
          move(event.clientX < box.left + box.width / 2 ? -1 : 1);
        }}
      >
        {stores.map((store, position) => {
          const isActive = position === active;
          const tint = deckTintGradient(store.id);
          const cover = store.cover_url?.trim();
          const logo = store.logo_url?.trim();
          return (
            <div
              key={store.id}
              data-pos={deckPose(deckOffset(position, active, stores.length), stores.length)}
              role="group"
              aria-roledescription="slide"
              aria-label={`${position + 1} of ${stores.length}: ${store.name}`}
              aria-hidden={!isActive}
              inert={!isActive}
              className="ivh-deck-card absolute inset-y-0 left-[4%] right-[4%] min-w-0 overflow-hidden rounded-[26px] border border-white/15 bg-ink-800/75 shadow-[0_34px_70px_-34px_rgba(0,0,0,0.85)] backdrop-blur-md sm:left-[8%] sm:right-[8%]"
            >
              <Link href={`/s/${store.slug}`} tabIndex={isActive ? 0 : -1} className="group/deck flex h-full min-w-0 flex-col">
                <div className="relative h-[156px] shrink-0 overflow-hidden" style={{ background: tint }}>
                  {cover ? (
                    <StoreImage kind="cover" src={cover} className="size-full object-cover transition-transform duration-700 ease-out motion-reduce:transition-none group-hover/deck:scale-105" />
                  ) : (
                    <span aria-hidden className="absolute inset-0 flex select-none items-center justify-center font-display text-6xl font-bold text-white/15">
                      {deckInitials(store.name)}
                    </span>
                  )}
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink-800/90 to-transparent" />
                  <span
                    title={store.category_name ?? undefined}
                    className="absolute left-3.5 top-3.5 w-fit max-w-[calc(100%-1.75rem)] truncate rounded-full border border-white/20 bg-ink-900/55 px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-brand-200 backdrop-blur-sm"
                  >
                    {store.category_name || "Independent vendor"}
                  </span>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-3 px-[18px] pb-[18px] pt-4">
                  <div className="flex items-center gap-3">
                    <span className="size-11 shrink-0 overflow-hidden rounded-[15px] border border-white/25 bg-white/10">
                      {logo ? (
                        <StoreImage kind="logo" src={logo} className="size-full object-cover" />
                      ) : (
                        <span aria-hidden className="flex size-full items-center justify-center font-display text-base font-bold text-white" style={{ background: tint }}>
                          {deckInitials(store.name)}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-xl leading-tight text-white">{store.name}</span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-ink-300">{[store.city, store.state].filter(Boolean).join(", ")}</span>
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-200">{store.summary}</p>
                  <div className="mt-auto flex items-center gap-2 border-t border-white/10 pt-3">
                    <span className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11.5px] font-bold text-white">{store.product_count} listings</span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-gold-300/30 bg-gold-500/10 px-2.5 py-1 text-[11.5px] font-bold text-gold-300">
                      <Star className="size-3.5 fill-current" />{store.rating_avg || "New"}
                    </span>
                    <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs font-bold text-brand-300">
                      <span className="hidden sm:inline">View storefront</span>
                      <ArrowRight className="size-3.5 transition-transform duration-200 motion-reduce:transition-none group-hover/deck:translate-x-0.5" />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          );
        })}
      </div>
      {stores.length > 1 ? (
        <>
          <div className="relative z-40 mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              aria-label="Previous store"
              onClick={() => move(-1)}
              className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="text-xs font-semibold tabular-nums text-ink-200" aria-live={paused || focused || reducedMotion ? "polite" : "off"}>{active + 1} / {stores.length}</span>
            <button
              type="button"
              aria-label={paused ? "Resume carousel" : "Pause carousel"}
              aria-pressed={paused}
              onClick={() => setPaused((value) => !value)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400"
            >
              {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}{paused ? "Play" : "Pause"}
            </button>
            <button
              type="button"
              aria-label="Next store"
              onClick={() => move(1)}
              className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-ink-300">Select a card on either side to bring it forward</p>
        </>
      ) : null}
    </section>
  );
}
