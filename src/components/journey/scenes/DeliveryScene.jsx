'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, lerp, boneMaterial } from '../lib'
import { contactShadowTexture } from '../useSkull'
import { BD_OUTLINE, BD_ISLANDS, BD_CITIES, BD_RIVERS, BD_ZONES } from '../bangladeshMap'
import { LOGO_D } from '@/components/hero/logoPaths'

// STEP 06 — Packing and delivery across Bangladesh. Illustrative: no real
// addresses, no tracking.
//   0.00-0.08 the finished product on the packing table
//   0.08-0.28 a kraft box folds up around it
//   0.28-0.40 the product settles inside
//   0.40-0.52 the flaps close
//   0.52-0.60 tape runs across, the 3D Verse label goes on
//   0.58-0.70 a map of Bangladesh rises; the parcel goes to Sylhet (our workshop)
//   0.68-0.95 parcels fly from Sylhet to every division city, pins light up
//   0.95-1.00 the whole country glows
const W = 0.62, H = 0.5, D = 0.52 // box size
const S = 0.42 // product scale
const MAP = { x: 0.15, z: -0.55, s: 0.85, t: 0.05 } // map centre, scale, thickness
const ORDER = ['dhaka', 'mymensingh', 'rangpur', 'rajshahi', 'khulna', 'barishal', 'chattogram']

// ---- textures (drawn once, no image downloads) ------------------------------
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
// Kraft cardboard: warm base, fibres, speckles and faint corrugation.
function kraftTexture(base, seed = 1) {
  let s = seed
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  return canvas(512, 512, (x, w, h) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h)
    for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(90,55,25,${0.025 + rnd() * 0.03})`; x.fillRect(i * (w / 26), 0, w / 52, h) }
    for (let i = 0; i < 1600; i++) {
      x.strokeStyle = rnd() > 0.5 ? `rgba(70,40,15,${0.05 + rnd() * 0.08})` : `rgba(255,235,200,${0.05 + rnd() * 0.07})`
      x.lineWidth = 0.6 + rnd()
      const px = rnd() * w, py = rnd() * h, a = rnd() * Math.PI, l = 3 + rnd() * 9
      x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke()
    }
    const g = x.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.75)
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(60,35,15,0.22)')
    x.fillStyle = g; x.fillRect(0, 0, w, h)
  })
}
function labelTexture() {
  return canvas(1024, 640, (x, w) => {
    x.fillStyle = '#f6f1e8'; x.fillRect(0, 0, w, 640)
    x.fillStyle = '#c96a40'; x.fillRect(0, 0, w, 150)
    // brand mark (the real logo path) + name
    x.save(); x.translate(40, 22); x.scale(106 / 764, 106 / 764); x.fillStyle = '#ffffff'; x.fill(new Path2D(LOGO_D), 'evenodd'); x.restore()
    x.fillStyle = '#ffffff'; x.font = '700 76px system-ui, -apple-system, Segoe UI, sans-serif'; x.textBaseline = 'middle'; x.fillText('3D Verse', 160, 78)
    x.font = '500 30px system-ui, sans-serif'; x.textAlign = 'right'; x.fillText('3dversebd.com', w - 40, 78); x.textAlign = 'left'
    x.fillStyle = '#3b352e'; x.font = '600 30px system-ui, sans-serif'; x.fillText('SHIP TO', 48, 212)
    x.fillStyle = '#cfc6b8'; for (let i = 0; i < 4; i++) x.fillRect(48, 250 + i * 52, 520 - i * 70, 22) // blank address lines
    x.fillStyle = '#3b352e'; x.font = '600 26px system-ui, sans-serif'; x.fillText('FROM: SYLHET', 48, 540); x.fillText('HANDLE WITH CARE', 48, 586)
    let bx = 640; for (let i = 0; i < 64; i++) { const bw = [2, 3, 5, 2, 4][i % 5]; if (i % 3 !== 1) { x.fillRect(bx, 210, bw, 300) } bx += bw + 3 } // barcode-like
    x.strokeStyle = '#3b352e'; x.lineWidth = 3; x.strokeRect(630, 200, 350, 320)
  })
}

// Land texture for the top of the map, drawn in map units (x east, z south):
// paddy-green plains, drier north-west, dark green hills (Sylhet, Chattogram
// Hill Tracts), the Sundarbans mangroves, field patchwork, rivers and a
// sandy coast. The extruded cap's UVs are its shape coordinates (x, -z).
const BOUNDS = (() => {
  const xs = BD_OUTLINE.map((p) => p[0]), ys = BD_OUTLINE.map((p) => -p[1])
  return { x0: Math.min(...xs) - 0.02, x1: Math.max(...xs) + 0.02, y0: Math.min(...ys) - 0.02, y1: Math.max(...ys) + 0.02 }
})()
function terrainTexture() {
  const W2 = 1024, H2 = Math.round(1024 * (BOUNDS.y1 - BOUNDS.y0) / (BOUNDS.x1 - BOUNDS.x0))
  const X = (x) => ((x - BOUNDS.x0) / (BOUNDS.x1 - BOUNDS.x0)) * W2
  const Y = (z) => (1 - (-z - BOUNDS.y0) / (BOUNDS.y1 - BOUNDS.y0)) * H2
  const R = (r) => (r / (BOUNDS.x1 - BOUNDS.x0)) * W2
  let seed = 5
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const t = canvas(W2, H2, (x) => {
    x.fillStyle = '#5e8f3c'; x.fillRect(0, 0, W2, H2)
    // field patchwork
    for (let i = 0; i < 2600; i++) {
      const g = 120 + Math.floor(rnd() * 50), r = 70 + Math.floor(rnd() * 40)
      x.fillStyle = `rgba(${r},${g},${40 + Math.floor(rnd() * 25)},${0.25 + rnd() * 0.3})`
      x.fillRect(rnd() * W2, rnd() * H2, 4 + rnd() * 14, 3 + rnd() * 10)
    }
    for (const z of BD_ZONES) {
      const gr = x.createRadialGradient(X(z.at[0]), Y(z.at[1]), 0, X(z.at[0]), Y(z.at[1]), R(z.r))
      gr.addColorStop(0, z.color); gr.addColorStop(0.6, z.color + 'cc'); gr.addColorStop(1, z.color + '00')
      x.fillStyle = gr; x.beginPath(); x.ellipse(X(z.at[0]), Y(z.at[1]), R(z.r), R(z.r) * 1.25, 0, 0, Math.PI * 2); x.fill()
    }
    // sandy coast (outline stroke) and rivers
    const path = (pts) => { x.beginPath(); pts.forEach(([px, pz], i) => (i ? x.lineTo(X(px), Y(pz)) : x.moveTo(X(px), Y(pz)))) }
    path(BD_OUTLINE); x.closePath(); x.strokeStyle = '#d8c48f'; x.lineWidth = 7; x.stroke()
    x.lineCap = 'round'; x.lineJoin = 'round'
    for (const [name, pts] of Object.entries(BD_RIVERS)) {
      const wide = ['padma', 'jamuna', 'meghna'].includes(name)
      path(pts); x.strokeStyle = '#9fd0e8'; x.lineWidth = wide ? 11 : 6; x.stroke()
      path(pts); x.strokeStyle = '#3f8fc2'; x.lineWidth = wide ? 7 : 3.5; x.stroke()
    }
  })
  t.repeat.set(1 / (BOUNDS.x1 - BOUNDS.x0), 1 / (BOUNDS.y1 - BOUNDS.y0))
  t.offset.set(-BOUNDS.x0 / (BOUNDS.x1 - BOUNDS.x0), -BOUNDS.y0 / (BOUNDS.y1 - BOUNDS.y0))
  return t
}
// The Bay of Bengal: deep blue fading out at the edges.
function seaTexture() {
  return canvas(512, 512, (x) => {
    const g = x.createRadialGradient(256, 200, 20, 256, 256, 256)
    g.addColorStop(0, 'rgba(38,104,150,0.95)'); g.addColorStop(0.55, 'rgba(22,70,108,0.75)'); g.addColorStop(1, 'rgba(20,18,15,0)')
    x.fillStyle = g; x.fillRect(0, 0, 512, 512)
    x.strokeStyle = 'rgba(160,210,235,0.12)'; x.lineWidth = 2
    for (let i = 0; i < 18; i++) { x.beginPath(); x.arc(256, 0, 120 + i * 22, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke() }
  })
}

export default function DeliveryScene({ index, progress, skull }) {
  const root = useRef()
  const table = useRef()
  const parcel = useRef()
  const product = useRef()
  const walls = useRef([])
  const flaps = useRef([])
  const label = useRef()
  const tape = useRef()
  const map = useRef()
  const hub = useRef()
  const hubRing = useRef()
  const minis = useRef([])
  const arcs = useRef([])
  const pins = useRef([])
  const rings = useRef([])
  const glow = useRef()
  const outline = useRef()
  const sea = useRef()

  const mapPt = (k) => new THREE.Vector3(MAP.x + BD_CITIES[k][0] * MAP.s, MAP.t, MAP.z + BD_CITIES[k][1] * MAP.s)
  const curves = useMemo(() => ORDER.map((k) => {
    const a = mapPt('sylhet'), b = mapPt(k)
    const mid = a.clone().lerp(b, 0.5); mid.y += 0.18 + a.distanceTo(b) * 0.35
    return new THREE.QuadraticBezierCurve3(a, mid, b)
  }), []) // eslint-disable-line react-hooks/exhaustive-deps

  const geo = useMemo(() => {
    const shape = (pts) => { const sh = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z))); return sh }
    const shapes = [shape(BD_OUTLINE), ...BD_ISLANDS.map(shape)]
    const land = new THREE.ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 1 })
    const outline = new THREE.BufferGeometry().setFromPoints(BD_OUTLINE.map(([x, z]) => new THREE.Vector3(x, 0, z)))
    return {
      side: new THREE.BoxGeometry(1, 1, 0.012),
      label: new THREE.PlaneGeometry(0.36, 0.225),
      land, outline,
      arc: curves.map((c) => new THREE.BufferGeometry().setFromPoints(c.getPoints(48))),
      mini: new THREE.BoxGeometry(0.06, 0.048, 0.05),
      pin: new THREE.ConeGeometry(0.022, 0.07, 20),
      pinHead: new THREE.SphereGeometry(0.024, 20, 16),
      ring: new THREE.RingGeometry(0.03, 0.038, 40),
      hub: new THREE.CylinderGeometry(0.05, 0.05, 0.02, 32),
      shadow: new THREE.PlaneGeometry(1, 1),
      table: new THREE.CylinderGeometry(0.75, 0.78, 0.04, 64),
    }
  }, [curves])
  const mats = useMemo(() => ({
    product: boneMaterial(),
    kraft: new THREE.MeshStandardMaterial({ map: kraftTexture('#c4935f', 7), roughness: 0.88, side: THREE.DoubleSide }),
    flap: new THREE.MeshStandardMaterial({ map: kraftTexture('#b7864f', 3), roughness: 0.9, side: THREE.DoubleSide }),
    tape: new THREE.MeshStandardMaterial({ color: '#e2c79c', roughness: 0.22, metalness: 0.05 }),
    label: new THREE.MeshStandardMaterial({ map: labelTexture(), roughness: 0.55 }),
    landTop: new THREE.MeshStandardMaterial({ map: terrainTexture(), roughness: 0.85, metalness: 0 }),
    landSide: new THREE.MeshStandardMaterial({ color: '#7a5434', roughness: 0.9, emissive: C.clay, emissiveIntensity: 0 }),
    outline: new THREE.LineBasicMaterial({ color: '#f3e2b8' }),
    sea: new THREE.MeshBasicMaterial({ map: seaTexture(), transparent: true, depthWrite: false, toneMapped: false }),
    arc: new THREE.LineBasicMaterial({ color: '#ffb48a' }),
    mini: new THREE.MeshStandardMaterial({ map: kraftTexture('#c4935f', 11), roughness: 0.85 }),
    pin: new THREE.MeshStandardMaterial({ color: '#ff8a55', emissive: C.clay, emissiveIntensity: 0.9, roughness: 0.35 }),
    hub: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.clayLight, emissiveIntensity: 1.2 }),
    shadow: new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }),
    table: new THREE.MeshStandardMaterial({ color: '#3a2f25', roughness: 0.7, metalness: 0 }),
  }), [])
  useEffect(() => {
    mats.shadow.userData.alwaysTransparent = true; mats.shadow.userData.noDepth = true
    mats.sea.userData.alwaysTransparent = true; mats.sea.userData.noDepth = true
    return () => {
      Object.values(geo).flat().forEach((g) => g.dispose())
      ;['kraft', 'flap', 'label', 'mini', 'landTop', 'sea'].forEach((k) => mats[k].map?.dispose())
      Object.values(mats).forEach((m) => m.dispose())
    }
  }, [geo, mats])

  const tmp = useMemo(() => new THREE.Vector3(), [])
  const sylhet = useMemo(() => mapPt('sylhet'), []) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    // --- packing -----------------------------------------------------------
    walls.current.forEach((wl, k) => {
      if (!wl) return
      const t = sr(p, 0.08 + k * 0.035, 0.2 + k * 0.035)
      wl.rotation.x = lerp(Math.PI / 2, 0, t) // flat outward -> upright
    })
    const settle = sr(p, 0.28, 0.4)
    product.current.position.y = lerp(0.62, 0.025, settle)
    product.current.rotation.y = lerp(0.7, 0, sr(p, 0, 0.4))
    product.current.visible = p < 0.5
    flaps.current.forEach((fl, k) => {
      if (!fl) return
      const t = sr(p, 0.4 + k * 0.022, 0.48 + k * 0.022)
      fl.rotation.x = lerp(0.5, -Math.PI / 2, t)
    })
    tape.current.scale.y = Math.max(0.001, (D + 0.03) * sr(p, 0.52, 0.57))
    label.current.scale.setScalar(Math.max(0.001, sr(p, 0.55, 0.6)))
    label.current.rotation.z = lerp(-0.25, -0.03, sr(p, 0.55, 0.6))

    // --- to the map ---------------------------------------------------------
    const rise = sr(p, 0.58, 0.68)
    map.current.scale.z = Math.max(0.001, rise) * MAP.t
    outline.current.visible = rise > 0.9
    map.current.visible = rise > 0.004
    table.current.scale.setScalar(Math.max(0.001, 1 - rise))
    table.current.visible = rise < 1
    const go = sr(p, 0.6, 0.7)
    tmp.set(0, 0, 0).lerp(sylhet, go)
    parcel.current.position.set(tmp.x, lerp(0, MAP.t, go) + Math.sin(go * Math.PI) * 0.35, tmp.z)
    parcel.current.scale.setScalar(lerp(1, 0.16, go))
    parcel.current.rotation.y = go * 0.6
    parcel.current.visible = sr(p, 0.68, 0.72) < 1
    hub.current.scale.setScalar(Math.max(0.001, sr(p, 0.62, 0.7)))
    const pulse = (t) => (t % 1)
    hubRing.current.scale.setScalar(1 + pulse(p * 9) * 2.2)
    hubRing.current.material.userData.base = sr(p, 0.66, 0.7) * (1 - pulse(p * 9))

    // --- parcels to every division city ------------------------------------
    ORDER.forEach((k, i) => {
      const a = 0.68 + i * 0.032
      const t = sr(p, a, a + 0.07)
      const c = curves[i]
      const mini = minis.current[i], arc = arcs.current[i], pin = pins.current[i], ring = rings.current[i]
      if (!mini) return
      c.getPoint(t, tmp)
      mini.position.copy(tmp)
      mini.visible = t > 0 && t < 1
      mini.rotation.y = t * 3
      arc.geometry.setDrawRange(0, Math.floor(49 * t))
      arc.visible = t > 0
      const land = sr(p, a + 0.06, a + 0.085)
      pin.scale.setScalar(Math.max(0.001, land))
      ring.scale.setScalar(1 + land * 1.4 + pulse(p * 7 + i * 0.3) * land)
      ring.material.userData.base = land * (1 - pulse(p * 7 + i * 0.3)) * 0.9
    })
    mats.landSide.emissiveIntensity = 0.35 * sr(p, 0.93, 1)
    sea.current.visible = rise > 0.004
    mats.sea.userData.base = rise
    glow.current.intensity = 2.5 * sr(p, 0.9, 1)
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
      {/* packing table */}
      <mesh ref={table} geometry={geo.table} material={mats.table} position-y={-0.021} />

      {/* Bay of Bengal */}
      <mesh ref={sea} geometry={geo.shadow} material={mats.sea} rotation-x={-Math.PI / 2} position={[MAP.x + 0.05, 0.0006, MAP.z + 1.15]} scale={[3.2, 2.2, 1]} />
      {/* Bangladesh */}
      <group position={[MAP.x, 0, MAP.z]} scale={[MAP.s, 1, MAP.s]}>
        <mesh ref={map} geometry={geo.land} material={[mats.landTop, mats.landSide]} rotation-x={-Math.PI / 2} />
      </group>
      <lineLoop ref={outline} geometry={geo.outline} material={mats.outline} position={[MAP.x, MAP.t + 0.002, MAP.z]} scale={[MAP.s, 1, MAP.s]} />
      <group position={sylhet}>
        <mesh ref={hub} geometry={geo.hub} material={mats.hub} position-y={0.01} />
        <mesh ref={hubRing} geometry={geo.ring} rotation-x={-Math.PI / 2} position-y={0.004}>
          <meshBasicMaterial color={C.clayLight} transparent depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {ORDER.map((k, i) => {
        const pt = mapPt(k)
        return (
          <group key={k}>
            <line ref={(el) => { arcs.current[i] = el }} geometry={geo.arc[i]} material={mats.arc} />
            <mesh ref={(el) => { minis.current[i] = el }} geometry={geo.mini} material={mats.mini} />
            <group position={pt}>
              <group ref={(el) => { pins.current[i] = el }}>
                <mesh geometry={geo.pin} material={mats.pin} position-y={0.035} rotation-x={Math.PI} />
                <mesh geometry={geo.pinHead} material={mats.pin} position-y={0.08} />
              </group>
              <mesh ref={(el) => { rings.current[i] = el }} geometry={geo.ring} rotation-x={-Math.PI / 2} position-y={0.003}>
                <meshBasicMaterial color={C.clayLight} transparent depthWrite={false} side={THREE.DoubleSide} />
              </mesh>
            </group>
          </group>
        )
      })}
      <pointLight ref={glow} color={C.clayLight} intensity={0} distance={3} position={[MAP.x, 0.8, MAP.z]} />

      {/* the parcel */}
      <group ref={parcel}>
        <mesh geometry={geo.shadow} material={mats.shadow} rotation-x={-Math.PI / 2} position-y={0.002} scale={[W * 1.5, D * 1.5, 1]} />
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
        <mesh ref={tape} geometry={geo.side} material={mats.tape} position={[0, H + 0.009, 0]} rotation-x={-Math.PI / 2} scale={[0.11, 0.001, 1]} />
        <mesh ref={label} geometry={geo.label} material={mats.label} position={[0.04, H * 0.52, D / 2 + 0.009]} />
        <group ref={product} scale={S}>
          <mesh geometry={skull.geometry} material={mats.product} />
        </group>
      </group>
    </group>
  )
}
