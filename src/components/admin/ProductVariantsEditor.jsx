'use client'
import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ImagePlus, Layers, Loader2, Lock, Plus, Star, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import ProductImage from '@/components/ProductImage'
import { uploadImage, isAcceptedImageFile, MAX_INPUT_IMAGE_BYTES } from '@/lib/adminProducts'
import {
  newKey, comboLabel, validateVariants, blankVariant, missingCombinations, nextCombinationValues,
  defaultVariantKey, makeDefault, MAX_COMBINATIONS,
} from '@/lib/adminVariants'
import { cn } from '@/lib/utils'

// "Product Variants" section of the product form. Controlled: `value` is the
// editor state (see lib/adminVariants.js), `onChange` gets the next state.
// Combinations are only created when the admin asks (Add combination / Add all),
// and every one needs its own price before it can be sold.
export default function ProductVariantsEditor({ value, onChange, basePrice, productImages = [] }) {
  const state = value
  const set = (patch) => onChange({ ...state, ...patch })
  const { form: problems, rows } = validateVariants(state)
  const usedByOrdered = new Set(state.variants.filter((v) => v.ordered).flatMap((v) => Object.values(v.values)))
  const missing = missingCombinations(state)
  const room = MAX_COMBINATIONS - state.variants.length
  const defaultKey = defaultVariantKey(state)

  // ---- option groups --------------------------------------------------------
  const setGroup = (key, patch) => set({ groups: state.groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) })
  // Names start empty (the grey placeholder shows an example), so nothing the
  // admin didn't type ends up on the shop.
  const addGroup = () => set({ groups: [...state.groups, { key: newKey('g'), name: '', name_bn: '', values: [{ key: newKey('v'), value: '', value_bn: '' }] }] })
  const removeGroup = (key) => set({
    groups: state.groups.filter((g) => g.key !== key),
    // Combinations lose that option; the admin then fixes or removes them.
    variants: state.variants.map((v) => { const values = { ...v.values }; delete values[key]; return { ...v, values } }),
  })
  const move = (list, i, d) => { const a = [...list]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a }
  const setValue = (gk, vk, patch) => setGroup(gk, { values: state.groups.find((g) => g.key === gk).values.map((v) => (v.key === vk ? { ...v, ...patch } : v)) })
  const addValue = (gk) => setGroup(gk, { values: [...state.groups.find((g) => g.key === gk).values, { key: newKey('v'), value: '', value_bn: '' }] })
  const removeValue = (gk, vk) => set({
    groups: state.groups.map((g) => (g.key === gk ? { ...g, values: g.values.filter((v) => v.key !== vk) } : g)),
    variants: state.variants.map((v) => (v.values[gk] === vk ? { ...v, values: { ...v.values, [gk]: '' } } : v)),
  })

  // ---- combinations ---------------------------------------------------------
  const setVariant = (key, patch) => set({ variants: state.variants.map((v) => (v.key === key ? { ...v, ...patch } : v)) })
  const addVariant = () => set({ variants: [...state.variants, blankVariant(nextCombinationValues(state))] })
  const addAll = () => set({ variants: [...state.variants, ...missing.slice(0, room).map((values) => blankVariant(values))] })
  const removeVariant = (key) => set({ variants: state.variants.filter((v) => v.key !== key) })

  return (
    <section className="space-y-4 border-t border-line pt-6" aria-labelledby="variants-title" data-testid="variants-editor">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="variants-title" className="text-sm font-medium text-ink">Product Variants</h2>
          <p className="mt-1 text-xs text-stone">Sell this product in sizes, colours or other versions, each with its own price, photo and stock status.</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm text-ink">
          <Switch id="variants-enabled" checked={state.enabled} onCheckedChange={(on) => set({ enabled: on })} />
          {state.enabled ? 'On' : 'Off'}
        </label>
      </div>
      <p className={cn('rounded-lg px-3 py-2 text-xs', state.enabled ? 'bg-clay/10 text-ink' : 'bg-line/40 text-stone')}>
        {state.enabled
          ? 'On: customers choose an option on the product page. They pay the price of the combination they choose. The main price above is not used for sales.'
          : `Off: the product sells as one item at its main price${basePrice ? ` (৳${basePrice})` : ''}. Anything you set up below is kept, ready for later.`}
      </p>

      {/* How it works, in three steps */}
      <ol className="grid gap-2 text-xs text-stone sm:grid-cols-3" aria-label="How variants work">
        {[
          ['1', 'Add an option', 'for example Size, with values 24 cm and 34 cm.'],
          ['2', 'Add the combinations', 'you sell. Give each a price and, if you like, its own photo.'],
          ['3', 'The first one is the default.', 'The product page opens on it; customers tap the others to see their photo and price.'],
        ].map(([n, b, rest]) => (
          <li key={n} className="flex gap-2 rounded-lg border border-line p-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-clay/15 text-[11px] font-semibold text-clay">{n}</span>
            <span><span className="font-medium text-ink">{b}</span> {rest}</span>
          </li>
        ))}
      </ol>

      {/* Option groups */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Options</Label>
          <Button type="button" variant="ghost" size="sm" onClick={addGroup} disabled={state.groups.length >= 5}><Plus className="h-4 w-4" /> Add option</Button>
        </div>
        {state.groups.length === 0 && (
          <p className="rounded-lg border border-dashed border-line p-3 text-xs text-stone">No options yet. Click <span className="font-medium">Add option</span> and name it, for example <span className="font-medium">Size</span> with values 24 cm and 34 cm, or <span className="font-medium">Color</span> with White and Black.</p>
        )}
        {state.groups.map((g, gi) => (
          <div key={g.key} className="space-y-3 rounded-xl border border-line p-3" data-testid="variant-group">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor={`gname-${g.key}`} className="text-xs">Option name</Label>
                <Input id={`gname-${g.key}`} value={g.name} placeholder={gi === 0 ? 'e.g. Size' : 'e.g. Color'} maxLength={40} onChange={(e) => setGroup(g.key, { name: e.target.value })} />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor={`gnamebn-${g.key}`} className="text-xs">Name in Bangla (optional)</Label>
                <Input id={`gnamebn-${g.key}`} value={g.name_bn} placeholder={gi === 0 ? 'যেমন সাইজ' : 'যেমন রং'} maxLength={60} onChange={(e) => setGroup(g.key, { name_bn: e.target.value })} lang="bn" />
              </div>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon" aria-label={`Move ${g.name || 'option'} up`} disabled={gi === 0} onClick={() => set({ groups: move(state.groups, gi, -1) })}><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Move ${g.name || 'option'} down`} disabled={gi === state.groups.length - 1} onClick={() => set({ groups: move(state.groups, gi, 1) })}><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={`Remove option ${g.name}`} disabled={g.values.some((v) => usedByOrdered.has(v.key))}
                  title={g.values.some((v) => usedByOrdered.has(v.key)) ? 'Used by a combination that has been ordered' : undefined} onClick={() => removeGroup(g.key)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs text-stone">Values</p>
              {g.values.map((v, vi) => (
                <div key={v.key} className="flex flex-wrap items-center gap-2" data-testid="variant-value">
                  <Input aria-label={`${g.name || 'Option'} value ${vi + 1}`} className="min-w-0 flex-1" value={v.value} placeholder={gi === 0 ? 'e.g. 24 cm' : 'e.g. White'} maxLength={40}
                    onChange={(e) => setValue(g.key, v.key, { value: e.target.value })}
                    onKeyDown={(e) => {
                      // Enter on the last value adds the next one (no accidental form submit).
                      if (e.key !== 'Enter') return
                      e.preventDefault()
                      if (vi === g.values.length - 1 && v.value.trim() && g.values.length < 30) addValue(g.key)
                    }} />
                  <Input aria-label={`${g.name || 'Option'} value ${vi + 1} in Bangla`} className="min-w-0 flex-1" value={v.value_bn} placeholder="বাংলায় (ঐচ্ছিক)" maxLength={60} onChange={(e) => setValue(g.key, v.key, { value_bn: e.target.value })} lang="bn" />
                  <Button type="button" variant="ghost" size="icon" aria-label="Move value up" disabled={vi === 0} onClick={() => setGroup(g.key, { values: move(g.values, vi, -1) })}><ArrowUp className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Move value down" disabled={vi === g.values.length - 1} onClick={() => setGroup(g.key, { values: move(g.values, vi, 1) })}><ArrowDown className="h-4 w-4" /></Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove value ${v.value}`} disabled={usedByOrdered.has(v.key)}
                    title={usedByOrdered.has(v.key) ? 'Used by a combination that has been ordered' : undefined} onClick={() => removeValue(g.key, v.key)}><X className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button type="button" variant="ghost" size="sm" onClick={() => addValue(g.key)} disabled={g.values.length >= 30}><Plus className="h-4 w-4" /> Add value</Button>
            </div>
          </div>
        ))}
      </div>

      {/* Combinations */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>Combinations customers can buy</Label>
          <div className="flex flex-wrap gap-2">
            {missing.length > 1 && (
              <Button type="button" variant="ghost" size="sm" onClick={addAll} disabled={room <= 0}>
                <Layers className="h-4 w-4" /> Add all {Math.min(missing.length, room)} combinations
              </Button>
            )}
            <Button type="button" variant="ghost" size="sm" onClick={addVariant} disabled={!state.groups.length || room <= 0}><Plus className="h-4 w-4" /> Add combination</Button>
          </div>
        </div>
        {state.variants.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-3 text-xs text-stone">
            {state.groups.length
              ? 'No combinations yet. Add one for each version you sell (for example 24 cm and 34 cm) and give each its own price. The first one becomes the default.'
              : 'Add an option first, then the combinations you sell.'}
          </p>
        ) : (
          <p className="text-xs text-stone">
            The <span className="font-medium text-ink">Default</span> combination is selected when the product page opens. Use <span className="font-medium text-ink">Make default</span> to change it.
          </p>
        )}
        {state.variants.map((v, i) => (
          <VariantRow key={v.key} state={state} v={v} i={i} problem={rows[v.key]} isDefault={v.key === defaultKey}
            canBeDefault={Boolean(defaultKey) && v.key !== defaultKey && v.active}
            productImages={productImages}
            onChange={(patch) => setVariant(v.key, patch)} onRemove={() => removeVariant(v.key)}
            onMakeDefault={() => onChange(makeDefault(state, v.key))}
            onMove={(d) => set({ variants: move(state.variants, i, d) })} />
        ))}
      </div>

      {problems.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive" role="alert" data-testid="variants-problems">
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
    </section>
  )
}

function VariantRow({ state, v, i, problem, isDefault, canBeDefault, productImages, onChange, onRemove, onMakeDefault, onMove }) {
  const label = comboLabel(state, v)
  const title = label.includes('?') ? `Combination ${i + 1}` : label

  return (
    <div className={cn('space-y-3 rounded-xl border p-3', problem ? 'border-destructive/50' : isDefault ? 'border-clay/60' : 'border-line', !v.active && 'bg-line/20')}
      data-testid="variant-row" data-default={isDefault ? 'true' : undefined} data-problem={problem ? 'true' : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
          {title}
          {isDefault && <span className="inline-flex items-center gap-1 rounded-full bg-clay/15 px-2 py-0.5 text-[11px] font-medium text-clay" data-testid="default-badge"><Star className="h-3 w-3" aria-hidden="true" /> Default</span>}
          {v.ordered && <span className="inline-flex items-center gap-1 rounded-full bg-line/60 px-2 py-0.5 text-[11px] font-normal text-stone"><Lock className="h-3 w-3" /> ordered before</span>}
        </p>
        <div className="flex flex-wrap items-center gap-1">
          {canBeDefault && <Button type="button" variant="ghost" size="sm" onClick={onMakeDefault}><Star className="h-4 w-4" /> Make default</Button>}
          <label className="mx-1 flex items-center gap-2 text-xs text-ink">
            <Switch checked={v.active} onCheckedChange={(on) => onChange({ active: on })} aria-label={`${title}: on sale`} /> {v.active ? 'On sale' : 'Off'}
          </label>
          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${label} up`} disabled={i === 0} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${label} down`} disabled={i === state.variants.length - 1} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${label}`} disabled={v.ordered}
            title={v.ordered ? 'This combination has been ordered, so it can’t be deleted. Switch it off instead.' : undefined} onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {state.groups.map((g) => (
          <div key={g.key} className="space-y-1">
            <Label htmlFor={`sel-${v.key}-${g.key}`} className="text-xs">{g.name || 'Option'}</Label>
            <Select id={`sel-${v.key}-${g.key}`} className="w-full rounded-lg" value={v.values[g.key] || ''} disabled={v.ordered}
              onChange={(e) => onChange({ values: { ...v.values, [g.key]: e.target.value } })}>
              <option value="" disabled>Choose…</option>
              {g.values.map((x) => <option key={x.key} value={x.key}>{x.value || '(empty)'}</option>)}
            </Select>
          </div>
        ))}
        <div className="space-y-1">
          <Label htmlFor={`price-${v.key}`} className="text-xs">Price (৳)</Label>
          <Input id={`price-${v.key}`} type="number" min="1" step="1" inputMode="numeric" value={v.price} placeholder="Type the price"
            aria-invalid={problem && /price/i.test(problem) ? 'true' : undefined}
            className={cn(problem && /price/i.test(problem) && 'border-destructive')}
            onChange={(e) => onChange({ price: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`avail-${v.key}`} className="text-xs">Availability</Label>
          <Select id={`avail-${v.key}`} className="w-full rounded-lg" value={v.availability} onChange={(e) => onChange({ availability: e.target.value })}>
            <option value="in_stock">In stock</option>
            <option value="out_of_stock">Out of stock</option>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`sku-${v.key}`} className="text-xs">SKU (optional, internal)</Label>
          <Input id={`sku-${v.key}`} value={v.sku} maxLength={64} onChange={(e) => onChange({ sku: e.target.value })} />
        </div>
      </div>
      <VariantPhoto title={title} url={v.image_url} productImages={productImages} onChange={(image_url) => onChange({ image_url })} />
      {problem && <p className="text-xs text-destructive" role="alert">{problem}</p>}
    </div>
  )
}

// Photo of one combination: drag & drop, click to browse, or reuse one of the
// product's photos. Uploads go through the same server pipeline as product
// photos (checked, metadata removed, stored as optimised WebP).
function VariantPhoto({ title, url, productImages, onChange }) {
  const [stage, setStage] = useState(null) // null | 'preparing' | 'uploading' | 'processing'
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef(null)
  const busy = Boolean(stage)
  const choices = productImages.filter(Boolean).slice(0, 8)

  async function handle(files) {
    const f = Array.from(files || [])[0]
    if (!f || busy) return
    if (!isAcceptedImageFile(f)) { setError(`"${f.name}" isn't a supported image. Use JPG, PNG or WebP.`); return }
    if (f.size > MAX_INPUT_IMAGE_BYTES) { setError(`"${f.name}" is too large. Please use a file under 30 MB.`); return }
    setError(''); setProgress(0); setStage('uploading')
    try {
      const r = await uploadImage(f, { onProgress: setProgress, onStage: setStage })
      onChange(r.url)
    } catch (err) {
      setError(err.message || 'Upload failed. Please try again.')
    } finally {
      setStage(null)
    }
  }

  const onDrop = (e) => { e.preventDefault(); setDragOver(false); handle(e.dataTransfer?.files) }
  const onDragOver = (e) => { e.preventDefault(); if (!dragOver) setDragOver(true) }
  const onDragLeave = (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false) }
  const status = stage === 'preparing' ? 'Preparing…' : stage === 'uploading' ? `Uploading ${Math.round(progress * 100)}%` : stage === 'processing' ? 'Optimising…' : ''

  return (
    <div className="space-y-2" data-testid="variant-photo">
      <span className="text-xs font-medium text-ink">Photo (optional)</span>
      <div
        role="button"
        tabIndex={0}
        aria-label={url ? `Replace the photo of ${title}: drop an image or press Enter to browse` : `Add a photo for ${title}: drop an image or press Enter to browse`}
        aria-busy={busy || undefined}
        onClick={() => !busy && fileRef.current?.click()}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !busy) { e.preventDefault(); fileRef.current?.click() } }}
        onDrop={onDrop} onDragOver={onDragOver} onDragLeave={onDragLeave}
        data-testid="variant-dropzone"
        className={cn(
          'flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed p-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay motion-reduce:transition-none',
          dragOver ? 'border-clay bg-clay/5' : 'border-line hover:border-clay/50',
          busy && 'cursor-progress opacity-80',
        )}
      >
        <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-cream">
          {url ? <ProductImage src={url} variant="card" alt="" sizes="64px" className="object-cover" /> : <ImagePlus className="h-6 w-6 text-stone" aria-hidden="true" />}
          {busy && <span className="absolute inset-0 flex items-center justify-center bg-black/40"><Loader2 className="h-5 w-5 animate-spin text-white" aria-hidden="true" /></span>}
        </span>
        <span className="min-w-0 text-xs">
          <span className="block font-medium text-ink" aria-live="polite">
            {busy ? status : dragOver ? 'Drop the photo to upload' : url ? 'Drag a new photo here, or click to replace' : 'Drag & drop a photo here, or click to browse'}
          </span>
          <span className="mt-0.5 block text-stone">
            {url ? 'Shown when a customer picks this combination.' : 'Until you add one, the main product photo is shown.'} JPG, PNG or WebP up to 30 MB, saved as optimised WebP with photo details (camera, location) removed.
          </span>
        </span>
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { handle(e.target.files); e.target.value = '' }} />
      <div className="flex flex-wrap items-center gap-2">
        {choices.length > 0 && (
          <>
            <span className="text-xs text-stone">Or use a product photo:</span>
            {choices.map((src, k) => (
              <button key={src} type="button" disabled={busy} onClick={() => { setError(''); onChange(src) }}
                aria-label={`Use product photo ${k + 1} for ${title}`} aria-pressed={url === src}
                className={cn('relative h-10 w-10 overflow-hidden rounded-lg border bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay', url === src ? 'border-clay ring-1 ring-clay' : 'border-line hover:border-clay/50')}>
                <ProductImage src={src} variant="card" alt="" sizes="40px" className="object-cover" />
                {url === src && <span className="absolute inset-0 flex items-center justify-center bg-clay/40"><Check className="h-4 w-4 text-white" aria-hidden="true" /></span>}
              </button>
            ))}
          </>
        )}
        {url && !busy && <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')}><X className="h-4 w-4" /> Remove photo</Button>}
      </div>
      {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
    </div>
  )
}
