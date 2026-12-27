/**
 * First-party visit analytics: what may be stored, and for how long.
 *
 * `page_visits` powers the Visitor panel at /admin/analytics. It is our own
 * telemetry — no advertising network sees it — but a browser-local session id,
 * a referrer, a user-agent string and an IP address together are personal data
 * under the NDPA, so the collection is consent-gated, minimised at the point of
 * insertion, and bounded by a retention period that is actually enforced.
 *
 * Every rule here lives in this module rather than inline in the route so it can
 * be asserted directly: `scripts/test-compliance.ts` feeds these functions known
 * addresses and known header sets and fails the build if the shape of what we
 * store changes.
 *
 * The module has no top-level imports on purpose. Pulling `@/lib/db` in at load
 * time would build a connection pool inside the compliance guard, which runs in
 * `vercel-build` where no database is reachable; the one function that needs the
 * database imports it lazily instead.
 */
/**
 * Visit statistics are kept for 90 days and then deleted. Nothing longer is
 * needed to tell a vendor whether their storefront is being found, and a short
 * window is the cheapest way to keep a breach of this table uninteresting.
 * Published in the Privacy Policy retention table and the Cookie Policy —
 * changing this number is changing a legal notice, so update both.
 */
export const PAGE_VISIT_RETENTION_DAYS = 90;

/** A UUID is 36 characters; anything longer is not a session id. */
export const MAX_SESSION_ID = 64;
/** Long enough for a path plus a realistic query string. */
export const MAX_PATH = 2048;
/** Referrers are truncated rather than rejected: the host is the useful part. */
export const MAX_REFERRER = 512;
/** Longest real-world user-agent strings are around 300; leave headroom. */
export const MAX_USER_AGENT = 300;
/** Store slugs are short by construction. */
export const MAX_STORE_SLUG = 120;

/** Clip a string to a maximum length, or return null when there is nothing to keep. */
function clip(value: string | null | undefined, max: number): string | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  return text.length > max ? text.slice(0, max) : text;
}

export const clipSessionId = (v: string | null | undefined) => clip(v, MAX_SESSION_ID);
export const clipPath = (v: string | null | undefined) => clip(v, MAX_PATH);
export const clipReferrer = (v: string | null | undefined) => clip(v, MAX_REFERRER);
export const clipUserAgent = (v: string | null | undefined) => clip(v, MAX_USER_AGENT);
export const clipStoreSlug = (v: string | null | undefined) => clip(v, MAX_STORE_SLUG);

/** Expand a (possibly `::`-compressed) IPv6 address into its eight groups. */
function expandIpv6(ip: string): string[] | null {
  if (!/^[0-9a-fA-F:]+$/.test(ip)) return null;
  if (ip.split("::").length > 2) return null;
  const [headRaw, tailRaw] = ip.split("::");
  const head = headRaw ? headRaw.split(":") : [];
  const tail = tailRaw ? tailRaw.split(":") : [];
  if (!ip.includes("::")) return head.length === 8 ? head : null;
  const missing = 8 - head.length - tail.length;
  if (missing < 0) return null;
  return [...head, ...Array<string>(missing).fill("0"), ...tail];
}

/**
 * Reduce an IP address to a network prefix before it is stored, so the table
 * can show where traffic comes from without holding an address that identifies
 * one household or one handset.
 *
 *   IPv4  197.210.55.42          -> 197.210.55.0    (a /24: last octet dropped)
 *   IPv6  2001:db8::1            -> 2001:db8:0:0::  (a /64: interface id dropped)
 *
 * Anything that is not a recognisable address returns null: we store nothing
 * rather than the raw header, because an unparseable value is usually a proxy
 * chain or a spoofed header we should not be keeping anyway.
 */
export function truncateIp(raw: string | null | undefined): string | null {
  let ip = String(raw ?? "").trim();
  if (!ip) return null;
  // Strip square brackets and an IPv4-mapped IPv6 prefix before deciding the family.
  ip = ip.replace(/^\[|\]$/g, "");
  const mapped = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped) ip = mapped[1];

  if (ip.includes(".")) {
    const parts = ip.split(".");
    if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
      return null;
    }
    return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }

  if (ip.includes(":")) {
    const groups = expandIpv6(ip);
    if (!groups) return null;
    return `${groups.slice(0, 4).map((group) => group || "0").join(":")}::`;
  }

  return null;
}

/**
 * Honour a browser's Do Not Track / Global Privacy Control signal even when a
 * consent cookie says otherwise. Consent is the lawful basis; DNT is a second,
 * cheaper signal that the visitor does not want to be measured, and ignoring it
 * when it is trivially available is hard to defend.
 */
export function browserAskedNotToTrack(headers: {
  get(name: string): string | null;
}): boolean {
  const dnt = (headers.get("dnt") ?? "").trim();
  if (dnt === "1") return true;
  const gpc = (headers.get("sec-gpc") ?? "").trim();
  return gpc === "1";
}

/**
 * Delete visit statistics older than the published retention window.
 *
 * Called from the authenticated daily maintenance cron. Rows are deleted, not
 * flagged — a hidden row is still a row an attacker or a subpoena reaches.
 */
export async function prunePageVisits(
  retentionDays: number = PAGE_VISIT_RETENTION_DAYS,
): Promise<{ deleted: number; retentionDays: number }> {
  const { systemDb } = await import("@/lib/db");
  const days = Number.isFinite(retentionDays) && retentionDays > 0 ? Math.floor(retentionDays) : PAGE_VISIT_RETENTION_DAYS;
  const result = await systemDb.maybeOne<{ deleted: string }>(
    `with pruned as (
       delete from page_visits
        where created_at < now() - make_interval(days => $1)
        returning 1
     )
     select count(*)::text as deleted from pruned`,
    [days],
  );
  return { deleted: Number(result?.deleted ?? 0), retentionDays: days };
}
