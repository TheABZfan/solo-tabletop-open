import type { ResolvedEffect } from '../../shared/effects'
import { arcStroke, bell, clamp, easeIn, easeInOut, easeOut, fadeOut, Floaters, heart, hex, lerp, materialOf, mix, oval, path, rainbow, ramp, rnd, rune, sparkle, taper, TOK, type P } from './arcaneKit'
import { CELL } from './mapSize'
import { bolt } from './bolts'
import { boonForm } from './boonFx'
import { callingForms } from './callingFx'
import { greatForms } from './greatFx'
import { rageForm } from './rageFx'
import { signatureForms } from './signatureFx'
import { tetherForm } from './tetherFx'
import { livingMaterial } from '../../shared/materials'
import type { Shape } from './materialShaders'
import type { BodyLook, PaintLayers } from './painter'
import type { HitCtx } from './weaponHits'

/**
 * The great spells (recipe `arcane`), seen from above. Each form is a set piece: a summoning
 * circle burns itself into the floor and something steps out of the light; vines tear up through the flagstones and
 * coil round a creature; tentacles rise out of a pool of night; a wall heaves itself up block by block; a charm
 * winds pink ribbons into a creature's eyes; a curse brands a black sigil beneath it; life is pulled out of one body
 * and into another; a soul spirals down into a corpse and its heart starts again. Light and fire draw on the
 * additive (glow) layer, solid things (stone, vines, tentacles, water, smoke) on the normal (ground) layer.
 *
 * Every form reads `particles` as its material (embers fire, frost ice, drops water, leaves plants, smoke earth or
 * fumes, motes light and spirits, sparks lightning, runes raw magic, feathers wind) and plays its outcome: `miss`
 * means the creature resisted (the bonds snap, the sigil cracks, the charm shatters).
 */
export function arcaneFx(fx: ResolvedEffect, from: P, to: P, more: P[] = []): (c: HitCtx) => void {
  const form = fx.form ?? 'summon'
  const miss = !!fx.miss
  const s = fx.size
  const pw = fx.power
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  const same = dist < 2
  const ang = same ? -Math.PI / 2 : Math.atan2(to.y - from.y, to.x - from.x)
  const ux = Math.cos(ang)
  const uy = Math.sin(ang)
  const nx = -uy
  const ny = ux
  const c1 = hex(fx.color, 0xa46cff)
  const c2 = hex(fx.color2, 0xf0e2ff)
  const dark = mix(c1, 0x05030a, 0.72)
  const mat = materialOf(fx)
  const R = Math.max(CELL * 0.6, fx.radius * CELL)
  const living = livingMaterial(fx) ?? 'force'
  const own = rnd(0, 90)
  /** The spell's living material in a shape. */
  const body = (c: HitCtx, layer: keyof PaintLayers, shape: Shape, at: P, rx: number, ry: number, rot: number, look: Partial<BodyLook> & { k: number }): void =>
    c.paint.body(layer, shape, living, at, rx, ry, rot, { t: c.el / 1000 / Math.max(0.4, c.factor), c1, c2, seed: own, ...look })
  /** Light from above on a creature: comes down by `hit`, fades by `end`. */
  const shaft = (c: HitCtx, at: P, w: number, k: number, down: number, hit: number, end: number, alpha = 1): void => {
    if (k <= down || k >= end) return
    const top = at.y - CELL * 12
    const bottom = top + (at.y + w * 0.35 - top) * easeIn(ramp(k, down, hit))
    const h = (bottom - top) / 2
    if (h > 8) body(c, 'sky', 'shaft', { x: at.x, y: top + h }, h, w, Math.PI / 2, { k: ramp(k, hit, end), alpha })
  }
  const fl = new Floaters(c1, c2, s)
  const once = new Set<string>()
  const first = (key: string): boolean => (once.has(key) ? false : !!once.add(key))
  const targets = [to, ...more]
  const count = fx.count > 1 ? fx.count : 0
  /** A shake and a flash scaled by the spell's power. */
  const boom = (c: HitCtx, shake: number, flash: number, color = c1): void => {
    if (shake > 0) c.shake(Math.min(1, shake * pw), 380 * c.factor)
    if (flash > 0) c.flash(color, Math.min(0.35, flash * pw), 260 * c.factor)
  }
  /** A lead-in: a glowing seed flies from the caster to where the spell lands. */
  const seed = (c: HitCtx, k: number, until: number, at: P = to): void => {
    if (same || k >= until) return
    const p = lerp(from, at, easeInOut(k / until))
    const way = Math.atan2(at.y - from.y, at.x - from.x)
    body(c, 'air', 'comet', { x: p.x - Math.cos(way) * 26 * s, y: p.y - Math.sin(way) * 26 * s }, 42 * s, 18 * s, way, { k: 0 })
    c.paint.glow('air', p, 26 * s, c1, 0.4)
    c.paint.glow('air', p, 9 * s, mix(c2, 0xffffff, 0.4), 0.9)
    if (Math.random() < 0.6) fl.add('mote', p, { color: Math.random() < 0.5 ? c1 : c2, life: rnd(300, 500), size: rnd(2, 4) * s })
  }

  // ------------------------------------------------------------------------------------------ summon
  // A circle burns itself into the floor (rings, runes, a six-pointed star), light pours up out of it with the
  // material spiralling in, a crack of light, and the creature (or creatures) steps out, eyes lighting last.
  const summonSpots: P[] = count ? Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + 0.4
    const r = Math.min(R, CELL * 1.6) * 0.55
    return { x: to.x + Math.cos(a) * r, y: to.y + Math.sin(a) * r }
  }) : [to]
  const summon = (c: HitCtx, k: number): void => {
    const g = c.glow
    const gr = c.ground
    const r = clamp(R, CELL * 0.55, CELL * 1.6)
    seed(c, k, 0.14)
    const dk = easeOut(ramp(k, 0.1, 0.42))
    const fade = fadeOut(k, 0.82)
    const rot = c.el / 1400
    if (dk > 0) {
      c.floor.circle(to.x, to.y, r * 1.08).fill({ color: 0x000000, alpha: 0.28 * fade * dk })
      arcStroke(c.floorGlow, to, r, rot, rot + dk * Math.PI * 2, 3.2 * s, c1, 0.95 * fade)
      arcStroke(c.floorGlow, to, r * 1.06, rot, rot + dk * Math.PI * 2, 1.4, c2, 0.6 * fade)
      arcStroke(c.floorGlow, to, r * 0.8, -rot * 1.4, -rot * 1.4 - dk * Math.PI * 2, 2.2 * s, c2, 0.85 * fade)
      for (let i = 0; i < 14; i++) {
        if (i / 14 > dk) break
        const a = rot + (i / 14) * Math.PI * 2
        rune(c.floorGlow, { x: to.x + Math.cos(a) * r * 0.9, y: to.y + Math.sin(a) * r * 0.9 }, r * 0.1, i, a + Math.PI / 2, c2, 0.9 * fade)
      }
      // The star, edge by edge.
      const v = (j: number): P => {
        const a = -rot * 0.6 + (j / 6) * Math.PI * 2 - Math.PI / 2
        return { x: to.x + Math.cos(a) * r * 0.8, y: to.y + Math.sin(a) * r * 0.8 }
      }
      const edges: [number, number][] = [[0, 2], [2, 4], [4, 0], [1, 3], [3, 5], [5, 1]]
      for (const [i, [a, b]] of edges.entries()) {
        const ek = clamp(dk * 6 - i)
        if (ek <= 0) break
        const p = v(a)
        const q = lerp(p, v(b), ek)
        c.floorGlow.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: c1, width: 2.4 * s, alpha: 0.85 * fade, cap: 'round' })
      }
    }
    // Light pours up; the material spirals in.
    const pk = bell(k, 0.32, 0.86)
    if (pk > 0) {
      c.paint.glow('floor', to, r * 1.8, c1, 0.5 * pk)
      body(c, 'air', 'vortex', to, r * 0.95, r * 0.95, 0, { k: 1, alpha: 0.75 * pk })
      c.paint.glow('air', to, r * 0.7, c2, 0.4 * pk)
      if (k < 0.64) {
        for (let i = 0; i < 3; i++) {
          const a = rnd(0, Math.PI * 2)
          const p = { x: to.x + Math.cos(a) * r * 1.1, y: to.y + Math.sin(a) * r * 1.1 }
          const sp = r * 1.6
          fl.add(mat === 'fire' ? 'ember' : mat === 'plant' ? 'leaf' : mat === 'earth' ? 'ash' : 'mote', p, { vx: -Math.sin(a) * sp - Math.cos(a) * sp * 0.9, vy: Math.cos(a) * sp - Math.sin(a) * sp * 0.9, life: 520, size: rnd(3, 5) * s, color: Math.random() < 0.5 ? c1 : c2, low: mat === 'plant' || mat === 'earth' })
        }
      }
    }
    if (k > 0.64 && first('arrive')) {
      boom(c, 0.4, 0.14)
      for (const p of summonSpots) fl.burst(mat, p, 22, CELL * 2.2)
    }
    const rk = ramp(k, 0.64, 0.95)
    if (rk > 0 && rk < 1) {
      body(c, 'air', 'blast', to, r * 1.3, r * 1.3, 0, { k: rk })
    }
    // The arrivals: dark shapes with a burning rim that solidify, then their eyes light.
    const ak = easeOut(ramp(k, 0.64, 0.8))
    if (ak > 0) {
      for (const [i, p] of summonSpots.entries()) {
        const sc = (count ? 0.75 : 0.95) * ak * (1 + 0.12 * bell(k, 0.66, 0.78))
        const solid = ramp(k, 0.7, 0.9)
        const out = fadeOut(k, 0.9)
        gr.circle(p.x, p.y + 4, TOK * sc).fill({ color: 0x000000, alpha: 0.35 * out })
        gr.circle(p.x, p.y, TOK * sc).fill({ color: dark, alpha: (0.55 + 0.35 * solid) * out })
        g.circle(p.x, p.y, TOK * sc).stroke({ color: c2, width: 3 * (1 - solid * 0.6), alpha: 0.9 * out })
        g.circle(p.x, p.y, TOK * sc * 1.15).stroke({ color: c1, width: 6, alpha: 0.3 * (1 - solid) * out })
        const ek = ramp(k, 0.74 + i * 0.015, 0.8 + i * 0.015)
        if (ek > 0) {
          const blink = Math.sin(c.el / 90 + i) > 0.97 ? 0.2 : 1
          for (const sx of [-1, 1]) {
            const e = { x: p.x + sx * TOK * 0.3 * sc, y: p.y - TOK * 0.18 * sc }
            c.paint.disc('air', e, 5 * s * sc, c1, 0.4 * ek * out)
            c.paint.disc('air', e, 2.2 * s * sc, 0xffffff, ek * blink * out)
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------ portal
  // A slit of light splits the air and yawns open into a swirling ring; light spills from it, the material is drawn
  // in and then thrown out, and it snaps shut.
  const portal = (c: HitCtx, k: number): void => {
    const g = c.glow
    const gr = c.ground
    const r = clamp(R, CELL * 0.6, CELL * 1.5)
    seed(c, k, 0.12)
    const open = easeOut(ramp(k, 0.12, 0.38)) * (1 - easeIn(ramp(k, 0.8, 0.97)))
    if (open <= 0) return
    const rot = ang + Math.PI / 2
    const ry = r * Math.max(0.04, open)
    oval(gr, to, r * 1.05, ry * 1.05, rot, 0x000000, 0.5)
    oval(gr, to, r, ry, rot, dark, 0.85)
    // The swirl inside.
    body(c, 'air', 'vortex', to, r * 1.1, ry * 1.1, rot, { k: 1, alpha: 0.9 * open })
    c.paint.glow('floor', to, r * 2, c1, 0.5 * open)
    for (let arm = 0; arm < 4; arm++) {
      const pts: P[] = []
      for (let i = 0; i <= 18; i++) {
        const f = i / 18
        const a = c.el / 260 + arm * (Math.PI / 2) + f * 3.2
        const rr = f * 0.92
        const x = Math.cos(a) * r * rr
        const y = Math.sin(a) * ry * rr
        pts.push({ x: to.x + x * Math.cos(rot) - y * Math.sin(rot), y: to.y + x * Math.sin(rot) + y * Math.cos(rot) })
      }
      path(g, pts, 1.6 * s, arm % 2 ? c1 : c2, 0.35 * open)
    }
    c.paint.bit('air', 'soft', to, r * 1.1, ry * 1.1, rot, c2, 0.8 * open)
    // The rim.
    const rim: P[] = []
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2
      const x = Math.cos(a) * r
      const y = Math.sin(a) * ry
      rim.push({ x: to.x + x * Math.cos(rot) - y * Math.sin(rot), y: to.y + x * Math.sin(rot) + y * Math.cos(rot) })
    }
    path(g, rim, 9 * s, c1, 0.35 * open)
    path(g, rim, 3 * s, c2, 0.95 * open)
    // Light spilling out.
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + c.el / 2000
      const len = r * (1.3 + 0.35 * Math.sin(c.el / 120 + i * 2))
      g.moveTo(to.x + Math.cos(a) * r * 0.5, to.y + Math.sin(a) * r * 0.5).lineTo(to.x + Math.cos(a) * len, to.y + Math.sin(a) * len).stroke({ color: c1, width: 3, alpha: 0.18 * open, cap: 'round' })
    }
    if (k < 0.6 && Math.random() < 0.8) {
      const a = rnd(0, Math.PI * 2)
      const p = { x: to.x + Math.cos(a) * r * 1.6, y: to.y + Math.sin(a) * r * 1.6 }
      fl.add('mote', p, { vx: (to.x - p.x) * 2, vy: (to.y - p.y) * 2, life: 450, color: c2, size: rnd(2, 4) * s })
    }
    if (k > 0.38 && first('open')) {
      boom(c, 0.3, 0.12)
      fl.burst(mat, to, 30, CELL * 2)
    }
    if (k > 0.8 && first('shut')) fl.burst(mat, to, 16, CELL * 1.4)
  }

  // ------------------------------------------------------------------------------------------ vines
  // Roots tear up through the floor and spread, thorned and writhing; the nearest coil round each creature and
  // squeeze. Resisted: the coils snap and spray splinters.
  const vineN = Math.min(16, 7 + Math.floor(R / CELL) * 3)
  const vines = Array.from({ length: vineN }, (_, i) => ({ a: (i / vineN) * Math.PI * 2 + rnd(-0.3, 0.3), len: rnd(0.55, 1) * Math.max(CELL * 0.9, R), bend: rnd(-1, 1), ph: rnd(0, 6), w: rnd(0.7, 1.2) }))
  const vineColor = mix(c1, 0x16260e, 0.55)
  const vinePath = (v: { a: number; len: number; bend: number; ph: number }, upTo: number, el: number, base: P = to, toward?: P): P[] => {
    const pts: P[] = []
    const n = 14
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * upTo
      if (toward) {
        const p = lerp(base, toward, u)
        const dx = toward.x - base.x
        const dy = toward.y - base.y
        const d = Math.hypot(dx, dy) || 1
        const w = Math.sin(u * Math.PI * 2 + v.ph + el / 400) * CELL * 0.18 * Math.sin(u * Math.PI)
        pts.push({ x: p.x - (dy / d) * w, y: p.y + (dx / d) * w })
      } else {
        const a = v.a + v.bend * u * 0.9 + Math.sin(u * 5 + v.ph + el / 500) * 0.18
        pts.push({ x: base.x + Math.cos(a) * u * v.len, y: base.y + Math.sin(a) * u * v.len })
      }
    }
    return pts
  }
  const drawVine = (c: HitCtx, pts: P[], w: number, alpha: number): void => {
    taper(c.ground, pts, 16 * s * w, 3, vineColor, 0.97 * alpha)
    path(c.ground, pts, 2.2, mix(vineColor, 0x000000, 0.5), 0.6 * alpha)
    path(c.glow, pts, 2, c2, 0.35 * alpha)
    for (let i = 2; i < pts.length - 1; i += 2) {
      const a = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x) + (i % 4 ? 1.3 : -1.3)
      const p = pts[i]
      const t = 9 * s * w * (1 - i / pts.length)
      c.ground.poly([p.x + Math.cos(a - 0.4) * 2, p.y + Math.sin(a - 0.4) * 2, p.x + Math.cos(a) * t, p.y + Math.sin(a) * t, p.x + Math.cos(a + 0.4) * 2, p.y + Math.sin(a + 0.4) * 2]).fill({ color: mix(vineColor, 0xd8c890, 0.35), alpha })
    }
  }
  const vinesForm = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1)
    if (k > 0.08 && first('burst')) {
      boom(c, 0.3, 0)
      fl.burst('earth', to, 18, CELL * 1.6)
      fl.burst('plant', to, 14, CELL * 1.8, c1, c2)
    }
    const gk = easeOut(ramp(k, 0.08, 0.5))
    const fade = fadeOut(k, 0.84)
    if (gk > 0) {
      c.floor.circle(to.x, to.y, CELL * 0.4 * gk).fill({ color: 0x1a120a, alpha: 0.6 * fade })
      for (const v of vines) {
        const pts = vinePath(v, gk, c.el)
        drawVine(c, pts, v.w, fade)
        if (gk < 0.95 && Math.random() < 0.08) fl.add('leaf', pts[pts.length - 1], { color: Math.random() < 0.5 ? c1 : c2, low: true, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 900, size: rnd(4, 6) * s, spin: rnd(-4, 4) })
      }
    }
    // Coils round each creature caught.
    const ck = easeOut(ramp(k, 0.35, 0.66))
    for (const [ti, p] of targets.entries()) {
      if (ck <= 0) break
      const base = p
      if (ti > 0 || Math.hypot(p.x - to.x, p.y - to.y) > 4) drawVine(c, vinePath(vines[ti % vines.length], ck, c.el, to, p), 1, fade)
      const snap = miss && k > 0.7
      const squeeze = 1 - 0.1 * bell(k, 0.68, 0.8)
      const loops = snap ? 0 : ck * 2.6
      for (let j = 0; j < 3; j++) {
        const lk = clamp(loops - j)
        if (lk <= 0) break
        const r0 = TOK * (1.18 - j * 0.12) * squeeze
        const a0 = j * 2.1 + c.el / 900
        const pts: P[] = []
        for (let i = 0; i <= 24; i++) {
          const a = a0 + (i / 24) * Math.PI * 2 * lk
          const rr = r0 * (1 + Math.sin(a * 3) * 0.05)
          pts.push({ x: base.x + Math.cos(a) * rr, y: base.y + Math.sin(a) * rr * 0.92 })
        }
        taper(c.ground, pts, 12 * s, 8 * s, vineColor, 0.97 * fade)
        path(c.glow, pts, 1.2, c2, 0.3 * fade)
      }
      if (k > 0.7 && first(`squeeze${ti}`)) {
        if (miss) {
          fl.spray('chip', p, 16, CELL * 2.4, { color: vineColor, low: true })
          fl.burst('plant', p, 10, CELL * 1.6, c1, c2)
        } else {
          c.shake(0.25, 200 * c.factor)
          fl.spray('spark', p, 8, CELL * 1.2, { color: c2 })
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------ tentacles
  // A pool of night spreads; black tentacles rise out of it, swaying, rimmed in a cold light, and the nearest lash
  // out at each creature.
  const tentN = Math.min(14, 7 + Math.floor(R / CELL) * 2)
  const tents = Array.from({ length: tentN }, (_, i) => {
    const a = rnd(0, Math.PI * 2)
    const rr = Math.sqrt(rnd(0.02, 0.7)) * R * 0.85
    return { base: { x: to.x + Math.cos(a) * rr, y: to.y + Math.sin(a) * rr }, a: rnd(0, Math.PI * 2), len: CELL * rnd(1.1, 1.8) * s, ph: rnd(0, 6), t0: rnd(0.12, 0.32), i }
  })
  // Each creature gets the two tentacles nearest it.
  const grabs = new Map<number, P>()
  for (const p of targets) {
    const order = tents.filter((t) => !grabs.has(t.i)).sort((a, b) => Math.hypot(a.base.x - p.x, a.base.y - p.y) - Math.hypot(b.base.x - p.x, b.base.y - p.y))
    for (const t of order.slice(0, 2)) grabs.set(t.i, p)
  }
  const tentacles = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1)
    const pk = easeOut(ramp(k, 0.05, 0.3))
    const fade = fadeOut(k, 0.85)
    if (pk > 0) {
      c.floor.circle(to.x, to.y, R * pk * 1.05).fill({ color: 0x000000, alpha: 0.35 * fade })
      c.floor.circle(to.x, to.y, R * pk).fill({ color: 0x05030a, alpha: 0.3 * fade })
      c.floor.circle(to.x, to.y, R * pk * 0.6).fill({ color: 0x05030a, alpha: 0.25 * fade })
      c.floorGlow.circle(to.x, to.y, R * pk).stroke({ color: c1, width: 2, alpha: 0.5 * fade })
    }
    if (k > 0.1 && first('pool')) boom(c, 0.25, 0)
    for (const t of tents) {
      const rk = easeOut(ramp(k, t.t0, t.t0 + 0.22))
      if (rk <= 0) continue
      const grab = grabs.get(t.i)
      const lash = grab ? easeInOut(ramp(k, 0.5, 0.66)) * (1 - ramp(k, 0.82, 0.95) * 0.6) : 0
      const toA = grab ? Math.atan2(grab.y - t.base.y, grab.x - t.base.x) : t.a
      const reach = grab ? Math.max(t.len, Math.hypot(grab.x - t.base.x, grab.y - t.base.y) * (miss ? 0.75 : 1)) : t.len
      const pts: P[] = []
      const n = 16
      for (let i = 0; i <= n; i++) {
        const u = i / n
        const sway = Math.sin(c.el / 260 + u * 4 + t.ph) * 0.7 * u * (1 - lash * 0.8)
        const a = t.a + (toA - t.a) * lash + sway
        const L = (t.len + (reach - t.len) * lash) * rk
        pts.push({ x: t.base.x + Math.cos(a) * u * L, y: t.base.y + Math.sin(a) * u * L })
      }
      // It comes up out of a hole of its own, not out of nothing.
      const hole = ramp(k, t.t0, t.t0 + 0.08)
      oval(c.ground, t.base, 17 * s * hole, 14 * s * hole, t.a, 0x020104, 0.92 * fade)
      oval(c.glow, t.base, 20 * s * hole, 17 * s * hole, t.a, c1, 0.14 * fade)
      taper(c.ground, pts, 22 * s, 2, 0x0e0814, 0.97 * fade)
      c.ground.circle(t.base.x, t.base.y, 11 * s * hole).fill({ color: 0x0e0814, alpha: 0.97 * fade })
      taper(c.ground, pts, 12 * s, 1, mix(c1, 0x000000, 0.55), 0.9 * fade)
      path(c.glow, pts, 2.2, c1, 0.55 * fade)
      for (let i = 4; i < n; i += 3) c.paint.disc('air', pts[i], 2.6 * s, c2, 0.7 * fade)
      if (grab && k > 0.64 && first(`lash${t.i}`)) {
        if (miss) fl.spray('puff', grab, 6, CELL, { color: dark, low: true })
        else {
          c.shake(0.3 * pw, 220 * c.factor)
          fl.spray('spark', grab, 10, CELL * 1.6, { color: c2 })
          fl.spray('puff', grab, 8, CELL, { color: dark, low: true })
        }
      }
    }
    if (!miss && k > 0.64) for (const p of targets) c.glow.circle(p.x, p.y, TOK * 1.1).stroke({ color: c1, width: 3, alpha: 0.5 * bell(k, 0.64, 0.95) })
  }

  // ------------------------------------------------------------------------------------------ wall
  // A wall heaves itself up block by block along a line across the spell's path: stone, ice, water, wind, light,
  // sand, thorns or fire, by the material.
  const wallLen = Math.max(CELL, fx.length * CELL)
  const wallThick = Math.max(CELL * 0.4, fx.width * CELL * 0.75)
  const wallDirX = same ? 1 : nx
  const wallDirY = same ? 0 : ny
  const segN = Math.max(2, Math.ceil(wallLen / (CELL * 0.5)))
  const segs = Array.from({ length: segN }, (_, i) => ({ at: { x: to.x + wallDirX * (i / (segN - 1) - 0.5) * wallLen, y: to.y + wallDirY * (i / (segN - 1) - 0.5) * wallLen }, h: rnd(0.85, 1.15), v: rnd(0, 6) }))
  const wall = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1, segs[0].at)
    const fade = fadeOut(k, 0.88)
    const segLen = wallLen / segN
    const solid = mat === 'earth' || mat === 'plain' || mat === 'plant'
    if (!solid) {
      // Fire, ice, water, wind and light: one living wall that rises from one end to the other.
      const thick = (wallThick / 2) * (mat === 'fire' ? 2 : 1.35) + 6
      body(c, 'air', 'bank', to, wallLen / 2 + segLen * 0.5, thick, Math.atan2(wallDirY, wallDirX), { k: k < 0.88 ? 0.3 * ramp(k, 0.08, 0.55) : 0.7 + 0.3 * ramp(k, 0.88, 1), alpha: fade > 0 ? 1 : 0 })
      for (const [i, sg] of segs.entries()) if (i % 3 === 1) c.paint.glow('floor', sg.at, wallThick * 1.6 + CELL * 0.6, c1, 0.35 * fade * ramp(k, 0.1 + 0.42 * (i / segN), 0.3 + 0.42 * (i / segN)))
    }
    for (const [i, sg] of segs.entries()) {
      const t0 = 0.08 + 0.42 * (i / segN)
      const rk = easeOut(ramp(k, t0, t0 + 0.16))
      if (rk <= 0) continue
      const pop = 1 + 0.18 * bell(k, t0 + 0.08, t0 + 0.22)
      const hw = (segLen / 2) * 1.08
      const ht = (wallThick / 2) * rk * pop * sg.h
      const p = sg.at
      const quad = (w: number, t: number): number[] => [
        p.x - wallDirX * w - wallDirY * -t, p.y - wallDirY * w - wallDirX * t,
        p.x + wallDirX * w - wallDirY * -t, p.y + wallDirY * w - wallDirX * t,
        p.x + wallDirX * w + wallDirY * -t, p.y + wallDirY * w + wallDirX * t,
        p.x - wallDirX * w + wallDirY * -t, p.y - wallDirY * w + wallDirX * t
      ]
      if (k > t0 + 0.02 && first(`seg${i}`)) {
        const sideA = { x: p.x - wallDirY * -wallThick * 0.7, y: p.y + wallDirX * wallThick * 0.7 }
        const sideB = { x: p.x + wallDirY * -wallThick * 0.7, y: p.y - wallDirX * wallThick * 0.7 }
        if (mat === 'earth' || mat === 'plain') {
          fl.spray('puff', sideA, 2, CELL * 0.8, { color: 0x8a7f6c, low: true })
          fl.spray('puff', sideB, 2, CELL * 0.8, { color: 0x8a7f6c, low: true })
          fl.spray('chip', p, 3, CELL * 1.6, { color: mix(c1, 0x6a5e4c, 0.5), low: true })
          if (i % 3 === 0) c.shake(0.18 * pw, 160 * c.factor)
        } else fl.burst(mat, p, 5, CELL * 1.2)
      }
      switch (mat) {
        case 'earth':
        case 'plain': {
          const stone = mix(c1, 0x6e665a, 0.55)
          c.ground.poly(quad(hw + 2, ht + 3)).fill({ color: 0x000000, alpha: 0.35 * fade })
          c.ground.poly(quad(hw, ht)).fill({ color: stone, alpha: 0.97 * fade })
          c.ground.poly(quad(hw * 0.85, ht * 0.6)).fill({ color: mix(stone, 0xffffff, 0.18), alpha: 0.9 * fade })
          // A mortar line between blocks and a crack.
          c.ground.moveTo(p.x + wallDirX * hw - wallDirY * -ht, p.y + wallDirY * hw - wallDirX * ht).lineTo(p.x + wallDirX * hw + wallDirY * -ht, p.y + wallDirY * hw + wallDirX * ht).stroke({ color: 0x2a241c, width: 2, alpha: 0.8 * fade })
          if (fx.glow > 0.5) c.glow.poly(quad(hw, ht)).fill({ color: c2, alpha: 0.08 * fade * fx.glow })
          break
        }
        case 'ice': {
          c.ground.poly(quad(hw, ht)).fill({ color: mix(c1, 0xffffff, 0.3), alpha: 0.4 * fade })
          sparkle(c.glow, { x: p.x + wallDirX * hw * 0.4, y: p.y + wallDirY * hw * 0.4 }, 6 * s * (0.6 + 0.4 * Math.sin(c.el / 150 + sg.v)), 0xffffff, 0.8 * fade, c.el / 400)
          break
        }
        case 'water': {
          if (Math.random() < 0.15) fl.add('drop', { x: p.x + rnd(-hw, hw) * wallDirX, y: p.y + rnd(-hw, hw) * wallDirY }, { color: c2, low: true, vx: rnd(-30, 30), vy: rnd(-30, 30), life: 500, size: rnd(3, 5) * s })
          break
        }
        case 'wind':
          break
        case 'plant': {
          c.ground.poly(quad(hw, ht)).fill({ color: vineColor, alpha: 0.85 * fade })
          for (let j = 0; j < 4; j++) {
            const a = sg.v + j * 1.7
            const q = { x: p.x + wallDirX * hw * Math.cos(a) * 0.8, y: p.y + wallDirY * hw * Math.cos(a) * 0.8 }
            c.ground.poly([q.x, q.y, q.x + Math.cos(a) * 9 * s, q.y + Math.sin(a) * 9 * s, q.x + 3, q.y + 3]).fill({ color: mix(vineColor, 0xd8c890, 0.4), alpha: fade })
          }
          break
        }
        default: {
          if (Math.random() < 0.25) fl.burst(mat, { x: p.x + rnd(-hw, hw) * wallDirX, y: p.y + rnd(-hw, hw) * wallDirY }, 1, CELL * 0.6)
        }
      }
    }
    if (k > 0.55 && first('done')) boom(c, 0.25, 0.08)
  }

  // ------------------------------------------------------------------------------------------ sphere
  // Light gathers round the creature and snaps shut into a sphere: water fills it, lightning crawls inside it, or a
  // shimmer of force; resisted, it shatters.
  const sphere = (c: HitCtx, k: number): void => {
    seed(c, k, 0.12)
    const r = Math.max(TOK * 1.3, R)
    const gk = easeOut(ramp(k, 0.12, 0.36)) * (1 + 0.12 * bell(k, 0.33, 0.46))
    const broke = miss && k > 0.46
    const fade = broke ? 0 : fadeOut(k, 0.85)
    if (k < 0.3) {
      for (let i = 0; i < 2; i++) {
        const a = rnd(0, Math.PI * 2)
        const p = { x: to.x + Math.cos(a) * r * 1.5, y: to.y + Math.sin(a) * r * 1.5 }
        fl.add('mote', p, { vx: (to.x - p.x) * 1.6, vy: (to.y - p.y) * 1.6, life: 420, color: c2, size: rnd(2, 4) * s })
      }
    }
    if (gk > 0 && fade > 0) {
      const rr = r * gk
      body(c, 'air', 'shell', to, rr / 0.87, rr / 0.87, 0, { k: 1, alpha: fade })
      c.paint.glow('floor', to, rr * 1.7, c1, 0.35 * fade)
      if (living !== 'force') c.glow.circle(to.x, to.y, rr).stroke({ color: c2, width: 2 * s, alpha: 0.5 * fade })
      arcStroke(c.glow, to, rr * 0.8, -2.5, -1.4, 4 * s, 0xffffff, 0.45 * fade)
      if (mat === 'magic' || mat === 'plain' || mat === 'light') {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + c.el / 1800
          arcStroke(c.glow, { x: to.x + Math.cos(a) * rr * 0.5, y: to.y + Math.sin(a) * rr * 0.5 }, rr * 0.5, a + 2.1, a + 4.2, 1.2, c2, 0.3 * fade)
        }
      }
      if (mat === 'lightning' && Math.random() < 0.6) {
        const pts: P[] = []
        let a = rnd(0, Math.PI * 2)
        for (let i = 0; i < 6; i++) {
          a += rnd(-0.8, 0.8)
          const d = rnd(0.1, 0.9) * rr
          pts.push({ x: to.x + Math.cos(a) * d, y: to.y + Math.sin(a) * d })
        }
        path(c.glow, pts, 2, c2, 0.9 * fade)
      }
      if (mat === 'water' && Math.random() < 0.4) fl.add('mote', { x: to.x + rnd(-rr, rr) * 0.7, y: to.y + rr * 0.5 }, { vy: -rr * 1.2, life: 600, color: c2, size: rnd(2, 3.5) * s })
      if (mat === 'fire' && Math.random() < 0.5) fl.add('ember', { x: to.x + rnd(-rr, rr) * 0.6, y: to.y + rnd(-rr, rr) * 0.6 }, { vy: -40, life: 500, color: c2, size: 3 * s })
    }
    if (k > 0.34 && first('lock')) boom(c, 0.25, 0.1)
    if (broke && first('break')) {
      boom(c, 0.3, 0.12, c2)
      fl.spray('chip', to, 26, r * 3, { color: c2 })
      fl.burst(mat, to, 14, CELL * 1.6)
    }
  }

  // ------------------------------------------------------------------------------------------ charm
  // Twin ribbons wind from the caster into the creature's eyes; a swirl spins over its head, its eyes light, and a
  // heart (or, twin: a crown of command) pulses over it. Resisted: the swirl cracks and the ribbons fall apart.
  const charm = (c: HitCtx, k: number): void => {
    const g = c.glow
    const mouth = { x: from.x, y: from.y - TOK * 0.3 }
    for (const [ti, p] of targets.entries()) {
      const tk = easeOut(ramp(k, 0.04 + ti * 0.04, 0.38 + ti * 0.04))
      const cracked = miss && k > 0.48
      const fade = cracked ? 1 - ramp(k, 0.48, 0.6) : fadeOut(k, 0.84)
      const head = { x: p.x, y: p.y - TOK * 0.15 }
      if (!same && tk > 0 && fade > 0) {
        for (let j = 0; j < 2; j++) {
          const pts: P[] = []
          const dx = head.x - mouth.x
          const dy = head.y - mouth.y
          const d = Math.hypot(dx, dy) || 1
          for (let i = 0; i <= 30; i++) {
            const u = (i / 30) * tk
            const w = Math.sin(u * Math.PI * 5 + c.el / 110 + j * Math.PI) * CELL * 0.2 * Math.sin(u * Math.PI)
            pts.push({ x: mouth.x + dx * u - (dy / d) * w, y: mouth.y + dy * u + (dx / d) * w })
          }
          path(g, pts, 7 * s, j ? c1 : c2, 0.5 * fade)
          path(g, pts, 1.4, 0xffffff, 0.5 * fade)
          if (Math.random() < 0.25 && tk < 1) fl.add(Math.random() < 0.5 ? 'heart' : 'mote', pts[pts.length - 1], { color: j ? c1 : c2, vy: -20, life: 700, size: rnd(5, 8) * s })
        }
      }
      const sk = ramp(k, 0.3 + ti * 0.04, 0.45 + ti * 0.04)
      if (sk > 0 && fade > 0) {
        // The swirl over its head.
        for (let arm = 0; arm < 3; arm++) {
          const pts: P[] = []
          for (let i = 0; i <= 20; i++) {
            const f = i / 20
            const a = -c.el / 160 + arm * ((Math.PI * 2) / 3) + f * 4
            pts.push({ x: head.x + Math.cos(a) * TOK * 1.7 * f * sk, y: head.y + Math.sin(a) * TOK * 1.7 * f * sk })
          }
          path(g, pts, 3.4 * s, arm % 2 ? c1 : c2, 0.75 * fade)
        }
        for (const sx of [-1, 1]) {
          const e = { x: p.x + sx * TOK * 0.28, y: p.y - TOK * 0.12 }
          c.paint.disc('air', e, 6 * s, c1, 0.4 * fade * sk)
          c.paint.disc('air', e, 2.6 * s, 0xffffff, 0.95 * fade * sk)
        }
      }
      if (!miss && k > 0.62 + ti * 0.03) {
        const hk = bell(k, 0.62 + ti * 0.03, 0.98)
        if (fx.twin) {
          // A crown of command settles over it.
          const cy = p.y - TOK * 1.35 + (1 - easeOut(ramp(k, 0.62, 0.75))) * -TOK * 0.6
          const w = TOK * 0.75
          g.poly([p.x - w, cy + w * 0.35, p.x - w, cy - w * 0.15, p.x - w * 0.5, cy + w * 0.1, p.x, cy - w * 0.45, p.x + w * 0.5, cy + w * 0.1, p.x + w, cy - w * 0.15, p.x + w, cy + w * 0.35]).fill({ color: c1, alpha: 0.75 * hk })
          g.poly([p.x - w * 0.8, cy + w * 0.3, p.x + w * 0.8, cy + w * 0.3, p.x + w * 0.8, cy + w * 0.18, p.x - w * 0.8, cy + w * 0.18]).fill({ color: c2, alpha: 0.9 * hk })
        } else {
          const beat = 1 + 0.2 * Math.max(0, Math.sin(c.el / 110))
          heart(g, { x: p.x, y: p.y - TOK * 1.6 }, TOK * 1.0 * beat * (0.6 + 0.4 * hk), c1, 0.7 * hk)
          heart(g, { x: p.x, y: p.y - TOK * 1.6 }, TOK * 0.55 * beat, c2, 0.9 * hk)
        }
        if (first(`took${ti}`)) {
          boom(c, 0, 0.08)
          for (let i = 0; i < 6; i++) fl.add('heart', { x: p.x, y: p.y - TOK * 0.5 }, { color: i % 2 ? c1 : c2, vx: rnd(-60, 60), vy: rnd(-90, -40), life: rnd(800, 1100), size: rnd(5, 8) * s })
        }
      }
      if (cracked && first(`crack${ti}`)) {
        fl.spray('spark', head, 18, CELL * 1.8, { color: c2 })
        fl.spray('puff', head, 4, CELL * 0.6, { color: 0x8a8090, low: true })
      }
    }
  }

  // ------------------------------------------------------------------------------------------ curse
  // Smoke crawls along the floor from the caster to the creature; a black sigil brands itself beneath it and throbs
  // three heavy times, ash falls into it, an eye of ill luck opens over it and shuts, and the sigil sinks into it.
  const curse = (c: HitCtx, k: number): void => {
    const g = c.glow
    const gr = c.ground
    for (const [ti, p] of targets.entries()) {
      const tk = easeOut(ramp(k, 0.02 + ti * 0.03, 0.32 + ti * 0.03))
      if (!same && tk > 0 && tk < 1) {
        for (let j = 0; j < 3; j++) {
          const pts: P[] = []
          const dx = p.x - from.x
          const dy = p.y - from.y
          const d = Math.hypot(dx, dy) || 1
          for (let i = 0; i <= 20; i++) {
            const u = (i / 20) * tk
            const w = (Math.sin(u * 9 + j * 2 + c.el / 300) * 0.15 + (j - 1) * 0.18) * CELL * Math.sin(u * Math.PI)
            pts.push({ x: from.x + dx * u - (dy / d) * w, y: from.y + dy * u + (dx / d) * w })
          }
          taper(gr, pts, 4, 12 * s, 0x0a0610, 0.8 * (1 - tk * 0.3))
          path(g, pts, 1.8, c1, 0.7)
          if (Math.random() < 0.3) fl.add('smoke', pts[pts.length - 1], { color: dark, low: true, life: 600, size: rnd(4, 7) * s })
        }
      }
      const bk = ramp(k, 0.3 + ti * 0.03, 0.42 + ti * 0.03)
      const broke = miss && k > 0.55
      const sink = ramp(k, 0.82, 1)
      const fade = broke ? 1 - ramp(k, 0.55, 0.65) : 1 - sink
      if (bk <= 0 || fade <= 0) continue
      const slam = 1 + (1 - easeOut(bk)) * 0.8
      const throb = 1 - 0.12 * (bell(k, 0.48, 0.56) + bell(k, 0.6, 0.68) + bell(k, 0.72, 0.8))
      const r = TOK * 1.9 * slam * throb * (1 - sink * 0.4)
      const rot = c.el / 1500
      c.floor.circle(p.x, p.y, r * 1.1).fill({ color: 0x000000, alpha: 0.35 * fade })
      const star: number[] = []
      for (let i = 0; i < 16; i++) {
        const a = rot + (i / 16) * Math.PI * 2
        const rr = i % 2 ? r * 0.45 : r * 0.95
        star.push(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr)
      }
      c.floor.poly(star).fill({ color: 0x0a0610, alpha: 0.7 * fade })
      c.floorGlow.poly(star).stroke({ color: c1, width: 1.6, alpha: 0.7 * fade })
      c.floorGlow.circle(p.x, p.y, r).stroke({ color: c1, width: 4 * s, alpha: 0.95 * fade })
      c.floorGlow.circle(p.x, p.y, r * 1.25).stroke({ color: c1, width: 10 * s, alpha: 0.18 * fade })
      for (let i = 0; i < 8; i++) {
        const a = -rot * 2 + (i / 8) * Math.PI * 2
        rune(c.floorGlow, { x: p.x + Math.cos(a) * r * 1.12, y: p.y + Math.sin(a) * r * 1.12 }, r * 0.14, i + 2, a, c2, 0.75 * fade)
      }
      for (const [j, at] of [0.48, 0.6, 0.72].entries()) {
        const rk = ramp(k, at, at + 0.12)
        if (rk > 0 && rk < 1 && !broke) c.floorGlow.circle(p.x, p.y, r * (1.9 - rk * 0.9)).stroke({ color: c1, width: 4 * (1 - rk) + 1, alpha: 0.7 * (1 - rk) })
        if (k > at && !broke && first(`throb${ti}${j}`)) c.shake(0.15 * pw, 140 * c.factor)
      }
      if (k > 0.4 && k < 0.8 && Math.random() < 0.5 && !broke) fl.add('ash', { x: p.x + rnd(-r, r), y: p.y - CELL * rnd(0.6, 1.1) }, { vx: (p.x - (p.x + rnd(-r, r))) * 0.2, vy: CELL * 1.1, life: 700, color: 0x150c18, low: true, size: rnd(2, 4) * s })
      // The eye of ill luck.
      const ek = bell(k, 0.5, 0.86)
      if (ek > 0 && !broke) {
        const ey = p.y - TOK * 2.4
        const w = TOK * 1.3
        const o = Math.min(1, ek * 1.6) * 0.45
        const lens: number[] = []
        for (let i = 0; i <= 16; i++) lens.push(p.x - w + (i / 16) * 2 * w, ey - Math.sin((i / 16) * Math.PI) * w * o)
        for (let i = 16; i >= 0; i--) lens.push(p.x - w + (i / 16) * 2 * w, ey + Math.sin((i / 16) * Math.PI) * w * o)
        gr.poly(lens).fill({ color: 0x0a050c, alpha: 0.8 * ek })
        g.poly(lens).stroke({ color: c1, width: 2, alpha: 0.9 * ek })
        c.paint.disc('air', { x: p.x, y: ey }, w * o * 0.7, c1, 0.85 * ek)
        oval(gr, { x: p.x, y: ey }, w * o * 0.18, w * o * 0.6, 0, 0x000000, 0.9 * ek)
      }
      if (bk > 0.5 && first(`brand${ti}`)) {
        boom(c, 0.3, 0.06, dark)
        fl.spray('smoke', p, 8, CELL * 0.9, { color: dark, low: true })
      }
      if (broke && first(`break${ti}`)) {
        fl.spray('chip', p, 20, CELL * 2.4, { color: c1 })
        fl.spray('spark', p, 12, CELL * 1.8, { color: c2 })
      }
    }
  }

  // ------------------------------------------------------------------------------------------ drain
  // Ribbons of life are torn out of the creature and pulled into the caster (twin: the caster pours life into it),
  // beads of it pulsing along; the one drained greys, the one fed flares. Resisted: they snap back.
  const drain = (c: HitCtx, k: number): void => {
    const g = c.glow
    for (const [ti, p] of targets.entries()) {
      const src = fx.twin ? from : p
      const dst = fx.twin ? p : from
      const dx = dst.x - src.x
      const dy = dst.y - src.y
      const d = Math.hypot(dx, dy) || 1
      const hk = easeOut(ramp(k, 0.12, 0.45)) * (miss ? 0.55 : 1) * (miss ? 1 - ramp(k, 0.5, 0.7) : 1)
      const fade = fadeOut(k, 0.85)
      // The claws close on the one drained.
      const ck = bell(k, 0.0, 0.3)
      if (ck > 0) g.circle(src.x, src.y, TOK * (1.8 - ck * 0.7)).stroke({ color: c1, width: 3, alpha: 0.7 * ck })
      c.ground.circle(src.x, src.y, TOK * 1.05).fill({ color: 0x000000, alpha: 0.35 * bell(k, 0.15, 0.95) * (miss ? 0.4 : 1) })
      if (hk > 0) {
        for (let j = 0; j < 4; j++) {
          const pts: P[] = []
          for (let i = 0; i <= 24; i++) {
            const u = (i / 24) * hk
            const w = (Math.sin(u * Math.PI) * (j - 1.5) * 0.35 + Math.sin(u * Math.PI * 3 + c.el / 160 + j) * 0.07) * CELL
            pts.push({ x: src.x + dx * u - (dy / d) * w, y: src.y + dy * u + (dx / d) * w })
          }
          c.paint.stream('air', living, pts, 17 * s, { k: 0, t: c.el / 1000, c1, c2, alpha: 0.85 * fade, seed: own + j * 3 })
          path(g, pts, 1.6, c2, 0.45 * fade)
          // Beads flowing along it.
          if (!miss && k > 0.4 && k < 0.85) {
            for (let b = 0; b < 3; b++) {
              const u = ((c.el / 700 + b / 3 + j * 0.13) % 1)
              const q = pts[Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)))]
              c.paint.disc('air', q, 4 * s, c2, 0.9 * fade)
            }
          }
        }
      }
      if (!miss && k > 0.48 && first(`fed${ti}`)) {
        boom(c, 0.15, 0.08)
        fl.burst(mat === 'plain' ? 'light' : mat, dst, 18, CELL * 1.2)
      }
      const fk = bell(k, 0.48, 0.98)
      if (!miss && fk > 0) {
        c.paint.disc('air', dst, TOK * 1.15, c1, 0.18 * fk)
        g.circle(dst.x, dst.y, TOK * (1.1 + 0.15 * Math.sin(c.el / 90))).stroke({ color: c2, width: 2.5, alpha: 0.7 * fk })
        if (Math.random() < 0.4) fl.add('mote', { x: dst.x + rnd(-TOK, TOK), y: dst.y + rnd(-TOK, TOK) * 0.5 }, { vy: -50, life: 600, color: c2, size: rnd(2, 4) * s })
      }
      if (miss && k > 0.5 && first(`snap${ti}`)) fl.spray('spark', lerp(src, dst, 0.5), 14, CELL * 1.4, { color: c2 })
    }
  }

  // ------------------------------------------------------------------------------------------ revive
  // Rays of light gather on the body, a soul-light spirals down out of the sky into it, and its heart starts:
  // lub-dub, lub-dub, in rings; the ground blooms and motes rise.
  const soulStart = { x: to.x - CELL * 2.2, y: to.y - CELL * 2.6 }
  const revive = (c: HitCtx, k: number): void => {
    const g = c.glow
    const rk = ramp(k, 0, 0.3)
    if (rk < 1) {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.2
        const r0 = CELL * (2.6 - 2 * easeIn(rk))
        const r1 = r0 + CELL * 0.6
        g.moveTo(to.x + Math.cos(a) * r0, to.y + Math.sin(a) * r0).lineTo(to.x + Math.cos(a) * r1, to.y + Math.sin(a) * r1).stroke({ color: c2, width: 3, alpha: 0.7 * Math.sin(rk * Math.PI), cap: 'round' })
      }
    }
    const pk = bell(k, 0.12, 0.98)
    c.paint.glow('floor', to, CELL * 2, c1, 0.45 * pk)
    c.paint.glow('air', to, TOK * 1.5, c2, 0.3 * pk)
    shaft(c, to, CELL * 0.6, k, 0.3, 0.56, 1, 0.9)
    if (k > 0.56) body(c, 'air', 'blast', to, CELL * 1.5, CELL * 1.5, 0, { k: ramp(k, 0.56, 1) })
    // The soul-light.
    const sk = ramp(k, 0.18, 0.56)
    if (sk > 0 && sk < 1) {
      const e = easeInOut(sk)
      const sp = lerp(soulStart, to, e)
      const sw = Math.sin(e * Math.PI * 3) * CELL * 0.7 * (1 - e)
      const p = { x: sp.x + sw, y: sp.y - sw * 0.4 }
      c.paint.disc('air', p, 18 * s, c1, 0.3)
      c.paint.disc('air', p, 8 * s, 0xffffff, 0.95)
      fl.add('mote', p, { color: c2, life: 500, size: rnd(2, 4) * s })
    }
    if (k > 0.56 && first('soul')) {
      boom(c, 0.3, 0.2, c2)
      fl.burst(mat === 'plain' ? 'light' : mat, to, 40, CELL * 2)
      fl.spray('mote', to, 20, CELL * 1.6, { color: c2, lift: -40 })
    }
    for (const at of [0.6, 0.66, 0.78, 0.84]) {
      const hk = ramp(k, at, at + 0.14)
      if (hk > 0 && hk < 1) c.glow.circle(to.x, to.y, TOK * (1 + 1.4 * easeOut(hk))).stroke({ color: c1, width: 5 * (1 - hk) + 1, alpha: 0.8 * (1 - hk) })
    }
    if (k > 0.6 && Math.random() < 0.5) fl.add('mote', { x: to.x + rnd(-CELL, CELL), y: to.y + rnd(-CELL, CELL) * 0.6 }, { vy: -70, life: 700, color: Math.random() < 0.5 ? c1 : c2, size: rnd(2, 4) * s })
  }

  // ------------------------------------------------------------------------------------------ orbit
  // Spirits (or meteors, daggers, flakes) burst from the centre and wheel round it, trailing light, then flare
  // outward together.
  const orbitN = count || 6
  const orbit = (c: HitCtx, k: number): void => {
    const g = c.glow
    const ro = clamp(R, TOK * 1.5, CELL * 3.5)
    const gk = easeOut(ramp(k, 0.06, 0.32))
    const flare = 1 + 0.15 * bell(k, 0.68, 0.82)
    const fade = fadeOut(k, 0.86)
    const w = 2.2 + 1.6 * (1 - gk)
    if (k > 0.06 && first('spawn')) {
      boom(c, 0.15, 0.06)
      fl.burst(mat, to, 16, CELL * 1.4)
    }
    c.floor.circle(to.x, to.y, ro * gk).fill({ color: c1, alpha: 0.06 * fade })
    for (let i = 0; i < orbitN; i++) {
      const base = (i / orbitN) * Math.PI * 2
      const a = base + (c.el / 1000) * w
      const rr = ro * gk * flare
      const p = { x: to.x + Math.cos(a) * rr, y: to.y + Math.sin(a) * rr }
      if (gk <= 0) continue
      // The trail.
      const trail: P[] = []
      for (let j = 0; j <= 10; j++) {
        const ta = a - (j / 10) * 0.9
        trail.push({ x: to.x + Math.cos(ta) * rr, y: to.y + Math.sin(ta) * rr })
      }
      if (fx.head === 'shard') taper(g, trail, 14 * s, 0.5, c1, 0.45 * fade)
      else c.paint.stream('air', living === 'force' ? 'holy' : living, trail.reverse(), 24 * s, { k: 0, t: c.el / 1000, c1, c2, alpha: 0.9 * fade, seed: own + i * 5 })
      c.paint.glow('floor', p, CELL * 0.9 * s, c1, 0.4 * fade)
      if (fx.head === 'shard') {
        // A spinning dagger.
        const da = a + Math.PI / 2 + c.el / 60
        const L = 16 * s
        g.poly([p.x + Math.cos(da) * L, p.y + Math.sin(da) * L, p.x + Math.cos(da + 2.8) * L * 0.35, p.y + Math.sin(da + 2.8) * L * 0.35, p.x - Math.cos(da) * L * 0.5, p.y - Math.sin(da) * L * 0.5, p.x + Math.cos(da - 2.8) * L * 0.35, p.y + Math.sin(da - 2.8) * L * 0.35]).fill({ color: c2, alpha: 0.95 * fade })
      } else if (mat === 'fire') {
        c.paint.disc('air', p, 16 * s, c1, 0.5 * fade)
        c.ground.circle(p.x, p.y, 8 * s).fill({ color: 0x3a1a0a, alpha: 0.9 * fade })
        c.paint.disc('air', p, 4 * s, c2, 0.6 * fade)
        if (Math.random() < 0.3) fl.add('ember', p, { color: c2, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 400, size: 3 * s })
      } else {
        // A wisp with a face of light.
        c.paint.glow('air', p, 26 * s, c1, 0.4 * fade)
        c.paint.glow('air', p, 11 * s, mix(c2, 0xffffff, 0.4), 0.95 * fade)
        if (mat === 'ice') sparkle(g, p, 9 * s, 0xffffff, 0.8 * fade, c.el / 200, 3)
      }
    }
    if (k > 0.68 && first('flare')) {
      boom(c, 0.2, 0.08)
      g.circle(to.x, to.y, ro).stroke({ color: c2, width: 4, alpha: 0.6 })
    }
    const sk = ramp(k, 0.68, 0.9)
    if (sk > 0 && sk < 1) g.circle(to.x, to.y, ro * (1 + sk * 0.4)).stroke({ color: c2, width: 4 * (1 - sk) + 1, alpha: 0.7 * (1 - sk) })
  }

  // ------------------------------------------------------------------------------------------ cloud
  // A cloud billows out of a point and rolls over the area, churning slowly: fog, poison, darkness (light is drawn
  // in and swallowed), sleet (flakes fall), a storm (flashes inside).
  const puffs = Array.from({ length: Math.min(34, 14 + Math.floor(R / CELL) * 5) }, (_, i) => ({ a: rnd(0, Math.PI * 2), d: Math.sqrt(rnd(0, 1)) * 0.85, r: rnd(0.35, 0.65), ph: rnd(0, 6), i }))
  const isDark = ((c1 >> 16) & 255) + ((c1 >> 8) & 255) + (c1 & 255) < 120
  const crackles: { at: P; turn: number; el: number; seed: number }[] = []
  const cloud = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1)
    const e = easeOut(ramp(k, 0.06, 0.48))
    const fade = fadeOut(k, 0.86)
    if (e <= 0) return
    if (first('billow')) {
      boom(c, 0.15, 0)
      fl.spray('puff', to, 14, R * 2.2, { color: mix(c1, c2, 0.4), low: true, size: rnd(8, 14) * s, life: 900 })
    }
    c.paint.body('air', 'pool', living === 'lightning' ? 'cloud' : living, to, R * 1.16, R * 1.16, 0, { t: c.el / 1000, c1, c2: living === 'lightning' ? mix(c1, c2, 0.4) : c2, seed: own, k: k < 0.48 ? 0.25 * ramp(k, 0.06, 0.48) : 0.25 + 0.75 * ramp(k, 0.76, 1) })
    if (isDark) c.ground.circle(to.x, to.y, R * e * 0.94).fill({ color: c1, alpha: 0.45 * fade })
    for (const p of puffs) {
      const a = p.a + c.el / 5000 * (p.i % 2 ? 1 : -1)
      const q = { x: to.x + Math.cos(a) * p.d * R * e, y: to.y + Math.sin(a) * p.d * R * e }
      const rr = p.r * Math.min(R, CELL * 2.2) * (0.5 + 0.5 * e) * (1 + 0.08 * Math.sin(c.el / 400 + p.ph))
      c.paint.bit('air', 'puff', q, rr * 3, rr * 3, a, isDark ? c1 : p.i % 3 ? c1 : mix(c1, c2, 0.5), (isDark ? 0.8 : 0.42) * fade, false)
    }
    if (isDark && k < 0.8 && Math.random() < 0.7) {
      const a = rnd(0, Math.PI * 2)
      const p = { x: to.x + Math.cos(a) * R * 1.3, y: to.y + Math.sin(a) * R * 1.3 }
      fl.add('mote', p, { vx: (to.x - p.x) * 1.2, vy: (to.y - p.y) * 1.2, life: 550, color: c2, size: rnd(2, 3.5) * s })
    }
    if (mat === 'ice' && Math.random() < 0.8) fl.add('flake', { x: to.x + rnd(-R, R) * e, y: to.y - R * 0.6 + rnd(-R, R) * 0.5 * e }, { vy: CELL * 1.4, vx: CELL * 0.3, life: 600, color: c2, size: rnd(3, 5) * s })
    if (mat === 'lightning' && Math.random() < 0.06) crackles.push({ at: { x: to.x + rnd(-R, R) * 0.6 * e, y: to.y + rnd(-R, R) * 0.6 * e }, turn: rnd(0, 6.3), el: c.el, seed: rnd(0, 90) })
    for (const q of crackles) {
      const age = c.el - q.el
      if (age > 260) continue
      const reach = Math.min(R, CELL * 3) * 0.45
      const a = { x: q.at.x - Math.cos(q.turn) * reach, y: q.at.y - Math.sin(q.turn) * reach }
      const b = { x: q.at.x + Math.cos(q.turn) * reach, y: q.at.y + Math.sin(q.turn) * reach }
      const lit = bolt(c.glow, a, b, { el: age, seed: q.seed, color: c2, width: 6, power: (1 - age / 260) * fade, twigs: 4, rough: 0.2, beat: 90 })
      c.paint.glow('air', q.at, reach * 2, c2, 0.4 * lit)
    }
    if (mat === 'fire' && Math.random() < 0.5) fl.add('ember', { x: to.x + rnd(-R, R) * 0.7 * e, y: to.y + rnd(-R, R) * 0.7 * e }, { vy: -50, life: 600, color: c2, size: 3 * s })
    if (mat === 'water' && Math.random() < 0.5) fl.add('drop', { x: to.x + rnd(-R, R) * 0.8 * e, y: to.y + rnd(-R, R) * 0.8 * e - CELL * 0.3 }, { vy: CELL * 1.6, life: 300, color: c2, low: true, size: 3 * s })
  }

  // ------------------------------------------------------------------------------------------ swarm
  // A stream pours from the caster and becomes a buzzing swarm over the area (insects; head shard: whirling daggers;
  // frost: snowballs), which falls on each creature in it and churns there.
  const swarmN = Math.round(clamp(90 * s * Math.max(1, R / (CELL * 2)), 60, 180))
  const bugs = Array.from({ length: swarmN }, () => ({ r: Math.sqrt(rnd(0.05, 1)), a: rnd(0, Math.PI * 2), w: rnd(1.5, 4) * (Math.random() < 0.5 ? 1 : -1), ph: rnd(0, 6), t: Math.floor(rnd(0, targets.length)), lag: rnd(0, 0.15), last: { x: from.x, y: from.y } }))
  const swarm = (c: HitCtx, k: number): void => {
    const g = c.glow
    const fade = fadeOut(k, 0.86)
    for (const b of bugs) {
      const pour = easeInOut(ramp(k, b.lag, b.lag + 0.3))
      const t = c.el / 1000
      const a = b.a + t * b.w
      const home = targets[b.t]
      const conv = easeInOut(ramp(k, 0.5, 0.68)) * (1 - ramp(k, 0.82, 1) * 0.5)
      const centre = lerp(to, home, conv)
      const rad = (R * (1 - conv) + TOK * 1.3 * conv) * b.r
      const area = { x: centre.x + Math.cos(a) * rad + Math.sin(t * 7 + b.ph) * 4, y: centre.y + Math.sin(a * 1.3) * rad * 0.85 + Math.cos(t * 9 + b.ph) * 4 }
      const p = lerp(from, area, pour)
      const vx = p.x - b.last.x
      const vy = p.y - b.last.y
      b.last = p
      if (pour <= 0) continue
      if (fx.head === 'shard') {
        const da = Math.atan2(vy, vx)
        const L = 10 * s
        g.moveTo(p.x - Math.cos(da) * L, p.y - Math.sin(da) * L).lineTo(p.x + Math.cos(da) * L, p.y + Math.sin(da) * L).stroke({ color: c2, width: 2.4, alpha: 0.95 * fade, cap: 'round' })
        c.paint.disc('air', { x: p.x + Math.cos(da) * L, y: p.y + Math.sin(da) * L }, 1.8, 0xffffff, 0.9 * fade)
      } else if (mat === 'ice') {
        c.ground.circle(p.x, p.y, 4 * s).fill({ color: 0xf4fbff, alpha: 0.95 * fade })
        c.paint.disc('air', p, 6 * s, c2, 0.2 * fade)
      } else {
        c.ground.circle(p.x, p.y, 3.6 * s).fill({ color: dark, alpha: 0.95 * fade })
        const fl2 = Math.sin(c.el / 16 + b.ph) > 0 ? 1 : 0.3
        c.paint.disc('air', { x: p.x - 3.4 * s, y: p.y - 2 }, 2.8 * s, c2, 0.45 * fade * fl2)
        c.paint.disc('air', { x: p.x + 3.4 * s, y: p.y - 2 }, 2.8 * s, c2, 0.45 * fade * fl2)
      }
    }
    if (k > 0.3) c.floor.circle(to.x, to.y, R).fill({ color: dark, alpha: 0.12 * bell(k, 0.3, 0.98) })
    if (k > 0.6) {
      for (const [ti, p] of targets.entries()) {
        if (first(`fall${ti}`)) {
          c.shake(0.15 * pw, 200 * c.factor)
          fl.spray(fx.head === 'shard' ? 'spark' : mat === 'ice' ? 'flake' : 'drop', p, 10, CELL * 1.2, { color: fx.head === 'shard' ? 0xffffff : mat === 'ice' ? 0xffffff : 0x7a0a0e, low: fx.head !== 'shard' && mat !== 'ice' })
        }
      }
    }
  }

  // ------------------------------------------------------------------------------------------ quake
  // The ground splits in jagged cracks from the centre (glowing in the spell's colour), rocks heave up and tumble,
  // dust rolls out, and the map shakes hard (drops: the stone turns to mud and splashes).
  const crackN = 8 + Math.floor(R / CELL) * 2
  const cracks = Array.from({ length: crackN }, (_, i) => {
    const pts: P[] = [{ ...to }]
    let a = (i / crackN) * Math.PI * 2 + rnd(-0.25, 0.25)
    const L = Math.max(CELL, R) * rnd(0.7, 1.05)
    for (let j = 1; j <= 7; j++) {
      a += rnd(-0.45, 0.45)
      const last = pts[pts.length - 1]
      pts.push({ x: last.x + Math.cos(a) * (L / 7), y: last.y + Math.sin(a) * (L / 7) })
    }
    return pts
  })
  const rocks = Array.from({ length: 6 + Math.floor(R / CELL) * 3 }, () => {
    const a = rnd(0, Math.PI * 2)
    const d = Math.sqrt(rnd(0.05, 0.85)) * Math.max(CELL * 0.9, R)
    return { at: { x: to.x + Math.cos(a) * d, y: to.y + Math.sin(a) * d }, r: rnd(7, 14) * s, t: rnd(0.15, 0.55), rot: rnd(0, 6), sides: Math.floor(rnd(5, 7)) }
  })
  const quake = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1)
    const gk = easeOut(ramp(k, 0.1, 0.42))
    const fade = fadeOut(k, 0.82)
    for (const at of [0.12, 0.3, 0.5]) if (k > at && first(`jolt${at}`)) {
      boom(c, 0.55, at === 0.12 ? 0.06 : 0, c1)
      fl.burst(mat === 'water' ? 'water' : 'earth', to, 12, CELL * 1.8, mat === 'water' ? 0x6a4a2a : c1, c2)
    }
    if (gk > 0) {
      for (const pts of cracks) {
        const n = Math.max(2, Math.ceil(pts.length * gk))
        const sub = pts.slice(0, n)
        path(c.floor, sub, 5 * s, 0x140e08, 0.9 * fade)
        path(c.floorGlow, sub, 1.8, c1, (0.5 + 0.3 * Math.sin(c.el / 120)) * fade * fx.glow)
      }
      const dk = ramp(k, 0.1, 0.7)
      if (dk < 1) c.floor.circle(to.x, to.y, Math.max(CELL, R) * (0.3 + dk)).stroke({ color: 0x8a7f6c, width: 14 * (1 - dk), alpha: 0.35 * (1 - dk) })
    }
    for (const [i, r] of rocks.entries()) {
      const rk = ramp(k, r.t, r.t + 0.12)
      if (rk <= 0) continue
      const up = bell(rk, 0, 1) * 0.6 + (rk >= 1 ? 0 : 0.4 * rk)
      const sc = 0.6 + 0.6 * Math.sin(Math.min(1, rk) * Math.PI * 0.5)
      if (k > r.t && first(`rock${i}`)) fl.spray(mat === 'water' ? 'drop' : 'chip', r.at, 5, CELL * 1.4, { color: mat === 'water' ? 0x5a3e22 : 0x7a7062, low: true })
      if (mat === 'water') {
        c.floor.circle(r.at.x, r.at.y, r.r * sc * 1.2).fill({ color: 0x4a3420, alpha: 0.7 * fade })
        continue
      }
      const pts: number[] = []
      for (let j = 0; j < r.sides; j++) {
        const a = r.rot + (j / r.sides) * Math.PI * 2
        const rr = r.r * sc * (0.8 + ((j * 37) % 5) / 12)
        pts.push(r.at.x + Math.cos(a) * rr, r.at.y - up * 10 + Math.sin(a) * rr)
      }
      c.floor.circle(r.at.x + 3, r.at.y + 4, r.r * sc).fill({ color: 0x000000, alpha: 0.3 * fade })
      c.ground.poly(pts).fill({ color: 0x6e665a, alpha: fade })
      c.ground.circle(r.at.x - r.r * 0.25, r.at.y - up * 10 - r.r * 0.25, r.r * sc * 0.45).fill({ color: 0x9a9080, alpha: 0.8 * fade })
    }
  }

  // ------------------------------------------------------------------------------------------ whirl
  // A vortex spins up over the area: spiral arms of wind, water, dust or fire wheel round a dark eye, debris caught
  // in it whirls inward, and at the end it flings everything out.
  const debris = Array.from({ length: 28 }, () => ({ r: rnd(0.2, 1), a: rnd(0, Math.PI * 2), sz: rnd(3, 6) * s }))
  const whirl = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1)
    const e = easeOut(ramp(k, 0.06, 0.4))
    const fade = fadeOut(k, 0.84)
    const spin = c.el / 1000 * 5 * (0.5 + e)
    const solid = mat === 'water' || mat === 'earth'
    const layer = solid ? c.ground : c.glow
    if (e <= 0) return
    c.floor.circle(to.x, to.y, R * e).fill({ color: 0x000000, alpha: 0.18 * fade })
    body(c, 'air', 'vortex', to, R * e * 1.15, R * e * 1.15, 0, { k: 1, alpha: 0.95 * fade })
    for (let arm = 0; arm < 5; arm++) {
      const pts: P[] = []
      for (let i = 0; i <= 26; i++) {
        const f = i / 26
        const a = spin + arm * ((Math.PI * 2) / 5) - f * 3
        pts.push({ x: to.x + Math.cos(a) * R * e * (0.12 + f * 0.9), y: to.y + Math.sin(a) * R * e * (0.12 + f * 0.9) })
      }
      taper(layer, pts, 3, 12 * s, arm % 2 ? c1 : mix(c1, c2, 0.5), (solid ? 0.3 : 0.12) * fade)
      path(c.glow, pts, 1.4, c2, 0.2 * fade)
    }
    c.floor.circle(to.x, to.y, R * 0.14 * e).fill({ color: dark, alpha: 0.7 * fade })
    const fling = ramp(k, 0.8, 0.95)
    for (const d of debris) {
      const rr = (d.r * (1 - 0.4 * ramp(k, 0.2, 0.8)) + fling * 1.2) * R * e
      const a = d.a + spin * (1.6 - d.r)
      const p = { x: to.x + Math.cos(a) * rr, y: to.y + Math.sin(a) * rr }
      if (mat === 'water') c.paint.disc('air', p, d.sz * 0.6, 0xffffff, 0.6 * fade)
      else if (mat === 'fire') c.paint.disc('air', p, d.sz * 0.7, c2, 0.8 * fade)
      else if (mat === 'plant') oval(c.ground, p, d.sz, d.sz * 0.45, a, c1, 0.9 * fade)
      else c.ground.poly([p.x - d.sz, p.y, p.x, p.y - d.sz * 0.7, p.x + d.sz * 0.8, p.y + d.sz * 0.3]).fill({ color: mat === 'wind' ? 0xd8dde4 : 0x7a7062, alpha: 0.9 * fade })
    }
    if (k > 0.1 && first('spin')) boom(c, 0.2, 0)
    if (k > 0.8 && first('fling')) {
      boom(c, 0.35, 0.05)
      fl.burst(mat, to, 24, R * 2)
    }
  }

  // ------------------------------------------------------------------------------------------ wave
  // A wave front rolls from the caster along the line: water with a foaming crest and spray, or wind (streaks,
  // leaves and dust), or force, washing over every creature it passes.
  const waveLen = Math.max(CELL * 2, (fx.length || dist / CELL) * CELL)
  const waveW = Math.max(CELL, fx.width * CELL)
  const wave = (c: HitCtx, k: number): void => {
    const g = c.glow
    const u = easeOut(ramp(k, 0.06, 0.72)) * waveLen
    const fade = fadeOut(k, 0.82)
    const start = { x: from.x + ux * TOK, y: from.y + uy * TOK }
    const front = { x: start.x + ux * u, y: start.y + uy * u }
    const hw = waveW / 2
    const bow = CELL * 0.35
    const crest: P[] = []
    for (let i = 0; i <= 16; i++) {
      const f = i / 16 - 0.5
      const fwd = bow * (1 - (2 * f) ** 2) + Math.sin(i * 1.3 + c.el / 90) * 3
      crest.push({ x: front.x + nx * f * waveW + ux * fwd, y: front.y + ny * f * waveW + uy * fwd })
    }
    if (u <= 2) return
    const wet = mat === 'water'
    // What it leaves behind it on the floor.
    if (u > CELL * 0.6) body(c, 'floor', 'bank', { x: (start.x + front.x) / 2, y: (start.y + front.y) / 2 }, u / 2, hw * 0.9, ang, { k: 0.3, alpha: (wet ? 0.6 : 0.4) * fade })
    // The rolling front, with a second swell behind it.
    for (const [back, a] of [[0.7, 0.6], [0, 1]])
      if (u > back * CELL) body(c, 'air', 'bank', { x: front.x + ux * (bow * 0.5 - CELL * back), y: front.y + uy * (bow * 0.5 - CELL * back) }, hw * (1.06 - back * 0.12), CELL * 0.8 * s, ang + Math.PI / 2, { k: 0.35, x: 1.6, alpha: a * fade, seed: own + back * 5 })
    if (!wet) path(g, crest, 2 * s, c2, 0.4 * fade)
    if (k < 0.75) {
      for (let i = 0; i < 3; i++) {
        const p = crest[Math.floor(rnd(0, crest.length))]
        if (wet) fl.add('drop', p, { color: c2, low: true, vx: ux * CELL * 2 + rnd(-30, 30), vy: uy * CELL * 2 + rnd(-30, 30), life: 450, size: rnd(3, 5) * s })
        else fl.add(mat === 'plant' ? 'leaf' : mat === 'earth' ? 'puff' : 'feather', p, { color: mat === 'earth' ? 0x9a8c74 : c2, low: true, vx: ux * CELL * 3, vy: uy * CELL * 3, life: 500, size: rnd(4, 6) * s })
      }
      if (!wet) {
        for (let i = 0; i < 6; i++) {
          const f = rnd(-0.5, 0.5)
          const back = rnd(0.1, 1) * Math.min(u, CELL * 2.5)
          const a = { x: front.x + nx * f * waveW - ux * back, y: front.y + ny * f * waveW - uy * back }
          g.moveTo(a.x, a.y).lineTo(a.x + ux * CELL * 0.5, a.y + uy * CELL * 0.5).stroke({ color: c2, width: 1.6, alpha: 0.5 * fade, cap: 'round' })
        }
      }
    }
    for (const [ti, p] of targets.entries()) {
      const along = (p.x - start.x) * ux + (p.y - start.y) * uy
      if (u >= along && first(`wash${ti}`)) {
        c.shake(0.3 * pw, 220 * c.factor)
        if (wet) fl.spray('drop', p, 14, CELL * 1.8, { color: c2, low: true })
        else fl.burst(mat, p, 10, CELL * 1.4)
      }
    }
  }

  // ------------------------------------------------------------------------------------------ weapon
  // Motes spiral in and become a ghostly weapon over the creature; runes run up the blade, a glint flashes down
  // it, the tip flares with the material, and it sinks into the creature's hand. twin: the weapon (Spiritual
  // Weapon) hovers beside the target and swings down on it.
  const weapon = (c: HitCtx, k: number): void => {
    const g = c.glow
    const swing = !!fx.twin
    const centre = swing ? { x: to.x - ux * CELL * 0.75 + nx * CELL * 0.2, y: to.y - uy * CELL * 0.75 + ny * CELL * 0.2 } : { x: to.x, y: to.y - TOK * 0.2 }
    const sw = swing ? easeInOut(ramp(k, 0.48, 0.62)) : 0
    const ba = (swing ? ang - 2.2 + sw * 2.6 : -Math.PI / 4) + (1 - easeOut(ramp(k, 0.2, 0.42))) * 0.8
    const L = CELL * 1.1 * s
    const mk = easeOut(ramp(k, 0.22, 0.4))
    const sink = ramp(k, 0.82, 1)
    const fade = (1 - sink) * (swing ? fadeOut(k, 0.8) : 1)
    if (k < 0.32) {
      for (let i = 0; i < 2; i++) {
        const a = rnd(0, Math.PI * 2)
        const p = { x: centre.x + Math.cos(a) * CELL, y: centre.y + Math.sin(a) * CELL }
        fl.add('mote', p, { vx: (centre.x - p.x) * 2.6, vy: (centre.y - p.y) * 2.6, life: 380, color: Math.random() < 0.5 ? c1 : c2, size: rnd(2, 4) * s })
      }
    }
    if (mk <= 0 || fade <= 0) return
    const cx = centre.x
    const cy = centre.y + sink * TOK * 0.6
    const ca = Math.cos(ba)
    const sa = Math.sin(ba)
    const pt = (along: number, across: number): [number, number] => [cx + ca * along - sa * across, cy + sa * along + ca * across]
    const sc = mk * (1 + 0.15 * bell(k, 0.36, 0.48)) * (1 - sink * 0.5)
    const blade = [...pt(-L * 0.2 * sc, -7 * s * sc), ...pt(L * 0.85 * sc, -6 * s * sc), ...pt(L * 1.05 * sc, 0), ...pt(L * 0.85 * sc, 6 * s * sc), ...pt(-L * 0.2 * sc, 7 * s * sc)]
    const guard = [...pt(-L * 0.22 * sc, -13 * s * sc), ...pt(-L * 0.16 * sc, -13 * s * sc), ...pt(-L * 0.16 * sc, 13 * s * sc), ...pt(-L * 0.22 * sc, 13 * s * sc)]
    const grip = [...pt(-L * 0.55 * sc, -2.5 * s * sc), ...pt(-L * 0.22 * sc, -2.5 * s * sc), ...pt(-L * 0.22 * sc, 2.5 * s * sc), ...pt(-L * 0.55 * sc, 2.5 * s * sc)]
    g.poly(blade).fill({ color: c1, alpha: 0.45 * fade })
    c.paint.disc('air', { x: cx + ca * L * 0.4 * sc, y: cy + sa * L * 0.4 * sc }, L * 0.75 * sc, c1, 0.1 * fade)
    g.poly(blade).stroke({ color: c2, width: 2, alpha: 0.95 * fade })
    g.poly(guard).fill({ color: c2, alpha: 0.85 * fade })
    g.poly(grip).fill({ color: c1, alpha: 0.75 * fade })
    // Flames, frost or sparks along the blade.
    if (Math.random() < 0.7 && mat !== 'plain') {
      const f = rnd(0, 1)
      const [x, y] = pt(L * f * sc, rnd(-4, 4))
      fl.burst(mat, { x, y }, 1, CELL * 0.5)
    }
    // Runes running up it.
    const rk = ramp(k, 0.38, 0.7)
    for (let i = 0; i < 4; i++) {
      const f = ((rk * 1.2 + i * 0.22) % 1) * 0.8
      if (rk <= 0 || rk >= 1) break
      const [x, y] = pt(L * f * sc, 0)
      rune(g, { x, y }, 6 * s, i, ba + Math.PI / 2, 0xffffff, 0.9 * fade * bell(rk, 0, 1))
    }
    // The glint.
    const gk = ramp(k, 0.56, 0.7)
    if (gk > 0 && gk < 1) {
      const [x, y] = pt(L * gk * sc, 0)
      sparkle(g, { x, y }, 9 * s, 0xffffff, 0.95, c.el / 80)
    }
    if (k > 0.7 && first('flare')) {
      const [x, y] = pt(L * sc, 0)
      boom(c, 0.12, 0.08)
      fl.burst(mat === 'plain' ? 'light' : mat, { x, y }, 18, CELL * 1.4)
    }
    if (swing) {
      const ak = bell(k, 0.5, 0.7)
      if (ak > 0) arcStroke(g, { x: cx, y: cy }, L * 0.95, ang - 1.5, ang - 1.5 + 2.6 * ramp(k, 0.48, 0.62), 8 * s, c1, 0.5 * ak)
      if (k > 0.6 && first('strike')) {
        boom(c, 0.35, 0.1)
        if (!miss) fl.burst(mat === 'plain' ? 'light' : mat, to, 22, CELL * 1.6)
        else fl.spray('spark', to, 6, CELL, { color: c2 })
      }
      const ik = ramp(k, 0.6, 0.85)
      if (!miss && ik > 0 && ik < 1) g.circle(to.x, to.y, TOK * (1 + ik)).stroke({ color: c2, width: 4 * (1 - ik) + 1, alpha: 0.8 * (1 - ik) })
    }
  }

  // ------------------------------------------------------------------------------------------ transform
  // Bands of light wrap the creature and tighten, its outline ripples, a flash, and it is changed: stone plates
  // (smoke), bark (leaves), a sparkle of glamour, mist (drops), or (twin) it shrinks; size 1.4 or more: it grows.
  const transform = (c: HitCtx, k: number): void => {
    const g = c.glow
    seed(c, k, 0.12)
    for (const [ti, p] of targets.entries()) {
      const wk = easeInOut(ramp(k, 0.08 + ti * 0.03, 0.55))
      const fade = fadeOut(k, 0.86)
      if (wk > 0 && k < 0.66) {
        const rr = TOK * (2.6 - 1.3 * wk)
        for (let j = 0; j < 3; j++) {
          const a0 = c.el / (150 + j * 40) * (j % 2 ? -1 : 1) + j * 2
          arcStroke(g, p, rr * (1 - j * 0.1), a0, a0 + 2.2 + wk * 1.6, 5 * s, j % 2 ? c1 : c2, 0.3)
          arcStroke(g, p, rr * (1 - j * 0.1), a0 + 1.2, a0 + 2.2 + wk * 1.6, 1.6, 0xffffff, 0.4)
        }
        body(c, 'air', 'mantle', p, rr * 1.35, rr * 1.35, 0, { k: 1, alpha: Math.min(1, wk * 3), seed: own + ti * 5 })
      }
      const rk = bell(k, 0.3, 0.7)
      if (rk > 0) {
        const pts: P[] = []
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2
          const rr = TOK * (1.1 + 0.25 * Math.sin(a * 6 + c.el / 60) * rk)
          pts.push({ x: p.x + Math.cos(a) * rr, y: p.y + Math.sin(a) * rr })
        }
        path(g, pts, 2, c2, 0.5 * rk)
        c.paint.glow('air', p, TOK * 2, c1, 0.4 * rk)
      }
      if (k > 0.62) body(c, 'air', 'blast', p, CELL * 1.1, CELL * 1.1, 0, { k: ramp(k, 0.62, 0.95), seed: own + ti * 5 })
      if (k > 0.62 && first(`change${ti}`)) {
        boom(c, 0.2, 0.14)
        fl.burst(mat === 'plain' ? 'light' : mat, p, 30, CELL * 1.8)
      }
      const ck = ramp(k, 0.62, 0.85)
      if (ck > 0) {
        const grow = fx.twin ? 1 - 0.45 * easeOut(ck) : fx.size >= 1.4 ? 1 + 0.9 * easeOut(ck) : 1 + 0.15 * bell(ck, 0, 1)
        g.circle(p.x, p.y, TOK * grow).stroke({ color: c1, width: 4, alpha: 0.85 * fade })
        g.circle(p.x, p.y, TOK * grow * 1.2).stroke({ color: c2, width: 2, alpha: 0.4 * fade })
        if (mat === 'earth' || mat === 'plant') {
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.3
            const q = { x: p.x + Math.cos(a) * TOK * 0.95, y: p.y + Math.sin(a) * TOK * 0.95 }
            const plate = mat === 'earth' ? 0x8a8478 : 0x6a4a2a
            const sz = 8 * s * easeOut(ck)
            c.ground.poly([q.x + Math.cos(a + 1.6) * sz, q.y + Math.sin(a + 1.6) * sz, q.x + Math.cos(a) * sz * 0.9, q.y + Math.sin(a) * sz * 0.9, q.x + Math.cos(a - 1.6) * sz, q.y + Math.sin(a - 1.6) * sz, q.x - Math.cos(a) * sz * 0.6, q.y - Math.sin(a) * sz * 0.6]).fill({ color: plate, alpha: 0.9 * fade })
          }
        }
        if (mat === 'water' && Math.random() < 0.6) fl.add('puff', { x: p.x + rnd(-TOK, TOK), y: p.y + rnd(-TOK, TOK) }, { color: 0xd8dee6, low: true, life: 700, size: rnd(6, 10) * s, vy: -20 })
        if (mat === 'light' || mat === 'magic') sparkle(g, { x: p.x + TOK * 0.6, y: p.y - TOK * 0.6 }, 10 * s * bell(ck, 0, 1), 0xffffff, 0.9, c.el / 150)
      }
    }
  }

  // ------------------------------------------------------------------------------------------ scry
  // A great eye opens over the place, its iris ringed with turning runes; its pupil widens, a beam of sight sweeps
  // round the area like a lighthouse and ripples roll out, then it closes.
  const scry = (c: HitCtx, k: number): void => {
    const g = c.glow
    const gr = c.ground
    const centre = { x: to.x, y: to.y - TOK * 1.1 }
    const w = clamp(R * 0.5, CELL * 0.7, CELL * 1.5)
    const o = easeOut(ramp(k, 0.08, 0.32)) * (1 - easeIn(ramp(k, 0.84, 0.98)))
    if (o <= 0.01) return
    const lens: number[] = []
    const h = w * 0.55 * o
    for (let i = 0; i <= 20; i++) lens.push(centre.x - w + (i / 20) * 2 * w, centre.y - Math.sin((i / 20) * Math.PI) * h)
    for (let i = 20; i >= 0; i--) lens.push(centre.x - w + (i / 20) * 2 * w, centre.y + Math.sin((i / 20) * Math.PI) * h)
    gr.poly(lens).fill({ color: 0x0a0c14, alpha: 0.55 })
    g.poly(lens).stroke({ color: c2, width: 2.5 * s, alpha: 0.95 })
    const ir = Math.min(h * 0.95, w * 0.42)
    c.paint.disc('air', centre, ir, c1, 0.55)
    for (let i = 0; i < 8; i++) {
      const a = c.el / 900 + (i / 8) * Math.PI * 2
      rune(g, { x: centre.x + Math.cos(a) * ir * 0.75, y: centre.y + Math.sin(a) * ir * 0.75 }, ir * 0.2, i, a + Math.PI / 2, c2, 0.8 * o)
    }
    const dil = 0.25 + 0.2 * bell(k, 0.4, 0.7)
    gr.circle(centre.x, centre.y, ir * dil).fill({ color: 0x000000, alpha: 0.9 })
    c.paint.disc('air', { x: centre.x - ir * 0.3, y: centre.y - ir * 0.3 }, ir * 0.12, 0xffffff, 0.8)
    // The sweep of sight and ripples over the area.
    const sk = bell(k, 0.36, 0.9)
    if (sk > 0) {
      const a = (c.el / 1000) * 3.2
      const reach = Math.max(R, CELL * 1.5)
      g.poly([to.x, to.y, to.x + Math.cos(a - 0.3) * reach, to.y + Math.sin(a - 0.3) * reach, to.x + Math.cos(a) * reach * 1.04, to.y + Math.sin(a) * reach * 1.04, to.x + Math.cos(a + 0.3) * reach, to.y + Math.sin(a + 0.3) * reach]).fill({ color: c1, alpha: 0.16 * sk })
      for (let i = 0; i < 3; i++) {
        const rk = ((c.el / 1400 + i / 3) % 1)
        g.circle(to.x, to.y, reach * rk).stroke({ color: c2, width: 2, alpha: 0.35 * sk * (1 - rk) })
      }
    }
    if (k > 0.3 && first('open')) {
      boom(c, 0, 0.06)
      fl.burst(mat === 'plain' ? 'magic' : mat, centre, 14, CELL)
    }
    if (Math.random() < 0.25) fl.add('rune', { x: centre.x + rnd(-w, w), y: centre.y }, { vy: -50, life: 800, color: c2, size: rnd(5, 8) * s, v: Math.floor(rnd(0, 9)) })
  }

  // ------------------------------------------------------------------------------------------ sleep
  // Glittering sand drifts down over the area, a hush of violet settles, and z's rise from every creature it takes.
  const sleep = (c: HitCtx, k: number): void => {
    seed(c, k, 0.1)
    const fade = fadeOut(k, 0.86)
    const e = easeOut(ramp(k, 0.1, 0.5))
    if (k > 0.05 && k < 0.65) {
      for (let i = 0; i < 4; i++) {
        const a = rnd(0, Math.PI * 2)
        const d = Math.sqrt(rnd(0, 1)) * R
        fl.add('mote', { x: to.x + Math.cos(a) * d, y: to.y + Math.sin(a) * d - CELL * 0.6 }, { vy: CELL * 0.8, sway: 6, life: rnd(600, 900), color: Math.random() < 0.5 ? c1 : c2, size: rnd(2.5, 4.5) * s })
      }
    }
    c.floor.circle(to.x, to.y, R * e).fill({ color: dark, alpha: 0.22 * fade })
    const wk = ramp(k, 0.15, 0.6)
    if (wk > 0 && wk < 1) c.floorGlow.circle(to.x, to.y, R * easeOut(wk)).stroke({ color: c1, width: 6 * (1 - wk) + 1, alpha: 0.55 * (1 - wk) })
    if (k > 0.45 && !miss) {
      for (const [ti, p] of targets.entries()) {
        if (Math.random() < 0.08) fl.add('zed', { x: p.x + TOK * 0.4, y: p.y - TOK * 0.5 }, { vx: rnd(10, 25), vy: rnd(-45, -30), life: 1100, color: c2, size: rnd(11, 15) * s, sway: 4 })
        c.glow.circle(p.x, p.y, TOK * 1.05).stroke({ color: c1, width: 2, alpha: 0.5 * bell(k, 0.45, 1) })
        if (first(`nod${ti}`)) fl.add('zed', { x: p.x + TOK * 0.4, y: p.y - TOK * 0.5 }, { vx: 15, vy: -40, life: 1100, color: c2, size: 14 * s })
      }
    }
  }

  // ------------------------------------------------------------------------------------------ pattern
  // A cube of shifting rainbow ribbons twists in the air, sparkling; the creatures caught stare, rainbow-ringed.
  const pattern = (c: HitCtx, k: number): void => {
    const g = c.glow
    seed(c, k, 0.1)
    const e = easeOut(ramp(k, 0.08, 0.35))
    const fade = fadeOut(k, 0.85)
    const half = Math.max(CELL * 0.7, R) * e
    if (half <= 1) return
    c.floor.rect(to.x - half, to.y - half, half * 2, half * 2).fill({ color: 0x0a0814, alpha: 0.25 * fade })
    for (let j = 0; j < 7; j++) {
      const pts: P[] = []
      const vert = j % 2 === 0
      for (let i = 0; i <= 20; i++) {
        const f = i / 20
        const off = (j / 6 - 0.5) * 1.7 * half + Math.sin(f * 6 + c.el / 300 + j) * half * 0.18
        const along = (f - 0.5) * 2 * half
        pts.push(vert ? { x: to.x + off * 0.6, y: to.y + along } : { x: to.x + along, y: to.y + off * 0.6 })
      }
      path(g, pts, 7 * s, rainbow(c.el / 1500 + j / 7), 0.42 * fade)
    }
    g.rect(to.x - half, to.y - half, half * 2, half * 2).stroke({ color: rainbow(c.el / 900), width: 2, alpha: 0.6 * fade })
    for (let i = 0; i < 3; i++) sparkle(g, { x: to.x + rnd(-half, half), y: to.y + rnd(-half, half) }, rnd(4, 8) * s, 0xffffff, 0.8 * fade, rnd(0, 3))
    if (k > 0.45 && !miss) for (const p of targets) g.circle(p.x, p.y, TOK * 1.1).stroke({ color: rainbow(c.el / 600), width: 3, alpha: 0.7 * bell(k, 0.45, 1) })
    if (k > 0.1 && first('pop')) boom(c, 0, 0.08, 0xffffff)
  }

  // ------------------------------------------------------------------------------------------ smite
  // The weapon carves a blazing crescent across the creature (within a tile of it), then a great sigil of the
  // spell's power wheels down out of the sky and slams onto it: a flash, a double shockwave, a burst of its
  // material and a scorch ring; the sigil lingers on the ground and fades.
  const smite = (c: HitCtx, k: number): void => {
    const g = c.glow
    const sk = ramp(k, 0.02, 0.2)
    if (sk > 0 && sk < 1) {
      const a0 = ang - Math.PI / 2 - 0.95
      const a1 = a0 + 1.9 * easeOut(sk)
      arcStroke(g, to, CELL * 0.55, a0, a1, 12 * s, c1, 0.55 * (1 - sk * 0.5))
      arcStroke(g, to, CELL * 0.55, Math.max(a0, a1 - 0.8), a1, 4 * s, c2, 0.95)
    }
    if (k > 0.18 && first('cut')) {
      c.shake(0.25, 160 * c.factor)
      fl.spray('spark', to, 12, CELL * 1.6, { color: c2 })
    }
    const dk = ramp(k, 0.2, 0.5)
    const rot = c.el / 600
    if (dk > 0 && k < 0.56) {
      const r = CELL * (2.4 - 1.7 * easeIn(dk))
      g.circle(to.x, to.y, r).stroke({ color: c1, width: 4 * s, alpha: 0.4 + 0.5 * dk })
      g.circle(to.x, to.y, r * 0.86).stroke({ color: c2, width: 1.6, alpha: 0.4 + 0.5 * dk })
      for (let i = 0; i < 10; i++) {
        const a = rot + (i / 10) * Math.PI * 2
        rune(g, { x: to.x + Math.cos(a) * r * 0.93, y: to.y + Math.sin(a) * r * 0.93 }, r * 0.1, i, a + Math.PI / 2, c2, 0.4 + 0.5 * dk)
      }
      c.paint.disc('air', to, r * 0.6, c1, 0.08 + 0.15 * dk)
    }
    shaft(c, to, CELL * 0.62, k, 0.36, 0.5, 0.86)
    if (k > 0.5) body(c, 'air', 'blast', to, CELL * 1.6, CELL * 1.6, 0, { k: ramp(k, 0.5, 0.95) })
    c.paint.glow('floor', to, CELL * 2.4, c1, 0.6 * bell(k, 0.4, 0.95))
    if (k > 0.5 && first('slam')) {
      boom(c, 0.7, 0.22)
      fl.burst(mat === 'plain' ? 'light' : mat, to, 50, CELL * 2.6)
      if (mat !== 'light' && mat !== 'plain') fl.spray('mote', to, 14, CELL * 1.6, { color: c2, lift: -30 })
    }
    for (const [i, at] of [0.5, 0.56].entries()) {
      const rk = ramp(k, at, at + 0.28)
      if (rk > 0 && rk < 1) c.paint.bit('air', 'ring', to, CELL * (1 + 4.4 * easeOut(rk)) * (i ? 0.75 : 1), CELL * (1 + 4.4 * easeOut(rk)) * (i ? 0.75 : 1), 0, i ? c2 : c1, 0.8 * (1 - rk))
    }
    const lk = ramp(k, 0.5, 1)
    if (lk > 0) {
      const a = 1 - lk
      c.floor.circle(to.x, to.y, CELL * 0.85).fill({ color: mix(c1, 0x000000, 0.6), alpha: 0.35 * a })
      c.floorGlow.circle(to.x, to.y, CELL * 0.7).stroke({ color: c1, width: 3, alpha: 0.8 * a })
      for (let i = 0; i < 6; i++) {
        const an = rot * 0.3 + (i / 6) * Math.PI * 2
        rune(c.floorGlow, { x: to.x + Math.cos(an) * CELL * 0.7, y: to.y + Math.sin(an) * CELL * 0.7 }, 7 * s, i, an + Math.PI / 2, c2, 0.8 * a)
      }
      c.paint.disc('air', to, TOK * 1.05, c2, 0.3 * bell(lk, 0, 0.4))
    }
  }

  const great = greatForms({ fx, from, to, targets, ang, c1, c2, mat, R, s, fl, first, boom, seed })
  const signature = signatureForms({ fx, from, to, targets, c1, c2, R, s, fl, first, boom })
  const calling = callingForms({ fx, from, to, targets, c1, c2, R, s, fl, first, boom })
  const wrath = form === 'wrath' ? rageForm({ fx, from: to, to, targets, c1, c2, R, s, fl, first, boom }) : null
  const tether = form === 'tether' ? tetherForm({ fx, from, to, targets, c1, c2, R, s, fl, first, boom }) : null
  const boon = boonForm({ fx, targets, c1, c2, mat, s, fl, first })

  return (c: HitCtx): void => {
    const k = clamp(c.el / c.mainMs)
    switch (form) {
      case 'portal': portal(c, k); break
      case 'vines': vinesForm(c, k); break
      case 'tentacles': tentacles(c, k); break
      case 'barrier': wall(c, k); break
      case 'sphere': sphere(c, k); break
      case 'charm': charm(c, k); break
      case 'curse': curse(c, k); break
      case 'drain': drain(c, k); break
      case 'revive': revive(c, k); break
      case 'orbit': orbit(c, k); break
      case 'cloud': cloud(c, k); break
      case 'swarm': swarm(c, k); break
      case 'quake': quake(c, k); break
      case 'whirl': whirl(c, k); break
      case 'wave': wave(c, k); break
      case 'weapon': weapon(c, k); break
      case 'transform': transform(c, k); break
      case 'scry': scry(c, k); break
      case 'sleep': sleep(c, k); break
      case 'pattern': pattern(c, k); break
      case 'smite': smite(c, k); break
      case 'prism':
      case 'word':
      case 'cage':
      case 'clock':
      case 'gravity':
      case 'dust':
      case 'toll':
      case 'whip': great[form](c, k); break
      case 'boon': boon(c, k); break
      case 'turning':
      case 'aegis':
      case 'sense':
      case 'menace':
      case 'unbowed':
      case 'reckless':
      case 'hands':
      case 'meta': signature[form](c, k); break
      case 'dawn':
      case 'dusk':
      case 'outpour':
      case 'fate':
      case 'double':
      case 'beast':
      case 'stars': calling[form](c, k); break
      case 'tether': tether?.(c, k); break
      case 'wrath': wrath?.(c, k); break
      default: summon(c, k)
    }
    fl.step(c)
  }
}
