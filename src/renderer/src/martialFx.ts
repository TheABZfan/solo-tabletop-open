import type { Graphics } from 'pixi.js'
import type { ResolvedEffect } from '../../shared/effects'
import { mixColor } from './kineticFx'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'
import { bleedShades } from '../../shared/bleed'

/**
 * A fighter's moves (recipe `martial`), seen from above. Plain and physical: dust, motion lines, a white
 * impact and a touch of red for rage and fear. They stay on the fighter or within about a tile of the target.
 * The weapon blow itself is the `hit` recipe; these are the moves around it.
 */

type P = { x: number; y: number }

const rnd = (a: number, b: number): number => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 3
const easeIn = (t: number): number => clamp(t) ** 2
const bell = (k: number, a: number, b: number): number => (k <= a || k >= b ? 0 : Math.sin(((k - a) / (b - a)) * Math.PI))
const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

const DUST = 0x9a8c74
const DUST_DARK = 0x5e5444
const RAGE = 0xd8261c

interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  grow: number
  age: number
  life: number
  color: number
}

interface Line {
  x: number
  y: number
  ang: number
  len: number
  age: number
  life: number
  color: number
  width: number
}

/** A jagged starburst. */
function star(g: Graphics, at: P, rOut: number, rIn: number, spikes: number, turn: number, color: number, alpha: number): void {
  const pts: number[] = []
  for (let i = 0; i < spikes * 2; i++) {
    const a = turn + (i / (spikes * 2)) * Math.PI * 2
    const r = i % 2 === 0 ? rOut * (0.75 + 0.25 * Math.abs(Math.sin(i * 12.9898 + turn * 3))) : rIn
    pts.push(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r)
  }
  g.poly(pts).fill({ color, alpha })
}

function arcStroke(g: Graphics, c: P, r: number, a0: number, a1: number, color: number, width: number, alpha: number): void {
  const lo = Math.min(a0, a1)
  const hi = Math.max(a0, a1)
  if (hi - lo < 0.01) return
  g.moveTo(c.x + Math.cos(lo) * r, c.y + Math.sin(lo) * r)
    .arc(c.x, c.y, r, lo, hi)
    .stroke({ color, width, alpha, cap: 'round' })
}

/** A crescent band (filled) between two angles, thickest in the middle. */
function crescent(g: Graphics, c: P, r: number, a0: number, a1: number, thick: number, color: number, alpha: number): void {
  if (Math.abs(a1 - a0) < 0.03 || thick < 0.5) return
  const steps = 22
  const outer: number[] = []
  const inner: number[] = []
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    const a = a0 + (a1 - a0) * f
    const w = thick * Math.sin(f * Math.PI) ** 0.8
    outer.push(c.x + Math.cos(a) * (r + w / 2), c.y + Math.sin(a) * (r + w / 2))
    inner.unshift(c.x + Math.cos(a) * (r - w / 2), c.y + Math.sin(a) * (r - w / 2))
  }
  g.poly([...outer, ...inner]).fill({ color, alpha })
}

/** Make the drawer for one fighter move. Called every frame. */
export function martialFx(fx: ResolvedEffect, from: P, to: P, more: P[] = []): (c: HitCtx) => void {
  const form = fx.form ?? 'reactive'
  const crit = !!fx.crit && !fx.miss
  const miss = !!fx.miss
  const s = fx.size * (crit ? 1.35 : 1)
  const same = Math.hypot(to.x - from.x, to.y - from.y) < 2
  const ang = same ? -Math.PI / 2 : Math.atan2(to.y - from.y, to.x - from.x)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const nx = -uy
  const ny = ux
  const c1 = parseInt(fx.color.replace('#', ''), 16) || 0xf4f1e8
  const c2 = parseInt(fx.color2.replace('#', ''), 16) || 0xffffff
  const puffs: Puff[] = []
  const lines: Line[] = []
  const once = new Set<string>()
  const first = (key: string): boolean => (once.has(key) ? false : !!once.add(key))
  const side = Math.random() < 0.5 ? 1 : -1
  // Swipe: the other foes it sweeps through (in pixels, like from and to).
  const points = [to, ...more]

  const dust = (at: P, n: number, speed: number, dir?: number, spread = Math.PI * 2, size = 1): void => {
    for (let i = 0; i < n && puffs.length < 260; i++) {
      const a = (dir ?? 0) + (Math.random() - 0.5) * spread
      const sp = speed * rnd(0.3, 1.1)
      puffs.push({ x: at.x + rnd(-4, 4), y: at.y + rnd(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rnd(4, 9) * s * size, grow: rnd(1.6, 2.6), age: 0, life: rnd(500, 900), color: Math.random() < 0.6 ? DUST : DUST_DARK })
    }
  }
  const streak = (at: P, a: number, len: number, life: number, color = 0xffffff, width = 2): void => {
    lines.push({ x: at.x, y: at.y, ang: a, len, age: 0, life, color, width })
  }
  const step = (c: HitCtx): void => {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]
      p.age += c.dt
      if (p.age > p.life) {
        puffs.splice(i, 1)
        continue
      }
      const f = c.dt / 1000
      p.x += p.vx * f
      p.y += p.vy * f
      p.vx *= Math.pow(0.08, f)
      p.vy *= Math.pow(0.08, f)
      const t = p.age / p.life
      c.ground.circle(p.x, p.y, p.r * (1 + (p.grow - 1) * Math.sqrt(t))).fill({ color: p.color, alpha: 0.4 * (1 - t) })
    }
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i]
      l.age += c.dt
      if (l.age > l.life) {
        lines.splice(i, 1)
        continue
      }
      const t = l.age / l.life
      const a = 1 - t
      if (l.len < 0.5) continue
      const dx = Math.cos(l.ang) * l.len
      const dy = Math.sin(l.ang) * l.len
      const off = t * l.len * 0.6
      c.glow
        .moveTo(l.x + Math.cos(l.ang) * off, l.y + Math.sin(l.ang) * off)
        .lineTo(l.x + dx + Math.cos(l.ang) * off, l.y + dy + Math.sin(l.ang) * off)
        .stroke({ color: l.color, width: l.width, alpha: 0.8 * a, cap: 'round' })
    }
  }

  const impact = (c: HitCtx, at: P, big: number, key: string): void => {
    if (!first(key)) return
    dust(at, Math.round(14 * big), CELL * 1.6 * big)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rnd(-0.2, 0.2)
      streak({ x: at.x + Math.cos(a) * CELL * 0.25, y: at.y + Math.sin(a) * CELL * 0.25 }, a, CELL * 0.35 * big, 280)
    }
    c.shake((crit ? 0.45 : 0.2) * big, (crit ? 380 : 220) * c.factor)
    if (crit) c.flash(0xffffff, 0.18, 220 * c.factor)
  }

  const struck = fx.bleeds ?? { kind: 'blood' as const }
  const shades = bleedShades(struck).map((h) => parseInt(h.slice(1), 16))
  const bleed = (at: P, dir: number, n: number): void => {
    if (struck.kind === 'none') return
    for (let i = 0; i < n; i++) puffs.push({ x: at.x, y: at.y, vx: Math.cos(dir + rnd(-0.7, 0.7)) * CELL * rnd(0.8, 1.8), vy: Math.sin(dir + rnd(-0.7, 0.7)) * CELL * rnd(0.8, 1.8), r: rnd(2, 3.8), grow: 1.3, age: 0, life: rnd(450, 700), color: shades[i % 2] })
  }

  // --- Each move -------------------------------------------------------------------------------------------
  const reactive = (c: HitCtx, k: number): void => {
    // The fighter's eye catches the opening: a hard red-white glint, a snap ring, a dart of lines toward it.
    const g = c.glow
    const a = bell(k, 0, 0.7)
    const gl = { x: from.x + ux * CELL * 0.2, y: from.y + uy * CELL * 0.2 - CELL * 0.15 }
    c.paint.disc('air', from, CELL * 0.6, RAGE, 0.16 * a)
    star(g, gl, CELL * 0.35 * (0.6 + a * 0.6), CELL * 0.05, 4, Math.PI / 4 + k * 0.6, 0xffffff, 0.95 * a)
    star(g, gl, CELL * 0.22 * a, CELL * 0.04, 4, k * 0.6, c2, a)
    if (first('ring')) {
      for (let i = 0; i < 5; i++) streak({ x: from.x + ux * CELL * 0.4 + nx * (i - 2) * 6, y: from.y + uy * CELL * 0.4 + ny * (i - 2) * 6 }, ang, CELL * 0.45, 360, RAGE, 2)
    }
    const rk = easeOut(k / 0.6)
    if (k < 0.6) g.circle(from.x, from.y, CELL * (0.35 + 0.45 * rk)).stroke({ color: RAGE, width: 3 * (1 - rk) + 0.5, alpha: 0.9 * (1 - rk) })
  }

  const dash = (c: HitCtx, k: number): void => {
    // A charge: a wake of speed lines and kicked-up dust along the way, and a skid of dust at the end.
    const front = easeOut(k / 0.5)
    const tail = clamp((k - 0.15) / 0.6)
    const g = c.glow
    for (let i = 0; i < 7; i++) {
      const off = (i - 3) * 5
      const a0 = lerp(from, to, tail)
      const a1 = lerp(from, to, front)
      if (Math.hypot(a1.x - a0.x, a1.y - a0.y) < 1) continue
      g.moveTo(a0.x + nx * off, a0.y + ny * off).lineTo(a1.x + nx * off * 0.4, a1.y + ny * off * 0.4).stroke({ color: 0xffffff, width: 1.6, alpha: 0.45 * (1 - Math.abs(off) / 20) * (k < 0.7 ? 1 : (1 - k) / 0.3) })
    }
    if (front < 1 && Math.random() < 0.9) dust(lerp(from, to, front), 2, CELL * 0.8, ang + Math.PI, 1.6, 0.8)
    if (front >= 0.98 && first('skid')) {
      dust(to, 18, CELL * 2, ang, 1.8, 1.1)
      c.shake(0.15, 200 * c.factor)
    }
  }

  const trip = (c: HitCtx, k: number): void => {
    // A low sweep at the legs (an arc along the ground under the target), then a thud of dust as it goes down.
    const g = c.glow
    const R = CELL * 0.45 * s
    const sweep = 2.2
    const t = easeOut(k / 0.35)
    const base = ang + Math.PI / 2 * side
    const a0 = base - sweep / 2 * side
    const head = a0 + sweep * t * side
    const fade = k < 0.45 ? 1 : clamp((0.7 - k) / 0.25)
    const feet = { x: to.x, y: to.y + CELL * 0.18 }
    if (fade > 0) {
      crescent(g, feet, R, Math.min(a0, head), Math.max(a0, head), 8 * s, c1, 0.75 * fade)
      arcStroke(g, feet, R, Math.min(a0, head), Math.max(a0, head), c2, 2, 0.9 * fade)
    }
    if (k > 0.32 && Math.random() < 0.5 && k < 0.45) dust({ x: feet.x + Math.cos(head) * R, y: feet.y + Math.sin(head) * R }, 1, CELL * 0.6, head + Math.PI / 2 * side, 1)
    if (k > 0.45) {
      if (miss) {
        if (first('whiff')) dust(feet, 4, CELL * 0.5)
        return
      }
      impact(c, feet, crit ? 1.3 : 0.9, 'thud')
      // A flat shadow where it fell, and a ring of dust spreading out.
      const fk = easeOut((k - 0.45) / 0.3)
      c.floor.ellipse(to.x + ux * CELL * 0.15, to.y + CELL * 0.1, CELL * 0.45 * fk, CELL * 0.22 * fk).fill({ color: 0x000000, alpha: 0.2 * (1 - clamp((k - 0.8) / 0.2)) })
      if (k < 0.85) g.ellipse(feet.x, feet.y, CELL * 0.3 + CELL * 0.6 * fk, CELL * 0.2 + CELL * 0.35 * fk).stroke({ color: DUST, width: 3, alpha: 0.6 * (1 - fk) })
    }
  }

  const shove = (c: HitCtx, k: number): void => {
    // A heavy shove: force lines driving through, an impact on the near side, a skid of dust behind.
    const g = c.glow
    const near = { x: to.x - ux * CELL * 0.3, y: to.y - uy * CELL * 0.3 }
    const push = easeIn(k / 0.3)
    if (k < 0.3) {
      for (let i = 0; i < 5; i++) {
        const off = (i - 2) * 7
        const a = lerp(from, near, push * 0.6)
        if (push < 0.05) continue
        g.moveTo(a.x + nx * off, a.y + ny * off).lineTo(lerp(from, near, push).x + nx * off, lerp(from, near, push).y + ny * off).stroke({ color: 0xffffff, width: 2, alpha: 0.5 })
      }
    }
    if (k >= 0.3) {
      const hk = (k - 0.3) / 0.7
      if (miss) {
        if (first('stand')) {
          dust(near, 6, CELL * 0.6, ang + Math.PI, 1.6)
          c.shake(0.1, 150 * c.factor)
        }
        const a = bell(hk, 0, 0.4)
        star(g, near, CELL * 0.22 * a, CELL * 0.06, 5, 0.3, 0xcccccc, 0.8 * a)
        return
      }
      impact(c, near, crit ? 1.4 : 1, 'shove')
      const a = bell(hk, 0, 0.35)
      star(g, near, CELL * 0.42 * s * a, CELL * 0.1, 7, ang, 0xffffff, a)
      star(g, near, CELL * 0.28 * s * a, CELL * 0.08, 7, ang + 0.3, c2, a)
      if (hk < 0.6 && Math.random() < 0.7) {
        dust({ x: to.x - ux * CELL * 0.2 + rnd(-6, 6), y: to.y - uy * CELL * 0.2 + rnd(-6, 6) }, 1, CELL * 1.4, ang, 0.5, 0.9)
      }
      if (first('lines')) for (let i = 0; i < 6; i++) streak({ x: to.x + nx * (i - 2.5) * 7, y: to.y + ny * (i - 2.5) * 7 }, ang, CELL * 0.8, 420)
    }
  }

  const grapple = (c: HitCtx, k: number): void => {
    // Two arms close in from both sides; a hold snaps tight round it (a miss closes on air beside it).
    const g = c.glow
    const at = miss ? { x: to.x + nx * CELL * 0.45 * side, y: to.y + ny * CELL * 0.45 * side } : to
    const close = easeOut(k / 0.4)
    const R = CELL * (0.9 - 0.42 * close)
    const fade = k < 0.75 ? 1 : clamp((1 - k) / 0.25)
    for (const sgn of [1, -1]) {
      const mid = ang + Math.PI + sgn * (Math.PI / 2) * (1 - close * 0.35)
      crescent(g, at, R, mid - 0.9, mid + 0.9, 9 * s, c1, 0.7 * fade)
      arcStroke(g, at, R, mid - 0.9, mid + 0.9, c2, 1.6, 0.9 * fade)
    }
    if (k > 0.4) {
      if (first('snap')) {
        if (miss) dust(at, 5, CELL * 0.6)
        else impact(c, to, crit ? 1.1 : 0.7, 'grab')
      }
      if (!miss) {
        const sk = (k - 0.4) / 0.6
        for (let i = 0; i < 2; i++) {
          const rr = CELL * (0.55 - 0.08 * Math.sin(sk * Math.PI * 4 + i))
          g.circle(to.x, to.y, rr).stroke({ color: i ? c2 : DUST, width: 3 - i, alpha: 0.6 * fade })
        }
      }
    }
  }

  const demoralize = (c: HitCtx, k: number): void => {
    // A roar: jagged red rings burst out of the fighter toward the target; the target shudders.
    const g = c.glow
    for (let i = 0; i < 4; i++) {
      const rk = clamp((k - i * 0.1) / 0.55)
      if (rk <= 0 || rk >= 1) continue
      const reach = miss ? 0.7 : 1
      const r = CELL * 0.4 + (Math.max(CELL, Math.hypot(to.x - from.x, to.y - from.y)) * reach) * easeOut(rk)
      const pts: number[] = []
      const half = 0.75
      for (let j = 0; j <= 16; j++) {
        const a = ang - half + (2 * half * j) / 16
        const jag = j % 2 ? 0.92 : 1.05
        pts.push(from.x + Math.cos(a) * r * jag, from.y + Math.sin(a) * r * jag)
      }
      g.moveTo(pts[0], pts[1])
      for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j + 1])
      g.stroke({ color: i % 2 ? 0xff6a50 : RAGE, width: 4 * (1 - rk) + 1, alpha: 0.85 * (1 - rk) })
    }
    c.paint.disc('air', { x: from.x, y: from.y - CELL * 0.1 }, CELL * 0.3, RAGE, 0.25 * bell(k, 0, 0.5))
    if (!miss && k > 0.45) {
      const a = bell(k, 0.45, 1)
      const jit = Math.sin(c.el / 18) * 3 * a
      c.glow.circle(to.x + jit, to.y, CELL * 0.5).stroke({ color: RAGE, width: 2.5, alpha: 0.7 * a })
      for (let i = 0; i < 3; i++) {
        const an = -Math.PI / 2 + (i - 1) * 0.6
        const o = CELL * 0.55
        c.glow.moveTo(to.x + Math.cos(an) * o + jit, to.y + Math.sin(an) * o).lineTo(to.x + Math.cos(an) * o * 1.35 + jit, to.y + Math.sin(an) * o * 1.35).stroke({ color: 0xff6a50, width: 2.5, alpha: 0.8 * a, cap: 'round' })
      }
    }
  }

  const fury = (c: HitCtx, k: number): void => {
    // Rage boils up: red tongues rising off the fighter, a pulse, a low red flash (Orc Ferocity: refuses to fall).
    const g = c.glow
    const a = bell(k, 0, 1) ** 0.6
    c.paint.disc('air', from, CELL * 0.9, RAGE, 0.12 * a)
    for (let i = 0; i < 9; i++) {
      const an = (i / 9) * Math.PI * 2 + 0.3
      const ph = (c.el / 520 + i * 0.37) % 1
      const base = { x: from.x + Math.cos(an) * CELL * 0.42, y: from.y + Math.sin(an) * CELL * 0.32 }
      const h = CELL * (0.35 + 0.35 * Math.sin(i * 2.1)) * s
      const tip = { x: base.x + Math.sin(c.el / 90 + i) * 4, y: base.y - h * (0.4 + ph) }
      g.moveTo(base.x, base.y).lineTo(tip.x, tip.y).stroke({ color: i % 3 ? RAGE : 0xff8a50, width: 5 * (1 - ph) + 1, alpha: 0.75 * a * (1 - ph * 0.6), cap: 'round' })
    }
    if (k > 0.18 && first('pulse')) {
      c.flash(RAGE, 0.12, 360 * c.factor)
      c.shake(0.25, 320 * c.factor)
      dust(from, 14, CELL * 1.6)
    }
    const pk = clamp((k - 0.18) / 0.5)
    if (pk > 0 && pk < 1) g.circle(from.x, from.y, CELL * (0.4 + 1.1 * easeOut(pk))).stroke({ color: RAGE, width: 6 * (1 - pk) + 1, alpha: 0.85 * (1 - pk) })
  }

  const swipe = (c: HitCtx, k: number): void => {
    // One wide arc from the fighter through every target in reach.
    const g = c.glow
    const angs = points.map((p) => Math.atan2(p.y - from.y, p.x - from.x))
    // Unwrap round the first target.
    const base = angs[0]
    const rel = angs.map((a) => {
      let d = a - base
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      return d
    })
    const lo = Math.min(...rel) - 0.6
    const hi = Math.max(...rel) + 0.6
    const R = Math.max(...points.map((p) => Math.hypot(p.x - from.x, p.y - from.y)), CELL) * 1.0
    const t = easeOut(k / 0.45)
    const dir = side
    const a0 = base + (dir > 0 ? lo : hi)
    const head = a0 + (hi - lo) * t * dir
    const tail = dir > 0 ? Math.max(a0, head - 1.6) : Math.min(a0, head + 1.6)
    const fade = k < 0.5 ? 1 : clamp((0.9 - k) / 0.4)
    if (fade > 0) {
      crescent(g, from, R, Math.min(tail, head), Math.max(tail, head), CELL * 0.3 * s, c1, 0.7 * fade)
      arcStroke(g, from, R, Math.min(tail, head), Math.max(tail, head), c2, 2.5, 0.95 * fade)
    }
    for (const [i, p] of points.entries()) {
      const pa = base + rel[i]
      const passed = dir > 0 ? head >= pa : head <= pa
      if (passed && !miss && first(`cut${i}`)) {
        dust(p, 5, CELL * 0.6)
        for (let j = 0; j < 5; j++) streak(p, pa + Math.PI / 2 * dir + rnd(-0.4, 0.4), CELL * 0.35, 260)
        c.shake(crit ? 0.35 : 0.15, 180 * c.factor)
      }
    }
  }

  const block = (c: HitCtx, k: number): void => {
    // A shield snaps up in front of the fighter and takes the blow: a clang of sparks and a ring.
    const g = c.glow
    const dir = ang
    const up = easeOut(k / 0.25)
    const fade = k < 0.7 ? 1 : clamp((1 - k) / 0.3)
    const at = { x: from.x + Math.cos(dir) * CELL * 0.42 * up, y: from.y + Math.sin(dir) * CELL * 0.42 * up }
    const w = CELL * 0.34 * s
    const h = CELL * 0.42 * s
    const cs = Math.cos(dir)
    const sn = Math.sin(dir)
    // A kite shield seen edge-on from above: a curved plate across the line of the blow.
    const pts: number[] = []
    for (let i = 0; i <= 12; i++) {
      const f = i / 12 - 0.5
      const across = f * 2 * h
      const bulge = (1 - (f * 2) ** 2) * w * 0.35
      pts.push(at.x + cs * bulge - sn * across, at.y + sn * bulge + cs * across)
    }
    g.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
    g.stroke({ color: mixColor(c1, 0x8a6a3a, 0.4), width: 9 * s, alpha: 0.9 * fade * up, cap: 'round' })
    g.moveTo(pts[0], pts[1])
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
    g.stroke({ color: 0xffffff, width: 2, alpha: 0.85 * fade * up, cap: 'round' })
    if (k > 0.3 && first('clang')) {
      const hit = { x: at.x + cs * w * 0.4, y: at.y + sn * w * 0.4 }
      for (let i = 0; i < 12; i++) streak(hit, dir + rnd(-1.3, 1.3), CELL * rnd(0.2, 0.45), rnd(200, 360), i % 2 ? 0xfff0c0 : 0xffffff, 1.6)
      c.shake(0.2, 200 * c.factor)
      c.flash(0xffffff, 0.06, 160 * c.factor)
    }
    const rk = clamp((k - 0.3) / 0.4)
    if (rk > 0 && rk < 1) g.circle(at.x + cs * w * 0.4, at.y + sn * w * 0.4, CELL * 0.6 * easeOut(rk)).stroke({ color: 0xfff0c0, width: 3 * (1 - rk) + 0.5, alpha: 0.8 * (1 - rk) })
  }

  // --- Level 2: rage, glare, sneak attack, feint, dodge, luck, medicine --------------------------------------
  const cracks: { pts: P[] }[] = []
  const rage = (c: HitCtx, k: number): void => {
    // The barbarian's rage boils over: red heat gathers and trembles, then a roar that blasts out in jagged rings,
    // cracks the ground and throws dust; red tongues and steam roll off the body after.
    const g = c.glow
    const gatherK = clamp(k / 0.25)
    if (k < 0.25) {
      g.circle(from.x, from.y, CELL * (1.4 - 0.9 * gatherK)).stroke({ color: RAGE, width: 3, alpha: 0.6 * gatherK })
      c.paint.disc('air', from, CELL * 0.6, RAGE, 0.15 * gatherK)
      if (Math.random() < 0.6) {
        const a = rnd(0, Math.PI * 2)
        const p = { x: from.x + Math.cos(a) * CELL * 1.3, y: from.y + Math.sin(a) * CELL * 1.3 }
        puffs.push({ x: p.x, y: p.y, vx: -Math.cos(a) * CELL * 1.6, vy: -Math.sin(a) * CELL * 1.6, r: rnd(3, 6) * s, grow: 1.4, age: 0, life: 420, color: DUST })
      }
      if (first('tremble')) c.shake(0.12, 500 * c.factor)
    }
    if (k >= 0.25 && first('roar')) {
      c.flash(RAGE, 0.22, 420 * c.factor)
      c.shake(0.6 * s, 650 * c.factor)
      dust(from, 30, CELL * 2.6, 0, Math.PI * 2, 1.3)
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rnd(-0.3, 0.3)
        const pts: P[] = [{ x: from.x + Math.cos(a) * CELL * 0.35, y: from.y + Math.sin(a) * CELL * 0.35 }]
        let an = a
        const n = 5
        for (let j = 1; j <= n; j++) {
          an += rnd(-0.45, 0.45)
          const last = pts[pts.length - 1]
          const seg = CELL * rnd(0.22, 0.34) * s
          pts.push({ x: last.x + Math.cos(an) * seg, y: last.y + Math.sin(an) * seg })
        }
        cracks.push({ pts })
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        streak({ x: from.x + Math.cos(a) * CELL * 0.5, y: from.y + Math.sin(a) * CELL * 0.5 }, a, CELL * 0.7 * s, 420, i % 2 ? RAGE : 0xff8a50, 3)
      }
    }
    if (k >= 0.25) {
      const ck = clamp((k - 0.25) / 0.12)
      const fadeC = 1 - clamp((k - 0.8) / 0.2)
      for (const cr of cracks) {
        const upto = Math.max(1, Math.round((cr.pts.length - 1) * ck))
        for (let j = 1; j <= upto; j++) {
          const a = cr.pts[j - 1]
          const b = cr.pts[j]
          const w = 3.5 * (1 - j / cr.pts.length) + 1
          c.floor.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0x1a1208, width: w, alpha: 0.7 * fadeC, cap: 'round' })
          g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: RAGE, width: w * 0.4, alpha: 0.6 * fadeC * (1 - clamp((k - 0.4) / 0.3)), cap: 'round' })
        }
      }
      // Three jagged rings of the roar.
      for (let i = 0; i < 3; i++) {
        const rk = clamp((k - 0.25 - i * 0.07) / 0.4)
        if (rk <= 0 || rk >= 1) continue
        const r = CELL * (0.5 + 1.9 * easeOut(rk)) * s
        const pts: number[] = []
        for (let j = 0; j <= 28; j++) {
          const a = (j / 28) * Math.PI * 2
          pts.push(from.x + Math.cos(a) * r * (j % 2 ? 0.9 : 1.06), from.y + Math.sin(a) * r * (j % 2 ? 0.9 : 1.06))
        }
        g.poly(pts).stroke({ color: i === 1 ? 0xff8a50 : RAGE, width: 6 * (1 - rk) + 1, alpha: 0.9 * (1 - rk), join: 'round' })
      }
    }
    // Tongues of red rising off the body all the while, biggest after the roar.
    const a = k < 0.25 ? gatherK * 0.6 : k < 0.85 ? 1 : clamp((1 - k) / 0.15)
    c.paint.disc('air', from, CELL * 0.85, RAGE, 0.14 * a)
    for (let i = 0; i < 12; i++) {
      const an = (i / 12) * Math.PI * 2 + 0.2
      const ph = (c.el / 480 + i * 0.29) % 1
      const base = { x: from.x + Math.cos(an) * CELL * 0.45, y: from.y + Math.sin(an) * CELL * 0.36 }
      const h = CELL * (0.45 + 0.35 * Math.sin(i * 2.1)) * s * (k < 0.25 ? 0.6 : 1.2)
      const tip = { x: base.x + Math.sin(c.el / 90 + i) * 5, y: base.y - h * (0.4 + ph) }
      g.moveTo(base.x, base.y).lineTo(tip.x, tip.y).stroke({ color: i % 3 ? RAGE : 0xff8a50, width: 6 * (1 - ph) + 1, alpha: 0.75 * a * (1 - ph * 0.6), cap: 'round' })
    }
    if (k > 0.3 && Math.random() < 0.25 * a) puffs.push({ x: from.x + rnd(-14, 14), y: from.y - CELL * 0.4, vx: rnd(-10, 10), vy: -CELL * 0.8, r: rnd(4, 7), grow: 2.6, age: 0, life: 800, color: 0xe8ddd8 })
  }

  const glare = (c: HitCtx, k: number): void => {
    // A hard stare: two eyes flare, a thin cold line of menace runs to the creature, and it is pinned and shudders.
    const g = c.glow
    const eyeK = bell(k, 0, 0.75)
    const eye = { x: from.x + ux * CELL * 0.22, y: from.y + uy * CELL * 0.22 - CELL * 0.08 }
    for (const sg of [1, -1]) {
      const e = { x: eye.x + nx * 6 * sg, y: eye.y + ny * 6 * sg }
      g.ellipse(e.x, e.y, 6 * eyeK + 1, 2.2 * eyeK + 0.5).fill({ color: 0xffffff, alpha: 0.95 * eyeK })
      c.paint.disc('air', e, 9 * eyeK, c1, 0.35 * eyeK)
    }
    const lk = clamp((k - 0.2) / 0.25)
    const reach = miss ? 0.6 : 1
    const fade = k < 0.75 ? 1 : clamp((1 - k) / 0.25)
    if (lk > 0 && fade > 0) {
      const end = lerp(eye, to, lk * reach)
      const n = 14
      for (let i = 0; i < n; i++) {
        const a = lerp(eye, end, i / n)
        const b = lerp(eye, end, (i + 0.55) / n)
        const j = miss ? Math.sin(c.el / 30 + i) * 4 : 0
        g.moveTo(a.x + nx * j, a.y + ny * j).lineTo(b.x + nx * j, b.y + ny * j).stroke({ color: i % 2 ? c2 : c1, width: 2.2, alpha: 0.85 * fade, cap: 'round' })
      }
    }
    if (!miss && k > 0.45) {
      const pk = clamp((k - 0.45) / 0.2)
      const a = fade
      const jit = Math.sin(c.el / 16) * 3 * a
      const r = CELL * (0.95 - 0.4 * easeOut(pk))
      g.circle(to.x + jit, to.y, r).stroke({ color: c1, width: 3, alpha: 0.8 * a })
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI * 2 + Math.PI / 4
        g.moveTo(to.x + Math.cos(an) * r * 1.35 + jit, to.y + Math.sin(an) * r * 1.35).lineTo(to.x + Math.cos(an) * r * 1.05 + jit, to.y + Math.sin(an) * r * 1.05).stroke({ color: c2, width: 2.5, alpha: 0.85 * a, cap: 'round' })
      }
      if (first('pin')) c.shake(0.12, 200 * c.factor)
    }
  }

  const sneak = (c: HitCtx, k: number): void => {
    // Sneak Attack, after the blow: a sight closes on a weak spot, a pinpoint flash, a dark spurt.
    const g = c.glow
    const spot = { x: to.x - ux * CELL * 0.15 + nx * CELL * 0.18 * side, y: to.y - uy * CELL * 0.15 + ny * CELL * 0.18 * side }
    const ck = easeOut(k / 0.4)
    const fade = k < 0.4 ? 1 : clamp((0.75 - k) / 0.35)
    const r = CELL * (0.75 - 0.6 * ck)
    if (fade > 0) {
      g.circle(spot.x, spot.y, r).stroke({ color: c1, width: 1.8, alpha: 0.85 * fade })
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI * 2 + ck * 1.2
        g.moveTo(spot.x + Math.cos(an) * r * 0.55, spot.y + Math.sin(an) * r * 0.55).lineTo(spot.x + Math.cos(an) * r * 1.4, spot.y + Math.sin(an) * r * 1.4).stroke({ color: c2, width: 1.5, alpha: 0.9 * fade })
      }
    }
    if (k > 0.4 && first('pierce')) {
      for (let i = 0; i < 10; i++) streak(spot, ang + rnd(-0.5, 0.5), CELL * rnd(0.2, 0.5) * s, rnd(200, 340), i % 2 ? c2 : 0xffffff, 1.6)
      if (struck.kind !== 'none') for (let i = 0; i < 6; i++) puffs.push({ x: spot.x, y: spot.y, vx: Math.cos(ang + rnd(-0.6, 0.6)) * CELL * 1.4, vy: Math.sin(ang + rnd(-0.6, 0.6)) * CELL * 1.4, r: rnd(2, 3.5), grow: 1.2, age: 0, life: 500, color: shades[0] })
      c.shake(crit ? 0.35 : 0.18, 200 * c.factor)
      c.flash(0xffffff, 0.06, 140 * c.factor)
    }
    const sk = bell(k, 0.38, 0.7)
    if (sk > 0) {
      star(g, spot, CELL * 0.4 * s * sk, CELL * 0.04, 4, Math.PI / 4, 0xffffff, sk)
      star(g, spot, CELL * 0.22 * s * sk, CELL * 0.03, 4, 0, c2, sk)
    }
  }

  const feint = (c: HitCtx, k: number): void => {
    // A false lunge: a thrust line darts at the creature, then veers away (a swirl of cloak); the creature turns the
    // wrong way and is left off guard (a "?" swirl). A miss: it watches the real blade, a steady glint.
    const g = c.glow
    const lk = easeOut(k / 0.35)
    const fade = k < 0.45 ? 1 : clamp((0.7 - k) / 0.25)
    if (fade > 0) {
      const pts: P[] = []
      for (let i = 0; i <= 16; i++) {
        const f = (i / 16) * lk
        const veer = Math.max(0, f - 0.55) ** 2 * CELL * 3.2 * side
        const p = lerp(from, to, f * 0.85)
        pts.push({ x: p.x + nx * veer, y: p.y + ny * veer })
      }
      for (let i = 1; i < pts.length; i++) g.moveTo(pts[i - 1].x, pts[i - 1].y).lineTo(pts[i].x, pts[i].y).stroke({ color: i > 10 ? c2 : c1, width: 2.5 * (i / pts.length) + 0.5, alpha: 0.85 * fade, cap: 'round' })
      const h = pts[pts.length - 1]
      if (lk > 0.6) arcStroke(g, h, CELL * 0.25, ang + side * 0.5, ang + side * 0.5 + 2.6 * side, c2, 2, 0.7 * fade)
    }
    if (k > 0.4) {
      const a = bell(k, 0.4, 1)
      if (miss) {
        star(g, { x: to.x - ux * CELL * 0.4, y: to.y - uy * CELL * 0.4 }, CELL * 0.2 * a, CELL * 0.05, 4, 0.4, 0xffffff, 0.8 * a)
        return
      }
      const q = { x: to.x + CELL * 0.3, y: to.y - CELL * 0.65 }
      const sp = c.el / 120
      for (let i = 0; i < 3; i++) arcStroke(g, q, 5 + i * 4, sp + i, sp + i + 3.6, c1, 2, 0.85 * a)
      g.circle(to.x, to.y, CELL * 0.55).stroke({ color: c1, width: 2, alpha: 0.5 * a })
      if (first('turn')) dust({ x: to.x, y: to.y + CELL * 0.2 }, 6, CELL * 0.5)
    }
  }

  const dodge = (c: HitCtx, k: number): void => {
    // Nimble Dodge: the creature flicks aside and back (ghostly after-images), and the blow streaks past.
    const g = c.glow
    const toward = same ? -Math.PI / 2 : ang
    const px = -Math.sin(toward)
    const py = Math.cos(toward)
    const off = Math.sin(Math.PI * clamp(k / 0.75)) * CELL * 0.45 * side
    for (let i = 0; i < 4; i++) {
      const lag = off * (1 - i * 0.22)
      const a = (0.45 - i * 0.1) * bell(k, 0, 0.85)
      c.paint.disc('air', { x: from.x + px * lag, y: from.y + py * lag }, CELL * 0.38, c1, a * 0.5)
      g.circle(from.x + px * lag, from.y + py * lag, CELL * 0.38).stroke({ color: c2, width: 1.5, alpha: a })
    }
    if (k > 0.15 && first('whoosh')) {
      const start = { x: from.x + Math.cos(toward) * CELL * 1.2, y: from.y + Math.sin(toward) * CELL * 1.2 }
      for (let i = 0; i < 3; i++) streak({ x: start.x - px * (i - 1) * 4, y: start.y - py * (i - 1) * 4 }, toward + Math.PI, CELL * 1.5, 380, 0xffffff, 2)
      for (let i = 0; i < 5; i++) streak({ x: from.x + px * off * 0.5, y: from.y + py * off * 0.5 }, Math.atan2(-py * side, -px * side) + rnd(-0.3, 0.3), CELL * 0.4, 300, c2, 1.5)
      dust(from, 5, CELL * 0.7, Math.atan2(-py * side, -px * side), 1.2, 0.7)
    }
  }

  const luck = (c: HitCtx, k: number): void => {
    // Halfling Luck: a lucky coin flips up off the creature, spins, flashes gold at the top and drops back; motes.
    const g = c.glow
    const f = clamp(k / 0.8)
    const h = Math.sin(Math.PI * f) * CELL * 1.0 * s
    const coin = { x: from.x + CELL * 0.1, y: from.y - CELL * 0.2 - h }
    const spin = Math.abs(Math.cos(c.el / 55))
    const a = k < 0.8 ? 1 : clamp((1 - k) / 0.2)
    c.floor.ellipse(from.x + CELL * 0.1, from.y + CELL * 0.1, 6 * (1 - h / (CELL * 1.2)), 2.5).fill({ color: 0x000000, alpha: 0.2 * a })
    g.ellipse(coin.x, coin.y, 7 * s * spin + 1, 7 * s).fill({ color: c1, alpha: 0.95 * a })
    g.ellipse(coin.x, coin.y, (7 * s * spin + 1) * 0.55, 7 * s * 0.55).stroke({ color: c2, width: 1.2, alpha: 0.9 * a })
    c.paint.disc('air', coin, 14 * s, c1, 0.15 * a)
    const top = bell(k, 0.3, 0.55)
    if (top > 0) {
      star(g, coin, CELL * 0.5 * top, CELL * 0.04, 4, c.el / 300, 0xffffff, top)
      star(g, coin, CELL * 0.3 * top, CELL * 0.03, 4, c.el / 300 + Math.PI / 4, c2, top)
    }
    if (k > 0.4 && first('motes')) {
      for (let i = 0; i < 14; i++) {
        const an = (i / 14) * Math.PI * 2
        streak({ x: from.x + Math.cos(an) * CELL * 0.3, y: from.y + Math.sin(an) * CELL * 0.3 }, an, CELL * 0.35, 500, i % 2 ? c1 : c2, 2)
      }
      c.flash(c1, 0.07, 220 * c.factor)
    }
    if (k > 0.4) {
      const rk = clamp((k - 0.4) / 0.5)
      g.circle(from.x, from.y, CELL * (0.4 + 0.5 * easeOut(rk))).stroke({ color: c1, width: 2.5 * (1 - rk) + 0.5, alpha: 0.8 * (1 - rk) })
    }
  }

  const medicine = (c: HitCtx, k: number): void => {
    // Battle Medicine: a bandage unrolls to the creature and winds round it, then a soft glow of healing rises.
    const g = c.glow
    const reachK = easeOut(k / 0.3)
    const wrapK = clamp((k - 0.28) / 0.35)
    const fade = k < 0.8 ? 1 : clamp((1 - k) / 0.2)
    const R = CELL * 0.45
    if (k < 0.45) {
      const end = miss ? lerp(from, to, 0.75 * reachK) : lerp(from, to, reachK)
      const a = 1 - clamp((k - 0.3) / 0.15)
      const n = 14
      const pts: P[] = []
      for (let i = 0; i <= n; i++) {
        const p = lerp(from, end, i / n)
        const w = Math.sin(i * 1.3 + c.el / 60) * 3 + (miss ? (i / n) ** 2 * CELL * 0.3 * reachK : 0)
        pts.push({ x: p.x + nx * w, y: p.y + ny * w })
      }
      for (let i = 1; i < pts.length; i++) {
        c.ground.moveTo(pts[i - 1].x, pts[i - 1].y).lineTo(pts[i].x, pts[i].y).stroke({ color: 0xf2ede0, width: 5, alpha: 0.9 * a, cap: 'round' })
        c.ground.moveTo(pts[i - 1].x, pts[i - 1].y).lineTo(pts[i].x, pts[i].y).stroke({ color: 0xc8bfa8, width: 1, alpha: 0.6 * a })
      }
    }
    if (miss) {
      if (k > 0.3 && first('slip')) dust(lerp(from, to, 0.75), 4, CELL * 0.4)
      return
    }
    if (wrapK > 0) {
      // Bands winding round it (seen from above: overlapping ellipses at angles), then pulled tight.
      const tight = 1 - 0.12 * clamp((k - 0.6) / 0.1)
      const bands = Math.ceil(wrapK * 5)
      for (let i = 0; i < bands; i++) {
        const an = i * 0.62
        const part = i === bands - 1 ? (wrapK * 5) % 1 || 1 : 1
        const pts: number[] = []
        for (let j = 0; j <= 16 * part; j++) {
          const t = (j / 16) * Math.PI * 2
          const ex = Math.cos(t) * R * tight
          const ey = Math.sin(t) * R * 0.4 * tight
          pts.push(to.x + ex * Math.cos(an) - ey * Math.sin(an), to.y + ex * Math.sin(an) + ey * Math.cos(an))
        }
        if (pts.length >= 4) {
          c.ground.moveTo(pts[0], pts[1])
          for (let j = 2; j < pts.length; j += 2) c.ground.lineTo(pts[j], pts[j + 1])
          c.ground.stroke({ color: 0xf2ede0, width: 4, alpha: 0.85 * fade, cap: 'round' })
        }
      }
    }
    if (k > 0.62) {
      const hk = clamp((k - 0.62) / 0.38)
      c.paint.disc('air', to, CELL * (0.5 + 0.2 * Math.sin(hk * Math.PI)), c1, 0.25 * Math.sin(Math.PI * hk))
      if (first('heal')) c.flash(c2, 0.05, 200 * c.factor)
      for (let i = 0; i < 6; i++) {
        const ph = (hk * 1.4 + i / 6) % 1
        const p = { x: to.x + Math.sin(i * 2.4) * CELL * 0.35, y: to.y + CELL * 0.2 - ph * CELL * 0.9 }
        const sz = 3.5 * Math.sin(Math.PI * ph)
        g.moveTo(p.x - sz, p.y).lineTo(p.x + sz, p.y).stroke({ color: c2, width: 1.6, alpha: 0.9 * Math.sin(Math.PI * ph) })
        g.moveTo(p.x, p.y - sz).lineTo(p.x, p.y + sz).stroke({ color: c2, width: 1.6, alpha: 0.9 * Math.sin(Math.PI * ph) })
      }
    }
  }

  const stance = (c: HitCtx, k: number): void => {
    // Mobile Shot Stance: the archer sets their feet (a scuff of dust), a ring of arrowheads wheels round them,
    // tightens and settles low as the stance holds.
    const g = c.glow
    if (first('set')) {
      dust({ x: from.x - CELL * 0.18, y: from.y + CELL * 0.2 }, 4, CELL * 0.4)
      dust({ x: from.x + CELL * 0.18, y: from.y + CELL * 0.2 }, 4, CELL * 0.4)
    }
    const on = easeOut(k / 0.3)
    const fade = k < 0.75 ? 1 : clamp((1 - k) / 0.25)
    const turn = easeOut(k / 0.85) * Math.PI * 2.2
    const r = CELL * (0.95 - 0.35 * easeOut(clamp((k - 0.4) / 0.4)))
    for (let i = 0; i < 6; i++) {
      const an = (i / 6) * Math.PI * 2 + turn
      const p = { x: from.x + Math.cos(an) * r, y: from.y + Math.sin(an) * r }
      const dir = an + Math.PI / 2
      const w = 7 * s * on
      const tip = { x: p.x + Math.cos(dir) * w, y: p.y + Math.sin(dir) * w }
      const l = { x: p.x + Math.cos(dir + 2.5) * w, y: p.y + Math.sin(dir + 2.5) * w }
      const rr = { x: p.x + Math.cos(dir - 2.5) * w, y: p.y + Math.sin(dir - 2.5) * w }
      g.poly([tip.x, tip.y, l.x, l.y, p.x, p.y, rr.x, rr.y]).fill({ color: i % 2 ? c1 : c2, alpha: 0.9 * on * fade })
      // A short streak behind each head.
      const back = { x: p.x - Math.cos(dir) * w * 2.2, y: p.y - Math.sin(dir) * w * 2.2 }
      g.moveTo(back.x, back.y).lineTo(p.x, p.y).stroke({ color: c2, width: 1.4, alpha: 0.5 * on * fade })
    }
    g.circle(from.x, from.y, r).stroke({ color: c1, width: 1.5, alpha: 0.35 * on * fade })
    if (k > 0.8 && first('hold')) c.flash(c1, 0.04, 160 * c.factor)
  }

  // --- Level 5 --------------------------------------------------------------------------------------------
  const cleave = (c: HitCtx, k: number): void => {
    // Axe critical: the great blow carries on, a heavy red-edged arc swinging through the creature beside the first,
    // the axe head at its front; it bites in with a spray of what the creature bleeds.
    const g = c.glow
    const R = Math.max(CELL * 0.9, Math.hypot(to.x - from.x, to.y - from.y))
    const t = easeOut(k / 0.4)
    const a0 = ang - 1.3 * side
    const head = a0 + 1.7 * t * side
    const tail = a0 + 1.7 * clamp((k - 0.2) / 0.45) * side
    const fade = k < 0.5 ? 1 : clamp((0.85 - k) / 0.35)
    if (fade > 0 && Math.abs(head - tail) > 0.02) {
      crescent(g, from, R, Math.min(tail, head), Math.max(tail, head), CELL * 0.34 * s, c1, 0.55 * fade)
      arcStroke(g, from, R + CELL * 0.1, Math.min(tail, head), Math.max(tail, head), 0xffffff, 2.5, 0.9 * fade)
      // The axe head: a broad wedge riding the front of the arc.
      const hp = { x: from.x + Math.cos(head) * R, y: from.y + Math.sin(head) * R }
      const ta = head + (Math.PI / 2) * side
      const bx = Math.cos(head)
      const by = Math.sin(head)
      const w = CELL * 0.28 * s
      g.poly([hp.x - bx * w * 0.3, hp.y - by * w * 0.3, hp.x + Math.cos(ta) * w * 0.6 + bx * w * 0.7, hp.y + Math.sin(ta) * w * 0.6 + by * w * 0.7, hp.x + Math.cos(ta) * w * 0.6 - bx * w * 0.7, hp.y + Math.sin(ta) * w * 0.6 - by * w * 0.7]).fill({ color: 0xe8e4dc, alpha: 0.9 * fade })
      g.moveTo(from.x, from.y).lineTo(hp.x, hp.y).stroke({ color: 0x8a6a3a, width: 3, alpha: 0.6 * fade, cap: 'round' })
    }
    if (k > 0.32 && !miss && first('bite')) {
      bleed(to, ang + (Math.PI / 2) * side, 12)
      for (let i = 0; i < 7; i++) streak(to, ang + (Math.PI / 2) * side + rnd(-0.6, 0.6), CELL * rnd(0.3, 0.6), 300, i % 2 ? c1 : 0xffffff, 2)
      dust(to, 6, CELL * 0.8)
      c.shake(0.35, 260 * c.factor)
      c.flash(c1, 0.08, 160 * c.factor)
    }
  }

  const defy = (c: HitCtx, k: number): void => {
    // Defy Death: the dark closes in round the fallen fighter; their heart thuds (lub-dub, twice) in red rings, and on the
    // last beat they throw the dark back and red embers rise.
    const g = c.glow
    const gr = c.ground
    const beats = [0.12, 0.2, 0.42, 0.5]
    const close = k < 0.58 ? easeOut(k / 0.58) : 1
    const thrown = clamp((k - 0.58) / 0.3)
    const darkR = CELL * (1.9 - 0.85 * close + 1.6 * easeOut(thrown))
    const darkA = (0.35 * close) * (1 - thrown)
    if (darkA > 0) {
      for (let i = 0; i < 3; i++) c.floor.circle(from.x, from.y, darkR + i * CELL * 0.22).stroke({ color: 0x0a0608, width: CELL * 0.35, alpha: darkA * (1 - i * 0.28) })
    }
    for (const [i, b] of beats.entries()) {
      const bk = (k - b) / 0.22
      if (bk < 0 || bk > 1) continue
      const big = i % 2 === 0 ? 1 : 0.7
      g.circle(from.x, from.y, CELL * (0.3 + 0.75 * easeOut(bk)) * big).stroke({ color: c1, width: 4 * (1 - bk) + 0.5, alpha: 0.85 * (1 - bk) })
      c.paint.disc('air', from, CELL * 0.4 * big, c1, 0.22 * (1 - bk))
    }
    if (k > 0.58 && first('defy')) {
      c.flash(c1, 0.12, 260 * c.factor)
      c.shake(0.2, 240 * c.factor)
      for (let i = 0; i < 10; i++) streak(from, (i / 10) * Math.PI * 2, CELL * 0.8, 380, i % 2 ? c1 : c2, 2.4)
    }
    if (thrown > 0 && thrown < 1) {
      for (let i = 0; i < 7; i++) {
        const u = ((thrown * 1.6 + i / 7) % 1)
        c.paint.disc('air', { x: from.x + Math.sin(i * 2.3 + c.el / 200) * CELL * 0.4, y: from.y + CELL * 0.3 - u * CELL * 1.2 }, 2, i % 2 ? c1 : c2, 0.9 * Math.sin(Math.PI * u) * (1 - thrown * 0.5))
      }
      star(g, { x: from.x, y: from.y - CELL * 0.1 }, CELL * 0.4 * bell(thrown, 0, 0.6), CELL * 0.05, 6, 0.2, c2, bell(thrown, 0, 0.6))
    }
  }

  const distract = (c: HitCtx, k: number): void => {
    // Distracting Feint: the feint, and then its eyes keep darting: glints flit round its head and it can't settle.
    feint(c, Math.min(1, k / 0.72))
    if (miss || k < 0.42) return
    const g = c.glow
    const a = bell(k, 0.42, 1)
    const head = { x: to.x, y: to.y - CELL * 0.15 }
    // An eye glancing left and right.
    const ey = { x: to.x - CELL * 0.35, y: to.y - CELL * 0.7 }
    const look = Math.sin(c.el / 90) * CELL * 0.07
    g.poly([ey.x - CELL * 0.16, ey.y, ey.x, ey.y - CELL * 0.08, ey.x + CELL * 0.16, ey.y, ey.x, ey.y + CELL * 0.08]).stroke({ color: c2, width: 1.6, alpha: 0.9 * a })
    c.paint.disc('air', { x: ey.x + look, y: ey.y }, CELL * 0.04, c2, 0.95 * a)
    for (let i = 0; i < 4; i++) {
      const an = c.el / 160 * (i % 2 ? 1.6 : -1.3) + i * 1.7
      const p = { x: head.x + Math.cos(an) * CELL * 0.5, y: head.y + Math.sin(an) * CELL * 0.32 }
      star(g, p, CELL * 0.1 * (0.6 + 0.4 * Math.sin(c.el / 50 + i)), CELL * 0.02, 4, an, i % 2 ? c1 : 0xffffff, a)
    }
  }

  const pin = (c: HitCtx, k: number): void => {
    // Bow critical: the arrow drives on through and nails the creature to the ground (or the wall) beside it; the
    // shaft quivers, dust kicks up, and it is held fast.
    const g = c.glow
    const back = { x: to.x - ux * CELL * 1.8, y: to.y - uy * CELL * 1.8 }
    const spot = { x: to.x + ux * CELL * 0.15 + nx * CELL * 0.1 * side, y: to.y + uy * CELL * 0.15 + ny * CELL * 0.1 * side }
    const fly = easeIn(k / 0.2)
    const L = CELL * 0.75
    if (k < 0.2) {
      const p = lerp(back, spot, fly)
      g.moveTo(p.x - ux * L, p.y - uy * L).lineTo(p.x, p.y).stroke({ color: c2, width: 2.4, alpha: 0.95, cap: 'round' })
      for (let i = 0; i < 3; i++) g.moveTo(p.x - ux * L * (1.3 + i * 0.5), p.y - uy * L * (1.3 + i * 0.5)).lineTo(p.x - ux * L * (1.8 + i * 0.5), p.y - uy * L * (1.8 + i * 0.5)).stroke({ color: 0xffffff, width: 1, alpha: 0.5 })
      return
    }
    if (first('nail')) {
      dust(spot, 12, CELL * 1.1)
      for (let i = 0; i < 6; i++) streak(spot, (i / 6) * Math.PI * 2, CELL * 0.3, 260, 0xffffff, 1.6)
      c.shake(0.3, 220 * c.factor)
      c.flash(0xffffff, 0.06, 120 * c.factor)
    }
    const fade = k < 0.85 ? 1 : clamp((1 - k) / 0.15)
    // The shaft stuck at a slant, quivering, its fletching up.
    const q = Math.sin(c.el / 22) * 0.18 * Math.max(0, 1 - (k - 0.2) / 0.5)
    const sa = ang + Math.PI + 0.5 + q
    const tail = { x: spot.x + Math.cos(sa) * L, y: spot.y + Math.sin(sa) * L - CELL * 0.25 }
    c.floor.ellipse(spot.x, spot.y + 2, CELL * 0.1, CELL * 0.05).fill({ color: 0x000000, alpha: 0.3 * fade })
    g.moveTo(spot.x, spot.y).lineTo(tail.x, tail.y).stroke({ color: c1, width: 3, alpha: 0.95 * fade, cap: 'round' })
    g.moveTo(spot.x, spot.y).lineTo(tail.x, tail.y).stroke({ color: c2, width: 1, alpha: 0.9 * fade, cap: 'round' })
    for (const sgn of [1, -1]) g.moveTo(tail.x, tail.y).lineTo(tail.x + Math.cos(sa + 0.5 * sgn) * CELL * 0.18, tail.y + Math.sin(sa + 0.5 * sgn) * CELL * 0.18).stroke({ color: 0xe8e0d0, width: 2.4, alpha: 0.9 * fade, cap: 'round' })
    // Held fast: a tight ring snaps in round it.
    const rk = clamp((k - 0.25) / 0.3)
    if (rk > 0 && rk < 1) g.circle(to.x, to.y, CELL * (0.9 - 0.4 * easeOut(rk))).stroke({ color: c1, width: 3 * (1 - rk) + 0.5, alpha: 0.8 * (1 - rk) })
  }

  const shadow = (c: HitCtx, k: number): void => {
    // Distracting Shadows: the bigger creature's shadow stretches over her and she slips into it, fading to a dim shape.
    const gr = c.ground
    const g = c.glow
    const big = to
    const me = from
    const grow = easeOut(k / 0.5)
    const fade = k < 0.75 ? 1 : 0.55 + 0.45 * (1 - (k - 0.75) / 0.25)
    const d = Math.hypot(me.x - big.x, me.y - big.y)
    const sa = d > 2 ? Math.atan2(me.y - big.y, me.x - big.x) : Math.PI / 2
    const reach = Math.max(CELL * 1.1, d + CELL * 0.5) * grow
    // The shadow: a long soft ellipse thrown from the big creature over her square.
    for (let i = 0; i < 3; i++) {
      const cx = big.x + Math.cos(sa) * reach * 0.5
      const cy = big.y + Math.sin(sa) * reach * 0.5
      const pts: number[] = []
      for (let j = 0; j < 20; j++) {
        const t = (j / 20) * Math.PI * 2
        const ex = Math.cos(t) * (reach * 0.55 + i * 6)
        const ey = Math.sin(t) * (CELL * (0.45 + i * 0.12)) * (1 + Math.sin(t * 3 + c.el / 300) * 0.05)
        pts.push(cx + ex * Math.cos(sa) - ey * Math.sin(sa), cy + ex * Math.sin(sa) + ey * Math.cos(sa))
      }
      c.floor.poly(pts).fill({ color: c1, alpha: (0.32 - i * 0.08) * fade })
    }
    // Wisps curling round her as she sinks into it.
    const wk = bell(k, 0.25, 1)
    for (let i = 0; i < 5; i++) {
      const an = c.el / 400 + (i / 5) * Math.PI * 2
      const rr = CELL * (0.55 - 0.15 * wk)
      arcStroke(g, me, rr, an, an + 0.9, c2, 1.6, 0.35 * wk)
    }
    if (k > 0.35 && first('slip')) {
      for (let i = 0; i < 6; i++) puffs.push({ x: me.x + rnd(-6, 6), y: me.y + rnd(-6, 6), vx: rnd(-10, 10), vy: rnd(-14, -4), r: rnd(5, 9), grow: 2, age: 0, life: rnd(600, 900), color: 0x1a1624 })
    }
    gr.circle(me.x, me.y, CELL * 0.46).fill({ color: 0x0c0a12, alpha: 0.3 * clamp((k - 0.3) / 0.4) * fade })
  }

  const twist = (c: HitCtx, k: number): void => {
    // Sword critical: the blade twists in the wound (a quarter turn with a hard glint) and the creature reels, open.
    const g = c.glow
    const pierce = { x: to.x - ux * CELL * 0.1, y: to.y - uy * CELL * 0.1 }
    const turn = easeOut(clamp((k - 0.15) / 0.3)) * 1.4 * side
    const fade = k < 0.6 ? 1 : clamp((0.85 - k) / 0.25)
    const L = CELL * 0.8
    if (fade > 0) {
      const a = ang + Math.PI + turn * 0.3
      g.moveTo(pierce.x, pierce.y).lineTo(pierce.x + Math.cos(a) * L, pierce.y + Math.sin(a) * L).stroke({ color: 0xe8e4dc, width: 3, alpha: 0.9 * fade, cap: 'round' })
      // The twist: a curling arrow of light round the point.
      arcStroke(g, pierce, CELL * 0.28, ang - 0.6, ang - 0.6 + turn, c2, 2.5, 0.9 * fade)
      star(g, pierce, CELL * 0.25 * bell(k, 0.15, 0.5), CELL * 0.03, 4, turn, 0xffffff, bell(k, 0.15, 0.5))
    }
    if (k > 0.3 && !miss && first('twist')) {
      bleed(pierce, ang, 8)
      c.shake(0.2, 200 * c.factor)
    }
    // Reeling: a wobbling ring round it.
    const rk = bell(k, 0.35, 1)
    if (rk > 0) {
      const wob = Math.sin(c.el / 70) * CELL * 0.08
      g.ellipse(to.x + wob, to.y, CELL * 0.55, CELL * 0.45).stroke({ color: c1, width: 2, alpha: 0.6 * rk })
    }
  }

  return (c: HitCtx): void => {
    const k = c.el / c.mainMs
    switch (form) {
      case 'cleave': cleave(c, k); break
      case 'defy': defy(c, k); break
      case 'distract': distract(c, k); break
      case 'pin': pin(c, k); break
      case 'shadow': shadow(c, k); break
      case 'twist': twist(c, k); break
      case 'dash': dash(c, k); break
      case 'trip': trip(c, k); break
      case 'shove': shove(c, k); break
      case 'grapple': grapple(c, k); break
      case 'demoralize': demoralize(c, k); break
      case 'fury': fury(c, k); break
      case 'swipe': swipe(c, k); break
      case 'block': block(c, k); break
      case 'rage': rage(c, k); break
      case 'glare': glare(c, k); break
      case 'sneak': sneak(c, k); break
      case 'feint': feint(c, k); break
      case 'dodge': dodge(c, k); break
      case 'luck': luck(c, k); break
      case 'medicine': medicine(c, k); break
      case 'stance': stance(c, k); break
      default: reactive(c, k)
    }
    step(c)
  }
}
