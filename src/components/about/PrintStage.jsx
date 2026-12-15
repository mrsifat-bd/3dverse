'use client'

import { useEffect, useRef, useState } from 'react'

// Pauses the About print animation while it is off screen, so it costs
// nothing when nobody can see it. Without JavaScript it simply runs.
export default function PrintStage({ className = '', children }) {
  const ref = useRef(null)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setPaused(!e.isIntersecting), { rootMargin: '80px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={className} data-paused={paused ? '' : undefined}>
      {children}
    </div>
  )
}
