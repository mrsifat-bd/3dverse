import { supabase } from './supabaseClient'

// Admin side of Product Variants. Reads and writes go through two
// security-definer functions that check is_admin(); there is no direct table
// access. The whole setup of a product is saved in one call (all or nothing).

let seq = 0
export const newKey = (p = 'k') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`

export const EMPTY_VARIANTS = { enabled: false, groups: [], variants: [] }

// Database shape -> editor state. Existing rows use their id as key.
export function fromDb(data) {
  const groups = (data?.groups || []).map((g) => ({
    key: g.id, id: g.id, name: g.name || '', name_bn: g.name_bn || '',
    values: (g.values || []).map((v) => ({ key: v.id, id: v.id, value: v.value || '', value_bn: v.value_bn || '' })),
  }))
  const groupOfValue = {}
  for (const g of groups) for (const v of g.values) groupOfValue[v.key] = g.key
  const variants = (data?.variants || []).map((v) => {
    const values = {}
    for (const id of v.values || []) if (groupOfValue[id]) values[groupOfValue[id]] = id
    return {
      key: v.id, id: v.id, sku: v.sku || '', price: v.price == null ? '' : String(Number(v.price)),
      availability: v.availability || 'in_stock', image_url: v.image_url || '', active: Boolean(v.active),
      ordered: Boolean(v.ordered), values,
    }
  })
  return { enabled: Boolean(data?.enabled), groups, variants }
}

// Editor state -> admin_save_product_variants() payload.
export function toPayload(state) {
  return {
    enabled: Boolean(state.enabled),
    groups: state.groups.map((g) => ({
      ...(g.id ? { id: g.id } : {}), key: g.key, name: g.name.trim(), name_bn: g.name_bn.trim(),
      values: g.values.map((v) => ({ ...(v.id ? { id: v.id } : {}), key: v.key, value: v.value.trim(), value_bn: v.value_bn.trim() })),
    })),
    variants: state.variants.map((v) => ({
      ...(v.id ? { id: v.id } : {}),
      sku: v.sku.trim(), price: String(v.price).trim() === '' ? null : Number(v.price),
      availability: v.availability, image_url: v.image_url || null, active: Boolean(v.active),
      values: state.groups.map((g) => v.values[g.key]).filter(Boolean),
    })),
  }
}

export function comboLabel(state, v) {
  return state.groups.map((g) => g.values.find((x) => x.key === v.values[g.key])?.value || '?').join(' / ')
}

export const MAX_COMBINATIONS = 200

// A new combination row: switched on, in stock, no price yet (the admin types it).
export function blankVariant(values = {}) {
  return { key: newKey('c'), sku: '', price: '', availability: 'in_stock', image_url: '', active: true, ordered: false, values }
}

const sigOf = (state, values) => state.groups.map((g) => values[g.key] || '').join('|')

// Every combination of option values that is not in the list yet, in option
// order (first value of the first option first). Only values with a name.
export function missingCombinations(state) {
  const groups = state.groups.map((g) => ({ key: g.key, values: g.values.filter((v) => v.value.trim()) }))
  if (!groups.length || groups.some((g) => !g.values.length)) return []
  const have = new Set(state.variants.map((v) => sigOf(state, v.values)))
  let combos = [{}]
  for (const g of groups) {
    const next = []
    for (const c of combos) for (const v of g.values) next.push({ ...c, [g.key]: v.key })
    combos = next
    if (combos.length > MAX_COMBINATIONS * 4) break
  }
  return combos.filter((c) => !have.has(sigOf(state, c)))
}

// Values for a newly added combination: the first one not in the list yet, so
// with one option (Size: 24 cm, 34 cm) each new row is already filled in.
export function nextCombinationValues(state) {
  return missingCombinations(state)[0] || {}
}

// The combination the product page opens on: the first one (in list order)
// that is switched on, has a price and is in stock. Mirrors defaultSelection()
// on the shop side, which reads the same order.
export function defaultVariantKey(state) {
  const ok = (v) => v.active && v.availability === 'in_stock' && Number(String(v.price).trim()) > 0 &&
    state.groups.every((g) => v.values[g.key] && g.values.some((x) => x.key === v.values[g.key]))
  return state.variants.find(ok)?.key || null
}

// Move a combination to the top of the list, which makes it the default.
export function makeDefault(state, key) {
  const v = state.variants.find((x) => x.key === key)
  return v ? { ...state, variants: [v, ...state.variants.filter((x) => x.key !== key)] } : state
}

// Friendly checks before saving (the database checks all of this again).
// Returns { form: [messages], rows: { [variantKey]: message } }.
export function validateVariants(state) {
  const form = []
  const rows = {}
  if (!state) return { form, rows }
  const names = new Set()
  state.groups.forEach((g, i) => {
    const n = g.name.trim().toLowerCase()
    if (!n) form.push(`Option group ${i + 1} needs a name (for example Size).`)
    else if (names.has(n)) form.push(`Two option groups are both called "${g.name.trim()}".`)
    names.add(n)
    if (!g.values.length) form.push(`Add at least one value to "${g.name.trim() || `group ${i + 1}`}".`)
    const vals = new Set()
    g.values.forEach((v) => {
      const t = v.value.trim().toLowerCase()
      if (!t) form.push(`A value in "${g.name.trim() || `group ${i + 1}`}" is empty.`)
      else if (vals.has(t)) form.push(`"${v.value.trim()}" is listed twice in "${g.name.trim()}".`)
      vals.add(t)
    })
  })
  const seen = {}
  for (const v of state.variants) {
    const missing = state.groups.some((g) => !v.values[g.key] || !g.values.some((x) => x.key === v.values[g.key]))
    const price = String(v.price).trim()
    if (missing) rows[v.key] = 'Pick a value for every option.'
    else if (price !== '' && !(Number(price) > 0 && Number.isInteger(Number(price)))) rows[v.key] = 'Price must be a whole number of taka above 0.'
    else if (v.active && price === '') rows[v.key] = 'Add a price, or switch this combination off.'
    if (!missing) {
      const sig = state.groups.map((g) => v.values[g.key]).join('|')
      if (seen[sig]) { rows[v.key] = 'This combination is already in the list.'; rows[seen[sig]] = rows[seen[sig]] || 'This combination is listed twice.' }
      else seen[sig] = v.key
    }
  }
  if (state.variants.length && !state.groups.length) form.push('Add an option group (for example Size) before adding combinations.')
  // Name each combination that needs attention, so the admin knows where to look.
  state.variants.forEach((v, i) => {
    if (!rows[v.key]) return
    const label = comboLabel(state, v)
    form.push(`${label.includes('?') ? `Combination ${i + 1}` : `"${label}"`}: ${rows[v.key]}`)
  })
  if (state.enabled && !state.variants.some((v) => v.active && String(v.price).trim() !== '')) {
    form.push(state.variants.length
      ? 'Variants are on, but no combination is on sale yet. Give at least one combination a price and switch it on, or turn variants off.'
      : 'Variants are on, but there is nothing to buy yet. Add a combination with a price, or turn variants off.')
  }
  return { form, rows }
}

export async function loadVariants(productId) {
  const { data, error } = await supabase.rpc('admin_product_variants', { p_product_id: productId })
  if (error) throw error
  return fromDb(data)
}

export async function saveVariants(productId, state) {
  const { data, error } = await supabase.rpc('admin_save_product_variants', { p_product_id: productId, p_config: toPayload(state) })
  if (error) throw error
  return fromDb(data)
}

// True once the database has the variant tables (part 1 applied).
export async function variantsAvailable() {
  const { data, error } = await supabase.rpc('variants_ready')
  return !error && data === true
}
