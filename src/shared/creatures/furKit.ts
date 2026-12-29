/**
 * Helpers for furred and hoofed animals seen from above: smooth "tube" outlines along a spine (a head,
 * a neck, a body, a tail), tufted fur edges, fur strokes that follow the body, and lit volume.
 * Original drawing code.
 */

import { f, type Pt } from './kit'

/** A station along a spine: where it is and the half-width there. */
export type Station = [number, number, number] // x, y, half-width

const cr = (a: number, b: number, c: number, d: number, t: number): number =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t)

/** Resample stations into a dense smooth spine (Catmull-Rom on position and width). */
export function spine(st: Station[], per = 6): Station[] {
  const out: Station[] = []
  const n = st.length
  for (let i = 0; i < n - 1; i++) {
    const a = st[Math.max(0, i - 1)]
    const b = st[i]
    const c = st[i + 1]
    const d = st[Math.min(n - 1, i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per
      out.push([cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t), Math.max(0.4, cr(a[2], b[2], c[2], d[2], t))])
    }
  }
  out.push(st[n - 1])
  return out
}

/** Unit tangent (toward the end) and left normal at each spine point. */
function frames(sp: Station[]): { t: Pt; n: Pt }[] {
  return sp.map((p, i) => {
    const a = sp[Math.max(0, i - 1)]
    const b = sp[Math.min(sp.length - 1, i + 1)]
    let dx = b[0] - a[0]
    let dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    dx /= l
    dy /= l
    return { t: [dx, dy], n: [dy, -dx] }
  })
}

/** A smooth closed path through points (Catmull-Rom as cubic Béziers). */
export function smooth(p: Pt[]): string {
  const n = p.length
  let d = `M${f(p[0][0])} ${f(p[0][1])}`
  for (let i = 0; i < n; i++) {
    const p0 = p[(i - 1 + n) % n]
    const p1 = p[i]
    const p2 = p[(i + 1) % n]
    const p3 = p[(i + 2) % n]
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`
  }
  return d + ' Z'
}

/** A small seeded random generator, so every frame draws the same fur. */
export function rng(seed: number): () => number {
  // mulberry32
  let s = (seed * 2654435761) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The outline of a tube along a spine. jag > 0 adds fur tufts along the sides, leaning back along
 * the spine (toward the tail), between the from/to fractions of its length.
 */
export function tube(st: Station[], o: { jag?: number; seed?: number; from?: number; to?: number; per?: number } = {}): string {
  const sp = spine(st, o.per ?? 4)
  const fr = frames(sp)
  const jag = o.jag ?? 0
  const r = rng(o.seed ?? 7)
  const m = sp.length - 1
  const side = (sgn: number): Pt[] => {
    const pts: Pt[] = []
    sp.forEach((p, i) => {
      const { t, n } = fr[i]
      const w = p[2]
      const u = i / m
      const tuft = jag > 0 && i % 2 === 1 && u > (o.from ?? 0.08) && u < (o.to ?? 0.94)
      const k = tuft ? jag * (0.6 + 0.8 * r()) : 0
      pts.push([p[0] + n[0] * sgn * (w + k) + t[0] * k * 1.1, p[1] + n[1] * sgn * (w + k) + t[1] * k * 1.1])
    })
    return pts
  }
  const L = side(1)
  const R = side(-1).reverse()
  return smooth([...L, ...R])
}

/** The outline of a tube puffed out in round lumps about `step` apart: wool, a scut, a cloud of down. */
export function cloud(st: Station[], step = 8): string {
  const sp = spine(st, 8)
  const fr = frames(sp)
  const edge = [...sp.map((p, i): Pt => [p[0] + fr[i].n[0] * p[2], p[1] + fr[i].n[1] * p[2]]), ...sp.map((p, i): Pt => [p[0] - fr[i].n[0] * p[2], p[1] - fr[i].n[1] * p[2]]).reverse()]
  const pts: Pt[] = [edge[0]]
  for (const p of edge) if (Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) >= step) pts.push(p)
  if (pts.length > 3 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < step * 0.5) pts.pop()
  return `M${f(pts[0][0])} ${f(pts[0][1])}` + [...pts.slice(1), pts[0]].map((p, i) => { const q = pts[i]; const r = Math.hypot(p[0] - q[0], p[1] - q[1]) * 0.56; return ` A${f(r)} ${f(r)} 0 0 1 ${f(p[0])} ${f(p[1])}` }).join('') + ' Z'
}

/** Points inside a tube with the direction fur lies there (back along the spine, out toward the flank). */
export function furPoints(st: Station[], count: number, seed: number, o: { from?: number; to?: number; spread?: number; fan?: number } = {}): { p: Pt; dir: Pt; u: number; v: number }[] {
  const sp = spine(st, 8)
  const fr = frames(sp)
  const r = rng(seed)
  const out: { p: Pt; dir: Pt; u: number; v: number }[] = []
  const from = o.from ?? 0
  const to = o.to ?? 1
  for (let k = 0; k < count; k++) {
    const u = from + (to - from) * r()
    const i = Math.min(sp.length - 1, Math.round(u * (sp.length - 1)))
    const v = (r() * 2 - 1) * (o.spread ?? 0.86)
    const p = sp[i]
    const { t, n } = fr[i]
    const fan = (o.fan ?? 0.75) * v
    // fur lies back along the spine and fans out toward the flanks
    const dx = t[0] + n[0] * fan
    const dy = t[1] + n[1] * fan
    const l = Math.hypot(dx, dy) || 1
    out.push({ p: [p[0] + n[0] * v * p[2], p[1] + n[1] * v * p[2]], dir: [dx / l, dy / l], u, v })
  }
  return out
}

/** Short curved fur strokes at the given points. */
export function furStrokes(pts: { p: Pt; dir: Pt }[], len: number, color: string, w: number, opacity: number): string {
  if (!pts.length) return ''
  const d = pts
    .map(({ p, dir }, i) => {
      const L = len * (0.7 + ((i * 37) % 10) / 22)
      const bend = (i % 2 ? 1 : -1) * L * 0.18
      return `M${f(p[0])} ${f(p[1])} q${f(dir[0] * L * 0.5 - dir[1] * bend)} ${f(dir[1] * L * 0.5 + dir[0] * bend)} ${f(dir[0] * L)} ${f(dir[1] * L)}`
    })
    .join('')
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" opacity="${opacity}"/>`
}

/** A point along a spine at fraction u, offset across it by v (−1..1 of the half-width). */
export function at(st: Station[], u: number, v = 0): Pt {
  const sp = spine(st, 8)
  const fr = frames(sp)
  const i = Math.min(sp.length - 1, Math.max(0, Math.round(u * (sp.length - 1))))
  const p = sp[i]
  return [p[0] + fr[i].n[0] * v * p[2], p[1] + fr[i].n[1] * v * p[2]]
}
