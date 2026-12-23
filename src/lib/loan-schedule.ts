/**
 * Loan repayment schedule arithmetic.
 *
 * Import-free by design. `scripts/test-loan-repayments.ts` loads this module
 * straight from the filesystem to assert the due-date, allocation and
 * reminder-staging maths without a database, an environment or Next.js. Adding
 * an import that pulls in `next/cache`, the db client or settings would break
 * that guard, so keep every dependency out.
 *
 * Two rules the rest of the loan feature relies on:
 *
 * 1. **Dates are calendar days, compared in UTC.** `due_date` is a `date`
 *    column, so "days until due" must not shift with the server's timezone.
 *    Lagos is UTC+1; a naive `new Date("2026-12-30") < new Date()` comparison
 *    would call an instalment overdue a day early.
 *
 *    This is why the helpers below are *not* the same-named ones in
 *    `src/lib/utils.ts`, and why they must not be "simplified" into them.
 *    `utils.daysBetween` uses `Math.ceil` on two live instants and
 *    `utils.addDays` uses local `setDate`; both are correct for the
 *    `expires_at` timestamptz values the subscription card counts down, and
 *    both give off-by-one answers for a midnight-anchored `date` depending on
 *    the hour the cron happens to run. Loan instalments need whole calendar
 *    days, so they get their own.
 *
 * 2. **Month arithmetic clamps, it does not overflow.** JavaScript's
 *    `setMonth()` turns 30 November + 3 months into 2 March, because February
 *    has no 30th and the excess spills forward. Postgres clamps the same
 *    addition to 28 February. A borrower told "instalment 3 is due three months
 *    after 30 November" expects the end of February, not the start of March, so
 *    `addMonths()` below clamps and the SQL materialisation matches it.
 */

export interface ScheduleEntry {
  installment: number;
  due_offset_months: number;
  amount: number;
  description: string;
}

export interface PlannedInstalment {
  number: number;
  dueDate: string;
  amount: number;
  description: string;
}

export interface AllocatedInstalment extends PlannedInstalment {
  allocated: number;
  outstanding: number;
}

export type InstalmentStatus =
  | "paid"
  | "part_paid"
  | "overdue"
  | "due_today"
  | "upcoming";

/** Half a kobo: the tolerance below which two money values are the same. */
const CENT = 0.005;

export function round2(value: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** `2026-12-30` — the storage and comparison format for every due date here. */
export function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Midnight UTC on the given calendar day, whatever shape it arrived in. */
export function dayStart(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const text = String(value).trim();
  if (!text) return null;
  const isoOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (isoOnly) {
    return new Date(Date.UTC(Number(isoOnly[1]), Number(isoOnly[2]) - 1, Number(isoOnly[3])));
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime())
    ? null
    : new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
}

/** Whole calendar days from `from` to `to`. Negative when `to` is earlier. */
export function daysBetween(from: string | Date, to: string | Date): number {
  const a = dayStart(from);
  const b = dayStart(to);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/**
 * Add calendar months, clamping to the last day of the target month.
 * 30 Nov + 3 months → 28 Feb (29 Feb in a leap year), never 2 Mar.
 */
export function addMonths(value: string | Date, months: number): string {
  const base = dayStart(value);
  if (!base) return "";
  const shift = Number.isFinite(Number(months)) ? Math.trunc(Number(months)) : 0;
  const day = base.getUTCDate();
  const target = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + shift, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return isoDate(target);
}

/** Add whole days, for daily/weekly/bi-weekly plans. */
export function addDays(value: string | Date, days: number): string {
  const base = dayStart(value);
  if (!base) return "";
  const shift = Number.isFinite(Number(days)) ? Math.trunc(Number(days)) : 0;
  base.setUTCDate(base.getUTCDate() + shift);
  return isoDate(base);
}

/**
 * Read `loan_applications.repayment_schedule`, which arrives as a jsonb array,
 * as its text encoding, or as null on applications assessed before the plan was
 * recorded. Anything unparseable yields an empty plan rather than throwing
 * inside a dashboard render.
 */
export function parseRepaymentSchedule(raw: unknown): ScheduleEntry[] {
  let value = raw;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return [];
    try {
      value = JSON.parse(text);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(value)) return [];
  const entries: ScheduleEntry[] = [];
  value.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const row = item as Record<string, unknown>;
    const amount = round2(Number(row.amount));
    if (!Number.isFinite(amount) || amount <= 0) return;
    const number = Number(row.installment ?? index + 1);
    entries.push({
      installment: Number.isFinite(number) && number > 0 ? Math.trunc(number) : index + 1,
      due_offset_months: Number(row.due_offset_months ?? index + 1),
      amount,
      description: typeof row.description === "string" ? row.description : "",
    });
  });
  return entries;
}

export interface PlanInput {
  /** The recorded plan, if the application has one. */
  schedule?: unknown;
  /** First day of repayment; `repayment_start_date` or the disbursement date. */
  anchorDate: string | Date | null;
  /** `repayment_frequency` — used only when no schedule was recorded. */
  repaymentFrequency?: string | null;
  /** `duration_months` — used only when no schedule was recorded. */
  durationMonths?: number | null;
  /** `monthly_repayment_amount` — used only when no schedule was recorded. */
  monthlyAmount?: number | null;
  /** Outstanding total — used only to split a synthesised final instalment. */
  totalRepayable?: number | null;
}

/** Days between instalments for the non-monthly cadences. */
function frequencyDays(frequency: string | null | undefined): number | null {
  const normalised = (frequency ?? "").trim().toLowerCase();
  if (normalised === "daily") return 1;
  if (normalised === "weekly") return 7;
  if (normalised === "bi-weekly" || normalised === "biweekly") return 14;
  return null;
}

/**
 * Turn a repayment plan into dated instalments.
 *
 * A recorded `repayment_schedule` wins: it is the plan the borrower was shown
 * and agreed to, and its `due_offset_months` are counted from the repayment
 * start date. When an application predates the schedule (or was assessed
 * without one) the plan is synthesised from duration, cadence and the monthly
 * amount so older loans still get instalment-level monitoring.
 */
export function planInstalments(input: PlanInput): PlannedInstalment[] {
  const anchor = dayStart(input.anchorDate);
  if (!anchor) return [];
  const anchorIso = isoDate(anchor);

  const entries = parseRepaymentSchedule(input.schedule);
  if (entries.length > 0) {
    return entries
      .slice()
      .sort((a, b) => a.installment - b.installment || a.due_offset_months - b.due_offset_months)
      .map((entry, index) => ({
        number: entry.installment || index + 1,
        dueDate: addMonths(anchorIso, entry.due_offset_months),
        amount: entry.amount,
        description: entry.description,
      }))
      .filter((instalment) => Boolean(instalment.dueDate));
  }

  const months = Math.max(1, Math.trunc(Number(input.durationMonths) || 1));
  const stepDays = frequencyDays(input.repaymentFrequency);
  const monthly = round2(Number(input.monthlyAmount));
  const total = round2(Number(input.totalRepayable));

  // A monthly plan with no recorded amount falls back to splitting the
  // outstanding total evenly, which is what the pure-loan terms describe.
  const perInstalment =
    monthly > 0
      ? monthly
      : stepDays === null && total > 0
        ? round2(total / months)
        : 0;
  if (perInstalment <= 0) return [];

  const instalments: PlannedInstalment[] = [];
  let cursor = anchorIso;
  for (let i = 1; i <= months; i++) {
    cursor = stepDays === null ? addMonths(anchorIso, i) : addDays(cursor, stepDays);
    if (!cursor) break;
    instalments.push({
      number: i,
      dueDate: cursor,
      amount: perInstalment,
      description: `Instalment ${i} of ${months}`,
    });
  }
  return instalments;
}

/**
 * Apply what the borrower has actually paid against the schedule, oldest due
 * date first.
 *
 * Allocation is derived from `loan_applications.amount_paid` rather than stored
 * per instalment. Repayments arrive through Monify in whatever amount the
 * borrower chose — the checkout accepts any figure up to the outstanding
 * balance — so a second stored total would be a second thing to keep in sync
 * and a second thing that could drift. Deriving it means an instalment can
 * never disagree with the loan's own paid figure.
 */
export function allocatePayments(
  instalments: PlannedInstalment[],
  amountPaid: number,
): AllocatedInstalment[] {
  let remaining = Math.max(0, round2(Number(amountPaid)));
  const ordered = instalments
    .map((instalment, index) => ({ instalment, index }))
    .sort(
      (a, b) =>
        a.instalment.dueDate.localeCompare(b.instalment.dueDate) ||
        a.instalment.number - b.instalment.number ||
        a.index - b.index,
    );

  const allocated = new Map<number, number>();
  for (const { instalment, index } of ordered) {
    const due = round2(instalment.amount);
    const take = Math.min(due, remaining);
    remaining = round2(remaining - take);
    allocated.set(index, take);
  }

  return instalments.map((instalment, index) => {
    const due = round2(instalment.amount);
    const take = allocated.get(index) ?? 0;
    return { ...instalment, amount: due, allocated: take, outstanding: round2(due - take) };
  });
}

/** Paid when everything owed on this instalment has been received, to the kobo. */
export function isInstalmentPaid(instalment: AllocatedInstalment): boolean {
  return round2(instalment.outstanding) <= CENT;
}

/**
 * Where an instalment stands today.
 *
 * `overdue` outranks `part_paid`: a borrower who paid ₦5,000 of a ₦20,000
 * instalment that fell due last week is behind, and that is what staff need to
 * see. `due_today` is separate from `upcoming` because it is the last day a
 * payment can arrive without becoming a default under clause 7 of the terms.
 */
export function instalmentStatus(
  instalment: AllocatedInstalment,
  today: string | Date,
): InstalmentStatus {
  if (isInstalmentPaid(instalment)) return "paid";
  const days = daysBetween(today, instalment.dueDate);
  if (days < 0) return "overdue";
  if (days === 0) return "due_today";
  if (round2(instalment.allocated) > CENT) return "part_paid";
  return "upcoming";
}

/** The first instalment that still owes money, in due-date order. */
export function nextOutstanding(
  instalments: AllocatedInstalment[],
  today: string | Date,
): { instalment: AllocatedInstalment; status: InstalmentStatus; daysUntilDue: number } | null {
  const open = instalments
    .slice()
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.number - b.number)
    .find((instalment) => !isInstalmentPaid(instalment));
  if (!open) return null;
  return {
    instalment: open,
    status: instalmentStatus(open, today),
    daysUntilDue: daysBetween(today, open.dueDate),
  };
}

/**
 * Clean a configured reminder tier list.
 *
 * Administrators type these into a text field, so the value can arrive as
 * `null`, `"7, 3, 1"`, `[7, 3, 1]`, or `[7, 7, -2, 0, "3"]`. Anything that is
 * not a positive whole number of days is dropped, duplicates collapse, and the
 * result is sorted so staging maths can rely on the order.
 */
export function normaliseReminderDays(raw: unknown, fallback: number[]): number[] {
  let values: unknown[] = [];
  if (Array.isArray(raw)) {
    values = raw;
  } else if (typeof raw === "string" && raw.trim()) {
    values = raw.split(/[,\s]+/);
  }
  const cleaned = values
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => Math.trunc(value));
  const unique = [...new Set(cleaned)];
  return unique.length > 0 ? unique.sort((a, b) => a - b) : [...fallback].sort((a, b) => a - b);
}

export const DEFAULT_ADVANCE_REMINDER_DAYS = [1, 3, 7];
export const DEFAULT_OVERDUE_REMINDER_DAYS = [1, 7, 14, 30];

/**
 * How many advance reminders should have fired by now.
 *
 * Tiers count days *before* the due date, so a tier applies once the remaining
 * days have fallen to it or below: with tiers [1, 3, 7] and 5 days left, only
 * the 7-day tier has been reached, giving stage 1.
 *
 * The stage is a count, not a flag, and the caller only sends when the stored
 * stage is *behind* the target. That makes the job idempotent — running it
 * twice on the same day sends one email, not two — and it makes a missed run
 * self-correcting: if the cron did not fire on day 7 and next runs on day 2,
 * the target is still 2 (the 7- and 3-day tiers) and exactly one catch-up
 * reminder goes out instead of a burst of two.
 */
export function advanceReminderStage(
  tiers: number[],
  daysUntilDue: number,
  currentStage: number,
): number {
  if (daysUntilDue < 0) return currentStage;
  const sorted = normaliseReminderDays(tiers, DEFAULT_ADVANCE_REMINDER_DAYS);
  const target = sorted.filter((days) => daysUntilDue <= days).length;
  return Math.max(0, Math.trunc(Number(currentStage) || 0), target);
}

/**
 * How many overdue reminders should have fired by now.
 *
 * The mirror image of `advanceReminderStage`: tiers count days *after* the due
 * date, so a tier applies once the overdue count has reached it. With tiers
 * [1, 7, 14, 30], day 1 overdue is stage 1, day 9 is stage 2, day 40 is stage 4
 * — and it stops at 4, because an endless daily demand email is harassment,
 * not monitoring.
 */
export function overdueReminderStage(
  tiers: number[],
  daysOverdue: number,
  currentStage: number,
): number {
  if (daysOverdue <= 0) return currentStage;
  const sorted = normaliseReminderDays(tiers, DEFAULT_OVERDUE_REMINDER_DAYS);
  const target = sorted.filter((days) => daysOverdue >= days).length;
  return Math.max(0, Math.trunc(Number(currentStage) || 0), target);
}

/**
 * Which tier a stage number corresponds to, for wording the email.
 *
 * The two directions index the sorted list from opposite ends, which is easy to
 * get wrong and produces a confidently incorrect subject line:
 *
 * - Advance tiers fire **largest first** — 7 days out, then 3, then 1 — so
 *   stage 1 is the 7-day reminder and stage 3 the 1-day one. Index descending.
 * - Overdue tiers fire **smallest first** — 1 day late, then 7, then 14 — so
 *   stage 1 is the 1-day escalation. Index ascending.
 *
 * Both stage counters are defined by how many tiers have been crossed, so the
 * stage always names the tier that fired most recently.
 */
export function advanceTierDays(tiers: number[], stage: number): number | null {
  const sorted = normaliseReminderDays(tiers, DEFAULT_ADVANCE_REMINDER_DAYS).sort((a, b) => b - a);
  const index = Math.trunc(Number(stage) || 0) - 1;
  return index >= 0 && index < sorted.length ? sorted[index] : null;
}

export function overdueTierDays(tiers: number[], stage: number): number | null {
  const sorted = normaliseReminderDays(tiers, DEFAULT_OVERDUE_REMINDER_DAYS);
  const index = Math.trunc(Number(stage) || 0) - 1;
  return index >= 0 && index < sorted.length ? sorted[index] : null;
}

export interface CountdownParts {
  /** Signed milliseconds to the due date; negative once it has passed. */
  totalMs: number;
  overdue: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Whole calendar days, matching `daysBetween` — what the dashboards show. */
  calendarDays: number;
}

/**
 * Break the distance to a due date into day/hour/minute/second parts.
 *
 * Takes `nowMs` rather than reading the clock so the countdown is a pure
 * function the guard can assert at exact instants. The due date is the *end* of
 * that calendar day in UTC: an instalment due on 30 December is not overdue at
 * 09:00 on 30 December.
 */
export function countdownParts(nowMs: number, dueDate: string | Date): CountdownParts {
  const start = dayStart(dueDate);
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  if (!start) {
    return { totalMs: 0, overdue: false, days: 0, hours: 0, minutes: 0, seconds: 0, calendarDays: 0 };
  }
  const endOfDay = start.getTime() + 86_400_000;
  const totalMs = endOfDay - now;
  const overdue = totalMs <= 0;
  const absolute = Math.abs(totalMs);
  const seconds = Math.floor(absolute / 1000) % 60;
  const minutes = Math.floor(absolute / 60_000) % 60;
  const hours = Math.floor(absolute / 3_600_000) % 24;
  const days = Math.floor(absolute / 86_400_000);
  return {
    totalMs,
    overdue,
    days,
    hours,
    minutes,
    seconds,
    calendarDays: overdue ? -daysBetween(start, new Date(now)) : daysBetween(new Date(now), start),
  };
}

/**
 * The server-rendered countdown text.
 *
 * This exact string is what a crawler, a screen reader and a browser with
 * JavaScript disabled all see, so it has to stand on its own. The client
 * component refines it to a ticking clock after hydration; it never replaces
 * missing information with it.
 */
export function countdownLabel(parts: CountdownParts, dueDate: string | Date): string {
  const date = dayStart(dueDate);
  const when = date ? date.toUTCString().slice(5, 16) : "";
  if (parts.overdue) {
    const days = Math.abs(parts.calendarDays);
    return days <= 0
      ? "Due today"
      : `${days} day${days === 1 ? "" : "s"} overdue`;
  }
  const days = parts.calendarDays;
  if (days <= 0) return "Due today";
  return `${days} day${days === 1 ? "" : "s"} left`;
}
