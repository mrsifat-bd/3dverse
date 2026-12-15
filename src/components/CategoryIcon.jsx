import { categoryStyle } from '@/lib/categoryIcons'

// Coloured, animated category icon tile. The motion runs while the nearest
// `.group` ancestor (the card or box) is hovered or keyboard-focused, and once
// when the box becomes selected (so taps on phones get it too). See the
// "Category icons" block in globals.css; reduced motion keeps only the colour.
// Pages can also pass their own icon, tone and motion (e.g. the Contact cards).
const SIZES = {
  sm: { tile: 'h-8 w-8 rounded-lg', icon: 'h-4 w-4' },
  lg: { tile: 'h-11 w-11 rounded-xl', icon: 'h-5 w-5' },
}

export default function CategoryIcon({ slug, size = 'sm', className = '', icon, tone: toneProp, motion: motionProp, style }) {
  const base = categoryStyle(slug)
  const Icon = icon || base.Icon
  const tone = toneProp || base.tone
  const motion = motionProp || base.motion
  const s = SIZES[size] || SIZES.sm
  return (
    <span className={`cat-tile cat-tone-${tone} grid shrink-0 place-items-center ${s.tile} ${className}`} data-tone={tone} data-motion={motion} style={style}>
      <Icon className={`cat-icon cat-anim-${motion} ${s.icon}`} aria-hidden="true" />
    </span>
  )
}
