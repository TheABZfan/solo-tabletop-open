import { Container, Geometry, GlProgram, Mesh, Shader, Sprite, Texture, UniformGroup } from 'pixi.js'
import type { LivingMaterial } from '../../shared/materials'
import { COMMON, FLOORS, NOISE_UNITS, PAINTS, SHAPES, VERT, type FloorName, type Shape } from './materialShaders'
import type { BitName, BodyLook, Painter, PaintLayers } from './painter'

/**
 * The living materials: fire that rolls, frost that creeps, lightning that crackles, water, holy light, shadow, fumes,
 * force and wind. Each is a small picture program that runs on the graphics card, made of two halves: a shape (a
 * blast, a wave, a cone, a beam...) that says where the material is, and the material itself, coloured by the spell.
 * `Paint` draws them: call begin(), then body(), glow(), bit() for everything in this frame, then end().
 */

type P = { x: number; y: number }

// ---------------------------------------------------------------- noise

/** Side of the noise tile. */
const NOISE_PX = 512

function hash(x: number, y: number, s: number): number {
  let h = Math.imul(x + 374761393, 668265263) ^ Math.imul(y + 1274126177, 2246822519) ^ Math.imul(s + 1, 3266489917)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/**
 * A picture of noise that repeats without a seam, so the programs look noise up instead of working it out: red is soft
 * cloudy noise, blue the distance to the nearest of a scatter of points, alpha the distance to the
 * border between two of them (crystals, cracks, bubbles).
 */
function noisePixels(): Uint8Array {
  const n = NOISE_PX
  const out = new Uint8Array(n * n * 4)
  const cloud = new Float32Array(n * n)
  for (let o = 0, cells = NOISE_UNITS, amp = 0.5; o < 5; o++, cells *= 2, amp /= 2) {
    const lattice = new Float32Array(cells * cells)
    for (let i = 0; i < lattice.length; i++) lattice[i] = hash(i % cells, Math.floor(i / cells), o)
    const step = n / cells
    for (let y = 0; y < n; y++) {
      const fy = y / step
      const y0 = Math.floor(fy)
      const ty = fy - y0
      const sy = ty * ty * (3 - 2 * ty)
      const a = y0 * cells
      const b = ((y0 + 1) % cells) * cells
      for (let x = 0; x < n; x++) {
        const fx = x / step
        const x0 = Math.floor(fx)
        const x1 = (x0 + 1) % cells
        const tx = fx - x0
        const sx = tx * tx * (3 - 2 * tx)
        const top = lattice[a + x0] + (lattice[a + x1] - lattice[a + x0]) * sx
        const bot = lattice[b + x0] + (lattice[b + x1] - lattice[b + x0]) * sx
        cloud[y * n + x] += amp * (top + (bot - top) * sy)
      }
    }
  }
  const step = n / NOISE_UNITS
  const u = NOISE_UNITS
  const points = Array.from({ length: u * u }, (_, i) => ({ x: hash(i % u, Math.floor(i / u), 21), y: hash(i % u, Math.floor(i / u), 22) }))
  for (let y = 0; y < n; y++) {
    const cy = Math.floor(y / step)
    const fy = y / step - cy
    for (let x = 0; x < n; x++) {
      const cx = Math.floor(x / step)
      const fx = x / step - cx
      let d1 = 8
      let d2 = 8
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const p = points[((cy + j + u) % u) * u + ((cx + i + u) % u)]
          const dx = i + p.x - fx
          const dy = j + p.y - fy
          const d = dx * dx + dy * dy
          if (d < d1) {
            d2 = d1
            d1 = d
          } else if (d < d2) d2 = d
        }
      const k = (y * n + x) * 4
      out[k] = cloud[y * n + x] * 255
      out[k + 2] = Math.min(1, Math.sqrt(d1)) * 255
      out[k + 3] = Math.min(1, Math.sqrt(d2) - Math.sqrt(d1)) * 255
    }
  }
  return out
}

let noise: Texture | undefined
function noiseTexture(): Texture {
  noise ??= Texture.from({ resource: noisePixels(), width: NOISE_PX, height: NOISE_PX, format: 'rgba8unorm', alphaMode: 'no-premultiply-alpha', scaleMode: 'linear', addressMode: 'repeat' })
  return noise
}

// ---------------------------------------------------------------- little pictures

function canvas(size: number, draw: (x: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = c.getContext('2d')
  if (x) draw(x)
  return Texture.from(c)
}

/** A round picture that fades from the middle: [distance 0 to 1, opacity] stops. */
const round = (size: number, stops: [number, number][]): Texture =>
  canvas(size, (x) => {
    const r = size / 2
    const g = x.createRadialGradient(r, r, 0, r, r, r)
    for (const [at, a] of stops) g.addColorStop(at, `rgba(255,255,255,${a})`)
    x.fillStyle = g
    x.fillRect(0, 0, size, size)
  })

const RUNES: [number, number, number, number][][] = [
  [[0, -20, 0, 20], [0, -20, 12, -8], [0, -4, 12, 8]],
  [[-10, -20, -10, 20], [-10, -18, 10, 0], [10, 0, -10, 18]],
  [[0, -20, 0, 20], [-12, -14, 0, 0], [12, -14, 0, 0]],
  [[-10, -20, 10, 20], [10, -20, -10, 20], [-13, 0, 13, 0]],
  [[-9, 20, -9, -20], [-9, -20, 10, -10], [10, -10, 10, 20]]
]

const DRAW: Record<BitName, () => Texture> = {
  soft: () => round(128, [[0, 1], [0.12, 0.78], [0.25, 0.53], [0.4, 0.31], [0.55, 0.155], [0.7, 0.065], [0.85, 0.018], [1, 0]]),
  spark: () => round(64, [[0, 1], [0.18, 0.95], [0.4, 0.25], [1, 0]]),
  disc: () => round(128, [[0, 1], [0.4, 0.94], [0.6, 0.68], [0.75, 0.36], [0.88, 0.1], [1, 0]]),
  ring: () => round(256, [[0, 0], [0.6, 0], [0.86, 0.16], [0.93, 1], [0.96, 0.5], [1, 0]]),
  puff: () =>
    canvas(128, (x) => {
      for (let i = 0; i < 26; i++) {
        const a = hash(i, 1, 60) * 6.3
        const d = hash(i, 2, 60) * 34
        const r = 14 + hash(i, 3, 60) * 16
        const cx = 64 + Math.cos(a) * d
        const cy = 64 + Math.sin(a) * d
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, r)
        g.addColorStop(0, 'rgba(255,255,255,.16)')
        g.addColorStop(1, 'rgba(255,255,255,0)')
        x.fillStyle = g
        x.fillRect(0, 0, 128, 128)
      }
    }),
  drop: () =>
    canvas(64, (x) => {
      const g = x.createRadialGradient(38, 32, 2, 34, 32, 26)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.35, 'rgba(210,210,210,.95)')
      g.addColorStop(0.8, 'rgba(150,150,150,.8)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = g
      x.beginPath()
      x.moveTo(2, 32)
      x.quadraticCurveTo(30, 14, 46, 18)
      x.arc(46, 32, 14, -Math.PI / 2, Math.PI / 2)
      x.quadraticCurveTo(30, 50, 2, 32)
      x.fill()
    }),
  shard: () =>
    canvas(64, (x) => {
      const g = x.createLinearGradient(0, 24, 0, 40)
      g.addColorStop(0, '#fff')
      g.addColorStop(0.5, '#dfeffa')
      g.addColorStop(1, '#86b4d2')
      x.fillStyle = g
      x.beginPath()
      x.moveTo(62, 32)
      for (const [a, b] of [[40, 25], [4, 30], [2, 33], [36, 40]]) x.lineTo(a, b)
      x.closePath()
      x.fill()
      x.strokeStyle = 'rgba(255,255,255,.9)'
      x.beginPath()
      x.moveTo(62, 32)
      x.lineTo(6, 31)
      x.stroke()
    }),
  leaf: () =>
    canvas(64, (x) => {
      x.translate(32, 32)
      x.fillStyle = '#fff'
      x.beginPath()
      x.moveTo(-28, 0)
      x.quadraticCurveTo(-6, -20, 28, 0)
      x.quadraticCurveTo(-6, 20, -28, 0)
      x.fill()
      x.strokeStyle = 'rgba(20,40,10,.5)'
      x.lineWidth = 2
      x.beginPath()
      x.moveTo(-28, 0)
      x.lineTo(24, 0)
      for (const q of [-12, 0, 11]) {
        x.moveTo(q, 0)
        x.lineTo(q + 8, -8)
        x.moveTo(q, 0)
        x.lineTo(q + 8, 8)
      }
      x.stroke()
    }),
  feather: () =>
    canvas(64, (x) => {
      x.translate(32, 32)
      x.fillStyle = '#fff'
      x.beginPath()
      x.moveTo(-30, 2)
      x.quadraticCurveTo(-6, -15, 28, -3)
      x.quadraticCurveTo(31, 0, 27, 3)
      x.quadraticCurveTo(-4, 13, -30, 2)
      x.fill()
      x.globalCompositeOperation = 'destination-out'
      x.lineWidth = 1.6
      for (const q of [-12, -2, 9]) {
        x.beginPath()
        x.moveTo(q, 0)
        x.lineTo(q - 9, 12)
        x.moveTo(q + 4, 0)
        x.lineTo(q - 5, -13)
        x.stroke()
      }
      x.globalCompositeOperation = 'source-over'
      x.strokeStyle = 'rgba(150,140,130,.9)'
      x.lineWidth = 1.5
      x.beginPath()
      x.moveTo(-32, 2)
      x.lineTo(26, 0)
      x.stroke()
    }),
  rune0: () => runePicture(0),
  rune1: () => runePicture(1),
  rune2: () => runePicture(2),
  rune3: () => runePicture(3),
  rune4: () => runePicture(4)
}

function runePicture(i: number): Texture {
  return canvas(64, (x) => {
    x.translate(32, 32)
    x.strokeStyle = '#fff'
    x.shadowColor = '#fff'
    x.shadowBlur = 7
    x.lineWidth = 4.5
    x.lineCap = 'round'
    x.beginPath()
    for (const [a, b, c, d] of RUNES[i]) {
      x.moveTo(a, b)
      x.lineTo(c, d)
    }
    x.stroke()
  })
}

const pictures = new Map<BitName, Texture>()
function picture(name: BitName): Texture {
  let t = pictures.get(name)
  if (!t) pictures.set(name, (t = DRAW[name]()))
  return t
}

// ---------------------------------------------------------------- programs

const programs = new Map<string, GlProgram>()
function program(name: string, main: () => string): GlProgram {
  let p = programs.get(name)
  if (!p) programs.set(name, (p = GlProgram.from({ vertex: VERT, fragment: COMMON + main(), name: `fx-${name}` })))
  return p
}

const square = new Geometry({ attributes: { aPosition: [-1, -1, 1, -1, 1, 1, -1, 1], aUV: [-1, -1, 1, -1, 1, 1, -1, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] })

interface Uniforms {
  uT: number
  uK: number
  uA: number
  uX: number
  uS: number
  uZ: Float32Array
  uC1: Float32Array
  uC2: Float32Array
}

interface Living {
  mesh: Mesh<Geometry, Shader>
  u: Uniforms
}

/** Points in a strip's outline: longer paths are thinned to this. */
const STRIP = 40

function stripGeometry(): Geometry {
  const index: number[] = []
  for (let i = 0; i < STRIP - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  return new Geometry({ attributes: { aPosition: new Float32Array(STRIP * 4), aUV: new Float32Array(STRIP * 4) }, indexBuffer: index })
}

function living(p: GlProgram, geometry = square): Living {
  const group = new UniformGroup({
    uT: { value: 0, type: 'f32' },
    uK: { value: 0, type: 'f32' },
    uA: { value: 1, type: 'f32' },
    uX: { value: 1, type: 'f32' },
    uS: { value: 0, type: 'f32' },
    uZ: { value: new Float32Array(2), type: 'vec2<f32>' },
    uC1: { value: new Float32Array(3), type: 'vec3<f32>' },
    uC2: { value: new Float32Array(3), type: 'vec3<f32>' }
  })
  const n = noiseTexture()
  const shader = new Shader({ glProgram: p, resources: { u: group, uN: n.source, uNSampler: n.source.style } })
  return { mesh: new Mesh({ geometry, shader }), u: group.uniforms as unknown as Uniforms }
}

const setColor = (out: Float32Array, c: number): void => {
  out[0] = ((c >> 16) & 255) / 255
  out[1] = ((c >> 8) & 255) / 255
  out[2] = (c & 255) / 255
}

// ---------------------------------------------------------------- painting

interface Pool<T> {
  items: T[]
  used: number
}

/** Draws an effect's living materials and little pictures. Everything is asked for again each frame. */
export class Paint implements Painter {
  private bodies = new Map<string, Pool<Living>>()
  private bits = new Map<string, Pool<Sprite>>()
  private groups = new Map<string, Container>()

  constructor(private layers: PaintLayers, private cell: number) {}

  /** Bodies lie under what is drawn by hand (0), solid bits over it, and light over everything. */
  private group(layer: keyof PaintLayers, kind: 'body' | 'solid' | 'light'): Container {
    const key = `${layer} ${kind}`
    let g = this.groups.get(key)
    if (!g) {
      this.groups.set(key, (g = new Container()))
      g.zIndex = kind === 'body' ? -1 : kind === 'solid' ? 1 : 2
      this.layers[layer].sortableChildren = true
      this.layers[layer].addChild(g)
    }
    return g
  }

  begin(): void {
    for (const p of this.bodies.values()) p.used = 0
    for (const p of this.bits.values()) p.used = 0
  }

  /** Hide what this frame didn't ask for. */
  end(): void {
    for (const p of this.bodies.values()) for (let i = p.used; i < p.items.length; i++) p.items[i].mesh.visible = false
    for (const p of this.bits.values()) for (let i = p.used; i < p.items.length; i++) p.items[i].visible = false
  }

  private take(layer: keyof PaintLayers, name: string, main: () => string, geometry?: () => Geometry): Living {
    const key = `${layer} ${name}`
    let pool = this.bodies.get(key)
    if (!pool) this.bodies.set(key, (pool = { items: [], used: 0 }))
    let l = pool.items[pool.used++]
    if (!l) {
      l = living(program(name, main), geometry?.())
      l.u.uS = pool.used
      pool.items.push(l)
      this.group(layer, 'body').addChild(l.mesh)
    }
    l.mesh.visible = true
    return l
  }

  private look(u: Uniforms, rx: number, ry: number, o: BodyLook): void {
    u.uT = o.t
    u.uK = Math.min(1, Math.max(0, o.k))
    u.uA = o.alpha ?? 1
    u.uX = o.x ?? 1
    u.uS = ((o.seed ?? 0) * 3.717 + 1.3) % 8
    // Bigger things show more noise, but not in full proportion: small flames are not miniatures of big ones.
    const r = Math.min(rx, ry)
    const units = 1.6 * Math.sqrt(Math.max(0.08, r / this.cell))
    u.uZ[0] = (units * rx) / r
    u.uZ[1] = (units * ry) / r
    setColor(u.uC1, o.c1)
    setColor(u.uC2, o.c2)
  }

  private put(layer: keyof PaintLayers, name: string, main: () => string, at: P, rx: number, ry: number, rot: number, o: BodyLook): void {
    if ((o.alpha ?? 1) <= 0.004 || rx < 1 || ry < 1) return
    const { mesh, u } = this.take(layer, name, main)
    mesh.position.set(at.x, at.y)
    mesh.scale.set(rx, ry)
    mesh.rotation = rot
    this.look(u, rx, ry, o)
  }

  body(layer: keyof PaintLayers, shape: Shape, m: LivingMaterial, at: P, rx: number, ry: number, rot: number, o: BodyLook): void {
    this.put(layer, `${shape}-${m}`, () => `${SHAPES[shape]}\n${PAINTS[m]}\nvoid main(){finalColor=paint(shape(vUV))*uA;}`, at, rx, ry, rot, o)
  }

  stream(layer: keyof PaintLayers, m: LivingMaterial, path: P[], width: number, o: BodyLook): void {
    if (path.length < 2 || width < 1 || (o.alpha ?? 1) <= 0.004) return
    const { mesh, u } = this.take(layer, `stream-${m}`, () => `${SHAPES.stream}\n${PAINTS[m]}\nvoid main(){finalColor=paint(shape(vUV))*uA;}`, stripGeometry)
    const at = mesh.geometry.getBuffer('aPosition')
    const uv = mesh.geometry.getBuffer('aUV')
    const n = Math.min(STRIP, path.length)
    let len = 0
    const far: number[] = [0]
    for (let i = 1; i < path.length; i++) far.push((len += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)))
    if (len < 2) {
      mesh.visible = false
      return
    }
    for (let i = 0; i < STRIP; i++) {
      const j = i < n ? Math.round((i * (path.length - 1)) / (n - 1)) : path.length - 1
      const a = path[Math.max(0, j - 1)]
      const b = path[Math.min(path.length - 1, j + 1)]
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const nx = (-(b.y - a.y) / d) * width * 0.5
      const ny = ((b.x - a.x) / d) * width * 0.5
      at.data.set([path[j].x + nx, path[j].y + ny, path[j].x - nx, path[j].y - ny], i * 4)
      const x = (far[j] / len) * 2 - 1
      uv.data.set([x, 1, x, -1], i * 4)
    }
    at.update()
    uv.update()
    this.look(u, len / 2, width / 2, o)
  }

  ground(name: FloorName, at: P, r: number, o: BodyLook, cone?: number): void {
    // A cone's mark is the slice of a round one that the cone covered.
    const edge = cone === undefined ? '' : '*smoothstep(-.03,.09,vUV.x*.5-abs(vUV.y)+(F(vUV*uZ*1.3+uS)-.5)*.14)'
    this.put('floor', cone === undefined ? name : `${name}-cone`, () => `${FLOORS[name]}\nvoid main(){finalColor=o(vUV)*uA*smoothstep(1.,.96,length(vUV))${edge};}`, at, r, r, cone ?? 0, o)
  }

  bit(layer: keyof PaintLayers, name: BitName, at: P, w: number, h: number, rot: number, color: number, alpha: number, light = true): void {
    if (alpha <= 0.01 || w < 0.3 || h < 0.3) return
    const key = `${layer} ${light ? 'light' : 'solid'}`
    let pool = this.bits.get(key)
    if (!pool) this.bits.set(key, (pool = { items: [], used: 0 }))
    let s = pool.items[pool.used]
    if (!s) {
      s = new Sprite()
      s.anchor.set(0.5)
      if (light) s.blendMode = 'add'
      pool.items.push(s)
      this.group(layer, light ? 'light' : 'solid').addChild(s)
    }
    const t = picture(name)
    s.texture = t
    s.visible = true
    s.position.set(at.x, at.y)
    s.rotation = rot
    s.scale.set(w / t.width, h / t.height)
    s.tint = color
    s.alpha = Math.min(1, alpha)
    pool.used++
  }

  glow(layer: keyof PaintLayers, at: P, r: number, color: number, alpha: number): void {
    this.bit(layer, 'soft', at, r * 2, r * 2, 0, color, alpha)
  }

  disc(layer: keyof PaintLayers, at: P, r: number, color: number, alpha: number): void {
    this.bit(layer, 'disc', at, r * 2.9, r * 2.9, 0, color, alpha)
  }

  destroy(): void {
    for (const p of this.bodies.values()) for (const l of p.items) if (!l.mesh.destroyed) {
      const { shader, geometry } = l.mesh
      l.mesh.destroy()
      if (geometry !== square) geometry.destroy(true)
      shader?.destroy()
    }
    for (const g of this.groups.values()) if (!g.destroyed) g.destroy({ children: true })
    this.bodies.clear()
    this.bits.clear()
    this.groups.clear()
  }
}
