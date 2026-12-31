/**
 * Turning a listing's own facts into legible text on public pages.
 *
 * AdSense returned "Low value content" for ibomvendorshub.com. Most of the
 * measurable cause is merchant data that code cannot invent: of 98 live
 * listings, 14 carry no description at all and the median listing has 39
 * characters of merchant prose. That gap closes only when vendors write.
 *
 * This module fixes the part that IS ours — places where real, unique,
 * merchant-supplied facts were being rendered so badly that they stopped
 * reading as content:
 *
 *   - Image alt text was `product.name` verbatim. Merchants put whole
 *     descriptions in the name field: one live listing is named "Treat yourself
 *     and your guests to our delicious and freshly prepared small chops! 😋 We
 *     offer tasty, crunchy, and satisfying bites, perfect for birthdays, weddi"
 *     — 159 characters, cut mid-word by the 160-character limit, emoji included.
 *     As an alt attribute that is announced in full by a screen reader and read
 *     by a crawler as the image's only text.
 *   - Structured attributes were rendered as adjacent badge spans with no
 *     separator between them, so text extraction produced
 *     "offering type: Trouserssizes colours: Size 6-16". The attributes are the
 *     most genuinely unique content many listings have, and they were
 *     unreadable to anything that does not apply CSS.
 *   - A storefront's About section printed `description`, which for 12 of the 13
 *     thinly-described live storefronts is byte-identical to the `tagline`
 *     already printed directly under the store name. The page's only original
 *     prose appeared twice and the About section said nothing.
 *
 * Everything here is pure and import-free so scripts/test-content-quality.ts can
 * exercise it against live fixtures without pulling in the database or React.
 */

/**
 * Alt text ceiling. Long enough to disambiguate a product and name its vendor,
 * short enough that a screen reader does not turn an image into a paragraph.
 */
export const ALT_TEXT_MAX_CHARS = 80;

/** Collapses runs of whitespace so length limits and comparisons are stable. */
function collapse(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Strips pictographs and emoji. A screen reader announces them by name — "face
 * savouring food" — in the middle of an alt attribute, which is noise for
 * somebody trying to find out what a product photo shows. Displayed product
 * names are untouched; this is only for text alternatives.
 */
function stripPictographs(value: string): string {
  return value
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Cuts at the last word boundary at or before `limit`, so alt text never ends
 * mid-word the way the 160-character name limit already does. No ellipsis: an
 * alt attribute is a text alternative, not a teaser.
 */
function cutAtWord(value: string, limit: number): string {
  if (value.length <= limit) return value;
  const window = value.slice(0, limit);
  const lastSpace = window.lastIndexOf(" ");
  return (lastSpace > limit * 0.5 ? window.slice(0, lastSpace) : window).trim();
}

/**
 * Alt text for a listing image: what it is, and whose it is, within a bound a
 * screen reader can survive. Falls back gracefully when the merchant gave no
 * usable name at all.
 */
export function listingAltText(input: {
  name?: string | null;
  storeName?: string | null;
  categoryName?: string | null;
}): string {
  const name = stripPictographs(collapse(input.name ?? ""));
  const store = stripPictographs(collapse(input.storeName ?? ""));
  const category = stripPictographs(collapse(input.categoryName ?? ""));

  if (!name) {
    // An empty alt is correct for a purely decorative image, but a product photo
    // is the listing's only visual identification, so say what is known.
    return cutAtWord([category, store].filter(Boolean).join(" from ") || "Listing photo", ALT_TEXT_MAX_CHARS);
  }

  // A name that is really a paragraph gets shortened first; the vendor is more
  // useful to a shopper than the fortieth word of a description.
  const named = cutAtWord(name, ALT_TEXT_MAX_CHARS);
  if (named.length >= ALT_TEXT_MAX_CHARS || !store) return named;
  const withStore = `${named} from ${store}`;
  return withStore.length <= ALT_TEXT_MAX_CHARS ? withStore : cutAtWord(withStore, ALT_TEXT_MAX_CHARS);
}

/** One row of the attribute table, already labelled and humanised. */
export interface AttributeRow {
  key: string;
  label: string;
  value: string;
}

/** The declared fields of a category, used for label and ordering. */
export interface AttributeField {
  key: string;
  label?: string | null;
}

/** `offering_type` → `Offering type`, used when a category declares no label. */
function humaniseKey(key: string): string {
  const words = key.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

/**
 * Renders one attribute value as text.
 *
 * Values are strings throughout live data today, but the column is JSONB and the
 * vendor form writes multi-select answers as arrays and yes/no answers as
 * booleans. React renders an array child with no separator at all, so a
 * three-option selection would print "SmallMediumLarge" — the same class of
 * defect as the badge soup this replaces. Handled here rather than discovered
 * later.
 */
export function attributeValueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    return value.map(attributeValueText).filter(Boolean).join(", ");
  }
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>)
      .map(attributeValueText)
      .filter(Boolean)
      .join(", ");
  }
  return collapse(String(value));
}

/**
 * A listing's attributes as ordered, labelled rows.
 *
 * Declared category fields come first in the order the merchant form asked them,
 * because that is the order the answers were meant to be read; any attribute the
 * category no longer declares follows, so data is never silently dropped. Empty
 * answers are omitted rather than rendered as "Label: " — an empty row is noise
 * to a reader and thin text to a crawler.
 */
export function attributeRows(
  attributes: Record<string, unknown> | null | undefined,
  fields?: readonly AttributeField[] | null,
): AttributeRow[] {
  if (!attributes || typeof attributes !== "object") return [];
  const declared = fields ?? [];
  const rows: AttributeRow[] = [];
  const seen = new Set<string>();

  for (const field of declared) {
    if (!field?.key || !(field.key in attributes)) continue;
    seen.add(field.key);
    const value = attributeValueText(attributes[field.key]);
    if (!value) continue;
    rows.push({ key: field.key, label: collapse(field.label ?? "") || humaniseKey(field.key), value });
  }

  for (const [key, raw] of Object.entries(attributes)) {
    if (seen.has(key)) continue;
    const value = attributeValueText(raw);
    if (!value) continue;
    rows.push({ key, label: humaniseKey(key), value });
  }

  return rows;
}

/**
 * The prose a storefront's About section should print, or null when it has
 * nothing to add.
 *
 * `tagline` and `description` are separate columns but the vendor form has
 * always prefilled one from the other, so on 12 of the 13 thinly-described live
 * storefronts they are byte-identical. Printing both put the page's only
 * original sentence on the page twice — under the store name and again under
 * "About" — which is duplication a reviewer can see without any tooling, and
 * leaves an About section that reads as three words.
 *
 * Comparison ignores case, whitespace and surrounding punctuation so a
 * copy-paste that differs by a full stop does not sneak through. A description
 * that merely *starts* with the tagline still counts as distinct, because the
 * rest of it is new prose worth printing.
 */
export function distinctAboutCopy(store: {
  description?: string | null;
  tagline?: string | null;
}): string | null {
  const description = collapse(store.description ?? "");
  if (!description) return null;
  const tagline = collapse(store.tagline ?? "");
  if (!tagline) return description;
  const normalise = (value: string) => value.toLowerCase().replace(/[\s.,;:!?'"\-]+/g, "");
  return normalise(description) === normalise(tagline) ? null : description;
}
