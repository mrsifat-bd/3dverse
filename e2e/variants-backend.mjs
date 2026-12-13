import { chromium, devices } from 'playwright'
import { readFileSync, mkdirSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
// Product Variants: admin management, logged-in cart, checkout and order
// history against an in-memory FAKE Supabase backend (no real data touched).
// Build with NEXT_PUBLIC_SUPABASE_URL=https://qafake.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=qa-anon,
// start it, then  BASE_URL=http://localhost:3124 node e2e/variants-backend.mjs
const S = dirname(fileURLToPath(import.meta.url))
const OUT = S + '/out/variants'
mkdirSync(OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://localhost:3124'
const SB = 'https://qafake.supabase.co'
const PNG = readFileSync(S + '/fixtures/photo-a.png')
const results = []
const ok = (n, c, x = '') => results.push(`${c ? 'PASS' : 'FAIL'} ${n}${x && !c ? ' — ' + x : ''}`)

const USER = { id: 'u-admin', aud: 'authenticated', role: 'authenticated', email: '3dverse.bd@gmail.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const IMG = (n) => `${SB}/storage/v1/object/public/product-images/${n}.webp`
const MINI = { id: 'p-mini', name: 'Mini Skeleton', name_bn: 'মিনি স্কেলেটন', slug: 'mini-skeleton', price: 700, description: 'Articulated mini skeleton', category: 'medical', tags: ['skeleton'], image_url: [IMG('mini')], in_stock: true, weight_kg: 0.4, created_at: '2026-10-01T00:00:00Z' }
const POT = { id: 'p-pot', name: 'Plant Pot', slug: 'plant-pot', price: 300, description: 'Pot', category: 'home-decor', tags: [], image_url: [IMG('pot')], in_stock: true, weight_kg: 0.2, created_at: '2026-10-02T00:00:00Z' }
// Mini Skeleton starts the way the migration leaves it: sizes there, no prices, off.
const db = {
  products: [MINI, POT],
  variants: {
    'p-mini': { enabled: false, groups: [{ id: 'g-size', name: 'Size', name_bn: 'সাইজ', values: [{ id: 'v-24', value: '24 cm', value_bn: '২৪ সেমি' }, { id: 'v-34', value: '34 cm', value_bn: '৩৪ সেমি' }] }],
      variants: [{ id: 'mv-24', sku: null, price: null, availability: 'in_stock', image_url: null, active: false, values: ['v-24'], ordered: false }, { id: 'mv-34', sku: null, price: null, availability: 'in_stock', image_url: null, active: false, values: ['v-34'], ordered: false }] },
    'p-pot': { enabled: false, groups: [], variants: [] },
  },
  saves: [], productUpdates: [], placed: [], uploads: 0, checkoutReady: true,
  cartVariant: [{ variant_id: 'mv-34', quantity: 2 }, { variant_id: 'pv-sb', quantity: 1 }],
}
let idn = 0
const nid = (p) => `${p}-new-${++idn}`
// Same rules the database applies (subset): ids kept, new rows get ids, keys resolved.
function fakeSave(pid, cfg) {
  const keyMap = {}
  const groups = cfg.groups.map((g) => ({ id: g.id || nid('g'), name: g.name, name_bn: g.name_bn || null,
    values: g.values.map((v) => { const id = v.id || nid('v'); keyMap[v.key || id] = id; keyMap[id] = id; return { id, value: v.value, value_bn: v.value_bn || null } }) }))
  const sigs = new Set()
  const variants = cfg.variants.map((v) => {
    const values = v.values.map((k) => keyMap[k])
    const sig = [...values].sort().join()
    if (sigs.has(sig)) throw new Error('The combination is listed twice.')
    sigs.add(sig)
    if (v.active && v.price == null) throw new Error('Combination has no price yet.')
    return { id: v.id || nid('c'), sku: v.sku || null, price: v.price, availability: v.availability, image_url: v.image_url, active: v.active, values, ordered: false }
  })
  db.variants[pid] = { enabled: cfg.enabled, groups, variants }
  return db.variants[pid]
}
const LINES = {
  'mv-34': { variant_id: 'mv-34', product_id: 'p-mini', name: 'Mini Skeleton', name_bn: 'মিনি স্কেলেটন', slug: 'mini-skeleton', product_image: IMG('mini'), image_url: IMG('mini-34'), price: 950, availability: 'in_stock', weight_kg: 0.4, label: '34 cm', label_bn: '৩৪ সেমি', options: [{ group: 'Size', group_bn: 'সাইজ', value: '34 cm', value_bn: '৩৪ সেমি' }], purchasable: true },
  'pv-sb': { variant_id: 'pv-sb', product_id: 'p-pot', name: 'Plant Pot', name_bn: null, slug: 'plant-pot', product_image: IMG('pot'), image_url: null, price: 320, availability: 'out_of_stock', weight_kg: 0.2, label: 'Small / Black', label_bn: 'ছোট / কালো', options: [{ group: 'Size', group_bn: 'সাইজ', value: 'Small', value_bn: 'ছোট' }, { group: 'Color', group_bn: 'রং', value: 'Black', value_bn: 'কালো' }], purchasable: false },
}
const ORDER = { id: 'o-v1', order_number: '3D-20261212-001', user_id: 'u-admin', customer_name: 'QA Customer', customer_phone: '01712345678', customer_address: 'House 1, Road 2', police_station: 'Sylhet Sadar, Sylhet', note: '', status: 'new', payment_status: 'pending', delivery_charge: 70, discount: 0, weight_kg: 1.0, subtotal: 2850, total: 2850, cod_amount: 2850, created_at: '2026-12-12T10:00:00Z',
  items: [{ product_id: 'p-mini', variant_id: 'mv-34', name: 'Mini Skeleton — 34 cm', name_bn: 'মিনি স্কেলেটন — ৩৪ সেমি', unit_price: 950, qty: 2, options: LINES['mv-34'].options, details: ['Size: 34 cm'] },
    { product_id: 'm2', name: 'Human Heart Cross-Section Model', unit_price: 950, qty: 1 }] }

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const eqv = (u, k) => (u.searchParams.get(k) || '').replace(/^eq\./, '')
async function fake(route) {
  const req = route.request(); const u = new URL(req.url()); const p = u.pathname; const m = req.method()
  const wantsObj = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '')
  const body = () => { try { return JSON.parse(req.postData() || '{}') } catch { return {} } }
  if (p.startsWith('/storage/v1/object/public/')) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
  if (p === '/auth/v1/user') return json(route, USER)
  if (p.startsWith('/auth/v1/token')) return json(route, session())
  if (p.startsWith('/rest/v1/rpc/')) {
    const fn = p.split('/').pop(); const a = body()
    if (fn === 'is_admin') return json(route, true)
    if (fn === 'admin_products') return json(route, db.products)
    if (fn === 'admin_product') return json(route, db.products.filter((x) => x.id === a.p_id))
    if (fn === 'variants_ready') return json(route, true)
    if (fn === 'variants_checkout_ready') return db.checkoutReady ? json(route, true) : json(route, { message: 'function not found', code: 'PGRST202' }, 404)
    if (fn === 'admin_product_variants') return json(route, db.variants[a.p_product_id])
    if (fn === 'admin_save_product_variants') {
      db.saves.push(a)
      try { return json(route, fakeSave(a.p_product_id, a.p_config)) } catch (e) { return json(route, { message: e.message, code: 'P0001' }, 400) }
    }
    if (fn === 'variant_cart_lines') return json(route, (a.p_ids || []).map((id) => LINES[id]).filter(Boolean))
    if (fn === 'place_order') { db.placed.push(a); return json(route, { order_number: '3D-20261212-002', cod: 1900, delivery: 70, order_id: 'o-v2' }) }
    return json(route, wantsObj ? {} : [])
  }
  if (p.startsWith('/rest/v1/')) {
    const table = p.split('/')[3]
    if (table === 'products' && m === 'PATCH') { db.productUpdates.push(body()); return json(route, wantsObj ? { id: eqv(u, 'id') } : [{ id: eqv(u, 'id') }]) }
    if (table === 'cart_items' && m === 'GET') return json(route, [{ product_id: 'm2', quantity: 1, products: { id: 'm2', name: 'Human Heart Cross-Section Model', slug: 'human-heart-cross-section-model', price: 950, image_url: [IMG('heart')], in_stock: true, weight_kg: 0.2 } }])
    if (table === 'cart_variant_items') {
      if (m === 'GET') return json(route, db.cartVariant)
      if (m === 'DELETE') { const v = eqv(u, 'variant_id'); db.cartVariant = v ? db.cartVariant.filter((r) => r.variant_id !== v) : []; return route.fulfill({ status: 204 }) }
      if (m === 'POST') { const r = body(); const row = Array.isArray(r) ? r[0] : r; db.cartVariant = [...db.cartVariant.filter((x) => x.variant_id !== row.variant_id), { variant_id: row.variant_id, quantity: row.quantity }]; return route.fulfill({ status: 201 }) }
    }
    if (table === 'orders' && m === 'GET') return json(route, wantsObj ? ORDER : [ORDER])
    if (m === 'GET' || m === 'HEAD') return json(route, wantsObj ? null : [])
    return route.fulfill({ status: m === 'POST' ? 201 : 204 })
  }
  return json(route, {})
}
function session() {
  return { access_token: 'qa-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'qa-refresh', user: USER }
}

const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
async function context(opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, ...opts })
  await ctx.route(SB + '/**', fake)
  await ctx.route(/google|facebook|ipwho|placehold/, (r) => r.abort())
  await ctx.route(B + '/api/admin/product-images', (route) => { db.uploads++; json(route, { url: IMG(`qa-variant-${db.uploads}`) }) })
  await ctx.route(B + '/api/revalidate', (route) => json(route, { ok: true }))
  await ctx.addInitScript((s) => { try { localStorage.setItem('sb-qafake-auth-token', JSON.stringify(s)); localStorage.setItem('sub_dismissed', '1') } catch {} }, session())
  const p = await ctx.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push('pageerror: ' + e.message.slice(0, 200)))
  p.on('console', (msg) => { if (msg.type() === 'error' && !/ERR_|Failed to load resource|WebSocket|realtime|404/i.test(msg.text())) p.errs.push(msg.text().slice(0, 200)) })
  return p
}

// ---------- 1. Admin: Mini Skeleton as a simple list ----------
let p = await context()
await p.goto(B + '/admin/products/p-mini', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
const ed = p.getByTestId('variants-editor')
const rows = () => ed.getByTestId('variant-row')
ok('admin: simple list — default (this product) 24 cm, then 34 cm', await ed.isVisible() && (await ed.getAttribute('data-mode')) === 'simple' && (await rows().count()) === 2 &&
  (await rows().first().getAttribute('data-default')) === 'true' && (await rows().first().getByLabel('Name customers see').inputValue()) === '24 cm' && (await rows().nth(1).getByLabel('Name customers see').inputValue()) === '34 cm')
ok('admin: prices not set, variants off (product sells at ৳700)', (await p.inputValue('#price-mv-24')) === '' && (await p.inputValue('#price-mv-34')) === '' && /main price \(৳700\)/.test(await ed.innerText()))
ok('admin: no option groups or combination pickers to learn', (await ed.getByRole('button', { name: /Add option|Add combination|Add all/ }).count()) === 0 && (await ed.locator('select').count()) === 0)
await ed.scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + '/11-admin-mini-skeleton-before.png', fullPage: true })
// both rows were hidden by the migration: show them again
while (await ed.getByRole('button', { name: /Show again/ }).count()) await ed.getByRole('button', { name: /Show again/ }).first().click()
await p.locator('#variants-enabled').click()
ok('admin: a row without a price says so plainly', (await rows().nth(1).getByText('Add a price.', { exact: true }).count()) === 1 && /"34 cm": Add a price/.test(await ed.getByTestId('variant-problems').innerText()))
await rows().first().getByRole('button', { name: 'Use the main price ৳700' }).click()
ok('admin: the default takes the main price with one tap', (await p.inputValue('#price-mv-24')) === '700')
await p.fill('#price-mv-34', '950') // QA value only
// Drag & drop a photo onto 34 cm (same server pipeline as product photos).
const dropB64 = readFileSync(S + '/fixtures/photo-b.png').toString('base64')
const dt = await p.evaluateHandle((b64) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const d = new DataTransfer(); d.items.add(new File([bin], 'photo-b.png', { type: 'image/png' })); return d }, dropB64)
await rows().nth(1).getByTestId('variant-dropzone').dispatchEvent('drop', { dataTransfer: dt }); await p.waitForTimeout(800)
ok('admin: photo dropped on 34 cm; the default uses the main photos', db.uploads === 1 && (await rows().nth(1).getByText('Drag a new photo here, or click to replace').count()) === 1 && (await rows().first().getByText(/Uses the main product photos/).count()) === 1)
// live preview: tap 34 cm, see its price
const pv = ed.getByTestId('variant-preview')
await pv.getByRole('button', { name: '34 cm' }).click()
ok('admin: preview shows what customers see (tap 34 cm → ৳950)', /Choose Size/.test(await pv.innerText()) && /৳950/.test(await pv.innerText()))
ok('admin: no problems left', (await ed.getByTestId('variant-problems').count()) === 0)
await p.screenshot({ path: OUT + '/12-admin-mini-skeleton-priced.png', fullPage: true })
await ed.screenshot({ path: OUT + '/12b-editor-mini-skeleton.png' })
await p.getByRole('button', { name: 'Save changes' }).click()
await p.waitForURL('**/admin/products', { timeout: 10000 }).catch(() => {})
const save = db.saves.at(-1)?.p_config
ok('admin save: one call, same ids, default first, prices, photo, on', save && save.enabled === true && JSON.stringify(save.variants.map((v) => [v.id, v.price, v.active, v.values, v.image_url ? 'img' : null])) === JSON.stringify([['mv-24', 700, true, ['v-24'], null], ['mv-34', 950, true, ['v-34'], 'img']]), JSON.stringify(save))
ok('admin save: the product\'s own price (৳700) is not changed', db.productUpdates.length === 1 && Number(db.productUpdates[0].price) === 700, JSON.stringify(db.productUpdates[0] || {}).slice(0, 80))
ok('no console errors (admin Mini Skeleton)', p.errs.length === 0, p.errs.join(' | '))

// ---------- 2. Admin: a product with no variants yet ----------
await p.goto(B + '/admin/products/p-pot', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
const ed2 = p.getByTestId('variants-editor')
const rows2 = () => ed2.getByTestId('variant-row')
ok('admin: off and empty, one switch to start', (await rows2().count()) === 0 && /Switch on to add versions/.test(await ed2.innerText()))
await p.locator('#variants-enabled').click()
ok('admin: switching on gives the default (main price ৳300) + one empty variant, cursor in its name', (await rows2().count()) === 2 && (await rows2().first().locator('input[type=number]').inputValue()) === '300' &&
  await rows2().nth(1).getByLabel('Name customers see').evaluate((el) => el === document.activeElement))
await ed2.getByLabel('Title above the buttons').fill('Size'); await ed2.getByLabel('Title in Bangla (optional)').fill('সাইজ')
await rows2().first().getByLabel('Name customers see').fill('Small'); await rows2().first().getByLabel('Name in Bangla (optional)').fill('ছোট')
await rows2().nth(1).getByLabel('Name customers see').fill('Large'); await rows2().nth(1).locator('input[type=number]').fill('450')
await rows2().nth(1).getByLabel('Name customers see').press('Enter')
ok('admin: Enter on the last name adds the next variant', (await rows2().count()) === 3)
await rows2().nth(2).getByLabel('Name customers see').fill('large'); await rows2().nth(2).locator('input[type=number]').fill('500')
ok('admin: same name twice is flagged', (await ed2.getByText('Two variants are both called "large".', { exact: true }).count()) >= 1)
await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(600)
ok('admin: the product is not saved while the variants have a problem', db.saves.length === 1 && (await p.getByTestId('form-error-bottom').innerText()).includes('Product Variants'))
await rows2().nth(2).getByLabel('Name customers see').fill('Extra Large')
await rows2().nth(2).getByRole('switch').click() // out of stock
await ed2.scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + '/13-admin-simple-new.png', fullPage: true })
await ed2.screenshot({ path: OUT + '/13b-editor-new.png' })
await p.getByRole('button', { name: 'Save changes' }).click()
await p.waitForURL('**/admin/products', { timeout: 10000 }).catch(() => {})
const s2 = db.saves.at(-1)?.p_config
ok('admin save: one title, three variants in list order, default at the main price', s2 && s2.groups.length === 1 && s2.groups[0].name === 'Size' && s2.groups[0].name_bn === 'সাইজ' &&
  JSON.stringify(s2.groups[0].values.map((v) => [v.value, v.value_bn])) === JSON.stringify([['Small', 'ছোট'], ['Large', ''], ['Extra Large', '']]) &&
  JSON.stringify(s2.variants.map((v) => [v.price, v.availability, v.active])) === JSON.stringify([[300, 'in_stock', true], [450, 'in_stock', true], [500, 'out_of_stock', true]]), JSON.stringify(s2).slice(0, 400))
ok('admin save: Plant Pot main price stays ৳300', Number(db.productUpdates.at(-1).price) === 300)
// server-side refusal is shown to the admin
await p.goto(B + '/admin/products/p-pot', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
await p.route(SB + '/rest/v1/rpc/admin_save_product_variants', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'A combination you removed has been ordered before, so it can\'t be deleted. Switch it off instead.', code: 'P0001' }) }))
await p.getByTestId('variants-editor').getByTestId('variant-row').last().getByRole('button', { name: /^Delete/ }).click()
await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(800)
ok('admin: a refusal from the database is shown, admin stays on the page', /variants were not: A combination you removed has been ordered before/.test(await p.getByTestId('form-error-bottom').innerText()) && /\/admin\/products\/p-pot/.test(p.url()))
await p.unroute(SB + '/rest/v1/rpc/admin_save_product_variants')
ok('no console errors (admin new product variants)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---------- 3. Logged-in cart + checkout ----------
p = await context()
await p.goto(B + '/cart', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
const det = await p.$$eval('[data-testid="variant-line-details"]', (ds) => ds.map((d) => d.textContent.trim()))
ok('logged-in cart: variant lines from the account cart with today\'s price', det.some((d) => d.startsWith('Size: 34 cm')) && det.some((d) => d.startsWith('Size: Small · Color: Black')), det.join(' | '))
ok('logged-in cart: out-of-stock line explains what to do', det.some((d) => /Out of stock now\. Please remove it/.test(d)))
await p.screenshot({ path: OUT + '/14-cart-logged-in-out-of-stock.png', fullPage: true })
await p.goto(B + '/checkout', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
ok('checkout: blocked while a line can\'t be bought, with a link to the cart', (await p.getByTestId('variant-checkout-blocked').count()) === 1)
await p.goto(B + '/cart', { waitUntil: 'networkidle' }); await p.waitForTimeout(600)
await p.locator('div.rounded-2xl:has-text("Color: Black")').getByRole('button', { name: /remove/i }).click(); await p.waitForTimeout(800)
ok('removing the out-of-stock line removes only it', db.cartVariant.length === 1 && db.cartVariant[0].variant_id === 'mv-34')
await p.goto(B + '/checkout', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
const summary = await p.locator('main').innerText()
ok('checkout summary: product, "Size: 34 cm", unit price × qty and line total', /Mini Skeleton/.test(summary) && /Size: 34 cm/.test(summary) && /৳950 × 2/.test(summary) && /৳1,900/.test(summary) && (await p.getByTestId('variant-checkout-blocked').count()) === 0, summary.slice(0, 300))
await p.screenshot({ path: OUT + '/15-checkout-summary-en.png', fullPage: true })
await p.getByText('Continue to delivery details').click(); await p.waitForTimeout(400)
await p.fill('#name', 'QA Customer'); await p.fill('#phone', '01712345678'); await p.fill('#addr', 'House 1, Road 2, Zindabazar')
await p.click('button[aria-haspopup="listbox"]'); await p.waitForTimeout(200)
await p.keyboard.type('Sylhet Sadar'); await p.waitForTimeout(300)
await p.locator('[role="listbox"] button').first().click(); await p.waitForTimeout(200)
await p.getByText('Continue to payment').click(); await p.waitForTimeout(500)
await p.fill('#txn', 'QA12345678')
await p.getByRole('button', { name: 'Confirm order' }).click()
await p.waitForURL('**/checkout/success**', { timeout: 10000 }).catch(() => {})
const sent = db.placed.at(-1)?.p_items || []
const vline = sent.find((i) => i.variant_id)
ok('order sent with product id + variant id + quantity only (no price, no total)', vline && vline.product_id === 'p-mini' && vline.variant_id === 'mv-34' && vline.quantity === 2 && Object.keys(vline).length === 3, JSON.stringify(sent))
ok('normal product line sent exactly as before', sent.some((i) => i.product_id === 'm2' && !i.variant_id && Object.keys(i).length === 2), JSON.stringify(sent))
ok('success page reached', p.url().includes('/checkout/success'))
ok('no console errors (cart + checkout)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// Bangla checkout + database not ready yet
db.cartVariant = [{ variant_id: 'mv-34', quantity: 2 }]
p = await context()
await p.goto(B + '/bn/checkout', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
ok('Bangla checkout: "সাইজ: ৩৪ সেমি"', /সাইজ: ৩৪ সেমি/.test(await p.locator('main').innerText()))
await p.screenshot({ path: OUT + '/16-checkout-summary-bn.png', fullPage: true })
db.checkoutReady = false
await p.goto(B + '/checkout', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
ok('before the checkout database update, variant lines are held back (never sent at the wrong price)', /can’t be checked out just yet/.test(await p.getByTestId('variant-checkout-blocked').innerText().catch(() => '')))
db.checkoutReady = true
await p.context().close()

// ---------- 4. Order history (customer) and admin orders ----------
p = await context()
await p.goto(B + '/account/orders', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
await p.getByText('3D-20261212-001').first().click(); await p.waitForTimeout(500)
const hist = await p.getByTestId('order-variant').first().innerText().catch(() => '')
ok('order history shows the saved size and price', /Mini Skeleton — 34 cm/.test(hist) && /Size: 34 cm/.test(hist) && /৳950/.test(hist), hist)
await p.screenshot({ path: OUT + '/17-order-history.png', fullPage: true })
await p.goto(B + '/bn/account/orders', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
await p.getByText(/3D-20261212-001|৩D/).first().click().catch(() => {}); await p.waitForTimeout(500)
const histBn = await p.getByTestId('order-variant').first().innerText().catch(() => '')
ok('Bangla order history: "সাইজ: ৩৪ সেমি"', /মিনি স্কেলেটন — ৩৪ সেমি/.test(histBn) && /সাইজ: ৩৪ সেমি/.test(histBn), histBn)
await p.context().close()

// ---------- 5. Mobile admin + checkout ----------
p = await context(devices['iPhone 13'])
await p.goto(B + '/admin/products/p-mini', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
await p.getByTestId('variants-editor').scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + '/18-mobile-admin-variants.png' })
await p.getByTestId('variants-editor').screenshot({ path: OUT + '/18b-mobile-editor.png' })
ok('mobile admin: no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
await p.goto(B + '/checkout', { waitUntil: 'networkidle' }); await p.waitForTimeout(800)
await p.screenshot({ path: OUT + '/19-mobile-checkout.png' })
await p.context().close()

await b.close()
console.log(results.join('\n'))
const failed = results.filter((x) => x.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
