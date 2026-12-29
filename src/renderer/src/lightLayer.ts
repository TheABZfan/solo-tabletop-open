import { Container, GlProgram, Mesh, Geometry, Shader, Sprite, Texture, type TextureSource } from 'pixi.js'
import type { SceneView } from '../../shared/scene'
import type { TimeOfDay, Weather } from '../../shared/places'
import { fullWall, isArea, isLifted, outlineOf } from '../../shared/raise'
import { FALLOFF, UNDERGROUND, daylight, fades, mapLamps, movingLamps, tokenLight, type Hour, type Lamp, type RGB } from '../../shared/mapLight'
import type { Building } from '../../shared/roofs'
import { JAMB, PANES, frame, isOpening, letsThrough, spanOf, type Opening } from '../../shared/openings'
import { corner, objectBlocks, objectBox, seenOver, segDistance, sightBlockers, visibilityPolygon, type Pt, type Seg } from '../../shared/sight'
import { sizeSquares, type TokenSize } from '../../shared/geometry'
import { SOFT, type LightRead } from './raisedLayer'
import { CELL, MARGIN } from './mapSize'

/**
 * Real light on a battlemap. One small picture holds how much light, and of what colour, falls on every spot of a
 * floor: the hour under the open sky with the shadows of houses, trees and creatures, the dimmer rooms, and every
 * lamp, torch and spell with the shadows it throws. The floor is multiplied by it; walls and furniture read it at
 * their foot (raisedLayer.ts), creatures at their feet.
 *
 * It is only a look: what the party may see is the fog's business. Nothing is worked out again while nothing moves,
 * and nothing in it is random, so it never flickers.
 */

type Ctx = CanvasRenderingContext2D
/** Light is kept at half strength in the picture (see SOFT). */
const rgb = (c: RGB, k = 0.5): string => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v * k)) * 255)).join(',')})`
const make = (w: number, h: number): Ctx => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, w)
  c.height = Math.max(1, h)
  return c.getContext('2d')!
}

/** The smallest shape without dents round some points. */
function hull(p: Pt[]): Pt[] {
  const s = [...p].sort((a, b) => a.x - b.x || a.y - b.y)
  const half = (list: Pt[]): Pt[] => {
    const out: Pt[] = []
    for (const q of list) {
      while (out.length > 1 && (out[out.length - 1].x - out[out.length - 2].x) * (q.y - out[out.length - 2].y) - (out[out.length - 1].y - out[out.length - 2].y) * (q.x - out[out.length - 2].x) <= 0) out.pop()
      out.push(q)
    }
    out.pop()
    return out
  }
  return [...half(s), ...half([...s].reverse())]
}
const shift = (p: Pt[], v: Pt, k: number): Pt[] => p.map((q) => ({ x: q.x + v.x * k, y: q.y + v.y * k }))
const round = (x: number, y: number, r: number, n = 14): Pt[] => Array.from({ length: n }, (_, i) => ({ x: x + Math.cos((i / n) * Math.PI * 2) * r, y: y + Math.sin((i / n) * Math.PI * 2) * r }))

/** Light that a spell throws for a moment. */
export interface Burst {
  x: number
  y: number
  r: number
  color: RGB
  power: number
  ms: number
  age: number
}

export interface LightScene {
  scene: SceneView
  level: number
  /** Says when the map itself changed. */
  mapKey: string
  /** Under the open sky (houses aside). */
  sky: boolean
  time?: TimeOfDay
  weather?: Weather
  houses: Building[]
  /** The houses whose roof is on: they throw a house's shadow, not that of their walls. */
  roofed: (b: Building) => boolean
  /** Where each token is drawn now, in squares. */
  at: (id: string) => Pt | null
  /** How well they see a spot, 0 to 1: a flame they haven't seen doesn't shine through the fog. */
  sees: (x: number, y: number) => number
}

const SHOW_VERT = `#version 300 es
in vec2 aPosition;out vec2 vUV;
uniform mat3 uProjectionMatrix;uniform mat3 uWorldTransformMatrix;uniform mat3 uTransformMatrix;
void main(){vUV=aPosition;gl_Position=vec4((uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix*vec3(aPosition,1.)).xy,0.,1.);}`
/** Only where this floor is painted: over its gaps the floor below has its own light. */
const SHOW_FRAG = `#version 300 es
precision mediump float;
in vec2 vUV;out vec4 finalColor;uniform sampler2D uLight;uniform sampler2D uGround;
${SOFT}
void main(){float a=texture(uGround,vUV).a;finalColor=vec4(soft(texture(uLight,vUV).rgb)*a,a);}`

let glowTexture: Texture | null = null
function softGlow(): Texture {
  if (glowTexture) return glowTexture
  const x = make(128, 128)
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [[0, 1], [0.12, 0.62], [0.3, 0.26], [0.6, 0.07], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`)
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  return (glowTexture = Texture.from(x.canvas))
}

export class LightLayer {
  /** Laid over the floor, darkening and colouring it. */
  readonly film = new Container()
  /** The shine of flames, over what stands on the map. */
  readonly glow = new Container()
  private light = make(1, 1)
  private texture: Texture | null = null
  private mesh: Mesh<Geometry, Shader> | null = null
  private base = make(1, 1)
  private baseKey = ''
  private key = ''
  private k = 16
  private walls: Seg[] = []
  private wallsFor = ''
  private fixed: Lamp[] = []
  private lamps: Lamp[] = []
  private polys = new Map<string, { key: string; polys: Pt[][] }>()
  private hour: Hour = daylight()
  private now: LightScene | null = null
  private bursts: Burst[] = []
  private flames: { s: Sprite; l: Lamp; seed: number; shown: number }[] = []
  private clock = 0

  clear(): void {
    this.film.visible = this.glow.visible = false
    this.now = null
    this.baseKey = this.key = this.wallsFor = ''
  }

  /** Its floor's picture is about to be painted anew. */
  letGo(): void {
    if (this.mesh?.shader) this.mesh.shader.resources.uGround = Texture.WHITE.source
  }

  /** A spell or a blow lights up the place, and fades. */
  burst(b: Omit<Burst, 'age'>): void {
    this.bursts.push({ ...b, age: 0 })
  }

  /** The map, the hour or somebody's place changed. `ground`: this floor's painted picture. */
  update(s: LightScene, ground: Texture | null): void {
    this.now = s
    const { cols, rows } = s.scene.grid
    const k = Math.max(5, Math.min(16, Math.floor(1536 / Math.max(cols, rows))))
    if (this.k !== k || this.light.canvas.width !== cols * k || this.light.canvas.height !== rows * k || !this.texture) {
      this.k = k
      this.light = make(cols * k, rows * k)
      this.base = make(cols * k, rows * k)
      this.mesh?.shader?.destroy()
      this.mesh?.destroy()
      this.mesh = null
      this.texture?.destroy(true)
      this.texture = Texture.from(this.light.canvas)
      this.baseKey = this.key = ''
    }
    if (!this.mesh) {
      const geometry = new Geometry({ attributes: { aPosition: [0, 0, 1, 0, 1, 1, 0, 1] }, indexBuffer: [0, 1, 2, 0, 2, 3] })
      const glProgram = GlProgram.from({ vertex: SHOW_VERT, fragment: SHOW_FRAG, name: 'map-light' })
      this.mesh = new Mesh({ geometry, shader: new Shader({ glProgram, resources: { uLight: this.texture.source, uGround: Texture.WHITE.source } }) })
      this.mesh.blendMode = 'multiply'
      this.film.addChild(this.mesh)
    }
    this.mesh.position.set(MARGIN, MARGIN)
    this.mesh.scale.set(cols * CELL, rows * CELL)
    this.mesh.shader!.resources.uGround = (ground ?? Texture.WHITE).source
    this.film.visible = this.glow.visible = true
    if (this.wallsFor !== s.mapKey) {
      this.wallsFor = s.mapKey
      this.walls = sightBlockers({ grid: s.scene.grid, map: s.scene.map.filter((sh) => !seenOver(sh)) }, 'light')
      this.fixed = mapLamps(s.scene)
      this.polys.clear()
      // An opened door changes the light though the hour and the lamps stay the same.
      this.baseKey = this.key = ''
      this.lightFlames()
    }
    this.compose(false)
  }

  /** What walls and furniture need to know. */
  read(): LightRead {
    const s = this.now
    if (!s || !this.texture) return { source: null, top: [1, 1, 1], sun: [0, 0, 0] }
    const top = s.sky ? this.hour.sky : UNDERGROUND
    const f = this.hour.fall
    const n = Math.hypot(f.x, f.y)
    return { source: this.source, top: s.sky ? top : (top.map((v) => v * 0.92) as RGB), sun: s.sky ? [-f.x / n, -f.y / n, 0.12 + this.hour.shadow * 0.45] : [-0.62, -0.78, 0.14] }
  }

  /** The light under the open sky. */
  get sky(): RGB {
    return this.hour.sky
  }

  get source(): TextureSource | null {
    return this.texture?.source ?? null
  }

  /** The light on a creature standing here. */
  on(x: number, y: number, id?: string): RGB {
    const s = this.now
    if (!s) return [1, 1, 1]
    const base = !s.sky ? UNDERGROUND : s.houses.some((b) => b.has(x, y)) ? this.hour.room : this.hour.sky
    const out: RGB = [...base]
    for (const l of [...this.lamps, ...this.lit()]) {
      const d = Math.hypot(l.x - x, l.y - y)
      if (d >= l.r) continue
      const poly = this.polys.get(this.nameOf(l))?.polys[0]
      if (d > 0.7 && l.by !== id && poly && !inside(poly, x, y)) continue
      const k = fades(d / l.r) * l.power
      for (let i = 0; i < 3; i++) out[i] += l.color[i] * k
    }
    return tokenLight(out)
  }

  private lit(): Lamp[] {
    return this.bursts.flatMap((b) => {
      // Up at once, then away in one smooth fall.
      const t = b.age / b.ms
      const k = t < 0.08 ? t / 0.08 : (1 - (t - 0.08) / 0.92) ** 1.7
      return k > 0.003 ? [{ x: b.x, y: b.y, r: b.r, color: b.color, power: b.power * k }] : []
    })
  }

  private nameOf(l: Lamp): string {
    return `${l.x.toFixed(2)},${l.y.toFixed(2)},${l.r.toFixed(1)},${l.by ?? ''}`
  }

  private compose(force: boolean): void {
    const s = this.now
    if (!s) return
    this.paintBase(s)
    this.lamps = [...this.fixed, ...movingLamps(s.scene, s.at)]
    const people = s.scene.tokens.flatMap((t) => {
      const p = s.at(t.id)
      if (!p || t.spell || (t.elevation ?? 0) > 12) return []
      return [{ id: t.id, x: p.x, y: p.y, r: 0.27 * (t.size === 'tiny' ? 0.5 : sizeSquares(t.size as TokenSize)) }]
    })
    const bursts = this.lit()
    const key = JSON.stringify([this.baseKey, this.lamps.map((l) => this.nameOf(l)), people.map((p) => [p.id, Math.round(p.x * 24), Math.round(p.y * 24)]), bursts.map((b) => [b.x, b.y, Math.round(b.power * 200)])])
    if (!force && key === this.key) return
    this.key = key
    const x = this.light
    const K = this.k
    const { cols, rows } = s.scene.grid
    x.globalCompositeOperation = 'copy'
    x.drawImage(this.base.canvas, 0, 0)
    x.globalCompositeOperation = 'source-over'
    if (s.sky && this.hour.shadow > 0.02) {
      // Creatures' own shadows under the sky.
      x.save()
      x.filter = `blur(${K * 0.06}px)`
      x.fillStyle = `rgba(14,14,34,${this.hour.shadow})`
      x.beginPath()
      for (const p of people) {
        if (s.houses.some((b) => b.has(p.x, p.y))) continue
        const f = this.hour.fall
        const long = Math.min(1.1, Math.hypot(f.x, f.y)) / Math.hypot(f.x, f.y)
        path(x, hull([...round(p.x, p.y, p.r), ...shift(round(p.x, p.y, p.r * 0.8), f, 0.62 * long * (p.r / 0.27))]), K)
      }
      x.fill('nonzero')
      x.restore()
    }
    x.globalCompositeOperation = 'lighter'
    const used = new Set<string>()
    for (const l of [...this.lamps, ...bursts]) {
      const name = this.nameOf(l)
      used.add(name)
      const near = people.filter((p) => p.id !== l.by && Math.hypot(p.x - l.x, p.y - l.y) < l.r + 1 && Math.hypot(p.x - l.x, p.y - l.y) > p.r + 0.12)
      const pk = near.map((p) => `${p.id}:${Math.round(p.x * 24)},${Math.round(p.y * 24)}`).join(';')
      let hit = this.polys.get(name)
      if (!hit || hit.key !== pk) {
        const walls = this.walls.filter((w) => segDistance(l, w) <= l.r && segDistance(l, w) > 0.02)
        // The lamp has a size: from three spots a little apart, so its shadows have soft edges.
        const polys = [[0, 0], [0.11, 0.05], [-0.07, 0.1], [-0.04, -0.12]].map(([dx, dy]) => {
          const at = { x: Math.max(0.01, Math.min(cols - 0.01, l.x + dx)), y: Math.max(0.01, Math.min(rows - 0.01, l.y + dy)) }
          const bodies = near.map((p): Seg => {
            const a = Math.atan2(p.y - at.y, p.x - at.x) + Math.PI / 2
            return { a: { x: p.x + Math.cos(a) * p.r, y: p.y + Math.sin(a) * p.r }, b: { x: p.x - Math.cos(a) * p.r, y: p.y - Math.sin(a) * p.r } }
          })
          return visibilityPolygon(at, [...walls, ...bodies], s.scene.grid)
        })
        this.polys.set(name, (hit = { key: pk, polys }))
      }
      for (const poly of hit.polys) {
        x.save()
        x.beginPath()
        path(x, poly, K)
        x.clip()
        const g = x.createRadialGradient(l.x * K, l.y * K, 0, l.x * K, l.y * K, l.r * K)
        for (const [t, a] of FALLOFF) g.addColorStop(t, `rgba(${l.color.map((v) => Math.round(v * 255)).join(',')},${((Math.min(1, a * l.power) * 0.5) / hit.polys.length).toFixed(4)})`)
        x.fillStyle = g
        x.fillRect((l.x - l.r) * K, (l.y - l.r) * K, l.r * 2 * K, l.r * 2 * K)
        x.restore()
      }
    }
    x.globalCompositeOperation = 'source-over'
    for (const n of this.polys.keys()) if (!used.has(n)) this.polys.delete(n)
    this.texture!.source.update()
  }

  /** Sky, rooms and the shadows of what doesn't move. */
  private paintBase(s: LightScene): void {
    const light = s.scene.fog?.light
    const key = JSON.stringify([s.sky, s.time, s.weather, light, s.houses.map((b) => [b.id, s.roofed(b)]), s.scene.id, s.level])
    if (key === this.baseKey) return
    this.baseKey = key
    this.hour = daylight(s.time, s.weather, light)
    const x = this.base
    const K = this.k
    const { width, height } = x.canvas
    x.globalCompositeOperation = 'source-over'
    x.fillStyle = rgb(s.sky ? this.hour.sky : UNDERGROUND)
    x.fillRect(0, 0, width, height)
    if (!s.sky) return
    if (this.hour.shadow > 0.02) {
      const shade = make(width, height)
      shade.fillStyle = '#0e0e24'
      shade.beginPath()
      for (const p of this.shadows(s)) path(shade, p, K)
      shade.fill('nonzero')
      x.save()
      x.globalAlpha = this.hour.shadow
      x.filter = `blur(${K * 0.09}px)`
      x.drawImage(shade.canvas, 0, 0)
      x.restore()
    }
    // Rooms have their own light, dusky along the walls.
    // One with windows has its light from them, so it is a little darker away from them.
    const lit = new Set(s.houses.filter((b) => s.scene.map.some((o) => o.type === 'window' && touches(o, b))))
    const w = s.scene.grid.cols * 4
    for (const b of s.houses) {
      x.fillStyle = rgb(this.hour.room, lit.has(b) ? (s.time === 'night' ? 0.46 : 0.39) : 0.5)
      for (let k = 0; k < b.mask.length; k++) if (b.mask[k]) x.fillRect(((k % w) / 4) * K, (Math.floor(k / w) / 4) * K, K / 4 + 0.5, K / 4 + 0.5)
    }
    this.throughWindows(s)
  }

  /** Daylight, or the moon's, that falls in through windows and open doors: a soft glow, and the sun's own patch on the floor. */
  private throughWindows(s: LightScene): void {
    const x = this.base
    const K = this.k
    const f = this.hour.fall
    const { sky, room, shadow } = this.hour
    for (const o of s.scene.map) {
      if (!isOpening(o)) continue
      try {
        if (!letsThrough(o).light) continue
        const at = frame(o)
        const n = spanOf(o)
        const isIn = (v: number): boolean => s.houses.some((b) => b.has(...at(n / 2, v)))
        // Only from the open sky into a house.
        const s1 = isIn(-0.5) && !isIn(0.5) ? -1 : isIn(0.5) && !isIn(-0.5) ? 1 : 0
        if (!s1) continue
        const pt = (u: number, v: number): Pt => { const [px, py] = at(u, s1 * v); return { x: px, y: py } }
        const mid = pt(n / 2, 0.08)
        const small = o.type === 'window' && o.style === 'slit'
        const reach = (small ? 2 : 3.2) + n * 0.8
        // Nothing shines back out: the opening itself is wall for this light.
        const own: Seg = { a: pt(-0.02, 0), b: pt(n + 0.02, 0) }
        const inner = visibilityPolygon(mid, [own, ...this.walls.filter((w) => segDistance(mid, w) <= 6)], s.scene.grid)
        x.save()
        x.beginPath()
        path(x, inner, K)
        x.clip()
        x.globalCompositeOperation = 'lighter'
        const g = x.createRadialGradient(mid.x * K, mid.y * K, 0, mid.x * K, mid.y * K, reach * K)
        const c = sky.map((v, i) => Math.round(Math.min(1, v * 0.5 + Math.max(0, v - room[i])) * 255)).join(',')
        const p = small ? 0.08 : 0.16
        for (const [t, a] of [[0, p], [0.4, p * 0.5], [1, 0]]) g.addColorStop(t, `rgba(${c},${a})`)
        x.fillStyle = g
        x.fillRect((mid.x - reach) * K, (mid.y - reach) * K, reach * 2 * K, reach * 2 * K)
        // The sun's patch, where it shines this way.
        const inward = { x: pt(0, 1).x - pt(0, 0).x, y: pt(0, 1).y - pt(0, 0).y }
        const into = f.x * inward.x + f.y * inward.y
        if (shadow > 0.05 && into > 0.25) {
          // Long enough to be seen past the wall's own height, never across the whole room.
          const [from, to] = [(o.type === 'window' ? 0.55 : 0) / into, Math.min(2.4, 2.2 * into + 0.9) / into]
          const style = o.type === 'window' ? (o.style ?? 'glass') : o.style
          const [u0, u1] = small ? [n / 2 - 0.07, n / 2 + 0.07] : [JAMB, n - JAMB]
          const bars = style === 'bars' || style === 'barred' || style === 'portcullis' ? 4 * n : style === 'stained' ? 3 * n : o.type === 'window' && !o.open ? 2 * n : 1
          x.filter = `blur(${K * 0.035}px)`
          const pane0 = style === 'stained'
          for (let i = 0; i < bars; i++) {
            const w = (u1 - u0) / bars
            const gap = bars > 1 ? w * (style === 'glass' || style === 'leaded' ? 0.05 : pane0 ? 0.08 : 0.2) : 0
            const e = [pt(u0 + w * i + gap, 0.05), pt(u0 + w * (i + 1) - gap, 0.05)]
            const pane = style === 'stained' ? PANES[i % PANES.length] : null
            const col = pane !== null ? [(pane >> 16) & 255, (pane >> 8) & 255, pane & 255] : sky.map((v) => Math.round(v * 255 * 0.95))
            x.fillStyle = `rgba(${col.join(',')},${((0.16 + shadow * 0.5) * (pane !== null ? 1.9 : s.time === 'night' ? 1.7 : 1)).toFixed(3)})`
            x.beginPath()
            path(x, [...shift(e, f, from), ...shift([...e].reverse(), f, to)], K)
            x.fill()
          }
        }
        x.restore()
      } catch {
        // a bad shape lets in no light
      }
    }
  }

  /** The ground every wall, tree and house shades, for this hour's sun. */
  private shadows(s: LightScene): Pt[][] {
    const out: Pt[][] = []
    const v = this.hour.fall
    const cast = (p: Pt[], h: number, from = 0): void => void out.push(hull([...shift(p, v, from), ...shift(p, v, h)]))
    const roofed = s.houses.filter((b) => s.roofed(b))
    const under = (p: Pt): boolean => roofed.some((b) => b.has(p.x, p.y))
    for (const sh of s.scene.map) {
      try {
        if (sh.type === 'line') {
          const low = seenOver(sh) ? 0.3 : ['rope', 'cliff'].includes(sh.style ?? '') ? 0 : fullWall(sh) ? 1 : 0.7
          if (!low) continue
          const pts = sh.points.map(corner)
          for (let i = 1; i < pts.length; i++) if (!under({ x: (pts[i].x + pts[i - 1].x) / 2, y: (pts[i].y + pts[i - 1].y) / 2 })) cast([pts[i - 1], pts[i]], low)
        } else if (sh.type === 'object') {
          const b = objectBox(sh)
          if (under({ x: b.cx, y: b.cy })) continue
          const r = Math.min(b.w, b.h) / 2
          if (isLifted(sh)) {
            if (['tree', 'pine'].includes(sh.what)) out.push(hull([...shift(round(b.cx, b.cy, r * 0.95), v, 0.45), ...shift(round(b.cx, b.cy, r * (sh.what === 'pine' ? 0.12 : 0.7)), v, 1.55)]))
            cast(round(b.cx, b.cy, Math.min(0.16, r * 0.3), 8), 1.1)
          } else if (objectBlocks(sh) || ['barrel', 'crate', 'cart', 'stall', 'well', 'woodpile', 'fountain', 'bush', 'dummy', 'stump', 'post', 'table', 'chest'].includes(sh.what)) {
            const [c, n] = [Math.cos(b.rot), Math.sin(b.rot)]
            const box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: b.cx + (i * b.w * 0.45 * c - j * b.h * 0.45 * n), y: b.cy + (i * b.w * 0.45 * n + j * b.h * 0.45 * c) }))
            cast(box, objectBlocks(sh) ? 0.6 : 0.34)
          }
        } else if (isArea(sh) && sh.kind === 'wall') cast(outlineOf(sh).map(([x, y]) => ({ x, y })), 1)
      } catch {
        // a bad shape throws no shadow
      }
    }
    // A roofed house: its whole block, as high as its ridge.
    const w = s.scene.grid.cols * 4
    for (const b of roofed)
      for (let j = 0; j < s.scene.grid.rows * 4; j++) {
        let from = -1
        for (let i = 0; i <= w; i++) {
          const on = i < w && b.mask[j * w + i]
          if (on && from < 0) from = i
          if (!on && from >= 0) {
            const box = [{ x: from / 4, y: j / 4 }, { x: i / 4, y: j / 4 }, { x: i / 4, y: (j + 1) / 4 }, { x: from / 4, y: (j + 1) / 4 }]
            cast(box, 1.15)
            from = -1
          }
        }
      }
    return out
  }

  /** A soft shine at every flame. */
  private lightFlames(): void {
    for (const f of this.flames) f.s.destroy()
    this.flames = this.fixed.filter((l) => l.flame).map((l, i) => {
      const s = new Sprite(softGlow())
      s.anchor.set(0.5)
      s.blendMode = 'add'
      s.position.set(MARGIN + l.x * CELL, MARGIN + l.y * CELL)
      s.tint = (Math.round(l.color[0] * 255) << 16) | (Math.round(l.color[1] * 255) << 8) | Math.round(l.color[2] * 255)
      this.glow.addChild(s)
      return { s, l, seed: i * 2.4, shown: -1 }
    })
    this.animate(0)
  }

  animate(dtMs: number): void {
    this.clock += dtMs / 1000
    for (const f of this.flames) {
      // It breathes: two slow waves, never a jump.
      const b = 0.5 * Math.sin(this.clock * 1.9 + f.seed) + 0.5 * Math.sin(this.clock * 3.1 + f.seed * 1.7)
      const want = this.now ? this.now.sees(f.l.x, f.l.y) : 0
      f.shown = f.shown < 0 || dtMs === 0 ? want : f.shown + (want - f.shown) * (1 - Math.exp(-dtMs / 160))
      f.s.visible = f.shown > 0.01
      f.s.alpha = (0.42 + 0.05 * b) * f.shown
      const size = Math.min(2.6, f.l.r * 0.42) * CELL * (1 + 0.03 * b)
      f.s.width = f.s.height = size
    }
    if (!this.bursts.length) return
    for (const b of this.bursts) b.age += dtMs
    this.bursts = this.bursts.filter((b) => b.age < b.ms)
    this.compose(true)
  }

  /** Somebody moved. */
  follow(): void {
    this.compose(false)
  }
}

/** Is this window in the wall of that house? */
function touches(o: Opening, b: Building): boolean {
  try {
    const at = frame(o)
    return [-0.5, 0.5].some((v) => b.has(...at(spanOf(o) / 2, v)))
  } catch {
    return false
  }
}

function path(c: Ctx, p: Pt[], K: number): void {
  p.forEach((q, i) => (i ? c.lineTo(q.x * K, q.y * K) : c.moveTo(q.x * K, q.y * K)))
  c.closePath()
}

function inside(p: Pt[], x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i].y > y !== p[j].y > y && x < ((p[j].x - p[i].x) * (y - p[i].y)) / (p[j].y - p[i].y) + p[i].x) hit = !hit
  return hit
}

