'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, lerp, withLayerLines } from '../lib'
import { sliceLines } from '../useSkull'

// STEP 04 — Post-processing: raw print -> finished product.
//   0.00-0.15 the fresh print (rough, visible layer lines) on its supports
//   0.15-0.25 the support structures are highlighted
//   0.25-0.50 supports come away, one after another
//   0.50-0.78 the surface smooths: layer lines fade, the finish evens out
//   0.78-0.95 a finishing pass sweeps over the piece
//   0.95-1.00 the finished product
const S = 0.86
const LIFT = 0.05 // the print sits on its supports

function supportPoints(geometry) {
  // Cast rays straight up under the model: wherever they hit the model from
  // below, a support pillar is needed (like a slicer's "supports from bed").
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  const ray = new THREE.Raycaster()
  const bb = geometry.boundingBox
  const out = []
  const N = 9
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = lerp(bb.min.x * 0.85, bb.max.x * 0.85, (i + 0.5) / N)
    const z = lerp(bb.min.z * 0.9, bb.max.z * 0.9, (j + 0.5) / N)
    ray.set(new THREE.Vector3(x, -1, z), new THREE.Vector3(0, 1, 0))
    const hit = ray.intersectObject(mesh, false)[0]
    if (hit) out.push([x, z, hit.point.y])
  }
  mesh.material.dispose()
  return out.slice(0, 70)
}

export default function FinishScene({ index, progress, skull }) {
  const root = useRef()
  const spin = useRef()
  const pillars = useRef()
  const sweep = useRef()
  const sheen = useRef()

  const lineGeoms = useMemo(() => skull.slices.map(sliceLines), [skull])
  const supports = useMemo(() => supportPoints(skull.geometry), [skull])
  const geo = useMemo(() => ({ pillar: new THREE.BoxGeometry(0.012, 1, 0.012), ring: new THREE.TorusGeometry(0.5, 0.008, 8, 64) }), [])
  const mats = useMemo(() => ({
    print: withLayerLines(new THREE.MeshStandardMaterial({ color: C.raw.clone(), roughness: 0.62, metalness: 0, vertexColors: true })),
    lines: new THREE.LineBasicMaterial({ color: '#8a7a63', transparent: true, opacity: 0.55 }),
    pillar: new THREE.MeshStandardMaterial({ color: '#cdbfa6', roughness: 0.9, transparent: true }),
    sweep: new THREE.MeshBasicMaterial({ color: C.clayLight, transparent: true, opacity: 0.9 }),
  }), [])
  useEffect(() => () => {
    lineGeoms.forEach((g) => g.dispose()); Object.values(geo).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose())
  }, [lineGeoms, geo, mats])

  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const v = useMemo(() => new THREE.Vector3(), [])
  const sc = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    spin.current.rotation.y = lerp(0.9, -0.35, p)
    // Supports: highlighted, then removed one by one (drop + shrink).
    const hi = sr(p, 0.15, 0.25)
    mats.pillar.color.set('#cdbfa6').lerp(C.clayLight, hi * (1 - sr(p, 0.3, 0.5)))
    const n = supports.length
    supports.forEach(([x, z, y], k) => {
      const t = sr(p, 0.25 + (k / n) * 0.2, 0.3 + (k / n) * 0.2)
      const len = y + LIFT
      v.set(x, (len / 2 - LIFT) - t * 0.25, z)
      sc.set(Math.max(0.001, 1 - t), Math.max(0.001, len * (1 - t)), Math.max(0.001, 1 - t))
      m4.compose(v, q, sc)
      pillars.current.setMatrixAt(k, m4)
    })
    pillars.current.instanceMatrix.needsUpdate = true
    mats.pillar.userData.base = 1 - sr(p, 0.42, 0.52)

    // Lift settles once the supports are gone.
    spin.current.position.y = lerp(LIFT * S, 0, sr(p, 0.45, 0.55))

    // Surface: layer lines fade, colour/roughness even out.
    const smoothT = sr(p, 0.5, 0.78)
    mats.lines.userData.base = 0.16 * (1 - sr(p, 0.5, 0.62))
    mats.print.userData.layer.value = 1 - smoothT
    mats.print.roughness = lerp(0.62, 0.38, smoothT)
    mats.print.color.copy(C.raw).lerp(C.bone, smoothT)

    // Finishing pass: a ring sweeps top to bottom.
    const s = sr(p, 0.78, 0.95)
    sweep.current.visible = s > 0 && s < 1
    sweep.current.position.y = lerp(1.02, 0.02, s) * S
    mats.sweep.userData.base = Math.sin(s * Math.PI)
    sheen.current.intensity = 4 * sr(p, 0.85, 1)
    fadeTree(root.current, w)
  })

  return (
    <group ref={root}>
      <group ref={spin} scale={S}>
        <mesh geometry={skull.geometry} material={mats.print} />
        {lineGeoms.map((lg, l) => <lineSegments key={l} geometry={lg} material={mats.lines} position-y={skull.slices[l].y} scale={[1.006, 1, 1.006]} />)}
        <instancedMesh ref={pillars} args={[geo.pillar, mats.pillar, supports.length]} />
      </group>
      <mesh ref={sweep} geometry={geo.ring} material={mats.sweep} rotation-x={Math.PI / 2} />
      <pointLight ref={sheen} color="#fff1df" intensity={0} distance={4} position={[-1.2, 1.4, 1.4]} />
    </group>
  )
}
