import { cache } from "react";
import { unstable_cache } from "next/cache";
import { systemDb } from "@/lib/db";
import type { PlatformSettings } from "@/lib/types";
import { appUrl, rootDomain } from "@/lib/domains";
import {
  DEFAULT_ADVANCE_REMINDER_DAYS,
  DEFAULT_OVERDUE_REMINDER_DAYS,
  normaliseReminderDays,
} from "@/lib/loan-schedule";
import {
  DEFAULT_COOKIE_POLICY,
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_REFUND_POLICY,
  DEFAULT_TERMS_OF_SERVICE,
} from "@/lib/legal-defaults";

/**
 * The platform's loan repayment account, as it ships.
 *
 * These are the fallbacks only: the live values come from `platform_settings`
 * and are editable in Admin → Settings. Migration 0047 seeds the same three
 * strings as column defaults, and `scripts/test-loan-repayments.ts` asserts the
 * two agree, so the code and the database cannot drift apart.
 */
export const DEFAULT_LOAN_REPAYMENT_BANK_NAME = "Moniepoint MFB";
export const DEFAULT_LOAN_REPAYMENT_ACCOUNT_NAME = "QUINTESSENCE ICT HUB";
export const DEFAULT_LOAN_REPAYMENT_ACCOUNT_NUMBER = "6766420602";

/** Trim a settings string, falling back when it is empty or the column is absent. */
function orDefault(value: unknown, fallback: string): string {
  const text = String(value ?? "").trim();
  return text.length > 0 ? text : fallback;
}

/** The four legal documents, as columns on `platform_settings`. */
const LEGAL_DOCUMENT_COLUMNS = [
  "terms_markdown",
  "privacy_markdown",
  "cookie_policy_markdown",
  "refund_policy_markdown",
] as const;

/**
 * What `getSettings()` actually returns: the row type with the four legal
 * documents narrowed from `string | null` to `string`.
 *
 * `loadSettings()` guarantees that — every one of the four is either the
 * database's own copy, when it is long enough to be a real document, or the
 * published default from `src/lib/legal-defaults.ts`. Saying so in the type is
 * what lets a page render `settings.cookie_policy_markdown` straight into
 * `<LegalMarkdown markdown={...}>` without a null branch that can never be
 * taken, and it makes the compiler reject the day someone adds a fifth document
 * and forgets to resolve it.
 *
 * It stays assignable to `PlatformSettings` (`string` widens to `string | null`),
 * so every helper below that takes the row type is unaffected.
 */
export type ResolvedSettings = Omit<PlatformSettings, (typeof LEGAL_DOCUMENT_COLUMNS)[number]> & {
  readonly [K in (typeof LEGAL_DOCUMENT_COLUMNS)[number]]: string;
};

const DEFAULTS: ResolvedSettings = {
  id: 1,
  platform_name: "Ibom Vendors Hub",
  tagline: "Every business. One address.",
  logo_url: null,
  main_domain: "ibomvendorshub.com",
  support_email: "support@ibomvendorshub.com",
  support_phone: "+234 800 000 0000",
  currency: "NGN",
  currency_symbol: "₦",
  country: "Nigeria",
  default_trial_days: 14,
  grace_period_days: 0,
  commission_rate: 5,
  require_vendor_approval: false,
  payments_enabled: true,
  sandbox_payments: true,
  paystack_public_key: null,
  paystack_secret_key: null,
  google_client_id: null,
  google_client_secret: null,
  google_signin_enabled: true,
  email_from: null,
  expiry_reminder_days: [7, 3, 1],
  loan_advance_reminder_days: DEFAULT_ADVANCE_REMINDER_DAYS,
  loan_overdue_reminder_days: DEFAULT_OVERDUE_REMINDER_DAYS,
  loan_reminders_enabled: true,
  loan_repayment_bank_name: DEFAULT_LOAN_REPAYMENT_BANK_NAME,
  loan_repayment_account_name: DEFAULT_LOAN_REPAYMENT_ACCOUNT_NAME,
  loan_repayment_account_number: DEFAULT_LOAN_REPAYMENT_ACCOUNT_NUMBER,
  terms_markdown: DEFAULT_TERMS_OF_SERVICE,
  privacy_markdown: DEFAULT_PRIVACY_POLICY,
  cookie_policy_markdown: DEFAULT_COOKIE_POLICY,
  refund_policy_markdown: DEFAULT_REFUND_POLICY,
  // Deliberately null, not a plausible-looking guess. See PlatformSettings.
  registered_business_name: null,
  registration_number: null,
  registered_address: null,
  tax_identification_number: null,
  lending_licence_number: null,
  lending_licence_authority: null,
  fccpc_registration_number: null,
  data_protection_officer: null,
  social: {},
  maintenance_mode: false,
};

async function loadSettings(): Promise<ResolvedSettings> {
  try {
    const row = await systemDb.maybeOne<PlatformSettings>(
      `select * from platform_settings where id = 1`,
    );
    if (!row) return DEFAULTS;
    return {
      ...DEFAULTS,
      ...row,
      terms_markdown:
        row.terms_markdown && row.terms_markdown.trim().length >= 800
          ? row.terms_markdown
          : DEFAULT_TERMS_OF_SERVICE,
      privacy_markdown:
        row.privacy_markdown && row.privacy_markdown.trim().length >= 800
          ? row.privacy_markdown
          : DEFAULT_PRIVACY_POLICY,
      /**
       * Same 800-character floor as the two above: a database value only replaces
       * the published document when it is a document. The columns are nullable and
       * absent before migration 0050, so `row.cookie_policy_markdown` can be
       * undefined on a database that has not been migrated yet — the `&&` short-
       * circuits and the default stands rather than throwing on a deploy.
       */
      cookie_policy_markdown:
        row.cookie_policy_markdown && row.cookie_policy_markdown.trim().length >= 800
          ? row.cookie_policy_markdown
          : DEFAULT_COOKIE_POLICY,
      refund_policy_markdown:
        row.refund_policy_markdown && row.refund_policy_markdown.trim().length >= 800
          ? row.refund_policy_markdown
          : DEFAULT_REFUND_POLICY,
      commission_rate: Number(row.commission_rate),
      expiry_reminder_days: row.expiry_reminder_days?.length ? row.expiry_reminder_days : [7, 3, 1],
      // Normalised on read so the reminder job and the settings form always see
      // clean, positive, de-duplicated, ascending tiers — even if an
      // administrator saved "7, 3, 3, -1", or the row predates migration 0046
      // and the column is absent.
      loan_advance_reminder_days: normaliseReminderDays(
        row.loan_advance_reminder_days,
        DEFAULT_ADVANCE_REMINDER_DAYS,
      ),
      loan_overdue_reminder_days: normaliseReminderDays(
        row.loan_overdue_reminder_days,
        DEFAULT_OVERDUE_REMINDER_DAYS,
      ),
      // Absent column reads as enabled: the feature was asked for, and a
      // migration that has not yet run must not silently switch it off.
      loan_reminders_enabled: row.loan_reminders_enabled !== false,
      // A blank account would render a payment screen the borrower cannot act
      // on, so each of the three falls back to the shipped default rather than
      // to an empty string. The account number is reduced to digits because it
      // is copied into a bank app, where one stray space is a failed transfer.
      loan_repayment_bank_name: orDefault(row.loan_repayment_bank_name, DEFAULT_LOAN_REPAYMENT_BANK_NAME),
      loan_repayment_account_name: orDefault(row.loan_repayment_account_name, DEFAULT_LOAN_REPAYMENT_ACCOUNT_NAME),
      loan_repayment_account_number: orDefault(
        String(row.loan_repayment_account_number ?? "").replace(/\D/g, ""),
        DEFAULT_LOAN_REPAYMENT_ACCOUNT_NUMBER,
      ),
      social: row.social ?? {},
    };
  } catch {
    return DEFAULTS;
  }
}

/**
 * Settings power the header, footer and money formatting on every page, so the
 * row is cached across requests instead of costing a database round trip per
 * render. `cache()` still de-duplicates within a request; settings writes call
 * revalidateTag("settings") so a save is visible on the next paint.
 */
const cachedSettings = unstable_cache(loadSettings, ["platform-settings"], {
  tags: ["settings"],
  revalidate: 300,
});

export const getSettings = cache(async () => {
  try {
    return await cachedSettings();
  } catch {
    return loadSettings();
  }
});

/**
 * Compact form of the platform name for tight spots like the header CTA:
 * "Ibom Vendors Hub" → "Ibom VH" (first word kept, the rest as initials).
 */
export function shortPlatformName(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words[0] ?? "";
  return [words[0], words.slice(1).map((word) => word[0]?.toUpperCase() ?? "").join("")].join(" ");
}

export const onlinePaymentsEnabled = process.env.PAYSTACK_ENABLED === "true";

export function paystackSecret(settings: PlatformSettings) {
  if (!onlinePaymentsEnabled) return "";
  return settings.paystack_secret_key || process.env.PAYSTACK_SECRET_KEY || "";
}

export function paystackPublic(settings: PlatformSettings) {
  if (!onlinePaymentsEnabled) return "";
  return (
    settings.paystack_public_key ||
    process.env.PAYSTACK_PUBLIC_KEY ||
    process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ||
    ""
  );
}

export function emailFrom(_settings: PlatformSettings) {
  return "Ibom Vendors Hub <noreply@ibomvendorshub.com>";
}

/** Whogohost SMTP credentials are read only from the server environment. */
export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
}

export function smtpConfig(): SmtpConfig | null {
  const host = (process.env.SMTP_HOST ?? "").trim();
  const user = (process.env.SMTP_USER ?? "").trim();
  const pass = process.env.SMTP_PASS ?? "";
  if (!host || !user || !pass.trim()) return null;
  const rawPort = (process.env.SMTP_PORT ?? "").trim();
  const port = rawPort ? Number(rawPort) : 465;
  const rawSecure = (process.env.SMTP_SECURE ?? "").trim().toLowerCase();
  const secure = rawSecure
    ? ["1", "true", "yes", "on"].includes(rawSecure)
    : port === 465;
  return { host, port: Number.isFinite(port) && port > 0 ? port : 465, secure, user, pass };
}

export type MailProvider =
  | { kind: "smtp"; host: string; port: number; secure: boolean; user: string; pass: string; from: string }
  | { kind: "none" };

/** Whogohost SMTP is the only delivery provider; missing credentials disable delivery. */
export function mailProvider(settings: PlatformSettings): MailProvider {
  const smtp = smtpConfig();
  if (smtp) return { kind: "smtp", ...smtp, from: emailFrom(settings) };
  return { kind: "none" };
}

export function paymentMode(settings: PlatformSettings): "paystack" | "sandbox" {
  return paystackSecret(settings) ? "paystack" : "sandbox";
}

export type KeyKind = "missing" | "test" | "live" | "unknown";
export type KeySource = "platform settings" | "environment" | "missing";

export interface GatewayStatus {
  mode: "paystack" | "sandbox";
  secretConfigured: boolean;
  publicConfigured: boolean;
  secretKind: KeyKind;
  publicKind: KeyKind;
  secretSource: KeySource;
  publicSource: KeySource;
  publicHint: string;
  warnings: string[];
}

function keyKind(value: string): KeyKind {
  if (!value) return "missing";
  if (value.startsWith("sk_test_") || value.startsWith("pk_test_")) return "test";
  if (value.startsWith("sk_live_") || value.startsWith("pk_live_")) return "live";
  return "unknown";
}

function mask(value: string) {
  if (!value) return "";
  return value.length <= 16 ? `${value.slice(0, 6)}…` : `${value.slice(0, 12)}…${value.slice(-4)}`;
}

/**
 * What the payment stack can and cannot do right now.
 *
 * Paystack needs the *secret* key to initialise and verify a transaction; a
 * public key on its own cannot charge anybody (this app redirects to Paystack's
 * hosted checkout rather than using the inline popup). Surfacing that mismatch
 * is more useful than silently staying in sandbox mode.
 */
export function gatewayStatus(settings: PlatformSettings): GatewayStatus {
  const secret = paystackSecret(settings);
  const pub = paystackPublic(settings);
  const secretKind = keyKind(secret);
  const publicKind = keyKind(pub);
  const warnings: string[] = [];

  if (!secret) {
    warnings.push(
      pub
        ? "A public key alone cannot take payments — add the matching Paystack secret key (sk_test_… / sk_live_…) and checkout leaves sandbox mode."
        : "No Paystack keys are configured, so checkout runs on the built-in sandbox gateway and no money moves.",
    );
  }
  if (secret && !pub) {
    warnings.push("Only the secret key is set. Transactions still work, but add the public key so both halves of the Paystack integration are visible to future admin changes.");
  }
  if (secretKind !== "missing" && publicKind !== "missing" && secretKind !== publicKind) {
    warnings.push(`The secret key looks ${secretKind} while the public key looks ${publicKind} — mixing test and live keys makes Paystack reject every transaction.`);
  }
  if (secret && settings.sandbox_payments) {
    warnings.push("Keys are configured but the sandbox switch is still on in Platform settings, so customers keep seeing the sandbox screen.");
  }

  return {
    mode: paymentMode(settings),
    secretConfigured: Boolean(secret),
    publicConfigured: Boolean(pub),
    secretKind,
    publicKind,
    secretSource: settings.paystack_secret_key ? "platform settings" : secret ? "environment" : "missing",
    publicSource: settings.paystack_public_key ? "platform settings" : pub ? "environment" : "missing",
    publicHint: mask(pub),
    warnings,
  };
}

/** Absolute URL helpers used in emails and redirects. */
export function url(path: string) {
  return `${appUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export function storefrontUrlFor(slug: string) {
  return `${appUrl().startsWith("https") ? "https" : "http"}://${slug}.${rootDomain()}`;
}

export function currencySymbol(settings: PlatformSettings) {
  return settings.currency_symbol || "₦";
}
