import type { Graphics } from 'pixi.js'
import { bell, clamp, easeIn, easeInOut, easeOut, fadeOut, lerp, mix, path, ramp, rnd, TOK, type P } from './arcaneKit'
import type { CallingKit } from './callingFx'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * Bond Dice (form `tether`): the bond between a Summoner and the Eidolon shows itself. Healing the Eidolon, three
 * strands run out from both, meet and pull tight into one braided cord that lies in coils round each of them, and the
 * dice themselves slide along it into the Eidolon. Healing the Summoner (from and to the same), the cord has nowhere
 * to go: it winds up round the body, draws in and sinks into it. `radius`: how big the healed creature is, in squares;
 * any other targets (Bond of the Ward) get a thread of their own from the Eidolon.
 */
const TIGHT = 0.36
const seconds = (c: HitCtx): number => c.el / 1000 / Math.max(0.4, c.factor)

export function tetherForm(kit: CallingKit): (c: HitCtx, k: number) => void {
  const { fx, from, to, targets, c1, c2, s, fl, first, boom } = kit
  const white = mix(c2, 0xffffff, 0.6)
  const dark = mix(c1, 0x0a0418, 0.62)
  const tints = [c1, mix(c1, 0xffc860, 0.75), mix(c1, 0x5a2ac0, 0.45)]
  const own = TOK * 1.2
  const other = Math.max(own, fx.radius * CELL * 0.96)
  const alone = Math.hypot(to.x - from.x, to.y - from.y) < 4

  /** A strand of the cord: dark under it, its colour, and a thread of light. */
  const strand = (g: Graphics, glow: Graphics, pts: P[], i: number, w: number, alpha: number): void => {
    path(g, pts, w * 1.9, dark, 0.7 * alpha)
    path(g, pts, w, tints[i % 3], alpha)
    path(glow, pts, w * 0.3, c2, 0.5 * alpha)
  }
  /** A bond die: a d8 of light, seen a little from the side, turning. */
  const die = (c: HitCtx, p: P, z: number, turn: number, alpha: number): void => {
    if (alpha <= 0.01) return
    c.paint.glow('air', p, z * 2.4, c1, 0.75 * alpha)
    const eq = Array.from({ length: 4 }, (_, i) => {
      const a = turn + (i * Math.PI) / 2
      return { x: p.x + Math.cos(a) * z * 0.8, y: p.y + Math.sin(a) * z * 0.24, near: Math.sin(a) }
    })
    const top = { x: p.x, y: p.y - z }
    const low = { x: p.x, y: p.y + z }
    for (let i = 0; i < 4; i++) {
      const a = eq[i]
      const b = eq[(i + 1) % 4]
      if (a.near + b.near <= 0) continue
      const lit = clamp(0.5 + (a.x + b.x - 2 * p.x) / z / 3)
      c.ground.poly([top.x, top.y, a.x, a.y, b.x, b.y]).fill({ color: mix(c1, 0xffffff, 0.25 + 0.5 * lit), alpha })
      c.ground.poly([low.x, low.y, a.x, a.y, b.x, b.y]).fill({ color: mix(c1, 0x1a0a30, 0.45 - 0.35 * lit), alpha })
      path(c.ground, [top, a, low, b, top], 1.6 * s, white, alpha)
      path(c.ground, [a, b], 1.6 * s, white, alpha)
    }
  }
  /**
   * The braided cord laid along a line that goes round a creature (f from 0 to `end`): the part behind it is drawn
   * under it, the part in front over it.
   */
  const cord = (c: HitCtx, line: (f: number) => P & { near: boolean }, end: number, turns: number, w: number, alpha: number): void => {
    const n = Math.round(turns * 34)
    const m = Math.floor(clamp(end) * n)
    if (m < 2 || alpha <= 0.01) return
    const mid = Array.from({ length: m + 1 }, (_, i) => line(i / n))
    for (let j = 0; j < 3; j++) {
      let run: P[] = []
      let front = mid[0].near
      const flush = (): void => {
        if (run.length > 1) strand(front ? c.ground : c.floor, front ? c.glow : c.floorGlow, run, j, w, alpha)
      }
      for (let i = 0; i <= m; i++) {
        const a = mid[Math.max(0, i - 1)]
        const b = mid[Math.min(m, i + 1)]
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
        const o = Math.sin(i * 0.62 + (j * Math.PI * 2) / 3) * w * 1.15
        const p = { x: mid[i].x - ((b.y - a.y) / l) * o, y: mid[i].y + ((b.x - a.x) / l) * o }
        if (mid[i].near !== front) {
          run.push(p)
          flush()
          run = []
          front = mid[i].near
        }
        run.push(p)
      }
      flush()
    }
  }
  /** The end of the cord lying round a creature, a turn and a half of it. */
  const coils = (c: HitCtx, at: P, r: number, wound: number, tight: number, alpha: number, turn: number): void => {
    const t = seconds(c)
    cord(c, (f) => {
      const a = turn + f * Math.PI * 3.2 + t * 0.9
      const rr = r * (1.32 - 0.2 * tight)
      return { x: at.x + Math.cos(a) * rr, y: at.y + Math.sin(a) * rr * 0.6 + r * (0.5 - 0.55 * f), near: Math.sin(a) > 0 }
    }, wound, 1.6, 3.4 * s, alpha)
  }
  /** The life arriving: warmth in the body, two soft rings, motes rising. */
  const mended = (c: HitCtx, k: number, at: P, r: number, t0: number, key: string): void => {
    const f = ramp(k, t0, t0 + 0.24)
    if (f <= 0) return
    c.paint.glow('air', at, r * 1.5, mix(c1, 0xffd890, 0.4), 0.42 * bell(f, 0, 1))
    if (f < 1) {
      c.glow.circle(at.x, at.y, r * (0.7 + 0.9 * easeOut(f))).stroke({ color: c2, width: 4 * (1 - f) + 0.8, alpha: 0.85 * (1 - f) })
      c.floorGlow.circle(at.x, at.y, r * (0.8 + 1.4 * easeOut(f))).stroke({ color: c1, width: 3 * (1 - f) + 0.8, alpha: 0.8 * (1 - f) })
    }
    if (first(key)) fl.spray('mote', at, 12, r * 1.5, { color: Math.random() < 0.5 ? c2 : 0xffe8b0, lift: -90, life: rnd(600, 1000) })
  }

  // ------------------------------------------------------------------ to the Eidolon
  const dx = to.x - from.x
  const dy = to.y - from.y
  const len = Math.hypot(dx, dy) || 1
  const u = { x: dx / len, y: dy / len }
  const between = (c: HitCtx, k: number): void => {
    const t = seconds(c)
    const reach = easeInOut(ramp(k, 0.05, TIGHT))
    const tight = easeOut(ramp(k, TIGHT, TIGHT + 0.1))
    const beat = Math.max(bell(k, 0.46, 0.54), bell(k, 0.58, 0.66), bell(k, 0.7, 0.78))
    const gone = easeIn(ramp(k, 0.84, 1))
    const A = { x: from.x + u.x * own, y: from.y + u.y * own }
    const B = { x: to.x - u.x * other, y: to.y - u.y * other }
    const L = Math.max(1, Math.hypot(B.x - A.x, B.y - A.y))
    const twists = Math.max(1.5, L / CELL / 0.9)
    // Slack and swinging while it finds its other half, then tight, humming with every heartbeat.
    const wide = CELL * (0.3 * (1 - tight) + 0.085 + 0.05 * beat) * s
    const V = (f: number, j: number): P => {
      const a = f * twists * Math.PI * 2 + (j * Math.PI * 2) / 3 - t * 5
      const o = Math.sin(a) * wide * (0.35 + 0.65 * Math.sin(Math.PI * f) ** 0.5)
      const q = lerp(A, B, f)
      return { x: q.x - u.y * o, y: q.y + u.x * o + Math.sin(Math.PI * f) * CELL * 0.18 * (1 - tight) }
    }
    const al = fadeOut(k, 0.9)
    c.paint.glow('floor', from, own * 2, c1, 0.6 * ramp(k, 0, 0.1) * al)
    c.paint.glow('floor', to, other * 2, c1, 0.6 * ramp(k, 0.02, 0.14) * al)
    coils(c, from, own, ramp(k, 0, 0.2) * (1 - gone), tight, al, 0)
    coils(c, to, other, ramp(k, 0.02, 0.22) * (1 - gone), tight, al, 2)
    const n = Math.max(12, Math.round(L / 7))
    for (let j = 0; j < 3; j++) {
      // From both ends at once; at the last it lets go of the Summoner and is drawn into the Eidolon.
      const spans = reach < 1 ? [[0, reach / 2], [1 - reach / 2, 1]] : [[gone, 1]]
      for (const [a, b] of spans) {
        if (b - a < 0.02) continue
        const m = Math.max(3, Math.ceil(n * (b - a)))
        const pts = Array.from({ length: m + 1 }, (_, i) => V(a + ((b - a) * i) / m, j))
        strand(c.ground, c.glow, pts, j, (4 + 2 * beat) * s, 1)
        if (reach < 1) c.paint.glow('air', a === 0 ? pts[m] : pts[0], 13 * s, c2, 0.8)
      }
    }
    if (k >= TIGHT && first('tight')) {
      boom(c, 0.06, 0.07, c1)
      fl.burst('light', lerp(A, B, 0.5), 18, CELL * 1.6)
    }
    const knot = ramp(k, TIGHT, TIGHT + 0.14)
    if (knot > 0 && knot < 1) c.paint.bit('air', 'ring', lerp(A, B, 0.5), CELL * (0.3 + 1.5 * easeOut(knot)), CELL * (0.3 + 1.5 * easeOut(knot)), 0, c2, 1 - knot)
    // The dice go down it, one with each beat.
    for (let i = 0; i < 3; i++) {
      const t0 = TIGHT + 0.02 + i * 0.12
      const f = ramp(k, t0, t0 + 0.16)
      if (f > 0 && f < 1) {
        const p = lerp(from, to, easeInOut(f))
        die(c, { x: p.x, y: p.y - CELL * 0.1 }, CELL * 0.27 * s, t * 5 + i, Math.min(1, f * 8, (1 - f) * 8))
      }
      mended(c, k, to, other, t0 + 0.15, `in${i}`)
    }
    // Bond of the Ward: what is left over runs on to the others.
    for (const [i, p] of targets.slice(1).entries()) {
      const f = easeInOut(ramp(k, 0.6, 0.74))
      if (f <= 0 || Math.hypot(p.x - to.x, p.y - to.y) < 4) continue
      const pts = Array.from({ length: 19 }, (_, j) => {
        const q = lerp(to, p, (j / 18) * f)
        return { x: q.x, y: q.y - Math.sin((j / 18) * f * Math.PI) * CELL * 0.35 + Math.sin(j * 0.9 - t * 8) * 3 }
      })
      strand(c.ground, c.glow, pts, i, 3 * s, al)
      mended(c, k, p, own, 0.74, `other${i}`)
    }
  }

  // ------------------------------------------------------------------ round the Summoner alone
  const around = (c: HitCtx, k: number): void => {
    const t = seconds(c)
    const wind = easeInOut(ramp(k, 0.04, 0.42))
    const draw = easeInOut(ramp(k, 0.6, 0.86))
    const al = fadeOut(k, 0.86)
    const r = own * (1.62 - 0.72 * draw)
    c.paint.glow('floor', from, own * 2.4, c1, 0.6 * ramp(k, 0, 0.12) * al)
    c.floorGlow.circle(from.x, from.y, own * 1.75 * easeOut(ramp(k, 0, 0.14))).stroke({ color: c1, width: 2.5 * s, alpha: 0.7 * al * (1 - draw) })
    // It climbs the body in a widening turn, behind it and in front of it by turns.
    const beat = Math.max(bell(k, 0.46, 0.54), bell(k, 0.62, 0.7))
    const line = (f: number): P & { near: boolean } => {
      const a = Math.PI / 2 + f * Math.PI * 5 + t * 2.2
      const rr = r * (1 - 0.16 * f)
      return { x: from.x + Math.cos(a) * rr, y: from.y + own * (0.8 - 1.8 * f) * (1 - 0.45 * draw) + Math.sin(a) * rr * 0.42, near: Math.sin(a) > 0 }
    }
    cord(c, line, wind, 2.5, (3.8 + 1.4 * beat) * s, al)
    if (wind > 0 && wind < 1) c.paint.glow('air', line(wind), 16 * s, c2, 0.9)
    if (k >= TIGHT && first('tight')) {
      boom(c, 0.05, 0.06, c1)
      fl.burst('light', from, 16, CELL * 1.4)
    }
    // The dice ride round with it and go in one by one.
    for (let i = 0; i < 3; i++) {
      const f = easeIn(ramp(k, 0.44 + i * 0.1, 0.62 + i * 0.1))
      const a = (i * Math.PI * 2) / 3 - t * 2.8
      const d = own * 1.95 * (1 - f)
      die(c, { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d * 0.72 - CELL * 0.08 }, CELL * 0.24 * s, t * 5 + i, ramp(k, 0.1 + i * 0.05, 0.2 + i * 0.05) * clamp((1 - f) * 6))
      mended(c, k, from, own, 0.61 + i * 0.1, `in${i}`)
    }
  }

  return (c, k) => (alone ? around(c, k) : between(c, k))
}
