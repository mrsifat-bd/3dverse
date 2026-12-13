import * as THREE from 'three'

// Shared helpers for the "How we work" 3D journey. Pure functions, no React.

export * from './timeline'
import { clamp01 } from './timeline'

// Brand palette (dark stage).
export const C = {
  clay: new THREE.Color('#c96a40'),
  clayLight: new THREE.Color('#f0a57c'),
  bone: new THREE.Color('#e2d5bd'),
  raw: new THREE.Color('#d6c6a8'),
  steel: new THREE.Color('#8d939b'),
  dark: new THREE.Color('#24211c'),
  darker: new THREE.Color('#171512'),
  line: new THREE.Color('#5b5248'),
  ok: new THREE.Color('#7fc29b'),
  kraft: new THREE.Color('#b98a5a'),
  kraftDark: new THREE.Color('#9a6f45'),
}

// Fade every material under `root` to `w` (0..1) of its own opacity. Base
// opacity is remembered on first use. Hidden when fully faded (no draw call).
export function fadeTree(root, w) {
  if (!root) return
  root.visible = w > 0.002
  if (!root.visible) return
  root.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
    for (const m of mats) {
      if (m.userData.base == null) m.userData.base = m.opacity
      const target = m.userData.base * w
      m.transparent = target < 0.999 || m.userData.alwaysTransparent === true
      m.opacity = target
      m.depthWrite = m.userData.noDepth ? false : target > 0.5
    }
  })
}

// Cross-sections of a mesh at evenly spaced heights: the layer outlines a
// slicer produces. Returns [{ y, positions: Float32Array (line segment pairs),
// points: [[x,z], ...] (a walk along the outline for the nozzle) }].
export function sliceGeometry(geometry, count, height = 1) {
  const pos = geometry.attributes.position
  const index = geometry.index
  const tri = index ? index.count / 3 : pos.count / 3
  const get = (k, out) => out.fromBufferAttribute(pos, index ? index.getX(k) : k)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const layers = []
  for (let l = 0; l < count; l++) layers.push({ y: ((l + 0.5) / count) * height, seg: [] })
  const lh = height / count
  for (let t = 0; t < tri; t++) {
    get(t * 3, a); get(t * 3 + 1, b); get(t * 3 + 2, c)
    const lo = Math.min(a.y, b.y, c.y), hi = Math.max(a.y, b.y, c.y)
    const l0 = Math.max(0, Math.ceil(lo / lh - 0.5)), l1 = Math.min(count - 1, Math.floor(hi / lh - 0.5))
    for (let l = l0; l <= l1; l++) {
      const y = layers[l].y
      const pts = []
      for (const [p, q] of [[a, b], [b, c], [c, a]]) {
        if ((p.y - y) * (q.y - y) < 0) {
          const s = (y - p.y) / (q.y - p.y)
          pts.push(p.x + (q.x - p.x) * s, p.z + (q.z - p.z) * s)
        }
      }
      if (pts.length === 4) layers[l].seg.push(pts)
    }
  }
  return layers.map(({ y, seg }) => {
    const positions = new Float32Array(seg.length * 6)
    seg.forEach((s, k) => { positions.set([s[0], 0, s[1], s[2], 0, s[3]], k * 6) })
    // A rough path for the print head: segment midpoints ordered by angle.
    const mids = seg.map((s) => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2])
    mids.sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]))
    const step = Math.max(1, Math.floor(mids.length / 48))
    return { y, positions, points: mids.filter((_, k) => k % step === 0) }
  })
}

// FDM layer lines on a material: fine horizontal ridges in the model's own
// height (object space), like a real print. `amount` (0..1) lives in
// material.userData.layer.value so a scene can sand them away.
export function withLayerLines(material, { count = 260, amount = 1 } = {}) {
  const u = { value: amount }
  material.userData.layer = u
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLayerAmt = u
    shader.uniforms.uLayerCount = { value: count }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vObjY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjY = position.y;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vObjY;\nuniform float uLayerAmt;\nuniform float uLayerCount;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float lph = vObjY * uLayerCount;
        // fade the ridges out where they get smaller than a pixel (no moire)
        float aa = 1.0 - smoothstep(0.25, 0.7, fwidth(lph));
        float ridge = sin(lph * 6.2831853);
        float amt = uLayerAmt * aa;
        normal = normalize(normal + vec3(0.0, ridge * 0.22 * amt, 0.0));
        diffuseColor.rgb *= 1.0 - amt * 0.07 * smoothstep(0.2, 1.0, -ridge);
        // inside of an unfinished print (seen through the cut): warm, darker
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb * 0.55, vec3(0.95, 0.5, 0.28), 0.35 * uLayerAmt);`)
  }
  material.customProgramCacheKey = () => `layers-${count}`
  return material
}
