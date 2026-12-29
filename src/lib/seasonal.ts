/**
 * Central seasonal theme toggle for Ibom Vendors Hub.
 *
 * This used to be a build-time constant that stayed on until somebody remembered
 * to flip it. Two problems followed from that. The homepage kept advertising a
 * "Christmas Season Showcase" and a "Holiday Season 2026" badge long after the
 * season, which reads as an abandoned site to a shopper and to an AdSense
 * reviewer alike — and because `NEXT_PUBLIC_*` values are inlined at build time,
 * "remembering" also meant redeploying.
 *
 * The window is now derived from the calendar, so the theme closes itself on
 * 3 January with no deploy and no human in the loop.
 *
 * `NEXT_PUBLIC_CHRISTMAS_THEME` still overrides in both directions for
 * operational control: "false" forces the theme off regardless of the date, and
 * "true" forces it on. Left unset, the calendar decides.
 *
 * Kept free of imports so scripts/test-content-quality.ts can exercise it — that
 * guard is filesystem-only and must not pull in the database or next/cache.
 */

/** 1 December: the festive theme may appear from the start of the month. */
export const FESTIVE_SEASON_START = { month: 11, day: 1 };

/** 2 January: the season covers New Year, then stops. */
export const FESTIVE_SEASON_END = { month: 0, day: 2 };

/**
 * True from 1 December through 2 January inclusive.
 *
 * The window wraps the new year, so a date is in season when it falls on or
 * after the start OR on or before the end. Only one of those can hold for any
 * given date — December satisfies the first, early January the second — which is
 * what makes the wrap work without comparing across a year boundary.
 */
export function inFestiveSeason(now: Date): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  const atOrAfterStart =
    month > FESTIVE_SEASON_START.month
    || (month === FESTIVE_SEASON_START.month && day >= FESTIVE_SEASON_START.day);
  const atOrBeforeEnd =
    month < FESTIVE_SEASON_END.month
    || (month === FESTIVE_SEASON_END.month && day <= FESTIVE_SEASON_END.day);
  return atOrAfterStart || atOrBeforeEnd;
}

/**
 * Whether the festive theme should render right now.
 *
 * Call this at render time rather than reading a module-level constant: a warm
 * serverless function can outlive the date boundary it was started before, and a
 * theme that closes itself is only useful if the decision is made per request.
 * The one cost is that a request landing exactly as the window closes can
 * disagree with the browser hydrating it a moment later; that is a decorative
 * banner once a year, which is a fair trade for never showing it in July.
 */
export function festiveThemeEnabled(now: Date = new Date()): boolean {
  const override = process.env.NEXT_PUBLIC_CHRISTMAS_THEME;
  if (override === "false") return false;
  if (override === "true") return true;
  return inFestiveSeason(now);
}

export interface HolidayGiftShortcut {
  id: string;
  badge: string;
  title: string;
  description: string;
  href: string;
  accent: "emerald" | "crimson" | "gold" | "pine";
}

export const CHRISTMAS_GIFT_SHORTCUTS: HolidayGiftShortcut[] = [
  {
    id: "outfits",
    badge: "Festive Style",
    title: "Christmas Outfits & Ankara",
    description: "Ready-to-wear dresses, tailored senator wears, kids' outfits & footwear across Akwa Ibom.",
    href: "/browse?category=fashion-clothing",
    accent: "crimson",
  },
  {
    id: "feasts",
    badge: "Family Table",
    title: "Holiday Feasts & Catering",
    description: "Cakes, small chops, grilled platters, home-cooked soups & party trays delivered fresh.",
    href: "/browse?category=food-restaurants",
    accent: "emerald",
  },
  {
    id: "drinks",
    badge: "Celebrations",
    title: "Wines, Hampers & Drinks",
    description: "Sparkling wines, festive gift packs, juices & celebration drinks from trusted sellers.",
    href: "/browse?category=wines-drinks",
    accent: "gold",
  },
  {
    id: "tech-gifts",
    badge: "Gifting Ideas",
    title: "Phones, Tech & Gadgets",
    description: "New phones, smart accessories & electronics with warranty details for loved ones.",
    href: "/browse?category=electronics-gadgets",
    accent: "pine",
  },
];
