import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatDate, formatMoney, timeAgo } from "@/lib/utils";
import { loadLoanCountdowns } from "@/lib/loan-repayment-monitor";
import { runLoanRemindersNowAction } from "@/app/actions/loan-repayment";
import { Badge, Alert, Card, PageHeader, StatCard } from "@/components/ui";
import { LoanRepaymentSchedule } from "@/components/loan-repayment-schedule";
import { LoanRepaymentCountdown } from "@/components/loan-repayment-countdown";
import { SubmitButton } from "@/components/submit-button";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Clock,
  CreditCard,
  RefreshCw,
  Users,
  Wallet,
} from "lucide-react";

export const metadata: Metadata = { title: "Loan Overview · Admin" };

interface LoanStats {
  total_assigned: number;
  pending_assessment: number;
  approved: number;
  disbursed: number;
  repaid: number;
  rejected: number;
  defaulted: number;
  overdue: number;
  total_amount_lent: number;
  total_amount_repaid: number;
  outstanding_balance: number;
}

interface LoanRow {
  id: string;
  full_name: string;
  email: string | null;
  phone_1: string | null;
  loan_amount_figures: number;
  loan_type: string;
  total_repayable: number;
  amount_paid: number;
  status: string;
  assessment_status: string;
  agent_decision: string | null;
  agent_name: string | null;
  money_sent: boolean;
  loan_paid_off: boolean;
  next_payment_due: string | null;
  repayment_frequency: string;
  duration_months: number;
  created_at: string;
  agent_assigned: string | null;
}

export default async function AdminLoansOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ reminders?: string; loans?: string; advance?: string; overdue?: string; materialised?: string; settled?: string; disabled?: string }>;
}) {
  const user = await requireAdmin();
  const params = await searchParams;

  const [stats, allLoans, overdueLoans, recentActivity, countdowns, settings] =
    await Promise.all([
      systemDb.maybeOne<LoanStats>(
        `select
           count(*)::int as total_assigned,
           count(*) filter (where assessment_status = 'pending')::int as pending_assessment,
           count(*) filter (where status = 'approved')::int as approved,
           count(*) filter (where status = 'disbursed')::int as disbursed,
           count(*) filter (where status = 'repaid')::int as repaid,
           count(*) filter (where status = 'rejected')::int as rejected,
           count(*) filter (where status = 'defaulted')::int as defaulted,
           count(*) filter (where status = 'disbursed' and loan_paid_off = false and next_payment_due < now())::int as overdue,
           coalesce(sum(coalesce(approved_amount, loan_amount_figures)) filter (where status in ('disbursed','repaid','defaulted')),0)::numeric as total_amount_lent,
           coalesce(sum(amount_paid),0)::numeric as total_amount_repaid,
           coalesce(sum(greatest(coalesce(approved_total_repayable, total_repayable) - coalesce(amount_paid, 0), 0)) filter (where status in ('disbursed','defaulted') and loan_paid_off = false),0)::numeric as outstanding_balance
         from loan_applications`,
      ),
      systemDb.query<LoanRow>(
        `select l.id, l.full_name, u.email, l.phone_1,
                coalesce(l.approved_amount, l.loan_amount_figures) as loan_amount_figures,
                l.loan_type,
                coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
                l.amount_paid, l.status,
                l.assessment_status, l.agent_decision, l.agent_name,
                l.money_sent, l.loan_paid_off, l.next_payment_due,
                l.repayment_frequency, l.duration_months, l.created_at,
                l.agent_assigned
           from loan_applications l
           left join users u on u.id = l.user_id
          order by l.created_at desc`,
      ),
      systemDb.query<LoanRow>(
        `select l.id, l.full_name, u.email, l.phone_1,
                coalesce(l.approved_amount, l.loan_amount_figures) as loan_amount_figures,
                l.loan_type,
                coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
                l.amount_paid, l.status,
                l.next_payment_due, l.repayment_frequency, l.agent_name
           from loan_applications l
           left join users u on u.id = l.user_id
          where l.status = 'disbursed'
            and l.loan_paid_off = false
            and l.next_payment_due < now()
          order by l.next_payment_due asc`,
      ),
      systemDb.query<{
        id: string;
        full_name: string;
        action: string;
        detail: string | null;
        created_at: string;
      }>(
        `select l.id, l.full_name,
             case
               when l.money_sent = true and l.loan_paid_off = false then 'Funds disbursed'
               when l.agent_decision = 'approve' then 'Application approved'
               when l.agent_decision = 'reject' then 'Application rejected'
               when l.assessment_status = 'completed' then 'Assessment completed'
               else 'Application submitted'
             end as action,
             l.agent_decision_notes as detail,
             l.updated_at as created_at
           from loan_applications l
          order by l.updated_at desc
          limit 20`,
      ),
      // The instalment ledger, with paid position and countdown derived per row.
      // Materialises schedules for any loan disbursed before the ledger existed,
      // so an older loan still shows a plan instead of an empty panel.
      loadLoanCountdowns(),
      getSettings(),
    ]);

  const overdueAmount = overdueLoans.reduce(
    (sum, l) => sum + Number(l.total_repayable) - Number(l.amount_paid),
    0,
  );

  // One clock reading for the whole page, so every countdown on it agrees about
  // what time it is and the server HTML matches the client's first paint.
  const nowMs = Date.now();
  // loadLoanCountdowns() returns loans ordered by soonest instalment, so the
  // first entry with a next instalment is the portfolio's nearest due date.
  const soonest = countdowns.find((entry) => entry.next !== null) ?? null;
  const portfolioNext = soonest?.next ?? null;
  const trackedInstalments = countdowns.reduce((sum, entry) => sum + entry.instalments.length, 0);
  const overdueInstalments = countdowns.reduce((sum, entry) => sum + entry.overdueCount, 0);
  const outstandingOnPlan = countdowns.reduce((sum, entry) => sum + entry.outstandingTotal, 0);

  return (
    <div className="space-y-4 ivh-animate-in">
      <PageHeader
        title="Loan Overview"
        description={`Platform-wide loan statistics for ${user.email}.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/loan-repayments" className="btn-secondary">
              Repayment receipts
            </Link>
            <Link href="/admin/loan-assessments" className="btn-secondary">
              <ArrowRight className="ml-1 size-4" /> Review assessments
            </Link>
          </div>
        }
      />

      {/* Overview stats */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 ivh-animate-in ivh-stagger-2">
        <StatCard
          label="Total applications"
          value={stats?.total_assigned ?? 0}
          icon={<Users className="size-4" />}
        />
        <StatCard
          label="Awaiting assessment"
          value={stats?.pending_assessment ?? 0}
          hint="Not yet physically assessed"
          icon={<Clock className="size-4" />}
          tone="warning"
        />
        <StatCard
          label="Approved"
          value={stats?.approved ?? 0}
          icon={<CreditCard className="size-4" />}
          tone="success"
        />
        <StatCard
          label="Disbursed"
          value={stats?.disbursed ?? 0}
          icon={<Wallet className="size-4" />}
        />
        <StatCard
          label="Repaid"
          value={stats?.repaid ?? 0}
          icon={<RefreshCw className="size-4" />}
          tone="success"
        />
        <StatCard
          label="Overdue"
          value={stats?.overdue ?? 0}
          hint={`₦${overdueAmount.toLocaleString()} outstanding`}
          icon={<AlertCircle className="size-4" />}
          tone="danger"
        />
      </div>

      {/* Result of a manual reminder run, carried back on the query string. */}
      {params.reminders ? (
        <div className="ivh-animate-in ivh-stagger-2">
          <Alert tone={params.reminders === "failed" ? "danger" : "success"}>
            <p className="text-sm font-semibold">
              {params.reminders === "failed"
                ? "Loan reminder run failed"
                : Number(params.advance ?? 0) + Number(params.overdue ?? 0) > 0
                  ? "Loan reminders sent"
                  : "Loan reminder check complete — nothing was due to send"}
            </p>
            <p className="mt-1 text-xs text-ink-600">
              {params.reminders === "failed"
                ? "The scheduled job raised an error. Nothing was sent; check the audit log for detail."
                : `${params.loans ?? "0"} open loan(s) scanned · ${params.advance ?? "0"} advance and ${params.overdue ?? "0"} overdue reminder(s) sent · ${params.materialised ?? "0"} instalment(s) newly scheduled · ${params.settled ?? "0"} settled.`}
            </p>
            {params.disabled === "1" && params.reminders !== "failed" ? (
              <p className="mt-1 text-xs text-ink-600">
                Automated reminders are switched off in Platform settings, so the schedule was
                maintained but no messages were sent.
              </p>
            ) : null}
            <p className="mt-1 text-xs text-ink-500">
              Running this again today sends nothing further: each instalment records how many
              reminder tiers have already fired.
            </p>
          </Alert>
        </div>
      ) : null}

      {/* Repayment countdown — the next instalment due across the whole book */}
      <div className="ivh-animate-in ivh-stagger-3">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink-100 bg-gradient-to-br from-brand-50/60 via-white to-white px-5 py-4">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                <CalendarClock className="size-3.5 text-brand-600" aria-hidden="true" />
                Next loan repayment due
              </p>
              {portfolioNext && soonest ? (
                <>
                  <p className="mt-1 text-lg font-bold text-ink-900">
                    <Link
                      href={`/admin/loan-assessments/${soonest.loan.id}`}
                      className="hover:text-brand-700 hover:underline"
                    >
                      {soonest.loan.borrower_name}
                    </Link>{" "}
                    ·{" "}
                    {formatMoney(portfolioNext.outstanding > 0 ? portfolioNext.outstanding : portfolioNext.amount)}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    Instalment {portfolioNext.number} of {soonest.instalments.length} —{" "}
                    {portfolioNext.description || "scheduled payment"} · due{" "}
                    {formatDate(portfolioNext.dueDate)}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-lg font-bold text-ink-900">No open repayment plan</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    Countdowns appear once a loan is disbursed and its instalments are scheduled
                    from the approved repayment plan.
                  </p>
                </>
              )}
            </div>
            {portfolioNext ? (
              <LoanRepaymentCountdown
                dueDate={portfolioNext.dueDate}
                nowMs={nowMs}
                variant="panel"
              />
            ) : null}
          </div>

          <div className="grid gap-3 border-b border-ink-100 px-5 py-3 sm:grid-cols-3">
            <div>
              <p className="stat-label">Instalments tracked</p>
              <p className="mt-1 text-sm font-semibold text-ink-900">{trackedInstalments}</p>
            </div>
            <div>
              <p className="stat-label">Instalments overdue</p>
              <p className={`mt-1 text-sm font-semibold ${overdueInstalments > 0 ? "text-red-700" : "text-ink-900"}`}>
                {overdueInstalments}
              </p>
            </div>
            <div>
              <p className="stat-label">Outstanding on plan</p>
              <p className="mt-1 text-sm font-semibold text-ink-900">
                {formatMoney(outstandingOnPlan)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <p className="min-w-0 flex-1 text-xs text-ink-500">
              {settings.loan_reminders_enabled ? (
                <>
                  Reminders go to the borrower, the assigned officer and super admins{" "}
                  <strong className="font-semibold text-ink-700">
                    {settings.loan_advance_reminder_days.join(", ")}
                  </strong>{" "}
                  day(s) before each due date, escalating{" "}
                  <strong className="font-semibold text-ink-700">
                    {settings.loan_overdue_reminder_days.join(", ")}
                  </strong>{" "}
                  day(s) after. One message per tier, never repeated.
                </>
              ) : (
                <>
                  Automated reminders are <strong className="font-semibold text-red-700">off</strong>{" "}
                  in Platform settings. Schedules and countdowns below stay live.
                </>
              )}
            </p>
            <form action={runLoanRemindersNowAction} className="shrink-0">
              <SubmitButton className="btn-secondary btn-sm" pendingLabel="Checking…">
                Run reminder check now
              </SubmitButton>
            </form>
          </div>
        </Card>
      </div>

      {/* Financial summary */}
      <div className="grid gap-3 sm:grid-cols-3 ivh-animate-in ivh-stagger-3">
        <StatCard
          label="Total amount lent"
          value={formatMoney(Number(stats?.total_amount_lent ?? 0))}
          icon={<Wallet className="size-4" />}
        />
        <StatCard
          label="Total amount repaid"
          value={formatMoney(Number(stats?.total_amount_repaid ?? 0))}
          icon={<RefreshCw className="size-4" />}
          tone="success"
        />
        <StatCard
          label="Outstanding balance"
          value={formatMoney(Number(stats?.outstanding_balance ?? 0))}
          icon={<CreditCard className="size-4" />}
          tone="danger"
        />
      </div>

      {/* Overdue loans alert */}
      {overdueLoans.length > 0 && (
        <div className="ivh-animate-in ivh-stagger-4">
          <Badge tone="danger">
            {overdueLoans.length} overdue loan payment
          </Badge>
          <p className="text-xs text-ink-600 mt-1">
            Total outstanding: {formatMoney(overdueAmount)}
          </p>
        </div>
      )}

      {/* Per-loan instalment schedules, each row with its own countdown */}
      <div className="space-y-4 ivh-animate-in ivh-stagger-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-400">
            Repayment schedules &amp; countdowns
          </h2>
          <p className="text-xs text-ink-500">
            Ordered by the soonest instalment due. Paid position is worked out from what the
            borrower has actually paid, oldest instalment first.
          </p>
        </div>
        {countdowns.length === 0 ? (
          <Card className="card-pad">
            <p className="text-sm text-ink-500">
              No disbursed loan has an open repayment plan right now.
            </p>
          </Card>
        ) : (
          countdowns.map((entry) => (
            <LoanRepaymentSchedule
              key={entry.loan.id}
              borrowerName={entry.loan.borrower_name}
              reference={entry.loan.id.slice(0, 8)}
              instalments={entry.instalments}
              next={entry.next}
              nowMs={nowMs}
              totalRepayable={Number(entry.loan.total_repayable)}
              amountPaid={Number(entry.loan.amount_paid)}
            />
          ))
        )}
      </div>

      {/* All loans table */}
      <div className="ivh-animate-in ivh-stagger-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-400">
            All loan applications
          </h2>
        </div>
        <div className="rounded-xl border border-ink-100 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm min-w-[600px]">
              <thead>
                <tr className="bg-ink-50 border-b border-ink-100">
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Applicant
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Loan
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Repayable
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Paid
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Assessment
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Assigned agent
                  </th>
                  <th className="px-5 py-3 text-xs font-semibold text-ink-400 uppercase tracking-wider">
                    Applied
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {allLoans.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-ink-500">
                      No loan applications yet.
                    </td>
                  </tr>
                ) : (
                  allLoans.map((loan) => {
                    const isOverdue =
                      loan.next_payment_due &&
                      new Date(loan.next_payment_due) < new Date() &&
                      !loan.loan_paid_off;
                    return (
                      <tr
                        key={loan.id}
                        className="hover:bg-ink-50 transition-colors"
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/admin/loan-assessments/${loan.id}`}
                            className="font-medium text-ink-900 hover:text-brand-700 hover:underline"
                          >
                            {loan.full_name}
                          </Link>
                          <p className="text-xs text-ink-500">
                            {loan.email ?? "—"}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium text-ink-900">
                            {formatMoney(loan.loan_amount_figures)}
                          </p>
                          <p className="text-xs text-ink-500">
                            {loan.loan_type.replace("_", " ")} ·
                            {loan.duration_months} month{loan.duration_months === 1 ? "" : "s"}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium text-ink-900">
                            {formatMoney(loan.total_repayable)}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium text-brand-700">
                            {formatMoney(loan.amount_paid)}
                          </p>
                          <p className="text-xs text-ink-400">
                            {Number(loan.total_repayable) > 0
                              ? Math.round(
                                  (Number(loan.amount_paid) /
                                    Number(loan.total_repayable)) *
                                    100,
                                )
                              : 0}%
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <Badge
                            tone={
                              loan.status === "repaid"
                                ? "success"
                                : loan.status === "disbursed"
                                  ? isOverdue
                                    ? "danger"
                                    : "info"
                                  : loan.status === "approved"
                                    ? "warning"
                                    : loan.status === "rejected"
                                      ? "danger"
                                      : "neutral"
                            }
                          >
                            {loan.status.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          <Badge
                            tone={
                              loan.assessment_status === "completed"
                                ? "success"
                                : "warning"
                            }
                          >
                            {loan.assessment_status.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          <p className="text-xs text-ink-500">
                            {loan.agent_assigned ?? "—"}
                          </p>
                        </td>
                        <td className="px-5 py-3">
                          <p className="text-xs text-ink-500">
                            {timeAgo(loan.created_at)}
                          </p>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent activity */}
      <div className="ivh-animate-in ivh-stagger-6">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-400 mb-3">
          Recent activity
        </h2>
        <div className="rounded-xl border border-ink-100 bg-white shadow-sm">
          <ul className="divide-y divide-ink-100">
            {recentActivity.length === 0 ? (
              <p className="text-sm text-ink-500 p-5">No recent activity.</p>
            ) : (
              recentActivity.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-ink-900">
                      {item.action}
                    </p>
                    <p className="text-xs text-ink-500">
                      {item.full_name} · {item.detail ?? ""}
                    </p>
                  </div>
                  <p className="text-xs text-ink-400">
                    {timeAgo(item.created_at)}
                  </p>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
