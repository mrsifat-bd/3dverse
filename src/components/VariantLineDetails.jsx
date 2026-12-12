'use client'
import { AlertCircle } from 'lucide-react'
import { useLang, useT } from '@/i18n/client'
import { optionLines } from '@/lib/variants'

// The chosen options of a variant cart line ("Size: 34 cm") and, when the
// database says it can't be bought any more, why.
export default function VariantLineDetails({ line, compact = false }) {
  const t = useT()
  const lang = useLang()
  if (!line?.variant_id) return null
  const lines = optionLines(line.options, lang)
  const problem = line.purchasable === false
    ? (line.gone || line.availability !== 'out_of_stock' ? t('variants.cartNotAvailable') : t('variants.cartOutOfStock'))
    : null
  return (
    <div className={compact ? 'mt-0.5' : 'mt-1'} data-testid="variant-line-details">
      {lines.length > 0 && <p className="text-xs text-stone">{lines.join(' · ')}</p>}
      {problem && (
        <p className="mt-1 flex items-start gap-1 text-xs font-medium text-destructive" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {problem}
        </p>
      )}
    </div>
  )
}
