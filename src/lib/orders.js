import { supabase, isSupabaseConfigured } from './supabaseClient'
import { validateBkashTransactionId } from './bkash'

// ---- Status vocabularies -------------------------------------------------

// Our internal order lifecycle.
export const ORDER_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'ready', label: 'Ready for delivery' },
  { value: 'sent_to_steadfast', label: 'Sent to Steadfast' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'returned', label: 'Returned' },
  { value: 'failed', label: 'Failed' },
]

export function orderStatusLabel(v) {
  return ORDER_STATUSES.find((s) => s.value === v)?.label || v || '—'
}

// Steadfast delivery_status -> friendly label (from their official docs).
export const STEADFAST_STATUS_LABELS = {
  pending: 'Pending',
  in_review: 'In review',
  hold: 'On hold',
  delivered: 'Delivered',
  partial_delivered: 'Partially delivered',
  cancelled: 'Cancelled',
  delivered_approval_pending: 'Delivered (approval pending)',
  partial_delivered_approval_pending: 'Partial (approval pending)',
  cancelled_approval_pending: 'Cancelled (approval pending)',
  unknown_approval_pending: 'Unknown (approval pending)',
  unknown: 'Unknown',
}

export function steadfastStatusLabel(v) {
  if (!v) return 'Not created'
  return STEADFAST_STATUS_LABELS[v] || v
}

// Public customer tracking URL (no secret involved). Configurable via a
// public env var; falls back to Steadfast's tracking page.
export function trackingUrlFor(code) {
  if (!code) return ''
  const base = (process.env.NEXT_PUBLIC_STEADFAST_TRACKING_URL_BASE || 'https://steadfast.com.bd/t').replace(/\/$/, '')
  return `${base}/${code}`
}

// Map a Steadfast delivery_status onto our internal order status (conservative).
export function mapSteadfastToOrderStatus(deliveryStatus) {
  switch (deliveryStatus) {
    case 'delivered':
    case 'partial_delivered':
      return 'delivered'
    case 'cancelled':
      return 'cancelled'
    default:
      return 'shipped' // in_review / pending / hold / approval-pending -> in the courier's hands
  }
}

// ---- Money: one source of truth ------------------------------------------

// COD business model: the customer pays the full total on delivery.
// Shop rule: on website orders the customer pays the DELIVERY charge up front
// by bKash, and only the product price (less any discount) is collected in
// cash on delivery. Manual orders added by the admin have no bKash payment,
// so the courier collects everything.
// Website orders always belong to a customer account (place_order sets
// user_id); manual admin orders never do.
export function isDeliveryPrepaid(order) {
  return Boolean(order?.user_id) && order?.payment_status !== 'rejected'
}

export function computeTotals({ items = [], delivery_charge = 0, discount = 0, deliveryPrepaid = false }) {
  const subtotal = items.reduce(
    (s, i) => s + (Number(i.unit_price) || 0) * (Number(i.qty) || 0),
    0
  )
  const delivery = Number(delivery_charge) || 0
  const total = Math.max(0, subtotal + delivery - (Number(discount) || 0))
  const cod_amount = Math.max(0, total - (deliveryPrepaid ? delivery : 0))
  return { subtotal, total, cod_amount }
}

// The amount the courier must collect for an order, from its own fields
// (never trusts a stored cod_amount that an older admin save may have inflated).
export function codForOrder(order) {
  return computeTotals({ items: order?.items || [], delivery_charge: order?.delivery_charge, discount: order?.discount, deliveryPrepaid: isDeliveryPrepaid(order) }).cod_amount
}

// ---- Validation ----------------------------------------------------------

// Bangladeshi mobile: 11 digits starting 01 (Steadfast requires exactly 11 digits).
export function normalisePhone(p) {
  return String(p || '').replace(/[\s-]/g, '')
}
export function isValidBDPhone(p) {
  return /^01\d{9}$/.test(normalisePhone(p))
}

export function validateOrderInput({ customer_name, customer_phone, customer_address, items }) {
  const errors = {}
  if (!customer_name || customer_name.trim().length < 2) errors.customer_name = 'Please enter your full name.'
  if (!isValidBDPhone(customer_phone)) errors.customer_phone = 'Enter a valid 11-digit number (e.g. 01712345678).'
  if (!customer_address || customer_address.trim().length < 10) errors.customer_address = 'Enter a full delivery address (area, thana, district).'
  if (!Array.isArray(items) || items.length === 0) errors.items = 'No product selected.'
  else if (items.some((i) => !(Number(i.qty) > 0))) errors.items = 'Quantity must be at least 1.'
  return { ok: Object.keys(errors).length === 0, errors }
}

// ---- Data access ---------------------------------------------------------

// Customer-facing: create an order (anonymous insert allowed by RLS).
export async function createOrder(input) {
  if (!isSupabaseConfigured) return { ok: false, error: 'Ordering is not available right now.' }
  const items = (input.items || []).map((i) => ({
    product_id: String(i.product_id || ''),
    name: i.name || '',
    slug: i.slug || '',
    unit_price: Number(i.unit_price) || 0,
    qty: Math.max(1, Math.round(Number(i.qty) || 1)),
  }))
  const check = validateOrderInput({ ...input, items })
  if (!check.ok) return { ok: false, error: 'Please check the form and try again.', errors: check.errors }

  // Anonymous customers submit through a security-definer RPC (see migration):
  // it computes totals server-side, forces a fresh "new" order, and returns
  // only the order number — the orders table itself is not readable by anon.
  const { data, error } = await supabase.rpc('create_customer_order', {
    p_name: input.customer_name.trim(),
    p_phone: normalisePhone(input.customer_phone),
    p_address: input.customer_address.trim(),
    p_note: (input.note || '').trim(),
    p_items: items,
  })
  if (error) return { ok: false, error: 'Could not place the order. Please try again.' }
  return { ok: true, order_number: data }
}

// Customer checkout: places the order via the security-definer place_order RPC
// (server recomputes all money; COD = product subtotal, delivery prepaid via bKash).
// True once the database can price builder lines at checkout (migration part 2).
export async function skeletonCheckoutReady() {
  if (!isSupabaseConfigured) return false
  const { data, error } = await supabase.rpc('skeleton_checkout_ready')
  return !error && data === true
}

export async function placeOrder({ customer_name, customer_phone, customer_address, police_station, note, items, transaction_id }) {
  if (!isSupabaseConfigured) return { ok: false, error: 'Ordering is not available right now.' }
  // Cart lines carry `quantity`; the shared validator counts `qty`. Without this
  // mapping every checkout failed with "Please check your details".
  const check = validateOrderInput({
    customer_name, customer_phone, customer_address,
    items: (items || []).map((i) => ({ ...i, qty: i.qty ?? i.quantity })),
  })
  if (!check.ok) return { ok: false, error: 'Please check your details and try again.', errors: check.errors }
  // FORMAT validation only (the same rule the backend re-checks). A valid format
  // is NOT a verified payment — an admin verifies the actual bKash payment later.
  const txn = validateBkashTransactionId(transaction_id)
  if (!txn.ok) return { ok: false, error: txn.error }
  const { data, error } = await supabase.rpc('place_order', {
    p_name: customer_name.trim(),
    p_phone: normalisePhone(customer_phone),
    p_address: customer_address.trim(),
    p_note: (note || '').trim(),
    // A skeleton builder line sends only its configuration; the database prices it.
    p_items: items.map((i) => (i.kind === 'skeleton'
      ? { kind: 'skeleton', config: { pieces: Array.isArray(i.config?.pieces) ? i.config.pieces : [] } }
      // A variant line sends only which variant; the database prices it.
      : i.variant_id ? { product_id: i.product_id, variant_id: i.variant_id, quantity: Math.max(1, Math.round(Number(i.quantity) || 1)) }
      : { product_id: i.product_id, quantity: Math.max(1, Math.round(Number(i.quantity) || 1)) })),
    p_transaction_id: txn.value,
    p_police_station: (police_station || '').trim(),
  })
  if (error) return { ok: false, error: error.message }
  return { ok: true, ...data }
}

// Admin: manually create an order (phone / WhatsApp / walk-in — from outside
// the web). Admin is trusted, so money is computed from the entered lines via
// the same computeTotals source of truth. Items may be catalog products or
// custom off-catalog lines. order_number is generated atomically by the DB
// default (concurrency-safe). If created as "confirmed", the invoice trigger
// fires via a follow-up status update.
export async function adminCreateOrder(input) {
  if (!isSupabaseConfigured) return { ok: false, error: 'Ordering is not available right now.' }
  const items = (input.items || [])
    .map((i) => ({
      product_id: i.product_id || null,
      name: (i.name || '').trim(),
      slug: i.slug || '',
      unit_price: Math.max(0, Number(i.unit_price) || 0),
      qty: Math.max(1, Math.round(Number(i.qty) || 1)),
    }))
    .filter((i) => i.name)
  const check = validateOrderInput({
    customer_name: input.customer_name, customer_phone: input.customer_phone,
    customer_address: input.customer_address, items,
  })
  if (!check.ok) return { ok: false, error: 'Please check the form and try again.', errors: check.errors }

  const delivery_charge = Math.max(0, Number(input.delivery_charge) || 0)
  const discount = Math.max(0, Number(input.discount) || 0)
  const weight_kg = Math.max(0, Number(input.weight_kg) || 0)
  const t = computeTotals({ items, delivery_charge, discount })

  const { data, error } = await supabase
    .from('orders')
    .insert({
      customer_name: input.customer_name.trim(),
      customer_phone: normalisePhone(input.customer_phone),
      customer_address: input.customer_address.trim(),
      customer_email: (input.customer_email || '').trim().toLowerCase(),
      police_station: (input.police_station || '').trim(),
      note: (input.note || '').trim(),
      items,
      subtotal: t.subtotal, delivery_charge, discount, total: t.total, cod_amount: t.cod_amount, weight_kg,
      status: 'new', payment_status: 'pending',
    })
    .select('id, order_number')
    .single()
  if (error) return { ok: false, error: error.message }

  // Best-effort relational mirror + timeline event (non-fatal).
  try {
    await supabase.from('order_items').insert(
      items.map((i) => ({
        order_id: data.id, product_id: i.product_id, product_name_snapshot: i.name,
        unit_price_snapshot: i.unit_price, quantity: i.qty, weight_snapshot: 0,
      }))
    )
  } catch {}
  try {
    await supabase.from('order_events').insert({
      order_id: data.id, type: 'created', message: 'Order added manually by admin.', actor: input.actor || '',
    })
  } catch {}

  // Confirm now (if requested) via a status update so the invoice trigger fires.
  if (input.status === 'confirmed') {
    const up = await supabase.from('orders').update({ status: 'confirmed' }).eq('id', data.id)
    if (up.error) return { ok: true, id: data.id, order_number: data.order_number, warning: 'Order created, but confirming it failed. Confirm it from the order list.' }
  }

  return { ok: true, id: data.id, order_number: data.order_number }
}

// Customer: their own orders (RLS also restricts to auth.uid()).
export async function getMyOrders() {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase
    .from('orders').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
  if (error) throw error
  return data || []
}

// Admin (authenticated) reads/writes.
export async function getOrders(limit = 500) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

export async function getOrder(id) {
  const { data, error } = await supabase.from('orders').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

export async function updateOrder(id, patch) {
  const { error } = await supabase.from('orders').update(patch).eq('id', id)
  if (error) throw error
}

// Admin status change that only applies if the order is still in the status
// the admin was looking at. Stops a stale admin screen from silently undoing
// something that happened meanwhile (e.g. the customer cancelling).
export const ORDER_CHANGED_MESSAGE = 'This order was changed elsewhere (for example, the customer cancelled it). The list has been reloaded — please check it and try again.'
export async function updateOrderFromStatus(id, expectedStatus, patch) {
  const { data, error } = await supabase.from('orders').update(patch).eq('id', id).eq('status', expectedStatus).select('id')
  if (error) throw error
  if (!data || data.length === 0) {
    const e = new Error(ORDER_CHANGED_MESSAGE); e.code = 'ORDER_CHANGED'; throw e
  }
}

// Hard-delete an order (cascades items/payments/events). Only safe when no
// Steadfast consignment exists — the UI enforces that. Steadfast's API has no
// consignment-delete endpoint, so parcel-linked orders are cancelled instead.
export async function deleteOrder(id) {
  const { error } = await supabase.from('orders').delete().eq('id', id)
  if (error) throw error
}

export async function getOrderEvents(orderId) {
  const { data, error } = await supabase
    .from('order_events')
    .select('*')
    .eq('order_id', orderId)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data || []
}

export async function addOrderEvent(orderId, { type = 'note', message = '', actor = '' }) {
  const { error } = await supabase.from('order_events').insert({ order_id: orderId, type, message, actor })
  if (error) throw error
}

// ---- Admin: bKash delivery-payment verification -------------------------
export async function getDeliveryPayment(orderId) {
  const { data, error } = await supabase
    .from('delivery_payments').select('*').eq('order_id', orderId)
    .order('submitted_at', { ascending: false }).limit(1).maybeSingle()
  if (error) throw error
  return data
}

// Admin manually confirms the bKash payment after checking bKash themselves.
// This is a human verification — never automatic. One locked database
// transaction (admin_verify_delivery_payment): a customer cancelling at the same
// moment can never be overwritten — whichever happens first wins.
export async function verifyDeliveryPayment(orderId) {
  const { error } = await supabase.rpc('admin_verify_delivery_payment', { p_order_id: orderId })
  if (error) throw new Error(adminOrderError(error.message))
}

export async function rejectDeliveryPayment(orderId, reason = '') {
  const { error } = await supabase.rpc('admin_reject_delivery_payment', { p_order_id: orderId, p_reason: reason || '' })
  if (error) throw new Error(adminOrderError(error.message))
}

function adminOrderError(msg = '') {
  if (/ORDER_CANCELLED/.test(msg)) return 'The customer has already cancelled this order, so it can no longer be verified. Reload to see the latest status.'
  if (/ORDER_NOT_FOUND/.test(msg)) return 'Order not found. Reload the list.'
  return msg
}

// ---- Customer: cancel own order before verification -----------------------
// The database decides (cancel_my_order): only the signed-in owner, only while
// the order is 'new' and its payment is not verified. Returns
// { ok: true, already } or { ok: false, code } with code one of
// NOT_CANCELLABLE | ORDER_NOT_FOUND | NOT_AUTHENTICATED | RATE_LIMITED | FAILED.
export async function cancelMyOrder(orderId) {
  const { data, error } = await supabase.rpc('cancel_my_order', { p_order_id: orderId })
  if (error) {
    const code = (String(error.message).match(/NOT_CANCELLABLE|ORDER_NOT_FOUND|NOT_AUTHENTICATED|RATE_LIMITED/) || ['FAILED'])[0]
    return { ok: false, code }
  }
  return { ok: true, already: Boolean(data?.already), status: data?.status || 'cancelled' }
}

// Customer-side eligibility, used only to decide whether to SHOW the button.
// The server re-checks everything.
export function canCustomerCancel(order) {
  return Boolean(order) && order.status === 'new' && order.payment_status !== 'verified'
}
