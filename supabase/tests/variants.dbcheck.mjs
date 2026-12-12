// Database tests for the Product Variants migrations
// (supabase/migration_variants_1_tables.sql, supabase/migration_variants_2_checkout.sql).
// Runs against a throwaway LOCAL Postgres only:
//   PGHOST=/tmp PGPORT=5433 PGUSER=postgres node supabase/tests/variants.dbcheck.mjs
import pg from 'pg'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const base = { host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 5433), user: process.env.PGUSER || 'postgres' }
const DB = 'variants_test'
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ' — ' + extra : ''}`)
function fn(file, name) {
  const s = readFileSync(join(root, file), 'utf8')
  const m = s.match(new RegExp(`create or replace function public\\.${name}\\b[\\s\\S]*?\\$\\$;`, 'i'))
  if (!m) throw new Error(`${name} not found in ${file}`)
  return m[0]
}

const setup = new pg.Client({ ...base, database: 'postgres' }); await setup.connect()
await setup.query(`drop database if exists ${DB}`); await setup.query(`create database ${DB}`); await setup.end()
const db = new pg.Client({ ...base, database: DB }); await db.connect()
await db.query(readFileSync(join(here, 'replica_schema.sql'), 'utf8'))
await db.query(`alter table public.products add column slug text, add column name_bn text, add column image_url text[] default '{}', add column in_stock boolean default true;
  alter table public.order_items add column config_snapshot jsonb;`)
for (const [file, name] of [
  ['migration_audit_fixes.sql', 'is_sylhet_city'], ['migration_audit_fixes.sql', 'compute_delivery_charge_zone'],
  ['migration_invoices.sql', 'next_daily_seq'], ['migration_invoices.sql', 'gen_order_number'],
]) await db.query(fn(file, name))
await db.query(`alter table public.orders alter column order_number set default public.gen_order_number();`)
// The live checkout today = skeleton part 1 + 2.
await db.query(readFileSync(join(root, 'migration_skeleton_1_tables.sql'), 'utf8'))
await db.query(readFileSync(join(root, 'migration_skeleton_2_checkout.sql'), 'utf8'))

async function as(role, sub, sql, args = [], email = '') {
  const c = new pg.Client({ ...base, database: DB }); await c.connect()
  try {
    await c.query('begin'); await c.query(`set local role ${role}`)
    await c.query(`select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)`,
      [sub || '', JSON.stringify(sub ? { sub, email: email || `${sub.slice(0, 4)}@example.com` } : {})])
    const r = await c.query(sql, args); await c.query('commit'); return { ok: true, rows: r.rows }
  } catch (e) { await c.query('rollback').catch(() => {}); return { ok: false, err: e.message } } finally { await c.end() }
}
const uid = () => crypto.randomUUID()
const ADMIN = uid()
const admin = (sql, args) => as('authenticated', ADMIN, sql, args, 'admin@example.com')
const newUser = async () => { const id = uid(); await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${id.slice(0, 4)}@example.com`]); return id }
const order = (u, items, txn = 'ABC12345') => as('authenticated', u,
  `select public.place_order('QA Customer', '01712345678', 'House 1, Road 2', '', $1::jsonb, $2, 'Mirpur, Dhaka') r`, [JSON.stringify(items), txn])
const save = (pid, config) => admin('select public.admin_save_product_variants($1, $2::jsonb) r', [pid, JSON.stringify(config)])
const cfg = async (pid) => (await as('anon', '', 'select public.product_variant_config($1) c', [pid])).rows?.[0]?.c
const IMG = 'https://fmcxdqxdlbzrkeozzgsd.supabase.co/storage/v1/object/public/product-images/products/abc.webp'

const prod = async (name, price, slug) => (await db.query(`insert into public.products (name, price, discount_percent, weight_kg, slug, image_url) values ($1, $2, 0, 0.3, $3, $4) returning id`, [name, price, slug, ['https://x/main.webp']])).rows[0].id
const PLAIN = await prod('Heart', 1000, 'heart')
const MINI = await prod('Mini Skeleton', 700, 'mini-skeleton')
const POT = await prod('Plant Pot', 300, 'plant-pot')
const productsBefore = (await db.query('select id, name, price::float, slug, image_url from public.products order by name')).rows

// ---- Part 1 ------------------------------------------------------------------
const m1 = readFileSync(join(root, 'migration_variants_1_tables.sql'), 'utf8')
try { await db.query(m1); await db.query(m1); ok('part 1 applies cleanly and is idempotent (ran twice)', true) } catch (e) { ok('part 1 applies cleanly', false, e.message) }
const flags = (await db.query('select bool_or(variants_enabled) e, count(variant_price_from)::int f from public.products')).rows[0]
ok('every existing product starts with variants off', flags.e === false && flags.f === 0)
ok('existing products unchanged (names, prices, slugs, images)', JSON.stringify((await db.query('select id, name, price::float, slug, image_url from public.products order by name')).rows) === JSON.stringify(productsBefore))

// Before part 2 the live checkout does not know variants: the website must not
// send variant lines yet (it checks variants_checkout_ready, missing now).
let r = await as('anon', '', 'select public.variants_checkout_ready() r')
ok('BEFORE part 2: variants_checkout_ready is not available (storefront keeps variant checkout closed)', !r.ok)
r = await as('anon', '', 'select public.variants_ready() r')
ok('part 1 marker variants_ready() is on', r.ok && r.rows[0].r === true, r.err)

// ---- Permissions ---------------------------------------------------------------
const CUST = await newUser()
r = await as('authenticated', CUST, `insert into public.product_variants (product_id, option_key, price, active) values ($1, 'x', 1, true)`, [MINI])
ok('customer cannot write variants directly', !r.ok, r.err)
r = await admin(`insert into public.product_variants (product_id, option_key, price, active) values ($1, 'x', 1, true)`, [MINI])
ok('admin cannot write variants directly either (only through the save function)', !r.ok, r.err)
r = await as('anon', '', `select * from public.product_variants`)
ok('variant tables are not readable directly', !r.ok, r.err)
r = await as('authenticated', CUST, 'select public.admin_save_product_variants($1, $2::jsonb)', [MINI, '{"enabled":false,"groups":[],"variants":[]}'])
ok('customer cannot call the admin save function', !r.ok && /Admins only/.test(r.err), r.err)
r = await as('anon', '', 'select public.admin_save_product_variants($1, $2::jsonb)', [MINI, '{}'])
ok('anon cannot call the admin save function', !r.ok, r.err)
r = await as('authenticated', CUST, 'select public.admin_product_variants($1)', [MINI])
ok('customer cannot read the admin variant view', !r.ok, r.err)

// ---- Mini Skeleton: Size 24 cm / 34 cm, prices not set yet ------------------------
const sizeGroup = { key: 'g1', name: 'Size', name_bn: 'সাইজ', values: [{ key: 'v24', value: '24 cm', value_bn: '২৪ সেমি' }, { key: 'v34', value: '34 cm', value_bn: '৩৪ সেমি' }] }
r = await save(MINI, { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], active: false }, { values: ['v34'], active: false }] })
ok('admin sets up Mini Skeleton sizes without prices (switched off)', r.ok && r.rows[0].r.variants.length === 2 && r.rows[0].r.variants.every((v) => v.price === null && !v.active), r.err)
if (!r.ok) { console.log(results.join('\n')); console.log('SAVE ERROR', r.err); process.exit(1) }
let A = r.rows[0].r
ok('product price stays ৳700 while variant prices are missing', (await db.query('select price::float p, variants_enabled e from public.products where id = $1', [MINI])).rows[0].p === 700)
ok('customers see no variants while variants are off', (await cfg(MINI)) === null)
r = await save(MINI, { enabled: true, groups: [sizeGroup], variants: [{ values: ['v24'], active: false }, { values: ['v34'], active: false }] })
ok('variants cannot be switched on without a priced, active combination', !r.ok && /at least one switched-on combination/.test(r.err), r.err)
r = await save(MINI, { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], active: true }] })
ok('a combination without a price cannot be switched on', !r.ok && /no price yet/.test(r.err), r.err)

// Admin enters the prices (test values only, the real ones come from the owner).
const G = A.groups[0]; const V24 = G.values.find((v) => v.value === '24 cm').id; const V34 = G.values.find((v) => v.value === '34 cm').id
const groupsSaved = [{ id: G.id, name: 'Size', name_bn: 'সাইজ', values: [{ id: V24, value: '24 cm', value_bn: '২৪ সেমি' }, { id: V34, value: '34 cm', value_bn: '৩৪ সেমি' }] }]
const var24 = A.variants.find((v) => v.values.includes(V24)); const var34 = A.variants.find((v) => v.values.includes(V34))
r = await save(MINI, { enabled: true, groups: groupsSaved, variants: [
  { id: var24.id, values: [V24], price: 650, availability: 'in_stock', active: true },
  { id: var34.id, values: [V34], price: 950, availability: 'in_stock', active: true, image_url: IMG },
] })
ok('admin sets prices and switches variants on (same ids kept)', r.ok && r.rows[0].r.enabled === true && r.rows[0].r.variants.map((v) => v.id).join() === [var24.id, var34.id].join(), r.err)
let c = await cfg(MINI)
ok('customer config: one Size group, two variants with their own prices', c && c.groups.length === 1 && c.groups[0].values.length === 2 && c.variants.length === 2 && c.variants.map((v) => Number(v.price)).join() === '650,950', JSON.stringify(c))
ok('variant image is returned only where set', c.variants.find((v) => v.id === var34.id).image_url === IMG && c.variants.find((v) => v.id === var24.id).image_url === null)
ok('"From" price kept on the product = lowest in-stock variant (650)', Number((await db.query('select variant_price_from p from public.products where id = $1', [MINI])).rows[0].p) === 650)
ok('product main price still ৳700 (not changed by variants)', Number((await db.query('select price p from public.products where id = $1', [MINI])).rows[0].p) === 700)

// ---- Validation -----------------------------------------------------------------
const bad = [
  ['duplicate combination', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], price: 1 }, { values: ['v24'], price: 2 }] }, /listed twice/],
  ['two values from the same group', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24', 'v34'], price: 1 }] }, /two values from the same group/],
  ['combination missing a group', { enabled: false, groups: [sizeGroup, { key: 'c', name: 'Color', values: [{ key: 'w', value: 'White' }] }], variants: [{ values: ['v24'], price: 1 }] }, /one value from every option group/],
  ['unknown option', { enabled: false, groups: [sizeGroup], variants: [{ values: ['nope'], price: 1 }] }, /not in the list/],
  ['price 0', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], price: 0 }] }, /whole-taka price/],
  ['fractional price', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], price: 10.5 }] }, /whole-taka price/],
  ['negative price', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], price: -5 }] }, /whole-taka price/],
  ['foreign image link', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], price: 5, image_url: 'https://evil.example/x.webp' }] }, /not uploaded through the admin panel/],
  ['unknown availability', { enabled: false, groups: [sizeGroup], variants: [{ values: ['v24'], price: 5, availability: 'some' }] }, /unknown availability/],
  ['duplicate group name', { enabled: false, groups: [sizeGroup, { ...sizeGroup, key: 'g2', name: 'size', values: [{ key: 'q', value: 'X' }] }], variants: [] }, /both called/],
  ['duplicate value', { enabled: false, groups: [{ key: 'g', name: 'Size', values: [{ key: 'a', value: '24 cm' }, { key: 'b', value: '24 CM' }] }], variants: [] }, /listed twice in/],
  ['group without values', { enabled: false, groups: [{ key: 'g', name: 'Size', values: [] }], variants: [] }, /at least one value/],
  ['empty group name', { enabled: false, groups: [{ key: 'g', name: ' ', values: [{ key: 'a', value: 'A' }] }], variants: [] }, /needs a name/],
]
for (const [label, conf, re] of bad) { r = await save(POT, conf); ok(`admin save rejects ${label}`, !r.ok && re.test(r.err), r.err) }
ok('rejected saves leave nothing behind (all or nothing)', (await db.query('select count(*)::int n from public.product_option_groups where product_id = $1', [POT])).rows[0].n === 0)

// ---- Second product: Size + Color, only the combinations the admin made --------
r = await save(POT, { enabled: true, groups: [
  { key: 's', name: 'Size', name_bn: 'সাইজ', values: [{ key: 's1', value: 'Small', value_bn: 'ছোট' }, { key: 's2', value: 'Large', value_bn: 'বড়' }] },
  { key: 'c', name: 'Color', name_bn: 'রং', values: [{ key: 'w', value: 'White', value_bn: 'সাদা' }, { key: 'b', value: 'Black', value_bn: 'কালো' }, { key: 'r', value: 'Red', value_bn: 'লাল' }] },
], variants: [
  { values: ['s1', 'w'], price: 300, active: true },
  { values: ['s1', 'b'], price: 320, active: true, availability: 'out_of_stock' },
  { values: ['s2', 'w'], price: 450, active: true },
  { values: ['s2', 'r'], price: 480, active: false },
] })
ok('Size + Color product saved with 4 explicit combinations', r.ok && r.rows[0].r.variants.length === 4, r.err)
const POTA = r.ok && r.rows[0].r
c = await cfg(POT)
ok('customers get only the 3 switched-on combinations (no generated matrix)', c && c.variants.length === 3 && c.groups.length === 2, JSON.stringify(c))
ok('a colour used only by a switched-off combination (Red) is not offered', c && !c.groups[1].values.some((v) => v.value === 'Red'))
ok('out-of-stock combination is listed with its status (shown, not buyable)', c && c.variants.some((v) => v.availability === 'out_of_stock'))
ok('"From" price on cards uses in-stock prices only (300)', Number((await db.query('select variant_price_from p from public.products where id = $1', [POT])).rows[0].p) === 300)

// ---- Cart line details -----------------------------------------------------------
const potOOS = POTA.variants.find((v) => v.availability === 'out_of_stock').id
const potOff = POTA.variants.find((v) => !v.active).id
r = await as('anon', '', 'select public.variant_cart_lines($1::uuid[]) l', [[var34.id, potOOS, potOff, uid()]])
const lines = r.ok ? r.rows[0].l : []
const L = (id) => lines.find((l) => l.variant_id === id)
ok('cart lookup: price, label and options from the database', L(var34.id)?.purchasable === true && Number(L(var34.id).price) === 950 && L(var34.id).label === '34 cm' && L(var34.id).label_bn === '৩৪ সেমি' && L(var34.id).options[0].group === 'Size', JSON.stringify(L(var34.id)))
ok('cart lookup: out-of-stock and switched-off combinations are not purchasable', L(potOOS)?.purchasable === false && L(potOff)?.purchasable === false)
ok('cart lookup: unknown id returns nothing', lines.length === 3)
ok('cart lookup: label in group order "Small / Black"', L(potOOS)?.label === 'Small / Black', L(potOOS)?.label)

// Logged-in variant cart: own rows only.
const B1 = await newUser(); const B2 = await newUser()
r = await as('authenticated', B1, 'insert into public.cart_variant_items (user_id, variant_id, quantity) values ($1, $2, 2), ($1, $3, 1) returning id', [B1, var24.id, var34.id])
ok('customer keeps two sizes of the same product as two cart lines', r.ok && r.rows.length === 2, r.err)
r = await as('authenticated', B2, 'select * from public.cart_variant_items')
ok('another customer cannot see them', r.ok && r.rows.length === 0, r.err)
r = await as('authenticated', B2, 'insert into public.cart_variant_items (user_id, variant_id) values ($1, $2)', [B1, var24.id])
ok('nobody can write into another customer’s cart', !r.ok, r.err)
r = await as('authenticated', B1, 'update public.cart_variant_items set quantity = 1001 where user_id = $1', [B1])
ok('cart quantity is capped at 1000', !r.ok, r.err)

// ---- Part 2: checkout -------------------------------------------------------------
const m2 = readFileSync(join(root, 'migration_variants_2_checkout.sql'), 'utf8')
try { await db.query(m2); await db.query(m2); ok('part 2 applies cleanly and is idempotent', true) } catch (e) { ok('part 2 applies cleanly', false, e.message) }
r = await as('anon', '', 'select public.variants_checkout_ready() r')
ok('variants_checkout_ready is on after part 2', r.ok && r.rows[0].r === true, r.err)

let U = await newUser()
r = await order(U, [{ product_id: PLAIN, quantity: 2 }])
ok('products without variants order exactly as before (2 × ৳1,000)', r.ok && Number(r.rows[0].r.cod) === 2000, r.err)

r = await order(B1, [
  { product_id: MINI, variant_id: var24.id, quantity: 2, price: 1, unit_price: 1, total: 1, name: 'Hacked' },
  { product_id: MINI, variant_id: var34.id, quantity: 1, price: 1 },
  { product_id: PLAIN, quantity: 1 },
])
const o = r.ok && r.rows[0].r
ok('variant order priced by the database: 2×650 + 950 + 1000 = ৳3,250 (browser prices ignored)', r.ok && Number(o.cod) === 3250, r.err || JSON.stringify(o))
if (o) {
  const its = (await db.query('select product_id, variant_id, product_name_snapshot n, unit_price_snapshot::float p, quantity q, variant_snapshot s from public.order_items where order_id = $1 and variant_id is not null order by p', [o.order_id])).rows
  ok('order lines keep product, variant, name with size, price and quantity', its.length === 2 && its[0].n === 'Mini Skeleton — 24 cm' && its[0].p === 650 && its[0].q === 2 && its[1].n === 'Mini Skeleton — 34 cm' && its[1].product_id === MINI && its[1].s.options[0].value === '34 cm', JSON.stringify(its))
  const ord = (await db.query('select items, weight_kg::float w from public.orders where id = $1', [o.order_id])).rows[0]
  const vi = ord.items.find((i) => i.variant_id === var34.id)
  ok('orders.items shows "Size: 34 cm" (admin, invoice, emails, history)', vi && vi.details[0] === 'Size: 34 cm' && vi.name_bn === 'Mini Skeleton — ৩৪ সেমি' && Number(vi.unit_price) === 950, JSON.stringify(vi))
  ok('variant cart of the customer is emptied after ordering', (await db.query('select count(*)::int n from public.cart_variant_items where user_id = $1', [B1])).rows[0].n === 0)
}
U = await newUser()
r = await order(U, [{ product_id: POT, variant_id: POTA.variants.find((v) => Number(v.price) === 450).id, quantity: 3 }])
ok('multi-group combination Large / White ordered at ৳450 × 3', r.ok && Number(r.rows[0].r.cod) === 1350, r.err)

const potOther = POTA.variants.find((v) => Number(v.price) === 300).id
for (const [label, items, re] of [
  ['a plain line for a product whose variants are on (would bypass the size price)', [{ product_id: MINI, quantity: 1 }], /choose an option/],
  ['an out-of-stock combination', [{ product_id: POT, variant_id: potOOS, quantity: 1 }], /out of stock/],
  ['a switched-off combination', [{ product_id: POT, variant_id: potOff, quantity: 1 }], /not offered/],
  ['a variant sent with another product’s id', [{ product_id: MINI, variant_id: potOther, quantity: 1 }], /not valid/],
  ['an unknown variant id', [{ product_id: MINI, variant_id: uid(), quantity: 1 }], /not available/],
  ['a malformed variant id', [{ product_id: MINI, variant_id: "1' or 1=1", quantity: 1 }], /not valid/],
  ['quantity 0', [{ product_id: MINI, variant_id: var24.id, quantity: 0 }], /between 1 and 1000/],
  ['quantity 1001', [{ product_id: MINI, variant_id: var24.id, quantity: 1001 }], /between 1 and 1000/],
]) {
  const before = (await db.query('select count(*)::int n from orders')).rows[0].n
  r = await order(await newUser(), items)
  ok(`checkout rejects ${label} and leaves no order`, !r.ok && re.test(r.err) && (await db.query('select count(*)::int n from orders')).rows[0].n === before, r.err)
}
r = await as('anon', '', `select public.place_order('X', '01712345678', 'Addr', '', $1::jsonb, 'ABC12345', 'Mirpur, Dhaka')`, [JSON.stringify([{ product_id: MINI, variant_id: var24.id, quantity: 1 }])])
ok('logged-out caller cannot order', !r.ok, r.err)
U = await newUser()
r = await order(U, [{ kind: 'skeleton', config: { pieces: [{ k: 'femur', s: 'L' }] } }])
ok('Skeleton Builder checkout still works (Femur L ৳1,640)', r.ok && Number(r.rows[0].r.cod) === 1640, r.err)

// Availability changes after adding to cart: checkout re-checks.
await save(MINI, { enabled: true, groups: groupsSaved, variants: [
  { id: var24.id, values: [V24], price: 650, availability: 'out_of_stock', active: true },
  { id: var34.id, values: [V34], price: 950, availability: 'in_stock', active: true, image_url: IMG },
] })
r = await order(await newUser(), [{ product_id: MINI, variant_id: var24.id, quantity: 1 }])
ok('a size that went out of stock after being added to the cart is refused at checkout', !r.ok && /out of stock/.test(r.err), r.err)

// ---- History and safe deletion -------------------------------------------------
await save(MINI, { enabled: true, groups: groupsSaved, variants: [
  { id: var24.id, values: [V24], price: 700, availability: 'in_stock', active: true },
  { id: var34.id, values: [V34], price: 1200, availability: 'in_stock', active: true },
] })
const hist = (await db.query('select product_name_snapshot n, unit_price_snapshot::float p from public.order_items where variant_id = $1 order by p', [var34.id])).rows
ok('old orders keep their original price after the admin changes it (৳950 stays)', hist.length === 1 && hist[0].p === 950 && hist[0].n === 'Mini Skeleton — 34 cm', JSON.stringify(hist))
r = await save(MINI, { enabled: true, groups: groupsSaved, variants: [{ id: var24.id, values: [V24], price: 700, active: true }] })
ok('an ordered combination cannot be deleted', !r.ok && /ordered before/.test(r.err), r.err)
r = await save(MINI, { enabled: true, groups: groupsSaved, variants: [
  { id: var24.id, values: [V24], price: 700, active: true }, { id: var34.id, values: [V34], price: 1200, active: false }] })
ok('an ordered combination can be switched off instead', r.ok && (await cfg(MINI)).variants.length === 1, r.err)
r = await save(MINI, { enabled: true, groups: [{ ...groupsSaved[0], values: [groupsSaved[0].values[0]] }], variants: [
  { id: var24.id, values: [V24], price: 700, active: true }, { id: var34.id, values: [V34], price: 1200, active: false }] })
ok('an option used by an ordered combination cannot be removed', !r.ok, r.err)
r = await save(POT, { enabled: true, groups: [
  { id: POTA.groups[0].id, name: 'Size', values: POTA.groups[0].values }, { id: POTA.groups[1].id, name: 'Color', values: POTA.groups[1].values },
], variants: POTA.variants.filter((v) => v.id !== potOff).map((v) => ({ ...v })) })
ok('a never-ordered combination can be deleted', r.ok && r.rows[0].r.variants.length === 3, r.err)
r = await save(MINI, { enabled: false, groups: groupsSaved, variants: [
  { id: var24.id, values: [V24], price: 700, active: true }, { id: var34.id, values: [V34], price: 1200, active: false }] })
ok('turning variants off keeps every combination (nothing deleted)', r.ok && r.rows[0].r.variants.length === 2 && (await cfg(MINI)) === null, r.err)
r = await order(await newUser(), [{ product_id: MINI, quantity: 1 }])
ok('with variants off the product sells at its normal price again (৳700)', r.ok && Number(r.rows[0].r.cod) === 700, r.err)
r = await order(await newUser(), [{ product_id: MINI, variant_id: var24.id, quantity: 1 }])
ok('with variants off a variant line is refused', !r.ok && /not offered/.test(r.err), r.err)

ok('products without variants untouched through all of this', JSON.stringify((await db.query(`select price::float, name, slug from public.products where id = $1`, [PLAIN])).rows[0]) === JSON.stringify({ price: 1000, name: 'Heart', slug: 'heart' }))

// ---- Rollback --------------------------------------------------------------------
const rb = readFileSync(join(root, 'rollback_variants.sql'), 'utf8')
try { await db.query(rb); ok('rollback refuses to drop tables once orders use variants', false) } catch (e) { ok('rollback refuses to drop tables once orders use variants', /Orders already use variants/.test(e.message), e.message) }

await db.end()
const s2 = new pg.Client({ ...base, database: 'postgres' }); await s2.connect(); await s2.query(`drop database if exists ${DB}`); await s2.end()
console.log(results.join('\n'))
const failed = results.filter((x) => x.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
