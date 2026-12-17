'use client'
import { useState } from 'react'
import Link from '@/components/LocalizedLink'
import { User, Package, Heart, KeyRound, LogOut } from 'lucide-react'
import { useT } from '@/i18n/client'

export const ACCOUNT_LINKS = [
  { id: 'profile', href: '/account', key: 'account.profile', Icon: User },
  { id: 'orders', href: '/account/orders', key: 'account.orders', Icon: Package },
  { id: 'wishlist', href: '/account/wishlist', key: 'account.wishlist', Icon: Heart },
]

// Account menu. Desktop: a side list whose highlight slides to the item under
// the pointer and back to the current page. Phone: a row of tabs on top.
export default function AccountNav({ active = 'profile', onSignOut }) {
  const t = useT()
  const current = Math.max(0, ACCOUNT_LINKS.findIndex((l) => l.id === active))
  const [hover, setHover] = useState(null)
  const at = hover ?? current

  return (
    <>
      {/* Phone: tabs */}
      <nav aria-label={t('account.navLabel')} className="an-tabs -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden">
        {ACCOUNT_LINKS.map(({ id, href, key, Icon }) => (
          <Link
            key={id}
            href={href}
            aria-current={id === active ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${id === active ? 'border-clay bg-clay text-paper' : 'border-line text-ink/80 hover:border-clay/40'}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {t(key)}
          </Link>
        ))}
        <Link href="/reset-password" className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line px-4 py-2 text-sm text-ink/80 transition hover:border-clay/40">
          <KeyRound className="h-4 w-4" aria-hidden="true" /> {t('account.changePassword')}
        </Link>
        <button type="button" onClick={onSignOut} className="an-out inline-flex shrink-0 items-center gap-2 rounded-full border border-line px-4 py-2 text-sm text-ink/80 transition">
          <LogOut className="h-4 w-4" aria-hidden="true" /> {t('account.signOut')}
        </button>
      </nav>

      {/* Desktop: side list */}
      <aside className="hidden h-fit rounded-2xl border border-line bg-paper p-3 md:sticky md:top-24 md:block">
        <nav aria-label={t('account.navLabel')} className="relative" onMouseLeave={() => setHover(null)}>
          <span className="an-pill" style={{ '--at': at }} aria-hidden="true" />
          <ul className="relative space-y-1.5">
            {ACCOUNT_LINKS.map(({ id, href, key, Icon }, i) => (
              <li key={id}>
                <Link
                  href={href}
                  aria-current={id === active ? 'page' : undefined}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className={`flex h-11 items-center gap-3 rounded-lg px-4 text-sm transition-colors ${i === at ? 'text-clay' : 'text-ink/80'} ${id === active ? 'font-medium' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> {t(key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-3 space-y-1.5 border-t border-line pt-3">
          <Link href="/reset-password" className="flex h-11 items-center gap-3 rounded-lg px-4 text-sm text-ink/80 transition hover:bg-line/50">
            <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" /> {t('account.changePassword')}
          </Link>
          <button type="button" onClick={onSignOut} className="an-out flex h-11 w-full items-center gap-3 rounded-lg px-4 text-sm text-ink/80 transition">
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" /> {t('account.signOut')}
          </button>
        </div>
      </aside>
    </>
  )
}
