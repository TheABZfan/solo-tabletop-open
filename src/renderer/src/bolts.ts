import type { Graphics } from 'pixi.js'

type P = { x: number; y: number }

/** The same numbers for the same seed, so a bolt keeps its path for as long as it should. */
function dice(seed: number): () => number {
  let a = Math.imul(seed + 1, 0x9e3779b1)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A jagged path from a to b: each half is bent again, less each time. */
export function forked(a: P, b: P, rough: number, seed: number): P[] {
  const next = dice(seed)
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  let pts = [a, b]
  let d = len * rough
  while (pts.length < Math.min(65, 3 + len / 7)) {
    const out: P[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]
      const q = pts[i + 1]
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1
      const o = (next() - 0.5) * d
      out.push(p, { x: (p.x + q.x) / 2 - ((q.y - p.y) / l) * o, y: (p.y + q.y) / 2 + ((q.x - p.x) / l) * o })
    }
    out.push(b)
    pts = out
    d *= 0.55
  }
  return pts
}

function line(g: Graphics, pts: P[], width: number, color: number, alpha: number): void {
  g.moveTo(pts[0].x, pts[0].y)
  for (const p of pts.slice(1)) g.lineTo(p.x, p.y)
  g.stroke({ color, width, alpha, cap: 'round', join: 'round' })
}

/**
 * A bolt of lightning on an additive layer: a white core in a soft halo, with twigs. It strikes again and again, each
 * time along a new path (`beat` ms), and nearly goes out between strikes. `core` tints the white. Returns how bright it is now.
 */
export function bolt(g: Graphics, a: P, b: P, o: { el: number; seed: number; color: number; width: number; power: number; twigs?: number; rough?: number; beat?: number; core?: number }): number {
  const beat = o.beat ?? 130
  const core = o.core ?? 0xffffff
  const n = Math.floor(o.el / beat)
  const kk = (o.el % beat) / beat
  const pw = o.power * (1 - 0.6 * kk)
  if (pw < 0.02) return 0
  const seed = o.seed * 101 + n
  const main = forked(a, b, o.rough ?? 0.13, seed)
  const w = o.width
  line(g, main, w * 4.6, o.color, 0.035 * pw)
  line(g, main, w * 2.8, o.color, 0.07 * pw)
  line(g, main, w * 1.4, o.color, 0.26 * pw)
  const next = dice(seed + 7)
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  const dir = Math.atan2(b.y - a.y, b.x - a.x)
  for (let i = 0; i < (o.twigs ?? 6); i++) {
    const p = main[Math.floor((0.08 + 0.85 * next()) * (main.length - 1))]
    const turn = dir + (0.35 + 0.65 * next()) * (next() < 0.5 ? -1 : 1)
    const l = Math.min(len * 0.3, 95) * (0.4 + 0.8 * next())
    const twig = forked(p, { x: p.x + Math.cos(turn) * l, y: p.y + Math.sin(turn) * l }, 0.3, seed + 20 + i)
    line(g, twig, w * 0.9, o.color, 0.18 * pw)
    line(g, twig, Math.max(1, w * 0.26), core, 0.8 * pw)
  }
  line(g, main, w * 0.62 * pw + 1, core, 0.4 * pw)
  line(g, main, w * 0.38 * pw + 0.8, core, Math.min(1, pw * 1.2))
  return pw
}

/** Small sparks crawling over something about `r` across. */
export function crawl(g: Graphics, at: P, r: number, color: number, alpha: number, el: number, seed: number): void {
  const n = Math.floor(el / 70)
  const next = dice(seed * 31 + n)
  if (next() > 0.7) return
  for (let i = 0; i < 2; i++) {
    const a = next() * 6.283
    const a2 = a + 0.9 + next() * 1.7
    const p = forked({ x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r }, { x: at.x + Math.cos(a2) * r * 1.1, y: at.y + Math.sin(a2) * r * 1.1 }, 0.4, seed * 31 + n * 3 + i)
    line(g, p, 5, color, 0.35 * alpha)
    line(g, p, 1.5, 0xffffff, 0.95 * alpha)
  }
}
