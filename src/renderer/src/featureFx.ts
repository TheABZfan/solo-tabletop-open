import type { Graphics } from 'pixi.js'
import type { ResolvedEffect } from '../../shared/effects'
import { mixColor } from './kineticFx'
import { CELL as MAP_CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * 5e class features (recipe `feature`), seen from above. Each form has its own look; colours come from the
 * feature (violet for the mind, gold for the gods, frost for the cold). Light goes on the additive layer,
 * dust, venom and shadows on the ground layer, and everything stays round the user or within a tile or two
 * of the target unless it travels (a gust, a caught missile, a wail).
 */

type P = { x: number; y: number }

/** Class features play big (the player likes them bold): every measure is a third larger than a map square. */
const CELL = MAP_CELL * 1.3

const rnd = (a: number, b: number): number => a + Math.random() * (b - a)
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v))
const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 3
const easeIn = (t: number): number => clamp(t) ** 2
const bell = (k: number, a: number, b: number): number => (k <= a || k >= b ? 0 : Math.sin(((k - a) / (b - a)) * Math.PI))
const lerp = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const hexNum = (h: string, d: number): number => parseInt(h.replace('#', ''), 16) || d

const DUST = 0x9a8c74
const DUST_DARK = 0x5e5444

interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  age: number
  life: number
  color: number
  /** Drawn on the ground layer (dust, venom, smoke) instead of the light layer. */
  ground?: boolean
  /** Rises (negative y drift) or falls. */
  lift?: number
  grow?: number
}

/** A jagged starburst. */
function star(g: Graphics, at: P, rOut: number, rIn: number, spikes: number, turn: number, color: number, alpha: number): void {
  if (rOut < 0.5 || alpha <= 0.01) return
  const pts: number[] = []
  for (let i = 0; i < spikes * 2; i++) {
    const a = turn + (i / (spikes * 2)) * Math.PI * 2
    const r = i % 2 === 0 ? rOut * (0.75 + 0.25 * Math.abs(Math.sin(i * 12.9898 + turn * 3))) : rIn
    pts.push(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r)
  }
  g.circle(at.x, at.y, rOut * 1.5).fill({ color, alpha: alpha * 0.16 })
  g.poly(pts).fill({ color, alpha })
}

// Strokes get a soft halo under them (a wide faint stroke), so the lines glow on the map.
const HALO = 3.2
const HALO_A = 0.22

function arcStroke(g: Graphics, c: P, r: number, a0: number, a1: number, color: number, width: number, alpha: number): void {
  const lo = Math.min(a0, a1)
  const hi = Math.max(a0, a1)
  if (hi - lo < 0.01 || r < 0.5 || alpha <= 0.01) return
  const w = width * 1.4
  g.moveTo(c.x + Math.cos(lo) * r, c.y + Math.sin(lo) * r).arc(c.x, c.y, r, lo, hi).stroke({ color, width: w * HALO, alpha: alpha * HALO_A, cap: 'round' })
  g.moveTo(c.x + Math.cos(lo) * r, c.y + Math.sin(lo) * r)
    .arc(c.x, c.y, r, lo, hi)
    .stroke({ color, width: w, alpha, cap: 'round' })
}

function ring(g: Graphics, c: P, r: number, color: number, width: number, alpha: number): void {
  if (r < 0.5 || alpha <= 0.01) return
  const w = Math.max(0.5, width) * 1.4
  g.circle(c.x, c.y, r).stroke({ color, width: w * HALO, alpha: alpha * HALO_A })
  g.circle(c.x, c.y, r).stroke({ color, width: w, alpha })
}

function line(g: Graphics, a: P, b: P, color: number, width: number, alpha: number): void {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5 || alpha <= 0.01) return
  const w = width * 1.4
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width: w * HALO, alpha: alpha * HALO_A, cap: 'round' })
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width: w, alpha, cap: 'round' })
}

/** A cog: a toothed ring (Action Surge's brass). */
function cog(g: Graphics, c: P, r: number, teeth: number, turn: number, color: number, alpha: number, width = 3): void {
  const pts: number[] = []
  const n = teeth * 4
  for (let i = 0; i <= n; i++) {
    const a = turn + (i / n) * Math.PI * 2
    const up = i % 4 === 1 || i % 4 === 2
    const rr = up ? r * 1.16 : r
    pts.push(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr)
  }
  g.moveTo(pts[0], pts[1])
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
  g.stroke({ color, width, alpha })
}

/** A small wing of feathers, drawn from the root outward (one side; `side` 1 right, -1 left). */
function wing(g: Graphics, root: P, span: number, open: number, side: number, c1: number, c2: number, alpha: number): void {
  const n = 7
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1)
    const a = -Math.PI / 2 + side * (0.25 + f * 1.55 * open)
    const len = span * (0.55 + 0.45 * Math.sin(f * Math.PI * 0.9 + 0.2))
    const tip = { x: root.x + Math.cos(a) * len * side * 0 + Math.cos(a) * len, y: root.y + Math.sin(a) * len }
    const mid = lerp(root, tip, 0.5)
    const w = span * 0.09 * (1 - f * 0.3)
    const nx = -Math.sin(a) * w
    const ny = Math.cos(a) * w
    g.poly([root.x, root.y, mid.x + nx, mid.y + ny, tip.x, tip.y, mid.x - nx, mid.y - ny]).fill({ color: i % 2 ? c1 : c2, alpha: alpha * (0.55 + 0.35 * (1 - f)) })
  }
}

/** A spirit animal's mark, drawn round a point (totem). */
function totemSign(g: Graphics, v: string, at: P, R: number, t: number, c1: number, c2: number, a: number): void {
  switch (v) {
    case 'bear': {
      // A great paw: a broad pad and four claws raking out.
      g.ellipse(at.x, at.y + R * 0.15, R * 0.42, R * 0.32).fill({ color: c1, alpha: 0.35 * a }).stroke({ color: c2, width: 2, alpha: 0.8 * a })
      for (let i = 0; i < 4; i++) {
        const an = -Math.PI / 2 + (i - 1.5) * 0.42
        const p0 = { x: at.x + Math.cos(an) * R * 0.45, y: at.y + Math.sin(an) * R * 0.45 }
        const p1 = { x: at.x + Math.cos(an) * R * 0.95, y: at.y + Math.sin(an) * R * 0.95 }
        g.circle(p0.x, p0.y, R * 0.11).fill({ color: c1, alpha: 0.5 * a })
        line(g, p0, p1, c2, 3, 0.9 * a)
      }
      break
    }
    case 'eagle':
    case 'falcon':
    case 'owl': {
      // Wings sweeping wide from the creature, feathers glinting.
      wing(g, at, R * 1.2, 0.5 + 0.5 * a, 1, c1, c2, 0.7 * a)
      wing(g, at, R * 1.2, 0.5 + 0.5 * a, -1, c1, c2, 0.7 * a)
      if (v === 'owl') {
        ring(g, { x: at.x - R * 0.18, y: at.y - R * 0.1 }, R * 0.12, c2, 2, a)
        ring(g, { x: at.x + R * 0.18, y: at.y - R * 0.1 }, R * 0.12, c2, 2, a)
      }
      break
    }
    case 'wolf': {
      // Two pale eyes and a ring of running wolves' heads (chevrons) circling.
      for (let i = 0; i < 6; i++) {
        const an = t / 500 + (i / 6) * Math.PI * 2
        const p = { x: at.x + Math.cos(an) * R, y: at.y + Math.sin(an) * R * 0.85 }
        const d = an + Math.PI / 2
        const tip = { x: p.x + Math.cos(d) * R * 0.22, y: p.y + Math.sin(d) * R * 0.22 }
        line(g, { x: p.x + Math.cos(d + 2.4) * R * 0.18, y: p.y + Math.sin(d + 2.4) * R * 0.18 }, tip, c1, 3, 0.8 * a)
        line(g, { x: p.x + Math.cos(d - 2.4) * R * 0.18, y: p.y + Math.sin(d - 2.4) * R * 0.18 }, tip, c1, 3, 0.8 * a)
      }
      g.circle(at.x - R * 0.14, at.y - R * 0.25, R * 0.06).fill({ color: c2, alpha: a })
      g.circle(at.x + R * 0.14, at.y - R * 0.25, R * 0.06).fill({ color: c2, alpha: a })
      break
    }
    case 'elk':
    case 'ram': {
      // Antlers (elk) or curled horns (ram) rising over the head.
      for (const s of [-1, 1]) {
        if (v === 'elk') {
          const base = { x: at.x + s * R * 0.2, y: at.y - R * 0.3 }
          const tip = { x: at.x + s * R * 0.85, y: at.y - R * 1.05 }
          line(g, base, tip, c1, 4, 0.85 * a)
          for (let i = 1; i <= 3; i++) {
            const p = lerp(base, tip, i / 4)
            line(g, p, { x: p.x + s * R * 0.08, y: p.y - R * 0.3 }, c2, 3, 0.8 * a)
          }
        } else arcStroke(g, { x: at.x + s * R * 0.35, y: at.y - R * 0.3 }, R * 0.3, s > 0 ? -Math.PI * 0.9 : -Math.PI * 0.1 - Math.PI * 0.9, s > 0 ? Math.PI * 0.4 : -Math.PI * 0.1 + Math.PI * 0.4 + Math.PI, c1, 6, 0.85 * a)
      }
      break
    }
    case 'unicorn': {
      // A spiralled horn of light rising over a halo.
      const base = { x: at.x, y: at.y - R * 0.25 }
      const tip = { x: at.x, y: at.y - R * 1.15 }
      g.poly([base.x - R * 0.12, base.y, tip.x, tip.y, base.x + R * 0.12, base.y]).fill({ color: c2, alpha: 0.55 * a })
      for (let i = 1; i <= 4; i++) {
        const p = lerp(base, tip, i / 5)
        const w = R * 0.12 * (1 - i / 5)
        line(g, { x: p.x - w, y: p.y + R * 0.04 }, { x: p.x + w, y: p.y - R * 0.04 }, c1, 2, 0.9 * a)
      }
      ring(g, at, R * 0.75, c1, 3, 0.6 * a)
      break
    }
    case 'tiger':
    case 'panther':
    case 'lion': {
      // Stripes (tiger), a ring of mane (lion) or a sleek dark ring (panther).
      if (v === 'lion') {
        for (let i = 0; i < 18; i++) {
          const an = (i / 18) * Math.PI * 2
          const r0 = R * 0.55
          const r1 = R * (0.95 + 0.15 * Math.sin(i * 1.7 + t / 200))
          line(g, { x: at.x + Math.cos(an) * r0, y: at.y + Math.sin(an) * r0 }, { x: at.x + Math.cos(an) * r1, y: at.y + Math.sin(an) * r1 }, i % 2 ? c1 : c2, 4, 0.75 * a)
        }
      } else if (v === 'tiger') {
        for (let i = 0; i < 6; i++) {
          const an = (i / 6) * Math.PI * 2 + 0.2
          arcStroke(g, at, R * 0.85, an, an + 0.35, c1, 7, 0.75 * a)
        }
      } else {
        ring(g, at, R * 0.8, c1, 5, 0.6 * a)
        g.circle(at.x - R * 0.15, at.y - R * 0.2, R * 0.06).fill({ color: c2, alpha: a })
        g.circle(at.x + R * 0.15, at.y - R * 0.2, R * 0.06).fill({ color: c2, alpha: a })
      }
      break
    }
    default: {
      // salmon: a fish leaping in a circle of water.
      for (let i = 0; i < 2; i++) {
        const an = t / 400 + i * Math.PI
        const p = { x: at.x + Math.cos(an) * R * 0.75, y: at.y + Math.sin(an) * R * 0.75 }
        g.ellipse(p.x, p.y, R * 0.22, R * 0.1).fill({ color: c1, alpha: 0.8 * a })
      }
      ring(g, at, R * 0.75, c2, 2, 0.5 * a)
    }
  }
}

/** Make the drawer for one class feature. Called every frame. */
export function featureFx(fx: ResolvedEffect, from: P, to: P, more: P[] = []): (c: HitCtx) => void {
  const form = fx.form ?? 'onslaught'
  const crit = !!fx.crit && !fx.miss
  const miss = !!fx.miss
  const s = fx.size * (crit ? 1.3 : 1)
  const same = Math.hypot(to.x - from.x, to.y - from.y) < 2
  const ang = same ? -Math.PI / 2 : Math.atan2(to.y - from.y, to.x - from.x)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const nx = -uy
  const ny = ux
  const c1 = hexNum(fx.color, 0xf4f1e8)
  const c2 = hexNum(fx.color2, 0xffffff)
  const motes: Mote[] = []
  const once = new Set<string>()
  const first = (key: string): boolean => (once.has(key) ? false : !!once.add(key))
  const side = Math.random() < 0.5 ? 1 : -1
  const variant = fx.variant ?? 'bear'
  const others = more
  const seeds = Array.from({ length: 24 }, (_, i) => ({ a: (i / 24) * Math.PI * 2 + rnd(-0.1, 0.1), d: rnd(0.3, 1), s: rnd(0.6, 1.4), ph: Math.random() }))

  const burst = (at: P, n: number, speed: number, color: number, o: { dir?: number; spread?: number; size?: number; life?: number; ground?: boolean; lift?: number; grow?: number } = {}): void => {
    for (let i = 0; i < n && motes.length < 320; i++) {
      const a = (o.dir ?? 0) + (Math.random() - 0.5) * (o.spread ?? Math.PI * 2)
      const sp = speed * rnd(0.3, 1.1)
      motes.push({ x: at.x + rnd(-3, 3), y: at.y + rnd(-3, 3), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rnd(1.5, 3.5) * s * (o.size ?? 1), age: 0, life: rnd(0.6, 1.1) * (o.life ?? 700), color, ...(o.ground ? { ground: true } : {}), ...(o.lift ? { lift: o.lift } : {}), ...(o.grow ? { grow: o.grow } : {}) })
    }
  }
  const dust = (at: P, n: number, speed: number, dir?: number, spread?: number): void => {
    for (let i = 0; i < n; i++) burst(at, 1, speed, Math.random() < 0.6 ? DUST : DUST_DARK, { dir, spread, size: 2.6, life: 800, ground: true, grow: 2.2 })
  }
  const step = (c: HitCtx): void => {
    const f = c.dt / 1000
    for (let i = motes.length - 1; i >= 0; i--) {
      const m = motes[i]
      m.age += c.dt
      if (m.age > m.life) {
        motes.splice(i, 1)
        continue
      }
      m.x += m.vx * f
      m.y += m.vy * f - (m.lift ?? 0) * f
      m.vx *= Math.pow(0.15, f)
      m.vy *= Math.pow(0.15, f)
      const t = m.age / m.life
      const r = m.r * (1 + ((m.grow ?? 1) - 1) * Math.sqrt(t))
      if (m.ground) c.ground.circle(m.x, m.y, r).fill({ color: m.color, alpha: 0.45 * (1 - t) })
      else c.paint.disc('air', m, r, m.color, 0.9 * (1 - t))
    }
  }
  const thump = (c: HitCtx, at: P, big: number, key: string): void => {
    if (!first(key)) return
    dust(at, Math.round(10 * big), CELL * 1.4 * big)
    c.shake((crit ? 0.45 : 0.22) * big, (crit ? 360 : 220) * c.factor)
    if (crit) c.flash(0xffffff, 0.16, 200 * c.factor)
  }

  // ------------------------------------------------------------------------------------------- the forms
  const onslaught = (c: HitCtx, k: number): void => {
    // Action Surge: two brass cogs spin up round the fighter, a ring snaps out, after-images burst outward.
    const g = c.glow
    const up = easeOut(k / 0.35)
    const a = k < 0.75 ? 1 : clamp((1 - k) / 0.25)
    const spin = c.el / 140
    cog(g, from, CELL * 0.62 * up * s, 12, spin, c1, 0.85 * a, 3)
    cog(g, from, CELL * 0.4 * up * s, 8, -spin * 1.6, c2, 0.75 * a, 2)
    c.paint.disc('air', from, CELL * 0.8 * s, c1, 0.12 * a * up)
    if (k > 0.35) {
      const rk = easeOut((k - 0.35) / 0.4)
      if (first('snap')) {
        c.flash(c1, 0.12, 180 * c.factor)
        c.shake(0.18, 200 * c.factor)
        burst(from, 40, CELL * 3, c2, { life: 600 })
      }
      ring(g, from, CELL * (0.6 + 1.6 * rk) * s, c2, 5 * (1 - rk) + 1, 0.9 * (1 - rk))
      // After-images: the fighter's outline flung out in four directions.
      for (let i = 0; i < 4; i++) {
        const an = Math.PI / 4 + (i * Math.PI) / 2
        const p = { x: from.x + Math.cos(an) * CELL * 0.7 * rk, y: from.y + Math.sin(an) * CELL * 0.7 * rk }
        ring(g, p, CELL * 0.4, c1, 2.5, 0.55 * (1 - rk))
      }
      for (let i = 0; i < 10; i++) {
        const an = (i / 10) * Math.PI * 2 + 0.2
        const r0 = CELL * (0.7 + rk * 0.6)
        line(g, { x: from.x + Math.cos(an) * r0, y: from.y + Math.sin(an) * r0 }, { x: from.x + Math.cos(an) * (r0 + CELL * 0.4), y: from.y + Math.sin(an) * (r0 + CELL * 0.4) }, c2, 2, 0.7 * (1 - rk))
      }
    }
  }

  const breath = (c: HitCtx, k: number): void => {
    // Second Wind: gusts spiral in to the fighter, then a bright breath rises off it in motes.
    const g = c.glow
    const inK = clamp(k / 0.55)
    for (const sd of seeds.slice(0, 10)) {
      const an = sd.a + inK * 3.2 * sd.s
      const r = CELL * (1.5 - 1.1 * easeIn(inK)) * sd.d
      const tail = 0.7
      arcStroke(g, from, Math.max(3, r), an - tail, an, k < 0.55 ? c1 : c2, 2.2, 0.7 * bell(inK, 0, 1))
    }
    if (k > 0.5) {
      const bk = (k - 0.5) / 0.5
      if (first('breathe')) burst(from, 36, CELL * 0.5, c2, { lift: CELL * 1.4, life: 1100, size: 1.2 })
      c.paint.disc('air', from, CELL * 0.55 * s, c1, 0.35 * bell(bk, 0, 1))
      ring(g, from, CELL * (0.45 + 0.6 * easeOut(bk)) * s, c2, 3 * (1 - bk) + 0.5, 0.8 * (1 - bk))
    }
  }

  const flurry = (c: HitCtx, k: number): void => {
    // A string of quick blows: fists (or blades) land round the target one after another, bright little stars.
    const g = c.glow
    const n = crit ? 8 : 6
    for (let i = 0; i < n; i++) {
      const t0 = 0.06 + (i / n) * 0.68
      const hk = (k - t0) / 0.16
      const hitAt = others.length && i % 2 ? others[(i >> 1) % others.length] : to
      const off = { x: hitAt.x + nx * (i % 2 ? 1 : -1) * CELL * 0.18 - ux * CELL * 0.1, y: hitAt.y + ny * (i % 2 ? 1 : -1) * CELL * 0.18 - uy * CELL * 0.1 }
      if (hk > -0.8 && hk < 0) {
        // The fist closing in: a short motion streak.
        const p = lerp(from, off, 0.55 + 0.45 * (hk + 0.8) / 0.8)
        line(g, lerp(from, off, 0.4), p, c1, 3, 0.5)
      }
      if (hk >= 0 && hk < 1) {
        if (miss && i === n - 1) continue
        star(g, off, CELL * 0.4 * s * (1 - hk), CELL * 0.08, 7, i, c2, 1 - hk)
        ring(g, off, CELL * (0.15 + 0.4 * hk), c1, 2.5, 0.85 * (1 - hk))
        if (first(`f${i}`)) {
          burst(off, 12, CELL * 1.8, c2, { life: 340 })
          c.shake(0.08, 90 * c.factor)
        }
      }
    }
  }

  const ripple = (c: HitCtx, k: number): void => {
    // A palm lands: an open hand of light on the target, then rings of force ripple through it and it shudders.
    const g = c.glow
    const heal = fx.variant === 'heal'
    const at = to
    const press = bell(k, 0, 0.35)
    if (press > 0) {
      // The palm: five short fingers of light from a round heel.
      c.paint.disc('air', { x: at.x - ux * CELL * 0.12, y: at.y - uy * CELL * 0.12 }, CELL * 0.17 * s, c2, 0.85 * press)
      for (let i = 0; i < 5; i++) {
        const an = ang + (i - 2) * 0.32
        line(g, { x: at.x - ux * CELL * 0.1, y: at.y - uy * CELL * 0.1 }, { x: at.x + Math.cos(an) * CELL * 0.22, y: at.y + Math.sin(an) * CELL * 0.22 }, c2, 4, 0.8 * press)
      }
    }
    if (k > 0.25) {
      if (miss) {
        if (first('slip')) burst(at, 6, CELL * 0.6, c1, { life: 300 })
        return
      }
      if (first('thrum')) {
        c.shake(heal ? 0.05 : 0.25, 300 * c.factor)
        burst(at, heal ? 30 : 22, CELL * (heal ? 0.6 : 1.4), c2, { life: 700, ...(heal ? { lift: CELL * 1.2 } : {}) })
      }
      for (let i = 0; i < 4; i++) {
        const rk = clamp((k - 0.25 - i * 0.1) / 0.45)
        if (rk <= 0 || rk >= 1) continue
        ring(g, at, CELL * (0.2 + 1.1 * easeOut(rk)) * s, i % 2 ? c1 : c2, 4 * (1 - rk) + 0.5, 0.85 * (1 - rk))
      }
      const jit = heal ? 0 : Math.sin(c.el / 22) * 3 * bell(k, 0.25, 1)
      g.circle(at.x + jit, at.y, CELL * 0.45).stroke({ color: c1, width: 2.5, alpha: 0.55 * bell(k, 0.25, 1) })
    }
  }

  const catcher = (c: HitCtx, k: number): void => {
    // Deflect Attacks: a missile streaks in from the attacker, is caught in a whirl at the monk, and hurled back.
    const g = c.glow
    const inK = clamp(k / 0.3)
    const hold = clamp((k - 0.3) / 0.25)
    const outK = clamp((k - 0.55) / 0.3)
    if (k < 0.3) {
      const p = lerp(to, from, easeIn(inK))
      line(g, lerp(to, from, Math.max(0, easeIn(inK) - 0.12)), p, c1, 3, 0.9)
      c.paint.disc('air', p, 3, c2, 1)
    } else if (k < 0.55) {
      // Caught: it spins once round the hand.
      const an = ang + hold * Math.PI * 2
      const p = { x: from.x + Math.cos(an) * CELL * 0.35, y: from.y + Math.sin(an) * CELL * 0.35 }
      arcStroke(g, from, CELL * 0.35, an - 1.2, an, c2, 3, 0.9)
      c.paint.disc('air', p, 3.5, c2, 1)
      if (first('catch')) {
        burst(from, 14, CELL * 1.2, c2, { life: 350 })
        c.shake(0.08, 120 * c.factor)
      }
    } else if (k < 0.85) {
      const end = miss ? { x: to.x + nx * CELL * 0.7, y: to.y + ny * CELL * 0.7 } : to
      const p = lerp(from, end, easeIn(outK))
      line(g, lerp(from, end, Math.max(0, easeIn(outK) - 0.18)), p, c1, 4, 1)
      line(g, lerp(from, end, Math.max(0, easeIn(outK) - 0.08)), p, c2, 2, 1)
    }
    if (k >= 0.85 && !miss) {
      const hk = (k - 0.85) / 0.15
      star(g, to, CELL * 0.4 * (1 - hk * 0.5), CELL * 0.08, 7, 0.4, c2, 1 - hk)
      if (first('back')) {
        burst(to, 16, CELL * 1.6, c1, { life: 400 })
        c.shake(0.15, 160 * c.factor)
      }
    }
  }

  const gust = (c: HitCtx, k: number): void => {
    // A rush of wind along the way: curling streaks, a swirl at the start and a puff at the end.
    const g = c.glow
    const front = easeOut(k / 0.55)
    const tail = clamp((k - 0.2) / 0.6)
    const long = Math.hypot(to.x - from.x, to.y - from.y) > CELL * 0.6
    for (let i = 0; i < 6; i++) {
      const off = (i - 2.5) * 6
      if (long) {
        const a0 = lerp(from, to, tail)
        const a1 = lerp(from, to, front)
        const wob = Math.sin(c.el / 90 + i) * 5
        line(g, { x: a0.x + nx * (off + wob), y: a0.y + ny * (off + wob) }, { x: a1.x + nx * off * 0.5, y: a1.y + ny * off * 0.5 }, i % 2 ? c1 : c2, 1.8, 0.6 * (k < 0.75 ? 1 : (1 - k) / 0.25))
      }
    }
    // The swirl where it starts.
    for (let i = 0; i < 4; i++) {
      const an = c.el / 120 + (i * Math.PI) / 2
      arcStroke(g, from, CELL * (0.45 + 0.1 * i), an, an + 1.4, c1, 2, 0.7 * bell(k, 0, 0.6))
    }
    if (long && k > 0.5 && first('puff')) {
      burst(to, 14, CELL * 1.2, c2, { life: 500 })
      dust(to, 6, CELL * 0.8)
    }
    if (!long && first('lift')) burst(from, 18, CELL * 1.2, c2, { life: 600, lift: CELL * 0.5 })
  }

  const critBurst = (c: HitCtx, k: number): void => {
    // A champion's critical: a gold starburst with long spikes, a ring and a shower of sparks.
    const g = c.glow
    const a = bell(k, 0, 0.6)
    star(g, to, CELL * 0.85 * s * (0.5 + a * 0.5), CELL * 0.12, 8, k * 0.8, c1, 0.85 * a)
    star(g, to, CELL * 0.5 * s * a, CELL * 0.08, 8, k * 0.8 + 0.2, c2, a)
    if (first('crack')) {
      c.flash(c1, 0.14, 200 * c.factor)
      c.shake(0.35, 300 * c.factor)
      burst(to, 50, CELL * 2.6, c2, { life: 650 })
    }
    const rk = easeOut(k / 0.7)
    ring(g, to, CELL * (0.3 + 1.2 * rk) * s, c1, 5 * (1 - rk) + 0.5, 0.9 * (1 - rk))
  }

  const brutal = (c: HitCtx, k: number): void => {
    // Brutal Strike: a heavy overhead blow, a red-black impact and the ground splits under it.
    const g = c.glow
    const down = easeIn(k / 0.3)
    if (k < 0.3) {
      const top = { x: to.x - ux * CELL * 0.6, y: to.y - CELL * (1.1 - 0.9 * down) }
      line(g, lerp(top, to, 0), lerp(top, to, down), c1, 6, 0.75)
      line(g, lerp(top, to, 0.2), lerp(top, to, down), c2, 2.5, 0.9)
      return
    }
    if (miss) {
      if (first('floor')) dust({ x: to.x + nx * CELL * 0.5, y: to.y + ny * CELL * 0.5 }, 10, CELL)
      return
    }
    const hk = (k - 0.3) / 0.7
    thump(c, to, crit ? 1.6 : 1.2, 'slam')
    star(g, to, CELL * 0.65 * s * bell(hk, 0, 0.4), CELL * 0.1, 9, 0.3, c1, bell(hk, 0, 0.4))
    star(g, to, CELL * 0.4 * s * bell(hk, 0, 0.35), CELL * 0.07, 9, 0.6, c2, bell(hk, 0, 0.35))
    // The cracks: jagged lines out of the impact, on the ground, fading late.
    const fade = hk < 0.7 ? 1 : (1 - hk) / 0.3
    for (const sd of seeds.slice(0, 6)) {
      let p = to
      const len = CELL * 0.9 * sd.d * easeOut(hk / 0.25)
      for (let j = 1; j <= 3; j++) {
        const q = { x: to.x + Math.cos(sd.a + (j % 2 ? 0.25 : -0.25)) * (len * j) / 3, y: to.y + Math.sin(sd.a + (j % 2 ? 0.25 : -0.25)) * (len * j) / 3 }
        line(c.floor, p, q, 0x1a120c, 3, 0.7 * fade)
        p = q
      }
    }
  }

  const poison = (c: HitCtx, k: number): void => {
    // Venom: a green sheen runs onto the target, drips and bubbles that pop, a sickly haze.
    const g = c.glow
    if (miss) {
      if (first('drip')) burst({ x: to.x + nx * CELL * 0.5, y: to.y + ny * CELL * 0.5 }, 6, CELL * 0.3, c1, { ground: true, life: 600 })
      return
    }
    const a = bell(k, 0, 1)
    c.ground.circle(to.x, to.y, CELL * 0.55 * s).fill({ color: c1, alpha: 0.22 * a })
    for (const sd of seeds.slice(0, 9)) {
      const t = (k * 1.6 + sd.ph) % 1
      const p = { x: to.x + Math.cos(sd.a) * CELL * 0.35 * sd.d, y: to.y + Math.sin(sd.a) * CELL * 0.3 * sd.d - t * CELL * 0.35 }
      ring(g, p, (2 + 5 * t) * sd.s, c2, 1.5, 0.8 * (1 - t) * a)
    }
    if (first('venom')) burst(to, 20, CELL * 0.5, c1, { ground: true, life: 1200, size: 1.6 })
    if (Math.random() < 0.3 * a) burst({ x: to.x + rnd(-10, 10), y: to.y + rnd(-6, 6) }, 1, CELL * 0.1, c1, { ground: true, life: 900, lift: -CELL * 0.4, size: 1.3 })
  }

  const blind = (c: HitCtx, k: number): void => {
    // Obscure: a fistful of grit and smoke flung into its eyes; a dark cloud clings round its head.
    const g = c.glow
    if (k < 0.3) {
      const p = lerp(from, to, easeOut(k / 0.3))
      dust(p, 1, CELL * 0.3)
      return
    }
    if (miss) return
    if (first('fling')) {
      for (let i = 0; i < 18; i++) burst(to, 1, CELL * 0.6, i % 2 ? 0x3a342c : 0x6a6052, { ground: true, life: 1300, size: 2.8, grow: 2 })
    }
    const a = bell(k, 0.3, 1)
    for (let i = 0; i < 3; i++) {
      const an = c.el / 300 + (i * Math.PI * 2) / 3
      c.ground.circle(to.x + Math.cos(an) * CELL * 0.22, to.y - CELL * 0.15 + Math.sin(an) * CELL * 0.12, CELL * 0.22).fill({ color: 0x2a2620, alpha: 0.4 * a })
    }
    // Two eyes squeezed shut: short dark dashes.
    line(g, { x: to.x - CELL * 0.18, y: to.y - CELL * 0.16 }, { x: to.x - CELL * 0.05, y: to.y - CELL * 0.14 }, c2, 2, 0.6 * a)
    line(g, { x: to.x + CELL * 0.05, y: to.y - CELL * 0.14 }, { x: to.x + CELL * 0.18, y: to.y - CELL * 0.16 }, c2, 2, 0.6 * a)
  }

  const knockout = (c: HitCtx, k: number): void => {
    // Knock Out: a dull thud, a ring of dark closing in on it, and a slow lazy spin of stars.
    const g = c.glow
    if (k < 0.2) return
    if (miss) {
      if (first('whiff')) burst(to, 5, CELL * 0.5, c1, { life: 300 })
      return
    }
    thump(c, to, 0.9, 'thud')
    const hk = (k - 0.2) / 0.8
    star(g, to, CELL * 0.4 * bell(hk, 0, 0.3), CELL * 0.08, 6, 0.2, c2, bell(hk, 0, 0.3))
    const close = easeOut(hk / 0.7)
    c.floor.circle(to.x, to.y, CELL * (1.1 - 0.5 * close)).stroke({ color: 0x000000, width: CELL * 0.35, alpha: 0.35 * bell(hk, 0, 1) })
    for (let i = 0; i < 3; i++) {
      const an = c.el / 500 + (i * Math.PI * 2) / 3
      star(g, { x: to.x + Math.cos(an) * CELL * 0.35, y: to.y - CELL * 0.45 + Math.sin(an) * CELL * 0.1 }, CELL * 0.1, CELL * 0.04, 4, an, c1, 0.9 * bell(hk, 0.1, 1))
    }
  }

  const disarm = (c: HitCtx, k: number): void => {
    // Disarmed: a ring of sparks where the blades meet, then its weapon spins away and clatters down.
    const g = c.glow
    if (k < 0.2) return
    if (miss) {
      if (first('ring')) burst(to, 10, CELL * 1.2, c2, { life: 300 })
      return
    }
    const hk = (k - 0.2) / 0.8
    if (first('clang')) {
      burst(to, 18, CELL * 1.8, c2, { life: 350 })
      c.shake(0.12, 140 * c.factor)
    }
    star(g, to, CELL * 0.35 * bell(hk, 0, 0.25), CELL * 0.06, 6, 0.5, c2, bell(hk, 0, 0.25))
    const land = { x: to.x + ux * CELL * 1.3 + nx * CELL * 0.5 * side, y: to.y + uy * CELL * 1.3 + ny * CELL * 0.5 * side }
    const fly = easeOut(hk / 0.7)
    const p = lerp(to, land, fly)
    const lift = Math.sin(Math.PI * clamp(hk / 0.7)) * CELL * 0.6
    const spin = hk * 14
    const half = CELL * 0.28
    const q = { x: p.x, y: p.y - lift }
    line(g, { x: q.x - Math.cos(spin) * half, y: q.y - Math.sin(spin) * half }, { x: q.x + Math.cos(spin) * half, y: q.y + Math.sin(spin) * half }, 0xe8e4dc, 3.5, 1)
    line(g, { x: q.x - Math.cos(spin + 1.57) * half * 0.3, y: q.y - Math.sin(spin + 1.57) * half * 0.3 }, { x: q.x + Math.cos(spin + 1.57) * half * 0.3, y: q.y + Math.sin(spin + 1.57) * half * 0.3 }, c1, 3, 1)
    c.floor.ellipse(p.x, p.y + 4, half * 0.8, half * 0.25).fill({ color: 0x000000, alpha: 0.2 })
    if (fly >= 0.98 && first('clatter')) {
      dust(land, 6, CELL * 0.6)
      burst(land, 8, CELL * 1, c2, { life: 300 })
    }
  }

  const aim = (c: HitCtx, k: number): void => {
    // A sight closes on the weak spot: four brackets pull in, a cross settles, a glint.
    const g = c.glow
    const close = easeOut(k / 0.55)
    const R = CELL * (1.1 - 0.62 * close) * s
    const a = k < 0.8 ? 1 : (1 - k) / 0.2
    for (let i = 0; i < 4; i++) {
      const an = Math.PI / 4 + (i * Math.PI) / 2 + (1 - close) * 0.6
      arcStroke(g, to, R, an - 0.35, an + 0.35, c1, 3, 0.9 * a)
    }
    if (k > 0.45) {
      const ck = easeOut((k - 0.45) / 0.25)
      line(g, { x: to.x - R * 0.6 * ck, y: to.y }, { x: to.x + R * 0.6 * ck, y: to.y }, c2, 1.5, 0.9 * a)
      line(g, { x: to.x, y: to.y - R * 0.6 * ck }, { x: to.x, y: to.y + R * 0.6 * ck }, c2, 1.5, 0.9 * a)
      star(g, to, CELL * 0.16 * bell(k, 0.5, 0.85), CELL * 0.02, 4, 0.78, 0xffffff, bell(k, 0.5, 0.85))
    }
  }

  const brand = (c: HitCtx, k: number): void => {
    // A glowing sign stamped on the target: a circle and a cross of light slam down, then glow and settle.
    const g = c.glow
    if (miss) {
      if (first('fizz')) burst(to, 8, CELL * 0.6, c1, { life: 400 })
      return
    }
    const drop = easeIn(clamp(k / 0.3))
    const R = CELL * (0.9 - 0.45 * drop) * s
    const a = k < 0.3 ? drop : k < 0.8 ? 1 : (1 - k) / 0.2
    ring(g, to, R, c1, 3, 0.9 * a)
    ring(g, to, R * 0.72, c2, 1.5, 0.8 * a)
    for (let i = 0; i < 4; i++) {
      const an = (i * Math.PI) / 2 + k * 0.6
      line(g, { x: to.x + Math.cos(an) * R * 0.2, y: to.y + Math.sin(an) * R * 0.2 }, { x: to.x + Math.cos(an) * R * 0.95, y: to.y + Math.sin(an) * R * 0.95 }, c1, 2.5, 0.85 * a)
    }
    if (k > 0.3 && first('stamp')) {
      c.shake(0.1, 140 * c.factor)
      burst(to, 22, CELL * 1.2, c2, { life: 500 })
    }
  }

  const psi = (c: HitCtx, k: number): void => {
    // Psionic force: a crumple of space on the target, shards of violet light and inward-snapping rings.
    const g = c.glow
    if (k < 0.15) {
      ring(g, from, CELL * 0.5 * (1 - k / 0.15) + 4, c1, 2, 0.7)
      return
    }
    if (miss) {
      if (first('fizz')) burst(to, 10, CELL * 0.8, c1, { life: 350 })
      return
    }
    const hk = (k - 0.15) / 0.85
    if (first('crumple')) {
      c.shake(0.25, 260 * c.factor)
      c.flash(c1, 0.08, 160 * c.factor)
      burst(to, 30, CELL * 1.8, c2, { life: 500 })
    }
    // Rings that snap inward, then one that bursts outward.
    for (let i = 0; i < 3; i++) {
      const rk = clamp((hk - i * 0.08) / 0.35)
      if (rk > 0 && rk < 1) ring(g, to, CELL * (1 - 0.8 * easeOut(rk)) * s, i % 2 ? c2 : c1, 3, 0.85 * (1 - rk))
    }
    const ok = clamp((hk - 0.35) / 0.5)
    if (ok > 0 && ok < 1) ring(g, to, CELL * (0.2 + 1.2 * easeOut(ok)) * s, c1, 6 * (1 - ok) + 0.5, 0.9 * (1 - ok))
    // Shards: thin triangles flicking outward.
    for (const sd of seeds.slice(0, 8)) {
      const sk = bell(hk, 0.05, 0.6)
      if (sk <= 0) continue
      const r0 = CELL * (0.25 + 0.5 * hk) * sd.d
      const p = { x: to.x + Math.cos(sd.a) * r0, y: to.y + Math.sin(sd.a) * r0 }
      const q = { x: p.x + Math.cos(sd.a) * CELL * 0.22, y: p.y + Math.sin(sd.a) * CELL * 0.22 }
      g.poly([p.x + Math.cos(sd.a + 1.57) * 3, p.y + Math.sin(sd.a + 1.57) * 3, q.x, q.y, p.x - Math.cos(sd.a + 1.57) * 3, p.y - Math.sin(sd.a + 1.57) * 3]).fill({ color: c2, alpha: 0.9 * sk })
    }
  }

  const lift = (c: HitCtx, k: number): void => {
    // Telekinesis: shimmering bands close round it, its shadow shrinks as it rises, motes drift down.
    const g = c.glow
    if (miss) {
      const a = bell(k, 0, 0.5)
      ring(g, to, CELL * 0.6, c1, 2, 0.6 * a)
      return
    }
    const up = bell(k, 0.15, 1) ** 0.7
    c.floor.ellipse(to.x, to.y + CELL * 0.1, CELL * 0.45 * (1 - 0.4 * up), CELL * 0.2 * (1 - 0.4 * up)).fill({ color: 0x000000, alpha: 0.3 })
    for (let i = 0; i < 3; i++) {
      const an = c.el / (260 + i * 90) + i * 2
      const yy = to.y - up * CELL * 0.35 + (i - 1) * CELL * 0.18
      g.ellipse(to.x, yy, CELL * 0.55 * s, CELL * 0.16 * s).stroke({ color: i % 2 ? c2 : c1, width: 2, alpha: 0.7 * bell(k, 0, 1) })
      c.paint.disc('air', { x: to.x + Math.cos(an) * CELL * 0.55, y: yy + Math.sin(an) * CELL * 0.16 }, 2.5, c2, 0.9 * bell(k, 0, 1))
    }
    if (Math.random() < 0.4) burst({ x: to.x + rnd(-14, 14), y: to.y - up * CELL * 0.4 }, 1, CELL * 0.1, c2, { lift: -CELL * 0.5, life: 700 })
  }

  const grow = (c: HitCtx, k: number): void => {
    // Runes rise round it, the ground cracks outward, a ring of dust, and it swells.
    const g = c.glow
    for (const sd of seeds.slice(0, 8)) {
      const rk = clamp((k - sd.ph * 0.3) / 0.6)
      if (rk <= 0 || rk >= 1) continue
      const p = { x: from.x + Math.cos(sd.a) * CELL * 0.75, y: from.y + Math.sin(sd.a) * CELL * 0.6 - rk * CELL * 0.8 }
      // A little angular rune: three strokes.
      const h = CELL * 0.14
      const a = bell(rk, 0, 1)
      line(g, { x: p.x, y: p.y - h }, { x: p.x, y: p.y + h }, c2, 2, a)
      line(g, { x: p.x, y: p.y - h * 0.3 }, { x: p.x + h * 0.6, y: p.y - h }, c2, 2, a)
      line(g, { x: p.x, y: p.y + h * 0.2 }, { x: p.x - h * 0.6, y: p.y - h * 0.4 }, c1, 2, a)
    }
    const swell = easeOut((k - 0.45) / 0.35)
    if (k > 0.45) {
      if (first('swell')) {
        c.shake(0.35, 450 * c.factor)
        dust(from, 22, CELL * 2.2)
      }
      ring(g, from, CELL * (0.6 + 1.4 * swell) * s, c1, 6 * (1 - swell) + 0.5, 0.85 * (1 - swell))
      for (const sd of seeds.slice(8, 16)) {
        const len = CELL * 1.2 * sd.d * swell
        line(c.floor, { x: from.x + Math.cos(sd.a) * CELL * 0.5, y: from.y + Math.sin(sd.a) * CELL * 0.5 }, { x: from.x + Math.cos(sd.a + 0.15) * (CELL * 0.5 + len), y: from.y + Math.sin(sd.a + 0.15) * (CELL * 0.5 + len) }, 0x1a120c, 3, 0.6 * (1 - clamp((k - 0.85) / 0.15)))
      }
      c.paint.disc('air', from, CELL * (0.5 + 0.5 * swell) * s, c1, 0.18 * bell(k, 0.45, 1))
    }
  }

  const spirit = (c: HitCtx, k: number): void => {
    // Ghostly warriors: pale figures (a head and shoulders) wheel round the target, then close on it.
    const g = c.glow
    const n = 4
    const a = bell(k, 0, 1) ** 0.6
    const close = easeIn(clamp((k - 0.55) / 0.35))
    for (let i = 0; i < n; i++) {
      const an = c.el / 420 + (i * Math.PI * 2) / n
      const R = CELL * (1.05 - 0.45 * close) * s
      const p = { x: to.x + Math.cos(an) * R, y: to.y + Math.sin(an) * R * 0.85 }
      g.ellipse(p.x, p.y + CELL * 0.08, CELL * 0.2, CELL * 0.12).fill({ color: c1, alpha: 0.35 * a })
      c.paint.disc('air', { x: p.x, y: p.y - CELL * 0.08 }, CELL * 0.1, c2, 0.5 * a)
      // A spear or a blade held up.
      line(g, { x: p.x + CELL * 0.14, y: p.y + CELL * 0.1 }, { x: p.x + CELL * 0.14, y: p.y - CELL * 0.35 }, c2, 2, 0.6 * a)
      if (Math.random() < 0.25) burst(p, 1, CELL * 0.1, c1, { lift: CELL * 0.6, life: 600 })
    }
    if (k > 0.85 && !miss && first('close')) {
      burst(to, 24, CELL * 1.2, c2, { life: 500 })
      c.shake(0.1, 140 * c.factor)
    }
  }

  const chaos = (c: HitCtx, k: number): void => {
    // A wild surge: sparks of every colour spray out, a shimmering ring wobbles, and stray motes bounce.
    const g = c.glow
    const COLS = [0xff5a5a, 0xffc04a, 0x7aff6a, 0x4ac8ff, 0xb46aff, 0xff7ae0]
    if (first('pop')) {
      for (let i = 0; i < 60; i++) burst(from, 1, CELL * rnd(1, 3), COLS[i % COLS.length], { life: 900, size: 1.2 })
      c.flash(0xffffff, 0.1, 160 * c.factor)
      c.shake(0.2, 240 * c.factor)
    }
    const rk = easeOut(k / 0.8)
    const wob = (i: number): number => 1 + 0.12 * Math.sin(c.el / 60 + i)
    for (let i = 0; i < 3; i++) {
      const R = CELL * (0.5 + 1.4 * rk + i * 0.15) * s
      const pts: number[] = []
      for (let j = 0; j <= 28; j++) {
        const an = (j / 28) * Math.PI * 2
        pts.push(from.x + Math.cos(an) * R * wob(j + i * 7), from.y + Math.sin(an) * R * wob(j * 1.3 + i))
      }
      g.moveTo(pts[0], pts[1])
      for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j], pts[j + 1])
      g.stroke({ color: COLS[(i * 2 + Math.floor(c.el / 120)) % COLS.length], width: 3, alpha: 0.75 * (1 - rk) })
    }
    if (Math.random() < 0.5 && k < 0.7) burst(from, 2, CELL * 1.5, COLS[Math.floor(Math.random() * COLS.length)], { life: 700 })
  }

  const roots = (c: HitCtx, k: number): void => {
    // Spectral roots and branches burst out of the ground round the target (or the user) and coil about it.
    const at = same ? from : to
    const grow = easeOut(k / 0.5)
    const a = k < 0.75 ? 1 : (1 - k) / 0.25
    for (const sd of seeds.slice(0, 7)) {
      const start = { x: at.x + Math.cos(sd.a) * CELL * 1.2 * sd.s, y: at.y + Math.sin(sd.a) * CELL * 1.1 * sd.s }
      const pts: P[] = [start]
      const n = 6
      for (let j = 1; j <= n; j++) {
        const f = (j / n) * grow
        const base = lerp(start, at, f * 0.85)
        const curl = Math.sin(f * 5 + sd.ph * 6) * CELL * 0.12
        pts.push({ x: base.x + Math.cos(sd.a + 1.57) * curl, y: base.y + Math.sin(sd.a + 1.57) * curl })
      }
      for (let j = 1; j < pts.length; j++) {
        line(c.ground, pts[j - 1], pts[j], 0x2a1a0c, 6 * (1 - j / pts.length) + 2, 0.6 * a)
        line(c.glow, pts[j - 1], pts[j], j % 2 ? c1 : c2, 2.5 * (1 - j / pts.length) + 0.8, 0.75 * a)
      }
      if (first(`r${sd.a}`)) dust(start, 3, CELL * 0.5)
    }
    if (k > 0.45 && !miss && first('grip')) {
      burst(at, 20, CELL * 1, c2, { life: 700, lift: CELL * 0.3 })
      c.shake(0.15, 200 * c.factor)
    }
  }

  const wings = (c: HitCtx, k: number): void => {
    // Spectral wings unfold from the shoulders with a downbeat, a ring of air and drifting feathers.
    const g = c.glow
    const open = easeOut(k / 0.5)
    const beat = k > 0.5 ? Math.sin((k - 0.5) * Math.PI * 2) * 0.12 : 0
    const a = k < 0.8 ? 1 : (1 - k) / 0.2
    const root = { x: from.x, y: from.y + CELL * 0.05 }
    wing(g, root, CELL * 1.15 * s, open + beat, 1, c1, c2, 0.85 * a)
    wing(g, root, CELL * 1.15 * s, open + beat, -1, c1, c2, 0.85 * a)
    if (k > 0.45 && first('beat')) {
      dust(from, 12, CELL * 1.8)
      burst(from, 20, CELL * 1.4, c2, { life: 900, lift: CELL * 0.2 })
      c.shake(0.12, 160 * c.factor)
    }
    const rk = clamp((k - 0.45) / 0.4)
    if (rk > 0 && rk < 1) ring(g, from, CELL * (0.6 + 1.3 * easeOut(rk)), c2, 3 * (1 - rk) + 0.5, 0.7 * (1 - rk))
  }

  const totem = (c: HitCtx, k: number): void => {
    // A spirit animal: its sign grows round the creature, a flare, and a few motes linger.
    const g = c.glow
    const at = same ? from : to
    const a = bell(k, 0, 1) ** 0.5
    const R = CELL * (0.6 + 0.35 * easeOut(k / 0.4)) * s
    c.paint.disc('air', at, CELL * 0.9 * s, c1, 0.1 * a)
    totemSign(g, variant, at, R, c.el, c1, c2, a)
    if (k > 0.3 && first('flare')) {
      burst(at, 26, CELL * 1.3, c2, { life: 800, lift: CELL * 0.3 })
      c.shake(0.12, 180 * c.factor)
    }
  }

  const wail = (c: HitCtx, k: number): void => {
    // A ghostly wail: a pale screaming wisp flies to the target, trailing rings, and bursts through it.
    const g = c.glow
    const fly = clamp(k / 0.55)
    const p = lerp(from, miss ? { x: to.x + nx * CELL * 0.8, y: to.y + ny * CELL * 0.8 } : to, easeIn(fly))
    if (k < 0.55) {
      c.paint.disc('air', p, CELL * 0.18 * s, c2, 0.8)
      g.ellipse(p.x - ux * CELL * 0.2, p.y - uy * CELL * 0.2, CELL * 0.3, CELL * 0.14).fill({ color: c1, alpha: 0.4 })
      // The open mouth: a dark oval.
      g.ellipse(p.x + ux * 2, p.y + uy * 2, 3, 4.5).fill({ color: 0x101018, alpha: 0.9 })
      for (let i = 1; i <= 3; i++) {
        const q = lerp(from, p, 1 - i * 0.12)
        ring(g, q, CELL * 0.12 * i, c1, 1.5, 0.5 / i)
      }
    } else if (!miss) {
      const hk = (k - 0.55) / 0.45
      if (first('scream')) {
        burst(to, 26, CELL * 1.6, c2, { life: 600 })
        c.shake(0.18, 220 * c.factor)
      }
      for (let i = 0; i < 3; i++) {
        const rk = clamp((hk - i * 0.12) / 0.6)
        if (rk > 0 && rk < 1) ring(g, to, CELL * (0.3 + 1 * easeOut(rk)), i % 2 ? c2 : c1, 3 * (1 - rk) + 0.5, 0.8 * (1 - rk))
      }
    }
  }

  return (c: HitCtx): void => {
    const k = c.el / c.mainMs
    switch (form) {
      case 'breath': breath(c, k); break
      case 'flurry': flurry(c, k); break
      case 'ripple': ripple(c, k); break
      case 'catch': catcher(c, k); break
      case 'gust': gust(c, k); break
      case 'crit': critBurst(c, k); break
      case 'brutal': brutal(c, k); break
      case 'poison': poison(c, k); break
      case 'blind': blind(c, k); break
      case 'knockout': knockout(c, k); break
      case 'disarm': disarm(c, k); break
      case 'aim': aim(c, k); break
      case 'brand': brand(c, k); break
      case 'psi': psi(c, k); break
      case 'lift': lift(c, k); break
      case 'grow': grow(c, k); break
      case 'spirit': spirit(c, k); break
      case 'chaos': chaos(c, k); break
      case 'roots': roots(c, k); break
      case 'wings': wings(c, k); break
      case 'totem': totem(c, k); break
      case 'wail': wail(c, k); break
      default: onslaught(c, k)
    }
    step(c)
  }
}

/** Blend helper re-exported for looks that share a colour scheme with a feature. */
export const featureMix = mixColor
