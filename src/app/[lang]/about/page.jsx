import Link from '@/components/LocalizedLink'
import Image from 'next/image'
import {
  ArrowRight, PenTool, BadgeCheck, Crosshair, Lightbulb, Heart,
  ShoppingCart, Wallet, HandCoins, Package, MapPinned, Clock, MapPin,
} from 'lucide-react'
import SocialLinks from '@/components/SocialLinks'
import JourneySection from '@/components/journey/JourneySection'
import HeroHeadline from '@/components/hero/HeroHeadline'
import CountUp from '@/components/hero/CountUp'
import CategoryIcon from '@/components/CategoryIcon'
import PrintLayers from '@/components/about/PrintLayers'
import { FadeIn, StaggerItem } from '@/components/Motion'
import { getSettings } from '@/lib/settings'
import { getPublicCategories, nonEmptyCategories } from '@/lib/categories'
import { SITE_URL } from '@/lib/config'
import { localizeHref } from '@/i18n/config'
import { getServerT, getContent } from '@/i18n/server'
import { seo } from '@/i18n/seo'

export async function generateMetadata(props) {
  const params = await props.params;
  const t = getServerT(params.lang)
  return seo('/about', params.lang, t('meta.aboutTitle'), t('meta.aboutDescription'))
}

// Icons and links only; every word comes from the dictionary (content/<lang>/about).
// Each "What we do" card opens the matching shop category (or the whole shop
// while that category has no products) and borrows its coloured, animated icon.
const WHAT_CATEGORIES = ['bones', 'education', 'customizable', 'desktop-accessories']
const STAT_ICONS = [Package, MapPinned, Clock, MapPin]
const ORDER_ICONS = [ShoppingCart, Wallet, HandCoins]
const VALUE_ICONS = [BadgeCheck, Crosshair, Lightbulb, PenTool, Heart]

// The people behind 3D Verse. To add a real photo later: upload it to
// /public/team/ and set `photo` to its path. Names are shown as written.
const TEAM = [
  { name: 'Maksudur Rahman Rahat', roleKey: 'md', initials: 'MR', photo: '/team/rahat.jpg' },
  { name: 'Dr. M R Sifat', roleKey: 'cofounder', initials: 'MS', photo: '/team/sifat.jpg' },
  { name: 'Mahbubur Rahman', roleKey: 'advisor', initials: 'MR', photo: '/team/mahbubur.jpg' },
]

export default async function AboutPage(props) {
  const params = await props.params;
  const { lang } = params
  const t = getServerT(lang)
  const c = getContent(lang, 'about')
  const [settings, cats] = await Promise.all([getSettings(), getPublicCategories()])
  const liveSlugs = new Set(nonEmptyCategories(cats).map((x) => x.slug))

  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        '@id': `${SITE_URL}${localizeHref('/about', lang)}#page`,
        url: `${SITE_URL}${localizeHref('/about', lang)}`,
        name: t('meta.aboutTitle'),
        description: t('meta.aboutDescription'),
        inLanguage: lang,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#business` },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t('nav.home'), item: `${SITE_URL}${localizeHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: t('nav.about'), item: `${SITE_URL}${localizeHref('/about', lang)}` },
          ],
        },
      },
      {
        '@type': ['Organization', 'Store'],
        '@id': `${SITE_URL}/#business`,
        name: '3D Verse BD',
        alternateName: ['3D Verse', '3DVerse', 'থ্রিডি ভার্স'],
        url: SITE_URL,
        logo: `${SITE_URL}/logo.png`,
        description: c.lead,
        email: settings.email,
        telephone: settings.phone,
        address: { '@type': 'PostalAddress', addressLocality: 'Sylhet', addressRegion: 'Sylhet Division', addressCountry: 'BD' },
        areaServed: { '@type': 'Country', name: 'Bangladesh' },
        currenciesAccepted: 'BDT',
        paymentAccepted: 'Cash on delivery, bKash, Bank transfer',
        employee: TEAM.map((m) => ({ '@type': 'Person', name: m.name, jobTitle: getContent('en', 'about').roles[m.roleKey] })),
        sameAs: [settings.social_facebook, settings.social_instagram, settings.social_tiktok, settings.social_youtube, settings.social_telegram].filter(Boolean),
      },
    ],
  }

  return (
    <div className="container py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />

      {/* Intro: headline, one short paragraph and the print-layer motion graphic */}
      <section className="mx-auto grid max-w-5xl items-center gap-10 md:grid-cols-[1.25fr_1fr]" data-testid="about-intro">
        <div>
          <FadeIn onLoad>
            <span className="text-xs font-medium uppercase tracking-wide text-clay">{c.eyebrow}</span>
          </FadeIn>
          <HeroHeadline text={c.title} className="mt-3 font-display text-4xl font-semibold leading-tight text-ink sm:text-5xl" />
          <FadeIn onLoad delay={0.35}>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-stone">{c.lead}</p>
          </FadeIn>
        </div>
        <FadeIn onLoad delay={0.2} className="mx-auto w-full max-w-[19rem] sm:max-w-sm">
          <PrintLayers />
        </FadeIn>
      </section>

      {/* Numbers */}
      <section aria-label={c.statsLabel} className="mx-auto mt-12 max-w-5xl">
        <ul className="grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-paper sm:grid-cols-4" data-testid="about-stats">
          {c.stats.map((st, i) => {
            const Icon = STAT_ICONS[i] || Package
            return (
              <li key={st.label} className="enter flex flex-col gap-1 border-line p-5 [&:nth-child(odd)]:border-r sm:border-r sm:last:border-r-0 [&:nth-child(-n+2)]:border-b sm:[&:nth-child(-n+2)]:border-b-0" style={{ '--enter-delay': `${0.45 + i * 0.08}s` }}>
                <Icon className="h-5 w-5 text-clay" aria-hidden="true" />
                <span className="mt-1 font-display text-2xl font-semibold text-ink sm:text-3xl">
                  {st.value != null ? <CountUp to={st.value} lang={lang} suffix={st.suffix || ''} /> : st.text}
                </span>
                <span className="text-sm text-stone">{st.label}</span>
              </li>
            )
          })}
        </ul>
      </section>

      {/* How ordering works: delivery charge in advance, product price on delivery */}
      <section className="mx-auto mt-16 max-w-5xl" data-testid="about-order">
        <h2 className="font-display text-2xl font-semibold text-ink">{c.orderTitle}</h2>
        <div className="relative mt-8">
          <div className="order-track absolute left-[16.67%] right-[16.67%] top-8 hidden h-0.5 md:block" aria-hidden="true">
            <span className="order-dot" />
          </div>
          <ol className="relative grid gap-4 md:grid-cols-3">
            {c.order.map((step, i) => {
              const Icon = ORDER_ICONS[i] || ShoppingCart
              return (
                <StaggerItem key={step.title} index={i} as="li">
                  <div className="flex h-full gap-4 rounded-2xl border border-line bg-paper p-5 md:flex-col md:items-center md:border-0 md:bg-transparent md:px-4 md:py-2 md:text-center">
                    <span className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full border border-clay/30 bg-cream text-clay shadow-sm">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                      <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-clay text-[11px] font-semibold text-white">{lang === 'bn' ? new Intl.NumberFormat('bn-BD').format(i + 1) : i + 1}</span>
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-ink">{step.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-stone">{step.body}</p>
                    </div>
                  </div>
                </StaggerItem>
              )
            })}
          </ol>
        </div>
        <p className="mt-4 text-sm text-stone md:mt-6 md:text-center">{c.orderNote}</p>
      </section>

      {/* What we do: each card opens its shop category */}
      <section className="mx-auto mt-16 max-w-5xl">
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl font-semibold text-ink">{c.whatTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone">{c.whatText}</p>
        </div>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2" data-testid="about-what">
          {c.what.map(({ title, body }, i) => {
            const slug = WHAT_CATEGORIES[i] || 'all'
            return (
              <StaggerItem key={title} index={i} as="li">
                <Link
                  href={liveSlugs.has(slug) ? `/category/${slug}` : '/shop'}
                  className="group flex h-full gap-4 rounded-2xl border border-line bg-paper p-6 transition duration-200 hover:-translate-y-0.5 hover:border-clay/40 hover:shadow-md hover:shadow-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay/50"
                >
                  <CategoryIcon slug={slug} size="lg" />
                  <div className="flex flex-col">
                    <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-stone">{body}</p>
                    <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-clay">
                      {c.whatCta} <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </StaggerItem>
            )
          })}
        </ul>
      </section>

      {/* People behind 3D Verse */}
      <section className="mx-auto mt-16 max-w-5xl">
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl font-semibold text-ink">{c.teamTitle}</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone">{c.teamText}</p>
        </div>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TEAM.map((m) => (
            <div key={m.name} className="overflow-hidden rounded-2xl border border-line bg-paper text-center transition duration-200 hover:-translate-y-0.5 hover:border-clay/40 hover:shadow-md hover:shadow-black/5">
              <div className="relative aspect-square w-full bg-cream">
                {m.photo ? (
                  <Image src={m.photo} alt={m.name} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover" />
                ) : (
                  <div className="grid h-full w-full place-items-center">
                    <span className="grid h-20 w-20 place-items-center rounded-full border border-clay/30 bg-clay/10 font-display text-2xl font-semibold text-clay">
                      {m.initials}
                    </span>
                  </div>
                )}
              </div>
              <div className="p-5">
                <h3 className="font-display text-lg font-semibold text-ink" lang="en">{m.name}</h3>
                <p className="mt-1 text-sm text-clay">{c.roles[m.roleKey]}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Our process: scroll-driven 3D journey (text stays readable without it) */}
      <JourneySection content={c} lang={lang} className="mt-16" />

      {/* Brand values */}
      <section className="mx-auto mt-16 max-w-5xl rounded-3xl border border-line bg-paper p-8 sm:p-10">
        <h2 className="font-display text-2xl font-semibold text-ink">{c.valuesTitle}</h2>
        <div className="mt-6 flex flex-wrap gap-3">
          {c.values.map((label, i) => {
            const Icon = VALUE_ICONS[i] || Heart
            return (
              <span key={label} className="inline-flex items-center gap-2 rounded-full border border-line bg-cream px-4 py-2 text-sm font-medium text-ink">
                <Icon className="h-4 w-4 text-clay" /> {label}
              </span>
            )
          })}
        </div>
      </section>

      {/* Serving all of Bangladesh + CTA (Sylhet is named in the intro, numbers and JSON-LD) */}
      <section className="mx-auto mt-16 max-w-3xl">
        <div className="rounded-3xl border border-line bg-ink p-8 text-paper sm:p-10">
          <h2 className="font-display text-2xl font-semibold">{c.officeTitle}</h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-paper/80">{c.officeText}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/shop" className="btn-primary">{t('cart.browse')} <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/contact" className="inline-flex items-center justify-center gap-2.5 rounded-full border border-paper/30 px-6 py-3 text-sm font-medium text-paper transition duration-200 hover:-translate-y-0.5 hover:bg-paper/10 active:scale-[0.97]">{c.contactUs}</Link>
          </div>
        </div>

        <div className="mt-10">
          <p className="text-sm font-medium text-ink">{c.followTitle}</p>
          <p className="mt-1 text-sm text-stone">{c.followText}</p>
          <SocialLinks variant="solid" className="mt-4" />
        </div>
      </section>
    </div>
  )
}
