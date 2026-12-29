import type { ResolvedEffect } from '../../shared/effects'
import { arcStroke, bell, clamp, easeIn, easeInOut, easeOut, fadeOut, lerp, mix, path, ramp, rnd, smooth, sparkle, taper, TOK, type Floaters, type P } from './arcaneKit'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * More class features with a picture of their own (forms of the `arcane` recipe, beside signatureFx.ts): the light and
 * twilight clerics' dawn and dusk, the sorcerer's surge, the diviner's die of glass, the trickster's double, the
 * druid's change into a beast.
 */

export interface CallingKit {
  fx: ResolvedEffect
  from: P
  to: P
  targets: P[]
  c1: number
  c2: number
  R: number
  s: number
  fl: Floaters
  first: (key: string) => boolean
  boom: (c: HitCtx, shake: number, flash: number, color?: number) => void
}
type Form = (c: HitCtx, k: number) => void
type XY = [number, number]
export const CALLINGS = ['dawn', 'dusk', 'outpour', 'fate', 'double', 'beast', 'stars'] as const

const flat = (pts: P[]): number[] => pts.flatMap((q) => [q.x, q.y])
const seconds = (c: HitCtx): number => c.el / 1000 / Math.max(0.4, c.factor)

/** A hooded figure in a long cloak, one hand held out (about 1 high), the shadow under its hood and the cloak's opening. */
const FIGURE = smooth([[0.02, -0.56], [0.13, -0.46], [0.15, -0.32], [0.11, -0.25], [0.22, -0.18], [0.3, -0.04], [0.48, -0.12], [0.52, -0.04], [0.33, 0.12], [0.27, 0.12], [0.3, 0.34], [0.4, 0.56], [0.24, 0.5], [0.14, 0.58], [0.02, 0.51], [-0.1, 0.58], [-0.22, 0.5], [-0.4, 0.56], [-0.29, 0.3], [-0.27, 0.0], [-0.22, -0.18], [-0.1, -0.25], [-0.13, -0.32], [-0.1, -0.46], [0.02, -0.56]])
const HOOD = smooth([[0.02, -0.46], [0.09, -0.38], [0.07, -0.28], [0.01, -0.25], [-0.05, -0.28], [-0.07, -0.38], [0.02, -0.46]])
const CLOAK: XY[] = [[0.0, -0.22], [0.03, 0.1], [-0.04, 0.5]]

/** One antler, growing up and out from the head: the beam, then its tines (each starts on the beam). */
const ANTLER: XY[][] = [
  [[0.08, 0], [0.2, -0.22], [0.42, -0.4], [0.58, -0.66], [0.6, -1.0]],
  [[0.2, -0.22], [0.12, -0.42], [0.14, -0.58]],
  [[0.42, -0.4], [0.7, -0.44], [0.86, -0.6]],
  [[0.56, -0.62], [0.4, -0.78], [0.38, -0.94]],
  [[0.6, -0.8], [0.8, -0.86], [0.9, -1.02]]
]

/** The constellations: their stars (-1 to 1), and which are joined. */
const SKY: Record<string, { stars: XY[]; joined: [number, number][] }> = {
  archer: {
    stars: [[-0.1, -0.86], [-0.1, -0.5], [0.34, -0.42], [0.78, -0.4], [-0.52, -0.36], [-0.22, -0.02], [0.02, 0.0], [-0.36, 0.86], [0.26, 0.84], [0.62, -0.94], [0.94, -0.4], [0.62, 0.14], [-0.02, -0.42]],
    joined: [[0, 1], [1, 2], [2, 3], [1, 4], [4, 12], [1, 5], [5, 7], [6, 8], [5, 6], [9, 10], [10, 11], [9, 12], [12, 11]]
  },
  chalice: {
    stars: [[-0.62, -0.72], [0, -0.58], [0.62, -0.72], [0.5, -0.2], [0.2, 0.12], [-0.2, 0.12], [-0.5, -0.2], [0, 0.2], [0, 0.6], [-0.4, 0.84], [0.4, 0.84], [0, -0.96]],
    joined: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 7], [7, 5], [5, 6], [6, 0], [7, 8], [8, 9], [9, 10], [10, 8]]
  },
  dragon: {
    stars: [[0.92, -0.5], [0.62, -0.72], [0.5, -0.46], [0.3, -0.12], [0.02, 0.06], [-0.3, 0.0], [-0.58, 0.26], [-0.5, 0.64], [-0.82, 0.86], [-0.2, -0.62], [-0.72, -0.82], [-0.76, -0.3], [0.2, 0.46], [-0.24, 0.42]],
    joined: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [4, 9], [9, 10], [10, 11], [11, 5], [4, 12], [5, 13]]
  }
}

// The twenty-sided die.
const G = (1 + Math.sqrt(5)) / 2
const N = Math.hypot(1, G)
const CORNERS = [[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]].map((v) => v.map((n) => n / N))
const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
/** The tilt at which one face looks straight at the viewer. */
const FACE_ON = Math.atan2(2 * G + 1, G)

export function callingForms(kit: CallingKit): Record<(typeof CALLINGS)[number], Form> {
  const { fx, from, to, targets, c1, c2, R, s, fl, first, boom } = kit
  const others = targets.filter((p) => Math.hypot(p.x - from.x, p.y - from.y) > 4)
  const white = mix(c2, 0xffffff, 0.5)

  // Sunrise in a breath: the ground goes dark, the sun climbs over its edge, and the light sweeps across the place.
  // Every creature's shadow stretches long, swings and shrinks as the sun goes up.
  const dawn: Form = (c, k) => {
    const day = easeInOut(ramp(k, 0.16, 0.6))
    const fade = fadeOut(k, 0.82)
    const a = Math.PI + Math.PI * 0.5 * day
    const sun = { x: from.x + Math.cos(a) * CELL * 2.1, y: from.y + Math.sin(a) * CELL * 1.7 }
    const up = ramp(k, 0.08, 0.24) * fade
    c.floor.circle(from.x, from.y, R).fill({ color: 0x0c0a20, alpha: 0.42 * ramp(k, 0, 0.1) * (1 - day) })
    // The lit part of the circle, from the sun's side to the far side.
    const edge = -1 + 2 * day
    if (day > 0 && day < 1) {
      const bow = Array.from({ length: 33 }, (_, i) => {
        const y = -1 + i / 16
        const half = Math.sqrt(Math.max(0, 1 - y * y))
        return { x: from.x + edge * half * R, y: from.y + y * R }
      })
      const rim = Array.from({ length: 33 }, (_, i) => {
        const b = Math.PI / 2 + (i / 32) * Math.PI
        return { x: from.x + Math.cos(b) * R, y: from.y + Math.sin(b) * R }
      })
      c.floorGlow.poly(flat([...bow, ...rim])).fill({ color: c1, alpha: 0.2 })
      path(c.floorGlow, bow, 16 * s, c1, 0.35 * bell(day, 0, 1))
      path(c.floorGlow, bow, 4 * s, white, 0.9 * bell(day, 0, 1))
    } else if (day >= 1) c.floorGlow.circle(from.x, from.y, R).fill({ color: c1, alpha: 0.2 * fadeOut(k, 0.6) })
    for (const [i, p] of [from, ...others].entries()) {
      const lit = ramp(day, clamp((p.x - from.x) / R / 2 + 0.42), 1)
      if (lit <= 0) continue
      const w = Math.atan2(p.y - sun.y, p.x - sun.x)
      const len = CELL * (0.6 + 2.6 * (1 - lit))
      const tail = { x: p.x + Math.cos(w) * len, y: p.y + Math.sin(w) * len }
      taper(c.floor, [p, lerp(p, tail, 0.5), tail], TOK * 1.9, TOK * 0.9, 0x120a18, 0.5 * fade)
      if (i && lit > 0.3) {
        const burn = bell(k, 0.5, 0.95)
        c.paint.glow('air', p, CELL * 0.8, c1, 0.8 * burn)
        if (first(`lit${i}`)) fl.burst('light', p, 12, CELL * 1.5)
      }
    }
    // The sun itself, with its rays turning.
    const r = CELL * 0.62 * s * (0.55 + 0.45 * up)
    if (up > 0) {
      c.paint.glow('air', sun, r * 3.4, c1, 0.75 * up)
      for (let i = 0; i < 16; i++) {
        const b = (i / 16) * Math.PI * 2 + seconds(c) * 0.5
        const long = r * (i % 2 ? 1.45 : 1.85)
        c.ground.poly([sun.x + Math.cos(b - 0.11) * r * 1.12, sun.y + Math.sin(b - 0.11) * r * 1.12, sun.x + Math.cos(b) * long, sun.y + Math.sin(b) * long, sun.x + Math.cos(b + 0.11) * r * 1.12, sun.y + Math.sin(b + 0.11) * r * 1.12]).fill({ color: c1, alpha: up })
      }
      c.ground.circle(sun.x, sun.y, r).fill({ color: mix(c1, 0xff8a1a, 0.55 * (1 - day)), alpha: up })
      c.ground.circle(sun.x, sun.y, r * 0.8).fill({ color: mix(white, c1, 0.4 * (1 - day)), alpha: up })
    }
    if (k > 0.6 && first('noon')) boom(c, 0.35, 0.28, c1)
  }

  // Dusk comes down round the one who calls it: the floor deepens to violet, stars prick out over it one by one, a
  // thin moon hangs overhead, and a small lantern-light drifts to each friend.
  const night = Array.from({ length: 46 }, () => ({ d: Math.sqrt(rnd(0.02, 0.96)), a: rnd(0, Math.PI * 2), size: rnd(3, 8), at: rnd(0.12, 0.5), ph: rnd(0, 6) }))
  const dusk: Form = (c, k) => {
    const wide = easeOut(ramp(k, 0, 0.4))
    const fade = fadeOut(k, 0.82)
    c.floor.circle(from.x, from.y, R * wide).fill({ color: mix(c1, 0x0a0620, 0.78), alpha: 0.55 * fade })
    c.paint.glow('floor', from, R * wide * 0.9, c1, 0.3 * fade)
    c.floorGlow.circle(from.x, from.y, R * wide).stroke({ color: mix(c1, 0xff9ac0, 0.35), width: 3 * s, alpha: 0.7 * fade })
    for (const q of night) {
      const on = ramp(k, q.at, q.at + 0.06) * fade
      if (on <= 0 || q.d > wide) continue
      const p = { x: from.x + Math.cos(q.a) * q.d * R, y: from.y + Math.sin(q.a) * q.d * R }
      const born = 1 + 1.6 * (1 - ramp(k, q.at, q.at + 0.12))
      sparkle(c.floorGlow, p, q.size * s * born, white, on * (0.65 + 0.35 * Math.sin(seconds(c) * 4 + q.ph)), 0, 4)
    }
    // The moon.
    const rise = easeOut(ramp(k, 0.1, 0.42))
    const m = { x: from.x, y: from.y - CELL * (0.55 + 0.6 * rise) }
    const r = CELL * 0.42 * s
    const crescent = [...Array.from({ length: 21 }, (_, i) => ({ x: m.x + Math.cos(0.9 + (i / 20) * 4.48) * r, y: m.y + Math.sin(0.9 + (i / 20) * 4.48) * r })), ...Array.from({ length: 21 }, (_, i) => ({ x: m.x + r * 0.42 + Math.cos(4.95 - (i / 20) * 3.62) * r * 0.8, y: m.y + Math.sin(4.95 - (i / 20) * 3.62) * r * 0.8 }))]
    c.paint.glow('air', m, CELL * 1.1, c2, 0.5 * rise * fade)
    c.ground.poly(flat(crescent)).fill({ color: white, alpha: rise * fade })
    for (const [i, p] of others.entries()) {
      const f = easeInOut(ramp(k, 0.42, 0.72))
      if (f <= 0) continue
      const q = lerp(from, p, f)
      const at = { x: q.x, y: q.y - CELL * (0.6 * bell(f, 0, 1) + 0.12) }
      const g = (f < 1 ? 1 : bell(k, 0.4, 1)) * fade
      c.paint.glow('air', at, CELL * 0.6, 0xffd28a, 0.9 * g)
      c.paint.disc('air', at, CELL * 0.1, 0xfff2d0, g)
      if (f >= 1 && first(`home${i}`)) fl.spray('mote', p, 8, CELL * 0.7, { color: 0xffd28a, lift: -50 })
    }
    if (k > 0.72 && first('settle')) boom(c, 0, 0.08, c1)
  }

  // Power that was always there breaks out: veins of light run through the floor from the sorcerer's feet and pulse,
  // everything loose lifts, and it all snaps back into them.
  const veins = Array.from({ length: 9 }, (_, i) => {
    const out: { pts: P[]; d0: number }[] = []
    const grow = (at: P, a: number, d0: number, len: number, deep: number): void => {
      const pts = [at]
      let q = at
      let d = d0
      let way = a
      while (d < d0 + len) {
        way += rnd(-0.55, 0.55)
        q = { x: q.x + Math.cos(way) * 0.09, y: q.y + Math.sin(way) * 0.09 }
        d += 0.09
        pts.push(q)
        if (deep < 2 && Math.random() < 0.2) grow(q, way + (Math.random() < 0.5 ? 0.8 : -0.8), d, len * 0.42, deep + 1)
        way = way * 0.75 + a * 0.25
      }
      out.push({ pts, d0 })
    }
    grow({ x: 0, y: 0 }, (i / 9) * Math.PI * 2 + rnd(-0.2, 0.2), 0, 0.92, 0)
    return out
  }).flat()
  const outpour: Form = (c, k) => {
    const reach = easeOut(ramp(k, 0.04, 0.42)) * (1 - easeIn(ramp(k, 0.72, 0.86)))
    const t = seconds(c)
    const hot = 0.65 + 0.35 * Math.sin(t * 16)
    const V = (q: P): P => ({ x: from.x + q.x * R, y: from.y + q.y * R })
    c.paint.glow('floor', from, R * Math.max(0.25, reach), c1, 0.55 * Math.max(reach, bell(k, 0.7, 1)))
    if (k > 0.04 && first('break')) boom(c, 0.3, 0.1, c1)
    for (const v of veins) {
      const n = clamp((reach - v.d0) / 0.09, 0, v.pts.length - 1)
      if (n < 1) continue
      const pts = v.pts.slice(0, Math.floor(n) + 1).map(V)
      const w = v.d0 > 0 ? 0.6 : 1
      path(c.floor, pts, 9 * s * w, mix(c1, 0x05030a, 0.82), 0.8)
      path(c.floor, pts, 5 * s * w, c1, 1)
      path(c.floorGlow, pts, 2.4 * s * w, white, 0.9 * hot)
      // A pulse of light runs along it.
      const at = (t * 9 + v.d0 * 20) % 14
      if (at < n) c.paint.glow('floor', V(v.pts[Math.floor(at)]), 16 * s, c2, 0.9)
    }
    if (reach > 0.4 && Math.random() < 0.75) {
      const a = rnd(0, Math.PI * 2)
      const d = rnd(0.2, 0.9) * R * reach
      fl.spray('mote', { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d }, 1, 10, { color: Math.random() < 0.5 ? c1 : c2, lift: -120 })
    }
    const held = ramp(k, 0.1, 0.5) * fadeOut(k, 0.86)
    c.paint.glow('air', from, CELL * (0.7 + 0.35 * hot), c1, 0.7 * held)
    c.glow.circle(from.x, from.y, TOK * (1.1 + 0.05 * hot)).stroke({ color: white, width: 3 * s, alpha: held })
    if (k > 0.86) {
      const f = ramp(k, 0.86, 1)
      if (first('snap')) {
        boom(c, 0.45, 0.24, c1)
        fl.burst('magic', from, 22, CELL * 2.4)
      }
      c.paint.bit('air', 'ring', from, CELL * (1 + 4 * easeOut(f)), CELL * (1 + 4 * easeOut(f)), 0, c2, 0.9 * (1 - f))
    }
  }

  // A die of glass turns over the creature, slower and slower, and stops: one face lights, and that is how it will be.
  const fate: Form = (c, k) => {
    const stop = easeOut(ramp(k, 0.04, 0.62))
    const fade = ramp(k, 0, 0.1) * fadeOut(k, 0.86)
    const left = 1 - stop
    const lit = ramp(k, 0.62, 0.72)
    for (const [i, p] of targets.entries()) {
      const at = { x: p.x, y: p.y - CELL * (0.98 + 0.25 * Math.abs(Math.sin(left * 9)) * left) }
      const size = CELL * 0.62 * s * (1 + 0.14 * bell(k, 0.6, 0.8))
      const ax = FACE_ON + left * 13
      const ay = left * 9
      const turn = ([x, y, z]: number[]): number[] => {
        const y1 = y * Math.cos(ax) - z * Math.sin(ax)
        const z1 = y * Math.sin(ax) + z * Math.cos(ax)
        return [x * Math.cos(ay) + z1 * Math.sin(ay), y1, -x * Math.sin(ay) + z1 * Math.cos(ay)]
      }
      const v = CORNERS.map(turn)
      const seen = FACES.map((f) => {
        const [a, b, d] = f.map((n) => v[n])
        const z = (a[2] + b[2] + d[2]) / 3
        return { pts: [a, b, d].map((q) => ({ x: at.x + q[0] * size, y: at.y + q[1] * size })), z }
      }).sort((m, n) => m.z - n.z)
      c.paint.glow('air', at, size * 2, c1, (0.45 + 0.4 * lit) * fade)
      c.paint.glow('floor', p, CELL * 1.2, c1, 0.5 * lit * fade)
      for (const [j, f] of seen.entries()) {
        const top = j === seen.length - 1
        const col = top ? mix(mix(c1, 0x0a1024, 0.3), white, lit) : mix(mix(c1, 0x080c20, 0.62), c2, clamp(f.z) * 0.35)
        if (f.z > 0) c.ground.poly(flat(f.pts)).fill({ color: col, alpha: 0.86 * fade })
        path(f.z > 0 ? c.glow : c.ground, [...f.pts, f.pts[0]], (f.z > 0 ? 1.8 : 1) * s, f.z > 0 ? white : c1, (f.z > 0 ? 0.85 : 0.35) * fade)
      }
      if (lit > 0) {
        // The mark on the face that came up, and the thread of fate it ties to the creature.
        const face = seen[seen.length - 1].pts
        const mid = { x: (face[0].x + face[1].x + face[2].x) / 3, y: (face[0].y + face[1].y + face[2].y) / 3 }
        sparkle(c.ground, mid, size * 0.3 * lit, mix(c1, 0x10183a, 0.6), fade, 0, 4)
        const down = easeInOut(ramp(k, 0.68, 0.82))
        if (down > 0) for (const o of [-1, 0, 1]) {
          const end = lerp(at, p, down)
          path(c.glow, [{ x: at.x + o * size * 0.5, y: at.y + size * 0.7 }, { x: at.x + o * size * 0.7, y: (at.y + end.y) / 2 + size * 0.3 }, { x: end.x + o * TOK * 0.5, y: end.y }], 1.8 * s, o ? c1 : white, 0.85 * fade)
        }
        if (first(`fall${i}`)) {
          boom(c, 0.12, 0.12, c1)
          fl.burst('light', at, 14, CELL * 1.5)
        }
      }
    }
  }

  // A mirror of light stands up, a figure steps out of it, and there are more of them than there were.
  const double: Form = (c, k) => {
    const n = Math.max(1, Math.min(4, fx.count))
    const same = Math.hypot(to.x - from.x, to.y - from.y) < 4
    const t = seconds(c)
    const fade = fadeOut(k, 0.84)
    const spots = same ? [-1, 1].map((d) => ({ x: from.x + d * CELL * 1.05, y: from.y })) : Array.from({ length: n }, (_, i) => ({ x: to.x + (i - (n - 1) / 2) * CELL * 0.8, y: to.y + (n > 1 ? (i % 2) * CELL * 0.4 : 0) }))
    const pane = easeOut(ramp(k, 0, 0.16)) * (1 - easeIn(ramp(k, 0.5, 0.62)))
    const w = CELL * 0.5 * s
    const h = CELL * 0.95 * s
    const O = { x: from.x, y: from.y - CELL * 0.25 }
    if (pane > 0) {
      const oval = (g: number): P[] => Array.from({ length: 29 }, (_, i) => ({ x: O.x + Math.cos((i / 28) * Math.PI * 2) * w * g * pane, y: O.y + Math.sin((i / 28) * Math.PI * 2) * h * g }))
      c.ground.poly(flat(oval(1))).fill({ color: mix(c1, 0x0a0a1e, 0.55), alpha: 0.55 * pane })
      path(c.ground, oval(1), 5 * s, c1, pane)
      path(c.glow, oval(1.07), 2 * s, white, 0.9 * pane)
      for (const o of [-0.35, 0.1, 0.4]) path(c.glow, [{ x: O.x + (o - 0.18) * w * pane, y: O.y + h * 0.55 }, { x: O.x + (o + 0.25) * w * pane, y: O.y - h * 0.55 }], 3 * s, c2, 0.35 * pane * (0.6 + 0.4 * Math.sin(t * 6 + o * 8)))
    }
    if (k > 0.2 && first('step')) {
      boom(c, 0, 0.08, c1)
      fl.burst('light', O, 10, CELL * 1.4)
    }
    for (const [i, q] of spots.entries()) {
      const f = easeInOut(ramp(k, 0.2 + i * 0.05, 0.62 + i * 0.05))
      if (f <= 0) continue
      const goal = { x: q.x, y: q.y - CELL * 0.22 }
      const big = CELL * 1.3 * s
      // Trails of itself behind it, then the thing itself, in bands that shimmer until it settles.
      for (const [lag, al] of [[0.24, 0.14], [0.12, 0.26], [0, 0.8]] as const) {
        const g = clamp(f - lag)
        if (lag && f >= 1) continue
        const at = lerp(O, goal, g)
        const wob = (1 - f) * 0.1 * Math.sin(t * 22 + i)
        const pts = FIGURE.map(([x, y]) => ({ x: at.x + (x + wob * Math.sin(y * 14 + t * 12)) * big, y: at.y + y * big }))
        c.ground.poly(flat(pts)).fill({ color: mix(c1, 0x14102a, 0.45), alpha: al * 0.75 * fade })
        path(c.ground, [...pts, pts[0]], 3 * s, c1, al * fade)
        if (!lag) {
          path(c.glow, [...pts, pts[0]], 1.5 * s, white, 0.9 * fade)
          const at2 = ([x, y]: XY): P => ({ x: at.x + x * big, y: at.y + y * big })
          c.ground.poly(flat(HOOD.map(at2))).fill({ color: 0x0a0716, alpha: 0.85 * fade })
          path(c.glow, CLOAK.map(at2), 1.4 * s, c2, 0.6 * fade)
          for (const x of [-0.025, 0.05]) c.glow.circle(at.x + x * big, at.y - 0.35 * big, 2.2 * s).fill({ color: white, alpha: fade })
        }
      }
      if (f >= 1 && first(`there${i}`)) fl.spray('mote', q, 10, CELL * 0.8, { color: c2, lift: -30 })
    }
  }

  // The wild answers: tracks of a beast run in on a curve out of nowhere, leaves whirl up round the druid, antlers of
  // light branch from the head, and with a burst of leaves the shape gives way.
  const tracks = Array.from({ length: 12 }, (_, i) => ({ u: i / 11, side: i % 2 ? 1 : -1 }))
  const whirl = Array.from({ length: 34 }, () => ({ a: rnd(0, Math.PI * 2), r: rnd(0.55, 1.35), v: rnd(0.8, 1.5), lift: rnd(-0.5, 0.6), size: rnd(9, 17) }))
  const beast: Form = (c, k) => {
    const t = seconds(c)
    const p = from
    const fade = fadeOut(k, 0.82)
    for (const q of tracks) {
      const on = ramp(k, 0.02 + q.u * 0.32, 0.06 + q.u * 0.32) * fadeOut(ramp(k, 0, 0.86), 0.62)
      if (on <= 0) continue
      const a = -2.2 + q.u * 4.6
      const r = CELL * (2.7 - 2.05 * q.u)
      const way = a + Math.PI / 2 + 0.45
      const at = { x: p.x + Math.cos(a) * r + Math.cos(way + 1.57) * q.side * 11, y: p.y + Math.sin(a) * r + Math.sin(way + 1.57) * q.side * 11 }
      const f = (x: number, y: number): P => ({ x: at.x - Math.sin(way) * x + Math.cos(way) * y, y: at.y + Math.cos(way) * x + Math.sin(way) * y })
      const big = CELL * 0.17 * s
      const ink = mix(c1, 0x0a1406, 0.7)
      // Each pad dark at its edge and lit inside, so that a print reads on any floor.
      const pads: [number, number, number][] = [[0, -0.45, 0.72], [-0.38, -0.62, 0.46], [0.38, -0.62, 0.46], ...[-1.5, -0.5, 0.5, 1.5].map((o): [number, number, number] => [o * 0.62, 0.95 - Math.abs(o) * 0.3, 0.36])]
      for (const [x, y, r] of pads) {
        const pad = f(x * big, y * big)
        c.floor.circle(pad.x, pad.y, (r + 0.14) * big).fill({ color: ink, alpha: 0.85 * on })
      }
      for (const [x, y, r] of pads) {
        const pad = f(x * big, y * big)
        c.floor.circle(pad.x, pad.y, r * big).fill({ color: mix(c1, c2, 0.35), alpha: on })
      }
    }
    const spin = ramp(k, 0.22, 0.46) * (1 - ramp(k, 0.74, 0.8))
    c.paint.glow('air', p, CELL * 1.15, c1, 0.65 * Math.max(spin, bell(k, 0.7, 1)))
    if (spin > 0) for (const q of whirl) {
      const a = q.a + t * 5.5 * q.v
      const r = CELL * q.r * (1.5 - 0.6 * spin)
      c.paint.bit('air', 'leaf', { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.72 - q.lift * CELL * spin }, q.size * s * 1.5, q.size * s * 1.5, a * 2, Math.sin(q.a * 7) > 0 ? c1 : c2, 0.95 * spin, false)
    }
    // Antlers, branch by branch.
    const horn = ramp(k, 0.34, 0.68)
    if (horn > 0) {
      const big = CELL * 1.05 * s
      const head = { x: p.x, y: p.y - TOK * 0.75 }
      for (const side of [-1, 1]) for (const [i, l] of ANTLER.entries()) {
        const g = ramp(horn, i ? 0.22 + i * 0.13 : 0, i ? 0.5 + i * 0.13 : 0.8)
        if (g <= 0) continue
        const n = g * (l.length - 1)
        const pts = l.slice(0, Math.floor(n) + 1).map(([x, y]) => ({ x: head.x + side * x * big, y: head.y + y * big }))
        const m = Math.floor(n)
        if (m < l.length - 1) pts.push({ x: head.x + side * (l[m][0] + (l[m + 1][0] - l[m][0]) * (n - m)) * big, y: head.y + (l[m][1] + (l[m + 1][1] - l[m][1]) * (n - m)) * big })
        if (pts.length < 2) continue
        const a0 = fadeOut(ramp(k, 0, 0.9), 0.84)
        taper(c.ground, pts, (i ? 8 : 13) * s, 3 * s, mix(c1, 0x14200a, 0.55), 0.95 * a0)
        taper(c.ground, pts, (i ? 5 : 8.5) * s, 1.5 * s, c2, a0)
        path(c.glow, pts, 1.4 * s, white, 0.8 * a0)
      }
    }
    if (k > 0.74) {
      const f = ramp(k, 0.74, 1)
      if (first('change')) {
        boom(c, 0.4, 0.2, c1)
        fl.burst('plant', p, 30, CELL * 2.6, c1, c2)
      }
      c.paint.bit('floor', 'ring', p, CELL * (1.2 + 3.4 * easeOut(f)), CELL * (1.2 + 3.4 * easeOut(f)), 0, c1, 0.9 * (1 - f))
      c.paint.glow('air', p, CELL * 1.5, c2, 0.8 * (1 - f) * fade)
    }
  }

  // The night sky opens over the druid; its stars come out, lines join them, and the figure they make comes down.
  const chart = SKY[fx.variant ?? ''] ?? SKY.archer
  const dustOf = Array.from({ length: 26 }, () => ({ x: rnd(-1.25, 1.25), y: rnd(-1.2, 1.2), r: rnd(1, 2.6), ph: rnd(0, 6) }))
  const stars: Form = (c, k) => {
    const t = seconds(c)
    const sink = easeIn(ramp(k, 0.76, 0.94))
    const fade = ramp(k, 0, 0.12) * (1 - ramp(k, 0.88, 0.96))
    const big = CELL * 1.22 * s * (1 - 0.7 * sink)
    const o = lerp({ x: from.x, y: from.y - CELL * 1.25 }, from, sink)
    const T = ([x, y]: XY): P => ({ x: o.x + x * big, y: o.y + y * big })
    for (const [r, al] of [[1.5, 0.22], [1.36, 0.3], [1.22, 0.4]] as const) c.ground.circle(o.x, o.y, big * r).fill({ color: 0x0a1030, alpha: al * fade })
    for (const q of dustOf) if (Math.hypot(q.x, q.y) < 1.3) c.glow.circle(o.x + q.x * big, o.y + q.y * big, q.r).fill({ color: white, alpha: (0.3 + 0.3 * Math.sin(t * 5 + q.ph)) * fade })
    const N0 = chart.stars.length
    const L = chart.joined.length
    for (const [i, [a, b]] of chart.joined.entries()) {
      const g = ramp(k, 0.3 + (i / L) * 0.3, 0.36 + (i / L) * 0.3)
      if (g <= 0) continue
      const A = T(chart.stars[a])
      const B = lerp(A, T(chart.stars[b]), g)
      path(c.ground, [A, B], 3.4 * s, mix(c1, 0x4a6ad0, 0.4), 0.95 * fade)
      path(c.glow, [A, B], 1.5 * s, white, 0.9 * fade)
    }
    for (const [i, q] of chart.stars.entries()) {
      const on = ramp(k, 0.08 + (i / N0) * 0.24, 0.13 + (i / N0) * 0.24)
      if (on <= 0) continue
      const p = T(q)
      c.paint.glow('air', p, CELL * 0.26 * s, c1, 0.8 * on * fade)
      sparkle(c.glow, p, CELL * (0.13 + 0.12 * (1 - on)) * s * (1 + 0.15 * Math.sin(t * 7 + i)), white, on * fade, 0, 4)
    }
    const flash = bell(k, 0.6, 0.76)
    if (flash > 0) c.paint.glow('air', o, big * 1.6, c1, 0.6 * flash)
    if (k > 0.62 && first('whole')) boom(c, 0, 0.1, c1)
    if (k > 0.93) {
      const f = ramp(k, 0.93, 1)
      if (first('down')) fl.burst('light', from, 24, CELL * 1.9)
      c.paint.bit('air', 'ring', from, CELL * (1 + 2.4 * easeOut(f)), CELL * (1 + 2.4 * easeOut(f)), 0, c2, 0.9 * (1 - f))
    }
  }

  return { dawn, dusk, outpour, fate, double, beast, stars }
}
