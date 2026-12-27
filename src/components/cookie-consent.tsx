"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Cookie, X } from "lucide-react";
import {
  CONSENT_COOKIE,
  CONSENT_VERSION,
  parseConsent,
  serialiseConsent,
  type ConsentState,
} from "@/lib/consent";

/** Fired on window whenever the visitor's consent changes, so the visit beacon
 *  can start or stop on the current page without a reload. */
export const CONSENT_EVENT = "ivh:consent-change";
/** Fired by the "Cookie choices" trigger in the site footer to reopen the panel. */
export const CONSENT_OPEN_EVENT = "ivh:consent-open";

const GOOGLE_ADS_SETTINGS = "https://www.google.com/settings/ads";
const YOUR_AD_CHOICES = "https://www.aboutads.info/choices/";

function writeCookie(next: ConsentState) {
  try {
    // 180 days. Readable by client script on purpose: the banner and the visit
    // beacon both need the answer before any server round-trip.
    document.cookie =
      `${CONSENT_COOKIE}=${serialiseConsent(next)}; Path=/; Max-Age=${60 * 60 * 24 * 180}; SameSite=Lax` +
      (location.protocol === "https:" ? "; Secure" : "");
  } catch {
    /* Private-mode browsers may refuse the write; the choice still applies for
       this page load because we dispatch it in memory. */
  }
}

/**
 * Cookie and privacy choices.
 *
 * Deliberately a non-modal region pinned to the bottom of the viewport rather
 * than a dialog: it must not trap focus or hide the page, and "Reject" is the
 * same size, weight and one press away as "Accept". A dark-pattern banner where
 * accepting is one click and refusing is buried three levels down is not a
 * choice under the NDPA, and it is what regulators and Google both look for.
 *
 * What is actually enforced:
 *   - analytics  → our own first-party `page_visits` telemetry. A rejection is
 *     honoured end to end: the beacon never fires and `/api/visit` refuses the
 *     write, because the beacon cannot see a consent cookie that was rejected.
 *   - advertising → Google AdSense sets these cookies from its own loader, so a
 *     publisher without a Google-certified CMP cannot switch them off from here.
 *     The preference is recorded and the visitor is handed Google's own opt-out
 *     tools. The copy says exactly that rather than implying a block we cannot
 *     deliver.
 */
export function CookieConsent() {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const headingId = "ivh-cookie-consent-heading";

  useEffect(() => {
    setMounted(true);
    const existing = parseConsent(
      document.cookie
        .split("; ")
        .find((part) => part.startsWith(`${CONSENT_COOKIE}=`))
        ?.slice(CONSENT_COOKIE.length + 1) ?? null,
    );
    // A stored choice from an older schema version is treated as no choice: the
    // categories may have changed, so we ask again rather than guess.
    if (!existing || existing.v !== CONSENT_VERSION) setVisible(true);
    else {
      setAnalytics(existing.analytics);
      setAdvertising(existing.advertising);
    }
  }, []);

  // Let the footer's "Cookie choices" trigger reopen the panel at any time.
  useEffect(() => {
    const open = () => {
      setExpanded(true);
      setVisible(true);
      setSaved(null);
      // Move focus into the panel so a keyboard user lands on the controls.
      requestAnimationFrame(() => regionRef.current?.focus());
    };
    window.addEventListener(CONSENT_OPEN_EVENT, open);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, open);
  }, []);

  const commit = useCallback((next: ConsentState) => {
    writeCookie(next);
    setAnalytics(next.analytics);
    setAdvertising(next.advertising);
    window.dispatchEvent(new CustomEvent<ConsentState>(CONSENT_EVENT, { detail: next }));
  }, []);

  const acceptAll = () => {
    commit({ v: CONSENT_VERSION, analytics: true, advertising: true, at: new Date().toISOString() });
    setSaved("Saved — visit statistics and personalised advertising are on.");
    setExpanded(false);
    window.setTimeout(() => setVisible(false), 1200);
  };

  const rejectNonEssential = () => {
    commit({ v: CONSENT_VERSION, analytics: false, advertising: false, at: new Date().toISOString() });
    setSaved("Saved — we will not record your visits.");
    setExpanded(false);
    window.setTimeout(() => setVisible(false), 1200);
  };

  const saveChoices = () => {
    commit({ v: CONSENT_VERSION, analytics, advertising, at: new Date().toISOString() });
    setSaved("Your choices have been saved.");
    setExpanded(false);
    window.setTimeout(() => setVisible(false), 1200);
  };

  if (!mounted || !visible) return null;

  return (
    <div
      ref={regionRef}
      role="region"
      aria-labelledby={headingId}
      tabIndex={-1}
      className="fixed inset-x-0 bottom-0 z-[90] px-3 pb-3 sm:px-6 sm:pb-6"
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-ink-200 bg-white p-4 shadow-[0_18px_48px_-18px_rgba(14,26,21,0.45)] sm:p-6">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id={headingId} className="font-display text-lg text-ink-900">
              Your privacy choices
            </h2>
            <p className="mt-1.5 text-sm leading-6 text-ink-600">
              Essential storage keeps you signed in, holds your cart and confirms your Delivery PIN.
              It cannot be switched off. Beyond that we would like to record first-party visit
              statistics, and Google AdSense sets its own advertising cookies. Nothing here is
              switched on until you say so.
            </p>
          </div>
          <button
            type="button"
            onClick={rejectNonEssential}
            aria-label="Dismiss and reject non-essential storage"
            className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-ink-500 transition hover:bg-ink-100 hover:text-ink-900"
          >
            <X className="size-4" />
          </button>
        </div>

        {expanded ? (
          <div className="mt-4 space-y-3 border-t border-ink-100 pt-4">
            <div className="flex items-start gap-3 rounded-xl bg-ink-50 p-3">
              <input
                id="ivh-consent-necessary"
                type="checkbox"
                checked
                disabled
                className="mt-1 size-4 shrink-0"
                aria-describedby="ivh-consent-necessary-note"
              />
              <label htmlFor="ivh-consent-necessary" className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink-900">Essential — always on</span>
                <span id="ivh-consent-necessary-note" className="mt-0.5 block text-xs leading-5 text-ink-500">
                  Sign-in session, shopping cart, security tokens and your 6-digit Delivery PIN.
                  These are exempt from consent because the site does not work without them.
                </span>
              </label>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-ink-200 p-3">
              <input
                id="ivh-consent-analytics"
                type="checkbox"
                checked={analytics}
                onChange={(event) => setAnalytics(event.target.checked)}
                className="mt-1 size-4 shrink-0"
                aria-describedby="ivh-consent-analytics-note"
              />
              <label htmlFor="ivh-consent-analytics" className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-sm font-semibold text-ink-900">Visit statistics</span>
                <span id="ivh-consent-analytics-note" className="mt-0.5 block text-xs leading-5 text-ink-500">
                  Our own first-party record of which pages are visited, so vendors can see real
                  demand. No advertising network receives it. Turn this off and we record nothing
                  about your visit.
                </span>
              </label>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-ink-200 p-3">
              <input
                id="ivh-consent-advertising"
                type="checkbox"
                checked={advertising}
                onChange={(event) => setAdvertising(event.target.checked)}
                className="mt-1 size-4 shrink-0"
                aria-describedby="ivh-consent-advertising-note"
              />
              <label htmlFor="ivh-consent-advertising" className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-sm font-semibold text-ink-900">Personalised advertising</span>
                <span id="ivh-consent-advertising-note" className="mt-0.5 block text-xs leading-5 text-ink-500">
                  Ads on this site are served by Google AdSense, which sets and reads its own
                  cookies. We record your preference here, but only Google can stop using them for
                  personalisation — use{" "}
                  <a
                    href={GOOGLE_ADS_SETTINGS}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-brand-800 underline"
                  >
                    Google Ads Settings
                  </a>{" "}
                  or{" "}
                  <a
                    href={YOUR_AD_CHOICES}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-brand-800 underline"
                  >
                    YourAdChoices
                  </a>{" "}
                  to opt out. You will still see ads either way; they just stop being based on your
                  browsing.
                </span>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={saveChoices} className="btn btn-primary btn-sm">
                Save my choices
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="btn btn-ghost btn-sm"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <button type="button" onClick={rejectNonEssential} className="btn btn-secondary btn-sm">
                Reject non-essential
              </button>
              <button type="button" onClick={acceptAll} className="btn btn-primary btn-sm">
                Accept all
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(true);
                  regionRef.current?.focus();
                }}
                className="btn btn-ghost btn-sm"
                aria-expanded={expanded}
              >
                Choose what to allow
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-ink-500">
              Read the{" "}
              <Link href="/cookie-policy" className="font-semibold text-brand-800 underline">
                Cookie Policy
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="font-semibold text-brand-800 underline">
                Privacy Policy
              </Link>
              . You can change your mind at any time from the “Cookie choices” link in the footer.
            </p>
          </div>
        )}

        {saved ? (
          <p aria-live="polite" className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-xs font-medium text-brand-900">
            {saved}
          </p>
        ) : (
          <p aria-live="polite" className="sr-only" />
        )}
      </div>
    </div>
  );
}

/**
 * Footer control that reopens the consent panel after a choice has been stored.
 * Kept separate so the server-rendered footer stays a server component.
 */
export function CookieChoicesTrigger({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}
    >
      Cookie choices
    </button>
  );
}
