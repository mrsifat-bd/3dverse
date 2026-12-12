'use client'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { C, fadeTree, localOf, weightOf, sr, lerp } from '../lib'
import { sliceLines } from '../useSkull'

// STEP 02 — 3D Design. Scroll-controlled, in three visibly separate phases:
//   modelling  (0.00-0.30)  wireframe appears, mesh/topology (vertices) revealed
//   slicing    (0.30-0.70)  layer outlines appear, separate, then come back together
//   ready      (0.70-1.00)  the solid model fills in layer by layer, final light pass
export default function DesignScene({ index, progress, skull }) {
  const root = useRef()
  const spin = useRef()
  const layersRef = useRef()
  const rim = useRef()
  const { gl } = useThree()

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), [])
  const mats = useMemo(() => ({
    wire: new THREE.MeshBasicMaterial({ color: C.clayLight, wireframe: true, transparent: true, opacity: 0.55 }),
    points: new THREE.PointsMaterial({ color: C.bone, size: 0.011, sizeAttenuation: true, transparent: true, opacity: 0.9 }),
    solid: new THREE.MeshStandardMaterial({ color: C.bone, roughness: 0.55, metalness: 0.05, clippingPlanes: [plane], emissive: C.clay, emissiveIntensity: 0 }),
    layer: new THREE.LineBasicMaterial({ color: C.clay, transparent: true, opacity: 1 }),
  }), [plane])
  const layerGeoms = useMemo(() => skull.slices.map(sliceLines), [skull])

  useEffect(() => { gl.localClippingEnabled = true }, [gl])
  useEffect(() => () => {
    layerGeoms.forEach((g) => g.dispose())
    Object.values(mats).forEach((m) => m.dispose())
  }, [layerGeoms, mats])

  useFrame(() => {
    const g = progress.get()
    const w = weightOf(g, index)
    fadeTree(root.current, w)
    if (!root.current.visible) return
    const p = localOf(g, index)

    // Turntable + approach (the camera rig adds the dolly).
    spin.current.rotation.y = lerp(-0.7, 0.55, p)

    // Modelling: wireframe in, vertices show the topology, then step back.
    const wireIn = 0.35 + 0.65 * sr(p, 0.0, 0.12) // already faintly there: step 01 hands it over
    const wireOut = 1 - sr(p, 0.32, 0.45) * 0.85
    mats.wire.userData.base = 0.55 * wireIn * wireOut * (1 - sr(p, 0.78, 0.9))
    mats.points.userData.base = sr(p, 0.12, 0.2) * (1 - sr(p, 0.28, 0.36))

    // Slicing: outlines appear bottom-up, separate, then reassemble.
    const n = layerGeoms.length
    const appear = sr(p, 0.3, 0.4)
    const spread = sr(p, 0.42, 0.52) * (1 - sr(p, 0.6, 0.72))
    const fill = sr(p, 0.7, 0.9) // solid filling height
    layersRef.current.children.forEach((line, l) => {
      const y = skull.slices[l].y
      const shown = appear * n > l ? 1 : 0
      line.position.y = y + (l - (n - 1) / 2) * (0.6 / n) * spread
      line.scale.setScalar(1 + spread * 0.04)
      line.visible = shown > 0 && y > fill * 1.02 - 0.01
    })
    mats.layer.userData.base = 1 - sr(p, 0.88, 0.98)

    // Ready: the solid grows through the layers, then a light pass.
    plane.constant = lerp(0, 1.02, fill)
    mats.solid.userData.base = fill > 0.001 ? 1 : 0
    mats.solid.emissiveIntensity = 0.22 * sr(p, 0.86, 0.92) * (1 - sr(p, 0.93, 0.99))
    rim.current.intensity = 6 * sr(p, 0.84, 0.95)
    rim.current.position.set(Math.sin(p * 6) * 2.2, 1.6, -1.6)
    fadeTree(root.current, w)
  })

  return (
    <group ref={root}>
      <group ref={spin}>
        <mesh geometry={skull.geometry} material={mats.wire} />
        <points geometry={skull.geometry} material={mats.points} />
        <mesh geometry={skull.geometry} material={mats.solid} />
        <group ref={layersRef}>
          {layerGeoms.map((g, l) => <lineSegments key={l} geometry={g} material={mats.layer} />)}
        </group>
      </group>
      <pointLight ref={rim} color={C.clayLight} intensity={0} distance={6} />
    </group>
  )
}
