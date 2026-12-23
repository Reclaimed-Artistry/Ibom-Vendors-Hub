"use server";

import { getCurrentUser, requireAdmin } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/audit";
import { initializeMonifyPayment, verifyMonifyPayment } from "@/lib/monify";
import { runLoanRepaymentReminders } from "@/lib/loan-repayment-monitor";
import { sendEmail } from "@/lib/email";
import { url } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";

export interface LoanRepaymentState {
  checkoutUrl?: string;
  error?: string;
  message?: string;
}

function advanceDueDate(currentDue: string | null, frequency: string | null): string {
  const base = currentDue ? new Date(currentDue) : new Date();
  const normalized = (frequency ?? "").trim().toLowerCase();
  if (normalized === "weekly") {
    base.setDate(base.getDate() + 7);
  } else if (normalized === "bi-weekly" || normalized === "biweekly") {
    base.setDate(base.getDate() + 14);
  } else if (normalized === "daily") {
    base.setDate(base.getDate() + 1);
  } else {
    base.setMonth(base.getMonth() + 1);
  }
  return base.toISOString().slice(0, 10);
}

/**
 * Initialise a Monify checkout for a loan repayment.
 */
export async function initiateLoanRepaymentAction(
  _prev: LoanRepaymentState,
  form: FormData,
): Promise<LoanRepaymentState> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Please sign in before making a repayment." };
  }

  const applicationId = String(form.get("application_id") ?? "").trim();
  const amountToPay = Number(form.get("amount_to_pay"));
  const phoneNumber = String(form.get("phone_number") ?? "").trim();

  if (!applicationId) {
    return { error: "Missing loan application." };
  }
  if (!Number.isFinite(amountToPay) || amountToPay <= 0) {
    return { error: "Enter a valid amount to pay." };
  }
  if (!phoneNumber) {
    return { error: "Phone number is required." };
  }

  const loan = await systemDb.maybeOne<{
    id: string;
    user_id: string;
    status: string;
    money_sent: boolean;
    loan_paid_off: boolean;
    total_repayable: number;
    amount_paid: number;
    next_payment_due: string | null;
  }>(
    `select id, user_id, status, money_sent, loan_paid_off,
            coalesce(approved_total_repayable, total_repayable) as total_repayable,
            coalesce(amount_paid, 0) as amount_paid,
            next_payment_due
       from loan_applications
      where id = $1`,
    [applicationId],
  );

  if (!loan) {
    return { error: "Loan application not found." };
  }
  if (loan.user_id !== user.id) {
    return { error: "Not authorised to repay this loan." };
  }
  if (!loan.money_sent) {
    return { error: "This loan has not been disbursed yet." };
  }
  if (loan.loan_paid_off || loan.status === "repaid") {
    return { error: "This loan has already been fully repaid." };
  }

  const remaining = Math.max(0, Number(loan.total_repayable) - Number(loan.amount_paid));
  if (amountToPay > remaining) {
    return { error: `Amount exceeds the outstanding balance of ${formatMoney(remaining, "NGN")}.` };
  }

  const reference = `LR-${applicationId.slice(0, 8)}-${Date.now()}`;
  const redirectUrl = `${url("/account/repay-loan")}?status=callback&ref=${encodeURIComponent(reference)}`;

  await systemDb.execute(
    `insert into loan_repayments(loan_application_id, amount_due, due_date, status, payment_reference)
     values ($1, $2, $3, 'pending', $4)`,
    [
      applicationId,
      amountToPay,
      loan.next_payment_due ?? new Date().toISOString().slice(0, 10),
      reference,
    ],
  );

  const result = await initializeMonifyPayment({
    amount: amountToPay,
    customerEmail: user.email,
    customerName: user.fullName,
    paymentReference: reference,
    paymentDescription: `Loan repayment for application ${applicationId}`,
    redirectUrl,
    phoneNumber,
    metadata: { applicationId, userId: user.id },
  });

  if (result.error || !result.checkoutUrl) {
    await systemDb.execute(`delete from loan_repayments where payment_reference = $1`, [reference]);
    return { error: result.error || "Could not initialise payment with Monify." };
  }

  revalidatePath("/account");
  revalidatePath("/account/loans");
  revalidatePath("/account/repay-loan");
  return {
    checkoutUrl: result.checkoutUrl,
    message: "Redirecting to Monify…",
  };
}

/**
 * Verifies a completed Monify loan repayment when returning from checkout.
 */
export async function verifyLoanRepaymentAction(
  paymentReference: string,
): Promise<{ error?: string; message?: string; paid?: boolean }> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Please sign in to verify your repayment." };
  }

  const cleanRef = paymentReference.trim();
  if (!cleanRef) {
    return { error: "Missing payment reference." };
  }

  const repayment = await systemDb.maybeOne<{
    id: string;
    loan_application_id: string;
    amount_due: number;
    status: string;
    user_id: string;
  }>(
    `select r.id, r.loan_application_id, r.amount_due, r.status, l.user_id
       from loan_repayments r
       join loan_applications l on l.id = r.loan_application_id
      where r.payment_reference = $1
      limit 1`,
    [cleanRef],
  );

  if (!repayment) {
    return { error: "Repayment record not found." };
  }
  if (repayment.user_id !== user.id) {
    return { error: "Not authorised to verify this repayment." };
  }
  if (repayment.status === "paid") {
    return { message: "Payment already verified.", paid: true };
  }

  const verified = await verifyMonifyPayment(cleanRef);
  if (verified.error) {
    return { error: verified.error };
  }
  if (!verified.paid) {
    return { error: "Payment has not been confirmed yet." };
  }

  const loan = await systemDb.maybeOne<{
    id: string;
    full_name: string;
    email: string | null;
    amount_paid: number;
    total_repayable: number;
    next_payment_due: string | null;
    repayment_frequency: string | null;
  }>(
    `select l.id, l.full_name, u.email,
            coalesce(l.amount_paid, 0) as amount_paid,
            coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
            l.next_payment_due, l.repayment_frequency
       from loan_applications l
       left join users u on u.id = l.user_id
      where l.id = $1`,
    [repayment.loan_application_id],
  );

  if (!loan) {
    return { error: "Loan application not found." };
  }

  const paidAmount = Number(repayment.amount_due);
  const newAmountPaid = Number(loan.amount_paid) + paidAmount;
  const totalRepayable = Number(loan.total_repayable);
  const isPaidOff = newAmountPaid >= totalRepayable;
  const nextDue = isPaidOff ? null : advanceDueDate(loan.next_payment_due, loan.repayment_frequency);

  const marked = await systemDb.maybeOne<{ id: string }>(
    `update loan_repayments
        set status = 'paid', amount_paid = $2, paid_at = now(), updated_at = now()
      where id = $1 and status = 'pending'
      returning id`,
    [repayment.id, paidAmount],
  );
  if (!marked) {
    return { message: "Payment already verified.", paid: true };
  }

  await systemDb.execute(
    `update loan_applications
        set amount_paid = $2,
            payment_count = coalesce(payment_count, 0) + 1,
            last_payment_date = current_date,
            next_payment_due = $3,
            loan_paid_off = $4,
            status = $5,
            updated_at = now()
      where id = $1`,
    [
      loan.id,
      newAmountPaid,
      nextDue,
      isPaidOff,
      isPaidOff ? "repaid" : "disbursed",
    ],
  );

  // Settle the instalment ledger immediately rather than waiting for the daily
  // reminder job, so the borrower's own loan page and the staff dashboards show
  // the schedule as paid the moment the payment verifies. Individual instalments
  // covered by a partial payment are settled by the job's allocation pass; a
  // payoff closes every remaining one.
  if (isPaidOff) {
    await systemDb
      .execute(
        `update loan_instalments
            set settled_at = now(), updated_at = now()
          where loan_application_id = $1 and settled_at is null`,
        [loan.id],
      )
      .catch((error) => console.error("loan instalment settlement failed", error));
  }

  if (loan.email) {
    await sendEmail({
      to: loan.email,
      template: isPaidOff ? "loan_paid_off" : "loan_payment_recorded",
      dedupeKey: `loan-repayment-${cleanRef}`,
      data: {
        name: loan.full_name,
        subject: isPaidOff ? "Your loan has been fully repaid" : "Loan payment received",
        message: isPaidOff
          ? "Congratulations — you have fully repaid your loan."
          : `Your payment of ${formatMoney(paidAmount, "NGN")} has been recorded.`,
        applicationReference: loan.id,
        amountPaid: formatMoney(paidAmount, "NGN"),
        totalPaid: formatMoney(newAmountPaid, "NGN"),
        remainingBalance: formatMoney(Math.max(0, totalRepayable - newAmountPaid), "NGN"),
        link: url("/account/loans"),
      },
    }).catch((err) => console.error("loan repayment email failed", err));
  }

  revalidatePath("/account");
  revalidatePath("/account/loans");
  revalidatePath("/account/repay-loan");
  revalidatePath("/account/track-loan");
  revalidatePath("/admin/loans");
  revalidatePath("/agent/loans");
  return { message: "Repayment verified and recorded.", paid: true };
}

/**
 * Run the instalment reminder check now instead of waiting for the daily cron.
 *
 * Exists so an administrator who has just changed the reminder tiers — or who is
 * investigating why a borrower did or did not receive mail — can see the result
 * immediately instead of guessing until 06:00 UTC tomorrow.
 *
 * It is not a way to send extra reminders. Each instalment stores how many
 * advance and overdue tiers have already fired, so a second run on the same day
 * finds every stored stage already at its target and sends nothing. The
 * borrower, the assigned officer and the super admins each get one notification
 * and one email per tier, however often this is pressed.
 */
export async function runLoanRemindersNowAction() {
  const user = await requireAdmin();

  let summary: Awaited<ReturnType<typeof runLoanRepaymentReminders>>;
  let failure = "";
  try {
    summary = await runLoanRepaymentReminders();
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    summary = {
      enabled: false,
      loansScanned: 0,
      instalmentsTracked: 0,
      instalmentsMaterialised: 0,
      instalmentsSettled: 0,
      advanceReminders: 0,
      overdueReminders: 0,
      borrowerEmails: 0,
      borrowerNotifications: 0,
      officerNotifications: 0,
      adminNotifications: 0,
      errors: [failure.slice(0, 300)],
    };
  }

  await logActivity({
    actorId: user.id,
    actorRole: user.role,
    action: "loan.reminders_run",
    entityType: "loan_instalment",
    description: failure
      ? `Loan reminder run failed: ${failure.slice(0, 160)}`
      : `Loan reminder run: ${summary.loansScanned} loan(s), ${summary.advanceReminders} advance and ${summary.overdueReminders} overdue reminder(s) sent`,
    meta: summary,
  });

  for (const path of ["/admin/loans", "/agent/loans", "/account/loans", "/account/repay-loan"]) {
    revalidatePath(path);
  }

  const params = new URLSearchParams({
    reminders: failure ? "failed" : "ran",
    loans: String(summary.loansScanned),
    advance: String(summary.advanceReminders),
    overdue: String(summary.overdueReminders),
    materialised: String(summary.instalmentsMaterialised),
    settled: String(summary.instalmentsSettled),
    disabled: summary.enabled ? "0" : "1",
  });
  redirect(`/admin/loans?${params.toString()}`);
}
