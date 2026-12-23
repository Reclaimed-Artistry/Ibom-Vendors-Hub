"use server";

import { getCurrentUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { ensureLoanInstalments, loadOpenLoan } from "@/lib/loan-repayment-monitor";

export interface DisbursementState {
  error?: string;
  message?: string;
}

function nextDueDateForFrequency(frequency: string | null): string {
  const due = new Date();
  const normalized = (frequency ?? "").trim().toLowerCase();
  if (normalized === "weekly") {
    due.setDate(due.getDate() + 7);
  } else if (normalized === "bi-weekly" || normalized === "biweekly") {
    due.setDate(due.getDate() + 14);
  } else if (normalized === "daily") {
    due.setDate(due.getDate() + 1);
  } else {
    due.setMonth(due.getMonth() + 1);
  }
  return due.toISOString().slice(0, 10);
}

/**
 * Marks an approved, assessed loan application as disbursed (funds sent).
 */
export async function disburseLoanAction(
  _prev: DisbursementState,
  form: FormData,
): Promise<DisbursementState> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Please sign in before disbursing funds." };
  }
  if (user.role !== "super_admin" && user.role !== "admin") {
    return { error: "Not authorised to disburse loans." };
  }

  const applicationId = String(form.get("application_id") ?? "").trim();
  if (!applicationId) {
    return { error: "Missing loan application." };
  }

  const existing = await systemDb.maybeOne<{
    id: string;
    repayment_frequency: string | null;
    duration_months: number | null;
    total_repayable: number;
    approved_total_repayable: number | null;
    approved_monthly_payment: number | null;
  }>(
    `select id, repayment_frequency, duration_months, total_repayable,
            approved_total_repayable, approved_monthly_payment
       from loan_applications
      where id = $1
        and assessment_status = 'completed'
        and agent_decision = 'approve'
        and money_sent = false`,
    [applicationId],
  );

  if (!existing) {
    return {
      error:
        "Cannot disburse: the application must be assessed and approved first, and funds must not already have been sent.",
    };
  }

  const effectiveTotal = Number(existing.approved_total_repayable ?? existing.total_repayable ?? 0);
  const months = Math.max(1, Number(existing.duration_months ?? 1));
  const monthlyPayment =
    existing.approved_monthly_payment !== null && existing.approved_monthly_payment !== undefined
      ? Number(existing.approved_monthly_payment)
      : Math.round((effectiveTotal / months) * 100) / 100;
  const nextPaymentDue = nextDueDateForFrequency(existing.repayment_frequency);

  const updated = await systemDb.maybeOne<{ id: string }>(
    `update loan_applications
      set money_sent = true,
          money_sent_at = now(),
          money_sent_by = $2,
          disbursed_at = now(),
          disbursed_by = $2,
          repayment_start_date = current_date,
          next_payment_due = $3,
          monthly_repayment_amount = $4,
          status = 'disbursed',
          updated_at = now()
      where id = $1
        and assessment_status = 'completed'
        and agent_decision = 'approve'
        and money_sent = false
      returning id`,
    [applicationId, user.id, nextPaymentDue, monthlyPayment],
  );

  if (!updated) {
    return {
      error:
        "Cannot disburse: the application must be assessed and approved first, and funds must not already have been sent.",
    };
  }

  // Materialise the instalment ledger from the repayment plan the borrower was
  // shown at assessment, so the dashboards can count down to each instalment and
  // the reminder job has rows to stage against. Failure here must not undo the
  // disbursement: the money has been recorded as sent, and the reminder job
  // re-materialises any open loan that has no instalments on its next run.
  //
  // `next_payment_due` above is deliberately left on its existing cadence
  // calculation rather than being re-derived from instalment 1. The two agree
  // for every monthly plan except when the anchor falls on a 29th–31st, where
  // JavaScript's `setMonth` overflows (30 Nov + 3 months → 2 Mar) and the
  // clamped ledger arithmetic does not (→ 28 Feb); they can also disagree for a
  // weekly plan, because `buildRepaymentSchedule` only ever emits month offsets.
  // Changing the stored due date would move a date the borrower has already been
  // given, so the countdown follows the plan — which is what it was asked to
  // follow — and the aggregate `overdue` statistic keeps its existing meaning.
  try {
    const openLoan = await loadOpenLoan(applicationId);
    if (openLoan) await ensureLoanInstalments(openLoan);
  } catch (error) {
    console.error("loan instalment materialisation failed", error);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/loans");
  revalidatePath(`/admin/loan-assessments/${applicationId}`);
  revalidatePath("/admin/loan-assessments");
  revalidatePath("/agent/loans");
  revalidatePath("/agent/loan-assessments");
  revalidatePath(`/agent/loan-assessments/${applicationId}`);
  revalidatePath("/agent/agents");
  revalidatePath("/account");
  revalidatePath("/account/loans");
  revalidatePath("/account/repay-loan");
  revalidatePath("/account/track-loan");
  return { message: "Funds marked as disbursed." };
}

/**
 * Marks a disbursed loan application as fully repaid.
 */
export async function markLoanRepaidAction(
  _prev: DisbursementState,
  form: FormData,
): Promise<DisbursementState> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Please sign in before updating repayment status." };
  }
  if (user.role !== "super_admin" && user.role !== "admin") {
    return { error: "Not authorised to update loan repayment status." };
  }

  const applicationId = String(form.get("application_id") ?? "").trim();
  if (!applicationId) {
    return { error: "Missing loan application." };
  }

  const updated = await systemDb.maybeOne<{ id: string }>(
    `update loan_applications
      set loan_paid_off = true,
          amount_paid = coalesce(approved_total_repayable, total_repayable),
          last_payment_date = current_date,
          next_payment_due = null,
          status = 'repaid',
          updated_at = now()
      where id = $1
        and money_sent = true
        and loan_paid_off = false
      returning id`,
    [applicationId],
  );

  if (!updated) {
    return {
      error:
        "Cannot mark as repaid: funds must have been disbursed and the loan not already marked repaid.",
    };
  }

  // Close the instalment ledger as well. A manually settled loan can have
  // instalments that were never paid in full — that is the point of an
  // administrative write-off — and leaving them unsettled would keep them
  // showing as overdue on the dashboards and keep the reminder job staging
  // emails against a loan that is finished.
  await systemDb.execute(
    `update loan_instalments
        set settled_at = now(), updated_at = now()
      where loan_application_id = $1 and settled_at is null`,
    [applicationId],
  );

  revalidatePath("/admin");
  revalidatePath("/admin/loans");
  revalidatePath(`/admin/loan-assessments/${applicationId}`);
  revalidatePath("/admin/loan-assessments");
  revalidatePath("/agent/loans");
  revalidatePath("/agent/loan-assessments");
  revalidatePath(`/agent/loan-assessments/${applicationId}`);
  revalidatePath("/agent/agents");
  revalidatePath("/account");
  revalidatePath("/account/loans");
  revalidatePath("/account/repay-loan");
  revalidatePath("/account/track-loan");
  return { message: "Loan marked as repaid." };
}
