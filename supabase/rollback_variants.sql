-- =============================================================================
-- Product Variants — rollback.
--
-- Step A (undo part 2, checkout): re-run the place_order block from
--   supabase/migration_skeleton_2_checkout.sql, then
--   drop function if exists public.variants_checkout_ready();
--
-- Step B (undo part 1) ONLY if no order has used a variant yet:
--   select count(*) from public.order_items where variant_id is not null;   -- must be 0
-- If it is not 0, stop after step A and keep the tables: old orders still
-- show their own snapshot either way, and switching every product's
-- variants off restores the old storefront:
--   update public.products set variants_enabled = false, variant_price_from = null where variants_enabled;
-- =============================================================================

-- Step B:
do $$ begin
  if exists (select 1 from public.order_items where variant_id is not null) then
    raise exception 'Orders already use variants. Keep the tables; only switch variants off (see the note above).';
  end if;
end $$;
drop function if exists public.variants_ready();
drop function if exists public.admin_save_product_variants(uuid, jsonb);
drop function if exists public.admin_product_variants(uuid);
drop function if exists public.variant_cart_lines(uuid[]);
drop function if exists public.product_variant_config(uuid);
drop function if exists public.variant_is_complete(uuid, uuid);
drop function if exists public.variant_options(uuid);
drop function if exists public.variant_label(uuid, text);
drop table if exists public.cart_variant_items;
alter table public.order_items drop column if exists variant_snapshot;
alter table public.order_items drop column if exists variant_id;
drop table if exists public.product_variant_values;
drop table if exists public.product_variants;
drop table if exists public.product_option_values;
drop table if exists public.product_option_groups;
alter table public.products drop column if exists variant_price_from;
alter table public.products drop column if exists variants_enabled;
