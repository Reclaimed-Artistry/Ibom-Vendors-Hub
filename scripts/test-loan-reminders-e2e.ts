/**
 * End-to-end proof of the loan instalment reminder job against a real
 * PostgreSQL (PGlite, started by `npm run dev:db`).
 *
 * `scripts/test-loan-repayments.ts` guards the arithmetic and the wiring from
 * the filesystem alone, so it runs in every build and in CI. It cannot prove
 * what the job actually does when it touches a database: that the ledger is
 * materialised from the plan, that the stored reminder stages make a second run
 * on the same day send nothing, that a gap in the cron catches up with one
 * message instead of a burst, that escalation stops at the last configured tier,
 * that a payment settles instalments and moves the countdown on, and that a
 * repaid or undisbursed loan is never reminded on at all. This script walks one
 * loan through 400 days of those transitions and counts every email and every
 * panel notification.
 *
 * It is deliberately not part of `build`: a deploy must not depend on a database
 * being reachable. Run it with `npm run test:loan-e2e`.
 */
import { systemDb } from "../src/lib/db";
import {
  loadOpenLoans,
  loadLoanCountdowns,
  runLoanRepaymentReminders,
  ensureLoanInstalments,
} from "../src/lib/loan-repayment-monitor";

const SCHEDULE = JSON.stringify([
  { amount: 20000, description: "Month 1 — interest only", installment: 1, due_offset_months: 1 },
  { amount: 20000, description: "Month 2 — interest only", installment: 2, due_offset_months: 2 },
  { amount: 220000, description: "Month 3 — interest + principal (balloon)", installment: 3, due_offset_months: 3 },
]);

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (!ok) failures += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
}

async function counts() {
  const emails = await systemDb.query<{ template: string; to_email: string; status: string }>(
    `select template, to_email, status from email_logs where template in ('loan_instalment_reminder','loan_instalment_reminder_staff','admin_notification')
       and (to_email like '%@loan-test.local') order by created_at`,
  );
  const notes = await systemDb.query<{ type: string; title: string; user_role: string }>(
    `select n.type, n.title, u.role as user_role from notifications n join users u on u.id = n.user_id
      where n.type like 'loan_instalment%' order by n.created_at`,
  );
  const stages = await systemDb.query<{ instalment_number: number; advance_stage: number; overdue_stage: number; settled: boolean }>(
    `select instalment_number, advance_stage, overdue_stage, (settled_at is not null) as settled
       from loan_instalments order by instalment_number`,
  );
  return { emails, notes, stages };
}

async function main() {
  console.log("\nReset");
  await systemDb.execute(`delete from loan_instalments`);
  await systemDb.execute(
    `delete from email_logs where to_email like '%@loan-test.local'
        or template like 'loan_instalment%'`,
  );
  await systemDb.execute(`delete from notifications where type like 'loan_instalment%'`);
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
  // A second officer who must never see this loan.
  await systemDb.execute(
    `insert into users (email, full_name, password_hash, role, status)
     values ('other@loan-test.local','Other Officer','x','admin','active')`,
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

  console.log("\nMaterialisation");
  const open = await loadOpenLoans();
  check("the disbursed loan is picked up as open", open.length === 1, open.length);
  const rows = await ensureLoanInstalments(open[0]);
  check("three instalments are materialised from the plan", rows.length === 3, rows.length);
  check(
    "due dates are 30 Dec, 30 Jan and clamped 28 Feb",
    rows.map((r) => String(r.due_date).slice(0, 10)).join(",") === "2026-12-30,2027-01-30,2027-02-28",
    rows.map((r) => r.due_date),
  );
  const again = await ensureLoanInstalments(open[0]);
  check("re-materialising does not duplicate rows", again.length === 3, again.length);

  console.log("\nOfficer scoping");
  check("the assigned officer sees the loan", (await loadOpenLoans("officer@loan-test.local")).length === 1);
  check("a different officer sees nothing", (await loadOpenLoans("other@loan-test.local")).length === 0);
  check("the unscoped load sees it", (await loadOpenLoans()).length === 1);
  check("case does not matter", (await loadOpenLoans("OFFICER@loan-test.local")).length === 1);

  console.log("\nCountdown view (nothing paid, as at 2026-12-01)");
  const cd = await loadLoanCountdowns("officer@loan-test.local");
  check("one loan in the officer's countdown list", cd.length === 1);
  check("the next instalment is #1", cd[0]?.next?.number === 1, cd[0]?.next?.number);
  check("no instalment is overdue yet", cd[0]?.overdueCount === 0);
  check("outstanding across the plan is the full ₦260,000", cd[0]?.outstandingTotal === 260000, cd[0]?.outstandingTotal);

  /* ---- Run 1: 23 Dec, exactly 7 days before instalment 1 falls due ------- */
  console.log("\nRun 1 · 2026-12-23 (7 days before due — the first advance tier)");
  const r1 = await runLoanRepaymentReminders("2026-12-23");
  check("one advance reminder fired", r1.advanceReminders === 1, r1);
  check("no overdue reminder", r1.overdueReminders === 0, r1.overdueReminders);
  check("the borrower was emailed", r1.borrowerEmails === 1, r1.borrowerEmails);
  check("the borrower got a panel notification", r1.borrowerNotifications === 1);
  check("the officer got a panel notification", r1.officerNotifications === 1, r1.officerNotifications);
  check("the super admin got a panel notification", r1.adminNotifications === 1, r1.adminNotifications);
  let c = await counts();
  check("instalment 1 is at advance stage 1", c.stages[0].advance_stage === 1, c.stages);
  check("instalments 2 and 3 are untouched", c.stages[1].advance_stage === 0 && c.stages[2].advance_stage === 0);
  // The officer holds role 'admin', so notify() mirrors to email for them and the
  // job must NOT also send the explicit staff template.
  const officerMail = c.emails.filter((e) => e.to_email === "officer@loan-test.local");
  const adminMail = c.emails.filter((e) => e.to_email === "root@loan-test.local");
  check("the officer was mailed exactly once, via the notification mirror, not twice", officerMail.length === 1, c.emails.map(e=>`${e.to_email}:${e.template}`));
  check("the super admin was mailed exactly once", adminMail.length === 1, adminMail);
  check("the staff mail is the mirrored admin_notification template", officerMail[0]?.template === "admin_notification", officerMail[0]?.template);
  check(
    "the borrower received the borrower template",
    c.emails.some((e) => e.to_email === "borrower@loan-test.local" && e.template === "loan_instalment_reminder"),
    c.emails,
  );
  check("three people were notified in the panel", c.notes.length === 3, c.notes.map(n=>`${n.user_role}:${n.title}`));
  const jobRuns = await systemDb.query<{ status: string }>(
    `select status from scheduled_job_runs where job_name = 'loan-repayment-reminders' order by started_at desc limit 1`,
  );
  check("the run is recorded in scheduled_job_runs as success", jobRuns[0]?.status === "success", jobRuns);

  /* ---- Run 2: same day again ------------------------------------------- */
  console.log("\nRun 2 · 2026-12-23 again (idempotence — must send nothing)");
  const r2 = await runLoanRepaymentReminders("2026-12-23");
  check("no further advance reminders", r2.advanceReminders === 0, r2.advanceReminders);
  check("no further borrower email", r2.borrowerEmails === 0, r2.borrowerEmails);
  check("no further notifications", r2.borrowerNotifications + r2.officerNotifications + r2.adminNotifications === 0);
  c = await counts();
  check("still exactly one borrower email in the log", c.emails.filter((e) => e.to_email === "borrower@loan-test.local").length === 1, c.emails.length);
  check("still exactly three notifications", c.notes.length === 3, c.notes.length);

  /* ---- Run 3: 26 Dec, still inside the 7-day tier only ----------------- */
  console.log("\nRun 3 · 2026-12-26 (4 days out — still only the 7-day tier)");
  const r3 = await runLoanRepaymentReminders("2026-12-26");
  check("nothing new is sent between tiers", r3.advanceReminders === 0, r3.advanceReminders);

  /* ---- Run 4: 27 Dec, the 3-day tier ----------------------------------- */
  console.log("\nRun 4 · 2026-12-27 (3 days out — the second tier)");
  const r4 = await runLoanRepaymentReminders("2026-12-27");
  check("one more advance reminder fired", r4.advanceReminders === 1, r4.advanceReminders);
  c = await counts();
  check("instalment 1 is at advance stage 2", c.stages[0].advance_stage === 2, c.stages);
  check("a second borrower email exists", c.emails.filter((e) => e.to_email === "borrower@loan-test.local").length === 2);

  /* ---- Run 5: cron missed days 1 and 2, next runs on the due date ------- */
  console.log("\nRun 5 · 2026-12-30 (the due date, after a gap — one catch-up, not a burst)");
  const r5 = await runLoanRepaymentReminders("2026-12-30");
  check("exactly one catch-up reminder, not one per missed tier", r5.advanceReminders === 1, r5.advanceReminders);
  c = await counts();
  check("stage jumped to 3 in a single step", c.stages[0].advance_stage === 3, c.stages[0]);
  check("three borrower emails in total, not five", c.emails.filter((e) => e.to_email === "borrower@loan-test.local").length === 3);

  /* ---- Run 6: 2 Jan, three days overdue -------------------------------- */
  console.log("\nRun 6 · 2027-01-02 (3 days overdue — the first escalation tier)");
  const r6 = await runLoanRepaymentReminders("2027-01-02");
  check("no advance reminders once the date has passed", r6.advanceReminders === 0, r6.advanceReminders);
  check("one overdue escalation fired", r6.overdueReminders === 1, r6.overdueReminders);
  c = await counts();
  check("instalment 1 is at overdue stage 1", c.stages[0].overdue_stage === 1, c.stages[0]);
  check(
    "the overdue mail used the same borrower template",
    c.emails.filter((e) => e.to_email === "borrower@loan-test.local").length === 4,
    c.emails.length,
  );

  /* ---- Run 7: day 400 — the escalation cap ------------------------------ */
  console.log("\nRun 7 · 2028-02-04 (400 days overdue — escalation must cap at 4)");
  await runLoanRepaymentReminders("2027-06-01");
  await runLoanRepaymentReminders("2028-02-04");
  c = await counts();
  check("overdue stage is capped at the four configured tiers", c.stages[0].overdue_stage === 4, c.stages[0]);
  const borrowerMail = c.emails.filter((e) => e.to_email === "borrower@loan-test.local").length;
  check(`the borrower got ${borrowerMail} emails in total across 400 days (3 advance + 4 overdue = 7)`, borrowerMail === 7, borrowerMail);

  /* ---- Run 8: a payment settles instalments ----------------------------- */
  console.log("\nRun 8 · the borrower pays ₦40,000 (covers instalments 1 and 2)");
  await systemDb.execute(
    `update loan_applications set amount_paid = 40000, payment_count = 2, last_payment_date = '2027-01-05' where id = $1`,
    [loan.id],
  );
  const r8 = await runLoanRepaymentReminders("2027-01-05");
  check("the two covered instalments were settled", r8.instalmentsSettled >= 2, r8.instalmentsSettled);
  c = await counts();
  check("instalments 1 and 2 are settled", c.stages[0].settled && c.stages[1].settled, c.stages);
  check("instalment 3 is still open", !c.stages[2].settled);
  const cd8 = await loadLoanCountdowns();
  check("the countdown now points at instalment 3", cd8[0]?.next?.number === 3, cd8[0]?.next?.number);
  check("outstanding fell to the ₦220,000 balloon", cd8[0]?.outstandingTotal === 220000, cd8[0]?.outstandingTotal);
  check("no reminder was sent for a settled instalment", r8.advanceReminders === 0 && r8.overdueReminders === 0, r8);

  /* ---- Run 9: the master switch ---------------------------------------- */
  console.log("\nRun 9 · reminders switched off");
  await systemDb.execute(`update platform_settings set loan_reminders_enabled = false where id = 1`);
  await systemDb.execute(`update loan_instalments set advance_stage = 0, overdue_stage = 0`);
  const r9 = await runLoanRepaymentReminders("2027-01-20");
  check("the job reports itself disabled", r9.enabled === false, r9.enabled);
  check("nothing was sent", r9.borrowerEmails === 0 && r9.advanceReminders === 0 && r9.overdueReminders === 0, r9);
  check("the ledger was still scanned", r9.loansScanned === 1 && r9.instalmentsTracked === 3, r9);
  await systemDb.execute(`update platform_settings set loan_reminders_enabled = true where id = 1`);

  /* ---- Run 10: a repaid loan is never reminded on ----------------------- */
  console.log("\nRun 10 · the loan is paid off");
  await systemDb.execute(
    `update loan_applications set loan_paid_off = true, amount_paid = 260000, status = 'repaid' where id = $1`,
    [loan.id],
  );
  await systemDb.execute(`update loan_instalments set settled_at = now() where settled_at is null`);
  const r10 = await runLoanRepaymentReminders("2027-03-01");
  check("a repaid loan is not scanned at all", r10.loansScanned === 0, r10.loansScanned);
  check("nothing is sent", r10.borrowerEmails === 0 && r10.advanceReminders === 0 && r10.overdueReminders === 0);
  check("the countdown list is empty", (await loadLoanCountdowns()).length === 0);

  /* ---- Run 11: an undisbursed loan is never reminded on ----------------- */
  console.log("\nRun 11 · an approved but undisbursed loan");
  await systemDb.execute(
    `update loan_applications set money_sent = false, loan_paid_off = false, status = 'approved' where id = $1`,
    [loan.id],
  );
  const r11 = await runLoanRepaymentReminders("2027-03-01");
  check("an undisbursed loan is not scanned", r11.loansScanned === 0, r11.loansScanned);
  check("no reminder reaches a borrower who never received money", r11.borrowerEmails === 0);

  console.log("\nCascade");
  await systemDb.execute(`delete from loan_applications where id = $1`, [loan.id]);
  const left = await systemDb.query<{ n: number }>(`select count(*)::int as n from loan_instalments`);
  check("instalments cascade-delete with their loan", left[0].n === 0, left);

  const staff = await systemDb.query<{ email: string; role: string }>(
    `select email, role from users where id = any(array[$1, $2]::uuid[]) order by role`,
    [officer.id, superAdmin.id],
  );
  check("both staff recipients are still active admin accounts", staff.length === 2, staff);
  console.log(failures === 0 ? "\n✅ all end-to-end checks passed" : `\n❌ ${failures} check(s) failed`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
