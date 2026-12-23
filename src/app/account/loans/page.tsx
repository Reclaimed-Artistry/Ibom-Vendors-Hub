import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, FileText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/utils";
import { isoDate } from "@/lib/loan-schedule";
import {
  buildInstalmentView,
  planInstalmentView,
  type InstalmentRow,
  type InstalmentView,
} from "@/lib/loan-repayment-monitor";
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { LoanRepaymentCountdown } from "@/components/loan-repayment-countdown";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My Loans · Ibom Vendors Hub" };

interface UserLoanRow {
  id: string;
  full_name: string;
  status: string;
  assessment_status: string;
  agent_decision: string | null;
  agent_decision_notes: string | null;
  money_sent: boolean;
  loan_paid_off: boolean;
  loan_amount_figures: number;
  approved_amount: number | null;
  total_repayable: number;
  approved_total_repayable: number | null;
  approved_monthly_payment: number | null;
  monthly_repayment_amount: number | null;
  amount_paid: number;
  next_payment_due: string | null;
  repayment_frequency: string;
  duration_months: number;
  loan_type: string | null;
  repayment_plan_type: string | null;
  repayment_schedule:
    | string
    | Array<{
        installment: number;
        due_offset_months: number;
        amount: number;
        description: string;
      }>
    | null;
  agent_name: string | null;
  creditor_name: string | null;
  created_at: string;
  /** Anchors for computing instalment due dates when no ledger rows exist yet. */
  repayment_start_date: string | null;
  disbursed_at: string | null;
  money_sent_at: string | null;
}

/** Same wording and colours the officer and admin schedules use. */
const INSTALMENT_TONE: Record<InstalmentView["status"], "success" | "warning" | "danger" | "info" | "neutral"> = {
  paid: "success",
  part_paid: "warning",
  due_today: "warning",
  overdue: "danger",
  upcoming: "neutral",
};

const INSTALMENT_LABEL: Record<InstalmentView["status"], string> = {
  paid: "Paid",
  part_paid: "Part paid",
  due_today: "Due today",
  overdue: "Overdue",
  upcoming: "Upcoming",
};

export default async function AccountLoansPage() {
  const user = await requireUser(["customer", "vendor", "admin", "super_admin"]);

  const loans = await systemDb.query<UserLoanRow>(
    `select id, full_name, status, assessment_status, agent_decision,
            agent_decision_notes, money_sent, loan_paid_off,
            loan_amount_figures, approved_amount, total_repayable,
            approved_total_repayable, approved_monthly_payment,
            monthly_repayment_amount, coalesce(amount_paid, 0) as amount_paid,
            next_payment_due, repayment_frequency, duration_months,
            loan_type, repayment_plan_type, repayment_schedule,
            agent_name, creditor_name, created_at,
            repayment_start_date, disbursed_at, money_sent_at
       from loan_applications
      where user_id = $1
      order by created_at desc`,
    [user.id],
  );

  // Instalment ledger rows, restricted to the loans this user owns. The loan
  // query above is already scoped by user_id, so `any($1::uuid[])` over its ids
  // cannot reach another borrower's schedule.
  const today = isoDate(new Date());
  const nowMs = Date.now();
  const instalmentRows =
    loans.length > 0
      ? await systemDb.query<InstalmentRow>(
          `select id, loan_application_id, instalment_number, due_date, amount_due,
                  description, advance_stage, advance_reminder_at,
                  overdue_stage, overdue_reminder_at, settled_at
             from loan_instalments
            where loan_application_id = any($1::uuid[])
            order by due_date asc, instalment_number asc`,
          [loans.map((loan) => loan.id)],
        )
      : [];

  const rowsByLoan = new Map<string, InstalmentRow[]>();
  for (const row of instalmentRows) {
    const bucket = rowsByLoan.get(row.loan_application_id);
    if (bucket) bucket.push(row);
    else rowsByLoan.set(row.loan_application_id, [row]);
  }

  /**
   * Real due dates and paid positions for one loan. Ledger rows win; when a loan
   * was disbursed before the ledger existed the plan is computed in memory so
   * the borrower still sees dates rather than "Month 1".
   */
  const viewsForLoan = (loan: UserLoanRow): InstalmentView[] => {
    const rows = rowsByLoan.get(loan.id) ?? [];
    if (rows.length > 0) return buildInstalmentView(rows, Number(loan.amount_paid), today);
    return planInstalmentView(
      {
        repayment_schedule: loan.repayment_schedule,
        repayment_start_date: loan.repayment_start_date,
        disbursed_at: loan.disbursed_at,
        money_sent_at: loan.money_sent_at,
        repayment_frequency: loan.repayment_frequency,
        duration_months: loan.duration_months,
        monthly_repayment_amount: loan.monthly_repayment_amount,
        total_repayable: loan.approved_total_repayable ?? loan.total_repayable,
        amount_paid: loan.amount_paid,
      },
      today,
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Loans"
        description="Track your loan applications, approved terms, and repayment schedule."
        actions={
          <ButtonLink href="/loan" className="btn-gold">
            <FileText className="size-4" /> Take a loan
          </ButtonLink>
        }
      />

      {loans.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CreditCard className="size-5" />}
            title="No loan applications yet"
            description="Apply for a business loan with MONEY STEWARD and track approval and repayments here."
            action={
              <ButtonLink href="/loan" size="sm">
                Apply for a loan
              </ButtonLink>
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {loans.map((loan) => {
            const principal = Number(loan.approved_amount ?? loan.loan_amount_figures);
            const totalRepayable = Number(loan.approved_total_repayable ?? loan.total_repayable);
            const amountPaid = Number(loan.amount_paid ?? 0);
            const remaining = Math.max(0, totalRepayable - amountPaid);
            const progress = totalRepayable > 0 ? Math.min((amountPaid / totalRepayable) * 100, 100) : 0;
            // Ledger-backed instalments: real due dates, what has been received
            // against each one, and a live countdown. This replaces the previous
            // relative "Month 1 / Month 2" table, which never told the borrower
            // an actual calendar date to pay by — the thing a reminder email
            // asks them to act on.
            const instalments = viewsForLoan(loan);

            return (
              <Card key={loan.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-ink-50 px-5 py-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink-900">Loan #{loan.id.slice(0, 8)}</h3>
                      <Badge
                        tone={
                          loan.status === "repaid"
                            ? "success"
                            : loan.status === "disbursed"
                              ? "info"
                              : loan.status === "approved"
                                ? "warning"
                                : loan.status === "rejected"
                                  ? "danger"
                                  : "neutral"
                        }
                      >
                        {loan.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-500">
                      Applied {formatDate(loan.created_at)} · Lender: {loan.creditor_name || "MONEY STEWARD"}
                      {loan.agent_name ? ` · Officer: ${loan.agent_name}` : ""}
                    </p>
                  </div>
                  {loan.money_sent && !loan.loan_paid_off ? (
                    <Link href="/account/repay-loan" className="btn-primary btn-sm">
                      Make a repayment
                    </Link>
                  ) : null}
                </div>

                <div className="space-y-4 p-5">
                  <div className="grid gap-3 text-center sm:grid-cols-4">
                    <div className="rounded-lg bg-ink-50 p-3">
                      <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">
                        {loan.approved_amount ? "Approved amount" : "Requested amount"}
                      </p>
                      <p className="text-sm font-bold text-ink-900">{formatMoney(principal)}</p>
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
                      <p className="text-sm font-bold text-ink-900">{formatMoney(remaining)}</p>
                    </div>
                  </div>

                  {loan.money_sent ? (
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs text-ink-500">
                        <span>Repayment progress</span>
                        <span className="font-semibold text-ink-900">{Math.round(progress)}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-ink-100">
                        <div className="h-2 rounded-full bg-brand-600" style={{ width: `${progress}%` }} />
                      </div>
                      {!loan.loan_paid_off ? (
                        // The plan's next unpaid instalment is the date the
                        // borrower is actually being reminded against, so it —
                        // not the rolling `next_payment_due` — is what gets the
                        // headline countdown.
                        (() => {
                          const next = instalments
                            .filter((item) => item.status !== "paid")
                            .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)[0];
                          if (!next) {
                            return loan.next_payment_due ? (
                              <p className="mt-2 text-xs text-ink-600">
                                Next payment due: <strong>{formatDate(loan.next_payment_due)}</strong>
                              </p>
                            ) : null;
                          }
                          return (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <p className="text-xs text-ink-600">
                                Next payment due:{" "}
                                <strong>{formatDate(next.dueDate)}</strong> (
                                {formatMoney(next.outstanding > 0 ? next.outstanding : next.amount)})
                              </p>
                              <LoanRepaymentCountdown dueDate={next.dueDate} nowMs={nowMs} />
                            </div>
                          );
                        })()
                      ) : null}
                    </div>
                  ) : null}

                  {loan.agent_decision_notes ? (
                    <div className="rounded-xl border border-ink-100 bg-ink-50/50 p-3 text-xs text-ink-600">
                      <span className="font-semibold text-ink-800">Officer notes: </span>
                      {loan.agent_decision_notes}
                    </div>
                  ) : null}

                  {instalments.length > 0 ? (
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                        Your repayment schedule
                      </p>
                      <div className="overflow-x-auto rounded-xl border border-ink-100">
                        <table className="w-full text-left text-xs min-w-[560px]">
                          <thead>
                            <tr className="border-b border-ink-100 bg-ink-50">
                              <th className="px-3 py-2 font-semibold text-ink-500">#</th>
                              <th className="px-3 py-2 font-semibold text-ink-500">Plan</th>
                              <th className="px-3 py-2 font-semibold text-ink-500">Due date</th>
                              <th className="px-3 py-2 font-semibold text-ink-500">Amount</th>
                              <th className="px-3 py-2 font-semibold text-ink-500">Received</th>
                              <th className="px-3 py-2 font-semibold text-ink-500">Status</th>
                              <th className="px-3 py-2 font-semibold text-ink-500">Countdown</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-ink-100">
                            {instalments.map((item) => (
                              <tr key={item.id ?? `${loan.id}-${item.number}`}>
                                <td className="px-3 py-2">{item.number}</td>
                                <td className="px-3 py-2 text-ink-600">
                                  {item.description || `Instalment ${item.number}`}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap text-ink-900">
                                  {formatDate(item.dueDate)}
                                </td>
                                <td className="px-3 py-2 font-semibold whitespace-nowrap text-ink-900">
                                  {formatMoney(item.amount)}
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <span className="font-semibold text-brand-700">
                                    {formatMoney(item.allocated)}
                                  </span>
                                  {item.outstanding > 0 ? (
                                    <span className="ml-1 text-ink-400">
                                      ({formatMoney(item.outstanding)} left)
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-3 py-2">
                                  <Badge tone={INSTALMENT_TONE[item.status]}>
                                    {INSTALMENT_LABEL[item.status]}
                                  </Badge>
                                </td>
                                <td className="px-3 py-2">
                                  <LoanRepaymentCountdown
                                    dueDate={item.dueDate}
                                    nowMs={nowMs}
                                    paid={item.status === "paid"}
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="mt-2 text-xs text-ink-500">
                        Each instalment is due on or before its date above. We email you before it
                        falls due and again if it passes unpaid.{" "}
                        <Link href="/account/repay-loan" className="font-semibold text-brand-700 hover:underline">
                          Make a repayment
                        </Link>
                      </p>
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
