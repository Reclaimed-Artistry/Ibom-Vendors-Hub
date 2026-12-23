"use client";

import { useActionState, useEffect, useState } from "react";
import { CheckCircle2, Clock, ShieldAlert, Upload } from "lucide-react";
import {
  reviewLoanTransferAction,
  startLoanTransferAction,
  submitLoanReceiptAction,
  type LoanTransferState,
} from "@/app/actions/loan-transfer";
import { SubmitButton } from "@/components/submit-button";
import { Alert } from "@/components/ui";

function pad2(value: number) {
  return String(Math.max(0, value)).padStart(2, "0");
}

/**
 * The 20-minute payment window.
 *
 * `nowMs` comes from the server render, so the first client paint shows the same
 * time as the HTML it replaces and there is no hydration mismatch. The unmounted
 * render is already the real remaining time rather than a placeholder, which
 * means a borrower with JavaScript disabled still sees a true figure instead of
 * a frozen "20:00".
 *
 * The ticking text is not an aria-live region: announcing a payment deadline
 * once per second would make the page unusable with a screen reader. It is read
 * when the borrower navigates to it.
 */
export function LoanTransferCountdown({
  expiresAt,
  nowMs,
}: {
  expiresAt: string;
  nowMs: number;
}) {
  const [mounted, setMounted] = useState(false);
  const [clock, setClock] = useState<number>(nowMs);
  const expiresMs = Date.parse(expiresAt);

  useEffect(() => {
    setMounted(true);
    setClock(Date.now());
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const reference = Number.isFinite(expiresMs) ? expiresMs : nowMs;
  const remaining = Math.max(0, Math.ceil((reference - (mounted ? clock : nowMs)) / 1000));
  const expired = remaining === 0;
  const label = `${pad2(Math.floor(remaining / 60))}:${pad2(remaining % 60)}`;

  return (
    <div
      className={`rounded-xl border p-4 ${
        expired ? "border-red-200 bg-red-50 text-red-900" : "border-brand-200 bg-brand-50 text-brand-900"
      }`}
    >
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <Clock className="size-4 shrink-0" aria-hidden="true" />
        {expired ? "Payment window closed" : "Transfer and upload within"}
        <span className="font-mono text-2xl font-bold tabular-nums" aria-hidden="true">
          {expired ? "00:00" : label}
        </span>
        <span className="sr-only">
          {expired
            ? "The 20 minute payment window has closed."
            : `${Math.floor(remaining / 60)} minutes and ${remaining % 60} seconds left of your 20 minute payment window.`}
        </span>
      </p>
      <p className="mt-1 text-xs">
        {expired
          ? "Start a new payment session below. It shows the same instalment and the same amount, so if the money already left your account, upload that receipt there. Do not transfer a second time."
          : "Keep the receipt from your bank app as soon as you transfer — you cannot submit without it."}
      </p>
    </div>
  );
}

/**
 * Opens the payment window.
 *
 * A deliberate press rather than a timer that starts on page load: the borrower
 * should be in their bank app when the 20 minutes start, and a window that began
 * on a page they opened yesterday and left would expire before they ever paid.
 */
export function StartLoanTransferForm({
  applicationId,
  label,
}: {
  applicationId: string;
  label?: string;
}) {
  const [state, action, isPending] = useActionState<LoanTransferState, FormData>(
    startLoanTransferAction,
    {},
  );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="applicationId" value={applicationId} />
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <SubmitButton className="w-full" pendingLabel="Opening payment window…" disabled={isPending}>
        <Clock className="size-4" />
        {label ?? "Start a 20-minute payment session"}
      </SubmitButton>
    </form>
  );
}

/**
 * The borrower's receipt upload.
 *
 * The warning to keep the receipt is shown before the file field, not after a
 * failed submit: a borrower who transfers and closes their bank app without
 * saving the receipt cannot complete this flow at all.
 */
export function LoanReceiptUploadForm({
  repaymentId,
  amountLabel,
}: {
  repaymentId: string;
  amountLabel: string;
}) {
  const [showUpload, setShowUpload] = useState(false);
  const [state, action] = useActionState<LoanTransferState, FormData>(submitLoanReceiptAction, {});
  return (
    <div className="space-y-3">
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}

      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Keep your receipt of payment.</strong> You must upload it to submit — a transfer
          without a receipt cannot be confirmed, and your repayment will not be recorded.
        </p>
      </div>

      {!showUpload ? (
        <button type="button" onClick={() => setShowUpload(true)} className="btn-primary w-full">
          <CheckCircle2 className="size-4" /> I have transferred {amountLabel}
        </button>
      ) : (
        <form
          action={action}
          className="space-y-3 rounded-xl border border-dashed border-brand-300 bg-brand-50/40 p-4"
        >
          <input type="hidden" name="repaymentId" value={repaymentId} />
          <label className="block text-sm font-semibold text-ink-900">
            Upload your receipt of payment
            <input
              type="file"
              name="receipt"
              accept="image/png,image/jpeg,application/pdf"
              required
              className="mt-2 block w-full text-xs"
            />
          </label>
          <p className="text-xs text-ink-500">
            PNG, JPEG or PDF · maximum 2 MB. Only you, your assigned loan officer and platform
            administrators can view it.
          </p>
          <SubmitButton className="w-full" pendingLabel="Submitting receipt…">
            <Upload className="size-4" /> Submit for confirmation
          </SubmitButton>
          <p className="text-xs text-ink-500">
            Submitting notifies your loan officer and our administrators by panel and email. Your
            repayment is marked successful once they confirm the money arrived.
          </p>
        </form>
      )}
    </div>
  );
}

/**
 * The reviewer's confirmation.
 *
 * The checkbox is not a formality: confirming moves a borrower's balance and
 * settles an instalment, so the reviewer has to state they checked the platform
 * account for the exact credit. A receipt image can be edited; a bank statement
 * cannot.
 */
export function LoanTransferReviewForm({ repaymentId }: { repaymentId: string }) {
  const [state, action] = useActionState<LoanTransferState, FormData>(reviewLoanTransferAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="repaymentId" value={repaymentId} />
      {state.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="confirmedCredit" className="mt-1" />
        I have checked the platform bank account and confirmed this exact amount was received. A
        receipt alone is not proof of credit.
      </label>
      <label className="block text-xs font-semibold">
        Review note (required when rejecting)
        <textarea
          name="note"
          maxLength={500}
          className="textarea mt-1"
          rows={2}
          placeholder="Explain any problem with this receipt, so the borrower knows what to do…"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <SubmitButton name="decision" value="approve" pendingLabel="Confirming…">
          Mark repayment successful
        </SubmitButton>
        <SubmitButton name="decision" value="reject" variant="secondary" pendingLabel="Saving…">
          Reject receipt
        </SubmitButton>
      </div>
    </form>
  );
}
