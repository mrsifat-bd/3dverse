'use client'
import { useEffect, useRef, useState } from 'react'
import ProductImage from '@/components/ProductImage'
import { useRouter } from 'next/navigation'
import { ImagePlus, X, Loader2, Plus, RefreshCw, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react'
import { suggestWeightKg, filamentGrams, PACKAGING_G, EXTRA_G, MIN_WEIGHT_KG } from '@/lib/productWeight'
import { supabase } from '@/lib/supabaseClient'
import { createProduct, updateProduct, uploadImage, isAcceptedImageFile, MAX_INPUT_IMAGE_BYTES } from '@/lib/adminProducts'
import { CATEGORIES as FALLBACK_CATEGORIES } from '@/lib/config'
import { OLD_CATEGORY } from '@/lib/categorySplit'
import { getAllCategories } from '@/lib/categories'
import ProductVariantsEditor from '@/components/admin/ProductVariantsEditor'
import SimpleVariantsEditor from '@/components/admin/SimpleVariantsEditor'
import { EMPTY_VARIANTS, loadVariants, saveVariants, validateAnyVariants, isSimpleVariants, variantsAvailable } from '@/lib/adminVariants'
import { slugify, parseTags, tagText } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'

export default function ProductForm({ initial }) {
  const router = useRouter()
  // Becomes the new id once a new product is created, so a second Save (for
  // example after fixing the variants) updates it instead of creating another.
  const [savedId, setSavedId] = useState(initial?.id || null)
  const editing = Boolean(savedId)

  const [form, setForm] = useState({
    name: initial?.name || '',
    slug: initial?.slug || '',
    price: initial?.price ?? '',
    description: initial?.description || '',
    name_bn: initial?.name_bn || '',
    description_bn: initial?.description_bn || '',
    // New products start with no category: the admin picks one (no silent default).
    category: initial?.category || '',
    extra_categories: Array.isArray(initial?.extra_categories) ? initial.extra_categories : [],
    tags: Array.isArray(initial?.tags) ? initial.tags.map((t) => '#' + tagText(t)).join(' ') : initial?.tags || '',
    in_stock: initial?.in_stock ?? true,
    is_popular: initial?.is_popular ?? false,
    weight_kg: initial?.weight_kg ?? '',
    discount_percent: initial?.discount_percent ?? 0,
    production_cost: initial?.production_cost ?? '',
    review_url: initial?.review_url || '',
    extra_link: initial?.extra_link || '',
    extra_link_label: initial?.extra_link_label || '',
    model_source_url: initial?.model_source_url || '',
  })
  const [images, setImages] = useState(Array.isArray(initial?.image_url) ? initial.image_url : [])
  const [faqs, setFaqs] = useState(Array.isArray(initial?.faqs) ? initial.faqs : [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [categories, setCategories] = useState(FALLBACK_CATEGORIES)
  const [dragOver, setDragOver] = useState(false)
  // Upload queue. Each item: { key, preview, name, stage, progress, error, replaceUrl }
  // stage: 'queued' | 'preparing' | 'uploading' | 'processing' | 'error'
  const [pending, setPending] = useState([])
  const [notice, setNotice] = useState('')
  const filesRef = useRef(new Map()) // key -> File (kept for Retry)
  const replaceInputRef = useRef(null)
  const replaceTargetRef = useRef(null)

  // Admin form: load ALL categories (incl. brand-new empty ones) so a product
  // can be assigned to a category right after it's created. Falls back to config.
  useEffect(() => { getAllCategories().then((c) => { if (Array.isArray(c) && c.length) setCategories(c) }).catch(() => {}) }, [])

  // Product Variants: null until loaded; 'unavailable' hides the section (the
  // database update is not applied yet) and never blocks saving the product.
  const [variants, setVariants] = useState(null)
  const [variantsStatus, setVariantsStatus] = useState('loading')
  const variantsBase = useRef(null)
  const onVariantsChange = (v) => { setVariants(v); setError((e) => (e === 'Please fix the Product Variants section first.' ? '' : e)) }
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        if (!(await variantsAvailable())) { if (alive) setVariantsStatus('unavailable'); return }
        const v = initial?.id ? await loadVariants(initial.id) : EMPTY_VARIANTS
        if (!alive) return
        variantsBase.current = JSON.stringify(v)
        setVariants(v); setVariantsStatus('ready')
      } catch { if (alive) setVariantsStatus('unavailable') }
    })()
    return () => { alive = false }
  }, [initial?.id])

  // Free preview blobs when the form unmounts.
  useEffect(() => () => { filesRef.current.clear() }, [])

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  // The retired "Medical & Bone Models" category is left out of the pickers
  // (it was split into Medical and Bones), unless this product still uses it.
  const pickable = categories.filter((c) => c.slug !== OLD_CATEGORY || form.category === OLD_CATEGORY || form.extra_categories.includes(OLD_CATEGORY))

  // Bangla draft from the English text (Gemini, server-side). Fills the Bangla
  // fields for the admin to review; nothing is saved until "Save".
  const [bnState, setBnState] = useState({ busy: false, msg: '', err: '' })
  const [bnOpen, setBnOpen] = useState(Boolean(initial?.name_bn || initial?.description_bn))
  const [bnSecs, setBnSecs] = useState(0)
  async function generateBangla() {
    setBnState({ busy: true, msg: '', err: '' })
    setBnSecs(0)
    const tick = setInterval(() => setBnSecs((n) => n + 1), 1000)
    const ctrl = new AbortController()
    const stop = setTimeout(() => ctrl.abort(), 65000)
    try {
      const { data } = await supabase.auth.getSession()
      const token = data?.session?.access_token
      const res = await fetch('/api/admin/bangla-description', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ name: form.name, description: form.description, category: categories.find((c) => c.slug === form.category)?.name || form.category }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'Could not generate the Bangla text.')
      setForm((f) => ({ ...f, name_bn: f.name_bn || j.name_bn || '', description_bn: j.description_bn }))
      setBnOpen(true)
      setBnState({ busy: false, msg: 'Bangla draft added below. Read it, fix anything, then Save.', err: '' })
    } catch (e) {
      setBnState({ busy: false, msg: '', err: e?.name === 'AbortError' ? 'The translator did not answer in time. Please try again.' : e.message })
    } finally {
      clearInterval(tick)
      clearTimeout(stop)
    }
  }
  // Shop rule (lib/productWeight.js): price ÷ 6 g filament + 80 g packaging
  // + 200 g, never below 0.3 kg.
  const suggestedWeight = Number(form.price) > 0 ? suggestWeightKg(form.price) : null
  const [weightTouched, setWeightTouched] = useState(Boolean(initial?.weight_kg) && Number(initial?.weight_kg) !== 0.5)
  const patchPending = (key, patch) => setPending((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  const busyCount = pending.filter((p) => p.stage !== 'error').length
  const uploading = busyCount > 0

  // Sends one queued item through the server pipeline (validate → WebP →
  // strip metadata → store) and, on success, puts the processed image in place.
  async function runUpload(item) {
    const file = filesRef.current.get(item.key)
    if (!file) return
    patchPending(item.key, { stage: 'uploading', progress: 0, error: '' })
    try {
      const res = await uploadImage(file, {
        onStage: (stage) => patchPending(item.key, { stage }),
        onProgress: (progress) => patchPending(item.key, { progress }),
      })
      setImages((prev) => {
        if (item.replaceUrl && prev.includes(item.replaceUrl)) {
          const without = prev.filter((u) => u !== res.url)
          return without.map((u) => (u === item.replaceUrl ? res.url : u))
        }
        if (prev.includes(res.url)) {
          setNotice(`"${item.name}" is the same photo as one already added, so it was skipped.`)
          return prev
        }
        return [res.url, ...prev] // newest upload becomes the Main photo
      })
      URL.revokeObjectURL(item.preview)
      filesRef.current.delete(item.key)
      setPending((prev) => prev.filter((p) => p.key !== item.key))
    } catch (err) {
      patchPending(item.key, { stage: 'error', error: err.message || 'Upload failed. Please try again.' })
    }
  }

  // Shared path for click-to-browse, drag-and-drop and Replace. Quick checks
  // here are only for friendly messages; the server re-validates every file.
  async function handleFiles(fileList, { replaceUrl } = {}) {
    const files = Array.from(fileList || [])
    if (!files.length) return
    setError('')
    setNotice('')
    const items = []
    for (const f of (replaceUrl ? files.slice(0, 1) : files)) {
      if (!isAcceptedImageFile(f)) { setError(`"${f.name}" isn't a supported image. Use JPG, PNG or WebP.`); continue }
      if (f.size > MAX_INPUT_IMAGE_BYTES) { setError(`"${f.name}" is too large. Please use a file under 30 MB.`); continue }
      // Ignore a file that is already in the queue (double drop / double click).
      const sig = `${f.name}|${f.size}|${f.lastModified}`
      if (pending.some((p) => p.sig === sig && p.stage !== 'error') || items.some((p) => p.sig === sig)) continue
      const key = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      filesRef.current.set(key, f)
      items.push({ key, sig, name: f.name, preview: URL.createObjectURL(f), stage: 'queued', progress: 0, error: '', replaceUrl })
    }
    if (!items.length) return
    setPending((prev) => [...items, ...prev])
    // One at a time keeps each request small and the progress meaningful.
    for (const it of items) await runUpload(it)
  }

  function dismissPending(key) {
    setPending((prev) => {
      const it = prev.find((p) => p.key === key)
      if (it) URL.revokeObjectURL(it.preview)
      return prev.filter((p) => p.key !== key)
    })
    filesRef.current.delete(key)
  }

  function startReplace(url) {
    replaceTargetRef.current = url
    replaceInputRef.current?.click()
  }
  function onReplaceFile(e) {
    const target = replaceTargetRef.current
    replaceTargetRef.current = null
    if (target && e.target.files?.length) handleFiles(e.target.files, { replaceUrl: target })
    e.target.value = ''
  }

  function onFiles(e) {
    handleFiles(e.target.files)
    e.target.value = '' // allow re-selecting the same file
  }
  function onDrop(e) {
    e.preventDefault()
    setDragOver(false)
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files)
  }
  function onDragOver(e) { e.preventDefault(); if (!dragOver) setDragOver(true) }
  function onDragLeave(e) { if (!e.currentTarget.contains(e.relatedTarget)) setDragOver(false) }

  function removeImage(url) {
    setImages((prev) => prev.filter((u) => u !== url))
  }

  // Move an image to the front so it becomes the main (card) photo.
  function makeMain(url) {
    setImages((prev) => [url, ...prev.filter((u) => u !== url)])
  }

  async function submit(e) {
    e.preventDefault()
    if (!form.category) {
      setError('Choose a category first.')
      document.getElementById('category')?.focus()
      return
    }
    const variantsReady = variantsStatus === 'ready' && variants
    if (variantsReady) {
      const v = validateAnyVariants(variants)
      if (v.form.length || Object.keys(v.rows).length) {
        setError('Please fix the Product Variants section first.')
        // Take the admin straight to the first combination that needs attention.
        const target = document.querySelector('[data-testid="variant-row"][data-problem="true"]') || document.getElementById('variants-title')
        target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        target?.querySelector?.('input[aria-invalid="true"]')?.focus?.({ preventScroll: true })
        return
      }
    }
    setSaving(true)
    setError('')
    const weight_kg = !weightTouched && suggestedWeight != null ? suggestedWeight : form.weight_kg
    const payload = { ...form, weight_kg, slug: form.slug || slugify(form.name), image_url: images, faqs }
    let id = savedId
    try {
      if (editing) await updateProduct(savedId, payload)
      else { const created = await createProduct(payload); id = created?.id; setSavedId(id || null) }
    } catch (err) {
      setError(err.message || 'Save failed')
      setSaving(false)
      return
    }
    // Variants are saved after the product (one all-or-nothing call). Skipped
    // when nothing in that section changed.
    if (variantsReady && id && JSON.stringify(variants) !== variantsBase.current) {
      try {
        const saved = await saveVariants(id, variants)
        variantsBase.current = JSON.stringify(saved)
        setVariants(saved)
      } catch (err) {
        setError(`The product was saved, but the variants were not: ${err.message || 'please try again.'}`)
        setSaving(false)
        return
      }
    }
    router.push('/admin/products')
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">{error}</p>}

      <div className="space-y-1.5">
        <Label htmlFor="name">Name</Label>
        <Input id="name" value={form.name} onChange={(e) => set('name', e.target.value)} required
          onBlur={() => { if (!form.slug) set('slug', slugify(form.name)) }} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="slug">Slug (URL)</Label>
          <Input id="slug" value={form.slug} onChange={(e) => set('slug', slugify(e.target.value))} placeholder="auto from name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="price">Price (৳)</Label>
          <Input id="price" type="number" min="0" step="1" value={form.price} onChange={(e) => set('price', e.target.value)} required />
        </div>
      </div>

      <div className="space-y-1.5 rounded-xl border border-dashed border-line bg-line/20 p-3">
        <Label htmlFor="production_cost">Production cost (৳) — private 🔒</Label>
        <Input id="production_cost" type="number" min="0" step="0.01" value={form.production_cost} onChange={(e) => set('production_cost', e.target.value)} placeholder="Your internal cost" />
        <p className="text-xs text-stone">Internal only — never shown on the website or sent to any visitor. For your own reference when orders come in.</p>
      </div>

      <div className="space-y-1.5 rounded-xl border border-dashed border-line bg-line/20 p-3">
        <Label htmlFor="model_source_url">3D model link — private 🔒</Label>
        <Input id="model_source_url" type="url" value={form.model_source_url} onChange={(e) => set('model_source_url', e.target.value)} placeholder="https://… link to the source 3D model file" />
        {form.model_source_url?.trim() && (
          <a href={form.model_source_url.trim()} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-clay hover:underline">
            Open / download model ↗
          </a>
        )}
        <p className="text-xs text-stone">Internal only — the link to where you got this 3D model, so you can open it later to download and print. Never shown anywhere on the website or to any visitor.</p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <Textarea id="description" value={form.description} onChange={(e) => set('description', e.target.value)} rows={5} />
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={generateBangla} disabled={bnState.busy || form.description.trim().length < 10}>
            {bnState.busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Translating to Bangla…{bnSecs > 2 ? ` ${bnSecs}s` : ''}</> : <><Sparkles className="h-4 w-4" /> {form.description_bn ? 'Rewrite Bangla from English' : 'Generate Bangla from English'}</>}
          </Button>
          {bnState.msg && <span className="text-xs text-[#2E8B54]">{bnState.msg}</span>}
          {bnState.err && <span className="text-xs text-destructive">{bnState.err}</span>}
        </div>
      </div>

      <details className="rounded-xl border border-line p-3" open={bnOpen} onToggle={(e) => setBnOpen(e.currentTarget.open)}>
        <summary className="cursor-pointer text-sm font-medium">বাংলা — Bangla name &amp; description <span className="font-normal text-stone">(optional)</span></summary>
        <div className="mt-3 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="name_bn">Name in Bangla</Label>
            <Input id="name_bn" lang="bn" value={form.name_bn} onChange={(e) => set('name_bn', e.target.value)} placeholder="যেমন: মানুষের খুলির মডেল" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description_bn">Description in Bangla</Label>
            <Textarea id="description_bn" lang="bn" value={form.description_bn} onChange={(e) => set('description_bn', e.target.value)} rows={4} />
          </div>
          <p className="text-xs text-stone">Shown on the Bangla site (/bn). Leave empty to show the English text there. Keep medical and technical terms accurate.</p>
        </div>
      </details>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="category">Category</Label>
          <Select id="category" required className="w-full rounded-lg" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value, extra_categories: f.extra_categories.filter((c) => c !== e.target.value) }))}>
            <option value="" disabled>Choose a category…</option>
            {pickable.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </Select>
          <p className="text-xs text-stone">Main category (breadcrumb, related products).</p>
        </div>
        <fieldset className="space-y-1.5 sm:col-span-2">
          <legend className="text-sm font-medium text-ink">Also show in</legend>
          <div className="flex flex-wrap gap-2 pt-1">
            {pickable.filter((c) => c.slug !== form.category).map((c) => {
              const on = form.extra_categories.includes(c.slug)
              return (
                <label key={c.slug} className={cn('inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors', on ? 'border-clay bg-clay/10 text-ink' : 'border-line text-stone hover:border-clay/40')}>
                  <input type="checkbox" className="accent-[rgb(var(--clay))]" checked={on}
                    onChange={() => set('extra_categories', on ? form.extra_categories.filter((x) => x !== c.slug) : [...form.extra_categories, c.slug])} />
                  {c.name}
                </label>
              )
            })}
          </div>
          <p className="text-xs text-stone">The product also appears on these category pages.</p>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="weight_kg">Weight (kg)</Label>
          <Input id="weight_kg" type="number" min="0" step="0.001"
            value={weightTouched || suggestedWeight == null ? form.weight_kg : suggestedWeight}
            onChange={(e) => { setWeightTouched(true); set('weight_kg', e.target.value) }}
            placeholder={suggestedWeight != null ? String(suggestedWeight) : '0.3'} />
          <p className="text-xs text-stone">
            Sets the delivery charge.{' '}
            {suggestedWeight != null && (
              <>From the price: {filamentGrams(form.price)} g filament + {PACKAGING_G} g packaging + {EXTRA_G} g{suggestedWeight === MIN_WEIGHT_KG && filamentGrams(form.price) + PACKAGING_G + EXTRA_G < 300 ? ' (minimum 0.3 kg)' : ''} = <span className="font-medium text-ink">{suggestedWeight} kg</span>
                {weightTouched && Number(form.weight_kg) !== suggestedWeight && (
                  <> · <button type="button" className="text-clay hover:underline" onClick={() => { setWeightTouched(false); set('weight_kg', suggestedWeight) }}>use this</button></>
                )}
              </>
            )}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tags">Tags (#hashtags or comma-separated)</Label>
          <Input id="tags" value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="#skull #anatomy #medical" />
          {parseTags(form.tags).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Tags that will be saved">
              {parseTags(form.tags).map((t) => <span key={t} className="rounded-full border border-line px-2 py-0.5 text-xs text-stone">#{t}</span>)}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-3">
          <Switch id="in_stock" checked={form.in_stock} onCheckedChange={(v) => set('in_stock', v)} />
          <Label htmlFor="in_stock">In stock (ready to print)</Label>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="is_popular" checked={form.is_popular} onCheckedChange={(v) => set('is_popular', v)} />
          <Label htmlFor="is_popular">Mark as popular (shows first)</Label>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="discount_percent">Discount (% off)</Label>
          <Input id="discount_percent" type="number" min="0" max="99" step="1" value={form.discount_percent} onChange={(e) => set('discount_percent', e.target.value)} placeholder="0" />
          <p className="text-xs text-stone">Leave 0 for no discount. e.g. 20 = 20% off.</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="review_url">Review video link (YouTube)</Label>
          <Input id="review_url" type="url" value={form.review_url} onChange={(e) => set('review_url', e.target.value)} placeholder="https://youtube.com/watch?v=…" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="extra_link">Custom link (URL)</Label>
          <Input id="extra_link" type="url" value={form.extra_link} onChange={(e) => set('extra_link', e.target.value)} placeholder="https://…" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="extra_link_label">Custom link label</Label>
          <Input id="extra_link_label" value={form.extra_link_label} onChange={(e) => set('extra_link_label', e.target.value)} placeholder="e.g. See 3D model" />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Images</Label>

        {(images.length > 0 || pending.length > 0) && (
          <div className="flex flex-wrap gap-3">
            {/* In-progress / failed uploads */}
            {pending.map((p) => (
              <div key={p.key} className={cn('relative h-24 w-24 overflow-hidden rounded-xl border', p.stage === 'error' ? 'border-destructive' : 'border-line')}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" className="h-full w-full object-cover opacity-50" />
                {p.stage === 'error' ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-ink/60 p-1 text-center">
                    <AlertCircle className="h-4 w-4 text-paper" />
                    <div className="flex gap-1">
                      <button type="button" onClick={() => runUpload(p)} className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-medium text-ink hover:bg-clay hover:text-paper">Retry</button>
                      <button type="button" onClick={() => dismissPending(p.key)} className="rounded-full bg-ink/80 px-2 py-0.5 text-[10px] font-medium text-paper">Dismiss</button>
                    </div>
                  </div>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-ink/35 px-2 text-paper">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-[10px] font-medium leading-tight">
                      {p.stage === 'queued' && 'Waiting…'}
                      {p.stage === 'preparing' && 'Preparing…'}
                      {p.stage === 'uploading' && `Uploading ${Math.round((p.progress || 0) * 100)}%`}
                      {p.stage === 'processing' && 'Optimising…'}
                    </span>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-paper/30">
                      <div className="h-full bg-clay transition-all" style={{ width: `${p.stage === 'processing' ? 100 : Math.round((p.progress || 0) * 100)}%` }} />
                    </div>
                  </div>
                )}
              </div>
            ))}
            {images.map((url, idx) => (
              <div key={url} className={`relative h-24 w-24 overflow-hidden rounded-xl border ${idx === 0 ? 'border-clay ring-2 ring-clay/40' : 'border-line'}`}>
                <ProductImage src={url} variant="card" alt="" sizes="96px" className="object-cover" />
                {idx === 0 ? (
                  <span className="absolute left-1 top-1 rounded-full bg-clay px-1.5 py-0.5 text-[10px] font-medium text-paper">Main</span>
                ) : (
                  <button type="button" onClick={() => makeMain(url)} aria-label="Set as main photo"
                    className="absolute left-1 top-1 rounded-full bg-ink/80 px-1.5 py-0.5 text-[10px] font-medium text-paper hover:bg-clay">
                    Set main
                  </button>
                )}
                <button type="button" onClick={() => removeImage(url)} aria-label="Remove image"
                  className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink/80 text-paper hover:bg-destructive">
                  <X className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => startReplace(url)} aria-label="Replace image" disabled={uploading}
                  className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded-full bg-ink/80 px-1.5 py-0.5 text-[10px] font-medium text-paper hover:bg-clay disabled:opacity-50">
                  <RefreshCw className="h-3 w-3" /> Replace
                </button>
              </div>
            ))}
          </div>
        )}
        <input ref={replaceInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onReplaceFile} />

        {/* Drag & drop zone (also click-to-browse). */}
        <label
          onDragEnter={onDragOver}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors',
            dragOver ? 'border-clay bg-clay/5 text-clay' : 'border-line text-stone hover:border-clay/50 hover:text-clay',
          )}
        >
          {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
          <span className="text-sm font-medium">{dragOver ? 'Drop image to upload' : 'Drag & drop images here, or click to browse'}</span>
          <span className="text-xs text-stone">JPG, PNG or WebP · up to 30&nbsp;MB · converted to optimised WebP automatically</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={onFiles} />
        </label>

        <div aria-live="polite" className="text-xs">
          {uploading ? (
            <p className="flex items-center gap-1.5 text-clay"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Processing {busyCount} image{busyCount === 1 ? '' : 's'}… please wait before saving.</p>
          ) : pending.length > 0 ? (
            <p className="flex items-center gap-1.5 text-destructive"><AlertCircle className="h-3.5 w-3.5" /> {pending.length} image{pending.length === 1 ? '' : 's'} failed: {pending[0].error} Retry or dismiss {pending.length === 1 ? 'it' : 'them'} before saving.</p>
          ) : images.length > 0 ? (
            <p className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" /> {images.length} image{images.length === 1 ? '' : 's'} ready. Click {editing ? 'Save changes' : 'Create product'} to keep them.</p>
          ) : null}
          {notice && <p className="mt-1 text-stone">{notice}</p>}
        </div>

        <p className="text-xs text-stone">The image marked <span className="font-medium text-clay">Main</span> is what shows on product cards. New uploads become the Main photo automatically. Use <span className="font-medium">Set main</span>, <span className="font-medium">Replace</span>, or <span className="font-medium">×</span> to remove.</p>
      </div>

      {variantsStatus === 'ready' && variants && (
        isSimpleVariants(variants) ? (
          <SimpleVariantsEditor value={variants} onChange={onVariantsChange} basePrice={form.price} onBasePriceChange={(p) => set('price', p)} productImages={images} />
        ) : (
          <ProductVariantsEditor value={variants} onChange={onVariantsChange} basePrice={form.price} productImages={images} />
        )
      )}
      {variantsStatus === 'loading' && initial?.id && (
        <p className="flex items-center gap-2 border-t border-line pt-6 text-xs text-stone"><Loader2 className="h-4 w-4 animate-spin" /> Loading variants…</p>
      )}

      <div className="space-y-3 border-t border-line pt-6">
        <div className="flex items-center justify-between">
          <Label>FAQs (collapsible section on the product page)</Label>
          <Button type="button" variant="ghost" size="sm" onClick={() => setFaqs((p) => [...p, { q: '', a: '' }])}>
            <Plus className="h-4 w-4" /> Add FAQ
          </Button>
        </div>
        {faqs.length === 0 && (
          <p className="text-xs text-stone">No FAQs yet. Add question/answer pairs — only the questions show, and they expand on click.</p>
        )}
        {faqs.map((f, idx) => (
          <div key={idx} className="space-y-2 rounded-xl border border-line p-3">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Question (headline)"
                value={f.q}
                onChange={(e) => setFaqs((p) => p.map((x, i) => (i === idx ? { ...x, q: e.target.value } : x)))}
              />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove FAQ" onClick={() => setFaqs((p) => p.filter((_, i) => i !== idx))}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <Textarea
              placeholder="Answer"
              rows={2}
              value={f.a}
              onChange={(e) => setFaqs((p) => p.map((x, i) => (i === idx ? { ...x, a: e.target.value } : x)))}
            />
          </div>
        ))}
      </div>

      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive" role="alert" data-testid="form-error-bottom">{error}</p>}
      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={saving || pending.length > 0}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create product'}</Button>
        <Button type="button" variant="ghost" onClick={() => router.push('/admin/products')}>Cancel</Button>
      </div>
    </form>
  )
}
