import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { LoanRepaymentReviewQueue } from "@/components/loan-repayment-review";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Loan Repayment Confirmations · Admin · Ibom Vendors Hub",
};

/**
 * Super-administrator view of the bank-transfer repayment queue.
 *
 * The route is gated by `requireAdmin`, but reaching it is not the same as being
 * able to confirm: the queue and the confirmation itself are both scoped to the
 * loan's own `agent_assigned`, so an administrator who is not the assigned
 * officer sees only loans they are responsible for and cannot confirm anyone
 * else's. A super administrator sees all of them.
 */
export default async function AdminLoanRepaymentsPage() {
  const user = await requireAdmin();
  return (
    <LoanRepaymentReviewQueue
      actor={{ id: user.id, email: user.email, role: user.role }}
      homeHref="/admin/loans"
    />
  );
}
