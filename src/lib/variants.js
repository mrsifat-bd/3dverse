import { supabase, isSupabaseConfigured } from './supabaseClient'
import { MOCK_VARIANT_CONFIGS, MOCK_PRODUCTS } from './mockData'

// Product Variants (Size, Color, Material ...).
//
// config = {
//   groups:   [{ id, name, name_bn, values: [{ id, value, value_bn }] }],   (display order)
//   variants: [{ id, price, availability: 'in_stock'|'out_of_stock', image_url, sort, values: [valueId, ...] }]
// }
// Only active, priced variants of products whose variants are switched on ever
// reach the storefront (the database filters them). Prices shown here are for
// display; checkout prices every line again in the database.

// ---- Pure helpers (shared by product page, cart and tests) --------------------

export function hasVariants(config) {
  return Boolean(config && Array.isArray(config.groups) && config.groups.length && Array.isArray(config.variants) && config.variants.length)
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x))

// selection = { [groupId]: valueId }. Returns the variant that matches every
// group exactly, or null (never a guess).
export function resolveVariant(config, selection) {
  if (!hasVariants(config)) return null
  const picked = config.groups.map((g) => selection?.[g.id]).filter(Boolean)
  if (picked.length !== config.groups.length) return null
  return config.variants.find((v) => sameSet(v.values || [], picked)) || null
}

export const isPurchasable = (variant) => Boolean(variant && variant.availability === 'in_stock' && Number(variant.price) > 0)

// Default: the first variant in the admin's order that is in stock. Never an
// out-of-stock one; with none in stock the customer chooses.
export function defaultSelection(config) {
  if (!hasVariants(config)) return {}
  const v = config.variants.find(isPurchasable)
  return v ? selectionOf(config, v) : {}
}

export function selectionOf(config, variant) {
  const sel = {}
  for (const g of config.groups) {
    const val = g.values.find((x) => (variant.values || []).includes(x.id))
    if (val) sel[g.id] = val.id
  }
  return sel
}

// State of each value of a group given what is picked in the OTHER groups:
//   'ok'           a buyable combination exists
//   'out_of_stock' combinations exist but all are out of stock
//   'none'         no combination with the other picks (can't be chosen as is)
export function valueStates(config, selection, groupId) {
  const states = {}
  const group = config.groups.find((g) => g.id === groupId)
  if (!group) return states
  const others = config.groups.filter((g) => g.id !== groupId).map((g) => selection?.[g.id]).filter(Boolean)
  for (const val of group.values) {
    const matches = config.variants.filter((v) => (v.values || []).includes(val.id) && others.every((o) => v.values.includes(o)))
    states[val.id] = matches.some(isPurchasable) ? 'ok' : matches.length ? 'out_of_stock' : 'none'
  }
  return states
}

// The customer taps a value. Keep the other picks when that combination exists;
// otherwise move to the closest existing combination that has the tapped value
// (most other picks kept, in-stock first, admin order). Never invents one.
export function pickValue(config, selection, groupId, valueId) {
  const next = { ...selection, [groupId]: valueId }
  if (resolveVariant(config, next) || !hasVariants(config)) return next
  const candidates = config.variants.filter((v) => (v.values || []).includes(valueId))
  if (!candidates.length) return next
  const score = (v) => config.groups.filter((g) => g.id !== groupId && selection?.[g.id] && v.values.includes(selection[g.id])).length * 2 + (isPurchasable(v) ? 1 : 0)
  const best = [...candidates].sort((a, b) => score(b) - score(a))[0]
  return selectionOf(config, best)
}

export function optionsOf(config, variant) {
  if (!variant) return []
  return config.groups.map((g) => {
    const val = g.values.find((x) => (variant.values || []).includes(x.id))
    return val ? { group: g.name, group_bn: g.name_bn || null, value: val.value, value_bn: val.value_bn || null } : null
  }).filter(Boolean)
}

const pick = (en, bn, lang) => (lang === 'bn' && bn ? bn : en)
export const optionLabel = (options, lang = 'en') => (options || []).map((o) => pick(o.value, o.value_bn, lang)).join(' / ')
export const optionLines = (options, lang = 'en') => (options || []).map((o) => `${pick(o.group, o.group_bn, lang)}: ${pick(o.value, o.value_bn, lang)}`)

export const lowestPrice = (config) => {
  const inStock = (config?.variants || []).filter(isPurchasable).map((v) => Number(v.price))
  const all = (config?.variants || []).map((v) => Number(v.price)).filter((n) => n > 0)
  const list = inStock.length ? inStock : all
  return list.length ? Math.min(...list) : null
}

// ---- Data access --------------------------------------------------------------

// Variant setup of a product for its page; null = sell as a normal product.
// Never throws: if the database doesn't have variants yet, the page simply
// shows the product as before.
export async function getProductVariants(productId) {
  if (!productId) return null
  if (!isSupabaseConfigured) return MOCK_VARIANT_CONFIGS[productId] || null
  try {
    const { data, error } = await supabase.rpc('product_variant_config', { p_product_id: productId })
    if (error || !hasVariants(data)) return null
    return data
  } catch {
    return null
  }
}

// Fresh price / availability / names for variant cart lines.
export async function fetchVariantLines(ids) {
  const list = [...new Set((ids || []).filter(Boolean))].slice(0, 100)
  if (!list.length) return []
  if (!isSupabaseConfigured) return mockVariantLines(list)
  const { data, error } = await supabase.rpc('variant_cart_lines', { p_ids: list })
  if (error) throw error
  return Array.isArray(data) ? data : []
}

// True once checkout can price variant lines (database part 2 applied).
export async function variantsCheckoutReady() {
  if (!isSupabaseConfigured) return true
  const { data, error } = await supabase.rpc('variants_checkout_ready')
  return !error && data === true
}

// Demo mode (no database): same shape as variant_cart_lines().
function mockVariantLines(ids) {
  const out = []
  for (const [productId, config] of Object.entries(MOCK_VARIANT_CONFIGS)) {
    const p = MOCK_PRODUCTS.find((x) => x.id === productId)
    for (const v of config.variants) {
      if (!ids.includes(v.id) || !p) continue
      const options = optionsOf(config, v)
      out.push({
        variant_id: v.id, product_id: p.id, name: p.name, name_bn: p.name_bn || null, slug: p.slug,
        product_image: Array.isArray(p.image_url) ? p.image_url[0] : p.image_url, image_url: v.image_url || null,
        price: v.price, availability: v.availability, weight_kg: Number(p.weight_kg) || 0,
        label: optionLabel(options, 'en'), label_bn: optionLabel(options, 'bn'), options, purchasable: isPurchasable(v),
      })
    }
  }
  return out
}
