'use client'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import * as mo from 'motion/react-m'
import Link from 'next/link'
import {
  Loader2, RefreshCw, Truck, ChevronDown, ExternalLink, CheckCircle2, AlertTriangle, PackagePlus, Trash2, Ban,
  FileText, Download, Printer, Share2, ReceiptText, X, Plus, Mail, Send, Circle,
} from 'lucide-react'
import { supabase } from '@/lib/supabaseClient'
import { EMAIL_TASKS, getOrderEmailEvents, lastSentByType, manualDoneByType, markEmailDone, undoEmailDone } from '@/lib/orderEmails'
import { renderOrderEmail, EMAILS_WITH_INVOICE } from '@/lib/email/templates'
import { useSettings } from '@/components/SettingsProvider'
import {
  getOrders, updateOrder, deleteOrder, addOrderEvent, getOrderEvents, computeTotals, isDeliveryPrepaid, codForOrder,
  ORDER_STATUSES, orderStatusLabel, steadfastStatusLabel, trackingUrlFor,
  getDeliveryPayment, verifyDeliveryPayment, rejectDeliveryPayment, updateOrderFromStatus,
} from '@/lib/orders'
import {
  getInvoiceByOrder, updateInvoicePayment, generateInvoiceForOrder, updateInvoiceCharges,
  invoiceMoney, PAYMENT_STATUSES, PAYMENT_METHODS, paymentStatusLabel, paymentStatusColor,
} from '@/lib/invoices'
import InvoicePreview from '@/components/admin/InvoicePreview'
import { formatPrice } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { Input } from '@/components/ui/input'

const COURIER_COLOR = {
  Delivered: '#5B8A5B', 'Partially delivered': '#5B8A5B',
  Cancelled: '#9A6A62', 'On hold': '#C99A4E', 'In review': '#4E86B0', Pending: '#4E86B0',
}

function fmtDate(d) {
  try { return new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) } catch { return d }
}

function OrderStatusBadge({ status }) {
  return <span className="inline-flex items-center rounded-full bg-clay/10 px-2.5 py-1 text-xs font-medium text-clay">{orderStatusLabel(status)}</span>
}

// bKash payment state (separate from format validation). Pending = orange
// (never green), Paid = green, Rejected = red.
const PAY_META = {
  pending: { label: 'Pending verification', color: '#C99A4E' },
  verified: { label: 'Paid', color: '#5B8A5B' },
  rejected: { label: 'Rejected', color: '#B4381F' },
}
function PaymentBadge({ status }) {
  const m = PAY_META[status] || PAY_META.pending
  return <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: `${m.color}22`, color: m.color }}>{m.label}</span>
}

function CourierBadge({ order }) {
  if (!order.steadfast_consignment_id) {
    return <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-stone"><Truck className="h-3.5 w-3.5" /> Not created</span>
  }
  const label = steadfastStatusLabel(order.steadfast_status)
  const color = COURIER_COLOR[label] || '#4E86B0'
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: `${color}22`, color }}>
      <Truck className="h-3.5 w-3.5" /> {label}
    </span>
  )
}

// Visual state for an order card. Cancelled overrides everything. Colour only
// SUPPORTS the status — the text badges always convey it too (accessibility).
function orderVisual(order) {
  const s = order.status
  const p = order.payment_status
  if (s === 'cancelled' || s === 'returned' || s === 'failed') return { label: s === 'cancelled' ? (order.cancelled_by === 'customer' ? 'Cancelled by customer' : 'Cancelled') : orderStatusLabel(s), color: '#8A8577', tint: 'rgba(138,133,119,0.10)' }
  if (p === 'rejected') return { label: 'Payment rejected', color: '#B4381F', tint: 'rgba(180,56,31,0.07)' }
  if (p === 'pending') return { label: 'Pending verification', color: '#C99A4E', tint: 'rgba(201,154,78,0.10)' }
  if (s === 'delivered') return { label: 'Completed', color: '#2E8B54', tint: 'rgba(46,139,84,0.16)', done: true }
  if (p === 'verified') return { label: 'Delivery paid', color: '#5B8A5B', tint: 'rgba(91,138,91,0.07)' }
  return { label: 'New', color: '#8A8577', tint: 'transparent' }
}

// Daily serial from the meaningful order number (3D-YYYYMMDD-024 -> #024).
function orderSerial(order) {
  const m = String(order.order_number || '').match(/(\d+)\s*$/)
  return m ? `#${m[1]}` : ''
}

// Sort priority from the REAL backend status. Lower = higher up the list, so
// orders that need attention float to the top and finished ones sink. Within
// the same rank we keep newest-first (handled in the sort comparator).
function statusRank(order) {
  const s = order.status
  const p = order.payment_status
  if (s === 'cancelled') return 100
  if (s === 'returned' || s === 'failed') return 95
  if (s === 'delivered') return 80          // completed
  if (p === 'rejected') return 0            // payment rejected — needs action now
  switch (s) {
    case 'new': return 10
    case 'confirmed': return 20
    case 'ready': return 30
    case 'sent_to_steadfast': return 40
    case 'shipped': return 50
    default: return 15
  }
}
function orderBucket(order) {
  const r = statusRank(order)
  return r < 80 ? 'active' : r >= 100 ? 'cancelled' : 'done'
}
const BUCKET_LABEL = { active: 'Active', done: 'Completed', cancelled: 'Cancelled' }

export default function OrdersTable() {
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [expandedId, setExpandedId] = useState(null)
  const [events, setEvents] = useState([])
  const [draft, setDraft] = useState({ delivery_charge: 0, discount: 0, weight_kg: 0.5 })
  const [savingMoney, setSavingMoney] = useState(false)
  const [confirmOrder, setConfirmOrder] = useState(null) // order pending parcel creation
  const [sfCheck, setSfCheck] = useState(null) // read-only Steadfast connection check for the dialog
  const [creating, setCreating] = useState(false)
  const [refreshingId, setRefreshingId] = useState(null)
  const [rowError, setRowError] = useState('')
  const [payment, setPayment] = useState(null)
  const [payBusy, setPayBusy] = useState(false)
  const [payConfirm, setPayConfirm] = useState(null) // { order, action: 'verify'|'reject', reason }
  const settings = useSettings()
  const [emailEvents, setEmailEvents] = useState([])
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailPreview, setEmailPreview] = useState(null) // { order, type, resend }
  const [emailErr, setEmailErr] = useState('')
  const [invoice, setInvoice] = useState(null)
  const [invBusy, setInvBusy] = useState(false)
  const [payDraft, setPayDraft] = useState({ payment_status: 'unpaid', payment_method: 'cod', paid_amount: 0 })
  const [preview, setPreview] = useState(null) // { order, invoice } for the invoice modal

  const load = useCallback(async () => {
    setError('')
    try { setOrders(await getOrders()) } catch (e) { setError(e.message); setOrders([]) }
  }, [])
  useEffect(() => { load() }, [load])

  // When the parcel dialog opens, check (read-only) that the Steadfast keys work.
  useEffect(() => {
    if (!confirmOrder) { setSfCheck(null); return }
    let alive = true
    setSfCheck({ state: 'checking' })
    ;(async () => {
      try {
        const { data } = await supabase.auth.getSession()
        const token = data?.session?.access_token
        const res = await fetch('/api/steadfast/check', { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: 'no-store' })
        const j = await res.json().catch(() => ({}))
        if (alive) setSfCheck(j.ok ? { state: 'ok', balance: j.balance } : { state: 'error', error: j.error || 'Could not check Steadfast.' })
      } catch {
        if (alive) setSfCheck({ state: 'error', error: 'Could not check Steadfast.' })
      }
    })()
    return () => { alive = false }
  }, [confirmOrder])

  async function authFetch(path, body) {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
    let json = null
    try { json = await res.json() } catch {}
    return { ok: res.ok, status: res.status, data: json }
  }

  // Active orders first (by real status priority), completed/cancelled sink to
  // the bottom; newest-first within the same rank.
  const visible = useMemo(() => {
    const arr = (orders || []).filter((o) => filter === 'all' || o.status === filter)
    return [...arr].sort((a, b) => statusRank(a) - statusRank(b) || (new Date(b.created_at) - new Date(a.created_at)))
  }, [orders, filter])

  // Deep-link from a notification: /admin/orders?order=<id> auto-opens & scrolls.
  const [deepLinked, setDeepLinked] = useState(false)
  useEffect(() => {
    if (deepLinked || !orders || orders.length === 0) return
    const oid = new URLSearchParams(window.location.search).get('order')
    setDeepLinked(true)
    if (!oid) return
    const target = orders.find((o) => o.id === oid)
    if (!target) return
    expand(target)
    setTimeout(() => {
      const el = document.querySelector(`[data-order-id="${oid}"]`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 200)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, deepLinked])

  async function expand(order) {
    setRowError('')
    if (expandedId === order.id) { setExpandedId(null); return }
    setExpandedId(order.id)
    setDraft({ delivery_charge: Number(order.delivery_charge) || 0, discount: Number(order.discount) || 0, weight_kg: Number(order.weight_kg) || 0.5 })
    setEvents([]); setPayment(null); setInvoice(null); setEmailEvents([])
    try { setEvents(await getOrderEvents(order.id)) } catch {}
    try { setPayment(await getDeliveryPayment(order.id)) } catch {}
    try { setEmailEvents(await getOrderEmailEvents(order.id)) } catch {}
    await loadInvoice(order.id)
  }

  // ---- Customer emails ---------------------------------------------------
  function buildEmail(order, type) {
    const code = order.steadfast_tracking_code || ''
    return renderOrderEmail(type, order, {
      trackingCode: code,
      trackingUrl: code ? trackingUrlFor(code) : '',
      reviewUrl: settings?.review_url || '',
      invoiceNumber: EMAILS_WITH_INVOICE.includes(type) && invoice?.order_id === order.id ? invoice.invoice_number : '',
    })
  }

  // Manual tick: the admin informed the customer another way (no email sent).
  const [tickBusy, setTickBusy] = useState('')
  async function toggleEmailDone(order, type, isDone) {
    setTickBusy(type); setRowError('')
    try {
      if (isDone) await undoEmailDone(order.id, type)
      else await markEmailDone(order.id, type, { recipient: order.customer_email || '', by: await adminEmail() })
      setEmailEvents(await getOrderEmailEvents(order.id))
    } catch (e) { setRowError(e.message || 'Could not update the tick.') } finally { setTickBusy('') }
  }

  async function sendOrderEmail() {
    if (!emailPreview) return
    const { order, type, resend } = emailPreview
    setEmailBusy(true); setEmailErr('')
    const r = await authFetch(`/api/orders/${order.id}/email`, { emailType: type, resend: Boolean(resend) })
    setEmailBusy(false)
    if (r.ok && r.data?.ok) {
      try { setEmailEvents(await getOrderEmailEvents(order.id)) } catch {}
      try { setEvents(await getOrderEvents(order.id)) } catch {}
      setEmailPreview(null)
    } else if (r.status === 409 && r.data?.alreadySent) {
      setEmailPreview((p) => ({ ...p, resend: true }))
      setEmailErr('This email was already sent. Confirm to send it again.')
    } else {
      setEmailErr(r.data?.error || 'Failed to send email. Please try again.')
    }
  }

  async function loadInvoice(orderId) {
    try {
      const inv = await getInvoiceByOrder(orderId)
      setInvoice(inv || null)
      if (inv) setPayDraft({ payment_status: inv.payment_status, payment_method: inv.payment_method, paid_amount: Number(inv.paid_amount) || 0 })
    } catch { setInvoice(null) }
  }

  async function adminEmail() {
    const { data } = await supabase.auth.getSession()
    return data?.session?.user?.email || ''
  }

  async function onVerifyPayment(order) {
    setPayBusy(true); setRowError('')
    try {
      await verifyDeliveryPayment(order.id, await adminEmail())
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, payment_status: 'verified', status: 'confirmed' } : o)))
      setPayment((p) => (p ? { ...p, status: 'verified' } : p))
      try { setEvents(await getOrderEvents(order.id)) } catch {}
      await loadInvoice(order.id) // confirming auto-generates the invoice (DB trigger)
    } catch (e) {
      setRowError(e.message)
      if (/already cancelled/i.test(e.message)) load() // show the customer's cancellation
    } finally { setPayBusy(false) }
  }

  async function cancelOrder(order) {
    if (!window.confirm('Cancel this order? The customer will see it as cancelled.')) return
    setRowError('')
    try {
      const patch = { status: 'cancelled', cancelled_at: new Date().toISOString(), cancelled_by: 'admin' }
      await updateOrderFromStatus(order.id, order.status, patch)
      await addOrderEvent(order.id, { type: 'status', message: 'Order cancelled by admin.', actor: await adminEmail() })
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...patch } : o)))
      try { setEvents(await getOrderEvents(order.id)) } catch {}
    } catch (e) {
      setRowError(e.message)
      if (e.code === 'ORDER_CHANGED') load()
    }
  }

  async function removeOrder(order) {
    if (order.steadfast_consignment_id) { setRowError('This order has a Steadfast parcel and cannot be deleted. Cancel it instead.'); return }
    if (!window.confirm('Permanently delete this order? This cannot be undone.')) return
    setRowError('')
    try {
      await deleteOrder(order.id)
      setOrders((prev) => prev.filter((o) => o.id !== order.id))
      setExpandedId(null)
    } catch (e) { setRowError(e.message) }
  }

  async function onRejectPayment(order, reason = '') {
    setPayBusy(true); setRowError('')
    try {
      await rejectDeliveryPayment(order.id, reason, await adminEmail())
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, payment_status: 'rejected' } : o)))
      setPayment((p) => (p ? { ...p, status: 'rejected', rejection_reason: reason } : p))
      try { setEvents(await getOrderEvents(order.id)) } catch {}
    } catch (e) {
      setRowError(e.message)
      if (/already cancelled/i.test(e.message)) load()
    } finally { setPayBusy(false) }
  }

  // Confirm modal gate for the (manual) payment decision.
  async function runPayConfirm() {
    if (!payConfirm) return
    const { order, action, reason } = payConfirm
    if (action === 'verify') await onVerifyPayment(order)
    else await onRejectPayment(order, reason)
    setPayConfirm(null)
  }

  function draftTotals(order) {
    return computeTotals({ items: order.items || [], delivery_charge: draft.delivery_charge, discount: draft.discount, deliveryPrepaid: isDeliveryPrepaid(order) })
  }

  async function saveMoney(order) {
    setSavingMoney(true)
    setRowError('')
    try {
      const t = draftTotals(order)
      await updateOrder(order.id, {
        delivery_charge: Number(draft.delivery_charge) || 0,
        discount: Number(draft.discount) || 0,
        weight_kg: Number(draft.weight_kg) || 0,
        subtotal: t.subtotal,
        total: t.total,
        cod_amount: t.cod_amount,
      })
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, delivery_charge: Number(draft.delivery_charge) || 0, discount: Number(draft.discount) || 0, weight_kg: Number(draft.weight_kg) || 0, subtotal: t.subtotal, total: t.total, cod_amount: t.cod_amount } : o)))
      // Keep the invoice in step with the new charges (it stores its own copy).
      const inv = invoice?.order_id === order.id ? invoice : await getInvoiceByOrder(order.id).catch(() => null)
      if (inv) {
        const charges = { subtotal: t.subtotal, delivery_charge: Number(draft.delivery_charge) || 0, discount: Number(draft.discount) || 0 }
        const changed = ['subtotal', 'delivery_charge', 'discount'].some((k) => Number(inv[k]) !== charges[k])
        if (changed) {
          const patch = await updateInvoiceCharges(inv.id, charges)
          setInvoice({ ...inv, ...patch })
          try {
            await addOrderEvent(order.id, { type: 'note', message: `Invoice ${inv.invoice_number} updated: delivery ৳${patch.delivery_charge}, discount ৳${patch.discount}, total ৳${patch.total}`, actor: await adminEmail() })
            setEvents(await getOrderEvents(order.id))
          } catch {}
        }
      }
    } catch (e) { setRowError(e.message) } finally { setSavingMoney(false) }
  }

  async function changeStatus(order, status) {
    const prev = orders
    setOrders((cur) => cur.map((o) => (o.id === order.id ? { ...o, status } : o)))
    try {
      await updateOrderFromStatus(order.id, order.status, { status })
      await addOrderEvent(order.id, { type: 'status', message: `Status set to ${orderStatusLabel(status)}` })
      if (status === 'confirmed') { await loadInvoice(order.id); try { setEvents(await getOrderEvents(order.id)) } catch {} }
    } catch (e) {
      setOrders(prev); setRowError(e.message)
      if (e.code === 'ORDER_CHANGED') load()
    }
  }

  // ---- Invoice actions ---------------------------------------------------
  async function onGenerateInvoice(order) {
    setInvBusy(true); setRowError('')
    try {
      await generateInvoiceForOrder(order.id)
      await loadInvoice(order.id)
      try { setEvents(await getOrderEvents(order.id)) } catch {}
    } catch (e) { setRowError(e.message || 'Could not generate the invoice.') } finally { setInvBusy(false) }
  }

  async function saveInvoicePayment() {
    if (!invoice) return
    setInvBusy(true); setRowError('')
    try {
      await updateInvoicePayment(invoice.id, payDraft)
      setInvoice((inv) => ({ ...inv, ...payDraft, paid_amount: Number(payDraft.paid_amount) || 0 }))
    } catch (e) { setRowError(e.message || 'Could not update payment.') } finally { setInvBusy(false) }
  }

  // Auth'd GET of the PDF -> Blob (the API needs a Bearer token, so a plain link won't do).
  async function fetchInvoicePdfBlob(order) {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token
    const res = await fetch(`/api/invoices/${order.id}/pdf`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok) {
      let msg = 'Could not generate the PDF.'
      try { msg = (await res.json())?.error || msg } catch {}
      throw new Error(msg)
    }
    return await res.blob()
  }

  async function downloadInvoice(order) {
    setInvBusy(true); setRowError('')
    try {
      const blob = await fetchInvoicePdfBlob(order)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${invoice?.invoice_number || order.order_number}.pdf`
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 4000)
    } catch (e) { setRowError(e.message) } finally { setInvBusy(false) }
  }

  async function shareInvoice(order) {
    setRowError('')
    try {
      const blob = await fetchInvoicePdfBlob(order)
      const file = new File([blob], `${invoice?.invoice_number || order.order_number}.pdf`, { type: 'application/pdf' })
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: invoice?.invoice_number, text: `Invoice ${invoice?.invoice_number} — 3D Verse` })
      } else {
        await downloadInvoice(order) // fallback: download so the admin can attach it manually
      }
    } catch (e) { if (e?.name !== 'AbortError') setRowError(e.message || 'Sharing is not available on this device.') }
  }

  function openPreview(order, doPrint = false) {
    setPreview({ order, invoice })
    if (doPrint) setTimeout(() => window.print(), 350)
  }

  async function createParcel(order) {
    setCreating(true)
    setRowError('')
    const r = await authFetch('/api/steadfast/create-parcel', { orderId: order.id })
    setCreating(false)
    if (r.ok && r.data?.ok) {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? {
        ...o, status: 'sent_to_steadfast',
        steadfast_consignment_id: r.data.consignment_id, steadfast_tracking_code: r.data.tracking_code,
        steadfast_status: r.data.status, steadfast_created_at: new Date().toISOString(),
      } : o)))
      setConfirmOrder(null)
      try { setEvents(await getOrderEvents(order.id)) } catch {}
    } else if (r.status === 409 && r.data?.already) {
      // Already created — sync local state, close modal, warn.
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, steadfast_consignment_id: r.data.consignment_id, steadfast_tracking_code: r.data.tracking_code } : o)))
      setConfirmOrder(null)
      setRowError('A Steadfast parcel already exists for this order.')
    } else {
      setRowError(r.data?.error || 'Unable to create Steadfast parcel. Please try again.')
    }
  }

  async function refreshStatus(order) {
    setRefreshingId(order.id)
    setRowError('')
    const r = await authFetch('/api/steadfast/refresh-status', { orderId: order.id })
    setRefreshingId(null)
    if (r.ok && r.data?.ok) {
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, steadfast_status: r.data.delivery_status } : o)))
      try { setEvents(await getOrderEvents(order.id)) } catch {}
    } else {
      setRowError(r.data?.error || 'Could not refresh courier status.')
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Orders</h1>
          <p className="mt-1 text-sm text-stone">Review orders and create Steadfast courier parcels.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild><Link href="/admin/orders/new"><Plus className="h-4 w-4" /> New order</Link></Button>
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {ORDER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
          <Button variant="ghost" size="icon" aria-label="Refresh" onClick={load}><RefreshCw className="h-4 w-4" /></Button>
        </div>
      </div>

      {error && <p className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      {orders === null ? (
        <div className="flex items-center gap-2 py-16 text-stone"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-paper py-16 text-center text-sm text-stone">No orders yet. They appear when a customer submits the delivery form.</div>
      ) : (
        <div className="space-y-3">
          {visible.map((order, idx) => {
            const open = expandedId === order.id
            const t = open ? draftTotals(order) : { subtotal: order.subtotal, total: order.total, cod_amount: order.cod_amount }
            const created = Boolean(order.steadfast_consignment_id)
            const v = orderVisual(order)
            const serial = orderSerial(order)
            const itemCount = (order.items || []).length
            // Subtle group separators (only in the unfiltered view).
            const bucket = orderBucket(order)
            const showHeader = filter === 'all' && bucket !== orderBucket(visible[idx - 1] || {})
            return (
              <Fragment key={order.id}>
              {showHeader && (
                <div className={`flex items-center gap-3 ${idx === 0 ? '' : 'pt-3'}`}>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone">{BUCKET_LABEL[bucket]}</span>
                  <span className="h-px flex-1 bg-line" />
                </div>
              )}
              <div data-order-id={order.id} className="overflow-hidden rounded-2xl border border-line bg-paper transition-colors"
                style={{ borderLeftWidth: 4, borderLeftColor: v.color, borderColor: v.done ? v.color : undefined, boxShadow: v.tint !== 'transparent' ? `inset 0 0 0 9999px ${v.tint}` : undefined }}>
                {/* Row header */}
                <button onClick={() => expand(order)} className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-line/30">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {serial && <span className="font-display text-sm font-bold" style={{ color: v.color }}>{serial}</span>}
                      <span className="font-display font-semibold text-ink">{order.order_number}</span>
                      <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium" style={{ backgroundColor: `${v.color}1f`, color: v.color }}>{v.done && <CheckCircle2 className="h-3.5 w-3.5" />}{v.label}</span>
                      <OrderStatusBadge status={order.status} />
                      <CourierBadge order={order} />
                    </div>
                    <p className="mt-1 truncate text-sm text-stone">{order.customer_name} · {order.customer_phone} · {itemCount} item{itemCount === 1 ? '' : 's'} · {fmtDate(order.created_at)}{order.police_station ? ` · ${order.police_station}` : ''}</p>
                  </div>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold text-ink">{formatPrice(order.cod_amount)}</span>
                    <span className="text-xs text-stone">COD</span>
                  </span>
                  <ChevronDown className={`h-4 w-4 shrink-0 text-stone transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>

                {/* Expanded detail */}
                <AnimatePresence initial={false}>
                  {open && (
                    <mo.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="border-t border-line">
                      <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-2">
                        {/* Left: customer + items + money */}
                        <div className="space-y-5">
                          <div>
                            <p className="text-xs uppercase tracking-wide text-stone">Delivery to</p>
                            <p className="mt-1 text-sm font-medium text-ink">{order.customer_name} · {order.customer_phone}</p>
                            <p className="text-sm text-stone">{order.customer_address}</p>
                            {order.police_station && <p className="text-sm text-stone">Thana: <span className="text-ink">{order.police_station}</span></p>}
                            {order.note && <p className="mt-1 text-sm text-stone">Note: {order.note}</p>}
                          </div>

                          <div className="rounded-xl border border-line p-4">
                            <div className="flex items-center justify-between">
                              <p className="text-xs uppercase tracking-wide text-stone">Delivery payment (bKash)</p>
                              <PaymentBadge status={order.payment_status} />
                            </div>
                            {payment ? (
                              <div className="mt-3 space-y-1.5 text-sm">
                                <div className="flex justify-between"><span className="text-stone">Amount</span><span className="text-ink">{formatPrice(payment.amount)}</span></div>
                                <div className="flex justify-between"><span className="text-stone">Sent to</span><span className="text-ink">{payment.receiver_number}</span></div>
                                <div className="flex justify-between"><span className="text-stone">Transaction ID</span><span className="font-medium text-ink">{payment.transaction_id}</span></div>
                                {payment.rejection_reason && <p className="text-xs text-destructive">Reason: {payment.rejection_reason}</p>}
                                {order.payment_status === 'pending' && (
                                  <>
                                    <p className="mt-2 text-xs text-stone">A valid-looking transaction ID is not proof of payment. Check bKash for {formatPrice(payment.amount)} to {payment.receiver_number} before marking as paid.</p>
                                    <div className="mt-2 flex gap-2">
                                      <Button size="sm" onClick={() => setPayConfirm({ order, action: 'verify', reason: '' })} disabled={payBusy}><CheckCircle2 className="h-3.5 w-3.5" /> Mark as Paid</Button>
                                      <Button size="sm" variant="ghost" onClick={() => setPayConfirm({ order, action: 'reject', reason: '' })} disabled={payBusy}>Reject payment</Button>
                                    </div>
                                  </>
                                )}
                              </div>
                            ) : (
                              <p className="mt-2 text-sm text-stone">No bKash payment recorded for this order.</p>
                            )}
                          </div>

                          <div>
                            <p className="text-xs uppercase tracking-wide text-stone">Items</p>
                            <ul className="mt-1 space-y-1 text-sm">
                              {(order.items || []).map((i, idx) => (
                                <li key={idx} className="text-ink">
                                  <div className="flex justify-between gap-3"><span className={i.kind === 'skeleton' ? 'font-medium' : 'truncate'}>{i.name} × {i.qty}</span><span className="shrink-0 text-stone">{formatPrice((Number(i.unit_price) || 0) * (Number(i.qty) || 0))}</span></div>
                                  {i.variant_id && Array.isArray(i.details) && i.details.length > 0 && (
                                    <p className="mt-0.5 text-xs text-stone">{i.details.join(' · ')} · {formatPrice(Number(i.unit_price) || 0)} each</p>
                                  )}
                                  {!i.variant_id && Array.isArray(i.details) && i.details.length > 0 && (
                                    <details className="mt-1 rounded-lg bg-cream/60 px-2.5 py-1.5 text-xs text-stone" open>
                                      <summary className="cursor-pointer text-ink">Skeleton builder selection ({i.details.length} lines)</summary>
                                      <ul className="mt-1 space-y-0.5">{i.details.map((d, k) => <li key={k}>{d}</li>)}</ul>
                                    </details>
                                  )}
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="rounded-xl border border-line p-4">
                            <p className="text-xs uppercase tracking-wide text-stone">Charges (you set these)</p>
                            <div className="mt-3 grid grid-cols-3 gap-3">
                              <label className="text-xs text-stone">Delivery ৳<Input className="mt-1 h-9" inputMode="numeric" value={draft.delivery_charge} onChange={(e) => setDraft((d) => ({ ...d, delivery_charge: e.target.value.replace(/[^0-9.]/g, '') }))} /></label>
                              <label className="text-xs text-stone">Discount ৳<Input className="mt-1 h-9" inputMode="numeric" value={draft.discount} onChange={(e) => setDraft((d) => ({ ...d, discount: e.target.value.replace(/[^0-9.]/g, '') }))} /></label>
                              <label className="text-xs text-stone">Weight kg<Input className="mt-1 h-9" inputMode="decimal" value={draft.weight_kg} onChange={(e) => setDraft((d) => ({ ...d, weight_kg: e.target.value.replace(/[^0-9.]/g, '') }))} /></label>
                            </div>
                            <div className="mt-3 space-y-1 text-sm">
                              <div className="flex justify-between text-stone"><span>Subtotal</span><span>{formatPrice(t.subtotal)}</span></div>
                              {isDeliveryPrepaid(order) && Number(draft.delivery_charge) > 0 && (
                                <div className="flex justify-between text-stone"><span>Delivery (paid by bKash)</span><span>{formatPrice(Number(draft.delivery_charge) || 0)}</span></div>
                              )}
                              {Number(draft.discount) > 0 && <div className="flex justify-between text-stone"><span>Discount</span><span>−{formatPrice(Number(draft.discount) || 0)}</span></div>}
                              <div className="flex justify-between font-semibold text-ink"><span>{isDeliveryPrepaid(order) ? 'Courier collects (COD)' : 'COD total'}</span><span>{formatPrice(t.cod_amount)}</span></div>
                            </div>
                            <Button variant="ghost" size="sm" className="mt-3" onClick={() => saveMoney(order)} disabled={savingMoney}>{savingMoney ? 'Saving…' : 'Save charges'}</Button>
                            {invoice?.order_id === order.id && <p className="mt-2 text-xs text-stone">Saving also updates invoice {invoice.invoice_number}.</p>}
                          </div>

                          <div>
                            <p className="text-xs uppercase tracking-wide text-stone">Order status</p>
                            <Select className="mt-2 h-9" value={order.status} onChange={(e) => changeStatus(order, e.target.value)} aria-label="Order status">
                              {ORDER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                            </Select>
                          </div>
                        </div>

                        {/* Right: courier + timeline */}
                        <div className="space-y-5">
                          <div className="rounded-xl border border-line p-4">
                            <div className="flex items-center gap-2"><Truck className="h-4 w-4 text-clay" /><p className="font-display font-semibold text-ink">Steadfast courier</p></div>
                            {created ? (
                              <div className="mt-3 space-y-2 text-sm">
                                <div className="flex items-center gap-2 text-ink"><CheckCircle2 className="h-4 w-4 text-clay" /> Parcel created</div>
                                <div className="flex justify-between"><span className="text-stone">Consignment ID</span><span className="font-medium text-ink">{order.steadfast_consignment_id}</span></div>
                                <div className="flex justify-between"><span className="text-stone">Tracking code</span><span className="font-medium text-ink">{order.steadfast_tracking_code || '—'}</span></div>
                                <div className="flex justify-between"><span className="text-stone">Status</span><CourierBadge order={order} /></div>
                                {order.steadfast_created_at && <div className="flex justify-between"><span className="text-stone">Created</span><span className="text-stone">{fmtDate(order.steadfast_created_at)}</span></div>}
                                <div className="mt-3 flex flex-wrap gap-2">
                                  {order.steadfast_tracking_code && (
                                    <a href={trackingUrlFor(order.steadfast_tracking_code)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-ink hover:border-clay/40 hover:text-clay"><ExternalLink className="h-3.5 w-3.5" /> Track shipment</a>
                                  )}
                                  <Button variant="ghost" size="sm" onClick={() => refreshStatus(order)} disabled={refreshingId === order.id}>{refreshingId === order.id ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Refreshing…</> : <><RefreshCw className="h-3.5 w-3.5" /> Refresh status</>}</Button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-3">
                                <p className="text-sm text-stone">No parcel yet. Confirm the charges above, then create the courier parcel.</p>
                                <Button className="mt-3" onClick={() => setConfirmOrder(order)}><PackagePlus className="h-4 w-4" /> Create Steadfast Parcel</Button>
                              </div>
                            )}
                          </div>

                          {/* Invoice */}
                          <div className="rounded-xl border border-line p-4">
                            <div className="flex items-center gap-2"><ReceiptText className="h-4 w-4 text-clay" /><p className="font-display font-semibold text-ink">Invoice</p></div>
                            {invoice ? (
                              <div className="mt-3 space-y-3 text-sm">
                                <div className="flex items-center justify-between">
                                  <span className="font-medium text-ink">{invoice.invoice_number}</span>
                                  <span className="inline-flex items-center gap-1 rounded-full bg-clay/10 px-2.5 py-0.5 text-xs font-medium text-clay"><CheckCircle2 className="h-3.5 w-3.5" /> Generated</span>
                                </div>

                                {/* Manual payment control */}
                                <div className="grid grid-cols-2 gap-2">
                                  <label className="text-xs text-stone">Payment status
                                    <Select className="mt-1 h-9" value={payDraft.payment_status} onChange={(e) => setPayDraft((d) => ({ ...d, payment_status: e.target.value }))}>
                                      {PAYMENT_STATUSES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                                    </Select>
                                  </label>
                                  <label className="text-xs text-stone">Method
                                    <Select className="mt-1 h-9" value={payDraft.payment_method} onChange={(e) => setPayDraft((d) => ({ ...d, payment_method: e.target.value }))}>
                                      {PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                                    </Select>
                                  </label>
                                </div>
                                {(payDraft.payment_status === 'partial' || payDraft.payment_status === 'paid') && (
                                  <label className="block text-xs text-stone">Paid amount ৳
                                    <Input className="mt-1 h-9" inputMode="numeric" value={payDraft.paid_amount}
                                      onChange={(e) => setPayDraft((d) => ({ ...d, paid_amount: e.target.value.replace(/[^0-9.]/g, '') }))} />
                                  </label>
                                )}
                                {(() => { const m = invoiceMoney({ ...invoice, paid_amount: payDraft.paid_amount }); return (
                                  <div className="space-y-1">
                                    <div className="flex justify-between text-stone"><span>Total</span><span className="font-medium text-ink">{formatPrice(m.total)}</span></div>
                                    {m.paid > 0 && <div className="flex justify-between text-stone"><span>Paid</span><span>{formatPrice(m.paid)}</span></div>}
                                    {m.paid > 0 && <div className="flex justify-between"><span className="font-medium text-clay">Due</span><span className="font-medium text-clay">{formatPrice(m.due)}</span></div>}
                                  </div>
                                ) })()}
                                <Button variant="ghost" size="sm" onClick={saveInvoicePayment} disabled={invBusy}>{invBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Save payment</Button>

                                <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                                  <Button size="sm" variant="ghost" onClick={() => openPreview(order)}><FileText className="h-3.5 w-3.5" /> View</Button>
                                  <Button size="sm" variant="ghost" onClick={() => downloadInvoice(order)} disabled={invBusy}><Download className="h-3.5 w-3.5" /> Download PDF</Button>
                                  <Button size="sm" variant="ghost" onClick={() => openPreview(order, true)}><Printer className="h-3.5 w-3.5" /> Print</Button>
                                  <Button size="sm" variant="ghost" onClick={() => shareInvoice(order)}><Share2 className="h-3.5 w-3.5" /> Share</Button>
                                </div>
                              </div>
                            ) : order.status === 'confirmed' ? (
                              <div className="mt-3">
                                <p className="text-sm text-stone">This order is confirmed but has no invoice yet.</p>
                                <Button className="mt-3" size="sm" onClick={() => onGenerateInvoice(order)} disabled={invBusy}>{invBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> Generating…</> : <><ReceiptText className="h-4 w-4" /> Generate invoice</>}</Button>
                              </div>
                            ) : (
                              <p className="mt-3 text-sm text-stone">An invoice is generated automatically when you confirm this order.</p>
                            )}
                          </div>

                          {/* Customer emails */}
                          <div className="rounded-xl border border-line p-4">
                            <div className="flex items-center gap-2"><Mail className="h-4 w-4 text-clay" /><p className="font-display font-semibold text-ink">Customer emails</p></div>
                            {!order.customer_email ? (
                              <p className="mt-3 text-sm text-stone">No email address available for this customer.{order.user_id ? '' : ' Add an email on the order to notify them.'}</p>
                            ) : (
                              <>
                                <p className="mt-1 text-xs text-stone">To: <span className="text-ink">{order.customer_email}</span></p>
                                <div className="mt-3 space-y-3">
                                  {EMAIL_TASKS.map((task) => {
                                    const sent = lastSentByType(emailEvents)[task.type]
                                    const manual = !sent && manualDoneByType(emailEvents)[task.type]
                                    const warn = task.warn(order)
                                    return (
                                      <div key={task.type} className="border-t border-line pt-3 first:border-t-0 first:pt-0">
                                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                                          <div className="min-w-[11rem] flex-1">
                                            <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                                              {sent || manual ? <CheckCircle2 className="h-4 w-4 text-[#5B8A5B]" /> : <Circle className="h-4 w-4 text-stone" />}
                                              {task.label}
                                            </p>
                                            {sent ? (
                                              <p className="mt-0.5 text-xs text-stone">Sent {fmtDate(sent.sent_at)}{sent.sent_by ? ` · by ${sent.sent_by}` : ''}{EMAILS_WITH_INVOICE.includes(task.type) ? ' · with invoice PDF' : ''}</p>
                                            ) : manual ? (
                                              <p className="mt-0.5 text-xs text-stone">Marked done (no email sent) · {fmtDate(manual.sent_at)}{manual.sent_by ? ` · by ${manual.sent_by}` : ''}</p>
                                            ) : (
                                              <p className="mt-0.5 text-xs text-stone">Not sent yet{warn ? ` · ${warn}` : ''}</p>
                                            )}
                                          </div>
                                          {sent ? (
                                            <div className="flex shrink-0 items-center gap-1.5">
                                              <span className="inline-flex items-center gap-1 rounded-full bg-[#5B8A5B]/15 px-2 py-1 text-xs font-medium text-[#5B8A5B]"><CheckCircle2 className="h-3 w-3" /> Sent</span>
                                              <Button size="sm" variant="ghost" onClick={() => { setEmailErr(''); setEmailPreview({ order, type: task.type, resend: true }) }}>Send again</Button>
                                            </div>
                                          ) : (
                                            <div className="flex shrink-0 items-center gap-1.5">
                                              <Button
                                                size="sm"
                                                variant="ghost"
                                                aria-pressed={!!manual}
                                                aria-label={manual ? `Undo: ${task.label} marked done` : `Mark ${task.label} as done without sending`}
                                                title={manual ? 'Remove the tick' : 'Tick as done without sending an email'}
                                                disabled={tickBusy === task.type}
                                                onClick={() => toggleEmailDone(order, task.type, !!manual)}
                                                className={manual ? 'border-[#5B8A5B]/50 text-[#5B8A5B]' : ''}
                                              >
                                                {tickBusy === task.type ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} {manual ? 'Done · undo' : 'Mark done'}
                                              </Button>
                                              <Button size="sm" onClick={() => { setEmailErr(''); setEmailPreview({ order, type: task.type, resend: false }) }}><Send className="h-3.5 w-3.5" /> Send email</Button>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              </>
                            )}
                          </div>

                          <div>
                            <p className="text-xs uppercase tracking-wide text-stone">Timeline</p>
                            <ul className="mt-2 space-y-2 text-sm">
                              <li className="flex gap-2 text-stone"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-clay" /> Order created · {fmtDate(order.created_at)}</li>
                              {events.map((ev) => (
                                <li key={ev.id} className="flex gap-2 text-stone"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-clay/50" /> {ev.message} · {fmtDate(ev.created_at)}</li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </div>

                      <div className="mx-5 mb-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                        {order.status !== 'cancelled' && (
                          <Button variant="ghost" size="sm" onClick={() => cancelOrder(order)}><Ban className="h-3.5 w-3.5" /> Cancel order</Button>
                        )}
                        {order.steadfast_consignment_id ? (
                          <span className="text-xs text-stone">Has a Steadfast parcel — cancel instead of delete (Steadfast has no delete API).</span>
                        ) : (
                          <Button variant="ghost" size="sm" onClick={() => removeOrder(order)}><Trash2 className="h-3.5 w-3.5" /> Delete order</Button>
                        )}
                      </div>

                      {rowError && <p className="mx-5 mb-5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">{rowError}</p>}
                    </mo.div>
                  )}
                </AnimatePresence>
              </div>
              </Fragment>
            )
          })}
        </div>
      )}

      {/* Create parcel confirmation modal */}
      <AnimatePresence>
        {confirmOrder && (
          <mo.div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => !creating && setConfirmOrder(null)}>
            <mo.div className="w-full max-w-md rounded-2xl border border-line bg-paper p-6" initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 8 }} transition={{ duration: 0.18 }} onClick={(e) => e.stopPropagation()}>
              <h2 className="font-display text-lg font-semibold text-ink">Create Steadfast parcel?</h2>
              <div className="mt-4 space-y-1.5 rounded-xl border border-line bg-cream p-4 text-sm">
                <div className="flex justify-between gap-3"><span className="text-stone">Customer</span><span className="font-medium text-ink">{confirmOrder.customer_name}</span></div>
                <div className="flex justify-between gap-3"><span className="text-stone">Phone</span><span className="font-medium text-ink">{confirmOrder.customer_phone}</span></div>
                <div className="flex justify-between gap-3"><span className="text-stone">Address</span><span className="ml-4 text-right font-medium text-ink">{confirmOrder.customer_address}</span></div>
                {confirmOrder.police_station && <div className="flex justify-between gap-3"><span className="text-stone">Thana</span><span className="ml-4 text-right font-medium text-ink">{confirmOrder.police_station}</span></div>}
                <div className="flex justify-between gap-3"><span className="text-stone">Items</span><span className="ml-4 text-right font-medium text-ink">{(confirmOrder.items || []).map((i) => `${i.name} ×${i.qty}`).join(', ')}</span></div>
                <div className="flex justify-between gap-3"><span className="text-stone">COD</span><span className="font-medium text-ink">{formatPrice(codForOrder(confirmOrder))}</span></div>
                <div className="flex justify-between gap-3"><span className="text-stone">Weight</span><span className="font-medium text-ink">{confirmOrder.weight_kg} KG</span></div>
              </div>
              {sfCheck?.state === 'checking' && <p className="mt-3 flex items-center gap-2 text-xs text-stone"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking Steadfast connection…</p>}
              {sfCheck?.state === 'ok' && <p className="mt-3 text-xs text-ink"><span className="font-medium text-[#2E8B54]">Steadfast connected</span>{sfCheck.balance != null ? ` · balance ${formatPrice(sfCheck.balance)}` : ''}</p>}
              {sfCheck?.state === 'error' && <p className="mt-3 text-xs text-destructive">Steadfast: {sfCheck.error}</p>}
              {rowError && <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{rowError}</p>}
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setConfirmOrder(null)} disabled={creating}>Cancel</Button>
                <Button onClick={() => createParcel(confirmOrder)} disabled={creating}>{creating ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating…</> : 'Create parcel'}</Button>
              </div>
            </mo.div>
          </mo.div>
        )}
      </AnimatePresence>

      {/* Invoice preview modal (prints only the sheet — see globals.css) */}
      <AnimatePresence>
        {preview && (
          <mo.div className="fixed inset-0 z-50 overflow-y-auto bg-ink/50 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => setPreview(null)}>
            <div className="mx-auto my-4 w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
              <div className="no-print mb-3 flex items-center justify-between gap-2">
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
                  <Button size="sm" variant="ghost" onClick={() => downloadInvoice(preview.order)} disabled={invBusy}><Download className="h-3.5 w-3.5" /> Download PDF</Button>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setPreview(null)}><X className="h-3.5 w-3.5" /> Close</Button>
              </div>
              <div className="invoice-print-area overflow-hidden rounded-2xl border border-line shadow-2xl">
                <InvoicePreview invoice={preview.invoice} order={preview.order} />
              </div>
            </div>
          </mo.div>
        )}
      </AnimatePresence>

      {/* Manual bKash payment decision — human verification only, never automatic. */}
      <AnimatePresence>
        {payConfirm && (
          <mo.div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => !payBusy && setPayConfirm(null)}>
            <mo.div className="w-full max-w-md rounded-2xl border border-line bg-paper p-6" initial={{ opacity: 0, scale: 0.95, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 8 }} transition={{ duration: 0.18 }} onClick={(e) => e.stopPropagation()}>
              {payConfirm.action === 'verify' ? (
                <>
                  <h2 className="font-display text-lg font-semibold text-ink">Have you manually verified this bKash payment?</h2>
                  <p className="mt-2 text-sm leading-relaxed text-stone">Only confirm after you have checked bKash yourself and received {formatPrice(payment?.amount)} at {payment?.receiver_number}. This marks the payment as <span className="font-medium text-ink">Paid</span> and confirms the order.</p>
                  <div className="mt-3 space-y-1.5 rounded-xl border border-line bg-cream p-3 text-sm">
                    <div className="flex justify-between gap-3"><span className="text-stone">Transaction ID</span><span className="font-medium text-ink">{payment?.transaction_id}</span></div>
                    <div className="flex justify-between gap-3"><span className="text-stone">Amount</span><span className="font-medium text-ink">{formatPrice(payment?.amount)}</span></div>
                  </div>
                  <div className="mt-5 flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setPayConfirm(null)} disabled={payBusy}>Cancel</Button>
                    <Button onClick={runPayConfirm} disabled={payBusy}>{payBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> Confirming…</> : <><CheckCircle2 className="h-4 w-4" /> Confirm Payment</>}</Button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-display text-lg font-semibold text-ink">Reject this payment?</h2>
                  <p className="mt-2 text-sm leading-relaxed text-stone">The payment will be marked <span className="font-medium text-ink">Rejected</span>. Add a reason if you like (optional).</p>
                  <Input className="mt-3" placeholder="e.g. Transaction ID does not match the received payment" value={payConfirm.reason || ''} onChange={(e) => setPayConfirm((p) => ({ ...p, reason: e.target.value }))} />
                  <div className="mt-5 flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setPayConfirm(null)} disabled={payBusy}>Cancel</Button>
                    <Button onClick={runPayConfirm} disabled={payBusy} style={{ backgroundColor: '#B4381F' }}>{payBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> Rejecting…</> : <><Ban className="h-4 w-4" /> Reject payment</>}</Button>
                  </div>
                </>
              )}
            </mo.div>
          </mo.div>
        )}
      </AnimatePresence>

      {/* Customer email preview + send */}
      <AnimatePresence>
        {emailPreview && (
          <mo.div className="fixed inset-0 z-50 overflow-y-auto bg-ink/50 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => !emailBusy && setEmailPreview(null)}>
            <div className="mx-auto my-4 w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="rounded-2xl border border-line bg-paper p-5 shadow-2xl">
                {(() => {
                  const built = buildEmail(emailPreview.order, emailPreview.type)
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <h2 className="font-display text-lg font-semibold text-ink">Email preview</h2>
                        <Button size="sm" variant="ghost" onClick={() => setEmailPreview(null)} disabled={emailBusy}><X className="h-4 w-4" /></Button>
                      </div>
                      <div className="mt-3 space-y-1 text-sm">
                        <div className="flex gap-2"><span className="w-20 shrink-0 text-stone">Recipient</span><span className="font-medium text-ink">{emailPreview.order.customer_email}</span></div>
                        <div className="flex gap-2"><span className="w-20 shrink-0 text-stone">Subject</span><span className="font-medium text-ink">{built?.subject}</span></div>
                        {EMAILS_WITH_INVOICE.includes(emailPreview.type) && (
                          <div className="flex gap-2"><span className="w-20 shrink-0 text-stone">Attachment</span><span className="font-medium text-ink">{invoice?.order_id === emailPreview.order.id ? `${invoice.invoice_number}.pdf (built from the latest invoice when you press Send)` : 'None (no invoice yet)'}</span></div>
                        )}
                      </div>
                      <div className="mt-3 overflow-hidden rounded-xl border border-line">
                        <iframe title="Email preview" sandbox="" srcDoc={built?.html || ''} className="h-[400px] w-full bg-white" />
                      </div>
                      {emailErr && <p className="mt-2 text-sm text-destructive">{emailErr}</p>}
                      {emailPreview.resend && <p className="mt-2 text-xs text-stone">This email may have already been sent to {emailPreview.order.customer_email}. Sending again will deliver a duplicate.</p>}
                      <div className="mt-4 flex justify-end gap-2">
                        <Button variant="ghost" onClick={() => setEmailPreview(null)} disabled={emailBusy}>Cancel</Button>
                        <Button onClick={sendOrderEmail} disabled={emailBusy}>{emailBusy ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending…</> : <><Send className="h-4 w-4" /> {emailPreview.resend ? 'Send again' : 'Send email'}</>}</Button>
                      </div>
                    </>
                  )
                })()}
              </div>
            </div>
          </mo.div>
        )}
      </AnimatePresence>
    </div>
  )
}
