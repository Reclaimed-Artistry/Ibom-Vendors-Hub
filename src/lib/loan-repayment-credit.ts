import { systemDb } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { url } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";
import { isoDate, nextOutstanding } from "@/lib/loan-schedule";
import { buildInstalmentView, planInstalmentView, settleLoanInstalments } from "@/lib/loan-repayment-monitor";

/**
 * Crediting a loan repayment.
 *
 * A repayment can now arrive two ways — a verified Monify checkout, or a bank
 * transfer whose receipt a loan officer or super admin has confirmed — and both
 * have to move exactly the same money: the same `amount_paid`, the same
 * `payment_count`, the same next due date, the same settled instalments and the
 * same email to the borrower. Two copies of that arithmetic would drift, and a
 * drift here is a borrower's balance being wrong.
 *
 * So the accounting lives here once, and each entry point keeps only its own
 * job: proving the money actually arrived.
 */

/**
 * Roll a due date forward by one repayment period.
 *
 * The fallback for a loan with no usable instalment plan. Loans that do have a
 * plan take their next due date from the plan instead, because this uses
 * `Date#setMonth`, which overflows a month-end anchor: 30 November plus three
 * months is 2 March here, where the plan — and Postgres — say 28 February.
 */
export function advanceDueDate(currentDue: string | null, frequency: string | null): string {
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

export interface LoanCreditResult {
  /** False when the repayment had already been credited by a concurrent call. */
  credited: boolean;
  alreadyPaid: boolean;
  loanId: string;
  borrowerName: string;
  paidAmount: number;
  newAmountPaid: number;
  totalRepayable: number;
  remainingBalance: number;
  isPaidOff: boolean;
  nextPaymentDue: string | null;
  instalmentsSettled: number;
}

interface CreditLoanRow {
  id: string;
  full_name: string;
  email: string | null;
  amount_paid: number;
  total_repayable: number;
  next_payment_due: string | null;
  repayment_frequency: string | null;
  duration_months: number | null;
  monthly_repayment_amount: number | null;
  repayment_schedule: unknown;
  repayment_start_date: string | null;
  disbursed_at: string | null;
  money_sent_at: string | null;
}

const CREDIT_LOAN_COLUMNS = `
  select l.id, l.full_name, u.email,
         coalesce(l.amount_paid, 0) as amount_paid,
         coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
         l.next_payment_due, l.repayment_frequency, l.duration_months,
         coalesce(l.approved_monthly_payment, l.monthly_repayment_amount) as monthly_repayment_amount,
         l.repayment_schedule, l.repayment_start_date, l.disbursed_at, l.money_sent_at
    from loan_applications l
    left join users u on u.id = l.user_id`;

/**
 * Credit one repayment against its loan.
 *
 * Safe to call twice for the same repayment: the row is marked paid with a
 * conditional update, so only the first caller proceeds and the second is told
 * it was already credited. That is what makes a double-clicked confirmation — or
 * a Monify callback that arrives twice — unable to add the money twice.
 */
export async function creditLoanRepayment(input: {
  repaymentId: string;
  /** Identifies this payment in the borrower email's dedupe key. */
  dedupeReference: string;
}): Promise<LoanCreditResult> {
  const repayment = await systemDb.maybeOne<{
    id: string;
    loan_application_id: string;
    amount_due: number;
    status: string;
  }>(`select id, loan_application_id, amount_due, status from loan_repayments where id = $1`, [
    input.repaymentId,
  ]);
  if (!repayment) throw new Error("Repayment record not found.");

  const loan = await systemDb.maybeOne<CreditLoanRow>(
    `${CREDIT_LOAN_COLUMNS} where l.id = $1`,
    [repayment.loan_application_id],
  );
  if (!loan) throw new Error("Loan application not found.");

  const paidAmount = Number(repayment.amount_due);
  const newAmountPaid = Number(loan.amount_paid) + paidAmount;
  const totalRepayable = Number(loan.total_repayable);
  const isPaidOff = totalRepayable > 0 && newAmountPaid >= totalRepayable;
  const today = isoDate(new Date());

  /**
   * The next due date comes from the plan once this payment is applied, so it is
   * a real instalment date rather than "one month from the last one". Ledger
   * rows win; a loan disbursed before the ledger existed falls back to the plan
   * computed in memory, and only a loan with neither rolls its date forward.
   */
  const rows = await systemDb.query<Parameters<typeof buildInstalmentView>[0][number]>(
    `select id, loan_application_id, instalment_number, due_date, amount_due, description,
            advance_stage, advance_reminder_at, overdue_stage, overdue_reminder_at, settled_at
       from loan_instalments
      where loan_application_id = $1
      order by due_date asc, instalment_number asc`,
    [loan.id],
  );
  const views =
    rows.length > 0
      ? buildInstalmentView(rows, newAmountPaid, today)
      : planInstalmentView(
          {
            repayment_schedule: loan.repayment_schedule,
            repayment_start_date: loan.repayment_start_date,
            disbursed_at: loan.disbursed_at,
            money_sent_at: loan.money_sent_at,
            repayment_frequency: loan.repayment_frequency,
            duration_months: loan.duration_months,
            monthly_repayment_amount: loan.monthly_repayment_amount,
            total_repayable: totalRepayable,
            amount_paid: newAmountPaid,
          },
          today,
        );
  const next = nextOutstanding(views, today);
  const nextPaymentDue = isPaidOff
    ? null
    : (next?.instalment.dueDate ?? advanceDueDate(loan.next_payment_due, loan.repayment_frequency));

  // Conditional on the row not already being paid, and claimed before the loan
  // totals move, so two concurrent calls cannot both credit it.
  const marked = await systemDb.maybeOne<{ id: string }>(
    `update loan_repayments
        set status = 'paid', amount_paid = $2, paid_at = now(), updated_at = now()
      where id = $1 and status <> 'paid'
      returning id`,
    [repayment.id, paidAmount],
  );
  if (!marked) {
    return {
      credited: false,
      alreadyPaid: true,
      loanId: loan.id,
      borrowerName: loan.full_name,
      paidAmount,
      newAmountPaid: Number(loan.amount_paid),
      totalRepayable,
      remainingBalance: Math.max(0, totalRepayable - Number(loan.amount_paid)),
      isPaidOff,
      nextPaymentDue: loan.next_payment_due,
      instalmentsSettled: 0,
    };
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
    [loan.id, newAmountPaid, nextPaymentDue, isPaidOff, isPaidOff ? "repaid" : "disbursed"],
  );

  // Settle the instalment ledger immediately rather than waiting for the daily
  // reminder job, so the borrower's own loan page and the staff dashboards show
  // the schedule as paid the moment the payment lands.
  const instalmentsSettled = await settleLoanInstalments(loan.id, isPaidOff).catch((error) => {
    console.error("loan instalment settlement failed", error);
    return 0;
  });

  if (loan.email) {
    await sendEmail({
      to: loan.email,
      template: isPaidOff ? "loan_paid_off" : "loan_payment_recorded",
      dedupeKey: `loan-repayment-${input.dedupeReference}`,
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
    }).catch((error) => console.error("loan repayment email failed", error));
  }

  return {
    credited: true,
    alreadyPaid: false,
    loanId: loan.id,
    borrowerName: loan.full_name,
    paidAmount,
    newAmountPaid,
    totalRepayable,
    remainingBalance: Math.max(0, totalRepayable - newAmountPaid),
    isPaidOff,
    nextPaymentDue,
    instalmentsSettled,
  };
}
