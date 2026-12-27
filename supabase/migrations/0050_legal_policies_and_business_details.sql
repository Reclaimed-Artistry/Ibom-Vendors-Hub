-- Migration 0050: the remaining two legal documents become editable in the
-- database, and the platform gains somewhere to record its registered business
-- identity.
--
-- WHY THE POLICY COLUMNS
-- `terms_markdown` and `privacy_markdown` have existed since the early
-- migrations, so a lawyer's revision of those two can be applied without a
-- deploy while the cookie and refund policies could not. All four documents are
-- now equal: the code holds a complete published default
-- (`src/lib/legal-defaults.ts`), and `src/lib/settings.ts` substitutes the
-- database text only when it is at least 800 characters long — the same guard
-- that stops a stray "TBD" or a half-finished draft from replacing a real
-- policy on a live site.
--
-- WHY THE BUSINESS-DETAIL COLUMNS ARE NULLABLE WITH NO DEFAULT
-- The registered company name, CAC/RC number, street address, tax number and
-- money-lender licence are facts about a legal entity. They are not recorded
-- anywhere in this repository, and inventing plausible-looking values in a
-- migration would publish false registration details on a site that takes loan
-- applications. So every column here defaults to NULL and the footer renders
-- only what has actually been filled in. Until an administrator supplies them,
-- the site publishes what it can prove (trading name, support email, support
-- phone, service region) and no more.
--
-- All statements are idempotent: `vercel-build` runs migrations on every
-- deployment, including previews, and previews share production's database.

-- Both transaction keywords sit on their own line so `scripts/migrate.ts` can
-- strip them and wrap this file, plus its `schema_migrations` bookkeeping row,
-- in one atomic transaction. They are here for a manual `psql -f` run.
begin;

/* -------------------------------------------------------------------------- */
/* 1. The two legal documents that had no database override                    */
/* -------------------------------------------------------------------------- */

alter table platform_settings
  add column if not exists cookie_policy_markdown text,
  add column if not exists refund_policy_markdown text;

/* -------------------------------------------------------------------------- */
/* 2. Registered business identity                                             */
/* -------------------------------------------------------------------------- */

alter table platform_settings
  -- The legal entity that contracts with customers and vendors, as opposed to
  -- the trading name in `platform_name`. They are frequently different.
  add column if not exists registered_business_name text,
  -- Corporate Affairs Commission registration number (RC or BN).
  add column if not exists registration_number text,
  -- Registered street address, the one on the CAC certificate.
  add column if not exists registered_address text,
  -- FIRS tax identification number, where one has been issued.
  add column if not exists tax_identification_number text,
  -- State-issued Money Lenders Licence number, required to lend at interest in
  -- Nigeria. The platform advertises loans at 10% per month, so this either
  -- exists and should be published, or it does not and lending should stop.
  add column if not exists lending_licence_number text,
  -- The authority that issued it, e.g. the Akwa Ibom State Ministry of Justice.
  add column if not exists lending_licence_authority text,
  -- Federal Competition and Consumer Protection Commission registration for
  -- digital lenders, where held.
  add column if not exists fccpc_registration_number text,
  -- Named contact for data-subject requests under the Nigeria Data Protection
  -- Act 2023. A role and an email address, not a person's private details.
  add column if not exists data_protection_officer text;

/* -------------------------------------------------------------------------- */
/* 3. The consent cookie's own row                                              */
/* -------------------------------------------------------------------------- */

-- `platform_settings` is a single-row table keyed on id = 1. Nothing here
-- inserts it: migration 0001 does. This is a no-op guard so a partially
-- migrated database does not fail later on a missing row.
insert into platform_settings (id)
values (1)
on conflict (id) do nothing;

commit;
