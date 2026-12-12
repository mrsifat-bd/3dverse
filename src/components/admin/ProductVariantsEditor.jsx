'use client'
import { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Lock, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import ProductImage from '@/components/ProductImage'
import { uploadImage, isAcceptedImageFile } from '@/lib/adminProducts'
import { newKey, comboLabel, validateVariants } from '@/lib/adminVariants'
import { cn } from '@/lib/utils'

// "Product Variants" section of the product form. Controlled: `value` is the
// editor state (see lib/adminVariants.js), `onChange` gets the next state.
// Nothing here creates combinations on its own: every sellable combination is
// one the admin added, with its own price.
export default function ProductVariantsEditor({ value, onChange, basePrice }) {
  const state = value
  const set = (patch) => onChange({ ...state, ...patch })
  const { form: problems, rows } = validateVariants(state)
  const usedByOrdered = new Set(state.variants.filter((v) => v.ordered).flatMap((v) => Object.values(v.values)))

  // ---- option groups --------------------------------------------------------
  const setGroup = (key, patch) => set({ groups: state.groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) })
  const addGroup = () => set({ groups: [...state.groups, { key: newKey('g'), name: state.groups.length ? '' : 'Size', name_bn: state.groups.length ? '' : 'সাইজ', values: [{ key: newKey('v'), value: '', value_bn: '' }] }] })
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
  const addVariant = () => set({ variants: [...state.variants, { key: newKey('c'), sku: '', price: '', availability: 'in_stock', image_url: '', active: false, ordered: false, values: {} }] })
  const removeVariant = (key) => set({ variants: state.variants.filter((v) => v.key !== key) })

  return (
    <section className="space-y-4 border-t border-line pt-6" aria-labelledby="variants-title" data-testid="variants-editor">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="variants-title" className="text-sm font-medium text-ink">Product Variants</h2>
          <p className="mt-1 text-xs text-stone">Sell this product in sizes, colours or other versions, each with its own price and stock status.</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm text-ink">
          <Switch id="variants-enabled" checked={state.enabled} onCheckedChange={(on) => set({ enabled: on })} />
          {state.enabled ? 'On' : 'Off'}
        </label>
      </div>
      <p className={cn('rounded-lg px-3 py-2 text-xs', state.enabled ? 'bg-clay/10 text-ink' : 'bg-line/40 text-stone')}>
        {state.enabled
          ? 'On: customers must choose an option. They pay the price of the combination they choose. The main price above is not used for sales.'
          : `Off: the product sells as one item at its main price${basePrice ? ` (৳${basePrice})` : ''}. Anything you set up below is kept, ready for later.`}
      </p>

      {/* Option groups */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label>Options</Label>
          <Button type="button" variant="ghost" size="sm" onClick={addGroup} disabled={state.groups.length >= 5}><Plus className="h-4 w-4" /> Add option</Button>
        </div>
        {state.groups.length === 0 && (
          <p className="rounded-lg border border-dashed border-line p-3 text-xs text-stone">No options yet. Click <span className="font-medium">Add option</span> and name it, for example <span className="font-medium">Size</span> with values 24 cm and 34 cm.</p>
        )}
        {state.groups.map((g, gi) => (
          <div key={g.key} className="space-y-3 rounded-xl border border-line p-3" data-testid="variant-group">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor={`gname-${g.key}`} className="text-xs">Option name</Label>
                <Input id={`gname-${g.key}`} value={g.name} placeholder="Size" maxLength={40} onChange={(e) => setGroup(g.key, { name: e.target.value })} />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <Label htmlFor={`gnamebn-${g.key}`} className="text-xs">Name in Bangla (optional)</Label>
                <Input id={`gnamebn-${g.key}`} value={g.name_bn} placeholder="সাইজ" maxLength={60} onChange={(e) => setGroup(g.key, { name_bn: e.target.value })} lang="bn" />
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
                  <Input aria-label={`${g.name || 'Option'} value ${vi + 1}`} className="min-w-0 flex-1" value={v.value} placeholder={gi === 0 ? '24 cm' : 'White'} maxLength={40} onChange={(e) => setValue(g.key, v.key, { value: e.target.value })} />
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
        <div className="flex items-center justify-between">
          <Label>Combinations customers can buy</Label>
          <Button type="button" variant="ghost" size="sm" onClick={addVariant} disabled={!state.groups.length || state.variants.length >= 200}><Plus className="h-4 w-4" /> Add combination</Button>
        </div>
        {state.variants.length === 0 && (
          <p className="rounded-lg border border-dashed border-line p-3 text-xs text-stone">
            {state.groups.length ? 'No combinations yet. Add one for each version you sell (for example 24 cm and 34 cm) and give each its own price.' : 'Add an option first, then the combinations you sell.'}
          </p>
        )}
        {state.variants.map((v, i) => (
          <VariantRow key={v.key} state={state} v={v} i={i} problem={rows[v.key]}
            onChange={(patch) => setVariant(v.key, patch)} onRemove={() => removeVariant(v.key)}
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

function VariantRow({ state, v, i, problem, onChange, onRemove, onMove }) {
  const [uploading, setUploading] = useState(false)
  const [imgError, setImgError] = useState('')
  const fileRef = useRef(null)
  const label = comboLabel(state, v)

  async function onFile(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!isAcceptedImageFile(f)) { setImgError('Use a JPG, PNG or WebP image.'); return }
    setImgError(''); setUploading(true)
    try {
      // Same pipeline as product photos: checked on the server, stored as WebP.
      const r = await uploadImage(f)
      onChange({ image_url: r.url })
    } catch (err) {
      setImgError(err.message || 'Upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className={cn('space-y-3 rounded-xl border p-3', problem ? 'border-destructive/50' : 'border-line', !v.active && 'bg-line/20')} data-testid="variant-row">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">{label.includes('?') ? `Combination ${i + 1}` : label}
          {v.ordered && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-line/60 px-2 py-0.5 text-[11px] font-normal text-stone"><Lock className="h-3 w-3" /> ordered before</span>}
        </p>
        <div className="flex items-center gap-1">
          <label className="mr-2 flex items-center gap-2 text-xs text-ink">
            <Switch checked={v.active} onCheckedChange={(on) => onChange({ active: on })} /> {v.active ? 'On sale' : 'Off'}
          </label>
          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${label} up`} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`Move ${label} down`} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></Button>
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
          <Input id={`price-${v.key}`} type="number" min="1" step="1" inputMode="numeric" value={v.price} placeholder="Not set" onChange={(e) => onChange({ price: e.target.value })} />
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
        <div className="space-y-1">
          <span className="text-xs font-medium text-ink">Photo (optional)</span>
          <div className="flex items-center gap-2">
            {v.image_url ? (
              <span className="relative h-11 w-11 overflow-hidden rounded-lg border border-line bg-cream"><ProductImage src={v.image_url} variant="card" alt="" sizes="44px" className="object-cover" /></span>
            ) : <span className="text-xs text-stone">Uses the main photo</span>}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
            <Button type="button" variant="ghost" size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {v.image_url ? 'Replace' : 'Upload'}
            </Button>
            {v.image_url && <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ image_url: '' })}>Remove</Button>}
          </div>
          {imgError && <p className="text-xs text-destructive">{imgError}</p>}
        </div>
      </div>
      {problem && <p className="text-xs text-destructive" role="alert">{problem}</p>}
    </div>
  )
}
