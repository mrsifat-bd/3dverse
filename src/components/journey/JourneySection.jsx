import Link from '@/components/LocalizedLink'
import { ArrowRight } from 'lucide-react'
import ProcessJourney from './ProcessJourney'

// "From idea to reality / How we work": the scroll-driven 3D journey with its
// heading. Used on About and on Home (Home adds a link to the About page).
// The 3D only loads when the visitor scrolls near it; the text is server-rendered.
export default function JourneySection({ content, lang, className = '', more }) {
  const j = content.journey
  return (
    <section className={`mx-auto max-w-6xl ${className}`} aria-labelledby="journey-title" data-testid="journey-section">
      <div className="mx-auto flex max-w-3xl flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <span className="text-xs uppercase tracking-wide text-clay">{j.eyebrow}</span>
          <h2 id="journey-title" className="mt-2 font-display text-2xl font-semibold text-ink">{j.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone">{j.intro}</p>
        </div>
        {more && (
          <Link href={more.href} className="inline-flex items-center gap-1 text-sm font-medium text-clay hover:underline">
            {more.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>
      <ProcessJourney steps={content.process} text={j} lang={lang} />
      <p className="mt-3 text-center text-[11px] text-stone">{j.credit}</p>
    </section>
  )
}
