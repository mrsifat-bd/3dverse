import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'

const createProduct = vi.fn(async () => ({ id: 'new-id' }))
const updateProduct = vi.fn(async () => ({ id: 'p1' }))
const saveVariants = vi.fn(async (id, state) => state)
const push = vi.fn()
let dbState
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }))
vi.mock('@/lib/supabaseClient', () => ({ supabase: { auth: { getSession: async () => ({ data: {} }) } } }))
vi.mock('@/lib/adminProducts', () => ({ createProduct: (...a) => createProduct(...a), updateProduct: (...a) => updateProduct(...a), uploadImage: vi.fn(), isAcceptedImageFile: () => true, MAX_INPUT_IMAGE_BYTES: 1e9 }))
vi.mock('@/lib/categories', () => ({ getAllCategories: async () => [{ slug: 'medical', name: 'Medical' }] }))
vi.mock('@/components/ProductImage', () => ({ default: () => null }))
vi.mock('@/lib/adminVariants', async (orig) => {
  const real = await orig()
  return { ...real, variantsAvailable: async () => true, loadVariants: async () => real.fromDb(dbState), saveVariants: (...a) => saveVariants(...a) }
})

import ProductForm from '@/components/admin/ProductForm'
import { toPayload } from '@/lib/adminVariants'

const MINI = { id: 'p1', name: 'Mini Skeleton', price: 700, category: 'medical' }
beforeEach(() => {
  cleanup(); createProduct.mockClear(); updateProduct.mockClear(); saveVariants.mockClear(); push.mockClear()
  dbState = {
    enabled: false,
    groups: [{ id: 'g1', name: 'Size', name_bn: 'সাইজ', values: [{ id: 'v24', value: '24 cm' }, { id: 'v34', value: '34 cm' }] }],
    variants: [
      { id: 'c24', price: null, availability: 'in_stock', active: false, values: ['v24'], ordered: false },
      { id: 'c34', price: null, availability: 'in_stock', active: false, values: ['v34'], ordered: true },
    ],
  }
})

describe('Admin product form: Product Variants', () => {
  it('loads the Mini Skeleton sizes, prices not set, variants off', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    expect(within(ed).getAllByTestId('variant-row')).toHaveLength(2)
    expect(within(ed).getByText(/sells as one item at its main price \(৳700\)/)).toBeTruthy()
    expect(within(ed).getByLabelText('Delete 34 cm').disabled).toBe(true) // ordered before
    expect(within(ed).getByLabelText('Delete 24 cm').disabled).toBe(false)
  })
  it('a combination cannot be switched on without a price; the product is not saved', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    const rows = within(ed).getAllByTestId('variant-row')
    fireEvent.click(within(rows[0]).getByRole('switch'))
    expect(await within(ed).findByText('Add a price, or switch this combination off.')).toBeTruthy()
    fireEvent.submit(ed.closest('form'))
    expect((await screen.findAllByText('Please fix the Product Variants section first.')).length).toBeGreaterThan(0)
    expect(updateProduct).not.toHaveBeenCalled()
    expect(saveVariants).not.toHaveBeenCalled()
  })
  it('prices + switch on: product saved, then the variants in one call with ids kept', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.change(within(ed).getByLabelText('Price (৳)', { selector: '#price-c24' }), { target: { value: '650' } })
    fireEvent.change(within(ed).getByLabelText('Price (৳)', { selector: '#price-c34' }), { target: { value: '950' } })
    within(ed).getAllByTestId('variant-row').forEach((r) => fireEvent.click(within(r).getByRole('switch')))
    fireEvent.click(ed.querySelector('#variants-enabled'))
    fireEvent.submit(ed.closest('form'))
    await waitFor(() => expect(saveVariants).toHaveBeenCalledTimes(1))
    expect(updateProduct).toHaveBeenCalledTimes(1)
    const payload = toPayload(saveVariants.mock.calls[0][1])
    expect(saveVariants.mock.calls[0][0]).toBe('p1')
    expect(payload.enabled).toBe(true)
    expect(payload.variants.map((v) => [v.id, v.price, v.active, v.values])).toEqual([['c24', 650, true, ['v24']], ['c34', 950, true, ['v34']]])
    expect(updateProduct.mock.calls[0][1].price).toBe(700) // main price untouched
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/products'))
  })
  it('duplicate combinations are flagged before saving', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.click(within(ed).getByRole('button', { name: /Add combination/ }))
    const rows = within(ed).getAllByTestId('variant-row')
    fireEvent.change(rows[2].querySelector('select'), { target: { value: 'v24' } })
    expect(await within(ed).findByText('This combination is already in the list.')).toBeTruthy()
  })
  it('no change in the variants section: only the product is saved', async () => {
    render(<ProductForm initial={MINI} />)
    await screen.findByTestId('variants-editor')
    fireEvent.submit(screen.getByTestId('variants-editor').closest('form'))
    await waitFor(() => expect(updateProduct).toHaveBeenCalledTimes(1))
    expect(saveVariants).not.toHaveBeenCalled()
  })
  it('if the variants fail to save, the admin stays on the page with the reason', async () => {
    saveVariants.mockRejectedValueOnce(new Error('The combination "24 cm" is listed twice.'))
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.change(within(ed).getByLabelText('Price (৳)', { selector: '#price-c24' }), { target: { value: '650' } })
    fireEvent.submit(ed.closest('form'))
    expect((await screen.findAllByText(/The product was saved, but the variants were not: The combination "24 cm" is listed twice/)).length).toBeGreaterThan(0)
    expect(push).not.toHaveBeenCalled()
  })
  it('new combinations start switched on and are filled with the next value; Add all adds the rest', async () => {
    dbState = { enabled: true, groups: [{ id: 'g1', name: 'Size', name_bn: '', values: [{ id: 'v24', value: '24 cm' }, { id: 'v34', value: '34 cm' }, { id: 'v44', value: '44 cm' }] }], variants: [] }
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.click(within(ed).getByRole('button', { name: /^Add combination/ }))
    let rows = within(ed).getAllByTestId('variant-row')
    expect(rows[0].querySelector('select').value).toBe('v24')
    expect(within(rows[0]).getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(within(rows[0]).getByText('Add a price, or switch this combination off.')).toBeTruthy()
    fireEvent.click(within(ed).getByRole('button', { name: 'Add all 2 combinations' }))
    rows = within(ed).getAllByTestId('variant-row')
    expect(rows.map((r) => r.querySelector('select').value)).toEqual(['v24', 'v34', 'v44'])
    expect(within(ed).queryByRole('button', { name: /Add all/ })).toBeNull()
  })
  it('the first sellable combination is the Default; Make default moves another one to the top', async () => {
    dbState.enabled = true
    dbState.variants = [
      { id: 'c24', price: 700, availability: 'in_stock', active: true, values: ['v24'], ordered: false },
      { id: 'c34', price: 1200, availability: 'in_stock', active: true, values: ['v34'], ordered: false },
    ]
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    let rows = within(ed).getAllByTestId('variant-row')
    expect(rows[0].getAttribute('data-default')).toBe('true')
    expect(within(rows[0]).queryByRole('button', { name: /Make default/ })).toBeNull()
    fireEvent.click(within(rows[1]).getByRole('button', { name: /Make default/ }))
    rows = within(ed).getAllByTestId('variant-row')
    expect(rows[0].querySelector('#price-c34')).toBeTruthy()
    expect(rows[0].getAttribute('data-default')).toBe('true')
    fireEvent.submit(ed.closest('form'))
    await waitFor(() => expect(saveVariants).toHaveBeenCalledTimes(1))
    expect(toPayload(saveVariants.mock.calls[0][1]).variants.map((v) => v.id)).toEqual(['c34', 'c24'])
  })
  it('a new option starts with empty names (nothing the admin did not type)', async () => {
    dbState = { enabled: false, groups: [], variants: [] }
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.click(within(ed).getByRole('button', { name: /Add option/ }))
    expect(within(ed).getByLabelText('Option name').value).toBe('')
    expect(within(ed).getByLabelText('Name in Bangla (optional)').value).toBe('')
  })
  it('a combination can reuse one of the product photos', async () => {
    render(<ProductForm initial={{ ...MINI, image_url: ['https://x.test/a.webp', 'https://x.test/b.webp'] }} />)
    const ed = await screen.findByTestId('variants-editor')
    const rows = within(ed).getAllByTestId('variant-row')
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Use product photo 2 for 34 cm' }))
    expect(within(rows[1]).getByRole('button', { name: 'Use product photo 2 for 34 cm' }).getAttribute('aria-pressed')).toBe('true')
    expect(within(rows[1]).getByRole('button', { name: /Remove photo/ })).toBeTruthy()
  })
})
