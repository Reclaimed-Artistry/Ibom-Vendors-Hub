"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { CONSENT_COOKIE, parseConsent, type ConsentState } from "@/lib/consent";
import { CONSENT_EVENT } from "@/components/cookie-consent";

const SESSION_KEY = "ivh_visit_session";

function readConsent(): ConsentState | null {
  try {
    return parseConsent(
      document.cookie
        .split("; ")
        .find((part) => part.startsWith(`${CONSENT_COOKIE}=`))
        ?.slice(CONSENT_COOKIE.length + 1) ?? null,
    );
  } catch {
    return null;
  }
}

/**
 * Pings /api/visit on mount and on every client-side navigation so visitor
 * traffic (including single-page-app transitions) is recorded for the Visitor
 * analytics panel. A session id is persisted in localStorage so repeat visits
 * from the same browser count as one visitor. Failures are swallowed —
 * tracking must never delay or break navigation.
 *
 * Consent-gated. This is first-party telemetry, which is still personal data
 * under the NDPA, so nothing is recorded until the visitor opts in through the
 * cookie banner. A rejection stops the beacon here and `/api/visit` refuses the
 * write independently, so the two cannot drift. When consent flips mid-session
 * the banner dispatches `ivh:consent-change`; we drop the stored session id on a
 * rejection so a later opt-in is not stitched to the earlier browsing.
 *
 * When on a storefront page (document.documentElement.dataset.storeSlug is
 * set), the store slug is sent along so subdomain-accessed stores (where
 * window.location.pathname is '/', not '/s/{slug}') are attributed to the
 * correct store.
 */
export function VisitBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    const sendVisit = () => {
      if (typeof window === "undefined" || !window.localStorage) return;
      if (readConsent()?.analytics !== true) return;

      let sessionId = localStorage.getItem(SESSION_KEY);
      if (!sessionId) {
        sessionId = crypto.randomUUID();
        try {
          localStorage.setItem(SESSION_KEY, sessionId);
        } catch {
          /* localStorage unavailable — send a one-off id */
        }
      }

      const storeSlug =
        typeof document !== "undefined" &&
        document.documentElement.dataset.storeSlug
          ? document.documentElement.dataset.storeSlug
          : undefined;

      const payload = JSON.stringify({
        session_id: sessionId,
        path: window.location.pathname + window.location.search,
        referrer: document.referrer || undefined,
        store_slug: storeSlug,
      });

      const send = async () => {
        if (navigator.sendBeacon) {
          navigator.sendBeacon("/api/visit", payload);
          return;
        }
        try {
          await fetch("/api/visit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true,
          });
        } catch {
          /* best effort only */
        }
      };

      void send();
    };

    // A rejection wipes the persisted session id so the identifier does not
    // outlive the consent that justified collecting it.
    const onConsentChange = (event: Event) => {
      const detail = (event as CustomEvent<ConsentState>).detail;
      if (detail && detail.analytics !== true) {
        try {
          localStorage.removeItem(SESSION_KEY);
        } catch {
          /* ignore */
        }
        return;
      }
      sendVisit();
    };

    window.addEventListener(CONSENT_EVENT, onConsentChange);
    sendVisit();
    // Give the router a tick to settle the pathname after hydration.
    const timer = setTimeout(sendVisit, 250);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(CONSENT_EVENT, onConsentChange);
    };
  }, [pathname]);

  return null;
}
