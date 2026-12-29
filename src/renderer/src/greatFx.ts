import type { ResolvedEffect } from '../../shared/effects'
import { arcStroke, bell, easeIn, easeInOut, easeOut, fadeOut, lerp, mix, path, rainbow, ramp, rnd, rune, sparkle, taper, TOK, type Floaters, type Material, type P } from './arcaneKit'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * Set pieces of the greatest spells (6th level and up), drawn like the others of the `arcane` recipe in arcaneFx.ts:
 * a fan of seven coloured rays, a word that is spoken and stamps itself on a creature, a cage that slams down round
 * it, a clock that stops, ground that lets go of everything on it, and a body crumbling to ash; and two cantrips that
 * nothing else fitted, a tolling bell and a whip of thorns.
 */

/** What arcaneFx has worked out already for this cast. */
export interface GreatKit {
  fx: ResolvedEffect
  from: P
  to: P
  targets: P[]
  /** Which way it goes, in radians. */
  ang: number
  c1: number
  c2: number
  mat: Material
  /** Its radius in pixels. */
  R: number
  s: number
  fl: Floaters
  first: (key: string) => boolean
  boom: (c: HitCtx, shake: number, flash: number, color?: number) => void
  seed: (c: HitCtx, k: number, until: number) => void
}

/** The great sign: one stave with arms, no letter of ours. */
const SIGN: [number, number][][] = [[[0, -0.6], [0, 0.6]], [[-0.36, -0.5], [-0.36, -0.2], [0, 0.08], [0.36, -0.2], [0.36, -0.5]], [[-0.24, 0.32], [0.24, 0.32]], [[-0.13, -0.42], [0.13, -0.42]]]

export type Form = (c: HitCtx, k: number) => void

export function greatForms(kit: GreatKit): Record<'prism' | 'word' | 'cage' | 'clock' | 'gravity' | 'dust' | 'toll' | 'whip', Form> {
  const { fx, from, to, targets, ang, c1, c2, mat, R, s, fl, first, boom, seed } = kit
  const seconds = (c: HitCtx): number => c.el / 1000 / Math.max(0.4, c.factor)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)

  // Seven rays, red to violet, fan out one after another and cross the whole cone; whoever stands in it is ringed with
  // the colour that struck. twin: a wall across the way, seven sheets of light one behind the other.
  const prism: Form = (c, k) => {
    if (fx.twin) {
      const half = Math.max(CELL, fx.length * CELL) / 2
      const way = Math.atan2(ux, -uy)
      for (let i = 0; i < 7; i++) {
        const col = rainbow(i / 7.6)
        const up = ramp(k, 0.06 + i * 0.06, 0.4 + i * 0.06)
        const off = (i - 3) * CELL * 0.17
        const at = { x: to.x + ux * off, y: to.y + uy * off }
        c.paint.body('air', 'bank', 'holy', at, half, CELL * 0.3, way, { k: k < 0.86 ? 0.3 * up : 0.7 + 0.3 * ramp(k, 0.86, 1), t: seconds(c), c1: col, c2: col, alpha: 0.6, seed: i * 1.7 })
        if (up > 0 && up < 1) c.paint.glow('air', { x: at.x + Math.cos(way) * half * (up * 2 - 1), y: at.y + Math.sin(way) * half * (up * 2 - 1) }, CELL * 0.5, col, 0.8)
      }
      if (k > 0.12 && first('prism')) boom(c, 0.25, 0.14, 0xffffff)
      return
    }
    const L = Math.max(CELL, fx.length * CELL)
    const spread = Math.atan(0.5)
    c.paint.glow('air', from, CELL * 1.3, 0xffffff, 0.8 * bell(k, 0, 0.5))
    for (let i = 0; i < 7; i++) {
      const rk = ramp(k, 0.05 + i * 0.045, 0.66 + i * 0.045)
      if (rk <= 0 || rk >= 1) continue
      const turn = ((i + 0.5) / 3.5 - 1) * spread
      const a = ang + turn
      const len = L / Math.cos(turn) / 2
      const col = rainbow(i / 7.6)
      const mid = { x: from.x + Math.cos(a) * len, y: from.y + Math.sin(a) * len }
      c.paint.body('air', 'beam', 'holy', mid, len, L * 0.075, a, { k: rk, t: seconds(c), c1: col, c2: col, alpha: 0.8, seed: i * 1.7 })
      const tip = Math.min(1, rk / 0.14)
      const end = { x: from.x + Math.cos(a) * len * 2 * tip, y: from.y + Math.sin(a) * len * 2 * tip }
      sparkle(c.glow, end, CELL * 0.24 * s, 0xffffff, 0.9 * (1 - rk), c.el / 200 + i)
      if (Math.random() < 0.5) {
        const f = rnd(0.2, 1) * tip
        fl.add('spark', lerp(from, end, f), { color: col, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 420, size: rnd(3, 5) * s })
      }
    }
    if (k > 0.12 && first('prism')) boom(c, 0.4, 0.2, 0xffffff)
    for (const [i, p] of targets.entries()) c.glow.circle(p.x, p.y, TOK * 1.12).stroke({ color: rainbow((i * 3 + 1) / 7.6), width: 4, alpha: 0.85 * bell(k, 0.18, 0.95) })
  }

  // The signs of a word stream out of the caster's mouth, meet over the creature as one great sign, and it comes down
  // like a seal: a flash, two rings, and the sign stays burned on the creature for a moment.
  const word: Form = (c, k) => {
    const g = c.glow
    const v = Math.floor(Math.abs(to.x + to.y)) % 5
    for (const [ti, p] of targets.entries()) {
      const over = { x: p.x, y: p.y - CELL * 0.2 }
      for (let i = 0; i < 5; i++) {
        const t0 = 0.02 + i * 0.045
        const fk = ramp(k, t0, t0 + 0.24)
        if (fk <= 0 || fk >= 1) continue
        const e = easeInOut(fk)
        const q = lerp(from, over, e)
        const lift = Math.sin(fk * Math.PI) * CELL * (0.35 + 0.1 * i)
        const at = { x: q.x, y: q.y - lift }
        rune(g, at, CELL * (0.26 + 0.2 * e) * s, i + v, Math.sin(c.el / 180 + i) * 0.25, c2, bell(fk, 0, 1))
        c.paint.glow('air', at, CELL * 0.35, c1, 0.7 * bell(fk, 0, 1))
      }
      const mk = ramp(k, 0.3, 0.5)
      const fade = fadeOut(k, 0.72)
      if (mk > 0) {
        const size = CELL * (2.6 - 1.45 * easeIn(mk)) * s
        const a = Math.min(1, mk * 2) * fade
        c.paint.glow('air', p, size * 1.05, c1, 0.5 * a)
        // Three strokes: a soft wide one, the colour, and a white-hot core.
        for (const [w, col, al] of [[0.24, c1, 0.3], [0.13, c1, 0.95], [0.05, mix(c2, 0xffffff, 0.5), 0.95]] as const) for (const line of SIGN) path(g, line.map(([x, y]) => ({ x: p.x + x * size, y: p.y + y * size })), size * w, col, al * a)
      }
      if (k > 0.5) c.paint.body('air', 'wave', 'force', p, CELL * 1.7, CELL * 1.7, 0, { k: ramp(k, 0.5, 0.9), t: seconds(c), c1, c2, seed: ti * 3 })
      for (const [i, at] of [0.5, 0.57].entries()) {
        const rk = ramp(k, at, at + 0.3)
        if (rk > 0 && rk < 1) c.paint.bit('air', 'ring', p, CELL * (1 + 5 * easeOut(rk)), CELL * (1 + 5 * easeOut(rk)), 0, i ? c2 : c1, 0.75 * (1 - rk))
      }
      c.paint.glow('floor', p, CELL * 2, c1, 0.6 * bell(k, 0.48, 1))
      if (k > 0.5 && first(`stamp${ti}`)) fl.burst('magic', p, 22, CELL * 2)
    }
    if (k > 0.5 && first('word')) boom(c, 0.6, 0.24)
  }

  // Bars of force drop into place round a square one after another and a lattice closes over it. Resisted: the bars
  // burst outward. twin: a labyrinth instead, its walls sliding round the creature until it is gone in them.
  const half = Math.max(TOK * 1.3, R)
  const perSide = Math.max(3, Math.round((half * 2) / (CELL * 0.42)))
  const cage: Form = (c, k) => {
    seed(c, k, 0.1)
    const g = c.glow
    if (fx.twin) {
      const fade = fadeOut(k, 0.86)
      const e = easeOut(ramp(k, 0.08, 0.34))
      if (e <= 0) return
      const shut = 1 - 0.75 * easeIn(ramp(k, 0.74, 0.97))
      c.floor.rect(to.x - half * e * shut, to.y - half * e * shut, half * 2 * e * shut, half * 2 * e * shut).fill({ color: mix(c1, 0x000000, 0.85), alpha: 0.75 * fade })
      for (let i = 0; i < 4; i++) {
        const h = half * (1 - i * 0.23) * e * shut
        const steps = c.el / 520 + i * 0.4
        const turn = (Math.floor(steps) + easeInOut(Math.min(1, (steps % 1) * 2))) * (Math.PI / 2) * (i % 2 ? -1 : 1)
        const cos = Math.cos(turn)
        const sin = Math.sin(turn)
        const T = (x: number, y: number): P => ({ x: to.x + x * cos - y * sin, y: to.y + x * sin + y * cos })
        // A square with a doorway in one side.
        const wall = [T(-h * 0.3, -h), T(-h, -h), T(-h, h), T(h, h), T(h, -h), T(h * 0.15, -h)]
        path(c.ground, wall, 9 * s, mix(c1, 0x000000, 0.45), 0.95 * fade)
        path(g, wall, 7 * s, c1, 0.4 * fade)
        path(g, wall, 2.2 * s, c2, 0.95 * fade)
      }
      if (k > 0.34 && first('cage')) boom(c, 0.3, 0.12)
      if (k > 0.94 && first('gone')) {
        boom(c, 0.2, 0.14, c2)
        fl.burst('magic', to, 24, CELL * 2)
      }
      return
    }
    const broke = fx.miss && k > 0.52
    const fade = broke ? fadeOut(k, 0.52) ** 3 : fadeOut(k, 0.86)
    if (fade <= 0) return
    const shutK = ramp(k, 0.12, 0.34)
    c.paint.body('floor', 'slab', 'force', to, half, half, 0, { k: 0, t: seconds(c), c1, c2, alpha: 0.5 * shutK * fade, x: 0 })
    const tops: P[] = []
    for (let i = 0; i < perSide * 4; i++) {
      const side = Math.floor(i / perSide)
      const f = ((i % perSide) / perSide) * 2 - 1
      const [x, y] = side === 0 ? [f, -1] : side === 1 ? [1, f] : side === 2 ? [-f, 1] : [-1, -f]
      const t0 = 0.1 + 0.18 * (i / (perSide * 4))
      const dk = easeIn(ramp(k, t0, t0 + 0.07))
      const foot = { x: to.x + x * half, y: to.y + y * half }
      // Seen from above, a bar leans out from the middle as it stands up; before it lands it hangs far out.
      const lean = 0.2 + (1 - dk) * 1.3 + (broke ? (1 - fade) * 2 : 0)
      const top = { x: foot.x + x * CELL * lean, y: foot.y + y * CELL * lean }
      tops.push(top)
      if (dk <= 0) continue
      const low = dk < 1 ? lerp(top, foot, 0.4) : foot
      path(g, [low, top], 7 * s, c1, 0.35 * fade)
      path(g, [low, top], 2.6 * s, c2, 0.95 * fade)
      if (dk >= 1) c.paint.disc('air', foot, 4 * s, c2, 0.9 * fade)
      if (dk >= 1 && first(`bar${i}`)) fl.spray('spark', foot, 2, CELL, { color: c2, life: 300 })
    }
    if (k > 0.34 && !broke) {
      const lk = easeOut(ramp(k, 0.32, 0.46))
      path(g, [...tops, tops[0]], 5 * s, c1, 0.5 * fade)
      path(g, [...tops, tops[0]], 1.8 * s, c2, 0.95 * fade)
      // The lattice over the top grows in from the edges.
      for (let i = 1; i < perSide; i++) {
        const [a, b] = [tops[i], tops[perSide * 3 - i]]
        const [d, e] = [tops[perSide + i], tops[perSide * 4 - i]]
        for (const [p, q] of [[a, b], [d, e]]) {
          path(g, [p, lerp(p, q, lk * 0.5)], 1.6 * s, c1, 0.6 * fade)
          path(g, [q, lerp(q, p, lk * 0.5)], 1.6 * s, c1, 0.6 * fade)
        }
      }
    }
    if (k > 0.34 && first('cage')) boom(c, 0.45, 0.14)
    if (broke && first('burst')) {
      boom(c, 0.35, 0.14, c2)
      fl.spray('chip', to, 30, half * 3, { color: c2 })
    }
  }

  // A great clock face is drawn round it, its hands race, and stop dead: a pulse goes out and everything in the air
  // hangs still. twin: the hands run backward and there is no stop (a moment taken back).
  const dial = Math.min(CELL * 3, Math.max(CELL * 0.9, R))
  const still: { at: P; size: number; turn: number }[] = Array.from({ length: 26 }, (_, i) => {
    const a = i * 2.4
    const d = dial * (0.25 + 0.95 * ((i * 0.618) % 1))
    return { at: { x: to.x + Math.cos(a) * d, y: to.y + Math.sin(a) * d }, size: 5 + 7 * ((i * 0.37) % 1), turn: a }
  })
  const clock: Form = (c, k) => {
    const g = c.glow
    const e = easeOut(ramp(k, 0.02, 0.26))
    const fade = fadeOut(k, 0.84)
    c.paint.glow('floor', to, dial * 1.5, c1, 0.4 * e * fade)
    c.floor.circle(to.x, to.y, dial * e).fill({ color: mix(c1, 0x05030a, 0.85), alpha: 0.4 * fade })
    arcStroke(g, to, dial, -Math.PI / 2, -Math.PI / 2 + e * Math.PI * 2, 4 * s, c1, 0.9 * fade)
    arcStroke(g, to, dial * 1.07, -Math.PI / 2, -Math.PI / 2 - e * Math.PI * 2, 1.4 * s, c2, 0.7 * fade)
    for (let i = 0; i < 60; i++) {
      if (i / 60 > e) break
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2
      const big = i % 5 === 0
      const r0 = dial * (big ? 0.84 : 0.93)
      g.moveTo(to.x + Math.cos(a) * r0, to.y + Math.sin(a) * r0).lineTo(to.x + Math.cos(a) * dial * 0.97, to.y + Math.sin(a) * dial * 0.97).stroke({ color: big ? c2 : c1, width: big ? 3.4 * s : 1.3, alpha: (big ? 0.95 : 0.55) * fade })
    }
    // The hands: faster and faster until the stop.
    const stop = fx.twin ? 1 : 0.45
    const run = Math.min(k, stop) / stop
    const spin = (fx.twin ? -5 * easeInOut(run) : 4.2 * run * run) * Math.PI * 2
    const hand = (a: number, len: number, w: number, blur: number): void => {
      if (blur > 0.02) g.poly([to.x, to.y, ...Array.from({ length: 6 }, (_, i) => { const b = a - (i / 5) * blur * (fx.twin ? -1 : 1); return [to.x + Math.cos(b) * len, to.y + Math.sin(b) * len] }).flat()]).fill({ color: c1, alpha: 0.22 * fade })
      const tip = { x: to.x + Math.cos(a) * len, y: to.y + Math.sin(a) * len }
      g.poly([to.x - Math.sin(a) * w, to.y + Math.cos(a) * w, tip.x, tip.y, to.x + Math.sin(a) * w, to.y - Math.cos(a) * w, to.x - Math.cos(a) * len * 0.16, to.y - Math.sin(a) * len * 0.16]).fill({ color: c2, alpha: 0.95 * fade })
    }
    const moving = k < stop ? bell(run, 0, 1.35) : 0
    if (e > 0.3) {
      hand(spin / 12 - Math.PI / 2 - 0.9, dial * 0.52, 5 * s, moving * 0.25)
      hand(spin - Math.PI / 2, dial * 0.82, 3.6 * s, moving * 1.3)
      c.paint.disc('air', to, 6 * s, c2, fade)
    }
    if (fx.twin) {
      if (k > 0.45 && first('clock')) boom(c, 0.1, 0.1)
      if (Math.random() < 0.5) {
        const a = rnd(0, Math.PI * 2)
        const p = { x: to.x + Math.cos(a) * dial * 1.2, y: to.y + Math.sin(a) * dial * 1.2 }
        fl.add('mote', p, { vx: (to.x - p.x) * 1.8, vy: (to.y - p.y) * 1.8, life: 480, color: c2, size: rnd(2, 4) * s })
      }
      return
    }
    if (k > stop) {
      const rk = ramp(k, stop, stop + 0.4)
      if (rk < 1) {
        const r = dial * (0.4 + 3 * easeOut(rk))
        c.paint.bit('air', 'ring', to, r * 2, r * 2, 0, c2, 0.8 * (1 - rk))
      }
      // Dust and sparks, caught where they were.
      for (const p of still) sparkle(g, p.at, p.size * s, c2, 0.75 * fade * Math.min(1, (k - stop) * 14), p.turn)
    }
    if (k > stop && first('clock')) boom(c, 0.35, 0.22)
  }

  // Everything loose lets go of the ground: grit and pebbles rise and spread, rings of force lift through the area, and
  // the creatures in it float up off their shadows.
  const gravity: Form = (c, k) => {
    seed(c, k, 0.1)
    const e = easeOut(ramp(k, 0.08, 0.3))
    const fade = fadeOut(k, 0.84)
    if (e <= 0) return
    c.paint.body('floor', 'pool', 'force', to, R, R, 0, { k: Math.min(0.6, k), t: seconds(c), c1, c2, alpha: 0.75 * fade })
    arcStroke(c.floorGlow, to, R * e, 0, Math.PI * 2, 2.4 * s, c2, 0.7 * fade)
    for (let i = 0; i < 4; i++) {
      // A ring rising toward the eye: it grows and thins.
      const rk = (c.el / 1100 + i / 4) % 1
      c.glow.circle(to.x, to.y, R * e * (0.94 + 0.2 * rk)).stroke({ color: c1, width: 5 * (1 - rk) + 1, alpha: 0.5 * bell(rk, 0, 1) * fade })
    }
    if (k > 0.1 && k < 0.8) {
      const n = Math.min(5, 1 + Math.round(R / CELL / 2))
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2)
        const d = Math.sqrt(Math.random()) * R
        const out = CELL * rnd(0.15, 0.5)
        fl.add(Math.random() < 0.6 ? 'chip' : 'puff', { x: to.x + Math.cos(a) * d, y: to.y + Math.sin(a) * d }, { vx: Math.cos(a) * out, vy: Math.sin(a) * out - 14, life: rnd(700, 1200), size: rnd(3, 7) * s, spin: rnd(-4, 4), color: Math.random() < 0.5 ? 0x8a7f6c : 0x6e665a, low: true, lift: -26 })
      }
    }
    for (const p of targets) {
      const up = easeOut(ramp(k, 0.15, 0.4)) * fade
      c.floor.ellipse(p.x + 10 * up, p.y + 22 * up, TOK * (1 - 0.3 * up), TOK * 0.7 * (1 - 0.3 * up)).fill({ color: 0x000000, alpha: 0.5 * up })
      c.glow.circle(p.x, p.y, TOK * (1.1 + 0.06 * Math.sin(c.el / 160))).stroke({ color: c1, width: 2.5, alpha: 0.7 * up })
    }
    if (k > 0.15 && first('gravity')) boom(c, 0.5, 0.12)
  }

  // A creature comes apart: ash and glowing flakes peel off it from the side the spell struck and blow away, and a grey
  // heap is left where it stood.
  const grains = targets.map(() => Array.from({ length: 130 }, () => {
    const a = rnd(0, Math.PI * 2)
    const d = Math.sqrt(Math.random()) * TOK * 1.05
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, size: rnd(4, 9) * s, sway: rnd(0, 6), far: rnd(0.7, 1.7) }
  }))
  const dust: Form = (c, k) => {
    for (const [ti, p] of targets.entries()) {
      const fade = fadeOut(k, 0.8)
      c.paint.bit('floor', 'puff', p, CELL * 1.2, CELL, 0.4, 0x4a4640, 0.95 * ramp(k, 0.3, 0.7) * fade, false)
      c.paint.glow('air', p, TOK * 2, c1, 0.7 * bell(k, 0, 0.55))
      for (const gr of grains[ti]) {
        // The front crosses the body along the spell's line.
        const front = ((gr.x * ux + gr.y * uy) / TOK + 1.05) / 2.1
        const t0 = 0.08 + 0.46 * front
        const lit = bell(k, t0 - 0.08, t0 + 0.08)
        const fk = ramp(k, t0, t0 + 0.42)
        if (fk >= 1) continue
        const e = easeIn(fk)
        const at = { x: p.x + gr.x + ux * CELL * 1.6 * gr.far * e + Math.sin(k * 14 + gr.sway) * 5 * fk, y: p.y + gr.y + uy * CELL * 1.6 * gr.far * e - CELL * 0.5 * e }
        const a = Math.min(1, ramp(k, t0 - 0.12, t0) * 1.2) * (1 - fk)
        c.ground.circle(at.x, at.y, gr.size * 0.5).fill({ color: mix(0x77706a, 0x1c1a18, (gr.sway % 1)), alpha: 0.95 * a })
        if (lit > 0) c.paint.bit('air', 'spark', at, gr.size * 3.4, gr.size * 3.4, 0, mat === 'plain' ? c2 : c1, lit)
      }
    }
    if (k > 0.2 && first('dust')) boom(c, 0.3, 0.12)
  }

  // A ghostly bell hangs over the creature, swings, and tolls: at each stroke a ring of cold light rolls out and the
  // creature is shaken to the bone.
  const strokes = [0.34, 0.62]
  const toll: Form = (c, k) => {
    const show = ramp(k, 0, 0.16) * fadeOut(k, 0.8)
    const swing = 0.42 * Math.cos((k - strokes[0]) / (strokes[1] - strokes[0]) * Math.PI) * Math.min(1, k / 0.2) * fadeOut(k, 0.75)
    const h = CELL * 1.15 * s
    for (const [ti, p] of targets.entries()) {
      const top = { x: p.x, y: p.y - h * 0.72 }
      const at = (x: number, y: number): P => ({ x: top.x + (x * Math.cos(swing) - y * Math.sin(swing)) * h, y: top.y + (x * Math.sin(swing) + y * Math.cos(swing)) * h })
      const side: [number, number][] = [[0.09, 0], [0.22, 0.08], [0.28, 0.26], [0.31, 0.52], [0.38, 0.72], [0.5, 0.86]]
      const rim = [...side.map(([x, y]) => at(x, y)), ...[...side].reverse().map(([x, y]) => at(-x, y))]
      c.paint.glow('air', at(0, 0.5), h * 0.8, c1, 0.55 * show)
      c.ground.poly(rim.flatMap((q) => [q.x, q.y])).fill({ color: mix(c1, 0x10161a, 0.72), alpha: 0.62 * show })
      path(c.glow, [...rim, rim[0]], 3, c2, 0.9 * show)
      path(c.glow, [at(-0.4, 0.74), at(0.4, 0.74)], 2, c1, 0.9 * show)
      path(c.glow, [at(-0.27, 0.22), at(0.27, 0.22)], 1.5, c1, 0.7 * show)
      const loop = at(0, -0.07)
      c.glow.circle(loop.x, loop.y, h * 0.07).stroke({ color: c2, width: 2.5, alpha: 0.9 * show })
      // The clapper lags behind the bell and meets its side at each stroke.
      const clap = at(-swing * 0.75, 0.95)
      path(c.glow, [at(0, 0.6), clap], 2.5, c2, 0.8 * show)
      c.glow.circle(clap.x, clap.y, h * 0.075).fill({ color: c2, alpha: 0.95 * show })
      for (const [i, t0] of strokes.entries()) {
        const rk = ramp(k, t0, t0 + 0.34)
        if (rk <= 0 || rk >= 1) continue
        const d = CELL * (0.8 + 3.4 * easeOut(rk))
        c.paint.body('floor', 'wave', 'shadow', p, d / 2, d / 2, 0, { k: rk, t: seconds(c), c1, c2, seed: ti * 3 + i })
        c.paint.bit('air', 'ring', p, d, d, 0, c2, 0.8 * (1 - rk))
        if (first(`toll${ti}-${i}`)) fl.burst('earth', p, 8, CELL * 1.2)
      }
    }
    for (const [i, t0] of strokes.entries()) if (k > t0 && first(`boom${i}`)) boom(c, i ? 0.15 : 0.3, i ? 0 : 0.1)
  }

  // A long vine cracks out of the caster's hand in a curve, wraps the creature and snaps taut. Missed: it whips past.
  const miss = !!fx.miss
  const whip: Form = (c, k) => {
    const out = easeOut(ramp(k, 0.1, 0.4))
    const back = easeIn(ramp(k, 0.74, 1))
    const vine = mix(c1, 0x16260e, 0.45)
    const thorn = mix(c1, 0xe8dcae, 0.6)
    const reach = (out - back) * (miss ? 1.15 : 1)
    for (const [ti, p] of targets.entries()) {
      const len = Math.hypot(p.x - from.x, p.y - from.y) || 1
      const dir = Math.atan2(p.y - from.y, p.x - from.x)
      const taut = miss ? 0 : ramp(k, 0.4, 0.5)
      const pts: P[] = []
      for (let i = 0; i <= 30; i++) {
        const u = (i / 30) * reach
        // The curl runs down its length and is gone when it pulls tight.
        const bow = Math.sin(u * Math.PI) * CELL * 0.9 * (1 - out) + Math.sin(u * 9 - k * 22) * CELL * 0.13 * (1 - taut * 0.85) * Math.min(1, u * 3) + (miss ? u * u * CELL * 0.8 : 0)
        pts.push({ x: from.x + Math.cos(dir) * u * len - Math.sin(dir) * bow, y: from.y + Math.sin(dir) * u * len + Math.cos(dir) * bow })
      }
      const coil = (miss ? 0 : easeOut(ramp(k, 0.38, 0.52))) * (1 - ramp(k, 0.74, 0.82))
      const wrap: P[] = []
      for (let i = 0; i <= 36 * coil; i++) {
        const a = dir + Math.PI + (i / 36) * Math.PI * 3.4
        const rr = TOK * (1.08 - i * 0.006)
        wrap.push({ x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr * 0.94 })
      }
      for (const [line, w0, w1] of [[pts, 9 * s, wrap.length > 1 ? 6 * s : 2], [wrap, 7 * s, 3 * s]] as const) {
        taper(c.ground, line, w0 + 3, w1 + 3, 0x0c1408, 0.55)
        taper(c.ground, line, w0, w1, vine, 1)
        path(c.ground, line, 1.6, mix(c1, c2, 0.35), 0.7)
        for (let i = 2; i < line.length - 1; i += 2) {
          const a = Math.atan2(line[i + 1].y - line[i - 1].y, line[i + 1].x - line[i - 1].x) + (i % 4 ? 1.1 : -1.1)
          const q = line[i]
          const t = 10 * s
          c.ground.poly([q.x + Math.cos(a - 1) * 3, q.y + Math.sin(a - 1) * 3, q.x + Math.cos(a) * t, q.y + Math.sin(a) * t, q.x + Math.cos(a + 1) * 3, q.y + Math.sin(a + 1) * 3]).fill({ color: thorn, alpha: 1 })
        }
      }
      if (!miss) {
        const rk = ramp(k, 0.4, 0.62)
        if (rk > 0 && rk < 1) c.paint.bit('air', 'ring', p, CELL * (0.9 + 1.2 * easeOut(rk)), CELL * (0.9 + 1.2 * easeOut(rk)), 0, c2, 0.6 * (1 - rk))
      }
      if (k > 0.4 && first(`whip${ti}`)) fl.burst('plant', p, miss ? 4 : 16, CELL * 1.5, c1, c2)
    }
    if (k > 0.4 && first('whip')) boom(c, miss ? 0 : 0.22, 0)
  }

  return { prism, word, cage, clock, gravity, dust, toll, whip }
}
