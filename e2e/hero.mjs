import { chromium } from 'playwright'
// Home hero: 3D logo (Design → Print → Deliver), step chips, trust strip, B2B link.
// Usage: start the built site (demo mode), then  BASE_URL=http://localhost:3123 node e2e/hero.mjs
// Screenshots: e2e/out/hero/
import { mkdirSync } from 'fs'
const B = process.env.BASE_URL || 'http://localhost:3123'
const OUT = new URL('./out/hero/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}) })
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ' — ' + extra : ''}`)
const ignore = /ERR_TUNNEL|Failed to load resource|placehold\.co|GroupMarkerNotSet/
async function page(opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 860 }, ...opts })
  await ctx.route(/placehold\.co|google|facebook/, (r) => r.abort())
  const p = await ctx.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(e.message.slice(0, 160)))
  p.on('console', (m) => { if (m.type() === 'error' && !ignore.test(m.text())) p.errs.push(m.text().slice(0, 160)) })
  return p
}
const phase = (p) => p.getAttribute('[data-testid=hero-panel]', 'data-phase')
const chip = (p) => p.$eval('[data-testid=hero-chip]', (e) => e.textContent.trim())
const waitPhase = (p, v) => p.waitForFunction((v) => document.querySelector('[data-testid=hero-panel]')?.dataset.phase === v, v, { timeout: 9000 }).then(() => true, () => false)

// 1. English, desktop
let p = await page()
await p.goto(B + '/', { waitUntil: 'networkidle' })
const h1 = await p.$eval('h1', (e) => e.getAttribute('aria-label'))
ok('headline is the new one', h1 === '3D Printed Products, Made for Bangladesh.', h1)
ok('"Bangladesh." has the drawn underline', await p.$eval('.hero-mark', (e) => e.textContent.trim() === 'Bangladesh.' && !!e.querySelector('.hero-underline')).catch(() => false))
const sub = await p.$eval('h1 + div p', (e) => e.textContent.trim())
ok('subtitle is the new one', sub.startsWith('Custom 3D prints for study, home and business.'), sub)
const trust = await p.$$eval('[data-testid=hero-trust] li', (ls) => ls.map((l) => l.textContent.trim()))
ok('trust strip: districts, COD, returns, WhatsApp', JSON.stringify(trust) === JSON.stringify(['All 64 districts', 'Cash on Delivery', 'Easy returns', 'WhatsApp support']), JSON.stringify(trust))
ok('Easy returns links to the refund policy', (await p.$eval('[data-testid=hero-trust] a', (a) => a.getAttribute('href'))) === '/refund-policy')
const b2b = await p.$eval('[data-testid=hero-b2b]', (a) => a.href)
ok('B2B link opens WhatsApp with a quote message', /^https:\/\/wa\.me\/\d+\?text=.*B2B/.test(decodeURIComponent(b2b)), b2b)
await p.waitForTimeout(2000) // count-up finishes
ok('5,000+ products printed', (await p.textContent('body')).includes('5,000+') && (await p.textContent('body')).includes('products printed'))
ok('old "100% / Made to order" corner badge is gone', !(await p.$('text=100%Made to order')))
ok('logo has 9 depth layers + face', (await p.$$('.hl-ext')).length === 9 && !!(await p.$('.hl-face')))
ok('starts on Design with the B2B chip', (await phase(p)) === '0' && (await chip(p)).includes('B2B & custom orders'), await chip(p))
await p.screenshot({ path: OUT + '1-design.png' })
ok('moves to Print', await waitPhase(p, '1'))
await p.waitForTimeout(700)
ok('Print chip: 100% Made to order', (await chip(p)).includes('100% Made to order'), await chip(p))
ok('layer counter shows while printing', await p.$eval('.hl-counter', (e) => getComputedStyle(e).opacity === '1'))
ok('layers are building (clip-path animating)', await p.$eval('.hl-fill', (e) => getComputedStyle(e).animationName === 'hl-print'))
await p.screenshot({ path: OUT + '2-print.png' })
ok('moves to Deliver', await waitPhase(p, '2'))
await p.waitForTimeout(1200)
ok('Deliver chip: 3-5 days delivery', (await chip(p)).includes('3-5 days delivery'), await chip(p))
const pops = await p.$$eval('.hl-pop', (as) => as.map((a) => [a.getAttribute('href'), getComputedStyle(a).opacity]))
ok('3 categories pop out, linked, with coloured icons', pops.length === 3 && pops.every(([h, o]) => h.startsWith('/category/') && o === '1') && (await p.$$('.hl-pop .cat-tile')).length === 3, JSON.stringify(pops))
ok('their icons play their motion once', await p.$eval('.hl-pop .cat-icon', (e) => getComputedStyle(e).animationName !== 'none'))
await p.screenshot({ path: OUT + '3-deliver.png' })
ok('loops back to Design', await waitPhase(p, '0'))
// Next loop: the next three categories (all categories take turns, random order)
const first = pops.map(([h]) => h)
const total = await p.evaluate(() => [...document.querySelectorAll('a[href^="/category/"]')].filter((a) => !a.classList.contains('hl-pop')).map((a) => a.getAttribute('href')).filter((h, i, all) => all.indexOf(h) === i).length)
await waitPhase(p, '2')
await p.waitForTimeout(1200)
const second = await p.$$eval('.hl-pop', (as) => as.map((a) => a.getAttribute('href')))
ok('next Deliver shows the next three categories', second.length === 3 && (total < 6 || second.every((h) => !first.includes(h))), JSON.stringify({ first, second, total }))
await waitPhase(p, '0')
ok('category pop-outs not tabbable outside Deliver', (await p.$$eval('.hl-pop', (as) => as.every((a) => a.tabIndex === -1))))
// pointer tilt
await p.mouse.move(1150, 250)
await p.waitForTimeout(400)
const tilt = await p.$eval('.hl-obj', (e) => e.style.getPropertyValue('--ty'))
ok('pointer tilts the logo in 3D', tilt && tilt !== '0.00deg', tilt)
// pauses off screen
await p.evaluate(() => window.scrollTo(0, 2500))
await p.waitForTimeout(500)
ok('pauses when scrolled away', (await p.getAttribute('[data-testid=hero-panel]', 'data-paused')) === '')
ok('EN: no console errors', p.errs.length === 0, JSON.stringify(p.errs))
await p.context().close()

// 2. Bangla
p = await page()
await p.goto(B + '/bn', { waitUntil: 'networkidle' })
ok('BN headline', (await p.$eval('h1', (e) => e.getAttribute('aria-label'))) === 'বাংলাদেশের জন্য ৩ডি প্রিন্টেড পণ্য।')
ok('BN underline on বাংলাদেশের', await p.$eval('.hero-mark', (e) => e.textContent.trim() === 'বাংলাদেশের').catch(() => false))
ok('BN chip', (await chip(p)).includes('B2B ও কাস্টম অর্ডার'), await chip(p))
await p.waitForTimeout(2000)
ok('BN 5,000+ in Bangla digits', (await p.textContent('body')).includes('৫,০০০+'))
ok('BN trust strip', (await p.$$eval('[data-testid=hero-trust] li', (ls) => ls.map((l) => l.textContent.trim()))).includes('ক্যাশ অন ডেলিভারি'))
ok('BN Easy returns link keeps /bn', (await p.$eval('[data-testid=hero-trust] a', (a) => a.getAttribute('href'))) === '/bn/refund-policy')
await waitPhase(p, '1')
await p.waitForTimeout(1500)
ok('BN layer counter uses Bangla digits', await p.$eval('.hl-count', (e) => e.matches(':lang(bn) .hl-count')))
await p.screenshot({ path: OUT + '4-bn.png' })
await p.$eval('.hl-counter', (e) => e.scrollIntoView({ block: 'center' }))
await (await p.$('.hl-counter')).screenshot({ path: OUT + '4-bn-counter.png' })
ok('BN: no console errors', p.errs.length === 0, JSON.stringify(p.errs))
await p.context().close()

// 3. Phone
p = await page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await p.goto(B + '/', { waitUntil: 'networkidle' })
ok('phone: no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
const [card, ch] = await Promise.all([p.$eval('[data-testid=hero-panel]', (e) => e.getBoundingClientRect().bottom), p.$eval('[data-testid=hero-chip]', (e) => e.getBoundingClientRect().top)])
ok('phone: chip sits below the card (does not cover it)', ch >= card, `${card} ${ch}`)
await p.$eval('[data-testid=hero-panel]', (e) => e.scrollIntoView({ block: 'center' }))
await p.screenshot({ path: OUT + '5-phone.png' })
await p.context().close()

// 4. Reduce motion: finished logo, no loop
p = await page({ reducedMotion: 'reduce' })
await p.goto(B + '/', { waitUntil: 'networkidle' })
await p.waitForTimeout(4000)
ok('reduce motion: stays on the finished logo', (await phase(p)) === '2')
ok('reduce motion: no sway animation', await p.$eval('.hl-sway', (e) => getComputedStyle(e).animationName === 'none'))
ok('reduce motion: headline words not animated', await p.$eval('.hero-word', (e) => getComputedStyle(e).animationName === 'none'))
await p.screenshot({ path: OUT + '6-reduced.png' })
await p.context().close()

await b.close()
console.log(results.join('\n'))
const failed = results.filter((x) => x.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
