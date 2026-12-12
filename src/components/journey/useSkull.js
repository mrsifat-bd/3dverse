'use client'
import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { sliceGeometry } from './lib'

// The one product that travels through all six scenes: an anatomical skull
// model (height 1, base at y = 0, facing +z). ~36 KB (phones: ~20 KB).
// Adapted from Z-Anatomy / BodyParts3D, CC BY-SA 4.0 (see /models/skeleton-LICENSE.txt).
const ext = (loader) => loader.setMeshoptDecoder(MeshoptDecoder)

export function useSkull(url, layerCount) {
  const gltf = useLoader(GLTFLoader, url, ext)
  const data = useMemo(() => {
    let src = null
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o })
    // Plain float positions in model space (the file is quantised).
    const a = src.geometry.attributes.position
    const v = new THREE.Vector3()
    const pos = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(src.matrixWorld); pos.set([v.x, v.y, v.z], i * 3) }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geometry.setIndex(src.geometry.index ? src.geometry.index.clone() : null)
    geometry.computeVertexNormals()
    geometry.computeBoundingBox()
    const slices = sliceGeometry(geometry, layerCount, 1)
    const size = geometry.boundingBox.getSize(new THREE.Vector3())
    return { geometry, slices, size }
  }, [gltf, layerCount])

  useEffect(() => () => { data.geometry.dispose() }, [data])
  return data
}

// Line segments of one slice as a reusable geometry.
export function sliceLines(slice) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(slice.positions, 3))
  return g
}

// Soft round shadow under objects (a canvas gradient, no shadow maps).
let shadowTex = null
export function contactShadowTexture() {
  if (shadowTex) return shadowTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,0.55)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  shadowTex = new THREE.CanvasTexture(c)
  return shadowTex
}
