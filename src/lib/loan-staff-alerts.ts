import { systemDb } from "@/lib/db";
import { notify } from "@/lib/notifications";
import { sendEmail } from "@/lib/email";
import { url } from "@/lib/settings";

/**
 * Telling loan staff about loan money.
 *
 * Both things that need to reach a loan officer and the super admins — an
 * instalment reminder, and a borrower's uploaded repayment receipt — need the
 * same recipients reached the same way, so the rules live here once instead of
 * being copied into each caller. They are subtle enough that two copies would
 * not stay identical:
 *
 *   - The assigned officer is an email address on the loan, which may or may not
 *     have a `users` row. With one, they get a panel notification; without one,
 *     email is their only channel, so they still have to be mailed.
 *   - `notify()` mirrors a panel notification to email by itself, but only for
 *     recipients whose role is `admin` or `super_admin`. Mailing those people
 *     again here would send them two copies of the same news, so the explicit
 *     staff email is sent only to officers who are neither.
 *   - An officer who is also a super admin must not be told twice, so one set of
 *     already-notified user ids is threaded through the whole pass.
 *   - The fan-out targets `super_admin` specifically, not every `admin`: the
 *     assigned officer is frequently an admin themselves and has already been
 *     told, and mailing the whole admin role would widen the audience beyond the
 *     people responsible for the loan book.
 *
 * Staff who hold an admin or super_admin role therefore reach their inbox
 * through notify()'s mirror rather than the richer staff template, and their
 * mail is the generic admin copy. That is deliberate, not an oversight:
 *
 *   - The mirrored body is `input.body`, which callers build to name the
 *     borrower, the instalment, the amount, the due date and what is outstanding.
 *     No figure is lost by taking this route.
 *   - Sending the rich template as well would mean two emails per event.
 *   - Suppressing the mirror is not possible anyway: notify() has no opt-out,
 *     and `recoverAdminNotificationEmails()` re-sends a generic copy for any
 *     admin notification in the last 7 days that has no matching email log, so a
 *     suppression flag would be undone by that drain on the next run.
 */

/** The slice of a loan this needs; keeps callers from passing whole rows. */
export interface StaffAlertLoan {
  borrower_name: string;
  borrower_phone?: string | null;
  agent_assigned?: string | null;
  agent_name?: string | null;
}

export interface LoanStaffAlertInput {
  loan: StaffAlertLoan;
  /** Notification `type` recorded in the panel, e.g. `loan_repayment_review`. */
  type: string;
  /**
   * Title without the borrower's name; the borrower is appended here so the
   * notification and the email subject are always the same string.
   */
  title: string;
  /**
   * The whole message in one line: the panel body AND the email intro. Callers
   * must put the real amounts and dates in here, because for admin-role staff
   * this text is the only thing their email will carry.
   */
  body: string;
  /** Pre-rendered heading for the staff email template. */
  heading: string;
  /** Selects the overdue wording of a template that also serves a neutral one. */
  overdue?: boolean;
  /** Amount table appended to the staff email. */
  rows?: Array<[string, string]>;
  /** Staff email template name. */
  emailTemplate: string;
  /** Where the officer's notification and email link, e.g. `/agent/loans`. */
  officerPath: string;
  /** Where a super admin's notification links, e.g. `/admin/loans`. */
  adminPath: string;
  /**
   * Prefix that makes every dedupe key unique to this event. Include whatever
   * distinguishes one send from the next — the instalment id and the reminder
   * tier, or the repayment id — so a repeated run cannot double-email and two
   * different events cannot collide.
   */
  dedupeKey: string;
  /**
   * User ids already told about this event. Mutated in place so a caller can
   * pass one set through a whole run and never tell the same person twice.
   */
  notifiedUserIds?: Set<string>;
}

export interface LoanStaffAlertResult {
  officerNotifications: number;
  adminNotifications: number;
  /** Staff mailed explicitly, i.e. not counting notify()'s own admin mirror. */
  staffEmails: number;
}

export async function alertLoanStaff(input: LoanStaffAlertInput): Promise<LoanStaffAlertResult> {
  const { loan } = input;
  const notifiedUserIds = input.notifiedUserIds ?? new Set<string>();
  const result: LoanStaffAlertResult = {
    officerNotifications: 0,
    adminNotifications: 0,
    staffEmails: 0,
  };

  const title = `${input.title} — ${loan.borrower_name}`;
  const rows = input.rows ?? [];
  const emailData = (name: string, link: string) => ({
    name,
    subject: title,
    heading: input.heading,
    message: input.body,
    overdue: input.overdue === true,
    borrowerName: loan.borrower_name,
    borrowerPhone: loan.borrower_phone ?? "",
    rows,
    link,
  });

  /* 1) The assigned loan officer. */
  const officerEmail = (loan.agent_assigned ?? "").trim().toLowerCase();
  if (officerEmail) {
    const officer = await systemDb.maybeOne<{ id: string; email: string; role: string }>(
      `select id, email, role from users where lower(email) = $1 and status = 'active' limit 1`,
      [officerEmail],
    );
    if (officer && !notifiedUserIds.has(officer.id)) {
      await notify({
        userId: officer.id,
        type: input.type,
        title,
        body: input.body,
        actionUrl: input.officerPath,
        dedupeKey: `${input.dedupeKey}:officer:${officer.id}`,
      });
      notifiedUserIds.add(officer.id);
      result.officerNotifications += 1;
      // notify() mirrors to email only for admin/super_admin recipients.
      if (!["admin", "super_admin"].includes(officer.role)) {
        await sendEmail({
          to: officer.email,
          template: input.emailTemplate,
          dedupeKey: `${input.dedupeKey}:officer-email:${officer.id}`,
          data: emailData(loan.agent_name || officer.email, url(input.officerPath)),
        });
        result.staffEmails += 1;
      }
    } else if (!officer) {
      // An officer listed in LOAN_AGENTS without a user row still gets mail;
      // there is no panel to notify.
      await sendEmail({
        to: officerEmail,
        template: input.emailTemplate,
        dedupeKey: `${input.dedupeKey}:officer-email:unregistered`,
        data: emailData(loan.agent_name || officerEmail, url(input.officerPath)),
      });
      result.staffEmails += 1;
    }
  }

  /* 2) Super admins. */
  const superAdmins = await systemDb.query<{ id: string; email: string }>(
    `select id, email from users where role = 'super_admin' and status = 'active'`,
  );
  for (const admin of superAdmins) {
    if (notifiedUserIds.has(admin.id)) continue;
    await notify({
      userId: admin.id,
      type: input.type,
      title,
      body: input.body,
      // notify() turns this path into an absolute link for the email copy.
      actionUrl: input.adminPath,
      dedupeKey: `${input.dedupeKey}:admin:${admin.id}`,
    });
    notifiedUserIds.add(admin.id);
    result.adminNotifications += 1;
  }

  return result;
}
