// Shop rule for a product's parcel weight, used when the admin adds or edits a
// product and leaves the weight to the shop:
//   filament grams = price ÷ 6
//   + 80 g packaging
//   + 200 g extra (the plain estimate came out too light against real parcels)
// and never less than 0.3 kg. With no price yet, the minimum is used.
export const MIN_WEIGHT_KG = 0.3
export const PACKAGING_G = 80
export const EXTRA_G = 200

export function filamentGrams(price) {
  const p = Number(price)
  return p > 0 ? Math.round(p / 6) : 0
}

export function suggestWeightKg(price) {
  const p = Number(price)
  if (!(p > 0)) return MIN_WEIGHT_KG
  const grams = Math.round(p / 6 + PACKAGING_G + EXTRA_G)
  return Math.max(MIN_WEIGHT_KG, grams / 1000)
}
