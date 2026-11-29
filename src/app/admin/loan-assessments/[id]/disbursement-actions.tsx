"use client";

import { useActionState, useState } from "react";
import { Button, Badge, Alert } from "@/components/ui";
import {
  disburseLoanAction,
  markLoanRepaidAction,
} from "@/app/actions/loan-disbursement";

interface DisbursementActionsProps {
  applicationId: string;
  status: string;
  moneySent: boolean;
  loanPaidOff: boolean;
}

export function DisbursementActions({
  applicationId,
  status,
  moneySent,
  loanPaidOff,
}: DisbursementActionsProps) {
  const [disburseState, disburse, disbursePending] = useActionState(
    disburseLoanAction,
    {} as { error?: string; message?: string },
  );
  const [repaidState, repaid, repaidPending] = useActionState(
    markLoanRepaidAction,
    {} as { error?: string; message?: string },
  );
  const [confirming, setConfirming] = useState<"disburse" | "repaid" | null>(
    null,
  );

  const isDisbursed = moneySent || Boolean(disburseState.message);
  const isRepaid = loanPaidOff || Boolean(repaidState.message);
  const isApproved = status === "approved" || status === "disbursed" || status === "repaid";

  return (
    <div className="mt-6 rounded-2xl border border-ink-100 bg-white p-6 shadow-sm space-y-4">
      <h2 className="text-sm font-semibold text-brand-800 uppercase tracking-wider mb-1">
        Disbursement
      </h2>
      <p className="text-xs text-ink-500">
        Current status:{" "}
        <span className="font-medium text-ink-900">
          {(isRepaid ? "repaid" : isDisbursed ? "disbursed" : status).replace(/_/g, " ")}
        </span>
      </p>

      {disburseState.error ? (
        <Alert tone="danger">{disburseState.error}</Alert>
      ) : null}
      {disburseState.message ? (
        <Alert tone="success">{disburseState.message}</Alert>
      ) : null}
      {repaidState.error ? <Alert tone="danger">{repaidState.error}</Alert> : null}
      {repaidState.message ? (
        <Alert tone="success">{repaidState.message}</Alert>
      ) : null}

      {!isApproved && (
        <p className="text-xs text-ink-500">
          Disbursement is only available for approved applications.
        </p>
      )}

      {isApproved && !isRepaid && !isDisbursed && (
        <form action={disburse} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="application_id" value={applicationId} />
          {confirming === "disburse" ? (
            <>
              <Button type="submit" variant="primary" disabled={disbursePending}>
                {disbursePending ? "Disbursing…" : "Confirm disbursement"}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setConfirming(null)}
                disabled={disbursePending}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="primary"
              onClick={() => setConfirming("disburse")}
            >
              Mark funds as disbursed
            </Button>
          )}
        </form>
      )}

      {isDisbursed && !isRepaid && (
        <form action={repaid} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="application_id" value={applicationId} />
          {confirming === "repaid" ? (
            <>
              <Button type="submit" variant="primary" disabled={repaidPending}>
                {repaidPending ? "Updating…" : "Confirm repayment"}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setConfirming(null)}
                disabled={repaidPending}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setConfirming("repaid")}
            >
              Mark loan as repaid
            </Button>
          )}
        </form>
      )}

      {isRepaid && (
        <div className="flex items-center gap-2">
          <Badge tone="success">Loan repaid</Badge>
        </div>
      )}
    </div>
  );
}
