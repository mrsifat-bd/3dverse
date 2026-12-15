import { describe, it, expect } from 'vitest'
import { suggestWeightKg, filamentGrams, MIN_WEIGHT_KG } from '../productWeight'
import { normalise } from '../adminProducts'

describe('product weight rule', () => {
  it('is price ÷ 6 g filament + 80 g packaging + 200 g', () => {
    expect(suggestWeightKg(600)).toBe(0.38) // 100 + 80 + 200 g
    expect(suggestWeightKg(700)).toBe(0.397) // 117 + 280 g
    expect(suggestWeightKg(1200)).toBe(0.48)
    expect(suggestWeightKg(3000)).toBe(0.78)
    expect(filamentGrams(700)).toBe(117)
  })

  it('is never below 0.3 kg, also with no price', () => {
    expect(suggestWeightKg(60)).toBe(MIN_WEIGHT_KG) // 10 + 280 g = 0.29 kg
    expect(suggestWeightKg(0)).toBe(0.3)
    expect(suggestWeightKg('')).toBe(0.3)
    expect(suggestWeightKg(undefined)).toBe(0.3)
  })

  it('is what gets saved when the admin leaves the weight empty', () => {
    expect(normalise({ name: 'Skull', price: 1200, weight_kg: '' }).weight_kg).toBe(0.48)
    expect(normalise({ name: 'Keyring', price: 60, weight_kg: null }).weight_kg).toBe(0.3)
    expect(normalise({ name: 'Bust', price: 1200, weight_kg: '0.9' }).weight_kg).toBe(0.9) // a typed weight is kept
  })
})
