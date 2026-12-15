import { MapPin } from 'lucide-react'
import PrintStage from '@/components/about/PrintStage'
import { BD_OUTLINE, BD_ISLANDS, BD_RIVERS, BD_CITIES } from '@/components/journey/bangladeshMap'
import './delivery-map.css'

// Contact page map: our own drawing of Bangladesh (Natural Earth outline, the
// same data as the "How we work" scene) with parcels leaving the Sylhet studio
// for the division cities. No map tiles or third-party embed, so it costs no
// requests; the parcels move with transform/opacity only and pause off screen.
// The words (city names, title) come from the dictionary.
const PAD = 0.06
const xs = BD_OUTLINE.map((p) => p[0])
const zs = BD_OUTLINE.map((p) => p[1])
const MIN_X = Math.min(...xs) - PAD
const MIN_Z = Math.min(...zs) - PAD
const W = Math.max(...xs) + PAD - MIN_X
const H = Math.max(...zs) + PAD - MIN_Z
const S = 100 / W // map units -> SVG units (width 100)
const px = ([x, z]) => [+((x - MIN_X) * S).toFixed(2), +((z - MIN_Z) * S).toFixed(2)]
const path = (pts, close = true) => pts.map((p, i) => `${i ? 'L' : 'M'}${px(p).join(' ')}`).join('') + (close ? 'Z' : '')
const VB_H = +(H * S).toFixed(2)

const OUTLINE = path(BD_OUTLINE)
const ISLANDS = (BD_ISLANDS || []).map((isl) => path(isl))
const RIVERS = Object.values(BD_RIVERS).map((r) => path(r, false))
const HUB = 'sylhet'
const DEST = ['dhaka', 'mymensingh', 'rangpur', 'rajshahi', 'khulna', 'barishal', 'chattogram']
const cqw = (v) => `${+v.toFixed(3)}cqw` // SVG width 100 == card width 100cqw
// Stagger with negative delays (start part-way through the loop): a positive
// delay keeps Chrome ticking the animation on the main thread every frame.
const PERIOD = 4.4
const phase = (i) => `${-(((PERIOD - i * 0.62) % PERIOD + PERIOD) % PERIOD).toFixed(2)}s`

export default function DeliveryMap({ cities, title, className = '' }) {
  const [hx, hy] = px(BD_CITIES[HUB])
  return (
    <PrintStage className={`bdm ${className}`}>
      <div className="bdm-box" style={{ aspectRatio: `100 / ${VB_H}` }} role="img" aria-label={title} data-testid="contact-map">
        <svg className="bdm-svg" viewBox={`0 0 100 ${VB_H}`} aria-hidden="true" focusable="false">
          <path d={OUTLINE} className="bdm-land" />
          {ISLANDS.map((d, i) => <path key={i} d={d} className="bdm-land" />)}
          {RIVERS.map((d, i) => <path key={i} d={d} className="bdm-river" />)}
          {DEST.map((c) => {
            const [x, y] = px(BD_CITIES[c])
            return <path key={c} d={`M${hx} ${hy}L${x} ${y}`} className="bdm-route" />
          })}
        </svg>

        {/* Parcels: each rides a line rotated from Sylhet towards its city */}
        {DEST.map((c, i) => {
          const [x, y] = px(BD_CITIES[c])
          const len = Math.hypot(x - hx, y - hy)
          const deg = (Math.atan2(y - hy, x - hx) * 180) / Math.PI
          return (
            <span key={c} className="bdm-lane" style={{ left: cqw(hx), top: cqw(hy), width: cqw(len), transform: `rotate(${deg.toFixed(1)}deg)` }} aria-hidden="true">
              <span className="bdm-run" style={{ animationDelay: phase(i) }}><i /></span>
            </span>
          )
        })}

        {DEST.map((c, i) => {
          const [x, y] = px(BD_CITIES[c])
          return (
            <span key={c} className="bdm-city" style={{ left: cqw(x), top: cqw(y) }} aria-hidden="true">
              <i className="bdm-ping" style={{ animationDelay: phase(i) }} />
              <b>{cities[c]}</b>
            </span>
          )
        })}

        <span className="bdm-hub" style={{ left: cqw(hx), top: cqw(hy) }} aria-hidden="true">
          <i className="bdm-pulse" />
          <MapPin className="bdm-pin" />
          <b>{cities[HUB]}</b>
        </span>
      </div>
    </PrintStage>
  )
}
