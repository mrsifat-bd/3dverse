import { describe, it, expect } from 'vitest'
import {
  hasVariants, resolveVariant, defaultSelection, valueStates, pickValue, optionsOf, optionLabel, optionLines, lowestPrice, isPurchasable,
} from '@/lib/variants'
import { lineKey, variantLineFromSelection, variantLineFromRow, cartTotals, isVariantLine } from '@/lib/cart'
import { orderErrorKey } from '@/lib/orderErrors'
import { listPrice, sellsInVariants } from '@/lib/format'
import { sortProducts } from '@/lib/products'
import { MOCK_VARIANT_CONFIGS } from '@/lib/mockData'

const MINI = MOCK_VARIANT_CONFIGS.m13
const POT = MOCK_VARIANT_CONFIGS.m14

describe('variant selection', () => {
  it('resolves only exact, saved combinations', () => {
    expect(resolveVariant(MINI, { 'g-size': 'v-34' }).id).toBe('mv-34')
    expect(resolveVariant(POT, { 'g-psize': 'p-l', 'g-color': 'c-w' }).price).toBe(450)
    expect(resolveVariant(POT, { 'g-psize': 'p-l', 'g-color': 'c-b' })).toBeNull() // Large / Black not offered
    expect(resolveVariant(POT, { 'g-psize': 'p-l' })).toBeNull() // incomplete
  })
  it('default = first in-stock variant in admin order, never an out-of-stock one', () => {
    expect(defaultSelection(MINI)).toEqual({ 'g-size': 'v-24' })
    const allOut = { ...MINI, variants: MINI.variants.map((v) => ({ ...v, availability: 'out_of_stock' })) }
    expect(defaultSelection(allOut)).toEqual({})
    const firstOut = { ...MINI, variants: [{ ...MINI.variants[0], availability: 'out_of_stock' }, MINI.variants[1]] }
    expect(defaultSelection(firstOut)).toEqual({ 'g-size': 'v-34' })
  })
  it('value states: buyable, out of stock, or not offered with the other picks', () => {
    const sel = { 'g-psize': 'p-l', 'g-color': 'c-w' }
    expect(valueStates(POT, sel, 'g-color')).toEqual({ 'c-w': 'ok', 'c-b': 'none' })
    expect(valueStates(POT, { 'g-psize': 'p-s', 'g-color': 'c-w' }, 'g-color')).toEqual({ 'c-w': 'ok', 'c-b': 'out_of_stock' })
  })
  it('tapping a value never lands on a combination that does not exist', () => {
    // Large / White selected, tap Black -> only Small / Black exists with Black
    expect(pickValue(POT, { 'g-psize': 'p-l', 'g-color': 'c-w' }, 'g-color', 'c-b')).toEqual({ 'g-psize': 'p-s', 'g-color': 'c-b' })
    // keeps the other pick when the combination exists
    expect(pickValue(POT, { 'g-psize': 'p-s', 'g-color': 'c-w' }, 'g-psize', 'p-l')).toEqual({ 'g-psize': 'p-l', 'g-color': 'c-w' })
  })
  it('labels in both languages', () => {
    const opts = optionsOf(POT, resolveVariant(POT, { 'g-psize': 'p-s', 'g-color': 'c-b' }))
    expect(optionLabel(opts)).toBe('Small / Black')
    expect(optionLabel(opts, 'bn')).toBe('ছোট / কালো')
    expect(optionLines(opts, 'bn')).toEqual(['সাইজ: ছোট', 'রং: কালো'])
  })
  it('lowest price uses in-stock variants; purchasable needs stock and a price', () => {
    expect(lowestPrice(POT)).toBe(300)
    expect(isPurchasable({ availability: 'in_stock', price: 0 })).toBe(false)
    expect(isPurchasable({ availability: 'out_of_stock', price: 10 })).toBe(false)
    expect(hasVariants(null)).toBe(false)
  })
})

describe('cart lines', () => {
  const product = { id: 'm13', name: 'Mini Skeleton', name_bn: 'মিনি স্কেলেটন', slug: 'mini-skeleton', price: 700, image_url: ['main.webp'], weight_kg: 0.4 }
  const v24 = MINI.variants[0]; const v34 = MINI.variants[1]
  const l24 = variantLineFromSelection(product, v24, optionsOf(MINI, v24), 2)
  const l34 = variantLineFromSelection(product, v34, optionsOf(MINI, v34), 1)
  it('two sizes of one product are two separate lines', () => {
    expect(lineKey(l24)).toBe('m13:mv-24')
    expect(lineKey(l34)).toBe('m13:mv-34')
    expect(lineKey({ product_id: 'm2' })).toBe('m2') // normal products keep their old key
  })
  it('variant price, not the product price; variant photo with main photo fallback', () => {
    expect(l24.price).toBe(650)
    expect(l24.image).toBe('main.webp')
    expect(l34.image).toBe(v34.image_url)
    expect(l34.label_bn).toBe('৩৪ সেমি')
    expect(cartTotals([l24, l34]).subtotal).toBe(650 * 2 + 950)
  })
  it('a line rebuilt from the database keeps its quantity and status', () => {
    const l = variantLineFromRow({ product_id: 'p', variant_id: 'v', name: 'X', price: '500', availability: 'out_of_stock', purchasable: false, options: [] }, 3)
    expect(l.quantity).toBe(3)
    expect(l.price).toBe(500)
    expect(l.purchasable).toBe(false)
    expect(isVariantLine(l)).toBe(true)
  })
})

describe('checkout errors, card price and sorting', () => {
  it('database variant errors map to a clear translated message', () => {
    expect(orderErrorKey('Mini Skeleton (34 cm) is out of stock now. Please remove it')).toBe('variants.checkoutFix')
    expect(orderErrorKey('Please choose an option (for example the size) for Mini Skeleton before checking out.')).toBe('variants.checkoutFix')
    expect(orderErrorKey('Quantity must be between 1 and 1000.')).toBe('checkout.quantityInvalid')
  })
  it('"From" price only for products sold in variants', () => {
    expect(sellsInVariants({ variants_enabled: true, variant_price_from: 650, price: 700 })).toBe(true)
    expect(listPrice({ variants_enabled: true, variant_price_from: 650, price: 700 })).toBe(650)
    expect(listPrice({ price: 700, discount_percent: 10 })).toBe(630)
    expect(sellsInVariants({ variants_enabled: false, variant_price_from: 650 })).toBe(false)
  })
  it('price sort uses the lowest variant price, normal products unchanged', () => {
    const list = [{ id: 'a', price: 700, variants_enabled: true, variant_price_from: 200, image_url: ['x'] }, { id: 'b', price: 300, image_url: ['x'] }]
    expect(sortProducts(list, 'price-asc').map((p) => p.id)).toEqual(['a', 'b'])
  })
})
