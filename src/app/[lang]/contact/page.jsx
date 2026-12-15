import Link from '@/components/LocalizedLink'
import {
  ArrowRight, Mail, MapPin, Phone, Wand2, Bone, Boxes, Lightbulb, Truck, Banknote,
  MessageSquareText, BadgeCheck, PackageCheck, CheckCircle2, ExternalLink,
} from 'lucide-react'
import SocialLinks from '@/components/SocialLinks'
import ProductFaq from '@/components/ProductFaq'
import ContactInquiryForm from '@/components/ContactInquiryForm'
import CategoryIcon from '@/components/CategoryIcon'
import HeroHeadline from '@/components/hero/HeroHeadline'
import ChatToPrint from '@/components/contact/ChatToPrint'
import DeliveryMap from '@/components/contact/DeliveryMap'
import PlayOnView from '@/components/contact/PlayOnView'
import CopyButton from '@/components/contact/CopyButton'
import { FadeIn, StaggerItem } from '@/components/Motion'
import { IconWhatsapp } from '@/components/icons'
import { getSettings } from '@/lib/settings'
import { SITE_URL } from '@/lib/config'
import { localizeHref } from '@/i18n/config'
import { getServerT, getContent } from '@/i18n/server'
import { seo } from '@/i18n/seo'

export async function generateMetadata(props) {
  const params = await props.params;
  const t = getServerT(params.lang)
  return seo('/contact', params.lang, t('meta.contactTitle'), t('meta.contactDescription'))
}

// Icons, colours and motions only; every word comes from content/<lang>/contact.
// The colours and motions are the same set as the shop's category icons.
const SERVICE_ICONS = [
  { icon: Wand2, tone: 'violet', motion: 'sparkle' },
  { icon: Bone, tone: 'amber', motion: 'wiggle' },
  { icon: Boxes, tone: 'indigo', motion: 'tiles' },
  { icon: Lightbulb, tone: 'gold', motion: 'glow' },
]
const STEP_ICONS = [
  { icon: MessageSquareText, tone: 'sky', motion: 'bob' },
  { icon: BadgeCheck, tone: 'gold', motion: 'beat' },
  { icon: PackageCheck, tone: 'emerald', motion: 'hop' },
]
const CHIP_ICONS = [Truck, Banknote, IconWhatsapp]
// Same spot as the old map marker: the Sylhet studio.
const MAPS_URL = 'https://www.google.com/maps/search/?api=1&query=24.8949%2C91.8687'

export default async function ContactPage(props) {
  const params = await props.params;
  const { lang } = params
  const t = getServerT(lang)
  const c = getContent(lang, 'contact')
  const s = await getSettings()
  const wa = (text) => `https://wa.me/${s.whatsapp_number}?text=${encodeURIComponent(text)}`
  const mailto = `mailto:${s.email}`
  const tel = `tel:${String(s.phone || '').replace(/[^+\d]/g, '')}`

  const direct = [
    { key: 'wa', icon: IconWhatsapp, tone: 'emerald', motion: 'bob', label: 'WhatsApp', value: s.phone, desc: c.directWhatsapp, cta: c.directWhatsappCta, href: wa(c.waHello), copy: s.phone },
    { key: 'call', icon: Phone, tone: 'blue', motion: 'buzz', label: c.call, value: s.phone, desc: c.directCall, cta: c.directCallCta, href: tel, copy: s.phone },
    { key: 'mail', icon: Mail, tone: 'sky', motion: 'swing', label: c.email, value: s.email, desc: c.directEmail, cta: c.directEmailCta, href: mailto, copy: s.email },
    { key: 'office', icon: MapPin, tone: 'rose', motion: 'hop', label: c.office, value: s.location, desc: c.directOffice, cta: c.directOfficeCta, href: '#location' },
  ]

  const pageUrl = `${SITE_URL}${localizeHref('/contact', lang)}`
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ContactPage',
        '@id': `${pageUrl}#page`,
        url: pageUrl,
        name: t('meta.contactTitle'),
        description: t('meta.contactDescription'),
        inLanguage: lang,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#business` },
        breadcrumb: {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: t('nav.home'), item: `${SITE_URL}${localizeHref('/', lang)}` },
            { '@type': 'ListItem', position: 2, name: t('nav.contact'), item: pageUrl },
          ],
        },
      },
      {
        '@type': ['Organization', 'Store'],
        '@id': `${SITE_URL}/#business`,
        name: '3D Verse BD',
        url: SITE_URL,
        logo: `${SITE_URL}/logo.png`,
        email: s.email,
        telephone: s.phone,
        address: { '@type': 'PostalAddress', addressLocality: 'Sylhet', addressRegion: 'Sylhet Division', addressCountry: 'BD' },
        areaServed: { '@type': 'Country', name: 'Bangladesh' },
        contactPoint: [{
          '@type': 'ContactPoint',
          contactType: 'customer service',
          telephone: s.phone,
          email: s.email,
          areaServed: 'BD',
          availableLanguage: ['Bengali', 'English'],
        }],
        sameAs: [s.social_facebook, s.social_instagram, s.social_tiktok, s.social_youtube, s.social_telegram].filter(Boolean),
      },
      {
        '@type': 'FAQPage',
        '@id': `${pageUrl}#faq`,
        mainEntity: c.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      },
    ],
  }

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />

      {/* 01 HERO: headline, short lead, buttons, trust chips + the chat-to-print story */}
      <section className="border-b border-line" data-testid="contact-hero">
        <div className="container grid items-center gap-12 py-14 md:grid-cols-[1.1fr_0.9fr] md:py-20">
          <div>
            <FadeIn onLoad>
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-clay">{c.eyebrow}</span>
            </FadeIn>
            <HeroHeadline text={c.title} mark={/^(real\.?|বাস্তবে)$/i} className="mt-4 font-display text-4xl font-semibold leading-[1.08] text-ink sm:text-5xl" />
            <FadeIn onLoad delay={0.35}>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-stone">{c.lead}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={wa(c.waIdea)} target="_blank" rel="noopener noreferrer" className="btn-primary">
                  <IconWhatsapp className="h-4 w-4" /> {c.startWhatsapp}
                </a>
                <a href={mailto} className="btn-ghost"><Mail className="h-4 w-4" /> {c.sendEmail}</a>
              </div>
              <ul className="mt-7 flex flex-wrap gap-2" data-testid="contact-chips">
                {c.chips.map((chip, i) => {
                  const Icon = CHIP_ICONS[i] || CheckCircle2
                  return (
                    <li key={chip} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink">
                      <Icon className="h-3.5 w-3.5 text-clay" aria-hidden="true" /> {chip}
                    </li>
                  )
                })}
              </ul>
            </FadeIn>
          </div>
          <FadeIn onLoad delay={0.2} className="mx-auto w-full max-w-[22rem] sm:max-w-sm">
            <ChatToPrint story={c.story} />
          </FadeIn>
        </div>
      </section>

      {/* 02 WHAT CAN WE HELP WITH: each card opens WhatsApp with the topic filled in */}
      <section className="container py-16">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-semibold text-ink">{c.helpTitle}</h2>
          <p className="mt-3 text-base text-stone">{c.helpText}</p>
        </div>
        <PlayOnView as="ul" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="contact-services">
          {c.services.map(({ title, desc, cta, wa: msg }, i) => (
            <StaggerItem key={title} index={i} as="li">
              <a
                href={wa(msg)}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex h-full flex-col rounded-2xl border border-line bg-paper p-6 transition duration-200 hover:-translate-y-1 hover:border-clay/40 hover:shadow-lg hover:shadow-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay/50"
              >
                <CategoryIcon size="lg" {...SERVICE_ICONS[i]} style={{ '--cat-delay': `${i * 0.15}s` }} />
                <h3 className="mt-4 font-display text-lg font-semibold text-ink">{title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-stone">{desc}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-clay">
                  {cta} <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
                </span>
              </a>
            </StaggerItem>
          ))}
        </PlayOnView>
      </section>

      {/* 03 DIRECT CONTACT: WhatsApp, call, email, office (+ copy) and social */}
      <section className="border-y border-line bg-cream/40">
        <div className="container py-16">
          <h2 className="font-display text-3xl font-semibold text-ink">{c.directTitle}</h2>
          <PlayOnView as="ul" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="contact-direct">
            {direct.map(({ key, icon, tone, motion, label, value, desc, cta, href, copy }, i) => {
              const external = href.startsWith('http')
              return (
                <StaggerItem key={key} index={i} as="li">
                  <div className="group flex h-full flex-col rounded-2xl border border-line bg-paper p-6 transition duration-200 hover:border-clay/40 hover:shadow-md hover:shadow-black/5">
                    <div className="flex items-center gap-3">
                      <CategoryIcon size="lg" icon={icon} tone={tone} motion={motion} style={{ '--cat-delay': `${i * 0.15}s` }} />
                      <span className="text-xs font-semibold uppercase tracking-wider text-stone">{label}</span>
                    </div>
                    <p className="mt-4 break-words text-lg font-semibold text-ink">{value}</p>
                    <p className="mt-1 flex-1 text-sm leading-relaxed text-stone">{desc}</p>
                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      <a
                        href={href}
                        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        className="inline-flex items-center gap-1.5 rounded-full bg-clay/10 px-3.5 py-1.5 text-sm font-medium text-clay transition-colors hover:bg-clay hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay/50"
                      >
                        {cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </a>
                      {copy && <CopyButton value={copy} label={c.copy} copiedLabel={c.copied} />}
                    </div>
                  </div>
                </StaggerItem>
              )
            })}
          </PlayOnView>
          <div className="mt-4 flex flex-col items-start gap-3 rounded-2xl border border-line bg-paper p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-stone">{c.followTitle}</p>
              <p className="mt-1 text-sm text-stone">{c.followText}</p>
            </div>
            <SocialLinks variant="solid" />
          </div>
        </div>
      </section>

      {/* 04 CUSTOM INQUIRY (opens WhatsApp, with a live preview of the message) */}
      <section className="container py-16">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] [&>*]:min-w-0">
          <div>
            <h2 className="font-display text-3xl font-semibold text-ink">{c.formTitle}</h2>
            <p className="mt-3 text-base leading-relaxed text-stone">{c.formText}</p>
            <ul className="mt-6 space-y-3 text-sm text-stone">
              {c.formPoints.map((p) => (
                <li key={p} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-clay" aria-hidden="true" /> {p}</li>
              ))}
            </ul>
          </div>
          <ContactInquiryForm whatsappNumber={s.whatsapp_number} />
        </div>
      </section>

      {/* 05 HOW A CUSTOM ORDER WORKS: three steps, a parcel dot travels along them */}
      <section className="border-y border-line bg-cream/40" data-testid="contact-steps">
        <div className="container py-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-display text-3xl font-semibold text-ink">{c.processTitle}</h2>
            <Link href="/about#journey-title" className="inline-flex items-center gap-1.5 text-sm font-medium text-clay hover:underline">
              {c.processLink} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="relative mt-10">
            <div className="order-track absolute left-[16.67%] right-[16.67%] top-8 hidden h-0.5 md:block" aria-hidden="true">
              <span className="order-dot" />
            </div>
            <PlayOnView as="ol" className="relative grid gap-4 md:grid-cols-3">
              {c.process.map((p, i) => (
                <StaggerItem key={p.title} index={i} as="li">
                  <div className="group flex h-full gap-4 rounded-2xl border border-line bg-paper p-5 md:flex-col md:items-center md:border-0 md:bg-transparent md:px-4 md:py-2 md:text-center">
                    <span className="relative z-10 shrink-0 self-start rounded-2xl bg-cream p-1.5 shadow-sm md:self-auto md:bg-paper">
                      <CategoryIcon size="lg" {...STEP_ICONS[i]} style={{ '--cat-delay': `${i * 0.25}s` }} />
                      <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-clay text-[11px] font-semibold text-white">{lang === 'bn' ? new Intl.NumberFormat('bn-BD').format(i + 1) : i + 1}</span>
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-ink">{p.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-stone">{p.body}</p>
                    </div>
                  </div>
                </StaggerItem>
              ))}
            </PlayOnView>
          </div>
        </div>
      </section>

      {/* 06 STUDIO + MAP (Sylhet is named here and in the JSON-LD) */}
      <section id="location" className="container scroll-mt-24 py-16">
        <div className="grid items-center gap-10 md:grid-cols-[0.95fr_1.05fr]">
          <div>
            <h2 className="font-display text-3xl font-semibold text-ink">{c.officeTitle}</h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-stone">{c.officeText}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2 text-sm font-medium text-ink">
                <MapPin className="h-4 w-4 text-clay" aria-hidden="true" /> {s.location}
              </span>
              <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost" data-testid="contact-maps-link">
                {c.mapCta} <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-line bg-paper p-6 sm:p-8">
            <DeliveryMap cities={c.cities} title={c.mapTitle} />
          </div>
        </div>
      </section>

      {/* 07 FAQ */}
      <section className="container pb-4">
        <ProductFaq faqs={c.faqs} />
      </section>

      {/* FINAL CTA: dark card with print layers drifting up behind it */}
      <section className="container py-16">
        <div className="cta-layers relative overflow-hidden rounded-3xl border border-line bg-ink px-6 py-14 text-center text-paper sm:px-12">
          <span className="cta-lines" aria-hidden="true" />
          <h2 className="relative mx-auto max-w-2xl font-display text-3xl font-semibold sm:text-4xl">{c.ctaTitle}</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-sm leading-relaxed text-paper/75">{c.ctaText}</p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <a href={wa(c.waMake)} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-clay px-6 py-3 text-sm font-medium text-paper transition duration-200 hover:-translate-y-0.5 hover:bg-clay-dark">
              <IconWhatsapp className="h-5 w-5" /> {c.ctaWhatsapp}
            </a>
            <Link href="/shop" className="inline-flex items-center justify-center gap-2 rounded-full border border-paper/25 px-6 py-3 text-sm font-medium text-paper transition-colors hover:bg-paper/10">
              {t('cart.browse')} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
