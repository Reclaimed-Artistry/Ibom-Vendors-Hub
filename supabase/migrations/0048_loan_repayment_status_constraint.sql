-- Repair the loan_repayments status CHECK on databases that already carried one.
--
-- Migration 0037 creates `loan_repayments` with `status text not null default
-- 'pending'` and NO check constraint, so on a database built from these files
-- 0047's guard (`if not exists (... conname = 'loan_repayments_status_check')`)
-- finds nothing and adds the full six-state list. That is why every local and CI
-- run of the bank-transfer flow passed.
--
-- Production is not that database. It carries a
--
--   CHECK ((status = ANY (ARRAY['pending','paid','overdue'])))
--
-- under the name `loan_repayments_status_check`, added outside this migration
-- history. 0047's guard matched on the NAME, concluded the constraint was
-- already in place, and skipped the replacement — leaving production with a list
-- that rejects 'awaiting_transfer', 'awaiting_approval', 'rejected' and
-- 'expired'. Every attempt to open a payment session would have failed at the
-- insert, so the whole bank-transfer repayment path was unusable while looking
-- correctly migrated.
--
-- The lesson this file encodes: a guard on a constraint's NAME only proves a
-- constraint exists, not that it says what this migration needs. Match on the
-- definition instead, and drop by the name actually found rather than an assumed
-- one, so a differently-named stale check is caught too.
begin;

do $$
declare
  stale record;
begin
  -- Drop every status check that does not already permit the bank-transfer
  -- states. Identified by definition, not by name, and dropped by the name the
  -- catalog reports, so this works whatever the stale constraint is called and
  -- leaves the amount_due / amount_paid / method / receipt_type checks alone.
  for stale in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'loan_repayments'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%status%'
       and pg_get_constraintdef(c.oid) not like '%awaiting_transfer%'
  loop
    execute format('alter table loan_repayments drop constraint %I', stale.conname);
  end loop;

  if not exists (
    select 1 from pg_constraint c
     where c.conrelid = 'loan_repayments'::regclass
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%awaiting_transfer%'
  ) then
    -- Normalise before constraining, so a row written by an older build cannot
    -- fail the deploy. 'overdue' was permitted by the stale production list and
    -- is not a state this codebase writes, so it folds into 'pending'.
    update loan_repayments set status = 'pending'
     where status not in ('awaiting_transfer', 'pending', 'awaiting_approval', 'paid', 'rejected', 'expired');

    alter table loan_repayments
      add constraint loan_repayments_status_check
      check (status in ('awaiting_transfer', 'pending', 'awaiting_approval', 'paid', 'rejected', 'expired'));
  end if;
end $$;

commit;
