'use client'
import { createContext, useContext, useMemo, useState } from 'react'
import { AlertCircle, Check } from 'lucide-react'
import ProductGallery from '@/components/ProductGallery'
import AddToCartButton from '@/components/AddToCartButton'
import BuyNowButton from '@/components/BuyNowButton'
import { useLang, useT } from '@/i18n/client'
import { formatPrice } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  defaultSelection, resolveVariant, isPurchasable, valueStates, pickValue, optionsOf, optionLabel, lowestPrice,
} from '@/lib/variants'

// Product page for a product sold in variants (Size, Color ...). One shared
// selection drives the photo, price, availability and the buy buttons. No
// page reload, no extra requests: the whole setup came with the page.
const Ctx = createContext(null)
const useVariant = () => useContext(Ctx)

export function VariantProvider({ config, children }) {
  const [selection, setSelection] = useState(() => defaultSelection(config))
  const value = useMemo(() => {
    const variant = resolveVariant(config, selection)
    return {
      config, selection, variant,
      options: optionsOf(config, variant),
      complete: config.groups.every((g) => selection[g.id]),
      pick: (groupId, valueId) => setSelection((s) => pickValue(config, s, groupId, valueId)),
    }
  }, [config, selection])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// Main photo follows the selected variant when it has its own photo; otherwise
// the product's own gallery, unchanged.
export function VariantGallery({ images, name }) {
  const { variant } = useVariant()
  const lead = variant?.image_url || null
  const list = lead ? [lead, ...images.filter((u) => u !== lead)] : images
  return <ProductGallery key={lead || 'main'} images={list} name={name} />
}

export function VariantSelector() {
  const t = useT()
  const lang = useLang()
  const { config, selection, pick } = useVariant()
  const loc = (en, bn) => (lang === 'bn' && bn ? bn : en)
  return (
    <div className="mt-5 space-y-4" data-testid="variant-selector">
      {config.groups.map((g) => {
        const states = valueStates(config, selection, g.id)
        const label = t('variants.choose', { group: loc(g.name, g.name_bn) })
        return (
          <fieldset key={g.id}>
            <legend className="text-sm font-medium text-ink">{label}</legend>
            <div role="radiogroup" aria-label={label} className="mt-2 flex flex-wrap gap-2">
              {g.values.map((v) => {
                const on = selection[g.id] === v.id
                const state = states[v.id]
                const text = loc(v.value, v.value_bn)
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-state={state}
                    onClick={() => pick(g.id, v.id)}
                    onKeyDown={(e) => {
                      // Arrow keys move between values, as in a native radio group.
                      if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return
                      e.preventDefault()
                      const i = g.values.findIndex((x) => x.id === v.id)
                      const next = g.values[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + g.values.length) % g.values.length]
                      pick(g.id, next.id)
                      e.currentTarget.parentElement?.querySelector(`[data-value="${next.id}"]`)?.focus()
                    }}
                    data-value={v.id}
                    tabIndex={on || (!selection[g.id] && v.id === g.values[0].id) ? 0 : -1}
                    className={cn(
                      'inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay focus-visible:ring-offset-2 focus-visible:ring-offset-cream motion-reduce:transition-none',
                      on ? 'border-clay bg-clay/10 font-medium text-ink' : 'border-line text-ink hover:border-clay/50',
                      state !== 'ok' && !on && 'text-stone',
                      state === 'none' && !on && 'border-dashed',
                    )}
                  >
                    {on && <Check className="h-3.5 w-3.5 text-clay" aria-hidden="true" />}
                    <span className={cn(state === 'out_of_stock' && 'line-through decoration-stone/60')}>{text}</span>
                    {state === 'out_of_stock' && <span className="sr-only"> ({t('variants.outOfStock')})</span>}
                    {state === 'none' && <span className="sr-only"> ({t('variants.notAvailableShort')})</span>}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </div>
  )
}

export function VariantPrice() {
  const t = useT()
  const lang = useLang()
  const { config, variant, complete, options } = useVariant()
  const from = lowestPrice(config)
  return (
    <div className="mt-4" aria-live="polite" data-testid="variant-price">
      {variant ? (
        <p className="text-2xl font-semibold text-ink">{formatPrice(variant.price, lang)}</p>
      ) : (
        <p className="text-2xl font-semibold text-ink">{from != null ? t('variants.from', { price: formatPrice(from, lang) }) : ''}</p>
      )}
      {variant ? (
        <p className={cn('mt-1 flex items-center gap-1 text-xs', isPurchasable(variant) ? 'text-stone' : 'font-medium text-destructive')}>
          {isPurchasable(variant)
            ? <>{t('variants.inStock')} · {t('variants.selected', { label: optionLabel(options, lang) })}</>
            : <><AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> {t('variants.outOfStockHint')}</>}
        </p>
      ) : complete ? (
        <p className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive"><AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> {t('variants.notOffered')}</p>
      ) : (
        <p className="mt-1 text-xs text-stone">{t('variants.pickToSeePrice')}</p>
      )}
    </div>
  )
}

// Add to cart / Buy now for the selected variant. Disabled (with the reason)
// until a variant that can be bought is selected.
export function VariantActions({ product, wishlist }) {
  const t = useT()
  const { variant, options, complete } = useVariant()
  const ok = isPurchasable(variant)
  const pick = ok ? { variant, options } : null
  const why = variant ? t('variants.outOfStock') : complete ? t('variants.notAvailableShort') : t('variants.chooseFirst')
  return (
    <>
      <AddToCartButton product={product} pick={pick} disabled={!ok} disabledLabel={why} full />
      <div className="flex gap-3">
        <BuyNowButton product={product} pick={pick} disabled={!ok} full />
        {wishlist}
      </div>
    </>
  )
}
