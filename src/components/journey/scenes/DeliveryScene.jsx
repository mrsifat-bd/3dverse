'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, lerp } from '../lib'

// STEP 06 — Delivery. Illustrative: no tracking, no real addresses.
//   0.00-0.10 the finished product
//   0.10-0.32 a box forms around it (walls fold up)
//   0.32-0.46 the product settles inside
//   0.46-0.60 the flaps close
//   0.60-0.68 tape and a 3D Verse label appear
//   0.68-0.95 the parcel travels along a route between two pins
//   0.95-1.00 arrival ("Delivered across Bangladesh" is in the text)
const W = 0.62, H = 0.5, D = 0.52 // box size
const S = 0.42 // product scale

function labelTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320
  const x = c.getContext('2d')
  x.fillStyle = '#f4efe6'; x.fillRect(0, 0, 512, 320)
  x.fillStyle = '#c96a40'; x.fillRect(0, 0, 512, 64)
  x.fillStyle = '#ffffff'; x.font = 'bold 40px system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillText('3D Verse', 28, 34)
  x.fillStyle = '#3b352e'
  for (let i = 0; i < 4; i++) x.fillRect(28, 96 + i * 34, 300 - i * 50, 14) // address lines (blank on purpose)
  for (let i = 0; i < 38; i++) { const wdt = (i * 7) % 3 + 1; x.fillRect(340 + i * 4, 110, wdt * 1.5, 150) } // barcode-like stripes
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

export default function DeliveryScene({ index, progress, skull }) {
  const root = useRef()
  const parcel = useRef()
  const product = useRef()
  const walls = useRef([])
  const flaps = useRef([])
  const label = useRef()
  const tape = useRef()
  const routeLine = useRef()
  const endPin = useRef()
  const endRing = useRef()

  const route = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.005, 0), new THREE.Vector3(0.65, 0.005, -0.3), new THREE.Vector3(0.15, 0.005, -0.85), new THREE.Vector3(0.8, 0.005, -1.45),
  ]), [])
  const geo = useMemo(() => {
    const pts = route.getPoints(120)
    const r = new THREE.BufferGeometry().setFromPoints(pts)
    return {
      side: new THREE.BoxGeometry(1, 1, 0.012),
      label: new THREE.PlaneGeometry(0.34, 0.21),
      route: r,
      pin: new THREE.ConeGeometry(0.05, 0.14, 16),
      pinHead: new THREE.SphereGeometry(0.05, 16, 16),
      ring: new THREE.RingGeometry(0.07, 0.085, 40),
    }
  }, [route])
  const mats = useMemo(() => ({
    product: new THREE.MeshStandardMaterial({ color: C.bone, roughness: 0.45 }),
    kraft: new THREE.MeshStandardMaterial({ color: C.kraft, roughness: 0.85, side: THREE.DoubleSide }),
    flap: new THREE.MeshStandardMaterial({ color: C.kraftDark, roughness: 0.85, side: THREE.DoubleSide }),
    tape: new THREE.MeshStandardMaterial({ color: '#d7b98f', roughness: 0.4 }),
    label: new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.6 }),
    route: new THREE.LineDashedMaterial({ color: C.clayLight, dashSize: 0.05, gapSize: 0.035, transparent: true }),
    pin: new THREE.MeshStandardMaterial({ color: C.clay, emissive: C.clay, emissiveIntensity: 0.4 }),
    ring: new THREE.MeshBasicMaterial({ color: C.clayLight, transparent: true, side: THREE.DoubleSide }),
  }), [])
  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose())
    mats.label.map?.dispose()
    Object.values(mats).forEach((m) => m.dispose())
  }, [geo, mats])
  useEffect(() => { routeLine.current?.computeLineDistances() }, [])

  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    // Walls fold up around the product (hinged at the bottom edges).
    walls.current.forEach((wl, k) => {
      if (!wl) return
      const t = sr(p, 0.1 + k * 0.04, 0.24 + k * 0.04)
      wl.rotation.x = lerp(Math.PI / 2, 0, t) // flat outward -> upright
    })
    // Product above the box, then settles in.
    const settle = sr(p, 0.32, 0.46)
    product.current.position.y = lerp(0.62, 0.02, settle)
    product.current.rotation.y = lerp(0.6, 0, sr(p, 0, 0.46))
    product.current.visible = sr(p, 0.5, 0.58) < 1
    // Flaps close (hinged at the top edges).
    flaps.current.forEach((fl, k) => {
      if (!fl) return
      const t = sr(p, 0.46 + k * 0.025, 0.56 + k * 0.025)
      fl.rotation.x = lerp(0.45, -Math.PI / 2, t) // open, slightly outward -> folded in
    })
    tape.current.scale.x = Math.max(0.001, sr(p, 0.6, 0.64))
    label.current.scale.setScalar(Math.max(0.001, sr(p, 0.62, 0.68)))

    // Journey along the route.
    const j = sr(p, 0.68, 0.95)
    route.getPointAt(j, tmp)
    parcel.current.position.set(tmp.x, 0, tmp.z)
    parcel.current.scale.setScalar(lerp(1, 0.38, sr(p, 0.66, 0.76)))
    parcel.current.position.y = Math.sin(j * Math.PI * 6) * 0.015 * (j > 0 && j < 1 ? 1 : 0)
    const total = geo.route.attributes.position.count
    routeLine.current.geometry.setDrawRange(0, Math.floor(total * sr(p, 0.66, 0.95)))
    mats.route.userData.base = sr(p, 0.64, 0.7)
    endPin.current.scale.setScalar(Math.max(0.001, sr(p, 0.7, 0.78)))
    const arrive = sr(p, 0.93, 1)
    endRing.current.scale.setScalar(1 + arrive * 1.6)
    mats.ring.userData.base = arrive * (1 - sr(p, 0.985, 1) * 0.5)
    fadeTree(root.current, w)
  })

  // Walls: front, right, back, left. Each hinge sits on a bottom edge.
  const wallSpec = [
    { pos: [0, 0, D / 2], rotY: 0, w: W },
    { pos: [W / 2, 0, 0], rotY: Math.PI / 2, w: D },
    { pos: [0, 0, -D / 2], rotY: Math.PI, w: W },
    { pos: [-W / 2, 0, 0], rotY: -Math.PI / 2, w: D },
  ]
  return (
    <group ref={root}>
      {/* route + destination pin */}
      <lineSegments ref={routeLine} geometry={geo.route} material={mats.route} />
      <group ref={endPin} position={[0.8, 0, -1.45]}>
        <mesh geometry={geo.pin} material={mats.pin} position-y={0.07} rotation-x={Math.PI} />
        <mesh geometry={geo.pinHead} material={mats.pin} position-y={0.17} />
        <mesh ref={endRing} geometry={geo.ring} material={mats.ring} rotation-x={-Math.PI / 2} position-y={0.006} />
      </group>
      <group ref={parcel}>
        {/* bottom */}
        <mesh geometry={geo.side} material={mats.kraft} rotation-x={-Math.PI / 2} position-y={0.006} scale={[W, D, 1]} />
        {wallSpec.map((s, k) => (
          <group key={k} rotation-y={s.rotY} position={s.pos}>
            <group ref={(el) => { walls.current[k] = el }}>
              <mesh geometry={geo.side} material={mats.kraft} position-y={H / 2} scale={[s.w, H, 1]} />
              <group position-y={H} ref={(el) => { flaps.current[k] = el }}>
                <mesh geometry={geo.side} material={mats.flap} position-y={(k % 2 ? W : D) / 4} scale={[s.w, (k % 2 ? W : D) / 2, 1]} />
              </group>
            </group>
          </group>
        ))}
        <mesh ref={tape} geometry={geo.side} material={mats.tape} position={[0, H + 0.008, 0]} rotation-x={-Math.PI / 2} scale={[0.1, D + 0.02, 1]} />
        <mesh ref={label} geometry={geo.label} material={mats.label} position={[0, H * 0.5, D / 2 + 0.008]} />
        <group ref={product} scale={S}>
          <mesh geometry={skull.geometry} material={mats.product} />
        </group>
      </group>
    </group>
  )
}
