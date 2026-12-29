import type { Graphics } from 'pixi.js'
import type { ResolvedEffect } from '../../shared/effects'
import { mixColor } from './kineticFx'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * A bard's (and a talker's) magic (recipe `bardic`), seen from above: music, words and the mind. Notes ride out on
 * rings of sound, insults catch fire, laughter bubbles up, a hurled object tumbles through the air. Gold and plum for
 * songs, violet for occult tricks, warm red for curses. Like the fighter's moves, they draw on the additive (light)
 * layer for glows and on the normal layer for shadows, smoke and dust.
 */

type P = { x: number; y: number }

const rnd = (a: number, b: number): number => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 3
const easeIn = (t: number): number => clamp(t) ** 2
const easeInOut = (t: number): number => {
  const x = clamp(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
const bell = (k: number, a: number, b: number): number => (k <= a || k >= b ? 0 : Math.sin(((k - a) / (b - a)) * Math.PI))
const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const fadeOut = (k: number, from: number): number => (k < from ? 1 : clamp((1 - k) / (1 - from)))

const DUST = 0x9a8c74
const SHADOW = 0x1a0b22
const FIRE = [0xff5a14, 0xff8a2a, 0xffc24a]

/** What a floater is drawn as. */
type Kind = 'note' | 'note2' | 'grawlix' | 'ha' | 'star' | 'spark' | 'smoke' | 'ember' | 'chip' | 'puff'

interface Floater {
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
  /** Side-to-side sway (notes drifting on the air). */
  sway: number
  /** Which glyph (grawlix) or which way a note leans. */
  v: number
  /** Drawn on the ground layer (smoke, dust, chips). */
  low: boolean
}

/** A filled ellipse turned by `rot` (Pixi's ellipse can't turn). */
function oval(g: Graphics, c: P, rx: number, ry: number, rot: number, color: number, alpha: number): void {
  if (rx < 0.3 || ry < 0.3 || alpha <= 0.01) return
  const pts: number[] = []
  const cr = Math.cos(rot)
  const sr = Math.sin(rot)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    const x = Math.cos(a) * rx
    const y = Math.sin(a) * ry
    pts.push(c.x + x * cr - y * sr, c.y + x * sr + y * cr)
  }
  g.poly(pts).fill({ color, alpha })
}

/** A musical note: a tilted head, a stem and a flag (two heads joined by a beam for note2). */
export function drawNote(g: Graphics, at: P, size: number, color: number, alpha: number, lean = 0, double = false): void {
  if (alpha <= 0.01 || size < 0.5) return
  const h = size
  const head = (p: P): void => oval(g, p, h * 0.42, h * 0.3, -0.45 + lean, color, alpha)
  const stemX = (p: P): number => p.x + h * 0.36
  if (!double) {
    head(at)
    const sx = stemX(at)
    g.moveTo(sx, at.y - h * 0.08).lineTo(sx, at.y - h * 1.25).stroke({ color, width: Math.max(1, h * 0.13), alpha, cap: 'round' })
    g.moveTo(sx, at.y - h * 1.25)
      .quadraticCurveTo(sx + h * 0.55, at.y - h * 0.95, sx + h * 0.35, at.y - h * 0.55)
      .stroke({ color, width: Math.max(1, h * 0.12), alpha, cap: 'round' })
    return
  }
  const b = { x: at.x + h * 0.8, y: at.y - h * 0.2 }
  head(at)
  head(b)
  const s1 = stemX(at)
  const s2 = stemX(b)
  g.moveTo(s1, at.y - h * 0.08).lineTo(s1, at.y - h * 1.2).stroke({ color, width: Math.max(1, h * 0.12), alpha })
  g.moveTo(s2, b.y - h * 0.08).lineTo(s2, b.y - h * 1.2).stroke({ color, width: Math.max(1, h * 0.12), alpha })
  g.poly([s1, at.y - h * 1.2, s2, b.y - h * 1.2, s2, b.y - h * 0.98, s1, at.y - h * 0.98]).fill({ color, alpha })
}

/** A cursing glyph (#, @, !, *, %, $) drawn as strokes: the words of an invective. */
function drawGrawlix(g: Graphics, at: P, size: number, which: number, turn: number, color: number, alpha: number): void {
  if (alpha <= 0.01) return
  const s = size
  const w = Math.max(1.2, s * 0.16)
  const c = Math.cos(turn)
  const si = Math.sin(turn)
  const T = (x: number, y: number): [number, number] => [at.x + x * c - y * si, at.y + x * si + y * c]
  const line = (x0: number, y0: number, x1: number, y1: number): void => {
    const [a, b] = T(x0, y0)
    const [d, e] = T(x1, y1)
    g.moveTo(a, b).lineTo(d, e).stroke({ color, width: w, alpha, cap: 'round' })
  }
  switch (which % 6) {
    case 0: // #
      line(-s * 0.2, -s * 0.5, -s * 0.3, s * 0.5)
      line(s * 0.25, -s * 0.5, s * 0.15, s * 0.5)
      line(-s * 0.5, -s * 0.18, s * 0.5, -s * 0.18)
      line(-s * 0.5, s * 0.18, s * 0.5, s * 0.18)
      break
    case 1: { // @
      const [x, y] = T(0, 0)
      g.circle(x, y, s * 0.45).stroke({ color, width: w, alpha })
      g.circle(x, y, s * 0.17).stroke({ color, width: w, alpha })
      line(s * 0.17, -s * 0.1, s * 0.2, s * 0.3)
      break
    }
    case 2: { // !
      line(0, -s * 0.55, 0, s * 0.18)
      const [x, y] = T(0, s * 0.45)
      g.circle(x, y, w * 0.75).fill({ color, alpha })
      break
    }
    case 3: // *
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI
        line(-Math.cos(a) * s * 0.5, -Math.sin(a) * s * 0.5, Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5)
      }
      break
    case 4: { // %
      line(-s * 0.4, s * 0.5, s * 0.4, -s * 0.5)
      const [x1, y1] = T(-s * 0.28, -s * 0.3)
      const [x2, y2] = T(s * 0.28, s * 0.3)
      g.circle(x1, y1, s * 0.13).stroke({ color, width: w * 0.9, alpha })
      g.circle(x2, y2, s * 0.13).stroke({ color, width: w * 0.9, alpha })
      break
    }
    default: // $
      line(0, -s * 0.6, 0, s * 0.6)
      {
        const pts: number[] = []
        for (let i = 0; i <= 12; i++) {
          const f = i / 12
          const yy = -s * 0.35 + f * s * 0.7
          const xx = Math.sin(f * Math.PI * 2) * s * -0.32
          pts.push(...T(xx, yy))
        }
        g.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
        g.stroke({ color, width: w, alpha, cap: 'round' })
      }
  }
}

/** "Ha": a little bouncing squiggle of laughter (two humps). */
function drawHa(g: Graphics, at: P, size: number, color: number, alpha: number, phase: number): void {
  if (alpha <= 0.01) return
  const pts: number[] = []
  for (let i = 0; i <= 14; i++) {
    const f = i / 14
    pts.push(at.x - size * 0.6 + f * size * 1.2, at.y - Math.abs(Math.sin(f * Math.PI * 2 + phase * 0.2)) * size * 0.55)
  }
  g.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
  g.stroke({ color, width: Math.max(1.2, size * 0.16), alpha, cap: 'round' })
}

/** A small four-pointed star (dazed stars, glints). */
function sparkle(g: Graphics, at: P, r: number, color: number, alpha: number, turn = 0): void {
  if (r < 0.4 || alpha <= 0.01) return
  const pts: number[] = []
  for (let i = 0; i < 8; i++) {
    const a = turn + (i / 8) * Math.PI * 2
    const rr = i % 2 === 0 ? r : r * 0.28
    pts.push(at.x + Math.cos(a) * rr, at.y + Math.sin(a) * rr)
  }
  g.poly(pts).fill({ color, alpha })
}

/** A five-line staff (the lines of a stave) along an arc round a point. */
function staffArc(g: Graphics, c: P, r: number, a0: number, a1: number, gap: number, color: number, alpha: number): void {
  if (Math.abs(a1 - a0) < 0.03 || alpha <= 0.01) return
  const lo = Math.min(a0, a1)
  const hi = Math.max(a0, a1)
  for (let i = 0; i < 5; i++) {
    const rr = r + (i - 2) * gap
    g.moveTo(c.x + Math.cos(lo) * rr, c.y + Math.sin(lo) * rr)
      .arc(c.x, c.y, rr, lo, hi)
      .stroke({ color, width: 1.3, alpha })
  }
}

/** Make the drawer for one bardic move. Called every frame. */
export function bardicFx(fx: ResolvedEffect, from: P, to: P, more: P[] = []): (c: HitCtx) => void {
  const form = fx.form ?? 'anthem'
  const crit = !!fx.crit && !fx.miss
  const miss = !!fx.miss
  const s = fx.size * (crit ? 1.3 : 1)
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  const same = dist < 2
  const ang = same ? -Math.PI / 2 : Math.atan2(to.y - from.y, to.x - from.x)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const nx = -uy
  const ny = ux
  const c1 = parseInt(fx.color.replace('#', ''), 16) || 0xf2c94c
  const c2 = parseInt(fx.color2.replace('#', ''), 16) || 0xfff3c0
  const R = Math.max(CELL, fx.radius * CELL)
  const floaters: Floater[] = []
  const once = new Set<string>()
  const first = (key: string): boolean => (once.has(key) ? false : !!once.add(key))
  const side = Math.random() < 0.5 ? 1 : -1
  /** The mouth or the lute: just in front of the singer. */
  const mouth = { x: from.x + ux * CELL * 0.32, y: from.y + uy * CELL * 0.32 }
  // The others it reaches (allies in an anthem, a second target of Goblin Song).
  const others = more

  const add = (kind: Kind, at: P, o: Partial<Floater> = {}): void => {
    if (floaters.length > 320) return
    floaters.push({ kind, x: at.x, y: at.y, vx: 0, vy: 0, age: 0, life: 900, size: 8, color: c1, spin: 0, turn: rnd(0, Math.PI * 2), sway: 0, v: Math.floor(rnd(0, 6)), low: false, ...o })
  }
  const note = (at: P, vx: number, vy: number, life: number, color = c1, size = 12 * s): void => {
    add(Math.random() < 0.35 ? 'note2' : 'note', at, { vx, vy, life, color, size, sway: rnd(8, 18), v: rnd(-0.3, 0.3) })
  }
  const dust = (at: P, n: number, speed: number, dir = 0, spread = Math.PI * 2): void => {
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread
      const sp = speed * rnd(0.3, 1)
      add('puff', { x: at.x + rnd(-4, 4), y: at.y + rnd(-4, 4) }, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(450, 850), size: rnd(4, 8) * s, color: Math.random() < 0.6 ? DUST : 0x5e5444, low: true })
    }
  }
  const sparks = (at: P, n: number, speed: number, color = c2, life = 500): void => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2)
      const sp = speed * rnd(0.3, 1)
      add('spark', at, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(life * 0.6, life), size: rnd(2, 4) * s, color })
    }
  }

  const step = (c: HitCtx): void => {
    const f = c.dt / 1000
    for (let i = floaters.length - 1; i >= 0; i--) {
      const p = floaters[i]
      p.age += c.dt
      if (p.age > p.life) {
        floaters.splice(i, 1)
        continue
      }
      p.x += p.vx * f
      p.y += p.vy * f
      const drag = p.kind === 'grawlix' ? 1 : p.kind === 'note' || p.kind === 'note2' || p.kind === 'ha' ? 0.5 : p.kind === 'ember' ? 0.6 : 0.12
      p.vx *= Math.pow(drag, f)
      p.vy *= Math.pow(drag, f)
      if (p.kind === 'ember' || p.kind === 'smoke') p.vy -= 40 * f
      p.turn += p.spin * f
      const t = p.age / p.life
      const a = Math.min(1, p.age / 120) * (1 - t)
      const sw = p.sway ? Math.sin(p.age / 160 + p.turn) * p.sway * 0.25 : 0
      const at = { x: p.x + sw, y: p.y }
      const g = p.low ? c.ground : c.glow
      switch (p.kind) {
        case 'note':
        case 'note2':
          c.floor.circle(at.x, at.y + p.size * 0.2, p.size * 0.7).fill({ color: 0x000000, alpha: 0.12 * a })
          drawNote(c.glow, at, p.size, p.color, 0.95 * a, p.v, p.kind === 'note2')
          break
        case 'grawlix':
          drawGrawlix(c.glow, at, p.size, p.v, p.turn, p.color, a)
          break
        case 'ha':
          drawHa(c.glow, at, p.size, p.color, a, p.age / 40)
          break
        case 'star':
          sparkle(c.glow, at, p.size, p.color, a, p.turn)
          break
        case 'spark':
          c.paint.disc('air', at, p.size * (1 - t * 0.5), p.color, a)
          break
        case 'ember':
          c.paint.disc('air', at, p.size * (1 - t * 0.6), p.color, 0.9 * a)
          break
        case 'smoke':
          c.ground.circle(at.x, at.y, p.size * (1 + t * 1.6)).fill({ color: p.color, alpha: 0.32 * (1 - t) })
          break
        case 'puff':
          c.ground.circle(at.x, at.y, p.size * (1 + Math.sqrt(t) * 1.4)).fill({ color: p.color, alpha: 0.4 * (1 - t) })
          break
        case 'chip': {
          const w = p.size
          const ca = Math.cos(p.turn) * w
          const sa = Math.sin(p.turn) * w
          g.moveTo(at.x - ca, at.y - sa).lineTo(at.x + ca, at.y + sa).stroke({ color: p.color, width: 2.4, alpha: a, cap: 'round' })
          break
        }
      }
    }
  }

  // --- Each move -------------------------------------------------------------------------------------------

  /** A strum: rings of sound pulse off the lute, notes jump out. */
  const strum = (c: HitCtx, k: number, until: number, key: string, color = c1): void => {
    const g = c.glow
    for (let i = 0; i < 3; i++) {
      const rk = clamp((k - i * until * 0.25) / (until * 0.6))
      if (rk <= 0 || rk >= 1) continue
      g.circle(mouth.x, mouth.y, CELL * (0.15 + 0.55 * easeOut(rk))).stroke({ color, width: 3 * (1 - rk) + 0.5, alpha: 0.8 * (1 - rk) })
    }
    if (first(key)) for (let i = 0; i < 4; i++) note(mouth, rnd(-40, 40), rnd(-70, -30), rnd(700, 1000), color)
  }

  const anthem = (c: HitCtx, k: number): void => {
    // Courageous Anthem: a strum, then a great ring of song rolls out over the whole emanation, notes riding its
    // front; every ally it passes lights up gold and a note settles over them.
    const g = c.glow
    strum(c, k, 0.25, 'strum')
    const wk = clamp((k - 0.12) / 0.7)
    const front = R * (0.6 * wk + 0.4 * easeOut(wk))
    const fade = fadeOut(k, 0.72)
    if (wk > 0 && wk < 1) {
      g.circle(from.x, from.y, front).stroke({ color: c1, width: 9 * s * (1 - wk) + 2, alpha: 0.55 * (1 - wk * 0.6) })
      g.circle(from.x, from.y, front).stroke({ color: c2, width: 2, alpha: 0.85 * (1 - wk * 0.5) })
      staffArc(g, from, Math.max(4, front - 14), c.el / 700, c.el / 700 + Math.PI * 2 - 0.01, 3, c1, 0.35 * (1 - wk))
      // Notes riding the front.
      if (Math.random() < 0.9) {
        const a = rnd(0, Math.PI * 2)
        note({ x: from.x + Math.cos(a) * front, y: from.y + Math.sin(a) * front }, Math.cos(a) * 30, Math.sin(a) * 30 - 30, rnd(500, 800))
      }
    }
    c.floor.circle(from.x, from.y, Math.max(1, front)).fill({ color: c1, alpha: 0.07 * fade * (wk > 0 ? 1 : 0) })
    for (const [i, p] of others.entries()) {
      const d = Math.hypot(p.x - from.x, p.y - from.y)
      if (front >= d - 2 && first(`ally${i}`)) {
        for (let j = 0; j < 3; j++) note({ x: p.x + rnd(-10, 10), y: p.y - CELL * 0.2 }, rnd(-15, 15), rnd(-60, -35), rnd(800, 1100), j ? c1 : c2, 10 * s)
        sparks(p, 10, CELL * 1.2, c2, 450)
      }
      const hk = front >= d - 2 ? bell(k, 0.15 + (d / R) * 0.5, 1) : 0
      if (hk > 0) {
        c.paint.disc('air', p, CELL * 0.5, c1, 0.18 * hk)
        g.circle(p.x, p.y, CELL * 0.48).stroke({ color: c2, width: 2, alpha: 0.7 * hk })
      }
    }
    if (k > 0.12 && first('flash')) c.flash(c1, 0.07, 260 * c.factor)
  }

  const linger = (c: HitCtx, k: number): void => {
    // Lingering Composition: a ribbon of stave winds round the singer three times, notes hung on its lines, and
    // closes with a bright chord (the next anthem will last).
    const g = c.glow
    const wind = easeInOut(k / 0.7)
    const fade = fadeOut(k, 0.75)
    const r = CELL * (0.75 - 0.15 * wind)
    const a0 = c.el / 900
    staffArc(g, from, r, a0, a0 + wind * Math.PI * 2 * 0.98, 3.2 * s, c1, 0.8 * fade)
    for (let i = 0; i < 7; i++) {
      const an = a0 + (i / 7) * Math.PI * 2 * wind
      if ((i / 7) > wind) continue
      drawNote(g, { x: from.x + Math.cos(an) * r, y: from.y + Math.sin(an) * r }, 8 * s, i % 2 ? c1 : c2, 0.9 * fade, 0, i % 3 === 0)
    }
    if (k > 0.7) {
      const ck = bell(k, 0.7, 1)
      sparkle(g, { x: from.x, y: from.y - CELL * 0.55 }, CELL * 0.45 * ck, 0xffffff, ck, c.el / 400)
      sparkle(g, { x: from.x, y: from.y - CELL * 0.55 }, CELL * 0.3 * ck, c2, ck, c.el / 400 + 0.4)
      if (first('chord')) {
        c.flash(c1, 0.05, 200 * c.factor)
        for (let i = 0; i < 6; i++) note({ x: from.x, y: from.y - CELL * 0.4 }, Math.cos((i / 6) * Math.PI * 2) * 60, Math.sin((i / 6) * Math.PI * 2) * 60 - 20, 800)
      }
    }
  }

  const rally = (c: HitCtx, k: number): void => {
    // Courageous Advance: a rousing call (rings from the mouth), a gold streak to the ally, and chevrons urging
    // them on (they stride after).
    const g = c.glow
    strum(c, k, 0.25, 'call', c1)
    const tk = clamp((k - 0.15) / 0.3)
    if (tk > 0 && tk < 1) {
      const head = lerp(mouth, to, easeIn(tk))
      const tail = lerp(mouth, to, easeIn(Math.max(0, tk - 0.35)))
      g.moveTo(tail.x, tail.y).lineTo(head.x, head.y).stroke({ color: c1, width: 5 * s, alpha: 0.7, cap: 'round' })
      g.moveTo(tail.x, tail.y).lineTo(head.x, head.y).stroke({ color: 0xffffff, width: 1.6, alpha: 0.9, cap: 'round' })
    }
    if (k > 0.45) {
      const ck = (k - 0.45) / 0.55
      if (first('arrive')) {
        sparks(to, 12, CELL * 1.4)
        c.flash(c1, 0.05, 180 * c.factor)
      }
      for (let i = 0; i < 3; i++) {
        const f = (ck * 1.6 + i / 3) % 1
        const a = bell(f, 0, 1) * fadeOut(k, 0.8)
        const p = { x: to.x + ux * CELL * (0.2 + f * 0.9), y: to.y + uy * CELL * (0.2 + f * 0.9) }
        const w = CELL * 0.28 * s
        g.moveTo(p.x - ux * w * 0.6 + nx * w, p.y - uy * w * 0.6 + ny * w).lineTo(p.x, p.y).lineTo(p.x - ux * w * 0.6 - nx * w, p.y - uy * w * 0.6 - ny * w).stroke({ color: c1, width: 4, alpha: 0.85 * a, cap: 'round', join: 'round' })
      }
      g.circle(to.x, to.y, CELL * 0.5).stroke({ color: c2, width: 2, alpha: 0.6 * bell(k, 0.45, 1) })
    }
  }

  const counter = (c: HitCtx, k: number): void => {
    // Counter Performance: notes stream to the ally and spin into a ring of song; a dark wave of sound beats on it
    // from outside and breaks.
    const g = c.glow
    const selfCast = same
    const tk = selfCast ? 1 : clamp(k / 0.3)
    if (!selfCast && tk < 1 && Math.random() < 0.8) {
      const p = lerp(mouth, to, easeOut(tk))
      note({ x: p.x + nx * rnd(-8, 8), y: p.y + ny * rnd(-8, 8) }, ux * 60, uy * 60 - 10, 400)
    }
    const rk = clamp((k - (selfCast ? 0 : 0.22)) / 0.25)
    const fade = fadeOut(k, 0.8)
    if (rk > 0) {
      const rr = CELL * 0.62
      for (let i = 0; i < 8; i++) {
        const an = (i / 8) * Math.PI * 2 + c.el / 260
        if (i / 8 > rk) continue
        drawNote(g, { x: to.x + Math.cos(an) * rr, y: to.y + Math.sin(an) * rr + 4 }, 8 * s, i % 2 ? c1 : c2, 0.9 * fade, 0, i % 4 === 1)
      }
      g.circle(to.x, to.y, rr).stroke({ color: c1, width: 3, alpha: 0.5 * rk * fade })
    }
    // The wave it turns: from the far side.
    const wk = clamp((k - 0.45) / 0.3)
    const back = ang + Math.PI
    if (wk > 0 && wk < 1) {
      const outward = { x: Math.cos(back + 0.4 * side), y: Math.sin(back + 0.4 * side) }
      const d = CELL * (1.8 - 1.1 * easeIn(wk))
      const centre = { x: to.x - outward.x * -d, y: to.y - outward.y * -d }
      const baseA = Math.atan2(to.y - centre.y, to.x - centre.x)
      for (let i = 0; i < 3; i++) {
        const rr = CELL * (0.35 + i * 0.2)
        const lo = baseA - 0.7
        const hi = baseA + 0.7
        g.moveTo(centre.x + Math.cos(lo) * rr, centre.y + Math.sin(lo) * rr).arc(centre.x, centre.y, rr, lo, hi).stroke({ color: 0x9a4ad0, width: 3, alpha: 0.6 * (1 - wk) })
      }
    }
    if (k > 0.72 && first('break')) {
      const hit = { x: to.x + Math.cos(back + 0.4 * side) * CELL * 0.62, y: to.y + Math.sin(back + 0.4 * side) * CELL * 0.62 }
      sparks(hit, 14, CELL * 1.3, 0xd8b0ff, 450)
      sparkle(g, hit, CELL * 0.3, 0xffffff, 1)
      c.shake(0.08, 150 * c.factor)
    }
  }

  // Telekinetic Projectile: the object picked up beside the caster.
  const pick = { x: from.x + nx * CELL * 0.75 * side - ux * CELL * 0.1, y: from.y + ny * CELL * 0.75 * side - uy * CELL * 0.1 }
  const past = { x: to.x + ux * CELL * 1.6 + nx * CELL * 0.6 * side, y: to.y + uy * CELL * 1.6 + ny * CELL * 0.6 * side }
  const crate = (c: HitCtx, at: P, z: number, rot: number, a: number, aura: number): void => {
    const { glow: g, ground: gr, paint } = c
    const w = CELL * 0.26 * s
    const corners: number[] = []
    for (let i = 0; i < 4; i++) {
      const an = rot + Math.PI / 4 + (i * Math.PI) / 2
      corners.push(at.x + Math.cos(an) * w * 1.41, at.y - z + Math.sin(an) * w * 1.41)
    }
    gr.ellipse(at.x, at.y + 4, w * 1.2 * (1 - z / (CELL * 2)), w * 0.6 * (1 - z / (CELL * 2))).fill({ color: 0x000000, alpha: 0.28 * a })
    if (aura > 0) {
      paint.disc('air', { x: at.x, y: at.y - z }, w * 2.1, c1, 0.16 * aura)
      g.circle(at.x, at.y - z, w * 1.6).stroke({ color: c2, width: 2, alpha: 0.6 * aura })
    }
    gr.poly(corners).fill({ color: 0x7a5530, alpha: a })
    gr.poly(corners).stroke({ color: 0x3a2412, width: 2, alpha: a })
    // Planks and a cross brace.
    gr.moveTo(corners[0], corners[1]).lineTo(corners[4], corners[5]).stroke({ color: 0x4a2f16, width: 2, alpha: a })
    gr.moveTo((corners[0] + corners[2]) / 2, (corners[1] + corners[3]) / 2).lineTo((corners[4] + corners[6]) / 2, (corners[5] + corners[7]) / 2).stroke({ color: 0x9a7448, width: 1.2, alpha: a })
  }
  const hurl = (c: HitCtx, k: number): void => {
    // A loose crate lifts in a violet grip beside the caster, wobbles, and is flung end over end. A hit smashes
    // into splinters; a miss sails past and tumbles across the floor.
    const g = c.glow
    const lift = easeOut(k / 0.3)
    if (k < 0.32) {
      const z = CELL * 0.45 * lift
      const wob = Math.sin(c.el / 45) * 0.15 * lift
      crate(c, { x: pick.x + Math.sin(c.el / 70) * 2, y: pick.y }, z, wob, 1, lift)
      if (Math.random() < 0.5) add('spark', { x: pick.x + rnd(-14, 14), y: pick.y - z + rnd(-14, 14) }, { vy: -30, life: 400, size: 2.2, color: c2 })
      // A thin thread of will from the caster's hand.
      const hand = { x: from.x + nx * CELL * 0.25 * side, y: from.y + ny * CELL * 0.25 * side }
      g.moveTo(hand.x, hand.y).quadraticCurveTo((hand.x + pick.x) / 2 + rnd(-3, 3), (hand.y + pick.y) / 2 - CELL * 0.4, pick.x, pick.y - z).stroke({ color: c1, width: 1.6, alpha: 0.6 * lift })
      if (first('rip')) dust(pick, 6, CELL * 0.5)
      return
    }
    const fk = clamp((k - 0.32) / 0.3)
    const dest = miss ? past : to
    if (fk < 1) {
      const p = lerp(pick, dest, easeIn(fk))
      const z = CELL * 0.45 * (1 - fk) + Math.sin(fk * Math.PI) * CELL * 0.35
      crate(c, p, z, fk * Math.PI * 3.2 * side, 1, 0.6 * (1 - fk))
      // A whoosh trail.
      const tail = lerp(pick, dest, easeIn(Math.max(0, fk - 0.25)))
      if (fk > 0.05) g.moveTo(tail.x, tail.y - z).lineTo(p.x, p.y - z).stroke({ color: c2, width: 3, alpha: 0.35, cap: 'round' })
      return
    }
    if (miss) {
      // Lands past it and skids, then lies there.
      const sk = clamp((k - 0.62) / 0.25)
      const p = lerp(past, { x: past.x + ux * CELL * 0.6, y: past.y + uy * CELL * 0.6 }, easeOut(sk))
      crate(c, p, 0, Math.PI * 3.2 * side + sk * 1.3 * side, fadeOut(k, 0.85), 0)
      if (first('thud')) {
        dust(past, 10, CELL * 1.2, ang, 1.4)
        c.shake(0.08, 140 * c.factor)
      }
      return
    }
    if (first('smash')) {
      const n = crit ? 22 : 14
      for (let i = 0; i < n; i++) {
        const a = ang + rnd(-1.4, 1.4)
        const sp = CELL * rnd(1.2, 3.4) * (crit ? 1.3 : 1)
        add('chip', to, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(500, 900), size: rnd(4, 9), color: Math.random() < 0.6 ? 0x7a5530 : 0x9a7448, spin: rnd(-14, 14), low: true })
      }
      dust(to, crit ? 16 : 10, CELL * 1.6)
      sparks(to, crit ? 18 : 10, CELL * 1.8, c2, 420)
      c.shake(crit ? 0.4 : 0.22, (crit ? 380 : 220) * c.factor)
      if (crit) c.flash(0xffffff, 0.15, 220 * c.factor)
    }
    const ik = bell(k, 0.62, 0.9)
    sparkle(g, to, CELL * 0.55 * ik * s, 0xffffff, ik, ang)
    g.circle(to.x, to.y, CELL * (0.3 + 0.5 * clamp((k - 0.62) / 0.3))).stroke({ color: c1, width: 3, alpha: 0.7 * ik })
  }

  const inspire = (c: HitCtx, k: number): void => {
    // Bardic Inspiration: a bright strum, then a ribbon of stave streams in an arc to the ally with notes riding
    // it; the notes spiral round them three times and close in a golden chord that settles over their head.
    const g = c.glow
    strum(c, k, 0.22, 'strum', c1)
    // the ribbon: a curved stave from the bard to the ally, its head racing ahead
    const tk = clamp((k - 0.12) / 0.35)
    const bend = { x: (mouth.x + to.x) / 2 + nx * CELL * 0.9 * side, y: (mouth.y + to.y) / 2 + ny * CELL * 0.9 * side }
    const at = (t: number): P => {
      const u = 1 - t
      return { x: u * u * mouth.x + 2 * u * t * bend.x + t * t * to.x, y: u * u * mouth.y + 2 * u * t * bend.y + t * t * to.y }
    }
    const rib = fadeOut(k, 0.6)
    if (tk > 0 && !same) {
      const head = easeOut(tk)
      const tail = Math.max(0, head - 0.55)
      for (let line = -1; line <= 1; line++) {
        const off = line * 3.2 * s
        let started = false
        for (let i = 0; i <= 16; i++) {
          const t = tail + (head - tail) * (i / 16)
          const p = at(t)
          const q = at(Math.min(1, t + 0.02))
          const d = Math.hypot(q.x - p.x, q.y - p.y) || 1
          const px = p.x - ((q.y - p.y) / d) * off
          const py = p.y + ((q.x - p.x) / d) * off
          if (!started) g.moveTo(px, py)
          else g.lineTo(px, py)
          started = true
        }
        g.stroke({ color: line ? c1 : c2, width: line ? 1.6 : 2.4, alpha: 0.85 * rib, cap: 'round' })
      }
      for (let i = 0; i < 4; i++) {
        const t = tail + (head - tail) * ((i + 0.5) / 4)
        drawNote(g, at(t), 10 * s, i % 2 ? c1 : c2, 0.95 * rib, Math.sin(c.el / 160 + i) * 0.3, i === 1)
      }
      if (Math.random() < 0.6) add('spark', at(head), { vx: rnd(-20, 20), vy: rnd(-40, -10), life: 450, size: 2.4, color: c2 })
    }
    // the swirl round the ally
    const sk = clamp((k - 0.42) / 0.4)
    if (sk > 0) {
      const r = CELL * (0.85 - 0.3 * easeInOut(sk))
      const a0 = c.el / 260
      const fade = fadeOut(k, 0.85)
      staffArc(g, to, r, a0, a0 + Math.PI * 1.6, 2.8 * s, c1, 0.6 * fade)
      for (let i = 0; i < 5; i++) {
        const an = a0 + (i / 5) * Math.PI * 2
        drawNote(g, { x: to.x + Math.cos(an) * r, y: to.y + Math.sin(an) * r * 0.85 }, 9 * s, i % 2 ? c1 : c2, 0.9 * fade, 0, i % 2 === 0)
      }
      c.paint.disc('air', to, CELL * 0.5, c1, 0.14 * bell(k, 0.42, 1))
      if (first('arrive')) {
        sparks(to, 12, CELL * 1.3, c2, 420)
        for (let j = 0; j < 3; j++) note({ x: to.x + rnd(-10, 10), y: to.y - CELL * 0.2 }, rnd(-20, 20), rnd(-60, -35), rnd(800, 1100), j ? c1 : c2)
      }
    }
    // the chord settles: a sparkle over the head
    if (k > 0.78) {
      const ck = bell(k, 0.78, 1)
      sparkle(g, { x: to.x, y: to.y - CELL * 0.6 }, CELL * 0.42 * ck, 0xffffff, ck, c.el / 400)
      sparkle(g, { x: to.x, y: to.y - CELL * 0.6 }, CELL * 0.28 * ck, c2, ck, c.el / 400 + 0.4)
      if (first('chord')) c.flash(c1, 0.05, 200 * c.factor)
    }
  }

  const daze = (c: HitCtx, k: number): void => {
    // Daze: a ripple of violet thought crosses to the creature and its head spins with little stars (a critical
    // failure: stunned, more stars and a jolt). A save shakes it off: the stars pop.
    const g = c.glow
    const tk = clamp(k / 0.3)
    if (tk < 1) {
      const pts: number[] = []
      for (let i = 0; i <= 18; i++) {
        const f = (i / 18) * tk
        const p = lerp(mouth, to, f)
        const w = Math.sin(f * 20 - c.el / 30) * 5 * (1 - f * 0.5)
        pts.push(p.x + nx * w, p.y + ny * w)
      }
      g.moveTo(pts[0], pts[1])
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
      g.stroke({ color: c1, width: 2.2, alpha: 0.85, cap: 'round' })
    }
    if (k < 0.28) return
    const hk = (k - 0.28) / 0.72
    const head = { x: to.x, y: to.y - CELL * 0.35 }
    const n = crit ? 6 : 4
    const life = miss ? 0.35 : 1
    const fade = miss ? clamp(1 - hk / 0.35) : fadeOut(hk, 0.8)
    if (first('jolt')) {
      sparkle(g, head, CELL * 0.4, 0xffffff, 1)
      if (crit) {
        c.shake(0.2, 200 * c.factor)
        c.flash(c1, 0.08, 200 * c.factor)
      }
    }
    if (hk < life) {
      for (let i = 0; i < n; i++) {
        const an = (i / n) * Math.PI * 2 + c.el / 180
        const p = { x: head.x + Math.cos(an) * CELL * 0.32 * s, y: head.y + Math.sin(an) * CELL * 0.13 * s }
        sparkle(g, p, 8.5 * s * (Math.sin(an) > 0 ? 1.1 : 0.8), i % 2 ? c2 : 0xfff3c0, fade, c.el / 120)
      }
      // A spiral on the creature (dizzy).
      const pts: number[] = []
      for (let i = 0; i <= 24; i++) {
        const f = i / 24
        const an = f * Math.PI * 4 + c.el / 160
        pts.push(to.x + Math.cos(an) * f * CELL * 0.3, to.y + Math.sin(an) * f * CELL * 0.3)
      }
      g.moveTo(pts[0], pts[1])
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
      g.stroke({ color: c1, width: 1.6, alpha: 0.6 * fade })
    }
    if (miss && hk > 0.35 && first('pop')) sparks(head, 10, CELL, c2, 350)
  }

  const command = (c: HitCtx, k: number): void => {
    // Command: a shouted word, arcs of sound flying at the creature, and a gold sign slams down on it (it must
    // obey). A save: the arcs shatter against it.
    const g = c.glow
    for (let i = 0; i < 3; i++) {
      const tk = clamp((k - i * 0.07) / 0.32)
      if (tk <= 0 || tk >= 1) continue
      const p = lerp(mouth, to, easeIn(tk) * (miss ? 0.85 : 1))
      const rr = CELL * (0.2 + 0.35 * tk)
      g.moveTo(p.x + Math.cos(ang - 0.8) * rr, p.y + Math.sin(ang - 0.8) * rr).arc(p.x, p.y, rr, ang - 0.8, ang + 0.8).stroke({ color: c1, width: 4 * s, alpha: 0.85 * (1 - tk * 0.3), cap: 'round' })
    }
    if (first('shout')) for (let i = 0; i < 6; i++) add('spark', mouth, { vx: ux * rnd(60, 140) + nx * rnd(-50, 50), vy: uy * rnd(60, 140) + ny * rnd(-50, 50), life: 300, size: 2.4, color: c2 })
    if (k < 0.4) return
    const hk = (k - 0.4) / 0.6
    if (miss) {
      if (first('shatter')) {
        const p = lerp(mouth, to, 0.85)
        sparks(p, 16, CELL * 1.5, c1, 420)
        c.shake(0.06, 120 * c.factor)
      }
      return
    }
    // The sign: a gold "!" over a ring, slammed down.
    const drop = easeIn(clamp(hk / 0.25))
    const fade = fadeOut(hk, 0.75)
    const top = { x: to.x, y: to.y - CELL * (1.2 - 0.85 * drop) }
    const h = CELL * 0.32 * s
    g.moveTo(top.x, top.y - h).lineTo(top.x, top.y + h * 0.35).stroke({ color: c1, width: 7 * s, alpha: fade, cap: 'round' })
    g.moveTo(top.x, top.y - h).lineTo(top.x, top.y + h * 0.35).stroke({ color: 0xffffff, width: 2.4, alpha: fade, cap: 'round' })
    c.paint.disc('air', { x: top.x, y: top.y + h * 0.85 }, 4.5 * s, c1, fade)
    if (drop >= 1 && first('slam')) {
      c.shake(crit ? 0.28 : 0.15, 200 * c.factor)
      c.flash(c1, crit ? 0.1 : 0.05, 200 * c.factor)
      dust(to, 8, CELL * 1.1)
    }
    if (drop >= 1) {
      const rk = clamp((hk - 0.25) / 0.5)
      g.circle(to.x, to.y, CELL * (0.35 + 0.45 * easeOut(rk))).stroke({ color: c1, width: 4 * (1 - rk) + 0.5, alpha: 0.8 * (1 - rk) })
      if (crit) g.circle(to.x, to.y, CELL * (0.5 + 0.6 * easeOut(rk))).stroke({ color: c2, width: 2, alpha: 0.6 * (1 - rk) })
    }
  }

  // Fear: tendrils of shadow, set once.
  const tendrils = Array.from({ length: crit ? 9 : 7 }, (_, i) => ({ a: (i / (crit ? 9 : 7)) * Math.PI * 2 + rnd(-0.25, 0.25), curl: rnd(0.8, 1.6) * (Math.random() < 0.5 ? 1 : -1), len: rnd(0.8, 1.1) }))
  const fear = (c: HitCtx, k: number): void => {
    // Fear: a whisper crosses to the creature; the ground under it goes black and shadow tendrils rise and close
    // round it while it shivers (pale eyes blink in the dark behind). A save: the tendrils recoil and melt.
    const g = c.glow
    const gr = c.ground
    const wk = clamp(k / 0.25)
    if (wk < 1) {
      for (let i = 0; i < 2; i++) {
        const p = lerp(mouth, to, easeOut(clamp(wk - i * 0.15)))
        c.floor.circle(p.x, p.y, 6 * s).fill({ color: SHADOW, alpha: 0.4 })
        c.paint.disc('air', p, 3, c2, 0.6)
      }
    }
    if (k < 0.2) return
    const fk = (k - 0.2) / 0.8
    const pool = easeOut(fk / 0.3) * fadeOut(fk, 0.8)
    c.floor.circle(to.x, to.y, CELL * 0.95 * s * pool).fill({ color: SHADOW, alpha: 0.55 * pool })
    c.floor.circle(to.x, to.y, CELL * 0.6 * s * pool).fill({ color: SHADOW, alpha: 0.35 * pool })
    const grow = miss ? bell(fk, 0, 0.6) * 0.6 : easeOut(clamp((fk - 0.1) / 0.45))
    const fade = miss ? 1 : fadeOut(fk, 0.8)
    for (const t of tendrils) {
      const base = { x: to.x + Math.cos(t.a) * CELL * 0.95 * s, y: to.y + Math.sin(t.a) * CELL * 0.95 * s }
      const pts: number[] = []
      const N = 12
      for (let i = 0; i <= N; i++) {
        const f = (i / N) * grow * t.len
        const r = CELL * 0.95 * s * (1 - f * 0.62)
        const an = t.a + Math.sin(f * Math.PI) * 0.6 * t.curl + Math.sin(c.el / 200 + t.a) * 0.08
        pts.push(to.x + Math.cos(an) * r, to.y + Math.sin(an) * r)
      }
      if (grow < 0.03) continue
      for (let i = 2; i < pts.length; i += 2) {
        const w = 7 * s * (1 - i / pts.length) + 1
        gr.moveTo(pts[i - 2], pts[i - 1]).lineTo(pts[i], pts[i + 1]).stroke({ color: SHADOW, width: w, alpha: 0.8 * fade, cap: 'round' })
      }
      g.moveTo(base.x, base.y)
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
      g.stroke({ color: c1, width: 1.2, alpha: 0.4 * fade })
    }
    if (!miss) {
      // The creature shivers: jittering outlines.
      const sh = bell(fk, 0.3, 1)
      for (let i = 0; i < 3; i++) g.circle(to.x + rnd(-3, 3) * sh, to.y + rnd(-3, 3) * sh, CELL * 0.42).stroke({ color: c2, width: 1.2, alpha: 0.35 * sh })
      // Eyes in the dark, behind it.
      const eyes = bell(fk, 0.35, 0.85)
      if (eyes > 0) {
        const e = { x: to.x - ux * CELL * 0.75, y: to.y - uy * CELL * 0.75 - CELL * 0.15 }
        const blink = Math.abs(Math.sin(c.el / 160)) > 0.15 ? 1 : 0.2
        oval(g, { x: e.x - 7, y: e.y }, 4.5, 1.6 * blink, 0.2, 0xe8d8ff, 0.9 * eyes)
        oval(g, { x: e.x + 7, y: e.y }, 4.5, 1.6 * blink, -0.2, 0xe8d8ff, 0.9 * eyes)
      }
      if (fk > 0.4 && first('grip')) c.shake(crit ? 0.2 : 0.1, 250 * c.factor)
    } else if (fk > 0.35 && first('melt')) {
      for (let i = 0; i < 10; i++) add('smoke', { x: to.x + rnd(-CELL * 0.6, CELL * 0.6), y: to.y + rnd(-CELL * 0.6, CELL * 0.6) }, { life: 700, size: 6, color: SHADOW, low: true, vy: -20 })
    }
  }

  const invective = (c: HitCtx, k: number): void => {
    // Blistering Invective: a torrent of curses (#@!*%) spews from the mouth, catching fire as it goes, and bursts
    // over the creature in flame (it keeps burning). A save: the words gutter into smoke short of it.
    const g = c.glow
    const spew = k < 0.5
    const stop = miss ? 0.75 : 1
    if (spew && Math.random() < 0.95) {
      for (let j = 0; j < (crit ? 2 : 1); j++) {
        const sp = Math.max(dist, CELL) * rnd(1.9, 2.4)
        const a = ang + rnd(-0.14, 0.14)
        add('grawlix', mouth, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: ((Math.max(dist, CELL) * stop) / sp) * 1000, size: rnd(11, 15) * s, color: c1, spin: rnd(-6, 6), sway: 0 })
      }
    }
    // Words in flight heat up: colour shifts from hot red to fire, embers fall off.
    for (const p of floaters) {
      if (p.kind !== 'grawlix') continue
      const t = p.age / p.life
      p.color = mixColor(c1, FIRE[1], clamp(t * 1.4))
      if (Math.random() < 0.25) add('ember', { x: p.x, y: p.y }, { vx: rnd(-20, 20), vy: rnd(-30, 0), life: 400, size: rnd(1.5, 2.6), color: FIRE[Math.floor(rnd(0, 3))] })
      if (miss && t > 0.85 && Math.random() < 0.4) add('smoke', { x: p.x, y: p.y }, { life: 600, size: 5, color: 0x3a3530, low: true, vy: -25 })
    }
    if (miss) return
    if (k > 0.18) {
      const bk = clamp((k - 0.18) / 0.7)
      const heat = bell(bk, 0, 1)
      c.paint.disc('air', to, CELL * 0.6 * s, FIRE[0], 0.22 * heat)
      // Tongues of flame licking up round it.
      for (let i = 0; i < (crit ? 9 : 6); i++) {
        const an = (i / (crit ? 9 : 6)) * Math.PI * 2 + c.el / 400
        const base = { x: to.x + Math.cos(an) * CELL * 0.32, y: to.y + Math.sin(an) * CELL * 0.32 }
        const h = CELL * (0.35 + 0.2 * Math.sin(c.el / 70 + i)) * heat * s
        g.poly([base.x - 5, base.y, base.x + 5, base.y, base.x + Math.sin(c.el / 90 + i) * 4, base.y - h]).fill({ color: FIRE[i % 3], alpha: 0.85 * heat })
      }
      if (Math.random() < 0.6 * heat) add('ember', { x: to.x + rnd(-14, 14), y: to.y + rnd(-10, 10) }, { vx: rnd(-25, 25), vy: rnd(-70, -30), life: 600, size: rnd(1.6, 3), color: FIRE[Math.floor(rnd(0, 3))] })
      if (first('catch')) {
        c.flash(FIRE[0], crit ? 0.12 : 0.07, 220 * c.factor)
        c.shake(crit ? 0.2 : 0.1, 200 * c.factor)
      }
    }
  }

  const laugh = (c: HitCtx, k: number): void => {
    // Laughing Fit: a tickling ribbon of pink-gold curls over, and "ha"s bubble up off the creature as it shakes
    // with laughter (a critical failure: it falls about, a thump of dust). A save: one or two snorts, then nothing.
    const g = c.glow
    const tk = clamp(k / 0.3)
    if (tk < 1) {
      const pts: number[] = []
      for (let i = 0; i <= 22; i++) {
        const f = (i / 22) * tk
        const p = lerp(mouth, to, f)
        const loop = Math.sin(f * 18) * CELL * 0.12
        pts.push(p.x + nx * loop + ux * Math.cos(f * 18) * 4, p.y + ny * loop + uy * Math.cos(f * 18) * 4)
      }
      g.moveTo(pts[0], pts[1])
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
      g.stroke({ color: c1, width: 2.4, alpha: 0.85, cap: 'round' })
    }
    if (k < 0.28) return
    const hk = (k - 0.28) / 0.72
    const rate = miss ? (hk < 0.3 ? 0.15 : 0) : (crit ? 0.6 : 0.4) * (1 - hk)
    if (Math.random() < rate) add('ha', { x: to.x + rnd(-CELL * 0.3, CELL * 0.3), y: to.y - CELL * 0.2 }, { vx: rnd(-25, 25), vy: rnd(-90, -50), life: rnd(700, 1000), size: rnd(13, 18) * s, color: Math.random() < 0.6 ? c1 : c2, sway: rnd(10, 20) })
    if (!miss) {
      const shakeK = bell(hk, 0, 0.9)
      const off = Math.sin(c.el / 35) * 3 * shakeK
      g.circle(to.x + off, to.y, CELL * 0.44).stroke({ color: c1, width: 2, alpha: 0.5 * shakeK })
      g.circle(to.x - off, to.y + 1, CELL * 0.4).stroke({ color: c2, width: 1.2, alpha: 0.4 * shakeK })
      if (first('giggle')) sparks(to, 8, CELL * 0.8, c2, 400)
      if (crit && hk > 0.45 && first('fall')) {
        dust({ x: to.x, y: to.y + CELL * 0.15 }, 14, CELL * 1.3)
        c.shake(0.18, 220 * c.factor)
      }
    }
  }

  const soothe = (c: HitCtx, k: number): void => {
    // Soothe: a lullaby; soft notes drift over to the ally on a slow wave, circle them once and melt into a calm
    // glow; little crosses of healing rise.
    const g = c.glow
    const selfCast = same
    for (let i = 0; i < 6; i++) {
      const tk = clamp((k - i * 0.06) / 0.5)
      if (tk <= 0) continue
      let p: P
      if (tk < 0.7 && !selfCast) {
        const f = easeInOut(tk / 0.7)
        const base = lerp(mouth, to, f)
        const w = Math.sin(f * Math.PI * 2 + i) * CELL * 0.25
        p = { x: base.x + nx * w, y: base.y + ny * w - Math.sin(f * Math.PI) * CELL * 0.2 }
      } else {
        const wk = selfCast ? tk : (tk - 0.7) / 0.3
        const an = (i / 6) * Math.PI * 2 + wk * Math.PI * 1.6
        const rr = CELL * 0.55 * (1 - 0.6 * wk)
        p = { x: to.x + Math.cos(an) * rr, y: to.y + Math.sin(an) * rr * 0.8 - CELL * 0.1 }
      }
      const a = tk < 1 ? 0.9 : 0
      drawNote(g, p, 11 * s, i % 2 ? c1 : c2, a, Math.sin(c.el / 300 + i) * 0.3)
    }
    const hk = bell(k, 0.5, 1)
    if (hk > 0) {
      c.paint.disc('air', to, CELL * 0.7, c1, 0.15 * hk)
      c.paint.disc('air', to, CELL * 0.42, c2, 0.2 * hk)
      for (let i = 0; i < 6; i++) {
        const ph = ((k - 0.5) * 2.4 + i / 6) % 1
        const p = { x: to.x + Math.sin(i * 2.4) * CELL * 0.35, y: to.y + CELL * 0.2 - ph * CELL * 0.9 }
        const sz = 3.5 * Math.sin(Math.PI * ph)
        g.moveTo(p.x - sz, p.y).lineTo(p.x + sz, p.y).stroke({ color: 0xffffff, width: 1.6, alpha: 0.85 * hk })
        g.moveTo(p.x, p.y - sz).lineTo(p.x, p.y + sz).stroke({ color: 0xffffff, width: 1.6, alpha: 0.85 * hk })
      }
      if (first('calm')) c.flash(c1, 0.04, 260 * c.factor)
    }
  }

  const bless = (c: HitCtx, k: number): void => {
    // Bless: a ring of golden runes spreads out to the edge of the emanation and settles; motes rise inside and
    // every ally it touches glints.
    const g = c.glow
    const grow = easeOut(k / 0.5)
    const r = R * grow
    const fade = fadeOut(k, 0.75)
    g.circle(from.x, from.y, r).stroke({ color: c1, width: 5 * s, alpha: 0.6 * fade })
    g.circle(from.x, from.y, Math.max(1, r - 8)).stroke({ color: c2, width: 1.2, alpha: 0.6 * fade })
    // Rune ticks round the ring.
    for (let i = 0; i < 24; i++) {
      const an = (i / 24) * Math.PI * 2 + c.el / 1400
      const a = 0.8 * fade
      const p0 = { x: from.x + Math.cos(an) * (r - 4), y: from.y + Math.sin(an) * (r - 4) }
      const p1 = { x: from.x + Math.cos(an) * (r - 12), y: from.y + Math.sin(an) * (r - 12) }
      if (r > 16) g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ color: c2, width: 2, alpha: a })
    }
    c.floor.circle(from.x, from.y, Math.max(1, r)).fill({ color: c1, alpha: 0.08 * fade })
    if (Math.random() < 0.8 * fade) {
      const an = rnd(0, Math.PI * 2)
      const rr = Math.sqrt(Math.random()) * r
      add('spark', { x: from.x + Math.cos(an) * rr, y: from.y + Math.sin(an) * rr }, { vy: -50, life: 700, size: 2.2, color: c2 })
    }
    for (const [i, p] of [from, ...others].entries()) {
      const d = Math.hypot(p.x - from.x, p.y - from.y)
      if (r >= d - 2 && first(`b${i}`)) {
        sparkle(g, { x: p.x, y: p.y - CELL * 0.35 }, CELL * 0.3, 0xffffff, 1)
        for (let j = 0; j < 5; j++) add('star', { x: p.x + rnd(-12, 12), y: p.y - CELL * 0.2 }, { vy: rnd(-60, -30), life: 700, size: 4, color: c1, spin: 4 })
      }
    }
    if (k > 0.05 && first('flash')) c.flash(c1, 0.06, 240 * c.factor)
  }

  const goblin = (c: HitCtx, k: number): void => {
    // Goblin Song: jagged, off-key notes hop and bounce at the creature (each target), which wobbles with a dizzy
    // scribble over its head. A failure: the notes fall flat on the floor and splat.
    const g = c.glow
    const targets = [to, ...others]
    for (const [ti, tg] of targets.entries()) {
      for (let i = 0; i < 4; i++) {
        const tk = clamp((k - i * 0.07 - ti * 0.05) / 0.45)
        if (tk <= 0 || tk >= 1) continue
        const end = miss ? lerp(mouth, tg, 0.7) : tg
        const base = lerp(mouth, end, tk)
        const hops = 3
        const hop = Math.abs(Math.sin(tk * Math.PI * hops)) * CELL * 0.45 * (miss ? 1 - tk : 1)
        const p = { x: base.x + rnd(-1.5, 1.5), y: base.y - hop }
        c.floor.ellipse(base.x, base.y + 3, 5, 2).fill({ color: 0x000000, alpha: 0.18 })
        drawNote(g, p, 12 * s, i % 2 ? c1 : c2, 0.95, Math.sin(c.el / 50 + i) * 0.6, i === 2)
      }
      if (miss) {
        if (k > 0.5 && first(`flat${ti}`)) {
          const p = lerp(mouth, tg, 0.7)
          dust(p, 5, CELL * 0.4)
          for (let j = 0; j < 4; j++) add('note', { x: p.x + rnd(-10, 10), y: p.y }, { life: 450, size: 8, color: mixColor(c1, 0x555555, 0.5), v: 1.4, vy: 10 })
        }
        continue
      }
      if (k > 0.5) {
        const hk = bell(k, 0.5, 1)
        const head = { x: tg.x, y: tg.y - CELL * 0.45 }
        const pts: number[] = []
        for (let j = 0; j <= 30; j++) {
          const f = j / 30
          const an = f * Math.PI * 6 + c.el / 90
          const rr = 6 + Math.sin(f * 37) * 3
          pts.push(head.x + Math.cos(an) * rr + (f - 0.5) * 14, head.y + Math.sin(an) * rr * 0.55)
        }
        g.moveTo(pts[0], pts[1])
        for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j + 1])
        g.stroke({ color: c1, width: 1.6, alpha: 0.85 * hk })
        const wob = Math.sin(c.el / 60) * 3 * hk
        g.circle(tg.x + wob, tg.y, CELL * 0.43).stroke({ color: c2, width: 1.4, alpha: 0.4 * hk })
        if (first(`sour${ti}`)) sparks(tg, 6, CELL * 0.7, c1, 350)
      }
    }
  }

  const quip = (c: HitCtx, k: number): void => {
    // Bon Mot: a quick barbed remark (a white speech bubble) darts across and pops on the creature with a sting.
    // A critical failure: it droops halfway and falls flat at the speaker's feet.
    const g = c.glow
    const tk = clamp(k / 0.35)
    const end = miss ? lerp(mouth, to, 0.5) : to
    const bubble = (p: P, r: number, a: number): void => {
      c.paint.disc('air', p, r, c2, 0.9 * a)
      g.poly([p.x - ux * r * 0.6 + nx * r * 0.4, p.y - uy * r * 0.6 + ny * r * 0.4, p.x - ux * r * 1.6, p.y - uy * r * 1.6, p.x - ux * r * 0.3 - nx * r * 0.5, p.y - uy * r * 0.3 - ny * r * 0.5]).fill({ color: c2, alpha: 0.9 * a })
      for (let i = 0; i < 3; i++) c.paint.disc('air', { x: p.x + (i - 1) * r * 0.42, y: p.y }, r * 0.12, c1, a)
    }
    if (tk < 1) {
      const p = lerp(mouth, end, easeIn(tk))
      const drop = miss ? Math.max(0, tk - 0.6) * CELL * 0.8 : 0
      bubble({ x: p.x, y: p.y + drop }, 12 * s, 1)
      const tail = lerp(mouth, end, easeIn(Math.max(0, tk - 0.3)))
      if (tk > 0.1) g.moveTo(tail.x, tail.y).lineTo(p.x, p.y + drop).stroke({ color: c1, width: 2, alpha: 0.5, cap: 'round' })
      return
    }
    if (miss) {
      const fk = clamp((k - 0.35) / 0.4)
      const p = lerp(lerp(mouth, to, 0.5), { x: from.x + ux * CELL * 0.4, y: from.y + uy * CELL * 0.4 + CELL * 0.3 }, easeIn(fk))
      bubble(p, 9 * s * (1 - fk * 0.5), 1 - fk)
      if (fk >= 1 && first('flop')) dust(p, 4, CELL * 0.3)
      return
    }
    if (first('pop')) {
      sparks(to, 12, CELL * 1.3, c2, 380)
      c.shake(0.06, 120 * c.factor)
    }
    const pk = bell(k, 0.35, 0.75)
    sparkle(g, { x: to.x - ux * CELL * 0.25, y: to.y - uy * CELL * 0.25 }, CELL * 0.35 * pk, 0xffffff, pk, 0.3)
    for (let i = 0; i < 3; i++) {
      const an = ang + Math.PI + (i - 1) * 0.6
      const a = bell(k, 0.4, 0.9)
      const p0 = { x: to.x + Math.cos(an) * CELL * 0.45, y: to.y + Math.sin(an) * CELL * 0.45 }
      const p1 = { x: to.x + Math.cos(an) * CELL * 0.75, y: to.y + Math.sin(an) * CELL * 0.75 }
      g.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).stroke({ color: c1, width: 2.4, alpha: a, cap: 'round' })
    }
    // A little swirl of distraction over its head.
    const sk = bell(k, 0.45, 1)
    const head = { x: to.x, y: to.y - CELL * 0.45 }
    if (sk > 0) {
      const pts: number[] = []
      for (let j = 0; j <= 16; j++) {
        const f = j / 16
        const an = f * Math.PI * 3 + c.el / 120
        pts.push(head.x + Math.cos(an) * 7 * f, head.y + Math.sin(an) * 4 * f)
      }
      g.moveTo(pts[0], pts[1])
      for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j + 1])
      g.stroke({ color: c1, width: 1.6, alpha: 0.85 * sk })
    }
  }

  const figment = (c: HitCtx, k: number): void => {
    // Figment: a shimmer at the spot, then a crude see-through shape flickers into being (a figure), holds, and
    // thins away (it stays as long as it is sustained; this shows it appearing).
    const g = c.glow
    const tk = clamp(k / 0.25)
    if (tk < 1) {
      const p = lerp(mouth, to, easeOut(tk))
      sparkle(g, p, 6, c2, 0.9, c.el / 100)
    }
    if (k < 0.2) return
    const fk = (k - 0.2) / 0.8
    const on = easeOut(fk / 0.3) * fadeOut(fk, 0.8)
    const flick = Math.random() < 0.12 ? 0.35 : 1
    const a = on * flick
    // A column of shimmer.
    for (let i = 0; i < 5; i++) {
      const y = to.y + CELL * 0.4 - ((c.el / 6 + i * 18) % (CELL * 0.9))
      g.moveTo(to.x - CELL * 0.35, y).lineTo(to.x + CELL * 0.35, y).stroke({ color: c2, width: 1, alpha: 0.35 * a })
    }
    // The figure from above: shoulders, head.
    oval(g, { x: to.x, y: to.y + 2 }, CELL * 0.32, CELL * 0.18, 0, c1, 0.35 * a)
    c.paint.disc('air', { x: to.x, y: to.y - 2 }, CELL * 0.14, c1, 0.45 * a)
    g.circle(to.x, to.y - 2, CELL * 0.14).stroke({ color: c2, width: 1.4, alpha: 0.7 * a })
    g.circle(to.x, to.y, CELL * 0.45).stroke({ color: c2, width: 1.2, alpha: 0.45 * a })
    if (first('appear')) sparks(to, 10, CELL * 0.8, c2, 450)
  }

  const bullhorn = (c: HitCtx, k: number): void => {
    // Bullhorn: the voice carries, rings of sound widening from the mouth.
    const g = c.glow
    for (let i = 0; i < 4; i++) {
      const rk = clamp((k - i * 0.12) / 0.55)
      if (rk <= 0 || rk >= 1) continue
      const rr = CELL * (0.3 + 2.2 * rk) * s
      g.moveTo(mouth.x + Math.cos(ang - 0.6) * rr, mouth.y + Math.sin(ang - 0.6) * rr).arc(mouth.x, mouth.y, rr, ang - 0.6, ang + 0.6).stroke({ color: c1, width: 4 * (1 - rk) + 1, alpha: 0.8 * (1 - rk), cap: 'round' })
    }
  }

  const quicken = (c: HitCtx, k: number): void => {
    // Haste: a racing allegro, notes tumbling over each other to the ally, then a golden whirl spins round it, speed
    // lines streaking off it, and a bright snap.
    const g = c.glow
    const fly = clamp(k / 0.35)
    if (fly < 1 && Math.random() < 0.85) {
      const p = lerp(mouth, to, easeIn(fly))
      note({ x: p.x + nx * rnd(-8, 8), y: p.y + ny * rnd(-8, 8) }, ux * CELL * 6, uy * CELL * 6, 260, Math.random() < 0.5 ? c1 : c2, 10 * s)
    }
    if (fly < 1) {
      const a0 = lerp(mouth, to, Math.max(0, easeIn(fly) - 0.2))
      const a1 = lerp(mouth, to, easeIn(fly))
      if (Math.hypot(a1.x - a0.x, a1.y - a0.y) > 1) g.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y).stroke({ color: c2, width: 2.5, alpha: 0.7, cap: 'round' })
    }
    const wk = clamp((k - 0.3) / 0.6)
    if (wk > 0 && wk < 1) {
      const fade = wk < 0.75 ? 1 : (1 - wk) / 0.25
      const spin = c.el / 45
      for (let i = 0; i < 3; i++) {
        const a = spin + (i / 3) * Math.PI * 2
        const rr = CELL * (0.75 - 0.15 * easeOut(wk))
        g.moveTo(to.x + Math.cos(a) * rr, to.y + Math.sin(a) * rr).arc(to.x, to.y, rr, a, a + 1.4).stroke({ color: i ? c1 : c2, width: 3, alpha: 0.85 * fade, cap: 'round' })
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + spin * 0.3
        const r0 = CELL * (0.6 + ((c.el / 160 + i * 0.37) % 1) * 0.7)
        g.moveTo(to.x + Math.cos(a) * r0, to.y + Math.sin(a) * r0).lineTo(to.x + Math.cos(a) * (r0 + CELL * 0.3), to.y + Math.sin(a) * (r0 + CELL * 0.3)).stroke({ color: c2, width: 2, alpha: 0.7 * fade })
      }
      c.paint.disc('air', to, CELL * 0.6, c1, 0.12 * fade)
    }
    if (k > 0.82 && first('snap')) {
      sparks(to, 16, CELL * 2.2)
      c.flash(c1, 0.06, 160 * c.factor)
    }
  }

  const slow = (c: HitCtx, k: number): void => {
    // Slow: a few heavy, dragging notes sink onto the creature; a ghostly clock face forms round it, its hand crawling,
    // and the ripples round it spread slower and slower. A save shrugs it off: the clock cracks and fades.
    const g = c.glow
    const gr = c.ground
    if (k < 0.4 && Math.random() < 0.25) {
      const p = lerp(mouth, to, rnd(0.2, 0.9))
      note({ x: p.x, y: p.y - CELL * 0.6 }, (to.x - p.x) * 0.6, (to.y - p.y) * 0.6 + CELL * 0.4, 900, Math.random() < 0.5 ? c1 : 0x4a5a80, 15 * s)
    }
    const ck = clamp((k - 0.25) / 0.3)
    const fade = miss ? bell(k, 0.25, 0.7) : k < 0.85 ? 1 : (1 - k) / 0.15
    if (ck > 0 && fade > 0) {
      const R = CELL * 0.8
      c.floor.circle(to.x, to.y, R).fill({ color: 0x1a2236, alpha: 0.18 * fade * ck })
      g.circle(to.x, to.y, R).stroke({ color: c1, width: 2.5, alpha: 0.75 * fade * ck })
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        const r0 = R * (i % 3 === 0 ? 0.78 : 0.86)
        g.moveTo(to.x + Math.cos(a) * r0, to.y + Math.sin(a) * r0).lineTo(to.x + Math.cos(a) * R * 0.95, to.y + Math.sin(a) * R * 0.95).stroke({ color: c2, width: 1.5, alpha: 0.7 * fade * ck })
      }
      // The hand crawls, slower and slower.
      const ha = -Math.PI / 2 + Math.sqrt(clamp((k - 0.3) / 0.7)) * Math.PI * 0.9
      g.moveTo(to.x, to.y).lineTo(to.x + Math.cos(ha) * R * 0.7, to.y + Math.sin(ha) * R * 0.7).stroke({ color: c2, width: 2.5, alpha: 0.9 * fade, cap: 'round' })
      c.paint.disc('air', to, 2.5, c2, 0.9 * fade)
      if (miss && k > 0.5) {
        // Cracked: a jagged line across the face.
        g.moveTo(to.x - R * 0.7, to.y - R * 0.3).lineTo(to.x - R * 0.1, to.y + R * 0.1).lineTo(to.x + R * 0.2, to.y - R * 0.2).lineTo(to.x + R * 0.75, to.y + R * 0.25).stroke({ color: 0xffffff, width: 1.6, alpha: 0.8 * fade })
      }
    }
    if (!miss && k > 0.4) {
      // Ripples that lag, each slower than the last.
      for (let i = 0; i < 3; i++) {
        const rk = clamp(((k - 0.4) / 0.6) ** (1 + i * 0.6))
        gr.circle(to.x, to.y + CELL * 0.1, CELL * (0.5 + rk * 0.9)).stroke({ color: c1, width: 2, alpha: 0.4 * (1 - rk) })
      }
    }
    if (k > 0.3 && first('sink')) dust({ x: to.x, y: to.y + CELL * 0.2 }, 6, CELL * 0.3)
  }

  return (c: HitCtx): void => {
    const k = c.el / c.mainMs
    switch (form) {
      case 'linger': linger(c, k); break
      case 'rally': rally(c, k); break
      case 'counter': counter(c, k); break
      case 'hurl': hurl(c, k); break
      case 'inspire': inspire(c, k); break
      case 'daze': daze(c, k); break
      case 'command': command(c, k); break
      case 'fear': fear(c, k); break
      case 'invective': invective(c, k); break
      case 'laugh': laugh(c, k); break
      case 'soothe': soothe(c, k); break
      case 'bless': bless(c, k); break
      case 'goblin': goblin(c, k); break
      case 'quip': quip(c, k); break
      case 'figment': figment(c, k); break
      case 'bullhorn': bullhorn(c, k); break
      case 'quicken': quicken(c, k); break
      case 'slow': slow(c, k); break
      default: anthem(c, k)
    }
    step(c)
  }
}
