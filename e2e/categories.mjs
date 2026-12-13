import { chromium } from 'playwright'
// Medical / Bones category split + navbar (demo-mode build, no Supabase needed).
// Usage: start the built site, then  BASE_URL=http://localhost:3123 node e2e/categories.mjs
// Screenshots: e2e/out/categories/
import { mkdirSync } from 'fs'
const B = process.env.BASE_URL || 'http://localhost:3123'
const OUT = new URL('./out/categories/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ' — ' + extra : ''}`)
const ignore = /ERR_TUNNEL|Failed to load resource|placehold\.co|WebGL|GPU stall|GroupMarkerNotSet/
async function page(vp = { width: 1366, height: 900 }) {
  const ctx = await b.newContext({ viewport: vp })
  await ctx.route(/placehold\.co|google|facebook/, (r) => r.abort())
  const p = await ctx.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(e.message.slice(0, 160)))
  p.on('console', (m) => { if (m.type() === 'error' && !ignore.test(m.text())) p.errs.push(m.text().slice(0, 160)) })
  return p
}
const navLabels = (p, sel) => p.$$eval(sel, (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]))

// 1. Navbar, English + Bangla, desktop
let p = await page()
await p.goto(B + '/', { waitUntil: 'networkidle' })
let nav = await navLabels(p, 'header nav[aria-label] a')
ok('navbar EN: Home | Shop | Bones | About | Contact', JSON.stringify(nav) === JSON.stringify([['Home', '/'], ['Shop', '/shop'], ['Bones', '/category/bones'], ['About', '/about'], ['Contact', '/contact']]), JSON.stringify(nav))
await p.screenshot({ path: OUT + '1-navbar-en.png', clip: { x: 0, y: 0, width: 1366, height: 80 } })
await p.goto(B + '/bn', { waitUntil: 'networkidle' })
nav = await navLabels(p, 'header nav[aria-label] a')
ok('navbar BN: হোম | শপ | হাড় | আমাদের কথা | যোগাযোগ', JSON.stringify(nav.map((x) => x[0])) === JSON.stringify(['হোম', 'শপ', 'হাড়', 'আমাদের কথা', 'যোগাযোগ']) && nav[2][1] === '/bn/category/bones', JSON.stringify(nav))
await p.screenshot({ path: OUT + '2-navbar-bn.png', clip: { x: 0, y: 0, width: 1366, height: 80 } })
ok('no console errors (home)', p.errs.length === 0, p.errs.join(' | '))
await p.goto(B + '/', { waitUntil: 'networkidle' })
const h2s = await p.$$eval('main h2', (hs) => hs.map((h) => h.textContent.trim()))
ok('home: Featured products comes before Shop by category', h2s.indexOf('Featured products') > -1 && h2s.indexOf('Featured products') < h2s.indexOf('Shop by category'), JSON.stringify(h2s))
await p.context().close()

// 2. Mobile menu
p = await page({ width: 390, height: 844 })
await p.goto(B + '/', { waitUntil: 'networkidle' })
await p.getByRole('button', { name: /open menu/i }).click(); await p.waitForTimeout(400)
const mob = await p.$$eval('header a', (as) => as.filter((a) => a.offsetParent && a.closest('[class*="md:hidden"], .md\\:hidden') ).map((a) => a.textContent.trim()))
ok('mobile menu: Home, Shop, Bones, 3D Skeleton Builder, About, Contact', JSON.stringify(mob.slice(0, 6)) === JSON.stringify(['Home', 'Shop', 'Bones', '3D Skeleton Builder', 'About', 'Contact']), JSON.stringify(mob))
ok('mobile menu has no old item', !mob.some((x) => /Medical & Bone/.test(x)))
const menuBg = await p.$eval('#mobile-menu', (el) => getComputedStyle(el).backgroundColor)
ok('mobile menu background is solid (not see-through)', /^rgb\(/.test(menuBg) || /rgba\(.*,\s*1\)$/.test(menuBg), menuBg)
const solid = (c) => /^rgb\(/.test(c) || /rgba\(.*,\s*1\)$/.test(c)
ok('header is solid while the phone menu is open', solid(await p.$eval('header', (el) => getComputedStyle(el).backgroundColor)))
ok('page under the phone menu is dimmed', await p.$eval('[data-testid="mobile-menu-backdrop"]', (el) => getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0.5)'))
await p.waitForTimeout(800)
await p.screenshot({ path: OUT + '3-mobile-menu.png' })
await p.locator('#mobile-menu').getByRole('link', { name: '3D Skeleton Builder' }).click(); await p.waitForURL('**/skeleton-builder')
ok('mobile menu builder entry opens the builder', p.url().endsWith('/skeleton-builder'))
await p.getByRole('button', { name: /open menu/i }).click(); await p.waitForTimeout(800)
ok('mobile menu highlights only the builder there', (await p.$$eval('#mobile-menu a[aria-current="page"]', (as) => as.map((a) => a.textContent.trim()))).join() === '3D Skeleton Builder')
await p.goto(B + '/bn', { waitUntil: 'networkidle' })
await p.getByRole('button', { name: /মেনু|menu/i }).first().click(); await p.waitForTimeout(800)
const mobBn = await p.$$eval('#mobile-menu a', (as) => as.map((a) => a.textContent.trim()))
ok('Bangla mobile menu has the builder under হাড়', mobBn.indexOf('৩ডি স্কেলেটন বিল্ডার') === mobBn.indexOf('হাড়') + 1, JSON.stringify(mobBn))
await p.screenshot({ path: OUT + '3b-mobile-menu-bn.png' })
// Phone menu on the Shop page, light (day) and dark (night) mode.
for (const theme of ['light', 'dark']) {
  await p.evaluate((t) => localStorage.setItem('theme', t), theme)
  await p.goto(B + '/shop', { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: /open menu/i }).click(); await p.waitForTimeout(800)
  const isDark = await p.evaluate(() => document.documentElement.classList.contains('dark'))
  const bg = await p.$eval('#mobile-menu', (el) => getComputedStyle(el).backgroundColor)
  const hb = await p.$eval('header', (el) => getComputedStyle(el).backgroundColor)
  const want = theme === 'dark' ? 'rgb(32, 30, 23)' : 'rgb(251, 250, 247)'
  ok(`${theme} mode: phone menu and header are solid`, isDark === (theme === 'dark') && bg === want && solid(hb), `${bg} ${hb}`)
  await p.screenshot({ path: OUT + `3c-mobile-menu-shop-${theme}.png` })
  await p.mouse.click(200, 800); await p.waitForTimeout(500)
  ok(`${theme} mode: tapping the dimmed page closes the menu`, (await p.$('#mobile-menu')) === null)
}
await p.evaluate(() => localStorage.removeItem('theme'))
await p.goto(B + '/', { waitUntil: 'networkidle' })
await p.getByRole('button', { name: /open menu/i }).click(); await p.waitForTimeout(800)
await p.locator('#mobile-menu').getByRole('link', { name: 'Bones', exact: true }).click(); await p.waitForURL('**/category/bones')
ok('mobile menu Bones opens the Bones category', p.url().endsWith('/category/bones'))
await p.screenshot({ path: OUT + '4-mobile-bones.png', fullPage: false })
await p.context().close()

// 3. Bones category
p = await page()
let r = await p.goto(B + '/category/bones', { waitUntil: 'networkidle' })
ok('/category/bones is 200', r.status() === 200)
ok('Bones heading', (await p.locator('h1').textContent()).trim() === 'Bones')
const card = p.locator('section[aria-labelledby="builder-feature-title"]')
ok('builder feature card on Bones (once)', (await card.count()) === 1)
ok('builder card title + CTA to the existing builder', /Build Your Own Human Skeleton/.test(await card.textContent()) && (await card.locator('a').getAttribute('href')) === '/skeleton-builder')
ok('builder card shows the set prices from the catalogue', /16,300/.test(await card.textContent()) && /23,500/.test(await card.textContent()))
const bonesProducts = await p.$$eval('main a[href^="/product/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))])
ok('Bones lists bone products only (demo: skull, spine, pelvis)', bonesProducts.length === 3 && !bonesProducts.some((h) => /heart/.test(h)), bonesProducts.join(','))
const cardBox = await card.boundingBox(); const firstProd = await p.locator('main a[href^="/product/"]').first().boundingBox()
ok('builder card sits above the products', cardBox && firstProd && cardBox.y < firstProd.y)
const html = await p.content()
ok('Bones canonical', /<link rel="canonical" href="https:\/\/3dversebd\.com\/category\/bones"/.test(html))
ok('Bones hreflang en + bn', /hreflang="bn" href="https:\/\/3dversebd\.com\/bn\/category\/bones"/i.test(html) && /hreflang="en" href="https:\/\/3dversebd\.com\/category\/bones"/i.test(html))
ok('Bones breadcrumb Home / Shop / Bones', /"name":"Shop"/.test(html) && /"item":"https:\/\/3dversebd\.com\/category\/bones"/.test(html))
await p.screenshot({ path: OUT + '5-bones-en.png', fullPage: true })
await card.locator('a').click(); await p.waitForURL('**/skeleton-builder')
ok('CTA opens the builder', /3D Skeleton Builder/.test(await p.locator('h1').textContent()))
ok('navbar keeps Bones highlighted on the builder', /text-clay/.test(await p.locator('header nav[aria-label] a[href="/category/bones"]').getAttribute('class')))
ok('builder breadcrumb goes to Bones', (await p.locator('nav[aria-label] a[href="/category/bones"]').count()) >= 1)
ok('no console errors (bones + builder)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// 4. Bangla Bones + language switch keeps the category
p = await page()
r = await p.goto(B + '/bn/category/bones', { waitUntil: 'networkidle' })
ok('/bn/category/bones is 200 with Bangla heading', r.status() === 200 && (await p.locator('h1').textContent()).trim() === 'হাড়')
ok('Bangla builder card', /নিজেই তৈরি করুন আপনার Skeleton Set/.test(await p.locator('section[aria-labelledby="builder-feature-title"]').textContent()))
await p.screenshot({ path: OUT + '6-bones-bn.png', fullPage: true })
const sw = p.locator('header').getByRole('button', { name: /^EN —/ }).first()
if (await sw.count()) { await sw.click(); await p.waitForURL((u) => !u.pathname.startsWith('/bn')); ok('language switch keeps the Bones page', new URL(p.url()).pathname === '/category/bones', p.url()) }
else ok('language switch keeps the Bones page', false, 'switch not found')
await p.context().close()

// 5. Medical category
p = await page()
r = await p.goto(B + '/category/medical', { waitUntil: 'networkidle' })
ok('/category/medical is 200', r.status() === 200 && (await p.locator('h1').textContent()).trim() === 'Medical')
const medProducts = await p.$$eval('main a[href^="/product/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))])
ok('Medical lists only medical products (demo: heart, mini skeleton)', medProducts.length === 2 && medProducts.some((h) => /heart/.test(h)) && medProducts.some((h) => /mini-skeleton/.test(h)), medProducts.join(','))
ok('no builder card on Medical', (await p.locator('section[aria-labelledby="builder-feature-title"]').count()) === 0)
await p.screenshot({ path: OUT + '7-medical-en.png', fullPage: true })
r = await p.goto(B + '/bn/category/medical', { waitUntil: 'networkidle' })
ok('/bn/category/medical Bangla heading', r.status() === 200 && (await p.locator('h1').textContent()).trim() === 'মেডিকেল')
await p.context().close()

// 6. Old URL redirects, unknown category 404
p = await page()
for (const [from, to] of [['/category/medical-bone-models', '/category/bones'], ['/bn/category/medical-bone-models', '/bn/category/bones'], ['/category/medical-bone-models?ref=fb', '/category/bones?ref=fb']]) {
  const res = await p.request.get(B + from, { maxRedirects: 0 })
  ok(`redirect ${from} -> ${to} (308)`, res.status() === 308 && res.headers().location === to, `${res.status()} ${res.headers().location}`)
}
r = await p.goto(B + '/category/medical-bone-models', { waitUntil: 'networkidle' })
ok('old URL ends on Bones (no loop)', new URL(p.url()).pathname === '/category/bones' && r.status() === 200)
r = await p.goto(B + '/category/no-such-category', { waitUntil: 'domcontentloaded' })
ok('unknown category is a real 404', r.status() === 404)
await p.context().close()

// 7. Shop filters
p = await page()
await p.goto(B + '/shop', { waitUntil: 'networkidle' })
// Categories are tappable boxes (icon + name + count), not a dropdown.
const catOpts = await p.$$eval('[data-testid="category-boxes"] button', (bs) => bs.map((b) => [b.dataset.category, b.textContent.trim(), !!b.querySelector('svg')]))
ok('shop: no category dropdown any more', (await p.locator('select[aria-label="Category"]').count()) === 0)
ok('shop: All, Medical, Bones first, then the others', catOpts[0][0] === 'all' && catOpts[1][0] === 'medical' && catOpts[2][0] === 'bones' && catOpts.length > 4, JSON.stringify(catOpts.slice(0, 4)))
ok('shop: every category box has an icon', catOpts.every((c) => c[2]))
ok('shop: old category not listed', !catOpts.some(([v]) => v === 'medical-bone-models'))
ok('shop: counts shown (Medical 2, Bones 3)', /2$/.test(catOpts[1][1]) && /3$/.test(catOpts[2][1]), JSON.stringify(catOpts.slice(1, 3)))
ok('shop: "All" is selected at first', (await p.locator('[data-category="all"]').getAttribute('aria-pressed')) === 'true')
const tones = await p.$$eval('[data-testid="category-boxes"] .cat-tile', (ts) => ts.map((t) => [t.dataset.tone, getComputedStyle(t).color]))
ok('shop: each category icon has its own colour', new Set(tones.map((t) => t[1])).size === tones.length, JSON.stringify(tones))
await p.locator('[data-category="bones"]').hover(); await p.waitForTimeout(250)
ok('shop: hovering a box animates its icon (Bones wiggles)', (await p.$eval('[data-category="bones"] .cat-icon', (e) => getComputedStyle(e).animationName)) === 'cat-wiggle')
await p.mouse.move(0, 0)
await p.emulateMedia({ reducedMotion: 'reduce' }); await p.locator('[data-category="medical"]').hover(); await p.waitForTimeout(250)
ok('shop: reduced motion keeps the colour but no icon motion', (await p.$eval('[data-category="medical"] .cat-icon', (e) => getComputedStyle(e).animationName)) === 'none')
await p.emulateMedia({ reducedMotion: 'no-preference' }); await p.mouse.move(0, 0)
const allCount = async () => (await p.locator('[aria-live="polite"]').first().textContent()).match(/\d+/)?.[0]
const total = await allCount()
await p.locator('[data-testid="category-boxes"] [data-category="bones"]').click(); await p.waitForTimeout(400)
ok('shop filter Bones = 3', (await allCount()) === '3' && (await p.locator('[data-category="bones"]').getAttribute('aria-pressed')) === 'true')
const shopCard = p.locator('section[aria-labelledby="builder-feature-title"]')
ok('shop Bones shows the builder card with its CTA', (await shopCard.count()) === 1 && (await shopCard.locator('a').getAttribute('href')) === '/skeleton-builder')
await p.screenshot({ path: OUT + '8-shop-bones.png' })
await p.locator('[data-testid="category-boxes"] [data-category="medical"]').click(); await p.waitForTimeout(400)
ok('shop filter Medical = 2', (await allCount()) === '2')
ok('builder card hidden for other categories', (await p.locator('section[aria-labelledby="builder-feature-title"]').count()) === 0)
await p.locator('[data-testid="category-boxes"] [data-category="all"]').click(); await p.waitForTimeout(400)
ok('shop All shows everything again', (await allCount()) === total)
await p.goto(B + '/shop?category=medical-bone-models', { waitUntil: 'networkidle' }); await p.waitForTimeout(400)
ok('old ?category= link opens Bones', (await allCount()) === '3')
await p.goto(B + '/shop?category=bones', { waitUntil: 'networkidle' }); await p.waitForTimeout(400)
ok('shop ?category=bones link shows the builder card', (await p.locator('section[aria-labelledby="builder-feature-title"]').count()) === 1)
await p.goto(B + '/shop', { waitUntil: 'networkidle' })
ok('shop "All" has no builder card', (await p.locator('section[aria-labelledby="builder-feature-title"]').count()) === 0)
await p.goto(B + '/bn/shop', { waitUntil: 'networkidle' })
const bnOpts = await p.$$eval('[data-testid="category-boxes"] button', (bs) => bs.map((b) => b.textContent.trim()))
ok('shop BN: মেডিকেল and হাড় boxes, Bangla counts', bnOpts.some((x) => /^মেডিকেল/.test(x)) && bnOpts.some((x) => /^হাড়/.test(x)) && bnOpts.some((x) => /[০-৯]$/.test(x)))
// Phone: the boxes sit in two rows that scroll sideways, the page itself does not.
await p.setViewportSize({ width: 390, height: 844 })
await p.goto(B + '/shop?category=bones', { waitUntil: 'networkidle' }); await p.waitForTimeout(400)
const phone = await p.evaluate(() => { const g = document.querySelector('[data-testid="category-boxes"]'); const tops = [...new Set([...g.children].map((c) => c.offsetTop))]; const a = g.querySelector('[aria-pressed="true"]').getBoundingClientRect(); return { rows: tops.length, pageOverflow: document.documentElement.scrollWidth > innerWidth, activeVisible: a.left >= 0 && a.right <= innerWidth } })
ok('shop phone: categories in 2 sideways-scrolling rows, no page overflow, picked box in view', phone.rows === 2 && !phone.pageOverflow && phone.activeVisible, JSON.stringify(phone))
await p.screenshot({ path: OUT + '9-shop-phone-categories.png' })
ok('no console errors (shop)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// 8. Sitemap
p = await page()
const sm = await (await p.request.get(B + '/sitemap.xml')).text()
ok('sitemap has /category/bones and /category/medical', sm.includes('/category/bones') && sm.includes('/category/medical<') || sm.includes('/category/medical'))
ok('sitemap has no old category URL', !sm.includes('medical-bone-models'))
await p.context().close()

await b.close()
console.log(results.join('\n'))
const failed = results.filter((x) => x.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
