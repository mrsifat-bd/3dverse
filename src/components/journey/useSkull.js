'use client'
import { useEffect, useMemo } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { sliceGeometry, bakeCavity } from './lib'

// The one product that travels through all six scenes: an anatomical skull
// model (height 1, base at y = 0, facing +z). Detailed: ~130 KB / 37k triangles
// (medium ~90 KB, phones ~20 KB).
// Adapted from Z-Anatomy / BodyParts3D, CC BY-SA 4.0 (see /models/skeleton-LICENSE.txt).
const ext = (loader) => loader.setMeshoptDecoder(MeshoptDecoder)

function plainGeometry(scene) {
  let src = null
  scene.updateMatrixWorld(true)
  scene.traverse((o) => { if (o.isMesh && !src) src = o })
  // Plain float positions in model space (the file is quantised).
  const a = src.geometry.attributes.position
  const v = new THREE.Vector3()
  const pos = new Float32Array(a.count * 3)
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(src.matrixWorld); pos.set([v.x, v.y, v.z], i * 3) }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setIndex(src.geometry.index ? src.geometry.index.clone() : null)
  geometry.computeVertexNormals() // smooth shading (vertices are welded)
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

// url: the detailed solid; wireUrl: a lighter mesh for wireframe / vertex views.
export function useSkull(url, layerCount, wireUrl = url) {
  const [gltf, wireGltf] = useLoader(GLTFLoader, [url, wireUrl], ext)
  const data = useMemo(() => {
    const geometry = bakeCavity(plainGeometry(gltf.scene))
    const wire = wireGltf === gltf ? geometry : plainGeometry(wireGltf.scene)
    const slices = sliceGeometry(geometry, layerCount, 1)
    const size = geometry.boundingBox.getSize(new THREE.Vector3())
    return { geometry, wire, slices, size }
  }, [gltf, wireGltf, layerCount])

  useEffect(() => () => { data.geometry.dispose(); if (data.wire !== data.geometry) data.wire.dispose() }, [data])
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
