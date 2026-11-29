-- ============================================================================
-- Ibom Vendors Hub — Abandoned cart recovery
-- ============================================================================
-- Migration 0033: idempotent, applied on every deploy via vercel-build
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Abandoned carts — track carts that were started but never completed
-- ----------------------------------------------------------------------------
create table if not exists abandoned_carts (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references users(id) on delete set null,
  customer_email text not null,
  customer_name text not null,
  items_json    jsonb not null default '[]'::jsonb,
  subtotal      numeric(14,2) not null default 0,
  currency      text not null default 'NGN',
  checkout_reference text,
  recovered_at  timestamptz,
  recovery_sent boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

drop trigger if exists abandoned_carts_set_updated_at on abandoned_carts;
create trigger abandoned_carts_set_updated_at before update on abandoned_carts
for each row execute function set_updated_at();

create index if not exists abandoned_carts_email_idx on abandoned_carts(customer_email);
create index if not exists abandoned_carts_created_idx on abandoned_carts(created_at);
create index if not exists abandoned_carts_recovery_sent_idx on abandoned_carts(recovery_sent);

-- ----------------------------------------------------------------------------
-- RLS for abandoned_carts: customers see their own, admins see all
-- ----------------------------------------------------------------------------
alter table if exists abandoned_carts enable row level security;

drop policy if exists abandoned_carts_own on abandoned_carts;
drop policy if exists abandoned_carts_admin on abandoned_carts;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated')
     and exists (
       select 1 from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'auth' and p.proname = 'uid'
     ) then
    execute $pol$
      create policy abandoned_carts_own on abandoned_carts
        for all to authenticated
        using (auth.uid() = user_id or user_id is null)
        with check (auth.uid() = user_id or user_id is null)
    $pol$;
    execute $pol$
      create policy abandoned_carts_admin on abandoned_carts
        for all to authenticated
        using (
          exists (select 1 from users where id = auth.uid() and role in ('admin','super_admin'))
        )
        with check (
          exists (select 1 from users where id = auth.uid() and role in ('admin','super_admin'))
        )
    $pol$;
  end if;
end $$;

commit;

-- ============================================================================
-- Notes for the platform owner:
-- - Abandoned cart recovery emails require SMTP to be configured
--   (SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS in Vercel env).
--   Cart tracking works without SMTP; recovery email delivery needs it.
-- ============================================================================
