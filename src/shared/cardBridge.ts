import { falsework, gangway, scaffolding } from './cardWorks'
import { P, clamp, f, flat, inkW, line, mix, raw, shade, tint, K, type Ctx, type Pt } from './cardDraw'
import type { Build } from './cardFurniture'
import { UNDERSIDE, type P3, type Solid } from './cardSolid'
import type { Course, Item } from './cardTypes'
import { deck, kindOf, sizeOf } from './cardWays'

/**
 * Bridges with a deck, two sides and arches or posts to see under (2026-12-24), and the rivers and roads that run their own
 * way to meet them (cardWays.ts). u runs along the bridge, w across it; the river lies at v 0 and the road comes up on to it.
 */

/** Half the width of the whole bridge, and how thick its walls are. */
const HALF = 1.84
const THICK = 0.34
const HIGH = 0.55

interface Arch {
  u: number
  half: number
  spring: number
  crown: number
}
function archesOf(it: Item): Arch[] {
  const { water, low } = sizeOf(it)
  const top = deck(it)
  const n = water > 3.8 ? 3 : 2
  const span = (2 * water) / n
  return Array.from({ length: n }, (_, i) => {
    const u = (i - (n - 1) / 2) * span
    const half = span / 2 - 0.36
    const crown = Math.min(top(Math.abs(u) + (n === 2 ? half * 0.6 : u ? half * 0.7 : 0)) - 0.34, half * 1.25 + 0.3)
    return { u, half, spring: Math.min(low ? 0.15 : 0.4, crown * 0.4), crown }
  })
}
const under = (a: Arch, u: number): number => a.spring + (a.crown - a.spring) * Math.sqrt(Math.max(0, 1 - ((u - a.u) / a.half) ** 2))

/** Which of its long sides we see from outside: -1 is the near one of a bridge that lies across the view, 0 is neither. */
const seenSide = (S: Solid): -1 | 0 | 1 => (S.sees([0, 0, -1], [0, 1, -HALF]) ? -1 : S.sees([0, 0, 1], [0, 1, HALF]) ? 1 : 0)

/** A piece with no ink of its own, as light as the way it faces. */
function piece(S: Solid, pts: P3[], n: P3, col: string, o: { ink?: boolean; dim?: number; snow?: boolean } = {}): void {
  const mid: P3 = [0, 1, 2].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length) as P3
  const z = Math.max(0.6, S.world(mid)[2])
  const own = tint(S.c, shade(o.snow && S.c.snow ? mix(col, '#f2f5fb', 0.86) : col, S.lit(n) * (o.dim ?? 1)), z)
  flat(S.c, pts.map((p) => S.at(p)), own, o.ink ? ` stroke="${mix(own, '#1c140c', 0.55)}" stroke-width="${f(Math.min(inkW(S.c, z) * 0.6, 0.03 * S.k(mid)))}" stroke-linejoin="round"` : ` stroke="${own}" stroke-width="0.8"`)
}
/** Ink along it, thinner the further off it is. */
function edge(S: Solid, pts: P3[], thin = 1): void {
  for (let i = 1; i < pts.length; i++) {
    const z = Math.max(0.8, S.world(pts[i])[2])
    line(S.c, [S.at(pts[i - 1]), S.at(pts[i])], z, { sw: Math.min(inkW(S.c, z), 0.05 * S.k(pts[i])) * thin })
  }
}

/** Its length in short pieces, with a cut wherever an arch begins or ends. */
function cuts(it: Item, step: number): [number, number][] {
  const { long } = sizeOf(it)
  const at = [...Array.from({ length: Math.ceil((2 * long) / step) + 1 }, (_, i) => -long + (i * 2 * long) / Math.ceil((2 * long) / step)), ...(kindOf(it) === 'stone' ? archesOf(it).flatMap((a) => [a.u - a.half, a.u + a.half]) : [])].sort((a, b) => a - b)
  return at.slice(1).map((b, i): [number, number] => [at[i], b]).filter(([a, b]) => b - a > 0.004)
}

/**
 * What war, fire or years did to it (2026-12-26): how high its walls still are along the way, and how much of its middle has
 * gone. A destroyed bridge no longer reaches the other side.
 */
interface Wear {
  /** the height of its walls above the road */
  high: (u: number) => number
  /** this much either way from its middle is not there */
  gap: number
  /** is this plank, or this stretch of rail, missing? */
  lost: (i: number, share: number) => boolean
}
const WHOLE: Wear = { high: () => HIGH, gap: 0, lost: () => false }
const lot = (i: number, salt: number): number => {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453
  return v - Math.floor(v)
}
/** Going up: how far it reaches from each bank yet, and what is there of its walls. */
function worksOf(it: Item): Wear {
  const { long, water } = sizeOf(it)
  const none = it.work === 'foundations'
  const middle = Math.max(1.1, ...archesOf(it).filter((a) => Math.abs(a.u) < 0.1).map((a) => a.half * 0.86))
  const gap = none ? Math.min(long - 1, water * 0.5 + 0.4) : it.work === 'half-built' || it.work === 'abandoned' ? (kindOf(it) === 'stone' ? middle : water * 0.42) : 0
  // Its walls come last, a stretch at a time from one end.
  const from = it.work === 'nearly-done' ? long * 0.35 : -long
  return { high: (u) => (it.work === 'repairs' ? (Math.abs(u - long * 0.3) < 1.4 ? 0.08 : HIGH) : u < from ? HIGH : 0.04), gap, lost: (_i, part) => part > 0.9 && it.work !== 'repairs' }
}
function wearOf(it: Item): Wear {
  if (it.work) return worksOf(it)
  const is = it.harm
  if (!is || is === 'burning') return WHOLE
  const salt = Math.round(it.X * 7 + it.z * 3) + 5
  const { long, water } = sizeOf(it)
  const stone = kindOf(it) === 'stone'
  const share = is === 'destroyed' ? 0.55 : is === 'ruined' || is === 'burnt-long-ago' ? 0.45 : 0.3
  const middle = stone ? Math.max(1.1, ...archesOf(it).filter((a) => Math.abs(a.u) < 0.1).map((a) => a.half * 0.8)) : water * 0.42
  const gap = is === 'destroyed' ? middle : 0
  const at = cuts(it, 0.5)
  // Whole stretches of wall are down, with single stones left in them.
  const down = at.map(([a], i) => (Math.abs(a) > long - 0.7 ? HIGH : Math.abs(a) < gap + 0.6 && gap ? 0.04 : lot(Math.floor(i / 4), salt) < share ? 0.04 + lot(i, salt + 1) ** 2 * 0.36 : HIGH))
  const high = (u: number): number => {
    const i = at.findIndex(([a, b]) => u >= a - 1e-6 && u <= b + 1e-6)
    if (i < 0) return HIGH
    const [a, b] = at[i]
    return down[i] + ((down[i + 1] ?? HIGH) - down[i]) * clamp((u - a) / (b - a), 0, 1)
  }
  return { high, gap, lost: (i, part) => lot(i, salt + 2) < part * (is === 'destroyed' ? 2 : 1) }
}
const inGap = (w: Wear, a: number, b: number): boolean => w.gap > 0 && Math.abs((a + b) / 2) < w.gap

/** The broken end of what is left of a bridge of stone. */
function brokenEnds(S: Solid, it: Item, wear: Wear, stone: string, which: (e: number) => boolean): void {
  if (!wear.gap) return
  const top = deck(it)
  const arch = archesOf(it).find((a) => Math.abs(a.u) < 0.1)
  for (const e of [-1, 1]) {
    if (!which(e) || !S.sees([-e, 0, 0], [e * wear.gap, 1, 0])) continue
    const u = e * (wear.gap + 0.02)
    const [lo, hi] = [arch ? under(arch, u) : 0, top(u)]
    const n = 6
    const rag = (i: number): number => (i % 2 ? 0.16 : -0.05) * (0.6 + lot(i, e + 9))
    const line = (v: number): P3[] => Array.from({ length: n + 1 }, (_, i): P3 => [u - e * rag(i), v, -HALF + (i * 2 * HALF) / n])
    piece(S, [...line(lo), ...line(hi).reverse()], [-e, 0, 0], shade(stone, 0.74), { ink: true })
    for (let v = lo + 0.3; v < hi - 0.1; v += 0.3) S.lineNow([[u, v, -HALF], [u, v, HALF]], shade(stone, 0.5), 0.02)
  }
}

/** One of its walls from inside: the face toward the road, and its top. */
function insideOf(S: Solid, it: Item, [a, b]: [number, number], side: number, stone: string, i: number, wear: Wear): void {
  if (inGap(wear, a, b)) return
  const top = deck(it)
  const [ha, hb] = [wear.high(a), wear.high(b)]
  const [w, out] = [side * (HALF - THICK), side * HALF]
  const [ya, yb] = [top(a), top(b)]
  if (S.sees([0, 0, -side], [(a + b) / 2, ya + 0.4, w])) {
    piece(S, [[a, ya, w], [b, yb, w], [b, yb + hb, w], [a, ya + ha, w]], [0, 0, -side], stone, { dim: 0.92 })
    for (const [row, v] of [[0, 0.28], [1, 0.56]] as const) if ((i + row) % 2 && v < Math.min(ha, hb) + 0.05) S.lineNow([[a, ya + v, w], [b, yb + v, w]], shade(stone, 0.68), 0.02)
    if (Math.min(ha, hb) < 0.4) {
      // No more joints in what is left of it.
    } else if (i % 3 === 0) S.lineNow([[a, ya + 0.02, w], [a, ya + 0.28, w]], shade(stone, 0.68), 0.02)
    else if (i % 3 === 1) S.lineNow([[a, ya + 0.28, w], [a, ya + 0.56, w]], shade(stone, 0.68), 0.02)
  }
  const n: P3 = [(ya - yb) / (b - a), 1, 0]
  if (S.sees(n, [(a + b) / 2, ya + HIGH, w])) piece(S, [[a, ya + ha, w], [b, yb + hb, w], [b, yb + hb, out], [a, ya + ha, out]], n, shade(stone, 1.12), { snow: true })
}

/** The square stones its walls end in. */
function ends(S: Solid, it: Item, which: (u: number, side: number) => boolean, stone: string): void {
  const { long } = sizeOf(it)
  for (const e of [-1, 1])
    for (const side of [-1, 1]) {
      if (!which(e, side)) continue
      const [u, w] = [e * (long + 0.12), side * (HALF - THICK / 2)]
      S.box(u - 0.27, u + 0.27, 0, 1.15, w - 0.27, w + 0.27, shade(stone, 1.03), { thin: 0.7 })
      S.box(u - 0.34, u + 0.34, 1.15, 1.32, w - 0.34, w + 0.34, shade(stone, 1.14), { thin: 0.7 })
    }
}

/** What stands furthest off is drawn first. */
const farFirst = <T extends [number, number]>(S: Solid, list: T[]): T[] => [...list].sort((p, q) => S.far([(q[0] + q[1]) / 2, 1, 0]) - S.far([(p[0] + p[1]) / 2, 1, 0]))

function shadeUnder(S: Solid, it: Item): void {
  const { water } = sizeOf(it)
  raw(S.c, `<path d="M${([[-water - 0.5, 0, -HALF], [water + 0.5, 0, -HALF], [water + 0.5, 0, HALF], [-water - 0.5, 0, HALF]] as P3[]).map((p) => S.at(p).map(f).join(',')).join(' L')} Z" fill="#0c1216" opacity="0.4"/>`)
}

const stoneBridge: Build = (S, it) => {
  const { c } = S
  const { long } = sizeOf(it)
  const stone = it.p.color ?? '#a69c8a'
  const top = deck(it)
  const near = seenSide(S)
  const wear = wearOf(it)
  shadeUnder(S, it)
  // The round of each arch from below, where it turns toward us.
  for (const a of archesOf(it).sort((p, q) => S.far([q.u, 0, 0]) - S.far([p.u, 0, 0]))) {
    const ring: [number, number][] = [[a.u - a.half, 0], ...Array.from({ length: 13 }, (_, i): [number, number] => {
      const t = PI_12(i)
      return [a.u - Math.cos(t) * a.half, a.spring + Math.sin(t) * (a.crown - a.spring)]
    }), [a.u + a.half, 0]]
    for (let i = 1; i < ring.length; i++) {
      const [[ua, va], [ub, vb]] = [ring[i - 1], ring[i]]
      if (inGap(wear, ua, ub)) continue
      const n: P3 = [vb - va, -(ub - ua), 0]
      if (S.sees(n, [(ua + ub) / 2, (va + vb) / 2, 0])) piece(S, [[ua, va, -HALF], [ub, vb, -HALF], [ub, vb, HALF], [ua, va, HALF]], [Math.sign(n[0]) * 0.5, -0.4, 0], stone, { dim: 0.62 - 0.12 * Math.sin((i / ring.length) * Math.PI) })
    }
  }
  // The end beyond the top of it is behind all the rest.
  const beyond = (u: number): boolean => S.far([u * long, 1, 0]) > S.far([0, 1, 0])
  ends(S, it, (u, side) => beyond(u) && (!near || side !== near), stone)
  S.done()
  brokenEnds(S, it, wear, stone, (e) => S.far([e * long, 1, 0]) > S.far([0, 1, 0]))
  const list = cuts(it, 0.5)
  const road = c.snow ? '#e6e9f0' : shade(mix(stone, '#8a7452', 0.35), 0.98)
  for (const [a, b] of farFirst(S, list)) {
    const i = list.findIndex(([x]) => x === a)
    if (inGap(wear, a, b)) continue
    const [ya, yb] = [top(a), top(b)]
    const n: P3 = [(ya - yb) / (b - a), 1, 0]
    const w = HALF - THICK
    if (S.sees(n, [(a + b) / 2, (ya + yb) / 2, 0])) {
      piece(S, [[a, ya, -w], [b, yb, -w], [b, yb, w], [a, ya, w]], n, road)
      // Cobbles, worn in two tracks.
      if (!c.snow && S.k([a, ya, 0]) > 12)
        for (let j = 0; j < 5; j++) {
          const [u, v] = [a + c.r() * (b - a) * 0.6, -w + 0.1 + c.r() * (2 * w - 0.5)]
          const y = ya + ((yb - ya) * (u - a)) / (b - a) + 0.005
          piece(S, [[u, y, v], [u + 0.2, y, v], [u + 0.2, y, v + 0.3], [u, y, v + 0.3]], n, shade(road, 0.86 + c.r() * 0.24))
        }
    }
    for (const side of near ? [-near] : [-1, 1]) insideOf(S, it, [a, b], side, stone, i, wear)
  }
  for (const side of near ? [-near] : [-1, 1]) {
    const at = (v: number, w: number): P3[] => list.map(([a]): P3 => [a, top(a) + (v && wear.high(a)), w]).concat([[long, top(long) + v, w]])
    const shown = (p: P3): boolean => S.sees([(top(p[0] - 0.05) - top(p[0] + 0.05)) * 10, 1, 0], p)
    for (const [v, w, thin] of [[HIGH, side * (HALF - THICK), 0.8], [HIGH, side * HALF, 0.8], [0, side * (HALF - THICK), 0.5]] as const) {
      const pts = at(v, w)
      for (let i = 1; i < pts.length; i++) if ((v || shown(pts[i])) && !inGap(wear, pts[i - 1][0], pts[i][0])) edge(S, [pts[i - 1], pts[i]], thin)
    }
  }
  ends(S, it, (u, side) => !beyond(u) && (!near || side !== near), stone)
}
const PI_12 = (i: number): number => (i / 12) * Math.PI

/** The side toward us, with its arches: drawn after whatever stands on the bridge. */
const stoneSide: Build = (S, it) => {
  const { c } = S
  const near = seenSide(S)
  if (!near) return
  const { long } = sizeOf(it)
  const stone = it.p.color ?? '#a69c8a'
  const top = deck(it)
  const wear = wearOf(it)
  const arches = archesOf(it)
  const w = near * HALF
  const n: P3 = [0, 0, near]
  const inside = (u: number): Arch | undefined => arches.find((a) => Math.abs(u - a.u) < a.half)
  const list = cuts(it, 0.5)
  const foot = (a: number, b: number): [number, number] => {
    const arch = inside((a + b) / 2)
    return arch ? [under(arch, a), under(arch, b)] : [0, 0]
  }
  brokenEnds(S, it, wear, stone, (e) => S.far([e * long, 1, 0]) <= S.far([0, 1, 0]))
  for (const [a, b] of list) {
    if (inGap(wear, a, b)) continue
    const [ya, yb] = foot(a, b)
    // In finer steps where the arch bends.
    const steps = ya || yb ? 3 : 1
    for (let i = 0; i < steps; i++) {
      const [p, q] = [a + ((b - a) * i) / steps, a + ((b - a) * (i + 1)) / steps]
      const [vp, vq] = foot(p, q)
      piece(S, [[p, vp, w], [q, vq, w], [q, top(q) + wear.high(q), w], [p, top(p) + wear.high(p), w]], n, stone)
    }
  }
  // Courses of rough blocks, some darker and some paler.
  const k = S.k([0, 1, w])
  for (let v = 0.02, row = 0; v < top(0) + HIGH; v += 0.36, row++)
    for (let u = -long + (row % 2) * 0.4; u < long - 0.4; ) {
      const l = 0.5 + c.r() * 0.5
      const [a, b] = [u + 0.02, Math.min(long, u + l) - 0.02]
      u += l
      if (c.r() < (k > 14 ? 0.18 : 0.5)) continue
      if (inGap(wear, a, a) || inGap(wear, b, b)) continue
      const roof = Math.min(top(a) + wear.high(a), top(b) + wear.high(b)) - 0.12
      const hit = [a, (a + b) / 2, b].some((x) => {
        const arch = arches.find((q) => Math.abs(x - q.u) < q.half + 0.34)
        return arch && v < (Math.abs(x - arch.u) < arch.half ? under(arch, x) : arch.spring) + 0.36
      })
      if (hit || v + 0.3 > roof) continue
      const own = shade(stone, 0.86 + c.r() * 0.26)
      piece(S, [[a, v, w], [b, v, w], [b, v + 0.33, w], [a, v + 0.33, w]], n, own, { ink: k > 24 })
    }
  // The wedge stones round each arch.
  for (const a of arches) {
    const at = (t: number, out: number): P3 => [a.u - Math.cos(t) * (a.half + out), a.spring + Math.sin(t) * (a.crown - a.spring + out), w]
    const m = a.half > 1.2 ? 13 : 11
    for (let j = 0; j < m; j++) {
      const [t0, t1] = [(j / m) * Math.PI, ((j + 1) / m) * Math.PI]
      if (inGap(wear, at(t0, 0)[0], at(t1, 0)[0])) continue
      piece(S, [at(t0, 0), at(t1, 0), at(t1, 0.32), at(t0, 0.32)], n, shade(stone, 0.96 + c.r() * 0.2), { ink: true })
    }
    const round: P3[] = [[a.u - a.half, 0, w], ...Array.from({ length: 13 }, (_, i) => at(PI_12(i), 0)), [a.u + a.half, 0, w]]
    if (!wear.gap) edge(S, round, 0.9)
    else for (let i = 1; i < round.length; i++) if (!inGap(wear, round[i - 1][0], round[i][0])) edge(S, [round[i - 1], round[i]], 0.9)
  }
  const along = (v: number, u0 = -long, u1 = long): P3[] => [u0, ...list.map(([a]) => a).filter((u) => u > u0 && u < u1), u1].map((u): P3 => [u, Math.max(0, top(u) + v + (v > 0.2 ? wear.high(u) - HIGH : 0)), w])
  // A string of stones at the height of the road, and the coping on top.
  for (const [v, high, tone] of [[-0.12, 0.13, 1.1], [HIGH - 0.13, 0.15, 1.14]] as const) {
    const [lo, hi] = [along(v), along(v + high)]
    for (let i = 1; i < lo.length; i++) {
      const [a, b] = [lo[i - 1][0], lo[i][0]]
      // The coping went with the wall under it.
      if (inGap(wear, a, b) || (v > 0.2 && Math.min(wear.high(a), wear.high(b)) < HIGH - 0.05)) continue
      piece(S, [lo[i - 1], lo[i], hi[i], hi[i - 1]], n, shade(stone, tone))
      if (wear !== WHOLE) edge(S, [lo[i - 1], lo[i]], 0.4)
    }
    if (wear === WHOLE) edge(S, lo, 0.4)
  }
  for (const [a, b] of list) {
    if (inGap(wear, a, b)) continue
    const [ya, yb] = [top(a) + wear.high(a), top(b) + wear.high(b)]
    const up: P3 = [(ya - yb) / (b - a), 1, 0]
    const inner = near * (HALF - THICK)
    if (S.sees(up, [a, ya, w])) piece(S, [[a, ya, w], [b, yb, w], [b, yb, inner], [a, ya, inner]], up, shade(stone, 1.12), { snow: true })
    else if (c.snow) S.lineNow([[a, ya, w], [b, yb, w]], '#f2f5fb', 0.12)
  }
  for (const [v, thin] of [[HIGH, 1], [-9, 0.8]] as const) {
    const pts = along(v)
    if (!wear.gap) edge(S, pts, thin)
    else for (let i = 1; i < pts.length; i++) if (!inGap(wear, pts[i - 1][0], pts[i][0])) edge(S, [pts[i - 1], pts[i]], thin)
  }
  // Pointed feet that part the water, between the arches.
  arches.slice(1).forEach((b, i) => {
    const a = arches[i]
    const [u0, u1] = [a.u + a.half, b.u - b.half]
    const [tip, high] = [((u0 + u1) / 2), sizeOf(it).low ? 0.5 : 0.95]
    const out = w + near * 0.75
    S.sheet([[u0, 0, w], [tip, 0, out], [tip, high, out], [u0, high, w]], shade(stone, 0.95), 0.7, { layer: 1 })
    S.sheet([[u1, 0, w], [tip, 0, out], [tip, high, out], [u1, high, w]], shade(stone, 0.95), 0.7, { layer: 1 })
    S.sheet([[u0, high, w], [tip, high, out], [tip, high + 0.45, w]], shade(stone, 1.05), 0.7, { layer: 2 })
    S.sheet([[u1, high, w], [tip, high, out], [tip, high + 0.45, w]], shade(stone, 1.05), 0.7, { layer: 2 })
  })
  S.layer = 3
  ends(S, it, (_, side) => side === near, stone)
}

/** Where its posts stand along it. */
function bents(it: Item): number[] {
  const { water } = sizeOf(it)
  const out = water + 0.6
  const n = Math.round((2 * out) / 2.5)
  return kindOf(it) === 'rope' ? [-out, out] : Array.from({ length: n + 1 }, (_, i) => -out + (i * 2 * out) / n)
}
/** One side's rail: posts and two bars, or ropes that hang between the last posts. */
function rail(S: Solid, it: Item, side: number, wood: string): void {
  const { long, water } = sizeOf(it)
  const top = deck(it)
  const w = side * (HALF - 0.12)
  const out = water + 0.6
  if (kindOf(it) === 'rope') {
    const [n, high] = [16, top(out) + 1.15]
    const hang = (u: number): number => high - 0.75 * (1 - (u / out) ** 2)
    const at = Array.from({ length: n + 1 }, (_, i) => -out + (i * 2 * out) / n)
    for (const u of at.slice(1, -1)) S.beam([u, top(u) + 0.05, w], [u, hang(u), w], 0.03, '#a08a5c', 0.4)
    for (let i = 1; i <= n; i++) {
      S.beam([at[i - 1], hang(at[i - 1]), w], [at[i], hang(at[i]), w], 0.075, '#b39a66', 0.6)
      S.beam([at[i - 1], (hang(at[i - 1]) + top(at[i - 1])) / 2, w], [at[i], (hang(at[i]) + top(at[i])) / 2, w], 0.045, '#a08a5c', 0.5)
    }
    for (const e of [-1, 1]) {
      S.tube([e * out, 0, w], [e * out, high + 0.3, w], 0.13, 0.12, shade(wood, 0.8), { thin: 0.8 })
      S.beam([e * out, high, w], [e * long, 0.1, w * 1.15], 0.06, '#b39a66', 0.6)
    }
    return
  }
  const posts = [-long + 0.15, ...bents(it), long - 0.15]
  const near = seenSide(S)
  const wear = wearOf(it)
  for (const [i, u] of posts.entries()) {
    const out = wear.gap && Math.abs(u) < wear.gap
    const next = posts[i + 1]
    // The far rail of a stretch that we look up at stands behind its boards.
    const hid = (a: number, b: number): boolean => side === -near && !S.sees([(top(a) - top(b)) / (b - a), 1, 0], [(a + b) / 2, (top(a) + top(b)) / 2, 0])
    const at = i ? hid(posts[i - 1], u) && (next === undefined || hid(u, next)) : hid(u, next)
    if (!out) S.beam([u, top(u) - 0.15, w], [u, top(u) + (wear.lost(i + side * 20, 0.3) ? 0.5 : 1.08), w], 0.13, shade(wood, 0.82), undefined, at ? UNDERSIDE - 1 : undefined)
    if (next === undefined || out || (wear.gap && Math.abs(next) < wear.gap) || wear.lost(i + side * 40, 0.35)) continue
    for (const [v, thick] of [[0.98, 0.12], [0.52, 0.09]] as const) S.beam([u, top(u) + v, w], [next, top(next) + v, w], thick, shade(wood, v > 0.9 ? 1.02 : 0.9), undefined, hid(u, next) ? UNDERSIDE - 1 : undefined)
  }
}

const timberBridge: Build = (S, it) => {
  const { c } = S
  const { long } = sizeOf(it)
  const wood = it.p.color ?? '#7d5636'
  const top = deck(it)
  const near = seenSide(S)
  const rope = kindOf(it) === 'rope'
  const wear = wearOf(it)
  shadeUnder(S, it)
  const w = HALF - 0.2
  if (!rope)
    for (const [i, u] of bents(it).entries()) {
      // Its posts still stand in the water where the road has gone, broken off lower down.
      const y = (top(u) - 0.2) * (wear.gap && Math.abs(u) < wear.gap ? 0.4 + 0.3 * lot(i, 3) : 1)
      for (const side of [-1, 1]) S.tube([u, 0, side * (w + 0.12)], [u, y, side * w], 0.14, 0.13, shade(wood, 0.78), { thin: 0.8 })
      if (wear.gap && Math.abs(u) < wear.gap) continue
      S.beam([u, 0.15, -w], [u, y - 0.1, w], 0.1, shade(wood, 0.68))
      S.beam([u, 0.15, w], [u, y - 0.1, -w], 0.1, shade(wood, 0.72))
      S.beam([u, y, -w - 0.2], [u, y, w + 0.2], 0.2, shade(wood, 0.8))
    }
  // Struts in the plane of each side, from the foot of a post to the road between them.
  if (!rope) {
    const at = bents(it)
    for (let i = 1; i < at.length; i++)
      for (const side of [-1, 1]) {
        const m = (at[i - 1] + at[i]) / 2
        if (wear.gap && Math.abs(m) < wear.gap + 0.3) continue
        for (const u of [at[i - 1], at[i]]) S.beam([u, 0.35, side * w], [m, top(m) - 0.2, side * w], 0.1, shade(wood, 0.74))
      }
  }
  S.layer = 1
  const step = 0.36
  const n = Math.round((2 * long) / step)
  const at = Array.from({ length: n + 1 }, (_, i) => -long + (i * 2 * long) / n)
  for (let i = 1; i <= n; i++) {
    const [a, b] = [at[i - 1], at[i]]
    if (rope ? wear.lost(i, wear.gap && Math.abs(a) < wear.gap ? 0.42 : 0.16) : inGap(wear, a, b) || wear.lost(i, 0.13)) continue
    const [ya, yb] = [top(a), top(b)]
    const own = shade(wood, 0.98 + c.r() * 0.26)
    const wide = HALF - 0.06 + c.r() * 0.12
    // From below we see the boards behind the posts that carry them.
    S.add([(a + b) / 2, (ya + yb) / 2, 0], () => {
      if (!S.sees([(ya - yb) / (b - a), 1, 0], [(a + b) / 2, (ya + yb) / 2, 0])) piece(S, [[a + 0.02, ya - 0.09, -wide], [b - 0.02, yb - 0.09, -wide], [b - 0.02, yb - 0.09, wide], [a + 0.02, ya - 0.09, wide]], [0, -1, 0], shade(own, 0.6), { ink: true })
    }, UNDERSIDE)
    S.add([(a + b) / 2, (ya + yb) / 2, 0], () => {
      const up: P3 = [(ya - yb) / (b - a), 1, 0]
      const mid: P3 = [(a + b) / 2, (ya + yb) / 2, 0]
      const [p, q, g] = [a + 0.02, b - 0.02, wide]
      if (S.sees(up, mid)) piece(S, [[p, ya, -g], [q, yb, -g], [q, yb, g], [p, ya, g]], up, own, { ink: true, snow: true })
      for (const side of [-1, 1]) if (S.sees([0, 0, side], [mid[0], mid[1], side * g])) piece(S, [[p, ya - 0.09, side * g], [q, yb - 0.09, side * g], [q, yb, side * g], [p, ya, side * g]], [0, 0, side], shade(own, 0.9), { ink: true })
      // The long beams under the planks.
      if (!rope) for (const side of [-1, 1]) if (S.sees([0, 0, side], [mid[0], mid[1], side * w])) piece(S, [[a, Math.max(0, ya - 0.34), side * w], [b, Math.max(0, yb - 0.34), side * w], [b, Math.max(0, yb - 0.09), side * w], [a, Math.max(0, ya - 0.09), side * w]], [0, 0, side], shade(wood, 0.82))
    })
  }
  for (const side of near ? [-near] : [-1, 1]) rail(S, it, side, wood)
}

/** The builders' timber: posts under the gap, or scaffolding where a whole one is being mended. */
function sitework(S: Solid, it: Item, side: number): void {
  const { gap } = wearOf(it)
  const { long } = sizeOf(it)
  if (it.work === 'repairs' && side === seenSide(S)) scaffolding(S, [0, side], HALF, [long * 0.3 - 1.7, long * 0.3 + 1.7], deck(it)(long * 0.3) + 0.5, { r: S.c.r, wood: '#b48a56' })
  if (gap && it.work && kindOf(it) !== 'rope') falsework(S, it.work, gap, HALF, deck(it), side)
}
export const bridge: Build = (S, it, s, style) => {
  if (it.work) {
    const { gap } = wearOf(it)
    sitework(S, it, -(seenSide(S) || 1))
    if (gap && it.work === 'half-built' && kindOf(it) === 'stone') gangway(S, it.work, gap, HALF, deck(it))
  }
  ;(kindOf(it) === 'stone' ? stoneBridge : timberBridge)(S, it, s, style)
}
export const bridgeSide: Build = (S, it, s, style) => {
  if (it.work) {
    sideWhole(S, it, s, style)
    return sitework(S, it, seenSide(S) || -1)
  }
  sideWhole(S, it, s, style)
}
const sideWhole: Build = (S, it, s, style) => {
  if (kindOf(it) === 'stone') return stoneSide(S, it, s, style)
  const near = seenSide(S)
  if (near) rail(S, it, near, it.p.color ?? '#7d5636')
}

// ---------------------------------------------------------------- rivers and roads that run their own way

/** Both edges of a course, a little uneven: [left, right] of the way it runs, and whether each lies beyond the water from here. */
export function edgesOf(course: Course, sway: (i: number, side: number) => number): { at: [number, number][]; beyond: boolean[] }[] {
  const { pts, half } = course
  return [-1, 1].map((side) => {
    const at: [number, number][] = []
    const beyond: boolean[] = []
    pts.forEach(([x, z], i) => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, nz] = [(-side * (b[1] - a[1])) / l, (side * (b[0] - a[0])) / l]
      const w = half * sway(i, side)
      at.push([x + nx * w, Math.max(1.05, z + nz * w)])
      beyond.push(nx * x + nz * z > 0)
    })
    return { at, beyond }
  })
}

export function drawRiver(c: Ctx, course: Course, ph: number, own: string): void {
  const { sky } = c
  const { pts, half } = course
  const edges = edgesOf(course, (i, side) => 1 + Math.sin(i * 0.31 + ph + side) * 0.07 + Math.sin(i * 0.83 + ph * 2 - side) * 0.035)
  const [l, r] = edges.map((e) => e.at)
  // Lighter further off, where it takes the sky.
  for (let i = 1; i < pts.length; i++) {
    const z = Math.max(1, pts[i][1])
    const col = mix(tint(c, own, z), mix(sky.low, '#ffffff', 0.15), clamp((z - 7) / 14, 0, 1) * 0.28)
    flat(c, [P(c, l[i - 1][0], 0.02, l[i - 1][1]), P(c, l[i][0], 0.02, l[i][1]), P(c, r[i][0], 0.02, r[i][1]), P(c, r[i - 1][0], 0.02, r[i - 1][1])], col, ` stroke="${col}" stroke-width="1"`)
  }
  for (let i = 0; i < 46; i++) {
    const [x, z] = pts[Math.floor(c.r() * pts.length)]
    const X = x + (c.r() - 0.5) * half * 1.2
    const zz = z + (c.r() - 0.5) * half * 0.8
    const w = (0.6 + c.r() * 1.2) * Math.min(2, zz / 8)
    if (zz < 2.5) continue
    line(c, [P(c, X, 0.03, zz), P(c, X + w, 0.03, zz)], zz, { sw: Math.max(0.6, inkW(c, zz) * 0.5), ink: mix(sky.low, '#ffffff', 0.5) })
  }
  for (const { at, beyond } of edges) {
    for (let i = 1; i < at.length; i++) {
      const z = at[i][1]
      // The bank beyond the water shows its earth.
      line(c, [P(c, at[i - 1][0], 0.01, at[i - 1][1]), P(c, at[i][0], 0.01, z)], z, { sw: inkW(c, z) * (beyond[i] ? 1.5 : 1), ...(beyond[i] ? { ink: tint(c, c.snow ? '#6a6458' : '#3a3020', z) } : {}) })
    }
    const seen = at.filter(([x, z]) => z > 3 && z < 30 && Math.abs(x) < z * 1.25)
    for (let i = 0; i < Math.min(26, seen.length * 0.9); i++) {
      const [x, z] = seen[Math.floor(c.r() * seen.length)]
      const [px, py] = P(c, x + (c.r() - 0.5) * 0.4, 0, z)
      const h = (0.45 + c.r() * 0.6) * Math.min(K(c, z), 90)
      raw(c, `<path d="M${f(px)},${f(py + 1)} q${f(-h * 0.1)},${f(-h * 0.5)} ${f(-h * 0.18)},${f(-h)} M${f(px)},${f(py + 1)} q${f(h * 0.05)},${f(-h * 0.6)} ${f(h * 0.2)},${f(-h * 0.9)}" stroke="${tint(c, c.snow ? '#a89c78' : '#4a5a2a', z)}" stroke-width="${f(Math.max(0.8, 0.05 * Math.min(90, K(c, z))))}" fill="none"/>`)
    }
  }
}
