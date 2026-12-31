import { mix, shade, type Pt } from './cardDraw'
import { wreckSlope } from './cardDamage'
import type { Kit } from './cardKit'
import type { P3, Solid } from './cardSolid'
import type { Works } from './places'

/**
 * What breakage does to a thing that is built of boxes, beams and sheets (cardSolid.ts), whatever thing it is (2026-12-26):
 * planks are stove in, posts snap, cloth hangs in rags, a wheel comes off, stone cracks. The thing's own builder never
 * knows; each shape it asks for comes out of here a little the worse.
 */
export interface Harm {
  r: () => number
  /** 0 to 1: how many of its pieces have suffered. */
  much: number
  stone: boolean
  /** What becomes of its roof, when it has one. */
  roof: 'whole' | 'holes' | 'bare'
  /** The colour of bared wood, and of the dark inside. */
  wood: string
  dark: string
  /** Its cloth has burnt away to rags. */
  burnt: boolean
  /** A wheel has come off already. */
  wheel?: boolean
  /** Straw and the like: nothing in it to break. */
  soft?: boolean
  /** Its goods are scattered. */
  empty: boolean
  /** Not broken at all: builders are at its roof. */
  work?: Works
}

const between = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** A beam that has snapped: what still holds, and the splinters at its end. True when it has been drawn here. */
export function snapped(S: Solid, h: Harm, a: P3, b: P3, thick: number, col: string, thin: number): boolean {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const upright = Math.abs(b[1] - a[1]) > long * 0.8
  // What carries the rest still stands.
  if (long < 0.5 || (upright && long > 0.7) || h.r() > h.much * 0.4) return false
  const [p, q] = a[1] <= b[1] ? [a, b] : [b, a]
  const t = 0.4 + h.r() * 0.4
  const m = between(p, q, t)
  S.beamNow(p, m, thick, col, thin)
  splinters(S, h, m, between(p, q, 1), thick, col)
  return true
}
/** Pale, sharp ends of broken wood at m, pointing toward b. */
export function splinters(S: Solid, h: Harm, m: P3, b: P3, thick: number, col: string): void {
  const long = Math.hypot(b[0] - m[0], b[1] - m[1], b[2] - m[2]) || 1
  const d: P3 = [(b[0] - m[0]) / long, (b[1] - m[1]) / long, (b[2] - m[2]) / long]
  for (const s of [-1, 0, 1]) {
    const out = thick * (0.9 + h.r() * 1.6)
    const side: P3 = Math.abs(d[1]) > 0.7 ? [s * thick * 0.33, 0, 0] : [0, s * thick * 0.33, 0]
    const at: P3 = [m[0] + side[0], m[1] + side[1], m[2] + side[2]]
    S.beamNow([at[0] - d[0] * 0.02, at[1] - d[1] * 0.02, at[2] - d[2] * 0.02], [at[0] + d[0] * out, at[1] + d[1] * out, at[2] + d[2] * out], thick * 0.36, h.burnt ? col : mix(col, '#e8cfa0', 0.45), 0.4)
  }
}

/** The outline of cloth or boards with bites torn out of its edges. */
export function torn(h: Harm, pts: P3[]): P3[] {
  if (pts.length < 3 || h.r() > h.much * 1.5) return pts
  const mid: P3 = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0] as P3)
  const big = Math.max(...pts.map((p, i) => Math.hypot(...([0, 1, 2].map((j) => p[j] - pts[(i + 1) % pts.length][j]) as P3))))
  if (big < 0.35) return pts
  const out: P3[] = []
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    out.push(p)
    const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
    // The lower edges fray most.
    const low = (p[1] + q[1]) / 2 < mid[1] - 0.02
    if (long < big * 0.5 || h.r() > (low ? 0.9 : 0.3) * (0.5 + h.much)) return
    const n = 2 + Math.round(h.r() * 2 + long)
    for (let j = 1; j < n * 2; j++) {
      const t = j / (n * 2) + (h.r() - 0.5) * 0.06
      out.push(between(between(p, q, t), mid, j % 2 ? 0.06 + h.r() * (h.burnt ? 0.6 : 0.4) : h.r() * 0.05))
    }
  })
  return out
}

/** What a blow leaves on a flat side: boards stove in, or stone cracked and a corner gone. Metres from the middle of its foot. */
export function wound(k: Kit, h: Harm, half: number, high: number, low = 0): void {
  const { r } = h
  const small = Math.min(half * 2, high - low)
  if (h.soft || small < 0.16 || half * k.k < 3 || r() > 0.35 + h.much * 0.8) return
  if (h.stone) {
    crack(k, h, [(r() - 0.5) * half, high], [(r() - 0.5) * half * 1.6, low + (high - low) * r() * 0.4])
    if (r() < 0.4 + h.much * 0.5) {
      const s = r() < 0.5 ? -1 : 1
      const [a, b] = [small * (0.18 + r() * 0.3), small * (0.16 + r() * 0.3)]
      k.shape([[s * half, high], [s * (half - a), high], [s * (half - a * 0.6), high - b * 0.4], [s * (half - a * 0.5), high - b * 0.75], [s * half, high - b]], shade(h.dark, 1.35), 0.6)
    }
    return
  }
  // Through the boards, along the grain.
  const [w, t] = [Math.min(half * 0.62, 0.42) * (0.55 + r() * 0.5), small * (0.2 + r() * 0.16)]
  const [u, v] = [(r() - 0.5) * (half - w) * 1.5, low + t + 0.02 + r() * Math.max(0, high - low - 2 * t - 0.04)]
  const n = 7
  const rim: Pt[] = []
  for (let i = 0; i <= n; i++) rim.push([u - w + (2 * w * i) / n, v - t * (0.35 + r() * 0.65)])
  for (let i = n; i >= 0; i--) rim.push([u - w + (2 * w * i) / n, v + t * (0.35 + r() * 0.65)])
  k.shape(rim, h.dark, 0.6)
  for (let i = 1; i < 4; i++) {
    const [p, up] = [rim[i * 2 % n], r() < 0.5]
    k.shape([[p[0] - 0.02, p[1]], [p[0] + 0.03, p[1]], [p[0] + (r() - 0.5) * 0.08, p[1] + (up ? 1 : 0.7) * t * (0.5 + r() * 0.6)]], h.wood, 0.4)
  }
}
export function crack(k: Kit, h: Harm, a: Pt, b: Pt): void {
  const n = 5
  const run = Array.from({ length: n + 1 }, (_, i): Pt => [a[0] + ((b[0] - a[0]) * i) / n + (i && i < n ? (h.r() - 0.5) * 0.16 * Math.min(1, Math.abs(a[1] - b[1])) : 0), a[1] + ((b[1] - a[1]) * i) / n])
  k.ln(run, h.dark, 0.022)
  const m = run[2 + Math.floor(h.r() * 2)]
  k.ln([m, [m[0] + (h.r() - 0.5) * 0.35, m[1] - 0.05 - h.r() * 0.2]], h.dark, 0.016)
}

/** A slope of its roof, by its corners on the picture. */
export function holedRoof(S: Solid, h: Harm, q: [Pt, Pt, Pt, Pt], col: string, z: number, whole: () => void): void {
  wreckSlope(S.c, { r: h.r, roof: h.roof, timber: h.wood, openings: [], faces: [], vents: [], work: h.work }, q, col, z, whole)
}

/** Round things: a gap between the staves, or a crack down a jar or a stone. `at` is the middle of the side we see. */
export function gash(S: Solid, h: Harm, at: P3, r: number, long: number): void {
  if (h.soft || r * S.k(at) < 3 || h.r() > 0.3 + h.much * 0.8) return
  const k = S.here(at)
  const [w, t, u] = [Math.min(0.4, r * (0.2 + h.r() * 0.22)), Math.min(0.5, long * (0.16 + h.r() * 0.16)), (h.r() - 0.5) * r * 0.6]
  if (h.stone) return crack(k, h, [u, t * 1.7], [u + (h.r() - 0.5) * r, -t * 1.6])
  k.shape([[u - w, -t], [u - w * 0.4, -t * 0.72], [u, -t * 1.05], [u + w * 0.6, -t * 0.7], [u + w, -t * 0.9], [u + w * 0.85, t * 0.7], [u + w * 0.3, t], [u - w * 0.2, t * 0.74], [u - w * 0.8, t * 0.95]], h.dark, 0.6)
  k.shape([[u - w * 0.5, -t * 0.7], [u - w * 0.2, -t * 0.8], [u - w * 0.3, t * 0.2]], h.wood, 0.4)
}

/** Holes burnt or torn through stretched cloth, seen at `at`. */
export function rags(S: Solid, h: Harm, at: P3, wide: number, high: number): void {
  const k = S.here(at)
  for (let i = 0; i < 2 + h.much * 3; i++) {
    const [u, v, s] = [(h.r() - 0.5) * wide, (h.r() - 0.5) * high, (0.09 + h.r() * 0.16) * Math.min(wide, high)]
    const rim = Array.from({ length: 9 }, (_, j): Pt => [u + Math.cos((j / 9) * 6.283) * s * (0.6 + h.r() * 0.8), v + Math.sin((j / 9) * 6.283) * s * (0.5 + h.r() * 0.6)])
    k.shape(rim, h.dark, h.burnt ? 1 : 0.5)
  }
}
