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

const rowsOf = (ed) => within(ed).getAllByTestId('variant-row')
const showAll = (ed) => within(ed).queryAllByRole('button', { name: /Show again/ }).forEach((b) => fireEvent.click(b))

describe('Admin product form: Product Variants (simple list)', () => {
  it('loads the Mini Skeleton as a list: the default first, then 34 cm', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    expect(ed.getAttribute('data-mode')).toBe('simple')
    const rows = rowsOf(ed)
    expect(rows).toHaveLength(2)
    expect(rows[0].getAttribute('data-default')).toBe('true')
    expect(within(rows[0]).getByText(/Default · this product/)).toBeTruthy()
    expect(within(rows[0]).getByLabelText('Name customers see').value).toBe('24 cm')
    expect(within(rows[1]).getByLabelText('Name customers see').value).toBe('34 cm')
    expect(within(ed).getByLabelText('Title above the buttons').value).toBe('Size')
    expect(within(ed).getByText(/sells as one item at its main price \(৳700\)/)).toBeTruthy()
    // The default can't be deleted; a variant that has been ordered can only be hidden.
    expect(within(rows[0]).queryByRole('button', { name: /^Delete/ })).toBeNull()
    expect(within(rows[1]).queryByRole('button', { name: /^Delete/ })).toBeNull()
    expect(within(rows[1]).getByRole('button', { name: /Show again/ })).toBeTruthy()
  })
  it('switching on for a new product starts with the default (main price) and one empty variant', async () => {
    dbState = { enabled: false, groups: [], variants: [] }
    render(<ProductForm initial={{ ...MINI, price: 960 }} />)
    const ed = await screen.findByTestId('variants-editor')
    expect(within(ed).queryAllByTestId('variant-row')).toHaveLength(0)
    fireEvent.click(ed.querySelector('#variants-enabled'))
    const rows = rowsOf(ed)
    expect(rows).toHaveLength(2)
    expect(rows[0].querySelector('input[type=number]').value).toBe('960')
    expect(within(ed).getByLabelText('Title above the buttons').value).toBe('Option')
    expect(within(ed).getByText('Give the default a name, for example 24 cm.')).toBeTruthy()
    expect(within(ed).getByText('Give this variant a name, for example 34 cm.')).toBeTruthy()
  })
  it('a variant without a price stops the save; nothing is written', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    showAll(ed)
    fireEvent.change(rowsOf(ed)[0].querySelector('#price-c24'), { target: { value: '700' } })
    fireEvent.click(ed.querySelector('#variants-enabled'))
    expect(within(rowsOf(ed)[1]).getByText('Add a price.')).toBeTruthy()
    fireEvent.submit(ed.closest('form'))
    expect((await screen.findAllByText('Please fix the Product Variants section first.')).length).toBeGreaterThan(0)
    expect(updateProduct).not.toHaveBeenCalled()
    expect(saveVariants).not.toHaveBeenCalled()
  })
  it('names + prices: the product is saved, then the variants in one call, ids kept, default first', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    showAll(ed)
    fireEvent.change(rowsOf(ed)[0].querySelector('#price-c24'), { target: { value: '700' } })
    fireEvent.change(rowsOf(ed)[1].querySelector('#price-c34'), { target: { value: '1200' } })
    fireEvent.click(ed.querySelector('#variants-enabled'))
    expect(within(ed).getByTestId('variant-preview')).toBeTruthy()
    fireEvent.submit(ed.closest('form'))
    await waitFor(() => expect(saveVariants).toHaveBeenCalledTimes(1))
    const payload = toPayload(saveVariants.mock.calls[0][1])
    expect(saveVariants.mock.calls[0][0]).toBe('p1')
    expect(payload.enabled).toBe(true)
    expect(payload.variants.map((v) => [v.id, v.price, v.active, v.values])).toEqual([['c24', 700, true, ['v24']], ['c34', 1200, true, ['v34']]])
    expect(payload.groups[0].values.map((v) => v.id)).toEqual(['v24', 'v34'])
    expect(Number(updateProduct.mock.calls[0][1].price)).toBe(700)
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/products'))
  })
  it('the default price and the main price stay the same, both ways', async () => {
    dbState.enabled = true
    dbState.variants = [
      { id: 'c24', price: 700, availability: 'in_stock', active: true, values: ['v24'], ordered: false },
      { id: 'c34', price: 1200, availability: 'in_stock', active: true, values: ['v34'], ordered: false },
    ]
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.change(document.getElementById('price'), { target: { value: '750' } })
    expect(rowsOf(ed)[0].querySelector('#price-c24').value).toBe('750')
    fireEvent.change(rowsOf(ed)[0].querySelector('#price-c24'), { target: { value: '720' } })
    expect(document.getElementById('price').value).toBe('720')
    expect(rowsOf(ed)[1].querySelector('#price-c34').value).toBe('1200') // others untouched
  })
  it('opening the form never changes a saved price; a mismatch is shown with two fixes', async () => {
    dbState.enabled = true
    dbState.variants = [
      { id: 'c24', price: 650, availability: 'in_stock', active: true, values: ['v24'], ordered: false },
      { id: 'c34', price: 1200, availability: 'in_stock', active: true, values: ['v34'], ordered: false },
    ]
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    expect(rowsOf(ed)[0].querySelector('#price-c24').value).toBe('650')
    expect(within(ed).getByText(/The default was saved at ৳650, the main price is ৳700/)).toBeTruthy()
    fireEvent.click(within(ed).getByRole('button', { name: 'Make the main price ৳650' }))
    expect(document.getElementById('price').value).toBe('650')
    expect(within(ed).queryByText(/The default was saved at/)).toBeNull()
  })
  it('add, name and delete a variant; names in the list are what the shop shows, in order', async () => {
    dbState.enabled = true
    dbState.variants = [
      { id: 'c24', price: 700, availability: 'in_stock', active: true, values: ['v24'], ordered: false },
      { id: 'c34', price: 1200, availability: 'in_stock', active: true, values: ['v34'], ordered: false },
    ]
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.click(within(ed).getByRole('button', { name: /Add variant/ }))
    let rows = rowsOf(ed)
    expect(rows).toHaveLength(3)
    fireEvent.change(within(rows[2]).getByLabelText('Name customers see'), { target: { value: '44 cm' } })
    fireEvent.change(rows[2].querySelector('input[type=number]'), { target: { value: '1800' } })
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Delete 34 cm' }))
    rows = rowsOf(ed)
    expect(rows.map((r) => within(r).getByLabelText('Name customers see').value)).toEqual(['24 cm', '44 cm'])
    fireEvent.submit(ed.closest('form'))
    await waitFor(() => expect(saveVariants).toHaveBeenCalledTimes(1))
    const payload = toPayload(saveVariants.mock.calls[0][1])
    expect(payload.groups[0].values.map((v) => v.value)).toEqual(['24 cm', '44 cm'])
    expect(payload.variants.map((v) => v.price)).toEqual([700, 1800])
  })
  it('two variants with the same name are flagged', async () => {
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.change(within(rowsOf(ed)[1]).getByLabelText('Name customers see'), { target: { value: '24 CM' } })
    expect(within(ed).getAllByText('Two variants are both called "24 CM".').length).toBeGreaterThan(0)
  })
  it('no change in the variants section: only the product is saved', async () => {
    render(<ProductForm initial={MINI} />)
    await screen.findByTestId('variants-editor')
    fireEvent.submit(screen.getByTestId('variants-editor').closest('form'))
    await waitFor(() => expect(updateProduct).toHaveBeenCalledTimes(1))
    expect(saveVariants).not.toHaveBeenCalled()
  })
  it('if the variants fail to save, the admin stays on the page with the reason', async () => {
    saveVariants.mockRejectedValueOnce(new Error('Something went wrong.'))
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    fireEvent.change(rowsOf(ed)[0].querySelector('#price-c24'), { target: { value: '700' } })
    fireEvent.submit(ed.closest('form'))
    expect((await screen.findAllByText(/The product was saved, but the variants were not: Something went wrong/)).length).toBeGreaterThan(0)
    expect(push).not.toHaveBeenCalled()
  })
  it('a variant can reuse one of the product photos; the default uses the main photos', async () => {
    render(<ProductForm initial={{ ...MINI, image_url: ['https://x.test/a.webp', 'https://x.test/b.webp'] }} />)
    const ed = await screen.findByTestId('variants-editor')
    const rows = rowsOf(ed)
    expect(within(rows[0]).getByText(/Uses the main product photos/)).toBeTruthy()
    expect(within(rows[0]).queryByTestId('variant-dropzone')).toBeNull()
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'Use product photo 2 for 34 cm' }))
    expect(within(rows[1]).getByRole('button', { name: 'Use product photo 2 for 34 cm' }).getAttribute('aria-pressed')).toBe('true')
  })
  it('a product set up with two options keeps the full editor', async () => {
    dbState.groups.push({ id: 'g2', name: 'Color', name_bn: '', values: [{ id: 'vw', value: 'White' }] })
    render(<ProductForm initial={MINI} />)
    const ed = await screen.findByTestId('variants-editor')
    expect(ed.getAttribute('data-mode')).toBeNull()
    expect(within(ed).getByRole('button', { name: /Add option/ })).toBeTruthy()
  })
})
