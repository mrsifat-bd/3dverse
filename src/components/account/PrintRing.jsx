'use client'
import { useRef, useState } from 'react'
import { Camera } from 'lucide-react'

const BEADS = 30
const TAIL = 10

// The profile photo inside a ring of "printed" beads.
// state: 'intro' (ring is laid once) | 'idle' | 'printing' (uploading) | 'done'
// Click, Enter/Space or drop an image on it to pick a new photo.
export default function PrintRing({ src, initials, alt, state = 'idle', busy = false, onFile, label, dropLabel }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)

  function pick() { if (!busy) input.current?.click() }
  function onDrop(e) {
    e.preventDefault(); setOver(false)
    const f = e.dataTransfer?.files?.[0]
    if (f && !busy) onFile?.(f)
  }

  return (
    <div
      className={`pr${over ? ' pr-drop' : ''}`}
      data-state={state}
      data-testid="print-ring"
      onDragOver={(e) => { e.preventDefault(); if (!busy) setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <div className="pr-beads" aria-hidden="true">
        {Array.from({ length: BEADS }, (_, i) => (
          <span key={i} className="pr-slot" style={{ '--a': `${i * (360 / BEADS)}deg` }}>
            <span className="pr-bead" style={{ '--i': i }} />
          </span>
        ))}
      </div>
      <div className="pr-nozzle" aria-hidden="true">
        {Array.from({ length: TAIL }, (_, i) => (
          <span key={i} className="pr-tail" style={{ '--a': `${-(i + 1) * (360 / BEADS)}deg` }}>
            <span style={{ '--o': (1 - i / TAIL).toFixed(2) }} />
          </span>
        ))}
      </div>
      <div className="pr-face" data-busy={busy ? 'true' : 'false'}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob: previews and storage URLs
          <img src={src} alt={alt} />
        ) : (
          <span className="grid h-full w-full place-items-center font-display text-2xl font-semibold text-clay">{initials}</span>
        )}
      </div>
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-disabled={busy || undefined}
        className="pr-pick"
        onClick={pick}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } }}
      >
        <span className="pr-cam rounded-full">
          <span className="flex flex-col items-center gap-1 text-[11px] font-medium">
            <Camera className="h-5 w-5" aria-hidden="true" />
            {over ? dropLabel : null}
          </span>
        </span>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="avatar-input"
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile?.(f) }}
        disabled={busy}
      />
    </div>
  )
}
