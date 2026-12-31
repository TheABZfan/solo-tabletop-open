import { CARD_H, CARD_W, K, P, clamp, eyeOf, f, flat, inkC, inkW, line, mix, poly, raw, rng, shade, tint, type Ctx, type Pt, type Wreck } from './cardDraw'
import { sidesOf, type Side } from './cardHome'
import { groundWindows } from './cardHouses'
import type { Kit } from './cardKit'
import type { Build } from './cardFurniture'
import type { Setting } from './cardTypes'
import { solid, type P3, type Solid } from './cardSolid'
import { CARD_WORKS, hashSeed, type CardArt, type CardHouses, type CardPart, type Works } from './places'

/**
 * Buildings that are going up or being mended (2026-12-30). `works` on a whole card or on one part (or the same words in its
 * style) says how far the work has come. Early on the house is not there yet: its footings, its timber frame or its rising
 * walls are drawn here on the ground it will take. Later it is the very house it will be, drawn by its own painter, with its
 * roof half laid, its windows empty and scaffolding round it (`wreck.work`). Whatever has no frame or walls of its own here
 * (churches, great halls of the east, mills, wells) is its own picture cut off at the height the masons have reached.
 */

type Part = CardPart['part']

// ---------------------------------------------------------------- the words

/** What can be built or mended; carts and tables can't. */
const BUILT = new Set<Part>(['building', 'tower', 'barn', 'watermill', 'windmill', 'gatehouse', 'guard-house', 'gateway', 'pavilion', 'coop', 'pigsty', 'dovecote', 'shrine', 'kiln', 'oven', 'well', 'fountain', 'statue', 'bridge', 'wall', 'stage', 'pergola'])
export const canBuild = (part: Part): boolean => BUILT.has(part)
/** Words in a part's style that tell of work on it; the first that fits. */
const SAID: [RegExp, Works][] = [
  [/\b(?:abandoned|forgotten|left)[\s-]+(?:half[\s-]?(?:built|finished)|unfinished|building[\s-]+site)|\b(?:half[\s-]?(?:built|finished)|unfinished)[\s,-]+(?:and[\s-]+)?(?:abandoned|overgrown|forgotten)\b/i, 'abandoned'],
  [/\b(?:only[\s-]+)?(?:its[\s-]+)?(?:foundations?|footings?)(?:[\s-]+(?:only|laid|dug))?\b/i, 'foundations'],
  [/\b(?:roofing|(?:being|half)[\s-]+roofed|roof[\s-]+going[\s-]+on|unroofed)\b/i, 'roofing'],
  [/\b(?:nearly|almost)[\s-]+(?:done|finished|built|complete)\b|\bnewly[\s-]+built\b/i, 'nearly-done'],
  [/\b(?:under|in|being|half)[\s-]+(?:repairs?|repaired|mended|restored|rebuilt|restoration|renovation|renovated)\b|\brepairs\b|\bscaffold(?:ed|ing)\b/i, 'repairs'],
  [/\b(?:half|part|partly)[\s-]?(?:built|finished)\b|\b(?:under|in)[\s-]+construction\b|\b(?:being|going)[\s-]+(?:built|up)\b|\bunfinished\b/i, 'half-built']
]
/** The part with its works read out of its style, so that the rest of the style means what it always did. */
export function readWorks(p: CardPart): CardPart {
  if (!BUILT.has(p.part)) return p.works ? { ...p, works: undefined } : p
  const said = p.style ? SAID.find(([re]) => re.test(p.style!)) : undefined
  if (!said) return p
  return { ...p, works: p.works ?? said[1], style: p.style!.replace(said[0], ' ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+/g, ' ') || undefined }
}

/** How far a house of a whole quarter under the builders has come: not all alike. Undefined: nobody is at work on this one. */
export function stageOf(works: Works | undefined, whole: boolean, seed: number): Works | undefined {
  if (!works || whole) return works
  const roll = rng(seed ^ hashSeed('works'))()
  if (works === 'repairs') return roll < 0.72 ? works : undefined
  if (works === 'abandoned' || roll < 0.6) return works
  const i = CARD_WORKS.indexOf(works) + (roll < 0.8 ? 1 : -1)
  return CARD_WORKS[clamp(i, 0, CARD_WORKS.indexOf('nearly-done'))]
}

// ---------------------------------------------------------------- one job

/** The ground a building takes: the middle of it, turned as the building is. Its door is on the side at -deep / 2. */
export interface Plot {
  X: number
  z: number
  turn: number
  wide: number
  deep: number
  high: number
}
export interface Job extends Plot {
  is: Works
  seed: number
  wall: string
  /** How such houses are built; stone for all that is of stone whatever the houses are. */
  kind: CardHouses
  /** It stands in a row: only its front is free, and there is no room for heaps. */
  row?: boolean
  /** How high the work stands while it is half built, where that is not a share of `high`. */
  cut?: number
  /** Posts and rails rather than walls: it has no edge of masonry. */
  open?: boolean
  /** It narrows by this much on each side for every metre up. */
  lean?: number
  /** How large its patches are, against those of a house seen from the street. */
  patch?: number
  /** Which way its ridge runs: along its front, or away from it. */
  along?: boolean
}

const FRESH = '#cb9f66'
const OLD = '#8a8072'
const EARTH = '#7a5c40'
const woodOf = (j: Pick<Job, 'is'>): string => (j.is === 'abandoned' ? OLD : FRESH)
const FRAMED = new Set<CardHouses>(['timber', 'townhouse', 'patterned', 'chinese', 'japanese'])
const at = (j: Plot, c: Ctx): Solid => solid(c, j.X, j.z, j.turn)

/** What the painters of the real house are told: how its roof is, and that builders are at it. */
export function wreckFor(j: Job, r: () => number): Wreck {
  const roof = j.is === 'roofing' || j.is === 'half-built' || j.is === 'abandoned' || j.is === 'foundations' ? 'bare' : 'holes'
  return { r, roof, timber: woodOf(j), openings: [], faces: [], vents: [], work: j.is }
}

/**
 * The whole job. `draw` paints the finished building (cut off, or with its roof open, where the stage asks for it);
 * `own`: it has no frame or walls that can be drawn here, so its own picture grows instead.
 */
export function atWork(c: Ctx, j: Job, draw: (c: Ctx) => void, own = false): void {
  const was = c.r
  const r = rng(j.seed ^ hashSeed(`site ${j.is}`))
  c.r = r
  const hw = j.wide / 2
  const hd = j.deep / 2
  if (j.is === 'foundations') {
    footings(c, j, r)
    c.r = was
    return
  }
  const early = j.is === 'half-built' || j.is === 'abandoned'
  // The frames that masons and carpenters stand on.
  const cut = Math.min(j.cut ?? j.high * 0.58, 9)
  const reach = early ? (own ? Math.max(2.4, cut) : clamp(j.high * 0.7, 2.4, 5.4)) : j.high
  const framed = !own && FRAMED.has(j.kind) && j.high < 11
  const poles = (seen: boolean): void => {
    if (j.high < 3.2 && !early) return
    const S = at(j, c)
    const short = j.is === 'nearly-done' || j.is === 'repairs'
    // Great buildings are no plain boxes: only at the front is there a wall right at the edge of their ground.
    const beside = j.seed % 3 === 1 && !j.row && !own
    const sides = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).filter(([a, b], i) => S.sees([a, 0, b], [a * hw, 1, b * hd]) === seen && (!j.row || i === 0) && !((early ? framed : j.is === 'roofing') && i % 2 === (j.seed % 5 ? 1 : 0)) && (!short || i === (beside ? 1 : 0) || i === (beside ? 3 : 0)))
    for (const [a, b] of sides) {
      const half = b ? hw : hd
      const [u0, u1] = short ? (r() < 0.5 ? [-half - 0.2, half * (0.1 + r() * 0.3)] : [-half * (0.1 + r() * 0.3), half + 0.2]) : [-half - 0.35, half + 0.35]
      const lost = j.is === 'abandoned' ? 0.4 : 0
      scaffolding(S, [a, b], b ? hd : hw, [u0, u1], reach + (early ? 0.3 : 0), { r, wood: j.is === 'abandoned' ? OLD : '#b48a56', lost, tight: j.row })
    }
    S.done()
  }
  if (early && j.high < 3.2) {
    cutOff(c, j, r, draw, j.cut ?? j.high * 0.62)
  } else if (early) {
    poles(false)
    if (own) cutOff(c, j, r, draw, cut)
    else if (framed) frame(c, j, r)
    else rising(c, j, r)
    poles(true)
  } else {
    poles(false)
    dressed(c, j, r, draw)
    poles(true)
    if (j.is === 'repairs' && !j.row) shores(c, j, r)
  }
  if (!j.row) heaps(c, j, r)
  if (j.is === 'abandoned') overgrown(c, j, r)
  c.r = was
}

// ---------------------------------------------------------------- footings

function footings(c: Ctx, j: Job, r: () => number): void {
  const S = at(j, c)
  const [hw, hd] = [j.wide / 2, j.deep / 2]
  const ground = (a: number, b: number, grow = 0, n = 5): Pt[] => {
    const out: P3[] = []
    const side = (p: P3, q: P3): void => {
      for (let i = 0; i < n; i++) out.push([p[0] + ((q[0] - p[0]) * i) / n + (r() - 0.5) * grow, 0.01, p[2] + ((q[2] - p[2]) * i) / n + (r() - 0.5) * grow])
    }
    side([-a, 0, -b], [a, 0, -b])
    side([a, 0, -b], [a, 0, b])
    side([a, 0, b], [-a, 0, b])
    side([-a, 0, b], [-a, 0, -b])
    return out.map((p) => S.at(p))
  }
  const z = j.z
  const earth = tint(c, c.snow ? mix(EARTH, '#e8ebf2', 0.35) : EARTH, z)
  flat(c, ground(hw + 0.9, hd + 0.9, 0.5), earth, ' opacity="0.75"')
  poly(c, ground(hw + 0.42, hd + 0.42, 0.14), shade(earth, 0.6), z, { sw: inkW(c, z) * 0.5 })
  flat(c, ground(hw - 0.62, hd - 0.62, 0.1), shade(earth, 0.95))
  // Not laid all round to the same height: the masons work from one corner.
  const stone = j.kind === 'brick' ? '#a8604a' : '#b0a590'
  const turn = Math.floor(r() * 4)
  const level = (i: number): number => [0.62, 0.45, 0.3, 0.45][(i + turn) % 4]
  const T = 0.5
  const run = (i: number, u0: number, u1: number, w: number, along: boolean, h: number): void => {
    const n = Math.max(1, Math.round((u1 - u0) / 1.2))
    for (let q = 0; q < n; q++) {
      const [a, b] = [u0 + ((u1 - u0) * q) / n, u0 + ((u1 - u0) * (q + 1)) / n]
      // The way in stays open.
      if (i === 0 && Math.abs((a + b) / 2) < 0.65) continue
      const high = Math.max(0.12, h + (q % 3 === 1 ? 0.15 : 0) - (q === n - 1 ? 0.15 : 0))
      const [x0, x1, y0, y1] = along ? [a, b, w - T / 2, w + T / 2] : [w - T / 2, w + T / 2, a, b]
      S.box(x0, x1, 0, high, y0, y1, shade(stone, 0.94 + r() * 0.12), { thin: 0.5, sits: true, on: (k, half, top) => courses(k, half, top, stone, 0.16), onTop: (k) => k.dark([[-0.1, -0.05], [0.12, -0.03], [0.1, 0.06], [-0.08, 0.05]], 0.1) })
    }
  }
  run(0, -hw, hw, -hd, true, level(0))
  run(1, -hd, hd, hw, false, level(1))
  run(2, -hw, hw, hd, true, level(2))
  run(3, -hd, hd, -hw, false, level(3))
  if (hw > 2.5) run(4, -hd, hd, hw * (r() < 0.5 ? 0.28 : -0.28), false, 0.3)
  if (j.row) return S.done()
  // Pegs and lines that show where the walls will be.
  const string = '#efe6d0'
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const [u, w] = [a * (hw + 0.8), b * (hd + 0.8)]
    S.beam([u, 0, w - b * 0.35], [u, 0.85, w - b * 0.35], 0.07, FRESH)
    S.beam([u - a * 0.35, 0, w], [u - a * 0.35, 0.85, w], 0.07, FRESH)
    S.beam([u, 0.74, w - b * 0.75], [u, 0.74, w + b * 0.1], 0.06, shade(FRESH, 1.1))
    S.beam([u - a * 0.75, 0.74, w], [u + a * 0.1, 0.74, w], 0.06, shade(FRESH, 1.1))
  }
  for (const b of [-1, 1]) S.line([[-hw - 0.8, 0.8, b * hd], [hw + 0.8, 0.8, b * hd]], string, 0.02)
  for (const a of [-1, 1]) S.line([[a * hw, 0.8, -hd - 0.8], [a * hw, 0.8, hd + 0.8]], string, 0.02)
  S.done()
  heaps(c, j, r)
}

/** Joints of stones or bricks on a face. */
function courses(k: Kit, half: number, high: number, col: string, row: number): void {
  if (k.k < 7) return
  const long = row * 2.4
  for (let v = row, i = 0; v < high + row * 0.6; v += row, i++) {
    if (v < high - 0.03) k.ln([[-half, v], [half, v]], shade(col, 0.66), 0.014)
    if (k.k > 13) for (let u = -half + (i % 2 ? long * 0.5 : long); u < half - 0.05; u += long) k.ln([[u, v - row], [u, Math.min(high, v)]], shade(col, 0.66), 0.012)
  }
}

// ---------------------------------------------------------------- a timber frame

/** Posts, rails and braces on a stone foot; its rafters go up last, one pair after the other. */
function frame(c: Ctx, j: Job, r: () => number): void {
  const S = at(j, c)
  const [hw, hd, h] = [j.wide / 2, j.deep / 2, j.high]
  const old = j.is === 'abandoned'
  const wood = j.kind === 'chinese' && !old ? '#b4583e' : woodOf(j)
  const tone = (n = 0.14): string => shade(wood, 1 - n / 2 + r() * n)
  const FOOT = 0.45
  const T = 0.2
  const stone = '#a89d8a'
  const floors = h > 8 ? [3, 6] : h > 5 ? [3] : []
  // Boards laid over the earth.
  S.layer = -1
  S.sheet([[-hw, 0.02, -hd], [hw, 0.02, -hd], [hw, 0.02, hd], [-hw, 0.02, hd]], old ? '#6c6a4a' : '#8f7252', 0.4, { snow: true })
  S.layer = 0
  const door = 0.8
  const foot = (u0: number, u1: number, w0: number, w1: number): void => S.box(u0, u1, 0, FOOT, w0, w1, stone, { thin: 0.5, sits: true, on: (k, half, high) => courses(k, half, high, stone, 0.22) })
  foot(-hw, -door, -hd, -hd + 0.35)
  foot(door, hw, -hd, -hd + 0.35)
  foot(-hw, hw, hd - 0.35, hd)
  foot(-hw, -hw + 0.35, -hd, hd)
  foot(hw - 0.35, hw, -hd, hd)
  const gone = (p: number): boolean => old && r() < p
  const lines: { a: P3; b: P3; long: number; front: boolean }[] = [
    { a: [-hw + T / 2, 0, -hd + T / 2], b: [hw - T / 2, 0, -hd + T / 2], long: 2 * hw, front: true },
    { a: [hw - T / 2, 0, -hd + T / 2], b: [hw - T / 2, 0, hd - T / 2], long: 2 * hd, front: false },
    { a: [hw - T / 2, 0, hd - T / 2], b: [-hw + T / 2, 0, hd - T / 2], long: 2 * hw, front: false },
    { a: [-hw + T / 2, 0, hd - T / 2], b: [-hw + T / 2, 0, -hd + T / 2], long: 2 * hd, front: false }
  ]
  const levels = [FOOT, ...floors, h]
  // How many of the walls between the posts are filled in already, from the ground up.
  const filled = old ? 0.12 : 0.1 + r() * 0.3
  for (const { a, b, long, front } of lines) {
    const n = Math.max(2, Math.round(long / 1.5))
    const spot = (t: number, v: number): P3 => [a[0] + (b[0] - a[0]) * t, v, a[2] + (b[2] - a[2]) * t]
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n]
      const way = front && Math.abs(((t0 + t1) / 2 - 0.5) * long) < door
      S.beam(spot(t0, 0), spot(t0, 0), 0.01, wood)
      if (i ? !gone(0.12) : true) S.beam(spot(t0, FOOT), spot(t0, h), i ? 0.17 : 0.24, tone())
      for (let q = 0; q + 1 < levels.length; q++) {
        const [v0, v1] = [levels[q], levels[q + 1]]
        if (r() < filled * (q ? 0.35 : 1) && !way) S.sheet([spot(t0, v0 + 0.1), spot(t1, v0 + 0.1), spot(t1, v1 - 0.1), spot(t0, v1 - 0.1)], r() < 0.4 ? '#a98c62' : mix(j.wall, '#b8a68a', 0.35), 0.5, { on: undefined })
        // Rails at the height of a sill, and braces at the corners.
        if (!way && !gone(0.3)) S.beam(spot(t0, v0 + 1.05), spot(t1, v0 + 1.05), 0.11, tone())
        if ((i === 0 || i === n - 1) && !gone(0.25)) S.beam(spot(i ? t1 : t0, v0 + (v1 - v0) * 0.72), spot(i ? t0 : t1, v0 + 0.1), 0.11, tone())
      }
    }
    for (const v of levels) if (!(v === FOOT && front)) S.beam(spot(0, v), spot(1, v), 0.2, tone())
  }
  // Joists across for the floors above.
  for (const v of floors) for (let u = -hw + 0.8; u < hw - 0.3; u += 0.9) if (!gone(0.3)) S.beam([u, v - 0.12, -hd + 0.1], [u, v - 0.12, hd - 0.1], 0.13, tone())
  // The roof: as many pairs of rafters as they have got to.
  S.layer = 1
  const along = j.along !== false
  const [run, reach] = along ? [hw, hd] : [hd, hw]
  const up = Math.min(3.2, reach * 0.95)
  const n = Math.max(4, Math.round((2 * run) / 1.1))
  const most = old ? Math.round(n * 0.4) : Math.round(n * [0, 0.45, 0.75, 1][Math.floor(r() * 4)])
  const rib = (l: number, a: number, v: number): P3 => (along ? [l, v, a] : [a, v, l])
  for (let i = 0; i <= n; i++) {
    if (i > most || (!most && i > 0)) break
    if (gone(0.3)) continue
    const l = -run + (2 * run * i) / n
    for (const s of [-1, 1]) S.beam(rib(l, s * (reach + 0.25), h - 0.15), rib(l, 0, h + up), 0.13, tone())
    S.beam(rib(l, -reach * 0.5, h + up * 0.5), rib(l, reach * 0.5, h + up * 0.5), 0.1, tone())
  }
  if (most > 1 && !old) S.beam(rib(-run - 0.2, 0, h + up), rib(-run + (2 * run * most) / n + 0.2, 0, h + up), 0.15, tone())
  S.done()
}

// ---------------------------------------------------------------- walls of stone or brick

interface Gap {
  a: number
  b: number
  y0: number
  y1: number
  door: boolean
}
/** Where the doors and windows of one wall will be. */
function gapsOf(j: Job, L: number, front: boolean): Gap[] {
  const out: Gap[] = front ? [{ a: L / 2 - 0.6, b: L / 2 + 0.6, y0: 0, y1: 2.2, door: true }] : []
  if (j.high > 11 || L < 4.4) {
    for (let y = 3; y < j.high - 1.5; y += 3.4) out.push({ a: L / 2 - 0.3, b: L / 2 + 0.3, y0: y, y1: y + 1.3, door: false })
    return out
  }
  const us = j.kind === 'timber' ? (front ? [L * 0.18, L * 0.82] : L > 5.5 ? [L * 0.28, L * 0.72] : [L / 2]) : groundWindows(j.kind, 0, L, front)
  for (const y of [1, 3.9, 6.8]) for (const u of [...us, ...(front && y > 3 ? [L / 2] : [])]) if (y + 1.3 < j.high) out.push({ a: u - 0.45, b: u + 0.45, y0: y, y1: y + 1.25, door: false })
  return out
}

/** Walls as far as the masons have come: the corners first, stepping down between them, with the sky in the windows. */
function rising(c: Ctx, j: Job, r: () => number): void {
  const all = sidesOf(c, j)
  const old = j.is === 'abandoned'
  // The bare earth inside, for whoever looks in at the door.
  const inner = at(j, c)
  flat(c, ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => inner.at([(a * j.wide) / 2, 0.01, (b * j.deep) / 2])), tint(c, old ? '#6c6a4a' : shade(EARTH, 0.8), j.z))
  const brick = j.kind === 'brick'
  const stone = brick ? mix(j.wall, '#a8583e', 0.4) : j.kind === 'stone' ? j.wall : mix(j.wall, '#a89e8c', 0.7)
  const row = brick ? 0.2 : 0.34
  const most = Math.min(j.high - 0.6, 7.5)
  const level = (lo: number, hi: number): number => Math.round((most * (lo + r() * (hi - lo))) / row) * row
  const corners = all.map(() => level(0.72, 1))
  const mids = all.map(() => Math.max(1.4, level(0.32, 0.72)))
  const wall = (s: Side, i: number): void => {
    const { c: q, long: L } = s
    const z0 = q.on.z0
    const k = K(c, z0)
    const lit = s.seen ? s.lit : 0.62
    const col = shade(tint(c, stone, z0), lit)
    // From inside we see it the other way about.
    const spot = (u: number, v: number, back = 0): Pt => P(q, u, v, z0 + (s.seen ? back : 0.45 - back))
    const gaps = gapsOf(j, L, s.front)
    const [left, right] = [corners[i], corners[(i + 1) % 4]]
    const top = (u: number): number => {
      const step = (from: number, d: number): number => from - Math.floor(d / 0.42) * row * (brick ? 2 : 1)
      const rough = old ? Math.round((Math.sin(u * 5.1 + i * 2 + j.seed % 7) * 0.4) / row) * row : 0
      const v = Math.max(mids[i] + (u > L * 0.55 ? row * 2 : 0) + rough, step(left, u), step(right, L - u))
      const g = gaps.find((x) => u > x.a && u < x.b)
      if (!g || v >= g.y1 + 0.3 || v <= g.y0) return v
      return g.y0
    }
    const cuts = [...new Set([0, L, ...Array.from({ length: Math.floor(L / 0.42) }, (_, n) => (n + 1) * 0.42), ...gaps.flatMap((g) => [g.a, g.b])].map((u) => clamp(u, 0, L).toFixed(3)))].map(Number).sort((a, b) => a - b)
    const spans = cuts.slice(1).map((b, n) => ({ a: cuts[n], b, v: top((cuts[n] + b) / 2) })).filter((x) => x.b - x.a > 0.004)
    const rim: Pt[] = spans.flatMap((x): Pt[] => [spot(x.a, x.v), spot(x.b, x.v)])
    const d = (pts: Pt[]): string => `M${pts.map((p) => p.map(f).join(',')).join(' L')} Z`
    const holes = gaps.filter((g) => top((g.a + g.b) / 2) >= g.y1)
    const hole = (g: Gap): Pt[] => [spot(g.a, g.y0), spot(g.b, g.y0), spot(g.b, g.y1), spot(g.a, g.y1)]
    // Its thickness shows over the far edge where we look down on it.
    for (const x of spans) if (x.v < c.cam.CH) flat(c, [spot(x.a, x.v), spot(x.b, x.v), spot(x.b, x.v, 0.45), spot(x.a, x.v, 0.45)], c.snow ? '#eef1f7' : shade(col, 1.14), ` stroke="${shade(col, 0.6)}" stroke-width="0.6"`)
    raw(c, `<path d="${d([spot(0, 0), ...rim, spot(L, 0)])} ${holes.map((g) => d(hole(g))).join(' ')}" fill-rule="evenodd" fill="${col}" stroke="${inkC(c, z0)}" stroke-width="${f(inkW(c, z0) * 0.8)}" stroke-linejoin="round"/>`)
    // Stones, some darker and some paler.
    const dark: string[] = []
    const pale: string[] = []
    const w = brick ? 0.42 : 0.62
    for (let v = 0, n = 0; v < most; v += row, n++)
      for (let u = n % 2 ? -w / 2 : 0; u < L; u += w) {
        const [a, b] = [Math.max(0, u) + 0.02, Math.min(L, u + w) - 0.02]
        const roll = r()
        if (b - a < 0.08 || roll < 0.35 || k * row < 2.2) continue
        if (gaps.some((g) => b > g.a && a < g.b && v + row > g.y0 && v < g.y1) || v + row > Math.min(top(a + 0.01), top(b - 0.01), top((a + b) / 2)) + 0.02) continue
        ;(roll < 0.7 ? dark : pale).push(d([spot(a, v + 0.02), spot(b, v + 0.02), spot(b, v + row - 0.02), spot(a, v + row - 0.02)]))
      }
    if (dark.length) raw(c, `<path d="${dark.join(' ')}" fill="#1c140c" opacity="0.13"/>`)
    if (pale.length) raw(c, `<path d="${pale.join(' ')}" fill="#fff4e0" opacity="0.16"/>`)
    // Fresh mortar on the last course.
    if (!old) for (const x of spans) line(c, [spot(x.a, x.v), spot(x.b, x.v)], z0, { sw: Math.max(0.8, 0.05 * k), ink: shade(tint(c, '#d8d0be', z0), lit) })
    const wood = shade(tint(c, old ? OLD : FRESH, z0), lit)
    const bar = (p: Pt, q2: Pt, t: number): void => {
      const l = Math.hypot(q2[0] - p[0], q2[1] - p[1]) || 1
      const [nx, ny] = [((p[1] - q2[1]) / l) * (t * k) / 2, ((q2[0] - p[0]) / l) * (t * k) / 2]
      poly(c, [[p[0] + nx, p[1] + ny], [q2[0] + nx, q2[1] + ny], [q2[0] - nx, q2[1] - ny], [p[0] - nx, p[1] - ny]], wood, z0, { sw: inkW(c, z0) * 0.4, wobble: 0.3 })
    }
    const mid = eyeOf(q)[0]
    for (const g of holes) {
      // The side of the opening we look at, and the wooden frame the masons built round.
      const u = mid < (g.a + g.b) / 2 ? g.b : g.a
      flat(c, [spot(u, g.y0), spot(u, g.y1), spot(u, g.y1, 0.4), spot(u, g.y0, 0.4)], shade(col, 0.62))
      bar(spot(g.a - 0.12, g.y1 + 0.08), spot(g.b + 0.12, g.y1 + 0.08), 0.17)
      if (old && r() < 0.5) continue
      bar(spot(g.a + 0.05, g.y0), spot(g.a + 0.05, g.y1), 0.09)
      bar(spot(g.b - 0.05, g.y0), spot(g.b - 0.05, g.y1), 0.09)
      if (!g.door) bar(spot(g.a, g.y0 + 0.05), spot(g.b, g.y0 + 0.05), 0.09)
      if (r() < 0.6 && !g.door) bar(spot(g.a + 0.08, g.y0 + 0.1), spot(g.b - 0.08, g.y1 - 0.06), 0.07)
    }
  }
  const order = all.map((s, i) => ({ s, i })).sort((a, b) => Number(a.s.seen) - Number(b.s.seen) || b.s.far - a.s.far)
  for (const { s, i } of order.filter((x) => !x.s.seen)) wall(s, i)
  // Inside: a floor of earth is hidden; props and a ladder stand up over the near walls.
  const S = at(j, c)
  const [hw, hd] = [j.wide / 2, j.deep / 2]
  const wood = woodOf(j)
  const tall = Math.max(...mids) + 1.3
  if (!old) {
    const u = (r() - 0.5) * hw
    for (const e of [-0.22, 0.22]) S.beam([u + e, 0, -hd * 0.1], [u + e, tall, hd * 0.45], 0.08, wood)
    for (let v = 0.4; v < tall - 0.1; v += 0.36) S.beam([u - 0.22, v, -hd * 0.1 + (hd * 0.55 * v) / tall], [u + 0.22, v, -hd * 0.1 + (hd * 0.55 * v) / tall], 0.05, wood)
  }
  if (Math.min(...mids) > 2.6) for (let u = -hw + 0.9; u < hw - 0.5; u += 1.1) S.beam([u, Math.min(...mids) - 0.1, -hd + 0.2], [u, Math.min(...mids) - 0.1, hd - 0.2], 0.16, wood)
  S.done()
  for (const { s, i } of order.filter((x) => x.s.seen)) wall(s, i)
}

// ---------------------------------------------------------------- the finished picture, cut off

/** The building's own picture up to where the masons are: a stepped edge right round it, corners first. */
function cutOff(c: Ctx, j: Job, r: () => number, draw: (c: Ctx) => void, high: number): void {
  const less = 2 * (j.lean ?? 0) * high
  const sides = sidesOf(c, { ...j, wide: j.wide - less, deep: j.deep - less }).filter((s) => s.seen).sort((a, b) => a.far - b.far)
  const row = clamp(high * 0.08, 0.16, 0.4)
  // Along the picture from left to right: how high the work stands over each spot of the near walls.
  const edge: Pt[] = []
  const order = sides.map((s) => ({ s, x: P(s.c, s.long / 2, 0, s.c.on.z0)[0] })).sort((a, b) => a.x - b.x)
  for (const { s } of order) {
    const L = s.long
    const n = Math.max(4, Math.round(L / 0.55))
    const flip = P(s.c, 0, 0, s.c.on.z0)[0] > P(s.c, L, 0, s.c.on.z0)[0]
    for (let i = 0; i < n; i++) {
      const [a, b] = flip ? [L - (L * i) / n, L - (L * (i + 1)) / n] : [(L * i) / n, (L * (i + 1)) / n]
      const d = Math.min((a + b) / 2, L - (a + b) / 2)
      const v = high * 0.8 + Math.max(0, high * 0.2 - Math.floor(d / 0.55) * row) + (Math.floor(((a + b) / 2) * 0.6 + j.seed % 5) % 2 ? row : 0)
      edge.push(P(s.c, a, v, s.c.on.z0), P(s.c, b, v, s.c.on.z0))
    }
  }
  const from = c.out.length
  const lamps = c.lights.length
  const was = c.r
  draw({ ...c, wreck: wreckFor(j, r) })
  c.r = was
  c.lights.length = lamps
  const body = c.out.splice(from).join('')
  if (!edge.length) return raw(c, body)
  const id = `cut${c.id}${hashSeed(`${f(edge[0][0])},${f(edge[0][1])},${j.seed}`).toString(36)}`
  const [l, q] = [edge[0], edge[edge.length - 1]]
  raw(c, `<clipPath id="${id}"><path d="M-300,${f(l[1])} L${edge.map((p) => p.map(f).join(',')).join(' L')} L${CARD_W + 300},${f(q[1])} L${CARD_W + 300},${CARD_H + 400} L-300,${CARD_H + 400} Z"/></clipPath><g clip-path="url(#${id})">${body}`)
  // The raw edge, drawn within the cut so that it only shows on the walls.
  raw(c, `</g>`)
  if (!j.open) line(c, edge, j.z, { sw: inkW(c, j.z) * 0.8, ink: inkC(c, j.z) })
}

// ---------------------------------------------------------------- the house itself, not quite ready

/** Its own painter draws it; here its windows are emptied, its plaster is left off in places or patched. */
function dressed(c: Ctx, j: Job, r: () => number, draw: (c: Ctx) => void): void {
  const w = wreckFor(j, r)
  const lamps = c.lights.length
  const was = c.r
  c.r = rng(j.seed)
  draw({ ...c, wreck: w })
  c.r = was
  if (j.is !== 'repairs') c.lights.length = lamps
  for (const face of w.faces.slice(0, 4)) plaster(c, j, r, face, w.openings.map((o) => o.q))
  for (const o of w.openings) empty(c, j, r, o)
}

/** Patches on a wall: new plaster or stone where it was mended, bare laths where the plasterers have not been yet. */
function plaster(c: Ctx, j: Job, r: () => number, face: Wreck['faces'][number], busy: Pt[][]): void {
  const z = face.z
  const k = K(c, z)
  const mend = j.is === 'repairs'
  const own = tint(c, face.stone, z)
  // Walls of stone and brick are mended block by block; plastered ones have their laths bare, or a pale new coat.
  const masonry = !FRAMED.has(j.kind)
  const n = Math.min(4, Math.round((face.long * face.high) / (mend ? 11 : masonry ? 30 : 18)))
  for (let i = 0; i < n; i++)
    for (let tries = 0; tries < 8; tries++) {
      const [w, h] = [0.4 + r() * 0.6, 0.35 + r() * 0.45].map((x) => x * (j.patch ?? 1))
      const [u, v] = [w + 0.1 + r() * Math.max(0, face.long - 2 * w - 0.2), 0.9 + h + r() * Math.max(0, face.high - 2 * h - 1.4)]
      const at = (a: number, b: number): Pt => face.at(clamp(a, 0.05, face.long - 0.05), clamp(b, 0.05, face.high - 0.1))
      const box = [at(u - w, v - h), at(u + w, v - h), at(u + w, v + h), at(u - w, v + h)]
      const xs = box.map((p) => p[0])
      const ys = box.map((p) => p[1])
      const [x0, x1, y0, y1] = [Math.min(...xs) - 3, Math.max(...xs) + 3, Math.min(...ys) - 3, Math.max(...ys) + 3]
      if (x1 - x0 > 170 || busy.some((q) => Math.min(...q.map((p) => p[0])) < x1 && Math.max(...q.map((p) => p[0])) > x0 && Math.min(...q.map((p) => p[1])) < y1 && Math.max(...q.map((p) => p[1])) > y0)) continue
      // Not across the ledge between two floors.
      if (!masonry && !j.patch && v - h < 3.2 && v + h > 2.5) continue
      busy.push(box)
      // A house of patterned brick stands on a floor of stone.
      if (masonry || (j.kind === 'patterned' && v < 3)) {
        const row = j.kind === 'brick' ? 0.13 : 0.24
        const long = row * 2.3
        const rows = Math.max(2, Math.round((2 * h) / row))
        for (let q = 0; q < rows; q++) {
          const [a, b] = [u - w * (0.55 + r() * 0.45), u + w * (0.55 + r() * 0.45)]
          const m = Math.max(1, Math.round((b - a) / long))
          const y = v - h + q * row
          for (let t = 0; t < m; t++) poly(c, [at(a + ((b - a) * t) / m, y), at(a + ((b - a) * (t + 1)) / m, y), at(a + ((b - a) * (t + 1)) / m, y + row), at(a + ((b - a) * t) / m, y + row)], mix(own, i % 2 ? '#e9dcc0' : '#b9aa92', 0.35 + r() * 0.25), z, { sw: inkW(c, z) * 0.3, wobble: 0.2 })
        }
        break
      }
      const m = 11
      const rim = Array.from({ length: m }, (_, q): Pt => {
        const a = (q / m) * 6.283
        const out = q % 2 ? 0.72 + r() * 0.2 : 0.92 + r() * 0.16
        return at(u + clamp(Math.cos(a) * 1.3, -1, 1) * w * out, v + clamp(Math.sin(a) * 1.3, -1, 1) * h * out)
      })
      const bare = i % 2 === 0
      poly(c, rim, bare ? tint(c, '#7a5c40', z) : mix(own, '#f6eedc', 0.45), z, { sw: inkW(c, z) * (bare ? 0.5 : 0.3) })
      if (bare) {
        const rows = Math.max(2, Math.round((2 * h) / 0.15))
        for (let q = 1; q < rows; q++) line(c, [at(u - w * 0.78, v - h * 0.86 + (2 * h * 0.86 * q) / rows), at(u + w * 0.78, v - h * 0.86 + (2 * h * 0.86 * q) / rows)], z, { sw: Math.max(0.8, 0.07 * k), ink: tint(c, '#c8a878', z) })
      } else for (let q = 0; q < 2; q++) line(c, [at(u - w * 0.5, v - h * 0.3 + q * h * 0.5), at(u + w * 0.3, v - h * 0.15 + q * h * 0.5)], z, { sw: 0.7, ink: shade(own, 0.85) })
      break
    }
}

/** A window or a doorway with nothing in it yet but its new frame; in a house under repair only now and then. */
function empty(c: Ctx, j: Job, r: () => number, { q, door, z }: Wreck['openings'][number]): void {
  const roll = r()
  if (door && j.is === 'repairs') return
  if (roll > { roofing: 0.95, 'nearly-done': 0.45, repairs: 0.28 }[j.is as 'roofing']) return
  const [bl, br, tr, tl] = q
  const spot = (u: number, v: number): Pt => [(bl[0] + (br[0] - bl[0]) * u) * (1 - v) + (tl[0] + (tr[0] - tl[0]) * u) * v, (bl[1] + (br[1] - bl[1]) * u) * (1 - v) + (tl[1] + (tr[1] - tl[1]) * u) * v]
  const wide = Math.hypot(br[0] - bl[0], br[1] - bl[1])
  if (wide < 1.6) return
  const wood = tint(c, FRESH, z)
  const quad = (u0: number, u1: number, v0: number, v1: number, col: string, sw = 0.4): void => poly(c, [spot(u0, v0), spot(u1, v0), spot(u1, v1), spot(u0, v1)], col, z, { sw: inkW(c, z) * sw, wobble: 0.3 })
  quad(-0.12, 1.12, door ? 0 : -0.06, 1.07, wood)
  if (j.is === 'repairs') {
    // Boarded with new planks until the glass comes.
    for (let i = 0; i < 5; i++) quad(-0.06, 1.06, i / 5, (i + 0.94) / 5, shade(wood, 0.9 + r() * 0.25), 0.35)
    return
  }
  quad(0, 1, 0, 1, tint(c, c.time === 'night' ? '#0e0d14' : '#2c241e', z))
  if (roll < 0.2 && !door) {
    // Canvas nailed over it against the wind.
    poly(c, [spot(-0.05, 0.12 + r() * 0.2), spot(0.55, 0.05), spot(1.05, 0.2 + r() * 0.15), spot(1.05, 1.03), spot(-0.05, 1.03)], tint(c, '#d6c8a6', z), z, { sw: inkW(c, z) * 0.4 })
    return
  }
  if (door) {
    quad(0.05, 0.95, 0.3, 0.4, shade(wood, 1.1), 0.35)
    return
  }
  // A cross of laths keeps the frame square.
  for (const [a, b] of [[spot(0.02, 0.02), spot(0.98, 0.98)], [spot(0.98, 0.02), spot(0.02, 0.98)]]) line(c, [a, b], z, { sw: Math.max(0.8, wide * 0.09), ink: shade(wood, 0.92) })
}

/**
 * One slope of a roof the tilers are on, by its corners (eave left, eave right, ridge right, ridge left). Rafters and
 * battens, laid from the eaves up; an old roof has new tiles in it and one place still open.
 */
export function workSlope(c: Ctx, w: Wreck, q: [Pt, Pt, Pt, Pt], col: string, z: number, whole: () => void): void {
  const { r } = w
  const on = (u: number, v: number): Pt => [(q[0][0] + (q[1][0] - q[0][0]) * u) * (1 - v) + (q[3][0] + (q[2][0] - q[3][0]) * u) * v, (q[0][1] + (q[1][1] - q[0][1]) * u) * (1 - v) + (q[3][1] + (q[2][1] - q[3][1]) * u) * v]
  const k = K(c, z)
  const sw = inkW(c, z)
  const wide = Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]))
  const wood = tint(c, w.timber, z)
  const pole = (a: Pt, b: Pt, t: number): void => {
    line(c, [a, b], z, { sw: t + sw * 0.8, ink: inkC(c, z) })
    line(c, [a, b], z, { sw: t, ink: wood })
  }
  const n = clamp(Math.round(wide / Math.max(6, 0.85 * k)), 3, 14)
  const thick = Math.max(1.2, 0.12 * k)
  const ribs = (u0: number, u1: number, v0: number, v1: number, much = 1): void => {
    const m = Math.max(1, Math.round(n * (u1 - u0)))
    for (let i = 0; i <= m; i++) if (r() < much) pole(on(u0 + ((u1 - u0) * i) / m, v0), on(u0 + ((u1 - u0) * i) / m, v1), thick)
    const rows = Math.max(2, Math.round(6 * (v1 - v0)))
    for (let i = 1; i < rows; i++) if (r() < much) line(c, [on(u0, v0 + ((v1 - v0) * i) / rows), on(u1, v0 + ((v1 - v0) * i) / rows)], z, { sw: Math.max(0.7, thick * 0.45), ink: shade(wood, 1.12) })
  }
  /** Tiles over the squares of the roof that are done. */
  const tiles = (cells: [number, number, number, number][], tone: string): void => {
    for (const [u0, u1, v0, v1] of cells) {
      poly(c, [on(u0, v0), on(u1, v0), on(u1, v1), on(u0, v1)], tone, z, { sw: sw * 0.5, wobble: 0.3 })
      const rows = Math.max(1, Math.round((v1 - v0) * 8))
      for (let i = 0; i < rows; i++) {
        const v = v0 + ((v1 - v0) * i) / rows
        if (i) line(c, [on(u0, v), on(u1, v)], z, { sw: sw * 0.4, ink: shade(tone, 0.66) })
      }
    }
  }
  if (w.work === 'half-built' || w.work === 'abandoned' || w.work === 'foundations') return ribs(0, 1, 0, 1, w.work === 'abandoned' ? 0.7 : 1)
  if (w.work === 'roofing') {
    ribs(0, 1, 0, 1)
    // From the eaves up, further along at one end than at the other.
    const m = clamp(Math.round(wide / Math.max(14, 1.3 * k)), 3, 8)
    const [from, to] = r() < 0.5 ? [0.78, 0.1] : [0.1, 0.78]
    const cells = Array.from({ length: m }, (_, i): [number, number, number, number] => [i / m, (i + 1) / m, 0, Math.round((from + ((to - from) * i) / (m - 1)) * 8) / 8]).filter((x) => x[3] > 0.05)
    tiles(cells, col)
    return
  }
  whole()
  const u = 0.12 + r() * 0.5
  const span = clamp((1.9 * k) / wide, 0.12, 0.34)
  if (w.work === 'nearly-done') {
    // One last stretch below the ridge.
    poly(c, [on(u, 0.55), on(u + span, 0.55), on(u + span, 1), on(u, 1)], tint(c, c.time === 'night' ? '#141218' : '#3a2e26', z), z, { sw: sw * 0.6 })
    ribs(u, u + span, 0.55, 1)
    return
  }
  // Repairs: new tiles in the old roof, one square open, and a sheet of canvas over a third place.
  const fresh = mix(col, '#d8895a', 0.38)
  for (let i = 0; i < 3; i++) {
    const [a, v] = [r() * (1 - span), 0.08 + r() * 0.55]
    tiles([[a, a + span * (0.6 + r() * 0.5), v, v + 0.24]], shade(fresh, 0.95 + r() * 0.15))
  }
  poly(c, [on(u, 0.4), on(u + span, 0.4), on(u + span, 0.82), on(u, 0.82)], tint(c, c.time === 'night' ? '#0c0b10' : '#241b16', z), z, { sw: sw * 0.7 })
  ribs(u, u + span, 0.4, 0.82)
  if (r() < 0.6) {
    const a = u < 0.4 ? u + span + 0.06 : Math.max(0, u - span - 0.08)
    const canvas = tint(c, '#cfc09c', z)
    poly(c, [on(a, 0.3), on(a + span * 0.5, 0.26), on(a + span, 0.32), on(a + span * 0.96, 0.78), on(a, 0.8)], canvas, z, { sw: sw * 0.7 })
    line(c, [on(a + span * 0.3, 0.32), on(a + span * 0.4, 0.74)], z, { sw: sw * 0.5, ink: shade(canvas, 0.7) })
  }
}

/** The ribs of a spire before its slates: each ring's two corners on this side, from the foot up, and its tip. */
export function bareSpire(c: Ctx, timber: string, rings: [Pt, Pt][], tip: Pt, z: number): void {
  const k = K(c, z)
  const wood = tint(c, timber, z)
  const bar = (a: Pt, b: Pt, t: number): void => {
    line(c, [a, b], z, { sw: t + inkW(c, z) * 0.8, ink: inkC(c, z) })
    line(c, [a, b], z, { sw: t, ink: wood })
  }
  const mix2 = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const t = Math.max(1, 0.1 * k)
  rings.forEach(([a, b], i) => {
    const [p, q] = rings[i + 1] ?? [tip, tip]
    bar(a, b, t)
    for (const u of [0, 0.33, 0.67, 1]) bar(mix2(a, b, u), mix2(p, q, u), t)
    if (!rings[i + 1]) for (const v of [0.22, 0.42, 0.6, 0.77]) bar(mix2(a, tip, v), mix2(b, tip, v), t * 0.7)
  })
}

// ---------------------------------------------------------------- scaffolding

/**
 * Poles, planks and a ladder before one side of a building. `way` is the way that side looks ([u, w]), `off` how far it is
 * from the middle; [u0, u1] along it as seen from outside, left to right or the other way about.
 */
export function scaffolding(S: Solid, way: readonly [number, number], off: number, [u0, u1]: readonly [number, number], high: number, o: { r: () => number; wood: string; lost?: number; tight?: boolean }): void {
  const { r, wood } = o
  const [near, far] = o.tight ? [0.12, 0.85] : [0.3, 1.25]
  /** Along it, up, and out from the wall. */
  const p = (u: number, v: number, out: number): P3 => (way[1] ? [u, v, way[1] * (off + out)] : [way[0] * (off + out), v, u])
  const lost = (): boolean => !!o.lost && r() < o.lost
  const n = Math.max(1, Math.round((u1 - u0) / 2.1))
  const us = Array.from({ length: n + 1 }, (_, i) => u0 + ((u1 - u0) * i) / n)
  const LIFT = 1.95
  const lifts = Math.max(1, Math.round((high - 0.4) / LIFT))
  const step = Math.min(LIFT, Math.max(1.4, (high - 0.4) / lifts))
  const tone = (): string => shade(wood, 0.88 + r() * 0.24)
  for (const [i, u] of us.entries()) {
    for (const out of [near, far]) S.beam(p(u, 0, out), p(u + (r() - 0.5) * 0.08, lost() ? step * lifts * (0.4 + r() * 0.4) : step * lifts + (out === far ? 1.05 : 0.4) + r() * 0.35, out), 0.1, tone())
    for (let q = 1; q <= lifts; q++) S.beam(p(u, q * step - 0.1, near - 0.1), p(u, q * step - 0.1, far + 0.18), 0.07, tone())
    if (i && i % 2 === 1 && !lost()) for (let q = 0; q < lifts; q++) S.beam(p(us[i - 1], q * step + 0.1, far + 0.05), p(u, (q + 1) * step, far + 0.05), 0.07, tone())
  }
  for (let q = 1; q <= lifts; q++) {
    const v = q * step
    for (const out of [near, far]) S.beam(p(u0 - 0.25, v - 0.14, out), p(u1 + 0.25, v - 0.14, out), 0.08, tone())
    for (let i = 0; i < n; i++) {
      if (lost()) continue
      const [a, b] = [p(us[i] - 0.1, v, near), p(us[i + 1] + 0.1, v, far)]
      S.box(Math.min(a[0], b[0]), Math.max(a[0], b[0]), v - 0.08, v, Math.min(a[2], b[2]), Math.max(a[2], b[2]), shade(tone(), 1.08), { thin: 0.5 })
    }
    if (q === lifts && !o.lost) S.beam(p(u0 - 0.1, v + 0.9, far), p(u1 + 0.1, v + 0.9, far), 0.06, tone())
  }
  // Ladders from lift to lift, at one end.
  const l = r() < 0.5 ? u0 + (u1 - u0) * 0.16 : u0 + (u1 - u0) * 0.8
  for (let q = 0; q < Math.min(lifts, 2); q++) {
    if (lost()) continue
    const [v0, v1, a, b] = [q * step, (q + 1) * step + 0.6, l + (q % 2 ? 0.3 : -0.4), l + (q % 2 ? -0.4 : 0.3)]
    const out = q ? far - 0.25 : far + 0.35
    const rung = (t: number, e: number): P3 => p(a + (b - a) * t + e, v0 + (v1 - v0) * t, out - (q ? 0 : 0.25 * t))
    for (const e of [-0.19, 0.19]) S.beam(rung(0, e), rung(1, e), 0.065, shade(wood, 0.8))
    for (let t = 0.1; t < 0.97; t += 0.13) S.beam(rung(t, -0.19), rung(t, 0.19), 0.045, shade(wood, 0.86))
  }
  if (o.lost) return
  // What the men left on the planks: a pail, a few bricks.
  const v = step
  const spot = (t: number): P3 => p(u0 + (u1 - u0) * t, v, (near + far) / 2)
  if (n > 1) {
    const a = spot(0.55)
    S.turned(a[0], a[2], [[0.14, v], [0.18, v + 0.3]], '#7e5634', { top: '#c8c0b0', thin: 0.5 })
    const b = spot(0.66)
    for (let i = 0; i < 3; i++) S.box(b[0] - 0.14, b[0] + 0.14, v + i * 0.1, v + 0.1 + i * 0.1, b[2] - 0.1, b[2] + 0.1, i % 2 ? '#a8553c' : '#b86a4c', { thin: 0.4, sits: true })
  }
  // A gibbet with a rope to haul things up.
  if (high > 3.6 && r() < 0.75) {
    const u = us[Math.floor(r() * us.length)]
    const top = step * lifts + 1.5
    S.beam(p(u, step * lifts - 0.3, far), p(u, top, far), 0.12, tone())
    S.beam(p(u, top - 0.15, near), p(u, top + 0.05, far + 0.95), 0.1, tone())
    S.beam(p(u, top - 0.75, far), p(u, top - 0.05, far + 0.6), 0.07, tone())
    const drop = Math.max(0.9, step * (lifts - 1) * (0.3 + r() * 0.5) + 0.4)
    S.line([p(u, top, far + 0.85), p(u, drop + 0.5, far + 0.85)], '#cdb98c', 0.035)
    const e = p(u, drop, far + 0.85)
    S.box(e[0] - 0.26, e[0] + 0.26, drop, drop + 0.4, e[2] - 0.22, e[2] + 0.22, '#b3a894', { thin: 0.6 })
    S.line([p(u, drop + 0.4, far + 0.6), p(u, drop + 0.62, far + 0.85), p(u, drop + 0.4, far + 1.1)], '#cdb98c', 0.03)
  }
}

/** Timbers that hold up a wall while it is being mended. */
function shores(c: Ctx, j: Job, r: () => number): void {
  if (j.high < 4) return
  const S = at(j, c)
  const [hw, hd] = [j.wide / 2, j.deep / 2]
  const s = r() < 0.5 ? -1 : 1
  for (const w of [-0.45, 0.4]) {
    const up = Math.min(4, j.high * 0.62)
    if (!S.sees([s, 0, 0], [s * hw, 1, 0])) continue
    S.beam([s * (hw + 2.1), 0.05, w * hd], [s * hw, up, w * hd], 0.2, shade(FRESH, 0.92))
    S.beam([s * (hw + 1.5), 0.05, w * hd], [s * hw, up * 0.55, w * hd], 0.16, shade(FRESH, 0.88))
    S.beam([s * (hw + 0.05), up * 0.4, w * hd], [s * (hw + 0.05), up + 0.4, w * hd], 0.16, FRESH)
    S.beam([s * (hw + 1.2), 0.06, w * hd], [s * (hw + 2.5), 0.06, w * hd], 0.16, shade(FRESH, 0.8))
  }
  S.done()
}

// ---------------------------------------------------------------- castles, bridges and rooms

/** What masons have put up before the walls of a castle: before the stretch from `u0` to `u1`, `off` before its middle line. */
export function onCurtain(c: Ctx, [X, z]: readonly [number, number], turn: number, is: Works, [u0, u1]: readonly [number, number], off: number, high: number): void {
  const { r } = c
  const S = solid(c, X, z, turn)
  const early = is === 'half-built' || is === 'abandoned'
  if (is !== 'foundations') scaffolding(S, [0, -1], off, [u0, u1], early ? high * 0.72 : high, { r, wood: is === 'abandoned' ? OLD : '#b48a56', lost: is === 'abandoned' ? 0.4 : 0 })
  S.done()
  const list = needs({ is, kind: 'stone', high: 12 })
  list.slice(0, 2).forEach((what, i) => heap(S, what, [u0 + (u1 - u0) * (i ? 0.78 : 0.2), -off - 2.9 - r() * 0.6], r, is === 'abandoned'))
  S.done()
}

/** Timbering under a bridge that does not reach across yet: posts in the water, a curve to lay the stones on, half its planks. `side`: the near half of it, or what lies behind. */
export function falsework(S: Solid, is: Works, gap: number, half: number, deck: (u: number) => number, side: number): void {
  const wood = is === 'abandoned' ? OLD : FRESH
  const n = Math.max(2, Math.round((2 * gap) / 1.3))
  const w = side * half * 0.8
  const at = (i: number): number => -gap + (2 * gap * i) / n
  for (let i = 0; i <= n; i++) {
    const u = at(i)
    if (is === 'abandoned' && i % 3 === 1) continue
    S.beam([u, -0.2, w], [u, deck(u) - 0.25, w], 0.16, shade(wood, i % 2 ? 0.88 : 0.96))
    if (i < n) {
      S.beam([u, deck(u) - 0.28, w], [at(i + 1), deck(at(i + 1)) - 0.28, w], 0.17, wood)
      S.beam(i % 2 ? [u, 0.25, w] : [u, deck(u) - 0.5, w], i % 2 ? [at(i + 1), deck(at(i + 1)) - 0.5, w] : [at(i + 1), 0.25, w], 0.1, shade(wood, 0.84))
    }
  }
}
/** The planks that builders cross by: over the first part of the gap. */
export function gangway(S: Solid, is: Works, gap: number, half: number, deck: (u: number) => number): void {
  if (is === 'abandoned') return
  for (let u = -gap; u < gap * 0.35; u += 0.32) S.sheet([[u, deck(u) - 0.12, -half * 0.75], [u + 0.28, deck(u + 0.28) - 0.12, -half * 0.75], [u + 0.28, deck(u + 0.28) - 0.12, half * 0.5], [u, deck(u) - 0.12, half * 0.5]], shade(FRESH, 0.9 + ((u * 7.3) % 1) * 0.1), 0.5)
}

const FIT = new Set<Part>(['door', 'arch', 'window', 'stairs', 'steps', 'pillar', 'hearth', 'counter', 'hallway', 'altar', 'forge', 'oven', 'floor'])
const TRADE = new Set<Part>(['stall', 'crowd', 'sign', 'bunting', 'awning', 'banner', 'washing-line', 'shopfront', 'flowers', 'cart', 'carriage', 'fountain', 'pet', 'table', 'bench', 'basket', 'seating', 'chair', 'barrel', 'crate', 'kegs', 'lantern', 'torch', 'brazier'])
/** What the layout or the town brings that has no place there yet: furniture in a room without a roof, trade in a street nobody finished. */
export const awaits = (part: Part, works: Works | undefined, room: boolean): boolean => !!works && (room ? works !== 'repairs' && works !== 'nearly-done' && !FIT.has(part) : works === 'abandoned' ? TRADE.has(part) : (works === 'foundations' || works === 'half-built') && ['bunting', 'awning', 'shopfront'].includes(part))

/** A room under the builders: sky between new rafters, walls without their plaster, a mended patch. */
export function workRoom(c: Ctx, s: Setting, wallCol: string, lamps: number[] = []): void {
  const is = s.works
  if (!is || s.wallStyle === 'rock') return
  const { r } = c
  const [H, D, C] = [s.half, s.deep, s.ceil]
  const wall = (at: (u: number, v: number) => Pt, long: number, z: number): Wreck['faces'][number] => ({ at, long, high: C, z, stone: wallCol })
  const kind: CardHouses = s.wallStyle === 'plaster' ? 'timber' : 'stone'
  const job: Job = { is: is === 'foundations' || is === 'half-built' ? 'roofing' : is, seed: 1, X: 0, z: D, turn: 0, wide: 2 * H, deep: 1, high: C, wall: wallCol, kind, patch: 0.65 }
  if (s.wallStyle !== 'planks') {
    plaster(c, job, r, wall((u, v) => P(c, -H + u, v, D - 0.02), 2 * H, D), [])
    for (const X of [-H, H]) plaster(c, job, r, wall((u, v) => P(c, X, v, 4.6 + u), D - 5, 6), [])
  }
  const vault = s.ceiling === 'vault' || s.ceiling === 'barrel'
  if (s.roof || s.damage || s.ceiling === 'rock' || (vault && is === 'repairs') || is === 'nearly-done') return
  // Which part of it is still open: a corner under repair, half of it, or nearly all.
  const seen = Math.max(1.6, ((C - c.cam.CH) * c.cam.F) / (c.cam.HZ + 4))
  const [z0, z1] = [Math.max(1.5, seen * 0.9), D - 0.5]
  if (z1 - z0 < 0.8) return
  const way = lamps.reduce((a, b) => a + b, 0) > 0 || (!lamps.length && r() < 0.5) ? -1 : 1
  const share = is === 'repairs' ? 0.42 : is === 'roofing' ? 0.95 : 1.8
  const [a, b] = [way * H * 0.94, way * H * (0.94 - share)]
  const y = vault ? C + 1.1 : C
  const up = (X: number, z: number): Pt => P(c, X, y, z)
  const night = c.time === 'night'
  const sky = night ? '#1a2246' : c.time === 'dusk' ? '#c88a6a' : c.time === 'dawn' ? '#d8b0a0' : mix(c.sky.mid, '#ffffff', 0.2)
  const rim = [up(a, z1), up(b, z1), up(b, z0), up(a, z0)]
  poly(c, rim, sky, 5, { sw: 1.4 })
  const id = `open${c.id}`
  raw(c, `<clipPath id="${id}"><path d="M${rim.map((p) => p.map(f).join(',')).join(' L')} Z"/></clipPath>`)
  const [x0, x1, low] = [Math.min(...rim.map((p) => p[0])), Math.max(...rim.map((p) => p[0])), Math.max(...rim.map((p) => p[1]))]
  for (let i = 0; i < (night ? 18 : 4); i++) raw(c, night ? `<circle clip-path="url(#${id})" cx="${f(x0 + r() * (x1 - x0))}" cy="${f(r() * low)}" r="${f(0.6 + r() * 0.9)}" fill="#fff" opacity="0.8"/>` : `<ellipse clip-path="url(#${id})" cx="${f(x0 + r() * (x1 - x0))}" cy="${f(low * r())}" rx="${f(40 + r() * 50)}" ry="${f(6 + r() * 7)}" fill="#fff" opacity="0.4"/>`)
  // New joists, square and even; in one given up years ago some have gone.
  const wood = is === 'abandoned' ? OLD : FRESH
  const bar = (p: Pt, q: Pt, t: number, z: number, tone = 1): void => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [nx, ny] = [((p[1] - q[1]) / l) * (t / 2), ((q[0] - p[0]) / l) * (t / 2)]
    poly(c, [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]], shade(tint(c, wood, z), tone), z, { sw: 0.9, wobble: 0.3 })
  }
  const n = Math.max(3, Math.round((z1 - z0) / 0.75))
  for (let i = n; i >= 0; i--) {
    const z = z0 + ((z1 - z0) * i) / n
    if (is === 'abandoned' && r() < 0.35) continue
    bar(up(a, z), up(b, z), Math.max(2, 0.14 * K(c, z)), z, 0.9 + r() * 0.15)
  }
  for (const X of [b, (a + b) / 2, a]) bar(up(X, z1), up(X, z0), Math.max(2, 0.16 * K(c, (z0 + z1) / 2)), 6, 0.86)
}

// ---------------------------------------------------------------- what lies about

export const HEAPS = ['stone', 'brick', 'timber', 'tiles', 'sand', 'mortar', 'poles'] as const
type Heap = (typeof HEAPS)[number]

/** One heap of what builders need, about two metres wide, from the middle of its ground. */
export function heap(S: Solid, what: Heap, [u, w]: readonly [number, number], r: () => number, old = false): void {
  const wood = old ? OLD : FRESH
  switch (what) {
    case 'stone':
    case 'brick': {
      const brick = what === 'brick'
      const col = brick ? '#ae5f45' : '#b4aa96'
      const [bw, bh, bd] = brick ? [0.6, 0.3, 0.5] : [0.56, 0.36, 0.5]
      const rows = brick ? [3, 3, 2] : [3, 2, 1]
      rows.forEach((n, y) => {
        for (let i = 0; i < n; i++) {
          if (old && y && r() < 0.4) continue
          const x = u + (i - (n - 1) / 2) * (bw + 0.02) + (r() - 0.5) * (brick ? 0.02 : 0.08)
          S.layer += y * 0.1
          S.box(x - bw / 2, x + bw / 2, y * bh, (y + 1) * bh, w - bd / 2, w + bd / 2, shade(col, 0.9 + r() * 0.2), { thin: 0.6, sits: true, on: brick ? (k, half, high) => courses(k, half, high, col, 0.1) : undefined })
          S.layer -= y * 0.1
        }
      })
      return
    }
    case 'timber':
      for (const [y, n] of [[0, 5], [1, 4], [2, 3]] as const)
        for (let i = 0; i < n; i++) {
          const q = w + (i - (n - 1) / 2) * 0.24
          const e = (r() - 0.5) * 0.3
          S.layer += y * 0.1
          S.box(u - 1.3 + e, u + 1.3 + e, 0.12 + y * 0.18, 0.28 + y * 0.18, q - 0.1, q + 0.1, shade(wood, 0.88 + r() * 0.24), { thin: 0.5 })
          S.layer -= y * 0.1
        }
      for (const x of [-0.8, 0.8]) S.box(u + x - 0.07, u + x + 0.07, 0, 0.12, w - 0.6, w + 0.6, shade(wood, 0.7), { thin: 0.5, sits: true })
      return
    case 'poles':
      for (let i = 0; i < 7; i++) S.tube([u - 1.5 + r() * 0.3, 0.08 + (i > 3 ? 0.14 : 0), w + (i % 4) * 0.17 - 0.25], [u + 1.3 + r() * 0.4, 0.08 + (i > 3 ? 0.14 : 0), w + (i % 4) * 0.17 - 0.25], 0.075, 0.06, shade(old ? OLD : '#a8834f', 0.88 + r() * 0.24), { end: '#e0c090', thin: 0.5, plain: true })
      return
    case 'tiles':
      for (const [x, y] of [[-0.45, 0], [0.05, 0], [0.52, 0], [-0.2, 1], [0.3, 1]] as const) {
        if (old && y) continue
        S.layer += y * 0.1
        S.box(u + x - 0.21, u + x + 0.21, y * 0.36, 0.34 + y * 0.36, w - 0.2, w + 0.2, shade('#b0603c', 0.9 + r() * 0.2), { thin: 0.5, sits: true, on: (k, half, high) => { for (let v = 0.06; v < high; v += 0.06) k.ln([[-half, v], [half, v]], '#6e3420', 0.012) } })
        S.layer -= y * 0.1
      }
      return
    case 'sand':
      S.add([u, 0.2, w], () => {
        const k = S.here([u, 0, w])
        const col = old ? '#8e8a5e' : '#d2b67e'
        k.shape([[-1.05, 0], [-0.7, 0.25], [-0.3, 0.55], [0.02, 0.66], [0.35, 0.5], [0.75, 0.22], [1.1, 0]], col)
        k.dark([[-1.05, 0], [-0.7, 0.25], [-0.3, 0.55], [0.02, 0.66], [-0.1, 0.3], [-0.25, 0]], 0.13)
        if (!old) {
          k.beam([0.25, 0.35], [0.62, 1.25], 0.05, '#8a6238', 0.6)
          k.shape([[0.12, 0.42], [0.3, 0.48], [0.34, 0.28], [0.2, 0.18]], '#7a7f86', 0.6)
        }
      })
      return
    case 'mortar':
      S.box(u - 0.62, u + 0.62, 0, 0.3, w - 0.36, w + 0.36, shade(wood, 0.78), { thin: 0.7, sits: true, top: old ? '#7a7a6a' : '#cfc8ba', onTop: (k) => k.dark([[-0.4, -0.1], [0, -0.18], [0.35, 0.05], [0, 0.16]], 0.1) })
      S.turned(u + 0.95, w - 0.1, [[0.15, 0], [0.19, 0.32]], '#7e5634', { top: '#4c5a60', thin: 0.6 })
      if (!old) S.beam([u - 0.1, 0.25, w], [u + 0.5, 1.2, w + 0.2], 0.05, '#8a6238')
  }
}
/** Which heaps a job needs. */
function needs(j: Pick<Job, 'is' | 'kind' | 'high'>): Heap[] {
  const wall: Heap = j.kind === 'brick' ? 'brick' : 'stone'
  if (j.is === 'foundations') return [wall, 'mortar', 'sand']
  if (j.is === 'roofing' || j.is === 'nearly-done') return ['tiles', 'timber', 'mortar']
  if (j.is === 'repairs') return ['timber', 'mortar', wall]
  return FRAMED.has(j.kind) && j.high < 11 ? ['timber', 'poles', wall] : [wall, 'mortar', 'timber']
}
/** Two or three of them before the building, clear of its door. */
function heaps(c: Ctx, j: Job, r: () => number): void {
  const S = at(j, c)
  const [hw, hd] = [j.wide / 2, j.deep / 2]
  const small = j.wide < 4.4
  const list = needs(j).slice(0, small || j.is === 'nearly-done' || j.high < 3.2 ? 1 : 2 + Math.floor(r() * 1.4))
  const flip = r() < 0.5 ? -1 : 1
  const out = j.high < 3.2 ? 1 : 2.4
  // Beside a small thing, before a big one.
  if (small) heap(S, list[0], [flip * (hw + (j.high < 3.2 ? 1.5 : 2.7)), 0], r, j.is === 'abandoned')
  else
    list.forEach((what, i) => {
      const u = flip * [hw * 0.62 + 0.5, -(hw * 0.62 + 0.5), hw + 2.2][i]
      heap(S, what, [u, i === 2 ? -hd * 0.3 : -hd - out - r() * 0.4], r, j.is === 'abandoned')
    })
  S.done()
}

/** Years have gone by since the last man left: grass at its foot, a creeper up a post. */
function overgrown(c: Ctx, j: Job, r: () => number): void {
  const green = c.snow ? '#98a08a' : '#66803a'
  const size = Math.min(1, j.wide / 5)
  for (const s of sidesOf(c, j).filter((x) => x.seen)) {
    const z0 = s.c.on.z0
    const k = K(c, z0)
    const blades: string[] = []
    for (let u = -0.6; u < s.long + 0.6; u += 0.1 + r() * 0.2) {
      const [x, y] = P(s.c, u, 0, z0 - 0.2 - r() * 0.9)
      const h = (0.25 + r() * 0.65) * k
      blades.push(`M${f(x)},${f(y + 1)} q${f((r() - 0.5) * h * 0.3)},${f(-h * 0.6)} ${f((r() - 0.5) * h * 0.8)},${f(-h)}`)
    }
    raw(c, `<path d="${blades.join(' ')}" fill="none" stroke="${tint(c, green, z0)}" stroke-width="${f(Math.max(0.8, 0.05 * k))}" stroke-linecap="round"/>`)
    for (const u of size < 0.8 && !s.front ? [] : [0.15, s.long - 0.2]) {
      if (r() < 0.35 + (1 - size) * 0.4) continue
      const climb = Math.min(j.high * 0.55, 1.6 + r() * 2.6) * size
      let d = ''
      for (let i = 0; i < climb * 13; i++) {
        const v = r() ** 0.8 * climb
        const [x, y] = P(s.c, u + (r() - 0.5) * (0.9 - v * 0.1) * size, v, z0 - 0.1)
        const q = Math.min((0.12 + r() * 0.1) * k, 8)
        d += `M${f(x - q)},${f(y)} Q${f(x - q * 0.6)},${f(y - q)} ${f(x + q * 0.3)},${f(y - q * 0.7)} Q${f(x + q * 1.1)},${f(y)} ${f(x + q * 0.3)},${f(y + q * 0.7)} Q${f(x - q * 0.8)},${f(y + q * 0.8)} ${f(x - q)},${f(y)} Z `
      }
      raw(c, `<path d="${d}" fill="${tint(c, c.snow ? '#7e8c7a' : '#55722e', z0)}" stroke="${mix('#2c2014', c.haze, 0.3)}" stroke-width="0.6"/>`)
    }
  }
}

// ---------------------------------------------------------------- the GM's own heaps, and what the app sets out

export const WORK_BUILDS: Partial<Record<Part, Build>> = {
  materials(S, { p }, _s, style) {
    const { r } = S.c
    const old = /old|abandon|overgrown|rotten/.test(style)
    const said = HEAPS.filter((h) => style.includes(h) || (h === 'timber' && /plank|beam|wood|board|lumber/.test(style)) || (h === 'tiles' && /tile|slate|shingle/.test(style)) || (h === 'stone' && /block|marble/.test(style)))
    if (said.length) return heap(S, said[0], [0, 0], r, old)
    // A bit of everything.
    heap(S, 'stone', [-0.95, 0.2], r, old)
    heap(S, 'poles', [0.5, 0.65], r, old)
    heap(S, 'mortar', [0.75, -0.35], r, old)
    if (p.color) S.sheet([[-1.9, 1.2, 0.5], [-0.1, 1.25, 0.5], [0, 0.5, -0.3], [-2, 0.45, -0.3]], p.color, 0.7)
  }
}

const SITES = new Set(['street', 'market', 'docks', 'gate', 'courtyard', 'farmyard', 'village-green', 'water-mill'])
/** What lies about where a whole place is being built, where the GM has put none. */
export function workParts(art: Pick<CardArt, 'works' | 'layout' | 'houses'>, room: boolean, seed: number): CardPart[] {
  const { works } = art
  if (!works || !(room || SITES.has(art.layout ?? 'blank'))) return []
  const [a, b] = seed % 2 ? (['left', 'right'] as const) : (['right', 'left'] as const)
  const kind = art.houses ?? 'timber'
  const [one, two] = needs({ is: works, kind, high: 6 })
  if (works === 'abandoned') return [{ part: 'materials', side: a, depth: 'middle', style: `old ${one}` }]
  if (room) return [{ part: 'materials', side: a, depth: 'middle', style: works === 'foundations' ? 'sand' : 'timber' }, { part: 'workbench', side: b, depth: 'middle', style: 'carpenter' }, { part: 'materials', side: b, depth: 'back', style: 'mortar' }]
  return [{ part: 'materials', side: a, depth: 'middle', style: one }, { part: 'materials', side: b, depth: 'middle', style: two }, { part: 'barrow', side: b, depth: 'front' }, ...(works === 'half-built' || works === 'foundations' ? [{ part: 'crane', side: a, depth: 'back' } as CardPart] : [])]
}
