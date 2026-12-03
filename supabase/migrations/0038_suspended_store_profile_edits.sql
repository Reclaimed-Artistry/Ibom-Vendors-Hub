begin;

-- A manual suspension must not lock vendors out of the very storefront profile
-- they need to fix. Suspension reasons routinely ask for content updates (e.g.
-- rewriting an explicit business description for publisher-policy compliance)
-- before an admin can restore the store, so the owner may update their own
-- stores row while manually suspended.
--
-- Scope of this change (nothing else moves):
--   * store_has_vendor_access() is untouched, so every other vendor write
--     policy (products, media, categories on listings, orders, quotations,
--     bookings, payouts, subdomain requests) stays paused during suspension.
--   * Expired subscriptions and rejected applications still fail the policy
--     below (status not in ('active','pending') and not manually suspended).
--   * Cross-store writes still fail via app_owns_store().
--   * Protected columns stay guarded by the stores_guard_columns trigger.

drop policy if exists stores_vendor_update on stores;
create policy stores_vendor_update on stores for update to app_runtime
  using (
    app_is_admin()
    or (app_owns_store(id) and (
      store_has_vendor_access(id)
      or manual_suspension
      or status = 'suspended'
    ))
  )
  with check (
    app_is_admin()
    or (app_owns_store(id) and (
      store_has_vendor_access(id)
      or manual_suspension
      or status = 'suspended'
    ))
  );

-- Suspension metadata is written only by admins/system (suspendStore /
-- restoreStore). Vendors editing their profile while suspended must not be
-- able to clear the record that documents why their store is offline.
create or replace function guard_store_columns() returns trigger
language plpgsql as $$
declare v_role text := app_current_role();
begin
  if v_role = 'vendor' then
    if new.status is distinct from old.status
       or new.manual_suspension is distinct from old.manual_suspension
       or new.suspension_reason is distinct from old.suspension_reason
       or new.suspended_at is distinct from old.suspended_at
       or new.suspended_by is distinct from old.suspended_by
       or new.is_featured is distinct from old.is_featured
       or new.slug is distinct from old.slug
       or new.access_until is distinct from old.access_until
       or new.approved_at is distinct from old.approved_at
       or new.approved_by is distinct from old.approved_by
       or new.rating_avg is distinct from old.rating_avg
       or new.rating_count is distinct from old.rating_count then
      raise exception 'Vendors cannot modify protected store fields';
    end if;
  end if;
  return new;
end;
$$;

commit;
