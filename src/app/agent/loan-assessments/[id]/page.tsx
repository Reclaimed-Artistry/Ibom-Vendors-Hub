import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { getLoanAgentByEmail } from "@/lib/loan-agents";
import { redirect } from "next/navigation";
import { Alert, PageHeader } from "@/components/ui";
import Link from "next/link";
import { AgentLoanAssessForm } from "./assess-form";

export const metadata: Metadata = { title: "Assess Loan · Loan Officer" };

interface LoanAppRow {
  id: string;
  full_name: string;
  email: string | null;
  phone_1: string | null;
  phone_2: string | null;
  native_of: string;
  lga: string;
  state: string;
  residential_address: string;
  id_number: string;
  sex: string;
  date_of_birth: string | null;
  vehicle_reg_no: string | null;
  occupation: string;
  religion: string;
  worship_with: string;
  post_position: string;
  church_address: string;
  applicant_passport_url: string | null;
  loan_amount_figures: number;
  loan_amount_words: string;
  interest_rate_monthly: number;
  loan_type: string;
  duration_months: number;
  monthly_interest_amount: number;
  total_interest: number;
  total_repayable: number;
  repayment_frequency: string;
  date_received: string | null;
  creditor_name: string;
  agent_assigned: string | null;
  agent_name: string | null;
  status: string;
  assessment_status: string;
  assessed_by: string | null;
  assessed_by_name: string | null;
  assessed_at: string | null;
  agent_decision: string | null;
  agent_decision_notes: string | null;
  money_sent: boolean;
  loan_paid_off: boolean;
  approved_amount: number | null;
  approved_monthly_interest: number | null;
  approved_total_interest: number | null;
  approved_total_repayable: number | null;
  approved_monthly_payment: number | null;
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
  surety1_full_name: string;
  surety1_phone_1: string | null;
  surety2_full_name: string;
  surety2_phone_1: string | null;
  account_name: string | null;
  account_number: string | null;
  bank_name: string | null;
  created_at: string;
}

export default async function AgentLoanAssessmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  if (!getLoanAgentByEmail(user.email)) {
    redirect("/forbidden");
  }
  const agentEmail = user.email;
  const { id } = await params;

  const app = await systemDb.maybeOne<LoanAppRow>(
    `select l.*, u.email,
            coalesce(assessor.full_name, assessor.email, l.agent_name) as assessed_by_name
       from loan_applications l
       left join users u on u.id = l.user_id
       left join users assessor on assessor.id = l.assessed_by
      where l.id = $1`,
    [id],
  );

  if (!app) {
    return (
      <div className="container-page py-10 max-w-md mx-auto ivh-animate-in">
        <Alert tone="danger">
          <p className="font-semibold">Loan application not found.</p>
        </Alert>
        <Link
          href="/agent/loan-assessments"
          className="btn-secondary mt-4 inline-block"
        >
          Back to assessments
        </Link>
      </div>
    );
  }

  // Only the assigned agent can assess this loan.
  if (
    !app.agent_assigned ||
    app.agent_assigned.trim().toLowerCase() !== agentEmail.trim().toLowerCase()
  ) {
    redirect("/forbidden");
  }

  const parsedSchedule = Array.isArray(app.repayment_schedule)
    ? app.repayment_schedule
    : typeof app.repayment_schedule === "string" && app.repayment_schedule.trim()
      ? (JSON.parse(app.repayment_schedule) as Array<{
          installment: number;
          due_offset_months: number;
          amount: number;
          description: string;
        }>)
      : [];

  if (app.assessment_status === "completed") {
    return (
      <div className="container-page py-10 max-w-3xl mx-auto ivh-animate-in">
        <PageHeader
          title="Assessment already completed"
          description="This loan application has already been assessed."
        />
        <Alert tone="info">
          <p>
            Decision:{" "}
            <strong>{app.agent_decision}</strong>. Assessed{" "}
            {app.assessed_at
              ? new Date(app.assessed_at).toLocaleDateString()
              : "on record"} by{" "}
            {app.assessed_by_name ?? "a loan officer"}.
          </p>
          {app.agent_decision_notes && (
            <p className="mt-2 text-sm text-ink-500">
              Notes: {app.agent_decision_notes}
            </p>
          )}
          {app.agent_decision === "approve" && app.approved_amount && (
            <div className="mt-4 rounded-lg bg-brand-50/50 p-4 border border-brand-200/50">
              <p className="text-xs font-semibold text-brand-800 uppercase tracking-wider mb-2">
                Approved loan terms
              </p>
              <div className="grid gap-2 sm:grid-cols-4 text-sm">
                <div>
                  <p className="text-xs text-ink-400 uppercase tracking-wider">Approved amount</p>
                  <p className="font-medium text-ink-900">₦{Number(app.approved_amount).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-400 uppercase tracking-wider">Total repayable</p>
                  <p className="font-medium text-brand-700">₦{Number(app.approved_total_repayable ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-400 uppercase tracking-wider">Monthly payment</p>
                  <p className="font-medium text-ink-900">₦{Number(app.approved_monthly_payment ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-ink-400 uppercase tracking-wider">Repayment plan</p>
                  <p className="font-medium text-ink-900">{(app.repayment_plan_type ?? "pure_loan").replace("_", " ")}</p>
                </div>
              </div>
              {parsedSchedule.length > 0 && (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-brand-200">
                        <th className="px-2 py-1 text-xs text-brand-600 font-semibold">#</th>
                        <th className="px-2 py-1 text-xs text-brand-600 font-semibold">Due</th>
                        <th className="px-2 py-1 text-xs text-brand-600 font-semibold text-right">Amount (₦)</th>
                        <th className="px-2 py-1 text-xs text-brand-600 font-semibold">Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedSchedule.map((item) => (
                        <tr key={item.installment} className="border-b border-brand-100/50">
                          <td className="px-2 py-1 text-xs text-ink-600">{item.installment}</td>
                          <td className="px-2 py-1 text-xs text-ink-600">Month {item.due_offset_months}</td>
                          <td className="px-2 py-1 text-xs text-ink-900 font-medium text-right">₦{Number(item.amount).toLocaleString()}</td>
                          <td className="px-2 py-1 text-xs text-ink-500">{item.description}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </Alert>
        <div className="mt-6 flex gap-3">
          <Link href="/agent/loan-assessments" className="btn-secondary">
            Back to assessments
          </Link>
        </div>
      </div>
    );
  }

  return <AgentLoanAssessForm app={app} />;
}
