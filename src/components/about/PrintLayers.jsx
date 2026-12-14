// Decorative motion graphic for the About page: a print head sweeps left and
// right while a small bust (shoulders, neck, head) grows on the bed one layer at a time, holds,
// then fades so the loop can start again. Pure CSS, painted with the first
// frame (styles in globals.css, "About print layers"; the per-layer timing is
// generated below so every layer of a loop fades out together). "Reduce
// motion" shows the finished print with the head parked. Hidden from screen
// readers: it carries no words.
const WIDTHS = [94, 90, 74, 46, 38, 56, 70, 78, 80, 76, 64, 40]
const PERIOD = 8 // seconds per loop
const STEP = 0.28 // seconds between layers (one head pass)
const GROW = 0.25 // seconds a layer takes to lay down

const pct = (s) => `${((s / PERIOD) * 100).toFixed(2)}%`

function keyframes() {
  const n = WIDTHS.length
  const out = WIDTHS.map((_, i) => {
    const a = i * STEP
    return `@keyframes pl-layer-${i}{0%,${pct(a)}{transform:scaleX(0);opacity:1}${pct(a + GROW)},88%{transform:scaleX(1);opacity:1}95%,100%{transform:scaleX(1);opacity:0}}`
  })
  const done = (n - 1) * STEP + GROW
  // The head rides up one layer pitch per layer, parks above the finished
  // print, and drops back to the bed while the print fades.
  out.push(`@keyframes pl-z{0%{transform:translateY(0)}${pct(done)}{transform:translateY(calc(var(--lp) * -${n - 1}))}${pct(done + 0.4)},90%{transform:translateY(calc(var(--lp) * -${n + 1.5}))}100%{transform:translateY(0)}}`)
  return out.join('')
}
const CSS = keyframes()

export default function PrintLayers({ className = '' }) {
  return (
    <div className={`pl-card ${className}`} aria-hidden="true" data-testid="about-print-layers">
      <style>{CSS}</style>
      <div className="pl-grid" />
      <div className="pl-bed" />
      <div className="pl-stack">
        {WIDTHS.map((w, i) => (
          <span key={i} className="pl-layer" style={{ width: `${w}%`, animationName: `pl-layer-${i}` }} />
        ))}
      </div>
      <div className="pl-z">
        <div className="pl-rail" />
        <div className="pl-x">
          <span className="pl-head"><span className="pl-nozzle" /></span>
        </div>
      </div>
    </div>
  )
}
