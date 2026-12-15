'use client'

import { useEffect, useRef } from 'react'

// Plays the coloured icon motions inside once, when the block first scrolls
// into view (each icon waits for its own --cat-delay), then hands them back
// to hover. Costs nothing until then; without JavaScript the icons simply wait
// for hover.
export default function PlayOnView({ as: Tag = 'div', className = '', children, ...rest }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    let timer
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      el.classList.add('cat-play')
      timer = setTimeout(() => el.classList.remove('cat-play'), 2600)
    }, { threshold: 0.35 })
    io.observe(el)
    return () => { io.disconnect(); clearTimeout(timer) }
  }, [])
  return <Tag ref={ref} className={className} {...rest}>{children}</Tag>
}
