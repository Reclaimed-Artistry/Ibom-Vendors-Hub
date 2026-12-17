/**
 * Pure presentation logic for the homepage hero's stacked storefront deck.
 * Deterministic by design: a storefront must keep the same tint and initials on
 * every render, or its card would change colour between navigations.
 */

/** Brand-family duotones for storefronts that have not uploaded a cover or logo. */
export const DECK_TINTS: ReadonlyArray<readonly [string, string]> = [
  ["#065f46", "#0e1a15"],
  ["#8f6220", "#1f2b26"],
  ["#047857", "#064e3b"],
  ["#b8802c", "#0e1a15"],
  ["#059669", "#1f2b26"],
  ["#d9a145", "#064e3b"],
];

/** Deterministic tint for a storefront, keyed on a stable identifier. */
export function deckTint(seed: string): readonly [string, string] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  return DECK_TINTS[hash % DECK_TINTS.length];
}

/** The tint expressed as the panel background behind a storefront's artwork. */
export function deckTintGradient(seed: string) {
  const [from, to] = deckTint(seed);
  return `linear-gradient(140deg, ${from}, ${to})`;
}

/** Up to two initials, for the tinted panel behind storefronts with no artwork. */
export function deckInitials(name: string) {
  const words = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  return `${(words[0] ?? "I")[0]}${words[1]?.[0] ?? ""}`.toUpperCase();
}

/**
 * Front card plus the two leaning behind it; every other card is parked out of
 * sight so a long deck never costs more than three composited layers.
 */
export function deckPosition(offset: number) {
  if (offset === 0) return "0";
  if (offset === 1) return "1";
  if (offset === 2) return "2";
  return "x";
}

/** How far a card sits from the front of the deck, wrapping around. */
export function deckOffset(position: number, active: number, total: number) {
  if (total <= 0) return 0;
  return (((position - active) % total) + total) % total;
}

/** Long enough to read a storefront name and summary before it moves on. */
export const DECK_AUTOPLAY_MS = 4000;
