/**
 * Signup one-time-code settings that are safe to ship to the browser.
 *
 * Deliberately free of imports: `@/lib/otp` pulls in `next/headers`, `node:crypto`
 * and the database, none of which may reach a client bundle, and the code input
 * still needs to know how many digits to expect and how long the resend cooldown
 * runs. Anything added here must stay pure.
 */

export const OTP_LENGTH = 6;
export const OTP_TTL_MINUTES = 10;
/** Wrong guesses before the code is destroyed and a new one must be requested. */
export const OTP_MAX_ATTEMPTS = 5;
/** Seconds between sends, so "resend" cannot be used to mail-bomb an inbox. */
export const OTP_RESEND_COOLDOWN_SECONDS = 60;

export function isValidOtpFormat(code: string) {
  return new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code);
}
