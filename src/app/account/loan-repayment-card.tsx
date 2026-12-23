import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, CreditCard } from "lucide-react";
import { formatMoney, formatDate } from "@/lib/utils";
import { daysBetween, isoDate } from "@/lib/loan-schedule";
import { LoanRepaymentCountdown } from "@/components/loan-repayment-countdown";

interface LoanRepaymentCardProps {
  loan: {
    id: string;
    full_name: string;
    status: string;
    money_sent: boolean;
    loan_paid_off: boolean;
    loan_amount_figures: number;
    total_repayable: number;
    amount_paid: number;
    monthly_repayment_amount: number | null;
    next_payment_due: string | null;
    repayment_frequency: string;
    duration_months: number;
    payment_count: number;
  } | null;
}

export function LoanRepaymentCard({ loan }: LoanRepaymentCardProps) {
  if (!loan) return null;

  const amountPaid = Number(loan.amount_paid ?? 0);
  const totalRepayable = Number(loan.total_repayable ?? 0);
  const remainingBalance = Math.max(0, totalRepayable - amountPaid);
  const progress = totalRepayable > 0 ? (amountPaid / totalRepayable) * 100 : 0;

  // Whole calendar days, not a rounded millisecond difference. The previous
  // version ceiling-divided the raw gap between the due instant and the current
  // one, which read a `date` column as UTC midnight and then subtracted a live
  // timestamp: at 09:00 on 1 December it reported 30 days remaining for a
  // payment due 30 December when 29 whole days were left, and it flipped to
  // "overdue" part-way through the due date itself. `daysBetween` measures
  // calendar days in UTC and treats the due date as payable to the end of that
  // day, matching the instalment ledger and the reminder job.
  const today = isoDate(new Date());
  const daysRemaining = loan.next_payment_due ? daysBetween(today, loan.next_payment_due) : null;
  const isOverdue = daysRemaining !== null && daysRemaining < 0 && !loan.loan_paid_off;
  const nowMs = Date.now();

  return (
    <div className="rounded-2xl border border-ink-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="size-4 text-brand-700" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-800">
            Loan application &amp; repayment
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              isOverdue
                ? "border-red-200 bg-red-50 text-red-700"
                : loan.status === "disbursed" || loan.status === "approved"
                  ? "border-brand-200 bg-brand-50 text-brand-700"
                  : "border-ink-200 bg-ink-50 text-ink-700"
            }`}
          >
            {isOverdue ? "Overdue" : loan.status.replace(/_/g, " ")}
          </span>
          <Link href="/account/loans" className="text-xs font-semibold text-brand-700 hover:underline">
            View details
          </Link>
        </div>
      </div>

      <div className="grid gap-3 text-center sm:grid-cols-4">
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
          <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">Remaining</p>
          <p className="text-sm font-bold text-ink-900">{formatMoney(remainingBalance)}</p>
        </div>
      </div>

      {loan.money_sent && !loan.loan_paid_off ? (
        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-ink-500">
              <span>Repayment progress</span>
              <span className="font-semibold text-ink-900">{Math.round(progress)}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-ink-100">
              <div
                className="h-2 rounded-full bg-brand-600 transition-all duration-500"
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-100 bg-ink-50/50 p-3">
            <div className="flex items-center gap-2 text-xs text-ink-700">
              {isOverdue ? (
                <AlertCircle className="size-4 shrink-0 text-red-600" />
              ) : (
                <Clock className="size-4 shrink-0 text-brand-600" />
              )}
              <span>
                {loan.next_payment_due
                  ? `Next payment due ${formatDate(loan.next_payment_due)} (${formatMoney(Number(loan.monthly_repayment_amount ?? 0))})`
                  : `Installment: ${formatMoney(Number(loan.monthly_repayment_amount ?? 0))} / ${loan.repayment_frequency}`}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {loan.next_payment_due ? (
                <LoanRepaymentCountdown dueDate={loan.next_payment_due} nowMs={nowMs} />
              ) : null}
              <Link href="/account/repay-loan" className="btn-primary btn-sm">
                Make a repayment
              </Link>
            </div>
          </div>
        </div>
      ) : loan.loan_paid_off ? (
        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-brand-700">
          <CheckCircle2 className="size-4" /> Loan fully repaid.
        </div>
      ) : null}
    </div>
  );
}
