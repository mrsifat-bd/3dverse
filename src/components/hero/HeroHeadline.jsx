// Hero headline split into words that rise in one after another (pure CSS,
// painted with the first frame). The word "Bangladesh" gets a hand-drawn
// clay underline (pass `mark` to underline a different word).
const MARK = /bangladesh|বাংলাদেশ/i

export default function HeroHeadline({ text, className = '', mark = MARK }) {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  return (
    <h1 className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden>
          <span className={`hero-word${mark.test(w) ? ' hero-mark' : ''}`} style={{ '--i': i }}>
            {w}
            {mark.test(w) && (
              <svg className="hero-underline" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden>
                <path d="M3 8.5C48 3.5 118 2.5 197 6.5" pathLength="1" />
              </svg>
            )}
          </span>
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </h1>
  )
}
