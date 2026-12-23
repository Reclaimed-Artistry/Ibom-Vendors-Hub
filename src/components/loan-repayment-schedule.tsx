import { Badge } from "@/components/ui";
import { LoanRepaymentCountdown } from "@/components/loan-repayment-countdown";
import { formatDate, formatMoney } from "@/lib/utils";
import type { InstalmentView } from "@/lib/loan-repayment-monitor";

/**
 * The instalment schedule with a countdown against every row.
 *
 * Shared by the super-admin and loan-officer dashboards so both show the same
 * plan, the same statuses and the same countdown, rather than two slightly
 * different readings of one loan. Rendered on the server; only the countdown
 * pill is a client component.
 *
 * Paid position is derived, not stored: `allocated` is what the borrower's
 * `amount_paid` covers once applied oldest-due-date-first, so a row can never
 * claim to be paid when the loan itself says otherwise.
 */

const STATUS_TONE: Record<InstalmentView["status"], "success" | "warning" | "danger" | "info" | "neutral"> = {
  paid: "success",
  part_paid: "warning",
  due_today: "warning",
  overdue: "danger",
  upcoming: "neutral",
};

const STATUS_LABEL: Record<InstalmentView["status"], string> = {
  paid: "Paid",
  part_paid: "Part paid",
  due_today: "Due today",
  overdue: "Overdue",
  upcoming: "Upcoming",
};

export interface LoanRepaymentScheduleProps {
  borrowerName: string;
  instalments: InstalmentView[];
  /** The instant this page rendered, passed to every countdown for hydration. */
  nowMs: number;
  /** The next unpaid instalment, for the headline countdown. */
  next?: InstalmentView | null;
  /** Loan reference shown in the header, e.g. the first 8 characters of the id. */
  reference?: string;
  totalRepayable?: number;
  amountPaid?: number;
}

export function LoanRepaymentSchedule({
  borrowerName,
  instalments,
  nowMs,
  next = null,
  reference,
  totalRepayable,
  amountPaid,
}: LoanRepaymentScheduleProps) {
  if (instalments.length === 0) {
    return (
      <div className="rounded-xl border border-ink-100 bg-white p-5">
        <p className="text-sm font-semibold text-ink-900">Repayment schedule</p>
        <p className="mt-1 text-xs text-ink-500">
          {borrowerName} has no instalments recorded. They are created from the approved repayment
          plan when funds are disbursed, and backfilled by the daily reminder job for loans
          disbursed before instalment tracking existed.
        </p>
      </div>
    );
  }

  const paidCount = instalments.filter((instalment) => instalment.status === "paid").length;
  const outstanding = instalments.reduce((sum, instalment) => sum + instalment.outstanding, 0);
  const overdueCount = instalments.filter((instalment) => instalment.status === "overdue").length;

  return (
    <div className="rounded-xl border border-ink-100 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-100 bg-ink-50 px-5 py-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-900">
            Repayment schedule · {borrowerName}
          </p>
          <p className="mt-0.5 text-xs text-ink-500">
            {reference ? `Loan #${reference} · ` : ""}
            {paidCount} of {instalments.length} instalments settled
            {typeof totalRepayable === "number" && typeof amountPaid === "number"
              ? ` · ${formatMoney(amountPaid)} of ${formatMoney(totalRepayable)} paid`
              : ""}
          </p>
          {overdueCount > 0 ? (
            <p className="mt-1.5">
              <Badge tone="danger">
                {overdueCount} instalment{overdueCount === 1 ? "" : "s"} overdue
              </Badge>
            </p>
          ) : null}
        </div>

        {next ? (
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
              Next instalment due
            </p>
            <p className="mt-1 text-sm font-medium text-ink-900">
              {formatDate(next.dueDate)} · {formatMoney(next.outstanding > 0 ? next.outstanding : next.amount)}
            </p>
            <p className="mt-0.5 text-xs text-ink-500">
              {next.description || `Instalment ${next.number}`}
            </p>
            <div className="mt-2">
              <LoanRepaymentCountdown
                dueDate={next.dueDate}
                nowMs={nowMs}
                variant="panel"
                paid={next.status === "paid"}
              />
            </div>
          </div>
        ) : (
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
              All instalments settled
            </p>
            <p className="mt-1 text-sm font-medium text-emerald-700">Nothing outstanding</p>
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[640px]">
          <thead>
            <tr className="border-b border-ink-100 bg-white">
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">#</th>
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Plan</th>
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Due date</th>
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Amount</th>
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Received</th>
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Status</th>
              <th className="px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-ink-400">Countdown</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {instalments.map((instalment) => (
              <tr key={instalment.id ?? `${reference ?? "loan"}-${instalment.number}`} className="hover:bg-ink-50 transition-colors">
                <td className="px-5 py-3 text-xs font-medium text-ink-500">{instalment.number}</td>
                <td className="px-5 py-3">
                  <p className="text-sm text-ink-900">
                    {instalment.description || `Instalment ${instalment.number}`}
                  </p>
                </td>
                <td className="px-5 py-3 text-sm text-ink-700 whitespace-nowrap">
                  {formatDate(instalment.dueDate)}
                </td>
                <td className="px-5 py-3 text-sm font-medium text-ink-900 whitespace-nowrap">
                  {formatMoney(instalment.amount)}
                </td>
                <td className="px-5 py-3 text-sm whitespace-nowrap">
                  <span className="font-medium text-brand-700">{formatMoney(instalment.allocated)}</span>
                  {instalment.outstanding > 0 ? (
                    <span className="ml-1 text-xs text-ink-400">
                      ({formatMoney(instalment.outstanding)} left)
                    </span>
                  ) : null}
                </td>
                <td className="px-5 py-3">
                  <Badge tone={STATUS_TONE[instalment.status]}>
                    {STATUS_LABEL[instalment.status]}
                  </Badge>
                </td>
                <td className="px-5 py-3">
                  <LoanRepaymentCountdown
                    dueDate={instalment.dueDate}
                    nowMs={nowMs}
                    paid={instalment.status === "paid"}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-ink-100 bg-ink-50">
              <td className="px-5 py-3 text-xs font-semibold uppercase tracking-wider text-ink-500" colSpan={3}>
                Outstanding across the plan
              </td>
              <td className="px-5 py-3 text-sm font-semibold text-ink-900" colSpan={4}>
                {formatMoney(outstanding)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
