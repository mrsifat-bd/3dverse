'use client'
import Link from '@/components/LocalizedLink'
import { Package, Truck, Heart, BadgeCheck, CalendarDays } from 'lucide-react'
import CountUp from '@/components/hero/CountUp'
import { formatDate } from '@/lib/format'
import PrintRing from './PrintRing'

// Top of the profile page: photo in its print ring, name, a few facts and
// three numbers that count up.
export default function MakerCard({ t, lang, user, name, initials, avatar, ringState, uploading, onPhoto, stats }) {
  const tiles = [
    { id: 'orders', href: '/account/orders', Icon: Package, label: t('account.statOrders'), value: stats?.orders },
    { id: 'active', href: '/account/orders', Icon: Truck, label: t('account.statActive'), value: stats?.active },
    { id: 'saved', href: '/account/wishlist', Icon: Heart, label: t('account.statSaved'), value: stats?.saved },
  ]
  const google = user?.app_metadata?.provider === 'google'

  return (
    <section className="mk-card rounded-2xl border border-line bg-paper p-5 sm:p-6" data-testid="maker-card" aria-labelledby="mk-name">
      <span className="mk-scan" aria-hidden="true" />
      <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
        <PrintRing
          src={avatar}
          initials={initials}
          alt={t('reviews.yourPhoto')}
          state={ringState}
          busy={uploading}
          onFile={onPhoto}
          label={avatar ? t('account.changePhoto') : t('account.uploadPhoto')}
          dropLabel={t('account.dropPhoto')}
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-clay">{t('account.makerEyebrow')}</p>
          <h2 id="mk-name" className="mt-1 break-words font-display text-2xl font-semibold text-ink sm:text-3xl">{name}</h2>
          <p className="mt-1 break-all text-sm text-stone">{user?.email}</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2 text-xs sm:justify-start">
            {user?.created_at && (
              <li className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-stone">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {t('account.memberSince', { date: formatDate(user.created_at, lang) })}
              </li>
            )}
            {user?.email_confirmed_at && (
              <li className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-stone">
                <BadgeCheck className="h-3.5 w-3.5 text-[#5B8A5B]" aria-hidden="true" /> {t('account.verified')}
              </li>
            )}
            {google && (
              <li className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-stone">{t('account.google')}</li>
            )}
          </ul>
          <p className="mt-3 text-xs text-stone" aria-live="polite">{uploading ? t('account.uploading') : t('account.photoHint')}</p>
        </div>
      </div>

      <ul className="mt-6 grid grid-cols-3 gap-2 sm:gap-3" data-testid="account-stats">
        {tiles.map(({ id, href, Icon, label, value }) => (
          <li key={id}>
            <Link href={href} className="mk-stat flex h-full flex-col gap-2 rounded-xl border border-line bg-cream/60 px-3 py-3 text-left sm:flex-row sm:items-center sm:gap-3 sm:px-4">
              <span className="mk-stat-icon grid h-9 w-9 shrink-0 place-items-center rounded-full bg-clay/10 text-clay sm:h-11 sm:w-11">
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-2xl font-semibold leading-tight text-ink" data-stat={id}>
                  {value == null ? <span className="inline-block h-6 w-8 animate-pulse rounded bg-line align-middle" aria-hidden="true" /> : <CountUp to={value} lang={lang} duration={900} />}
                </span>
                <span className="block truncate text-xs text-stone">{label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
