'use client'
import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { STEPS, clamp01, sr, lerp } from './lib'

// One camera for the whole journey. Each step has a pose that can move with
// that step's progress; around each boundary the two poses are blended, so
// the camera glides from one scene into the next.
const v = (x, y, z) => new THREE.Vector3(x, y, z)
const POSES = [
  (p) => ({ pos: v(lerp(0.2, 0, p), 0.75, lerp(3.5, 3.1, p)), look: v(0, 0.5, 0) }), // order
  (p) => ({ pos: v(lerp(0.9, 0.35, p), lerp(0.95, 0.7, p), lerp(2.9, 2.05, sr(p, 0, 0.45)) + 0.35 * sr(p, 0.7, 1)), look: v(0, 0.5, 0) }), // design
  (p) => ({ pos: v(lerp(1.85, 1.3, p), lerp(1.35, 1.2, p), lerp(3.55, 3.15, p)), look: v(0, lerp(0.74, 0.68, p), 0) }), // print
  (p) => ({ pos: v(lerp(-0.9, -0.4, p), 0.8, lerp(2.4, 2.2, p)), look: v(0, 0.45, 0) }), // finish
  (p) => ({ pos: v(lerp(0.5, -0.2, p), lerp(0.95, 0.8, p), 2.5), look: v(0, 0.55, 0) }), // inspect
  (p) => { const t = sr(p, 0.58, 0.74); return { pos: v(lerp(0.25, 0.18, t), lerp(1.05, 3.25, t), lerp(2.5, 1.35, t)), look: v(lerp(0, 0.15, t), lerp(0.3, 0, t), lerp(0, -0.62, t)) } }, // delivery: packing, then the map of Bangladesh
]
const BLEND = 0.14

export default function CameraRig({ progress, mobile }) {
  const camera = useThree((s) => s.camera)
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3() }), [])
  useFrame(() => {
    const x = clamp01(progress.get()) * STEPS
    const i = Math.min(STEPS - 1, Math.floor(x))
    const p = x - i
    const a = POSES[i](clamp01(p))
    tmp.pos.copy(a.pos); tmp.look.copy(a.look)
    // Blend into the next pose near the end of a step / from the previous at the start.
    if (p > 1 - BLEND && i < STEPS - 1) {
      const b = POSES[i + 1](0); const t = sr(p, 1 - BLEND, 1) * 0.5
      tmp.pos.lerp(b.pos, t); tmp.look.lerp(b.look, t)
    } else if (p < BLEND && i > 0) {
      const b = POSES[i - 1](1); const t = (1 - sr(p, 0, BLEND)) * 0.5
      tmp.pos.lerp(b.pos, t); tmp.look.lerp(b.look, t)
    }
    // Phones: the stage is wide and short, step back a little.
    if (mobile) tmp.pos.sub(tmp.look).multiplyScalar(1.25).add(tmp.look)
    camera.position.copy(tmp.pos)
    camera.lookAt(tmp.look)
  })
  return null
}
