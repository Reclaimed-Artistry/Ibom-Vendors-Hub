"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { getLoanAgentByEmail } from "@/lib/loan-agents";
import { logActivity } from "@/lib/audit";
import {
  LOAN_TRANSFER_WINDOW_MINUTES,
  reviewLoanTransfer,
  startLoanTransferSession,
  submitLoanTransferReceipt,
  type LoanReviewActor,
} from "@/lib/loan-transfer";

export interface LoanTransferState {
  error?: string;
  message?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;

function revalidateLoanSurfaces(loanId: string) {
  revalidatePath("/account/repay-loan");
  revalidatePath("/account/loans");
  revalidatePath("/account");
  revalidatePath("/admin/loans");
  revalidatePath("/agent/loans");
  revalidatePath("/admin/loan-repayments");
  revalidatePath("/agent/loan-repayments");
  void loanId;
}

/**
 * Open a 20-minute payment session and return the locked instalment amount.
 *
 * Pressed again inside the window it returns the same session rather than
 * starting a second one, so a refresh or an impatient double click cannot
 * restart the clock or open two sessions on one instalment.
 */
export async function startLoanTransferAction(
  _previous: LoanTransferState,
  form: FormData,
): Promise<LoanTransferState> {
  const user = await requireUser();
  try {
    const applicationId = String(form.get("applicationId") ?? "");
    if (!UUID.test(applicationId)) throw new Error("Invalid loan reference.");
    const { session, reused } = await startLoanTransferSession(user.id, applicationId);
    revalidateLoanSurfaces(session.loanId);
    return {
      message: reused
        ? session.status === "awaiting_approval"
          ? "Your receipt is already in for confirmation. Do not pay a second time."
          : "Your payment session is still open — the countdown has not restarted."
        : `Transfer the exact amount within ${LOAN_TRANSFER_WINDOW_MINUTES} minutes, then upload your receipt. Keep the receipt from your bank app: you cannot submit without it.`,
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not start the payment session." };
  }
}

/**
 * Store the borrower's receipt and alert the assigned officer and super admins.
 *
 * Refuses a session whose 20 minutes have run out — the borrower starts a new
 * one, which locks to the same instalment and amount, so money already sent can
 * still be uploaded and confirmed.
 */
export async function submitLoanReceiptAction(
  _previous: LoanTransferState,
  form: FormData,
): Promise<LoanTransferState> {
  const user = await requireUser();
  try {
    const repaymentId = String(form.get("repaymentId") ?? "");
    if (!UUID.test(repaymentId)) throw new Error("Invalid payment session.");
    const file = form.get("receipt");
    if (!(file instanceof File) || !file.size) {
      throw new Error("Choose the receipt of payment from your bank app before submitting.");
    }
    if (file.size > MAX_RECEIPT_BYTES) throw new Error("The receipt must be no larger than 2 MB.");
    const { session, changed } = await submitLoanTransferReceipt(
      user.id,
      repaymentId,
      Buffer.from(await file.arrayBuffer()),
    );
    revalidateLoanSurfaces(session.loanId);
    return {
      message: changed
        ? "Receipt submitted. Your loan officer and our administrators have been notified by panel and email, and will confirm the payment once the credit is checked."
        : "Your receipt was already submitted and is awaiting confirmation. Do not pay again.",
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The receipt could not be submitted." };
  }
}

/**
 * The actor allowed to review loan repayments.
 *
 * Being signed in as staff is not enough on its own: `reviewLoanTransfer` also
 * checks this person against the loan's own `agent_assigned`, so an officer can
 * only confirm their own loans and only a super administrator can confirm
 * anyone's. This gate exists so a customer or vendor never reaches that check at
 * all.
 */
async function requireLoanReviewer(): Promise<LoanReviewActor> {
  const user = await requireUser();
  const isLoanStaff =
    user.role === "super_admin" ||
    user.role === "admin" ||
    Boolean(getLoanAgentByEmail(user.email));
  if (!isLoanStaff) throw new Error("You do not have access to loan repayments.");
  return { id: user.id, email: user.email, role: user.role };
}

/**
 * Confirm or reject a submitted receipt.
 *
 * Confirming is what marks that particular repayment successful: the credit runs
 * through the same accounting as a verified Monify checkout, so the loan's paid
 * total, payment count, next due date, settled instalments and the borrower's
 * confirmation email are the same whichever way the money arrived.
 */
export async function reviewLoanTransferAction(
  _previous: LoanTransferState,
  form: FormData,
): Promise<LoanTransferState> {
  let actor: LoanReviewActor;
  try {
    actor = await requireLoanReviewer();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Sign in as loan staff to review payments." };
  }
  try {
    const repaymentId = String(form.get("repaymentId") ?? "");
    const decision = String(form.get("decision") ?? "");
    const note = String(form.get("note") ?? "").trim().slice(0, 500);
    if (!UUID.test(repaymentId) || !["approve", "reject"].includes(decision)) {
      throw new Error("Invalid payment review.");
    }
    // The confirmation moves a borrower's balance, so it is not allowed on the
    // strength of a screenshot: the reviewer states they checked the account.
    if (decision === "approve" && form.get("confirmedCredit") !== "on") {
      throw new Error(
        "Confirm that the exact amount arrived in the platform bank account before marking this repayment successful.",
      );
    }
    if (decision === "reject" && note.length < 5) {
      throw new Error("Explain why the receipt was rejected (at least 5 characters), so the borrower knows what to do.");
    }

    const result = await reviewLoanTransfer(
      actor,
      repaymentId,
      decision as "approve" | "reject",
      note,
    );
    await logActivity({
      actorId: actor.id,
      actorRole: actor.role,
      action: decision === "approve" ? "loan_repayment.review_confirmed" : "loan_repayment.review_rejected",
      entityType: "loan_repayment",
      entityId: repaymentId,
      description:
        decision === "approve"
          ? result.alreadyHandled
            ? "Confirmation skipped: repayment was already credited"
            : "Loan bank-transfer repayment confirmed"
          : "Loan bank-transfer receipt rejected",
    });
    revalidateLoanSurfaces(result.session.loanId);
    if (result.alreadyHandled) {
      return { message: "This repayment was already confirmed by another reviewer." };
    }
    return {
      message:
        decision === "approve"
          ? result.isPaidOff
            ? "Repayment confirmed and the loan is now fully repaid. The borrower has been notified."
            : "Repayment marked successful. The instalment is settled and the borrower has been notified."
          : "Receipt rejected. The borrower has been told why and what to do next.",
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The payment could not be reviewed." };
  }
}
