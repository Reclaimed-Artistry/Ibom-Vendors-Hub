import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getLoanAgentByEmail } from "@/lib/loan-agents";
import { LoanRepaymentReviewQueue } from "@/components/loan-repayment-review";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Repayment Confirmations · Loan Officer",
};

/**
 * Loan-officer view of the bank-transfer repayment queue.
 *
 * The layout already refuses anyone outside the LOAN_AGENTS registry, but the
 * gate is repeated here so this route cannot be reached by importing the
 * component elsewhere or by a layout change. It is then scoped a second time
 * inside `loadLoanTransferQueue`, which matches this officer's email against the
 * loan's own `agent_assigned` — so a loan officer only ever sees and confirms
 * repayments on the loans they are responsible for.
 */
export default async function AgentLoanRepaymentsPage() {
  const user = await requireUser();
  if (!getLoanAgentByEmail(user.email)) {
    redirect("/forbidden");
  }
  return (
    <LoanRepaymentReviewQueue
      actor={{ id: user.id, email: user.email, role: user.role }}
      homeHref="/agent/loans"
    />
  );
}
