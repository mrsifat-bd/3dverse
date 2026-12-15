import { chromium, devices } from 'playwright'
import { mkdirSync } from 'fs'
// About page "How we work" 3D journey (demo-mode build is fine).
// Usage: BASE_URL=http://localhost:3123 node e2e/journey.mjs   (screenshots: e2e/out/journey/)
// WebGL runs on SwiftShader in headless Chromium.
const B = process.env.BASE_URL || 'http://localhost:3123'
const OUT = new URL('./out/journey/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: GL })
const results = []
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name}${extra && !cond ? ' — ' + extra : ''}`)
const ignore = /ERR_TUNNEL|Failed to load resource|GPU stall|GroupMarkerNotSet|WebGL: |Automatic fallback to software|accounts\.google/

async function open(opts = {}, path = '/about') {
  const ctx = await b.newContext({ viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1, ...opts })
  await ctx.route(/google|facebook|ipwho|placehold/, (r) => r.abort())
  if (opts.noWebGL) await ctx.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : orig.call(this, type, ...rest) }
  })
  const p = await ctx.newPage()
  p.errs = []; p.assets = []
  p.on('pageerror', (e) => p.errs.push(e.message.slice(0, 200)))
  p.on('console', (m) => { if (m.type() === 'error' && !ignore.test(m.text())) p.errs.push(m.text().slice(0, 200)) })
  p.on('response', async (r) => { if (/\/models\//.test(r.url())) p.assets.push({ url: r.url().replace(B, ''), size: Number(r.headers()['content-length'] || 0) || (await r.body().catch(() => Buffer.alloc(0))).length }) })
  await p.goto(B + path, { waitUntil: 'networkidle' })
  return p
}
// Scroll so the journey is at global progress g (0..1).
async function go(p, g, wait = 450) {
  await p.evaluate((g) => {
    const el = document.querySelector('[data-testid=journey]')
    const r = el.getBoundingClientRect()
    // 'instant' bypasses the site's smooth scrolling so every check sees the final position.
    window.scrollTo({ top: r.top + scrollY + g * (r.height - innerHeight), behavior: 'instant' })
  }, g)
  await p.waitForTimeout(wait)
}
const label = (p) => p.$eval('[data-testid=journey-stage] ~ div p', (e) => e.textContent.trim())
const current = (p) => p.$$eval('nav button', (bs) => bs.findIndex((x) => x.getAttribute('aria-current') === 'step'))
const stageShot = async (p) => p.locator('[data-testid=journey-stage]').screenshot()
// Share of pixels that differ clearly between two PNG screenshots (same size).
async function diff(a, b2) {
  const sharp = (await import('sharp')).default
  const [x, y] = await Promise.all([a, b2].map((buf) => sharp(buf).raw().toBuffer()))
  let n = 0
  for (let i = 0; i < x.length; i += 3) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 30) n++
  return n / (x.length / 3)
}
// A stage shot taken once the eased (spring) scene has come to rest: slow CI
// machines can still be moving after a fixed wait.
async function settledShot(p, maxMs = 8000) {
  let prev = await stageShot(p)
  for (let t = 0; t < maxMs; t += 400) {
    await p.waitForTimeout(400)
    const next = await stageShot(p)
    if ((await diff(prev, next)) < 0.001) return next
    prev = next
  }
  return prev
}
// Waits for the step label to read `want` (up to maxMs); returns the last label.
async function waitLabel(p, want, maxMs = 8000) {
  let l = ''
  for (let t = 0; t <= maxMs; t += 250) { l = await label(p); if (l === want) return l; await p.waitForTimeout(250) }
  return l
}
const mode = (p) => p.getAttribute('[data-testid=journey-stage]', 'data-mode')
async function waitReady(p) {
  for (let k = 0; k < 40; k++) { if ((await mode(p)) === '3d') return true; await p.waitForTimeout(250) }
  return false
}

// ---- 1. Desktop, English ----------------------------------------------------------
let p = await open()
ok('six steps are real text on the page (server-rendered)', (await p.$$('[data-testid=journey-step]')).length === 6)
ok('before scrolling near, no 3D is loaded (lazy)', !p.assets.some((a) => /journey-skull/.test(a.url)) && (await p.$$('canvas')).length === 0)
const box0 = await p.locator('[data-testid=journey-stage]').boundingBox()
await go(p, 0.02)
ok('3D stage loads when the section is reached', await waitReady(p))
const box1 = await p.locator('[data-testid=journey-stage]').boundingBox()
ok('no layout shift when the 3D appears (stage keeps its size)', Math.abs(box0.height - box1.height) < 1 && Math.abs(box0.width - box1.width) < 1, `${box0.height} → ${box1.height}`)
const skulls = p.assets.filter((a) => /journey-skull/.test(a.url))
ok('at most two compact model files (detailed solid + light wireframe), no heavy assets', skulls.length >= 1 && skulls.length <= 2 && skulls.every((a) => a.size < 140000) && skulls.reduce((n, a) => n + a.size, 0) < 180000 && !p.assets.some((a) => /skeleton-(hi|lo)/.test(a.url)), JSON.stringify(p.assets))
for (let i = 0; i < 6; i++) {
  await go(p, (i + 0.6) / 6, 700)
  const l = await label(p)
  ok(`step ${i + 1}: stage shows "Step 0${i + 1} of 06" and the progress marks it`, l === `Step 0${i + 1} of 06` && (await current(p)) === i, `${l} / ${await current(p)}`)
  await p.screenshot({ path: `${OUT}desktop-step-${i + 1}.png` })
}
ok('the step text in view matches the scene (centred block = active step)', await p.evaluate(() => {
  const items = [...document.querySelectorAll('[data-testid=journey-step]')]
  const mid = innerHeight / 2
  const inView = items.findIndex((li) => { const r = li.getBoundingClientRect(); return r.top < mid && r.bottom > mid })
  return inView === 5
}))
// Scroll-linked and reversible: the same scroll position draws the same frame.
await go(p, 0.3, 700); const a1 = await settledShot(p)
await go(p, 0.36, 700); const a2 = await settledShot(p)
await go(p, 0.8, 700)
await go(p, 0.3, 700); const a3 = await settledShot(p)
const d12 = await diff(a1, a2), d13 = await diff(a1, a3)
ok('the scene changes with scroll position', d12 > 0.01, String(d12))
ok('scrolling back up reverses to the same frame (scroll-linked, not autoplay)', d13 < 0.005, String(d13))
ok('scrolling up moves the step back (step 02)', (await label(p)) === 'Step 02 of 06')
// Fast scroll top -> bottom -> top.
for (const g of [0, 1, 0.1, 0.95, 0.5, 0]) await go(p, g, 60)
// The site uses smooth scrolling, so the final jump animates; wait for it (up to 8 s on slow CI).
await go(p, 1, 100)
for (let k = 0; k < 80 && (await label(p)) !== 'Step 06 of 06'; k++) await p.waitForTimeout(100)
ok('fast scrolling: ends on step 06 without errors', (await label(p)) === 'Step 06 of 06' && p.errs.length === 0, `${await label(p)} ${p.errs.join(' | ')}`)
ok('final CTA: "Delivered across Bangladesh" + link to /shop', (await p.textContent('[data-testid=journey-cta]')).includes('Delivered across Bangladesh.') && (await p.getAttribute('[data-testid=journey-cta] a', 'href')) === '/shop')
// Keyboard: progress buttons jump to a step.
await go(p, 0.05, 500)
await p.getByRole('button', { name: /^Go to step 4:/ }).focus()
const focusVisible = await p.evaluate(() => getComputedStyle(document.activeElement.querySelector('span')).boxShadow !== 'none')
await p.keyboard.press('Enter')
// Smooth scrolling can take a few seconds on slow CI: wait for the label.
const kbLabel = await waitLabel(p, 'Step 04 of 06')
ok('keyboard: "Go to step 4" scrolls to step 4, with a visible focus ring', kbLabel === 'Step 04 of 06' && focusVisible, `${kbLabel} ${focusVisible}`)
ok('no horizontal overflow (desktop)', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
// Refresh in the middle, then away and back.
await go(p, (2 + 0.5) / 6, 500)
await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
await go(p, (2 + 0.5) / 6, 800)
ok('after refresh the stage matches the scroll position (step 03)', (await label(p)) === 'Step 03 of 06' && await waitReady(p))
await p.getByRole('link', { name: 'Browse the shop' }).click(); await p.waitForURL('**/shop'); await p.waitForTimeout(500)
await p.goBack({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
await go(p, (4 + 0.5) / 6, 800)
const backLabel = await waitLabel(p, 'Step 05 of 06')
ok('shop link works; browser back returns to a working journey (step 05)', backLabel === 'Step 05 of 06' && await waitReady(p), backLabel)
await p.goForward(); await p.waitForURL('**/shop'); await p.goBack(); await p.waitForTimeout(800)
ok('other About sections still there (what we do, team, values, contact)', await p.evaluate(() => ['What we do', 'What we care about', 'Contact us', 'Maksudur Rahman Rahat'].every((t) => document.body.innerText.includes(t))))
ok('no console errors (desktop)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 2. Bangla ------------------------------------------------------------------------
p = await open({}, '/bn/about')
await go(p, 0.02); await waitReady(p)
await go(p, (1 + 0.6) / 6, 700)
ok('Bangla: stage label "ধাপ ০২ / ০৬" and Bangla step title', (await label(p)) === 'ধাপ ০২ / ০৬' && (await p.textContent('[data-testid=journey-step]:nth-child(2) h3')).includes('৩ডি ডিজাইন'))
ok('Bangla: phase chips translated', (await p.textContent('[data-testid=journey-step]:nth-child(2)')).includes('স্লাইসিং'))
await p.screenshot({ path: `${OUT}bangla-step-2.png` })
await go(p, 1, 700)
ok('Bangla CTA links to /bn/shop', (await p.getAttribute('[data-testid=journey-cta] a', 'href')) === '/bn/shop' && (await p.textContent('[data-testid=journey-cta]')).includes('সারা বাংলাদেশে ডেলিভারি।'))
await p.screenshot({ path: `${OUT}bangla-step-6.png` })
ok('no console errors (Bangla)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 3. Phone -------------------------------------------------------------------------
p = await open(devices['iPhone 13'])
await go(p, 0.02); ok('phone: 3D loads', await waitReady(p))
const st = await p.locator('[data-testid=journey-stage]').boundingBox()
const vh = await p.evaluate(() => innerHeight)
ok('phone: stage is above the text and under half the screen tall', st.height < vh * 0.5 && st.height > vh * 0.35, `${st.height}/${vh}`)
for (let i = 0; i < 6; i++) {
  await go(p, (i + 0.6) / 6, 700)
  ok(`phone step ${i + 1}: stage + progress follow`, (await current(p)) === i)
  await p.screenshot({ path: `${OUT}mobile-step-${i + 1}.png` })
}
ok('phone: no horizontal overflow', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(500)
ok('phone: the page scrolls on past the journey to the footer (nothing traps scrolling)', await p.evaluate(() => innerHeight + scrollY >= document.body.scrollHeight - 2))
ok('phone: lighter model on small low-power devices, small file either way', p.assets.every((a) => a.size < 60000))
ok('no console errors (phone)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 4. Reduced motion ----------------------------------------------------------------
p = await open({ reducedMotion: 'reduce' })
await p.waitForTimeout(800)
ok('reduced motion: simple six-step version, no 3D, no sticky stage', (await p.getAttribute('[data-testid=journey]', 'data-mode')) === 'reduced' && (await p.$$('canvas')).length === 0 && (await p.$$('[data-testid=journey-step]')).length === 6)
ok('reduced motion: CTA still there', (await p.getAttribute('[data-testid=journey-cta] a', 'href')) === '/shop')
await p.locator('[data-testid=journey]').screenshot({ path: `${OUT}reduced-motion.png` })
ok('no console errors (reduced motion)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 5. No WebGL ----------------------------------------------------------------------
p = await open({ noWebGL: true })
await go(p, 0.3, 800)
ok('no WebGL: illustrations + explanation, every step still readable', (await mode(p)) === 'static' && (await p.textContent('[data-testid=journey]')).includes('The 3D view is not available on this device') && (await p.$$('[data-testid=journey-step]')).length === 6)
ok('no WebGL: stage still follows the scroll (step 02)', (await label(p)) === 'Step 02 of 06')
await p.screenshot({ path: `${OUT}no-webgl.png` })
ok('no console errors (no WebGL)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()

// ---- 6. Home page: same journey between Featured and Shop by category ------------------
p = await open({}, '/')
const order = await p.evaluate(() => {
  const hs = [...document.querySelectorAll('main h2')].map((h) => h.textContent.trim())
  return { featured: hs.indexOf('Featured products'), journey: hs.indexOf('How we work'), cats: hs.indexOf('Shop by category') }
})
ok('home: "How we work" sits after Featured and before Shop by category', order.featured >= 0 && order.featured < order.journey && order.journey < order.cats, JSON.stringify(order))
ok('home: eyebrow "From idea to reality" and six steps as text', (await p.textContent('[data-testid=journey-section]')).includes('From idea to reality') && (await p.$$('[data-testid=journey-step]')).length === 6)
ok('home: no 3D downloaded before scrolling near (page stays light)', !(await p.evaluate(() => performance.getEntriesByType('resource').some((e) => /\.glb/.test(e.name)))))
await go(p, 0.02); await waitReady(p)
await go(p, (1 + 0.5) / 6, 700)
ok('home: 3D journey works (step 02)', (await mode(p)) === '3d' && (await label(p)) === 'Step 02 of 06')
ok('home: "More about us" links to About', (await p.getAttribute('[data-testid=journey-section] a[href="/about"]', 'href')) === '/about')
await p.screenshot({ path: `${OUT}home-step-2.png` })
ok('no console errors (home)', p.errs.length === 0, p.errs.join(' | '))
await p.context().close()
p = await open({}, '/bn')
ok('home BN: "আমরা যেভাবে কাজ করি" and Bangla link to About', (await p.textContent('[data-testid=journey-section]')).includes('আমরা যেভাবে কাজ করি') && (await p.getAttribute('[data-testid=journey-section] a[href="/bn/about"]', 'href')) === '/bn/about')
await p.context().close()

// ---- About intro: headline, numbers, ordering, What we do, SEO ---------------------
for (const [path, h1, bank, title] of [
  ['/about', 'Made-to-order 3D prints, delivered across Bangladesh.', 'bank transfer', 'About Us: 3D Printing Studio in Sylhet | 3D Verse BD'],
  ['/bn/about', 'অর্ডার অনুযায়ী ৩ডি প্রিন্ট, সারা বাংলাদেশে ডেলিভারি।', 'ব্যাংক ট্রান্সফার', 'আমাদের কথা: সিলেটের ৩ডি প্রিন্টিং স্টুডিও | 3D Verse BD'],
]) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } })
  const q = await ctx.newPage(); const errs = []
  q.on('pageerror', (e) => errs.push(e.message))
  await q.goto(B + path, { waitUntil: 'networkidle' }); await q.waitForTimeout(800)
  ok(`${path}: one H1 with the new headline`, (await q.$$('h1')).length === 1 && (await q.getAttribute('h1', 'aria-label')) === h1, await q.getAttribute('h1', 'aria-label'))
  ok(`${path}: lead names Sylhet`, /Sylhet|সিলেট/.test(await q.textContent('[data-testid=about-intro]')))
  ok(`${path}: four numbers`, (await q.$$('[data-testid=about-stats] li')).length === 4)
  const order = await q.textContent('[data-testid=about-order]')
  ok(`${path}: three ordering steps, delivery charge by bKash or bank`, (await q.$$('[data-testid=about-order] li')).length === 3 && order.includes(bank) && /bKash|বিকাশ/.test(order))
  const hrefs = await q.$$eval('[data-testid=about-what] a', (a) => a.map((x) => x.getAttribute('href')))
  ok(`${path}: four "What we do" cards, each a category or the shop`, hrefs.length === 4 && hrefs.every((h) => /\/(category\/[a-z-]+|shop)$/.test(h)), hrefs.join(' '))
  ok(`${path}: title and description for search`, (await q.title()) === title && ((await q.getAttribute('meta[name=description]', 'content')) || '').length > 80, await q.title())
  const ld = JSON.parse(await q.textContent('script[type="application/ld+json"]'))
  ok(`${path}: AboutPage + Organization JSON-LD with Sylhet`, ld['@graph'][0]['@type'] === 'AboutPage' && ld['@graph'][1].address.addressLocality === 'Sylhet')
  ok(`${path}: print-layer graphic shown, hidden from screen readers`, (await q.getAttribute('[data-testid=about-print-layers]', 'aria-hidden')) === 'true')
  ok(`${path}: no page errors`, errs.length === 0, errs.join(' | '))
  await ctx.close()
}

// ---- Contact page: hero story, icons, direct contact, form preview, steps, map, SEO -------------
for (const [path, h1, chip, bank, title] of [
  ['/contact', "Have an idea? Let's make it real.", 'Cash on delivery', 'bank transfer', 'Contact Us | Custom 3D Printing in Sylhet, Bangladesh | 3D Verse BD'],
  ['/bn/contact', 'আইডিয়া আছে? চলুন বাস্তবে রূপ দিই।', 'ক্যাশ অন ডেলিভারি', 'ব্যাংক ট্রান্সফার', 'যোগাযোগ | সিলেট, বাংলাদেশে কাস্টম ৩ডি প্রিন্টিং | 3D Verse BD'],
]) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] })
  const q = await ctx.newPage(); const errs = []
  q.on('pageerror', (e) => errs.push(e.message))
  await q.goto(B + path, { waitUntil: 'networkidle' }); await q.waitForTimeout(800)
  ok(`${path}: one H1, the headline`, (await q.$$('h1')).length === 1 && (await q.getAttribute('h1', 'aria-label')) === h1)
  ok(`${path}: three trust chips`, (await q.$$('[data-testid=contact-chips] li')).length === 3 && (await q.textContent('[data-testid=contact-chips]')).includes(chip))
  ok(`${path}: chat-to-print graphic shown, hidden from screen readers`, (await q.getAttribute('[data-testid=contact-chat-print]', 'aria-hidden')) === 'true')
  const services = await q.$$eval('[data-testid=contact-services] a', (a) => a.map((x) => x.href))
  ok(`${path}: four service cards open WhatsApp with a message`, services.length === 4 && services.every((h) => /^https:\/\/wa\.me\/\d+\?text=.+/.test(h)))
  const direct = await q.$$eval('[data-testid=contact-direct] li', (li) => li.map((x) => x.querySelector('a').getAttribute('href')))
  ok(`${path}: WhatsApp, call, email and office cards`, direct.length === 4 && direct[0].startsWith('https://wa.me/') && /^tel:\+?\d{8,}$/.test(direct[1]) && direct[2].startsWith('mailto:') && direct[3] === '#location', direct.join(' '))
  const copy = q.locator('[data-testid=contact-direct] button').first()
  await copy.click(); await q.waitForTimeout(200)
  ok(`${path}: copy button copies the number`, /^\+?[\d\s-]{8,}$/.test(await q.evaluate(() => navigator.clipboard.readText())) && /Copied|কপি হয়েছে/.test(await copy.textContent()))
  await q.fill('#name', 'Test Customer'); await q.waitForTimeout(200)
  ok(`${path}: form shows a live WhatsApp preview`, (await q.textContent('[data-testid=inquiry-preview]')).includes('Test Customer'))
  ok(`${path}: three custom-order steps and a link to How we work`, (await q.$$('[data-testid=contact-steps] ol > li')).length === 3 && (await q.$$('[data-testid=contact-steps] a[href$="/about#journey-title"]')).length === 1)
  ok(`${path}: own map with Sylhet and 7 cities, Google Maps link, no third-party map`, (await q.getAttribute('[data-testid=contact-map]', 'role')) === 'img' && (await q.$$('[data-testid=contact-map] .bdm-city')).length === 7 && (await q.getAttribute('[data-testid=contact-maps-link]', 'href')).startsWith('https://www.google.com/maps/') && (await q.$$('iframe')).length === 0)
  const lds = (await q.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => x.textContent))).map((x) => JSON.parse(x))
  const graph = lds.flatMap((x) => x['@graph'] || [x])
  const faq = graph.find((x) => x['@type'] === 'FAQPage')
  ok(`${path}: ContactPage + FAQPage JSON-LD, FAQ says bKash or bank`, graph.some((x) => x['@type'] === 'ContactPage') && faq && faq.mainEntity.length === 7 && faq.mainEntity[0].acceptedAnswer.text.includes(bank))
  ok(`${path}: search title`, (await q.title()) === title, await q.title())
  ok(`${path}: no page errors`, errs.length === 0, errs.join(' | '))
  await ctx.close()
}
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })
  const q = await ctx.newPage()
  await q.goto(B + '/contact', { waitUntil: 'networkidle' })
  ok('/contact phone: no horizontal overflow', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  await ctx.close()
}

// ---- No horizontal overflow at any moment while scrolling About and Contact ---------------
for (const [path, vp] of [['/about', { width: 1280, height: 800 }], ['/contact', { width: 1280, height: 800 }], ['/contact', { width: 390, height: 844 }], ['/about', { width: 390, height: 844 }]]) {
  const ctx = await b.newContext({ viewport: vp })
  const q = await ctx.newPage()
  await q.goto(B + path, { waitUntil: 'networkidle' })
  const H = await q.evaluate(() => document.body.scrollHeight)
  let worst = 0
  for (let y = 0; y < H; y += 200) {
    await q.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), y)
    for (const w of [40, 700]) { await q.waitForTimeout(w); worst = Math.max(worst, await q.evaluate(() => document.documentElement.scrollWidth - innerWidth)) }
  }
  ok(`${path} ${vp.width}px: never wider than the screen while scrolling`, worst <= 1, `${worst}px`)
  await ctx.close()
}

await b.close()
console.log(results.join('\n'))
const failed = results.filter((x) => x.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
