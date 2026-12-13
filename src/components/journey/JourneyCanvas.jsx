'use client'
import { Component, Suspense, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useSkull } from './useSkull'
import CameraRig from './CameraRig'
import Lights from './Lights'
import OrderScene from './scenes/OrderScene'
import DesignScene from './scenes/DesignScene'
import PrintScene from './scenes/PrintScene'
import FinishScene from './scenes/FinishScene'
import InspectScene from './scenes/InspectScene'
import DeliveryScene from './scenes/DeliveryScene'
import { QUALITY } from './lib'

// The WebGL stage of the "How we work" journey. Loaded only when the section
// comes near the screen (next/dynamic from ProcessJourney).
//  - Renders on demand: a frame is drawn only when the scroll position changes,
//    so nothing runs while the visitor reads, scrolls elsewhere or hides the tab.
//  - Only the current step and its neighbours are mounted.
//  - Any WebGL failure (no context, lost context, render error) calls onError
//    and the static illustration takes over; the text never depends on this.
const SCENES = [OrderScene, DesignScene, PrintScene, FinishScene, InspectScene, DeliveryScene]

class Boundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onError?.() }
  render() { return this.state.failed ? null : this.props.children }
}

// Redraw whenever the scroll progress moves.
function ScrollInvalidate({ progress }) {
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => progress.on('change', () => invalidate()), [progress, invalidate])
  return null
}

function ContextWatch({ onError }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const el = gl.domElement
    const lost = (e) => { e.preventDefault(); onError?.() }
    el.addEventListener('webglcontextlost', lost)
    return () => el.removeEventListener('webglcontextlost', lost)
  }, [gl, onError])
  return null
}

function World({ progress, active, quality, onReady, mobile, labels, lang }) {
  const q = QUALITY[quality]
  const skull = useSkull(q.model, q.layers, q.wire)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => { onReady?.(); invalidate() }, [onReady, invalidate])
  return (
    <>
      <CameraRig progress={progress} mobile={mobile} />
      {SCENES.map((Scene, i) => (Math.abs(i - active) <= 1
        ? <Scene key={i} index={i} progress={progress} skull={skull} quality={quality} labels={labels?.[i] || []} lang={lang} />
        : null))}
    </>
  )
}

export default function JourneyCanvas({ progress, active, quality = 'high', mobile = false, onReady, onError, labels, lang = 'en' }) {
  const q = QUALITY[quality]
  return (
    <Boundary onError={onError}>
      <Canvas
        frameloop="demand"
        dpr={q.dpr}
        gl={{ antialias: q.antialias, powerPreference: quality === 'low' ? 'low-power' : 'high-performance', alpha: false }}
        camera={{ fov: 35, near: 0.05, far: 40, position: [0.6, 0.8, 3] }}
        onCreated={({ gl, scene }) => {
          gl.setClearColor('#14120f')
          gl.toneMapping = THREE.NeutralToneMapping // true-to-life colours (no grey, washed-out look)
          gl.toneMappingExposure = 0.95
          gl.outputColorSpace = THREE.SRGBColorSpace
          // Soft studio reflections from a procedural room (no image download).
          const pmrem = new THREE.PMREMGenerator(gl)
          scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
          scene.environmentIntensity = 0.3
          pmrem.dispose()
          scene.fog = new THREE.Fog('#14120f', 7, 15)
        }}
        aria-hidden="true"
      >
        <ScrollInvalidate progress={progress} />
        <ContextWatch onError={onError} />
        <Lights />
        <Suspense fallback={null}>
          <World progress={progress} active={active} quality={quality} onReady={onReady} mobile={mobile} labels={labels} lang={lang} />
        </Suspense>
      </Canvas>
    </Boundary>
  )
}
