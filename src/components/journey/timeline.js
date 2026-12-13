// Scroll timeline helpers for the "How we work" journey. No three.js here, so
// the page bundle stays small (three.js loads only with the 3D stage).

export const STEPS = 6

export const clamp01 = (x) => Math.min(1, Math.max(0, x))
// 0 before a, 1 after b, linear in between.
export const range = (p, a, b) => clamp01((p - a) / (b - a))
export const smooth = (x) => x * x * (3 - 2 * x)
// Smoothed range: the usual building block of every scene timeline.
export const sr = (p, a, b) => smooth(range(p, a, b))
export const lerp = (a, b, t) => a + (b - a) * t

// Global scroll progress (0..1 over the whole section) -> step index and the
// local progress (0..1) inside that step.
export function stepOf(g) {
  const x = clamp01(g) * STEPS
  const i = Math.min(STEPS - 1, Math.floor(x))
  return { index: i, local: clamp01(x - i) }
}
export const localOf = (g, i) => clamp01(clamp01(g) * STEPS - i)

// How visible scene i is (0..1): full inside its own step, cross-fading with
// its neighbour over a short window around each boundary.
const FADE = 0.07 // in step units: short, so scenes never look washed out
export function weightOf(g, i) {
  const x = clamp01(g) * STEPS
  if (i === 0 && x < 1 - FADE) return 1
  if (i === STEPS - 1 && x > STEPS - 1 + FADE) return 1
  const a = sr(x, i - FADE, i + FADE)
  const b = 1 - sr(x, i + 1 - FADE, i + 1 + FADE)
  return Math.min(a, b)
}

// Rendering budget: phones and low-power devices get fewer pixels, layers and
// no shadows. Decided once, on the client.
export function detectQuality() {
  if (typeof window === 'undefined') return 'high'
  const nav = navigator
  const small = window.matchMedia('(max-width: 767px)').matches
  const lowCpu = (nav.hardwareConcurrency || 8) <= 4
  const lowMem = (nav.deviceMemory || 8) <= 4
  const save = nav.connection?.saveData
  if (save || (small && (lowCpu || lowMem))) return 'low'
  if (small || lowCpu || lowMem) return 'medium'
  return 'high'
}

export const QUALITY = {
  // model: the solid product (smooth, detailed); wire: a lighter mesh for the
  // design step's wireframe and vertex view.
  high: { dpr: [1, 2], layers: 44, antialias: true, model: '/models/journey-skull-hd.glb', wire: '/models/journey-skull.glb' },
  medium: { dpr: [1, 1.5], layers: 32, antialias: true, model: '/models/journey-skull-md.glb', wire: '/models/journey-skull-lo.glb' },
  low: { dpr: [1, 1.25], layers: 20, antialias: true, model: '/models/journey-skull-lo.glb', wire: '/models/journey-skull-lo.glb' },
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch {
    return false
  }
}

