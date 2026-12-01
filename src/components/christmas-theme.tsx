"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Gift, Pause, Play, Sparkles, X } from "lucide-react";
import { CHRISTMAS_GIFT_SHORTCUTS, CHRISTMAS_THEME_ENABLED } from "@/lib/seasonal";

const SNOW_STORAGE_KEY = "ivh_xmas_snow_paused";
const BANNER_STORAGE_KEY = "ivh_xmas_banner_dismissed_2026";
const SNOW_EVENT = "ivh:xmas-snow-change";

const LIGHT_COLORS = [
  "#fbbf24", // warm gold
  "#ef4444", // crimson ruby
  "#34d399", // emerald mint
  "#fde68a", // champagne
  "#f87171", // festive coral
  "#6ee7b7", // bright mint
] as const;

function getChristmasCountdownLabel(): string {
  const now = new Date();
  const year = now.getFullYear();
  const christmasStart = new Date(year, 11, 25, 0, 0, 0);
  const christmasEnd = new Date(year, 11, 26, 23, 59, 59);
  if (now >= christmasStart && now <= christmasEnd) {
    return "Merry Christmas!";
  }
  if (now > christmasEnd) {
    return "Happy New Year Season";
  }
  const diffMs = christmasStart.getTime() - now.getTime();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days <= 1) return "Christmas Eve!";
  return `${days} days to Christmas`;
}

/**
 * Draped twinkling fairy light strand (`pointer-events-none`, `aria-hidden`).
 */
export function ChristmasFairyLights({ className = "" }: { className?: string }) {
  if (!CHRISTMAS_THEME_ENABLED) return null;
  const bulbs = 24;
  return (
    <div
      data-scroll-effects="off"
      aria-hidden="true"
      className={`pointer-events-none select-none w-full overflow-hidden ${className}`}
    >
      <div className="relative mx-auto flex h-5 w-full max-w-7xl items-start justify-between px-3 sm:px-6">
        <svg
          viewBox="0 0 1200 22"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 h-4 w-full text-emerald-950/60"
        >
          <path
            d="M0,2 Q150,18 300,4 T600,6 T900,4 T1200,2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          />
        </svg>
        {Array.from({ length: bulbs }).map((_, i) => {
          const color = LIGHT_COLORS[i % LIGHT_COLORS.length];
          const delay = `${((i * 0.27) % 2.1).toFixed(2)}s`;
          const drop = i % 2 === 0 ? "mt-1" : "mt-2";
          return (
            <span
              key={i}
              className={`relative z-10 flex flex-col items-center ${drop} ${i >= 12 ? "hidden sm:flex" : "flex"}`}
            >
              <span className="h-1 w-1.5 rounded-t-sm bg-ink-800" />
              <span
                className="ivh-xmas-bulb size-2 rounded-full sm:size-2.5"
                style={{
                  color,
                  backgroundColor: color,
                  animationDelay: delay,
                  boxShadow: `0 0 8px ${color}`,
                }}
              />
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Adaptive HiDPI canvas snowfall + subtle golden sparkles.
 * Respects `prefers-reduced-motion`, pauses when hidden, and never captures pointer events.
 */
export function ChristmasSnowfall() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!CHRISTMAS_THEME_ENABLED) return;
    try {
      setPaused(localStorage.getItem(SNOW_STORAGE_KEY) === "1");
    } catch {
      // ignore storage errors
    }
    const handleToggle = () => {
      try {
        setPaused(localStorage.getItem(SNOW_STORAGE_KEY) === "1");
      } catch {
        // ignore
      }
    };
    window.addEventListener(SNOW_EVENT, handleToggle);
    return () => window.removeEventListener(SNOW_EVENT, handleToggle);
  }, []);

  useEffect(() => {
    if (!CHRISTMAS_THEME_ENABLED || paused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const flakeCount = width < 640 ? 28 : 54;
    const flakes = Array.from({ length: flakeCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: idx % 7 === 0 ? 2.4 + Math.random() * 1.4 : 1.2 + Math.random() * 2.1,
      vy: 0.45 + Math.random() * 0.85,
      vx: (Math.random() - 0.5) * 0.35,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.5,
      gold: idx % 9 === 0,
    }));

    let rafId = 0;
    let active = !document.hidden;

    const tick = (time: number) => {
      if (!active) return;
      ctx.clearRect(0, 0, width, height);

      for (const f of flakes) {
        f.y += f.vy;
        f.x += f.vx + Math.sin(time * 0.0009 + f.phase) * 0.35;
        if (f.y > height + 8) {
          f.y = -8;
          f.x = Math.random() * width;
        }
        if (f.x > width + 8) f.x = -8;
        if (f.x < -8) f.x = width + 8;

        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        if (f.gold) {
          ctx.fillStyle = `rgba(251, 191, 36, ${f.alpha * 0.72})`;
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${f.alpha * 0.82})`;
        }
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      active = !document.hidden;
      if (active) {
        cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    const handleMotionChange = () => {
      if (motionQuery.matches) {
        active = false;
        cancelAnimationFrame(rafId);
        ctx.clearRect(0, 0, width, height);
      }
    };

    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    motionQuery.addEventListener("change", handleMotionChange);
    if (active) rafId = window.requestAnimationFrame(tick);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", handleVisibility);
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [paused]);

  if (!CHRISTMAS_THEME_ENABLED || paused) return null;

  return (
    <canvas
      ref={canvasRef}
      data-scroll-effects="off"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 select-none"
    />
  );
}

/**
 * Festive Yuletide Banner with draped fairy lights, live countdown,
 * snow toggle, and clean dismiss button.
 */
export function ChristmasBanner({
  variant = "marketplace",
  storeName,
  storeHref = "/products",
}: {
  variant?: "marketplace" | "storefront";
  storeName?: string;
  storeHref?: string;
}) {
  const [dismissed, setDismissed] = useState(false);
  const [snowPaused, setSnowPaused] = useState(false);
  const [countdown, setCountdown] = useState("Christmas 2026");

  useEffect(() => {
    if (!CHRISTMAS_THEME_ENABLED) return;
    setCountdown(getChristmasCountdownLabel());
    try {
      setDismissed(sessionStorage.getItem(BANNER_STORAGE_KEY) === "1");
      setSnowPaused(localStorage.getItem(SNOW_STORAGE_KEY) === "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  if (!CHRISTMAS_THEME_ENABLED || dismissed) return null;

  const toggleSnow = () => {
    const next = !snowPaused;
    setSnowPaused(next);
    try {
      localStorage.setItem(SNOW_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(SNOW_EVENT));
  };

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(BANNER_STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      data-scroll-effects="off"
      role="region"
      aria-label="Christmas holiday banner"
      className="relative w-full max-w-full overflow-hidden border-b border-gold-500/35 bg-gradient-to-r from-[#052e23] via-[#0c3f2e] to-[#5e141b] text-white shadow-sm"
    >
      <ChristmasFairyLights />

      {/* Subtle shimmer sweep */}
      <div
        aria-hidden="true"
        className="ivh-xmas-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-gold-300/10 to-transparent"
      />

      <div className="container-page relative flex flex-col gap-2 pb-2.5 pt-1 text-xs lg:flex-row lg:items-center lg:justify-between lg:gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 lg:flex-1 lg:flex-nowrap">
          <span className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-gold-300/40 bg-gold-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-gold-100">
            <Sparkles className="size-3 shrink-0 text-gold-300" /> {countdown}
          </span>
          <p className="min-w-[min(100%,210px)] flex-1 text-xs leading-5 text-white/95 lg:min-w-0">
            {variant === "storefront" && storeName ? (
              <>
                <strong className="font-semibold text-gold-100">
                  Season&apos;s Greetings from {storeName}!
                </strong>{" "}
                <span className="hidden sm:inline text-white/80">
                  Discover holiday specials, gift picks &amp; festive delivery across Akwa Ibom.
                </span>
              </>
            ) : (
              <>
                <strong className="font-semibold text-gold-100">
                  Merry Christmas, Akwa Ibom!
                </strong>{" "}
                <span className="hidden sm:inline text-white/80">
                  Shop gifts, hampers, outfits, cakes &amp; holiday catering from trusted local vendors.
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 lg:justify-end">
          <Link
            href={variant === "storefront" ? storeHref : "/browse"}
            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full bg-gold-500 px-3 py-1 text-[11px] font-bold text-ink-900 shadow-sm transition-colors hover:bg-gold-300"
          >
            <Gift className="size-3 shrink-0" />
            <span>{variant === "storefront" ? "Holiday Shop" : "Shop Gifts"}</span>
            <ArrowRight className="size-3 shrink-0" />
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSnow}
              aria-label={snowPaused ? "Turn falling snow on" : "Pause falling snow"}
              title={snowPaused ? "Turn falling snow on" : "Pause falling snow"}
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/20"
            >
              {snowPaused ? (
                <>
                  <Play className="size-2.5 shrink-0" />
                  <span>Snow</span>
                </>
              ) : (
                <>
                  <Pause className="size-2.5 shrink-0" />
                  <span>Pause snow</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss Christmas banner"
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Tiny playful SVG Santa hat resting delicately on the header logo wrapper.
 * Does not alter logo image files or metadata icons.
 */
export function ChristmasLogoHat() {
  if (!CHRISTMAS_THEME_ENABLED) return null;
  return (
    <svg
      data-scroll-effects="off"
      aria-hidden="true"
      viewBox="0 0 36 32"
      className="pointer-events-none absolute -left-1.5 -top-1.5 z-20 size-5 -rotate-12 drop-shadow-sm select-none sm:-left-2 sm:-top-2 sm:size-6"
    >
      <path d="M8,19 C10,7 22,2 30,8 C26,12 24,15 24,19 Z" fill="#dc2626" />
      <path d="M12,17 C14,10 21,6 27,8" fill="none" stroke="#f87171" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="31" cy="9" r="3.4" fill="#ffffff" />
      <rect x="6" y="18" width="20" height="5.5" rx="2.75" fill="#ffffff" />
      <rect x="6" y="21.5" width="20" height="1.5" rx="0.75" fill="#e5e7eb" />
    </svg>
  );
}

/**
 * Atmospheric Yuletide sparkles & hanging baubles inside the homepage dark hero.
 */
export function ChristmasHeroDecor() {
  if (!CHRISTMAS_THEME_ENABLED) return null;
  return (
    <div
      data-scroll-effects="off"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Warm Yuletide crimson-gold bokeh accents */}
      <div className="absolute -left-24 top-12 size-80 rounded-full bg-red-600/15 blur-3xl" />
      <div className="absolute right-8 top-4 size-72 rounded-full bg-gold-500/20 blur-3xl" />

      {/* Hanging ornaments on desktop right edge */}
      <div className="hidden lg:flex absolute right-10 top-0 items-start gap-7 opacity-85">
        <div className="ivh-xmas-sway flex flex-col items-center" style={{ animationDelay: "0s" }}>
          <div className="h-12 w-px bg-gold-300/60" />
          <div className="h-1.5 w-2.5 rounded-t-sm bg-gold-300" />
          <div className="size-6 rounded-full bg-gradient-to-br from-red-400 via-red-600 to-red-900 shadow-lg ring-1 ring-white/25" />
        </div>
        <div className="ivh-xmas-sway flex flex-col items-center" style={{ animationDelay: "1.3s" }}>
          <div className="h-20 w-px bg-gold-300/60" />
          <div className="h-1.5 w-2.5 rounded-t-sm bg-gold-300" />
          <div className="size-8 rounded-full bg-gradient-to-br from-gold-100 via-gold-500 to-amber-800 shadow-lg ring-1 ring-white/30" />
        </div>
        <div className="ivh-xmas-sway flex flex-col items-center" style={{ animationDelay: "2.4s" }}>
          <div className="h-10 w-px bg-gold-300/60" />
          <div className="h-1.5 w-2 rounded-t-sm bg-gold-300" />
          <div className="size-5 rounded-full bg-gradient-to-br from-emerald-300 via-emerald-600 to-emerald-950 shadow-lg ring-1 ring-white/25" />
        </div>
      </div>

      {/* Subtle twinkling star glints */}
      <svg
        viewBox="0 0 24 24"
        className="ivh-xmas-sparkle absolute left-[12%] top-[18%] size-4 text-gold-300/75"
        fill="currentColor"
      >
        <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        style={{ animationDelay: "1.4s" }}
        className="ivh-xmas-sparkle absolute left-[46%] top-[12%] size-3.5 text-emerald-300/70"
        fill="currentColor"
      >
        <path d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z" />
      </svg>
    </div>
  );
}

/**
 * Festive Holiday Gift & Celebration Finder strip for the homepage.
 */
export function ChristmasHolidayShowcase() {
  if (!CHRISTMAS_THEME_ENABLED) return null;

  const accentClasses: Record<(typeof CHRISTMAS_GIFT_SHORTCUTS)[number]["accent"], string> = {
    crimson: "border-red-200/80 bg-gradient-to-br from-red-50 via-white to-amber-50/40 hover:border-red-300",
    emerald: "border-brand-200/80 bg-gradient-to-br from-brand-50 via-white to-emerald-50/50 hover:border-brand-300",
    gold: "border-gold-300/70 bg-gradient-to-br from-gold-100/70 via-white to-amber-50/40 hover:border-gold-500",
    pine: "border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-ink-50 hover:border-brand-400",
  };

  const pillClasses: Record<(typeof CHRISTMAS_GIFT_SHORTCUTS)[number]["accent"], string> = {
    crimson: "bg-red-100 text-red-800",
    emerald: "bg-brand-100 text-brand-800",
    gold: "bg-gold-100 text-gold-700",
    pine: "bg-emerald-100 text-emerald-900",
  };

  return (
    <section
      data-scroll-effects="off"
      className="container-page pt-10 pb-2"
      aria-label="Christmas holiday gift finder"
    >
      <div className="relative overflow-hidden rounded-3xl border border-gold-300/60 bg-gradient-to-br from-[#063d2d] via-ink-900 to-[#4f1117] p-6 text-white shadow-sm sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-gold-500/15 blur-3xl"
        />
        <div className="relative flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-300/40 bg-gold-500/20 px-3 py-1 text-xs font-semibold text-gold-100">
              <Gift className="size-3.5 text-gold-300" /> Christmas Season Showcase
            </span>
            <h2 className="mt-3 font-display text-2xl text-white sm:text-3xl">
              Celebrate the season across Akwa Ibom
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-6 text-white/80">
              Find festive outfits, holiday catering, wines &amp; thoughtful gifts directly from verified local storefronts — with Delivery PIN security on every order.
            </p>
          </div>
          <Link
            href="/browse"
            className="inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-bold text-ink-900 shadow-md transition-colors hover:bg-gold-300 sm:w-auto sm:text-sm"
          >
            Explore all holiday listings <ArrowRight className="size-4" />
          </Link>
        </div>

        <div className="relative mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CHRISTMAS_GIFT_SHORTCUTS.map((card) => (
            <Link
              key={card.id}
              href={card.href}
              className={`group min-w-0 rounded-2xl border p-4 text-ink-900 shadow-sm transition-all hover:-translate-y-0.5 ${accentClasses[card.accent]}`}
            >
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pillClasses[card.accent]}`}>
                {card.badge}
              </span>
              <h3 className="mt-2.5 text-sm font-bold text-ink-900 group-hover:text-brand-800">
                {card.title}
              </h3>
              <p className="mt-1 text-xs leading-5 text-ink-600">{card.description}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-800">
                Browse now <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Festive holiday badge rendered cleanly in the footer when enabled.
 */
export function ChristmasFooterGreeting() {
  if (!CHRISTMAS_THEME_ENABLED) return null;
  return (
    <div
      data-scroll-effects="off"
      className="border-t border-gold-300/40 bg-gradient-to-r from-[#ecfdf5] via-[#fdf3e3] to-[#fef2f2] py-2.5"
    >
      <div className="container-page text-center">
        <p className="text-xs font-medium leading-5 text-ink-800">
          <Sparkles className="mr-1.5 inline-block size-3.5 align-[-2px] text-gold-600" aria-hidden="true" />
          Wishing all Akwa Ibom vendors &amp; shoppers a joyful{" "}
          <strong className="font-semibold text-brand-900">Merry Christmas</strong> and a prosperous New Year!
        </p>
      </div>
    </div>
  );
}
