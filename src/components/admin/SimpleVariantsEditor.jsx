'use client'
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, EyeOff, Eye, Plus, Star, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import ProductImage from '@/components/ProductImage'
import { VariantPhoto } from '@/components/admin/ProductVariantsEditor'
import {
  simpleRows, addSimpleRow, setSimpleName, removeSimpleRow, validateSimpleVariants, SIMPLE_TITLE,
} from '@/lib/adminVariants'
import { cn } from '@/lib/utils'

// "Product Variants", simple version: a plain list.
//   Row 1 is the product itself: the default. Its price IS the main price (the
//   two stay in step) and it shows the main photos. The admin only names it.
//   Every other row: a name, a price and, if wanted, a photo.
// Customers see the names as buttons; tapping one changes the price and, when
// that variant has a photo, the photo.
export default function SimpleVariantsEditor({ value, onChange, basePrice, onBasePriceChange, productImages = [] }) {
  const state = value
  const set = (next) => onChange(next)
  const rows = simpleRows(state)
  const { form: problems, rows: rowProblems } = validateSimpleVariants(state)
  const group = state.groups[0]
  const first = rows[0]?.v
  const mainPhoto = productImages.find(Boolean) || ''
  const lastNameRef = useRef(null)
  const [focusLast, setFocusLast] = useState(false)

  // Main price changed in the field above → the default follows it. Only on a
  // real change (not on load), so a saved price is never altered by opening
  // the form.
  const prevBase = useRef(basePrice)
  useEffect(() => {
    if (prevBase.current === basePrice) return
    prevBase.current = basePrice
    if (first && String(first.price) !== String(basePrice ?? '')) {
      set({ ...state, variants: state.variants.map((v, i) => (i === 0 ? { ...v, price: String(basePrice ?? '') } : v)) })
    }
  }, [basePrice]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (focusLast) { lastNameRef.current?.focus(); setFocusLast(false) }
  }, [focusLast, rows.length])

  const setVariant = (key, patch) => set({ ...state, variants: state.variants.map((v) => (v.key === key ? { ...v, ...patch } : v)) })
  const setDefaultPrice = (p) => {
    setVariant(first.key, { price: p })
    if (String(p) === String(basePrice ?? '')) return
    prevBase.current = p
    onBasePriceChange?.(p)
  }

  // Turning variants on for the first time: start the list with the default.
  const toggle = (on) => {
    let next = { ...state, enabled: on }
    if (on && !state.variants.length) {
      next = addSimpleRow(next, { price: basePrice })
      next = addSimpleRow(next)
      setFocusLast(true)
    }
    set(next)
  }
  const addRow = () => {
    let next = state
    if (!state.variants.length) next = addSimpleRow(next, { price: basePrice })
    set(addSimpleRow(next))
    setFocusLast(true)
  }

  const mismatch = first && basePrice !== '' && basePrice != null && String(first.price).trim() !== '' && Number(first.price) !== Number(basePrice)

  return (
    <section className="space-y-4 border-t border-line pt-6" aria-labelledby="variants-title" data-testid="variants-editor" data-mode="simple">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="variants-title" className="text-sm font-medium text-ink">Product Variants</h2>
          <p className="mt-1 text-xs text-stone">Sell more than one version of this product, for example two sizes. Customers tap a name on the product page and the price and photo change.</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm text-ink">
          <Switch id="variants-enabled" checked={state.enabled} onCheckedChange={toggle} />
          {state.enabled ? 'On' : 'Off'}
        </label>
      </div>

      {!state.enabled && (
        <p className="rounded-lg bg-line/40 px-3 py-2 text-xs text-stone">
          Off: the product sells as one item at its main price{basePrice ? ` (৳${basePrice})` : ''}.{rows.length ? ' The list below is kept, ready for later.' : ' Switch on to add versions.'}
        </p>
      )}

      {rows.length > 0 && (
        <>
          {/* What the customer sees: names as buttons, price + photo follow */}
          <Preview rows={rows} title={group?.name || SIMPLE_TITLE.name} mainPhoto={mainPhoto} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="variant-title" className="text-xs">Title above the buttons</Label>
              <Input id="variant-title" value={group?.name || ''} placeholder="e.g. Size" maxLength={40}
                onChange={(e) => set({ ...state, groups: [{ ...group, name: e.target.value }] })} />
              <p className="text-[11px] text-stone">Shown as “Choose {group?.name?.trim() || '…'}”.</p>
            </div>
            <div className="space-y-1">
              <Label htmlFor="variant-title-bn" className="text-xs">Title in Bangla (optional)</Label>
              <Input id="variant-title-bn" lang="bn" value={group?.name_bn || ''} placeholder="যেমন সাইজ" maxLength={60}
                onChange={(e) => set({ ...state, groups: [{ ...group, name_bn: e.target.value }] })} />
            </div>
          </div>

          <ol className="space-y-3" aria-label="Variants">
            {rows.map(({ v, name, name_bn }, i) => {
              const isDefault = i === 0
              const problem = rowProblems[v.key]
              const label = name.trim() || (isDefault ? 'the default' : `variant ${i + 1}`)
              return (
                <li key={v.key} data-testid="variant-row" data-default={isDefault || undefined} data-problem={problem ? 'true' : undefined}
                  className={cn('rounded-xl border p-3 sm:p-4', isDefault ? 'border-clay/40 bg-clay/5' : 'border-line', problem && 'border-destructive/60', !v.active && 'opacity-70')}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    {isDefault
                      ? <span className="inline-flex items-center gap-1.5 rounded-full bg-clay px-2.5 py-0.5 text-[11px] font-semibold text-paper"><Star className="h-3 w-3" aria-hidden="true" /> Default · this product</span>
                      : <span className="text-xs font-medium text-stone">Variant {i + 1}</span>}
                    <div className="flex items-center gap-1">
                      {!v.active && <span className="rounded-full bg-line px-2 py-0.5 text-[11px] text-stone">Hidden from the shop</span>}
                      {isDefault && !v.active && <Button type="button" variant="ghost" size="sm" onClick={() => setVariant(v.key, { active: true })}><Eye className="h-4 w-4" /> Show again</Button>}
                      {!isDefault && (v.ordered ? (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setVariant(v.key, { active: !v.active })}
                          title="Customers have ordered this one, so it stays in your records. You can hide it from the shop.">
                          {v.active ? <><EyeOff className="h-4 w-4" /> Hide</> : <><Eye className="h-4 w-4" /> Show again</>}
                        </Button>
                      ) : (
                        <>
                          {!v.active && <Button type="button" variant="ghost" size="sm" onClick={() => setVariant(v.key, { active: true })}><Eye className="h-4 w-4" /> Show again</Button>}
                          <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${label}`} onClick={() => set(removeSimpleRow(state, v.key))}><Trash2 className="h-4 w-4" /></Button>
                        </>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
                    <div className="col-span-2 space-y-1 sm:col-span-1">
                      <Label htmlFor={`vname-${v.key}`} className="text-xs">Name customers see</Label>
                      <Input id={`vname-${v.key}`} ref={i === rows.length - 1 ? lastNameRef : undefined} value={name} maxLength={40}
                        placeholder={isDefault ? 'e.g. 24 cm' : i === 1 ? 'e.g. 34 cm' : 'e.g. Large'}
                        aria-invalid={problem && !name.trim() ? true : undefined}
                        onChange={(e) => set(setSimpleName(state, v.key, { value: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (i === rows.length - 1 && name.trim()) addRow() } }} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`price-${v.key}`} className="text-xs">{isDefault ? 'Price (৳) = main price' : 'Price (৳)'}</Label>
                      <Input id={`price-${v.key}`} type="number" min="1" step="1" inputMode="numeric" value={v.price} placeholder="e.g. 1200"
                        onChange={(e) => (isDefault ? setDefaultPrice(e.target.value) : setVariant(v.key, { price: e.target.value }))} />
                    </div>
                    <label className="flex h-10 items-center gap-2 text-xs text-ink">
                      <Switch checked={v.availability === 'in_stock'} onCheckedChange={(on) => setVariant(v.key, { availability: on ? 'in_stock' : 'out_of_stock' })} aria-label={`${label} in stock`} />
                      {v.availability === 'in_stock' ? 'In stock' : 'Out of stock'}
                    </label>
                  </div>

                  <div className="mt-2 space-y-1">
                    <Label htmlFor={`vnamebn-${v.key}`} className="text-[11px] font-normal text-stone">Name in Bangla (optional)</Label>
                    <Input id={`vnamebn-${v.key}`} lang="bn" className="h-9 text-sm" value={name_bn} maxLength={40} placeholder={isDefault ? 'যেমন ২৪ সেমি' : i === 1 ? 'যেমন ৩৪ সেমি' : 'যেমন বড়'}
                      onChange={(e) => set(setSimpleName(state, v.key, { value_bn: e.target.value }))} />
                  </div>

                  {isDefault && String(v.price).trim() === '' && Number(basePrice) > 0 && (
                    <div className="mt-2">
                      <Button type="button" variant="outline" size="sm" onClick={() => setVariant(v.key, { price: String(basePrice) })}>Use the main price ৳{basePrice}</Button>
                    </div>
                  )}
                  {isDefault && mismatch && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-ink" role="status">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                      <span>The default was saved at ৳{first.price}, the main price is ৳{basePrice}. Customers pay ৳{first.price}.</span>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setDefaultPrice(String(first.price))}>Make the main price ৳{first.price}</Button>
                      <Button type="button" variant="ghost" size="sm" onClick={() => setVariant(first.key, { price: String(basePrice) })}>Use ৳{basePrice}</Button>
                    </div>
                  )}

                  <div className="mt-3">
                    {isDefault ? (
                      <div className="flex items-center gap-3 text-xs text-stone">
                        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-cream">
                          {mainPhoto && <ProductImage src={mainPhoto} variant="card" alt="" sizes="48px" className="object-cover" />}
                        </span>
                        <span>Uses the main product photos. Change them in the <span className="font-medium text-ink">Images</span> section above.</span>
                      </div>
                    ) : (
                      <VariantPhoto title={label} url={v.image_url} productImages={productImages} onChange={(url) => setVariant(v.key, { image_url: url })} />
                    )}
                  </div>

                  {problem && <p className="mt-2 text-xs font-medium text-destructive" role="alert">{problem}</p>}
                </li>
              )
            })}
          </ol>
        </>
      )}

      {(state.enabled || rows.length > 0) && (
        <Button type="button" variant="outline" onClick={addRow} disabled={rows.length >= 50} className="w-full border-dashed sm:w-auto">
          <Plus className="h-4 w-4" /> Add variant
        </Button>
      )}

      {problems.length > 0 && (state.enabled || rows.length > 0) && (
        <ul className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive" data-testid="variant-problems">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
    </section>
  )
}

// A small live preview of the product page part: tap a name, see the price
// and photo the customer would see.
function Preview({ rows, title, mainPhoto }) {
  const usable = rows.filter((r) => r.v.active)
  const [pick, setPick] = useState(0)
  const cur = usable[Math.min(pick, usable.length - 1)]
  if (!usable.length) return null
  const photo = cur?.v.image_url || mainPhoto
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-cream/60 p-3" data-testid="variant-preview">
      <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-paper">
        {photo && <ProductImage src={photo} variant="card" alt="" sizes="64px" className="object-cover" />}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-stone">Customers see</p>
        <p className="text-xs font-medium text-ink">Choose {title.trim() || '…'}</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {usable.map((r, k) => (
            <button key={r.v.key} type="button" onClick={() => setPick(k)} aria-pressed={cur === r}
              className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs',
                cur === r ? 'border-clay bg-clay/10 font-medium text-ink' : 'border-line text-ink hover:border-clay/50',
                r.v.availability !== 'in_stock' && 'text-stone line-through')}>
              {cur === r && <Check className="h-3 w-3 text-clay" aria-hidden="true" />}
              {r.name.trim() || '(no name)'}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-sm font-semibold text-ink">{String(cur?.v.price).trim() ? `৳${cur.v.price}` : 'No price yet'}</p>
      </div>
    </div>
  )
}
