/**
 * Loan repayment monitoring guard.
 *
 * Loan repayment used to be tracked only in aggregate — `amount_paid`,
 * `payment_count` and one rolling `next_payment_due` — so the platform could
 * say how much had come in but not which instalment a borrower had missed. The
 * repayment plan itself existed only as JSONB on the application and was
 * rendered, never acted on. `loan_repayments.reminder_sent` had sat unused since
 * migration 0037.
 *
 * This guard protects the instalment ledger, the countdowns built on it, and the
 * reminder job. Three classes of regression matter and none of them is visible
 * to the type system:
 *
 *   1. **Date and staging arithmetic.** Due dates are counted from the repayment
 *      start date in whole calendar days, and month arithmetic must clamp rather
 *      than overflow. JavaScript's `setMonth` turns 30 November + 3 months into
 *      2 March; Postgres and this code say 28 February. If the two ever disagree
 *      the ledger and the reminder job disagree about when a payment falls due,
 *      and a borrower is emailed about an instalment that is not yet late.
 *   2. **Reminders must be sent once per tier.** A borrower who receives the
 *      same demand email every morning for a month will report the platform as
 *      spam, and for a lender that is a reputational and regulatory problem, not
 *      an annoyance. The stage counters are what prevent it, and they also make
 *      a missed cron run self-correcting rather than bursty.
 *   3. **Reach and privacy.** Reminders go to the borrower, the assigned officer
 *      and super admins — and an officer's dashboard must only ever show their
 *      own borrowers. `notify()` already mirrors to email for admin-role
 *      recipients, so an officer who is also an admin must not be mailed twice.
 *
 * Deliberately filesystem-only (no database, no network, no server) so it can
 * gate `npm run build`, `vercel-build` and CI alike. The date, allocation and
 * staging maths is therefore asserted against the real functions in
 * src/lib/loan-schedule.ts, which is import-free for exactly that reason; the
 * wiring is asserted against verbatim strings from the live call sites.
 *
 * `scripts/test-loans-e2e.ts` covers the same feature end to end against a
 * running server and PGlite. This script is the one that runs on every build.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_ADVANCE_REMINDER_DAYS,
  DEFAULT_OVERDUE_REMINDER_DAYS,
  addDays,
  addMonths,
  advanceReminderStage,
  advanceTierDays,
  allocatePayments,
  countdownLabel,
  countdownParts,
  daysBetween,
  instalmentStatus,
  isInstalmentPaid,
  isoDate,
  nextOutstanding,
  normaliseReminderDays,
  overdueReminderStage,
  overdueTierDays,
  parseRepaymentSchedule,
  planInstalments,
} from "../src/lib/loan-schedule";

const read = (path: string) => readFileSync(path, "utf8");

let assertions = 0;
function check(condition: boolean, message: string) {
  assertions += 1;
  assert.ok(condition, message);
}
function has(haystack: string, needle: string, message: string) {
  assertions += 1;
  assert.ok(haystack.includes(needle), `${message}\n  expected to find: ${JSON.stringify(needle)}`);
}
function hasNot(haystack: string, needle: string, message: string) {
  assertions += 1;
  assert.ok(!haystack.includes(needle), `${message}\n  must not contain: ${JSON.stringify(needle)}`);
}

/**
 * The one loan live in production: a ₦200,000 financial lease over 3 months,
 * ₦260,000 repayable, disbursed 30 November 2026 with repayment starting the
 * same day. Used verbatim so the assertions describe the real book rather than
 * a convenient fiction.
 */
const PRODUCTION_SCHEDULE = [
  { amount: 20000, description: "Month 1 \u2014 interest only", installment: 1, due_offset_months: 1 },
  { amount: 20000, description: "Month 2 \u2014 interest only", installment: 2, due_offset_months: 2 },
  { amount: 220000, description: "Month 3 \u2014 interest + principal (balloon)", installment: 3, due_offset_months: 3 },
];
const ANCHOR = "2026-11-30";

async function main() {
  /* ------------------------------------------------------------------------ */
  /* 1. Due dates come out of the repayment plan                              */
  /* ------------------------------------------------------------------------ */

  const plan = planInstalments({
    schedule: PRODUCTION_SCHEDULE,
    anchorDate: ANCHOR,
    repaymentFrequency: "monthly",
    durationMonths: 3,
  });
  assert.equal(plan.length, 3, "the production plan has three instalments");
  assertions += 1;
  assert.deepEqual(
    plan.map((entry) => entry.dueDate),
    ["2026-12-30", "2027-01-30", "2027-02-28"],
    "instalment 1 must land on the same date the loan's stored next_payment_due holds",
  );
  assertions += 1;
  assert.deepEqual(
    plan.map((entry) => entry.amount),
    [20000, 20000, 220000],
    "a financial lease is interest-only until the balloon instalment",
  );
  assertions += 1;

  // The order the plan arrives in must not decide the order it is scheduled in.
  const shuffled = planInstalments({
    schedule: [PRODUCTION_SCHEDULE[2], PRODUCTION_SCHEDULE[0], PRODUCTION_SCHEDULE[1]],
    anchorDate: ANCHOR,
  });
  assert.deepEqual(
    shuffled.map((entry) => `${entry.number}:${entry.dueDate}`),
    plan.map((entry) => `${entry.number}:${entry.dueDate}`),
    "instalments are sorted by number, so a reordered plan cannot reorder the schedule",
  );
  assertions += 1;

  /* ------------------------------------------------------------------------ */
  /* 2. Month arithmetic clamps; it never overflows                            */
  /* ------------------------------------------------------------------------ */

  // This is the whole reason loan-schedule.ts exists rather than reusing
  // `utils.addDays` and a bare `setMonth`.
  assert.equal(addMonths("2026-11-30", 3), "2027-02-28", "30 Nov + 3 months clamps to 28 Feb");
  assertions += 1;
  assert.notEqual(addMonths("2026-11-30", 3), "2027-03-02", "must not overflow the way setMonth does");
  assertions += 1;
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29", "leap-year February clamps to the 29th");
  assertions += 1;
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28", "common-year February clamps to the 28th");
  assertions += 1;
  assert.equal(addMonths("2026-03-31", -1), "2026-02-28", "clamping also applies going backwards");
  assertions += 1;
  assert.equal(addMonths("2026-05-15", 0), "2026-05-15", "zero months is the same day");
  assertions += 1;
  assert.equal(addDays("2026-12-30", 7), "2027-01-06", "weekly plans step across a year boundary");
  assertions += 1;

  // Reproduce the overflow a naive implementation would produce, to prove the
  // clamp is doing work rather than coinciding with setMonth.
  const naive = new Date("2026-11-30T00:00:00Z");
  naive.setUTCMonth(naive.getUTCMonth() + 3);
  assert.equal(isoDate(naive), "2027-03-02", "setMonth really does overflow, so the clamp is load-bearing");
  assertions += 1;

  /* ------------------------------------------------------------------------ */
  /* 3. Days are whole calendar days in UTC                                   */
  /* ------------------------------------------------------------------------ */

  assert.equal(daysBetween("2026-12-01", "2026-12-30"), 29, "29 whole days from 1 to 30 December");
  assertions += 1;
  assert.equal(daysBetween("2026-12-30", "2026-12-30"), 0, "the due date itself is day zero");
  assertions += 1;
  assert.equal(daysBetween("2026-12-31", "2026-12-30"), -1, "the day after the due date is minus one");
  assertions += 1;
  // A timestamp late in the Lagos evening must not shift the count.
  assert.equal(
    daysBetween(new Date("2026-12-01T23:30:00+01:00"), "2026-12-30"),
    29,
    "a 23:30 Lagos instant is still 1 December in UTC, so the count does not drift",
  );
  assertions += 1;
  assert.equal(isoDate(new Date("2026-12-01T23:30:00Z")), "2026-12-01", "isoDate is a UTC calendar day");
  assertions += 1;

  /**
   * The sandbox, CI and Vercel all run in UTC, so a local-time implementation of
   * these helpers would pass every assertion above and still be wrong. It is
   * wrong in the place that matters most: 23:30 UTC on 1 December is already
   * 2 December in Lagos, so a Nigerian lender counting days in local time would
   * tell a borrower they have 28 days left when they have 29, and would call an
   * instalment overdue before its due date has ended.
   *
   * Re-running the same arithmetic under four real timezones is what makes the
   * UTC invariant an assertion rather than an assumption about the host.
   */
  const underTimezone = (zone: string, body: () => void) => {
    const previous = process.env.TZ;
    process.env.TZ = zone;
    try {
      body();
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  };

  for (const zone of ["UTC", "Africa/Lagos", "Pacific/Kiritimati", "Pacific/Niue"]) {
    underTimezone(zone, () => {
      assert.equal(
        daysBetween(new Date("2026-12-01T23:30:00Z"), "2026-12-30"),
        29,
        `${zone}: 23:30 UTC on 1 December is still 29 days from 30 December`,
      );
      assertions += 1;
      assert.equal(
        isoDate(new Date("2026-12-01T23:30:00Z")),
        "2026-12-01",
        `${zone}: isoDate does not roll to the next day in a timezone ahead of UTC`,
      );
      assertions += 1;
      assert.equal(addMonths("2026-11-30", 3), "2027-02-28", `${zone}: month clamping is timezone independent`);
      assertions += 1;
      assert.equal(
        countdownLabel(countdownParts(Date.parse("2026-12-30T23:59:59Z"), "2026-12-30"), "2026-12-30"),
        "Due today",
        `${zone}: the last second of a due date is never overdue`,
      );
      assertions += 1;
      assert.equal(
        countdownLabel(countdownParts(Date.parse("2026-12-31T00:00:01Z"), "2026-12-30"), "2026-12-30"),
        "1 day overdue",
        `${zone}: the first second after a due date is one day overdue`,
      );
      assertions += 1;
    });
  }

  /* ------------------------------------------------------------------------ */
  /* 4. Payments are allocated oldest instalment first                        */
  /* ------------------------------------------------------------------------ */

  const at = (paid: number) => allocatePayments(plan, paid);

  assert.deepEqual(
    at(0).map((entry) => instalmentStatus(entry, "2026-12-01")),
    ["upcoming", "upcoming", "upcoming"],
    "nothing paid leaves every instalment upcoming",
  );
  assertions += 1;
  assert.deepEqual(
    at(20000).map((entry) => instalmentStatus(entry, "2026-12-01")),
    ["paid", "upcoming", "upcoming"],
    "exactly one instalment's worth settles the first and only the first",
  );
  assertions += 1;

  const partial = at(25000);
  assert.equal(instalmentStatus(partial[0], "2026-12-01"), "paid", "the older instalment is settled first");
  assertions += 1;
  assert.equal(instalmentStatus(partial[1], "2026-12-01"), "part_paid", "the remainder lands on the next instalment");
  assertions += 1;
  assert.equal(partial[1].outstanding, 15000, "₦5,000 of the ₦20,000 second instalment is still owed");
  assertions += 1;
  check(isInstalmentPaid(partial[0]) && !isInstalmentPaid(partial[1]), "isInstalmentPaid follows the allocation");

  assert.deepEqual(
    at(40000).map((entry) => instalmentStatus(entry, "2026-12-01")),
    ["paid", "paid", "upcoming"],
    "two instalments' worth settles exactly two",
  );
  assertions += 1;
  assert.deepEqual(
    at(260000).map((entry) => instalmentStatus(entry, "2026-12-01")),
    ["paid", "paid", "paid"],
    "the full repayable amount settles the whole plan including the balloon",
  );
  assertions += 1;

  // Overpayment must not invent a negative balance or leak into a fourth row.
  const overpaid = at(400000);
  check(
    overpaid.every((entry) => entry.outstanding === 0),
    "overpaying leaves nothing outstanding rather than a negative balance",
  );
  check(
    overpaid.reduce((sum, entry) => sum + entry.allocated, 0) === 260000,
    "allocation never exceeds what the plan actually asks for",
  );
  check(at(-500).every((entry) => entry.allocated === 0), "a negative paid figure allocates nothing");

  /* ------------------------------------------------------------------------ */
  /* 5. Status boundaries                                                     */
  /* ------------------------------------------------------------------------ */

  const unpaid = at(0);
  assert.equal(instalmentStatus(unpaid[0], "2026-12-29"), "upcoming", "the day before it falls due is still upcoming");
  assertions += 1;
  assert.equal(instalmentStatus(unpaid[0], "2026-12-30"), "due_today", "the due date itself is due today, not overdue");
  assertions += 1;
  assert.equal(instalmentStatus(unpaid[0], "2026-12-31"), "overdue", "only the following day is overdue");
  assertions += 1;
  // Overdue outranks part-paid: a borrower behind on a partly-paid instalment is
  // behind, and that is what staff need to see first.
  assert.equal(
    instalmentStatus(at(5000)[0], "2027-01-05"),
    "overdue",
    "an instalment part-paid but past its date reads as overdue, not part paid",
  );
  assertions += 1;
  assert.equal(
    instalmentStatus(at(20000)[0], "2027-01-05"),
    "paid",
    "a settled instalment stays paid however far past its date the loan runs",
  );
  assertions += 1;

  const next = nextOutstanding(at(20000), "2026-12-31");
  check(next !== null && next.instalment.number === 2, "the next outstanding instalment skips the settled one");
  check(next !== null && next.daysUntilDue === 30, "nextOutstanding reports days to that instalment's own date");
  check(nextOutstanding(at(260000), "2026-12-31") === null, "a fully paid plan has nothing outstanding");

  /* ------------------------------------------------------------------------ */
  /* 6. Reminder staging: once per tier, and self-correcting                   */
  /* ------------------------------------------------------------------------ */

  const ADVANCE = [7, 3, 1];
  const OVERDUE = [1, 7, 14, 30];

  assert.equal(advanceReminderStage(ADVANCE, 29, 0), 0, "29 days out is inside no tier, so nothing is sent");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 8, 0), 0, "8 days out is still inside no tier");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 7, 0), 1, "day 7 reaches the first tier");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 3, 0), 2, "day 3 reaches two tiers");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 1, 0), 3, "day 1 reaches all three");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 0, 0), 3, "the due date itself still belongs to the advance tiers");
  assertions += 1;

  // Idempotence: the property that stops a borrower being emailed every morning.
  assert.equal(advanceReminderStage(ADVANCE, 7, 1), 1, "re-running on the same day does not advance the stage");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 5, 1), 1, "day 5 is still inside the 7-day tier only");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, 5, 2), 2, "a stage already ahead of the target is never wound back");
  assertions += 1;
  // A cron that failed on days 7 and 3 and next runs on day 2 sends ONE
  // catch-up, not the two it missed.
  check(
    advanceReminderStage(ADVANCE, 2, 0) === 2,
    "a missed run catches up to the current tier in a single step, and the caller sends one email",
  );
  assert.equal(advanceReminderStage(ADVANCE, -1, 0), 0, "once overdue, advance staging stops entirely");
  assertions += 1;
  assert.equal(advanceReminderStage(ADVANCE, -40, 3), 3, "advance staging never runs backwards on an overdue loan");
  assertions += 1;

  assert.equal(overdueReminderStage(OVERDUE, 0, 0), 0, "the due date itself is not overdue");
  assertions += 1;
  assert.equal(overdueReminderStage(OVERDUE, 1, 0), 1, "day 1 overdue escalates once");
  assertions += 1;
  assert.equal(overdueReminderStage(OVERDUE, 6, 1), 1, "days 2 to 6 send nothing new");
  assertions += 1;
  assert.equal(overdueReminderStage(OVERDUE, 7, 1), 2, "day 7 escalates again");
  assertions += 1;
  assert.equal(overdueReminderStage(OVERDUE, 31, 0), 4, "a loan nobody looked at for a month catches up to stage 4");
  assertions += 1;
  // The cap: an endless daily demand email is harassment, not monitoring.
  assert.equal(overdueReminderStage(OVERDUE, 400, 4), 4, "escalation stops at the last configured tier");
  assertions += 1;
  assert.equal(overdueReminderStage(OVERDUE, 99999, 0), 4, "however long the loan runs, at most four escalations");
  assertions += 1;
  assert.equal(overdueReminderStage(OVERDUE, 3, 2), 2, "an overdue stage already ahead is never wound back");
  assertions += 1;

  // Tier wording indexes the sorted list from opposite ends in each direction.
  assert.equal(advanceTierDays(ADVANCE, 1), 7, "advance stage 1 is the 7-day reminder, the first to fire");
  assertions += 1;
  assert.equal(advanceTierDays(ADVANCE, 2), 3, "advance stage 2 is the 3-day reminder");
  assertions += 1;
  assert.equal(advanceTierDays(ADVANCE, 3), 1, "advance stage 3 is the 1-day reminder");
  assertions += 1;
  assert.equal(overdueTierDays(OVERDUE, 1), 1, "overdue stage 1 is the 1-day escalation");
  assertions += 1;
  assert.equal(overdueTierDays(OVERDUE, 4), 30, "overdue stage 4 is the 30-day escalation");
  assertions += 1;
  check(advanceTierDays(ADVANCE, 9) === null, "a stage beyond the configured tiers has no tier to name");
  check(overdueTierDays(OVERDUE, 0) === null, "stage zero names no tier");

  /* ------------------------------------------------------------------------ */
  /* 7. Configured tiers are cleaned before they reach the job                 */
  /* ------------------------------------------------------------------------ */

  assert.deepEqual(normaliseReminderDays("7, 3, 1", ADVANCE), [1, 3, 7], "a comma-separated field is parsed and sorted");
  assertions += 1;
  assert.deepEqual(normaliseReminderDays([7, 7, -2, 0, "3"], ADVANCE), [3, 7], "duplicates collapse and non-positive days are dropped");
  assertions += 1;
  assert.deepEqual(normaliseReminderDays(null, ADVANCE), [1, 3, 7], "a missing column falls back to the default tiers");
  assertions += 1;
  assert.deepEqual(normaliseReminderDays([], OVERDUE), [1, 7, 14, 30], "an empty list falls back rather than disabling reminders");
  assertions += 1;
  assert.deepEqual(normaliseReminderDays("three, seven", ADVANCE), [1, 3, 7], "unparseable text falls back rather than throwing");
  assertions += 1;
  assert.deepEqual(DEFAULT_ADVANCE_REMINDER_DAYS, [1, 3, 7], "the advance default is 7, 3 and 1 day before due");
  assertions += 1;
  assert.deepEqual(DEFAULT_OVERDUE_REMINDER_DAYS, [1, 7, 14, 30], "the overdue default escalates on days 1, 7, 14 and 30");
  assertions += 1;

  /* ------------------------------------------------------------------------ */
  /* 8. Countdown maths and its end-of-day boundary                            */
  /* ------------------------------------------------------------------------ */

  const DUE = "2026-12-30";
  const at29 = countdownParts(Date.parse("2026-12-01T09:00:00Z"), DUE);
  check(!at29.overdue && at29.calendarDays === 29, "29 whole days remain on 1 December for a 30 December due date");
  assert.equal(countdownLabel(at29, DUE), "29 days left", "the server-rendered label states whole days");
  assertions += 1;
  check(at29.days === 29 && at29.hours === 15, "the ticking clock breaks the same distance into days and hours");

  const dueDateLate = countdownParts(Date.parse("2026-12-30T23:59:59Z"), DUE);
  check(!dueDateLate.overdue, "an instalment is still payable in the last second of its due date");
  assert.equal(countdownLabel(dueDateLate, DUE), "Due today", "the last second of the due date reads as due today");
  assertions += 1;

  const justAfter = countdownParts(Date.parse("2026-12-31T00:00:01Z"), DUE);
  check(justAfter.overdue, "one second into the following day the instalment is overdue");
  assert.equal(countdownLabel(justAfter, DUE), "1 day overdue", "the first day late reads as one day overdue");
  assertions += 1;

  const oneDay = countdownParts(Date.parse("2026-12-29T12:00:00Z"), DUE);
  assert.equal(countdownLabel(oneDay, DUE), "1 day left", "the label is singular at one day");
  assertions += 1;
  const threeLate = countdownParts(Date.parse("2027-01-02T12:00:00Z"), DUE);
  assert.equal(countdownLabel(threeLate, DUE), "3 days overdue", "the overdue label counts whole days past due");
  assertions += 1;
  check(
    countdownParts(Date.parse("2026-12-01T09:00:00Z"), "not a date").calendarDays === 0,
    "an unparseable due date yields a zero countdown instead of throwing in a render",
  );

  /* ------------------------------------------------------------------------ */
  /* 9. Loans assessed before the plan was recorded still get a schedule       */
  /* ------------------------------------------------------------------------ */

  const monthly = planInstalments({
    schedule: null,
    anchorDate: "2026-01-15",
    repaymentFrequency: "monthly",
    durationMonths: 4,
    monthlyAmount: 35000,
  });
  assert.deepEqual(
    monthly.map((entry) => entry.dueDate),
    ["2026-02-15", "2026-03-15", "2026-04-15", "2026-05-15"],
    "a monthly plan with no recorded schedule steps one month at a time",
  );
  assertions += 1;

  const weekly = planInstalments({
    schedule: null,
    anchorDate: "2026-01-15",
    repaymentFrequency: "weekly",
    durationMonths: 4,
    monthlyAmount: 5000,
  });
  assert.deepEqual(
    weekly.map((entry) => entry.dueDate),
    ["2026-01-22", "2026-01-29", "2026-02-05", "2026-02-12"],
    "a weekly plan steps seven days at a time instead of a month",
  );
  assertions += 1;

  const biweekly = planInstalments({
    schedule: null,
    anchorDate: "2026-01-15",
    repaymentFrequency: "bi-weekly",
    durationMonths: 3,
    monthlyAmount: 5000,
  });
  assert.deepEqual(
    biweekly.map((entry) => entry.dueDate),
    ["2026-01-29", "2026-02-12", "2026-02-26"],
    "a bi-weekly plan steps fourteen days at a time",
  );
  assertions += 1;

  const split = planInstalments({
    schedule: null,
    anchorDate: "2026-01-15",
    repaymentFrequency: "monthly",
    durationMonths: 4,
    monthlyAmount: null,
    totalRepayable: 140000,
  });
  check(
    split.every((entry) => entry.amount === 35000),
    "with no monthly amount recorded, the outstanding total is split evenly across the tenure",
  );
  check(
    planInstalments({ schedule: PRODUCTION_SCHEDULE, anchorDate: null }).length === 0,
    "without an anchor date no instalments are invented",
  );

  // Malformed plan data must degrade, never throw inside a dashboard render.
  assert.deepEqual(parseRepaymentSchedule("not json"), [], "unparseable schedule text yields an empty plan");
  assertions += 1;
  assert.deepEqual(parseRepaymentSchedule(null), [], "a null schedule yields an empty plan");
  assertions += 1;
  check(
    parseRepaymentSchedule([{ amount: 0, installment: 1, due_offset_months: 1 }]).length === 0,
    "a zero-amount instalment is dropped rather than scheduled as permanently owed",
  );
  check(
    parseRepaymentSchedule([{ amount: "abc", installment: 1, due_offset_months: 1 }]).length === 0,
    "a non-numeric amount is dropped rather than becoming NaN",
  );
  check(
    parseRepaymentSchedule('{"installment":1}').length === 0,
    "an object where an array was expected yields an empty plan",
  );

  /* ------------------------------------------------------------------------ */
  /* 10. Migration 0046                                                        */
  /* ------------------------------------------------------------------------ */

  const migration = read("supabase/migrations/0046_loan_instalment_ledger.sql");
  has(migration, "create table if not exists loan_instalments", "the migration creates the instalment ledger");
  has(migration, "loan_application_id    uuid not null references loan_applications(id) on delete cascade",
    "instalments cascade with their loan so a deleted application leaves no orphan schedule");
  has(migration, "advance_stage          integer not null default 0",
    "advance staging is persisted, which is what stops a repeated run re-emailing the borrower");
  has(migration, "overdue_stage          integer not null default 0",
    "overdue staging is persisted alongside it");
  has(migration, "constraint loan_instalments_one_per_number unique (loan_application_id, instalment_number)",
    "one row per instalment, so materialisation can be retried safely");
  has(migration, "alter table loan_instalments enable row level security;",
    "RLS is enabled, matching 0039 and keeping the Supabase advisor clean for a table created after it ran");
  has(migration, "loan_advance_reminder_days integer[] not null default array[7,3,1]",
    "the advance tiers are configurable with a sane default");
  has(migration, "loan_overdue_reminder_days integer[] not null default array[1,7,14,30]",
    "the escalation tiers are configurable and cap how many demand emails a borrower can receive");
  has(migration, "loan_reminders_enabled     boolean  not null default true",
    "there is a master switch for automated reminder mail");
  has(migration, "insert into loan_instalments (loan_application_id, instalment_number, due_date, amount_due, description)",
    "the migration backfills loans already disbursed");
  has(migration, "make_interval(months =>",
    "backfilled due dates use Postgres month arithmetic, which clamps like addMonths() does");
  has(migration, "on conflict (loan_application_id, instalment_number) do nothing;",
    "the backfill is idempotent");
  has(migration, "and not exists (select 1 from loan_instalments i where i.loan_application_id = l.id)",
    "the backfill never duplicates a schedule runtime materialisation already wrote");
  has(migration, "where l.money_sent = true",
    "only disbursed loans are backfilled; an undisbursed application has nothing to repay yet");
  has(migration, "elem ->> 'installment' ~ '^[0-9]+$'",
    "JSONB casts are regex-guarded so one malformed plan cannot roll back the migration");
  has(migration, "and l.loan_paid_off = true\n   and i.settled_at is null;",
    "instalments on an already-repaid loan are closed out so they never show as overdue");
  hasNot(migration, "update loan_repayments",
    "the payment-attempt log is left alone; its unused reminder_sent columns belong to a different table's purpose");

  /* ------------------------------------------------------------------------ */
  /* 11. Settings reach the job and the form                                   */
  /* ------------------------------------------------------------------------ */

  const types = read("src/lib/types.ts");
  has(types, "loan_advance_reminder_days: number[];", "PlatformSettings declares the advance tiers");
  has(types, "loan_overdue_reminder_days: number[];", "PlatformSettings declares the escalation tiers");
  has(types, "loan_reminders_enabled: boolean;", "PlatformSettings declares the master switch");

  const settingsLib = read("src/lib/settings.ts");
  has(settingsLib, "loan_advance_reminder_days: DEFAULT_ADVANCE_REMINDER_DAYS",
    "the settings defaults come from loan-schedule, so there is one definition of the tiers");
  has(settingsLib, "normaliseReminderDays(\n        row.loan_advance_reminder_days,",
    "tiers are normalised on read, so a badly saved value cannot reach the reminder job");
  has(settingsLib, "loan_reminders_enabled: row.loan_reminders_enabled !== false",
    "a missing column reads as enabled rather than silently switching the feature off");

  const settingsForm = read("src/components/admin-forms.tsx");
  has(settingsForm, 'name="loanAdvanceReminderDays"', "the advance tiers are editable in Platform settings");
  has(settingsForm, 'name="loanOverdueReminderDays"', "the escalation tiers are editable in Platform settings");
  has(settingsForm, 'name="loanRemindersEnabled"', "the master switch is editable in Platform settings");
  has(settingsForm, "Loan repayment reminders", "the settings section is labelled for the administrator reading it");
  has(settingsForm, "so a tier is never sent twice",
    "the form states the once-per-tier guarantee, so an administrator knows changing tiers does not re-send");

  const saveAction = read("src/app/actions/admin.ts");
  has(saveAction, "loan_advance_reminder_days=$14, loan_overdue_reminder_days=$15",
    "the save action persists both tier lists");
  has(saveAction, "loan_reminders_enabled=$16", "the save action persists the master switch");
  has(saveAction, 'normaliseReminderDays(str("loanAdvanceReminderDays"), DEFAULT_ADVANCE_REMINDER_DAYS)',
    "tiers are normalised on the way in as well as on the way out");

  const settingsPage = read("src/app/admin/settings/page.tsx");
  has(settingsPage, "loanAdvanceReminderDays: settings.loan_advance_reminder_days.join(\", \")",
    "the settings page feeds the stored tiers back into the form");
  has(settingsPage, "loanRemindersEnabled: settings.loan_reminders_enabled",
    "the settings page feeds the switch back into the form");
  has(settingsPage, "loan-repayment-reminders",
    "the settings page names the scheduled job so an administrator can find its run history");

  /* ------------------------------------------------------------------------ */
  /* 12. The reminder job                                                      */
  /* ------------------------------------------------------------------------ */

  const monitor = read("src/lib/loan-repayment-monitor.ts");
  has(monitor, "where l.money_sent = true\n      and l.loan_paid_off = false\n      and l.status = 'disbursed'",
    "only loans that are actually live are scanned: undisbursed, rejected and repaid loans are never reminded on");
  has(monitor, 'and lower(l.agent_assigned) = lower($1)',
    "the officer-scoped load filters by assigned agent, matching every other query on the officer dashboard");
  has(monitor, "if (target <= view.advanceStage) continue;",
    "an advance reminder is only sent when the stored stage is behind the target, which is what makes a second run send nothing");
  has(monitor, "if (target <= view.overdueStage) continue;",
    "an overdue escalation is only sent when its stage is behind the target");
  has(monitor, "set advance_stage = $2, advance_reminder_at = now()",
    "the advance stage is persisted after the reminder is delivered");
  has(monitor, "set overdue_stage = $2, overdue_reminder_at = now()",
    "the overdue stage is persisted after the escalation is delivered");
  has(monitor, "dedupeKey: `loan-reminder:${stageKey}:borrower-email`",
    "borrower mail carries a dedupe key, so a lost stage write still cannot double-email");
  has(monitor, "const stageKey = `${kind}:${view.id ?? `${loan.id}-${view.number}`}:stage${stage}`;",
    "the dedupe key names the tier, so each tier sends once and only once");
  /**
   * Telling loan staff now lives in ONE module, `src/lib/loan-staff-alerts.ts`,
   * shared by the instalment reminder and by a borrower's uploaded bank-transfer
   * receipt. Two copies of these recipient rules would not stay identical, and
   * the rules are subtle enough that drifting apart would silently change who
   * hears about money: an officer with no `users` row still has to be mailed, an
   * officer who holds an admin role must NOT be mailed again because notify()
   * already mirrors to them, nobody is told twice, and the fan-out targets
   * super_admin rather than every admin.
   */
  const staffAlerts = read("src/lib/loan-staff-alerts.ts");
  const transfer = read("src/lib/loan-transfer.ts");
  has(monitor, "const staff = await alertLoanStaff({",
    "the reminder job reaches staff through the shared alert module rather than its own copy of the rules");
  has(transfer, "await alertLoanStaff({",
    "an uploaded repayment receipt reaches staff through the same module, so both events notify the same people the same way");
  has(staffAlerts, 'if (!["admin", "super_admin"].includes(officer.role)) {',
    "an officer who is also an admin is not emailed twice: notify() already mirrors to mail for those roles");
  has(staffAlerts, "where role = 'super_admin' and status = 'active'",
    "the staff fan-out targets super admins specifically, not every admin");
  has(staffAlerts, "if (notifiedUserIds.has(admin.id)) continue;",
    "an officer who is also a super admin receives one notification, not two");
  has(staffAlerts, "} else if (!officer) {",
    "an officer listed in LOAN_AGENTS with no user row is still emailed, since they have no panel to notify");

  /**
   * Staff holding an admin or super_admin role reach their inbox through
   * notify()'s own mirror, which renders the generic `admin_notification`
   * template — not the richer staff template. That is only honest if the
   * mirrored body carries the actual figures, so assert it does. Suppressing the
   * mirror is not an option: notify() has no opt-out, and
   * recoverAdminNotificationEmails() would re-send a generic copy for any admin
   * notification left without one.
   */
  has(staffAlerts, "The mirrored body is `input.body`, which callers build to name the",
    "the reason admin staff get the generic mirror is recorded where the next reader will find it");
  has(staffAlerts, "must put the real amounts and dates in here, because for admin-role staff",
    "callers are told the body has to carry the real figures, because for admin staff it is the whole email");
  has(monitor, "body: context.staffMessage,\n    heading: context.heading,",
    "the reminder passes its figure-bearing staff message in as the shared body");
  has(monitor, '`${loan.borrower_name} is ${overdueBy} day${overdueBy === 1 ? "" : "s"} overdue',
    "the staff message states how many days overdue and what is outstanding");
  has(transfer, "Confirm the credit in ${session.bankName} account ${session.accountNumber}",
    "the receipt alert names the account to check, so an admin-role reviewer still gets the figure in the mirrored mail");
  // The rich template is not dead code: it is what an officer without an admin
  // role receives, and the only channel for an officer listed in LOAN_AGENTS
  // with no user row at all.
  has(staffAlerts, 'dedupeKey: `${input.dedupeKey}:officer-email:${officer.id}`',
    "a non-admin officer is emailed the full staff template");
  has(staffAlerts, 'dedupeKey: `${input.dedupeKey}:officer-email:unregistered`',
    "an unregistered officer's mail carries its own dedupe key, so a repeated run cannot double-email them");
  has(staffAlerts, "dedupeKey: `${input.dedupeKey}:admin:${admin.id}`",
    "each super admin's notification is deduped individually, so a repeated submit notifies nobody twice");
  hasNot(monitor, "void adminLink", "no dead stand-in for a variable that was never used");
  has(monitor, "if (!enabled) continue;",
    "the master switch stops sending while the ledger is still maintained");
  has(monitor, "summary.instalmentsSettled += await settlePaidInstalments(views);",
    "settling runs before the switch check, so tracking continues with reminders off");
  // A written-off loan settles instalments that were never paid in full, so the
  // stored `settled_at` — not the derived allocation — decides the status.
  has(monitor, 'status: settled ? "paid" : instalmentStatus(entry, today),',
    "a settled instalment reads as paid whatever the allocation says, so a write-off cannot keep looking overdue");
  has(monitor, "where id = $1 and settled_at is null",
    "settling only touches instalments that are still open");
  has(monitor, "on conflict (loan_application_id, instalment_number) do nothing",
    "materialisation is idempotent");
  has(monitor, "insert into scheduled_job_runs (job_name, status, details)",
    "each run is recorded so an administrator can see whether the job ran and what it did");
  has(monitor, "} catch (error) {\n        // One loan's bad data must not stop the rest of the run.",
    "one loan's failure does not abort the whole run");

  // The ledger must be derived from the loan's own paid figure, never a second
  // stored total that could drift out of agreement with it.
  hasNot(monitor, "set amount_paid",
    "the monitor never writes a per-instalment paid total; allocation is derived from the loan's amount_paid");
  has(monitor, "const allocated = allocatePayments(planned, amountPaid);",
    "the ledger view allocates the loan's own paid figure across its instalments");
  has(monitor, "return allocatePayments(planned, Number(loan.amount_paid ?? 0)).map((entry) => ({",
    "the in-memory fallback for pre-ledger loans allocates the same figure the same way");

  const cronRoute = read("src/app/api/cron/subscriptions/route.ts");
  has(cronRoute, "runLoanRepaymentReminders()", "the daily cron runs the loan reminder job");
  check(
    cronRoute.indexOf("runLoanRepaymentReminders()") < cronRoute.indexOf("retryFailedEmails(30)"),
    "loan reminders run before the email retry, so a reminder that fails to send is retried in the same invocation",
  );
  has(cronRoute, "await runLoanRepaymentReminders().catch(",
    "a loan-side failure cannot abort subscription maintenance");
  hasNot(read("vercel.json"), "/api/cron/loans",
    "no second cron path is declared; Vercel caps how many a project may have");

  /* ------------------------------------------------------------------------ */
  /* 13. Disbursement and payoff keep the ledger honest                        */
  /* ------------------------------------------------------------------------ */

  const disbursement = read("src/app/actions/loan-disbursement.ts");
  has(disbursement, "const openLoan = await loadOpenLoan(applicationId);\n    if (openLoan) await ensureLoanInstalments(openLoan);",
    "disbursing a loan materialises its instalment schedule");
  has(disbursement, "} catch (error) {\n    console.error(\"loan instalment materialisation failed\", error);\n  }",
    "a materialisation failure cannot roll back a disbursement that has already recorded money sent");
  has(disbursement, "update loan_instalments\n        set settled_at = now(), updated_at = now()\n      where loan_application_id = $1 and settled_at is null",
    "marking a loan repaid closes every remaining instalment, so a written-off loan stops looking overdue");
  has(disbursement, "// `next_payment_due` above is deliberately left on its existing cadence",
    "the decision not to move a due date the borrower has already been given is recorded where the next reader will find it");

  /**
   * Crediting a repayment — moving the loan's paid total, settling instalments
   * and deciding the next due date — now lives in ONE module,
   * `src/lib/loan-repayment-credit.ts`, called by both the Monify verification
   * and a confirmed bank transfer. Two copies would let the two channels disagree
   * about the same loan's balance, which is the one thing a repayment ledger must
   * never do.
   */
  const credit = read("src/lib/loan-repayment-credit.ts");
  const repaymentAction = read("src/app/actions/loan-repayment.ts");
  has(repaymentAction, "await creditLoanRepayment({",
    "the Monify verification credits through the shared module rather than its own copy of the accounting");
  has(transfer, "await creditLoanRepayment({",
    "a confirmed bank transfer credits through the same module, so both channels move the same totals the same way");
  has(credit, "set status = 'paid', amount_paid = $2, paid_at = now(), updated_at = now()\n      where id = $1 and status <> 'paid'\n      returning id",
    "the credit is claimed on the row's own status, so two confirmations racing cannot both move the loan's totals");
  has(credit, "if (!marked) {",
    "losing that race is reported to the caller rather than silently crediting a second time");
  has(credit, "const instalmentsSettled = await settleLoanInstalments(loan.id, isPaidOff).catch((error) => {",
    "a verified payment settles the instalment ledger immediately rather than waiting for the next cron run");
  has(credit, 'loan_paid_off = $4,\n            status = $5,',
    "the credit writes the payoff flag and the loan status in the same statement as the paid total, so they cannot disagree");
  has(credit, '[loan.id, newAmountPaid, nextPaymentDue, isPaidOff, isPaidOff ? "repaid" : "disbursed"],',
    "a payoff marks the loan repaid and a part payment leaves it disbursed");
  has(credit, "dedupeKey: `loan-repayment-${input.dedupeReference}`",
    "the borrower's confirmation mail is deduped on the payment reference, so a double credit cannot double-email");
  has(credit, 'template: isPaidOff ? "loan_paid_off" : "loan_payment_recorded",',
    "the borrower is told which of the two things happened: an instalment paid, or the loan cleared");
  has(repaymentAction, "export async function runLoanRemindersNowAction()",
    "an administrator can run the reminder check on demand instead of waiting for 06:00 UTC");
  has(repaymentAction, "const user = await requireAdmin();",
    "the on-demand run is administrator-only");
  has(repaymentAction, 'action: "loan.reminders_run"',
    "an on-demand run is written to the audit log");
  has(repaymentAction, "It is not a way to send extra reminders",
    "the on-demand run documents that pressing it twice sends nothing further");

  /* ------------------------------------------------------------------------ */
  /* 14. Email templates                                                       */
  /* ------------------------------------------------------------------------ */

  const email = read("src/lib/email.ts");
  has(email, 'case "loan_instalment_reminder":', "the borrower reminder template exists");
  has(email, 'case "loan_instalment_reminder_staff":', "the officer and super-admin copy exists");
  has(email, "Pay the outstanding amount",
    "an overdue borrower is given a call to action that says what to do");
  has(email, "this reminder may have crossed with your payment",
    "the overdue email acknowledges settlement lag, because a borrower who paid by transfer can otherwise be told they defaulted");
  has(email, "The borrower has been sent the same reminder",
    "the staff copy says the borrower has already been contacted, so an officer does not duplicate it by hand");
  has(email, "heading?: string;", "templates may be given a pre-rendered heading");
  hasNot(email, "rows?: Array<[string, string]>;\n  /** Flags",
    "rows stays undeclared: callers build string[][] and a tuple type here would force a cast onto every existing call site");

  /* ------------------------------------------------------------------------ */
  /* 15. Dashboards render the countdown                                       */
  /* ------------------------------------------------------------------------ */

  const adminLoans = read("src/app/admin/loans/page.tsx");
  has(adminLoans, "loadLoanCountdowns()", "the super-admin loan dashboard loads the instalment countdowns");
  has(adminLoans, "<LoanRepaymentSchedule", "the super-admin loan dashboard renders the instalment schedule");
  has(adminLoans, "<LoanRepaymentCountdown", "the super-admin loan dashboard renders a live countdown");
  has(adminLoans, "Next loan repayment due", "the super-admin dashboard names the countdown it is showing");
  has(adminLoans, "Repayment schedules &amp; countdowns", "the super-admin dashboard has a schedules section");
  has(adminLoans, "Run reminder check now", "the super-admin dashboard can trigger the reminder job");
  has(adminLoans, "action={runLoanRemindersNowAction}", "the trigger is wired to the server action");
  has(adminLoans, "Instalments overdue", "the super-admin dashboard counts overdue instalments, not just overdue loans");
  has(adminLoans, "const nowMs = Date.now();", "one clock reading is shared by every countdown on the page");
  has(adminLoans, "Running this again today sends nothing further",
    "the run result explains its own idempotence to the administrator reading it");

  const agentLoans = read("src/app/agent/loans/page.tsx");
  has(agentLoans, "loadLoanCountdowns(agentEmail)",
    "the officer dashboard loads only that officer's countdowns, never the whole book");
  has(agentLoans, "<LoanRepaymentSchedule", "the officer dashboard renders the instalment schedule");
  has(agentLoans, "<LoanRepaymentCountdown", "the officer dashboard renders a live countdown");
  has(agentLoans, "Next repayment due on your loans", "the officer countdown is labelled as their own portfolio");
  has(agentLoans, "const planNext = countdowns.find((entry) => entry.loan.id === loan.id)?.next;",
    "the officer loans table shows the plan's next instalment rather than only the rolling due date");
  hasNot(agentLoans, "loadLoanCountdowns()",
    "the officer dashboard must not call the unscoped loader");

  const adminHome = read("src/app/admin/page.tsx");
  has(adminHome, "loadLoanCountdowns()", "the super-admin landing dashboard loads the countdowns");
  has(adminHome, "<LoanRepaymentCountdown", "the super-admin landing dashboard shows the next repayment countdown");
  has(adminHome, "Next loan repayment due", "the landing dashboard names what the countdown is for");

  const accountLoans = read("src/app/account/loans/page.tsx");
  has(accountLoans, "where loan_application_id = any($1::uuid[])",
    "the borrower's schedule is loaded only for loans the scoped query already returned");
  has(accountLoans, "[loans.map((loan) => loan.id)]",
    "the instalment query is bounded by this borrower's own loan ids");
  has(accountLoans, "Your repayment schedule", "the borrower sees their schedule");
  has(accountLoans, "{formatDate(item.dueDate)}",
    "the borrower sees a real calendar due date");
  hasNot(accountLoans, "Month {item.due_offset_months}",
    "the borrower no longer sees only a relative month offset with no date to pay by");
  has(accountLoans, "<LoanRepaymentCountdown", "the borrower sees the same countdown staff see");
  has(accountLoans, "planInstalmentView(",
    "a loan disbursed before the ledger existed still shows dated instalments on the borrower's page");

  const repaymentCard = read("src/app/account/loan-repayment-card.tsx");
  has(repaymentCard, "daysBetween(today, loan.next_payment_due)",
    "the account card counts whole calendar days");
  hasNot(repaymentCard, "Math.ceil((dueMs - Date.now()) / 86_400_000)",
    "the account card no longer rounds a live millisecond difference, which reported 30 days for a 29-day gap");
  has(repaymentCard, "<LoanRepaymentCountdown", "the account card shows the countdown");

  /**
   * The borrower's reminder email links to /account/repay-loan, so that page has
   * to agree with the email it was reached from. It used to quote
   * `monthly_repayment_amount`, which on an interest-then-balloon plan is an
   * order of magnitude smaller than the instalment actually falling due — a
   * borrower told to pay ₦20,000 when ₦220,000 is due.
   */
  const repayLoan = read("src/app/account/repay-loan/page.tsx");
  has(repayLoan, "where l.user_id = $1", "the repay page only ever loads the signed-in borrower's own loan");
  has(repayLoan, "l.repayment_schedule, l.repayment_start_date, l.disbursed_at, l.money_sent_at",
    "the repay page selects the plan and its anchor dates");
  has(repayLoan, "planInstalmentView(", "the repay page derives real instalments from the plan");
  has(repayLoan, "next ? (next.outstanding > 0 ? next.outstanding : next.amount) : Number(loan.monthly_repayment_amount ?? 0)",
    "the repay page quotes the instalment's own amount, falling back to the monthly figure only with no plan");
  has(repayLoan, "formatDate(next ? next.dueDate : String(loan.next_payment_due))",
    "the repay page shows a full calendar due date including the year");
  hasNot(repayLoan, "toLocaleDateString(undefined",
    "the repay page no longer renders a due date in the server's local timezone, or omits the year");
  has(repayLoan, "<LoanRepaymentCountdown", "the page the reminder email links to carries the same countdown");
  has(repayLoan, "<LoanRepaymentSchedule", "the borrower sees every instalment at the point they are about to pay");
  has(repayLoan, ".filter((item) => item.status !== \"paid\")",
    "the repay page picks the next unpaid instalment the same way the borrower's loan list does");

  /* ------------------------------------------------------------------------ */
  /* 16. The countdown degrades without JavaScript                             */
  /* ------------------------------------------------------------------------ */

  const countdown = read("src/components/loan-repayment-countdown.tsx");
  has(countdown, '"use client"', "the countdown is a client component");
  has(countdown, "const [mounted, setMounted] = useState(false);",
    "the clock only starts after mount, so the server HTML and the first client paint agree");
  has(countdown, "const parts = countdownParts(mounted ? clock : nowMs, dueDate);",
    "before mount the countdown uses the server's own instant rather than the browser clock");
  has(countdown, "<span>{label}</span>",
    "the unmounted render shows the whole-day label, which is what a crawler, a screen reader and a JavaScript-disabled browser all get");
  has(countdown, '<span className="sr-only">{label}</span>',
    "once ticking, the accessible name stays the day label");
  // Asserted on the clock's own span, not merely on the presence of aria-hidden
  // somewhere in the file: the decorative icons carry it too, so a loose
  // assertion stays green after the clock is exposed to screen readers.
  has(countdown, '<span aria-hidden="true">\n            {pad2(parts.days)}d {pad2(parts.hours)}h {pad2(parts.minutes)}m {pad2(parts.seconds)}s',
    "the ticking clock is hidden from assistive technology: a once-per-second live region is unreadable");
  has(countdown, "if (paid) return",
    "a settled instalment renders a static badge");
  has(countdown, "if (paid) return;\n    setMounted(true);",
    "a settled instalment never subscribes to an interval, so a long paid-off plan keeps no timers alive");
  has(countdown, "return () => window.clearInterval(timer);",
    "the interval is cleaned up on unmount");
  has(countdown, '{parts.overdue ? " overdue" : ""}',
    "the ticking clock spells out overdue rather than leaving the direction to colour alone");
  has(countdown, "from \"@/lib/loan-schedule\"",
    "the countdown reuses the guard-tested date maths instead of reimplementing it");

  const schedule = read("src/components/loan-repayment-schedule.tsx");
  has(schedule, "has no instalments recorded",
    "a loan with no schedule explains itself instead of rendering an empty table");
  has(schedule, "Paid position is derived, not stored",
    "the schedule documents that received amounts come from the loan's own paid figure");
  has(schedule, "Outstanding across the plan", "the schedule totals what is still owed");
  hasNot(schedule, '"use client"',
    "the schedule is a server component; only the countdown pill inside it needs the client");

  /* ------------------------------------------------------------------------ */
  /* 17. The arithmetic module stays import-free                               */
  /* ------------------------------------------------------------------------ */

  const scheduleLib = read("src/lib/loan-schedule.ts");
  hasNot(scheduleLib, "\nimport ",
    "loan-schedule.ts must stay import-free so this guard can exercise it from the filesystem without a database or Next.js");
  has(scheduleLib, "must not be \"simplified\" into them",
    "the deliberate divergence from utils.daysBetween is recorded where a future reader will find it");
  has(scheduleLib, "clamping to the last day of the target month",
    "the clamping rule is documented on the function that implements it");
  has(scheduleLib, "never 2 Mar",
    "the clamping comment names the wrong answer it prevents, so the next reader knows what to look for");

  /* ------------------------------------------------------------------------ */
  /* 18. Repaying by bank transfer                                             */
  /* ------------------------------------------------------------------------ */

  /**
   * The borrower-facing repayment path. Production has no working Monify
   * checkout, so this is how a loan actually gets repaid — which makes the two
   * failure modes here expensive: a borrower quoted the wrong figure, and a
   * receipt credited without the money ever arriving. Every assertion below is
   * about one of those two.
   */
  const migration47 = read("supabase/migrations/0047_loan_bank_transfer_repayments.sql");
  has(migration47, "add column if not exists loan_repayment_bank_name text not null default 'Moniepoint MFB',",
    "the platform's repayment bank is a settings column defaulted to the live account");
  has(migration47, "add column if not exists loan_repayment_account_name text not null default 'QUINTESSENCE ICT HUB',",
    "the account name is stored, not hardcoded in a component");
  has(migration47, "add column if not exists loan_repayment_account_number text not null default '6766420602';",
    "the account number is stored, so a change is a settings edit and not a deploy");
  has(migration47, "add column if not exists method text not null default 'monify',",
    "existing Monify rows keep their method, so nothing already verified is relabelled");
  has(migration47, "add column if not exists instalment_number integer,",
    "a payment records which instalment it covers, so it can be marked successful on its own");
  has(migration47, "add column if not exists expires_at timestamptz,",
    "the payment window has an end the database holds, not one a client computes");
  has(migration47, "add column if not exists reviewed_by uuid references users(id),",
    "whoever confirms a repayment is recorded against their user row");
  has(migration47, "update loan_repayments set method = 'monify' where method is null or method not in ('monify', 'bank_transfer');",
    "the method CHECK normalises unexpected values first, so a re-run cannot fail the deploy");
  has(migration47, "check (status in ('awaiting_transfer', 'pending', 'awaiting_approval', 'paid', 'rejected', 'expired'))",
    "the status CHECK allows exactly the states this flow and the Monify flow use");
  has(migration47, "check (receipt_type in ('image/png', 'image/jpeg', 'application/pdf'))",
    "only a real receipt format can be stored");
  has(migration47, "create unique index if not exists loan_repayments_one_open_session\n  on loan_repayments(loan_application_id)\n  where method = 'bank_transfer' and status in ('awaiting_transfer', 'awaiting_approval');",
    "one open payment session per loan is enforced by the database, so a double click cannot open two windows on one instalment");
  has(migration47, "create index if not exists loan_repayments_review_idx",
    "the review queue is indexed on what it filters by");
  /**
   * Production carries CHECK constraints that no migration in this repository
   * creates — `amount_due > 0`, `amount_paid >= 0`, and a status check limited
   * to ('pending','paid','overdue'). 0047 guarded its own status constraint on
   * the constraint's NAME, found production's same-named one, and skipped the
   * replacement: the deploy reported success while every 'awaiting_transfer'
   * insert still violated the narrower list. A database built from these files
   * has no such constraint, so nothing run against PGlite could have caught it.
   * 0048 matches on the definition instead.
   */
  const migration48 = read("supabase/migrations/0048_loan_repayment_status_constraint.sql");
  has(migration48, "and pg_get_constraintdef(c.oid) not like '%awaiting_transfer%'",
    "0048 identifies a stale status check by its DEFINITION, because a guard on the name only proves a constraint exists, not that it permits the states this flow writes");
  has(migration48, "execute format('alter table loan_repayments drop constraint %I', stale.conname);",
    "0048 drops the stale check by the name the catalog reports, so a differently-named one is caught too");
  has(migration48, "and pg_get_constraintdef(c.oid) like '%status%'",
    "0048 only ever touches status checks, leaving the amount, method and receipt_type constraints alone");
  has(migration48, "check (status in ('awaiting_transfer', 'pending', 'awaiting_approval', 'paid', 'rejected', 'expired'));",
    "0048 leaves the six states this flow and the Monify flow write");
  has(migration48, "update loan_repayments set status = 'pending'\n     where status not in",
    "0048 normalises unexpected rows before constraining, so an 'overdue' row written under the old list cannot fail the deploy");
  has(migration48, "a guard on a constraint's NAME only proves a",
    "the trap is written down where the next person adding a constraint will read it");
  hasNot(migration47, "alter table loan_repayments enable row level security",
    "0047 does not re-enable RLS: production already has it on with two policies, and re-declaring it here would hide that from the next reader");
  hasNot(migration47, "revoke",
    "0047 does not touch grants, which migration 0005 already settled");

  // `settingsLib` was read once earlier in this scope; the same file is reused here.
  has(settingsLib, 'export const DEFAULT_LOAN_REPAYMENT_BANK_NAME = "Moniepoint MFB";',
    "the code's fallback bank matches the column default");
  has(settingsLib, 'export const DEFAULT_LOAN_REPAYMENT_ACCOUNT_NAME = "QUINTESSENCE ICT HUB";',
    "the code's fallback account name matches the column default");
  has(settingsLib, 'export const DEFAULT_LOAN_REPAYMENT_ACCOUNT_NUMBER = "6766420602";',
    "the code's fallback account number matches the column default");
  has(settingsLib, 'String(row.loan_repayment_account_number ?? "").replace(/\\D/g, "")',
    "the account number is reduced to digits on load, so a stray space cannot be rendered to a borrower about to type it into a bank app");

  has(transfer, "export const LOAN_TRANSFER_WINDOW_MINUTES = 20;",
    "the payment window is 20 minutes and named in one place");
  has(transfer, "now() + make_interval(mins => $9)",
    "the expiry is set by the database from that constant, not by a client-side clock");
  has(transfer, "if (!session.windowClosed) return { session, reused: true };",
    "returning to the page inside the window reuses the session, so a refresh cannot restart the countdown");
  has(transfer, 'if (existing && existing.status === "awaiting_approval") {',
    "a receipt already in for review blocks a new session, so a borrower cannot open a second window on money already submitted");
  has(transfer, "set status = 'expired', updated_at = now()\n        where loan_application_id = $1 and method = 'bank_transfer'\n          and status = 'awaiting_transfer' and expires_at < now()",
    "a window that ran out is marked expired, which is what lets the borrower start again");
  has(transfer, ".filter((view) => view.status !== \"paid\")",
    "the session locks to the next UNPAID instalment");
  has(transfer, "amount: next.outstanding > CENT ? next.outstanding : next.amount,",
    "the locked amount is that instalment's outstanding figure, never the flat monthly payment");
  has(transfer, "if (isUniqueViolation(error)) {",
    "losing the one-open-session race returns the session that won instead of erroring at the borrower");
  has(transfer, "const mime = receiptMime(bytes);",
    "the receipt is checked by magic bytes through the same gate the vendor transfer flow uses, not by its filename");
  has(transfer, "This payment window has closed. Start a new payment session",
    "a receipt cannot be uploaded into a closed window, and the borrower is told what to do instead");
  has(transfer, "where id = $1 and status in ('awaiting_transfer', 'rejected')\n        returning id",
    "the submit is claimed on the row's own status, so two racing uploads cannot both alert staff");
  has(transfer, "status = 'awaiting_approval', review_note = null",
    "submitting moves the row to awaiting approval and clears any earlier rejection reason");
  has(transfer, 'type: "loan_repayment_review",',
    "submitting raises a review notification for staff");
  has(transfer, 'emailTemplate: "loan_repayment_receipt_review",',
    "and a review email");
  has(transfer, "dedupeKey: `loan-transfer:${session.id}:submitted`",
    "the staff alert is deduped per session, so a repeated submit notifies nobody twice");
  has(transfer, "officerPath: \"/agent/loan-repayments\",\n      adminPath: \"/admin/loan-repayments\",",
    "staff are linked to the dedicated review queue, not to the general loan dashboard");
  has(transfer, "if (actor.role === \"super_admin\") return true;",
    "a super administrator may confirm any loan");
  has(transfer, 'return assigned.length > 0 && assigned === (actor.email ?? "").trim().toLowerCase();',
    "anyone else may confirm only a loan naming them as its assigned officer, matched case-insensitively");
  has(transfer, "Only the loan officer assigned to this loan, or a super administrator, can confirm it.",
    "holding an admin role is deliberately not enough to move a borrower's balance");
  has(transfer, 'if (row.status !== "awaiting_approval") {',
    "only a submitted receipt can be confirmed");
  has(transfer, "credit would overpay it. It has most likely already been recorded another way",
    "a credit larger than what the loan still owes is refused, which is what stops one instalment being paid twice through two channels");
  has(transfer, "dedupeReference: row.payment_reference ?? row.id,",
    "the confirmation credits through the shared module using the transfer's own reference");
  has(transfer, "set status = 'rejected', reviewed_at = now(), reviewed_by = $2, review_note = $3",
    "a rejection records who rejected it and why");
  check(
    transfer.split("and ($1::boolean or lower(coalesce(l.agent_assigned, '')) = lower($2))").length - 1 === 2,
    "the review queue AND its badge count are both scoped by the loan's own assigned officer, so neither can widen an officer's view of the book",
  );
  has(transfer, "order by (r.status = 'awaiting_approval') desc, r.submitted_at desc",
    "the queue puts what still needs a decision first");
  hasNot(transfer, "amount: Number(formData",
    "the borrower never supplies an amount: the figure is locked to the instalment");

  const transferAction = read("src/app/actions/loan-transfer.ts");
  has(transferAction, "const user = await requireUser();",
    "opening a session and uploading a receipt both require a signed-in borrower");
  has(transferAction, "const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;",
    "the receipt is capped at 2 MB");
  has(transferAction, 'if (file.size > MAX_RECEIPT_BYTES) throw new Error("The receipt must be no larger than 2 MB.");',
    "and that cap is enforced before the bytes are read, so a declared constant cannot sit unused");
  has(transferAction, "if (!(file instanceof File) || !file.size) {",
    "an empty or missing file is refused rather than stored as a blank receipt");
  has(transferAction, "async function requireLoanReviewer(): Promise<LoanReviewActor> {",
    "reviewing is gated on being loan staff before the per-loan check runs");
  has(transferAction, "actor = await requireLoanReviewer();",
    "and the review action actually calls that gate, so the actor's role can never come from the form");
  hasNot(transferAction, "role: String(form.get(",
    "no action builds an actor from submitted form data");
  has(transferAction, 'if (decision === "approve" && form.get("confirmedCredit") !== "on") {',
    "confirming requires an explicit statement that the credit was checked, because a receipt image can be edited");
  has(transferAction, 'if (decision === "reject" && note.length < 5) {',
    "a rejection requires a reason the borrower can act on");
  has(transferAction, 'revalidatePath("/admin/loan-repayments");\n  revalidatePath("/agent/loan-repayments");',
    "both review queues are revalidated, so a confirmation shows without a manual reload");
  has(transferAction, "Keep the receipt from your bank app: you cannot submit without it.",
    "the borrower is told to keep the receipt at the moment the window opens");
  hasNot(transferAction, 'form.get("amount")',
    "no server action in this flow reads an amount from the form");

  const receiptRoute = read("src/app/api/loan-repayment-receipts/[id]/route.ts");
  has(receiptRoute, 'if (!user) return new Response("Sign in required", { status: 401 });',
    "the receipt route requires a signed-in user");
  has(receiptRoute, "const allowed = user.id === row.user_id || user.role === \"super_admin\" || isAssignedOfficer;",
    "a receipt is visible only to its borrower, the assigned officer and super administrators");
  has(receiptRoute, 'if (!allowed) return new Response("Not found", { status: 404 });',
    "an unauthorised reader gets 404 rather than 403, so the route cannot be used to discover which ids exist");
  has(receiptRoute, '"Content-Disposition": `attachment; filename="loan-repayment-receipt.${extension}"`',
    "the receipt is downloaded, never rendered inline in the app's origin");
  has(receiptRoute, '"Cache-Control": "private, no-store, max-age=0"',
    "a financial document is not cached");
  has(receiptRoute, '"X-Content-Type-Options": "nosniff"', "the browser cannot reinterpret the bytes");
  has(receiptRoute, "\"Content-Security-Policy\": \"default-src \'none\'; sandbox\"",
    "an uploaded file cannot execute anything");
  has(receiptRoute, "and r.method = 'bank_transfer'",
    "the route only ever serves this flow's receipts");

  const repayPage = read("src/app/account/repay-loan/page.tsx");
  has(repayPage, "loadBorrowerTransferSession(user.id, loan.id)",
    "the borrower's page loads their own session, scoped to their user id");
  has(repayPage, "<LoanTransferCountdown expiresAt={session.expiresAt} nowMs={nowMs} />",
    "the page renders the 20-minute countdown");
  has(repayPage, '{session?.status === "awaiting_approval" ? <TransferStatusRefresh /> : null}',
    "the page auto-refreshes only while a receipt waits on a human, so it cannot re-render an amount input underneath someone typing");
  has(repayPage, "{session.bankName}", "the page shows the bank");
  has(repayPage, "{session.accountName}", "the page shows the account name");
  has(repayPage, "{session.accountNumber}", "the page shows the account number");
  has(repayPage, "{formatMoney(session.amount)}",
    "the page shows the locked amount, formatted, and never an input for it");
  has(repayPage, "{session.reference}", "the page shows the narration to type into the bank app");
  has(repayPage, "Keep your receipt and upload it.",
    "the borrower is told to keep the receipt because they must upload it");
  has(repayPage, "<strong>Do not pay a second time.</strong>",
    "a borrower waiting on confirmation is told not to pay again");
  hasNot(repayPage, 'name="amount_to_pay"',
    "the bank-transfer path offers no editable amount: the figure is the instalment's");

  const transferForms = read("src/components/loan-transfer-forms.tsx");
  has(transferForms, "const [clock, setClock] = useState<number>(nowMs);",
    "the countdown starts from the server's clock reading, so the first client paint matches the HTML it replaces");
  has(transferForms, "window.setInterval(() => setClock(Date.now()), 1000)",
    "the window ticks once a second");
  has(transferForms, '<span className="sr-only">',
    "the ticking clock has a screen-reader equivalent rather than being announced every second");
  has(transferForms, "Start a new payment session below. It shows the same instalment and the same amount",
    "the expired state tells the borrower a new session matches money already sent");
  has(transferForms, "Do not transfer a second time.",
    "the expired state warns against paying twice");
  has(transferForms, '<strong>Keep your receipt of payment.</strong> You must upload it to submit',
    "the upload form repeats the instruction to keep the receipt");
  has(transferForms, 'accept="image/png,image/jpeg,application/pdf"',
    "the file picker offers exactly the formats the server accepts");
  has(transferForms, "PNG, JPEG or PDF \u00b7 maximum 2 MB",
    "the size limit is stated before the borrower picks a file, not after a failed upload");
  has(transferForms, "Only you, your assigned loan officer and platform",
    "the borrower is told who can see their receipt");
  has(transferForms, "receipt alone is not proof of credit.",
    "the review form states why the checkbox exists");
  has(transferForms, 'name="confirmedCredit"',
    "the reviewer has to confirm the credit explicitly");
  hasNot(transferForms, 'name="confirmedCredit" className="mt-1" defaultChecked',
    "that checkbox is never pre-ticked: a confirmation nobody made is worse than no confirmation at all");
  has(transfer, "if (result.kind === \"window_closed\") {",
    "the closed-window refusal is raised after the transaction commits, so the write marking the session expired survives it");
  has(transfer, "type Outcome =",
    "refusals inside the transaction are returned as values rather than thrown, because a throw would roll back the expiry mark");

  const reviewQueue = read("src/components/loan-repayment-review.tsx");
  has(reviewQueue, "loadLoanTransferQueue(actor)",
    "the queue renders exactly what the actor is allowed to see");
  has(reviewQueue, "Date.parse(row.submittedAt as string) > Date.parse(row.expiresAt as string)",
    "a receipt submitted after its window closed is flagged to the reviewer");
  has(reviewQueue, "A receipt is not proof of credit, and it can be edited.",
    "the queue says out loud why a receipt does not settle a repayment");
  has(reviewQueue, '<LoanTransferReviewForm repaymentId={row.id} />',
    "each waiting receipt carries its own review form");
  has(reviewQueue, "/api/loan-repayment-receipts/",
    "the reviewer opens the receipt through the guarded route, not a raw column");

  has(read("src/app/admin/loan-repayments/page.tsx"), "const user = await requireAdmin();",
    "the super-admin queue is administrator-gated");
  const agentQueue = read("src/app/agent/loan-repayments/page.tsx");
  has(agentQueue, "const user = await requireUser();", "the officer queue requires a signed-in user");
  has(agentQueue, "if (!getLoanAgentByEmail(user.email)) {\n    redirect(\"/forbidden\");",
    "and the LOAN_AGENTS registry, so the route cannot be reached by any signed-in customer");

  const adminLayout = read("src/app/admin/layout.tsx");
  has(adminLayout, 'href: "/admin/loan-repayments",',
    "the super-admin navigation links the review queue");
  has(adminLayout, 'href: "/agent/loan-repayments",',
    "the officer navigation links their own queue");
  has(adminLayout, "and ($1::boolean or lower(coalesce(l.agent_assigned, '')) = lower($2))) as repayment_reviews",
    "the navigation badge counts only the receipts this person may act on");

  has(email, 'case "loan_repayment_receipt_review":',
    "the staff review email template exists");
  has(email, 'case "loan_repayment_receipt_rejected":',
    "the borrower's rejection email template exists");
  has(email, "A receipt is not proof of credit. Check the exact amount arrived",
    "the staff email says what to check before confirming");
  has(email, "Do not make a second transfer until you have spoken to us.",
    "the rejection email stops a borrower from paying twice in frustration");

  /* ------------------------------------------------------------------------ */
  /* 19. This guard is itself wired into every build gate                      */
  /* ------------------------------------------------------------------------ */

  // A guard that nothing runs is a guard that cannot fail. These assertions are
  // what stop this file from being dropped out of the build while still sitting
  // in the repository looking like coverage.
  const packageJson = read("package.json");
  has(packageJson, '"test:loan-repayments": "tsx scripts/test-loan-repayments.ts"',
    "the guard has its own npm script");
  has(packageJson, '"build": "tsx scripts/test-adsense.ts && tsx scripts/test-compliance.ts && tsx scripts/test-content-quality.ts && tsx scripts/test-loan-repayments.ts && next build"',
    "`npm run build` runs the guard before it produces an artifact");
  has(packageJson, '"vercel-build": "tsx scripts/migrate.ts && tsx scripts/bootstrap-admin.ts && tsx scripts/test-adsense.ts && tsx scripts/test-compliance.ts && tsx scripts/test-content-quality.ts && tsx scripts/test-loan-repayments.ts && next build"',
    "the Vercel build runs the guard, so no deployment can ship without it");
  check(
    packageJson.indexOf("tsx scripts/test-loan-repayments.ts && next build") > -1,
    "the guard runs before `next build` rather than after it, so a failure stops the artifact",
  );
  has(packageJson, '"test": "npm run typecheck && npm run test:adsense && npm run test:compliance && npm run test:content && npm run test:loan-repayments && npm run test:loan-e2e && npm run test:loan-constraints-e2e && npm run test:loan-transfer-e2e && npm run test:loan-minimisation-e2e && npm run test:signup-otp && npm run test:db"',
    "`npm test` includes the guard and all five database walks, ahead of the database checks that need seeded stores");

  /**
   * The database-level walk of the reminder job is deliberately NOT in `build`
   * or `vercel-build`: a deployment must not fail because a database was
   * unreachable at that moment, and this guard's whole value is that it needs
   * nothing but the repository. It is wired into `npm test`, which already
   * requires a database for `test:db`.
   */
  has(packageJson, '"test:loan-e2e": "tsx scripts/test-loan-reminders-e2e.ts"',
    "the database-level reminder test has its own npm script");
  has(packageJson, '"test:loan-transfer-e2e": "tsx scripts/test-loan-transfer-e2e.ts"',
    "the database-level bank-transfer test has its own npm script");
  has(packageJson, '"test:loan-constraints-e2e": "tsx scripts/test-loan-constraints-e2e.ts"',
    "the constraint-divergence test has its own npm script");
  has(packageJson, '"test:signup-otp": "tsx scripts/test-signup-otp.ts"',
    "the signup one-time-code test has its own npm script");
  check(
    packageJson.indexOf("test:loan-minimisation-e2e && npm run test:signup-otp") > 0
      && packageJson.indexOf("test:signup-otp && npm run test:db") > 0,
    "the signup code walk runs with the other database suites and before the seeded-store checks",
  );
  check(
    !/"(?:build|vercel-build)": "[^"]*signup-otp/.test(packageJson),
    "the signup code walk needs a database, so it must never gate a build or a deployment",
  );
  check(
    packageJson.indexOf("test:loan-constraints-e2e && npm run test:loan-transfer-e2e") > 0,
    "the constraint repair is validated before the flow that depends on it",
  );
  const constraintsE2e = read("scripts/test-loan-constraints-e2e.ts");
  has(constraintsE2e, "add constraint loan_repayments_status_check\n       check (status = ANY (ARRAY['pending','paid','overdue']))",
    "the constraint test reproduces production's stale three-state check before repairing it");
  has(constraintsE2e, "loan_repayments_amount_due_check",
    "and reproduces the amount checks production carries that no migration creates");
  has(constraintsE2e, "A local database built from these files has no such constraint",
    "the test records why a PGlite-only run could never have caught this");
  /**
   * The validator reads a migration file and runs it, so it must strip the file's
   * own transaction control. Anchoring that strip to the start of the file
   * silently fails on a file that opens with comments: the opening keyword
   * survives, the closing one is removed, and the migration runs in a transaction
   * nobody commits. Reads on the same pooled connection still see the repair,
   * every assertion passes, and the work is rolled back at exit. That is a test
   * green for the wrong reason, which is worse than a red one. `migrate.ts`
   * shipped this bug for real; see the assertion on it just below.
   */
  has(constraintsE2e, '.replace(/^\\s*(?:begin|commit)\\s*;\\s*$/gim, "");',
    "the validator strips the migration's transaction keywords wherever they sit in the file, not only at the top, so it cannot pass on a rolled-back repair");
  /**
   * `vercel-build` runs `scripts/migrate.ts` against production on every deploy,
   * so its transaction handling is production behaviour and not test scaffolding.
   *
   * Its strip used to be anchored — `^begin;` at the start of the file, `commit;$`
   * at the end. Nearly every migration opens with a comment block, so the opening
   * keyword survived (harmless: Postgres only warns). But 0033 and 0049 also close
   * with a comment footer, so their `commit;` was not at end-of-file and survived
   * too — and a surviving inner COMMIT ends the wrapper transaction in the middle
   * of the file. The `schema_migrations` row that records the migration as applied
   * is then inserted outside any transaction. Interrupt the deploy between those
   * two and the schema is changed while the migration stays permanently unrecorded.
   *
   * Asserting the shape of the regex rather than its effect, because the effect is
   * invisible on a machine where the deploy happens to finish.
   */
  const migrate = read("scripts/migrate.ts");
  has(migrate, '.replace(/^\\s*(?:begin|commit)\\s*;\\s*$/gim, "");',
    "migrate.ts strips both transaction keywords globally, so an inner commit cannot end the wrapper transaction before the bookkeeping row is written");
  hasNot(migrate, '.replace(/^\\s*begin\\s*;\\s*/i, "")',
    "the start-anchored strip is gone: it never matched a file that opens with comments");
  hasNot(migrate, '.replace(/\\s*commit\\s*;\\s*$/i, "")',
    "and so is the end-anchored one: it never matched a file that closes with a comment footer");

  has(constraintsE2e, "the database is left with the six-state check",
    "and it restores the constraint at the end, so a failure here cannot surface as an unrelated insert violation in the next test");
  check(
    packageJson.indexOf("test:loan-transfer-e2e && npm run test:loan-minimisation-e2e") > 0,
    "the bank-transfer walk runs before the minimisation walk, which is itself before test:db — test:db fails on unseeded local stores and would mask every result after it",
  );
  const transferE2e = read("scripts/test-loan-transfer-e2e.ts");
  has(transferE2e, "startLoanTransferSession(", "the database-level test drives the real session opener");
  has(transferE2e, "submitLoanTransferReceipt(", "it drives the real receipt upload");
  has(transferE2e, "reviewLoanTransfer(", "it drives the real confirmation");
  has(transferE2e, "delete from loan_repayments",
    "it starts from a clean slate, so it cannot pass on a previous run's leftovers");
  has(transferE2e, "the database refuses a second open bank-transfer session on the same loan",
    "it proves the one-open-session unique index actually rejects a duplicate, rather than trusting the application check");
  has(transferE2e, "an unassigned admin is refused at the database boundary too",
    "it proves review authority is enforced in the module, not only in the server action");
  has(transferE2e, "would overpay it",
    "it proves a credit larger than the loan's remaining balance is refused");
  has(transferE2e, "at \u20a6220,000 \u2014 not the flat \u20a620,000 monthly figure",
    "it proves the locked amount follows the plan's balloon instalment, not the flat monthly figure");
  hasNot(packageJson, '"build": "tsx scripts/test-adsense.ts && tsx scripts/test-compliance.ts && tsx scripts/test-content-quality.ts && tsx scripts/test-loan-repayments.ts && npm run test:loan-e2e',
    "the build gate stays filesystem-only, so it cannot fail on an unreachable database");
  const e2e = read("scripts/test-loan-reminders-e2e.ts");
  check(e2e.length > 0, "the database-level reminder test is present");
  has(e2e, "runLoanRepaymentReminders(", "the database-level test drives the real reminder job");
  has(e2e, "delete from email_logs where to_email like",
    "the database-level test starts from a clean slate, so it cannot pass on a previous run's leftovers");

  const workflow = read(".github/workflows/loan-repayment-guard.yml");
  has(workflow, "run: npm run test:loan-repayments", "CI runs the guard");
  has(workflow, "on:\n  pull_request:\n  push:\n    branches: [main]",
    "CI runs the guard on every pull request and every push to main");
  has(workflow, "- run: npm ci --no-audit --no-fund",
    "CI installs dependencies before running the guard");

  // The daily cron that actually sends the reminders is declared in two places,
  // and both call the same endpoint the loan job was added to.
  const cronWorkflow = read(".github/workflows/cron.yml");
  has(cronWorkflow, "/api/cron/subscriptions",
    "the GitHub Actions cron calls the endpoint the loan reminder job runs from");
  has(read("vercel.json"), '"path": "/api/cron/subscriptions"',
    "the Vercel cron calls the same endpoint, so the job runs whichever trigger is configured");

  /* ------------------------------------------------------------------------ */
  /* 20. Every page the officer's own navigation advertises is reachable       */
  /* ------------------------------------------------------------------------ */
  // Middleware confines a registered loan officer who is not a super admin to
  // LOAN_AGENT_ALLOWED_PATHS. That list once omitted /agent/loan-repayments, so
  // the officer's own "Repayment Receipts" nav item — badge counting receipts
  // waiting on them — bounced them straight back to /agent/loans. No receipt could
  // be opened and no payment could be confirmed. Every guard above still passed,
  // because the page, the queue component, the receipt route and the review action
  // were all correct: the block lived in a file none of them asserted on.
  //
  // So derive the destinations from the layout and require middleware to permit
  // each one. A page must never be offered to an officer who is then refused it.
  const agentLayout = read("src/app/agent/layout.tsx");
  const middlewareSource = read("src/middleware.ts");

  const navStart = agentLayout.indexOf("const nav: DashboardNavItem[] = [");
  check(navStart >= 0,
    "the officer layout still declares its navigation as `const nav: DashboardNavItem[] = [`");
  const navEnd = agentLayout.indexOf("\n  ];", navStart);
  check(navEnd > navStart, "the officer navigation array is not terminated where this guard expects");
  const navHrefs = [...agentLayout.slice(navStart, navEnd).matchAll(/href:\s*"([^"]+)"/g)].map((m) => m[1]);
  check(navHrefs.length >= 3,
    `expected the officer navigation to declare at least 3 destinations, found ${navHrefs.length}`);
  check(navHrefs.includes("/agent/loan-repayments"),
    "the officer navigation no longer links the repayment receipt queue — the confirmation surface has gone missing");

  const allowStart = middlewareSource.indexOf("const LOAN_AGENT_ALLOWED_PATHS = [");
  check(allowStart >= 0, "middleware still declares LOAN_AGENT_ALLOWED_PATHS");
  const allowEnd = middlewareSource.indexOf("];", allowStart);
  check(allowEnd > allowStart, "LOAN_AGENT_ALLOWED_PATHS is not terminated where this guard expects");
  const allowedPaths = [...middlewareSource.slice(allowStart, allowEnd).matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  for (const href of navHrefs) {
    check(allowedPaths.includes(href),
      `middleware refuses a loan officer the page their own navigation advertises: ${href}`);
  }

  // The receipt itself is served from /api, which the confinement lets through;
  // if that ever changes the download link on the queue becomes a dead end.
  has(middlewareSource, 'if (pathname.startsWith("/api")) return true;',
    "loan officers keep /api access, so the receipt download route survives the confinement");

  // A loan officer holds the `admin` role, and the admin layout applies a second,
  // narrower allowlist. Without this the admin copy of the queue redirects too.
  has(read("src/app/admin/layout.tsx"), '"/admin/loan-repayments",',
    "a loan officer with the admin role can open the admin copy of the repayment queue");

  // The HTTP suite that proves all of this against a running server. It is not
  // part of `build` — a deploy must not depend on a server being reachable — but
  // it must stay present and runnable.
  has(packageJson, '"test:loan-receipt-review-e2e": "tsx scripts/test-loan-receipt-review-e2e.ts"',
    "the officer receipt-review HTTP suite stays wired to an npm script");
  const receiptE2e = read("scripts/test-loan-receipt-review-e2e.ts");
  has(receiptE2e, 'http("/agent/loan-repayments", { cookie: officerCookie })',
    "the HTTP suite signs a real officer in and fetches their repayment queue");
  has(receiptE2e, "receipt.bytes.equals(RECEIPT_PNG_BYTES)",
    "the HTTP suite compares the downloaded receipt byte for byte");
  has(receiptE2e, 'assert.equal(after.reviewed_by, officer.id',
    "the HTTP suite proves the confirmation is stamped with the assigned officer");
  has(receiptE2e, "assert.equal(after.amount_paid, 20000",
    "the HTTP suite proves confirming credits exactly one instalment");

  console.log(
    `PASS: ${assertions} assertions — loan instalments are scheduled from the repayment plan with clamped month arithmetic, `
    + "payments are allocated oldest instalment first and derived from the loan's own paid figure, "
    + "advance and overdue reminders fire once per configured tier and catch up a missed run in a single message, "
    + "the borrower, assigned officer and super admins are each notified in the panel and by email without duplication, "
    + "officer dashboards stay scoped to their own portfolio, "
    + "every countdown renders a whole-day label that stands without JavaScript, "
    + "and a borrower can repay by bank transfer inside a 20-minute window against a locked instalment amount "
    + "that only the assigned officer or a super administrator can confirm after checking the credit",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
