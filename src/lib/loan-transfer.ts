import { systemDb, withSystem, type Db, type Role } from "@/lib/db";
import { getSettings, url } from "@/lib/settings";
import { notify } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";
import { logActivity } from "@/lib/audit";
import { alertLoanStaff } from "@/lib/loan-staff-alerts";
import { creditLoanRepayment } from "@/lib/loan-repayment-credit";
import { buildInstalmentView, planInstalmentView } from "@/lib/loan-repayment-monitor";
import { isoDate } from "@/lib/loan-schedule";
import { receiptMime } from "@/lib/manual-payments";
import { formatDate, formatMoney } from "@/lib/utils";
import type { InstalmentRow } from "@/lib/loan-repayment-monitor";

/**
 * Loan repayment by bank transfer.
 *
 * The borrower opens a 20-minute payment session, is shown the platform's
 * account and the exact figure one instalment owes, transfers the money, uploads
 * the receipt, and the assigned loan officer or a super administrator confirms
 * the credit arrived before the repayment is marked successful.
 *
 * Three decisions shape this module, and each one is a guard against losing or
 * inventing money:
 *
 *   - The amount is **locked** to the next outstanding instalment. A borrower
 *     cannot type a figure, so a confirmed credit always maps to one row of the
 *     repayment plan rather than to an arbitrary sum nobody can reconcile.
 *   - The window is **strict**. Once 20 minutes are up the session is expired and
 *     cannot accept a receipt; the borrower starts again, which creates a fresh
 *     reference and window. An expired session that could still be paid into
 *     would leave staff confirming money against a reference the bank app never
 *     showed.
 *   - A receipt is **never** treated as payment. It moves the row to
 *     `awaiting_approval`; only a human confirming the credit becomes `paid`.
 *     The same rule the vendor bank-transfer flow enforces.
 */

/** Minutes a borrower has to transfer and upload, matching the vendor flow. */
export const LOAN_TRANSFER_WINDOW_MINUTES = 20;

/** Half a kobo: the tolerance below which two money values are the same. */
const CENT = 0.005;

export type LoanTransferStatus =
  | "awaiting_transfer"
  | "awaiting_approval"
  | "paid"
  | "rejected"
  | "expired";

export interface LoanTransferSession {
  id: string;
  loanId: string;
  borrowerName: string;
  status: LoanTransferStatus;
  /** The locked instalment figure the borrower must transfer. */
  amount: number;
  instalmentNumber: number | null;
  instalmentDescription: string | null;
  dueDate: string | null;
  /** Narration the borrower types into their bank app. */
  reference: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  expiresAt: string;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  /** True once the window has run out, whether or not the row was updated. */
  windowClosed: boolean;
  hasReceipt: boolean;
}

/** A row as the database holds it, before it is shaped for a caller. */
interface TransferRow {
  id: string;
  loan_application_id: string;
  borrower_name: string;
  status: LoanTransferStatus;
  amount_due: number;
  instalment_number: number | null;
  instalment_description: string | null;
  due_date: string | null;
  payment_reference: string | null;
  bank_name: string | null;
  account_name: string | null;
  account_number: string | null;
  expires_at: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  review_note: string | null;
  has_receipt: boolean;
  agent_assigned?: string | null;
  borrower_email?: string | null;
  borrower_user_id?: string | null;
}

/**
 * The select list and the joins, kept apart on purpose: a caller that needs one
 * more column has to splice it *into* the list, and appending to a finished
 * statement would silently drop it after the FROM clause and produce broken SQL.
 */
const TRANSFER_SELECT = `
  select r.id, r.loan_application_id, l.full_name as borrower_name, r.status::text as status,
         r.amount_due, r.instalment_number,
         coalesce(li.description, '') as instalment_description,
         r.due_date::text as due_date, r.payment_reference,
         r.bank_name, r.account_name, r.account_number,
         r.expires_at::text as expires_at, r.submitted_at::text as submitted_at,
         r.reviewed_at::text as reviewed_at, r.reviewed_by::text as reviewed_by, r.review_note,
         (r.receipt_data is not null) as has_receipt,
         l.agent_assigned, u.email as borrower_email, u.id as borrower_user_id`;

const TRANSFER_FROM = `
    from loan_repayments r
    join loan_applications l on l.id = r.loan_application_id
    left join users u on u.id = l.user_id
    left join loan_instalments li
           on li.loan_application_id = r.loan_application_id
          and li.instalment_number = r.instalment_number`;

const TRANSFER_COLUMNS = `${TRANSFER_SELECT}${TRANSFER_FROM}`;

function toSession(row: TransferRow): LoanTransferSession {
  const expiresAt = row.expires_at ?? "";
  const expiresMs = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  return {
    id: row.id,
    loanId: row.loan_application_id,
    borrowerName: row.borrower_name,
    status: row.status,
    amount: Number(row.amount_due),
    instalmentNumber: row.instalment_number,
    instalmentDescription: row.instalment_description || null,
    dueDate: row.due_date ? String(row.due_date).slice(0, 10) : null,
    reference: row.payment_reference ?? "",
    bankName: row.bank_name ?? "",
    accountName: row.account_name ?? "",
    accountNumber: row.account_number ?? "",
    expiresAt,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
    reviewedBy: row.reviewed_by,
    reviewNote: row.review_note,
    // Derived on read as well as stored: a session that ran out a second ago has
    // to behave as closed even before anything writes the new status.
    windowClosed: Number.isFinite(expiresMs) ? expiresMs <= Date.now() : true,
    hasReceipt: row.has_receipt === true,
  };
}

/** The platform account a borrower transfers to, as configured in settings. */
export async function loanRepaymentAccount() {
  const settings = await getSettings();
  return {
    bankName: settings.loan_repayment_bank_name,
    accountName: settings.loan_repayment_account_name,
    accountNumber: settings.loan_repayment_account_number,
  };
}

interface PlanLoanRow {
  amount_paid: number;
  total_repayable: number;
  repayment_schedule: unknown;
  repayment_start_date: string | null;
  disbursed_at: string | null;
  money_sent_at: string | null;
  repayment_frequency: string | null;
  duration_months: number | null;
  monthly_repayment_amount: number | null;
}

/**
 * The instalment a new payment session is locked to, and the figure it owes.
 *
 * Ledger rows win because they carry `settled_at`, which a write-off sets on an
 * instalment the paid figure alone would not cover. A loan disbursed before the
 * ledger existed falls back to the plan computed in memory, so the amount is
 * still one instalment's and never the flat monthly figure — which on an
 * interest-then-balloon plan is an order of magnitude smaller than the
 * instalment actually falling due.
 */
async function nextInstalmentOwed(
  db: Db,
  loan: PlanLoanRow & { id: string },
): Promise<{ number: number; dueDate: string; amount: number; description: string } | null> {
  const today = isoDate(new Date());
  const rows = await db.query<InstalmentRow>(
    `select id, loan_application_id, instalment_number, due_date, amount_due, description,
            advance_stage, advance_reminder_at, overdue_stage, overdue_reminder_at, settled_at
       from loan_instalments
      where loan_application_id = $1
      order by due_date asc, instalment_number asc`,
    [loan.id],
  );
  const views =
    rows.length > 0
      ? buildInstalmentView(rows, Number(loan.amount_paid), today)
      : planInstalmentView(
          {
            repayment_schedule: loan.repayment_schedule,
            repayment_start_date: loan.repayment_start_date,
            disbursed_at: loan.disbursed_at,
            money_sent_at: loan.money_sent_at,
            repayment_frequency: loan.repayment_frequency,
            duration_months: loan.duration_months,
            monthly_repayment_amount: loan.monthly_repayment_amount,
            total_repayable: loan.total_repayable,
            amount_paid: loan.amount_paid,
          },
          today,
        );
  const next = views
    .filter((view) => view.status !== "paid")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)[0];
  if (!next) return null;
  return {
    number: next.number,
    dueDate: next.dueDate,
    amount: next.outstanding > CENT ? next.outstanding : next.amount,
    description: next.description,
  };
}

export interface StartSessionResult {
  session: LoanTransferSession;
  /** True when an existing session was returned instead of a new one being opened. */
  reused: boolean;
}

/**
 * Open — or return the already-open — 20-minute payment session for a loan.
 *
 * Refreshing the page inside the window must not restart the clock or create a
 * second session, so an unexpired session is reused and a receipt already in for
 * review blocks a new one outright. Windows that have run out are marked expired
 * on the way through, which is what lets a borrower start again afterwards.
 */
export async function startLoanTransferSession(
  userId: string,
  applicationId: string,
): Promise<StartSessionResult> {
  const account = await loanRepaymentAccount();

  return withSystem(async (db) => {
    const loan = await db.maybeOne<
      PlanLoanRow & {
        id: string;
        user_id: string;
        full_name: string;
        money_sent: boolean;
        loan_paid_off: boolean;
        status: string;
      }
    >(
      `select l.id, l.user_id, l.full_name, l.money_sent, l.loan_paid_off, l.status,
              coalesce(l.amount_paid, 0) as amount_paid,
              coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
              l.repayment_schedule, l.repayment_start_date, l.disbursed_at, l.money_sent_at,
              l.repayment_frequency, l.duration_months,
              coalesce(l.approved_monthly_payment, l.monthly_repayment_amount) as monthly_repayment_amount
         from loan_applications l
        where l.id = $1 and l.user_id = $2
        for update of l`,
      [applicationId, userId],
    );
    if (!loan) throw new Error("Loan not found, or it is not yours.");
    if (!loan.money_sent) throw new Error("This loan has not been disbursed yet.");
    if (loan.loan_paid_off || loan.status === "repaid") {
      throw new Error("This loan has already been fully repaid.");
    }

    // Close windows that ran out. Marked here rather than only by the daily job
    // so the state a borrower sees is never behind the clock they are watching.
    await db.execute(
      `update loan_repayments
          set status = 'expired', updated_at = now()
        where loan_application_id = $1 and method = 'bank_transfer'
          and status = 'awaiting_transfer' and expires_at < now()`,
      [loan.id],
    );

    const existing = await db.maybeOne<TransferRow>(
      `${TRANSFER_COLUMNS}
      where r.loan_application_id = $1 and r.method = 'bank_transfer'
        and r.status in ('awaiting_transfer', 'awaiting_approval')
      order by r.created_at desc
      limit 1`,
      [loan.id],
    );
    if (existing && existing.status === "awaiting_approval") {
      return { session: toSession(existing), reused: true };
    }
    if (existing && existing.status === "awaiting_transfer") {
      const session = toSession(existing);
      if (!session.windowClosed) return { session, reused: true };
    }

    const instalment = await nextInstalmentOwed(db, loan);
    if (!instalment) {
      throw new Error("No instalment is outstanding on this loan right now.");
    }
    const remaining = Math.max(0, Number(loan.total_repayable) - Number(loan.amount_paid));
    if (instalment.amount > remaining + CENT) {
      throw new Error("This instalment has already been paid. Refresh the page for your next due date.");
    }

    const reference = `LR-${loan.id.slice(0, 8)}-${Date.now()}`;
    try {
      await db.execute(
        `insert into loan_repayments
           (loan_application_id, amount_due, expected_amount, due_date, status, method,
            instalment_number, bank_name, account_name, account_number, payment_reference, expires_at)
         values
           ($1, $2, $2, $3, 'awaiting_transfer', 'bank_transfer',
            $4, $5, $6, $7, $8, now() + make_interval(mins => $9))`,
        [
          loan.id,
          instalment.amount,
          instalment.dueDate,
          instalment.number,
          account.bankName,
          account.accountName,
          account.accountNumber,
          reference,
          LOAN_TRANSFER_WINDOW_MINUTES,
        ],
      );
      const row = await db.one<TransferRow>(
        `${TRANSFER_COLUMNS} where r.payment_reference = $1`,
        [reference],
      );
      return { session: toSession(row), reused: false };
    } catch (error) {
      // The one-open-session unique index is what stops a double click — or two
      // tabs — opening two windows on one instalment, which a borrower could
      // then pay and confirm twice. Losing that race is not an error: hand back
      // the session that won.
      if (isUniqueViolation(error)) {
        const won = await db.maybeOne<TransferRow>(
          `${TRANSFER_COLUMNS}
          where r.loan_application_id = $1 and r.method = 'bank_transfer'
            and r.status in ('awaiting_transfer', 'awaiting_approval')
          order by r.created_at desc limit 1`,
          [loan.id],
        );
        if (won) return { session: toSession(won), reused: true };
      }
      throw error;
    }
  });
}

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === "23505" || String(error ?? "").includes("loan_repayments_one_open_session");
}

/** The session a borrower's payment screen should show, if there is one. */
export async function loadBorrowerTransferSession(
  userId: string,
  applicationId: string,
): Promise<LoanTransferSession | null> {
  const row = await systemDb.maybeOne<TransferRow>(
    `${TRANSFER_COLUMNS}
    where r.loan_application_id = $1 and r.method = 'bank_transfer' and l.user_id = $2
      and r.status in ('awaiting_transfer', 'awaiting_approval', 'rejected')
    order by r.created_at desc
    limit 1`,
    [applicationId, userId],
  );
  if (!row) return null;
  const session = toSession(row);
  // An expired window that was never marked is still closed; expire it now so
  // the borrower is offered a fresh session rather than a dead countdown.
  if (session.status === "awaiting_transfer" && session.windowClosed) {
    await systemDb.execute(
      `update loan_repayments set status = 'expired', updated_at = now()
        where id = $1 and status = 'awaiting_transfer' and expires_at < now()`,
      [session.id],
    );
    return { ...session, status: "expired" };
  }
  return session;
}

export interface SubmitReceiptResult {
  session: LoanTransferSession;
  /** False when the receipt was already in, so nothing was re-sent. */
  changed: boolean;
}

/**
 * Store the borrower's receipt and ask the loan staff to confirm the credit.
 *
 * Refuses a session whose window has closed: the borrower starts a new one
 * instead, which is safe because the new session locks to the same instalment
 * and the same amount, so money already sent is uploaded against a reference
 * staff can still confirm.
 */
export async function submitLoanTransferReceipt(
  userId: string,
  repaymentId: string,
  bytes: Buffer,
): Promise<SubmitReceiptResult> {
  const mime = receiptMime(bytes);

  /**
   * Refusals are returned as values, not thrown from inside the transaction.
   *
   * A throw here would roll the transaction back — including the write that marks
   * a run-out window expired, which is the one thing that has to survive the
   * refusal so the borrower is offered a fresh session next time rather than a
   * dead countdown they can keep hitting.
   */
  type Outcome =
    | { kind: "stored"; row: TransferRow }
    | { kind: "unchanged"; row: TransferRow }
    | { kind: "not_found" }
    | { kind: "window_closed" }
    | { kind: "closed_state" };

  const result = await withSystem<Outcome>(async (db) => {
    const row = await db.maybeOne<TransferRow>(
      `${TRANSFER_COLUMNS}
      where r.id = $1 and r.method = 'bank_transfer' and l.user_id = $2
      for update of r`,
      [repaymentId, userId],
    );
    if (!row) return { kind: "not_found" };

    if (row.status === "awaiting_approval" || row.status === "paid") {
      return { kind: "unchanged", row };
    }
    if (row.status === "expired") return { kind: "window_closed" };
    const session = toSession(row);
    if (session.windowClosed) {
      await db.execute(
        `update loan_repayments set status = 'expired', updated_at = now() where id = $1`,
        [row.id],
      );
      return { kind: "window_closed" };
    }
    if (row.status !== "awaiting_transfer" && row.status !== "rejected") {
      return { kind: "closed_state" };
    }

    // Guarded on the status as well as the id: two submits racing must not both
    // reach the alert below, or staff would be asked to confirm one payment twice.
    const claimed = await db.maybeOne<{ id: string }>(
      `update loan_repayments
          set receipt_data = $2, receipt_type = $3, submitted_at = now(),
              status = 'awaiting_approval', review_note = null, updated_at = now()
        where id = $1 and status in ('awaiting_transfer', 'rejected')
        returning id`,
      [row.id, bytes.toString("base64"), mime],
    );
    if (!claimed) return { kind: "unchanged", row };
    await logActivity(
      {
        actorId: userId,
        actorRole: "customer",
        action: "loan_repayment.receipt_submitted",
        entityType: "loan_repayment",
        entityId: row.id,
        description: `Repayment receipt submitted for ${row.payment_reference ?? row.id} (${formatMoney(Number(row.amount_due), "NGN")})`,
      },
      db,
    );
    // Re-read rather than patch the row in memory: the caller renders what this
    // returns, and a session that still said 'awaiting_transfer' would show the
    // borrower a live countdown for a receipt that is already in for review.
    const updated = await db.one<TransferRow>(`${TRANSFER_COLUMNS} where r.id = $1`, [row.id]);
    return { kind: "stored", row: updated };
  });

  if (result.kind === "not_found") {
    throw new Error("Payment session not found, or it is not yours.");
  }
  if (result.kind === "window_closed") {
    throw new Error(
      "This payment window has closed. Start a new payment session — it will show the same instalment and amount, so upload your receipt there. Do not transfer a second time.",
    );
  }
  if (result.kind === "closed_state") {
    throw new Error("This payment can no longer be submitted.");
  }

  if (result.kind === "stored") {
    const session = toSession(result.row);
    const dueLabel = session.dueDate ? formatDate(session.dueDate) : "the scheduled due date";
    await alertLoanStaff({
      loan: {
        borrower_name: session.borrowerName,
        agent_assigned: result.row.agent_assigned ?? null,
      },
      type: "loan_repayment_review",
      title: "Loan repayment receipt submitted",
      // This text is the whole message for staff whose role is admin, because
      // notify() mirrors it to them as the generic admin email — so it carries
      // every figure a reviewer needs before opening the queue.
      body: `${session.borrowerName} uploaded a bank-transfer receipt of ${formatMoney(
        session.amount,
        "NGN",
      )} for instalment ${session.instalmentNumber ?? "—"} due ${dueLabel} (reference ${session.reference}). Confirm the credit in ${session.bankName} account ${session.accountNumber} before marking the repayment successful. A receipt alone is not proof of credit.`,
      heading: "A borrower uploaded a loan repayment receipt",
      rows: [
        ["Borrower", session.borrowerName],
        ["Instalment", `${session.instalmentNumber ?? "—"}${session.instalmentDescription ? ` — ${session.instalmentDescription}` : ""}`],
        ["Amount submitted", formatMoney(session.amount, "NGN")],
        ["Instalment due date", dueLabel],
        ["Transfer reference", session.reference],
        ["Paid into", `${session.bankName} · ${session.accountNumber} · ${session.accountName}`],
      ],
      emailTemplate: "loan_repayment_receipt_review",
      officerPath: "/agent/loan-repayments",
      adminPath: "/admin/loan-repayments",
      dedupeKey: `loan-transfer:${session.id}:submitted`,
    });
  }

  return { session: toSession(result.row), changed: result.kind === "stored" };
}

export interface LoanReviewActor {
  id: string;
  email: string;
  /** Typed as the platform's role union so the audit log accepts it unchanged. */
  role: Role;
}

/**
 * Whether this actor may confirm or reject a loan's repayment.
 *
 * A super administrator may act on any loan. Anyone else may act only on a loan
 * they are the assigned officer for — matched on the loan's own
 * `agent_assigned`, case-insensitively, which is the same scoping the officer
 * dashboard uses. Holding an admin role is deliberately not enough: confirming a
 * repayment moves a borrower's balance, so it belongs to the people responsible
 * for that loan.
 */
export function canReviewLoanTransfer(
  actor: LoanReviewActor,
  loan: { agent_assigned?: string | null },
): boolean {
  if (actor.role === "super_admin") return true;
  const assigned = (loan.agent_assigned ?? "").trim().toLowerCase();
  return assigned.length > 0 && assigned === (actor.email ?? "").trim().toLowerCase();
}

export interface ReviewTransferResult {
  session: LoanTransferSession;
  changed: boolean;
  alreadyHandled: boolean;
  isPaidOff: boolean;
}

/**
 * Confirm or reject a submitted receipt.
 *
 * Confirming is what marks that particular repayment successful: the credit is
 * applied through the same accounting the Monify checkout uses, so the loan's
 * paid total, payment count, next due date, settled instalments and the
 * borrower's email are identical whichever way the money arrived.
 *
 * The credit is refused when the amount no longer fits inside what the loan
 * still owes, which is what stops one instalment being paid twice through two
 * different channels.
 */
export async function reviewLoanTransfer(
  actor: LoanReviewActor,
  repaymentId: string,
  decision: "approve" | "reject",
  note: string,
): Promise<ReviewTransferResult> {
  const row = await systemDb.maybeOne<TransferRow & { total_repayable: number; amount_paid: number }>(
    `${TRANSFER_SELECT},
            coalesce(l.approved_total_repayable, l.total_repayable) as total_repayable,
            coalesce(l.amount_paid, 0) as amount_paid
      ${TRANSFER_FROM}
      where r.id = $1 and r.method = 'bank_transfer'`,
    [repaymentId],
  );
  if (!row) throw new Error("Payment not found.");
  if (!canReviewLoanTransfer(actor, row)) {
    throw new Error("Only the loan officer assigned to this loan, or a super administrator, can confirm it.");
  }
  if (row.status === "paid") {
    return { session: toSession(row), changed: false, alreadyHandled: true, isPaidOff: false };
  }
  if (row.status !== "awaiting_approval") {
    throw new Error("This payment is not awaiting confirmation.");
  }

  if (decision === "reject") {
    const rejected = await systemDb.maybeOne<{ id: string }>(
      `update loan_repayments
          set status = 'rejected', reviewed_at = now(), reviewed_by = $2, review_note = $3, updated_at = now()
        where id = $1 and status = 'awaiting_approval'
        returning id`,
      [row.id, actor.id, note],
    );
    if (!rejected) {
      return { session: toSession(row), changed: false, alreadyHandled: true, isPaidOff: false };
    }
    await logActivity({
      actorId: actor.id,
      actorRole: actor.role,
      action: "loan_repayment.rejected",
      entityType: "loan_repayment",
      entityId: row.id,
      description: `Bank-transfer receipt rejected for ${row.payment_reference ?? row.id}`,
      meta: { note },
    });
    await tellBorrowerReviewed(row, "reject", note);
    const session = await systemDb.maybeOne<TransferRow>(`${TRANSFER_COLUMNS} where r.id = $1`, [row.id]);
    return {
      session: toSession(session ?? row),
      changed: true,
      alreadyHandled: false,
      isPaidOff: false,
    };
  }

  const remaining = Math.max(0, Number(row.total_repayable) - Number(row.amount_paid));
  if (Number(row.amount_due) > remaining + CENT) {
    throw new Error(
      `This loan only owes ${formatMoney(remaining, "NGN")}, so a ${formatMoney(
        Number(row.amount_due),
        "NGN",
      )} credit would overpay it. It has most likely already been recorded another way — reject this receipt instead.`,
    );
  }

  const credit = await creditLoanRepayment({
    repaymentId: row.id,
    dedupeReference: row.payment_reference ?? row.id,
  });
  if (!credit.credited) {
    return {
      session: toSession(row),
      changed: false,
      alreadyHandled: true,
      isPaidOff: credit.isPaidOff,
    };
  }

  await systemDb.execute(
    `update loan_repayments
        set reviewed_at = now(), reviewed_by = $2, review_note = $3, updated_at = now()
      where id = $1`,
    [row.id, actor.id, note || null],
  );
  await logActivity({
    actorId: actor.id,
    actorRole: actor.role,
    action: "loan_repayment.confirmed",
    entityType: "loan_repayment",
    entityId: row.id,
    description: `Bank-transfer repayment of ${formatMoney(credit.paidAmount, "NGN")} confirmed for ${row.payment_reference ?? row.id}`,
    meta: { note, instalment: row.instalment_number, paidOff: credit.isPaidOff },
  });

  // The borrower's email is sent by the credit itself, so this is the panel copy.
  if (row.borrower_user_id) {
    await notify({
      userId: row.borrower_user_id,
      type: "loan_repayment_confirmed",
      title: credit.isPaidOff ? "Your loan has been fully repaid" : "Loan payment confirmed",
      body: credit.isPaidOff
        ? `Your payment of ${formatMoney(credit.paidAmount, "NGN")} completed your loan. Thank you.`
        : `Your payment of ${formatMoney(credit.paidAmount, "NGN")} has been confirmed. Remaining balance ${formatMoney(credit.remainingBalance, "NGN")}.`,
      actionUrl: "/account/loans",
      dedupeKey: `loan-transfer:${row.id}:confirmed:borrower`,
    });
  }

  const session = await systemDb.maybeOne<TransferRow>(`${TRANSFER_COLUMNS} where r.id = $1`, [row.id]);
  return {
    session: toSession(session ?? row),
    changed: true,
    alreadyHandled: false,
    isPaidOff: credit.isPaidOff,
  };
}

/** Tell the borrower their receipt was turned down, and what to do next. */
async function tellBorrowerReviewed(
  row: TransferRow,
  decision: "reject",
  note: string,
): Promise<void> {
  if (!row.borrower_user_id && !row.borrower_email) return;
  const title = "Loan repayment receipt needs attention";
  const body = `Your repayment receipt of ${formatMoney(Number(row.amount_due), "NGN")} was not confirmed. ${note}`;
  if (row.borrower_user_id) {
    await notify({
      userId: row.borrower_user_id,
      type: "loan_repayment_rejected",
      title,
      body,
      actionUrl: "/account/repay-loan",
      dedupeKey: `loan-transfer:${row.id}:rejected:borrower`,
    });
  }
  if (row.borrower_email) {
    await sendEmail({
      to: row.borrower_email,
      template: "loan_repayment_receipt_rejected",
      dedupeKey: `loan-transfer:${row.id}:rejected:borrower-email`,
      data: {
        name: row.borrower_name,
        subject: title,
        message: body,
        note,
        amountPaid: formatMoney(Number(row.amount_due), "NGN"),
        link: url("/account/repay-loan"),
      },
    }).catch((error) => console.error("loan rejection email failed", error));
  }
  void decision;
}

/**
 * Receipts waiting for review, scoped to what this actor is allowed to confirm.
 *
 * A super administrator sees every loan; anyone else sees only the loans they
 * are the assigned officer for, so the queue can never widen an officer's view
 * of the loan book.
 */
export async function loadLoanTransferQueue(
  actor: LoanReviewActor,
  options: { awaitingOnly?: boolean } = {},
): Promise<LoanTransferSession[]> {
  const rows = await systemDb.query<TransferRow>(
    `${TRANSFER_COLUMNS}
    where r.method = 'bank_transfer'
      and r.submitted_at is not null
      and ($1::boolean or lower(coalesce(l.agent_assigned, '')) = lower($2))
      ${options.awaitingOnly ? "and r.status = 'awaiting_approval'" : ""}
    order by (r.status = 'awaiting_approval') desc, r.submitted_at desc
    limit 100`,
    [actor.role === "super_admin", actor.email],
  );
  return rows.map(toSession);
}

/** How many receipts are waiting, for the badge on the loan dashboards. */
export async function countAwaitingLoanTransfers(actor: LoanReviewActor): Promise<number> {
  const row = await systemDb.maybeOne<{ count: number }>(
    `select count(*)::int as count
       from loan_repayments r
       join loan_applications l on l.id = r.loan_application_id
      where r.method = 'bank_transfer' and r.status = 'awaiting_approval'
        and ($1::boolean or lower(coalesce(l.agent_assigned, '')) = lower($2))`,
    [actor.role === "super_admin", actor.email],
  );
  return row?.count ?? 0;
}
