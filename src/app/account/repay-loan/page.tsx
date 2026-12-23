import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock, CreditCard, Landmark } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { isMonifyConfigured } from "@/lib/monify";
import { verifyLoanRepaymentAction } from "@/app/actions/loan-repayment";
import { Alert, PageHeader } from "@/components/ui";
import { LoanRepaymentCountdown } from "@/components/loan-repayment-countdown";
import { LoanRepaymentSchedule } from "@/components/loan-repayment-schedule";
import { planInstalmentView } from "@/lib/loan-repayment-monitor";
import { formatDate, formatDateTime, formatMoney } from "@/lib/utils";
import { isoDate } from "@/lib/loan-schedule";
import {
  LOAN_TRANSFER_WINDOW_MINUTES,
  loadBorrowerTransferSession,
  loanRepaymentAccount,
} from "@/lib/loan-transfer";
import {
  LoanReceiptUploadForm,
  LoanTransferCountdown,
  StartLoanTransferForm,
} from "@/components/loan-transfer-forms";
import { CopyAccount, TransferStatusRefresh } from "@/components/manual-transfer-forms";
import { RepayLoanForm } from "./repay-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Repay My Loan · Ibom Vendors Hub" };

interface ActiveLoan {
  id: string;
  full_name: string;
  status: string;
  money_sent: boolean;
  loan_amount_figures: number;
  total_repayable: number;
  amount_paid: number;
  monthly_repayment_amount: number | null;
  next_payment_due: string | null;
  repayment_frequency: string;
  duration_months: number;
  payment_count: number;
  /**
   * The plan and its anchor dates, so this page can show the amount the
   * borrower actually owes next rather than the flat monthly figure — which is
   * wrong for a balloon instalment. `parseRepaymentSchedule` degrades to a
   * derived plan when any of these is missing or malformed.
   */
  repayment_schedule: unknown;
  repayment_start_date: string | null;
  disbursed_at: string | null;
  money_sent_at: string | null;
}

export default async function RepayLoanPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; status?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/account/repay-loan");
  }

  const sp = await searchParams;
  let verifyResult: { error?: string; message?: string; paid?: boolean } | null = null;
  if (sp.ref) {
    verifyResult = await verifyLoanRepaymentAction(sp.ref);
  }

  const loan = await systemDb.maybeOne<ActiveLoan>(
    `select l.id, l.full_name, l.status, l.money_sent,
            coalesce(l.approved_amount, l.loan_amount_figures) as loan_amount_figures,
            coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
            coalesce(l.amount_paid, 0) as amount_paid,
            coalesce(l.approved_monthly_payment, l.monthly_repayment_amount) as monthly_repayment_amount,
            l.next_payment_due, l.repayment_frequency, l.duration_months,
            coalesce(l.payment_count, 0) as payment_count,
            l.repayment_schedule, l.repayment_start_date, l.disbursed_at, l.money_sent_at
       from loan_applications l
      where l.user_id = $1
        and l.money_sent = true
        and coalesce(l.loan_paid_off, false) = false
      order by l.created_at desc
      limit 1`,
    [user.id],
  );

  if (!loan) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <PageHeader
          title="Repay My Loan"
          description="Make repayments towards your active disbursed loan."
        />
        {verifyResult?.message ? (
          <div className="mb-4"><Alert tone="success">{verifyResult.message}</Alert></div>
        ) : null}
        {verifyResult?.error ? (
          <div className="mb-4"><Alert tone="danger">{verifyResult.error}</Alert></div>
        ) : null}
        <div className="rounded-2xl border border-ink-200 bg-white p-8 text-center shadow-sm">
          <CreditCard className="mx-auto mb-4 size-10 text-ink-300" />
          <h3 className="mb-2 text-lg font-semibold text-ink-900">
            No active loan to repay
          </h3>
          <p className="mb-6 text-sm text-ink-500">
            You don&apos;t have an active disbursed loan with an outstanding balance.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/account/loans" className="btn-secondary">
              View my loans
            </Link>
            <Link href="/account" className="btn-primary">
              Back to dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const totalRepayable = Number(loan.total_repayable ?? 0);
  const amountPaid = Number(loan.amount_paid ?? 0);
  const remainingBalance = Math.max(0, totalRepayable - amountPaid);
  const isPaidOff = totalRepayable > 0 && amountPaid >= totalRepayable;
  const monifyConfigured = isMonifyConfigured();
  const progressPct = totalRepayable > 0 ? Math.min((amountPaid / totalRepayable) * 100, 100) : 0;

  /**
   * The reminder email sends the borrower here, so this page has to agree with
   * that email: same instalment, same amount, same due date, same countdown.
   * Derived from the plan with the borrower's own paid figure applied oldest-due
   * first, which is the same arithmetic the job and the staff dashboards use.
   */
  const today = isoDate(new Date());
  const nowMs = Date.now();
  const instalments = planInstalmentView(
    {
      repayment_schedule: loan.repayment_schedule,
      repayment_start_date: loan.repayment_start_date,
      disbursed_at: loan.disbursed_at,
      money_sent_at: loan.money_sent_at,
      repayment_frequency: loan.repayment_frequency,
      duration_months: loan.duration_months,
      monthly_repayment_amount: loan.monthly_repayment_amount,
      total_repayable: totalRepayable,
      amount_paid: loan.amount_paid,
    },
    today,
  );
  /**
   * The borrower's current payment session, if they have one open. Loaded here
   * rather than created on render so that revisiting the page inside the window
   * shows the same countdown instead of quietly restarting it.
   */
  const [session, account] = await Promise.all([
    loadBorrowerTransferSession(user.id, loan.id),
    loanRepaymentAccount(),
  ]);

  /** Same selection the borrower's loan list uses, so both pages agree. */
  const next =
    instalments
      .filter((item) => item.status !== "paid")
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)[0] ?? null;

  return (
    <div className="space-y-6">
      {/**
       * Auto-refresh only while a receipt is waiting on a human. That is the one
       * moment this page changes without the borrower doing anything, and
       * refreshing unconditionally would also re-render the Monify amount input
       * every five seconds underneath someone typing into it.
       */}
      {session?.status === "awaiting_approval" ? <TransferStatusRefresh /> : null}
      <PageHeader
        title="Repay My Loan"
        description="Make repayments towards your active loan via Monify."
      />

      {verifyResult?.message ? <Alert tone="success">{verifyResult.message}</Alert> : null}
      {verifyResult?.error ? <Alert tone="danger">{verifyResult.error}</Alert> : null}

      <div className="rounded-2xl border border-ink-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-brand-700" />
            <h3 className="font-semibold text-ink-900">Active Loan</h3>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              isPaidOff
                ? "border-green-200 bg-green-50 text-green-700"
                : "border-brand-200 bg-brand-50 text-brand-700"
            }`}
          >
            {loan.status.charAt(0).toUpperCase() + loan.status.slice(1)}
          </span>
        </div>

        <div className="mb-6 grid gap-3 text-center sm:grid-cols-4">
          <div className="rounded-lg bg-ink-50 p-3">
            <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">Loan amount</p>
            <p className="text-sm font-bold text-ink-900">{formatMoney(Number(loan.loan_amount_figures))}</p>
          </div>
          <div className="rounded-lg bg-ink-50 p-3">
            <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">Total repayable</p>
            <p className="text-sm font-bold text-ink-900">{formatMoney(totalRepayable)}</p>
          </div>
          <div className="rounded-lg bg-ink-50 p-3">
            <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">Paid so far</p>
            <p className="text-sm font-bold text-brand-700">{formatMoney(amountPaid)}</p>
          </div>
          <div className="rounded-lg bg-ink-50 p-3">
            <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">Remaining balance</p>
            <p className="text-sm font-bold text-ink-900">{formatMoney(remainingBalance)}</p>
          </div>
        </div>

        <div className="mb-6 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-500">Repayment progress</span>
            <span className="font-semibold text-ink-900">
              {loan.payment_count} of {loan.duration_months} payment{loan.payment_count === 1 ? "" : "s"} recorded
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-ink-100">
            <div
              className="h-2 rounded-full bg-brand-600 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {!isPaidOff && (next || loan.next_payment_due) ? (
          <div className="rounded-xl border border-ink-100 p-4">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-ink-900">
                {next
                  ? `Next payment due · instalment ${next.number} of ${instalments.length}`
                  : "Next payment due"}
              </p>
              <span className="text-xs font-medium text-brand-700">{loan.repayment_frequency}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-lg font-bold text-ink-900">
              {/**
               * The plan's own figure, not the flat monthly amount. On an
               * interest-then-balloon plan those differ by an order of magnitude,
               * and a borrower about to pay must not be quoted the wrong one.
               */}
              <span>
                {formatMoney(
                  next ? (next.outstanding > 0 ? next.outstanding : next.amount) : Number(loan.monthly_repayment_amount ?? 0),
                )}
              </span>
              <span>{formatDate(next ? next.dueDate : String(loan.next_payment_due))}</span>
              <LoanRepaymentCountdown
                dueDate={next ? next.dueDate : String(loan.next_payment_due)}
                nowMs={nowMs}
              />
            </div>
            {next?.description ? <p className="mt-2 text-xs text-ink-500">{next.description}</p> : null}
          </div>
        ) : null}

        {!isPaidOff && instalments.length > 0 ? (
          <LoanRepaymentSchedule
            borrowerName={loan.full_name}
            instalments={instalments}
            nowMs={nowMs}
            next={next}
            reference={loan.id.slice(0, 8)}
            totalRepayable={totalRepayable}
            amountPaid={amountPaid}
          />
        ) : null}

        {isPaidOff && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
            <div className="mb-1 flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <p className="text-sm font-semibold">Loan fully repaid</p>
            </div>
            <p className="text-sm text-green-700">
              You have fully repaid this loan. Thank you for your prompt repayments.
            </p>
          </div>
        )}
      </div>

      {!isPaidOff ? (
        <section className="rounded-2xl border border-ink-200 bg-white p-6 shadow-sm">
          <div className="mb-4">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink-900">
              <Landmark className="size-5 text-brand-700" aria-hidden="true" />
              Pay by bank transfer
            </h2>
            <p className="mt-1 text-sm text-ink-500">
              Transfer the exact amount above, upload your receipt, and your loan officer confirms
              the payment.
            </p>
          </div>

          {session?.status === "awaiting_approval" ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <Clock className="size-4 shrink-0" aria-hidden="true" />
                  Receipt submitted — awaiting confirmation
                </p>
                <p className="mt-1 text-sm">
                  Your loan officer and our administrators have been notified by panel and email.
                  Your repayment is marked successful as soon as they confirm the credit arrived.
                  This page updates itself. <strong>Do not pay a second time.</strong>
                </p>
                {session.submittedAt ? (
                  <p className="mt-2 text-xs">Submitted {formatDateTime(session.submittedAt)}</p>
                ) : null}
              </div>
              {session.hasReceipt ? (
                <a
                  href={`/api/loan-repayment-receipts/${session.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-semibold text-brand-800 underline"
                >
                  View the receipt you submitted
                </a>
              ) : null}
            </div>
          ) : session && session.status === "awaiting_transfer" && !session.windowClosed ? (
            <div className="space-y-5">
              <LoanTransferCountdown expiresAt={session.expiresAt} nowMs={nowMs} />

              <div className="rounded-2xl border border-ink-200 bg-ink-50 p-5">
                <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-ink-500">
                  <Landmark className="size-4" aria-hidden="true" /> Platform repayment account
                </p>
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-ink-400">Bank</dt>
                    <dd className="font-semibold text-ink-900">{session.bankName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-400">Account name</dt>
                    <dd className="font-semibold text-ink-900">{session.accountName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-400">Account number</dt>
                    <dd className="flex items-center justify-between gap-3">
                      <span className="font-mono text-2xl font-bold tracking-widest text-ink-900">
                        {session.accountNumber}
                      </span>
                      <CopyAccount account={session.accountNumber} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-400">Amount to transfer</dt>
                    <dd className="font-mono text-xl font-bold text-brand-800">
                      {formatMoney(session.amount)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-400">Transfer narration</dt>
                    <dd className="font-mono font-semibold text-ink-900">{session.reference}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs text-ink-500">
                  Transfer this exact amount. Confirm the account name in your bank app before you
                  send, and never share your bank password, PIN or OTP with anyone.
                </p>
              </div>

              <LoanReceiptUploadForm
                repaymentId={session.id}
                amountLabel={formatMoney(session.amount)}
              />
            </div>
          ) : (
            <div className="space-y-4">
              {session?.status === "rejected" ? (
                <Alert tone="danger">
                  <strong>Your receipt was not confirmed.</strong>
                  {session.reviewNote ? ` ${session.reviewNote}` : ""} Do not transfer again until
                  you have spoken to us — if the money already left your account, start a new
                  session and upload the same receipt so it can be matched.
                </Alert>
              ) : null}
              {session && (session.status === "expired" || session.windowClosed) ? (
                <Alert tone="warning">
                  Your previous payment window closed before the receipt was submitted. Start a new
                  one below — it shows the same instalment and the same amount.
                </Alert>
              ) : null}

              <ol className="space-y-2 text-sm text-ink-600">
                <li>
                  <strong className="text-ink-900">1. Start the window.</strong> You get{" "}
                  {LOAN_TRANSFER_WINDOW_MINUTES} minutes to transfer and upload.
                </li>
                <li>
                  <strong className="text-ink-900">2. Transfer the exact amount</strong> to the
                  platform account shown once the window opens — {account.bankName},{" "}
                  {account.accountName}.
                </li>
                <li>
                  <strong className="text-ink-900">3. Keep your receipt and upload it.</strong> You
                  cannot submit without it, and the repayment is not recorded until you do.
                </li>
              </ol>

              <StartLoanTransferForm applicationId={loan.id} />
            </div>
          )}
        </section>
      ) : null}

      {!isPaidOff && monifyConfigured ? (
        <div className="space-y-3">
          <p className="text-center text-sm font-semibold text-ink-500">
            Or pay online with Monify — confirmed automatically, no receipt needed
          </p>
          <RepayLoanForm loan={loan} />
        </div>
      ) : null}
    </div>
  );
}
