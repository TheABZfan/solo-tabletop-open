import type { Graphics } from 'pixi.js'
import type { ResolvedEffect } from '../../shared/effects'
import type { Painter } from './painter'
import { CELL } from './mapSize'
import { BLEED_LOOKS, bleedShades } from '../../shared/bleed'

/**
 * Weapon hits (recipe `hit`): what a mundane blow looks like on the target, by damage type.
 * - slashing: a big white arc swung across the target; a crit is bigger and throws what the creature bleeds (bleed.ts):
 *   blood, black oil, chips of stone, wisps, or nothing.
 * - piercing: a needle of light thrusts into the target and punches out a star; a crit goes right through and
 *   sprays the same out of the far side.
 * - bludgeoning: a heavy swoosh comes down, a jagged white impact star, a ring of dust and cracks in the ground;
 *   a crit is bigger, leaves the cracks and quakes the map.
 * Everything stays within about one tile of the target (a crit a little more). A miss swings, thrusts or thumps
 * past the target with no flash and no blood.
 */

type P = { x: number; y: number }

export interface HitCtx {
  /** Additive layer (light). */
  glow: Graphics
  /** Normal layer under the light (blades, stone, smoke, what is spilt), over the creatures. */
  ground: Graphics
  /** What lies on the floor, under the creatures' feet: circles, pools, cracks, shadows; and its light. */
  floor: Graphics
  floorGlow: Graphics
  /** The living materials and the little pictures (sparks, leaves, puffs). */
  paint: Painter
  /** ms since the hit started, and its length (both already scaled by the GM's pace). */
  el: number
  mainMs: number
  dt: number
  factor: number
  shake: (amount: number, ms: number) => void
  flash: (color: number, strength: number, ms: number) => void
}

const DUST = 0x8a7f6c

interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: number
  /** Landed: a splat that stays until the end. */
  splat: boolean
  stretch: number
}

/** Something light that drifts off: dust, embers, a ghost's wisps. */
interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  color: number
  age: number
  life: number
}

interface Chip {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  spin: number
  a: number
  color: number
}

const rnd = (a: number, b: number): number => a + Math.random() * (b - a)

/** An arc between two angles in either order, as a fresh stroke. */
function arcSeg(g: Graphics, cx: number, cy: number, r: number, a: number, b: number): Graphics {
  const lo = Math.min(a, b)
  const hi = Math.max(a, b)
  return g.moveTo(cx + Math.cos(lo) * r, cy + Math.sin(lo) * r).arc(cx, cy, r, lo, hi)
}

/** A flying drop that stretches as it flies and flattens into a splat where it stops. */
function stepDrops(drops: Drop[], g: Graphics, dt: number, alpha: number, shine: number): void {
  for (const d of drops) {
    if (!d.splat) {
      d.x += (d.vx * dt) / 1000
      d.y += (d.vy * dt) / 1000
      const drag = Math.pow(0.0025, dt / 1000)
      d.vx *= drag
      d.vy *= drag
      if (Math.hypot(d.vx, d.vy) < 25) d.splat = true
    }
    const sp = Math.hypot(d.vx, d.vy)
    if (!d.splat && sp > 1) {
      const ux = d.vx / sp
      const uy = d.vy / sp
      const len = Math.min(d.r * 5, d.r + sp * 0.02 * d.stretch)
      g.moveTo(d.x - ux * len, d.y - uy * len)
        .lineTo(d.x, d.y)
        .stroke({ color: d.color, width: d.r * 1.5, alpha, cap: 'round' })
    } else {
      g.circle(d.x, d.y, d.r * 1.25).fill({ color: d.color, alpha: alpha * 0.9 })
      g.circle(d.x - d.r * 0.3, d.y - d.r * 0.3, d.r * 0.4).fill({ color: shine, alpha: alpha * 0.35 })
    }
  }
}

/** A jagged starburst (the moment of a heavy hit). */
function star(g: Graphics, at: P, rOut: number, rIn: number, spikes: number, turn: number, color: number, alpha: number): void {
  const pts: number[] = []
  for (let i = 0; i < spikes * 2; i++) {
    const a = turn + (i / (spikes * 2)) * Math.PI * 2
    const r = i % 2 === 0 ? rOut * (0.75 + 0.25 * Math.abs(Math.sin(i * 12.9898 + turn * 3))) : rIn
    pts.push(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r)
  }
  g.poly(pts).fill({ color, alpha })
}

/** A four-pointed glint. */
function glint(g: Graphics, at: P, r: number, ang: number, alpha: number): void {
  const w = r * 0.16
  for (const a of [ang, ang + Math.PI / 2]) {
    const c = Math.cos(a)
    const s = Math.sin(a)
    g.poly([at.x + c * r, at.y + s * r, at.x - s * w, at.y + c * w, at.x - c * r, at.y - s * r, at.x + s * w, at.y - c * w]).fill({ color: 0xffffff, alpha })
  }
  g.circle(at.x, at.y, r * 0.22).fill({ color: 0xffffff, alpha })
}

/** Make the drawer for one hit. The returned function is called every frame. */
export function weaponHit(fx: ResolvedEffect, from: P, to: P): (c: HitCtx) => void {
  const kind = fx.damage ?? 'slashing'
  const crit = !!fx.crit && !fx.miss
  const s = fx.size * (crit ? 1.45 : 1)
  const same = Math.hypot(to.x - from.x, to.y - from.y) < 2
  const ang = same ? -Math.PI / 4 : Math.atan2(to.y - from.y, to.x - from.x)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const c1 = parseInt(fx.color.replace('#', ''), 16) || 0xf4f1e8
  const c2 = parseInt(fx.color2.replace('#', ''), 16) || 0xffffff
  const drops: Drop[] = []
  const chips: Chip[] = []
  const sparks: { x: number; y: number; vx: number; vy: number; life: number; age: number }[] = []
  const fired = new Set<string>()
  const once = (key: string): boolean => (fired.has(key) ? false : !!fired.add(key))
  // The swing goes left-to-right or right-to-left, at random.
  const side = Math.random() < 0.5 ? 1 : -1
  const cracks: P[][] = []
  const crackSeed = Math.random() * 10
  const bleeds = fx.bleeds ?? { kind: 'blood' as const }
  const { form, shine } = BLEED_LOOKS[bleeds.kind]
  const shades = bleedShades(bleeds).map((h) => parseInt(h.slice(1), 16))
  const shineColor = parseInt(shine.slice(1), 16)
  const motes: Mote[] = []

  /** What it bleeds, thrown from `at` along `dir` (radians) with a spread. */
  const spray = (at: P, dir: number, spread: number, n: number, speed: number): void => {
    if (form === 'nothing') return
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread
      const v = speed * rnd(0.35, 1.15)
      const p = { x: at.x + rnd(-4, 4), y: at.y + rnd(-4, 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: shades[i % 4] }
      if (form === 'wet') drops.push({ ...p, r: rnd(1.4, 3.6) * fx.size, splat: false, stretch: rnd(0.6, 1.4) })
      else if (form === 'bits') chips.push({ ...p, vx: p.vx * 0.6, vy: p.vy * 0.6, r: rnd(2.2, 5.4) * fx.size, spin: rnd(-12, 12), a: Math.random() * 6 })
      else motes.push({ ...p, r: (bleeds.kind === 'fire' ? rnd(1.8, 4) : rnd(3, 8)) * fx.size, age: 0, life: rnd(550, 1000) })
    }
  }
  /** A few big splats right on the target. */
  const pool = (at: P, dir: number, n: number, reach: number): void => {
    if (form !== 'wet') return
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * 1.6
      const d = rnd(0.1, 1) * reach
      drops.push({ x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d, vx: 0, vy: 0, r: rnd(3, 6) * fx.size, color: shades[(i + 1) % 4], splat: true, stretch: 1 })
    }
  }
  const drawMotes = (c: HitCtx): void => {
    for (const m of motes) {
      m.age += c.dt
      if (m.age > m.life) continue
      const f = c.dt / 1000
      m.x += m.vx * f
      m.y += (m.vy - CELL * 0.35) * f
      m.vx *= Math.pow(0.03, f)
      m.vy *= Math.pow(0.03, f)
      const t = m.age / m.life
      if (bleeds.kind === 'fire') c.glow.circle(m.x, m.y, m.r * (1 - t * 0.6)).fill({ color: m.color, alpha: 0.95 * (1 - t) })
      else c.ground.circle(m.x, m.y, m.r * (0.7 + t)).fill({ color: m.color, alpha: 0.5 * (1 - t) })
    }
  }

  const sparkOut = (at: P, dir: number, spread: number, n: number, speed: number): void => {
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread
      const sp = speed * rnd(0.4, 1.2)
      sparks.push({ x: at.x, y: at.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(180, 380), age: 0 })
    }
  }
  const drawSparks = (g: Graphics, dt: number): void => {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]
      p.age += dt
      if (p.age > p.life) {
        sparks.splice(i, 1)
        continue
      }
      p.x += (p.vx * dt) / 1000
      p.y += (p.vy * dt) / 1000
      p.vx *= 0.9
      p.vy *= 0.9
      const a = 1 - p.age / p.life
      g.moveTo(p.x, p.y).lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035).stroke({ color: Math.random() < 0.5 ? c2 : 0xfff4d0, width: 1.6, alpha: a })
    }
  }

  // --- Slashing -------------------------------------------------------------------------------------------
  const slashing = (c: HitCtx, k: number): void => {
    const g = c.glow
    const R = CELL * 0.7 * s
    // The arc's centre sits back towards the swinger, so its middle cuts right through the target.
    const cx = to.x - ux * R * 0.45
    const cy = to.y - uy * R * 0.45
    const sweep = crit ? 3.0 : 2.4
    const a0 = ang - (sweep / 2) * side
    const swingEnd = crit ? 0.36 : 0.4
    const t = Math.min(1, k / swingEnd)
    const eased = 1 - (1 - t) ** 3
    const head = a0 + sweep * eased * side
    const fade = k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) / 0.5)
    const grow = 1 + Math.max(0, k - swingEnd) * 0.12
    const tailLen = 1.6 + (crit ? 0.6 : 0)
    const tail = side > 0 ? Math.max(a0, head - tailLen) : Math.min(a0, head + tailLen)
    const steps = 28
    const outer: number[] = []
    const inner: number[] = []
    for (let i = 0; i <= steps; i++) {
      const f = i / steps
      const a1 = tail + (head - tail) * f
      const w = (0.06 + 0.94 * f ** 1.5) * CELL * 0.34 * s
      const rr = R * grow
      outer.push(cx + Math.cos(a1) * (rr + w * 0.35), cy + Math.sin(a1) * (rr + w * 0.35))
      inner.unshift(cy + Math.sin(a1) * (rr - w * 0.65))
      inner.unshift(cx + Math.cos(a1) * (rr - w * 0.65))
    }
    const miss = fx.miss ? 0.55 : 1
    if (Math.abs(head - tail) > 0.02) {
      // A wide soft glow, the white crescent and a hard bright edge.
      arcSeg(g, cx, cy, R * grow, tail, head).stroke({ color: c1, width: CELL * 0.5 * s, alpha: 0.12 * fade * miss })
      g.poly([...outer, ...inner]).fill({ color: c1, alpha: 0.75 * fade * miss })
      const e0 = tail + (head - tail) * 0.35
      arcSeg(g, cx, cy, R * grow + 1, e0, head).stroke({ color: 0xffffff, width: 2.5 * s, alpha: 0.95 * fade * miss, cap: 'round' })
      if (crit) {
        // A second, fainter after-image just behind the first.
        const R2 = R * grow * 0.78
        const lag = 0.45 * side
        arcSeg(g, cx, cy, R2, tail - lag, head - lag).stroke({ color: c2, width: 5 * s, alpha: 0.35 * fade, cap: 'round' })
      }
    }
    if (t < 1) {
      const tip = { x: cx + Math.cos(head) * R, y: cy + Math.sin(head) * R }
      c.paint.disc('air', tip, 10 * s, c1, 0.35 * miss)
      c.paint.disc('air', tip, 4.5 * s, 0xffffff, 0.9 * miss)
    }
    // The blade passes through the target about halfway through the swing.
    const hitK = swingEnd * 0.45
    if (k >= hitK && !fx.miss) {
      const tan = ang + (Math.PI / 2) * side
      if (once('slash-hit')) {
        sparkOut(to, tan, 1.1, crit ? 16 : 9, crit ? 420 : 300)
        c.shake(crit ? 0.32 : 0.12, (crit ? 380 : 200) * c.factor)
        if (crit) {
          c.flash(0xffffff, 0.12, 260 * c.factor)
          spray(to, tan, 1.0, 30, 520 * fx.size)
          spray(to, ang, 1.4, 12, 300 * fx.size)
          pool(to, tan, 5, CELL * 0.35)
        }
      }
      // A thin cut line across the target, glowing then fading.
      const kk = Math.min(1, (k - hitK) / (1 - hitK))
      const L = CELL * 0.42 * s
      const cut = ang + (Math.PI / 2) * side + 0.35 * side
      const a = (1 - kk) ** 1.5
      g.moveTo(to.x - Math.cos(cut) * L, to.y - Math.sin(cut) * L)
        .lineTo(to.x + Math.cos(cut) * L, to.y + Math.sin(cut) * L)
        .stroke({ color: 0xffffff, width: 3 * s * (1 - kk * 0.6), alpha: a, cap: 'round' })
      const ring = CELL * 0.25 * s * (0.5 + kk * 1.2)
      g.circle(to.x, to.y, ring).stroke({ color: c2, width: 3 * s * (1 - kk) + 0.5, alpha: 0.8 * (1 - kk) })
    }
  }

  // --- Piercing -------------------------------------------------------------------------------------------
  const piercing = (c: HitCtx, k: number): void => {
    const g = c.glow
    const thrustEnd = 0.28
    const back = CELL * (crit ? 1.25 : 0.95) * fx.size
    const reach = (fx.miss ? CELL * 0.2 : crit ? CELL * 0.95 : CELL * 0.32) * fx.size
    const t = Math.min(1, k / thrustEnd)
    const e = 1 - (1 - t) ** 4
    // The point drives forward to `reach` past the centre, then the whole thing draws back out and fades.
    const pull = k > 0.42 ? Math.min(1, (k - 0.42) / 0.4) : 0
    const tipD = -back + (back + reach) * e - pull * CELL * 0.35 * fx.size
    const tailD = -back - CELL * 0.35 * fx.size + (back * 0.65) * e + pull * CELL * 0.4 * fx.size
    const alpha = (1 - pull) * (fx.miss ? 0.6 : 1)
    if (alpha > 0.01) {
      const tip = { x: to.x + ux * tipD, y: to.y + uy * tipD }
      const tl = { x: to.x + ux * tailD, y: to.y + uy * tailD }
      const nx = -uy
      const ny = ux
      const w = 5.5 * s
      const shoulder = { x: tip.x - ux * CELL * 0.22 * s, y: tip.y - uy * CELL * 0.22 * s }
      // Soft glow, then a needle that is widest just behind its point.
      g.moveTo(tl.x, tl.y).lineTo(tip.x, tip.y).stroke({ color: c1, width: w * 3.2, alpha: 0.13 * alpha, cap: 'round' })
      g.poly([tl.x, tl.y, shoulder.x + nx * w, shoulder.y + ny * w, tip.x, tip.y, shoulder.x - nx * w, shoulder.y - ny * w]).fill({ color: c1, alpha: 0.85 * alpha })
      g.moveTo(tl.x + ux * CELL * 0.2, tl.y + uy * CELL * 0.2).lineTo(tip.x, tip.y).stroke({ color: 0xffffff, width: 1.6 * s, alpha })
      // Speed lines trailing the thrust.
      if (t < 1 || k < 0.4) {
        const sa = (1 - Math.max(0, (k - thrustEnd) / 0.15)) * alpha
        for (const off of [-1, 1]) {
          const o = off * w * 2.4
          const a0 = { x: tl.x + nx * o - ux * CELL * 0.1, y: tl.y + ny * o - uy * CELL * 0.1 }
          const a1 = { x: shoulder.x + nx * o * 0.6 - ux * CELL * 0.25, y: shoulder.y + ny * o * 0.6 - uy * CELL * 0.25 }
          g.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y).stroke({ color: c2, width: 1.2, alpha: 0.6 * sa })
        }
      }
    }
    if (k >= thrustEnd * 0.8 && !fx.miss) {
      const kk = Math.min(1, (k - thrustEnd * 0.8) / (1 - thrustEnd * 0.8))
      if (once('pierce-hit')) {
        sparkOut(to, ang, crit ? 0.9 : 0.7, crit ? 14 : 8, crit ? 460 : 320)
        c.shake(crit ? 0.26 : 0.08, (crit ? 320 : 160) * c.factor)
        if (crit) {
          c.flash(0xffffff, 0.1, 220 * c.factor)
          const exit = { x: to.x + ux * CELL * 0.3, y: to.y + uy * CELL * 0.3 }
          spray(exit, ang, 0.7, 34, 560 * fx.size)
          pool({ x: to.x + ux * CELL * 0.45, y: to.y + uy * CELL * 0.45 }, ang, 4, CELL * 0.3)
        }
      }
      // A sharp glint where it goes in, a tight ring, and (crit) a cone of light out of the far side.
      glint(g, to, CELL * 0.42 * s * (1 - kk * 0.7), ang + Math.PI / 4 + kk * 0.6, (1 - kk) ** 1.3)
      g.circle(to.x, to.y, CELL * 0.2 * s * (0.6 + kk * 1.4)).stroke({ color: c2, width: 2.5 * s * (1 - kk) + 0.5, alpha: 0.85 * (1 - kk) })
      if (crit && kk < 0.6) {
        const q = kk / 0.6
        const L = CELL * (0.5 + q * 0.5) * fx.size
        const spread = 0.42
        const ex = { x: to.x + ux * CELL * 0.25, y: to.y + uy * CELL * 0.25 }
        g.poly([ex.x, ex.y, ex.x + Math.cos(ang - spread) * L, ex.y + Math.sin(ang - spread) * L, ex.x + Math.cos(ang + spread) * L, ex.y + Math.sin(ang + spread) * L]).fill({ color: c1, alpha: 0.35 * (1 - q) })
      }
    }
  }

  // --- Bludgeoning ----------------------------------------------------------------------------------------
  const bludgeoning = (c: HitCtx, k: number): void => {
    const g = c.glow
    const gr = c.ground
    const hitK = 0.3
    const at = to
    // 1. The weapon comes down: a heavy swoosh from the swinger's side, rings closing in on the target and a
    // shadow that grows and darkens under it.
    if (k < hitK + 0.08) {
      const t = Math.min(1, k / hitK)
      const e = t * t
      const out = k > hitK ? Math.max(0, 1 - (k - hitK) / 0.08) : 1
      const m = fx.miss ? 0.6 : 1
      const sh = CELL * 0.42 * s * (0.4 + 0.6 * e)
      c.floor.ellipse(at.x, at.y, sh, sh * 0.85).fill({ color: 0x000000, alpha: 0.3 * e })
      for (let j = 0; j < 2; j++) {
        const q = Math.max(0, t - j * 0.25) / (1 - j * 0.25)
        if (q <= 0) continue
        const rr = CELL * s * (1.05 - 0.75 * q)
        g.circle(at.x, at.y, rr).stroke({ color: c1, width: (1.5 + 3 * q) * s, alpha: 0.5 * q * out * m })
      }
      const R = CELL * 0.85 * s
      const pc = { x: at.x - ux * R, y: at.y - uy * R }
      const headA = ang - 1.5 * side * (1 - Math.min(1, e))
      for (const [j, rr] of [R * 0.82, R, R * 1.16].entries()) {
        const startA = headA - (j === 1 ? 1.2 : 0.8) * side * Math.min(1, t * 1.6)
        arcSeg(g, pc.x, pc.y, rr, startA, headA).stroke({ color: j === 1 ? 0xffffff : c1, width: (j === 1 ? 9 : 3) * s, alpha: (j === 1 ? 0.85 : 0.5) * out * m, cap: 'round' })
      }
    }
    if (k < hitK) return
    const kk = Math.min(1, (k - hitK) / (1 - hitK))
    if (fx.miss) {
      // A thump on the floor beside the target: a puff of dust and a few chips, no flash.
      if (once('thud')) {
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * Math.PI * 2
          const sp = rnd(60, 150)
          chips.push({ x: at.x, y: at.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rnd(1.5, 3), spin: rnd(-8, 8), a: Math.random() * 6, color: DUST })
        }
        c.shake(0.05, 120 * c.factor)
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + crackSeed
        const d = CELL * 0.25 * (0.4 + kk)
        gr.circle(at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, CELL * 0.12 * (0.6 + kk)).fill({ color: DUST, alpha: 0.35 * (1 - kk) })
      }
      return
    }
    if (once('wham')) {
      c.shake(crit ? 0.62 : 0.16, (crit ? 560 : 220) * c.factor)
      if (crit) c.flash(0xffffff, 0.16, 300 * c.factor)
      sparkOut(at, ang, 2.4, crit ? 12 : 6, crit ? 380 : 260)
      const n = crit ? 22 : 12
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const sp = rnd(120, crit ? 380 : 260)
        chips.push({ x: at.x, y: at.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rnd(1.8, crit ? 4.2 : 3.2), spin: rnd(-10, 10), a: Math.random() * 6, color: i % 3 === 0 ? 0x5a5246 : DUST })
      }
      // Cracks in the ground, jagged lines running out from the blow.
      const nCr = crit ? 8 : 5
      const reach = CELL * (crit ? 1.25 : 0.62) * fx.size
      for (let i = 0; i < nCr; i++) {
        const a = crackSeed + (i / nCr) * Math.PI * 2 + rnd(-0.25, 0.25)
        const pts: P[] = [{ x: at.x + Math.cos(a) * CELL * 0.12, y: at.y + Math.sin(a) * CELL * 0.12 }]
        const segs = 4
        const len = reach * rnd(0.6, 1)
        for (let j = 1; j <= segs; j++) {
          const d = (len * j) / segs
          const wob = rnd(-0.35, 0.35)
          pts.push({ x: at.x + Math.cos(a + wob) * d, y: at.y + Math.sin(a + wob) * d })
        }
        cracks.push(pts)
      }
    }
    // Cracks open quickly, then fade (a crit's stay until the very end).
    const crackA = crit ? (kk < 0.8 ? 1 : 1 - (kk - 0.8) / 0.2) : kk < 0.45 ? 1 : Math.max(0, 1 - (kk - 0.45) / 0.45)
    const open = Math.min(1, kk / 0.12)
    for (const pts of cracks) {
      const upto = Math.max(1, Math.round((pts.length - 1) * open))
      c.floor.moveTo(pts[0].x, pts[0].y)
      for (let j = 1; j <= upto; j++) c.floor.lineTo(pts[j].x, pts[j].y)
      c.floor.stroke({ color: 0x1a1410, width: (crit ? 3 : 2.2) * fx.size, alpha: 0.75 * crackA, join: 'miter' })
      c.floor.moveTo(pts[0].x + 1, pts[0].y + 1)
      for (let j = 1; j <= upto; j++) c.floor.lineTo(pts[j].x + 1, pts[j].y + 1)
      c.floor.stroke({ color: 0xbfb39a, width: 1, alpha: 0.35 * crackA })
    }
    // A dent in the ground under the target.
    c.floor.circle(at.x, at.y, CELL * 0.3 * s).fill({ color: 0x000000, alpha: 0.22 * crackA })
    // Rings of dust rolling out along the ground (two on a crit).
    for (const [j, delay] of (crit ? [0, 0.12] : [0]).entries()) {
      const q = (kk - delay) / (0.75 - delay)
      if (q <= 0 || q >= 1) continue
      const e = 1 - (1 - q) ** 3
      const R = CELL * (crit ? 1.35 : 0.85) * fx.size * e * (j ? 0.8 : 1)
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + crackSeed + j
        const puff = CELL * 0.13 * s * (0.7 + 0.5 * Math.sin(i * 2.3 + crackSeed)) * (0.6 + q)
        gr.circle(at.x + Math.cos(a) * R, at.y + Math.sin(a) * R, puff).fill({ color: DUST, alpha: 0.32 * (1 - q) })
      }
      g.circle(at.x, at.y, R).stroke({ color: c1, width: 3 * s * (1 - q) + 0.5, alpha: 0.45 * (1 - q) })
    }
    // The impact star: a jagged white burst that flashes big and shrinks (twice on a crit).
    if (kk < 0.35) {
      const q = kk / 0.35
      const pop = q < 0.15 ? q / 0.15 : 1 - (q - 0.15) / 0.85
      const rOut = CELL * 0.5 * s * (0.8 + 0.3 * pop)
      c.paint.disc('air', at, rOut * 1.25, c1, 0.22 * pop)
      star(g, at, rOut, rOut * 0.42, 9, crackSeed, c1, 0.85 * pop)
      star(g, at, rOut * 0.6, rOut * 0.28, 9, crackSeed + 0.35, 0xffffff, pop)
    }
    if (crit && kk > 0.1 && kk < 0.4) {
      const q = (kk - 0.1) / 0.3
      const pop = 1 - q
      star(g, at, CELL * 0.6 * s * (0.8 + 0.4 * q), CELL * 0.18 * s, 7, crackSeed + 1.3, c2, 0.55 * pop)
    }
  }

  return (c: HitCtx): void => {
    const k = Math.min(1, c.el / c.mainMs)
    if (kind === 'piercing') piercing(c, k)
    else if (kind === 'bludgeoning') bludgeoning(c, k)
    else slashing(c, k)
    // Bits of floor thrown up by a heavy blow.
    for (const ch of chips) {
      ch.x += (ch.vx * c.dt) / 1000
      ch.y += (ch.vy * c.dt) / 1000
      const drag = Math.pow(0.02, c.dt / 1000)
      ch.vx *= drag
      ch.vy *= drag
      ch.a += (ch.spin * c.dt) / 1000
      const a = k < 0.75 ? 0.9 : 0.9 * (1 - (k - 0.75) / 0.25)
      const cs = Math.cos(ch.a) * ch.r
      const sn = Math.sin(ch.a) * ch.r
      c.ground.poly([ch.x + cs, ch.y + sn, ch.x - sn * 0.7, ch.y + cs * 0.7, ch.x - cs, ch.y - sn, ch.x + sn * 0.5, ch.y - cs * 0.5]).fill({ color: ch.color, alpha: a })
    }
    drawSparks(c.glow, c.dt)
    drawMotes(c)
    // What was spilt stays on the ground until the end, then fades away.
    if (drops.length) stepDrops(drops, c.ground, c.dt, k < 0.7 ? 0.95 : 0.95 * (1 - (k - 0.7) / 0.3), shineColor)
  }
}
