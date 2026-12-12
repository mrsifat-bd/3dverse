'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, lerp } from '../lib'

// STEP 01 — Order confirmation. Illustrative only: the "order card" holds
// abstract rows (no names, IDs or prices).
//   0.00-0.20 the product appears as a dark silhouette
//   0.12-0.35 a dimensional order card slides in
//   0.35-0.62 the card's rows fill in one by one
//   0.62-0.80 a confirmation ring and tick switch on
//   0.80-1.00 the card folds into the product, which moves to centre stage
//             (where step 02 picks it up as a wireframe)
function roundedRect(w, h, r) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2 + r, -h / 2)
  s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
  return s
}

export default function OrderScene({ index, progress, skull }) {
  const root = useRef()
  const product = useRef()
  const card = useRef()
  const header = useRef()
  const rows = useRef([])
  const ring = useRef()
  const tick = useRef()
  const glow = useRef()

  const geo = useMemo(() => {
    const extrude = (w, h, r, d) => new THREE.ExtrudeGeometry(roundedRect(w, h, r), { depth: d, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 })
    const tickCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.045, 0, 0), new THREE.Vector3(-0.012, -0.032, 0), new THREE.Vector3(0.05, 0.035, 0)], false, 'catmullrom', 0)
    return {
      card: extrude(0.92, 1.08, 0.07, 0.035),
      edge: extrude(0.96, 1.12, 0.09, 0.01),
      bar: new THREE.BoxGeometry(1, 1, 0.012),
      icon: extrude(0.085, 0.085, 0.02, 0.01),
      ring: new THREE.TorusGeometry(0.085, 0.011, 12, 48),
      tick: new THREE.TubeGeometry(tickCurve, 24, 0.011, 8, false),
    }
  }, [])
  const mats = useMemo(() => ({
    silhouette: new THREE.MeshStandardMaterial({ color: '#3a332b', roughness: 0.85, metalness: 0.1, emissive: C.clay, emissiveIntensity: 0.06 }),
    card: new THREE.MeshStandardMaterial({ color: '#25211c', roughness: 0.55, metalness: 0.25 }),
    edge: new THREE.MeshBasicMaterial({ color: C.clay, transparent: true, opacity: 0.55 }),
    header: new THREE.MeshStandardMaterial({ color: C.clay, emissive: C.clay, emissiveIntensity: 0.35 }),
    row: new THREE.MeshStandardMaterial({ color: '#d6cdbf', roughness: 0.7 }),
    rowDim: new THREE.MeshStandardMaterial({ color: '#7d7468', roughness: 0.8 }),
    icon: new THREE.MeshStandardMaterial({ color: C.clayLight, emissive: C.clay, emissiveIntensity: 0.2 }),
    ok: new THREE.MeshStandardMaterial({ color: C.ok, emissive: C.ok, emissiveIntensity: 0.6 }),
  }), [])
  useEffect(() => () => { Object.values(geo).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()) }, [geo, mats])

  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)
    const out = sr(p, 0.8, 1)

    // Product silhouette rises in, then moves to centre at the end.
    const inP = sr(p, 0, 0.2)
    product.current.position.set(lerp(-0.55, 0, out), lerp(-0.25, 0, inP), lerp(0, 0, out))
    product.current.scale.setScalar(lerp(0.72, 1, out))
    product.current.rotation.y = lerp(0.5, 0.15, inP) - out * 0.85
    mats.silhouette.emissiveIntensity = 0.06 + 0.2 * sr(p, 0.62, 0.8) * (1 - out)

    // Card slides in, then folds into the product.
    const cardIn = sr(p, 0.12, 0.35)
    card.current.position.set(lerp(1.3, 0.42, cardIn) + lerp(0, -0.97, out), lerp(0.5, 0.52, cardIn) - out * 0.05, lerp(-0.3, 0, cardIn))
    card.current.rotation.y = lerp(-0.9, -0.22, cardIn) + out * 0.6
    card.current.scale.setScalar(Math.max(0.001, cardIn * (1 - out * 0.92)))
    header.current.scale.x = Math.max(0.001, sr(p, 0.3, 0.38))
    rows.current.forEach((r, k) => {
      if (!r) return
      const t = sr(p, 0.38 + k * 0.07, 0.46 + k * 0.07)
      r.scale.x = Math.max(0.001, t)
    })
    const ringT = sr(p, 0.62, 0.72)
    ring.current.scale.setScalar(Math.max(0.001, ringT))
    ring.current.rotation.z = (1 - ringT) * 2.4
    tick.current.scale.setScalar(Math.max(0.001, sr(p, 0.7, 0.78)))
    glow.current.intensity = 3 * sr(p, 0.66, 0.8) * (1 - out)
    fadeTree(root.current, w)
  })

  const rowSpec = [0.32, 0.12, -0.08]
  return (
    <group ref={root}>
      <group ref={product}>
        <mesh geometry={skull.geometry} material={mats.silhouette} />
      </group>
      <group ref={card}>
        <mesh geometry={geo.edge} material={mats.edge} position-z={-0.012} />
        <mesh geometry={geo.card} material={mats.card} />
        <group position-z={0.05}>
          <mesh ref={header} geometry={geo.bar} material={mats.header} position={[-0.16, 0.42, 0]} scale={[0.36, 0.045, 1]} />
          {rowSpec.map((y, k) => (
            <group key={k} ref={(el) => { rows.current[k] = el }} position={[-0.36, y, 0]}>
              <mesh geometry={geo.icon} material={mats.icon} position={[0.04, 0, 0]} />
              <mesh geometry={geo.bar} material={mats.row} position={[0.38, 0.018, 0]} scale={[0.5, 0.032, 1]} />
              <mesh geometry={geo.bar} material={mats.rowDim} position={[0.32, -0.032, 0]} scale={[0.38, 0.024, 1]} />
            </group>
          ))}
          <group position={[0, -0.33, 0.01]}>
            <mesh ref={ring} geometry={geo.ring} material={mats.ok} />
            <mesh ref={tick} geometry={geo.tick} material={mats.ok} />
          </group>
        </group>
        <pointLight ref={glow} color={C.ok} intensity={0} distance={1.6} position={[0, -0.3, 0.4]} />
      </group>
    </group>
  )
}
