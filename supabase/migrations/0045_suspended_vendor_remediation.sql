-- ============================================================================
-- 0045 · Allow manually suspended vendors to remediate compliance issues
--
-- Vendors whose storefront is manually suspended (or status = 'suspended')
-- must be able to update their own storefront profile (name, tagline,
-- description, contact info, branding) and edit or delete existing flagged
-- products so admins can review and restore the storefront.
--
-- Operational actions (orders, bookings, quotations, payouts, announcements,
-- customer messages, and creating brand-new products or uploading new product
-- media) remain locked via store_has_vendor_access(store_id), while
-- guard_store_columns() still blocks vendors from altering status,
-- manual_suspension, slug, verification, or rating columns.
-- Expired and rejected stores remain blocked from remediation writes too.
-- ============================================================================

begin;

create or replace function store_can_remediate(p_store uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from stores s
    where s.id = p_store
      and s.status in ('active', 'pending', 'suspended')
  );
$$;

grant execute on function store_can_remediate(uuid) to app_runtime;

drop policy if exists stores_vendor_update on stores;
create policy stores_vendor_update on stores for update to app_runtime
  using (app_is_admin() or (app_owns_store(id) and store_can_remediate(id)))
  with check (app_is_admin() or (app_owns_store(id) and store_can_remediate(id)));

drop policy if exists products_write on products;
drop policy if exists products_insert on products;
drop policy if exists products_update on products;
drop policy if exists products_delete on products;
create policy products_insert on products for insert to app_runtime
  with check (app_is_admin() or (app_owns_store(store_id) and store_has_vendor_access(store_id)));
create policy products_update on products for update to app_runtime
  using (app_is_admin() or (app_owns_store(store_id) and store_can_remediate(store_id)))
  with check (app_is_admin() or (app_owns_store(store_id) and store_can_remediate(store_id)));
create policy products_delete on products for delete to app_runtime
  using (app_is_admin() or (app_owns_store(store_id) and store_can_remediate(store_id)));

drop policy if exists product_images_write on product_images;
drop policy if exists product_images_insert on product_images;
drop policy if exists product_images_update on product_images;
drop policy if exists product_images_delete on product_images;
create policy product_images_insert on product_images for insert to app_runtime
  with check (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_has_vendor_access(p.store_id)))
  ));
create policy product_images_update on product_images for update to app_runtime
  using (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ))
  with check (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ));
create policy product_images_delete on product_images for delete to app_runtime
  using (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ));

drop policy if exists product_variants_write on product_variants;
create policy product_variants_write on product_variants for all to app_runtime
  using (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ))
  with check (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ));

drop policy if exists product_addons_write on product_addons;
create policy product_addons_write on product_addons for all to app_runtime
  using (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ))
  with check (exists (
    select 1 from products p
    where p.id = product_id
      and (app_is_admin() or (app_owns_store(p.store_id) and store_can_remediate(p.store_id)))
  ));

commit;
