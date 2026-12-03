begin;

-- Supabase security advisor: rls_disabled_in_public (critical, 28 Nov 2026).
--
-- Every table in the public schema must have Row Level Security enabled:
-- Supabase grants table privileges on public tables to the anon/authenticated
-- roles by default, so a table without RLS is readable, editable and deletable
-- by anyone holding the project's publishable key.
--
-- Known offenders this closes out:
--   * loan_applications, loan_repayments — created by 0037 without RLS.
--   * schema_migrations — bookkeeping table created by scripts/migrate.ts.
--   * any other public table that exists in a deployed project but was not
--     created through this migration chain (e.g. dashboard-created tables).
--
-- Enabling RLS with no policies means anon/authenticated/app_runtime are
-- denied on these tables. That matches the application's data-access design:
-- every query against loan tables and schema_migrations runs through the
-- privileged systemDb / migration-runner connection as the table owner, and
-- table owners bypass RLS (we deliberately do NOT use FORCE). Nothing else in
-- the schema changes, and tables that already have RLS keep their policies.

do $$
declare
  t text;
begin
  for t in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind = 'r'
       and not c.relrowsecurity
     order by c.relname
  loop
    begin
      execute format('alter table public.%I enable row level security', t);
    exception
      when insufficient_privilege then
        raise warning 'could not enable row-level security on public.% (not owned by %)', t, current_user;
    end;
  end loop;
end $$;

commit;
