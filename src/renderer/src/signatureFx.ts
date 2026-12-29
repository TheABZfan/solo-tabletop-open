import type { ResolvedEffect } from '../../shared/effects'
import { arcStroke, bell, easeIn, easeInOut, easeOut, fadeOut, lerp, mix, path, ramp, smooth, sparkle, taper, TOK, type Floaters, type P } from './arcaneKit'
import { signStrokes } from './boonFx'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * Class features that are used so often that each has a picture of its own (forms of the `arcane` recipe): Turn Undead,
 * Aura of Protection, Divine Sense, Intimidating Presence, Indomitable, Reckless Attack, Lay On Hands and Metamagic.
 */

export interface SignatureKit {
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
export const SIGNATURES = ['turning', 'aegis', 'sense', 'menace', 'unbowed', 'reckless', 'hands', 'meta'] as const

/** A hand seen from its back, fingers up (x to the right, y down, about 1 high). */
const HAND: [number, number][] = [[-0.16, 0.5], [-0.24, 0.16], [-0.46, -0.06], [-0.4, -0.16], [-0.22, -0.02], [-0.25, -0.4], [-0.17, -0.45], [-0.1, -0.1], [-0.07, -0.54], [0.03, -0.55], [0.05, -0.1], [0.13, -0.48], [0.22, -0.46], [0.2, -0.06], [0.31, -0.3], [0.39, -0.26], [0.32, 0.14], [0.2, 0.5]]
/** A horned head and shoulders, for the shape that rises behind a frightening warrior. */
const HORNED = smooth([[-0.1, 1.25], [-0.3, 0.92], [-0.7, 0.72], [-0.9, 0.38], [-0.6, 0.14], [-0.28, 0.04], [-0.24, -0.2], [-0.46, -0.28], [-0.72, -0.52], [-0.74, -0.98], [-0.52, -0.66], [-0.24, -0.52], [0, -0.58], [0.24, -0.52], [0.52, -0.66], [0.74, -0.98], [0.72, -0.52], [0.46, -0.28], [0.24, -0.2], [0.28, 0.04], [0.6, 0.14], [0.9, 0.38], [0.7, 0.72], [0.3, 0.92], [0.1, 1.25]])
/** A small heater shield, point down. */
const SHIELD: [number, number][] = [[0, -0.5], [0.4, -0.36], [0.38, 0.06], [0.2, 0.34], [0, 0.52], [-0.2, 0.34], [-0.38, 0.06], [-0.4, -0.36]]

const flat = (pts: P[]): number[] => pts.flatMap((q) => [q.x, q.y])
const place = (shape: [number, number][], at: P, w: number, h: number, turn = 0): P[] => {
  const co = Math.cos(turn)
  const si = Math.sin(turn)
  return shape.map(([x, y]) => ({ x: at.x + x * w * co - y * h * si, y: at.y + x * w * si + y * h * co }))
}

export function signatureForms(kit: SignatureKit): Record<(typeof SIGNATURES)[number], Form> {
  const { fx, from, to, targets, c1, c2, R, s, fl, first, boom } = kit
  const seconds = (c: HitCtx): number => c.el / 1000 / Math.max(0.4, c.factor)
  const others = targets.filter((p) => Math.hypot(p.x - from.x, p.y - from.y) > 4)
  const white = mix(c2, 0xffffff, 0.5)
  const dark = mix(c1, 0x08060c, 0.8)

  // The symbol is raised like a small sun; it blazes, and long shafts of light sweep out over the ground. The dead
  // throw a long shadow away from it, and burn at the edges.
  const turning: Form = (c, k) => {
    const up = easeOut(ramp(k, 0, 0.24))
    const blaze = bell(k, 0.22, 0.95)
    const sun = { x: from.x, y: from.y - CELL * 0.95 * up }
    const size = CELL * 0.42 * s * (0.6 + 0.4 * up) * fadeOut(k, 0.88)
    c.floor.circle(from.x, from.y, R).fill({ color: 0x0a0818, alpha: 0.28 * bell(k, 0, 1) })
    const spin = seconds(c) * 0.35
    for (let i = 0; i < 14; i++) {
      const a = spin + (i / 14) * Math.PI * 2
      const reach = R * easeOut(ramp(k, 0.24, 0.55)) * (i % 2 ? 0.82 : 1)
      const wide = (i % 2 ? 0.07 : 0.12)
      if (reach > 4) c.floorGlow.poly([from.x, from.y, from.x + Math.cos(a - wide) * reach, from.y + Math.sin(a - wide) * reach, from.x + Math.cos(a + wide) * reach, from.y + Math.sin(a + wide) * reach]).fill({ color: c1, alpha: 0.26 * blaze })
    }
    const edge = ramp(k, 0.26, 0.6)
    if (edge > 0 && edge < 1) c.paint.body('floor', 'wave', 'holy', from, R * easeOut(edge), R * easeOut(edge), 0, { k: edge, t: seconds(c), c1, c2 })
    c.paint.glow('air', sun, CELL * (0.9 + 1.1 * blaze), c1, 0.85 * up * fadeOut(k, 0.85))
    // The holy symbol: a disc with eight points, long ones up, down and across.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2
      const long = i % 2 ? 1.25 : 1.9
      c.ground.poly(flat([0.34, 0, -0.34].map((d, j) => ({ x: sun.x + Math.cos(a + d) * size * (j === 1 ? long : 0.86), y: sun.y + Math.sin(a + d) * size * (j === 1 ? long : 0.86) })))).fill({ color: c1, alpha: 0.95 })
    }
    c.ground.circle(sun.x, sun.y, size * 0.92).fill({ color: mix(c1, 0x7a4a10, 0.35), alpha: 1 })
    c.ground.circle(sun.x, sun.y, size * 0.7).fill({ color: white, alpha: 1 })
    c.glow.circle(sun.x, sun.y, size * 0.92).stroke({ color: white, width: 2.5 * s, alpha: 0.9 })
    if (k > 0.24 && first('blaze')) boom(c, 0.35, 0.22, c1)
    for (const [i, p] of others.entries()) {
      const d = Math.hypot(p.x - from.x, p.y - from.y)
      const at = 0.26 + 0.3 * Math.min(1, d / Math.max(R, 1))
      const hit = ramp(k, at, at + 0.12) * fadeOut(k, 0.82)
      if (hit <= 0) continue
      const a = Math.atan2(p.y - from.y, p.x - from.x)
      const tail = { x: p.x + Math.cos(a) * CELL * 2.6 * hit, y: p.y + Math.sin(a) * CELL * 2.6 * hit }
      taper(c.floor, [p, lerp(p, tail, 0.5), tail], TOK * 2.1, TOK * 0.9, 0x05040a, 0.62 * hit)
      arcStroke(c.glow, p, TOK * 1.08, a + Math.PI - 1.1, a + Math.PI + 1.1, 5 * s, white, 0.95 * hit)
      if (first(`turned${i}`)) fl.burst('light', p, 12, CELL * 1.6)
      if (Math.random() < 0.35) fl.spray('ash', p, 1, CELL * 0.8, { color: 0x8a8478 })
    }
  }

  // Shields of light unfold from the paladin like petals, one after another, circle once, and each flies to a friend;
  // the rest lock into a ring round the aura's edge. With a variant the aura carries that sign instead of a shield.
  const emblem = signStrokes(fx.variant)
  const aegis: Form = (c, k) => {
    const n = Math.max(8, others.length)
    const out = easeInOut(ramp(k, 0.38, 0.72))
    const fade = fadeOut(k, 0.84)
    const turn = seconds(c) * 0.5
    c.paint.glow('floor', from, R * 0.9 * Math.max(0.2, out), c1, 0.35 * bell(k, 0.1, 1))
    c.paint.glow('air', from, CELL * 1.1, c1, 0.7 * bell(k, 0, 0.6))
    if (out > 0) c.floorGlow.circle(from.x, from.y, R * out).stroke({ color: c1, width: 3 * s, alpha: 0.75 * fade })
    for (let i = 0; i < n; i++) {
      const born = easeOut(ramp(k, 0.02 + i * 0.03, 0.16 + i * 0.03))
      if (born <= 0) continue
      const a = turn + (i / n) * Math.PI * 2
      const near = { x: from.x + Math.cos(a) * CELL * 0.95 * born, y: from.y + Math.sin(a) * CELL * 0.95 * born }
      const friend = others[i]
      const goal = friend ? { x: friend.x, y: friend.y - CELL * 0.1 } : { x: from.x + Math.cos(a) * R, y: from.y + Math.sin(a) * R }
      const q = lerp(near, goal, out)
      const h = CELL * (friend ? 0.5 + 0.32 * out : 0.5 - 0.06 * out) * s * born
      const a0 = fade * born
      if (emblem) {
        c.paint.glow('air', q, h * 0.8, c1, 0.5 * a0)
        const lines = emblem.map((l) => place(l, q, h, h))
        if (lines[0].length > 8) c.ground.poly(flat(lines[0])).fill({ color: mix(c1, 0x0c0a14, 0.6), alpha: 0.6 * a0 })
        for (const l of lines) {
          path(c.ground, l, 3.2 * s, c1, a0)
          path(c.glow, l, 1.4 * s, white, 0.9 * a0)
        }
        if (friend && k > 0.72 && first(`shielded${i}`)) fl.burst('light', friend, 10, CELL * 1.1, c1, c2)
        continue
      }
      const pts = place(SHIELD, q, h, h)
      c.ground.poly(flat(pts)).fill({ color: mix(c1, 0x3a2a08, 0.45), alpha: 0.5 * a0 })
      path(c.ground, [...pts, pts[0]], 3 * s, c1, a0)
      path(c.glow, [...pts, pts[0]], 1.4 * s, white, 0.9 * a0)
      path(c.glow, place([[0, -0.3], [0, 0.3]], q, h, h), 1.6 * s, c2, 0.8 * a0)
      path(c.glow, place([[-0.2, -0.08], [0.2, -0.08]], q, h, h), 1.6 * s, c2, 0.8 * a0)
      if (friend && k > 0.72 && first(`shielded${i}`)) fl.burst('light', friend, 10, CELL * 1.1)
    }
    if (k > 0.72 && first('lock')) boom(c, 0.12, 0.1, c1)
  }

  // A held breath: the map dims, one thin circle of light opens slowly, then another, and what it passes over rings
  // back with a small bright chime of its own. No burst; it listens.
  const sense: Form = (c, k) => {
    const dim = bell(k, 0, 1)
    c.floor.circle(from.x, from.y, R * 1.05).fill({ color: 0x04040c, alpha: 0.34 * dim })
    for (const [i, t0] of [0.08, 0.3].entries()) {
      const rk = ramp(k, t0, t0 + 0.56)
      if (rk <= 0 || rk >= 1) continue
      const r = R * easeInOut(rk)
      c.floorGlow.circle(from.x, from.y, r).stroke({ color: i ? c1 : c2, width: (i ? 2 : 3.5) * s, alpha: 0.9 * (1 - rk * 0.7) })
      for (let j = 1; j < 4; j++) if (r > j * 12) c.floorGlow.circle(from.x, from.y, r - j * 11 * s).stroke({ color: c1, width: 5 * s, alpha: 0.13 * (1 - rk) * (1 - j / 4) })
    }
    // A closed eye over the paladin that opens.
    const lid = easeInOut(ramp(k, 0.06, 0.3)) * (1 - easeInOut(ramp(k, 0.84, 0.98)))
    const eye = { x: from.x, y: from.y - CELL * 0.85 }
    const w = CELL * 0.62 * s
    const curve = (dir: number): P[] => Array.from({ length: 13 }, (_, i) => ({ x: eye.x + (i / 6 - 1) * w, y: eye.y + dir * Math.sin((i / 12) * Math.PI) * w * 0.55 * lid }))
    const a0 = ramp(k, 0, 0.08) * fadeOut(k, 0.92)
    c.paint.glow('air', eye, CELL * 0.9, c1, 0.55 * lid)
    c.ground.poly(flat([...curve(-1), ...curve(1).reverse()])).fill({ color: dark, alpha: 0.7 * a0 })
    path(c.glow, curve(-1), 2.4 * s, white, a0)
    path(c.glow, curve(1), 2.4 * s, white, a0)
    if (lid > 0.3) {
      c.ground.circle(eye.x, eye.y, w * 0.38 * lid).fill({ color: mix(c1, 0xc07a18, 0.45), alpha: a0 })
      c.ground.circle(eye.x, eye.y, w * 0.18 * lid).fill({ color: 0x1a0f04, alpha: a0 })
      sparkle(c.glow, { x: eye.x - w * 0.13, y: eye.y - w * 0.13 }, w * 0.17 * lid, white, a0, 0, 4)
    }
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.32
      path(c.glow, [{ x: eye.x + Math.cos(a) * w * 1.05, y: eye.y + Math.sin(a) * w * 0.85 }, { x: eye.x + Math.cos(a) * w * (1.2 + 0.25 * lid), y: eye.y + Math.sin(a) * w * (1 + 0.25 * lid) }], 1.6 * s, c2, 0.8 * lid * a0)
    }
    for (const [i, p] of others.entries()) {
      const d = Math.hypot(p.x - from.x, p.y - from.y)
      const t0 = 0.08 + 0.56 * (0.25 + 0.5 * Math.min(1, d / Math.max(R, 1)))
      const rk = ramp(k, t0, t0 + 0.3)
      if (rk <= 0 || rk >= 1) continue
      for (const lag of [0, 0.25]) {
        const q = ramp(rk, lag, lag + 0.75)
        if (q > 0) c.glow.circle(p.x, p.y, TOK * (0.9 + 1.1 * easeOut(q))).stroke({ color: lag ? c1 : white, width: 2.6 * s, alpha: 0.9 * (1 - q) })
      }
      if (first(`chime${i}`)) fl.spray('mote', p, 8, CELL * 0.7, { color: c2, lift: -40 })
    }
  }

  // The warrior's own shadow rears up on the floor, horned and huge; its eyes light, it leans at the foes and roars.
  // Those it frightens shrink in a shadow of their own.
  const menace: Form = (c, k) => {
    const rise = easeOut(ramp(k, 0.02, 0.36))
    const lean = easeInOut(ramp(k, 0.36, 0.52))
    const fade = fadeOut(k, 0.8)
    const mid = others.length ? others.reduce((m, p) => ({ x: m.x + p.x / others.length, y: m.y + p.y / others.length }), { x: 0, y: 0 }) : to
    const a = Math.atan2(mid.y - from.y, mid.x - from.x)
    const big = CELL * (0.45 + 0.8 * rise) * s * (1 + 0.12 * lean)
    const at = { x: from.x + Math.cos(a) * CELL * 0.4 * lean, y: from.y - big * 1.12 + Math.sin(a) * CELL * 0.4 * lean }
    c.floor.circle(from.x, from.y, R * rise).fill({ color: 0x080204, alpha: 0.3 * fade })
    const sway = Math.sin(seconds(c) * 5) * 0.03
    const body = place(HORNED, at, big * 0.92, big, sway)
    for (const [grow, al] of [[1.16, 0.22], [1.08, 0.32], [1, 0.85]] as const) c.floor.poly(flat(place(HORNED, at, big * 0.92 * grow, big * grow, sway))).fill({ color: 0x0c0306, alpha: al * rise * fade })
    path(c.floorGlow, body, 2.5 * s, c1, 0.85 * rise * fade)
    const look = ramp(k, 0.3, 0.4) * fade
    if (look > 0) for (const side of [-1, 1]) {
      const e = place([[side * 0.13, -0.3]], at, big * 0.92, big, sway)[0]
      c.paint.glow('air', e, big * 0.2, c1, 0.9 * look)
      const w = big * 0.085
      c.glow.poly([e.x - w, e.y - side * w * 0.55, e.x + w, e.y + side * w * 0.55, e.x, e.y + w * 0.55]).fill({ color: c2, alpha: look })
    }
    // The roar: broken arcs rolling out toward the foes.
    for (let i = 0; i < 4; i++) {
      const rk = ramp(k, 0.44 + i * 0.05, 0.76 + i * 0.05)
      if (rk <= 0 || rk >= 1) continue
      const r = CELL * 0.8 + (R - CELL * 0.8) * easeOut(rk)
      for (const o of [-0.62, 0, 0.62]) arcStroke(c.glow, from, r, a + o - 0.24, a + o + 0.24, (6 - i) * s, i % 2 ? c2 : c1, 0.75 * (1 - rk))
    }
    if (k > 0.44 && first('roar')) boom(c, 0.55, 0.12, c1)
    for (const [i, p] of others.entries()) {
      const hk = ramp(k, 0.56, 0.68) * fade
      if (hk <= 0) continue
      const away = Math.atan2(p.y - from.y, p.x - from.x)
      c.ground.circle(p.x, p.y, TOK * 1.12).fill({ color: 0x0c0306, alpha: 0.4 * hk })
      for (const o of [-0.5, 0, 0.5]) {
        const q = { x: p.x + Math.cos(away + Math.PI + o) * TOK * 1.35, y: p.y + Math.sin(away + Math.PI + o) * TOK * 1.35 }
        const jit = Math.sin(c.el / 28 + o * 9 + i) * 2.5
        path(c.glow, [{ x: q.x + jit, y: q.y - 9 * s }, { x: q.x - jit, y: q.y }, { x: q.x + jit, y: q.y + 9 * s }], 2 * s, c2, 0.8 * hk)
      }
    }
  }

  // Dark bonds clamp round the fighter and squeeze; the light inside strains, and they burst into pieces.
  const shards = Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * Math.PI * 2 + Math.random() * 0.2, d: 0.7 + Math.random() * 0.9, w: 5 + Math.random() * 8, turn: Math.random() * 6 }))
  const unbowed: Form = (c, k) => {
    const shut = easeIn(ramp(k, 0.02, 0.24))
    const strain = ramp(k, 0.24, 0.52)
    const gone = k >= 0.52
    const p = from
    if (!gone) {
      const shiver = strain * 3 * Math.sin(c.el / 16)
      c.ground.circle(p.x, p.y, TOK * 1.5).fill({ color: 0x08060c, alpha: 0.4 * shut })
      for (let i = 0; i < 3; i++) {
        const r = TOK * (2.6 - 1.45 * shut + i * 0.2 + 0.1 * strain)
        const tilt = i * 1.05 + (1 - shut) * 2
        const pts = Array.from({ length: 33 }, (_, j) => {
          const a = (j / 32) * Math.PI * 2
          const x = Math.cos(a) * r
          const y = Math.sin(a) * r * 0.5
          return { x: p.x + shiver + x * Math.cos(tilt) - y * Math.sin(tilt), y: p.y + x * Math.sin(tilt) + y * Math.cos(tilt) }
        })
        path(c.ground, pts, 11 * s, 0x0b080f, 0.95 * shut)
        path(c.ground, pts, 6.5 * s, 0x4a3f56, 0.95 * shut)
        // Cracks of light run along them as the fighter pushes back.
        for (let j = 2; j < 32; j += 3) if (strain > ((j * 7 + i * 5) % 17) / 20) path(c.glow, [pts[j], { x: (pts[j].x + pts[j + 1].x) / 2 + 3, y: (pts[j].y + pts[j + 1].y) / 2 - 3 }, pts[j + 1]], 2.6 * s, white, 0.95)
      }
      c.paint.glow('air', p, TOK * (1.2 + strain * 1.5), c1, 0.25 + 0.75 * strain * shut)
    } else {
      const f = ramp(k, 0.52, 0.95)
      if (first('break')) {
        boom(c, 0.55, 0.26, c1)
        fl.burst('light', p, 18, CELL * 2.6)
      }
      for (const q of shards) {
        const d = TOK + CELL * 2.3 * q.d * easeOut(f)
        const at = { x: p.x + Math.cos(q.a) * d, y: p.y + Math.sin(q.a) * d + CELL * 0.5 * f * f }
        const t = q.turn + f * 9
        c.ground.poly([at.x + Math.cos(t) * q.w * s, at.y + Math.sin(t) * q.w * s, at.x + Math.cos(t + 2.3) * q.w * 0.6 * s, at.y + Math.sin(t + 2.3) * q.w * 0.6 * s, at.x + Math.cos(t + 4) * q.w * 0.8 * s, at.y + Math.sin(t + 4) * q.w * 0.8 * s]).fill({ color: 0x3a3144, alpha: fadeOut(f, 0.55) }).stroke({ color: c1, width: 1.2, alpha: 0.8 * fadeOut(f, 0.4) })
      }
      c.paint.bit('air', 'ring', p, CELL * (1 + 4.4 * easeOut(f)), CELL * (1 + 4.4 * easeOut(f)), 0, c2, 0.85 * (1 - f))
      c.paint.glow('air', p, CELL * 1.5, c1, 0.95 * (1 - f))
      c.glow.circle(p.x, p.y, TOK * 1.12).stroke({ color: white, width: 4 * s, alpha: 1 - f })
    }
  }

  // The warrior's guard, a shield of pale steel, splits down the middle and is thrown aside; red lines drive at the foe.
  const reckless: Form = (c, k) => {
    const p = from
    const foe = others[0] ?? to
    const same = Math.hypot(foe.x - p.x, foe.y - p.y) < 4
    const a = same ? 0 : Math.atan2(foe.y - p.y, foe.x - p.x)
    const tear = easeOut(ramp(k, 0.24, 0.62))
    const ga = ramp(k, 0, 0.12) * fadeOut(ramp(k, 0, 0.8), 0.7)
    const jag: [number, number][] = [[0, -0.5], [0.07, -0.3], [-0.06, -0.1], [0.08, 0.1], [-0.05, 0.3], [0, 0.52]]
    for (const side of [-1, 1]) {
      const fall = CELL * 1.35 * tear
      const out = a + side * 1.95
      const q = { x: p.x + Math.cos(out) * fall, y: p.y + Math.sin(out) * fall }
      const flip = Math.cos(a) < 0 ? -side : side
      const half = [...jag, ...SHIELD.filter(([x]) => x * flip > 0.01).sort((m, n) => n[1] - m[1])]
      const pts = place(half, q, CELL * 1.25 * s, CELL * 1.25 * s, side * tear * 1.7)
      c.ground.poly(flat(pts)).fill({ color: 0x5d6672, alpha: 0.85 * ga })
      path(c.ground, [...pts, pts[0]], 3.5 * s, 0xdfe6ee, ga)
      path(c.ground, pts.slice(0, 6), 2.5 * s, c1, ga)
    }
    if (k > 0.24 && first('tear')) {
      boom(c, 0.25, 0.1, c1)
      for (const side of [-1, 1]) fl.spray('spark', { x: p.x + Math.cos(a + side * 1.57) * TOK, y: p.y + Math.sin(a + side * 1.57) * TOK }, 8, CELL * 2.4, { color: 0xffffff })
    }
    const heat = ramp(k, 0.2, 0.4) * fadeOut(k, 0.78)
    c.paint.glow('air', p, CELL * 0.95, c1, 0.75 * heat)
    c.glow.circle(p.x, p.y, TOK * 1.1).stroke({ color: c1, width: 4 * s, alpha: heat })
    for (let i = 0; i < 9; i++) {
      const off = (i - 4) * CELL * 0.15
      const t0 = 0.3 + ((i * 5) % 9) * 0.035
      const f = ramp(k, t0, t0 + 0.34)
      if (f <= 0 || f >= 1) continue
      const len = CELL * (1.9 - Math.abs(i - 4) * 0.2)
      const head = TOK + len * easeOut(f)
      const tail = TOK * 0.4 + len * easeIn(f)
      const at = (d: number): P => ({ x: p.x + Math.cos(a) * d - Math.sin(a) * off, y: p.y + Math.sin(a) * d + Math.cos(a) * off })
      taper(c.ground, [at(head), at((head + tail) / 2), at(tail)], 8 * s, 1, i % 3 ? c1 : c2, bell(f, 0, 1))
      c.paint.glow('air', at(head), 9 * s, c1, 0.8 * bell(f, 0, 1))
    }
  }

  // Two hands of light come down on either side of the creature, cup it, and warmth pours through them.
  const hands: Form = (c, k) => {
    const down = easeInOut(ramp(k, 0.04, 0.36))
    const warm = bell(k, 0.34, 0.94)
    const fade = ramp(k, 0, 0.12) * fadeOut(k, 0.84)
    for (const [i, p] of targets.entries()) {
      c.paint.glow('floor', p, CELL * 1.7, c1, 0.6 * warm)
      c.paint.glow('air', p, CELL * 0.95, c1, 0.7 * warm)
      for (const side of [-1, 1]) {
        const at = { x: p.x + side * CELL * (1.05 - 0.42 * down), y: p.y - CELL * (0.95 - 1.1 * down) }
        const h = CELL * 0.82 * s
        // They turn inward as they come down, until the fingers lie over the creature.
        const pts = place(HAND, at, -side * h, h, -side * (0.35 + 0.65 * down))
        c.ground.poly(flat(pts)).fill({ color: mix(c1, 0x6a4a18, 0.35), alpha: 0.5 * fade })
        path(c.ground, [...pts, pts[0]], 3 * s, c1, fade)
        path(c.glow, [...pts, pts[0]], 1.4 * s, white, 0.9 * fade)
        c.paint.glow('air', at, h * 0.55, c2, 0.4 * fade)
      }
      for (let j = 0; j < 3; j++) {
        const rk = ramp(k, 0.38 + j * 0.13, 0.7 + j * 0.13)
        if (rk > 0 && rk < 1) c.glow.circle(p.x, p.y, TOK * (0.3 + 1.1 * rk)).stroke({ color: j % 2 ? c1 : white, width: 3 * s, alpha: 0.85 * bell(rk, 0, 1) })
      }
      if (k > 0.38 && first(`warm${i}`)) {
        boom(c, 0, 0.06, c1)
        fl.burst('light', p, 14, CELL * 0.9)
      }
      if (warm > 0.4 && Math.random() < 0.3) fl.spray('mote', { x: p.x + (Math.random() - 0.5) * TOK * 1.6, y: p.y }, 1, CELL * 0.2, { color: c2, lift: -70 })
    }
  }

  // The sorcerer takes the spell apart in the air: a knot of light between the hands, its loops pulled into a new
  // shape (count: how many loops, so each way of changing a spell ties its own knot), that snaps shut and is ready.
  const loops = fx.count > 1 ? fx.count : 4
  const meta: Form = (c, k) => {
    const p = { x: from.x, y: from.y - CELL * 0.85 }
    const t = seconds(c)
    const open = easeInOut(ramp(k, 0.06, 0.4)) * (1 - easeIn(ramp(k, 0.66, 0.8)))
    const fade = ramp(k, 0, 0.1) * fadeOut(k, 0.8)
    c.paint.glow('air', p, CELL * (0.5 + 0.5 * open), c1, 0.7 * fade)
    const change = easeInOut(ramp(k, 0.3, 0.6))
    for (let strand = 0; strand < 2; strand++) {
      const pts = Array.from({ length: 73 }, (_, i) => {
        const a = (i / 72) * Math.PI * 2
        const r = (0.34 + (0.2 + 0.1 * change) * Math.cos(a * (2 + (loops - 2) * change) + strand * 2.1 + t * 2)) * CELL * s * (0.35 + 0.95 * open)
        const b = a + t * 0.9 * (strand % 2 ? -1 : 1)
        return { x: p.x + Math.cos(b) * r, y: p.y + Math.sin(b) * r * 0.86 }
      })
      const col = strand ? c2 : c1
      path(c.ground, pts, 4.5 * s, dark, 0.55 * fade)
      path(c.ground, pts, 2.6 * s, col, fade)
      path(c.glow, pts, 1.2 * s, white, 0.7 * fade)
    }
    for (const side of [-1, 1]) {
      const hand = { x: from.x + side * TOK * 0.9, y: from.y - TOK * 0.3 }
      const pull = { x: p.x + side * CELL * 0.62 * open, y: p.y }
      path(c.glow, [hand, { x: (hand.x + pull.x) / 2 + side * 6, y: (hand.y + pull.y) / 2 }, pull], 1.8 * s, c2, 0.6 * open)
      sparkle(c.glow, pull, CELL * 0.14 * open, white, 0.9, t * 3)
    }
    if (k > 0.8 && first('snap')) {
      boom(c, 0.1, 0.08, c1)
      fl.burst('magic', p, 14, CELL * 1.6)
    }
    const f = ramp(k, 0.8, 1)
    if (f > 0) c.paint.bit('air', 'ring', p, CELL * (0.3 + 1.8 * easeOut(f)), CELL * (0.3 + 1.8 * easeOut(f)), 0, c2, 0.9 * (1 - f))
  }

  return { turning, aegis, sense, menace, unbowed, reckless, hands, meta }
}
