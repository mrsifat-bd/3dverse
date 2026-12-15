// Geometry and timing for the About page print animation
// (components/about/PrintLayers.jsx). buildCss() turns them into the CSS in
// components/about/print-scene.css; regenerate it after any change here with
//   node scripts/gen-print-css.mjs
// (a unit test fails if the file and this module disagree).

// ---- Geometry (in units of a 320 x 320 square) ----------------------------------------
export const CX = 160 // centre of the bed
const SX = 1.22 // horizontal scale of the skull outline below
const PITCH = 7.5 // layer height (drawn)
export const THICK = 6.5 // extruded line thickness; the rest of PITCH shows as a layer line
export const BED = 272 // top of the build plate
const GRAD_W = 184 // width of the shared bone shading

// Front-view skull, bottom (chin) to top (crown). Each layer is the list of
// solid spans [from, to] in half-units around the centre line.
const solid = (h, gaps = []) => {
  const out = []
  let x = -h
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) { out.push([x, a]); x = b }
  out.push([x, h])
  return out
}
const TEETH = [[-29, -21], [-19, -11], [-9, -1], [1, 9], [11, 19], [21, 29]]
const SKULL = [
  solid(24), solid(33), solid(39), solid(42), solid(42),
  [[-41, -31], ...TEETH, [31, 41]], // lower teeth
  [[-43, -31], ...TEETH, [31, 43]], // upper teeth
  solid(45, [[-5, 5]]), solid(50, [[-8, 8]]), solid(58, [[-8, 8]]), solid(66, [[-6, 6]]), // nose
  solid(68, [[-40, -15], [-3, 3], [15, 40]]), // eye sockets start
  solid(66, [[-47, -11], [11, 47]]), solid(62, [[-49, -9], [9, 49]]), solid(62, [[-48, -10], [10, 48]]),
  solid(64, [[-41, -16], [16, 41]]),
  solid(68), solid(71), solid(73), solid(73), solid(71), solid(67), solid(61), solid(53), solid(42), solid(26),
]

const r1 = (v) => Math.round(v * 10) / 10
const u = (v) => `${+(v * 100 / 320).toFixed(3)}cqw` // 320-unit square -> card width
const pct = (v) => `${+(v * 100 / 320).toFixed(3)}%` // same, for moves of a card-sized layer

export const LAYERS = SKULL.map((spans, i) => {
  const y = r1(BED - 0.6 - THICK / 2 - i * PITCH)
  const segs = spans.map(([a, b]) => [r1(CX + a * SX), r1(CX + b * SX)])
  const ltr = i % 2 === 0 // zig-zag: even layers left to right, odd layers right to left
  return { y, segs, ltr, tip: r1(y - THICK / 2), d: segs.map(([a, b]) => `M${a} ${y}H${b}`).join('') }
})

// ---- Timeline (seconds) -----------------------------------------------------------------
const PRINT = 520 // px/s while extruding
const TRAVEL = 1700 // px/s for travel moves
const ZHOP = 0.06 // s for one layer step
const START = 0.4
const PARK = { x: 262, y: 70 }
const startX = (L) => (L.ltr ? L.segs[0][0] : L.segs.at(-1)[1])

function timeline() {
  const x = [] // [t, x] nozzle across
  const z = [] // [t, y] gantry height (nozzle tip)
  const segs = [] // { layer, a, b, t0, t1, ltr }
  let t = START
  let hx = startX(LAYERS[0])
  x.push([0, hx], [t, hx]); z.push([0, LAYERS[0].tip], [t, LAYERS[0].tip])
  LAYERS.forEach((L, i) => {
    if (i > 0) {
      // Step up one layer while moving to the start of the new layer.
      const nx = startX(L)
      z.push([t, LAYERS[i - 1].tip], [t + ZHOP, L.tip])
      t += Math.max(ZHOP, Math.abs(nx - hx) / TRAVEL)
      hx = nx; x.push([t, hx])
    }
    const order = L.ltr ? L.segs : [...L.segs].reverse()
    order.forEach(([a, b], k) => {
      const from = L.ltr ? a : b
      const to = L.ltr ? b : a
      if (k > 0) { t += Math.abs(from - hx) / TRAVEL; x.push([t, from]) }
      const t0 = t
      t += (b - a) / PRINT; hx = to; x.push([t, to])
      segs.push({ layer: i, a, b, t0, t1: t, ltr: L.ltr })
    })
  })
  const end = t
  x.push([end + 0.7, PARK.x]); z.push([end, LAYERS.at(-1).tip], [end + 0.7, PARK.y])
  const period = Math.ceil((end + 4.2) * 10) / 10
  const fadeOut = period - 0.9
  x.push([period - 0.5, PARK.x], [period, startX(LAYERS[0])])
  z.push([period - 0.5, PARK.y], [period, LAYERS[0].tip])
  return { x, z, segs, end, period, fadeOut }
}
export const T = timeline()

const pc = (t) => `${+Math.min(100, (t / T.period) * 100).toFixed(3)}%`
// Collapse stops that land on the same percentage (keeps the CSS small).
function frames(name, stops, prop) {
  const seen = new Map()
  for (const [t, v] of stops) seen.set(pc(t), prop(v))
  return `@keyframes ${name}{${[...seen].map(([p, v]) => `${p}{${v}}`).join('')}}`
}

export function buildCss() {
  const d = `${T.period}s linear infinite`
  const out = [`.pl-seg{background-size:${u(GRAD_W)} 100%;transform-origin:left}`]
  out.push(frames('pl-x', T.x, (v) => `transform:translateX(${pct(v)})`))
  out.push(frames('pl-z', T.z, (v) => `transform:translateY(${pct(v)})`))
  T.segs.forEach((s, n) => {
    const geo = `left:${u(s.a)};top:${u(LAYERS[s.layer].y - THICK / 2)};width:${u(s.b - s.a)};height:${u(THICK)};background-position:${u(CX - GRAD_W / 2 - s.a)} 0${s.ltr ? '' : ';transform-origin:right'}`
    out.push(`@keyframes pl-s${n}{0%,${pc(s.t0)}{transform:scaleX(0)}${pc(s.t1)},${pc(T.fadeOut + 0.7)}{transform:scaleX(1)}100%{transform:scaleX(0)}}.pl-s${n}{${geo};animation:pl-s${n} ${d}}`)
  })
  const e = pc(T.end); const f1 = pc(T.fadeOut); const f2 = pc(T.fadeOut + 0.6)
  out.push(`@keyframes pl-part{0%,${f1}{opacity:1}${f2},100%{opacity:0}}`)
  out.push(`@keyframes pl-bar{0%,${pc(START)}{transform:scaleX(0);opacity:1}${e},${f1}{transform:scaleX(1);opacity:1}${f2}{transform:scaleX(1);opacity:0}100%{transform:scaleX(0);opacity:0}}`)
  out.push(`@keyframes pl-done{0%,${e}{opacity:0;transform:scale(.4)}${pc(T.end + 0.25)},${f1}{opacity:1;transform:scale(1)}${f2},100%{opacity:0}}`)
  out.push(`@keyframes pl-hot{0%,${pc(START)}{opacity:0}${pc(START + 0.1)},${e}{opacity:1}${pc(T.end + 0.3)},100%{opacity:0}}`)
  out.push(`.pl-card .pl-x{animation:pl-x ${d}}.pl-card .pl-z{animation:pl-z ${d}}.pl-card .pl-part{animation:pl-part ${d}}`)
  out.push(`.pl-card .pl-bar{animation:pl-bar ${d}}.pl-card .pl-done{animation:pl-done ${d}}.pl-card .pl-hot{animation:pl-hot ${d}}`)
  // Reduce motion: the finished print, head parked, screen ticked.
  out.push(`@media (prefers-reduced-motion:reduce){.pl-card *{animation:none!important}.pl-card .pl-x{transform:translateX(${pct(PARK.x)})}.pl-card .pl-z{transform:translateY(${pct(PARK.y)})}.pl-card .pl-hot{opacity:0}}`)
  return out.join('\n') + '\n'
}

export const PRINT_TIMELINE = { period: T.period, end: T.end, layers: LAYERS.length, spans: T.segs.length }

