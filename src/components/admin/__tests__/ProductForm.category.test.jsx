import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const createProduct = vi.fn(async () => {})
const updateProduct = vi.fn(async () => {})
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('@/lib/supabaseClient', () => ({ supabase: { auth: { getSession: async () => ({ data: {} }) } } }))
vi.mock('@/lib/adminProducts', () => ({ createProduct: (...a) => createProduct(...a), updateProduct: (...a) => updateProduct(...a), uploadImage: vi.fn(), isAcceptedImageFile: () => true, MAX_INPUT_IMAGE_BYTES: 1e9 }))
vi.mock('@/lib/categories', () => ({
  getAllCategories: async () => [
    { slug: 'medical', name: 'Medical' },
    { slug: 'bones', name: 'Bones' },
    { slug: 'medical-bone-models', name: 'Medical & Bone Models' },
    { slug: 'gifts', name: 'Gifts' },
  ],
}))
vi.mock('@/components/ProductImage', () => ({ default: () => null }))

import ProductForm from '@/components/admin/ProductForm'

beforeEach(() => { cleanup(); createProduct.mockClear(); updateProduct.mockClear() })

describe('Admin product form: category', () => {
  it('a new product starts with no category and cannot be saved until one is picked', async () => {
    const { container } = render(<ProductForm />)
    await screen.findByRole('option', { name: 'Gifts' })
    const sel = container.querySelector('#category')
    expect(sel.value).toBe('')
    expect(sel.required).toBe(true)
    fireEvent.change(container.querySelector('#name'), { target: { value: 'Test pot' } })
    fireEvent.change(container.querySelector('#price'), { target: { value: '150' } })
    fireEvent.submit(sel.closest('form'))
    expect((await screen.findAllByText('Choose a category first.')).length).toBeGreaterThan(0)
    expect(createProduct).not.toHaveBeenCalled()
    fireEvent.change(sel, { target: { value: 'gifts' } })
    fireEvent.submit(sel.closest('form'))
    await waitFor(() => expect(createProduct).toHaveBeenCalledTimes(1))
    expect(createProduct.mock.calls[0][0].category).toBe('gifts')
  })
  it('the retired Medical & Bone Models category is not offered', async () => {
    const { container } = render(<ProductForm />)
    await screen.findByRole('option', { name: 'Gifts' })
    expect(screen.queryAllByText('Medical & Bone Models')).toHaveLength(0)
    expect(container.querySelector('#category').textContent).toContain('Medical')
  })
  it('editing keeps the saved category', async () => {
    const { container } = render(<ProductForm initial={{ id: 'p1', name: 'Skull', price: 900, category: 'bones' }} />)
    await screen.findByRole('option', { name: 'Gifts' })
    expect(container.querySelector('#category').value).toBe('bones')
  })
})
