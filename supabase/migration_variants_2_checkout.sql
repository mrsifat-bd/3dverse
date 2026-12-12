-- =============================================================================
-- Product Variants — part 2 of 2: checkout. Apply at launch, right before the
-- new website code goes live, after migration_variants_1_tables.sql.
--
-- place_order() keeps its exact signature. Normal products, the Skeleton
-- Builder line, delivery charge, bKash record and COD stay exactly as before.
-- Added:
--   * a cart line { "product_id": ..., "variant_id": ..., "quantity": n } is
--     priced from public.product_variants. The variant must belong to that
--     product, be switched on, have a price, be In Stock and name one value
--     for every option group. Price, name and total from the browser are
--     ignored. Quantity 1..1000.
--   * a product with variants switched on can no longer be ordered as a plain
--     product line (that would bypass the variant price).
--   * the order keeps a snapshot: order_items.variant_id + variant_snapshot,
--     and orders.items gets name "Product — 34 cm", options and details
--     ["Size: 34 cm"] so admin, invoice, emails and order history show it.
--   * the logged-in variant cart is emptied with the normal cart.
--
-- Rollback: re-run the place_order block from migration_skeleton_2_checkout.sql
-- (orders placed with variants keep their snapshot).
-- =============================================================================

create or replace function public.place_order(
  p_name text,
  p_phone text,
  p_address text,
  p_note text,
  p_items jsonb,
  p_transaction_id text,
  p_police_station text default ''
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric := 0;
  v_weight numeric := 0;
  v_delivery numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_pid uuid; v_qty int;
  v_price numeric; v_disc numeric; v_wt numeric; v_name text; v_eff numeric;
  v_txn text;
  v_quote jsonb; v_sk_count int := 0; v_sk_name text; v_sk_bn text; v_snapshot jsonb;
  v_varid uuid; v_var record; v_label text; v_label_bn text; v_opts jsonb; v_name_bn text; v_var_count int := 0;
  v_enabled boolean;
begin
  if v_uid is null then raise exception 'You must be logged in to place an order.'; end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_address), '') = '' then
    raise exception 'Name and address are required.';
  end if;
  if p_phone !~ '^01[0-9]{9}$' then raise exception 'Invalid phone number.'; end if;

  v_txn := upper(regexp_replace(coalesce(p_transaction_id, ''), '\s', '', 'g'));
  if v_txn = '' then raise exception 'Please enter your bKash Transaction ID.'; end if;
  if v_txn !~ '^[A-Z0-9]{8,12}$' then raise exception 'Please enter a valid bKash Transaction ID.'; end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then raise exception 'Your cart is empty.'; end if;

  insert into public.orders (user_id, customer_name, customer_phone, customer_address, police_station, note, status, payment_status, items)
  values (v_uid, trim(p_name), p_phone, trim(p_address), coalesce(trim(p_police_station), ''), coalesce(p_note, ''), 'new', 'pending', '[]'::jsonb)
  returning id, order_number into v_order_id, v_order_number;

  for v_elem in select * from jsonb_array_elements(p_items) loop
    if v_elem ->> 'kind' = 'skeleton' then
      -- Interactive Skeleton Builder line: priced only by the database.
      v_sk_count := v_sk_count + 1;
      if v_sk_count > 1 then raise exception 'Only one skeleton builder configuration per order.'; end if;
      v_quote := public.skeleton_quote(v_elem -> 'config');
      if not coalesce((v_quote ->> 'ok')::boolean, false) then
        raise exception 'Your skeleton selection is no longer valid (%). Please open the builder again.', coalesce(v_quote ->> 'error', 'invalid');
      end if;
      if coalesce((v_quote ->> 'total')::numeric, 0) <= 0 then raise exception 'Your skeleton selection is empty.'; end if;
      v_eff := (v_quote ->> 'total')::numeric;
      v_wt := coalesce((v_quote ->> 'weight_kg')::numeric, 0);
      v_sk_name := 'Interactive Skeleton Builder' || case v_quote ->> 'set' when 'full' then ' — Complete Full Set' when 'half' then ' — Complete Half Set' else '' end;
      v_sk_bn := 'ইন্টারঅ্যাক্টিভ স্কেলেটন বিল্ডার' || case v_quote ->> 'set' when 'full' then ' — কমপ্লিট ফুল সেট' when 'half' then ' — কমপ্লিট হাফ সেট' else '' end;
      v_snapshot := jsonb_build_object('config', v_elem -> 'config', 'quote', v_quote, 'priced_at', now());
      v_subtotal := v_subtotal + v_eff;
      v_weight := v_weight + v_wt;
      insert into public.order_items (order_id, product_id, product_name_snapshot, unit_price_snapshot, quantity, weight_snapshot, config_snapshot)
      values (v_order_id, null, v_sk_name, v_eff, 1, v_wt, v_snapshot);
      v_items := v_items || jsonb_build_object('kind', 'skeleton', 'product_id', null, 'name', v_sk_name, 'name_bn', v_sk_bn,
        'unit_price', v_eff, 'qty', 1, 'set', v_quote -> 'set', 'details', public.skeleton_detail_lines(v_quote));
      continue;
    end if;

    if coalesce(v_elem ->> 'variant_id', '') <> '' then
      -- Product variant line (Size, Color ...): the database decides the price.
      -- Product, variant, ownership, switch-on state and availability are all
      -- checked again here; any price or name from the browser is ignored.
      if (v_elem ->> 'variant_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
        raise exception 'One item in your cart is not valid any more. Please remove it and add it again.';
      end if;
      v_varid := (v_elem ->> 'variant_id')::uuid;
      v_qty := coalesce((v_elem ->> 'quantity')::int, 1);
      if v_qty < 1 or v_qty > 1000 then raise exception 'Quantity must be between 1 and 1000.'; end if;
      select pv.id, pv.price, pv.availability, pv.active, pv.image_url, p.id as product_id, p.name, p.name_bn, p.variants_enabled, coalesce(p.weight_kg, 0) as weight_kg
        into v_var
        from public.product_variants pv join public.products p on p.id = pv.product_id
       where pv.id = v_varid;
      if v_var.id is null then raise exception 'One item in your cart is not available any more. Please remove it and choose again.'; end if;
      if coalesce(v_elem ->> 'product_id', '') <> '' and (v_elem ->> 'product_id') <> v_var.product_id::text then
        raise exception 'One item in your cart is not valid any more. Please remove it and add it again.';
      end if;
      v_label := public.variant_label(v_varid, 'en');
      v_label_bn := public.variant_label(v_varid, 'bn');
      if not v_var.variants_enabled or not v_var.active or v_var.price is null or not public.variant_is_complete(v_varid, v_var.product_id) then
        raise exception '% (%) is not offered any more. Please remove it from your cart and choose another option.', v_var.name, v_label;
      end if;
      if v_var.availability <> 'in_stock' then
        raise exception '% (%) is out of stock now. Please remove it from your cart or choose another option.', v_var.name, v_label;
      end if;
      v_opts := public.variant_options(v_varid);
      v_eff := v_var.price;
      v_wt := v_var.weight_kg;
      v_name := v_var.name || ' — ' || v_label;
      v_name_bn := coalesce(nullif(v_var.name_bn, ''), v_var.name) || ' — ' || v_label_bn;
      v_subtotal := v_subtotal + v_eff * v_qty;
      v_weight := v_weight + v_wt * v_qty;
      v_var_count := v_var_count + 1;
      insert into public.order_items (order_id, product_id, product_name_snapshot, unit_price_snapshot, quantity, weight_snapshot, variant_id, variant_snapshot)
      values (v_order_id, v_var.product_id, v_name, v_eff, v_qty, v_wt, v_varid,
        jsonb_build_object('variant_id', v_varid, 'product_name', v_var.name, 'label', v_label, 'label_bn', v_label_bn,
          'options', v_opts, 'unit_price', v_eff, 'image_url', v_var.image_url, 'priced_at', now()));
      v_items := v_items || jsonb_build_object('product_id', v_var.product_id, 'variant_id', v_varid, 'name', v_name, 'name_bn', v_name_bn,
        'unit_price', v_eff, 'qty', v_qty, 'options', v_opts,
        'details', (select coalesce(jsonb_agg((o ->> 'group') || ': ' || (o ->> 'value')), '[]'::jsonb) from jsonb_array_elements(v_opts) o));
      continue;
    end if;

    v_pid := (v_elem->>'product_id')::uuid;
    v_qty := greatest(1, coalesce((v_elem->>'quantity')::int, 1));
    select price, coalesce(discount_percent, 0), coalesce(weight_kg, 0), name, variants_enabled
      into v_price, v_disc, v_wt, v_name, v_enabled
      from public.products where id = v_pid;
    if v_price is null then continue; end if;
    -- A product with variants switched on is sold only as one of its variants.
    if v_enabled then
      raise exception 'Please choose an option (for example the size) for % before checking out.', v_name;
    end if;
    v_eff := round(v_price * (1 - v_disc / 100.0));
    v_subtotal := v_subtotal + v_eff * v_qty;
    v_weight := v_weight + v_wt * v_qty;
    insert into public.order_items (order_id, product_id, product_name_snapshot, unit_price_snapshot, quantity, weight_snapshot)
    values (v_order_id, v_pid, v_name, v_eff, v_qty, v_wt);
    v_items := v_items || jsonb_build_object('product_id', v_pid, 'name', v_name, 'unit_price', v_eff, 'qty', v_qty);
  end loop;

  if v_subtotal <= 0 then
    delete from public.orders where id = v_order_id;
    raise exception 'No valid products in the order.';
  end if;

  v_delivery := public.compute_delivery_charge_zone(v_weight, p_police_station);

  update public.orders set
    items = v_items,
    subtotal = v_subtotal,
    delivery_charge = v_delivery,
    discount = 0,
    total = v_subtotal,
    cod_amount = v_subtotal,
    weight_kg = v_weight
  where id = v_order_id;

  insert into public.delivery_payments (order_id, payment_method, receiver_number, transaction_id, amount, status)
  values (v_order_id, 'bkash', '01846195474', v_txn, v_delivery, 'pending');

  insert into public.order_events (order_id, type, message, actor)
  values (v_order_id, 'created', 'Order placed. bKash txn ' || v_txn || ' — awaiting manual verification.', '');

  delete from public.cart_items where user_id = v_uid;
  delete from public.cart_variant_items where user_id = v_uid;
  if v_sk_count > 0 then delete from public.skeleton_carts where user_id = v_uid; end if;

  return jsonb_build_object('order_number', v_order_number, 'order_id', v_order_id, 'delivery', v_delivery, 'cod', v_subtotal);
end $$;

revoke all on function public.place_order(text, text, text, text, jsonb, text, text) from public;
grant execute on function public.place_order(text, text, text, text, jsonb, text, text) to authenticated;

create or replace function public.variants_checkout_ready()
returns boolean language sql immutable as $$ select true $$;
grant execute on function public.variants_checkout_ready() to anon, authenticated;
