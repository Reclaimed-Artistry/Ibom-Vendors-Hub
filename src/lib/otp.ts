import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { authCookieDomain } from "@/lib/auth-navigation";
import { isHttpsRequest } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import {
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TTL_MINUTES,
  isValidOtpFormat,
} from "@/lib/otp-config";

/**
 * One-time codes for non-Google sign-up.
 *
 * Google sign-in never reaches this module: Google has already confirmed the
 * address, so a code would be friction without proof. Everything here exists to
 * answer one question about an email-and-password registration — does the person
 * typing the address actually read that inbox?
 *
 * The code is never stored in the clear and never leaves the server except
 * inside the email. What identifies a pending sign-up in the browser is a random
 * challenge held in an httpOnly cookie, so the code cannot be lifted out of the
 * DOM and the pending sign-up cannot be pointed at somebody else's account.
 */

// Re-exported so callers have one module to import from; the definitions live in
// `@/lib/otp-config` because the browser needs them and must not get this file.
export { OTP_LENGTH, OTP_MAX_ATTEMPTS, OTP_RESEND_COOLDOWN_SECONDS, OTP_TTL_MINUTES, isValidOtpFormat };

const OTP_COOKIE = "ivh_signup_otp";
const OTP_TYPE = "signup_otp";

export interface PendingSignup {
  tokenId: string;
  userId: string;
  email: string;
  name: string;
  next: string | null;
  attempts: number;
  codeHash: string;
  expiresAt: string;
  createdAt: string;
}

function hashSecret(value: string) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Uniform 6-digit code. `randomInt` avoids the modulo bias of `% 1000000`. */
export function generateOtpCode() {
  return String(crypto.randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
}

export function generateChallenge() {
  return crypto.randomBytes(32).toString("hex");
}

/** Comparison that does not short-circuit, so timing cannot leak the code digit by digit. */
export function otpCodeMatches(code: string, codeHash: string) {
  const actual = Buffer.from(hashSecret(code), "hex");
  const expected = Buffer.from(codeHash, "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

/** `someone@example.com` -> `so***@example.com`, safe to print back on screen. */
export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const visible = local.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(1, local.length - visible.length))}@${domain}`;
}

interface OtpRow {
  id: string;
  user_id: string;
  payload: {
    email?: string;
    name?: string;
    next?: string | null;
    attempts?: number;
    code_hash?: string;
  };
  expires_at: string;
  created_at: string;
}

function toPendingSignup(row: OtpRow): PendingSignup | null {
  const email = row.payload?.email;
  const codeHash = row.payload?.code_hash;
  if (!email || !codeHash) return null;
  return {
    tokenId: row.id,
    userId: row.user_id,
    email,
    name: row.payload?.name ?? "",
    next: row.payload?.next ?? null,
    attempts: Number(row.payload?.attempts ?? 0),
    codeHash,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

async function cookieAttributes(maxAgeSeconds: number) {
  const secure = await isHttpsRequest();
  const domain = authCookieDomain((await headers()).get("host"));
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    ...(domain ? { domain } : {}),
    secure,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export async function setSignupOtpCookie(challenge: string) {
  const store = await cookies();
  store.set(OTP_COOKIE, challenge, await cookieAttributes(OTP_TTL_MINUTES * 60));
}

export async function clearSignupOtpCookie() {
  const store = await cookies();
  store.set(OTP_COOKIE, "", await cookieAttributes(0));
}

export async function readSignupOtpCookie() {
  return (await cookies()).get(OTP_COOKIE)?.value ?? null;
}

/**
 * Creates a pending sign-up and returns the plaintext code exactly once, for the
 * caller to email. The row stores only hashes, so a database read cannot reveal
 * an outstanding code.
 */
export async function createSignupOtp(input: { userId: string; email: string; name: string; next?: string | null }) {
  const challenge = generateChallenge();
  const code = generateOtpCode();
  await systemDb.execute(
    `insert into auth_tokens (user_id, type, token_hash, payload, expires_at)
     values ($1, $2, $3, $4::jsonb, now() + make_interval(mins => $5))`,
    [
      input.userId,
      OTP_TYPE,
      hashSecret(challenge),
      JSON.stringify({
        email: input.email,
        name: input.name,
        next: input.next ?? null,
        attempts: 0,
        code_hash: hashSecret(code),
      }),
      OTP_TTL_MINUTES,
    ],
  );
  return { challenge, code };
}

/**
 * The pending sign-up behind a challenge, or null when there is none.
 *
 * Called with no argument it reads the caller's cookie; called with one — even an
 * explicit null — it uses exactly that and never touches request state. `??`
 * cannot tell those apart, and conflating them makes an explicit "there is no
 * challenge" reach for `cookies()` and throw outside a request scope.
 */
export async function findPendingSignup(...args: [] | [challenge: string | null]): Promise<PendingSignup | null> {
  const value = args.length === 0 ? await readSignupOtpCookie() : args[0];
  if (!value) return null;
  const row = await systemDb.maybeOne<OtpRow>(
    `select id, user_id, payload, expires_at, created_at
       from auth_tokens
      where token_hash = $1 and type = $2 and used_at is null and expires_at > now()
      limit 1`,
    [hashSecret(value), OTP_TYPE],
  );
  return row ? toPendingSignup(row) : null;
}

/**
 * Records a wrong guess. The counter lives in the row, not in server memory, so
 * it survives the instance rotation of a serverless deployment. Returns the
 * updated attempt count, or null once the code has been destroyed.
 */
export async function registerOtpFailure(pending: PendingSignup): Promise<number | null> {
  const attempts = pending.attempts + 1;
  if (attempts >= OTP_MAX_ATTEMPTS) {
    await systemDb.execute(`update auth_tokens set used_at = now() where id = $1`, [pending.tokenId]);
    return null;
  }
  await systemDb.execute(
    `update auth_tokens set payload = jsonb_set(payload, '{attempts}', to_jsonb($2::int)) where id = $1`,
    [pending.tokenId, attempts],
  );
  return attempts;
}

/** Marks the code spent so it cannot be replayed, and returns the verified sign-up. */
export async function consumeSignupOtp(pending: PendingSignup): Promise<PendingSignup> {
  const row = await systemDb.maybeOne<OtpRow>(
    `update auth_tokens set used_at = now()
      where id = $1 and used_at is null and expires_at > now()
      returning id, user_id, payload, expires_at, created_at`,
    [pending.tokenId],
  );
  if (!row) throw new Error("This code has already been used or has expired.");
  return toPendingSignup(row) ?? pending;
}

/**
 * Issues a fresh code for the same pending sign-up, keeping the browser's
 * challenge cookie valid. Returns null when the cooldown has not elapsed, so a
 * caller cannot be talked into re-sending on every click.
 */
export async function rotateSignupOtp(pending: PendingSignup): Promise<string | null> {
  const sentAt = new Date(pending.createdAt).getTime();
  if (Date.now() - sentAt < OTP_RESEND_COOLDOWN_SECONDS * 1000) return null;
  const code = generateOtpCode();
  await systemDb.execute(
    `update auth_tokens
        set payload = jsonb_set(
                        jsonb_set(payload, '{code_hash}', to_jsonb($2::text)),
                        '{attempts}', to_jsonb(0::int)),
            expires_at = now() + make_interval(mins => $3),
            created_at = now()
      where id = $1 and used_at is null`,
    [pending.tokenId, hashSecret(code), OTP_TTL_MINUTES],
  );
  return code;
}
