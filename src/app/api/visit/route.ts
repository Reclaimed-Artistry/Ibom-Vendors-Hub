import { NextResponse } from "next/server";
import { systemDb } from "@/lib/db";
import { consentFromCookieHeader, hasConsent } from "@/lib/consent";
import {
  browserAskedNotToTrack,
  clipPath,
  clipReferrer,
  clipSessionId,
  clipStoreSlug,
  clipUserAgent,
  truncateIp,
} from "@/lib/visit-analytics";

/** Known bots/crawlers are never recorded as visitor traffic. */
const BOT_UA = /bot|crawler|spider|crawl|slurp|bingbot|googlebot|facebookexternalhit|twitterbot|linkedinbot|curl|wget|postman|insomnia|http.client|headlesschrome/i;

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Records one page visit for the Visitor analytics panel.
 *
 * Three independent gates run before anything is written, because the client
 * beacon is not trustworthy — it is JavaScript anyone can call directly:
 *
 *   1. consent   the `ivh_consent` cookie must show analytics granted. This is
 *                the server-side half of the cookie banner: rejecting in the
 *                browser stops the beacon firing, and this stops a forged or
 *                replayed request landing in the table anyway.
 *   2. DNT/GPC   a browser signal asking not to be tracked is honoured even if
 *                a stale consent cookie says otherwise.
 *   3. bots      crawlers are never counted as visitors.
 *
 * What is stored is minimised at this point, not later: the IP address is
 * reduced to a network prefix (`197.210.55.42` -> `197.210.55.0`) and every
 * string is length-clipped, so a hostile payload cannot inflate the row.
 *
 * Failures are swallowed on purpose — tracking must never delay or break
 * navigation. A refusal returns 200 with `{ ok: false }` so the beacon has
 * nothing to retry.
 */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    const consent = consentFromCookieHeader(req.headers.get("cookie"));
    if (!hasConsent(consent, "analytics")) {
      return NextResponse.json({ ok: false, reason: "consent" });
    }
    if (browserAskedNotToTrack(req.headers)) {
      return NextResponse.json({ ok: false, reason: "dnt" });
    }

    const body = (await req.json()) as {
      session_id?: string;
      path?: string;
      referrer?: string;
      store_slug?: string;
    };

    const sessionId = clipSessionId(body.session_id);
    const path = clipPath(body.path);
    if (!sessionId || !path) {
      return NextResponse.json({ error: "bad request" }, { status: 400 });
    }

    const ua = req.headers.get("user-agent") ?? "";
    if (BOT_UA.test(ua)) {
      return NextResponse.json({ ok: true });
    }

    const ip = truncateIp(
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        req.headers.get("x-real-ip"),
    );

    await systemDb.execute(
      `insert into page_visits (session_id, path, referrer, user_agent, ip, store_slug)
         values ($1, $2, $3, $4, $5, $6)`,
      [
        sessionId,
        path,
        clipReferrer(body.referrer),
        clipUserAgent(ua),
        ip,
        clipStoreSlug(body.store_slug),
      ],
    );
  } catch {
    // Intentionally unobserved: analytics must never affect the user journey.
  }

  return NextResponse.json({ ok: true });
}
