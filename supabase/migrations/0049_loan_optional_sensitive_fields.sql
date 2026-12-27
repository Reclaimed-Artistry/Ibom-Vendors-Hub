-- ============================================================================
-- Ibom Vendors Hub — loan data minimisation and explicit sensitive-data consent
-- ============================================================================
-- Migration 0049: idempotent, applied on every deploy via vercel-build
--
-- WHY THIS EXISTS
--
-- The loan application required, for the applicant AND for both sureties, a
-- town of origin, a religion, a place of worship, a position held in that
-- place of worship, and a church address. Five fields x three people = fifteen
-- compulsory answers, all of them special-category or identity-proxy data
-- under the Nigeria Data Protection Act, and none of them necessary to decide
-- whether someone can repay a loan: creditworthiness comes from the business
-- premises inspection, turnover, identity number, surety reachability and the
-- repayment schedule.
--
-- Compounding it, the sureties' answers were supplied by the applicant, so two
-- data subjects had sensitive personal data recorded about them without ever
-- consenting, and no route to exercise their rights over it.
--
-- WHAT CHANGES
--
--   1. The fifteen columns become nullable. Nothing is deleted; existing
--      applications keep every answer already given. Dropping NOT NULL is the
--      whole of the data change and it is reversible.
--   2. Two columns record the explicit consent that must now precede any
--      answer to them, so "the applicant agreed" is a stored fact rather than
--      an assertion. `sensitive_consent` is stamped at submission time by
--      saveLoanApplicationAction in src/app/actions/loans.ts.
--
-- The form fields keep their labels and stay on the form — a loan officer
-- verifying someone in a rural LGA may still find a worship community the most
-- practical way to locate them. They stop being `required`, they are marked
-- optional on screen, and the server no longer rejects a blank.
--
-- NOTE ON `post_position`: despite the neutral label, the form's own
-- placeholder for it is "e.g. Member, Deacon" — it is a religious position and
-- is treated as sensitive with the rest of the cluster.
-- ============================================================================

begin;

-- --- 1. The fifteen sensitive/identity-proxy answers become optional ---------

alter table if exists loan_applications alter column native_of       drop not null;
alter table if exists loan_applications alter column religion        drop not null;
alter table if exists loan_applications alter column worship_with    drop not null;
alter table if exists loan_applications alter column post_position   drop not null;
alter table if exists loan_applications alter column church_address  drop not null;

alter table if exists loan_applications alter column surety1_native_of      drop not null;
alter table if exists loan_applications alter column surety1_religion       drop not null;
alter table if exists loan_applications alter column surety1_worship_with   drop not null;
alter table if exists loan_applications alter column surety1_post_position  drop not null;
alter table if exists loan_applications alter column surety1_church_address drop not null;

alter table if exists loan_applications alter column surety2_native_of      drop not null;
alter table if exists loan_applications alter column surety2_religion       drop not null;
alter table if exists loan_applications alter column surety2_worship_with   drop not null;
alter table if exists loan_applications alter column surety2_post_position  drop not null;
alter table if exists loan_applications alter column surety2_church_address drop not null;

-- --- 2. Record the explicit consent that now precedes them ------------------
--
-- Default false is deliberate: an application written before this migration
-- was submitted under the old compulsory regime and must not be retroactively
-- marked as consented. The action sets both columns together.

alter table if exists loan_applications
  add column if not exists sensitive_consent boolean not null default false;

alter table if exists loan_applications
  add column if not exists sensitive_consent_at timestamptz;

-- A consent timestamp without the consent flag (or the reverse) is a record
-- that cannot be relied on as evidence, so the two are bound together.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'loan_applications_sensitive_consent_consistent'
  ) then
    alter table loan_applications
      add constraint loan_applications_sensitive_consent_consistent
      check ((sensitive_consent = true) = (sensitive_consent_at is not null));
  end if;
end $$;

comment on column loan_applications.sensitive_consent is
  'Explicit, separately-ticked consent to the optional town-of-origin, religion, worship community, religious position and church address fields, for the applicant and both sureties. Recorded because the NDPA requires special-category processing to rest on demonstrable explicit consent.';

comment on column loan_applications.religion is
  'Optional. Not used to decide eligibility, pricing or approval. See migration 0049.';

commit;

-- ============================================================================
-- Verification (also asserted by scripts/test-compliance.ts against a live
-- database, so a partial apply fails the suite rather than passing silently):
--
--   select column_name, is_nullable
--     from information_schema.columns
--    where table_schema = 'public'
--      and table_name = 'loan_applications'
--      and column_name in ('native_of','religion','worship_with','post_position',
--                          'church_address','surety1_religion','surety2_church_address');
--   -- every row must read YES
--
--   select count(*) from loan_applications
--    where sensitive_consent <> (sensitive_consent_at is not null);
--   -- must be 0
-- ============================================================================
