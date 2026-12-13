'use client'
import { useEffect, useRef, useState } from 'react'

// Counts up to `to` once it scrolls into view. The server HTML already shows
// the final number, so no-JS and reduce-motion visitors see it straight away.
export default function CountUp({ to, lang = 'en', suffix = '', duration = 1600 }) {
  const fmt = (n) => new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US').format(n)
  const [n, setN] = useState(to)
  const ref = useRef(null)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / duration)
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))))
        if (p < 1) raf = requestAnimationFrame(tick)
      }
      setN(0)
      raf = requestAnimationFrame(tick)
    })
    io.observe(el)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [to, duration])
  return <span ref={ref} className="tabular-nums">{fmt(n)}{suffix}</span>
}
