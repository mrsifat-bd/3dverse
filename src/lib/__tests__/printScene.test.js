import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { buildCss, LAYERS, T, PRINT_TIMELINE } from '../printScene.mjs'

describe('About print animation', () => {
  it('print-scene.css matches the generator (run node scripts/gen-print-css.mjs)', () => {
    const file = readFileSync(resolve(process.cwd(), 'src/components/about/print-scene.css'), 'utf8')
    expect(file.slice(file.indexOf('\n') + 1)).toBe(buildCss())
  })

  it('prints every span once, in order, without overlapping in time', () => {
    expect(T.segs.length).toBe(LAYERS.reduce((n, L) => n + L.segs.length, 0))
    for (let i = 1; i < T.segs.length; i++) expect(T.segs[i].t0).toBeGreaterThanOrEqual(T.segs[i - 1].t1)
    expect(T.end).toBeLessThan(T.period - 3)
  })

  it('the nozzle sits over each span while it is being printed', () => {
    const xAt = (t) => {
      const s = T.x
      for (let i = 1; i < s.length; i++) if (t <= s[i][0]) { const [t0, x0] = s[i - 1]; const [t1, x1] = s[i]; return t1 === t0 ? x1 : x0 + (x1 - x0) * (t - t0) / (t1 - t0) }
      return s.at(-1)[1]
    }
    for (const s of T.segs) {
      const mid = xAt((s.t0 + s.t1) / 2)
      expect(Math.abs(mid - (s.a + s.b) / 2)).toBeLessThan(0.6)
    }
  })

  it('uses only compositor-friendly properties in its moving parts', () => {
    const keyframeBodies = buildCss().match(/@keyframes[^{]+\{(.*?\})\}/g).join('')
    const props = new Set([...keyframeBodies.matchAll(/([a-z-]+):/g)].map((m) => m[1]))
    expect([...props].sort()).toEqual(['opacity', 'transform'])
    expect(PRINT_TIMELINE.layers).toBe(26)
  })
})
