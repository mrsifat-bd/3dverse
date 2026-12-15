import PrintStage from './PrintStage'
import { LAYERS, T, BED } from '@/lib/printScene.mjs'
import './print-scene.css'

// About page motion graphic: a front view of an FDM printer printing a skull
// (our best-known product) the way a slicer would. The faint outline is the
// slicer preview; the nozzle zig-zags one layer at a time, prints only where
// there is plastic (fast travel over the eye sockets, nose and teeth gaps),
// the gantry steps up one layer height, and the screen shows progress. When
// the print is done the head parks, the screen ticks, the part fades and the
// loop starts again.
//
// Speed: the printer, bed and preview are one static SVG painted once. Only
// small HTML pieces move, and they animate nothing but transform and opacity,
// so the browser runs the whole loop on the compositor (no JavaScript, no
// repaint, no layout per frame). All timing and positions are worked out in
// lib/printScene.mjs and shipped as a cached CSS file (print-scene.css), so
// the page HTML only carries the markup; PrintStage pauses it off screen. Sizes use container units, so it scales with the card. "Reduce
// motion" shows the finished print with the head parked. Hidden from screen
// readers: it carries no words.

const u = (v) => `${+(v * 100 / 320).toFixed(3)}cqw` // 320-unit square -> card width
const box = (x, y, w, h) => ({ left: u(x), top: u(y), width: u(w), height: u(h) })

export default function PrintLayers({ className = '' }) {
  return (
    <PrintStage className={`pl-card ${className}`}>
      <div aria-hidden="true" data-testid="about-print-layers" className="pl-scene">
        {/* Static: frame, base, screen, build plate and the slicer preview (painted once) */}
        <svg className="pl-static" viewBox="0 0 320 320" focusable="false">
          <defs>
            <linearGradient id="pl-alu" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#9a968e" />
              <stop offset="0.5" stopColor="#d9d5cc" />
              <stop offset="1" stopColor="#8e8a82" />
            </linearGradient>
          </defs>
          <rect x="28" y="22" width="9" height="266" rx="2" fill="url(#pl-alu)" />
          <rect x="283" y="22" width="9" height="266" rx="2" fill="url(#pl-alu)" />
          <rect x="18" y="286" width="284" height="22" rx="6" className="pl-base" />
          <rect x="124" y="291" width="72" height="12" rx="3" fill="#141311" />
          <rect x="129" y="296" width="52" height="2.4" rx="1.2" fill="#ffffff" opacity="0.18" />
          <rect x="46" y={BED + 1} width="228" height="9" rx="2.5" className="pl-bedplate" />
          <rect x="46" y={BED} width="228" height="2.2" rx="1" fill="#d4724a" opacity="0.85" />
          <rect x="60" y={BED + 10} width="10" height="6" fill="#55504a" />
          <rect x="250" y={BED + 10} width="10" height="6" fill="#55504a" />
          <g className="pl-ghost">{LAYERS.map((L, i) => <path key={i} d={L.d} />)}</g>
        </svg>

        {/* Progress bar and the tick on the printer's screen */}
        <span className="pl-bar" style={box(129, 296, 52, 2.4)} />
        <span className="pl-done" style={box(183.5, 294, 8, 6)}>
          <svg viewBox="183.5 294 8 6" focusable="false">
            <path d="M184.5 297.2l1.6 1.6 3-3.2" fill="none" stroke="#7bd88f" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>

        {/* The printed part: one bar per extruded span, grown in print order */}
        <div className="pl-part">
          {T.segs.map((_, n) => (
            <span key={n} className={`pl-seg pl-s${n}`} />
          ))}
        </div>

        {/* X gantry (moves up with Z) and the print head (moves across X) */}
        <div className="pl-z">
          <span className="pl-rod" style={box(30, -31, 260, 4.5)} />
          <span className="pl-rod pl-rod-low" style={box(30, -24, 260, 2.5)} />
          <div className="pl-x">
            <span className="pl-hot" style={box(-13, -4, 26, 10)} />
            <svg className="pl-head" style={box(-20, -330, 40, 332)} viewBox="-20 -330 40 332" focusable="false">
              {/* Bowden tube up to the spool above the frame */}
              <path d="M0 -40 C 2 -90, -6 -150, 4 -330" fill="none" stroke="#e9e4da" strokeWidth="3.2" opacity="0.9" />
              <rect x="-17" y="-42" width="34" height="30" rx="5" className="pl-head-body" />
              <rect x="-12" y="-38" width="24" height="3" rx="1.5" fill="#d4724a" />
              {/* Part-cooling fan, drawn spinning (blurred blades) so it costs nothing to animate */}
              <circle cx="0" cy="-24" r="7.2" fill="#1c1b18" />
              <circle cx="0" cy="-24" r="5.4" fill="none" stroke="#77736b" strokeWidth="2.6" opacity="0.55" strokeDasharray="5 2.2" />
              <circle cx="0" cy="-24" r="1.6" fill="#77736b" />
              <rect x="-5" y="-12" width="10" height="5" fill="#a3a09a" />
              <path d="M-4.2 -7h8.4l-2.6 6.4h-3.2z" fill="#c9a15e" />
            </svg>
          </div>
        </div>

        {/* Top bar last, so the Bowden tube passes behind it */}
        <span className="pl-topbar" style={box(26, 18, 268, 9)} />
      </div>
    </PrintStage>
  )
}

