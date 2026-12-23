-- Bank-transfer loan repayment: platform account, 20-minute payment sessions,
-- receipt upload and staff confirmation.
--
-- Before this, a borrower whose deployment had no working Monify checkout had
-- no way to repay at all: /account/repay-loan showed "Online repayment
-- unavailable — pay through your assigned loan officer" and stopped there. This
-- adds the manual path that path was missing, reusing the shape already proven
-- by `manual_order_payments` (migration 0019) for vendor bank transfers —
-- including its 20-minute window — so the two flows read the same to a payer.
--
-- Deliberately added as columns on `loan_repayments` rather than a second
-- table: a bank transfer IS a repayment, and two tables would give the loan two
-- places where `amount_paid` could be computed from. The Monify flow keeps
-- writing `method = 'monify'` rows exactly as before; nothing about it changes.
begin;

/* -------------------------------------------------------------------------- */
/* 1. The platform's own repayment account                                     */
/* -------------------------------------------------------------------------- */

-- Held in `platform_settings` and editable in Admin → Settings rather than
-- hardcoded, so a changed account number is a settings edit and not a deploy.
-- The defaults are the live account the platform asked for.
alter table platform_settings
  add column if not exists loan_repayment_bank_name text not null default 'Moniepoint MFB',
  add column if not exists loan_repayment_account_name text not null default 'QUINTESSENCE ICT HUB',
  add column if not exists loan_repayment_account_number text not null default '6766420602';

/* -------------------------------------------------------------------------- */
/* 2. Session, receipt and review columns                                      */
/* -------------------------------------------------------------------------- */

alter table loan_repayments
  -- 'monify' for the existing checkout flow, 'bank_transfer' for this one.
  add column if not exists method text not null default 'monify',
  -- Which scheduled instalment this payment covers. The amount is locked to
  -- that instalment's outstanding figure, so the credit always maps to a row of
  -- the plan rather than to an arbitrary sum.
  add column if not exists instalment_number integer,
  -- Snapshot of the account shown to the borrower when the session opened. A
  -- later settings edit must not rewrite the details a past payment was made
  -- against, or a reviewer could no longer tell which account to check.
  add column if not exists bank_name text,
  add column if not exists account_name text,
  add column if not exists account_number text,
  -- End of the 20-minute payment window.
  add column if not exists expires_at timestamptz,
  add column if not exists receipt_data text,
  add column if not exists receipt_type text,
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references users(id),
  add column if not exists review_note text;

/* -------------------------------------------------------------------------- */
/* 3. Constraints                                                              */
/* -------------------------------------------------------------------------- */

-- Added through a DO block, and only after normalising anything unexpected, so
-- re-running this migration — or running it against a database that already
-- holds rows written by an older build — cannot fail the deploy.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'loan_repayments_method_check'
  ) then
    update loan_repayments set method = 'monify' where method is null or method not in ('monify', 'bank_transfer');
    alter table loan_repayments
      add constraint loan_repayments_method_check check (method in ('monify', 'bank_transfer'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'loan_repayments_status_check'
  ) then
    -- 'pending' and 'paid' are the Monify flow's. 'awaiting_transfer' is an open
    -- payment window, 'awaiting_approval' a submitted receipt, 'expired' a
    -- window that ran out and 'rejected' a receipt a reviewer turned down.
    update loan_repayments set status = 'pending'
     where status not in ('awaiting_transfer', 'pending', 'awaiting_approval', 'paid', 'rejected', 'expired');
    alter table loan_repayments
      add constraint loan_repayments_status_check
      check (status in ('awaiting_transfer', 'pending', 'awaiting_approval', 'paid', 'rejected', 'expired'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'loan_repayments_receipt_type_check'
  ) then
    alter table loan_repayments
      add constraint loan_repayments_receipt_type_check
      -- NULL passes a CHECK, so a session with no receipt uploaded yet is valid.
      check (receipt_type in ('image/png', 'image/jpeg', 'application/pdf'));
  end if;
end $$;

/* -------------------------------------------------------------------------- */
/* 4. Indexes                                                                  */
/* -------------------------------------------------------------------------- */

-- The review queue: everything a reviewer has to look at, newest first.
create index if not exists loan_repayments_review_idx
  on loan_repayments(status, submitted_at desc)
  where submitted_at is not null;

-- Finding a loan's current open session when the borrower returns to the page.
create index if not exists loan_repayments_session_idx
  on loan_repayments(loan_application_id, created_at desc)
  where method = 'bank_transfer';

-- One open payment session per loan, enforced by the database rather than by the
-- application checking first.
--
-- Without this a double-click — or two browser tabs — could open two sessions
-- for the same instalment, and a borrower could upload a receipt against each.
-- Confirming both would credit one instalment twice. A partial unique index
-- makes that impossible whichever order the inserts arrive in; the caller turns
-- the violation into "here is the session you already have".
--
-- 'awaiting_transfer' (window still open) and 'awaiting_approval' (receipt in)
-- are the two live states. An expired, rejected or paid row no longer blocks a
-- new session, which is what lets a borrower start again after the 20 minutes
-- run out.
create unique index if not exists loan_repayments_one_open_session
  on loan_repayments(loan_application_id)
  where method = 'bank_transfer' and status in ('awaiting_transfer', 'awaiting_approval');

commit;
