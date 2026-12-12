import { chromium, devices } from 'playwright'
import sharp from 'sharp'
// Product Variants on the storefront (demo-mode build, no Supabase needed;
// demo setups in src/lib/mockData.js with DEMO prices).
// Usage: start the built site, then  BASE_URL=http://localhost:3123 node e2e/variants.mjs
// Screenshots: e2e/out/variants/
import { mkdirSync } from 'fs'
const B = process.env.BASE_URL || 'http://localhost:3123'
const OUT = new URL('./out/variants/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) })
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ' — ' + extra : ''}`)
const ignore = /ERR_TUNNEL|Failed to load resource|WebGL|GPU stall|GroupMarkerNotSet/

// Demo photos: draw the placeholder text locally (no network), one colour per label.
const imgCache = new Map()
async function demoImage(label) {
  if (imgCache.has(label)) return imgCache.get(label)
  const hue = [...label].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="hsl(${hue},35%,82%)"/>
    <text x="400" y="410" font-family="sans-serif" font-size="56" text-anchor="middle" fill="hsl(${hue},40%,28%)">${label.replace(/[<&]/g, '')}</text></svg>`
  const png = await sharp(Buffer.from(svg)).png().toBuffer()
  imgCache.set(label, png)
  return png
}
async function page(vp = { width: 1366, height: 900 }, opts = {}) {
  const ctx = await b.newContext({ viewport: vp, ...opts })
  await ctx.route(/google|facebook|ipwho/, (r) => r.abort())
  await ctx.route(/placehold\.co/, async (r) => {
    const label = decodeURIComponent(new URL(r.request().url()).searchParams.get('text') || 'Photo')
    r.fulfill({ status: 200, contentType: 'image/png', body: await demoImage(label) })
  })
  const p = await ctx.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(e.message.slice(0, 160)))
  p.on('console', (m) => { if (m.type() === 'error' && !ignore.test(m.text())) p.errs.push(m.text().slice(0, 160)) })
  return p
}
const price = (p) => p.$eval('[data-testid="variant-price"] p', (e) => e.textContent.trim())
const status = (p) => p.$eval('[data-testid="variant-price"] p:nth-of-type(2)', (e) => e.textContent.trim())
const mainImg = (p) => p.$eval('main img[alt]', (e) => decodeURIComponent(e.getAttribute('src') || ''))
const addBtn = (p) => p.getByRole('button', { name: /^Add to cart/ })
const radio = (p, name) => p.getByRole('radio', { name, exact: true })

// ---- 1. Mini Skeleton, English ------------------------------------------------
let p = await page()
await p.goto(B + '/product/mini-skeleton', { waitUntil: 'networkidle' })
ok('size selector shows "Choose Size" with 24 cm and 34 cm', await p.getByRole('radiogroup', { name: 'Choose Size' }).count() === 1 && await radio(p, '24 cm').count() === 1 && await radio(p, '34 cm').count() === 1)
ok('default = first in-stock size (24 cm) selected', await radio(p, '24 cm').getAttribute('aria-checked') === 'true')
ok('price of 24 cm shown (৳650, demo), not the product price ৳700', (await price(p)) === '৳650', await price(p))
ok('availability + selected option shown', /In stock · Selected: 24 cm/.test(await status(p)), await status(p))
ok('24 cm has no own photo: main product photo shown', /Mini Skeleton$/.test(await mainImg(p)), await mainImg(p))
await p.screenshot({ path: OUT + '1-mini-skeleton-24cm-en.png' })
await radio(p, '34 cm').click()
await p.waitForTimeout(400)
ok('selecting 34 cm updates the price at once (৳950)', (await price(p)) === '৳950', await price(p))
ok('34 cm has its own photo: it becomes the main photo', /Mini Skeleton 34 cm/.test(await mainImg(p)), await mainImg(p))
ok('main product photos are still in the gallery', await p.$$eval('main button[aria-label^="View image"]', (bs) => bs.length) === 3)
ok('no page reload when switching (same document)', await p.evaluate(() => performance.getEntriesByType('navigation').length) === 1)
await p.screenshot({ path: OUT + '2-mini-skeleton-34cm-en.png' })
// keyboard: arrow keys move between sizes
await radio(p, '34 cm').focus(); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(200)
ok('keyboard: arrow key selects 24 cm', await radio(p, '24 cm').getAttribute('aria-checked') === 'true')
// add both sizes
await addBtn(p).click(); await p.waitForTimeout(400)
await radio(p, '34 cm').click(); await addBtn(p).click(); await p.waitForTimeout(400)
await addBtn(p).click(); await p.waitForTimeout(400) // 34 cm again -> quantity 2
let cart = await p.evaluate(() => JSON.parse(localStorage.getItem('3dv_cart') || '[]'))
ok('cart: 24 cm and 34 cm are two separate lines', cart.length === 2 && cart.map((l) => l.key).sort().join() === 'm13:mv-24,m13:mv-34', JSON.stringify(cart.map((l) => l.key)))
ok('cart: adding 34 cm again increased its quantity (2) without touching 24 cm', cart.find((l) => l.variant_id === 'mv-34')?.quantity === 2 && cart.find((l) => l.variant_id === 'mv-24')?.quantity === 1)
ok('cart line keeps product, variant, options and price snapshot', (() => { const l = cart.find((x) => x.variant_id === 'mv-34'); return l && l.product_id === 'm13' && l.price === 950 && l.options[0].group === 'Size' && l.options[0].value === '34 cm' })())
ok('no console errors (product page)', p.errs.length === 0, p.errs.join(' | '))

// ---- 2. Cart page ------------------------------------------------------------------
await p.goto(B + '/cart', { waitUntil: 'networkidle' })
const details = await p.$$eval('[data-testid="variant-line-details"]', (ds) => ds.map((d) => d.textContent.trim()))
ok('cart page shows "Size: 24 cm" and "Size: 34 cm"', details.includes('Size: 24 cm') && details.includes('Size: 34 cm'), details.join(' | '))
const subtotal = async () => p.$eval('aside, .lg\\:sticky', (e) => e.textContent)
ok('cart subtotal = 650 + 2 × 950 = ৳2,550', /৳2,550/.test(await subtotal()), (await subtotal()).slice(0, 120))
await p.screenshot({ path: OUT + '5-cart-en.png', fullPage: true })
// quantity of 24 cm +1
const rows = p.locator('div.rounded-2xl:has([data-testid="variant-line-details"])')
await rows.filter({ hasText: 'Size: 24 cm' }).getByRole('button', { name: /increase/i }).click(); await p.waitForTimeout(300)
cart = await p.evaluate(() => JSON.parse(localStorage.getItem('3dv_cart') || '[]'))
ok('changing quantity keeps the selected size (24 cm → 2)', cart.find((l) => l.variant_id === 'mv-24')?.quantity === 2 && cart.find((l) => l.variant_id === 'mv-34')?.quantity === 2)
await p.reload({ waitUntil: 'networkidle' })
const afterReload = await p.$$eval('[data-testid="variant-line-details"]', (ds) => ds.length)
ok('refreshing the page keeps both sizes in the cart', afterReload === 2)
await rows.filter({ hasText: 'Size: 24 cm' }).getByRole('button', { name: /remove/i }).click(); await p.waitForTimeout(500)
cart = await p.evaluate(() => JSON.parse(localStorage.getItem('3dv_cart') || '[]'))
ok('removing 24 cm removes only that size', cart.length === 1 && cart[0].variant_id === 'mv-34')
await p.context().close()

// ---- 3. Multi-group product (Size + Color) -----------------------------------------
p = await page()
await p.goto(B + '/product/geometric-plant-pot', { waitUntil: 'networkidle' })
ok('two option groups: Choose Size and Choose Color', await p.getByRole('radiogroup').count() === 2 && await p.getByRole('radiogroup', { name: 'Choose Color' }).count() === 1)
ok('default Small / White ৳300', (await price(p)) === '৳300' && await radio(p, 'Small').getAttribute('aria-checked') === 'true' && await radio(p, 'White').getAttribute('aria-checked') === 'true')
const blackState = await radio(p, 'Black (Out of stock)').getAttribute('data-state').catch(() => null)
ok('Small / Black is marked out of stock (struck through, announced)', blackState === 'out_of_stock', String(blackState))
await radio(p, 'Black (Out of stock)').click(); await p.waitForTimeout(300)
ok('out-of-stock combination: its price shows, Add to cart disabled with the reason', (await price(p)) === '৳320' && await addBtn(p).isDisabled() && /Out of stock/.test(await addBtn(p).textContent()) && /out of stock right now/.test(await status(p)))
ok('out-of-stock combination shows its own photo', /Plant Pot Black/.test(await mainImg(p)), await mainImg(p))
await p.screenshot({ path: OUT + '3-plant-pot-out-of-stock-en.png' })
ok('from Small / Black, Large is announced as not available', await p.locator('[role="radio"][data-value="p-l"]').getAttribute('data-state') === 'none')
await p.locator('[role="radio"][data-value="p-l"]').click(); await p.waitForTimeout(300)
// Large / Black does not exist -> moves to Large / White (never an invented combination)
ok('choosing Large from Small / Black moves to the existing Large / White (৳450)', (await price(p)) === '৳450' && await radio(p, 'White').getAttribute('aria-checked') === 'true')
const blackNow = await p.locator('[role="radio"][data-value="c-b"]').getAttribute('data-state')
ok('with Large picked, Black is shown as not available', blackNow === 'none', blackNow)
ok('Add to cart enabled for Large / White', !(await addBtn(p).isDisabled()))
await p.screenshot({ path: OUT + '4-plant-pot-large-white-en.png' })
ok('no console errors (multi-group)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 4. Bangla -----------------------------------------------------------------------
p = await page()
await p.goto(B + '/bn/product/mini-skeleton', { waitUntil: 'networkidle' })
ok('Bangla: "সাইজ বেছে নিন" with ২৪ সেমি / ৩৪ সেমি', await p.getByRole('radiogroup', { name: 'সাইজ বেছে নিন' }).count() === 1 && await radio(p, '২৪ সেমি').count() === 1)
ok('Bangla: price in Bangla digits (৳৬৫০)', (await price(p)) === '৳৬৫০', await price(p))
ok('Bangla: status text', /স্টকে আছে · বাছাই করা: ২৪ সেমি/.test(await status(p)), await status(p))
await p.screenshot({ path: OUT + '6-mini-skeleton-bn.png' })
await p.getByRole('button', { name: /কার্টে যোগ/ }).click(); await p.waitForTimeout(400)
await p.goto(B + '/bn/cart', { waitUntil: 'networkidle' })
const bnDetails = await p.$$eval('[data-testid="variant-line-details"]', (ds) => ds.map((d) => d.textContent.trim()))
ok('Bangla cart: "সাইজ: ২৪ সেমি"', bnDetails.includes('সাইজ: ২৪ সেমি'), bnDetails.join(' | '))
await p.screenshot({ path: OUT + '7-cart-bn.png', fullPage: true })
ok('no console errors (Bangla)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 5. Mobile -----------------------------------------------------------------------
p = await page(undefined, devices['iPhone 13'])
await p.goto(B + '/product/mini-skeleton', { waitUntil: 'networkidle' })
const box = await radio(p, '34 cm').boundingBox()
ok('mobile: size buttons are touch-sized (≥ 44px tall)', box && box.height >= 44, JSON.stringify(box))
await radio(p, '34 cm').click(); await p.waitForTimeout(300)
await p.locator('[data-testid="variant-selector"]').scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + '8-mobile-mini-skeleton.png' })
ok('mobile: no horizontal scroll', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
await p.goto(B + '/bn/product/geometric-plant-pot', { waitUntil: 'networkidle' })
await p.locator('[data-testid="variant-selector"]').scrollIntoViewIfNeeded()
await p.screenshot({ path: OUT + '9-mobile-plant-pot-bn.png' })
await p.context().close()

// ---- 6. Products without variants are unchanged -----------------------------------
p = await page()
await p.goto(B + '/product/human-heart-cross-section-model', { waitUntil: 'networkidle' })
ok('normal product: no variant selector, its own price, Add to cart enabled', await p.$('[data-testid="variant-selector"]') === null && /৳950/.test(await p.textContent('h1 + div, main')) && !(await addBtn(p).isDisabled()))
await addBtn(p).click(); await p.waitForTimeout(300); await addBtn(p).click(); await p.waitForTimeout(300)
cart = await p.evaluate(() => JSON.parse(localStorage.getItem('3dv_cart') || '[]'))
ok('normal product cart line unchanged (no variant, key = product id, qty 2)', cart.length === 1 && !cart[0].variant_id && cart[0].product_id === 'm2' && cart[0].quantity === 2 && !cart[0].key)
await p.goto(B + '/shop', { waitUntil: 'networkidle' })
const cards = await p.$$eval('a[href*="/product/"]', (as) => as.map((a) => a.textContent.replace(/\s+/g, ' ')))
ok('shop cards: "From ৳650" for Mini Skeleton, normal price for others', cards.some((t) => /Mini Skeleton.*From ৳650/.test(t)) && cards.some((t) => /Heart Cross-Section.*৳950/.test(t)) && !cards.some((t) => /Heart.*From/.test(t)))
await p.screenshot({ path: OUT + '10-shop-cards.png' })
const ld = await p.goto(B + '/product/mini-skeleton').then(() => p.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => x.textContent).join('')))
ok('structured data: AggregateOffer 650–950 (real saved prices)', /"AggregateOffer"/.test(ld) && /"lowPrice":650/.test(ld) && /"highPrice":950/.test(ld))
ok('no console errors (regression)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

await b.close()
console.log(results.join('\n'))
const failed = results.filter((x) => x.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
