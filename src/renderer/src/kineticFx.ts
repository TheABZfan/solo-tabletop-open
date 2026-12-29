import type { Graphics } from 'pixi.js'
import { formMs, type ResolvedEffect } from '../../shared/effects'
import { CELL } from './mapSize'
import type { LivingMaterial } from '../../shared/materials'
import type { Painter } from './painter'
import type { HitCtx } from './weaponHits'

/**
 * Kinetic impulses (recipe `kinetic`): water (or ice, or acid, or fire) shaped by a kineticist, seen from above.
 * The material follows the effect: particles `frost` is ice (shards and frost on the ground), `smoke` is acid
 * (green water that hisses), `embers` is fire (flickering flame, sparks, smoke and scorch marks that cool), anything
 * else is water (drops, foam and wet patches that dry out).
 * Every form keeps its own drops, foam and puddles; nothing is left behind when it ends.
 */

type P = { x: number; y: number }
type Material = 'water' | 'ice' | 'acid' | 'fire'

/** A licking tongue of flame standing up from (x, y): h tall, w wide at its foot (drawn on the light layer). */
export function tongue(g: Graphics, x: number, y: number, h: number, w: number, c1: number, c2: number, alpha: number, sway = 0): void {
  if (h < 1.5 || w < 0.5 || alpha <= 0.01) return
  g.poly([x - w, y, x - w * 0.55 + sway * 0.4, y - h * 0.5, x + sway, y - h, x + w * 0.55 + sway * 0.4, y - h * 0.5, x + w, y]).fill({ color: c1, alpha: 0.62 * alpha })
  g.poly([x - w * 0.45, y, x + sway * 0.7, y - h * 0.62, x + w * 0.45, y]).fill({ color: c2, alpha: 0.8 * alpha })
}

/** A ball of fire: a wide warm glow, a flickering orange body, a yellow heart, a white-hot core and tongues on top. */
export function fireOrb(g: Graphics, at: P, r: number, c1: number, c2: number, t: number, alpha = 1): void {
  if (r < 0.5 || alpha <= 0) return
  g.circle(at.x, at.y, r * 2.2).fill({ color: c1, alpha: 0.12 * alpha })
  const pts: number[] = []
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const w = 1 + Math.sin(a * 3 + t / 45) * 0.12 + Math.sin(a * 5 - t / 31) * 0.08
    pts.push(at.x + Math.cos(a) * r * w, at.y + Math.sin(a) * r * w)
  }
  g.poly(pts).fill({ color: c1, alpha: 0.7 * alpha })
  g.circle(at.x, at.y, r * 0.65).fill({ color: c2, alpha: 0.85 * alpha })
  g.circle(at.x, at.y, r * 0.3).fill({ color: 0xffffff, alpha: 0.85 * alpha })
  for (let j = 0; j < 3; j++) {
    const f = 0.7 + 0.3 * Math.sin(t / 40 + j * 2.1)
    tongue(g, at.x + (j - 1) * r * 0.5, at.y - r * 0.25, r * (0.9 + 0.5 * (j === 1 ? 1 : 0.4)) * f, r * 0.32, c1, c2, alpha, Math.sin(t / 70 + j) * r * 0.2)
  }
}

const LIVING: Record<Material, LivingMaterial> = { water: 'water', ice: 'frost', acid: 'water', fire: 'fire' }

/** A lick of flame standing up from (x, y): h tall, w wide at its foot. */
function lick(paint: Painter, x: number, y: number, h: number, w: number, c1: number, c2: number, alpha: number, sway: number, t: number): void {
  if (h < 3 || alpha <= 0.01) return
  const r = h * 0.62
  paint.body('air', 'comet', 'fire', { x: x + sway * 0.4, y: y - r }, r, Math.max(w * 2, r * 0.42), Math.PI / 2 - Math.atan2(sway, h), { k: 0, t: t / 1000, c1, c2, alpha, seed: Math.round(x * 0.37 + y * 0.61) % 89 })
}

/** A ball of the material that rolls and flickers where it hangs. */
function orbOf(paint: Painter, mat: Material, at: P, r: number, c1: number, c2: number, t: number, alpha: number): void {
  if (r < 1 || alpha <= 0) return
  paint.glow('air', at, r * 3, c1, 0.4 * alpha)
  paint.body('air', 'blast', LIVING[mat], at, r * 1.7, r * 1.7, 0, { k: 0.16, t: t / 1000, c1, c2, alpha })
  if (mat === 'fire') paint.glow('air', at, r * 0.9, mixColor(c2, 0xffffff, 0.5), 0.85 * alpha)
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 3
const easeIn = (t: number): number => clamp(t) ** 2
const easeInOut = (t: number): number => {
  const x = clamp(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
/** 0 → 1 → 0 over [a, b]. */
const bell = (k: number, a: number, b: number): number => (k <= a || k >= b ? 0 : Math.sin(((k - a) / (b - a)) * Math.PI))
const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

export function mixColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255
  const ag = (a >> 8) & 255
  const ab = a & 255
  const br = (b >> 16) & 255
  const bg = (b >> 8) & 255
  const bb = b & 255
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t)
}

/** A drop thrown up from the ground: it flies in an arc (z), lands and leaves a little wet splat. */
interface Drop {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  r: number
  color: number
  landed: boolean
  age: number
  life: number
  /** Ice: a turning shard. */
  spin: number
}

/** A ring of foam or a ripple that spreads and fades. */
interface Ring {
  x: number
  y: number
  r0: number
  r1: number
  age: number
  life: number
  width: number
  color: number
  delay: number
}

/** A wet (or frosted, or hissing) patch on the ground that dries away. */
interface Patch {
  x: number
  y: number
  r: number
  age: number
  life: number
  grow: number
}

/** A puff of smoke (fire) or steam that rises, spreads and thins. */
interface Puff {
  x: number
  y: number
  r: number
  vx: number
  age: number
  life: number
}

export interface KineticKit {
  mat: Material
  c1: number
  c2: number
  foam: number
  drops: Drop[]
  rings: Ring[]
  patches: Patch[]
  puffs: Puff[]
  splash(at: P, n: number, speed: number, dir?: number, spread?: number, up?: number): void
  ring(at: P, r0: number, r1: number, life: number, width: number, color?: number, delay?: number): void
  patch(at: P, r: number, life: number): void
  /** Smoke (fire) or steam (water) curling up from `at`. */
  smoke(at: P, n: number, r: number): void
  step(c: HitCtx): void
}

export function kit(fx: ResolvedEffect): KineticKit {
  const mat: Material = fx.particles === 'frost' ? 'ice' : fx.particles === 'smoke' ? 'acid' : fx.particles === 'embers' ? 'fire' : 'water'
  const c1 = parseInt(fx.color.replace('#', ''), 16) || 0x2f8fd8
  const c2 = parseInt(fx.color2.replace('#', ''), 16) || 0xd8f3ff
  const foam = mat === 'acid' ? mixColor(c2, 0xeaffc0, 0.4) : mat === 'ice' ? 0xffffff : mat === 'fire' ? mixColor(c2, 0xffffff, 0.55) : mixColor(c2, 0xffffff, 0.5)
  const drops: Drop[] = []
  const rings: Ring[] = []
  const patches: Patch[] = []
  const puffs: Puff[] = []
  const s = fx.size
  const k: KineticKit = {
    mat,
    c1,
    c2,
    foam,
    drops,
    rings,
    patches,
    puffs,
    splash(at, n, speed, dir, spread = Math.PI * 2, up = 1) {
      if (mat === 'fire') {
        // Fire throws sparks: quick, small, bright, rising as they slow and wink out.
        for (let i = 0; i < n && drops.length < 900; i++) {
          const a = (dir ?? 0) + (Math.random() - 0.5) * spread
          const sp = speed * rnd(0.3, 1.2)
          drops.push({ x: at.x + rnd(-3, 3), y: at.y + rnd(-3, 3), z: rnd(0, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: rnd(20, 70) * up, r: rnd(0.8, 2.1) * s, color: Math.random() < 0.45 ? c2 : Math.random() < 0.6 ? c1 : 0xffffff, landed: false, age: 0, life: rnd(350, 850), spin: rnd(0, 6) })
        }
        return
      }
      for (let i = 0; i < n && drops.length < 900; i++) {
        const a = (dir ?? 0) + (Math.random() - 0.5) * spread
        const sp = speed * rnd(0.25, 1.1)
        drops.push({
          x: at.x + rnd(-3, 3),
          y: at.y + rnd(-3, 3),
          z: rnd(0, 4),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          vz: rnd(60, 220) * up,
          r: rnd(1.3, 3.4) * s,
          color: Math.random() < 0.55 ? c1 : Math.random() < 0.6 ? c2 : foam,
          landed: false,
          age: 0,
          life: rnd(500, 900),
          spin: rnd(0, Math.PI)
        })
      }
    },
    ring(at, r0, r1, life, width, color = foam, delay = 0) {
      rings.push({ x: at.x, y: at.y, r0, r1, age: -delay, life, width, color, delay })
    },
    patch(at, r, life) {
      patches.push({ x: at.x, y: at.y, r, age: 0, life, grow: mat === 'fire' ? 120 : 260 })
    },
    smoke(at, n, r) {
      for (let i = 0; i < n && puffs.length < 120; i++) puffs.push({ x: at.x + rnd(-r, r) * 0.6, y: at.y + rnd(-r, r) * 0.4, r: r * rnd(0.45, 0.9), vx: rnd(-8, 8), age: -rnd(0, 220), life: rnd(700, 1300) })
    },
    step(c) {
      const dt = c.dt
      const g = c.glow
      const gr = c.ground
      // Wet patches under everything.
      for (let i = patches.length - 1; i >= 0; i--) {
        const p = patches[i]
        p.age += dt
        if (p.age > p.life) {
          patches.splice(i, 1)
          continue
        }
        const a = Math.min(1, p.age / p.grow) * (1 - p.age / p.life)
        const r = p.r * (0.55 + 0.45 * easeOut(p.age / p.grow))
        if (mat === 'fire') {
          // A scorch mark, still burning for a moment: little flames that die down, then cooling embers.
          c.floor.circle(p.x, p.y, r).fill({ color: 0x1c0e06, alpha: 0.3 * a })
          c.floor.circle(p.x, p.y, r * 0.6).fill({ color: 0x2a1408, alpha: 0.22 * a })
          const burn = clamp(1 - p.age / (p.life * 0.55))
          for (let j = 0; j < 3; j++) {
            const ox = Math.sin(p.x * 0.37 + j * 2.4) * r * 0.55
            const oy = Math.cos(p.y * 0.29 + j * 1.7) * r * 0.4
            const flick = 0.55 + 0.45 * Math.sin(p.age / 45 + j * 2.2)
            lick(c.paint, p.x + ox, p.y + oy, r * 0.9 * burn * flick, r * 0.18, c1, c2, burn, Math.sin(p.age / 80 + j) * r * 0.15, c.el)
            c.paint.disc('air', { x: p.x + ox * 0.8, y: p.y + oy * 0.8 + r * 0.1 }, 1.4, c1, 0.7 * a * (0.5 + 0.5 * Math.sin(p.age / 120 + j)))
          }
          continue
        }
        if (mat === 'ice') {
          c.floor.circle(p.x, p.y, r).fill({ color: 0xdff4ff, alpha: 0.28 * a })
          for (let j = 0; j < 7; j++) {
            const an = (j / 7) * Math.PI * 2 + p.x
            c.floor.moveTo(p.x + Math.cos(an) * r * 0.3, p.y + Math.sin(an) * r * 0.3)
              .lineTo(p.x + Math.cos(an) * r * 1.05, p.y + Math.sin(an) * r * 1.05)
              .stroke({ color: 0xffffff, width: 1.2, alpha: 0.45 * a })
          }
        } else {
          c.floor.circle(p.x, p.y, r).fill({ color: mixColor(c1, 0x0a1a28, mat === 'acid' ? 0.3 : 0.55), alpha: 0.32 * a })
          c.floor.circle(p.x - r * 0.25, p.y - r * 0.25, r * 0.45).fill({ color: c2, alpha: 0.12 * a })
          if (mat === 'acid' && Math.random() < dt / 60) k.ring({ x: p.x + rnd(-r, r) * 0.6, y: p.y + rnd(-r, r) * 0.6 }, 1, 5 * s, 300, 1.2, foam)
        }
      }
      // Smoke (or steam) rising, spreading and thinning.
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]
        p.age += dt
        if (p.age < 0) continue
        const t = p.age / p.life
        if (t >= 1) {
          puffs.splice(i, 1)
          continue
        }
        const col = mat === 'fire' ? 0x4a4440 : 0xe8f4ff
        gr.circle(p.x + p.vx * t, p.y - p.r * 2.4 * easeOut(t), p.r * (0.7 + 1.1 * t)).fill({ color: col, alpha: (mat === 'fire' ? 0.3 : 0.22) * Math.sin(Math.PI * Math.min(1, t * 1.3)) * (1 - t) })
      }
      // Foam rings and ripples.
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]
        r.age += dt
        if (r.age < 0) continue
        const t = r.age / r.life
        if (t >= 1) {
          rings.splice(i, 1)
          continue
        }
        const rad = r.r0 + (r.r1 - r.r0) * easeOut(t)
        g.circle(r.x, r.y, rad).stroke({ color: r.color, width: r.width * (1 - t * 0.7), alpha: 0.75 * (1 - t) })
      }
      // Drops: fly, land, splat, dry.
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]
        d.age += dt
        if (d.age > d.life) {
          drops.splice(i, 1)
          continue
        }
        if (mat === 'fire') {
          // A spark: flies out, slows, drifts up, flickers and winks out.
          const f = dt / 1000
          d.x += d.vx * f
          d.y += d.vy * f
          d.z += d.vz * f
          d.vx *= Math.pow(0.12, f)
          d.vy *= Math.pow(0.12, f)
          const a = clamp(1 - d.age / d.life) * (0.65 + 0.35 * Math.sin(d.age / 30 + d.spin))
          const y = d.y - d.z * 0.6
          const sp = Math.hypot(d.vx, d.vy)
          const len = Math.min(8, sp * 0.02)
          if (len > 0.6) g.moveTo(d.x - (d.vx / sp) * len, y - (d.vy / sp) * len).lineTo(d.x, y).stroke({ color: d.color, width: d.r, alpha: 0.85 * a, cap: 'round' })
          else c.paint.disc('air', { x: d.x, y: y }, d.r * 0.7, d.color, 0.9 * a)
          continue
        }
        if (!d.landed) {
          const f = dt / 1000
          d.x += d.vx * f
          d.y += d.vy * f
          d.z += d.vz * f
          d.vz -= 900 * f
          d.vx *= Math.pow(0.35, f)
          d.vy *= Math.pow(0.35, f)
          d.spin += f * 9
          if (d.z <= 0) {
            d.z = 0
            d.landed = true
            d.life = d.age + rnd(250, 520)
          }
        }
        const fade = d.landed ? 1 - (d.age - (d.life - 500)) / 500 : 1
        const a = clamp(fade)
        if (d.landed) {
          if (mat === 'ice') c.floor.poly([d.x, d.y - d.r, d.x + d.r * 0.6, d.y, d.x, d.y + d.r, d.x - d.r * 0.6, d.y]).fill({ color: 0xe8f8ff, alpha: 0.7 * a })
          else c.floor.ellipse(d.x, d.y, d.r * 1.4, d.r * 1.1).fill({ color: mixColor(d.color, 0x0a1a28, 0.35), alpha: 0.45 * a })
          continue
        }
        // Shadow on the ground, the drop above it.
        c.floor.circle(d.x, d.y, d.r * 0.8).fill({ color: 0x000000, alpha: 0.12 })
        const y = d.y - d.z * 0.6
        if (mat === 'ice') {
          const cs = Math.cos(d.spin) * d.r * 1.6
          const sn = Math.sin(d.spin) * d.r * 1.6
          g.poly([d.x + cs, y + sn, d.x - sn * 0.4, y + cs * 0.4, d.x - cs, y - sn, d.x + sn * 0.4, y - cs * 0.4]).fill({ color: Math.random() < 0.5 ? 0xffffff : c2, alpha: 0.9 })
        } else {
          const sp = Math.hypot(d.vx, d.vy)
          const len = Math.min(d.r * 3, sp * 0.012)
          const ux = sp ? d.vx / sp : 0
          const uy = sp ? d.vy / sp : 0
          if (len < 0.5) gr.circle(d.x, y, d.r * 0.85).fill({ color: d.color, alpha: 0.9 })
          else gr.moveTo(d.x - ux * len, y - uy * len).lineTo(d.x, y).stroke({ color: d.color, width: d.r * 1.7, alpha: 0.9, cap: 'round' })
          c.paint.disc('air', { x: d.x - d.r * 0.3, y: y - d.r * 0.3 }, d.r * 0.4, 0xffffff, 0.55)
        }
      }
    }
  }
  return k
}

/** A blob of water in the hand: a shimmering orb with a highlight (fire: a ball of flame). */
function blob(paint: Painter, at: P, r: number, c1: number, c2: number, t: number, alpha = 1, mat: Material = 'water'): void {
  orbOf(paint, mat, at, r, c1, c2, t, alpha)
  if (mat !== 'fire') paint.disc('air', { x: at.x - r * 0.3, y: at.y - r * 0.35 }, r * 0.35, c2, 0.7 * alpha)
}

/**
 * A ribbon of water along a path: a deep, translucent body (drawn normally, so it reads as water and not as light),
 * a paler core, a thin bright glint along it, and foam on its edges. `pts` run tail → head.
 */
function ribbon(c: Pick<HitCtx, 'glow' | 'ground' | 'paint'>, pts: P[], width: number, c1: number, c2: number, foam: number, t: number, mat: Material, alpha = 1): void {
  if (pts.length < 2) return
  const n = pts.length
  const h = pts[n - 1]
  c.paint.stream('air', LIVING[mat], pts, width * (mat === 'fire' ? 2.7 : 2.1), { k: 0, t: t / 1000, c1, c2, alpha })
  if (mat === 'fire') {
    c.paint.disc('floor', h, width * 2.6, c1, 0.3 * alpha)
    c.paint.disc('air', h, width * 0.9, c2, 0.5 * alpha)
    return
  }
  const widthAt = (i: number): number => width * (0.3 + 0.7 * Math.sin(Math.min(1, (i / (n - 1)) * 1.12) * Math.PI * 0.5)) * (1 + Math.sin(i * 1.7 + t / 60) * 0.16)
  // Foam flecks along the edges, and a frothing head.
  for (let i = 2; i < n; i += 2) {
    const a = pts[i - 1]
    const b = pts[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    if (Math.hypot(dx, dy) < 0.5) continue
    const d = Math.hypot(dx, dy) || 1
    const side = Math.sin(i * 2.3 + t / 50) > 0 ? 1 : -1
    const w = widthAt(i)
    c.ground.circle(b.x - (dy / d) * w * 0.6 * side, b.y + (dx / d) * w * 0.6 * side, Math.max(1.2, w * 0.13)).fill({ color: foam, alpha: 0.8 * alpha })
  }
  c.paint.disc('air', h, width * 0.9, c1, 0.18 * alpha)
  if (mat === 'ice') {
    // Ice: jagged spikes along the stream.
    for (let i = 3; i < n; i += 4) {
      const a = pts[i - 1]
      const b = pts[i]
      const an = Math.atan2(b.y - a.y, b.x - a.x) + (i % 8 < 4 ? 1 : -1) * 0.9
      c.glow.poly([b.x, b.y, b.x + Math.cos(an) * width * 1.1 + Math.cos(an + 1.57) * 2, b.y + Math.sin(an) * width * 1.1 + Math.sin(an + 1.57) * 2, b.x + Math.cos(an + 1.57) * 3, b.y + Math.sin(an + 1.57) * 3]).fill({ color: 0xffffff, alpha: 0.85 * alpha })
    }
  }
}

/** A hand-shaped crest: a curved front with fingers, rolling out from `o` along `ang`. */
function crest(g: Graphics, gr: Graphics, o: P, ang: number, half: number, r: number, k: KineticKit, t: number, alpha: number, fingers: number): void {
  if (r < 2 || alpha <= 0) return
  const steps = 30
  const back = Math.max(CELL * 0.35, r * 0.3)
  const edge = (f: number, rr: number, bumpK: number): [number, number] => {
    const a = ang - half + 2 * half * f
    const bump = Math.max(0, Math.sin(f * Math.PI * fingers)) ** 0.6 * CELL * 0.3 * Math.sin(f * Math.PI) * bumpK
    const wob = Math.sin(f * 11 + t / 70) * 2.5 * bumpK
    const R = rr + bump + wob
    return [o.x + Math.cos(a) * R, o.y + Math.sin(a) * R]
  }
  const band = (r0: number, r1: number, b0: number, b1: number): number[] => {
    const outer: number[] = []
    const inner: number[] = []
    for (let i = 0; i <= steps; i++) {
      const f = i / steps
      outer.push(...edge(f, r1, b1))
      inner.unshift(...edge(f, r0, b0))
    }
    return [...outer, ...inner]
  }
  const body = k.mat === 'ice' ? mixColor(k.c1, 0xffffff, 0.25) : mixColor(k.c1, 0x06223a, 0.3)
  const core = k.mat === 'ice' ? 0xeef9ff : mixColor(k.c1, k.c2, 0.45)
  // A wet trough behind, then the body of the wave growing paler toward its front, a foaming lip, and spray blobs.
  gr.poly(band(Math.max(0, r - back * 2.2), r - back, 0, 0.3)).fill({ color: body, alpha: 0.18 * alpha })
  gr.poly(band(r - back, r - back * 0.45, 0.3, 0.7)).fill({ color: body, alpha: 0.7 * alpha })
  gr.poly(band(r - back * 0.45, r, 0.7, 1)).fill({ color: core, alpha: 0.75 * alpha })
  // Lines of current inside the wave.
  for (const f0 of [0.7, 0.35]) {
    const pts: number[] = []
    for (let i = 2; i <= steps - 2; i++) pts.push(...edge(i / steps, r - back * f0, 0.5))
    gr.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) gr.lineTo(pts[i], pts[i + 1])
    gr.stroke({ color: k.c2, width: 1.6, alpha: 0.45 * alpha })
  }
  const lip: number[] = []
  for (let i = 0; i <= steps; i++) lip.push(...edge(i / steps, r, 1))
  gr.moveTo(lip[0], lip[1])
  for (let i = 2; i < lip.length; i += 2) gr.lineTo(lip[i], lip[i + 1])
  gr.stroke({ color: k.foam, width: 5, alpha: 0.9 * alpha, cap: 'round', join: 'round' })
  for (let i = 0; i < lip.length; i += 4) {
    const rr = 2.5 + 2.2 * Math.abs(Math.sin(i * 1.3 + t / 90))
    gr.circle(lip[i], lip[i + 1], rr).fill({ color: k.foam, alpha: 0.85 * alpha })
  }
  g.moveTo(lip[0], lip[1])
  for (let i = 2; i < lip.length; i += 2) g.lineTo(lip[i], lip[i + 1])
  g.stroke({ color: 0xffffff, width: 1.5, alpha: 0.4 * alpha })
}

/** Make the drawer for one kinetic impulse. Called every frame. */
export function kineticFx(fx: ResolvedEffect, from: P, to: P): (c: HitCtx) => void {
  const K = kit(fx)
  const form = fx.form ?? 'jet'
  // A water and fire kineticist's aura (spiral with twin): the other element spirals up with it.
  const KF =
    fx.twin && form === 'spiral'
      ? kit({ ...fx, ...(K.mat === 'fire' ? { color: '#2f8fd8', color2: '#d8f3ff', particles: 'drops' as const } : { color: '#ff6a1a', color2: '#ffd25a', particles: 'embers' as const }) })
      : null
  const crit = !!fx.crit && !fx.miss
  const miss = !!fx.miss
  const s = fx.size * (crit ? 1.35 : 1)
  const ang = Math.hypot(to.x - from.x, to.y - from.y) < 2 ? -Math.PI / 2 : Math.atan2(to.y - from.y, to.x - from.x)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const nx = -uy
  const ny = ux
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  // A 2-action blast: water gathers into the hand first, for this share of the time.
  const gatherK = fx.gather ? 650 / formMs(form, { crit, gather: true }) : 0
  const hand = { x: from.x + ux * CELL * 0.35, y: from.y + uy * CELL * 0.35 }
  const once = new Set<string>()
  const first = (key: string): boolean => (once.has(key) ? false : !!once.add(key))
  const wobSeed = Math.random() * 10
  const side = Math.random() < 0.5 ? 1 : -1
  const radius = Math.max(1, fx.radius) * CELL
  // Splash crowns: a burst of foam and spray fingers where water lands.
  const crowns: { at: P; age: number; life: number; r: number }[] = []
  const drawCrowns = (c: HitCtx): void => {
    for (let i = crowns.length - 1; i >= 0; i--) {
      const cr = crowns[i]
      cr.age += c.dt
      const k = cr.age / cr.life
      if (k >= 1) {
        crowns.splice(i, 1)
        continue
      }
      const e = easeOut(k)
      const a = 1 - k
      if (K.mat === 'fire') {
        // A burst of flame: a hot white heart, a ball of fire and tongues thrown out all round.
        c.paint.disc('air', cr.at, cr.r * (0.4 + 0.7 * e), K.c1, 0.35 * a)
        c.paint.disc('air', cr.at, cr.r * (0.25 + 0.35 * e), K.c2, 0.6 * a)
        if (k < 0.35) c.paint.disc('air', cr.at, cr.r * 0.3, 0xffffff, 0.8 * (1 - k / 0.35))
        for (let j = 0; j < 12; j++) {
          const an = (j / 12) * Math.PI * 2 + (j % 2) * 0.25
          const r0 = cr.r * (0.25 + 0.3 * e)
          const r1 = cr.r * (0.6 + 0.8 * e) * (0.75 + 0.35 * Math.sin(j * 3.1))
          c.glow.moveTo(cr.at.x + Math.cos(an) * r0, cr.at.y + Math.sin(an) * r0).lineTo(cr.at.x + Math.cos(an) * r1, cr.at.y + Math.sin(an) * r1).stroke({ color: j % 3 ? K.c1 : K.c2, width: 5 * a + 1, alpha: 0.7 * a, cap: 'round' })
        }
        continue
      }
      c.ground.circle(cr.at.x, cr.at.y, cr.r * (0.35 + 0.45 * e)).fill({ color: K.mat === 'ice' ? 0xeef9ff : mixColor(K.c1, K.c2, 0.3), alpha: 0.55 * a })
      c.ground.circle(cr.at.x, cr.at.y, cr.r * (0.2 + 0.3 * e)).fill({ color: K.foam, alpha: 0.7 * a })
      for (let j = 0; j < 14; j++) {
        const an = (j / 14) * Math.PI * 2 + (j % 2) * 0.2
        const r0 = cr.r * (0.3 + 0.4 * e)
        const r1 = cr.r * (0.55 + 0.75 * e) * (0.8 + 0.3 * Math.sin(j * 3.1))
        c.ground.moveTo(cr.at.x + Math.cos(an) * r0, cr.at.y + Math.sin(an) * r0).lineTo(cr.at.x + Math.cos(an) * r1, cr.at.y + Math.sin(an) * r1).stroke({ color: K.foam, width: 3.2 * a + 0.6, alpha: 0.8 * a, cap: 'round' })
      }
    }
  }
  // snow and rain: flakes or streaks spread over the area.
  const flakes: { x: number; y: number; z: number; v: number; ph: number }[] = []

  const gatherIn = (c: HitCtx, k: number): void => {
    // Water drawn up out of the ground in spirals, into a growing orb in the hand.
    const g = c.glow
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + k * 7
      const r = CELL * 1.1 * (1 - k)
      const p = { x: hand.x + Math.cos(a) * r, y: hand.y + Math.sin(a) * r }
      c.paint.disc('air', p, 3.2 * s, K.c2, 0.8)
      if (Math.random() < 0.5) K.splash(p, 1, 20, 0, Math.PI * 2, 0.15)
    }
    blob(c.paint, hand, CELL * (0.08 + 0.17 * easeOut(k)) * s, K.c1, K.c2, c.el, 1, K.mat)
    if (first('gather-ring')) K.ring(hand, CELL * 1.1, CELL * 0.2, 600, 2, K.c2)
  }

  /** The splash where a blast lands: spray thrown on away from the kineticist, a foam ring, a wet patch. */
  const landing = (c: HitCtx, at: P, big: number): void => {
    const n = Math.round((miss ? 22 : 70) * big * (crit ? 1.6 : 1))
    K.splash(at, n, CELL * 3.6 * big, ang, miss ? 1.6 : 2.2, 1.2)
    K.splash(at, Math.round(n / 2), CELL * 2 * big, 0, Math.PI * 2, 1)
    crowns.push({ at, age: 0, life: 420 * (crit ? 1.4 : 1), r: CELL * 0.75 * big * (crit ? 1.3 : 1) })
    K.ring(at, CELL * 0.15, CELL * (miss ? 0.45 : 0.8) * big, 520, 4 * s)
    if (!miss) K.ring(at, CELL * 0.1, CELL * 0.55 * big, 420, 2, K.c2, 90)
    K.patch(at, CELL * (miss ? 0.4 : 0.6) * big, 1600)
    if (K.mat === 'fire') K.smoke(at, miss ? 2 : 5, CELL * 0.3 * big)
    if (miss) return
    c.shake(crit ? 0.5 : 0.18 * big, crit ? 420 * c.factor : 220 * c.factor)
    if (crit) {
      c.flash(K.c2, 0.22, 300 * c.factor)
      K.ring(at, CELL * 0.2, CELL * 1.35 * big, 700, 6 * s, K.c2, 60)
      K.patch(at, CELL * 1.0 * big, 1900)
    }
  }

  const shreds: { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number; c: number }[] = []
  const drawShreds = (c: HitCtx): void => {
    for (let i = shreds.length - 1; i >= 0; i--) {
      const sh = shreds[i]
      sh.age += c.dt
      const q = sh.age / sh.life
      if (q >= 1) {
        shreds.splice(i, 1)
        continue
      }
      sh.x += (sh.vx * c.dt) / 1000
      sh.y += (sh.vy * c.dt) / 1000 - (12 * c.dt) / 1000
      lick(c.paint, sh.x, sh.y, sh.r * 2.2 * (1 - q * 0.6), sh.r * 0.55 * (1 - q), sh.c, K.c2, (1 - q) * 0.8, Math.sin(sh.age / 40 + i) * sh.r * 0.5, c.el)
    }
  }
  const fireBeam = (c: HitCtx, k: number): void => {
    drawShreds(c)
    // Fire: a straight beam of flame lances from the hand to the target, burns there, then thins and goes out.
    // A miss skims past the target's side and burns out on the floor beyond.
    const end = miss ? { x: to.x + nx * side * CELL * 0.55 + ux * CELL * 0.9, y: to.y + ny * side * CELL * 0.55 + uy * CELL * 0.9 } : to
    const g = c.glow
    const wide = s * (fx.gather ? 1.35 : 1)
    const reach = easeOut(clamp(k / 0.16))
    const fade = k < 0.62 ? 1 : clamp((0.86 - k) / 0.24)
    const tailK = easeIn(clamp((k - 0.62) / 0.24)) * 0.85
    if (fade > 0) {
      const a = lerp(hand, end, tailK)
      const b = lerp(hand, end, reach)
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len > 0.5) {
        const flick = 1 + Math.sin(c.el / 23 + wobSeed) * 0.12 + Math.sin(c.el / 9) * 0.06
        const w = CELL * 0.2 * wide * flick * (0.55 + 0.45 * fade)
        // Each layer is a ragged band: its edges flicker and tear with noise that runs down the beam toward the target.
        const N = Math.max(12, Math.min(70, Math.round(len / 5)))
        const fray = (f: number, layer: number, sd: number): number => {
          const x = f * len / CELL
          const t = c.el / 1000
          const n =
            Math.sin(x * 5.3 - t * 19 + layer * 1.7 + sd * 2.1 + wobSeed) * 0.32 +
            Math.sin(x * 11.7 - t * 31 + layer * 3.1 + sd * 0.7) * 0.22 +
            Math.sin(x * 17.3 - t * 47 + layer * 5.3 + sd * 4.4) * 0.1
          const spike = Math.max(0, Math.sin(x * 2.3 - t * 13 + layer * 0.6 + sd * 2.9 + wobSeed)) ** 5 * 0.8
          return 1 + n + spike
        }
        const band = (width: number, color: number, alpha: number, layer: number, rough: number): void => {
          const top: number[] = []
          const bot: number[] = []
          for (let i = 0; i <= N; i++) {
            const f = i / N
            const p = lerp(a, b, f)
            // Thin to a ragged point at both ends rather than a clean round cap.
            const taper = Math.min(1, f / 0.06, (1 - f) / 0.05 + 0.25)
            const h1 = (width / 2) * taper * Math.max(0.15, 1 + (fray(f, layer, 1) - 1) * rough)
            const h2 = (width / 2) * taper * Math.max(0.15, 1 + (fray(f, layer, -1) - 1) * rough)
            // Tongues sweep forward along the beam, like flame streaming in a rush of air.
            const l1 = Math.max(0, h1 - width * 0.3 * taper) * 0.9
            const l2 = Math.max(0, h2 - width * 0.3 * taper) * 0.9
            top.push(p.x + nx * h1 + ux * l1, p.y + ny * h1 + uy * l1)
            bot.unshift(p.x - nx * h2 + ux * l2, p.y - ny * h2 + uy * l2)
          }
          g.poly([...top, ...bot]).fill({ color, alpha: alpha * fade })
        }
        band(w * 3.0, mixColor(K.c1, 0x5a1200, 0.35), 0.12, 0, 0.9)
        band(w * 2.1, K.c1, 0.42, 1, 1)
        band(w * 1.25, mixColor(K.c1, K.c2, 0.5), 0.7, 2, 0.8)
        band(w * 0.65, K.c2, 0.88, 3, 0.6)
        band(Math.max(2, w * 0.24), 0xffffff, 0.8, 4, 0.5)
        // Shreds of flame tearing off the edges and drifting away as they burn out.
        for (let i = 0; i < 2; i++) if (Math.random() < 0.55 * fade) {
          const f = Math.random()
          const sd = Math.random() < 0.5 ? 1 : -1
          const p = lerp(a, b, f)
          shreds.push({ x: p.x + nx * sd * w * 0.7, y: p.y + ny * sd * w * 0.7, vx: nx * sd * rnd(20, 55) + ux * rnd(20, 70), vy: ny * sd * rnd(20, 55) + uy * rnd(20, 70), age: 0, life: rnd(220, 420), r: w * rnd(0.25, 0.55), c: Math.random() < 0.6 ? K.c1 : K.c2 })
        }
        if (Math.random() < 0.25 * fade) K.smoke(lerp(a, b, Math.random()), 1, w * 0.8)
        if (Math.random() < 0.7) K.splash(lerp(a, b, Math.random()), 1, CELL * 0.5, ang + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2, 0.8, 0.5)
        // Where the beam meets the target: a churning knot of fire.
        if (reach >= 1) orbOf(c.paint, 'fire', end, CELL * 0.18 * wide * (miss ? 0.6 : 1) * flick, K.c1, K.c2, c.el, fade)
      }
    }
    if (reach >= 1 && first('land')) landing(c, end, fx.gather ? 1.35 : 1)
    if (k > 0.16 && k < 0.62 && !miss && Math.random() < 0.6) K.splash(to, 2, CELL * 1.6, ang, 1.4)
    // A flare in the hand while the beam pours out.
    blob(c.paint, hand, CELL * 0.13 * wide * (k < 0.62 ? 1 : fade), K.c1, K.c2, c.el, 1, K.mat)
  }

  const jet = (c: HitCtx, k: number): void => {
    if (K.mat === 'fire') return fireBeam(c, k)
    // Head runs out to the target (0..0.42), holds while the end bursts, then the tail is pulled in.
    const g = c.glow
    const headK = easeIn(k / 0.42) * 0.65 + clamp(k / 0.42) * 0.35
    const tailK = easeInOut((k - 0.5) / 0.4)
    const N = 34
    const pts: P[] = []
    const amp = CELL * 0.16 * s * (fx.gather ? 1.25 : 1)
    for (let i = 0; i <= N; i++) {
      const f = tailK + (headK - tailK) * (i / N)
      const base = lerp(hand, to, f)
      const w = Math.sin(f * 9 + wobSeed - c.el / 70) * amp * Math.sin(Math.PI * Math.min(1, f * 1.05))
      pts.push({ x: base.x + nx * w, y: base.y + ny * w })
    }
    if (k < 0.95 && headK > tailK + 0.01) ribbon(c, pts, CELL * 0.26 * s * (fx.gather ? 1.35 : 1), K.c1, K.c2, K.foam, c.el, K.mat, k > 0.85 ? (0.95 - k) / 0.1 : 1)
    if (headK < 1 && Math.random() < 0.7) K.splash(pts[N], 1, CELL * 0.8, ang + Math.PI, 2, 0.4)
    if (k >= 0.42 && first('land')) landing(c, to, fx.gather ? 1.35 : 1)
    if (k > 0.42 && k < 0.7 && !miss && Math.random() < 0.6) K.splash(to, 2, CELL * 2, ang, 1.4)
    blob(c.paint, hand, CELL * 0.12 * s * (1 - clamp(k / 0.5)), K.c1, K.c2, c.el, 1, K.mat)
  }

  const lash = (c: HitCtx, k: number): void => {
    // A whip rises from the hand, curls overhead and cracks down on the target.
    const g = c.glow
    const rise = easeOut(k / 0.38)
    const crack = easeIn((k - 0.3) / 0.2)
    // The whip curls out to one side and up (about a tile and a half), then snaps down on the target.
    const lift = 1 - crack * 0.9
    const ctrl = {
      x: hand.x + (to.x - hand.x) * 0.45 + nx * CELL * 1.5 * side * lift,
      y: hand.y + (to.y - hand.y) * 0.45 + ny * CELL * 1.5 * side * lift - CELL * 0.9 * lift
    }
    const tip = crack > 0 ? lerp({ x: ctrl.x + (to.x - hand.x) * 0.6, y: ctrl.y + (to.y - hand.y) * 0.6 }, to, crack) : lerp(hand, { x: ctrl.x + (to.x - hand.x) * 0.6, y: ctrl.y + (to.y - hand.y) * 0.6 }, rise)
    const tail = easeInOut((k - 0.6) / 0.35)
    const N = 26
    const pts: P[] = []
    for (let i = 0; i <= N; i++) {
      const f = tail + (1 - tail) * (i / N)
      const a = lerp(hand, ctrl, f)
      const b = lerp(ctrl, tip, f)
      pts.push(lerp(a, b, f))
    }
    if (k < 0.97) ribbon(c, pts, CELL * 0.3 * s * (fx.gather ? 1.3 : 1), K.c1, K.c2, K.foam, c.el, K.mat, k > 0.85 ? (0.97 - k) / 0.12 : 1)
    if (k >= 0.5 && first('land')) {
      landing(c, to, (fx.gather ? 1.25 : 1) * 0.9)
      // The slam throws spray out to both sides, not on past.
      K.splash(to, miss ? 6 : 16, CELL * 2.2, ang + Math.PI / 2, 1, 0.8)
      K.splash(to, miss ? 6 : 16, CELL * 2.2, ang - Math.PI / 2, 1, 0.8)
    }
  }

  const tide = (c: HitCtx, k: number): void => {
    const half = Math.atan(0.5)
    const cones = fx.twin ? [ang - 0.5, ang + 0.5] : [ang]
    const L = fx.length * CELL
    const start = { x: from.x + ux * CELL * 0.35, y: from.y + uy * CELL * 0.35 }
    for (const [ci, a] of cones.entries()) {
      // Each hand rolls out, its crest growing, and crashes at the far end.
      const kk = clamp((k - ci * 0.06) / 0.7)
      const r = CELL * 0.3 + (L - CELL * 0.3) * easeOut(kk)
      const alpha = k < 0.75 ? 1 : clamp((0.98 - k) / 0.23)
      if (alpha > 0) crest(c.glow, c.ground, start, a, half * (0.75 + 0.25 * kk), r, K, c.el, alpha, 5)
      if (kk < 1 && Math.random() < 0.9) {
        const f = rnd(-1, 1) * half
        const p = { x: start.x + Math.cos(a + f) * r, y: start.y + Math.sin(a + f) * r }
        K.splash(p, 2, CELL * 1.5, a + f, 0.9, 0.7)
      }
      if (kk >= 0.98 && first(`crash${ci}`)) {
        for (let j = 0; j < 7; j++) {
          const f = (j / 6 - 0.5) * 2 * half
          const p = { x: start.x + Math.cos(a + f) * L, y: start.y + Math.sin(a + f) * L }
          K.splash(p, 9, CELL * 1.8, a + f, 1.6, 1)
          K.patch(p, CELL * 0.5, 1300)
          K.ring(p, CELL * 0.1, CELL * 0.55, 500, 3)
        }
        c.shake(0.22, 260 * c.factor)
      }
      // A wet sheen left behind the crest.
      if (kk > 0.1 && k < 0.95) {
        const pts = [start.x, start.y]
        for (let i = 0; i <= 10; i++) {
          const aa = a - half + (2 * half * i) / 10
          pts.push(start.x + Math.cos(aa) * r * 0.8, start.y + Math.sin(aa) * r * 0.8)
        }
        c.ground.poly(pts).fill({ color: K.c1, alpha: 0.12 * alpha })
      }
    }
  }

  const wall = (c: HitCtx, k: number): void => {
    // A curved wall of water heaves up between the creature and the blow, takes it, and breaks.
    const g = c.glow
    const R = CELL * 0.85 * s
    const up = easeOut(k / 0.3)
    const breakK = clamp((k - 0.6) / 0.35)
    const half = 1.15
    const dir = Math.hypot(to.x - from.x, to.y - from.y) < 2 ? -Math.PI / 2 : ang
    const h = up * (1 - breakK)
    if (h > 0.02) {
      const steps = 22
      for (let layer = 0; layer < 4; layer++) {
        const pts: number[] = []
        const rr = R + layer * 3
        for (let i = 0; i <= steps; i++) {
          const a = dir - half + (2 * half * i) / steps
          const lift = h * CELL * 0.35 * Math.sin((i / steps) * Math.PI) * (1 + Math.sin(i * 1.3 + c.el / 60) * 0.12)
          pts.push(from.x + Math.cos(a) * (rr + lift * 0.3), from.y + Math.sin(a) * (rr + lift * 0.3) - lift)
        }
        const L = layer === 0 ? c.ground : layer === 3 ? g : c.ground
        L.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) L.lineTo(pts[i], pts[i + 1])
        const color = layer === 0 ? mixColor(K.c1, 0x06223a, 0.3) : layer === 1 ? mixColor(K.c1, K.c2, 0.4) : layer === 2 ? K.foam : 0xffffff
        const width = (layer === 0 ? 18 : layer === 1 ? 9 : layer === 2 ? 3.5 : 1.4) * s * (0.4 + h * 0.6)
        L.stroke({ color, width, alpha: (layer === 3 ? 0.5 : 0.85) * Math.min(1, h * 2), cap: 'round', join: 'round' })
      }
      // The wall's shadow on the ground.
      c.floor.moveTo(from.x + Math.cos(dir - half) * R, from.y + Math.sin(dir - half) * R).arc(from.x, from.y, R, dir - half, dir + half).stroke({ color: 0x000000, width: 10 * s, alpha: 0.15 * h })
    }
    if (k > 0.32 && first('blocked')) {
      // The blow lands on the wall: a burst of spray outwards.
      const hit = { x: from.x + Math.cos(dir) * R, y: from.y + Math.sin(dir) * R - CELL * 0.2 }
      K.splash(hit, 26, CELL * 2.4, dir, 1.4, 1.2)
      K.ring(hit, CELL * 0.1, CELL * 0.6, 420, 4)
      c.shake(0.15, 200 * c.factor)
    }
    if (k > 0.6 && first('break')) {
      for (let i = 0; i < 9; i++) {
        const a = dir - half + (2 * half * i) / 8
        const p = { x: from.x + Math.cos(a) * R, y: from.y + Math.sin(a) * R }
        K.splash(p, 6, CELL * 1.4, a, 1.2, 0.9)
        K.patch(p, CELL * 0.3, 1100)
      }
    }
  }

  const spiral = (c: HitCtx, k: number, inward: boolean): void => {
    // Three arms of water spiral up out of the ground round the creature, out to the aura's edge (collapse:
    // the ring at the edge falls in and splashes away).
    const g = c.glow
    const R = radius
    if (!inward) {
      for (let arm = 0; arm < 3; arm++) {
        const N = 22
        const pts: P[] = []
        const head = easeOut(k / 0.65)
        const tail = clamp((k - 0.45) / 0.45)
        for (let i = 0; i <= N; i++) {
          const f = tail + (head - tail) * (i / N)
          const a = arm * ((Math.PI * 2) / 3) + f * Math.PI * 2.2 + c.el / 900
          pts.push({ x: from.x + Math.cos(a) * R * f, y: from.y + Math.sin(a) * R * f })
        }
        if (head > tail + 0.02) ribbon(c, pts, CELL * 0.16 * s, K.c1, K.c2, K.foam, c.el, K.mat, k > 0.8 ? (1 - k) / 0.2 : 1)
        if (Math.random() < 0.6) K.splash(pts[N], 1, CELL * 0.6, 0, Math.PI * 2, 0.6)
      }
      if (KF) {
        // The second element: three more arms between the first, a little slower, and a ring of flames (or
        // water) wheeling at the edge with the other.
        for (let arm = 0; arm < 3; arm++) {
          const N = 22
          const pts: P[] = []
          const head = easeOut((k - 0.06) / 0.65)
          const tail = clamp((k - 0.5) / 0.42)
          for (let i = 0; i <= N; i++) {
            const f = tail + (head - tail) * (i / N)
            const a = arm * ((Math.PI * 2) / 3) + Math.PI / 3 + f * Math.PI * 2.0 + c.el / 1000
            pts.push({ x: from.x + Math.cos(a) * R * f * 0.92, y: from.y + Math.sin(a) * R * f * 0.92 })
          }
          if (head > tail + 0.02) ribbon(c, pts, CELL * 0.15 * s, KF.c1, KF.c2, KF.foam, c.el, KF.mat, k > 0.8 ? (1 - k) / 0.2 : 1)
          if (Math.random() < 0.6) KF.splash(pts[N], 1, CELL * 0.6, 0, Math.PI * 2, 0.6)
        }
        const fk = clamp((k - 0.45) / 0.4) * (k > 0.85 ? (1 - k) / 0.15 : 1)
        if (fk > 0) {
          for (let j = 0; j < 10; j++) {
            const an = (j / 10) * Math.PI * 2 + c.el / 700
            const p = { x: from.x + Math.cos(an) * R * 0.97, y: from.y + Math.sin(an) * R * 0.97 }
            if (KF.mat === 'fire') lick(c.paint, p.x, p.y, CELL * 0.35 * fk * (0.6 + 0.4 * Math.sin(c.el / 50 + j)), CELL * 0.07, KF.c1, KF.c2, fk, 0, c.el)
            else c.paint.disc('air', p, 3 * fk, KF.c2, 0.8 * fk)
          }
        }
      }
      // The ring forming at the edge of the aura.
      const ringK = clamp((k - 0.4) / 0.45)
      if (ringK > 0) {
        g.circle(from.x, from.y, R).stroke({ color: K.c1, width: 8 * s * ringK, alpha: 0.5 * ringK * (k > 0.85 ? (1 - k) / 0.15 : 1) })
        g.circle(from.x, from.y, R).stroke({ color: K.foam, width: 2 * s, alpha: 0.7 * ringK * (k > 0.85 ? (1 - k) / 0.15 : 1) })
      }
      if (k > 0.1 && first('up')) K.patch(from, CELL * 0.7, 1500)
      if (k > 0.55 && first('ring')) K.ring(from, R * 0.9, R * 1.08, 700, 5)
      blob(c.paint, { x: from.x, y: from.y - CELL * 0.1 }, CELL * 0.14 * s * bell(k, 0, 0.6), K.c1, K.c2, c.el, 1, K.mat)
    } else {
      const fall = easeIn(k / 0.55)
      const R2 = R * (1 - 0.15 * fall)
      if (k < 0.6) {
        g.circle(from.x, from.y, R2).stroke({ color: K.c1, width: 8 * s * (1 - fall), alpha: 0.6 * (1 - fall) })
        g.circle(from.x, from.y, R2).stroke({ color: K.foam, width: 2 * s, alpha: 0.7 * (1 - fall) })
      }
      if (k > 0.5 && first('fall')) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2
          const p = { x: from.x + Math.cos(a) * R2, y: from.y + Math.sin(a) * R2 }
          K.splash(p, 4, CELL * 0.9, a, 2.2, 0.6)
          if (i % 2 === 0) K.patch(p, CELL * 0.35, 900)
        }
        K.ring(from, R2 * 0.95, R2 * 1.15, 500, 3)
      }
    }
  }

  const balm = (c: HitCtx, k: number): void => {
    // Ribbons of seawater flow from the kineticist, wrap the creature in tightening loops, and wash it clean.
    const g = c.glow
    const selfCast = dist < CELL * 0.5
    for (let r = 0; r < 3; r++) {
      const N = 20
      const head = easeOut(k / 0.55)
      const tail = clamp((k - 0.35) / 0.5)
      const pts: P[] = []
      for (let i = 0; i <= N; i++) {
        const f = tail + (head - tail) * (i / N)
        // First half: travel; second half: loops round the target, tightening.
        const travel = selfCast ? 1 : clamp(f / 0.45)
        const base = lerp(hand, to, easeInOut(travel))
        const wrap = clamp((f - (selfCast ? 0 : 0.45)) / (selfCast ? 1 : 0.55))
        const a = r * ((Math.PI * 2) / 3) + f * Math.PI * 4 + c.el / 500
        const rr = CELL * (0.9 - 0.45 * wrap) * (selfCast || wrap > 0 ? 1 : Math.sin(travel * Math.PI) * 0.6)
        pts.push({ x: base.x + Math.cos(a) * rr, y: base.y + Math.sin(a) * rr * 0.75 })
      }
      if (head > tail + 0.02) ribbon(c, pts, CELL * 0.12 * s, K.c1, K.c2, K.foam, c.el, K.mat, k > 0.85 ? (1 - k) / 0.15 : 1)
    }
    const heal = bell(k, 0.45, 1)
    if (heal > 0) {
      c.paint.disc('air', to, CELL * 0.75, K.c1, 0.16 * heal)
      c.paint.disc('air', to, CELL * 0.45, mixColor(K.c2, 0xbaffde, 0.4), 0.22 * heal)
      // Sparkles rising.
      for (let i = 0; i < 6; i++) {
        const a = i * 1.7 + wobSeed
        const yy = ((c.el / 8 + i * 37) % (CELL * 0.9)) - CELL * 0.1
        c.paint.disc('air', { x: to.x + Math.cos(a) * CELL * 0.35, y: to.y + CELL * 0.3 - yy }, 2.2, 0xffffff, 0.8 * heal)
      }
    }
    if (k > 0.55 && first('wash')) {
      K.ring(to, CELL * 0.2, CELL * 0.9, 700, 3, mixColor(K.c2, 0xbaffde, 0.4))
      K.splash(to, 14, CELL * 0.9, 0, Math.PI * 2, 0.6)
    }
  }

  const surge = (c: HitCtx, k: number): void => {
    // A rolling surge comes up behind the creature (from the kineticist's side) and shoves it along.
    const back = { x: to.x - ux * CELL * 0.8, y: to.y - uy * CELL * 0.8 }
    const r = CELL * 0.3 + CELL * 1.4 * easeOut(k / 0.8)
    const alpha = k < 0.7 ? 1 : clamp((1 - k) / 0.3)
    crest(c.glow, c.ground, back, ang, 0.75, r, K, c.el, alpha, 3)
    if (k > 0.35 && first('shove')) {
      K.splash(to, 22, CELL * 2.2, ang, 1.4, 0.9)
      K.ring(to, CELL * 0.15, CELL * 0.7, 450, 3)
      K.patch({ x: to.x + ux * CELL * 0.5, y: to.y + uy * CELL * 0.5 }, CELL * 0.6, 1400)
      c.shake(0.12, 180 * c.factor)
    }
  }

  const splashForm = (c: HitCtx, k: number): void => {
    // A fist of water flicked out lands with a splash.
    const g = c.glow
    const travel = clamp(k / 0.35)
    if (travel < 1 && dist > CELL * 0.3) {
      const p = lerp(hand, to, easeIn(travel))
      blob(c.paint, { x: p.x, y: p.y - Math.sin(Math.PI * travel) * CELL * 0.35 }, CELL * 0.1 * s, K.c1, K.c2, c.el, 1, K.mat)
    }
    if ((travel >= 1 || dist <= CELL * 0.3) && first('splash')) {
      K.splash(to, 26, CELL * 1.8, 0, Math.PI * 2, 1)
      K.ring(to, CELL * 0.1, CELL * 0.7, 450, 3)
      K.patch(to, CELL * 0.55, 1300)
    }
  }

  const snow = (c: HitCtx, k: number): void => {
    // Wind-driven snow and sleet sweep across the area; frost creeps over the ground.
    const g = c.glow
    const gr = c.ground
    const wind = -0.6
    if (!flakes.length)
      for (let i = 0; i < 160 * Math.min(2.5, fx.radius / 2); i++) {
        const a = Math.random() * Math.PI * 2
        const rr = Math.sqrt(Math.random()) * radius * 1.15
        flakes.push({ x: to.x + Math.cos(a) * rr, y: to.y + Math.sin(a) * rr, z: rnd(0, 1), v: rnd(0.6, 1.4), ph: rnd(0, 6) })
      }
    const vis = bell(k, 0, 1) ** 0.5
    // A grey shadow of the squall over the area.
    c.floor.circle(to.x, to.y, radius * 1.05).fill({ color: 0x8fa7b8, alpha: 0.14 * vis })
    const frost = easeOut(clamp((k - 0.1) / 0.5)) * (k > 0.85 ? (1 - k) / 0.15 : 1)
    c.floor.circle(to.x, to.y, radius * (0.6 + 0.4 * frost)).fill({ color: 0xe8f6ff, alpha: 0.2 * frost })
    // Frost creeping out in short crooked tendrils, and drifts piling up.
    for (let j = 0; j < 18; j++) {
      const an = (j / 18) * Math.PI * 2 + wobSeed
      const r0 = radius * (0.35 + 0.4 * ((j * 7) % 5) / 5) * frost
      const r1 = r0 + radius * 0.22 * frost
      const mid = an + (j % 2 ? 0.12 : -0.12)
      c.floor.moveTo(to.x + Math.cos(an) * r0, to.y + Math.sin(an) * r0)
        .lineTo(to.x + Math.cos(mid) * (r0 + r1) / 2, to.y + Math.sin(mid) * (r0 + r1) / 2)
        .lineTo(to.x + Math.cos(an) * r1, to.y + Math.sin(an) * r1)
        .stroke({ color: 0xffffff, width: 1.1, alpha: 0.28 * frost })
    }
    for (let j = 0; j < 7; j++) {
      const an = j * 2.4 + wobSeed
      const rr = radius * (0.2 + 0.55 * ((j * 3) % 7) / 7)
      c.floor.ellipse(to.x + Math.cos(an) * rr, to.y + Math.sin(an) * rr, CELL * 0.35 * frost, CELL * 0.18 * frost).fill({ color: 0xffffff, alpha: 0.22 * frost })
    }
    for (const f of flakes) {
      const t = (c.el / 1000) * f.v
      const x = f.x + Math.sin(t * 3 + f.ph) * 6 + ((t * 120 * wind + 4000) % (radius * 2.3)) - radius * 1.15
      const y = f.y + ((t * 70 + f.ph * 30) % (radius * 2.3)) - radius * 1.15
      const p = { x: to.x + ((x - to.x + radius * 3) % (radius * 2.3)) - radius * 1.15, y: to.y + ((y - to.y + radius * 3) % (radius * 2.3)) - radius * 1.15 }
      if (Math.hypot(p.x - to.x, p.y - to.y) > radius * 1.1) continue
      if (f.z > 0.6) g.moveTo(p.x, p.y).lineTo(p.x - 7 * wind, p.y - 9).stroke({ color: 0xdff2ff, width: 1.2, alpha: 0.6 * vis })
      else c.paint.disc('air', p, 1.4 + f.z * 2.4, 0xffffff, 0.85 * vis)
    }
  }

  const rain = (c: HitCtx, k: number): void => {
    // A dark squall: rain streaks hammer down, ripples ring out where they land, puddles spread.
    const g = c.glow
    const gr = c.ground
    const vis = bell(k, 0, 1) ** 0.4
    c.floor.circle(to.x, to.y, radius * 1.05).fill({ color: 0x1a2a36, alpha: 0.22 * vis })
    // Fresh streaks every frame (it flickers like a downpour), ripples where some land.
    const n = Math.round(34 * Math.min(3, fx.radius / 1.5) * vis * Math.min(1.5, c.dt / 33))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const rr = Math.sqrt(Math.random()) * radius
      const p = { x: to.x + Math.cos(a) * rr, y: to.y + Math.sin(a) * rr }
      const L = rnd(16, 30)
      g.moveTo(p.x + L * 0.18, p.y - L).lineTo(p.x, p.y).stroke({ color: mixColor(K.c2, 0xffffff, 0.3), width: 1.4, alpha: 0.65 })
      if (Math.random() < 0.12) K.ring(p, 1, CELL * 0.18, 420, 1.3, K.c2)
    }
    if (k > 0.25 && first('puddles')) for (let i = 0; i < 6; i++) K.patch({ x: to.x + rnd(-0.6, 0.6) * radius, y: to.y + rnd(-0.6, 0.6) * radius }, CELL * rnd(0.4, 0.9), (1 - 0.25) * 2200 * c.factor)
  }

  // --- Weapon Infusion: water shaped into a weapon --------------------------------------------------------
  /** A stroke of water: a dark body, a paler core and a bright glint (the body on the ground layer, so it reads as water). */
  const waterLine = (c: HitCtx, a: P, b: P, w: number, alpha = 1): void => {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5 || alpha <= 0) return
    if (K.mat === 'fire') {
      // A stroke of fire: a scorched edge under it, an orange body, a yellow core and a hot white line.
      c.ground.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: mixColor(K.c1, 0x4a0a00, 0.6), width: w * 1.3, alpha: 0.35 * alpha, cap: 'round' })
      c.glow.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: K.c1, width: w * 1.5, alpha: 0.45 * alpha, cap: 'round' })
      c.glow.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: K.c2, width: w * 0.65, alpha: 0.8 * alpha, cap: 'round' })
      c.glow.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0xffffff, width: Math.max(1, w * 0.18), alpha: 0.6 * alpha, cap: 'round' })
      const m = lerp(a, b, 0.3 + 0.4 * Math.abs(Math.sin(c.el / 90 + a.x)))
      lick(c.paint, m.x, m.y, w * (1.6 + Math.sin(c.el / 40 + b.y)), w * 0.45, K.c1, K.c2, alpha * 0.8, Math.sin(c.el / 70) * w, c.el)
      return
    }
    const body = K.mat === 'ice' ? mixColor(K.c1, 0xffffff, 0.25) : mixColor(K.c1, 0x06223a, 0.25)
    const core = K.mat === 'ice' ? 0xeef9ff : mixColor(K.c1, K.c2, 0.45)
    c.ground.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: body, width: w * 1.25, alpha: 0.85 * alpha, cap: 'round' })
    c.ground.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: core, width: w * 0.6, alpha: 0.85 * alpha, cap: 'round' })
    c.glow.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0xffffff, width: Math.max(1, w * 0.14), alpha: 0.5 * alpha, cap: 'round' })
  }
  const waterPoly = (c: HitCtx, pts: number[], alpha = 1): void => {
    if (alpha <= 0) return
    if (K.mat === 'fire') {
      c.ground.poly(pts).fill({ color: mixColor(K.c1, 0x4a0a00, 0.6), alpha: 0.3 * alpha })
      c.glow.poly(pts).fill({ color: K.c1, alpha: 0.55 * alpha })
      c.glow.poly(pts).stroke({ color: K.c2, width: 2, alpha: 0.9 * alpha, join: 'round' })
      // Little flames licking up along the edge.
      for (let i = 0; i + 1 < pts.length; i += 4) lick(c.paint, pts[i], pts[i + 1], CELL * 0.18 * (0.6 + 0.4 * Math.sin(c.el / 45 + i)), CELL * 0.05, K.c1, K.c2, alpha * 0.8, 0, c.el)
      return
    }
    const body = K.mat === 'ice' ? mixColor(K.c1, 0xffffff, 0.25) : mixColor(K.c1, 0x06223a, 0.25)
    c.ground.poly(pts).fill({ color: body, alpha: 0.8 * alpha })
    c.ground.poly(pts).stroke({ color: K.foam, width: 1.6, alpha: 0.85 * alpha, join: 'round' })
    c.glow.poly(pts).fill({ color: K.c1, alpha: 0.12 * alpha })
  }
  /** At `o`, pointing along `a`, `len` long (grow: 0..1 how much of it has formed). */
  const weaponShape = (c: HitCtx, shape: string, o: P, a: number, len: number, grow: number, alpha: number): P => {
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const along = (d: number, across = 0): P => ({ x: o.x + ca * d - sa * across, y: o.y + sa * d + ca * across })
    const L = len * easeOut(grow)
    const flat = (pts: P[]): number[] => pts.flatMap((p) => [p.x, p.y])
    let tip = along(L)
    if (L < 2) return tip
    switch (shape) {
      case 'maul': {
        waterLine(c, along(-L * 0.1), along(L * 0.75), CELL * 0.07 * s, alpha)
        const w = CELL * 0.2 * s * grow
        waterPoly(c, flat([along(L * 0.7, -w * 1.4), along(L * 1.05, -w * 1.4), along(L * 1.05, w * 1.4), along(L * 0.7, w * 1.4)]), alpha)
        tip = along(L * 0.88)
        break
      }
      case 'whip': {
        const pts: P[] = []
        for (let i = 0; i <= 14; i++) {
          const f = i / 14
          pts.push(along(L * f, Math.sin(f * 9 + c.el / 80) * CELL * 0.12 * f))
        }
        ribbon(c, pts, CELL * 0.14 * s, K.c1, K.c2, K.foam, c.el, K.mat, alpha)
        tip = pts[14]
        break
      }
      case 'bow': {
        // A bow across the line, its string drawn back to the hand.
        const half = L * 0.55
        const pts: P[] = []
        for (let i = 0; i <= 12; i++) {
          const f = i / 12 - 0.5
          pts.push(along(L * 0.35 * (1 - (2 * f) ** 2), f * 2 * half))
        }
        for (let i = 1; i < pts.length; i++) waterLine(c, pts[i - 1], pts[i], CELL * 0.11 * s, alpha)
        c.glow.moveTo(pts[0].x, pts[0].y).lineTo(o.x, o.y).lineTo(pts[12].x, pts[12].y).stroke({ color: K.c2, width: 1.2, alpha: 0.8 * alpha })
        tip = along(L * 0.35)
        break
      }
      case 'sling': {
        // A cord from the hand with a heavy bead of water at its end.
        waterLine(c, o, along(L * 0.6), CELL * 0.04 * s, alpha)
        blob(c.paint, along(L * 0.65), CELL * 0.13 * s * grow, K.c1, K.c2, c.el, alpha, K.mat)
        tip = along(L * 0.65)
        break
      }
      case 'javelin': {
        waterLine(c, along(-L * 0.2), along(L * 0.8), CELL * 0.06 * s, alpha)
        const w = CELL * 0.1 * s
        waterPoly(c, flat([along(L * 0.75, -w), along(L * 1.08), along(L * 0.75, w)]), alpha)
        break
      }
      default: {
        // blade: a long tapering sword of water with a guard.
        const w = CELL * 0.09 * s
        waterPoly(c, flat([along(L * 0.08, -w), along(L * 0.85, -w * 0.8), along(L * 1.05), along(L * 0.85, w * 0.8), along(L * 0.08, w)]), alpha)
        waterLine(c, along(L * 0.08, -w * 2.4), along(L * 0.08, w * 2.4), CELL * 0.06 * s, alpha)
        waterLine(c, along(-L * 0.12), along(L * 0.05), CELL * 0.06 * s, alpha)
      }
    }
    return tip
  }
  const infusion = fx.infusion ?? 'blade'
  const wAng = dist < 2 ? -Math.PI / 4 : ang

  const infuse = (c: HitCtx, k: number): void => {
    // Streams of water spiral in from the aura, coil round the hand and stretch into the weapon; a glint runs along it.
    const g = c.glow
    const pull = clamp(k / 0.45)
    if (k < 0.5) {
      for (let i = 0; i < 3; i++) {
        const pts: P[] = []
        for (let j = 0; j <= 12; j++) {
          const f = j / 12
          const rr = CELL * 1.7 * (1 - pull) * (1 - f) + CELL * 0.2 + CELL * 1.5 * f * (1 - pull)
          const an = (i / 3) * Math.PI * 2 + k * 9 + f * 2.2
          pts.push({ x: hand.x + Math.cos(an) * rr * (1 - f * 0.7), y: hand.y + Math.sin(an) * rr * (1 - f * 0.7) })
        }
        ribbon(c, pts.reverse(), CELL * 0.12 * s, K.c1, K.c2, K.foam, c.el, K.mat, bell(k, 0, 0.5))
      }
      if (Math.random() < 0.6) K.splash(hand, 1, CELL * 0.6, 0, Math.PI * 2, 0.3)
      if (first('in-ring')) K.ring(from, CELL * 1.8, CELL * 0.3, 700, 3, K.c2)
    }
    const grow = clamp((k - 0.3) / 0.35)
    const alpha = k < 0.85 ? 1 : clamp((1 - k) / 0.15)
    const base = { x: from.x + Math.cos(wAng) * CELL * 0.3, y: from.y + Math.sin(wAng) * CELL * 0.3 }
    if (grow > 0) {
      const tip = weaponShape(c, infusion, base, wAng, CELL * 1.3 * s, grow, alpha)
      const gl = clamp((k - 0.62) / 0.25)
      if (gl > 0 && gl < 1) {
        const p = lerp(base, tip, gl)
        c.paint.disc('air', p, 5 * s, 0xffffff, 0.85 * Math.sin(Math.PI * gl))
        g.moveTo(p.x - 9, p.y).lineTo(p.x + 9, p.y).stroke({ color: 0xffffff, width: 1.5, alpha: 0.8 * Math.sin(Math.PI * gl) })
        g.moveTo(p.x, p.y - 9).lineTo(p.x, p.y + 9).stroke({ color: 0xffffff, width: 1.5, alpha: 0.8 * Math.sin(Math.PI * gl) })
      }
      if (k > 0.62 && first('formed')) {
        K.splash(tip, 14, CELL * 1.2, wAng, 1.6, 0.8)
        K.ring(base, CELL * 0.2, CELL * 1.0, 500, 3)
        c.flash(K.c2, 0.08, 200 * c.factor)
      }
    }
  }

  const blade = (c: HitCtx, k: number): void => {
    // A sword of water forms and sweeps across the creature beside the kineticist in one crescent (within a tile).
    const R = Math.max(CELL * 0.9, dist)
    const sweep = 1.9
    const t = easeOut(clamp((k - 0.15) / 0.35))
    const a0 = ang - (sweep / 2) * side
    const head = a0 + sweep * t * side
    const tailA = a0 + sweep * clamp((k - 0.4) / 0.45) * side
    const fade = k < 0.6 ? 1 : clamp((0.95 - k) / 0.35)
    if (k < 0.18) weaponShape(c, 'blade', hand, a0, R * 0.9, k / 0.18, 1)
    else if (fade > 0 && Math.abs(head - tailA) > 0.03) {
      const pts: P[] = []
      for (let i = 0; i <= 18; i++) {
        const an = tailA + (head - tailA) * (i / 18)
        pts.push({ x: from.x + Math.cos(an) * R, y: from.y + Math.sin(an) * R })
      }
      ribbon(c, pts, CELL * 0.4 * s * (fx.gather ? 1.25 : 1), K.c1, K.c2, K.foam, c.el, K.mat, fade)
      // The blade itself, at the head of the arc.
      weaponShape(c, 'blade', from, head, R * 1.1, 1, fade * 0.9)
      if (Math.random() < 0.8) K.splash(pts[18], 2, CELL * 1.2, head + (Math.PI / 2) * side, 1, 0.6)
    }
    if (k >= 0.32 && first('land')) {
      landing(c, to, (fx.gather ? 1.2 : 1) * 0.8)
      if (!miss) for (const sg of [1, -1]) K.splash(to, 10, CELL * 2, ang + (Math.PI / 2) * side * sg * 0.6, 0.8, 0.9)
    }
  }

  const maul = (c: HitCtx, k: number): void => {
    // A hammer of water heaves up over the kineticist and smashes down on the creature: a huge crown of spray.
    const lift = easeOut(k / 0.35)
    const drop = easeIn((k - 0.35) / 0.15)
    const fade = k < 0.62 ? 1 : clamp((0.8 - k) / 0.18)
    const back = ang + Math.PI * 0.85 * side
    const swingA = back + (ang - back) * drop
    const len = Math.max(CELL * 0.9, dist) * (0.55 + 0.45 * lift)
    const up = CELL * 0.7 * lift * (1 - drop)
    const o = { x: from.x, y: from.y - up * 0.4 }
    if (fade > 0) {
      const head = { x: o.x + Math.cos(swingA) * len, y: o.y + Math.sin(swingA) * len - up }
      c.floor.ellipse(head.x, head.y + up, CELL * 0.3, CELL * 0.15).fill({ color: 0x000000, alpha: 0.15 * fade })
      weaponShape(c, 'maul', o, Math.atan2(head.y - o.y, head.x - o.x), Math.hypot(head.x - o.x, head.y - o.y), 1, fade)
    }
    if (k >= 0.5 && first('land')) {
      const big = (fx.gather ? 1.5 : 1.25)
      landing(c, to, big)
      if (!miss) {
        K.ring(to, CELL * 0.2, CELL * 1.4 * big, 650, 7 * s, K.foam)
        K.splash(to, 40, CELL * 3, 0, Math.PI * 2, 1.4)
        c.shake(crit ? 0.7 : 0.4, 420 * c.factor)
      }
    }
  }

  /** A shot that flies from the hand to the target, `h` high at its top; returns the head and the way it points. */
  const flight = (f: number, h: number): { p: P; a: number } => {
    const p = lerp(hand, to, f)
    const z = Math.sin(Math.PI * f) * h
    const p2 = lerp(hand, to, Math.min(1, f + 0.02))
    const z2 = Math.sin(Math.PI * Math.min(1, f + 0.02)) * h
    return { p: { x: p.x, y: p.y - z }, a: Math.atan2(p2.y - z2 - (p.y - z), p2.x - p.x) }
  }

  const arrow = (c: HitCtx, k: number): void => {
    // A bow of water takes shape and draws; an arrow of water flies (a slight arc) and bursts on the target.
    const draw = clamp(k / 0.3)
    const bowA = k < 0.42 ? 1 : clamp((0.6 - k) / 0.18)
    if (bowA > 0) weaponShape(c, 'bow', { x: from.x + ux * CELL * 0.15, y: from.y + uy * CELL * 0.15 }, ang, CELL * 0.9 * s, Math.min(1, draw * 1.6), bowA)
    if (k < 0.3) {
      const nock = { x: hand.x - ux * CELL * 0.2 * draw, y: hand.y - uy * CELL * 0.2 * draw }
      waterLine(c, nock, { x: nock.x + ux * CELL * 0.6, y: nock.y + uy * CELL * 0.6 }, CELL * 0.05 * s, draw)
    }
    const fk = clamp((k - 0.3) / 0.32)
    if (fk > 0 && fk < 1) {
      const h = Math.min(CELL * 1.2, dist * 0.15)
      const { p, a } = flight(easeIn(fk) * 0.4 + fk * 0.6, h)
      const tail = { x: p.x - Math.cos(a) * CELL * 0.6 * s, y: p.y - Math.sin(a) * CELL * 0.6 * s }
      waterLine(c, tail, p, CELL * 0.07 * s, 1)
      c.paint.disc('air', p, CELL * 0.1 * s, K.c2, 0.6)
      if (Math.random() < 0.8) K.splash(tail, 1, CELL * 0.5, a + Math.PI, 0.8, 0.3)
    }
    if (fk >= 1 && first('land')) {
      landing(c, to, (fx.gather ? 1.15 : 0.9))
      if (!miss) K.ring(to, CELL * 0.05, CELL * 0.45, 260, 3, 0xffffff)
    }
  }

  const bullet = (c: HitCtx, k: number): void => {
    // A sling of water whirls a bead round the hand twice, then flings it straight and hard.
    const whirl = clamp(k / 0.38)
    if (k < 0.38) {
      const an = ang + Math.PI + whirl * Math.PI * 4 * side
      const rr = CELL * 0.55 * s
      const bead = { x: hand.x + Math.cos(an) * rr, y: hand.y + Math.sin(an) * rr * 0.75 }
      waterLine(c, hand, bead, CELL * 0.035 * s, 1)
      const trail: P[] = []
      for (let i = 0; i <= 10; i++) {
        const aa = an - side * (i / 10) * 1.6
        trail.unshift({ x: hand.x + Math.cos(aa) * rr, y: hand.y + Math.sin(aa) * rr * 0.75 })
      }
      ribbon(c, trail, CELL * 0.1 * s, K.c1, K.c2, K.foam, c.el, K.mat, 0.6)
      blob(c.paint, bead, CELL * 0.12 * s, K.c1, K.c2, c.el, 1, K.mat)
    }
    const fk = clamp((k - 0.38) / 0.2)
    if (fk > 0 && fk < 1) {
      const p = lerp(hand, to, fk)
      const tail = lerp(hand, to, Math.max(0, fk - 0.25))
      waterLine(c, tail, p, CELL * 0.05 * s, 0.6)
      blob(c.paint, p, CELL * 0.13 * s, K.c1, K.c2, c.el, 1, K.mat)
    }
    if (fk >= 1 && first('land')) {
      landing(c, to, fx.gather ? 1.2 : 0.95)
      if (!miss) {
        K.ring(to, CELL * 0.05, CELL * 0.7, 300, 5, 0xffffff)
        c.shake(crit ? 0.5 : 0.25, 240 * c.factor)
      }
    }
  }

  const spear = (c: HitCtx, k: number): void => {
    // A javelin of water forms, drawn back; thrown in a high arc, it sticks quivering in the target and bursts.
    const fm = clamp(k / 0.2)
    if (k < 0.24) {
      const back = { x: hand.x - ux * CELL * 0.25 * fm, y: hand.y - uy * CELL * 0.25 * fm - CELL * 0.15 * fm }
      weaponShape(c, 'javelin', back, ang - 0.25 * side, CELL * 1.0 * s, fm, 1)
    }
    const fk = clamp((k - 0.24) / 0.4)
    const h = Math.min(CELL * 1.6, Math.max(CELL * 0.5, dist * 0.3))
    if (fk > 0 && fk < 1) {
      const { p, a } = flight(fk, h)
      const L = CELL * 1.0 * s
      c.floor.ellipse(lerp(hand, to, fk).x, lerp(hand, to, fk).y, CELL * 0.25, CELL * 0.08).fill({ color: 0x000000, alpha: 0.15 })
      weaponShape(c, 'javelin', { x: p.x - Math.cos(a) * L * 0.9, y: p.y - Math.sin(a) * L * 0.9 }, a, L, 1, 1)
      if (Math.random() < 0.7) K.splash(p, 1, CELL * 0.6, a + Math.PI, 1, 0.3)
    }
    if (fk >= 1) {
      if (first('land')) landing(c, to, fx.gather ? 1.3 : 1.05)
      // Stuck in it, quivering, then gone in a burst.
      const sk = clamp((k - 0.64) / 0.2)
      if (!miss && sk < 1) {
        const a = ang + 0.35 + Math.sin(c.el / 25) * 0.12 * (1 - sk)
        const L = CELL * 0.8 * s
        weaponShape(c, 'javelin', { x: to.x - Math.cos(a) * L * 0.95, y: to.y - Math.sin(a) * L * 0.95 }, a, L, 1, 1 - sk)
      }
      if (!miss && k > 0.82 && first('burst')) {
        K.splash(to, 30, CELL * 2.2, 0, Math.PI * 2, 1.1)
        K.ring(to, CELL * 0.1, CELL * 0.9, 450, 4)
      }
    }
  }

  const hurricane = (c: HitCtx, k: number): void => {
    // Great waves wheel round the kineticist and burst outwards to the edge.
    const g = c.glow
    const R = radius
    const grow = easeOut(k / 0.5)
    const alpha = k < 0.75 ? 1 : clamp((1 - k) / 0.25)
    for (let arm = 0; arm < 4; arm++) {
      const pts: P[] = []
      for (let i = 0; i <= 26; i++) {
        const f = i / 26
        const a = arm * (Math.PI / 2) + f * Math.PI * 1.4 + c.el / 260
        pts.push({ x: from.x + Math.cos(a) * R * grow * (0.15 + 0.85 * f), y: from.y + Math.sin(a) * R * grow * (0.15 + 0.85 * f) })
      }
      ribbon(c, pts, CELL * 0.3 * s, K.c1, K.c2, K.foam, c.el, K.mat, alpha)
      if (Math.random() < 0.8) K.splash(pts[26], 2, CELL * 2, Math.atan2(pts[26].y - from.y, pts[26].x - from.x), 1, 0.7)
    }
    c.floor.circle(from.x, from.y, R * grow).fill({ color: mixColor(K.c1, 0x081520, 0.5), alpha: 0.18 * alpha })
    if (k > 0.45 && first('burst')) {
      K.ring(from, R * 0.5, R * 1.1, 700, 8 * s)
      c.shake(0.45, 600 * c.factor)
      c.flash(K.c2, 0.16, 300 * c.factor)
    }
  }

  const extract = (c: HitCtx, k: number): void => {
    // Extract Element: the kineticist's grip closes on the water in a creature; three threads of it are drawn out
    // of the body and pulled back along winding paths into the kineticist, where they join the aura. A save
    // (critical success): the threads snap halfway and splash back.
    const g = c.glow
    const pull = bell(k, 0, 0.35)
    if (pull > 0) {
      g.circle(to.x, to.y, CELL * (0.55 - 0.2 * pull)).stroke({ color: K.c1, width: 3, alpha: 0.6 * pull })
      c.paint.disc('air', to, CELL * 0.45, K.c1, 0.12 * pull)
    }
    if (k > 0.1 && first('wring')) {
      K.splash(to, 10, CELL * 0.5, 0, Math.PI * 2, 0.5)
      c.shake(0.06, 160 * c.factor)
    }
    const stopAt = miss ? 0.45 : 1
    for (let arm = 0; arm < 3; arm++) {
      const N = 22
      let head = easeInOut(clamp((k - 0.12 - arm * 0.04) / 0.5)) * stopAt
      let tail = clamp((k - 0.4 - arm * 0.04) / 0.45) * stopAt
      if (miss && k > 0.55) {
        // Snapped: what was drawn out falls back.
        const back = clamp((k - 0.55) / 0.25)
        head = stopAt * (1 - back)
        tail = Math.min(tail, head)
      }
      if (head <= tail + 0.02) continue
      const pts: P[] = []
      for (let i = 0; i <= N; i++) {
        const f = tail + (head - tail) * (i / N)
        const base = lerp(to, hand, f)
        const w = Math.sin(f * Math.PI) * CELL * 0.45 * (arm - 1) + Math.sin(f * 9 + c.el / 120 + arm) * CELL * 0.06
        pts.push({ x: base.x + nx * w, y: base.y + ny * w })
      }
      ribbon(c, pts, CELL * 0.09 * s, K.c1, K.c2, K.foam, c.el, K.mat, 1)
      if (Math.random() < 0.3) K.splash(pts[N], 1, CELL * 0.4, 0, Math.PI * 2, 0.4)
    }
    if (miss) {
      if (k > 0.58 && first('snap')) {
        K.splash(lerp(to, hand, 0.4), 14, CELL * 1.1, 0, Math.PI * 2, 0.8)
        K.patch(lerp(to, hand, 0.3), CELL * 0.4, 1000)
      }
      return
    }
    if (k > 0.62) {
      const jk = clamp((k - 0.62) / 0.38)
      if (first('join')) {
        K.ring(from, CELL * 0.2, CELL * 1.0, 600, 4)
        K.splash(from, 12, CELL * 0.8, 0, Math.PI * 2, 0.6)
        c.flash(K.c2, 0.05, 200 * c.factor)
      }
      // The drawn water circles once round the kineticist and sinks into the aura.
      for (let i = 0; i < 3; i++) {
        const an = (i / 3) * Math.PI * 2 + jk * Math.PI * 2.5
        const rr = CELL * (0.75 - 0.3 * jk)
        blob(c.paint, { x: from.x + Math.cos(an) * rr, y: from.y + Math.sin(an) * rr }, CELL * 0.08 * s * (1 - jk * 0.6), K.c1, K.c2, c.el, 1, K.mat)
      }
    }
  }

  const snuff = (c: HitCtx, k: number): void => {
    // Base Kinesis, suppress: the kineticist's grip closes on a flame; it shrinks, gutters and goes out in a curl of
    // smoke (water: a puddle shrinks and steams away).
    const at = to
    const alive = 1 - easeIn(clamp(k / 0.55))
    const grip = bell(k, 0, 0.6)
    if (grip > 0) c.glow.circle(at.x, at.y, CELL * (0.95 - 0.55 * clamp(k / 0.55))).stroke({ color: K.c2, width: 2.5, alpha: 0.6 * grip })
    if (K.mat === 'fire') {
      c.paint.disc('air', { x: at.x, y: at.y + CELL * 0.1 }, CELL * 0.55 * alive, K.c1, 0.16 * alive)
      for (let j = 0; j < 4; j++) {
        const flick = 0.7 + 0.3 * Math.sin(c.el / 45 + j * 1.9)
        // Guttering: the flames sway harder as they shrink.
        lick(c.paint, at.x + (j - 1.5) * CELL * 0.11, at.y + CELL * 0.18, CELL * 0.62 * alive * flick * (j === 1 || j === 2 ? 1 : 0.7), CELL * 0.09 * (0.4 + 0.6 * alive), K.c1, K.c2, Math.min(1, alive * 1.5), Math.sin(c.el / 60 + j) * CELL * 0.12 * (1.4 - alive), c.el)
      }
    } else {
      const body = mixColor(K.c1, 0x06223a, 0.25)
      c.floor.ellipse(at.x, at.y, CELL * 0.45 * alive, CELL * 0.32 * alive).fill({ color: body, alpha: 0.6 * alive })
    }
    if (k > 0.15 && k < 0.6 && Math.random() < 0.3) K.splash(at, 1, CELL * 0.4, -Math.PI / 2, 1, 0.5)
    if (k > 0.45 && first('out')) {
      K.smoke(at, 7, CELL * 0.28)
      K.ring(at, CELL * 0.1, CELL * 0.45, 400, 2, K.mat === 'fire' ? 0x8a8078 : 0xffffff)
    }
  }

  return (c: HitCtx): void => {
    const k0 = c.el / c.mainMs
    if (gatherK && k0 < gatherK) gatherIn(c, k0 / gatherK)
    const k = gatherK ? (k0 - gatherK) / (1 - gatherK) : k0
    if (k >= 0)
      switch (form) {
        case 'lash': lash(c, k); break
        case 'tide': tide(c, k); break
        case 'wall': wall(c, k); break
        case 'spiral': spiral(c, k, false); break
        case 'collapse': spiral(c, k, true); break
        case 'balm': balm(c, k); break
        case 'surge': surge(c, k); break
        case 'splash': splashForm(c, k); break
        case 'snow': snow(c, k); break
        case 'rain': rain(c, k); break
        case 'hurricane': hurricane(c, k); break
        case 'infuse': infuse(c, k); break
        case 'blade': blade(c, k); break
        case 'maul': maul(c, k); break
        case 'arrow': arrow(c, k); break
        case 'bullet': bullet(c, k); break
        case 'spear': spear(c, k); break
        case 'extract': extract(c, k); break
        case 'snuff': snuff(c, k); break
        default: jet(c, k)
      }
    drawCrowns(c)
    K.step(c)
    KF?.step(c)
  }
}
