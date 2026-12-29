import { clamp, f, inkC, inkW, light, mix, raw, shade, type Pt } from './cardDraw'
import { wreckSlope } from './cardDamage'
import { sunSide } from './cardRich'
import type { Kit } from './cardKit'
import type { P3, Solid } from './cardSolid'

/**
 * What eastern buildings are put together from (2026-12-27): sweeping roofs seen from above and below, curved spires and
 * domes, columns, railings, lattice windows, paper screens and pointed arches. Metres are the building's own (see `Solid`):
 * u to its right, v up, w away from its front. What we see under the far eaves is drawn first, then the walls from the ground
 * up, and last the roofs toward us from the top down: looking up, a lower roof hides what is above it.
 */

const PI = Math.PI
const WAYS: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const mid3 = (a: P3, b: P3): P3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

/** Many lines of one colour on a wall, as one stroke. */
export function lines(k: Kit, all: Pt[][], col: string, thick: number, opacity = 1): void {
  if (all.length) raw(k.c, `<path d="${all.map((l) => `M${l.map(([u, v]) => k.m(u, v).map(f).join(',')).join(' L')}`).join(' ')}" fill="none" stroke="${k.t(col)}" stroke-width="${f(Math.max(0.5, thick * k.k))}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`)
}
/** The same on lines of the thing itself. */
function strokes(S: Solid, all: P3[][], at: P3, col: string, thick: number, more = ''): void {
  if (all.length) raw(S.c, `<path d="${all.map((l) => `M${l.map((p) => S.at(p).map(f).join(',')).join(' L')}`).join(' ')}" fill="none" stroke="${col}" stroke-width="${f(Math.max(0.5, thick * S.k(at)))}" stroke-linejoin="round" ${more}/>`)
}
const fill = (S: Solid, pts: P3[], col: string): void => raw(S.c, `<path d="M${pts.map((p) => S.at(p).map(f).join(',')).join(' L')} Z" fill="${col}" stroke="${col}" stroke-width="0.8" stroke-linejoin="round"/>`)

// ---------------------------------------------------------------- roofs

export interface RoofPlan {
  /** Its middle. */
  u?: number
  w?: number
  /** Half the walls under it, and how high they are. */
  hu: number
  hw: number
  y: number
  /** How far it stands out over them, and at its two ends when that differs. */
  out: number
  ends?: number
  rise: number
  /** What it narrows to at the top: a ridge along u is [half its length, 0], a point [0, 0], the storey above [half, half]. */
  to: [number, number]
  /** How far its corners sweep up. */
  lift?: number
  /** Hollow (above 1) or bulging (below 1). */
  curve?: number
  /** Open gables at both ends instead of slopes: the walls there go up to it. */
  gable?: boolean
  col: string
  /** The tiles along its ridges and edges. */
  ridge?: string
  wood?: string
  kind?: 'tile' | 'thatch' | 'slab'
  /** What sits on the ends of its ridge, or on its point. */
  crest?: 'dragons' | 'fish' | 'scroll' | 'horns' | 'spire' | 'ball' | 'none'
}

type Shape = ReturnType<typeof shapeOf>
function shapeOf(o: RoofPlan) {
  const [u, w] = [o.u ?? 0, o.w ?? 0]
  const [a, b] = [o.hu + (o.ends ?? o.out), o.hw + o.out]
  const y0 = o.y - o.out * (o.kind === 'thatch' ? 0.5 : 0.22)
  const top = o.y + o.rise
  const curve = o.curve ?? 1.25
  const A = (t: number): number => (o.gable ? a : lerp(a, o.to[0], t))
  const B = (t: number): number => lerp(b, o.to[1], t)
  const H = (t: number): number => y0 + (top - y0) * t ** curve
  const up = (s: number, t: number): number => (o.lift ?? 0) * Math.abs(s) ** 3 * (1 - t) ** 2
  /** A spot on slope `i` (0 front, then round to the left), from its left end (-1) to its right, and up it. */
  const at = (i: number, s: number, t: number): P3 =>
    i % 2 ? [u + (i === 1 ? A(t) : -A(t)), H(t) + up(s, t), w + (i === 1 ? s : -s) * B(t)] : [u + (i ? -s : s) * A(t), H(t) + up(s, t), w + (i ? B(t) : -B(t))]
  return { u, w, a, b, y0, top, A, B, H, at, sides: o.gable ? [0, 2] : [0, 1, 2, 3], foot: (i: number): P3 => [u + WAYS[i][0] * o.hu, y0, w + WAYS[i][2] * o.hw] }
}
/** Whether we look down on slope `i`, this far up it. */
function above(S: Solid, g: Shape, i: number, t: number): boolean {
  const [t0, t1] = [Math.max(0, t - 0.08), Math.min(1, t + 0.08)]
  const [dn, dh] = [(i % 2 ? g.A(t0) : g.B(t0)) - (i % 2 ? g.A(t1) : g.B(t1)), g.H(t1) - g.H(t0)]
  return S.sees([WAYS[i][0] * dh, dn, WAYS[i][2] * dh], g.at(i, 0, t))
}
const nearSides = (S: Solid, g: Shape): number[] => g.sides.filter((i) => S.sees(WAYS[i], g.foot(i))).sort((p, q) => S.far(g.at(q, 0, 0)) - S.far(g.at(p, 0, 0)))

/** What we see under its eaves on this side: dark boards and the ends of the rafters. */
function soffit(S: Solid, o: RoofPlan, g: Shape, i: number): void {
  const wood = S.c.wreck?.timber ?? o.wood ?? '#5a3a28'
  const n = o.lift ? 8 : 2
  const wall = (s: number): P3 => {
    const [hu, hw] = [Math.min(o.hu, g.a), o.hw]
    return i % 2 ? [g.u + (i === 1 ? hu : -hu), o.y, g.w + (i === 1 ? s : -s) * hw] : [g.u + (i ? -s : s) * (o.gable ? g.a : hu), o.y, g.w + (i ? hw : -hw)]
  }
  const edge = g.at(i, 0, 0)
  const away: P3 = [WAYS[i][0] * -0.2, -1, WAYS[i][2] * -0.2]
  if (!S.sees(away, edge)) return
  const ss = Array.from({ length: n + 1 }, (_, j) => (j / n) * 2 - 1)
  fill(S, [...ss.map((s) => g.at(i, s, 0)), wall(1), wall(-1)], S.face(edge, [1, 0, 0], [0, 1, 0]).t(shade(wood, 0.5)))
  if (o.kind === 'slab' || S.k(edge) < 9) return
  const long = 2 * (i % 2 ? g.b : g.a)
  const m = clamp(Math.round(long / 0.42), 1, 46)
  strokes(S, Array.from({ length: m + 1 }, (_, j) => {
    const s = (j / m) * 2 - 1
    return [g.at(i, s, 0.01), wall(s)]
  }), edge, S.face(edge, [1, 0, 0], [0, 1, 0]).t(shade(wood, 0.86)), 0.1)
}

/** The far eaves of a roof: drawn before the walls that hide most of them. */
export function farEaves(S: Solid, o: RoofPlan): void {
  const g = shapeOf(o)
  const near = new Set(nearSides(S, g))
  for (const i of g.sides) if (!near.has(i)) soffit(S, o, g, i)
  if (o.kind !== 'slab' && S.c.wreck?.roof !== 'bare' && !crestShows(S, g, [...near])) crest(S, o, g, o.ridge ?? shade(o.col, 0.8))
}

/** The slopes toward us, their edges and ridges. */
export function nearRoof(S: Solid, o: RoofPlan): void {
  const g = shapeOf(o)
  const { c } = S
  const near = nearSides(S, g)
  const ridge = o.ridge ?? shade(o.col, 0.8)
  const bare = c.wreck?.roof === 'bare'
  for (const i of near) {
    soffit(S, o, g, i)
    const quad = [g.at(i, -1, 0), g.at(i, 1, 0), g.at(i, 1, 1), g.at(i, -1, 1)].map((p) => S.at(p)) as [Pt, Pt, Pt, Pt]
    const z = Math.max(0.6, S.world(g.at(i, 0, 0.4))[2])
    if (c.wreck) wreckSlope(c, c.wreck, quad, o.col, z, () => slope(S, o, g, i))
    else slope(S, o, g, i)
  }
  if (bare) return
  for (const i of near) edge(S, o, g, i)
  if (o.kind === 'slab') return
  // The ridges down its corners, each turned up at the end.
  if (!o.gable)
    for (const i of [0, 1, 2, 3]) {
      if (!near.includes(i) && !near.includes((i + 1) % 4)) continue
      // Of one we look up at only the turned-up end shows.
      const seen = (t: number): boolean => [i, (i + 1) % 4].some((j) => near.includes(j) && above(S, g, j, t))
      const run = [0, 0.12, 0.3, 0.55, 0.8, 1].filter((t) => !t || seen(t)).map((t) => g.at(i, 1, t))
      const [p, q] = [g.at(i, 1, 0), g.at(i, 1, 0.12)]
      if (run.length < 2 && !o.lift) continue
      if (o.lift) run.unshift([p[0] + (p[0] - q[0]) * 0.55, p[1] + o.lift * 0.42, p[2] + (p[2] - q[2]) * 0.55])
      S.rodNow(run.map(([x, y, w]): P3 => [x, y + 0.06, w]), ridge, o.kind === 'thatch' ? 0.22 : 0.17)
    }
  else
    for (const s of [-1, 1])
      for (const i of [...g.sides].sort((a, b) => S.far(g.at(b, 0, 0)) - S.far(g.at(a, 0, 0)))) {
        // From its end both slopes show their cut edges.
        const end = S.sees([(i ? -s : s), 0, 0], g.at(i, s, 0))
        if (!end && !near.includes(i)) continue
        const run = [0, 0.15, 0.35, 0.6, 0.85, 1].filter((t) => end || above(S, g, i, t)).map((t): P3 => g.at(i, s, t))
        if (run.length < 2) continue
        S.rodNow(run.map(([x, y, w]): P3 => [x, y + 0.04, w]), o.kind === 'thatch' ? shade(o.col, 0.8) : ridge, o.kind === 'thatch' ? 0.34 : 0.2)
      }
  if (crestShows(S, g, near)) crest(S, o, g, ridge)
}
/** Seen from far enough off its ridge stands over the slopes; from close by, walls and eaves hide it. */
const crestShows = (S: Solid, g: Shape, near: number[]): boolean => near.some((i) => above(S, g, i, 0.95))

/** A slope: its tiles in ribs from the ridge to the eaves, or thatch, or plain stone. */
function slope(S: Solid, o: RoofPlan, g: Shape, i: number): void {
  const { c } = S
  const N = o.kind === 'slab' ? 2 : 6
  const T = Array.from({ length: N + 1 }, (_, j) => j / N)
  const side = i % 2 === 1
  const run = (t: number): number => (side ? g.A(t) : g.B(t))
  const tile = c.snow ? mix(o.col, '#f2f5fb', 0.82) : o.col
  const kit = S.face(g.at(i, 0, 0.3), [1, 0, 0], [0, 1, 0])
  const seen: [number, number][] = []
  let lit = 1
  for (let j = N - 1; j >= 0; j--) {
    const [t0, t1] = [T[j], T[j + 1]]
    const [dn, dh] = [run(t0) - run(t1), g.H(t1) - g.H(t0)]
    const l = Math.hypot(dn, dh) || 1
    const n: P3 = [(WAYS[i][0] * dh) / l, dn / l, (WAYS[i][2] * dh) / l]
    if (!S.sees(n, mid3(g.at(i, 0, t0), g.at(i, 0, t1)))) continue
    seen.push([t0, t1])
    const ss = o.lift && j < 4 ? [-1, -0.92, -0.8, -0.6, 0, 0.6, 0.8, 0.92, 1] : [-1, 1]
    lit = S.lit(n)
    fill(S, [...ss.map((s) => g.at(i, s, t0)), ...[...ss].reverse().map((s) => g.at(i, s, t1))], kit.t(shade(tile, lit)))
  }
  if (!seen.length) return
  const [lo, hi] = [Math.min(...seen.map(([t]) => t)), Math.max(...seen.map(([, t]) => t))]
  const px = S.k(g.at(i, 0, 0))
  const half = side ? g.b : g.a
  const wide = side ? g.B : g.A
  if (o.kind === 'slab') return
  if (o.kind === 'thatch') {
    const straw: P3[][] = []
    for (let n = 0; n < Math.min(130, half * px * 0.9); n++) {
      const [s, t] = [c.r() * 1.9 - 0.95, lo + c.r() * (hi - lo) * 0.9]
      straw.push([g.at(i, s, t), g.at(i, s, Math.min(hi, t + 0.06 + c.r() * 0.08))])
    }
    strokes(S, straw, g.at(i, 0, 0), kit.t(shade(tile, lit * 0.74)), 0.03)
    return
  }
  // Ribs of round tiles, no closer than the eye can tell apart.
  const every = Math.max(0.34, 3.6 / px)
  const ribs: P3[][] = []
  for (let x = -Math.floor(half / every) * every; x < half; x += every) {
    // How far up the slope this rib runs before it meets the corner.
    let end = hi
    if (Math.abs(x) > wide(hi)) for (end = hi; end > lo && Math.abs(x) > wide(end); end -= 0.04);
    if (end - lo < 0.05) continue
    ribs.push([0, 0.2, 0.45, 0.72, 1].map((q) => {
      const t = lerp(lo, end, q)
      return g.at(i, clamp(x / (wide(t) || 1), -1, 1), t)
    }))
  }
  strokes(S, ribs, g.at(i, 0, 0), kit.t(shade(tile, lit * (c.snow ? 0.88 : 0.72))), Math.min(0.09, every * 0.3))
}

/** The edge of the eaves: the ends of the tiles in a row, or the cut edge of the thatch. */
function edge(S: Solid, o: RoofPlan, g: Shape, i: number): void {
  const n = o.lift ? 18 : 2
  const run = Array.from({ length: n + 1 }, (_, j) => g.at(i, (j / n) * 2 - 1, 0))
  const mid = g.at(i, 0, 0)
  const kit = S.face(mid, [1, 0, 0], [0, 1, 0])
  const down = o.kind === 'thatch' ? 0.42 : o.kind === 'slab' ? 0.14 : 0.16
  const col = kit.t(shade(o.kind === 'thatch' ? mix(o.col, '#6a5230', 0.4) : o.kind === 'slab' ? o.col : shade(o.col, 0.82), S.lit(WAYS[i])))
  const pts = [...run, ...[...run].reverse().map(([u, v, w]): P3 => [u, v - down, w])]
  const z = Math.max(0.5, S.world(mid)[2])
  raw(S.c, `<path d="M${pts.map((p) => S.at(p).map(f).join(',')).join(' L')} Z" fill="${col}" stroke="${inkC(S.c, z)}" stroke-width="${f(Math.min(inkW(S.c, z) * 0.6, S.k(mid) * 0.035))}" stroke-linejoin="round"/>`)
  const px = S.k(mid)
  if (px > 11 && (o.kind ?? 'tile') === 'tile') strokes(S, [run.map(([u, v, w]): P3 => [u, v - down * 0.45, w])], mid, kit.t(shade(o.col, S.c.snow ? 1.5 : 1.28)), 0.13, `stroke-linecap="round" stroke-dasharray="0 ${f(Math.max(3.6, 0.34 * px))}"`)
  if (S.c.snow) strokes(S, [run.map(([u, v, w]): P3 => [u, v + 0.05, w])], mid, '#f4f6fc', 0.16, 'stroke-linecap="round"')
}

function crest(S: Solid, o: RoofPlan, g: Shape, ridge: string): void {
  const kind = o.crest ?? 'none'
  const [iu, iw] = o.to
  if (iw > 0.01) return
  const y = g.top
  if (iu < 0.01 && !o.gable) {
    if (kind === 'none') return
    if (kind === 'spire') return finial(S, g.u, g.w, y - 0.1, o.rise * 0.9 + 1, '#8a7a50')
    return S.turnedNow(g.u, g.w, [[0.1, y - 0.1], [0.26, y + 0.12], [0.3, y + 0.36], [0.12, y + 0.62], [0.02, y + 0.85]], kind === 'ball' ? '#d8a93e' : ridge)
  }
  const half = o.gable ? g.a : iu
  if (o.kind === 'thatch') {
    // A roll of straw along the top, held down by crossed poles.
    S.beamNow([g.u - half, y + 0.04, g.w], [g.u + half, y + 0.04, g.w], 0.5, shade(o.col, 0.86))
    for (let x = -half + 0.5; x < half; x += 0.95) for (const s of [-1, 1]) S.lineNow([[g.u + x - s * 0.1, y - 0.25, g.w - 0.5], [g.u + x + s * 0.16, y + 0.42, g.w]], '#4a3422', 0.07)
    return
  }
  // Over a stall or a well it is a slighter thing.
  const small = half > 1.95 ? 1 : 0.3 + half * 0.2
  S.beamNow([g.u - half, y + 0.12 * small, g.w], [g.u + half, y + 0.12 * small, g.w], 0.36 * small, S.c.snow ? mix(ridge, '#f2f5fb', 0.7) : ridge)
  if (S.k([g.u, y, g.w]) > 9 && small === 1) S.lineNow([[g.u - half, y + 0.2, g.w], [g.u + half, y + 0.2, g.w]], shade(ridge, 1.3), 0.05)
  for (const s of [-1, 1]) {
    const at = (x: number, v: number): P3 => [g.u + s * (half + x), y + v, g.w]
    if (kind === 'horns') S.rodNow(([[-0.5, 0.2], [0.1, 0.24], [0.5, 0.42], [0.7, 0.75]] as const).map(([x, v]) => at(x * small, v * small)), ridge, 0.16 * small)
    else if (kind === 'scroll') S.rodNow([at(-0.1, 0.1), at(0.14, 0.32), at(0.08, 0.62), at(-0.12, 0.6)], ridge, 0.17)
    else if (kind === 'dragons' || kind === 'fish') {
      const col = kind === 'fish' ? '#d8a93e' : ridge
      const pts: P3[] = kind === 'fish' ? [at(0.05, 0.1), at(0.18, 0.5), at(0.02, 0.95), at(-0.22, 1.2), at(0.02, 1.5), at(-0.02, 1.15), at(-0.46, 1.4), at(-0.24, 0.95), at(-0.3, 0.5), at(-0.42, 0.1)] : [at(0.1, 0), at(0.24, 0.5), at(0.1, 0.95), at(-0.2, 1.12), at(-0.34, 0.92), at(-0.16, 0.8), at(-0.22, 0.55), at(-0.6, 0.62), at(-0.68, 0.3), at(-0.5, 0.05)]
      S.sheetNow(pts, col, 0.7, { snow: false })
    }
  }
}

/** The bronze rings on top of a pagoda, or the jars on top of a temple. */
export function finial(S: Solid, u: number, w: number, y: number, high: number, col = '#c9973a', rings = 5): void {
  S.beamNow([u, y, w], [u, y + high, w], 0.09, col, 0.5)
  for (let i = 0; i < rings; i++) {
    const [v, r] = [y + high * (0.16 + (0.62 * i) / rings), (0.34 - i * 0.035) * Math.min(1.4, high / 2.4)]
    S.turnedNow(u, w, [[r * 0.9, v], [r, v + 0.05], [r * 0.9, v + 0.1]], col, { thin: 0.5 })
  }
  S.turnedNow(u, w, [[0.03, y + high * 0.86], [0.13, y + high * 0.91], [0.02, y + high * 1.02]], col, { thin: 0.5 })
}

/** On this layer a thing hides all walls and is hidden by every roof toward us; on the other it hides those too. */
export const BEFORE_ROOFS = 500
export const OVER_ALL = 1100
/** A roof and the walls under it, on the layers from `layer` on; returns the next free one for what is above. */
export function roofed(S: Solid, layer: number, o: RoofPlan, walls: () => void): number {
  const was = S.layer
  const at: P3 = [o.u ?? 0, o.y, o.w ?? 0]
  S.add(at, () => farEaves(S, o), layer)
  S.layer = layer + 1
  walls()
  S.add(at, () => nearRoof(S, o), 1000 - layer)
  S.layer = was
  return layer + 2
}

/**
 * The roof of a hall: sloping on all four sides below, with a gable at each end above. `cut` is how far up its sides the
 * gables stand.
 */
export function hallRoof(S: Solid, layer: number, o: Omit<RoofPlan, 'to' | 'gable'> & { cut?: number; half: number; end?: string }, walls: () => void): number {
  const cut = o.cut ?? 0.42
  const b = o.hw + o.out
  const y0 = o.y - o.out * 0.22
  const rise = o.y + o.rise - y0
  const curve = o.curve ?? 1.25
  const [iw, yc] = [b * (1 - cut), y0 + rise * cut ** curve]
  const low: RoofPlan = { ...o, rise: yc - o.y, curve: 1.1, to: [o.half, iw], crest: 'none' }
  const top: RoofPlan = { ...o, lift: 0, hu: o.half, hw: iw, y: yc, out: 0.02, ends: 0.42, rise: o.y + o.rise - yc, curve: 1.12, to: [o.half, 0], gable: true }
  const next = roofed(S, layer, low, walls)
  // The upper roof stands back from the walls, which hide it from anyone close by. At each end is a triangle of wall.
  for (const s of [-1, 1]) {
    const p: P3 = [(o.u ?? 0) + s * o.half, yc, o.w ?? 0]
    S.add(p, () => {
      if (!S.sees([s, 0, 0], p)) return
      const q = S.face(p, [0, 0, s], [0, 1, 0], [s, 0, 0])
      const wood = o.end ?? '#6a4630'
      q.shape([[-iw, -0.1], [iw, -0.1], [iw * 0.45, top.rise * 0.5], [0, top.rise], [-iw * 0.45, top.rise * 0.5]], wood)
      if (q.k > 8) lines(q, [-0.5, -0.25, 0, 0.25, 0.5].map((x) => [[x * iw, 0], [x * iw, top.rise * (1 - Math.abs(x) * 1.3)]]), shade(wood, 0.6), 0.05)
    }, layer + 0.5)
  }
  S.add([o.u ?? 0, o.y, o.w ?? 0], () => nearRoof(S, top), layer + 0.6)
  return next
}

// ---------------------------------------------------------------- with six or eight sides

/** Side `i` of a thing with `n` sides, one of them square to the front: a spot on it from its left (-1) to its right (1). */
const around = (n: number, i: number, s: number, r: number, v: number, at: [number, number]): P3 => {
  const a = -PI / 2 + (i * 2 * PI) / n
  const half = Math.tan(PI / n)
  return [at[0] + r * (Math.cos(a) - Math.sin(a) * s * half), v, at[1] + r * (Math.sin(a) + Math.cos(a) * s * half)]
}
const outward = (n: number, i: number): P3 => [Math.cos(-PI / 2 + (i * 2 * PI) / n), 0, Math.sin(-PI / 2 + (i * 2 * PI) / n)]
export const cornersOf = (n: number, r: number, at: [number, number] = [0, 0]): [number, number][] => Array.from({ length: n }, (_, i) => around(n, i, 1, r, 0, at)).map(([u, , w]) => [u, w])

/** The walls of one; `r` is from its middle to the middle of a side. Drawn on the layer that is set. */
export function manySided(S: Solid, n: number, r: number, v0: number, v1: number, col: string, on?: (k: Kit, half: number, high: number, side: number) => void, at: [number, number] = [0, 0], r1 = r): void {
  const half = r * Math.tan(PI / n)
  S.add([at[0], (v0 + v1) / 2, at[1]], () => {
    const seen = Array.from({ length: n }, (_, i) => i).filter((i) => S.sees(outward(n, i), around(n, i, 0, r, v0, at))).sort((p, q) => S.far(around(n, q, 0, r, v0, at)) - S.far(around(n, p, 0, r, v0, at)))
    for (const i of seen) {
      const way = outward(n, i)
      const k = S.face(around(n, i, 0, r, v0, at), [-way[2], 0, way[0]], [0, 1, 0], way)
      if (r1 === r) k.shape([[-half, 0], [half, 0], [half, v1 - v0], [-half, v1 - v0]], col, 0.7)
      else S.sheetNow([around(n, i, -1, r, v0, at), around(n, i, 1, r, v0, at), around(n, i, 1, r1, v1, at), around(n, i, -1, r1, v1, at)], col, 0.7)
      on?.(k, half, v1 - v0, i)
      faceOf(k, half, v1 - v0, col)
    }
    if (S.world([0, v1, 0])[1] < S.c.cam.CH) S.sheetNow(Array.from({ length: n }, (_, i) => around(n, i, 1, r1, v1, at)), col, 0.6)
  })
}

export interface ManyRoof {
  n: number
  r: number
  y: number
  out: number
  rise: number
  /** How wide it still is at the top: 0 is a point. */
  to: number
  lift: number
  col: string
  ridge?: string
  wood?: string
  at?: [number, number]
  crest?: 'ball' | 'spire' | 'none'
}
/** Its roof, turned up at every corner, with the walls under it; the same layers as `roofed`. */
export function manyRoofed(S: Solid, layer: number, o: ManyRoof, walls: () => void): number {
  const { n, r, y } = o
  const at = o.at ?? [0, 0]
  const [R, y0] = [r + o.out, y - o.out * 0.2]
  const spot = (i: number, s: number, t: number): P3 => {
    const v = y0 + (y + o.rise - y0) * t ** 1.4 + o.lift * Math.abs(s) ** 3 * (1 - t) ** 2
    return around(n, i, s, lerp(R, o.to, t), v, at)
  }
  const near = (i: number): boolean => S.sees(outward(n, i), around(n, i, 0, r, y0, at))
  const all = (is: boolean): number[] => Array.from({ length: n }, (_, i) => i).filter((i) => near(i) === is).sort((p, q) => S.far(spot(q, 0, 0)) - S.far(spot(p, 0, 0)))
  const wood = S.c.wreck?.timber ?? o.wood ?? '#6a3a28'
  const ridge = o.ridge ?? shade(o.col, 0.78)
  const under = (i: number): void => {
    if (!S.sees([0, -1, 0], spot(i, 0, 0))) return
    const kit = S.face(spot(i, 0, 0), [1, 0, 0], [0, 1, 0])
    const ss = [-1, -0.8, -0.5, 0, 0.5, 0.8, 1]
    fill(S, [...ss.map((s) => spot(i, s, 0)), around(n, i, 1, r, y, at), around(n, i, -1, r, y, at)], kit.t(shade(wood, 0.5)))
    if (kit.k > 9) strokes(S, Array.from({ length: 7 }, (_, j) => [spot(i, (j / 6) * 2 - 1, 0.01), around(n, i, (j / 6) * 2 - 1, r, y, at)]), spot(i, 0, 0), kit.t(shade(wood, 0.86)), 0.09)
  }
  const mid: P3 = [at[0], y, at[1]]
  S.add(mid, () => all(false).forEach(under), layer)
  const was = S.layer
  S.layer = layer + 1
  walls()
  S.layer = was
  S.add(mid, () => {
    const { c } = S
    for (const i of all(true)) {
      under(i)
      const kit = S.face(spot(i, 0, 0.3), [1, 0, 0], [0, 1, 0])
      const tile = c.snow ? mix(o.col, '#f2f5fb', 0.82) : o.col
      const slope = (): void => {
        let lit = 0
        for (const [t0, t1] of [[0.66, 1], [0.33, 0.66], [0, 0.33]] as const) {
          const [a, b] = [spot(i, 0, t0), spot(i, 0, t1)]
          const [dn, dh] = [Math.hypot(a[0] - b[0], a[2] - b[2]), b[1] - a[1]]
          const l = Math.hypot(dn, dh) || 1
          const way = outward(n, i)
          const norm: P3 = [(way[0] * dh) / l, dn / l, (way[2] * dh) / l]
          if (!S.sees(norm, mid3(a, b))) continue
          lit = S.lit(norm)
          const ss = [-1, -0.85, -0.6, 0, 0.6, 0.85, 1]
          fill(S, [...ss.map((s) => spot(i, s, t0)), ...[...ss].reverse().map((s) => spot(i, s, t1))], kit.t(shade(tile, lit)))
        }
        if (lit && kit.k > 6) strokes(S, [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((s) => [0, 0.3, 0.6, 0.98].map((t) => spot(i, s, t))), spot(i, 0, 0), kit.t(shade(tile, lit * 0.74)), 0.07)
      }
      if (c.wreck) wreckSlope(c, c.wreck, [spot(i, -1, 0), spot(i, 1, 0), spot(i, 1, 1), spot(i, -1, 1)].map((p) => S.at(p)) as [Pt, Pt, Pt, Pt], o.col, Math.max(0.6, S.world(spot(i, 0, 0.4))[2]), slope)
      else slope()
    }
    if (c.wreck?.roof === 'bare') return
    for (const i of all(true)) {
      const run = [-1, -0.9, -0.75, -0.5, 0, 0.5, 0.75, 0.9, 1].map((s) => spot(i, s, 0))
      S.sheetNow([...run, ...[...run].reverse().map(([u, v, w]): P3 => [u, v - 0.13, w])], shade(o.col, 0.84), 0.6, { lit: 0.95, snow: false })
      for (const [j, s] of [[i, -1], [i, 1]] as const) {
        const [a, b] = [spot(j, s, 0), spot(j, s, 0.15)]
        const seen = above2(S, spot, i)
        S.rodNow([[a[0] + (a[0] - b[0]) * 0.6, a[1] + o.lift * 0.5, a[2] + (a[2] - b[2]) * 0.6], a, ...(seen ? [0.15, 0.4, 0.7, 1] : [0.1]).map((t) => spot(j, s, t))], ridge, 0.14)
      }
    }
    if (o.to > 0.02 || o.crest === 'none') return
    const top = y + o.rise
    if (o.crest === 'spire') finial(S, at[0], at[1], top - 0.1, Math.max(1.6, o.rise), '#c9973a')
    else S.turnedNow(at[0], at[1], [[0.12, top - 0.1], [0.3, top + 0.16], [0.32, top + 0.4], [0.12, top + 0.7], [0.02, top + 1]], '#d8a93e')
  }, 1000 - layer)
  return layer + 2
}
const above2 = (S: Solid, spot: (i: number, s: number, t: number) => P3, i: number): boolean => {
  const [a, b] = [S.at(spot(i, 0, 0)), S.at(spot(i, 0, 0.6))]
  return b[1] < a[1] - 1
}

// ---------------------------------------------------------------- stone that curves

/** The outline of a dome that swells over its foot and ends in a point: [radius, height]. */
export const onion = (r: number, y: number, swell = 0.1): [number, number][] =>
  [[0.92, 0], [1 + swell * 0.6, 0.16], [1 + swell, 0.38], [0.98 + swell, 0.62], [0.84 + swell * 0.6, 0.86], [0.6, 1.1], [0.34, 1.29], [0.14, 1.42], [0.03, 1.56]].map(([a, b]) => [a * r, y + b * r])
/** Half a ball. */
export const cupola = (r: number, y: number, tall = 1): [number, number][] => Array.from({ length: 8 }, (_, i): [number, number] => [Math.max(0.02, Math.cos((i / 7) * (PI / 2)) * r), y + Math.sin((i / 7) * (PI / 2)) * r * tall])

export function domed(S: Solid, u: number, w: number, r: number, y: number, col: string, o: { onion?: boolean; ribs?: number; gold?: boolean; tall?: number } = {}): void {
  const out = o.onion ? onion(r, y) : cupola(r, y, o.tall)
  S.turnedNow(u, w, out, S.c.snow ? mix(col, '#f2f5fb', 0.7) : col, { after: (k) => {
    if (k.k * r < 9) return
    const n = o.ribs ?? 5
    const all: Pt[][] = []
    for (let i = 1; i < n; i++) {
      const x = Math.cos((i / n) * PI)
      all.push(out.map(([q, v]): Pt => [q * x, v]))
    }
    lines(k, all, shade(col, 0.76), 0.035, 0.7)
  } })
  const top = out[out.length - 1][1]
  if (o.gold === false) return
  const g = Math.min(1, r * 0.55)
  S.turnedNow(u, w, [[0.1 * g, top - 0.12 * g], [0.3 * g, top + 0.05 * g], [0.08 * g, top + 0.28 * g], [0.2 * g, top + 0.45 * g], [0.06 * g, top + 0.65 * g], [0.02 * g, top + 1.15 * g]], '#d8a93e', { thin: 0.6 })
}

/** A carved spire on a square foot, bulging as it rises, with bands of stone and a ribbed stone on top. */
export function shikhara(S: Solid, u: number, w: number, half: number, y: number, high: number, col: string, o: { plain?: boolean } = {}): void {
  const { c } = S
  const N = Math.max(5, Math.round(high / 0.95))
  const at = (t: number): number => half * (1 - 0.72 * t ** 1.9)
  const sides = [0, 1, 2, 3].filter((i) => S.sees(WAYS[i], [u + WAYS[i][0] * half, y, w + WAYS[i][2] * half]))
  const spot = (i: number, s: number, t: number, out = 0): P3 => {
    const r = at(t)
    const n = WAYS[i]
    return [u + n[0] * (r + out) - n[2] * s * r, y + high * t, w + n[2] * (r + out) + n[0] * s * r]
  }
  for (const i of sides.sort((a, b) => S.far(spot(b, 0, 0)) - S.far(spot(a, 0, 0)))) {
    const kit = S.face(spot(i, 0, 0.4), [1, 0, 0], [0, 1, 0])
    const lit = S.lit([WAYS[i][0] * 0.96, 0.28, WAYS[i][2] * 0.96])
    const face = kit.t(shade(c.snow ? mix(col, '#eef2fa', 0.35) : col, lit))
    const T = Array.from({ length: N + 1 }, (_, j) => j / N)
    // The middle of each side stands out from it, and out again.
    for (const [s, out, tone] of [[1, 0, 1], [0.62, 0.16, 1.05], [0.26, 0.3, 1.1]] as const) {
      const pts = [...T.map((t) => spot(i, -s, t, out * (1 - t * 0.5))), ...[...T].reverse().map((t) => spot(i, s, t, out * (1 - t * 0.5)))]
      const z = Math.max(0.5, S.world(pts[0])[2])
      raw(c, `<path d="M${pts.map((p) => S.at(p).map(f).join(',')).join(' L')} Z" fill="${shade(face, tone)}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z) * 0.5)}" stroke-linejoin="round"/>`)
    }
    if (o.plain) continue
    const bands: P3[][] = []
    for (let j = 1; j < N * 2; j++) {
      const t = j / (N * 2)
      for (const [a, b, out] of [[-1, -0.64, 0], [-0.6, -0.28, 0.16], [-0.24, 0.24, 0.3], [0.28, 0.6, 0.16], [0.64, 1, 0]] as const) bands.push([spot(i, a, t, out), spot(i, b, t, out)])
    }
    strokes(S, bands, spot(i, 0, 0.4), shade(face, 0.7), 0.07)
  }
  const top = y + high
  const r = at(1)
  S.turnedNow(u, w, [[r * 0.8, top - 0.05], [r * 0.8, top + 0.15]], shade(col, 0.8))
  S.turnedNow(u, w, [[r * 1.0, top + 0.14], [r * 1.5, top + 0.14 + r * 0.35], [r * 1.0, top + 0.14 + r * 0.7]], shade(col, 1.06), { after: (k) => lines(k, [-0.8, -0.45, 0, 0.45, 0.8].map((x) => [[x * r, top + 0.18], [x * r * 1.45, top + 0.14 + r * 0.35], [x * r, top + 0.12 + r * 0.7]]), shade(col, 0.6), 0.05) })
  const g = Math.max(0.5, Math.min(1.3, half * 0.5))
  const y2 = top + 0.14 + r * 0.7
  S.turnedNow(u, w, [[0.12 * g, y2], [0.34 * g, y2 + 0.2 * g], [0.34 * g, y2 + 0.42 * g], [0.1 * g, y2 + 0.62 * g], [0.02 * g, y2 + 1.1 * g]], '#d8a93e', { thin: 0.6 })
}

// ---------------------------------------------------------------- what stands on the ground

/** A stone platform with steps up its front. */
export function terrace(S: Solid, hu: number, hw: number, v0: number, v1: number, col: string, o: { u?: number; w?: number; steps?: number; at?: number; rail?: string } = {}): void {
  const [u, w] = [o.u ?? 0, o.w ?? 0]
  S.box(u - hu, u + hu, v0, v1, w - hw, w + hw, col, {
    top: shade(col, 1.08),
    on: (k, half, high) => {
      if (k.k < 7) return
      const row = high > 0.9 ? 0.45 : high
      const all: Pt[][] = [[[-half, high - 0.12], [half, high - 0.12]]]
      for (let v = 0, n = 0; v < high - 0.13; v += row, n++) {
        if (v) all.push([[-half, v], [half, v]])
        for (let x = -half + (n % 2 ? 0.45 : 0.9); x < half; x += 0.9) all.push([[x, v], [x, Math.min(high - 0.12, v + row)]])
      }
      lines(k, all, shade(col, 0.68), 0.025)
    }
  })
  if (!o.steps) return
  const n = Math.max(2, Math.round((v1 - v0) / 0.2))
  const s = o.at ?? 0
  for (let i = 0; i < n; i++) S.box(u + s - o.steps / 2, u + s + o.steps / 2, v0, v0 + ((v1 - v0) * (n - i)) / n - 0.03, w - hw - (i + 1) * 0.3, w - hw - i * 0.3, shade(col, 1.04), { thin: 0.6 })
}

/** A railing round a floor, open in front where the steps are: the far sides on one layer, the near ones on another. */
export function railing(S: Solid, hu: number, hw: number, y: number, col: string, o: { u?: number; w?: number; gap?: number; far: number; near: number; high?: number; style?: 'stone' | 'wood' | 'jali'; front?: boolean }): void {
  const [u, w, high] = [o.u ?? 0, o.w ?? 0, o.high ?? 0.8]
  for (let i = 0; i < 4; i++) {
    if (o.front && i !== 0) continue
    const n = WAYS[i]
    const long = i % 2 ? hw : hu
    const p: P3 = [u + n[0] * hu, y, w + n[2] * hw]
    S.add(p, () => {
      const k = S.face(p, [-n[2], 0, n[0]], [0, 1, 0], n)
      const parts = i === 0 && o.gap ? [[-long, -o.gap / 2], [o.gap / 2, long]] : [[-long, long]]
      for (const [a, b] of parts) {
        if (b - a < 0.2) continue
        if (o.style === 'stone' || o.style === 'jali') k.rect(a, b, 0.08, high * 0.72, shade(col, 0.92), 0.5)
        const m = Math.max(1, Math.round((b - a) / (o.style === 'wood' ? 1.1 : 1.25)))
        if (k.k > 9) {
          const all: Pt[][] = []
          for (let j = 0; j < m; j++) {
            const [x0, x1] = [lerp(a, b, j / m) + 0.12, lerp(a, b, (j + 1) / m) - 0.12]
            if (o.style === 'wood') all.push([[x0, 0.12], [x1, high * 0.7]], [[x1, 0.12], [x0, high * 0.7]])
            else all.push([[x0, 0.18], [x1, 0.18], [x1, high * 0.6], [x0, high * 0.6], [x0, 0.18]])
          }
          lines(k, all, shade(col, 0.7), 0.045)
        }
        k.beam([a, high * 0.8], [b, high * 0.8], 0.09, col, 0.5)
        if (o.style === 'wood') k.beam([a, 0.1], [b, 0.1], 0.07, col, 0.4)
        for (let j = 0; j <= m; j++) {
          const x = lerp(a, b, j / m)
          k.rect(x - 0.07, x + 0.07, 0, high, col, 0.5)
          if (o.style === 'stone') k.oval(x, high + 0.07, 0.1, 0.1, col, 0.4)
        }
        k.snow(a, b, high * 0.84, 0.06)
      }
    }, S.sees(n, p) ? o.near : o.far)
  }
}

/** Round columns, each on its stone. */
export function columns(S: Solid, at: [u: number, w: number][], v0: number, v1: number, thick: number, col: string, foot = '#b8b0a0'): void {
  for (const [u, w] of at) {
    S.add([u, (v0 + v1) / 2, w], () => {
      S.beamNow([u, v0, w], [u, v1, w], thick, col, 0.6)
      const s = sunSide(S.c) * thick * 0.22
      const [p, q] = [S.here([u, v0, w]), v1 - v0]
      p.ln([[s, 0.05], [s, q - 0.05]], shade(col, 1.24), thick * 0.16)
      p.rect(-thick * 0.75, thick * 0.75, 0, 0.14, foot, 0.5)
    })
  }
}
/** Spots in a row, both ends included. */
export const rowOf = (half: number, n: number, w: number): [number, number][] => Array.from({ length: n }, (_, i) => [lerp(-half, half, n > 1 ? i / (n - 1) : 0.5), w])

// ---------------------------------------------------------------- doors, windows and what is painted on walls

/** Tell a damaged building where one of its openings is. */
export function opening(k: Kit, a: number, b: number, v0: number, v1: number, door = false): void {
  k.c.wreck?.openings.push({ q: [k.m(a, v0), k.m(b, v0), k.m(b, v1), k.m(a, v1)], door, z: k.z })
}
export function faceOf(k: Kit, half: number, high: number, stone: string): void {
  k.c.wreck?.faces.push({ at: (u, v) => k.m(u - half, v), long: 2 * half, high, z: k.z, stone })
}

export type Net = 'grid' | 'steps' | 'slats' | 'ice' | 'shoji' | 'jali'
/** The light behind a window: paper glows softly, an open one is dark by day. */
export function pane(k: Kit, on: boolean, paper = false): string {
  const night = k.c.time === 'night'
  if (on) return paper ? '#ffdf9a' : '#ffcf6a'
  return paper ? (night ? '#6a6a74' : k.c.time === 'dusk' ? '#a59c90' : '#efe8d4') : night ? '#1c2230' : k.c.time === 'dusk' ? '#2e3244' : '#3c3a3c'
}
/** A window or a screen filled with a lattice of wood or stone. */
export function screen(k: Kit, a: number, b: number, v0: number, v1: number, net: Net, frame: string, on: boolean, o: { paper?: boolean; ground?: string; door?: boolean; glow?: number } = {}): void {
  k.rect(a - 0.06, b + 0.06, v0 - 0.06, v1 + 0.06, frame, 0.6)
  k.rect(a, b, v0, v1, o.ground && !on ? o.ground : pane(k, on, o.paper), 0.4)
  const [w, h] = [b - a, v1 - v0]
  const all: Pt[][] = []
  const px = k.k
  if (px > 6) {
    if (net === 'grid' || net === 'shoji') {
      const [c, r] = net === 'shoji' ? [Math.max(2, Math.round(w / 0.42)), Math.max(2, Math.round(h / 0.36))] : [Math.max(2, Math.round(w / 0.2)), Math.max(2, Math.round(h / 0.2))]
      const [c1, r1] = [Math.min(c, Math.ceil((w * px) / 3.5)), Math.min(r, Math.ceil((h * px) / 3.5))]
      for (let i = 1; i < c1; i++) all.push([[a + (w * i) / c1, v0], [a + (w * i) / c1, v1]])
      for (let i = 1; i < r1; i++) all.push([[a, v0 + (h * i) / r1], [b, v0 + (h * i) / r1]])
    } else if (net === 'slats') {
      const n = Math.min(Math.round(w / 0.11), Math.ceil((w * px) / 3.2))
      for (let i = 1; i < n; i++) all.push([[a + (w * i) / n, v0], [a + (w * i) / n, v1]])
      for (const t of [0.12, 0.88]) all.push([[a, lerp(v0, v1, t)], [b, lerp(v0, v1, t)]])
    } else if (net === 'steps') {
      for (const t of [0.16, 0.32]) all.push([[a + w * t, v0 + h * t], [b - w * t, v0 + h * t], [b - w * t, v1 - h * t], [a + w * t, v1 - h * t], [a + w * t, v0 + h * t]])
      for (const x of [0.32, 0.5, 0.68]) all.push([[a + w * x, v0], [a + w * x, v0 + h * 0.16]], [[a + w * x, v1], [a + w * x, v1 - h * 0.16]])
      for (const y of [0.32, 0.5, 0.68]) all.push([[a, v0 + h * y], [a + w * 0.16, v0 + h * y]], [[b, v0 + h * y], [b - w * 0.16, v0 + h * y]])
      all.push([[a + w * 0.32, v0 + h * 0.5], [b - w * 0.32, v0 + h * 0.5]], [[a + w * 0.5, v0 + h * 0.32], [a + w * 0.5, v1 - h * 0.32]])
    } else if (net === 'ice') {
      const p = (x: number, y: number): Pt => [a + w * x, v0 + h * y]
      all.push([p(0, 0.3), p(0.35, 0.42), p(0.3, 1)], [p(0.35, 0.42), p(0.55, 0), p(0.6, 0)], [p(0.35, 0.42), p(0.72, 0.55), p(1, 0.35)], [p(0.72, 0.55), p(0.62, 1)], [p(0, 0.72), p(0.32, 0.68), p(0.67, 0.78), p(1, 0.8)], [p(0.18, 0), p(0.16, 0.36)], [p(0.8, 0), p(0.84, 0.46)])
    } else {
      const s = Math.max(0.2, 4 / px)
      const n = Math.ceil((w + h) / s)
      for (let i = 1; i < n; i++) {
        const d = i * s
        all.push([[a + Math.min(w, d), v0 + Math.max(0, d - w)], [a + Math.max(0, d - h), v0 + Math.min(h, d)]], [[b - Math.min(w, d), v0 + Math.max(0, d - w)], [b - Math.max(0, d - h), v0 + Math.min(h, d)]])
      }
    }
    lines(k, all, frame, net === 'slats' ? 0.055 : 0.04)
  }
  if (on) light(k.c, ...k.m((a + b) / 2, (v0 + v1) / 2), Math.max(1.6, (o.glow ?? 1) * Math.max(w, h)) * k.k, 0.5)
  opening(k, a, b, v0, v1, o.door)
}
/** The outline of an arch that comes to a point, its edge in scallops when it is a fine one. */
export function pointed(a: number, b: number, v0: number, v1: number, scallops = 0): Pt[] {
  const [m, r] = [(a + b) / 2, (b - a) / 2]
  const rise = Math.min((v1 - v0) * 0.6, r * 1.15)
  const n = scallops ? scallops * 4 : 8
  const out: Pt[] = [[a, v0]]
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const s = t < 0.5 ? -1 : 1
    const q = Math.abs(t - 0.5) * 2
    // Up from the side, in, and a sharp turn up at the middle.
    const [x, y] = [r * q ** 0.8, rise * (1 - q ** 2) ** 0.62 * (1 - 0.12 * (1 - q)) + (q < 0.12 ? rise * 0.12 * (1 - q / 0.12) : 0)]
    const bite = scallops ? 0.09 * r * Math.abs(Math.sin(t * scallops * PI)) : 0
    out.push([m + s * Math.max(0, x - bite * (q > 0.5 ? 1 : 0.4)), v1 - rise + y - bite * 0.7 + (scallops ? 0.03 : 0)])
  }
  out.push([b, v0])
  return out
}
/** An arched opening in a surround of its own. */
export function arched(k: Kit, a: number, b: number, v0: number, v1: number, o: { frame: string; on: boolean; scallops?: number; inside?: string; net?: string; door?: string }): void {
  k.rect(a - 0.14, b + 0.14, v0 - (v0 > 0.3 ? 0.08 : 0), v1 + 0.16, o.frame, 0.5)
  const shape = pointed(a, b, v0, v1, k.k > 9 ? (o.scallops ?? 0) : 0)
  k.shape(shape, o.door ?? (o.inside && !o.on ? o.inside : pane(k, o.on)), 0.5)
  const m = (a + b) / 2
  const top = v1 - Math.min((v1 - v0) * 0.6, (b - a) * 0.575)
  if (o.door) {
    const all: Pt[][] = [[[m, v0], [m, v1 - 0.12]]]
    for (const s of [-1, 1]) for (let v = v0 + 0.16; v < top - 0.3; v += 0.52) all.push([[m + s * 0.08, v], [m + s * ((b - a) / 2 - 0.08), v], [m + s * ((b - a) / 2 - 0.08), v + 0.38], [m + s * 0.08, v + 0.38], [m + s * 0.08, v]])
    lines(k, all, shade(o.door, 0.62), 0.03)
    if (k.k > 16) for (const s of [-1, 1]) for (let v = v0 + 0.35; v < top - 0.2; v += 0.52) k.oval(m + s * (b - a) * 0.26, v, 0.05, 0.05, '#d8a93e', 0.3)
  } else if (o.net && k.k > 7) {
    const s = Math.max(0.15, 3.6 / k.k)
    const all: Pt[][] = []
    for (let x = a + s; x < b; x += s) all.push([[x, v0], [x, top]])
    for (let v = v0 + s; v < top + 0.02; v += s) all.push([[a, v], [b, v]])
    lines(k, all, o.net, 0.035)
  }
  if (o.on) light(k.c, ...k.m(m, (v0 + v1) / 2), Math.max(1.5, v1 - v0) * k.k, 0.5)
  opening(k, a, b, v0, v1, !!o.door)
}

/** Lacquered folding doors: lattice above, plain panels below. */
export function leaves(k: Kit, a: number, b: number, v0: number, v1: number, n: number, col: string, on: boolean, o: { net?: Net; paper?: boolean; door?: boolean } = {}): void {
  const w = (b - a) / n
  k.rect(a - 0.07, b + 0.07, v0, v1 + 0.07, shade(col, 0.72), 0.6)
  for (let i = 0; i < n; i++) {
    const [p, q] = [a + i * w + 0.02, a + (i + 1) * w - 0.02]
    k.rect(p, q, v0, v1, col, 0.5)
    const cut = lerp(v0, v1, 0.36)
    const was = k.c.wreck
    k.c.wreck = undefined
    screen(k, p + 0.08, q - 0.08, cut, v1 - 0.1, o.net ?? 'steps', shade(col, 0.82), on, { paper: o.paper, glow: i % 2 ? 0.1 : 0.7 })
    k.c.wreck = was
    if (k.k > 10) lines(k, [[[p + 0.09, v0 + 0.1], [q - 0.09, v0 + 0.1], [q - 0.09, cut - 0.14], [p + 0.09, cut - 0.14], [p + 0.09, v0 + 0.1]]], shade(col, 0.66), 0.03)
  }
  opening(k, a, b, v0 + 0.02, v1, o.door ?? true)
}

/** The painted beam under Chinese eaves, with the brackets that carry them. */
export function brackets(k: Kit, half: number, y: number, o: { beam: string; paint: [string, string]; high?: number; every?: number }): void {
  const h = o.high ?? 0.62
  k.rect(-half, half, y - h, y - h * 0.42, o.beam, 0.5)
  if (k.k < 7) return
  const every = o.every ?? 1.05
  const n = Math.max(2, Math.round((half * 2) / every))
  for (let i = 0; i < n; i++) {
    const [a, b] = [-half + (2 * half * i) / n, -half + (2 * half * (i + 1)) / n]
    const w = b - a
    k.shape([[a + w * 0.08, y - h * 0.71], [a + w * 0.22, y - h * 0.5], [b - w * 0.22, y - h * 0.5], [b - w * 0.08, y - h * 0.71], [b - w * 0.22, y - h * 0.92], [a + w * 0.22, y - h * 0.92]], o.paint[i % 2], 0.3)
    if (k.k > 13) k.oval((a + b) / 2, y - h * 0.71, 0.09, h * 0.12, '#e0b850', 0.3)
  }
  for (let i = 0; i <= n; i++) {
    const x = clamp(-half + (2 * half * i) / n, -half + 0.16, half - 0.16)
    k.shape([[x - 0.07, y - h * 0.42], [x + 0.07, y - h * 0.42], [x + 0.1, y - h * 0.24], [x + 0.26, y - h * 0.2], [x + 0.3, y], [x - 0.3, y], [x - 0.26, y - h * 0.2], [x - 0.1, y - h * 0.24]], o.paint[(i + 1) % 2], 0.4)
  }
}

/** A round paper lantern hanging from here (its top), or a long one. */
export function lampion(k: Kit, u: number, v: number, r: number, col: string, on: boolean, o: { long?: boolean; sign?: string; glow?: number } = {}): void {
  const h = r * (o.long ? 2.1 : 1.6)
  k.ln([[u, v + r * 0.6], [u, v]], '#3a2a20', 0.03)
  k.oval(u, v - h / 2, r, h / 2, on ? mix(col, '#ffd98a', 0.45) : col, 0.6)
  if (k.k * r > 4) lines(k, (o.long ? [0.25, 0.4, 0.55, 0.7, 0.85] : [0.3, 0.5, 0.7]).map((t) => {
    const x = Math.sqrt(1 - (t * 2 - 1) ** 2) * r
    return [[u - x, v - h * t], [u, v - h * t - r * 0.08], [u + x, v - h * t]]
  }), shade(col, 0.7), 0.02)
  k.rect(u - r * 0.42, u + r * 0.42, v - r * 0.16, v + r * 0.08, '#3a2620', 0.4)
  k.rect(u - r * 0.42, u + r * 0.42, v - h - r * 0.06, v - h + r * 0.14, '#3a2620', 0.4)
  if (!o.long) k.ln([[u, v - h], [u, v - h - r * 0.8]], '#d8a93e', 0.045)
  if (on) light(k.c, ...k.m(u, v - h / 2), (o.glow ?? 5) * r * k.k, 0.7, '#ffb060')
}
export const evening = (S: { c: { time: string } }): boolean => S.c.time === 'night' || S.c.time === 'dusk'
