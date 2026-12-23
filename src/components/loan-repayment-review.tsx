import Link from "next/link";
import { AlertTriangle, CheckCircle2, Landmark } from "lucide-react";
import { Badge, PageHeader } from "@/components/ui";
import { LoanTransferReviewForm } from "@/components/loan-transfer-forms";
import { TransferStatusRefresh } from "@/components/manual-transfer-forms";
import { loadLoanTransferQueue, type LoanReviewActor } from "@/lib/loan-transfer";
import { formatDate, formatDateTime, formatMoney } from "@/lib/utils";

/**
 * The queue of loan repayments a borrower has submitted by bank transfer.
 *
 * One component behind two routes, because what differs between a super
 * administrator and a loan officer is only *which* loans they may see — and
 * `loadLoanTransferQueue` scopes that from the actor it is given, so neither
 * route can drift into showing the other's book.
 *
 * The page is blunt about one thing on purpose: a receipt is an image, and an
 * image can be edited. Nothing here marks a repayment successful until the
 * reviewer states they checked the platform account for the exact credit.
 */

const STATUS_TONE = {
  awaiting_approval: "warning",
  paid: "success",
  rejected: "danger",
} as const;

const STATUS_LABEL = {
  awaiting_approval: "Awaiting confirmation",
  paid: "Confirmed",
  rejected: "Rejected",
} as const;

export async function LoanRepaymentReviewQueue({
  actor,
  homeHref,
}: {
  actor: LoanReviewActor;
  /** Where "back" points: the super admin and officer loan dashboards differ. */
  homeHref: string;
}) {
  const rows = await loadLoanTransferQueue(actor);
  const awaiting = rows.filter((row) => row.status === "awaiting_approval").length;

  return (
    <div className="space-y-5">
      <TransferStatusRefresh />
      <PageHeader
        title="Loan repayment confirmations"
        description="Receipts borrowers uploaded after a bank transfer. Confirm the exact credit in the platform account before marking a repayment successful."
        actions={
          <Link href={homeHref} className="btn-secondary">
            Back to loans
          </Link>
        }
      />

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            A receipt is not proof of credit, and it can be edited. Check that the exact amount
            arrived in the platform account, then confirm. Confirming credits the loan, settles that
            instalment and emails the borrower — so it cannot be undone from this page.
          </span>
        </p>
      </div>

      {awaiting > 0 ? (
        <p className="text-sm font-semibold text-ink-700">
          {awaiting} repayment{awaiting === 1 ? "" : "s"} waiting for confirmation
        </p>
      ) : null}

      {!rows.length ? (
        <div className="card card-pad text-sm text-ink-500">
          No receipts to review yet. A borrower who pays by bank transfer appears here the moment
          they submit, and you are notified by panel and email.
        </div>
      ) : null}

      {rows.map((row) => {
        const tone = STATUS_TONE[row.status as keyof typeof STATUS_TONE] ?? "neutral";
        const label = STATUS_LABEL[row.status as keyof typeof STATUS_LABEL] ?? row.status;
        // Cannot normally happen — the upload refuses a closed window — but if it
        // ever does the reviewer must not confirm it without noticing.
        const submittedLate =
          Boolean(row.submittedAt && row.expiresAt) &&
          Date.parse(row.submittedAt as string) > Date.parse(row.expiresAt as string);
        return (
          <section key={row.id} className="card card-pad space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-lg font-bold text-ink-900">{row.borrowerName}</p>
                <p className="text-sm text-ink-500">
                  {row.reference}
                  {row.submittedAt ? ` · submitted ${formatDateTime(row.submittedAt)}` : ""}
                </p>
              </div>
              <Badge tone={tone}>{label}</Badge>
            </div>

            <p className="text-2xl font-bold text-brand-800">{formatMoney(row.amount)}</p>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-ink-400">Instalment</dt>
                <dd className="font-semibold text-ink-900">
                  {row.instalmentNumber ?? "—"}
                  {row.instalmentDescription ? ` — ${row.instalmentDescription}` : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-400">Instalment due</dt>
                <dd className="font-semibold text-ink-900">{row.dueDate ? formatDate(row.dueDate) : "—"}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="flex items-center gap-1 text-xs text-ink-400">
                  <Landmark className="size-3" aria-hidden="true" /> Account the borrower was shown
                </dt>
                <dd className="font-semibold text-ink-900">
                  {row.bankName} · <span className="font-mono">{row.accountNumber}</span> ·{" "}
                  {row.accountName}
                </dd>
              </div>
            </dl>

            {submittedLate ? (
              <p className="text-xs font-semibold text-red-700">
                This receipt was submitted after its 20-minute window closed. Check the bank
                transaction time carefully before confirming.
              </p>
            ) : null}

            {row.hasReceipt ? (
              <a
                href={`/api/loan-repayment-receipts/${row.id}`}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
              >
                View / download receipt
              </a>
            ) : (
              <p className="text-xs text-ink-500">No receipt stored on this record.</p>
            )}

            {row.reviewNote ? (
              <p className="text-sm text-ink-600">
                <strong>Review note:</strong> {row.reviewNote}
              </p>
            ) : null}

            {row.status === "paid" ? (
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                Confirmed
                {row.reviewedAt ? ` on ${formatDateTime(row.reviewedAt)}` : ""}. The instalment is
                settled and the borrower has been notified.
              </p>
            ) : null}

            {row.status === "awaiting_approval" ? <LoanTransferReviewForm repaymentId={row.id} /> : null}
          </section>
        );
      })}
    </div>
  );
}
