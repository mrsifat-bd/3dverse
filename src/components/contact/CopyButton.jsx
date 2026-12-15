'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

// Copies a phone number or email address, with a short "Copied" confirmation.
export default function CopyButton({ value, label, copiedLabel }) {
  const [done, setDone] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setDone(true)
      setTimeout(() => setDone(false), 1800)
    } catch {
      setDone(false)
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-medium text-stone transition-colors hover:border-clay/40 hover:text-clay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-clay/50"
      aria-label={`${done ? copiedLabel : label}: ${value}`}
    >
      {done ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      <span aria-live="polite">{done ? copiedLabel : label}</span>
    </button>
  )
}
