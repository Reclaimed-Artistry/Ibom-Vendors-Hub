-- ============================================================================
-- 0046 · Per-instalment loan repayment ledger, reminder staging and config
--
-- Loan repayment was tracked only in aggregate: `amount_paid`, `payment_count`
-- and a single rolling `next_payment_due` advanced by one cadence step whenever
-- a Monify payment verified. That answers "how much has come in" but not "which
-- instalment did they miss", which is the question the repayment plan exists to
-- answer. The plan itself lived only as JSONB on the application
-- (`repayment_schedule`) and was rendered, never acted on.
--
-- This adds a dated instalment ledger so each scheduled payment can be
-- monitored, counted down to on the admin and loan officer dashboards, and
-- reminded on by email and in-app notification.
--
-- `loan_repayments` already carries `reminder_sent` / `reminder_sent_at`
-- (added by 0037) but nothing in the codebase has ever written or read them.
-- They are deliberately left alone rather than adopted: that table is a log of
-- *payment attempts*, one row inserted per Monify checkout and deleted again if
-- the checkout fails to initialise. Pre-creating scheduled rows there would mix
-- "instalment 2 is due on 30 January" with "the borrower opened checkout with
-- reference LR-…", distinguishable only by a null `payment_reference`, and
-- would put rows in the path of the existing
-- `delete … where payment_reference = $1` and `update … where id = $1 and
-- status = 'pending'` statements. A separate ledger is unambiguous.
--
-- What is stored versus derived:
--   stored  — due date, amount, description, and how far reminder staging has
--             progressed. Staging MUST be persisted or every cron run would
--             re-email the borrower.
--   derived — whether an instalment is paid. Allocation is computed from
--             `loan_applications.amount_paid`, oldest due date first, in
--             src/lib/loan-schedule.ts. Repayments arrive in whatever amount
--             the borrower chose (checkout accepts any figure up to the
--             outstanding balance), so a second stored running total per
--             instalment would be a second thing to keep in sync and a second
--             thing that could drift out of agreement with the loan itself.
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Instalment ledger
-- ---------------------------------------------------------------------------

create table if not exists loan_instalments (
  id                     uuid primary key default gen_random_uuid(),
  loan_application_id    uuid not null references loan_applications(id) on delete cascade,
  instalment_number      integer not null check (instalment_number > 0),
  due_date               date not null,
  amount_due             numeric not null default 0 check (amount_due >= 0),
  description            text,

  -- Advance reminders (before the due date). `stage` counts how many
  -- configured tiers have fired, so with tiers [7,3,1] stage 2 means the 7-day
  -- and 3-day reminders are both out and the 1-day one has not been sent yet.
  advance_stage          integer not null default 0,
  advance_reminder_at    timestamptz,

  -- Overdue escalations (after the due date), staged the same way with tiers
  -- such as [1,7,14,30]. Counting tiers rather than repeating on a fixed
  -- interval caps how many demand emails a borrower can receive: an endless
  -- daily email is harassment, not monitoring.
  overdue_stage          integer not null default 0,
  overdue_reminder_at    timestamptz,

  -- Set once the instalment has been settled in full, so the reminder job can
  -- skip it without recomputing allocation for closed instalments.
  settled_at             timestamptz,

  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  -- One row per scheduled payment. Materialisation runs at disbursement and is
  -- retried by the reminder job for older loans, so this must be idempotent.
  constraint loan_instalments_one_per_number unique (loan_application_id, instalment_number)
);

drop trigger if exists loan_instalments_set_updated_at on loan_instalments;
create trigger loan_instalments_set_updated_at before update on loan_instalments
for each row execute function set_updated_at();

-- The reminder job scans open instalments across every loan by due date; the
-- dashboards load one loan's schedule by application.
create index if not exists idx_loan_instalments_due
  on loan_instalments (due_date)
  where settled_at is null;
create index if not exists idx_loan_instalments_loan
  on loan_instalments (loan_application_id, instalment_number);

-- Every query against the loan tables runs through the privileged systemDb
-- connection as table owner, and owners bypass RLS (0039 deliberately does not
-- use FORCE). RLS is enabled with no policies so that anon/authenticated roles
-- holding the publishable key are denied, matching loan_applications and
-- loan_repayments, and so the Supabase rls_disabled_in_public advisor stays
-- clean for a table created after 0039 ran.
alter table loan_instalments enable row level security;

comment on table loan_instalments is
  'One row per scheduled repayment instalment, materialised from loan_applications.repayment_schedule at disbursement. Paid status is derived from amount_paid (oldest due date first), not stored, so an instalment cannot disagree with its loan.';
comment on column loan_instalments.advance_stage is
  'Number of configured advance reminder tiers already sent for this instalment. Persisted so repeated cron runs do not re-email the borrower.';
comment on column loan_instalments.overdue_stage is
  'Number of configured overdue escalation tiers already sent for this instalment.';

-- ---------------------------------------------------------------------------
-- 2. Reminder configuration
--
-- Administrators set these in Platform settings. Mirrors the existing
-- `expiry_reminder_days` pattern used for subscription expiry reminders, except
-- these are surfaced in the settings form: expiry_reminder_days is currently
-- only ever read from its default.
-- ---------------------------------------------------------------------------

alter table platform_settings
  add column if not exists loan_advance_reminder_days integer[] not null default array[7,3,1],
  add column if not exists loan_overdue_reminder_days integer[] not null default array[1,7,14,30],
  add column if not exists loan_reminders_enabled     boolean  not null default true;

comment on column platform_settings.loan_advance_reminder_days is
  'Days before an instalment due date at which to email the borrower, e.g. {7,3,1}. One email per tier, never repeated.';
comment on column platform_settings.loan_overdue_reminder_days is
  'Days after an instalment due date at which to escalate, e.g. {1,7,14,30}. The list length caps total overdue emails per instalment.';
comment on column platform_settings.loan_reminders_enabled is
  'Master switch for automated loan repayment reminders. Off stops borrower, officer and admin reminder mail while dashboards and the ledger keep working.';

-- ---------------------------------------------------------------------------
-- 3. Backfill loans already disbursed
--
-- Due dates are counted from the repayment start date using the plan's own
-- `due_offset_months`. Postgres clamps month addition to the end of the target
-- month (30 Nov + 3 months = 28 Feb), which is what addMonths() in
-- src/lib/loan-schedule.ts implements; JavaScript's setMonth() would instead
-- overflow to 2 Mar. Both paths must agree or the ledger and the reminder job
-- would disagree about when an instalment falls due.
--
-- Casts are regex-guarded: a malformed element in one loan's JSONB must not
-- roll back the whole migration.
-- ---------------------------------------------------------------------------

insert into loan_instalments (loan_application_id, instalment_number, due_date, amount_due, description)
select
  l.id,
  coalesce(
    case when elem ->> 'installment' ~ '^[0-9]+$' then (elem ->> 'installment')::int end,
    ord::int
  ),
  (
    coalesce(l.repayment_start_date, l.disbursed_at::date, l.money_sent_at::date, current_date)
    + make_interval(months => coalesce(
        case when elem ->> 'due_offset_months' ~ '^-?[0-9]+$' then (elem ->> 'due_offset_months')::int end,
        ord::int
      ))
  )::date,
  case when elem ->> 'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (elem ->> 'amount')::numeric else 0 end,
  elem ->> 'description'
from loan_applications l
cross join lateral jsonb_array_elements(l.repayment_schedule) with ordinality as s(elem, ord)
where l.money_sent = true
  and jsonb_typeof(l.repayment_schedule) = 'array'
  -- A zero-amount instalment cannot be owed, reminded or paid; skip it rather
  -- than create a row that is permanently "settled" or permanently overdue.
  and coalesce(case when elem ->> 'amount' ~ '^[0-9]+(\.[0-9]+)?$' then (elem ->> 'amount')::numeric else 0 end, 0) > 0
  -- Never duplicate a schedule that runtime materialisation already wrote.
  and not exists (select 1 from loan_instalments i where i.loan_application_id = l.id)
on conflict (loan_application_id, instalment_number) do nothing;

-- Loans already fully repaid need their instalments closed out, otherwise the
-- reminder job's `settled_at is null` index would keep returning them. The job
-- filters on `loan_paid_off`, but settling here keeps the ledger honest for
-- dashboards that read instalments without joining the loan's paid-off flag.
update loan_instalments i
   set settled_at = coalesce(l.last_payment_date::timestamptz, l.updated_at),
       updated_at = now()
  from loan_applications l
 where l.id = i.loan_application_id
   and l.loan_paid_off = true
   and i.settled_at is null;

commit;
