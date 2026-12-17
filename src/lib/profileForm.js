import { isValidBDPhone, normalisePhone } from './orders'

// Pure helpers for the account profile form, kept out of the page so they can
// be unit-tested.

export const EMPTY_PROFILE = { full_name: '', phone: '', default_address: '' }

export function profileToForm(profile) {
  return {
    full_name: profile?.full_name || '',
    phone: profile?.phone || '',
    default_address: profile?.default_address || '',
  }
}

// What will actually be saved (same trimming as updateMyProfile).
export function cleanForm(form) {
  return {
    full_name: String(form?.full_name || '').trim(),
    phone: normalisePhone(String(form?.phone || '').trim()),
    default_address: String(form?.default_address || '').trim(),
  }
}

// True when saving would change something.
export function isDirty(form, saved) {
  const a = cleanForm(form)
  const b = cleanForm(saved)
  return a.full_name !== b.full_name || a.phone !== b.phone || a.default_address !== b.default_address
}

// Phone is optional, but when given it must be a Bangladeshi mobile number.
// 'empty' | 'typing' | 'valid' | 'invalid'
export function phoneState(phone, { touched = false } = {}) {
  const p = normalisePhone(phone)
  if (!p) return 'empty'
  if (isValidBDPhone(p)) return 'valid'
  // Still typing a plausible number: don't shout yet.
  if (!touched && /^0?1?\d{0,9}$/.test(p) && p.length < 11) return 'typing'
  return 'invalid'
}

export function canSave(form) {
  return phoneState(form?.phone, { touched: true }) !== 'invalid'
}

const OPEN = new Set(['new', 'confirmed', 'ready', 'sent_to_steadfast', 'shipped'])

// Numbers for the profile card.
export function accountStats(orders, wishlistIds) {
  const list = Array.isArray(orders) ? orders : []
  return {
    orders: list.length,
    active: list.filter((o) => OPEN.has(o?.status)).length,
    saved: wishlistIds?.size ?? (Array.isArray(wishlistIds) ? wishlistIds.length : 0),
  }
}

// Two-letter initials for the avatar placeholder.
export function initialsFor(name, email) {
  const n = String(name || '').trim()
  if (n) {
    const parts = n.split(/\s+/).filter(Boolean)
    const s = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : n.slice(0, 2)
    return s.toUpperCase()
  }
  return String(email || '?').trim().slice(0, 2).toUpperCase()
}
