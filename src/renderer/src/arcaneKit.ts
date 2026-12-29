import type { Graphics } from 'pixi.js'
import type { ResolvedEffect } from '../../shared/effects'
import { CELL } from './mapSize'
import type { BitName } from './painter'
import type { HitCtx } from './weaponHits'

/**
 * Shared bits for the `arcane` recipe (arcaneFx.ts): easing, colours, drawing helpers and the little things that fly
 * about (sparks, motes, smoke, leaves, flakes, drops, chips, sleepy z's, hearts, runes, insects). A spell's
 * `particles` is its material: embers burn, frost is ice, drops are water, leaves are plants, smoke is earth or
 * fumes, motes are light and spirits, sparks are lightning, runes are raw magic, feathers are wind.
 */

export type P = { x: number; y: number }

export const rnd = (a: number, b: number): number => a + Math.random() * (b - a)
export const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
export const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 3
export const easeIn = (t: number): number => clamp(t) ** 2
export const easeInOut = (t: number): number => {
  const x = clamp(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
/** 0 outside a..b, a smooth hump inside. */
export const bell = (k: number, a: number, b: number): number => (k <= a || k >= b ? 0 : Math.sin(((k - a) / (b - a)) * Math.PI))
/** 0 before a, rising to 1 at b. */
export const ramp = (k: number, a: number, b: number): number => clamp((k - a) / (b - a))
export const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
/** 1 until `from`, then fading to 0 at the end. */
export const fadeOut = (k: number, from: number): number => (k < from ? 1 : clamp((1 - k) / (1 - from)))
export const hex = (c: string, fallback: number): number => parseInt(c.replace('#', ''), 16) || fallback

export function mix(a: number, b: number, k: number): number {
  const ar = (a >> 16) & 255
  const ag = (a >> 8) & 255
  const ab = a & 255
  const br = (b >> 16) & 255
  const bg = (b >> 8) & 255
  const bb = b & 255
  return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k)
}

/** A rainbow colour, t in 0..1 (Hypnotic Pattern, Color Spray). */
export function rainbow(t: number): number {
  const h = ((t % 1) + 1) % 1
  const f = (n: number): number => {
    const k = (n + h * 6) % 6
    return Math.round(255 * (1 - Math.max(0, Math.min(k, 4 - k, 1)) * 0.75))
  }
  return (f(5) << 16) | (f(3) << 8) | f(1)
}

/** A filled ellipse turned by `rot`. */
export function oval(g: Graphics, c: P, rx: number, ry: number, rot: number, color: number, alpha: number): void {
  if (rx < 0.3 || ry < 0.3 || alpha <= 0.01) return
  const pts: number[] = []
  const cr = Math.cos(rot)
  const sr = Math.sin(rot)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2
    const x = Math.cos(a) * rx
    const y = Math.sin(a) * ry
    pts.push(c.x + x * cr - y * sr, c.y + x * sr + y * cr)
  }
  g.poly(pts).fill({ color, alpha })
}

/** An open arc stroke (no stray chord back to the start). */
export function arcStroke(g: Graphics, c: P, r: number, a0: number, a1: number, width: number, color: number, alpha: number): void {
  if (r < 0.5 || alpha <= 0.01 || Math.abs(a1 - a0) < 0.01) return
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * r / 6))
  g.moveTo(c.x + Math.cos(a0) * r, c.y + Math.sin(a0) * r)
  for (let i = 1; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    g.lineTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r)
  }
  g.stroke({ color, width, alpha, cap: 'round' })
}

/** A polyline (skips segments too short to draw cleanly). */
export function path(g: Graphics, pts: P[], width: number, color: number, alpha: number): void {
  if (pts.length < 2 || alpha <= 0.01 || width <= 0.1) return
  g.moveTo(pts[0].x, pts[0].y)
  let last = pts[0]
  for (let i = 1; i < pts.length; i++) {
    if (Math.hypot(pts[i].x - last.x, pts[i].y - last.y) < 0.5) continue
    g.lineTo(pts[i].x, pts[i].y)
    last = pts[i]
  }
  g.stroke({ color, width, alpha, cap: 'round', join: 'round' })
}

/** A tapered stroke along points (vines, tentacles): thick at the root, thin at the tip. */
export function taper(g: Graphics, pts: P[], w0: number, w1: number, color: number, alpha: number): void {
  if (pts.length < 2 || alpha <= 0.01) return
  const left: number[] = []
  const right: number[] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const d = Math.hypot(dx, dy) || 1
    const w = (w0 + (w1 - w0) * (i / (pts.length - 1))) / 2
    left.push(pts[i].x - (dy / d) * w, pts[i].y + (dx / d) * w)
    right.push(pts[i].x + (dy / d) * w, pts[i].y - (dx / d) * w)
  }
  const poly: number[] = [...left]
  for (let i = right.length - 2; i >= 0; i -= 2) poly.push(right[i], right[i + 1])
  g.poly(poly).fill({ color, alpha })
}

/** A four- or eight-point star glint. */
export function sparkle(g: Graphics, at: P, r: number, color: number, alpha: number, turn = 0, points = 4): void {
  if (r < 0.4 || alpha <= 0.01) return
  const pts: number[] = []
  for (let i = 0; i < points * 2; i++) {
    const a = turn + (i / (points * 2)) * Math.PI * 2
    const rr = i % 2 === 0 ? r : r * 0.26
    pts.push(at.x + Math.cos(a) * rr, at.y + Math.sin(a) * rr)
  }
  g.poly(pts).fill({ color, alpha })
}

/** A heart (charms). */
export function heart(g: Graphics, at: P, s: number, color: number, alpha: number): void {
  if (s < 0.6 || alpha <= 0.01) return
  g.moveTo(at.x, at.y + s * 0.55)
    .bezierCurveTo(at.x - s * 1.1, at.y - s * 0.1, at.x - s * 0.45, at.y - s * 0.95, at.x, at.y - s * 0.35)
    .bezierCurveTo(at.x + s * 0.45, at.y - s * 0.95, at.x + s * 1.1, at.y - s * 0.1, at.x, at.y + s * 0.55)
    .fill({ color, alpha })
}

/** A sleepy z. */
export function zed(g: Graphics, at: P, s: number, color: number, alpha: number): void {
  if (s < 0.6 || alpha <= 0.01) return
  g.moveTo(at.x - s * 0.5, at.y - s * 0.5).lineTo(at.x + s * 0.5, at.y - s * 0.5).lineTo(at.x - s * 0.5, at.y + s * 0.5).lineTo(at.x + s * 0.5, at.y + s * 0.5).stroke({ color, width: Math.max(1.2, s * 0.22), alpha, cap: 'round', join: 'round' })
}

/** A rune mark: a few strokes in a square (raw magic). */
export function rune(g: Graphics, at: P, s: number, which: number, turn: number, color: number, alpha: number): void {
  if (s < 0.6 || alpha <= 0.01) return
  const c = Math.cos(turn)
  const si = Math.sin(turn)
  const T = (x: number, y: number): [number, number] => [at.x + (x * c - y * si) * s, at.y + (x * si + y * c) * s]
  const L = (x0: number, y0: number, x1: number, y1: number): void => {
    const [a, b] = T(x0, y0)
    const [d, e] = T(x1, y1)
    g.moveTo(a, b).lineTo(d, e)
  }
  switch (which % 5) {
    case 0: L(0, -0.5, 0, 0.5); L(0, -0.2, 0.35, -0.5); L(0, 0, 0.35, 0.3); break
    case 1: L(-0.3, -0.5, -0.3, 0.5); L(-0.3, -0.5, 0.3, 0); L(0.3, 0, -0.3, 0.5); break
    case 2: L(-0.35, 0.5, 0, -0.5); L(0, -0.5, 0.35, 0.5); L(-0.2, 0.1, 0.2, 0.1); break
    case 3: L(0, -0.5, 0, 0.5); L(-0.35, -0.2, 0.35, 0.2); L(-0.35, 0.2, 0.35, -0.2); break
    default: L(-0.3, -0.5, 0.3, -0.5); L(0, -0.5, 0, 0.5); L(-0.3, 0.5, 0.3, 0.5)
  }
  g.stroke({ color, width: Math.max(1, s * 0.16), alpha, cap: 'round' })
}

/** Rounds a stroke through its points, but keeps the sharp corners (the tip of a drop, the points of a crown). */
export function smooth(l: [number, number][]): [number, number][] {
  if (l.length < 4 || l.length > 30) return l
  const closed = Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 1e-6
  const n = closed ? l.length - 1 : l.length
  const at = (i: number): [number, number] => (closed ? l[((i % n) + n) % n] : l[Math.max(0, Math.min(n - 1, i))])
  const sharp = (i: number): boolean => {
    if (!closed && (i <= 0 || i >= n - 1)) return true
    const [a, b, c] = [at(i - 1), at(i), at(i + 1)]
    const turn = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]))
    return Math.min(turn, Math.PI * 2 - turn) > 1.15
  }
  const out: [number, number][] = [l[0]]
  for (let i = 0; i < l.length - 1; i++) {
    const b = at(i)
    const c = at(i + 1)
    // At a corner the curve leaves (or arrives) straight.
    const a = sharp(i) ? b : at(i - 1)
    const d = sharp(i + 1) ? c : at(i + 2)
    for (let j = 1; j <= 5; j++) {
      const t = j / 5
      const f = (q: 0 | 1): number => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t)
      out.push([f(0), f(1)])
    }
  }
  return out
}

/** What a floater is drawn as. */
export type Kind = 'spark' | 'mote' | 'smoke' | 'puff' | 'chip' | 'leaf' | 'ember' | 'flake' | 'drop' | 'zed' | 'heart' | 'rune' | 'bug' | 'feather' | 'ash'

export interface Floater {
  kind: Kind
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  color: number
  spin: number
  turn: number
  sway: number
  v: number
  /** Drawn on the ground layer (smoke, dust, chips, leaves). */
  low: boolean
  /** Rises (embers, smoke) or falls (chips) a little each second. */
  lift: number
}

export type Material = 'fire' | 'ice' | 'water' | 'plant' | 'earth' | 'light' | 'lightning' | 'magic' | 'wind' | 'plain'

export function materialOf(fx: ResolvedEffect): Material {
  switch (fx.particles) {
    case 'embers': return 'fire'
    case 'frost': return 'ice'
    case 'drops': return 'water'
    case 'leaves': return 'plant'
    case 'smoke': return 'earth'
    case 'motes': return 'light'
    case 'sparks': return 'lightning'
    case 'runes': return 'magic'
    case 'feathers': return 'wind'
    default: return 'plain'
  }
}

/** The floaters of one cast: add them, then step() moves and draws them every frame. */
export class Floaters {
  list: Floater[] = []
  constructor(private c1: number, private c2: number, private s: number, private cap = 360) {}

  add(kind: Kind, at: P, o: Partial<Floater> = {}): void {
    if (this.list.length > this.cap) return
    this.list.push({ kind, x: at.x, y: at.y, vx: 0, vy: 0, age: 0, life: 900, size: 6 * this.s, color: this.c1, spin: 0, turn: rnd(0, Math.PI * 2), sway: 0, v: Math.floor(rnd(0, 9)), low: false, lift: 0, ...o })
  }

  /** A spray outward from a point. */
  spray(kind: Kind, at: P, n: number, speed: number, o: Partial<Floater> = {}, dir = 0, spread = Math.PI * 2): void {
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread
      const sp = speed * rnd(0.3, 1)
      this.add(kind, { x: at.x + rnd(-3, 3), y: at.y + rnd(-3, 3) }, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(500, 1000), size: rnd(3, 6) * this.s, spin: rnd(-6, 6), ...o })
    }
  }

  /** The material's own bits (embers for fire, flakes for ice...) bursting from a point. */
  burst(m: Material, at: P, n: number, speed: number, color = this.c1, color2 = this.c2): void {
    const s = this.s
    switch (m) {
      case 'fire': this.spray('ember', at, n, speed, { color: Math.random() < 0.5 ? color : color2, lift: -50 }); break
      case 'ice': this.spray('flake', at, n, speed, { color: color2, life: rnd(700, 1200) }); break
      case 'water': this.spray('drop', at, n, speed, { color, low: true, life: rnd(500, 800) }); break
      case 'plant': this.spray('leaf', at, n, speed, { color: Math.random() < 0.5 ? color : color2, low: true, life: rnd(800, 1300), size: rnd(4, 7) * s }); break
      case 'earth': this.spray('chip', at, Math.ceil(n * 0.6), speed, { color: mix(color, 0x6a5e4c, 0.5), low: true }); this.spray('puff', at, Math.ceil(n * 0.4), speed * 0.5, { color: 0x8a7f6c, low: true, size: rnd(6, 10) * s }); break
      case 'lightning': this.spray('spark', at, n, speed * 1.4, { color: color2, life: rnd(250, 500) }); break
      case 'magic': this.spray('rune', at, Math.ceil(n * 0.4), speed * 0.5, { color: color2, life: rnd(700, 1100), size: rnd(6, 9) * s, lift: -30 }); this.spray('mote', at, Math.ceil(n * 0.6), speed, { color }); break
      case 'wind': this.spray('feather', at, Math.ceil(n * 0.4), speed, { color: color2, low: true, life: rnd(700, 1200), size: rnd(4, 7) * s }); this.spray('puff', at, Math.ceil(n * 0.4), speed, { color: 0xc8d2dc, low: true }); break
      case 'light': this.spray('mote', at, n, speed, { color: Math.random() < 0.5 ? color : color2, lift: -30 }); break
      default: this.spray('spark', at, n, speed, { color: color2 })
    }
  }

  step(c: HitCtx): void {
    const f = c.dt / 1000
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]
      p.age += c.dt
      if (p.age > p.life) {
        this.list.splice(i, 1)
        continue
      }
      p.x += p.vx * f
      p.y += p.vy * f
      const drag = p.kind === 'zed' || p.kind === 'heart' || p.kind === 'feather' || p.kind === 'leaf' ? 0.45 : p.kind === 'bug' ? 1 : p.kind === 'puff' || p.kind === 'smoke' ? 0.3 : 0.12
      p.vx *= Math.pow(drag, f)
      p.vy *= Math.pow(drag, f)
      p.vy += p.lift * f
      p.turn += p.spin * f
      const t = p.age / p.life
      const a = Math.min(1, p.age / 100) * (1 - t)
      const sw = p.sway ? Math.sin(p.age / 170 + p.v) * p.sway : 0
      const at = { x: p.x + sw, y: p.y }
      const g = p.low ? c.ground : c.glow
      const way = Math.atan2(p.vy, p.vx)
      const speed = Math.hypot(p.vx, p.vy)
      const { paint } = c
      switch (p.kind) {
        case 'spark':
        case 'ember': {
          const z = p.size * (p.kind === 'ember' ? 2.8 - t : 1.9)
          paint.bit('air', 'spark', at, z + speed * (p.kind === 'ember' ? 0.03 : 0.08), z, way, p.color, a)
          break
        }
        case 'mote':
          paint.bit('air', 'soft', at, p.size * 4.4, p.size * 4.4, 0, p.color, a * 0.45)
          paint.bit('air', 'spark', at, p.size * 2, p.size * 2, 0, p.color, a)
          break
        case 'smoke':
          paint.bit('air', 'puff', at, p.size * (3 + t * 4.6), p.size * (3 + t * 4.6), p.turn, p.color, 0.85 * a, false)
          break
        case 'puff':
          paint.bit('air', 'puff', at, p.size * (3 + Math.sqrt(t) * 3.8), p.size * (3 + Math.sqrt(t) * 3.8), p.turn, p.color, 0.95 * a, false)
          break
        case 'ash':
          c.ground.circle(at.x, at.y, p.size * 0.5).fill({ color: p.color, alpha: 0.7 * a })
          break
        case 'chip': {
          const w = p.size
          const ca = Math.cos(p.turn) * w
          const sa = Math.sin(p.turn) * w
          g.poly([at.x - ca, at.y - sa, at.x + sa * 0.6, at.y - ca * 0.6, at.x + ca, at.y + sa]).fill({ color: p.color, alpha: Math.min(1, a * 1.4) })
          break
        }
        case 'leaf':
        case 'feather':
          paint.bit('air', p.kind, at, p.size * 2.6, p.size * (p.kind === 'leaf' ? 1.9 : 2.6), p.turn, p.color, Math.min(1, a * 1.3), !p.low)
          break
        case 'flake':
          paint.bit('air', 'shard', at, p.size * 2.6, p.size * 1.8, p.turn, mix(p.color, 0xffffff, 0.4), a, false)
          if (p.v > 5) sparkle(c.glow, at, p.size * 0.8, p.color, a * (0.5 + 0.5 * Math.sin(p.age / 60 + p.v)), p.turn, 4)
          break
        case 'drop':
          paint.bit('air', 'drop', at, p.size * 1.5 + speed * 0.04, p.size * 1.4, way, mix(p.color, 0xffffff, 0.25), Math.min(1, a * 1.2), false)
          break
        case 'zed':
          zed(c.glow, at, p.size * (0.6 + t * 0.6), p.color, a)
          break
        case 'heart':
          heart(c.glow, at, p.size * (0.7 + t * 0.4), p.color, a)
          break
        case 'rune':
          paint.bit('air', `rune${p.v % 5}` as BitName, at, p.size * 2.1, p.size * 2.1, Math.sin(p.turn) * 0.5, p.color, a)
          break
        case 'bug': {
          // A buzzing speck with two flickering wing glints.
          c.ground.circle(at.x, at.y, p.size * 0.5).fill({ color: p.color, alpha: Math.min(1, a * 1.5) })
          const fl = Math.sin(p.age / 18 + p.v) > 0 ? 1 : 0.35
          c.paint.disc('air', { x: at.x - p.size * 0.5, y: at.y - p.size * 0.3 }, p.size * 0.4, 0xffffff, 0.25 * a * fl)
          c.paint.disc('air', { x: at.x + p.size * 0.5, y: at.y - p.size * 0.3 }, p.size * 0.4, 0xffffff, 0.25 * a * fl)
          break
        }
      }
    }
  }
}

/** Token radius on the map. */
export const TOK = CELL * 0.4
