/**
 * Central seasonal theme toggle for Ibom Vendors Hub.
 *
 * To disable the Christmas theme cleanly after the holidays without touching
 * any core layout or feature code, set `CHRISTMAS_THEME_ENABLED = false`
 * (or set NEXT_PUBLIC_CHRISTMAS_THEME=false in environment variables).
 */
export const CHRISTMAS_THEME_ENABLED =
  process.env.NEXT_PUBLIC_CHRISTMAS_THEME !== "false";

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
