/**
 * Visitor consent for non-essential storage.
 *
 * Ibom Vendors Hub sets exactly two categories of non-essential storage:
 *
 *   - `analytics`    our own first-party page-visit telemetry (`page_visits`,
 *                    written by `/api/visit` from `VisitBeacon`). We control
 *                    this end to end, so a rejection is enforced: the beacon
 *                    does not fire and the API refuses the write.
 *   - `advertising`  Google AdSense cookies. These are set by Google's own
 *                    loader, not by us, so this flag records the visitor's
 *                    stated preference and routes them to Google's opt-out
 *                    tools (Google Ads Settings / YourAdChoices) rather than
 *                    pretending to switch Google's cookies off from here.
 *
 * `necessary` storage (session, cart, CSRF, Delivery PIN) is not a choice and
 * is never listed as toggleable — see the Cookie Policy.
 *
 * This module is deliberately dependency-free (no `next/headers`, no React) so
 * the same parsing rules run in the browser, in server components, and in API
 * routes. The cookie is readable by client script on purpose: the banner and
 * the beacon both need it before any server round-trip.
 */

export const CONSENT_COOKIE = "ivh_consent";
export const CONSENT_VERSION = 1;
/** 180 days: long enough to not re-ask constantly, short enough to re-confirm. */
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export type ConsentCategory = "necessary" | "analytics" | "advertising";

export interface ConsentState {
  /** Schema version, so a future change can invalidate stale choices. */
  v: number;
  analytics: boolean;
  advertising: boolean;
  /** ISO timestamp of when the visitor made this choice. */
  at: string;
}

/**
 * The state applied when a visitor has made no choice yet. Analytics and
 * advertising are both OFF: nothing non-essential is recorded until they say
 * so. Necessary storage is unaffected.
 */
export const CONSENT_PENDING: ConsentState = {
  v: CONSENT_VERSION,
  analytics: false,
  advertising: false,
  at: "",
};

/** Parse a raw `ivh_consent` cookie value. Returns null when absent or unusable. */
export function parseConsent(raw: string | null | undefined): ConsentState | null {
  if (!raw) return null;
  try {
    const decoded = JSON.parse(decodeURIComponent(raw)) as Partial<ConsentState>;
    if (!decoded || typeof decoded !== "object") return null;
    if (Number(decoded.v) !== CONSENT_VERSION) return null;
    return {
      v: CONSENT_VERSION,
      analytics: decoded.analytics === true,
      advertising: decoded.advertising === true,
      at: typeof decoded.at === "string" ? decoded.at : "",
    };
  } catch {
    return null;
  }
}

/** Serialise a consent state into the cookie value. */
export function serialiseConsent(state: ConsentState): string {
  return encodeURIComponent(
    JSON.stringify({
      v: CONSENT_VERSION,
      analytics: state.analytics === true,
      advertising: state.advertising === true,
      at: state.at || new Date().toISOString(),
    }),
  );
}

/** Read consent out of a raw `Cookie:` request header (API routes, middleware). */
export function consentFromCookieHeader(header: string | null | undefined): ConsentState | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== CONSENT_COOKIE) continue;
    return parseConsent(part.slice(eq + 1).trim());
  }
  return null;
}

/** Cookie attributes shared by every writer, so the browser and server agree. */
export function consentCookieAttributes(secure: boolean): string {
  return [
    `Path=/`,
    `Max-Age=${CONSENT_MAX_AGE_SECONDS}`,
    `SameSite=Lax`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

/** Build the full `Set-Cookie` header value for a consent state. */
export function consentSetCookie(state: ConsentState, secure: boolean): string {
  return `${CONSENT_COOKIE}=${serialiseConsent(state)}; ${consentCookieAttributes(secure)}`;
}

/** True when the visitor has actively granted `category`. Never true by default. */
export function hasConsent(state: ConsentState | null, category: ConsentCategory): boolean {
  if (category === "necessary") return true;
  if (!state) return false;
  return category === "analytics" ? state.analytics : state.advertising;
}
