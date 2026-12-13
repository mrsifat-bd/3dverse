'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, range, lerp, withLayerLines, textTexture, FONT } from '../lib'
import { sliceLines } from '../useSkull'

// STEP 03 — Production on an FDM printer, built like a real CoreXY machine:
// the print head moves left-right on the X rail, the X rail moves front-back
// on the Y rails, and the bed drops one layer at a time. Filament runs from
// the spool through a tube into the head. The nozzle traces the real outline
// of each layer (the same slices as step 02).
//   0.00-0.10 printer appears, bed and nozzle heat up (screen shows temperatures)
//   0.10-0.14 purge line and skirt (first layer around the part)
//   0.14-0.88 printing, layer by layer (height = scroll); the bed lowers
//   0.88-1.00 head parks, the finished print is lit
const S = 0.62 // object scale on the bed
const TIP = 1.0 // nozzle tip height (fixed; the bed moves)
const FW = 0.86, FD = 0.74, FH = 1.62 // frame half width / half depth / height
const T = {
  en: { heat: 'Heating', print: 'Printing', done: 'Print complete', layer: 'Layer', nozzle: 'Nozzle', bed: 'Bed' },
  bn: { heat: 'গরম হচ্ছে', print: 'প্রিন্ট হচ্ছে', done: 'প্রিন্ট শেষ', layer: 'লেয়ার', nozzle: 'নজল', bed: 'বেড' },
}
const BN = '০১২৩৪৫৬৭৮৯'
const digits = (n, lang) => (lang === 'bn' ? String(n).replace(/\d/g, (d) => BN[d]) : String(n))

// Textured PEI build sheet: warm gold with a fine powder-coat speckle.
function peiTexture() {
  return textTexture(512, 512, (x, w, h) => {
    x.fillStyle = '#b88c4f'; x.fillRect(0, 0, w, h)
    for (let i = 0; i < 9000; i++) {
      const v = Math.random()
      x.fillStyle = v > 0.5 ? `rgba(255,225,160,${0.08 + Math.random() * 0.1})` : `rgba(80,50,15,${0.06 + Math.random() * 0.1})`
      x.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6)
    }
    x.strokeStyle = 'rgba(70,45,15,0.35)'; x.lineWidth = 2; x.strokeRect(14, 14, w - 28, h - 28)
    x.fillStyle = 'rgba(70,45,15,0.45)'; x.font = `700 26px ${FONT}`; x.fillText('3D Verse', 26, h - 30)
  })
}

export default function PrintScene({ index, progress, skull, lang = 'en' }) {
  const root = useRef()
  const bed = useRef()
  const xRail = useRef()
  const head = useRef()
  const fan = useRef()
  const layerLine = useRef()
  const skirt = useRef()
  const purge = useRef()
  const hot = useRef()
  const tube = useRef()
  const spool = useRef()
  const headLabel = useRef()
  const bedLabel = useRef()
  const screenState = useRef({ key: '' })
  const { gl, camera } = useThree()
  const t = T[lang] || T.en

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), [])
  const lineGeoms = useMemo(() => skull.slices.map(sliceLines), [skull])
  const screen = useMemo(() => {
    const st = { text: t.heat, pct: 0, nozzle: 28, bed: 26 }
    const draw = (x, w, h) => {
      x.fillStyle = '#0d1114'; x.fillRect(0, 0, w, h)
      x.fillStyle = '#c96a40'; x.fillRect(0, 0, w, 6)
      x.fillStyle = '#ffffff'; x.font = `700 40px ${FONT}`; x.textBaseline = 'top'; x.fillText(st.text, 24, 26)
      x.fillStyle = '#2a3238'; x.fillRect(24, 96, w - 48, 22)
      x.fillStyle = '#e98a5c'; x.fillRect(24, 96, (w - 48) * st.pct, 22)
      x.fillStyle = '#c6ced4'; x.font = `600 30px ${FONT}`
      x.fillText(`${t.nozzle}  ${digits(st.nozzle, lang)}°C`, 24, 146)
      x.fillText(`${t.bed}  ${digits(st.bed, lang)}°C`, 24, 196)
      x.textAlign = 'right'; x.fillStyle = '#ffffff'; x.font = `700 34px ${FONT}`; x.fillText(`${digits(Math.round(st.pct * 100), lang)}%`, w - 24, 146)
      x.textAlign = 'left'
    }
    const tex = textTexture(512, 288, draw)
    const repaint = () => { const c = tex.image; draw(c.getContext('2d'), c.width, c.height); tex.needsUpdate = true }
    return { tex, st, repaint }
  }, [lang, t])

  // Floating call-outs that explain the machine (billboards, redrawn on change).
  const callouts = useMemo(() => {
    const mk = (draw) => {
      const st = { a: '', b: '' }
      const d = (x, w, h) => {
        x.clearRect(0, 0, w, h)
        x.fillStyle = 'rgba(16,18,21,0.82)'; x.strokeStyle = 'rgba(240,165,124,0.9)'; x.lineWidth = 3
        x.beginPath(); x.roundRect(3, 3, w - 6, h - 6, 18); x.fill(); x.stroke()
        draw(x, w, h, st)
      }
      const tex = textTexture(420, 120, d)
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false })
      mat.userData.alwaysTransparent = true; mat.userData.noDepth = true
      return { st, mat, set: (a, b) => { if (st.a === a && st.b === b) return; st.a = a; st.b = b; const c = tex.image; d(c.getContext('2d'), c.width, c.height); tex.needsUpdate = true } }
    }
    const two = (x, w, h, st) => {
      x.fillStyle = '#f0a57c'; x.font = `600 30px ${FONT}`; x.textBaseline = 'middle'; x.fillText(st.a, 22, 38)
      x.fillStyle = '#ffffff'; x.font = `700 36px ${FONT}`; x.fillText(st.b, 22, 82)
    }
    return { head: mk(two), bed: mk(two) }
  }, [])

  const geo = useMemo(() => ({
    box: new THREE.BoxGeometry(1, 1, 1),
    rod: new THREE.CylinderGeometry(1, 1, 1, 16),
    nozzle: new THREE.CylinderGeometry(0.02, 0.005, 0.05, 20),
    fan: new THREE.CircleGeometry(0.045, 6),
    fanRing: new THREE.TorusGeometry(0.05, 0.007, 8, 32),
    flange: new THREE.CylinderGeometry(0.2, 0.2, 0.018, 48),
    core: new THREE.CylinderGeometry(0.15, 0.15, 0.12, 48),
    hub: new THREE.CylinderGeometry(0.05, 0.05, 0.16, 20),
    tubeSeg: new THREE.CylinderGeometry(0.009, 0.009, 1, 8),
    plane: new THREE.PlaneGeometry(1, 1),
  }), [])
  const mats = useMemo(() => {
    const filament = textTexture(256, 256, (x, w, h) => {
      x.fillStyle = '#e8d9bd'; x.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 4) { x.fillStyle = 'rgba(120,95,60,0.18)'; x.fillRect(0, y, w, 1.5) }
    })
    filament.wrapS = filament.wrapT = THREE.RepeatWrapping; filament.repeat.set(4, 1)
    return {
      frame: new THREE.MeshStandardMaterial({ color: '#2c2e33', roughness: 0.35, metalness: 0.7 }),
      base: new THREE.MeshStandardMaterial({ color: '#1f2125', roughness: 0.5, metalness: 0.3 }),
      steel: new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.18, metalness: 1 }),
      screw: new THREE.MeshStandardMaterial({ color: '#b08a4a', roughness: 0.3, metalness: 0.9 }),
      bedAl: new THREE.MeshStandardMaterial({ color: '#7d8187', roughness: 0.35, metalness: 0.8 }),
      pei: new THREE.MeshStandardMaterial({ map: peiTexture(), roughness: 0.6, metalness: 0.25 }),
      head: new THREE.MeshStandardMaterial({ color: '#25272b', roughness: 0.45, metalness: 0.2 }),
      accent: new THREE.MeshStandardMaterial({ color: C.clay, roughness: 0.4, emissive: C.clay, emissiveIntensity: 0.15 }),
      fan: new THREE.MeshStandardMaterial({ color: '#3b3e44', roughness: 0.5 }),
      block: new THREE.MeshStandardMaterial({ color: '#d7d9dc', roughness: 0.3, metalness: 0.9, emissive: '#ff5a1f', emissiveIntensity: 0 }),
      brass: new THREE.MeshStandardMaterial({ color: '#d0a24f', roughness: 0.25, metalness: 1 }),
      print: withLayerLines(new THREE.MeshStandardMaterial({ color: C.raw, roughness: 0.62, clippingPlanes: [plane], side: THREE.DoubleSide, vertexColors: true })),
      layer: new THREE.LineBasicMaterial({ color: '#ffb085', transparent: true }),
      skirt: new THREE.LineBasicMaterial({ color: '#eadcc3', transparent: true }),
      purge: new THREE.MeshStandardMaterial({ color: '#eadcc3', roughness: 0.6 }),
      flange: new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.4, metalness: 0.2 }),
      filament: new THREE.MeshStandardMaterial({ map: filament, roughness: 0.45 }),
      tube: new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.3, transparent: true, opacity: 0.85 }),
      screen: new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false }),
      led: new THREE.MeshBasicMaterial({ color: '#ffb085', toneMapped: false }),
    }
  }, [plane, screen])
  useEffect(() => { gl.localClippingEnabled = true }, [gl])
  useEffect(() => () => { Object.values(callouts).forEach((c) => { c.mat.map?.dispose(); c.mat.dispose() }) }, [callouts])
  useEffect(() => () => {
    lineGeoms.forEach((g) => g.dispose()); Object.values(geo).forEach((g) => g.dispose())
    ;['pei', 'filament', 'screen'].forEach((k) => mats[k].map?.dispose())
    Object.values(mats).forEach((m) => m.dispose())
  }, [lineGeoms, geo, mats])

  const spoolPos = useMemo(() => new THREE.Vector3(FW + 0.2, 1.05, -0.3), [])
  const tmp = useMemo(() => ({
    q: new THREE.QuadraticBezierCurve3(), a: new THREE.Vector3(), b: new THREE.Vector3(),
    m: new THREE.Matrix4(), quat: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), s: new THREE.Vector3(), d: new THREE.Vector3(),
  }), [])
  const SEG = 22

  useFrame((_, dt) => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    const appear = sr(p, 0, 0.08)
    root.current.position.y = lerp(-0.06, 0, appear)
    const heat = sr(p, 0.02, 0.12)
    const h = range(p, 0.14, 0.88) // printed fraction of the height
    const park = sr(p, 0.88, 1)
    const n = skull.slices.length
    const li = Math.min(n - 1, Math.floor(h * n))
    const within = h * n - Math.floor(h * n)

    // The bed drops one layer at a time; the nozzle stays at TIP.
    const bedTop = TIP - 0.004 - h * S - park * 0.05
    bed.current.position.y = bedTop
    plane.constant = root.current.position.y + bedTop + h * S // world height of the printed top
    mats.print.userData.base = h > 0.002 ? 1 : 0

    // Head position: traces the current layer's outline.
    const pts = skull.slices[li].points
    let nx = 0, nz = 0
    if (pts.length) { const k = Math.min(pts.length - 1, Math.floor(within * pts.length)); nx = pts[k][0] * S; nz = pts[k][1] * S }
    // before printing: purge line at the front left; parking: back right
    const purgeT = sr(p, 0.1, 0.135)
    if (h <= 0) { nx = lerp(-0.45, -0.1, purgeT); nz = 0.42 }
    nx = lerp(nx, 0.42, park); nz = lerp(nz, -0.4, park)
    head.current.position.set(nx, TIP + park * 0.12, nz)
    xRail.current.position.set(0, TIP + 0.13 + park * 0.12, nz)
    fan.current.rotation.z += (dt || 0.016) * 40 * (1 - park)

    // Heating, nozzle glow.
    mats.block.emissiveIntensity = 0.6 * heat * (1 - park)
    hot.current.intensity = (h > 0 && h < 1 ? 0.8 : 0.3 * heat) * (1 - park)

    // Purge line + skirt (first layer around the part).
    purge.current.scale.x = Math.max(0.001, 0.35 * purgeT)
    skirt.current.visible = sr(p, 0.12, 0.14) > 0
    mats.skirt.userData.base = sr(p, 0.12, 0.14)

    // Glowing outline of the layer being printed (in bed space).
    layerLine.current.geometry = lineGeoms[li]
    layerLine.current.position.y = skull.slices[li].y * S
    layerLine.current.visible = h > 0.001 && h < 0.999
    mats.layer.userData.base = 1 - park

    // Spool unwinds while printing.
    spool.current.rotation.x = -h * 9

    // PTFE tube: spool -> top of the head (short cylinders along a curve).
    tmp.q.v0.set(spoolPos.x - 0.05, spoolPos.y + 0.18, spoolPos.z)
    tmp.q.v1.set((spoolPos.x + nx) / 2, TIP + 0.75, (spoolPos.z + nz) / 2)
    tmp.q.v2.set(nx, TIP + 0.2 + park * 0.12, nz)
    for (let k = 0; k < SEG; k++) {
      tmp.q.getPoint(k / SEG, tmp.a); tmp.q.getPoint((k + 1) / SEG, tmp.b)
      tmp.d.subVectors(tmp.b, tmp.a)
      const len = tmp.d.length()
      tmp.quat.setFromUnitVectors(tmp.up, tmp.d.normalize())
      tmp.s.set(1, len, 1)
      tmp.m.compose(tmp.a.add(tmp.b).multiplyScalar(0.5), tmp.quat, tmp.s)
      tube.current.setMatrixAt(k, tmp.m)
    }
    tube.current.instanceMatrix.needsUpdate = true

    // Front screen: status, progress and temperatures (redrawn only on change).
    const st = screen.st
    const status = h >= 0.999 || park > 0 ? t.done : h > 0 ? `${t.print} · ${t.layer} ${digits(li + 1, lang)}/${digits(n, lang)}` : t.heat
    const nozzle = Math.round(lerp(28, 215, heat)), bedT = Math.round(lerp(26, 60, heat))
    const key = `${status}|${Math.round(h * 100)}|${nozzle}|${bedT}`
    if (key !== screenState.current.key) {
      screenState.current.key = key
      st.text = status; st.pct = h; st.nozzle = nozzle; st.bed = bedT
      screen.repaint()
      callouts.head.set(`${t.nozzle} · ${digits(nozzle, lang)}°C`, h > 0 && h < 1 ? `${t.layer} ${digits(li + 1, lang)} / ${digits(n, lang)}` : status)
      callouts.bed.set(t.bed, `${digits(bedT, lang)}°C`)
    }
    // call-outs face the camera
    headLabel.current.position.set(nx + 0.32, TIP + 0.42 + park * 0.12, nz)
    headLabel.current.quaternion.copy(camera.quaternion)
    bedLabel.current.position.set(0.66, bedTop + 0.14, 0.52)
    bedLabel.current.quaternion.copy(camera.quaternion)
    callouts.head.mat.userData.base = sr(p, 0.04, 0.1) * (1 - sr(p, 0.9, 0.97))
    callouts.bed.mat.userData.base = sr(p, 0.06, 0.12) * (1 - sr(p, 0.5, 0.6))
    fadeTree(root.current, w)
  })

  const B = (props) => <mesh geometry={geo.box} material={mats.frame} {...props} />
  const post = (x, z) => <B key={`${x}${z}`} position={[x, 0.16 + (FH - 0.16) / 2, z]} scale={[0.04, FH - 0.16, 0.04]} />
  return (
    <group ref={root}>
      {/* base with the front screen */}
      <mesh geometry={geo.box} material={mats.base} position={[0, 0.08, 0]} scale={[FW * 2 + 0.06, 0.16, FD * 2 + 0.06]} />
      <mesh geometry={geo.plane} material={mats.screen} position={[-0.1, 0.085, FD + 0.031]} scale={[0.36, 0.135, 1]} />
      <mesh geometry={geo.box} material={mats.led} position={[0.45, 0.03, FD + 0.031]} scale={[0.5, 0.006, 0.002]} />
      {/* frame */}
      {post(-FW, -FD)}{post(FW, -FD)}{post(-FW, FD)}{post(FW, FD)}
      <B position={[0, FH, -FD]} scale={[FW * 2 + 0.04, 0.04, 0.04]} />
      <B position={[0, FH, FD]} scale={[FW * 2 + 0.04, 0.04, 0.04]} />
      <B position={[-FW, FH, 0]} scale={[0.04, 0.04, FD * 2]} />
      <B position={[FW, FH, 0]} scale={[0.04, 0.04, FD * 2]} />
      {/* Y rails (front-back) at head height */}
      <mesh geometry={geo.rod} material={mats.steel} position={[-FW + 0.05, TIP + 0.13, 0]} rotation-x={Math.PI / 2} scale={[0.012, FD * 2, 0.012]} />
      <mesh geometry={geo.rod} material={mats.steel} position={[FW - 0.05, TIP + 0.13, 0]} rotation-x={Math.PI / 2} scale={[0.012, FD * 2, 0.012]} />
      {/* Z lead screws (the bed rides on them) */}
      {[[-FW + 0.1, -FD + 0.1], [FW - 0.1, -FD + 0.1], [0, -FD + 0.06]].map(([x, z]) => (
        <mesh key={`${x}${z}`} geometry={geo.rod} material={mats.screw} position={[x, 0.16 + (FH - 0.3) / 2, z]} scale={[0.01, FH - 0.3, 0.01]} />
      ))}
      {/* X rail (moves front-back) */}
      <group ref={xRail}>
        <mesh geometry={geo.rod} material={mats.steel} position-z={-0.025} rotation-z={Math.PI / 2} scale={[0.011, FW * 2 - 0.1, 0.011]} />
        <mesh geometry={geo.rod} material={mats.steel} position-z={0.025} rotation-z={Math.PI / 2} scale={[0.011, FW * 2 - 0.1, 0.011]} />
        <B position={[-FW + 0.05, 0, 0]} scale={[0.06, 0.05, 0.1]} />
        <B position={[FW - 0.05, 0, 0]} scale={[0.06, 0.05, 0.1]} />
      </group>
      {/* print head */}
      <group ref={head}>
        <mesh geometry={geo.box} material={mats.head} position-y={0.12} scale={[0.15, 0.17, 0.13]} />
        <mesh geometry={geo.box} material={mats.accent} position={[0, 0.12, 0.066]} scale={[0.15, 0.022, 0.004]} />
        <group position={[0, 0.13, 0.068]}>
          <mesh geometry={geo.fanRing} material={mats.fan} />
          <mesh ref={fan} geometry={geo.fan} material={mats.fan} />
        </group>
        <mesh geometry={geo.box} material={mats.block} position-y={0.03} scale={[0.05, 0.03, 0.04]} />
        <mesh geometry={geo.nozzle} material={mats.brass} position-y={0.0} />
        <mesh geometry={geo.box} material={mats.accent} position={[0.06, 0.035, 0]} scale={[0.03, 0.03, 0.09]} />
        <pointLight ref={hot} color="#ff7a3a" intensity={0} distance={0.5} position-y={-0.03} />
      </group>
      {/* bed (drops as the print grows) */}
      <group ref={bed}>
        <mesh geometry={geo.box} material={mats.bedAl} position-y={-0.03} scale={[1.2, 0.04, 1.06]} />
        <mesh geometry={geo.box} material={mats.pei} position-y={-0.005} scale={[1.16, 0.01, 1.02]} />
        <mesh ref={purge} geometry={geo.box} material={mats.purge} position={[-0.45, 0.003, 0.42]} scale={[0.001, 0.006, 0.012]} />
        <lineSegments ref={skirt} geometry={lineGeoms[0]} material={mats.skirt} position-y={0.002} scale={[S * 1.25, 1, S * 1.25]} />
        <group scale={S}>
          <mesh geometry={skull.geometry} material={mats.print} />
        </group>
        <lineSegments ref={layerLine} geometry={lineGeoms[0]} material={mats.layer} scale={[S, 1, S]} />
      </group>
      {/* spool on the side holder */}
      <group position={spoolPos}>
        <mesh geometry={geo.box} material={mats.frame} position={[-0.12, 0, 0]} scale={[0.14, 0.03, 0.03]} />
        <group ref={spool}>
          <group rotation-z={Math.PI / 2}>
            <mesh geometry={geo.flange} material={mats.flange} position-y={-0.07} />
            <mesh geometry={geo.flange} material={mats.flange} position-y={0.07} />
            <mesh geometry={geo.core} material={mats.filament} />
            <mesh geometry={geo.hub} material={mats.steel} />
          </group>
        </group>
      </group>
      <mesh ref={headLabel} geometry={geo.plane} material={callouts.head.mat} scale={[0.42, 0.12, 1]} renderOrder={10} />
      <mesh ref={bedLabel} geometry={geo.plane} material={callouts.bed.mat} scale={[0.36, 0.103, 1]} renderOrder={10} />
      <instancedMesh ref={tube} args={[geo.tubeSeg, mats.tube, SEG]} />
    </group>
  )
}
