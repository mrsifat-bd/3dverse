import { supabase, isSupabaseConfigured } from './supabaseClient'
import { firstImage, effectivePrice } from './format'
import { fetchVariantLines, optionLabel } from './variants'

// A cart line is enriched for display:
// { product_id, name, slug, price, image, weight_kg, in_stock, quantity }

// Same ceiling as the database (place_order): any whole number 1..1000 per
// product. It is an anti-abuse limit, not a business rule; larger orders go
// through WhatsApp / contact.
export const MAX_QTY = 1000
export const clampQty = (q) => Math.min(MAX_QTY, Math.max(1, Math.round(Number(q) || 1)))

const GUEST_KEY = '3dv_cart'
const PRODUCT_COLS = 'id,name,name_bn,slug,price,discount_percent,image_url,weight_kg,in_stock'

export function enrichLine(p, quantity) {
  return {
    product_id: p.id,
    name: p.name,
    name_bn: p.name_bn || null,
    slug: p.slug,
    price: effectivePrice(p),
    image: firstImage(p),
    weight_kg: Number(p.weight_kg) || 0,
    in_stock: p.in_stock !== false,
    quantity: clampQty(quantity),
  }
}

// ---- Guest cart (localStorage) ------------------------------------------
export function readGuestCart() {
  if (typeof window === 'undefined') return []
  try { return JSON.parse(localStorage.getItem(GUEST_KEY) || '[]') } catch { return [] }
}
export function writeGuestCart(lines) {
  if (typeof window === 'undefined') return
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(lines)) } catch {}
}
export function clearGuestCart() {
  if (typeof window === 'undefined') return
  try { localStorage.removeItem(GUEST_KEY) } catch {}
}

// ---- Logged-in cart (Supabase) ------------------------------------------
export async function dbGetCart() {
  const { data, error } = await supabase
    .from('cart_items')
    .select(`product_id, quantity, products(${PRODUCT_COLS})`)
    .order('created_at')
  if (error) throw error
  return (data || []).filter((r) => r.products).map((r) => enrichLine(r.products, r.quantity))
}

export async function dbSetQty(productId, quantity) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const q = clampQty(quantity)
  const { error } = await supabase
    .from('cart_items')
    .upsert({ user_id: user.id, product_id: productId, quantity: q }, { onConflict: 'user_id,product_id' })
  if (error) throw error
}

export async function dbAdd(productId, addQty = 1) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const { data: existing } = await supabase
    .from('cart_items').select('quantity').eq('user_id', user.id).eq('product_id', productId).maybeSingle()
  const q = clampQty((existing?.quantity || 0) + clampQty(addQty))
  const { error } = await supabase
    .from('cart_items')
    .upsert({ user_id: user.id, product_id: productId, quantity: q }, { onConflict: 'user_id,product_id' })
  if (error) throw error
}

export async function dbRemove(productId) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const { error } = await supabase.from('cart_items').delete().eq('user_id', user.id).eq('product_id', productId)
  if (error) throw error
}

export async function dbClear() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('cart_items').delete().eq('user_id', user.id)
  await supabase.from('skeleton_carts').delete().eq('user_id', user.id)
  try { await supabase.from('cart_variant_items').delete().eq('user_id', user.id) } catch {}
}

// Merge a guest cart into the logged-in cart (adds quantities).
export async function dbMergeGuest(guestLines) {
  for (const line of guestLines || []) {
    try {
      if (isSkeletonLine(line)) await dbSetSkeleton(line.config)
      else if (isVariantLine(line)) await dbAddVariant(line.variant_id, line.quantity)
      else await dbAdd(line.product_id, line.quantity)
    } catch {}
  }
}

// ---- Totals -------------------------------------------------------------
export function cartTotals(lines) {
  const subtotal = lines.reduce((s, l) => s + (Number(l.price) || 0) * (Number(l.quantity) || 0), 0)
  const weight = lines.reduce((w, l) => w + (Number(l.weight_kg) || 0) * (Number(l.quantity) || 0), 0)
  const count = lines.reduce((c, l) => c + (Number(l.quantity) || 0), 0)
  return { subtotal, weight, count }
}

// ---- Interactive Skeleton Builder line ------------------------------------
// One builder configuration per cart. Its price is NEVER taken from the
// browser: it always comes from the database function skeleton_quote(), and
// checkout re-prices it again inside place_order().
export const SKELETON_LINE_ID = 'skeleton-builder'
const SKELETON_IMAGE = '/models/skeleton-front.webp'

export function isSkeletonLine(l) {
  return l?.kind === 'skeleton' || l?.product_id === SKELETON_LINE_ID
}

export async function serverSkeletonQuote(config) {
  if (!supabase) return { ok: false, error: 'not_configured' }
  const { data, error } = await supabase.rpc('skeleton_quote', { p_config: { pieces: config?.pieces || [] } })
  if (error) return { ok: false, error: error.message }
  return data || { ok: false, error: 'no_quote' }
}

export function skeletonLine(config, q) {
  const set = q?.set
  return {
    product_id: SKELETON_LINE_ID,
    kind: 'skeleton',
    name: 'Interactive Skeleton Builder' + (set === 'full' ? ' — Complete Full Set' : set === 'half' ? ' — Complete Half Set' : ''),
    name_bn: 'ইন্টারঅ্যাক্টিভ স্কেলেটন বিল্ডার' + (set === 'full' ? ' — কমপ্লিট ফুল সেট' : set === 'half' ? ' — কমপ্লিট হাফ সেট' : ''),
    slug: null,
    href: '/skeleton-builder',
    image: SKELETON_IMAGE,
    price: q?.ok ? Number(q.total) || 0 : 0,
    weight_kg: q?.ok ? Number(q.weight_kg) || 0 : 0,
    in_stock: true,
    quantity: 1,
    valid: Boolean(q?.ok && Number(q.total) > 0),
    config: { pieces: config?.pieces || [] },
    quote: q?.ok ? q : null,
  }
}

// Re-price a stored builder line (guest carts store only the configuration).
export async function refreshSkeletonLine(line) {
  return skeletonLine(line.config, await serverSkeletonQuote(line.config))
}

export async function dbGetSkeleton() {
  const { data, error } = await supabase.from('skeleton_carts').select('config').maybeSingle()
  if (error || !data) return null
  return refreshSkeletonLine({ config: data.config })
}

export async function dbSetSkeleton(config) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const { error } = await supabase.from('skeleton_carts')
    .upsert({ user_id: user.id, config: { pieces: config?.pieces || [] }, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  if (error) throw error
}

export async function dbClearSkeleton() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('skeleton_carts').delete().eq('user_id', user.id)
}

// ---- Product variant lines (Size, Color ...) -------------------------------
// Each variant is its own line, keyed "productId:variantId", so two sizes of the
// same product never merge. The price shown comes from the database
// (variant_cart_lines); checkout prices every line again in place_order().
export const isVariantLine = (l) => Boolean(l?.variant_id)
export const lineKey = (l) => (l?.key ? l.key : isVariantLine(l) ? `${l.product_id}:${l.variant_id}` : l?.product_id)

// From a variant_cart_lines() row (fresh from the database).
export function variantLineFromRow(row, quantity) {
  return {
    key: `${row.product_id}:${row.variant_id}`,
    kind: 'variant',
    product_id: row.product_id,
    variant_id: row.variant_id,
    name: row.name,
    name_bn: row.name_bn || null,
    slug: row.slug,
    price: Number(row.price) || 0,
    image: row.image_url || row.product_image || null,
    weight_kg: Number(row.weight_kg) || 0,
    in_stock: row.availability === 'in_stock',
    availability: row.availability,
    purchasable: Boolean(row.purchasable),
    options: Array.isArray(row.options) ? row.options : [],
    label: row.label || optionLabel(row.options, 'en'),
    label_bn: row.label_bn || optionLabel(row.options, 'bn'),
    quantity: clampQty(quantity),
  }
}

// From the product page (what the customer just picked).
export function variantLineFromSelection(product, variant, options, quantity) {
  return variantLineFromRow({
    product_id: product.id, variant_id: variant.id, name: product.name, name_bn: product.name_bn, slug: product.slug,
    price: variant.price, image_url: variant.image_url, product_image: firstImage(product), weight_kg: product.weight_kg,
    availability: variant.availability, purchasable: variant.availability === 'in_stock' && Number(variant.price) > 0,
    options, label: optionLabel(options, 'en'), label_bn: optionLabel(options, 'bn'),
  }, quantity)
}

// Re-read price / availability of stored variant lines. A variant the database
// no longer offers stays in the cart, marked not purchasable, so the customer
// sees why and removes it (nothing is swapped silently).
export async function refreshVariantLines(lines) {
  const vl = (lines || []).filter(isVariantLine)
  if (!vl.length) return lines
  let rows
  try { rows = await fetchVariantLines(vl.map((l) => l.variant_id)) } catch { return lines }
  return lines.map((l) => {
    if (!isVariantLine(l)) return l
    const row = rows.find((r) => r.variant_id === l.variant_id && r.product_id === l.product_id)
    return row ? variantLineFromRow(row, l.quantity) : { ...l, key: lineKey(l), purchasable: false, gone: true }
  })
}

export async function dbGetVariantCart() {
  if (!isSupabaseConfigured) return []
  const { data, error } = await supabase.from('cart_variant_items').select('variant_id, quantity').order('created_at')
  if (error || !data?.length) return [] // table not there yet: no variant lines
  const rows = await fetchVariantLines(data.map((r) => r.variant_id))
  return data.map((r) => {
    const row = rows.find((x) => x.variant_id === r.variant_id)
    return row ? variantLineFromRow(row, r.quantity) : null
  }).filter(Boolean)
}

export async function dbAddVariant(variantId, addQty = 1) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const { data: existing } = await supabase
    .from('cart_variant_items').select('quantity').eq('user_id', user.id).eq('variant_id', variantId).maybeSingle()
  const q = clampQty((existing?.quantity || 0) + clampQty(addQty))
  const { error } = await supabase
    .from('cart_variant_items')
    .upsert({ user_id: user.id, variant_id: variantId, quantity: q }, { onConflict: 'user_id,variant_id' })
  if (error) throw error
}

export async function dbSetVariantQty(variantId, quantity) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const { error } = await supabase
    .from('cart_variant_items')
    .upsert({ user_id: user.id, variant_id: variantId, quantity: clampQty(quantity) }, { onConflict: 'user_id,variant_id' })
  if (error) throw error
}

export async function dbRemoveVariant(variantId) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not logged in')
  const { error } = await supabase.from('cart_variant_items').delete().eq('user_id', user.id).eq('variant_id', variantId)
  if (error) throw error
}
