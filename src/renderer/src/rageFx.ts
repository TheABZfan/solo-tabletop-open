import type { Graphics } from 'pixi.js'
import { arcStroke, bell, easeIn, easeOut, fadeOut, lerp, mix, path, ramp, rnd, smooth, taper, type P } from './arcaneKit'
import type { CallingKit } from './callingFx'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * A barbarian path's own Rage (form `wrath`). It is still a Rage: something gathers, the barbarian roars at ROAR and
 * the floor cracks; what rises round them is the path's. frenzy: two great axes of blood-red light wheel round and
 * crash together.
 */

type XY = [number, number]
type Form = (c: HitCtx, k: number) => void
const ROAR = 0.34
const flat = (pts: P[]): number[] => pts.flatMap((q) => [q.x, q.y])
const seconds = (c: HitCtx): number => c.el / 1000 / Math.max(0.4, c.factor)
const turned = (pts: XY[], at: P, size: number, turn: number, flip = 1): P[] => {
  const co = Math.cos(turn)
  const si = Math.sin(turn)
  return pts.map(([x, y]) => ({ x: at.x + (x * flip * co - y * si) * size, y: at.y + (x * flip * si + y * co) * size }))
}

/** A great axe's head, on a haft that runs from 0,-0.52 to 0,0.62. */
const AXE_HEAD: XY[] = smooth([[-0.05, -0.48], [0.14, -0.5], [0.34, -0.72], [0.46, -0.38], [0.34, -0.0], [0.16, -0.24], [-0.05, -0.26], [-0.16, -0.37], [-0.05, -0.48]])

/** The same scatter for the same number, so fur and torn edges stay put from frame to frame. */
const scatter = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}
/** A cut: thin at both ends, widest a third of the way along, its edges torn. */
function gash(g: Graphics, pts: P[], width: number, color: number, alpha: number, torn = 0.25): void {
  if (pts.length < 2 || alpha <= 0.01) return
  const n = pts.length - 1
  const edge = (side: number): P[] => pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n, i + 1)]
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const w = width * Math.sin(Math.PI * (i / n) ** 0.7) * (1 - torn * scatter(i * 3 + side)) * side * 0.5
    return { x: q.x - ((b.y - a.y) / l) * w, y: q.y + ((b.x - a.x) / l) * w }
  })
  g.poly(flat([...edge(1), ...edge(-1).reverse()])).fill({ color, alpha })
}
export function rageForm(kit: CallingKit): Form {
  const { from, c1, c2, s, fl, first, boom } = kit
  const U = CELL * s
  const at = (x: number, y: number): P => ({ x: from.x + x * U, y: from.y + y * U })
  /** The path's picture: here from the start, gone by the end. */
  const shown = (k: number): number => ramp(k, 0.02, 0.14) * fadeOut(k, 0.84)

  // ------------------------------------------------------------------ what every Rage does: the roar
  const cracks = Array.from({ length: 8 }, (_, i) => {
    let a = (i / 8) * Math.PI * 2 + rnd(-0.25, 0.25)
    let q: P = { x: Math.cos(a) * 0.36, y: Math.sin(a) * 0.36 }
    const pts = [q]
    for (let j = 0; j < 6; j++) {
      a += rnd(-0.45, 0.45)
      q = { x: q.x + Math.cos(a) * rnd(0.2, 0.34), y: q.y + Math.sin(a) * rnd(0.2, 0.34) }
      pts.push(q)
    }
    return pts
  })
  const roar = (c: HitCtx, k: number, tint: (i: number) => number = (i) => (i % 2 ? c2 : c1)): void => {
    const held = ramp(k, 0, ROAR)
    if (k < ROAR) {
      c.floor.circle(from.x, from.y, U * 1.7).fill({ color: 0x07050c, alpha: 0.32 * held })
      c.paint.glow('floor', from, U * (2 - 1.1 * held), c1, 0.7 * held)
      c.glow.circle(from.x, from.y, U * (1.7 - 1.2 * easeIn(held))).stroke({ color: c1, width: 3, alpha: 0.65 * held })
      if (first('tremble')) c.shake(0.12, 600 * c.factor)
      return
    }
    if (first('roar')) {
      boom(c, 0.42, 0.16)
      fl.burst('earth', from, 26, U * 3)
      for (let i = 0; i < 16; i++) fl.spray('spark', from, 1, U * 4, { color: tint(i), life: rnd(260, 520) }, (i / 16) * Math.PI * 2, 0.2)
    }
    const run = ramp(k, ROAR, ROAR + 0.12)
    const cool = fadeOut(k, 0.82)
    c.floor.circle(from.x, from.y, U * 1.7).fill({ color: 0x07050c, alpha: 0.32 * cool })
    for (const [i, cr] of cracks.entries()) {
      const n = Math.max(1, Math.round((cr.length - 1) * run))
      const pts = cr.slice(0, n + 1).map((q) => at(q.x, q.y))
      taper(c.floor, pts, 6 * s, 1, 0x0d0a08, 0.8 * cool)
      path(c.floorGlow, pts, 2 * s, tint(i), 0.8 * cool * (0.6 + 0.4 * Math.sin(c.el / 90 + i)))
    }
    for (let i = 0; i < 2; i++) {
      const rk = ramp(k, ROAR + i * 0.055, ROAR + 0.3 + i * 0.055)
      if (rk <= 0 || rk >= 1) continue
      const r = U * (0.5 + 2.1 * easeOut(rk))
      const pts = Array.from({ length: 53 }, (_, j) => {
        const a = (j / 52) * Math.PI * 2 + i * 0.1
        const q = r * (1 + (j % 2 ? -1 : 1) * 0.05 * scatter((j % 52) + i * 60))
        return { x: from.x + Math.cos(a) * q, y: from.y + Math.sin(a) * q }
      })
      path(c.glow, pts, 4.5 * (1 - rk) + 1, tint(i), 0.85 * (1 - rk))
    }
    c.paint.glow('air', from, U * 0.8, c1, 0.6 * bell(k, ROAR - 0.02, 0.7))
  }

  // ------------------------------------------------------------------ the Berserker's frenzy
  const frenzy: Form = (c, k) => {
    const t = seconds(c)
    const fade = fadeOut(k, 0.84)
    const spin = 1 - (1 - ramp(k, 0.02, ROAR)) ** 1.6
    const hit = ramp(k, ROAR - 0.05, ROAR)
    if (k > ROAR && k < 0.75) c.paint.body('floor', 'blast', 'fire', from, U * 2.4, U * 2.4, 0, { t, k: ramp(k, ROAR, 0.75), c1, c2, alpha: 0.5 })
    c.paint.glow('floor', from, U * 1.6, c1, 0.7 * shown(k))
    for (const side of [-1, 1]) {
      // They wheel round the barbarian, faster and faster, and end crossed behind.
      const goal = side * 0.72
      const a = goal + (1 - spin) * side * 15
      const mid = lerp({ x: from.x + Math.sin(a) * U * 0.55, y: from.y - Math.cos(a) * U * 0.55 }, at(side * 0.2, -0.3), hit)
      const z = U * (1.75 + 0.35 * bell(k, ROAR - 0.03, 0.5))
      const al = ramp(k, 0.02, 0.1) * fade
      if (k < ROAR + 0.03) {
        const r = U * 1.32
        for (let i = 0; i < 3; i++) arcStroke(c.glow, from, r - i * U * 0.17, a - Math.PI / 2 + side * 0.06, a - Math.PI / 2 + side * (1.5 - i * 0.3), (13 - i * 3) * s, i ? c1 : mix(c1, c2, 0.4), 0.55 * al * (0.4 + 0.6 * spin))
      }
      const layer = k < ROAR ? c.ground : c.floor
      const shine = k < ROAR ? c.glow : c.floorGlow
      const shaft = turned([[0, 0.62], [0, -0.52]], mid, z, a)
      path(layer, shaft, 8 * s, 0x1a0606, al)
      path(layer, shaft, 5 * s, mix(c1, 0x3a0a08, 0.4), al)
      path(shine, shaft, 1.6 * s, c2, 0.8 * al)
      {
        const flip = side
        const head = turned(AXE_HEAD, mid, z, a, flip)
        layer.poly(flat(head)).fill({ color: mix(c1, 0x240404, 0.35), alpha: 0.96 * al })
        path(layer, [...head, head[0]], 3 * s, c1, al)
        const edge = turned([[0.35, -0.7], [0.43, -0.55], [0.46, -0.38], [0.43, -0.18], [0.35, -0.02]], mid, z, a, flip)
        path(shine, edge, 4 * s, c2, al)
      }
    }
    if (k > ROAR && first('clash')) {
      c.shake(0.7, 520 * c.factor)
      fl.burst('lightning', at(0, -0.45), 24, U * 3, 0xffd0a0, 0xffe8c0)
    }
    // It doesn't stop at one: gashes open round them, one on another.
    for (let i = 0; i < 7; i++) {
      const t0 = 0.44 + i * 0.045
      const f = ramp(k, t0, t0 + 0.12)
      if (f <= 0) continue
      const a = i * 2.4 + 0.3
      const m = at(Math.cos(a) * 1.25, Math.sin(a) * 1.0)
      const way = a + Math.PI / 2 + (i % 2 ? 0.5 : -0.5)
      const L = U * 0.95
      const e = easeOut(f)
      const cutAt = Array.from({ length: 15 }, (_, j) => {
        const u = -1 + (j / 14) * 2 * e
        return { x: m.x + Math.cos(way) * u * L + Math.cos(a) * (1 - u * u) * U * 0.28, y: m.y + Math.sin(way) * u * L + Math.sin(a) * (1 - u * u) * U * 0.28 }
      })
      const cool = fadeOut(k, 0.84)
      gash(c.floor, cutAt, 19 * s, 0x120404, 0.9 * cool)
      gash(c.floorGlow, cutAt, 8 * s, c1, (1 - 0.45 * f) * cool)
      if (f < 1) gash(c.glow, cutAt, 8 * s, c2, 0.95 * (1 - f), 0)
    }
    if (k > ROAR && k < 0.85 && Math.random() < 0.5) fl.spray('ember', at(rnd(-0.5, 0.5), rnd(-0.1, 0.4)), 1, U * 0.5, { color: c1, lift: -170 })
  }

  return (c, k) => {
    roar(c, k)
    frenzy(c, k)
  }
}
