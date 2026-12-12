-- =============================================================================
-- Product Variants — part 1 of 2: tables and functions (additive only).
--
-- Safe to apply before the new website code goes live:
--   * New tables only (option groups, option values, variants, variant values,
--     logged-in variant cart). No existing row is changed.
--   * products gets two new columns with safe defaults:
--       variants_enabled   = false  (every product keeps working as today)
--       variant_price_from = null   (lowest active variant price, kept by the
--                                    admin save function, for "From ৳…" cards)
--   * order_items gets two nullable columns for the variant snapshot.
--   * place_order() is NOT changed here (that is part 2, at launch).
--
-- Who can write: nobody directly. All variant writes go through
-- admin_save_product_variants(), which checks is_admin(). Customers read only
-- active, priced variants of products whose variants are switched on, through
-- product_variant_config() and variant_cart_lines().
--
-- Rollback: rollback_variants.sql
-- =============================================================================

-- 1) Product flags -------------------------------------------------------------
alter table public.products add column if not exists variants_enabled boolean not null default false;
alter table public.products add column if not exists variant_price_from numeric;
-- The live database grants SELECT on products column by column (production_cost
-- stays private); the two new public columns need their own grant.
grant select (variants_enabled, variant_price_from) on public.products to anon, authenticated;

-- 2) Option groups (Size, Color, Material ...) ---------------------------------
create table if not exists public.product_option_groups (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  name_bn text check (name_bn is null or length(name_bn) <= 60),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, product_id)
);
create unique index if not exists product_option_groups_name_uq on public.product_option_groups (product_id, lower(trim(name)));

-- 3) Option values (24 cm, 34 cm, White ...) -----------------------------------
create table if not exists public.product_option_values (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  product_id uuid not null,
  value text not null check (length(trim(value)) between 1 and 40),
  value_bn text check (value_bn is null or length(value_bn) <= 60),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (group_id, product_id) references public.product_option_groups (id, product_id) on delete cascade,
  unique (id, product_id),
  unique (id, group_id)
);
create unique index if not exists product_option_values_value_uq on public.product_option_values (group_id, lower(trim(value)));

-- 4) Purchasable variants (one row per combination the admin sells) -------------
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  -- Sorted option value ids, comma separated: one row per combination.
  option_key text not null,
  sku text check (sku is null or length(sku) <= 64),
  price numeric check (price is null or (price > 0 and price <= 1000000 and price = round(price))),
  availability text not null default 'in_stock' check (availability in ('in_stock', 'out_of_stock')),
  image_url text check (image_url is null or length(image_url) <= 1000),
  active boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A variant without a saved price can never be switched on.
  constraint product_variants_active_needs_price check (not active or price is not null),
  unique (product_id, option_key),
  unique (id, product_id)
);
create unique index if not exists product_variants_sku_uq on public.product_variants (product_id, lower(sku)) where sku is not null and sku <> '';
create index if not exists product_variants_product_idx on public.product_variants (product_id, sort);

-- 5) Which value of each group a variant uses (exactly one per group) ----------
create table if not exists public.product_variant_values (
  variant_id uuid not null,
  product_id uuid not null,
  group_id uuid not null,
  value_id uuid not null,
  primary key (variant_id, group_id),
  foreign key (variant_id, product_id) references public.product_variants (id, product_id) on delete cascade,
  foreign key (group_id, product_id) references public.product_option_groups (id, product_id) on delete restrict,
  foreign key (value_id, group_id) references public.product_option_values (id, group_id) on delete restrict,
  foreign key (value_id, product_id) references public.product_option_values (id, product_id) on delete restrict
);
create index if not exists product_variant_values_value_idx on public.product_variant_values (value_id);

-- 6) Order snapshot columns (filled by place_order from part 2) ----------------
-- on delete restrict: a combination that has been ordered can't be deleted,
-- only switched off. The order keeps its own copy of names, options and price.
alter table public.order_items add column if not exists variant_id uuid references public.product_variants(id) on delete restrict;
alter table public.order_items add column if not exists variant_snapshot jsonb;
create index if not exists order_items_variant_idx on public.order_items (variant_id) where variant_id is not null;

-- 7) Logged-in cart lines for variants -----------------------------------------
-- Kept apart from cart_items so the live cart (unique user + product) is not
-- touched; two sizes of the same product are two rows here.
create table if not exists public.cart_variant_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  quantity int not null default 1 check (quantity between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (user_id, variant_id)
);
alter table public.cart_variant_items enable row level security;
drop policy if exists "Users manage own variant cart" on public.cart_variant_items;
create policy "Users manage own variant cart" on public.cart_variant_items
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.cart_variant_items to authenticated;

-- Variant tables: RLS on, no direct access. Reads and writes go through the
-- functions below.
alter table public.product_option_groups enable row level security;
alter table public.product_option_values enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_variant_values enable row level security;
revoke all on public.product_option_groups, public.product_option_values, public.product_variants, public.product_variant_values from anon, authenticated;

-- 8) Helpers -------------------------------------------------------------------
-- Readable label of a variant in group order, e.g. "34 cm / White".
create or replace function public.variant_label(p_variant_id uuid, p_lang text default 'en')
returns text language sql stable security definer set search_path = public as $$
  select string_agg(case when p_lang = 'bn' then coalesce(nullif(v.value_bn, ''), v.value) else v.value end, ' / ' order by g.sort, g.name)
  from public.product_variant_values vv
  join public.product_option_groups g on g.id = vv.group_id
  join public.product_option_values v on v.id = vv.value_id
  where vv.variant_id = p_variant_id
$$;
revoke all on function public.variant_label(uuid, text) from public;

-- [{group, group_bn, value, value_bn}] in group order.
create or replace function public.variant_options(p_variant_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('group', g.name, 'group_bn', g.name_bn, 'value', v.value, 'value_bn', v.value_bn) order by g.sort, g.name), '[]'::jsonb)
  from public.product_variant_values vv
  join public.product_option_groups g on g.id = vv.group_id
  join public.product_option_values v on v.id = vv.value_id
  where vv.variant_id = p_variant_id
$$;
revoke all on function public.variant_options(uuid) from public;

-- True when the variant names exactly one value for every option group.
create or replace function public.variant_is_complete(p_variant_id uuid, p_product_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select (select count(*) from public.product_variant_values where variant_id = p_variant_id)
       = (select count(*) from public.product_option_groups where product_id = p_product_id)
     and (select count(*) from public.product_option_groups where product_id = p_product_id) > 0
$$;
revoke all on function public.variant_is_complete(uuid, uuid) from public;

-- 9) Customer read: variant setup of one product --------------------------------
-- null when the product has no variants switched on. Only active, priced
-- variants are returned, and only option values that at least one of them uses.
create or replace function public.product_variant_config(p_product_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  with p as (
    select id from public.products where id = p_product_id and variants_enabled
  ), vs as (
    select pv.* from public.product_variants pv join p on p.id = pv.product_id
    where pv.active and pv.price is not null and public.variant_is_complete(pv.id, pv.product_id)
  ), used as (
    select distinct vv.value_id from public.product_variant_values vv join vs on vs.id = vv.variant_id
  )
  select case when not exists (select 1 from p) then null else jsonb_build_object(
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'name_bn', g.name_bn, 'values', (
          select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'value', v.value, 'value_bn', v.value_bn) order by v.sort, v.value), '[]'::jsonb)
          from public.product_option_values v where v.group_id = g.id and v.id in (select value_id from used)
        )) order by g.sort, g.name)
      from public.product_option_groups g where g.product_id = p_product_id), '[]'::jsonb),
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object('id', vs.id, 'price', vs.price, 'availability', vs.availability,
          'image_url', vs.image_url, 'sort', vs.sort,
          'values', (select jsonb_agg(vv.value_id order by vv.group_id) from public.product_variant_values vv where vv.variant_id = vs.id))
        order by vs.sort, vs.created_at)
      from vs), '[]'::jsonb)
  ) end
$$;
revoke all on function public.product_variant_config(uuid) from public;
grant execute on function public.product_variant_config(uuid) to anon, authenticated;

-- 10) Customer read: fresh details for cart lines --------------------------------
-- Given variant ids (from a guest cart or cart_variant_items) returns current
-- price, availability, names and options. purchasable = can be checked out now.
create or replace function public.variant_cart_lines(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'variant_id', pv.id, 'product_id', p.id, 'name', p.name, 'name_bn', p.name_bn, 'slug', p.slug,
      'product_image', p.image_url[1],
      'image_url', pv.image_url, 'price', pv.price, 'availability', pv.availability,
      'weight_kg', coalesce(p.weight_kg, 0),
      'label', public.variant_label(pv.id, 'en'), 'label_bn', public.variant_label(pv.id, 'bn'),
      'options', public.variant_options(pv.id),
      'purchasable', (p.variants_enabled and pv.active and pv.price is not null and pv.availability = 'in_stock'
                      and public.variant_is_complete(pv.id, p.id))
    )), '[]'::jsonb)
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  where pv.id = any ((coalesce(p_ids, '{}'::uuid[]))[1:100])
    -- Switched-off or never-enabled variants are reported (not purchasable) so
    -- the cart can explain; nothing else about them is private.
$$;
revoke all on function public.variant_cart_lines(uuid[]) from public;
grant execute on function public.variant_cart_lines(uuid[]) to anon, authenticated;

-- 11) Admin read: full setup incl. inactive variants ---------------------------
create or replace function public.admin_product_variants(p_product_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'enabled', (select variants_enabled from public.products where id = p_product_id),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'name_bn', g.name_bn, 'values', (
          select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'value', v.value, 'value_bn', v.value_bn) order by v.sort, v.value), '[]'::jsonb)
          from public.product_option_values v where v.group_id = g.id)) order by g.sort, g.name)
      from public.product_option_groups g where g.product_id = p_product_id), '[]'::jsonb),
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object('id', pv.id, 'sku', pv.sku, 'price', pv.price, 'availability', pv.availability,
          'image_url', pv.image_url, 'active', pv.active,
          'values', (select coalesce(jsonb_agg(vv.value_id), '[]'::jsonb) from public.product_variant_values vv where vv.variant_id = pv.id),
          'ordered', exists (select 1 from public.order_items oi where oi.variant_id = pv.id))
        order by pv.sort, pv.created_at)
      from public.product_variants pv where pv.product_id = p_product_id), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_product_variants(uuid) from public, anon;
grant execute on function public.admin_product_variants(uuid) to authenticated;

-- 12) Admin write: save the whole variant setup of a product, atomically --------
-- p_config = {
--   enabled: bool,
--   groups:   [{ id?, key, name, name_bn, values: [{ id?, key, value, value_bn }] }],   (array order = display order)
--   variants: [{ id?, sku, price, availability, image_url, active, values: [value key or id, one per group] }]
-- }
-- Rows left out are removed; a combination that has been ordered cannot be
-- removed (switch it off instead), and neither can the options it uses.
create or replace function public.admin_save_product_variants(p_product_id uuid, p_config jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_enabled boolean := coalesce((p_config ->> 'enabled')::boolean, false);
  v_groups jsonb := coalesce(p_config -> 'groups', '[]'::jsonb);
  v_variants jsonb := coalesce(p_config -> 'variants', '[]'::jsonb);
  g jsonb; v jsonb; x jsonb; ref text;
  v_gi int := 0; v_vi int; v_gid uuid; v_vid uuid; v_varid uuid;
  v_keymap jsonb := '{}'::jsonb;      -- client key or id -> value id
  v_valgroup jsonb := '{}'::jsonb;    -- value id -> group id
  v_keep_groups uuid[] := '{}'; v_keep_values uuid[] := '{}'; v_keep_variants uuid[] := '{}';
  v_ids uuid[]; v_groups_used uuid[]; v_option_key text; v_price numeric; v_avail text; v_img text; v_sku text; v_active boolean;
  v_count int := 0; v_group_count int; v_label text; v_from numeric;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  perform 1 from public.products where id = p_product_id for update;
  if not found then raise exception 'Product not found.'; end if;
  if jsonb_typeof(v_groups) <> 'array' or jsonb_typeof(v_variants) <> 'array' then raise exception 'Invalid variant setup.'; end if;
  if jsonb_array_length(v_groups) > 5 then raise exception 'Use at most 5 option groups.'; end if;
  if jsonb_array_length(v_variants) > 200 then raise exception 'Use at most 200 combinations.'; end if;

  -- First remove what the admin took out (rows are kept by id), so a removed
  -- name can be reused in the same save. Ordered combinations are protected by
  -- the foreign key on order_items.variant_id.
  begin
    delete from public.product_variants where product_id = p_product_id
      and id::text not in (select coalesce(ex ->> 'id', '') from jsonb_array_elements(v_variants) ex);
  exception when foreign_key_violation then
    raise exception 'A combination you removed has been ordered before, so it can''t be deleted. Switch it off instead.';
  end;
  -- Kept combinations get their options written again below (except ordered
  -- ones, whose options can't change).
  delete from public.product_variant_values vv where vv.product_id = p_product_id
    and not exists (select 1 from public.order_items oi where oi.variant_id = vv.variant_id);
  begin
    delete from public.product_option_values where product_id = p_product_id
      and id::text not in (select coalesce(ev ->> 'id', '') from jsonb_array_elements(v_groups) eg, jsonb_array_elements(coalesce(eg -> 'values', '[]'::jsonb)) ev);
    delete from public.product_option_groups where product_id = p_product_id
      and id::text not in (select coalesce(eg ->> 'id', '') from jsonb_array_elements(v_groups) eg);
  exception when foreign_key_violation then
    raise exception 'An option you removed is used by a combination that has been ordered before, so it can''t be removed.';
  end;

  -- Groups and values: update the ones that exist, add the new ones.
  for g in select * from jsonb_array_elements(v_groups) loop
    v_gi := v_gi + 1;
    if coalesce(trim(g ->> 'name'), '') = '' then raise exception 'Every option group needs a name (for example Size).'; end if;
    v_gid := null;
    if coalesce(g ->> 'id', '') ~ '^[0-9a-f-]{36}$' then
      update public.product_option_groups set name = trim(g ->> 'name'), name_bn = nullif(trim(coalesce(g ->> 'name_bn', '')), ''), sort = v_gi, updated_at = now()
        where id = (g ->> 'id')::uuid and product_id = p_product_id returning id into v_gid;
    end if;
    if v_gid is null then
      begin
        insert into public.product_option_groups (product_id, name, name_bn, sort)
        values (p_product_id, trim(g ->> 'name'), nullif(trim(coalesce(g ->> 'name_bn', '')), ''), v_gi) returning id into v_gid;
      exception when unique_violation then raise exception 'Two option groups are both called "%".', trim(g ->> 'name');
      end;
    end if;
    v_keep_groups := v_keep_groups || v_gid;
    if jsonb_array_length(coalesce(g -> 'values', '[]'::jsonb)) = 0 then raise exception 'Add at least one value to "%".', trim(g ->> 'name'); end if;
    if jsonb_array_length(g -> 'values') > 30 then raise exception 'Use at most 30 values in "%".', trim(g ->> 'name'); end if;
    v_vi := 0;
    for x in select * from jsonb_array_elements(g -> 'values') loop
      v_vi := v_vi + 1;
      if coalesce(trim(x ->> 'value'), '') = '' then raise exception 'Every value in "%" needs text (for example 24 cm).', trim(g ->> 'name'); end if;
      v_vid := null;
      if coalesce(x ->> 'id', '') ~ '^[0-9a-f-]{36}$' then
        update public.product_option_values set value = trim(x ->> 'value'), value_bn = nullif(trim(coalesce(x ->> 'value_bn', '')), ''), sort = v_vi, updated_at = now()
          where id = (x ->> 'id')::uuid and group_id = v_gid returning id into v_vid;
      end if;
      if v_vid is null then
        begin
          insert into public.product_option_values (group_id, product_id, value, value_bn, sort)
          values (v_gid, p_product_id, trim(x ->> 'value'), nullif(trim(coalesce(x ->> 'value_bn', '')), ''), v_vi) returning id into v_vid;
        exception when unique_violation then raise exception '"%" is listed twice in "%".', trim(x ->> 'value'), trim(g ->> 'name');
        end;
      end if;
      v_keep_values := v_keep_values || v_vid;
      v_valgroup := v_valgroup || jsonb_build_object(v_vid::text, v_gid);
      v_keymap := v_keymap || jsonb_build_object(v_vid::text, v_vid);
      if coalesce(x ->> 'key', '') <> '' then v_keymap := v_keymap || jsonb_build_object(x ->> 'key', v_vid); end if;
    end loop;
  end loop;
  v_group_count := cardinality(v_keep_groups);

  -- Variants: validate every combination first.
  v_vi := 0;
  for v in select * from jsonb_array_elements(v_variants) loop
    v_vi := v_vi + 1;
    v_ids := '{}'; v_groups_used := '{}';
    for ref in select jsonb_array_elements_text(coalesce(v -> 'values', '[]'::jsonb)) loop
      if not (v_keymap ? ref) then raise exception 'Combination % uses an option that is not in the list.', v_vi; end if;
      v_vid := (v_keymap ->> ref)::uuid;
      if (v_valgroup ->> v_vid::text)::uuid = any (v_groups_used) then raise exception 'Combination % picks two values from the same group.', v_vi; end if;
      v_groups_used := v_groups_used || (v_valgroup ->> v_vid::text)::uuid;
      v_ids := v_ids || v_vid;
    end loop;
    if cardinality(v_ids) <> v_group_count or v_group_count = 0 then raise exception 'Combination % must pick one value from every option group.', v_vi; end if;
    select string_agg(i::text, ',' order by i::text) into v_option_key from unnest(v_ids) i;

    v_price := nullif(trim(coalesce(v ->> 'price', '')), '')::numeric;
    if v_price is not null and (v_price <= 0 or v_price > 1000000 or v_price <> round(v_price)) then
      raise exception 'Combination % needs a whole-taka price above 0.', v_vi;
    end if;
    v_avail := coalesce(v ->> 'availability', 'in_stock');
    if v_avail not in ('in_stock', 'out_of_stock') then raise exception 'Combination % has an unknown availability.', v_vi; end if;
    v_active := coalesce((v ->> 'active')::boolean, false);
    if v_active and v_price is null then raise exception 'Combination % has no price yet. Add its price or keep it switched off.', v_vi; end if;
    v_img := nullif(trim(coalesce(v ->> 'image_url', '')), '');
    if v_img is not null and v_img !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/product-images/[A-Za-z0-9/_.%-]+$' then
      raise exception 'Combination % has an image that was not uploaded through the admin panel.', v_vi;
    end if;
    v_sku := nullif(trim(coalesce(v ->> 'sku', '')), '');

    v_varid := null;
    if coalesce(v ->> 'id', '') ~ '^[0-9a-f-]{36}$' then
      select id into v_varid from public.product_variants where id = (v ->> 'id')::uuid and product_id = p_product_id;
    end if;
    begin
      if v_varid is null then
        insert into public.product_variants (product_id, option_key, sku, price, availability, image_url, active, sort)
        values (p_product_id, v_option_key, v_sku, v_price, v_avail, v_img, v_active, v_vi) returning id into v_varid;
      else
        -- An ordered combination keeps its options (old orders point at it).
        if exists (select 1 from public.order_items where variant_id = v_varid)
           and (select option_key from public.product_variants where id = v_varid) <> v_option_key then
          raise exception 'Combination % has been ordered before, so its options can''t change. Switch it off and add a new one.', v_vi;
        end if;
        update public.product_variants set option_key = v_option_key, sku = v_sku, price = v_price, availability = v_avail,
          image_url = v_img, active = v_active, sort = v_vi, updated_at = now()
        where id = v_varid;
      end if;
    exception when unique_violation then
      select string_agg(val.value, ' / ' order by gr.sort) into v_label
        from unnest(v_ids) i join public.product_option_values val on val.id = i join public.product_option_groups gr on gr.id = val.group_id;
      raise exception 'The combination "%" is listed twice (or its SKU is already used).', v_label;
    end;
    delete from public.product_variant_values where variant_id = v_varid;
    insert into public.product_variant_values (variant_id, product_id, group_id, value_id)
      select v_varid, p_product_id, (v_valgroup ->> i::text)::uuid, i from unnest(v_ids) i;
    if not public.variant_is_complete(v_varid, p_product_id) then
      raise exception 'Combination % must pick one value from every option group.', v_vi;
    end if;
    v_keep_variants := v_keep_variants || v_varid;
    if v_active then v_count := v_count + 1; end if;
  end loop;

  if v_enabled and v_count = 0 then
    raise exception 'Add at least one switched-on combination with a price before turning variants on.';
  end if;
  select min(price) into v_from from public.product_variants
   where product_id = p_product_id and active and price is not null and availability = 'in_stock';
  if v_from is null then
    select min(price) into v_from from public.product_variants where product_id = p_product_id and active and price is not null;
  end if;
  update public.products set variants_enabled = v_enabled, variant_price_from = case when v_enabled then v_from else null end
   where id = p_product_id;

  return public.admin_product_variants(p_product_id);
end $$;
revoke all on function public.admin_save_product_variants(uuid, jsonb) from public, anon;
grant execute on function public.admin_save_product_variants(uuid, jsonb) to authenticated;

-- Part 1 is in place (the website checks this before showing the admin section).
create or replace function public.variants_ready()
returns boolean language sql immutable as $$ select true $$;
grant execute on function public.variants_ready() to anon, authenticated;
