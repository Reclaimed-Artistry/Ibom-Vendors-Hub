import { systemDb } from "@/lib/db";
import { sendEmail } from "@/lib/email";
import { notify } from "@/lib/notifications";
import { getSettings, url } from "@/lib/settings";
import { formatDate, formatMoney } from "@/lib/utils";
import {
  advanceReminderStage,
  advanceTierDays,
  allocatePayments,
  daysBetween,
  DEFAULT_ADVANCE_REMINDER_DAYS,
  DEFAULT_OVERDUE_REMINDER_DAYS,
  instalmentStatus,
  isInstalmentPaid,
  isoDate,
  normaliseReminderDays,
  overdueReminderStage,
  overdueTierDays,
  planInstalments,
  type AllocatedInstalment,
} from "@/lib/loan-schedule";

/**
 * Loan repayment monitoring: the instalment ledger, the countdown data the
 * dashboards render, and the reminder job that emails and notifies the
 * borrower, the assigned loan officer and the super admins.
 *
 * The date, allocation and staging maths lives in `src/lib/loan-schedule.ts`,
 * which is import-free so `scripts/test-loan-repayments.ts` can assert it
 * without a database. This module is the part that touches Postgres and mail.
 */

export const LOAN_REMINDER_JOB = "loan-repayment-reminders";

export interface InstalmentRow {
  id: string;
  loan_application_id: string;
  instalment_number: number;
  due_date: string;
  amount_due: number;
  description: string | null;
  advance_stage: number;
  advance_reminder_at: string | null;
  overdue_stage: number;
  overdue_reminder_at: string | null;
  settled_at: string | null;
}

/** An instalment joined with its derived payment position and countdown. */
export interface InstalmentView extends AllocatedInstalment {
  id: string | null;
  status: ReturnType<typeof instalmentStatus>;
  daysUntilDue: number;
  advanceStage: number;
  overdueStage: number;
  settledAt: string | null;
}

export interface OpenLoanRow {
  id: string;
  user_id: string | null;
  borrower_email: string | null;
  borrower_name: string;
  borrower_phone: string | null;
  agent_assigned: string | null;
  agent_name: string | null;
  amount_paid: number;
  total_repayable: number;
  repayment_schedule: unknown;
  repayment_start_date: string | null;
  disbursed_at: string | null;
  money_sent_at: string | null;
  repayment_frequency: string | null;
  duration_months: number | null;
  monthly_repayment_amount: number | null;
  next_payment_due: string | null;
}

const OPEN_LOAN_COLUMNS = `
  select l.id, l.user_id,
         u.email as borrower_email,
         l.full_name as borrower_name,
         l.phone_1 as borrower_phone,
         l.agent_assigned, l.agent_name,
         coalesce(l.amount_paid, 0)::numeric as amount_paid,
         coalesce(l.approved_total_repayable, l.total_repayable, 0)::numeric as total_repayable,
         l.repayment_schedule, l.repayment_start_date, l.disbursed_at, l.money_sent_at,
         l.repayment_frequency, l.duration_months, l.monthly_repayment_amount, l.next_payment_due
    from loan_applications l
    left join users u on u.id = l.user_id`;

/**
 * Loans whose repayment plan is live: money has gone out and the loan is not
 * yet closed. Everything else — pending, approved-but-not-disbursed, rejected,
 * repaid — has no instalments to monitor and must never be reminded on.
 *
 * `agentEmail` restricts the result to one loan officer's portfolio. It exists
 * because the officer dashboard is scoped by `agent_assigned` everywhere else,
 * and a countdown panel that quietly showed another officer's borrowers would
 * leak exactly the data that scoping is there to protect.
 */
export async function loadOpenLoans(agentEmail?: string | null): Promise<OpenLoanRow[]> {
  const scoped = Boolean(agentEmail?.trim());
  return systemDb.query<OpenLoanRow>(
    `${OPEN_LOAN_COLUMNS}
    where l.money_sent = true
      and l.loan_paid_off = false
      and l.status = 'disbursed'
      ${scoped ? "and lower(l.agent_assigned) = lower($1)" : ""}
    order by l.created_at asc`,
    scoped ? [agentEmail!.trim()] : [],
  );
}

export async function loadOpenLoan(applicationId: string): Promise<OpenLoanRow | null> {
  return systemDb.maybeOne<OpenLoanRow>(`${OPEN_LOAN_COLUMNS} where l.id = $1`, [applicationId]);
}

const INSTALMENT_COLUMNS = `
  select id, loan_application_id, instalment_number, due_date, amount_due, description,
         advance_stage, advance_reminder_at, overdue_stage, overdue_reminder_at, settled_at
    from loan_instalments`;

export async function loadInstalmentRows(applicationId: string): Promise<InstalmentRow[]> {
  return systemDb.query<InstalmentRow>(
    `${INSTALMENT_COLUMNS}
    where loan_application_id = $1
    order by due_date asc, instalment_number asc`,
    [applicationId],
  );
}

/**
 * Write the ledger rows for a loan's plan, then read them back.
 *
 * Called at disbursement and again by the reminder job for any open loan that
 * has none, so applications disbursed before migration 0046 — or whose plan was
 * changed after disbursement — acquire a schedule without manual intervention.
 * Idempotent: the unique constraint on (loan, instalment_number) plus
 * `on conflict do nothing` make a repeat run a no-op.
 */
export async function ensureLoanInstalments(loan: OpenLoanRow): Promise<InstalmentRow[]> {
  const existing = await loadInstalmentRows(loan.id);
  if (existing.length > 0) return existing;

  const plan = planInstalments({
    schedule: loan.repayment_schedule,
    anchorDate: loan.repayment_start_date ?? loan.disbursed_at ?? loan.money_sent_at,
    repaymentFrequency: loan.repayment_frequency,
    durationMonths: loan.duration_months,
    monthlyAmount: loan.monthly_repayment_amount,
    totalRepayable: loan.total_repayable,
  });

  for (const instalment of plan) {
    await systemDb.execute(
      `insert into loan_instalments
         (loan_application_id, instalment_number, due_date, amount_due, description)
       values ($1, $2, $3, $4, $5)
       on conflict (loan_application_id, instalment_number) do nothing`,
      [loan.id, instalment.number, instalment.dueDate, instalment.amount, instalment.description || null],
    );
  }
  return loadInstalmentRows(loan.id);
}

/**
 * The full instalment picture for one loan: stored rows, derived payment
 * position, and days until each falls due.
 *
 * `today` is passed in rather than read from the clock so a single run measures
 * every instalment against the same calendar day.
 */
export function buildInstalmentView(
  rows: InstalmentRow[],
  amountPaid: number,
  today: string,
): InstalmentView[] {
  const planned = rows.map((row) => ({
    number: row.instalment_number,
    dueDate: isoDate(new Date(row.due_date)),
    amount: Number(row.amount_due),
    description: row.description ?? "",
  }));
  const allocated = allocatePayments(planned, amountPaid);

  return rows.map((row, index) => {
    const entry = allocated[index];
    const settled = Boolean(row.settled_at);
    return {
      ...entry,
      id: row.id,
      // A settled instalment is paid whatever the allocation says: `settled_at`
      // is stamped when the loan closed, and reclassifying it would reopen
      // reminders on a loan that is finished.
      status: settled ? "paid" : instalmentStatus(entry, today),
      daysUntilDue: daysBetween(today, entry.dueDate),
      advanceStage: Number(row.advance_stage) || 0,
      overdueStage: Number(row.overdue_stage) || 0,
      settledAt: row.settled_at,
    };
  });
}

/**
 * The same instalment view for a loan whose ledger rows do not exist yet —
 * disbursed before migration 0046, or assessed without a recorded plan.
 *
 * Computed in memory with no database write, so a read-only page such as the
 * borrower's own loan list can show real due dates and statuses instead of the
 * relative "Month 1 / Month 2" offsets it showed before. The daily reminder job
 * persists the same rows on its next run.
 */
export function planInstalmentView(
  loan: {
    repayment_schedule: unknown;
    repayment_start_date: string | null;
    disbursed_at: string | null;
    money_sent_at: string | null;
    repayment_frequency: string | null;
    duration_months: number | null;
    monthly_repayment_amount: number | null;
    total_repayable: number | string | null;
    amount_paid: number | string | null;
  },
  today: string,
): InstalmentView[] {
  const planned = planInstalments({
    schedule: loan.repayment_schedule,
    anchorDate: loan.repayment_start_date ?? loan.disbursed_at ?? loan.money_sent_at,
    repaymentFrequency: loan.repayment_frequency,
    durationMonths: loan.duration_months,
    monthlyAmount: loan.monthly_repayment_amount,
    totalRepayable: Number(loan.total_repayable ?? 0),
  });
  return allocatePayments(planned, Number(loan.amount_paid ?? 0)).map((entry) => ({
    ...entry,
    id: null,
    status: instalmentStatus(entry, today),
    daysUntilDue: daysBetween(today, entry.dueDate),
    advanceStage: 0,
    overdueStage: 0,
    settledAt: null,
  }));
}

/** Close out instalments the borrower has now paid in full. */
async function settlePaidInstalments(views: InstalmentView[]): Promise<number> {
  let settled = 0;
  for (const view of views) {
    if (!view.id || view.settledAt || !isInstalmentPaid(view)) continue;
    await systemDb.execute(
      `update loan_instalments set settled_at = now(), updated_at = now() where id = $1 and settled_at is null`,
      [view.id],
    );
    settled += 1;
  }
  return settled;
}

// A `type` alias rather than an `interface`: TypeScript gives object-literal
// type aliases an implicit index signature but not interfaces, and `logActivity`
// takes its `meta` as `Record<string, unknown>`. Declaring this as an interface
// makes every audit-log call site cast the summary.
export type ReminderSummary = {
  enabled: boolean;
  loansScanned: number;
  instalmentsTracked: number;
  instalmentsMaterialised: number;
  instalmentsSettled: number;
  advanceReminders: number;
  overdueReminders: number;
  borrowerEmails: number;
  borrowerNotifications: number;
  officerNotifications: number;
  adminNotifications: number;
  errors: string[];
};

function emptySummary(enabled: boolean): ReminderSummary {
  return {
    enabled,
    loansScanned: 0,
    instalmentsTracked: 0,
    instalmentsMaterialised: 0,
    instalmentsSettled: 0,
    advanceReminders: 0,
    overdueReminders: 0,
    borrowerEmails: 0,
    borrowerNotifications: 0,
    officerNotifications: 0,
    adminNotifications: 0,
    errors: [],
  };
}

/** Everything one reminder email and notification needs, computed once. */
interface ReminderContext {
  loan: OpenLoanRow;
  view: InstalmentView;
  kind: "advance" | "overdue";
  stage: number;
  today: string;
  dueLabel: string;
  amountLabel: string;
  outstandingLabel: string;
  totalPaidLabel: string;
  remainingLabel: string;
  /** Days before the due date (advance) or after it (overdue), for wording. */
  tierDays: number | null;
  daysUntilDue: number;
  subject: string;
  heading: string;
  borrowerMessage: string;
  staffMessage: string;
  notificationTitle: string;
  notificationBody: string;
}

function buildReminderContext(
  loan: OpenLoanRow,
  view: InstalmentView,
  kind: "advance" | "overdue",
  stage: number,
  advanceTiers: number[],
  overdueTiers: number[],
  today: string,
): ReminderContext {
  const dueLabel = formatDate(view.dueDate);
  const amountLabel = formatMoney(view.amount);
  const outstandingLabel = formatMoney(view.outstanding);
  const totalRepayable = Number(loan.total_repayable);
  const amountPaid = Number(loan.amount_paid);
  const totalPaidLabel = formatMoney(amountPaid);
  const remainingLabel = formatMoney(Math.max(0, totalRepayable - amountPaid));
  const tierDays =
    kind === "advance" ? advanceTierDays(advanceTiers, stage) : overdueTierDays(overdueTiers, stage);
  const plan = view.description || `Instalment ${view.number}`;
  const instalmentLabel = `Instalment ${view.number} · ${plan}`;

  const overdueBy = Math.max(0, -daysBetween(today, view.dueDate));
  const dueIn = Math.max(0, daysBetween(today, view.dueDate));

  const advanceSubject =
    dueIn === 0
      ? `Your loan payment is due today · Ibom Vendors Hub`
      : `Your loan payment is due in ${dueIn} day${dueIn === 1 ? "" : "s"} · Ibom Vendors Hub`;
  const overdueSubject = `Overdue: loan instalment ${overdueBy} day${overdueBy === 1 ? "" : "s"} past due · Ibom Vendors Hub`;

  const advanceMessage =
    dueIn === 0
      ? `Your ${plan.toLowerCase()} of ${amountLabel} is due today. Paying before the day ends keeps your loan in good standing.`
      : `Your ${plan.toLowerCase()} of ${amountLabel} is due on ${dueLabel}, in ${dueIn} day${dueIn === 1 ? "" : "s"}.`;
  const overdueMessage = `Your ${plan.toLowerCase()} of ${amountLabel} was due on ${dueLabel} and is now ${overdueBy} day${overdueBy === 1 ? "" : "s"} overdue. ${outstandingLabel} is still outstanding on this instalment.`;

  return {
    loan,
    view,
    kind,
    stage,
    today,
    dueLabel,
    amountLabel,
    outstandingLabel,
    totalPaidLabel,
    remainingLabel,
    tierDays,
    daysUntilDue: daysBetween(today, view.dueDate),
    subject: kind === "advance" ? advanceSubject : overdueSubject,
    heading: kind === "advance" ? (dueIn === 0 ? "Loan payment due today" : "Loan payment coming due") : "Loan instalment overdue",
    borrowerMessage: kind === "advance" ? advanceMessage : overdueMessage,
    staffMessage:
      kind === "advance"
        ? `${loan.borrower_name} has ${instalmentLabel.toLowerCase()} of ${amountLabel} due ${dueIn === 0 ? "today" : `on ${dueLabel} (in ${dueIn} day${dueIn === 1 ? "" : "s"})`}.`
        : `${loan.borrower_name} is ${overdueBy} day${overdueBy === 1 ? "" : "s"} overdue on ${instalmentLabel.toLowerCase()} of ${amountLabel}, due ${dueLabel}. ${outstandingLabel} outstanding on this instalment.`,
    notificationTitle:
      kind === "advance"
        ? dueIn === 0
          ? "Loan instalment due today"
          : `Loan instalment due in ${dueIn} day${dueIn === 1 ? "" : "s"}`
        : `Loan instalment ${overdueBy} day${overdueBy === 1 ? "" : "s"} overdue`,
    notificationBody:
      kind === "advance"
        ? `${instalmentLabel} — ${amountLabel} due ${dueIn === 0 ? "today" : dueLabel}.`
        : `${instalmentLabel} — ${amountLabel} was due ${dueLabel}; ${outstandingLabel} still outstanding.`,
  };
}

/**
 * Deliver one reminder to everyone who should see it.
 *
 * Recipients are the borrower, the assigned loan officer and the super admins —
 * all three on every reminder, by request. Two rules keep that from turning
 * into duplicate mail:
 *
 * - `notify()` already mirrors a notification to email when its recipient holds
 *   the admin or super_admin role. The assigned officer is often an admin
 *   (Festus Udott, the officer on the first live loan, is), so an explicit
 *   officer email is sent only when `notify()` will not have emailed them.
 * - The super-admin fan-out skips anyone already notified as the officer, so an
 *   officer who is also a super admin receives one notification, not two.
 *
 * Every send carries a dedupe key including the instalment id and the stage, so
 * a repeated or concurrent run cannot double-email even if the stored stage
 * write is lost.
 */
async function deliverReminder(
  context: ReminderContext,
  notifiedUserIds: Set<string>,
  summary: ReminderSummary,
): Promise<void> {
  const { loan, view, kind, stage } = context;
  const stageKey = `${kind}:${view.id ?? `${loan.id}-${view.number}`}:stage${stage}`;
  const borrowerLink = url("/account/repay-loan");
  const officerLink = url("/agent/loans");

  const emailRows: Array<[string, string]> = [
    ["Instalment", `${view.number} — ${view.description || "scheduled payment"}`],
    ["Due date", context.dueLabel],
    ["Instalment amount", context.amountLabel],
    ["Outstanding on this instalment", context.outstandingLabel],
    ["Paid to date", context.totalPaidLabel],
    ["Remaining on the loan", context.remainingLabel],
  ];

  // 1) Borrower: in-app notification plus their own email. The borrower holds a
  //    customer or vendor role, so notify() will not mirror this to mail — the
  //    explicit send below is what puts it in their inbox.
  if (loan.user_id) {
    await notify({
      userId: loan.user_id,
      type: kind === "advance" ? "loan_instalment_due" : "loan_instalment_overdue",
      title: context.notificationTitle,
      body: context.notificationBody,
      actionUrl: "/account/repay-loan",
      dedupeKey: `loan-reminder:${stageKey}:borrower`,
    });
    notifiedUserIds.add(loan.user_id);
    summary.borrowerNotifications += 1;
  }
  if (loan.borrower_email) {
    await sendEmail({
      to: loan.borrower_email,
      template: "loan_instalment_reminder",
      dedupeKey: `loan-reminder:${stageKey}:borrower-email`,
      data: {
        name: loan.borrower_name,
        subject: context.subject,
        heading: context.heading,
        message: context.borrowerMessage,
        overdue: kind === "overdue",
        rows: emailRows,
        link: borrowerLink,
      },
    });
    summary.borrowerEmails += 1;
  }

  // 2) Assigned loan officer.
  const officerEmail = (loan.agent_assigned ?? "").trim().toLowerCase();
  if (officerEmail) {
    const officer = await systemDb.maybeOne<{ id: string; email: string; role: string }>(
      `select id, email, role from users where lower(email) = $1 and status = 'active' limit 1`,
      [officerEmail],
    );
    if (officer && !notifiedUserIds.has(officer.id)) {
      await notify({
        userId: officer.id,
        type: kind === "advance" ? "loan_instalment_due" : "loan_instalment_overdue",
        title: `${context.notificationTitle} — ${loan.borrower_name}`,
        body: context.staffMessage,
        actionUrl: "/agent/loans",
        dedupeKey: `loan-reminder:${stageKey}:officer:${officer.id}`,
      });
      notifiedUserIds.add(officer.id);
      summary.officerNotifications += 1;
      // notify() mirrors to email only for admin/super_admin recipients.
      if (!["admin", "super_admin"].includes(officer.role)) {
        await sendEmail({
          to: officer.email,
          template: "loan_instalment_reminder_staff",
          dedupeKey: `loan-reminder:${stageKey}:officer-email:${officer.id}`,
          data: {
            name: loan.agent_name || officer.email,
            subject: `${context.notificationTitle} — ${loan.borrower_name}`,
            heading: context.heading,
            message: context.staffMessage,
            overdue: kind === "overdue",
            borrowerName: loan.borrower_name,
            borrowerPhone: loan.borrower_phone ?? "",
            rows: emailRows,
            link: officerLink,
          },
        });
      }
    } else if (!officer) {
      // An officer listed in LOAN_AGENTS without a user row still gets mail;
      // there is no panel to notify.
      await sendEmail({
        to: officerEmail,
        template: "loan_instalment_reminder_staff",
        dedupeKey: `loan-reminder:${stageKey}:officer-email:unregistered`,
        data: {
          name: loan.agent_name || officerEmail,
          subject: `${context.notificationTitle} — ${loan.borrower_name}`,
          heading: context.heading,
          message: context.staffMessage,
          overdue: kind === "overdue",
          borrowerName: loan.borrower_name,
          borrowerPhone: loan.borrower_phone ?? "",
          rows: emailRows,
          link: officerLink,
        },
      });
    }
  }

  // 3) Super admins. Deliberately super_admin only, not every admin: the
  //    assigned officer is frequently an admin and already received theirs.
  //
  //    Staff who hold an admin or super_admin role reach their inbox through
  //    notify()'s own mirror rather than the richer `loan_instalment_reminder_staff`
  //    template, so their mail is the generic admin copy. That is deliberate, and
  //    worth spelling out because it looks like an oversight:
  //
  //      - The mirrored body is `context.staffMessage`, which already names the
  //        borrower, the instalment, the amount, the due date, how many days late
  //        it is and what is outstanding. No figure is lost.
  //      - Sending the rich template as well would mean two emails per reminder
  //        to the same person.
  //      - Suppressing the mirror is not possible anyway: notify() has no opt-out,
  //        and `recoverAdminNotificationEmails()` re-sends a generic copy for any
  //        admin notification in the last 7 days that has no matching email log.
  //        A suppression flag there would be undone by that drain on the next run.
  //
  //    The rich template is still load-bearing: it is what an assigned officer
  //    without an admin role receives, and what an officer listed in LOAN_AGENTS
  //    with no user row at all receives (there is no panel to notify, so email is
  //    their only channel).
  const superAdmins = await systemDb.query<{ id: string; email: string }>(
    `select id, email from users where role = 'super_admin' and status = 'active'`,
  );
  for (const admin of superAdmins) {
    if (notifiedUserIds.has(admin.id)) continue;
    await notify({
      userId: admin.id,
      type: kind === "advance" ? "loan_instalment_due" : "loan_instalment_overdue",
      title: `${context.notificationTitle} — ${loan.borrower_name}`,
      body: context.staffMessage,
      // notify() turns this path into an absolute link for the email copy.
      actionUrl: "/admin/loans",
      // notify() appends the admin copy recipients and mirrors to email.
      dedupeKey: `loan-reminder:${stageKey}:admin:${admin.id}`,
    });
    notifiedUserIds.add(admin.id);
    summary.adminNotifications += 1;
  }
}

/**
 * Scan every open loan and remind on the instalments that have reached a
 * configured tier.
 *
 * Safe to run as often as the daily cron likes, and safe to run twice in one
 * day: each instalment stores how many advance and overdue tiers have fired,
 * and a reminder is only sent when the stored stage is behind the target stage
 * for today. That also makes a missed run self-correcting — if the cron fails
 * for three days, the next run sends one catch-up reminder rather than the
 * three that were skipped.
 *
 * `today` defaults to the current UTC calendar day and can be passed explicitly
 * for a dry run against a fixed date.
 */
export async function runLoanRepaymentReminders(today: string = isoDate(new Date())): Promise<ReminderSummary> {
  const settings = await getSettings();
  const enabled = settings.loan_reminders_enabled !== false;
  const advanceTiers = normaliseReminderDays(settings.loan_advance_reminder_days, DEFAULT_ADVANCE_REMINDER_DAYS);
  const overdueTiers = normaliseReminderDays(settings.loan_overdue_reminder_days, DEFAULT_OVERDUE_REMINDER_DAYS);
  const summary = emptySummary(enabled);

  const job = await systemDb.maybeOne<{ id: string }>(
    `insert into scheduled_job_runs (job_name, status, details)
     values ($1, 'running', $2::jsonb) returning id`,
    [LOAN_REMINDER_JOB, JSON.stringify({ today, advanceTiers, overdueTiers, enabled })],
  );

  try {
    const loans = await loadOpenLoans();
    summary.loansScanned = loans.length;
    const notifiedUserIds = new Set<string>();

    for (const loan of loans) {
      try {
        const before = await loadInstalmentRows(loan.id);
        const rows = before.length > 0 ? before : await ensureLoanInstalments(loan);
        summary.instalmentsMaterialised += Math.max(0, rows.length - before.length);
        if (rows.length === 0) continue;
        summary.instalmentsTracked += rows.length;

        const views = buildInstalmentView(rows, Number(loan.amount_paid), today);
        summary.instalmentsSettled += await settlePaidInstalments(views);

        // Reminders are the only part gated by the switch. The ledger is still
        // materialised and settled above, so the dashboards keep showing an
        // accurate schedule with automated mail turned off.
        if (!enabled) continue;

        for (const view of views) {
          if (!view.id || view.settledAt || view.status === "paid") continue;

          const daysUntilDue = view.daysUntilDue;
          if (daysUntilDue >= 0) {
            const target = advanceReminderStage(advanceTiers, daysUntilDue, view.advanceStage);
            if (target <= view.advanceStage) continue;
            const context = buildReminderContext(loan, view, "advance", target, advanceTiers, overdueTiers, today);
            await deliverReminder(context, notifiedUserIds, summary);
            await systemDb.execute(
              `update loan_instalments
                  set advance_stage = $2, advance_reminder_at = now(), updated_at = now()
                where id = $1`,
              [view.id, target],
            );
            summary.advanceReminders += 1;
          } else {
            const target = overdueReminderStage(overdueTiers, -daysUntilDue, view.overdueStage);
            if (target <= view.overdueStage) continue;
            const context = buildReminderContext(loan, view, "overdue", target, advanceTiers, overdueTiers, today);
            await deliverReminder(context, notifiedUserIds, summary);
            await systemDb.execute(
              `update loan_instalments
                  set overdue_stage = $2, overdue_reminder_at = now(), updated_at = now()
                where id = $1`,
              [view.id, target],
            );
            summary.overdueReminders += 1;
          }
        }
      } catch (error) {
        // One loan's bad data must not stop the rest of the run.
        summary.errors.push(
          `${loan.borrower_name || loan.id}: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300),
        );
      }
    }

    if (job) {
      await systemDb.execute(
        `update scheduled_job_runs set status = 'success', details = $2::jsonb, finished_at = now() where id = $1`,
        [job.id, JSON.stringify(summary)],
      );
    }
  } catch (error) {
    if (job) {
      await systemDb.execute(
        `update scheduled_job_runs set status = 'failed', details = $2::jsonb, finished_at = now() where id = $1`,
        [job.id, JSON.stringify({ error: error instanceof Error ? error.message : String(error) })],
      );
    }
    throw error;
  }

  return summary;
}

/**
 * The countdown data both dashboards render.
 *
 * Returns every open loan with its instalments, each carrying derived status and
 * whole days until due, plus the loan's own next outstanding instalment. Loans
 * are ordered by the soonest thing that needs attention so the most urgent sits
 * at the top of the panel without the dashboard re-sorting.
 */
export interface LoanCountdown {
  loan: OpenLoanRow;
  instalments: InstalmentView[];
  next: InstalmentView | null;
  nextDaysUntilDue: number | null;
  overdueCount: number;
  outstandingTotal: number;
}

export async function loadLoanCountdowns(agentEmail?: string | null): Promise<LoanCountdown[]> {
  const today = isoDate(new Date());
  const loans = await loadOpenLoans(agentEmail);
  const countdowns: LoanCountdown[] = [];

  for (const loan of loans) {
    // Older loans may have been disbursed before the ledger existed; the
    // dashboards should show their schedule too, so materialise on read.
    const rows = await ensureLoanInstalments(loan);
    if (rows.length === 0) continue;
    const instalments = buildInstalmentView(rows, Number(loan.amount_paid), today);
    const open = instalments.filter((view) => view.status !== "paid");
    const next =
      open.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)[0] ?? null;
    countdowns.push({
      loan,
      instalments,
      next,
      nextDaysUntilDue: next ? next.daysUntilDue : null,
      overdueCount: instalments.filter((view) => view.status === "overdue").length,
      outstandingTotal: instalments.reduce((sum, view) => sum + view.outstanding, 0),
    });
  }

  return countdowns.sort((a, b) => {
    const aDays = a.nextDaysUntilDue ?? Number.POSITIVE_INFINITY;
    const bDays = b.nextDaysUntilDue ?? Number.POSITIVE_INFINITY;
    return aDays - bDays || a.loan.borrower_name.localeCompare(b.loan.borrower_name);
  });
}
