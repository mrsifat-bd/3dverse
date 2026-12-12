'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, lerp } from '../lib'

// STEP 05 — Quality check. Inspection, not certification: no badges, no
// numbers, no claims.
//   0.00-0.12 the finished piece arrives on an inspection turntable
//   0.12-0.42 a scan plane passes over it; height and width guides draw in
//   0.42-0.75 inspection points light up one after another
//   0.75-0.90 a check mark confirms the inspection
//   0.90-1.00 final highlight
const S = 0.8

function inspectionPoints(geometry) {
  // A few recognisable spots on the model surface: top, both brows, cheek, chin.
  const pos = geometry.attributes.position
  const v = new THREE.Vector3()
  const best = { top: null, browL: null, browR: null, cheek: null, chin: null }
  const score = { top: -1e9, browL: -1e9, browR: -1e9, cheek: -1e9, chin: -1e9 }
  for (let i = 0; i < pos.count; i += 3) {
    v.fromBufferAttribute(pos, i)
    const s = {
      top: v.y,
      browL: v.z * 2 - Math.abs(v.y - 0.62) * 3 - Math.abs(v.x - 0.13) * 3,
      browR: v.z * 2 - Math.abs(v.y - 0.62) * 3 - Math.abs(v.x + 0.13) * 3,
      cheek: v.x * 2 - Math.abs(v.y - 0.42) * 3,
      chin: v.z * 1.5 - v.y * 2 - Math.abs(v.x) * 3,
    }
    for (const k in s) if (s[k] > score[k]) { score[k] = s[k]; best[k] = v.clone() }
  }
  return Object.values(best).filter(Boolean)
}

export default function InspectScene({ index, progress, skull }) {
  const root = useRef()
  const spin = useRef()
  const scan = useRef()
  const hLine = useRef()
  const wLine = useRef()
  const dots = useRef([])
  const check = useRef()
  const key = useRef()

  const points = useMemo(() => inspectionPoints(skull.geometry), [skull])
  const geo = useMemo(() => {
    const tickCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.07, 0, 0), new THREE.Vector3(-0.02, -0.05, 0), new THREE.Vector3(0.08, 0.055, 0)], false, 'catmullrom', 0)
    const dim = (len) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, len, 0, -0.03, 0, 0, 0.03, 0, 0, -0.03, len, 0, 0.03, len, 0], 3))
      return g
    }
    return {
      table: new THREE.CylinderGeometry(0.62, 0.66, 0.05, 48),
      tableRing: new THREE.TorusGeometry(0.64, 0.006, 8, 64),
      scan: new THREE.CircleGeometry(0.62, 48),
      dot: new THREE.SphereGeometry(0.016, 12, 12),
      halo: new THREE.TorusGeometry(0.035, 0.004, 8, 32),
      ring: new THREE.TorusGeometry(0.11, 0.012, 12, 48),
      tick: new THREE.TubeGeometry(tickCurve, 24, 0.012, 8, false),
      hDim: dim(S),
      wDim: dim(0.712 * S),
    }
  }, [])
  const mats = useMemo(() => ({
    piece: new THREE.MeshStandardMaterial({ color: C.bone, roughness: 0.45, emissive: C.clay, emissiveIntensity: 0 }),
    table: new THREE.MeshStandardMaterial({ color: '#23201c', roughness: 0.4, metalness: 0.4 }),
    tableRing: new THREE.MeshBasicMaterial({ color: C.clay }),
    scan: new THREE.MeshBasicMaterial({ color: C.clayLight, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
    dim: new THREE.LineBasicMaterial({ color: C.clayLight, transparent: true }),
    dotIdle: new THREE.MeshStandardMaterial({ color: C.clay, emissive: C.clay, emissiveIntensity: 0.6 }),
    ok: new THREE.MeshStandardMaterial({ color: C.ok, emissive: C.ok, emissiveIntensity: 0.7 }),
  }), [])
  mats.scan.userData.noDepth = true
  useEffect(() => () => { Object.values(geo).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()) }, [geo, mats])

  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    spin.current.rotation.y = lerp(-0.6, 1.6, p)
    spin.current.position.y = 0.05 + lerp(0.12, 0, sr(p, 0, 0.12))

    const sc = sr(p, 0.12, 0.42)
    scan.current.position.y = 0.05 + lerp(1.0, 0.02, sc) * S
    scan.current.visible = sc > 0.001 && sc < 0.999
    const d = sr(p, 0.18, 0.4)
    hLine.current.scale.y = Math.max(0.001, d)
    wLine.current.scale.y = Math.max(0.001, d)
    mats.dim.userData.base = 1 - sr(p, 0.85, 0.95) * 0.6

    dots.current.forEach((dot, k) => {
      if (!dot) return
      const t = sr(p, 0.42 + k * 0.06, 0.48 + k * 0.06)
      dot.scale.setScalar(Math.max(0.001, sr(p, 0.36 + k * 0.03, 0.42 + k * 0.03)))
      dot.children[0].material = t > 0.5 ? mats.ok : mats.dotIdle
      dot.children[1].material = t > 0.5 ? mats.ok : mats.dotIdle
      dot.children[1].scale.setScalar(1 + t * 0.8)
    })

    const c = sr(p, 0.75, 0.86)
    check.current.scale.setScalar(Math.max(0.001, c))
    check.current.position.y = 1.0 + (1 - c) * 0.1
    check.current.rotation.y = (1 - c) * 1.5
    mats.piece.emissiveIntensity = 0.18 * sr(p, 0.9, 1)
    key.current.intensity = 5 * sr(p, 0.88, 1)
    fadeTree(root.current, w)
  })

  return (
    <group ref={root}>
      <mesh geometry={geo.table} material={mats.table} position-y={0.025} />
      <mesh geometry={geo.tableRing} material={mats.tableRing} position-y={0.051} rotation-x={Math.PI / 2} />
      <group ref={spin}>
        <group scale={S}>
          <mesh geometry={skull.geometry} material={mats.piece} />
          {points.map((pt, k) => (
            <group key={k} ref={(el) => { dots.current[k] = el }} position={pt}>
              <mesh geometry={geo.dot} material={mats.dotIdle} />
              <mesh geometry={geo.halo} material={mats.dotIdle} />
            </group>
          ))}
        </group>
      </group>
      <mesh ref={scan} geometry={geo.scan} material={mats.scan} rotation-x={-Math.PI / 2} />
      <lineSegments ref={hLine} geometry={geo.hDim} material={mats.dim} position={[0.55, 0.05, 0]} />
      <lineSegments ref={wLine} geometry={geo.wDim} material={mats.dim} position={[-0.712 * S / 2, 0.06, 0.62]} rotation-z={-Math.PI / 2} />
      <group ref={check} position={[0, 1.0, 0]}>
        <mesh geometry={geo.ring} material={mats.ok} />
        <mesh geometry={geo.tick} material={mats.ok} />
      </group>
      <pointLight ref={key} color="#fff4e6" intensity={0} distance={4} position={[1.2, 1.5, 1.6]} />
    </group>
  )
}
