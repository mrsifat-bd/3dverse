import * as THREE from 'three'

// Shared helpers for the "How we work" 3D journey. Pure functions, no React.

export * from './timeline'
import { clamp01 } from './timeline'

// Brand palette (dark stage).
export const C = {
  clay: new THREE.Color('#c96a40'),
  clayLight: new THREE.Color('#f0a57c'),
  bone: new THREE.Color('#f1e6d2'),
  raw: new THREE.Color('#e6d6b8'),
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
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb * 0.7, vec3(0.95, 0.6, 0.38), 0.14 * uLayerAmt);`)
  }
  material.customProgramCacheKey = () => `layers-${count}`
  return material
}

// Cavity shading baked into vertex colours: hollows (eye sockets, sutures,
// between the teeth) get a little darker, ridges a little lighter, like real
// bone under soft light. Computed once from the mesh itself.
export function bakeCavity(geometry, strength = 1) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal, idx = geometry.index
  const n = pos.count
  const sum = new Float32Array(n * 3), cnt = new Uint16Array(n), edge = new Float32Array(n)
  const add = (a, b) => {
    sum[a * 3] += pos.getX(b); sum[a * 3 + 1] += pos.getY(b); sum[a * 3 + 2] += pos.getZ(b); cnt[a]++
    edge[a] += Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b))
  }
  const tri = idx ? idx.count / 3 : n / 3
  for (let t = 0; t < tri; t++) {
    const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2
    add(a, b); add(a, c); add(b, a); add(b, c); add(c, a); add(c, b)
  }
  const raw = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (!cnt[i]) continue
    const mx = sum[i * 3] / cnt[i] - pos.getX(i), my = sum[i * 3 + 1] / cnt[i] - pos.getY(i), mz = sum[i * 3 + 2] / cnt[i] - pos.getZ(i)
    const e = edge[i] / cnt[i] || 1
    raw[i] = (mx * nor.getX(i) + my * nor.getY(i) + mz * nor.getZ(i)) / e // > 0: hollow
  }
  // one smoothing pass over neighbours so the shading is soft
  const sm = new Float32Array(n), sc = new Uint16Array(n)
  for (let t = 0; t < tri; t++) {
    const v = [idx ? idx.getX(t * 3) : t * 3, idx ? idx.getX(t * 3 + 1) : t * 3 + 1, idx ? idx.getX(t * 3 + 2) : t * 3 + 2]
    for (const a of v) for (const b of v) { sm[a] += raw[b]; sc[a]++ }
  }
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const c = sc[i] ? sm[i] / sc[i] : 0
    const shade = clamp01(1 - Math.max(0, c) * 2.6 * strength + Math.max(0, -c) * 0.6 * strength)
    const k = 0.5 + 0.5 * shade
    // hollows also turn a little warmer, like aged bone
    col[i * 3] = k; col[i * 3 + 1] = k * (0.97 + 0.03 * shade); col[i * 3 + 2] = k * (0.9 + 0.1 * shade)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geometry
}

// The finished product's material: ivory PLA with the baked cavity shading.
export function boneMaterial(extra = {}) {
  return new THREE.MeshStandardMaterial({ color: '#f1e6d2', roughness: 0.5, metalness: 0, vertexColors: true, ...extra })
}

// Crisp text on a transparent canvas texture (for labels inside the 3D).
// Uses the page's fonts (Hind Siliguri covers Bangla) and redraws once the
// web fonts are ready, so the first frame never keeps a fallback font.
export const FONT = "'Hind Siliguri', system-ui, -apple-system, 'Segoe UI', sans-serif"
export function textTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  const paint = () => { const x = c.getContext('2d'); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true }
  paint()
  if (typeof document !== 'undefined' && document.fonts?.ready) document.fonts.ready.then(paint).catch(() => {})
  return t
}
