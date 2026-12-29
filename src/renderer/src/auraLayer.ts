import { Container, Graphics, Text } from 'pixi.js'
import type { AuraView } from '../../shared/auras'
import type { SceneView } from '../../shared/scene'
import type { LivingMaterial } from '../../shared/materials'
import { rainbow } from './arcaneKit'
import { bolt } from './bolts'
import { CELL, MARGIN } from './mapDraw'
import { Paint } from './materials'

/**
 * Auras and zones on the battlemap (Spirit Guardians, Moonbeam, Wall of Fire, Darkness...) and the
 * warm glow of lights that tokens carry. Everything is drawn here from the aura's look, animated every
 * frame: the living materials (materials.ts) fill the area, and its edge is drawn over them. Auras on a token follow the token's sprite as it walks; zones glide when the GM moves them.
 */

type P = { x: number; y: number }

const hex = (c: string): number => parseInt(c.replace('#', ''), 16) || 0xffffff
const TAU = Math.PI * 2

function mix(a: number, b: number, k: number): number {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * k
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * k
  const bl = (a & 255) + ((b & 255) - (a & 255)) * k
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl)
}

/** A small repeatable random generator, so an aura's thorns or web stay where they are. */
function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Geometry in pixels. */
interface Geo {
  c: P
  shape: AuraView['shape']
  /** circle radius, half side, or cone/line length (px). */
  reach: number
  width: number
  facing: number
  start: number
}

function inside(g: Geo, x: number, y: number): boolean {
  const dx = x - g.c.x
  const dy = y - g.c.y
  switch (g.shape) {
    case 'circle':
      return dx * dx + dy * dy <= g.reach * g.reach
    case 'square':
      return Math.abs(dx) <= g.reach && Math.abs(dy) <= g.reach
    default: {
      const ux = Math.cos(g.facing)
      const uy = Math.sin(g.facing)
      const along = dx * ux + dy * uy - g.start
      const across = Math.abs(-dx * uy + dy * ux)
      if (along <= 0 || along > g.reach) return false
      return g.shape === 'cone' ? across <= along / 2 : across <= g.width / 2
    }
  }
}

/** A size that suits the area for spacing particles: about its radius. */
function span(g: Geo): number {
  return g.shape === 'line' ? Math.max(g.width, g.reach / 2) : g.reach
}

/** Points of the outline (for cones and lines), or null for circle/square. */
function outline(g: Geo, grow = 1): number[] {
  const ux = Math.cos(g.facing)
  const uy = Math.sin(g.facing)
  const nx = -uy
  const ny = ux
  const ox = g.c.x + ux * g.start
  const oy = g.c.y + uy * g.start
  const L = g.reach * grow
  if (g.shape === 'line') {
    const w = (g.width / 2) * grow
    return [ox + nx * w, oy + ny * w, ox + ux * L + nx * w, oy + uy * L + ny * w, ox + ux * L - nx * w, oy + uy * L - ny * w, ox - nx * w, oy - ny * w]
  }
  // cone: the flat far edge of a 2024 cone, drawn slightly rounded.
  const pts = [ox, oy]
  const half = Math.atan(0.5)
  const steps = 12
  for (let i = 0; i <= steps; i++) {
    const a = g.facing - half + (2 * half * i) / steps
    const r = L / Math.cos(a - g.facing)
    pts.push(ox + Math.cos(a) * r, oy + Math.sin(a) * r)
  }
  return pts
}

function shapePath(gr: Graphics, g: Geo, grow = 1): Graphics {
  if (g.shape === 'circle') return gr.circle(g.c.x, g.c.y, g.reach * grow)
  if (g.shape === 'square') return gr.rect(g.c.x - g.reach * grow, g.c.y - g.reach * grow, g.reach * 2 * grow, g.reach * 2 * grow)
  return gr.poly(outline(g, grow))
}

interface Live {
  id: string
  view: AuraView
  /** Drawn centre (eases toward the target for zones). */
  at: P | null
  born: number
  /** Set while fading out. */
  dying?: number
  seed: () => number
  /** Fixed points inside (thorns, web knots, blades) in units of the area, refreshed when the shape changes. */
  fixed: { x: number; y: number; r: number; k: number }[]
  fixedKey: string
  base: Graphics
  glow: Graphics
  over: Graphics
  tag: Container | null
  tagText: string
}

export class AuraLayer {
  /** Under the tokens. */
  readonly under = new Container()
  /** Over the tokens: clouds of heavily obscuring auras and the name tags. */
  readonly over = new Container()
  /** The light layer lights the room for torches: here only the flame itself is drawn, and it burns steadily. */
  realLight = false
  private live = new Map<string, Live>()
  /** Lasting areas are made of the same materials as the spells: under the tokens, or over them when they hide. */
  private paint = new Paint({ floor: this.under, air: this.over, sky: this.over }, CELL)
  private time = 0
  private motion = 1
  private scene: SceneView | null = null

  constructor(private spriteAt: (tokenId: string) => P | null) {}

  /** 0 = still, 1 = full motion. */
  setMotion(m: number): void {
    this.motion = m
  }

  update(scene: SceneView | null): void {
    const sceneChanged = this.scene?.id !== scene?.id
    this.scene = scene
    const list = scene?.auras ?? []
    const seen = new Set<string>()
    for (const v of list) {
      seen.add(v.id)
      let l = this.live.get(v.id)
      if (l && l.dying !== undefined) {
        this.drop(l)
        l = undefined
      }
      if (!l) {
        const base = new Graphics()
        const glow = new Graphics()
        glow.blendMode = 'add'
        const over = new Graphics()
        this.under.addChild(base, glow)
        this.over.addChild(over)
        l = { id: v.id, view: v, at: null, born: sceneChanged ? -10000 : this.time, seed: rng(v.id), fixed: [], fixedKey: '', base, glow, over, tag: null, tagText: '' }
        this.live.set(v.id, l)
      }
      l.view = v
      if (sceneChanged) l.at = null
    }
    for (const l of this.live.values()) {
      if (seen.has(l.id) || l.dying !== undefined) continue
      if (sceneChanged) this.drop(l)
      else l.dying = this.time
    }
  }

  private drop(l: Live): void {
    l.base.destroy()
    l.glow.destroy()
    l.over.destroy()
    l.tag?.destroy({ children: true })
    this.live.delete(l.id)
  }

  /** Where the aura's centre should be now, in pixels. */
  private target(v: AuraView): P | null {
    if (v.token) {
      const s = this.spriteAt(v.token)
      if (s) return s
    }
    return { x: MARGIN + v.x * CELL, y: MARGIN + v.y * CELL }
  }

  animate(dtMs: number): void {
    this.time += dtMs * this.motion
    const t = this.time / 1000
    this.paint.begin()
    this.drawCarriedLights(t)
    for (const l of [...this.live.values()]) {
      const goal = this.target(l.view)
      if (!goal) continue
      if (!l.at || l.view.token) l.at = { ...goal }
      else {
        // Zones glide to where the GM moved them.
        const k = 1 - Math.exp(-dtMs / 160)
        const dx = goal.x - l.at.x
        const dy = goal.y - l.at.y
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) l.at = { ...goal }
        else l.at = { x: l.at.x + dx * k, y: l.at.y + dy * k }
      }
      const age = (this.time - l.born) / 1000
      let appear = Math.min(1, Math.max(0, age / 0.6))
      appear = 1 - (1 - appear) ** 3
      let fade = 1
      if (l.dying !== undefined) {
        fade = 1 - (this.time - l.dying) / 600
        if (fade <= 0 || this.motion === 0) {
          this.drop(l)
          continue
        }
      }
      this.draw(l, l.at, t, appear, fade)
    }
    this.paint.end()
  }

  /** The warm, flickering glow round tokens that carry a light (a torch, a lantern). */
  private drawCarriedLights(t: number): void {
    const scene = this.scene
    if (!scene) return
    for (const tok of scene.tokens) {
      if (!tok.light || tok.light.dim <= 0) continue
      const at = this.spriteAt(tok.id)
      if (!at) continue
      const col = hex(tok.light.color ?? '#ffb54a')
      if (this.realLight) {
        this.paint.glow('floor', at, CELL * 0.62, mix(col, 0xffffff, 0.4), 0.3)
        continue
      }
      const seed = tok.id.length * 1.7
      const flick = 1 + 0.06 * Math.sin(t * 9.3 + seed) + 0.04 * Math.sin(t * 15.7 + seed * 2) + 0.03 * Math.sin(t * 4.1)
      const bright = tok.light.bright * CELL * flick
      const dim = tok.light.dim * CELL * flick
      const dark = scene.fog?.light === 'dark'
      const a = dark ? 0.55 : 1
      this.paint.glow('floor', at, dim * 1.15, col, 0.2 * a)
      if (bright > 0) this.paint.disc('floor', at, bright, mix(col, 0xffffff, 0.25), 0.1 * a)
      this.paint.glow('floor', at, CELL * 0.5 * flick, mix(col, 0xffffff, 0.5), 0.35 * a)
    }
  }

  private draw(l: Live, at: P, t: number, appear: number, fade: number): void {
    const v = l.view
    const g: Geo = { c: at, shape: v.shape, reach: v.reach * CELL * (v.shape === 'circle' || v.shape === 'square' ? appear : 1), width: v.width * CELL, facing: v.facing, start: v.start * CELL }
    if (v.shape === 'cone' || v.shape === 'line') g.reach = v.reach * CELL * appear
    const { base, glow, over } = l
    base.clear()
    glow.clear()
    over.clear()
    const c1 = hex(v.color)
    const c2 = hex(v.color2)
    const s = v.strength * fade
    const R = span(g)
    if (R < 2) return
    const fixedKey = `${v.shape}:${Math.round(v.reach * 100)}:${Math.round(v.width * 100)}:${Math.round(v.facing * 100)}:${v.look}`
    if (fixedKey !== l.fixedKey) {
      l.fixedKey = fixedKey
      l.seed = rng(v.id)
      l.fixed = []
      const area = v.shape === 'circle' ? Math.PI * v.reach ** 2 : v.shape === 'square' ? 4 * v.reach ** 2 : v.shape === 'cone' ? v.reach ** 2 / 2 : v.reach * v.width
      const dense = v.look === 'thorns' && v.obscures ? 9 : v.look === 'flames' ? 4 : v.look === 'storm' ? 2.5 : 2.2
      const want = Math.min(180, Math.max(8, Math.round(area * dense)))
      const geo0: Geo = { c: { x: 0, y: 0 }, shape: v.shape, reach: v.reach * CELL, width: v.width * CELL, facing: v.facing, start: v.start * CELL }
      const box = (v.reach + v.start + v.width) * CELL
      if (v.look === 'force') {
        // A hex lattice rather than scattered points.
        const hr = CELL * 0.26
        const dx = hr * Math.sqrt(3)
        const dy = hr * 1.5
        for (let row = 0, y = -box; y <= box && l.fixed.length < 600; row++, y += dy) {
          for (let x = -box + (row % 2 ? dx / 2 : 0); x <= box && l.fixed.length < 600; x += dx) if (inside(geo0, x, y)) l.fixed.push({ x, y, r: l.seed(), k: l.seed() })
        }
      }
      for (let tries = 0; v.look !== 'force' && l.fixed.length < want && tries < want * 30; tries++) {
        const x = (l.seed() * 2 - 1) * box
        const y = (l.seed() * 2 - 1) * box
        if (inside(geo0, x, y)) l.fixed.push({ x, y, r: l.seed(), k: l.seed() })
      }
    }
    const pts = l.fixed.map((p) => ({ x: at.x + p.x * (g.shape === 'circle' || g.shape === 'square' ? appear : 1), y: at.y + p.y * (g.shape === 'circle' || g.shape === 'square' ? appear : 1), r: p.r, k: p.k }))
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6 + l.seed.length)
    const edge = (width: number, color: number, alpha: number, gr: Graphics = base): void => {
      shapePath(gr, g).stroke({ color, width, alpha, join: 'round' })
    }
    const soft = (color: number, alpha: number, gr: Graphics = base): void => {
      // A soft fill: stronger toward the middle for circles, a plain wash for other shapes.
      if (g.shape === 'circle') {
        for (let i = 5; i >= 1; i--) gr.circle(at.x, at.y, g.reach * (0.55 + 0.45 * (i / 5))).fill({ color, alpha: alpha / 3 })
      } else shapePath(gr, g).fill({ color, alpha })
    }

    const seed = l.id.length + l.id.charCodeAt(l.id.length - 1) * 0.37
    /** The area filled with a material, up to its edge. */
    const fill = (m: LivingMaterial, alpha: number, over = false, speed = 1, a = c1, b = c2): void => {
      const o = { k: 1 - fade, t: t * speed, c1: a, c2: b, alpha: alpha * s, seed, x: m === 'fire' || m === 'cloud' ? 1 : 0 }
      const layer = over ? 'air' : 'floor'
      if (g.shape === 'circle') this.paint.body(layer, 'area', m, at, g.reach, g.reach, 0, o)
      else if (g.shape === 'square') this.paint.body(layer, 'slab', m, at, g.reach, g.reach, 0, o)
      else {
        const mid = { x: at.x + Math.cos(g.facing) * (g.start + g.reach / 2), y: at.y + Math.sin(g.facing) * (g.start + g.reach / 2) }
        if (g.shape === 'line') this.paint.body(layer, 'slab', m, mid, g.reach / 2, g.width / 2, g.facing, o)
        else this.paint.body(layer, 'wedge', m, mid, g.reach / 2, g.reach / 2, g.facing, o)
      }
    }

    switch (v.look) {
      case 'glow': {
        const flick = 1 + 0.05 * Math.sin(t * 8.7) + 0.03 * Math.sin(t * 13.1)
        if (g.shape === 'circle') {
          this.paint.glow('floor', at, g.reach * 1.1 * flick, c1, 0.34 * s)
          this.paint.glow('floor', at, g.reach * 0.4 * flick, c2, 0.2 * s)
        } else soft(c1, 0.12 * s, glow)
        if (v.reach <= 1 && v.strength >= 1) {
          // A small, full-strength glow is a bead of fire (Delayed Blast Fireball): a bright pulsing orb.
          const beat = CELL * (0.42 + 0.05 * Math.sin(t * 5))
          this.paint.body('air', 'area', 'fire', at, beat, beat, 0, { k: 1 - fade, t: t * 1.6, c1, c2, alpha: s, seed })
          this.paint.disc('air', at, beat * 0.4, c2, 0.7 * s)
        }
        break
      }
      case 'spirits': {
        fill('holy', 0.4)
        edge(1.5, c2, 0.5 * s)
        // Guardians circling the caster, each a streak of light with a pale head and two dark eyes.
        const n = Math.max(5, Math.min(12, Math.round(R / 17)))
        for (let i = 0; i < n; i++) {
          const rr = (0.42 + 0.46 * ((i * 0.618) % 1)) * R
          const dir = i % 2 ? 1 : -1
          const a0 = (i / n) * TAU + t * (0.55 + 0.35 * ((i * 0.37) % 1)) * dir
          const trail: P[] = []
          for (let k = 14; k >= 0; k--) {
            const a = a0 - k * 0.055 * dir
            const r = rr + Math.sin(t * 2.2 + i * 1.9 - k * 0.3) * CELL * 0.07
            const p = { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * (g.shape === 'circle' ? 1 : 0.8) }
            if (inside(g, p.x, p.y)) trail.push(p)
          }
          if (trail.length < 6) continue
          const head = trail[trail.length - 1]
          this.paint.stream('floor', 'holy', trail, CELL * 0.42, { k: 0, t: t + i, c1, c2, alpha: 0.95 * s, seed: i })
          this.paint.glow('floor', head, CELL * 0.3, c2, 0.6 * s)
          const f = a0 + (dir * Math.PI) / 2
          for (const side of [-1, 1]) over.circle(head.x + Math.cos(f) * 1.5 - Math.sin(f) * 2.4 * side, head.y + Math.sin(f) * 1.5 + Math.cos(f) * 2.4 * side, 1.1).fill({ color: mix(c1, 0x000000, 0.75), alpha: 0.8 * s })
        }
        break
      }
      case 'flames': {
        fill('fire', 1.15, false, 1.1)
        edge(8, c1, 0.14 * s, glow)
        edge(1.5, c2, 0.5 * s)
        // Embers that rise out of it.
        for (const p of pts) {
          if (p.r < 0.72) continue
          const ph = (t * (0.5 + p.k * 0.4) + p.k * 10) % 1
          this.paint.bit('floor', 'spark', { x: p.x + Math.sin(t * 3 + p.k * 9) * 5 * ph, y: p.y - ph * CELL * 0.6 }, 7, 7, 0, c2, (1 - ph) * s)
        }
        break
      }
      case 'frost': {
        if (g.shape === 'circle') this.paint.ground('rime', at, g.reach * 1.1, { k: 0, t, c1, c2, alpha: 0.8 * s, seed })
        fill('frost', 0.75, false, 0.35)
        if (v.obscures) fill('cloud', 0.75, true, 1.4, mix(c1, 0xffffff, 0.55), 0xffffff)
        edge(1.6, c2, 0.7 * s)
        for (const p of pts) {
          if (v.obscures) {
            // Sleet driving across.
            const ph = (t * (0.9 + p.r * 0.5) + p.k * 5) % 1
            const x = p.x + (ph - 0.5) * CELL * 0.9
            const y = p.y + (ph - 0.5) * CELL * 1.5
            if (inside(g, x, y)) this.paint.bit('air', 'shard', { x, y }, 11, 5, 1.03, 0xffffff, Math.sin(Math.PI * ph) * 0.7 * s, false)
          } else this.paint.bit('floor', 'spark', p, 5 + p.r * 5, 5 + p.r * 5, 0, 0xffffff, Math.max(0, Math.sin(t * (1.5 + p.r * 2) + p.k * 30)) * 0.8 * s)
        }
        break
      }
      case 'storm': {
        fill('cloud', 0.7, false, 1.3, mix(c1, 0x141c30, 0.72), mix(c1, 0x303c58, 0.5))
        edge(1.6, c1, 0.55 * s)
        // Lightning that jumps from place to place in it now and then.
        const slot = Math.floor(t * 1.6)
        const r2 = rng(`${l.id}:${slot}`)
        const age = (t * 1.6 - slot) / 1.6
        const bolts = 1 + Math.floor(r2() * 2 + R / 220)
        for (let i = 0; i < bolts && pts.length > 1; i++) {
          const a = pts[Math.floor(r2() * pts.length)]
          const far = pts[Math.floor(r2() * pts.length)]
          const d = Math.hypot(far.x - a.x, far.y - a.y) || 1
          const len = Math.min(d, CELL * 3.5)
          const b = { x: a.x + ((far.x - a.x) / d) * len, y: a.y + ((far.y - a.y) / d) * len }
          const life = age - i * 0.09
          if (len < CELL || life < 0 || life > 0.34) continue
          const lit = bolt(glow, a, b, { el: life * 1000, seed: slot * 7 + i, color: c1, width: 2.4, power: (1 - life / 0.34) * fade, twigs: 2 })
          for (const p of [a, b]) this.paint.glow('floor', p, CELL * 0.9, c1, 0.5 * lit)
        }
        break
      }
      case 'holy': {
        fill('holy', 0.85, false, 0.5)
        edge(7, c1, 0.12 * s * (0.7 + 0.3 * pulse), glow)
        edge(1.5, c2, 0.7 * s)
        for (const p of pts) {
          const ph = (t * 0.35 + p.k) % 1
          this.paint.bit('floor', 'spark', { x: p.x, y: p.y - ph * 26 }, 6 + p.r * 4, 6 + p.r * 4, 0, c2, Math.sin(Math.PI * ph) * 0.9 * s)
        }
        break
      }
      case 'shadow': {
        const gr = v.obscures ? over : base
        const veil = mix(c1, c2, 0.6)
        if (v.obscures) shapePath(gr, g).fill({ color: mix(c1, 0x000000, 0.6), alpha: 0.4 * s })
        fill('shadow', v.obscures ? 1.1 : 0.85, v.obscures, 0.6, veil, mix(c2, 0xffffff, 0.15))
        edge(1.5, c2, 0.45 * s, gr)
        break
      }
      case 'mist':
      case 'poison': {
        const tint = v.look === 'poison' ? c1 : mix(c1, 0xffffff, 0.3)
        // Rolling fumes, thick enough to hide what is inside when they do.
        fill('cloud', v.obscures ? 1.15 : 0.75, v.obscures, 0.8, tint, c2)
        if (v.obscures) soft(tint, 0.14 * s, over)
        if (v.look === 'poison')
          for (const p of pts) {
            const ph = (t * 0.6 + p.k) % 1
            glow.circle(p.x, p.y - ph * 14, 1.5 + ph * 2.5).stroke({ color: c2, width: 1, alpha: (1 - ph) * 0.6 * s })
          }
        edge(1.2, c2, 0.4 * s, v.obscures ? over : base)
        break
      }
      case 'thorns': {
        soft(mix(c1, 0x2a1d10, 0.4), 0.18 * s)
        edge(1.5, c2, 0.4 * s)
        if (v.obscures) {
          // A wall of brush too thick to see through: tangled stems from each briar to the next, over the tokens.
          const bark = mix(c1, 0x1c1206, 0.62)
          soft(mix(c1, 0x120c04, 0.72), 0.75 * s, over)
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i]
            for (const b of [pts[(i + 1) % pts.length], pts[(i + 5) % pts.length]]) {
              const d = Math.hypot(b.x - a.x, b.y - a.y)
              if (d > CELL * 2.6 || d < 8) continue
              const bow = CELL * 0.3 * Math.sin(a.k * 20) + 2 * Math.sin(t * 0.8 + a.k * 9)
              const mid = { x: (a.x + b.x) / 2 - ((b.y - a.y) / d) * bow, y: (a.y + b.y) / 2 + ((b.x - a.x) / d) * bow }
              if (!inside(g, mid.x, mid.y)) continue
              over.moveTo(a.x, a.y).quadraticCurveTo(mid.x, mid.y, b.x, b.y).stroke({ color: a.r < 0.5 ? bark : mix(bark, c1, 0.45), width: 2.5 + a.r * 3, alpha: 0.95 * s })
            }
          }
        }
        const gr = v.obscures ? over : base
        // Briars and spikes, fixed in place, with a faint sway.
        for (const p of pts) {
          const n = 3 + Math.floor(p.r * 3)
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + p.k * 6 + Math.sin(t * 1.2 + p.k * 10) * 0.06
            const len = 7 + p.r * 8
            gr.moveTo(p.x, p.y).lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len).stroke({ color: mix(c1, 0x000000, 0.3), width: 2, alpha: 0.85 * s })
            gr.poly([p.x + Math.cos(a) * len, p.y + Math.sin(a) * len, p.x + Math.cos(a + 0.25) * (len - 4), p.y + Math.sin(a + 0.25) * (len - 4), p.x + Math.cos(a - 0.25) * (len - 4), p.y + Math.sin(a - 0.25) * (len - 4)]).fill({ color: c2, alpha: 0.75 * s })
          }
        }
        break
      }
      case 'blades': {
        fill('wind', 0.5, false, 1.4)
        edge(1.5, c2, 0.5 * s)
        // Daggers whirling round little centres.
        const n = Math.max(6, Math.min(40, pts.length))
        for (let i = 0; i < n; i++) {
          const p = pts[i % pts.length]
          const a = t * (4 + p.r * 4) * (i % 2 ? 1 : -1) + p.k * 10
          const rr = CELL * (0.12 + p.r * 0.24)
          const x = p.x + Math.cos(a) * rr
          const y = p.y + Math.sin(a) * rr
          const d = a + Math.PI / 2 * (i % 2 ? 1 : -1)
          const cos = Math.cos(d)
          const sin = Math.sin(d)
          const L = CELL * 0.26
          over.poly([x + cos * L, y + sin * L, x - sin * 2.8, y + cos * 2.8, x - cos * L * 0.45, y - sin * L * 0.45, x + sin * 2.8, y - cos * 2.8]).fill({ color: c1, alpha: 0.95 * fade })
          over.moveTo(x - cos * L * 0.3, y - sin * L * 0.3).lineTo(x + cos * L * 0.85, y + sin * L * 0.85).stroke({ color: c2, width: 1, alpha: 0.9 * fade })
          glow.moveTo(x - cos * 4, y - sin * 4).lineTo(x - cos * 26, y - sin * 26).stroke({ color: c2, width: 1.2, alpha: 0.35 * s })
        }
        break
      }
      case 'wind': {
        fill('wind', 0.75, false, 1.3)
        edge(1.4, c2, 0.4 * s)
        // Streaks of air: wheeling round the middle of a circle, blowing along anything else.
        const n = Math.max(4, Math.min(14, Math.round(R / 14)))
        for (let i = 0; i < n; i++) {
          const u = (i * 0.618) % 1
          const line: P[] = []
          if (g.shape === 'circle' || (g.shape === 'square' && g.reach < CELL * 1.5)) {
            const r0 = (0.22 + 0.74 * u) * R
            const a0 = i * 2.4 + t * (2.6 - 1.2 * u)
            for (let k = 0; k <= 16; k++) line.push({ x: at.x + Math.cos(a0 + k * 0.09) * r0 * (1 - k * 0.012), y: at.y + Math.sin(a0 + k * 0.09) * r0 * (1 - k * 0.012) })
          } else {
            const ux = Math.cos(g.facing)
            const uy = Math.sin(g.facing)
            const [start, long, wide] = g.shape === 'square' ? [-g.reach, g.reach * 2, g.reach * 2] : [g.start, g.reach, g.width || g.reach]
            const run = ((t * (0.5 + 0.3 * u) + i * 0.37) % 1.3) * long
            for (let k = 0; k <= 16; k++) {
              const d = run - (16 - k) * CELL * 0.09
              const off = (u - 0.5) * wide * 0.8 + Math.sin(d / CELL * 1.6 + i) * Math.min(CELL, wide) * 0.09
              const q = { x: at.x + ux * (start + d) - uy * off, y: at.y + uy * (start + d) + ux * off }
              if (inside(g, q.x, q.y)) line.push(q)
            }
          }
          if (line.length > 5) this.paint.stream('floor', 'wind', line, CELL * (0.16 + 0.16 * u), { k: 0, t: t + i, c1, c2, alpha: 0.9 * s, seed: i })
        }
        break
      }
      case 'prism': {
        // Seven sheets of light side by side, red to violet, each breathing in its own time (rings of them in a circle).
        for (let i = 0; i < 7; i++) {
          const col = rainbow((i + 0.5) / 7)
          const breath = 0.75 + 0.25 * Math.sin(t * 1.7 + i * 0.9)
          if (g.shape === 'line') {
            const ux = Math.cos(g.facing)
            const uy = Math.sin(g.facing)
            const w = g.width / 7
            const off = (i - 3) * w
            const mid = { x: at.x + ux * (g.start + g.reach / 2) - uy * off, y: at.y + uy * (g.start + g.reach / 2) + ux * off }
            this.paint.body('air', 'slab', 'holy', mid, g.reach / 2, w * 0.8, g.facing, { k: 1 - fade, t: t * 0.6 + i * 3, c1: col, c2: mix(col, 0xffffff, 0.55), alpha: s * breath, seed: seed + i })
          } else {
            const ring = g.reach * (1 - i / 7)
            this.paint.body('floor', g.shape === 'square' ? 'slab' : 'area', 'holy', at, ring, ring, 0, { k: 1 - fade, t: t * 0.6 + i * 3, c1: col, c2: mix(col, 0xffffff, 0.4), alpha: 0.45 * s * breath, seed: seed + i })
          }
        }
        edge(1.5, 0xffffff, 0.6 * s, glow)
        for (const p of pts) this.paint.bit('air', 'spark', p, 8, 8, 0, rainbow(p.k), Math.max(0, Math.sin(t * (1.5 + p.r * 2) + p.k * 30)) * 0.9 * s)
        break
      }
      case 'web': {
        soft(c1, 0.06 * s)
        // Strands from the centre and rings between them.
        const n = 10
        const rings = 5
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + 0.2
          const x = at.x + Math.cos(a) * R * 1.05
          const y = at.y + Math.sin(a) * R * 1.05
          base.moveTo(at.x, at.y).lineTo(x, y).stroke({ color: c1, width: 1.1, alpha: 0.6 * s })
        }
        for (let r = 1; r <= rings; r++) {
          const rr = (R * r) / rings
          const ptsR: number[] = []
          for (let i = 0; i <= n; i++) {
            const a = (i / n) * TAU + 0.2
            const sag = 0.92 + 0.08 * Math.sin(i * 3 + r)
            ptsR.push(at.x + Math.cos(a) * rr * sag, at.y + Math.sin(a) * rr * sag)
          }
          base.poly(ptsR, false).stroke({ color: c1, width: 1, alpha: 0.5 * s })
        }
        for (const p of pts.filter((_, i) => i % 4 === 0)) glow.circle(p.x, p.y, 1.3).fill({ color: c2, alpha: (0.4 + 0.6 * Math.max(0, Math.sin(t * 2 + p.k * 30))) * s })
        edge(1, c1, 0.35 * s)
        break
      }
      case 'water': {
        fill('water', 1.05, false, 0.35)
        edge(1.4, c2, 0.35 * s)
        break
      }
      case 'force': {
        // Wall of Force: a faint pane of hexagons with a shimmer sweeping across it now and then.
        fill('force', 0.9)
        edge(9, c1, 0.18 * s, glow)
        edge(2, c2, 0.8 * s)
        const sweep = (t * 0.45) % 2.2
        const ax = Math.cos(g.facing)
        const ay = Math.sin(g.facing)
        const hexR = CELL * 0.26
        for (const p of pts) {
          // How far along the wall (or across the dome) this cell is, 0..1, for the sweeping shimmer.
          const along = g.shape === 'line' || g.shape === 'cone' ? ((p.x - at.x) * ax + (p.y - at.y) * ay) / Math.max(1, g.reach) : (p.x - at.x + g.reach) / Math.max(1, g.reach * 2)
          // As it forms, the panes run out from the caster's end and flash white.
          if (appear < 1 && along > appear * 1.05) continue
          const born = 1 - appear
          const lit = Math.min(1, Math.max(0, 1 - Math.abs(sweep - 0.1 - along) * 5) + born)
          const hx: number[] = []
          for (let i = 0; i < 6; i++) hx.push(p.x + Math.cos(Math.PI / 6 + (i * Math.PI) / 3) * hexR, p.y + Math.sin(Math.PI / 6 + (i * Math.PI) / 3) * hexR)
          base.poly(hx).stroke({ color: c1, width: 1.3, alpha: (0.38 + 0.5 * lit) * s })
          if (lit > 0.05) glow.poly(hx).fill({ color: c2, alpha: 0.22 * lit * s })
        }
        break
      }
      case 'arcane': {
        fill('force', 0.55)
        edge(6, c1, 0.16 * s, glow)
        edge(1.5, c2, 0.6 * s)
        // A slowly turning circle of signs, drawn as it appears.
        if (g.shape === 'circle') this.paint.ground('sigil', at, g.reach * 1.02, { k: 0, t: t * 0.4, c1, c2, alpha: 0.6 * s, x: appear, seed })
        for (const p of pts.filter((_, i) => i % 2 === 0)) this.paint.bit('floor', 'spark', { x: p.x + Math.sin(t + p.k * 9) * 5, y: p.y + Math.cos(t * 1.3 + p.r * 9) * 5 }, 6, 6, 0, c2, 0.6 * s)
        break
      }
    }
    this.drawTag(l, at, g, fade * appear)
  }

  private drawTag(l: Live, at: P, g: Geo, alpha: number): void {
    const v = l.view
    if (!v.tag) {
      if (l.tag) {
        l.tag.destroy({ children: true })
        l.tag = null
        l.tagText = ''
      }
      return
    }
    const text = `${v.name}${v.rounds !== undefined ? ` · ${v.rounds} rd${v.rounds === 1 ? '' : 's'}` : ''}${v.concentration ? ' ◈' : ''}`
    if (!l.tag || l.tagText !== text) {
      l.tag?.destroy({ children: true })
      const c = new Container()
      const label = new Text({ text, style: { fill: 0xf4e6c4, fontSize: 13, fontWeight: '700', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' } })
      label.anchor.set(0.5)
      const w = label.width + 16
      const h = label.height + 6
      const bg = new Graphics().roundRect(-w / 2, -h / 2, w, h, 6).fill({ color: 0x2a1c10, alpha: 0.85 }).stroke({ color: hex(v.color), width: 1.5, alpha: 0.9 })
      c.addChild(bg, label)
      // Over everything the materials draw there.
      c.zIndex = 3
      this.over.addChild(c)
      l.tag = c
      l.tagText = text
    }
    // Above the area (for a cone or line: at its far end).
    let x = at.x
    let y = at.y
    if (g.shape === 'circle' || g.shape === 'square') y = at.y - g.reach - 12
    else {
      x = at.x + Math.cos(g.facing) * (g.start + g.reach * 0.6)
      y = at.y + Math.sin(g.facing) * (g.start + g.reach * 0.6) - 18
    }
    l.tag.position.set(x, Math.max(10, y))
    l.tag.alpha = alpha
  }

  destroy(): void {
    for (const l of [...this.live.values()]) this.drop(l)
    this.paint.destroy()
  }
}
