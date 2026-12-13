'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { m, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { ArrowRight, ClipboardCheck, PenTool, Printer, Sparkles, ShieldCheck, Truck, Loader2, MousePointer2 } from 'lucide-react'
import Link from '@/components/LocalizedLink'
import { cn } from '@/lib/utils'
import { STEPS, stepOf, detectQuality, webglAvailable } from './timeline'

// "How we work" as a scroll-driven 3D journey (About page).
//
// Layout: a sticky 3D stage next to (desktop) or above (phone) the six step
// texts. The page scrolls normally; the stage only follows the scroll position:
//   progress = how far the section has scrolled while the stage is pinned
//   (0 when the section reaches the top, 1 when its end reaches the bottom),
//   step i owns progress i/6 .. (i+1)/6; with half a screen of space above and
//   below the texts, step i's text is centred on screen half-way through its
//   scene. Scrolling up plays everything backwards.
// All words are real HTML (server-rendered, translated); the 3D is decoration
// (aria-hidden). Without WebGL, with reduced motion or before the 3D loads, the
// same journey is shown with illustrations.
const ICONS = [ClipboardCheck, PenTool, Printer, Sparkles, ShieldCheck, Truck]
const JourneyCanvas = dynamic(() => import('./JourneyCanvas'), { ssr: false })

const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
// Step numbers in the page's own digits (০১ … ০৬ on the Bangla site).
const BN = '০১২৩৪৫৬৭৮৯'
const num = (n, lang, pad = true) => {
  const s = pad ? String(n).padStart(2, '0') : String(n)
  return lang === 'bn' ? s.replace(/\d/g, (d) => BN[d]) : s
}

export default function ProcessJourney({ steps, text, lang }) {
  const reduced = useReducedMotion()
  const [mode, setMode] = useState('pending') // pending | 3d | static
  const [quality, setQuality] = useState('high')
  const [mobile, setMobile] = useState(false)
  // The server can't know the visitor's motion setting: the first render
  // always matches the server HTML, the reduced version follows right after.
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
    const mq = window.matchMedia('(max-width: 767px)')
    const upd = () => setMobile(mq.matches)
    upd(); mq.addEventListener('change', upd)
    setQuality(detectQuality())
    setMode(webglAvailable() ? '3d' : 'static')
    return () => mq.removeEventListener('change', upd)
  }, [])

  if (mounted && reduced) return <StaticJourney steps={steps} text={text} note={text.reducedNote} lang={lang} />
  return <ScrollJourney steps={steps} text={text} lang={lang} mode={mode} setMode={setMode} quality={quality} mobile={mobile} />
}

function ScrollJourney({ steps, text, lang, mode, setMode, quality, mobile }) {
  const section = useRef(null)
  const blocks = useRef([])
  const { scrollYProgress } = useScroll({ target: section, offset: ['start start', 'end end'] })
  // The 3D follows a softly damped copy of the scroll position, so wheel
  // steps and flicks become one smooth movement (the text stays exact).
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 140, damping: 32, mass: 0.6, restDelta: 0.0002 })
  const [active, setActive] = useState(0)
  useMotionValueEvent(scrollYProgress, 'change', (g) => {
    const i = stepOf(g).index
    setActive((a) => (a === i ? a : i)) // re-renders only when the step changes
  })

  // Mount the 3D only when the section is close to the screen.
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = section.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect() } }, { rootMargin: '900px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  const onError = useCallback(() => setMode('static'), [setMode])

  const bar = useTransform(scrollYProgress, [0, 1], [0, 1])
  const hint = useTransform(scrollYProgress, [0, 0.04], [1, 0])
  const goTo = (i) => blocks.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' })

  const show3d = mode === '3d' && near

  return (
    <div ref={section} className="journey relative mt-8 grid rounded-3xl bg-[#14120f] text-[#f3ede4] md:grid-cols-[1.2fr_1fr]" data-testid="journey">
      {/* Stage */}
      <div className="sticky top-16 z-10 h-[44svh] overflow-hidden rounded-t-3xl bg-[#14120f] md:top-20 md:h-[calc(100svh-6rem)] md:rounded-l-3xl md:rounded-tr-none">
        <div className="absolute inset-0" data-testid="journey-stage" data-mode={show3d ? (ready ? '3d' : 'loading') : mode === 'static' ? 'static' : 'poster'}>
          {show3d && (
            <JourneyCanvas progress={smoothProgress} labels={text.phases} lang={lang} active={active} quality={quality} mobile={mobile} onReady={onReady} onError={onError} />
          )}
          {(!show3d || !ready) && <StepIllustration index={active} lang={lang} />}
          {show3d && !ready && (
            <p className="absolute inset-x-0 bottom-14 flex items-center justify-center gap-2 text-xs text-[#c9bfb2]" role="status">
              <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> {text.loading}
            </p>
          )}
        </div>
        {/* Step counter + progress (the full text is in the list) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-4 md:p-6">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#e9a27b]" aria-hidden="true">
            {fill(text.stepLabel, { n: num(active + 1, lang), total: num(STEPS, lang) })}
          </p>
          <p className="text-xs text-[#c9bfb2] md:hidden" aria-hidden="true">{steps[active]?.title}</p>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-4 md:p-6">
          <nav aria-label={text.progressLabel}>
            <ol className="flex gap-1.5">
              {steps.map((s, i) => (
                <li key={s.title} className="flex-1">
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={fill(text.goToStep, { n: num(i + 1, lang, false), title: s.title })}
                    aria-current={i === active ? 'step' : undefined}
                    className="group block w-full py-2 focus-visible:outline-none"
                  >
                    <span className={cn('block h-1 rounded-full transition-colors duration-300 group-focus-visible:ring-2 group-focus-visible:ring-[#e9a27b] group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#14120f]', i < active ? 'bg-[#c96a40]' : i === active ? 'bg-[#e9a27b]' : 'bg-white/15')} />
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <m.div className="mt-1 h-px origin-left bg-[#e9a27b]/60" style={{ scaleX: bar }} aria-hidden="true" />
          <m.p className="mt-2 hidden items-center gap-1.5 text-[11px] text-[#a99f92] md:flex" style={{ opacity: hint }} aria-hidden="true">
            <MousePointer2 className="h-3 w-3" /> {text.scrollHint}
          </m.p>
        </div>
        {mode === 'static' && (
          <p className="absolute inset-x-4 bottom-16 text-center text-[11px] leading-snug text-[#a99f92] md:inset-x-10">{text.fallback}</p>
        )}
      </div>

      {/* Steps (the readable journey) */}
      <ol className="relative px-5 pb-[30svh] md:px-10 md:py-[50svh]">
        {steps.map((s, i) => (
          <li
            key={s.title}
            ref={(el) => { blocks.current[i] = el }}
            className="flex min-h-[72svh] items-center py-10 md:min-h-[100svh] md:py-0"
            data-testid="journey-step"
          >
            <StepText i={i} step={s} text={text} lang={lang} progress={scrollYProgress} active={i === active} last={i === STEPS - 1} />
          </li>
        ))}
      </ol>
    </div>
  )
}

function StepText({ i, step, text, lang, progress, active, last }) {
  const n = num(i + 1, lang)
  const phases = text.phases?.[i] || []
  return (
    <article className="max-w-md">
      <div className={cn('transition-opacity duration-500 motion-reduce:transition-none', active ? 'opacity-100' : 'opacity-70')}>
      <p className="font-display text-5xl font-semibold text-[#d9764b]" aria-hidden="true">{n}</p>
      <h3 className="mt-2 font-display text-2xl font-semibold text-[#f6f0e7] sm:text-3xl">
        <span className="sr-only">{fill(text.stepLabel, { n: num(i + 1, lang, false), total: num(STEPS, lang, false) })}: </span>{step.title}
      </h3>
      <p className="mt-3 text-base leading-relaxed text-[#ddd3c6]">{step.body}</p>
      {text.details?.[i] && <p className="mt-3 text-sm leading-relaxed text-[#b3a99c]">{text.details[i]}</p>}
      {phases.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2" aria-label={step.title}>
          {phases.map((ph, k) => <Phase key={ph} label={ph} i={i} k={k} count={phases.length} progress={progress} />)}
        </ul>
      )}
      </div>
      {last && (
        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-5" data-testid="journey-cta">
          <p className="font-display text-xl font-semibold text-[#f6f0e7]">{text.delivered}</p>
          <p className="mt-1 text-sm text-[#c9bfb2]">{text.ctaTitle}</p>
          <Link href="/shop" className="btn-primary mt-4">{text.ctaButton} <ArrowRight className="h-4 w-4" /></Link>
        </div>
      )}
    </article>
  )
}

// A phase chip lights up while its part of the scene plays (scroll-linked).
function Phase({ label, i, k, count, progress }) {
  const a = (i + k / count) / STEPS
  const b = (i + (k + 1) / count) / STEPS
  const pad = 0.004
  // Offsets stay inside 0..1 and increase (motion may hand these to the browser's animation engine).
  const o = [Math.max(0, a - pad), Math.min(1, a + pad), Math.max(0, b - pad), Math.min(1, b + pad)]
  for (let x = 1; x < o.length; x++) o[x] = Math.max(o[x], o[x - 1] + 1e-4)
  const opacity = useTransform(progress, o.map((x) => Math.min(1, x)), [0.8, 1, 1, k === count - 1 ? 1 : 0.85])
  const border = useTransform(progress, [o[0], o[1]], ['rgba(255,255,255,0.14)', 'rgba(233,162,123,0.85)'])
  return (
    <m.li style={{ opacity, borderColor: border }} className="rounded-full border px-3 py-1 text-xs text-[#f3ede4]">
      {label}
    </m.li>
  )
}

// Shown before the 3D loads, without WebGL, and in the reduced-motion version.
function StepIllustration({ index, lang }) {
  const Icon = ICONS[index] || Truck
  return (
    <div className="absolute inset-0 grid place-items-center" aria-hidden="true">
      <div className="relative grid h-36 w-36 place-items-center rounded-full border border-[#c96a40]/30 bg-[radial-gradient(circle,rgba(201,106,64,0.22),rgba(20,18,15,0)_70%)] md:h-48 md:w-48">
        <Icon className="h-14 w-14 text-[#e9a27b] md:h-20 md:w-20" strokeWidth={1.4} />
        <span className="absolute -bottom-3 rounded-full bg-[#14120f] px-3 font-display text-sm text-[#e9a27b]">{num(index + 1, lang)}</span>
      </div>
    </div>
  )
}

// Reduced-motion version: the complete six-step journey, no movement.
function StaticJourney({ steps, text, note, lang }) {
  return (
    <div className="journey mt-8 rounded-3xl bg-[#14120f] p-6 text-[#f3ede4] sm:p-10" data-testid="journey" data-mode="reduced">
      <p className="text-xs text-[#a99f92]">{note}</p>
      <ol className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((s, i) => {
          const Icon = ICONS[i] || Truck
          return (
            <li key={s.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="journey-step">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#c96a40]/15 text-[#e9a27b]" aria-hidden="true"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-display text-lg font-semibold text-[#f6f0e7]">
                <span className="sr-only">{fill(text.stepLabel, { n: num(i + 1, lang, false), total: num(STEPS, lang, false) })}: </span>{s.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#ddd3c6]">{s.body}</p>
              {text.details?.[i] && <p className="mt-2 text-xs leading-relaxed text-[#b3a99c]">{text.details[i]}</p>}
            </li>
          )
        })}
      </ol>
      <div className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5" data-testid="journey-cta">
        <div>
          <p className="font-display text-xl font-semibold text-[#f6f0e7]">{text.delivered}</p>
          <p className="text-sm text-[#c9bfb2]">{text.ctaTitle}</p>
        </div>
        <Link href="/shop" className="btn-primary">{text.ctaButton} <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </div>
  )
}
