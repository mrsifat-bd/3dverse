import { describe, it, expect } from 'vitest'
import { profileToForm, cleanForm, isDirty, phoneState, canSave, accountStats, initialsFor } from '../profileForm'

describe('profile form helpers', () => {
  it('maps a missing profile to empty fields', () => {
    expect(profileToForm(null)).toEqual({ full_name: '', phone: '', default_address: '' })
  })

  it('cleans like the save call does', () => {
    expect(cleanForm({ full_name: '  Rony ', phone: '017 5479-7399', default_address: ' Zindabazar ' }))
      .toEqual({ full_name: 'Rony', phone: '01754797399', default_address: 'Zindabazar' })
  })

  it('ignores whitespace-only edits when deciding if there is anything to save', () => {
    const saved = { full_name: 'Rony', phone: '01754797399', default_address: 'Sylhet' }
    expect(isDirty({ ...saved, full_name: 'Rony  ' }, saved)).toBe(false)
    expect(isDirty({ ...saved, phone: '01754-797399' }, saved)).toBe(false)
    expect(isDirty({ ...saved, default_address: 'Dhaka' }, saved)).toBe(true)
  })

  it('judges the phone number', () => {
    expect(phoneState('')).toBe('empty')
    expect(phoneState('01754797399')).toBe('valid')
    expect(phoneState('0175')).toBe('typing')
    expect(phoneState('0175', { touched: true })).toBe('invalid')
    expect(phoneState('02754797399')).toBe('invalid')
    expect(phoneState('017547973999')).toBe('invalid')
    expect(phoneState('abc')).toBe('invalid')
  })

  it('blocks saving only for a wrong phone number', () => {
    expect(canSave({ phone: '' })).toBe(true)
    expect(canSave({ phone: '01754797399' })).toBe(true)
    expect(canSave({ phone: '0175' })).toBe(false)
  })

  it('counts orders, open orders and saved products', () => {
    const orders = [{ status: 'new' }, { status: 'shipped' }, { status: 'delivered' }, { status: 'cancelled' }]
    expect(accountStats(orders, new Set(['a', 'b']))).toEqual({ orders: 4, active: 2, saved: 2 })
    expect(accountStats(null, undefined)).toEqual({ orders: 0, active: 0, saved: 0 })
  })

  it('makes initials', () => {
    expect(initialsFor('Md Rony Ahmed', 'x@y.z')).toBe('MA')
    expect(initialsFor('3D Verse', '')).toBe('3V')
    expect(initialsFor('', 'sifat@example.com')).toBe('SI')
  })
})
