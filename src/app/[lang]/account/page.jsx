'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { UserRound, MapPin, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { useT, useLang, useLocalizedRouter } from '@/i18n/client'
import { useAuth, signOut } from '@/hooks/useAuth'
import { useWishlist } from '@/components/WishlistProvider'
import { getMyProfile, updateMyProfile, uploadAvatar } from '@/lib/profile'
import { getMyOrders } from '@/lib/orders'
import { EMPTY_PROFILE, profileToForm, cleanForm, isDirty, phoneState, canSave, accountStats, initialsFor } from '@/lib/profileForm'
import AccountNav from '@/components/account/AccountNav'
import MakerCard from '@/components/account/MakerCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import '@/components/account/account.css'

const rise = (i) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: 0.06 * i } })

export default function AccountPage() {
  const { user, loading } = useAuth()
  const router = useLocalizedRouter()
  const t = useT()
  const lang = useLang()
  const wishlist = useWishlist()

  const [savedForm, setSavedForm] = useState(EMPTY_PROFILE)
  const [form, setForm] = useState(EMPTY_PROFILE)
  const [ready, setReady] = useState(false)
  const [orders, setOrders] = useState(null)
  const [saving, setSaving] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const [error, setError] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)

  const [avatarUrl, setAvatarUrl] = useState('')
  const [preview, setPreview] = useState('')
  const [uploading, setUploading] = useState(false)
  const [ringState, setRingState] = useState('idle')
  const [photoMsg, setPhotoMsg] = useState(null) // { kind, text }
  const flashTimer = useRef(0)

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/account')
  }, [loading, user, router])

  useEffect(() => {
    if (!user) return
    let live = true
    getMyProfile().then(({ profile }) => {
      if (!live) return
      const f = profileToForm(profile)
      setSavedForm(f); setForm(f)
      setAvatarUrl(profile?.avatar_url || '')
      setReady(true); setRingState('intro')
    }).catch(() => { if (live) { setReady(true); setRingState('intro') } })
    getMyOrders().then((o) => live && setOrders(o)).catch(() => live && setOrders([]))
    return () => { live = false }
  }, [user])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => clearTimeout(flashTimer.current), [])

  const dirty = ready && isDirty(form, savedForm)
  const phone = phoneState(form.phone, { touched: phoneTouched })
  const valid = canSave(form)

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const stats = useMemo(() => (orders ? accountStats(orders, wishlist?.ids) : null), [orders, wishlist?.ids])
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setSavedFlash(false); setError('') }

  async function onPhoto(file) {
    if (uploading) return
    setPhotoMsg(null)
    if (!file?.type?.startsWith('image/')) { setPhotoMsg({ kind: 'error', text: t('account.photoFailed') }); return }
    const local = URL.createObjectURL(file)
    setPreview(local); setUploading(true); setRingState('printing')
    try {
      const url = await uploadAvatar(file)
      setAvatarUrl(url)
      setRingState('done')
      setPhotoMsg({ kind: 'ok', text: t('account.photoUpdated') })
    } catch {
      setRingState('idle')
      setPhotoMsg({ kind: 'error', text: t('account.photoFailed') })
    } finally {
      setUploading(false); setPreview('')
    }
  }

  async function save(e) {
    e?.preventDefault()
    setPhoneTouched(true)
    if (!dirty || saving || !valid) return
    setSaving(true); setError(''); setSavedFlash(false)
    try {
      const clean = await updateMyProfile(cleanForm(form))
      setSavedForm(clean); setForm(clean)
      setSavedFlash(true)
      clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(() => setSavedFlash(false), 2600)
    } catch { setError(t('account.saveFailed')) } finally { setSaving(false) }
  }

  function discard() { setForm(savedForm); setPhoneTouched(false); setError('') }

  if (loading || !user) {
    return (
      <div className="container py-12" aria-busy="true">
        <p className="flex items-center gap-2 text-stone"><Loader2 className="h-5 w-5 animate-spin" /> {t('common.loading')}</p>
      </div>
    )
  }

  const name = form.full_name.trim() || savedForm.full_name || user.email?.split('@')[0] || ''
  const showBar = dirty || savedFlash || Boolean(error)

  return (
    <div className={`container py-10 sm:py-12 ${showBar ? 'pb-44 md:pb-12' : ''}`}>
      <m.h1 {...rise(0)} className="font-display text-3xl font-semibold text-ink sm:text-4xl">{t('account.title')}</m.h1>
      <m.p {...rise(1)} className="mt-1 text-sm text-stone">{t('account.lead')}</m.p>

      <div className="mt-6 grid gap-6 md:mt-8 md:grid-cols-[230px_minmax(0,1fr)] md:gap-8">
        <AccountNav active="profile" onSignOut={() => { signOut().then(() => router.push('/')) }} />

        <div className="min-w-0 space-y-5">
          <m.div {...rise(2)}>
            <MakerCard
              t={t}
              lang={lang}
              user={user}
              name={name}
              initials={initialsFor(form.full_name, user.email)}
              avatar={preview || avatarUrl}
              ringState={ringState}
              uploading={uploading}
              onPhoto={onPhoto}
              stats={stats}
            />
            <AnimatePresence>
              {photoMsg && (
                <m.p
                  key={photoMsg.text}
                  initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  role={photoMsg.kind === 'error' ? 'alert' : 'status'}
                  className={`mt-2 px-1 text-sm ${photoMsg.kind === 'error' ? 'text-destructive' : 'text-[#5B8A5B]'}`}
                >
                  {photoMsg.text}
                </m.p>
              )}
            </AnimatePresence>
          </m.div>

          <form onSubmit={save} noValidate className="space-y-5" data-testid="profile-form">
            <m.section {...rise(3)} className="pf-section rounded-2xl border border-line bg-paper p-5 sm:p-6" aria-labelledby="pf-personal">
              <div className="flex items-start gap-3">
                <span className="pf-section-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-clay/10 text-clay"><UserRound className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <h2 id="pf-personal" className="font-display text-lg font-semibold text-ink">{t('account.personalTitle')}</h2>
                  <p className="text-sm text-stone">{t('account.personalText')}</p>
                </div>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="name">{t('form.fullName')}</Label>
                  <Input id="name" autoComplete="name" value={form.full_name} disabled={!ready} onChange={(e) => set('full_name', e.target.value)} placeholder={t('account.namePlaceholder')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">{t('form.phone')}</Label>
                  <div className="relative">
                    <Input
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={15}
                      value={form.phone}
                      disabled={!ready}
                      onChange={(e) => set('phone', e.target.value)}
                      onBlur={() => setPhoneTouched(true)}
                      placeholder="01XXXXXXXXX"
                      aria-invalid={phone === 'invalid' || undefined}
                      aria-describedby="phone-help"
                      className={`pr-10 ${phone === 'invalid' ? 'border-destructive focus-visible:ring-destructive/40' : ''}`}
                    />
                    <AnimatePresence>
                      {phone === 'valid' && (
                        <m.span key="ok" initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }} className="absolute right-3 top-1/2 -mt-2.5 text-[#5B8A5B]" data-testid="phone-ok">
                          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                        </m.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <p id="phone-help" className={`text-xs ${phone === 'invalid' ? 'text-destructive' : 'text-stone'}`} role={phone === 'invalid' ? 'alert' : undefined}>
                    {phone === 'invalid' ? t('account.phoneInvalid') : t('account.phoneHint')}
                  </p>
                </div>
              </div>
            </m.section>

            <m.section {...rise(4)} className="pf-section rounded-2xl border border-line bg-paper p-5 sm:p-6" aria-labelledby="pf-delivery">
              <div className="flex items-start gap-3">
                <span className="pf-section-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-clay/10 text-clay"><MapPin className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <h2 id="pf-delivery" className="font-display text-lg font-semibold text-ink">{t('account.deliveryTitle')}</h2>
                  <p className="text-sm text-stone">{t('account.deliveryText')}</p>
                </div>
              </div>
              <div className="mt-5 space-y-1.5">
                <Label htmlFor="addr">{t('account.defaultAddress')}</Label>
                <Textarea id="addr" rows={3} autoComplete="street-address" value={form.default_address} disabled={!ready} onChange={(e) => set('default_address', e.target.value)} placeholder={t('account.addressPlaceholder')} />
              </div>
            </m.section>

            {/* Save bar: rises when something changed, stays in view while scrolling. */}
            {/* Phone: fixed near the screen bottom, above the WhatsApp and back-to-top buttons. Desktop: sticks to the bottom of the form column. */}
            <div className="fixed inset-x-3 bottom-[5.25rem] z-30 md:sticky md:inset-x-auto md:bottom-4 md:z-20">
              <AnimatePresence>
                {showBar && (
                  <m.div
                    key="bar"
                    initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
                    transition={{ duration: 0.28 }}
                    className="flex items-center gap-2 rounded-2xl border border-line bg-paper/95 p-2.5 pl-4 shadow-lg shadow-ink/10 backdrop-blur sm:gap-3 sm:p-3 sm:pl-4"
                    data-testid="save-bar"
                  >
                    <p className="mr-auto flex min-w-0 items-center gap-2 text-[13px] sm:text-sm" aria-live="polite">
                      {error ? (
                        <span role="alert" className="flex items-center gap-2 text-destructive"><AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}</span>
                      ) : savedFlash && !dirty ? (
                        <span role="status" className="flex items-center gap-2 font-medium text-[#5B8A5B]">
                          <svg className="pf-tick h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" /><path d="M7 12.5l3.2 3.2L17 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          {t('account.saved')}
                        </span>
                      ) : (
                        <span className="flex min-w-0 items-center gap-2 text-ink"><span className="h-2 w-2 shrink-0 rounded-full bg-clay" aria-hidden="true" /> <span className="truncate sm:hidden">{t('account.unsavedShort')}</span><span className="hidden truncate sm:inline">{t('account.unsaved')}</span></span>
                      )}
                    </p>
                    {dirty && (
                      <>
                        <Button type="button" variant="outline" size="sm" className="shrink-0 sm:h-11 sm:px-6" onClick={discard} disabled={saving}>{t('account.discard')}</Button>
                        <Button type="submit" size="sm" className="shrink-0 sm:h-11 sm:px-6" disabled={saving || !valid}>{saving ? t('account.saving') : t('account.save')}</Button>
                      </>
                    )}
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
