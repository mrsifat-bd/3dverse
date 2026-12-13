'use client'
import { useMemo } from 'react'
import * as THREE from 'three'
import { contactShadowTexture } from './useSkull'

// Shared studio lighting and floor for every scene (scenes add their own accents).
export default function Lights() {
  const floorMat = useMemo(() => {
    // Dark floor that fades into the background (radial gradient, no texture file).
    const c = document.createElement('canvas'); c.width = c.height = 256
    const x = c.getContext('2d')
    const g = x.createRadialGradient(128, 128, 10, 128, 128, 128)
    g.addColorStop(0, '#2b2721'); g.addColorStop(0.55, '#1c1a16'); g.addColorStop(1, '#14120f')
    x.fillStyle = g; x.fillRect(0, 0, 256, 256)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshBasicMaterial({ map: tex })
  }, [])
  return (
    <>
      <hemisphereLight args={['#fff4e6', '#1a1714', 0.3]} />
      {/* key, warm rim (brand clay) and a cool back light for shape */}
      <directionalLight position={[2.5, 3.5, 2.5]} intensity={1.55} color="#fff1df" />
      <directionalLight position={[-3, 1.5, -2]} intensity={1.25} color="#e3895c" />
      <directionalLight position={[0.5, 2.2, -3]} intensity={0.7} color="#cfe0ff" />
      {/* soft contact shadow under the product (centre stage) */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.0015} scale={1.15} renderOrder={1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={contactShadowTexture()} transparent depthWrite={false} opacity={0.75} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.002} material={floorMat}>
        <circleGeometry args={[6, 48]} />
      </mesh>
    </>
  )
}
