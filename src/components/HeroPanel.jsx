'use client'
import { useEffect, useRef, useState } from 'react'
import Link from '@/components/LocalizedLink'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { Briefcase, Layers, Truck } from 'lucide-react'
import { useT } from '@/i18n/client'
import CategoryIcon from '@/components/CategoryIcon'
import { LOGO_D, LOGO_PATHS, LOGO_VIEWBOX } from '@/components/hero/logoPaths'

const STEPS = [
  { word: 'hero.word1', chip: 'hero.chip1', sub: 'hero.chip1Sub', Icon: Briefcase },
  { word: 'hero.word2', chip: 'hero.chip2', sub: 'hero.chip2Sub', Icon: Layers },
  { word: 'hero.word3', chip: 'hero.chip3', sub: 'hero.chip3Sub', Icon: Truck },
]
const STEP_MS = 3400
const DEPTH = 9 // extrusion layers behind the logo face

// Home hero visual: the 3D Verse logo is designed, printed layer by layer and
// delivered, on a loop (Design → Print → Deliver).
// - Design: the outline is drawn like a blueprint.
// - Print: the solid logo builds up from the bottom in visible layers, with a
//   glowing nozzle line and a layer counter.
// - Deliver: the finished logo shows its depth, a light sweep passes over it
//   and three shop categories pop out around it (coloured, animated icons).
//   Every category takes a turn: they are shuffled once per visit and the next
//   three come out on each Deliver, so all of them show before any repeats.
// All motion is CSS (transform/opacity/clip-path) driven by data-phase; React
// only switches the phase. The pointer tilts the logo in 3D. Everything pauses
// off screen or in a hidden tab, and reduce-motion shows the finished logo.
export default function HeroPanel({ categories = [] }) {
  const t = useT()
  const [i, setI] = useState(0)
  const [active, setActive] = useState(true)
  const [reduced, setReduced] = useState(false)
  const ref = useRef(null)
  const [trio, setTrio] = useState(null) // indexes of the three categories on show
  const deck = useRef([])
  const objRef = useRef(null)

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    setReduced(!!mq?.matches)
    const el = ref.current
    let onScreen = true
    const update = () => setActive(onScreen && document.visibilityState === 'visible')
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update() })
      : null
    if (el && io) io.observe(el)
    document.addEventListener('visibilitychange', update)
    return () => { io?.disconnect(); document.removeEventListener('visibilitychange', update) }
  }, [])

  useEffect(() => {
    if (!active || reduced) return
    const id = setInterval(() => setI((v) => (v + 1) % STEPS.length), STEP_MS)
    return () => clearInterval(id)
  }, [active, reduced])

  // Pointer tilt (rAF-throttled CSS variables, no React re-render).
  useEffect(() => {
    const el = ref.current
    const obj = objRef.current
    if (!el || !obj || reduced) return
    let raf = 0
    const set = (x, y) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        obj.style.setProperty('--tx', `${(y * -14).toFixed(2)}deg`)
        obj.style.setProperty('--ty', `${(x * 20).toFixed(2)}deg`)
        el.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(1)}%`)
        el.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(1)}%`)
      })
    }
    const move = (e) => {
      const r = el.getBoundingClientRect()
      set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5)
    }
    const leave = () => set(0, 0)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave) }
  }, [reduced])

  // The server renders the first three in order (so hydration matches). On the
  // client, each Print step (while the pop-outs are hidden) deals the next
  // three from a shuffled deck; when the deck runs low a fresh shuffle is added,
  // so every category shows before any repeats, the order changes each pass and
  // two rounds in a row never share a category.
  useEffect(() => {
    if (i !== 1 && trio) return
    const n = categories.length
    if (!n) return
    const q = deck.current
    while (q.length < Math.min(3, n) + 3) {
      const fresh = categories.map((_, k) => k)
      for (let k = n - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1))
        ;[fresh[k], fresh[j]] = [fresh[j], fresh[k]]
      }
      q.push(...fresh)
    }
    // Never repeat a category from the round just shown (when there are enough).
    const avoid = n >= 6 && trio ? trio : []
    const next = []
    while (next.length < Math.min(3, n)) {
      const k = q.shift()
      if (!next.includes(k) && !avoid.includes(k)) next.push(k)
      else q.push(k)
    }
    setTrio(next)
  }, [i, categories.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const phase = reduced ? 2 : i
  const step = STEPS[phase]
  const ChipIcon = step.Icon
  const showcase = (trio || [0, 1, 2]).map((k) => categories[k]).filter(Boolean)

  return (
    <div className="relative">
      <div
        ref={ref}
        data-testid="hero-panel"
        data-phase={phase}
        data-paused={active ? undefined : ''}
        className="hero-anim hl-card relative aspect-[4/3] overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-paper to-cream"
      >
        {/* Glow + build-plate grid */}
        <div aria-hidden className="hero-orb hero-orb-a pointer-events-none absolute -right-[104px] -top-[104px] h-72 w-72 rounded-full" />
        <div aria-hidden className="hero-orb hero-orb-b pointer-events-none absolute -bottom-[112px] -left-[96px] h-80 w-80 rounded-full" />
        <div aria-hidden className="hl-spot pointer-events-none absolute inset-0" />
        <div aria-hidden className="hl-plate pointer-events-none absolute inset-x-0 bottom-0 h-1/2" />

        <div className="relative flex h-full flex-col items-center justify-center gap-4 p-6 sm:gap-5 sm:p-8">
          {/* The logo in 3D */}
          <div className="hl-stage relative">
            <div className="hl-sway">
              <div ref={objRef} className="hl-obj relative h-32 w-[7.05rem] sm:h-44 sm:w-[9.7rem]" role="img" aria-label="3D Verse">
                {Array.from({ length: DEPTH }, (_, k) => (
                  <svg key={k} aria-hidden viewBox={LOGO_VIEWBOX} className="hl-ext absolute inset-0 h-full w-full" style={{ '--z': k + 1 }}>
                    <path d={LOGO_D} fillRule="evenodd" />
                  </svg>
                ))}
                <svg aria-hidden viewBox={LOGO_VIEWBOX} className="hl-face absolute inset-0 h-full w-full overflow-visible">
                  <defs>
                    <clipPath id="hl-clip"><path d={LOGO_D} fillRule="evenodd" /></clipPath>
                    <linearGradient id="hl-shine-g" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0" stopColor="#fff" stopOpacity="0" />
                      <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
                      <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </linearGradient>
                    <pattern id="hl-layers-p" width="8" height="18" patternUnits="userSpaceOnUse">
                      <rect width="8" height="9" fill="#000" fillOpacity="0.28" />
                    </pattern>
                  </defs>
                  <g className="hl-fill">
                    <path d={LOGO_D} fillRule="evenodd" />
                    <rect className="hl-lines" width="672" height="764" fill="url(#hl-layers-p)" clipPath="url(#hl-clip)" />
                  </g>
                  <g className="hl-wire">
                    {LOGO_PATHS.map((d, k) => (
                      <path key={k} d={d} pathLength="1" style={{ '--i': k }} />
                    ))}
                  </g>
                  <g clipPath="url(#hl-clip)">
                    <rect className="hl-shine" x="-260" y="-40" width="220" height="860" fill="url(#hl-shine-g)" />
                  </g>
                </svg>
                {/* Print head: a glowing line that climbs with the layers */}
                <div aria-hidden className="hl-nozzle pointer-events-none absolute -inset-x-3 bottom-0 h-0">
                  <span className="hl-nozzle-line" />
                  <span className="hl-nozzle-head" />
                </div>
              </div>
            </div>

            {/* Categories pop out on Deliver, like parcels leaving the printer */}
            {showcase.map((c, k) => (
              <Link
                key={k}
                href={c.href}
                data-slug={c.slug}
                tabIndex={phase === 2 ? 0 : -1}
                aria-hidden={phase === 2 ? undefined : true}
                className={`hl-pop hl-pop-${k} group absolute flex flex-col items-center gap-1 rounded-2xl border border-line bg-paper/90 p-1.5 shadow-lg shadow-black/10 backdrop-blur sm:p-2 ${phase === 2 ? 'cat-play' : ''}`}
                title={c.name}
              >
                <CategoryIcon slug={c.slug} size="lg" />
                <span className="hidden max-w-[5rem] truncate text-[11px] font-medium leading-none text-ink sm:block">{c.name}</span>
              </Link>
            ))}
          </div>

          {/* Step word */}
          <div className="flex h-12 items-center overflow-hidden sm:h-14">
            <AnimatePresence mode="wait" initial={false}>
              <m.p
                key={step.word}
                initial={{ y: 26, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -26, opacity: 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="font-display text-4xl font-bold tracking-tight text-clay sm:text-5xl"
              >
                {t(step.word)}
              </m.p>
            </AnimatePresence>
          </div>

          {/* Progress */}
          <div className="flex items-center gap-2">
            {STEPS.map((s, idx) => (
              <span key={s.word} className={`h-1.5 rounded-full transition-all duration-300 ${idx === phase ? 'w-7 bg-clay' : 'w-1.5 bg-line'}`} />
            ))}
          </div>
        </div>

        {/* Layer counter while printing */}
        <p aria-hidden className="hl-counter absolute bottom-3 right-3 sm:bottom-4 sm:right-4 rounded-full border border-line bg-paper/80 px-3 py-1 font-mono text-[11px] text-stone backdrop-blur">
          {t('hero.layer')} <span className="hl-count" />/<span className="hl-total" />
        </p>
      </div>

      {/* Step chip (changes with the step) */}
      <div
        data-testid="hero-chip"
        className="relative mt-3 min-w-[13rem] rounded-2xl sm:absolute sm:-bottom-5 sm:-left-5 sm:mt-0 sm:inline-block border border-line bg-cream/95 px-4 py-3 shadow-lg shadow-black/10 backdrop-blur sm:px-5 sm:py-4"
      >
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={step.chip}
            initial={{ y: 12, opacity: 0, filter: 'blur(4px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: -12, opacity: 0, filter: 'blur(4px)' }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-3"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-clay/15 text-clay">
              <ChipIcon className="h-[18px] w-[18px]" />
            </span>
            <span>
              <span className="block font-display text-base font-semibold leading-tight text-ink sm:text-lg">{t(step.chip)}</span>
              <span className="block text-xs text-stone">{t(step.sub)}</span>
            </span>
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
