'use client'
import { useState } from 'react'
import { ShoppingBag, Check, Loader2 } from 'lucide-react'
import { useCart } from './CartProvider'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n/client'

// Adds a product to the cart with brief "Added" feedback.
// `pick` = { variant, options } for a product sold in variants; `disabled` +
// `disabledLabel` when no buyable variant is selected yet.
export default function AddToCartButton({ product, qty = 1, full = false, variant = 'primary', className, pick = null, disabled = false, disabledLabel }) {
  const cart = useCart()
  const t = useT()
  const [added, setAdded] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onClick() {
    if (!cart || busy || disabled) return
    setBusy(true)
    try {
      await cart.add(product, qty, pick)
      setAdded(true)
      setTimeout(() => setAdded(false), 1600)
    } finally {
      setBusy(false)
    }
  }

  const base =
    variant === 'ghost'
      ? 'border border-line text-ink hover:border-clay/40 hover:text-clay'
      : 'bg-clay text-paper hover:bg-clay-dark'

  return (
    <button
      onClick={onClick}
      disabled={busy || disabled}
      aria-label={disabled && disabledLabel ? `${t('product.addToCart')}: ${disabledLabel}` : t('product.addToCart')}
      className={cn(
        'inline-flex items-center justify-center gap-2.5 rounded-full px-6 py-3 text-sm font-medium transition-[transform,background-color,border-color,color] duration-200 hover:-translate-y-0.5 active:scale-[0.97] disabled:opacity-70',
        disabled && 'cursor-not-allowed hover:translate-y-0 active:scale-100',
        base,
        full && 'w-full',
        className
      )}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : added ? <Check className="pop h-4 w-4" /> : <ShoppingBag className="h-4 w-4" />}
      <span aria-live="polite">{added ? t('product.added') : disabled && disabledLabel ? disabledLabel : t('product.addToCart')}</span>
    </button>
  )
}
