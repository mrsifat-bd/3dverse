'use client'
import { useEffect, useState } from 'react'
import Link from './LocalizedLink'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useLang, useT, useLocalizedRouter } from '@/i18n/client'
import { stripLocale } from '@/i18n/config'
import LanguageSwitcher from './LanguageSwitcher'
import { Search, Menu, X, User, ShoppingBag, Rotate3d } from 'lucide-react'
import { cn } from '@/lib/utils'
import ThemeToggle from './ThemeToggle'
import { useSettings } from './SettingsProvider'
import { useCart } from './CartProvider'
import { recordSearch } from '@/lib/analytics'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { dropdown } from '@/lib/motion'

const navItems = [
  { href: '/', key: 'home' },
  { href: '/shop', key: 'shop' },
  { href: '/category/bones', key: 'bones' },
  { href: '/about', key: 'about' },
  { href: '/contact', key: 'contact' },
]

// Phone menu: the 3D Skeleton Builder gets its own entry right under Bones.
const mobileItems = [
  ...navItems.slice(0, 3),
  { href: '/skeleton-builder', key: 'builder', Icon: Rotate3d },
  ...navItems.slice(3),
]

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const rawPath = usePathname() || '/'
  const pathname = stripLocale(rawPath)
  const router = useLocalizedRouter()
  const t = useT()
  const lang = useLang()
  const settings = useSettings()
  const cart = useCart()

  function submitSearch(e) {
    e.preventDefault()
    const term = q.trim()
    if (term) recordSearch(term)
    router.push(`/shop?q=${encodeURIComponent(term)}`)
    setOpen(false)
  }

  // Close the mobile menu on navigation and with Escape.
  useEffect(() => { setOpen(false) }, [rawPath])
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // The skeleton builder lives inside Bones, so Bones stays highlighted there.
  const isActive = (href) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href) || (href === '/category/bones' && pathname.startsWith('/skeleton-builder'))

  return (
    <header className={cn('sticky top-0 z-40 border-b border-line/70', open ? 'bg-cream' : 'bg-cream/85 backdrop-blur-md')}>
      <div className="container flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 transition-transform duration-200 hover:opacity-90 active:scale-95" aria-label={t('nav.homeOf', { name: settings.business_name })}>
          <Image src="/logo-sm.webp" alt={`${settings.business_name} logo`} width={40} height={44} priority className="h-9 w-auto dark:invert" />
          <span className="font-display text-xl font-semibold tracking-tight text-ink">{settings.business_name}</span>
        </Link>

        <nav className={cn('hidden items-center md:flex', lang === 'bn' ? 'gap-5' : 'gap-7')} aria-label={t('nav.main')}>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'relative text-sm transition-colors duration-200 hover:text-clay after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:w-full after:origin-left after:rounded-full after:bg-clay after:transition-transform after:duration-300 after:ease-out hover:after:scale-x-100',
                isActive(item.href) ? 'font-medium text-clay after:scale-x-100' : 'text-ink/80 after:scale-x-0'
              )}
            >
              {t(`nav.${item.key}`)}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <form onSubmit={submitSearch} className="hidden items-center lg:flex">
            <div className="flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-2">
              <Search className="h-5 w-5 text-stone" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                type="search"
                placeholder={t('nav.searchPlaceholder')}
                aria-label={t('nav.search')}
                className="w-40 bg-transparent text-sm text-ink placeholder:text-stone focus:outline-none"
              />
            </div>
          </form>
          <Link
            href="/cart"
            aria-label={cart?.count > 0 ? t('nav.cartCount', { count: cart.count }) : t('nav.cart')}
            className="relative grid h-10 w-10 place-items-center rounded-full border border-line text-ink transition-[transform,border-color,color] duration-200 hover:-translate-y-0.5 hover:border-clay/40 hover:text-clay active:scale-90"
          >
            <ShoppingBag className="h-5 w-5" />
            {cart?.count > 0 && (
              <span key={cart.count} className="pop absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full bg-clay px-1 text-[10px] font-semibold text-paper">{cart.count}</span>
            )}
          </Link>
          <Link
            href="/account"
            aria-label={t('nav.account')}
            className="grid h-10 w-10 place-items-center rounded-full border border-line text-ink transition-[transform,border-color,color] duration-200 hover:-translate-y-0.5 hover:border-clay/40 hover:text-clay active:scale-90"
          >
            <User className="h-5 w-5" />
          </Link>
          <LanguageSwitcher className="hidden sm:grid" />
          <ThemeToggle />
          <button
            onClick={() => setOpen((v) => !v)}
            className="grid h-10 w-10 place-items-center rounded-full border border-line text-ink transition-[transform,border-color,color] duration-200 hover:border-clay/40 hover:text-clay active:scale-90 md:hidden"
            aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={open}
            aria-controls="mobile-menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
      {open && (
        // Dims the page under the open phone menu (light and dark), tap to close.
        <m.div
          key="menu-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          aria-hidden="true"
          data-testid="mobile-menu-backdrop"
          onClick={() => setOpen(false)}
          className="absolute inset-x-0 top-full h-[100dvh] bg-black/50 md:hidden"
        />
      )}
      {open && (
        <m.div key="mobile-menu" {...dropdown} id="mobile-menu" className="absolute inset-x-0 top-full border-y border-line bg-paper shadow-xl shadow-black/15 md:hidden">
          <div className="container space-y-1 py-3">
            <form onSubmit={submitSearch} className="mb-3 flex items-center gap-2 rounded-full border border-line bg-cream px-3 py-2">
              <Search className="h-5 w-5 text-stone" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                type="search"
                placeholder={t('nav.searchPlaceholder')}
                aria-label={t('nav.search')}
                className="w-full bg-transparent text-sm text-ink placeholder:text-stone focus:outline-none"
              />
            </form>
            {mobileItems.map((item) => {
              const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn('flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition-colors hover:bg-line/50 active:bg-line/70', active ? 'bg-line/60 font-medium text-clay' : 'text-ink')}
                >
                  {item.Icon && <item.Icon className="h-4 w-4 text-clay" aria-hidden="true" />}
                  {t(`nav.${item.key}`)}
                </Link>
              )
            })}
            <Link
              href="/account"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink transition-colors hover:bg-line/50 active:bg-line/70"
            >
              <User className="h-4 w-4" /> {t('nav.account')}
            </Link>
            <LanguageSwitcher variant="menu" />
          </div>
        </m.div>
      )}
      </AnimatePresence>
    </header>
  )
}
