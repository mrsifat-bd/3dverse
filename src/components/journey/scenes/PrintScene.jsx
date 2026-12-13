'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, range, lerp, withLayerLines } from '../lib'
import { sliceLines } from '../useSkull'

// STEP 03 — Production (FDM printing). A light, recognisable printer: frame,
// heated bed, gantry, print head with nozzle, filament from a spool. The
// object's height follows the scroll; the nozzle traces the real outline of
// the layer being printed (the same slices as step 02).
//   0.00-0.12 printer and empty bed appear
//   0.12-0.88 printing, layer by layer (height = scroll)
//   0.88-1.00 head parks, the finished print is lit
const S = 0.62 // object scale on the bed
const BED = 0.16 // bed top height

export default function PrintScene({ index, progress, skull }) {
  const root = useRef()
  const gantry = useRef()
  const head = useRef()
  const layerLine = useRef()
  const filament = useRef()
  const hot = useRef()
  const { gl } = useThree()

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), BED), [])
  const lineGeoms = useMemo(() => skull.slices.map(sliceLines), [skull])
  const geo = useMemo(() => {
    const fil = new THREE.BufferGeometry()
    fil.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3))
    const grid = []
    for (let k = -6; k <= 6; k++) { const t = k * 0.1; grid.push(-0.6, 0, t, 0.6, 0, t, t, 0, -0.55, t, 0, 0.55) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3))
    return {
      box: new THREE.BoxGeometry(1, 1, 1),
      nozzle: new THREE.CylinderGeometry(0.028, 0.006, 0.07, 16),
      spool: new THREE.TorusGeometry(0.15, 0.06, 12, 36),
      hub: new THREE.CylinderGeometry(0.07, 0.07, 0.13, 20),
      fil, grid: g,
    }
  }, [])
  const mats = useMemo(() => ({
    frame: new THREE.MeshStandardMaterial({ color: '#4a4640', roughness: 0.38, metalness: 0.75 }),
    rail: new THREE.MeshStandardMaterial({ color: C.steel, roughness: 0.35, metalness: 0.8 }),
    bed: new THREE.MeshStandardMaterial({ color: '#1f1d1a', roughness: 0.4, metalness: 0.3 }),
    bedEdge: new THREE.MeshStandardMaterial({ color: C.clay, emissive: C.clay, emissiveIntensity: 0.25 }),
    grid: new THREE.LineBasicMaterial({ color: '#4a433a', transparent: true, opacity: 0.6 }),
    head: new THREE.MeshStandardMaterial({ color: '#3a3631', roughness: 0.4, metalness: 0.5 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c79a4b', roughness: 0.3, metalness: 0.9 }),
    hot: new THREE.MeshStandardMaterial({ color: '#ff8a4c', emissive: '#ff6a2a', emissiveIntensity: 1.2 }),
    print: withLayerLines(new THREE.MeshStandardMaterial({ color: C.raw, roughness: 0.62, clippingPlanes: [plane], side: THREE.DoubleSide })),
    layer: new THREE.LineBasicMaterial({ color: C.clayLight, transparent: true }),
    spool: new THREE.MeshStandardMaterial({ color: '#d8cdbb', roughness: 0.6 }),
    fil: new THREE.LineBasicMaterial({ color: '#e7dccb', transparent: true }),
  }), [plane])
  useEffect(() => { gl.localClippingEnabled = true }, [gl])
  useEffect(() => () => {
    lineGeoms.forEach((g) => g.dispose()); Object.values(geo).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose())
  }, [lineGeoms, geo, mats])

  const spoolPos = useMemo(() => new THREE.Vector3(-0.98, 1.2, -0.42), [])
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), c: new THREE.Vector3(), q: new THREE.QuadraticBezierCurve3() }), [])

  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    const appear = sr(p, 0, 0.12)
    root.current.position.y = lerp(-0.08, 0, appear)
    const h = range(p, 0.12, 0.88) // printed fraction of the height
    const n = skull.slices.length
    const li = Math.min(n - 1, Math.floor(h * n))
    const within = h * n - Math.floor(h * n)
    plane.constant = BED + h * S
    mats.print.userData.base = h > 0.002 ? 1 : 0

    // Nozzle follows the outline of the current layer.
    const pts = skull.slices[li].points
    const park = sr(p, 0.88, 1)
    let nx = 0, nz = 0
    if (pts.length) { const k = Math.min(pts.length - 1, Math.floor(within * pts.length)); nx = pts[k][0] * S; nz = pts[k][1] * S }
    nx = lerp(nx, 0.45, park); nz = lerp(nz, -0.35, park)
    const ny = BED + h * S + 0.035 + park * 0.35
    head.current.position.set(nx, ny + 0.07, nz)
    gantry.current.position.set(0, ny + 0.14, nz)
    hot.current.intensity = (h > 0 && h < 1 ? 1.6 : 0.2) * (1 - park)

    // Glowing outline of the layer being printed.
    layerLine.current.geometry = lineGeoms[li]
    layerLine.current.position.y = BED + skull.slices[li].y * S
    layerLine.current.visible = h > 0.001 && h < 0.999
    mats.layer.userData.base = 1 - park

    // Filament: spool -> top of the head.
    tmp.a.set(nx, ny + 0.2, nz)
    tmp.c.set((spoolPos.x + nx) / 2, 1.75, nz / 2)
    tmp.q.v0.copy(spoolPos); tmp.q.v1.copy(tmp.c); tmp.q.v2.copy(tmp.a)
    const arr = filament.current.geometry.attributes.position
    for (let k = 0; k < 16; k++) { const v = tmp.q.getPoint(k / 15); arr.setXYZ(k, v.x, v.y, v.z) }
    arr.needsUpdate = true
    fadeTree(root.current, w)
  })

  const post = (x, z) => <mesh key={`${x}${z}`} geometry={geo.box} material={mats.frame} position={[x, 0.9, z]} scale={[0.036, 1.8, 0.036]} />
  return (
    <group ref={root}>
      {/* frame */}
      <mesh geometry={geo.box} material={mats.frame} position={[0, 0.05, 0]} scale={[1.7, 0.1, 1.45]} />
      {post(-0.82, -0.68)}{post(0.82, -0.68)}{post(-0.82, 0.68)}{post(0.82, 0.68)}
      <mesh geometry={geo.box} material={mats.frame} position={[0, 1.8, -0.68]} scale={[1.7, 0.05, 0.05]} />
      <mesh geometry={geo.box} material={mats.frame} position={[0, 1.8, 0.68]} scale={[1.7, 0.05, 0.05]} />
      <mesh geometry={geo.box} material={mats.rail} position={[-0.82, 1.8, 0]} scale={[0.05, 0.05, 1.4]} />
      <mesh geometry={geo.box} material={mats.rail} position={[0.82, 1.8, 0]} scale={[0.05, 0.05, 1.4]} />
      {/* heated bed */}
      <mesh geometry={geo.box} material={mats.bed} position={[0, BED - 0.015, 0]} scale={[1.3, 0.03, 1.15]} />
      <mesh geometry={geo.box} material={mats.bedEdge} position={[0, BED - 0.031, 0]} scale={[1.32, 0.006, 1.17]} />
      <lineSegments geometry={geo.grid} material={mats.grid} position-y={BED + 0.001} />
      {/* gantry + head */}
      <group ref={gantry}>
        <mesh geometry={geo.box} material={mats.rail} scale={[1.62, 0.04, 0.05]} />
      </group>
      <group ref={head}>
        <mesh geometry={geo.box} material={mats.head} scale={[0.17, 0.13, 0.15]} />
        <mesh geometry={geo.box} material={mats.hot} position-y={-0.085} scale={[0.07, 0.04, 0.07]} />
        <mesh geometry={geo.nozzle} material={mats.brass} position-y={-0.135} />
        <pointLight ref={hot} color="#ff7a3a" intensity={0} distance={0.6} position-y={-0.16} />
      </group>
      {/* filament spool + path */}
      <group position={spoolPos}>
        <mesh geometry={geo.spool} material={mats.spool} />
        <mesh geometry={geo.hub} material={mats.frame} rotation-x={Math.PI / 2} />
      </group>
      <line ref={filament} geometry={geo.fil} material={mats.fil} />
      {/* the print */}
      <group position-y={BED} scale={S}>
        <mesh geometry={skull.geometry} material={mats.print} />
      </group>
      <lineSegments ref={layerLine} geometry={lineGeoms[0]} material={mats.layer} scale={[S, 1, S]} />
    </group>
  )
}
