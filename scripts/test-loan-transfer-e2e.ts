/**
 * End-to-end proof of the loan bank-transfer repayment flow against a real
 * PostgreSQL (PGlite, started by `npm run dev:db`).
 *
 * `scripts/test-loan-repayments.ts` guards the wiring from the filesystem alone.
 * It cannot prove what the flow does when it touches a database: that a payment
 * session locks to one instalment and one amount, that refreshing the page does
 * not restart the 20-minute clock, that two sessions cannot open on the same
 * instalment, that a receipt submitted after the window is refused, that
 * submitting notifies the assigned officer and the super administrators, that
 * only the assigned officer or a super administrator may confirm, and that
 * confirming credits exactly one instalment and never twice.
 *
 * Deliberately not part of `build` — a deploy must not depend on a database
 * being reachable. Run it with `npm run test:loan-transfer-e2e`.
 */
import { systemDb } from "../src/lib/db";
import { ensureLoanInstalments, loadOpenLoans } from "../src/lib/loan-repayment-monitor";
import {
  LOAN_TRANSFER_WINDOW_MINUTES,
  canReviewLoanTransfer,
  countAwaitingLoanTransfers,
  loadBorrowerTransferSession,
  loadLoanTransferQueue,
  reviewLoanTransfer,
  startLoanTransferSession,
  submitLoanTransferReceipt,
} from "../src/lib/loan-transfer";

const SCHEDULE = JSON.stringify([
  { amount: 20000, description: "Month 1 — interest only", installment: 1, due_offset_months: 1 },
  { amount: 20000, description: "Month 2 — interest only", installment: 2, due_offset_months: 2 },
  { amount: 220000, description: "Month 3 — interest + principal (balloon)", installment: 3, due_offset_months: 3 },
]);

/** A real PNG header, so `receiptMime` accepts it on magic bytes not extension. */
const PNG = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  Buffer.from("IHDR fake receipt body"),
]);

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (!ok) failures += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
}

/** Assert that an action throws, and say which message it threw with. */
async function throws(name: string, fn: () => Promise<unknown>, contains?: string) {
  try {
    await fn();
    check(name, false, "did not throw");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    check(name, contains ? message.includes(contains) : true, message);
  }
}

async function notifications(type: string) {
  return systemDb.query<{ to_email: string; role: string; title: string; body: string | null }>(
    `select u.email as to_email, u.role as role, n.title as title, n.body as body
       from notifications n join users u on u.id = n.user_id
      where n.type = $1 order by n.created_at`,
    [type],
  );
}

async function emails(templates: string[]) {
  return systemDb.query<{ to_email: string; template: string }>(
    `select to_email, template from email_logs
      where template = any($1::text[]) and to_email like '%@loan-test.local'
      order by created_at`,
    [templates],
  );
}

async function main() {
  console.log("\nReset");
  await systemDb.execute(`delete from loan_repayments`);
  await systemDb.execute(`delete from loan_instalments`);
  await systemDb.execute(`delete from notifications where type like 'loan_%'`);
  await systemDb.execute(`delete from email_logs where to_email like '%@loan-test.local'`);
  await systemDb.execute(`delete from loan_applications`);
  await systemDb.execute(`delete from users where email like '%@loan-test.local'`);

  console.log("\nSeed (mirrors production: borrower, officer with role 'admin', one super_admin)");
  const borrower = await systemDb.one<{ id: string }>(
    `insert into users (email, full_name, password_hash, role, status)
     values ('borrower@loan-test.local','Ekemini Wilson','x','customer','active') returning id`,
  );
  const officer = await systemDb.one<{ id: string }>(
    `insert into users (email, full_name, password_hash, role, status)
     values ('officer@loan-test.local','Festus Udott','x','admin','active') returning id`,
  );
  const superAdmin = await systemDb.one<{ id: string }>(
    `insert into users (email, full_name, password_hash, role, status)
     values ('root@loan-test.local','Platform Admin','x','super_admin','active') returning id`,
  );
  // An admin who is NOT this loan's officer: must see and confirm nothing.
  const bystander = await systemDb.one<{ id: string }>(
    `insert into users (email, full_name, password_hash, role, status)
     values ('other@loan-test.local','Other Officer','x','admin','active') returning id`,
  );

  const loan = await systemDb.one<{ id: string }>(
    `insert into loan_applications (
       user_id, user_role, full_name, native_of, lga, state, residential_address, phone_1,
       id_number, sex, date_of_birth, occupation, religion, worship_with, post_position, church_address,
       surety1_title, surety1_full_name, surety1_family, surety1_native_of, surety1_lga, surety1_state,
       surety1_address, surety1_phone_1, surety1_id_number, surety1_sex, surety1_date_of_birth,
       surety1_occupation, surety1_religion, surety1_worship_with, surety1_post_position, surety1_church_address,
       surety2_title, surety2_full_name, surety2_family, surety2_native_of, surety2_lga, surety2_state,
       surety2_address, surety2_phone_1, surety2_id_number, surety2_sex, surety2_date_of_birth,
       surety2_occupation, surety2_religion, surety2_worship_with, surety2_post_position, surety2_church_address,
       loan_amount_figures, loan_amount_words, interest_rate_monthly, repayment_frequency, loan_type,
       duration_months, approved_amount, approved_total_repayable, approved_monthly_payment,
       monthly_repayment_amount, repayment_plan_type, repayment_schedule, status, assessment_status,
       agent_decision, money_sent, money_sent_at, disbursed_at, repayment_start_date,
       next_payment_due, amount_paid, loan_paid_off, agent_assigned, agent_name)
     values (
       $1,'customer','Ekemini Wilson','Ikot','Uyo','Akwa Ibom','1 Test St','09000000000',
       'ID1','male','1990-01-01','Trader','Christian','Church','Member','Church St',
       'Mr','S One','Fam','Ikot','Uyo','Akwa Ibom',
       '2 St','09000000001','ID2','male','1988-01-01',
       'Trader','Christian','Church','Member','Church St',
       'Mr','S Two','Fam','Ikot','Uyo','Akwa Ibom',
       '3 St','09000000002','ID3','female','1992-01-01',
       'Trader','Christian','Church','Member','Church St',
       200000,'Two hundred thousand',10,'monthly','financial_lease',
       3,200000,260000,20000,20000,'financial_lease',$2::jsonb,'disbursed','completed',
       'approve',true,'2026-11-30 15:17:13+00','2026-11-30 15:17:13+00','2026-11-30',
       '2026-12-30',0,false,'officer@loan-test.local','Festus Udott')
     returning id`,
    [borrower.id, SCHEDULE],
  );
  await ensureLoanInstalments((await loadOpenLoans())[0]);

  /* ---- 1. Opening a payment session ------------------------------------ */
  console.log("\n1 · Opening a payment session");
  const first = await startLoanTransferSession(borrower.id, loan.id);
  check("a new session was created", first.reused === false, first.reused);
  check("it is awaiting the transfer", first.session.status === "awaiting_transfer", first.session.status);
  check(
    "the amount is locked to instalment 1's ₦20,000, not the flat monthly figure",
    first.session.amount === 20000,
    first.session.amount,
  );
  check("it names instalment 1", first.session.instalmentNumber === 1, first.session.instalmentNumber);
  check("the instalment due date is 30 Dec 2026", first.session.dueDate === "2026-12-30", first.session.dueDate);
  check(
    "the account number shown is 6766420602",
    first.session.accountNumber === "6766420602",
    first.session.accountNumber,
  );
  check(
    "the account name shown is QUINTESSENCE ICT HUB",
    first.session.accountName === "QUINTESSENCE ICT HUB",
    first.session.accountName,
  );
  check(
    "the bank shown is Moniepoint MFB",
    first.session.bankName === "Moniepoint MFB",
    first.session.bankName,
  );
  const minutesLeft = (Date.parse(first.session.expiresAt) - Date.now()) / 60000;
  check(
    `the window is ${LOAN_TRANSFER_WINDOW_MINUTES} minutes long`,
    minutesLeft > LOAN_TRANSFER_WINDOW_MINUTES - 1 && minutesLeft <= LOAN_TRANSFER_WINDOW_MINUTES,
    minutesLeft,
  );
  check("the window is open", first.session.windowClosed === false);
  check("the narration reference is present", /^LR-[0-9a-f]{8}-\d+$/.test(first.session.reference), first.session.reference);
  check("no receipt is stored yet", first.session.hasReceipt === false);
  const stored = await systemDb.one<{ method: string; expected: number }>(
    `select method, expected_amount as expected from loan_repayments where id = $1`,
    [first.session.id],
  );
  check("the row is recorded as a bank transfer", stored.method === "bank_transfer", stored.method);
  check("expected_amount matches the locked amount", Number(stored.expected) === 20000, stored.expected);

  /* ---- 2. Refreshing must not restart the clock ------------------------- */
  console.log("\n2 · Refreshing inside the window");
  const refreshed = await startLoanTransferSession(borrower.id, loan.id);
  check("the same session came back", refreshed.session.id === first.session.id, refreshed.session.id);
  check("it reports reuse, not creation", refreshed.reused === true, refreshed.reused);
  check(
    "the countdown did not restart",
    refreshed.session.expiresAt === first.session.expiresAt,
    `${refreshed.session.expiresAt} vs ${first.session.expiresAt}`,
  );
  const rows = await systemDb.query<{ id: string }>(
    `select id from loan_repayments where loan_application_id = $1`,
    [loan.id],
  );
  check("only one repayment row exists", rows.length === 1, rows.length);

  /* ---- 3. Only one open session per loan -------------------------------- */
  console.log("\n3 · The one-open-session guard");
  await throws(
    "the database refuses a second open bank-transfer session on the same loan",
    () =>
      systemDb.execute(
        `insert into loan_repayments (loan_application_id, amount_due, due_date, status, method, payment_reference, expires_at)
         values ($1, 20000, '2026-12-30', 'awaiting_transfer', 'bank_transfer', 'LR-dup', now() + interval '20 minutes')`,
        [loan.id],
      ),
    "loan_repayments_one_open_session",
  );
  const afterDup = await systemDb.query<{ id: string }>(
    `select id from loan_repayments where loan_application_id = $1`,
    [loan.id],
  );
  check("the refused insert left one row behind", afterDup.length === 1, afterDup.length);

  /* ---- 4. Ownership ---------------------------------------------------- */
  console.log("\n4 · Ownership");
  check(
    "the borrower sees their own session",
    (await loadBorrowerTransferSession(borrower.id, loan.id))?.id === first.session.id,
  );
  check(
    "another user sees nothing on that loan",
    (await loadBorrowerTransferSession(officer.id, loan.id)) === null,
  );
  await throws(
    "another user cannot open a session on someone else's loan",
    () => startLoanTransferSession(officer.id, loan.id),
    "not yours",
  );

  /* ---- 5. Receipt validation ------------------------------------------- */
  console.log("\n5 · Receipt validation");
  await throws(
    "a file that is not a PNG, JPEG or PDF is refused",
    () => submitLoanTransferReceipt(borrower.id, first.session.id, Buffer.from("not an image")),
    "PNG, JPEG or PDF",
  );
  await throws(
    "a receipt over 2 MB is refused",
    () => submitLoanTransferReceipt(borrower.id, first.session.id, Buffer.alloc(2 * 1024 * 1024 + 1, 7)),
    "2 MB",
  );
  await throws(
    "a receipt cannot be attached to someone else's session",
    () => submitLoanTransferReceipt(officer.id, first.session.id, PNG),
    "not yours",
  );
  const stillOpen = await systemDb.one<{ status: string; submitted: string | null }>(
    `select status::text as status, submitted_at::text as submitted from loan_repayments where id = $1`,
    [first.session.id],
  );
  check("refused uploads left the session untouched", stillOpen.status === "awaiting_transfer", stillOpen);
  check("no receipt was stored by a refused upload", stillOpen.submitted === null, stillOpen.submitted);

  /* ---- 6. Submitting notifies the officer and the super admin ----------- */
  console.log("\n6 · Submitting a receipt");
  const submitted = await submitLoanTransferReceipt(borrower.id, first.session.id, PNG);
  check("the submission changed the session", submitted.changed === true, submitted.changed);
  check("the session is now awaiting approval", submitted.session.status === "awaiting_approval", submitted.session.status);
  check("the submission time is recorded", Boolean(submitted.session.submittedAt));
  const reviewNotes = await notifications("loan_repayment_review");
  check(
    "exactly two staff were notified in the panel",
    reviewNotes.length === 2,
    reviewNotes.map((n) => `${n.role}:${n.to_email}`),
  );
  check(
    "the assigned officer was notified",
    reviewNotes.some((n) => n.to_email === "officer@loan-test.local"),
    reviewNotes,
  );
  check(
    "the super admin was notified",
    reviewNotes.some((n) => n.to_email === "root@loan-test.local"),
    reviewNotes,
  );
  check(
    "an admin who is not this loan's officer was not notified",
    !reviewNotes.some((n) => n.to_email === "other@loan-test.local"),
    reviewNotes,
  );
  const reviewMail = await emails(["loan_repayment_receipt_review", "admin_notification"]);
  check(
    "both staff were emailed",
    reviewMail.length === 2,
    reviewMail.map((e) => `${e.to_email}:${e.template}`),
  );
  check(
    "the officer's mail is the notify() mirror, so they are not emailed twice",
    reviewMail.every((e) => e.template === "admin_notification"),
    reviewMail.map((e) => e.template),
  );
  const body = reviewNotes[0]?.body ?? "";
  check("the alert body names the borrower", body.includes("Ekemini Wilson"), body);
  check("the alert body states the real amount", body.includes("20,000"), body);
  // formatDate() renders en-GB, so "30 Dec 2026" is the real due date, deterministically.
  check("the alert body states the real due date", body.includes("30 Dec 2026"), body);
  check("the alert body names the reference", body.includes(first.session.reference), body);
  check("the alert body names the account", body.includes("6766420602"), body);
  check("the alert body warns that a receipt is not proof", body.includes("not proof of credit"), body);
  check(
    "the notification links the officer to their queue",
    reviewNotes.some((n) => n.role === "admin" && n.title.includes("Loan repayment receipt submitted")),
    reviewNotes.map((n) => n.title),
  );

  /* ---- 7. Submitting twice notifies nobody twice ------------------------ */
  console.log("\n7 · Submitting the same receipt again");
  const twice = await submitLoanTransferReceipt(borrower.id, first.session.id, PNG);
  check("the second submit reports no change", twice.changed === false, twice.changed);
  check("it is still awaiting approval", twice.session.status === "awaiting_approval");
  check("still exactly two staff notifications", (await notifications("loan_repayment_review")).length === 2);
  check(
    "still exactly two staff emails",
    (await emails(["loan_repayment_receipt_review", "admin_notification"])).length === 2,
  );
  check(
    "a session already in for review blocks a new one, and says so",
    (await startLoanTransferSession(borrower.id, loan.id)).reused === true,
  );
  check(
    "no second repayment row was created",
    (await systemDb.query<{ id: string }>(`select id from loan_repayments where loan_application_id = $1`, [loan.id]))
      .length === 1,
  );

  /* ---- 8. Review authority --------------------------------------------- */
  console.log("\n8 · Who may confirm");
  const loanRow = { agent_assigned: "officer@loan-test.local" };
  check("the assigned officer may review", canReviewLoanTransfer({ id: officer.id, email: "officer@loan-test.local", role: "admin" }, loanRow));
  check("case does not matter", canReviewLoanTransfer({ id: officer.id, email: "OFFICER@loan-test.local", role: "admin" }, loanRow));
  check("a super admin may review any loan", canReviewLoanTransfer({ id: superAdmin.id, email: "root@loan-test.local", role: "super_admin" }, loanRow));
  check(
    "an admin who is not the assigned officer may NOT review",
    canReviewLoanTransfer({ id: bystander.id, email: "other@loan-test.local", role: "admin" }, loanRow) === false,
  );
  check(
    "a customer may never review",
    canReviewLoanTransfer({ id: borrower.id, email: "borrower@loan-test.local", role: "customer" }, loanRow) === false,
  );
  check(
    "a loan with no officer assigned cannot be reviewed by an ordinary admin",
    canReviewLoanTransfer({ id: bystander.id, email: "other@loan-test.local", role: "admin" }, { agent_assigned: null }) === false,
  );
  await throws(
    "an unassigned admin is refused at the database boundary too",
    () => reviewLoanTransfer({ id: bystander.id, email: "other@loan-test.local", role: "admin" }, first.session.id, "approve", ""),
    "Only the loan officer assigned to this loan",
  );
  const unconfirmed = await systemDb.one<{ status: string; paid: number }>(
    `select r.status::text as status, coalesce(l.amount_paid,0) as paid
       from loan_repayments r join loan_applications l on l.id = r.loan_application_id where r.id = $1`,
    [first.session.id],
  );
  check("the refused confirmation credited nothing", Number(unconfirmed.paid) === 0, unconfirmed);
  check("the receipt is still awaiting approval", unconfirmed.status === "awaiting_approval", unconfirmed.status);

  /* ---- 9. The queue is scoped the same way ------------------------------ */
  console.log("\n9 · The review queue");
  const officerQueue = await loadLoanTransferQueue({ id: officer.id, email: "officer@loan-test.local", role: "admin" });
  check("the assigned officer sees the receipt", officerQueue.length === 1, officerQueue.length);
  check("the queue carries the locked amount", officerQueue[0]?.amount === 20000, officerQueue[0]?.amount);
  check("the queue reports a receipt is stored", officerQueue[0]?.hasReceipt === true);
  const bystanderQueue = await loadLoanTransferQueue({ id: bystander.id, email: "other@loan-test.local", role: "admin" });
  check("an unassigned admin's queue is empty", bystanderQueue.length === 0, bystanderQueue.length);
  const adminQueue = await loadLoanTransferQueue({ id: superAdmin.id, email: "root@loan-test.local", role: "super_admin" });
  check("a super admin sees every loan's receipts", adminQueue.length === 1, adminQueue.length);
  check(
    "the officer's waiting count is 1",
    (await countAwaitingLoanTransfers({ id: officer.id, email: "officer@loan-test.local", role: "admin" })) === 1,
  );
  check(
    "an unassigned admin's waiting count is 0",
    (await countAwaitingLoanTransfers({ id: bystander.id, email: "other@loan-test.local", role: "admin" })) === 0,
  );

  /* ---- 10. Confirming credits exactly one instalment -------------------- */
  console.log("\n10 · Confirming the repayment");
  const approved = await reviewLoanTransfer(
    { id: officer.id, email: "officer@loan-test.local", role: "admin" },
    first.session.id,
    "approve",
    "Credit seen in the Moniepoint statement.",
  );
  check("the review changed the record", approved.changed === true, approved.changed);
  check("the repayment is now paid", approved.session.status === "paid", approved.session.status);
  check("the loan is not paid off after one instalment", approved.isPaidOff === false, approved.isPaidOff);
  const afterCredit = await systemDb.one<{
    paid: number;
    count: number;
    next: string;
    paid_off: boolean;
    status: string;
    paid_at: string | null;
    reviewed_by: string | null;
  }>(
    `select l.amount_paid as paid, l.payment_count as count, l.next_payment_due::text as next,
            l.loan_paid_off as paid_off, l.status::text as status, r.paid_at::text as paid_at,
            r.reviewed_by::text as reviewed_by
       from loan_repayments r join loan_applications l on l.id = r.loan_application_id
      where r.id = $1`,
    [first.session.id],
  );
  check("the loan's paid total moved by exactly ₦20,000", Number(afterCredit.paid) === 20000, afterCredit.paid);
  check("the payment count is 1", Number(afterCredit.count) === 1, afterCredit.count);
  check("the next due date moved to 30 Jan 2027", String(afterCredit.next).slice(0, 10) === "2027-01-30", afterCredit.next);
  check("the loan is still open", afterCredit.paid_off === false && afterCredit.status === "disbursed", afterCredit);
  check("paid_at is stamped", Boolean(afterCredit.paid_at), afterCredit.paid_at);
  check("the reviewer is recorded", afterCredit.reviewed_by === officer.id, afterCredit.reviewed_by);
  const ledger = await systemDb.query<{ n: number; settled: boolean }>(
    `select instalment_number as n, (settled_at is not null) as settled from loan_instalments order by instalment_number`,
  );
  check("instalment 1 is settled", ledger[0]?.settled === true, ledger);
  check("instalments 2 and 3 are not", ledger[1]?.settled === false && ledger[2]?.settled === false, ledger);
  const borrowerNotes = await notifications("loan_repayment_confirmed");
  check("the borrower got a panel notification", borrowerNotes.length === 1, borrowerNotes);
  check(
    "it states the real amount confirmed",
    (borrowerNotes[0]?.body ?? "").includes("20,000"),
    borrowerNotes[0]?.body,
  );
  check(
    "it states the real remaining balance",
    (borrowerNotes[0]?.body ?? "").includes("240,000"),
    borrowerNotes[0]?.body,
  );
  const borrowerMail = await emails(["loan_payment_recorded", "loan_paid_off"]);
  check("the borrower was emailed", borrowerMail.length === 1, borrowerMail);
  check("the borrower's email is the payment-recorded template", borrowerMail[0]?.template === "loan_payment_recorded", borrowerMail);
  check(
    "the confirmation was not reported as a payoff",
    !(await notifications("loan_paid_off")).length &&
      borrowerMail.every((m) => m.template !== "loan_paid_off"),
  );

  /* ---- 11. Confirming twice credits nothing ---------------------------- */
  console.log("\n11 · Confirming the same repayment twice");
  const again = await reviewLoanTransfer(
    { id: superAdmin.id, email: "root@loan-test.local", role: "super_admin" },
    first.session.id,
    "approve",
    "",
  );
  check("it reports already handled", again.alreadyHandled === true, again.alreadyHandled);
  check("nothing changed", again.changed === false, again.changed);
  const stillTwenty = await systemDb.one<{ paid: number; count: number }>(
    `select amount_paid as paid, payment_count as count from loan_applications where id = $1`,
    [loan.id],
  );
  check("the paid total did not move again", Number(stillTwenty.paid) === 20000, stillTwenty.paid);
  check("the payment count did not move again", Number(stillTwenty.count) === 1, stillTwenty.count);
  check("the borrower was not emailed twice", (await emails(["loan_payment_recorded", "loan_paid_off"])).length === 1);

  /* ---- 12. A fresh session locks to the NEXT instalment ---------------- */
  console.log("\n12 · The next payment session");
  const second = await startLoanTransferSession(borrower.id, loan.id);
  check("a new session opened", second.reused === false, second.reused);
  check("it locks to instalment 2", second.session.instalmentNumber === 2, second.session.instalmentNumber);
  check("at ₦20,000", second.session.amount === 20000, second.session.amount);
  check("due 30 Jan 2027", second.session.dueDate === "2027-01-30", second.session.dueDate);
  check("with a fresh reference", second.session.reference !== first.session.reference, second.session.reference);
  check("and a fresh 20-minute window", (Date.parse(second.session.expiresAt) - Date.now()) / 60000 > 19);

  /* ---- 13. An expired window refuses a receipt ------------------------- */
  console.log("\n13 · A window that ran out");
  await systemDb.execute(
    `update loan_repayments set expires_at = now() - interval '1 minute' where id = $1`,
    [second.session.id],
  );
  const expiredView = await loadBorrowerTransferSession(borrower.id, loan.id);
  check("the borrower's view reports it expired", expiredView?.status === "expired", expiredView?.status);
  check("the window is closed", expiredView?.windowClosed === true);
  // Two distinct refusals, both of which have to hold. The row is already marked
  // 'expired' here, because loadBorrowerTransferSession expired it on the way
  // through — that is the branch a borrower hits after reloading the page.
  await throws(
    "a receipt cannot be uploaded into a session already marked expired",
    () => submitLoanTransferReceipt(borrower.id, second.session.id, PNG),
    "payment window has closed",
  );

  // The other branch: a window that has run out but nothing has marked yet,
  // which is what a borrower hits by uploading straight from a tab they left
  // open. Testing only the first would leave this one unguarded.
  const unmarked = await startLoanTransferSession(borrower.id, loan.id);
  await systemDb.execute(
    `update loan_repayments set expires_at = now() - interval '1 minute' where id = $1`,
    [unmarked.session.id],
  );
  await throws(
    "a receipt cannot be uploaded into a window that ran out but was never marked",
    () => submitLoanTransferReceipt(borrower.id, unmarked.session.id, PNG),
    "payment window has closed",
  );
  const unmarkedRow = await systemDb.one<{ status: string; submitted: string | null }>(
    `select status::text as status, submitted_at::text as submitted from loan_repayments where id = $1`,
    [unmarked.session.id],
  );
  check("that refusal also marked the session expired", unmarkedRow.status === "expired", unmarkedRow);
  check("and stored no receipt", unmarkedRow.submitted === null, unmarkedRow.submitted);
  const expiredRow = await systemDb.one<{ status: string }>(
    `select status::text as status from loan_repayments where id = $1`,
    [second.session.id],
  );
  check("the expired session is marked expired", expiredRow.status === "expired", expiredRow.status);
  const restarted = await startLoanTransferSession(borrower.id, loan.id);
  check("a new session can be started afterwards", restarted.reused === false, restarted.reused);
  check(
    "and it locks to the same instalment and amount, so money already sent still matches",
    restarted.session.instalmentNumber === 2 && restarted.session.amount === 20000,
    restarted.session,
  );
  check("with a new window", restarted.session.windowClosed === false);
  const twoRows = await systemDb.query<{ status: string }>(
    `select status::text as status from loan_repayments where loan_application_id = $1 order by created_at`,
    [loan.id],
  );
  check(
    "expired rows are kept for the record, not deleted",
    twoRows.length === 4 && twoRows[1].status === "expired" && twoRows[2].status === "expired",
    twoRows,
  );

  /* ---- 14. Rejecting tells the borrower why ---------------------------- */
  console.log("\n14 · Rejecting a receipt");
  await submitLoanTransferReceipt(borrower.id, restarted.session.id, PNG);
  const rejected = await reviewLoanTransfer(
    { id: officer.id, email: "officer@loan-test.local", role: "admin" },
    restarted.session.id,
    "reject",
    "The amount in the screenshot does not match any credit in the account.",
  );
  check("the rejection changed the record", rejected.changed === true, rejected.changed);
  check("the repayment is rejected", rejected.session.status === "rejected", rejected.session.status);
  check("the reason is stored", (rejected.session.reviewNote ?? "").includes("does not match"), rejected.session.reviewNote);
  const loanAfterReject = await systemDb.one<{ paid: number; count: number }>(
    `select amount_paid as paid, payment_count as count from loan_applications where id = $1`,
    [loan.id],
  );
  check("a rejection credited nothing", Number(loanAfterReject.paid) === 20000, loanAfterReject.paid);
  check("and added no payment", Number(loanAfterReject.count) === 1, loanAfterReject.count);
  const rejectionNotes = await notifications("loan_repayment_rejected");
  check("the borrower was told in the panel", rejectionNotes.length === 1, rejectionNotes);
  check("the reason reached the borrower", (rejectionNotes[0]?.body ?? "").includes("does not match"), rejectionNotes);
  check("the borrower was emailed", (await emails(["loan_repayment_receipt_rejected"])).length === 1);
  const reopened = await startLoanTransferSession(borrower.id, loan.id);
  check("a rejected receipt does not block a new session", reopened.reused === false, reopened.reused);
  check("still locked to instalment 2 at ₦20,000", reopened.session.instalmentNumber === 2 && reopened.session.amount === 20000);

  /* ---- 15. Overpayment is refused -------------------------------------- */
  console.log("\n15 · A credit that would overpay the loan");
  await submitLoanTransferReceipt(borrower.id, reopened.session.id, PNG);
  await systemDb.execute(
    `update loan_applications set amount_paid = 250000 where id = $1`,
    [loan.id],
  );
  await throws(
    "confirming ₦20,000 against a ₦10,000 balance is refused",
    () =>
      reviewLoanTransfer(
        { id: officer.id, email: "officer@loan-test.local", role: "admin" },
        reopened.session.id,
        "approve",
        "",
      ),
    "would overpay it",
  );
  const untouched = await systemDb.one<{ status: string; paid: number }>(
    `select r.status::text as status, l.amount_paid as paid
       from loan_repayments r join loan_applications l on l.id = r.loan_application_id where r.id = $1`,
    [reopened.session.id],
  );
  check("the record is still awaiting approval for a human to resolve", untouched.status === "awaiting_approval", untouched.status);
  check("nothing was credited", Number(untouched.paid) === 250000, untouched.paid);
  await systemDb.execute(
    `update loan_applications set amount_paid = 20000 where id = $1`,
    [loan.id],
  );

  /* ---- 16. Paying the balloon settles the whole loan -------------------- */
  console.log("\n16 · Paying off the loan");
  await reviewLoanTransfer(
    { id: officer.id, email: "officer@loan-test.local", role: "admin" },
    reopened.session.id,
    "approve",
    "",
  );
  const third = await startLoanTransferSession(borrower.id, loan.id);
  check("the third session locks to the balloon instalment", third.session.instalmentNumber === 3, third.session.instalmentNumber);
  check(
    "at ₦220,000 — not the flat ₦20,000 monthly figure",
    third.session.amount === 220000,
    third.session.amount,
  );
  await submitLoanTransferReceipt(borrower.id, third.session.id, PNG);
  const payoff = await reviewLoanTransfer(
    { id: superAdmin.id, email: "root@loan-test.local", role: "super_admin" },
    third.session.id,
    "approve",
    "",
  );
  check("the payoff is reported", payoff.isPaidOff === true, payoff.isPaidOff);
  const final = await systemDb.one<{ paid: number; paid_off: boolean; status: string; next: string | null }>(
    `select amount_paid as paid, loan_paid_off as paid_off, status::text as status, next_payment_due::text as next
       from loan_applications where id = $1`,
    [loan.id],
  );
  check("the full ₦260,000 is recorded as paid", Number(final.paid) === 260000, final.paid);
  check("the loan is marked paid off", final.paid_off === true, final);
  check("the loan status is repaid", final.status === "repaid", final.status);
  check("no further instalment is due", final.next === null, final.next);
  const finalLedger = await systemDb.query<{ settled: boolean }>(
    `select (settled_at is not null) as settled from loan_instalments order by instalment_number`,
  );
  check("all three instalments are settled", finalLedger.every((r) => r.settled === true), finalLedger);
  check("the borrower was emailed the payoff", (await emails(["loan_paid_off"])).length === 1);
  await throws(
    "a repaid loan cannot open a payment session",
    () => startLoanTransferSession(borrower.id, loan.id),
    "fully repaid",
  );
  check(
    "a repaid loan leaves the review queue with nothing waiting",
    (await countAwaitingLoanTransfers({ id: superAdmin.id, email: "root@loan-test.local", role: "super_admin" })) === 0,
  );
  const history = await loadLoanTransferQueue({ id: officer.id, email: "officer@loan-test.local", role: "admin" });
  check(
    "the officer's queue keeps the whole submitted history: confirmed, rejected, confirmed, confirmed",
    history.length === 4,
    history.map((h) => h.status),
  );

  console.log("\nCascade");
  await systemDb.execute(`delete from loan_applications where id = $1`, [loan.id]);
  const left = await systemDb.query<{ n: number }>(`select count(*)::int as n from loan_repayments`);
  check("repayment sessions cascade-delete with their loan", left[0].n === 0, left);

  console.log(failures === 0 ? "\n✅ all bank-transfer end-to-end checks passed" : `\n❌ ${failures} check(s) failed`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
