import { chromium } from 'playwright'
import { readFileSync, mkdirSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname } from 'path'
// Account profile page against an in-memory FAKE Supabase backend (no real
// data is touched). Build with
//   NEXT_PUBLIC_SUPABASE_URL=https://qafake.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=qa-anon
// start it, then  BASE_URL=http://localhost:3124 node e2e/account.mjs
const S = dirname(fileURLToPath(import.meta.url))
const OUT = S + '/out'
mkdirSync(OUT, { recursive: true })
const B = process.env.BASE_URL || 'http://localhost:3124'
const SB = 'https://qafake.supabase.co'
const PNG = readFileSync(S + '/fixtures/photo-a.png')
const results = []
const ok = (n, c, x = '') => results.push(`${c ? 'PASS' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`)

const USER = { id: 'u-c', aud: 'authenticated', role: 'authenticated', email: 'rony@example.com', email_confirmed_at: '2026-03-02T10:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-03-02T10:00:00Z' }
const db = {
  profile: { user_id: 'u-c', full_name: 'Md Rony', phone: '01754797399', default_address: 'Zindabazar, Sylhet', avatar_url: '' },
  orders: [
    { id: 'o-1', order_number: '3D-1', status: 'new', created_at: '2026-12-10T05:00:00Z', items: [], user_id: 'u-c' },
    { id: 'o-2', order_number: '3D-2', status: 'shipped', created_at: '2026-12-01T05:00:00Z', items: [], user_id: 'u-c' },
    { id: 'o-3', order_number: '3D-3', status: 'delivered', created_at: '2026-11-01T05:00:00Z', items: [], user_id: 'u-c' },
  ],
  wishlist: [{ product_id: 'a' }, { product_id: 'b' }],
  upserts: [], uploads: 0, failSave: false, uploadDelay: 1500,
}
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const session = () => ({ access_token: 'qa-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'qa-refresh', user: USER })

async function fake(route) {
  const req = route.request(); const u = new URL(req.url()); const p = u.pathname; const m = req.method()
  const wantsObj = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '')
  const body = () => { try { return JSON.parse(req.postData() || '{}') } catch { return {} } }
  if (p.startsWith('/storage/v1/object/public/')) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
  if (p.startsWith('/storage/v1/object/avatars/') && m === 'POST') {
    await new Promise((r) => setTimeout(r, db.uploadDelay)); db.uploads++
    return json(route, { Key: p.replace('/storage/v1/object/', '') })
  }
  if (p === '/auth/v1/user') return json(route, USER)
  if (p.startsWith('/auth/v1/token')) return json(route, session())
  if (p.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204 })
  if (p.startsWith('/rest/v1/rpc/')) return json(route, p.endsWith('is_admin') ? false : [])
  if (p.startsWith('/rest/v1/')) {
    const table = p.split('/').pop()
    if (table === 'profiles' && m === 'GET') return json(route, wantsObj ? db.profile : [db.profile])
    if (table === 'profiles' && m === 'POST') {
      if (db.failSave && !('avatar_url' in body())) return json(route, { message: 'boom' }, 500)
      db.upserts.push(body()); Object.assign(db.profile, body()); return route.fulfill({ status: 201 })
    }
    if (table === 'orders' && m === 'GET') return json(route, db.orders)
    if (table === 'wishlists' && m === 'GET') return json(route, db.wishlist)
    if (m === 'GET' || m === 'HEAD') return json(route, wantsObj ? null : [])
    return route.fulfill({ status: m === 'POST' ? 201 : 204 })
  }
  return route.continue()
}

const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
const errs = []
async function context(opts = {}) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, ...opts })
  await ctx.route(SB + '/**', fake)
  await ctx.addInitScript((s) => { try { localStorage.setItem('sb-qafake-auth-token', JSON.stringify(s)); localStorage.setItem('sub_dismissed', '1') } catch {} }, session())
  return ctx
}
const watch = (p) => { p.on('pageerror', (e) => errs.push('pageerror: ' + e.message.slice(0, 200))); p.on('console', (c) => { if (c.type() === 'error' && !/Failed to load resource|ERR_TUNNEL/.test(c.text())) errs.push('console: ' + c.text().slice(0, 200)) }) }
const overflowX = (p) => p.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth)

// ---------- 1. Desktop ----------
let ctx = await context()
let p = await ctx.newPage(); watch(p)
await p.goto(B + '/account', { waitUntil: 'networkidle' })
await p.getByTestId('maker-card').waitFor({ timeout: 15000 })
await p.waitForTimeout(1600) // count-up + ring intro
const card = await p.getByTestId('maker-card').innerText()
ok('maker card: name, email, member since, verified', /Md Rony/.test(card) && /rony@example\.com/.test(card) && /Member since 2 Mar 2026/.test(card) && /Verified email/.test(card), card.replace(/\n/g, ' | '))
const stat = async (id) => (await p.locator(`[data-stat="${id}"]`).innerText()).trim()
ok('stats: 3 orders, 2 in progress, 2 saved', (await stat('orders')) === '3' && (await stat('active')) === '2' && (await stat('saved')) === '2', `${await stat('orders')}/${await stat('active')}/${await stat('saved')}`)
ok('ring laid once on arrival (intro, not looping)', (await p.getByTestId('print-ring').getAttribute('data-state')) === 'intro'
  && (await p.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.classList?.contains('pr-bead') && a.playState === 'running').length)) === 0)
ok('form filled from profile', (await p.locator('#name').inputValue()) === 'Md Rony' && (await p.locator('#phone').inputValue()) === '01754797399' && (await p.locator('#addr').inputValue()) === 'Zindabazar, Sylhet')
ok('no save bar before any change', (await p.getByTestId('save-bar').count()) === 0)
ok('valid phone shows a tick', (await p.getByTestId('phone-ok').count()) === 1)
ok('nav: profile marked as current page', (await p.locator('aside a[aria-current="page"]').innerText()).includes('Profile'))
await p.locator('aside a', { hasText: 'My Orders' }).hover(); await p.waitForTimeout(350)
ok('nav: highlight slides to the hovered item', (await p.locator('.an-pill').evaluate((e) => e.style.getPropertyValue('--at'))) === '1')
await p.mouse.move(900, 50); await p.waitForTimeout(350)
ok('nav: highlight returns to the current page', (await p.locator('.an-pill').evaluate((e) => e.style.getPropertyValue('--at'))) === '0')
await p.screenshot({ path: OUT + '/account-desktop.png', fullPage: true })

// whitespace-only edit is not a change
await p.locator('#name').fill('Md Rony  '); await p.waitForTimeout(400)
ok('whitespace-only edit: no save bar', (await p.getByTestId('save-bar').count()) === 0)

// change → bar → discard
await p.locator('#name').fill('Md Rony Ahmed'); await p.waitForTimeout(450)
ok('change shows the save bar', /unsaved changes/.test(await p.getByTestId('save-bar').innerText()))
ok('name in card follows the field', /Md Rony Ahmed/.test(await p.getByTestId('maker-card').innerText()))
await p.getByRole('button', { name: 'Discard' }).click(); await p.waitForTimeout(500)
ok('discard restores the saved values and hides the bar', (await p.locator('#name').inputValue()) === 'Md Rony' && (await p.getByTestId('save-bar').count()) === 0)

// phone validation
await p.locator('#phone').fill('0175'); await p.waitForTimeout(200)
ok('half-typed phone: no error yet', !(await p.locator('#phone-help').innerText()).includes('Please enter'))
await p.locator('#addr').click(); await p.waitForTimeout(300)
ok('wrong phone after leaving the field: error + Save disabled', (await p.locator('#phone-help').innerText()).includes('Please enter') && (await p.getByRole('button', { name: 'Save changes' }).isDisabled()) && (await p.locator('#phone').getAttribute('aria-invalid')) === 'true')
await p.locator('#phone').fill('017 1163-3409'); await p.waitForTimeout(300)
ok('spaces and dashes accepted', (await p.getByTestId('phone-ok').count()) === 1 && !(await p.getByRole('button', { name: 'Save changes' }).isDisabled()))

// save
await p.locator('#addr').fill('  House 4, Road 2, Zindabazar, Sylhet  ')
await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(700)
const last = db.upserts.at(-1) || {}
ok('saved trimmed values (one request)', db.upserts.length === 1 && last.phone === '01711633409' && last.default_address === 'House 4, Road 2, Zindabazar, Sylhet' && last.full_name === 'Md Rony', JSON.stringify(last))
ok('saved tick shown', (await p.locator('.pf-tick').count()) === 1 && /Saved/.test(await p.getByTestId('save-bar').innerText()))
await p.screenshot({ path: OUT + '/account-saved.png' })
await p.waitForTimeout(3000)
ok('bar goes away after saving', (await p.getByTestId('save-bar').count()) === 0)
ok('Enter on nothing changed sends nothing', await (async () => { await p.locator('#name').press('Enter'); await p.waitForTimeout(400); return db.upserts.length === 1 })())

// failed save keeps the edit
db.failSave = true
await p.locator('#name').fill('Rony QA'); await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(800)
ok('failed save: alert shown, edit kept', /could not be saved/.test(await p.getByTestId('save-bar').innerText()) && (await p.locator('#name').inputValue()) === 'Rony QA')
db.failSave = false
await p.getByRole('button', { name: 'Discard' }).click(); await p.waitForTimeout(400)

// photo upload: ring prints while uploading
await p.evaluate(() => window.scrollTo(0, 0))
await p.getByTestId('avatar-input').setInputFiles(S + '/fixtures/photo-a.png')
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(400)
ok('uploading: ring is printing, nozzle running', (await p.getByTestId('print-ring').getAttribute('data-state')) === 'printing'
  && (await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.animationName === 'pr-spin').length)) === 1)
ok('uploading: preview shown at once', /^blob:/.test(await p.locator('.pr-face img').getAttribute('src')))
await p.screenshot({ path: OUT + '/account-printing.png', clip: { x: 0, y: 0, width: 1280, height: 520 } })
await p.waitForTimeout(2000)
ok('upload done: ring finished, photo saved', (await p.getByTestId('print-ring').getAttribute('data-state')) === 'done' && db.uploads === 1 && /\/storage\/v1\/object\/public\/avatars\/u-c\//.test(await p.locator('.pr-face img').getAttribute('src')))
ok('upload done: message', /photo is updated/.test(await p.locator('[role="status"]').first().innerText()))
await p.waitForTimeout(900)
ok('no animation keeps running after upload', (await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && /^pr-/.test(a.animationName || '')).length)) === 0)

// keyboard: photo picker opens from the ring
const chooser = p.waitForEvent('filechooser', { timeout: 2000 }).then(() => true).catch(() => false)
await p.locator('.pr-pick').focus(); await p.keyboard.press('Enter')
ok('keyboard: Enter on the photo opens the file picker', await chooser)
ok('desktop: no horizontal overflow', (await overflowX(p)) <= 0)

// dark theme screenshot
await p.evaluate(() => { localStorage.setItem('theme', 'dark'); document.documentElement.classList.add('dark') }); await p.waitForTimeout(300)
await p.screenshot({ path: OUT + '/account-dark.png', fullPage: true })
await ctx.close()

// ---------- 2. Phone ----------
ctx = await context({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
p = await ctx.newPage(); watch(p)
await p.goto(B + '/account', { waitUntil: 'networkidle' }); await p.getByTestId('maker-card').waitFor(); await p.waitForTimeout(1500)
ok('phone: tabs on top, side list hidden', await p.locator('nav.an-tabs').isVisible() && !(await p.locator('aside').isVisible()))
ok('phone: no horizontal overflow', (await overflowX(p)) <= 0, String(await overflowX(p)))
await p.screenshot({ path: OUT + '/account-phone.png', fullPage: true })
await p.locator('#addr').fill('Amberkhana, Sylhet'); await p.waitForTimeout(400)
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300)
const bar = await p.getByTestId('save-bar').boundingBox()
const vh = await p.evaluate(() => window.innerHeight)
ok('phone: save bar stays in view, one row', bar && bar.y + bar.height <= vh && bar.y > 0 && bar.height < 70, JSON.stringify(bar) + ' vh=' + vh)
await p.screenshot({ path: OUT + '/account-phone-bar.png' })
await ctx.close()

// ---------- 3. Bangla ----------
ctx = await context()
p = await ctx.newPage(); watch(p)
await p.goto(B + '/bn/account', { waitUntil: 'networkidle' }); await p.getByTestId('maker-card').waitFor(); await p.waitForTimeout(1600)
const bn = await p.locator('main').innerText()
ok('bn: Bangla labels and digits', /ব্যক্তিগত তথ্য/.test(bn) && /সদস্য/.test(bn) && (await p.locator('[data-stat="orders"]').innerText()).trim() === '৩', (await p.locator('[data-stat="orders"]').innerText()))
await ctx.close()

// ---------- 4. Reduced motion ----------
ctx = await context({ reducedMotion: 'reduce' })
p = await ctx.newPage(); watch(p)
await p.goto(B + '/account', { waitUntil: 'networkidle' }); await p.getByTestId('maker-card').waitFor(); await p.waitForTimeout(500)
db.uploadDelay = 1200
await p.getByTestId('avatar-input').setInputFiles(S + '/fixtures/photo-a.png'); await p.waitForTimeout(300)
ok('reduced motion: no ring animation even while uploading', (await p.evaluate(() => document.getAnimations().filter((a) => /^pr-|^mk-/.test(a.animationName || '')).length)) === 0)
ok('reduced motion: numbers shown straight away', (await p.locator('[data-stat="orders"]').innerText()).trim() === '3')
await p.waitForTimeout(1500)
await ctx.close()

// ---------- 5. Signed out → login ----------
ctx = await b.newContext(); await ctx.route(SB + '/**', (r) => (new URL(r.request().url()).pathname === '/auth/v1/user' ? r.fulfill({ status: 401, body: '{}' }) : fake(r)))
p = await ctx.newPage()
await p.goto(B + '/account', { waitUntil: 'networkidle' }); await p.waitForTimeout(1200)
ok('signed out: sent to login with next', /\/login\?next=%2Faccount|\/login\?next=\/account/.test(p.url()), p.url())
await ctx.close()

ok('no page errors', errs.length === 0, errs.slice(0, 5).join(' || '))
await b.close()
console.log(results.join('\n'))
const failed = results.filter((r) => r.startsWith('FAIL')).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
