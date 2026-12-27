import { cleanupExpiredProductMedia } from "@/lib/vendor-media-storage";
import { prunePageVisits } from "@/lib/visit-analytics";
import { recoverAdminNotificationEmails } from "@/lib/notifications";
import { NextResponse } from "next/server";
import { runSubscriptionMaintenance } from "@/lib/subscriptions";
import { runLoanRepaymentReminders } from "@/lib/loan-repayment-monitor";
import { retryFailedEmails } from "@/lib/email";
import { databaseHealthy } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Scheduled platform maintenance: subscription expiry enforcement and
 * reminders, loan instalment reminders, retry of failed emails, visit-statistics
 * retention. Protect with
 * CRON_SECRET (Authorization: Bearer <secret>) — Vercel Cron sends this header
 * automatically when configured.
 *
 * Loan reminders run here rather than under a second cron path because Vercel
 * limits how many cron jobs a project may declare, and this endpoint is already
 * the authenticated daily maintenance run with email retry behind it — so a
 * reminder that fails to send is picked up by `retryFailedEmails` in the same
 * invocation.
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  const provided = header.replace(/^Bearer\s+/i, "") || request.headers.get("x-cron-secret") || "";
  if (!secret || provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await databaseHealthy())) {
    return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  }
  const summary = await runSubscriptionMaintenance();
  // Runs before the email retry below so a reminder that fails to send is picked
  // up in the same invocation instead of waiting for tomorrow's run. A failure
  // here is caught rather than allowed to abort subscription maintenance: the
  // two are unrelated and a loan-side problem must not stop stores being
  // suspended for expiry.
  const loanReminders = await runLoanRepaymentReminders().catch((error) => ({
    enabled: false,
    error: error instanceof Error ? error.message : String(error),
  }));
  // Provider outages and undeliverable senders leave messages failed; retry them
  // here so a fix at the provider's end delivers the backlog without manual work.
  const adminEmailRecovery = await recoverAdminNotificationEmails();
  const emailRetry = await retryFailedEmails(30);
  const mediaCleanup = await cleanupExpiredProductMedia().catch(() => ({ retry: true }));
  // Visit statistics have a published 90-day retention window (Privacy Policy
  // section 8, Cookie Policy section 4). Deleting here rather than on insert
  // means the promise holds even if the beacon changes shape. A failure is
  // caught: retention is not important enough to abort the rest of the run.
  const visitPrune = await prunePageVisits().catch((error) => ({
    deleted: 0,
    error: error instanceof Error ? error.message : String(error),
  }));
  return NextResponse.json({ ok: true, ...summary, loanReminders, emailRetry, adminEmailRecovery, mediaCleanup, visitPrune, ranAt: new Date().toISOString() });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
