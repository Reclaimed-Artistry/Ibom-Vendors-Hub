import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, FileText } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { formatDate, formatMoney } from "@/lib/utils";
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";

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
}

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
            agent_name, creditor_name, created_at
       from loan_applications
      where user_id = $1
      order by created_at desc`,
    [user.id],
  );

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
            const schedule = Array.isArray(loan.repayment_schedule)
              ? loan.repayment_schedule
              : typeof loan.repayment_schedule === "string" && loan.repayment_schedule.trim()
                ? (JSON.parse(loan.repayment_schedule) as Array<{
                    installment: number;
                    due_offset_months: number;
                    amount: number;
                    description: string;
                  }>)
                : [];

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
                      {loan.next_payment_due && !loan.loan_paid_off ? (
                        <p className="mt-2 text-xs text-ink-600">
                          Next payment due: <strong>{formatDate(loan.next_payment_due)}</strong> (
                          {formatMoney(Number(loan.approved_monthly_payment ?? loan.monthly_repayment_amount ?? 0))} · {loan.repayment_frequency})
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {loan.agent_decision_notes ? (
                    <div className="rounded-xl border border-ink-100 bg-ink-50/50 p-3 text-xs text-ink-600">
                      <span className="font-semibold text-ink-800">Officer notes: </span>
                      {loan.agent_decision_notes}
                    </div>
                  ) : null}

                  {schedule.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-ink-100">
                      <table className="w-full text-left text-xs min-w-[420px]">
                        <thead>
                          <tr className="border-b border-ink-100 bg-ink-50">
                            <th className="px-3 py-2 font-semibold text-ink-500">#</th>
                            <th className="px-3 py-2 font-semibold text-ink-500">Due</th>
                            <th className="px-3 py-2 font-semibold text-ink-500">Amount</th>
                            <th className="px-3 py-2 font-semibold text-ink-500">Description</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink-100">
                          {schedule.map((item) => (
                            <tr key={item.installment}>
                              <td className="px-3 py-2">{item.installment}</td>
                              <td className="px-3 py-2">Month {item.due_offset_months}</td>
                              <td className="px-3 py-2 font-semibold text-ink-900">{formatMoney(Number(item.amount))}</td>
                              <td className="px-3 py-2 text-ink-600">{item.description}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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
