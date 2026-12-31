import { CARD_W } from './cardDraw'
import { planted } from './cardTrees'
import { WALLISH, stoneSize, treeStyle, type Course, type Depth, type Item, type Setting, type Side, type Site } from './cardTypes'
import { greatOf } from './cardEast'
import { holyRoom, isHoly } from './cardHouses'
import { CITY, ON_WALLS, cityParts, cityStyle, type Foot } from './cardCity'
import { fallAt, turnOf, turnedFoot } from './cardTurn'
import { tradeOf } from './cardWares'
import { gateFoot } from './cardGate'
import { hallwaySize } from './cardHallway'
import { minds, senseText, senseless, type Sense } from './cardSense'
import { crownOf, deck, kindOf, nearCourse } from './cardWays'
import type { CardPart } from './places'

/**
 * The room things take up in a scene card: how big each one is on the ground and in the picture, and where it can't be
 * (walls, cliffs, houses, water, a fireplace, one another). cardSettle.ts uses it to find every thing a real spot; the
 * GM's notes and the tests use `cardFaults` to find what is still wrong.
 */

type Part = CardPart['part']
/** Where the first things in a room stand. */
/** How far under its hook a hanging lamp's foot is: close under a low ceiling of a small room. */
export const lampDrop = (set: Setting): number => (set.open && !set.bay ? 0.62 : 1.25)
export const roomNear = (set: Setting): number => set.near ?? 3.5
const HALF_W = CARD_W / 2

/** Things that take up no ground of their own, or that the picture sees to itself. */
const LOOSE = new Set<Part>(['sun', 'moon', 'stars', 'clouds', 'hills', 'mountains', 'floor', 'smoke', 'figure', 'crowd', 'herd', 'road', 'water', 'rug', 'ditch', 'knoll', 'candle', 'cliff', 'cave', 'wall', 'bridge', 'ground'])

const OUTDOORS = new Set<Part>(['tree', 'building', 'tower', 'windmill', 'cliff', 'knoll', 'kiln', 'bridge', 'crops', 'gallows', 'ditch', 'road', 'overpass', 'shopfront', ...cityParts((q) => q.outside)])
/** Never in a room. (A tent may stand in a cave, and a boat lie on water there.) */
export const belongsOutdoors = (set: Setting, part: Part, water: boolean): boolean =>
  OUTDOORS.has(part) || (part === 'tent' && set.wallStyle !== 'rock') || (part === 'boat' && !water)

/** The ground a thing takes in metres, [left, right, near, far] from where it stands, and its height. */
const FOOT: Partial<Record<Part, Foot>> = {
  barrel: [-0.4, 0.4, -0.4, 0.4, 1],
  crate: [-0.45, 0.45, 0, 0.85, 0.8],
  sacks: [-0.6, 0.6, -0.4, 0.4, 0.95],
  statue: [-0.6, 0.6, -0.5, 0.5, 2.8],
  well: [-1.1, 1.1, -0.9, 0.9, 2.7],
  fountain: [-1.8, 1.8, -1.7, 1.7, 2.6],
  campfire: [-0.75, 0.75, -0.6, 0.6, 0.9],
  rocks: [-0.9, 0.8, -0.5, 0.5, 0.75],
  tree: [-0.9, 0.9, -0.9, 0.9, 9],
  tent: [-1.4, 1.4, 0, 3, 1.9],
  cart: [-1.6, 2.6, -0.1, 1.5, 1.4],
  rack: [-0.9, 0.9, -0.25, 0.25, 2.1],
  pillar: [-0.5, 0.5, -0.5, 0.5, 6],
  steps: [-1.8, 1.8, -1, 1, 0.66],
  boat: [-3, 3.1, -1, 1, 7],
  altar: [-1.4, 1.4, -0.6, 0.6, 1.2],
  counter: [-2.25, 2.25, -0.4, 0.4, 1.1],
  table: [-1.1, 1.1, -0.5, 0.5, 0.95],
  bench: [-1, 1, -0.2, 0.2, 0.45],
  stall: [-1.5, 1.5, 0, 1.4, 2.9],
  lantern: [-0.25, 0.25, -0.2, 0.2, 3.8],
  building: [-3.6, 3.6, 0, 6, 8],
  tower: [-2.1, 2.1, 0, 4, 15],
  bed: [-0.5, 0.5, -1, 1, 1.1],
  chest: [-0.5, 0.5, 0, 0.55, 0.6],
  desk: [-0.75, 0.75, -0.4, 0.4, 0.9],
  throne: [-1.4, 1.4, -0.9, 1.1, 2.9],
  anvil: [-0.6, 0.4, -0.3, 0.3, 0.8],
  forge: [-1, 1, 0, 1.2, 4.2],
  cage: [-0.7, 0.7, 0, 0.7, 1.9],
  stairs: [-0.6, 0.6, -1.8, 1.8, 3],
  gallows: [-1.6, 1.6, 0, 2, 4.6],
  haystack: [-1.5, 1.5, -1.2, 1.2, 2.5],
  signpost: [-0.85, 0.9, -0.2, 0.2, 2.4],
  dummy: [-0.65, 0.65, -0.35, 0.35, 1.95],
  windmill: [-2.3, 2.3, -2.2, 2.2, 15],
  grave: [-0.45, 0.45, -0.95, 0.15, 0.95],
  kiln: [-2.3, 2.3, -2.2, 2.2, 3.9],
  fence: [-4, 4, -0.2, 0.5, 1.2],
  crops: [-1, 1, -3, 4, 0.9],
  flowers: [-0.15, 0.15, -0.1, 0.1, 0.35],
  'tall-grass': [-0.25, 0.25, -0.15, 0.15, 0.8],
  mushrooms: [-0.12, 0.12, -0.1, 0.1, 0.18],
  ferns: [-0.4, 0.4, -0.3, 0.3, 0.6],
  bushes: [-0.7, 0.7, -0.5, 0.5, 1.1],
  // Between two poles, in the open.
  bunting: [-2.6, 2.6, -0.15, 0.15, 2.7],
  'washing-line': [-2.6, 2.6, -0.15, 0.15, 2.7],
  // On a pole of its own, when there is no house for it.
  banner: [-0.5, 0.5, -0.2, 0.2, 5.2]
}

/** What a thing can be put on: how high its top is, and how far that top reaches to each side. */
export const TOPS: Partial<Record<Part, [height: number, reach: number]>> = {
  table: [0.8, 0.9],
  counter: [1.1, 1.9],
  altar: [1.2, 1.1],
  desk: [0.8, 0.6],
  // The bed: the near board stands a third of a barrel above it.
  cart: [0.82, 1.4],
  stall: [0.9, 1.35],
  chest: [0.6, 0.4],
  barrel: [1, 0.35],
  crate: [0.8, 0.42],
  bed: [0.6, 0.4],
  bench: [0.45, 0.9],
  steps: [0.66, 1.2],
  // The middle of a bridge: how high that is, is its own (see `topOf`).
  bridge: [2.7, 2.2],
  ...(Object.fromEntries(cityParts((q) => q.top).map((k) => [k, CITY[k]!.top!])) as Partial<Record<Part, [number, number]>>)
}

/** What a thing can be put on: the top of this very one. */
export const topOf = (it: Item): [height: number, reach: number] | undefined => (it.p.part === 'bridge' ? (it.harm === 'destroyed' ? undefined : [crownOf(it), 2.2]) : TOPS[it.p.part])

/** Does a part take up ground of its own? */
export const boxed = (part: Part): boolean => !LOOSE.has(part)
/** Does it stand on the ground, on its own? */
export const standing = (i: Item): boolean => i.on === 'none' && !i.fort && !i.gone && !i.spots && !i.strung && !LOOSE.has(i.p.part) && (!WALLISH.has(i.p.part) || !!i.stand)
/** A house in a street's row, not a thing standing in the road. */
export const inTheRow = (set: Setting, i: Item): boolean => set.kind === 'street' && (i.p.part === 'building' || i.p.part === 'tower')
/** A lamp in a room hangs from its ceiling. */
export const hangs = (set: Setting, i: Item): boolean => set.kind === 'room' && i.p.part === 'lantern'
/** Long things at the side of a room run along its wall. */
export const alongWall = (set: Setting, i: Item): boolean => set.kind === 'room' && i.side !== 'centre' && (i.p.part === 'counter' || i.p.part === 'bench' || i.p.part === 'bed')

// ---------------------------------------------------------------- on the ground

/** A piece of ground (metres), and how high what stands there reaches. */
export interface Box {
  x0: number
  x1: number
  z0: number
  z1: number
  h: number
  /** height of its foot */
  y0?: number
  /** What runs at a slant takes only this much of it: a row of pieces. */
  parts?: Box[]
}
const bits = (b: Box): Box[] => b.parts ?? [b]

/** The ground a thing takes in its own metres, before it is turned: [left, right, near, far] from where it stands, and its height. */
export function footOf(set: Setting, it: Item): Foot {
  const k = it.p.part
  let [a, b, c, d, h] = cityStyle(it.p)?.foot ?? FOOT[k] ?? [-0.5, 0.5, -0.5, 0.5, 1]
  if (set.kind === 'room') {
    // The layout's own tables have stools at both ends.
    if (k === 'table' && it.own < 0) [a, b] = [-1.65, 1.65]
    if (k === 'steps') d = set.deep - it.z
    if (k === 'pillar') [a, b, c, d, h] = [-0.5 * (it.thick ?? 1), 0.5 * (it.thick ?? 1), -0.5 * (it.thick ?? 1), 0.5 * (it.thick ?? 1), set.ceil]
  }
  if (k === 'building' && isHoly(it.p)) {
    const [half, deep] = holyRoom(it.p.style)!
    ;[a, b, c, d, h] = [-half, half, 0, deep, greatOf(it.p.style)?.high ?? 12]
  }
  if (k === 'sacks' && it.pile && it.pile < 3) [a, b, h] = it.pile === 1 ? [-0.3, 0.3, 0.65] : [-0.6, 0.6, 0.65]
  if (k === 'tree') h = planted(it.p)?.q.high ?? h
  if (k === 'boat' && set.kind === 'open') [a, b, c, d, h] = [-1.95, 2, -0.65, 0.65, 4.5]
  if (k === 'stone') {
    const [w, high] = stoneSize(it.p)
    ;[a, b, c, d, h] = [-w / 2, w / 2, -w * 0.35, w * 0.35, high]
  }
  if (k === 'bridge') [a, b, c, d, h] = [-(it.bridge?.long ?? 8), it.bridge?.long ?? 8, -1.84, 1.84, crownOf(it) + 0.9]
  if (k === 'gatehouse') [a, b, c, d, h] = gateFoot(it)
  if (it.flight) {
    const { rise, run, land, back } = it.flight
    ;[c, d, h] = [-run / 2, run / 2 + land, rise + 1]
    // The landing under an opening in the back wall is wider than the stairs.
    if (back) [a, b] = it.side === 'centre' ? [-1, 1] : it.side === 'left' ? [-0.6, 1.45] : [-1.45, 0.6]
  }
  if (it.scale) [a, b, h] = [a * it.scale, b * it.scale, h * it.scale]
  // Room round it for the scaffolding.
  if (it.work && h > 3 && k !== 'bridge') return [a - 1.3, b + 1.3, c - 1.3, d + 1.3, it.work === 'foundations' ? 0.7 : it.work === 'half-built' || it.work === 'abandoned' ? h * 0.6 : h]
  return [a, b, c, d, h]
}
/** How far behind where it stands the middle of a thing is: it turns about that. */
export function midOf(set: Setting, it: Item): number {
  const [, , c, d] = footOf(set, it)
  return (c + d) / 2
}

/** The ground a thing takes, standing at X, z, turned as it is there. */
export function boxOf(set: Setting, it: Item, X = it.X, z = it.z): Box {
  const k = it.p.part
  const [a, b, c, d, h] = footOf(set, { ...it, z })
  if (set.kind === 'room') {
    if (k === 'lantern') return { x0: X, x1: X, z0: z, z1: z, h: 0 }
    if (k === 'stairs' && it.side !== 'centre') X = (it.side === 'left' ? -1 : 1) * (set.half - 0.6)
  }
  if (k === 'fence') {
    const [p, q] = fenceLine(set, it, X, z)
    const along = Math.hypot(q[0] - p[0], q[1] - p[1])
    const n = Math.max(1, Math.ceil(along / 1.2))
    const [sx, sz] = [Math.abs(q[0] - p[0]) / n / 2, Math.abs(q[1] - p[1]) / n / 2]
    const parts = Array.from({ length: n }, (_, i): Box => {
      const t = (i + 0.5) / n
      const [mx, mz] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
      return { x0: mx - sx - 0.1, x1: mx + sx + 0.1, z0: mz - sz + c, z1: mz + sz + d, h }
    })
    return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]) + c, z1: Math.max(p[1], q[1]) + d, h, ...(p[1] === q[1] ? {} : { parts }) }
  }
  if (it.long) return { x0: X, x1: X, z0: z, z1: z, h: 0 }
  if (k === 'crops') {
    const half = Math.min(9, halfView(set, z) * 0.4) * 1.05
    return { x0: X - half, x1: X + half, z0: z + c, z1: z + d, h, y0: it.e ?? 0 }
  }
  const mid = (c + d) / 2
  const turn = turnOf(set, it, X, z)
  const [x0, x1, z0, z1, high] = turnedFoot([a, b, c - mid, d - mid, h], turn, fallAt(it, turn))
  return { x0: X + x0, x1: X + x1, z0: z + mid + z0, z1: z + mid + z1, h: high, y0: it.e ?? 0 }
}

/** The corners of the ground a thing takes, as it is turned, from where it stands. */
export function cornersOf(set: Setting, it: Item): [number, number][] {
  const [a, b, c, d, h] = footOf(set, it)
  const mid = (c + d) / 2
  const t = turnOf(set, it)
  const [x0, x1, z0, z1] = turnedFoot([a, b, c - mid, d - mid, h], 0, fallAt(it, t))
  const [cs, sn] = [Math.cos(t), Math.sin(t)]
  return ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).map(([u, w]) => [u * cs - w * sn, mid + u * sn + w * cs])
}

/** A fence runs from the middle to its side, or right across; between houses or walls, no further than they are. */
export function fenceSpan(set: Setting, it: Item, z = it.z): [number, number] {
  const half = Math.min(14, halfView(set, z) * 0.9, set.kind === 'open' ? 99 : set.half - 0.15)
  return [it.side === 'right' ? 0 : set.docks ? -1.5 : -half, it.side === 'left' ? 0 : half]
}
/** The two ends of a fence, left to right as we see them: across the view, at a slant, or away from us along one side. */
export function fenceLine(set: Setting, it: Item, X = it.X, z = it.z): [[number, number], [number, number]] {
  const [x0, x1] = fenceSpan(set, it, z)
  const turn = turnOf(set, it, X, z)
  if (!turn) return [[x0, z], [x1, z]]
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  const away = Math.abs(sn) > 0.7
  const half = away ? 6.5 : (x1 - x0) / 2
  const side = it.side === 'left' ? -1 : it.side === 'right' ? 1 : Math.sign(it.spin?.[0] ?? 0) || 1
  const [mx, mz] = away ? [side * halfView(set, z) * (it.side === 'centre' ? 0.3 : 0.46), z + 3] : [(x0 + x1) / 2, z]
  // No nearer than our feet.
  const near = Math.min(half, (mz - 4.4) / Math.max(0.01, Math.abs(sn)))
  const at = (t: number): [number, number] => [mx + t * cs, mz + t * sn]
  const ends: [[number, number], [number, number]] = [at(sn > 0 ? -near : -half), at(sn > 0 ? half : near)]
  return ends[0][0] / ends[0][1] <= ends[1][0] / ends[1][1] ? ends : [ends[1], ends[0]]
}
/** The strip of ground before a city seen from a height: its near, middle and far part. */
export function stripOf({ view }: Setting, d: Depth): [number, number] {
  const [a, b] = [5.7, view!.edge - 0.4]
  const i = d === 'front' ? 0 : d === 'middle' ? 1 : 2
  return [a + ((b - a) * i) / 3, a + ((b - a) * (i + 1)) / 3]
}
/** How much ground is in view to each side at a distance. */
export const halfView = (set: Setting, z: number): number => (HALF_W / set.cam.F) * z
/** How far a tree's branches reach. */
const crown = (it: Item): number => (planted(it.p)?.q.reach ?? { pine: 2.2, bare: 2, round: 3 }[treeStyle(it.p).kind ?? 'round']) * (it.scale ?? 1)

/** The ground two boxes share. */
export const shared = (a: Box, b: Box): number =>
  a.parts || b.parts ? bits(a).reduce((n, p) => n + bits(b).reduce((m, q) => m + common(p, q), 0), 0) : common(a, b)
const common = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0))
export const area = (b: Box): number => Math.max(0.05, (b.x1 - b.x0) * (b.z1 - b.z0))

/** Where nothing can stand: water, cliffs, rock faces and forts, fireplaces. */
export interface World {
  set: Setting
  waters: { kind: string; z0: number; z1: number; X: number; z: number; pools?: { X: number; z: number; r: number }[]; course?: Course }[]
  /** a bridge and its ramps */
  bridge?: Course
  /** `slope`: how much further off one across the view is for every metre to the right */
  cliffs: { side: Side; z: number; slope: number }[]
  solid: { box: Box; what: string }[]
  hearths: Item[]
  road: boolean
  /** a road that goes over a bridge */
  way?: Course
}

export function worldOf(set: Setting, items: Item[], site: Site): World {
  const open = set.kind === 'open'
  const waters = items.filter((i) => i.p.part === 'water').map((i) => ({ kind: i.body?.kind ?? 'pool', z0: i.body?.z0 ?? i.z - 2, z1: i.body?.z1 ?? i.z + 4, X: i.X, z: i.z, pools: i.body?.pools, course: i.body?.course }))
  const br = items.find((i) => i.p.part === 'bridge' && !i.gone && i.bridge)
  const bridge = br && { pts: Array.from({ length: 41 }, (_, i): [number, number] => [br.X + (i / 20 - 1) * br.bridge!.long * Math.cos(br.turn ?? 0), br.z + (i / 20 - 1) * br.bridge!.long * Math.sin(br.turn ?? 0)]), half: 2.1 }
  const cliffs = open ? items.filter((i) => i.p.part === 'cliff').map((i) => ({ side: i.side, z: i.z, slope: Math.tan(turnOf(set, i)) })) : []
  const solid: World['solid'] = []
  if (open)
    for (const i of items)
      if ((i.p.part === 'cave' || i.p.part === 'wall') && !i.fort) solid.push({ box: { x0: -99, x1: 99, z0: i.z - 0.5, z1: 99, h: 8, ...(i.p.part === 'cave' ? { parts: Array.from({ length: 80 }, (_, n): Box => ({ x0: n - 40, x1: n - 39, z0: i.z - 0.5 + (n - 39.5) * Math.tan(turnOf(set, i)), z1: 99, h: 8 })) } : {}) }, what: i.p.part === 'cave' ? 'the cliff' : 'the wall' })
  if (site.fort) {
    const { X, z, ring, W, D, u0, u1 } = site.fort
    solid.push({ box: ring ? { x0: X - W / 2, x1: X + W / 2, z0: z - D / 2, z1: z + D / 2, h: 8 } : { x0: X + u0, x1: X + u1, z0: z - 2, z1: z + 3, h: 8 }, what: 'the wall' })
  }
  return { set, waters, cliffs, solid, hearths: items.filter((i) => i.on !== 'none' && i.p.part === 'hearth' && !i.gone), road: items.some((i) => i.p.part === 'road'), bridge, way: items.find((i) => i.p.part === 'road' && i.course)?.course }
}

/** The floor a fireplace takes, with so much clear in front of it. */
export function hearthBox(set: Setting, h: Item, clear = 0): Box {
  if (h.on === 'back') return { x0: h.X - 1.6, x1: h.X + 1.6, z0: set.deep - 0.75 - clear, z1: set.deep, h: set.ceil }
  const side = h.on === 'left' ? -1 : 1
  const [a, b] = [side * set.half, side * (set.half - 0.8 - clear)]
  return { x0: Math.min(a, b), x1: Math.max(a, b), z0: h.z - 1.35, z1: h.z + 1.35, h: set.ceil }
}

/**
 * What a thing at this spot would stand in, or null when the spot is good. `slack` forgives that many metres of touching:
 * looking for a spot is strict, judging a finished picture is not.
 */
export function standsIn(w: World, it: Item, at: Box, slack = 0): string | null {
  const { set } = w
  const k = it.p.part
  const X = (at.x0 + at.x1) / 2
  const reach = k === 'tree' ? crown(it) * (slack ? 0.6 : 1) : 0
  const dx = Math.min(slack, (at.x1 - at.x0) * 0.3)
  const dz = Math.min(slack, (at.z1 - at.z0) * 0.3)
  const b: Box = { ...at, x0: at.x0 + dx, x1: at.x1 - dx, z0: at.z0 + dz, z1: at.z1 - dz }
  const wide = { x0: Math.min(b.x0, X - reach), x1: Math.max(b.x1, X + reach) }
  if (set.kind === 'room') {
    if (belongsOutdoors(set, k, w.waters.length > 0)) return 'a room'
    if (k === 'lantern') return null
    if (k !== 'stairs' && (b.x0 < -set.half - 0.12 || b.x1 > set.half + 0.12 || b.z1 > set.deep + 0.12)) return 'the wall'
    return w.hearths.some((h) => shared(b, hearthBox(set, h)) > 0.05) ? 'the fireplace' : null
  }
  if (set.kind === 'street') {
    // What is built onto the gate touches it.
    if (inTheRow(set, it) || it.built) return null
    if (set.docks && k === 'boat') return b.x1 > -1.6 ? 'the quay' : null
    if (k === 'boat') return 'dry land'
    if (set.docks && b.x0 < -1.55 && k !== 'steps') return 'the water'
    const edge = set.half - 0.1
    if ((!set.docks && wide.x0 < -edge) || wide.x1 > edge || b.z1 > set.deep - 0.3) return 'the houses'
    return null
  }
  if (set.view) {
    if (b.z1 > set.view.edge) return 'thin air'
    const held = set.view.stands.find((s) => shared(b, s.box) > 0.02)
    if (held) return held.what
  }
  // On a hill: it was put on its slope with care.
  if ((it.e ?? 0) > 0) return null
  for (const c of w.cliffs) {
    if (c.side === 'centre') {
      if (b.z1 > c.z - 0.5 + Math.min(b.x0 * c.slope, b.x1 * c.slope)) return 'the cliff'
    } else if ((c.side === 'left' ? -wide.x0 : wide.x1) > 3.8 + Math.max(b.z0, 1) * 0.32) return 'the cliff'
  }
  for (const s of w.solid) if (shared({ ...b, x0: Math.min(b.x0, X - reach * 0.8), x1: Math.max(b.x1, X + reach * 0.8), z1: b.z1 + (reach ? 0.8 : 0) }, s.box) > 0.1) return s.what
  const all = at.parts ?? [b]
  if (w.bridge && all.some((q) => nearCourse(w.bridge!, q, k === 'fence' ? 1.4 : slack ? 1.7 : 2.1))) return 'the bridge'
  const mid = (b.z0 + b.z1) / 2
  if (k === 'boat') return w.waters.some((q) => (q.course ? nearCourse(q.course, { x0: X, x1: X, z0: mid, z1: mid }, q.course.half - 0.4) : mid > q.z0 && mid < q.z1)) ? null : 'dry land'
  const wades = k === 'rocks' || k === 'stone' || k === 'steps' || k === 'fence'
  for (const q of w.waters) {
    // Round pools, less than half as deep as they are wide.
    const pools = q.kind === 'marsh' ? (q.pools ?? []) : q.kind === 'pond' ? [{ X: q.X, z: q.z, r: 4 }] : null
    if (q.course) {
      // What wades keeps to the shallows.
      const course = q.course
      if (all.some((o) => nearCourse(course, wades ? { x0: (o.x0 + o.x1) / 2, x1: (o.x0 + o.x1) / 2, z0: (o.z0 + o.z1) / 2, z1: (o.z0 + o.z1) / 2 } : o, course.half + (wades ? -1 : slack ? 0 : 0.9)))) return 'the water'
    } else if (pools) {
      if (!wades && pools.some((o) => shared(b, { x0: o.X - o.r * 0.9, x1: o.X + o.r * 0.9, z0: o.z - o.r * 0.42, z1: o.z + o.r * 0.42, h: 0 }) > 0.1)) return 'the water'
    } else if (wades) {
      if (mid > q.z0 + 1 && mid < q.z1 - 1) return 'the water'
    } else if (b.z1 > q.z0 - (slack ? 0 : 1.15) && b.z0 < q.z1 + (q.kind === 'sea' || slack ? 0 : 1.4)) return 'the water'
  }
  return null
}

const BUILT = new Set<Part>(['building', 'tower', 'windmill', 'kiln', 'tent', 'gallows'])
const IN_CROPS = new Set<Part>(['fence', 'haystack', 'rocks', 'stone', 'flowers', 'tall-grass', 'mushrooms', 'ferns', 'bushes'])

/** Are two things in the same place? */
export function clash(a: Item, A: Box, b: Item, B: Box): boolean {
  const [p, q] = [a.p.part, b.p.part]
  // What stands on something is meant to be there.
  if (a.host === b || b.host === a) return false
  if ((p === 'steps' && ['throne', 'fence'].includes(q)) || (q === 'steps' && ['throne', 'fence'].includes(p))) return false
  const over = shared(A, B)
  if (p === 'crops' && q === 'crops') return over > area(A) * 0.25
  if ((p === 'crops' && IN_CROPS.has(q)) || (q === 'crops' && IN_CROPS.has(p))) return false
  // The posts of a gate meet the fence it is in.
  if ((p === 'farm-gate' && q === 'fence') || (q === 'farm-gate' && p === 'fence')) return false
  if (p === 'tree' && q === 'tree') return Math.hypot(a.X - b.X, (a.z - b.z) * 1.2) < 1.8 || over > 0
  // Branches in a house, a mill or a tent.
  const branches = (tree: Item, T: Box, O: Box): boolean => {
    const r = crown(tree) * 0.75
    const [X, z] = [(T.x0 + T.x1) / 2, (T.z0 + T.z1) / 2]
    return shared({ x0: X - r, x1: X + r, z0: z - r * 0.8, z1: z + r * 0.8, h: 1 }, O) > 0.3
  }
  if (p === 'tree' && BUILT.has(q)) return branches(a, A, B)
  if (q === 'tree' && BUILT.has(p)) return branches(b, B, A)
  return over > 0.12 * Math.min(area(A), area(B)) || over > 0.35
}

/** Can someone (or a beast) stand here: open floor or dry land, `gap` metres from the others? */
export function canStand(w: World, X: number, z: number, boxes: Box[], r = 0.35, others: [number, number][] = [], gap = 0): boolean {
  const b: Box = { x0: X - r, x1: X + r, z0: z - r, z1: z + r, h: 1.8 }
  const someone: Item = { p: { part: 'signpost' }, own: 0, side: 'centre', depth: 'middle', X, z, on: 'none', span: [0, 0] }
  return !standsIn(w, someone, b) && !boxes.some((o) => shared(b, o) > 0) && !others.some(([x, zz]) => Math.hypot(X - x, zz - z) < gap)
}

/** The way people go: its middle at a distance, half its width, and its whole course where it doesn't just run ahead of us. */
export interface Lane {
  at: (z: number) => number
  half: number
  course?: Course
  ways?: Course[]
}

/** A road with no bridge or hill, as it leaves our feet. */
export const nearRoad = (it: Item): ((z: number) => number) => {
  const x = it.side === 'left' ? -3 : it.side === 'right' ? 3 : 0.4
  return (z) => x + Math.sin(z / 7) * (it.bend ?? 0) * Math.min(1, z / 14)
}

/** Is any of this ground on the road, or within `more` metres of it? */
export function onLane(lane: Lane, b: { x0: number; x1: number; z0: number; z1: number }, more: number): boolean {
  const ways = lane.course ? [lane.course] : lane.ways
  if (ways) return ways.some((w) => nearCourse(w, b, lane.half + more))
  return Math.abs((b.x0 + b.x1) / 2 - lane.at((b.z0 + b.z1) / 2)) < lane.half + more
}

/** The middle of the road at a distance, and how wide it is to each side; in a street, the street. Null where there is none. */
export function roadLine(set: Setting, items: Item[], site: Site): Lane | null {
  if (set.kind === 'street') return { at: () => (set.docks ? (set.half - 1.5) / 2 : 0), half: set.docks ? (set.half + 1.2) / 2 : set.half - 0.5 }
  const it = items.find((i) => i.p.part === 'road' && !i.gone)
  if (!it || set.kind !== 'open') return null
  const nearest = (pts: Course['pts']) => (z: number) => pts.reduce((a, b) => (Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a))[0]
  if (it.course) {
    const { pts, half } = it.course
    return { at: nearest(pts), half, course: it.course }
  }
  const k = site.knoll
  if (it.way) return { at: nearest(it.way.ways[0].pts), half: it.way.ways[0].half, ways: it.way.ways }
  if (!k) return { at: nearRoad(it), half: 1.5 }
  const x = nearRoad(it)(0)
  // Up a hill: straight toward its foot, then curving up to the gate.
  const f = site.fort?.ring ? site.fort : undefined
  const v = f ? -f.D / 2 - 2.4 : 0
  const [endX, endZ] = f ? [f.X + v * Math.sin(f.th), f.z + v * Math.cos(f.th)] : [k.X, k.z - k.rz * 0.4]
  return {
    at: (z) => {
      const t = Math.max(0, Math.min(1, (z - 2.4) / (endZ - 2.4)))
      return x + (endX - x) * t * t * (3 - 2 * t) + Math.sin(t * Math.PI * 1.6) * 2.2
    },
    half: 1.3
  }
}

// ---------------------------------------------------------------- in the picture

/** A part of the picture (card pixels), and how far off what fills it is. */
export interface Rect {
  x0: number
  x1: number
  y0: number
  y1: number
  z: number
}
const px = (set: Setting, X: number, z: number): number => HALF_W + (X * set.cam.F) / Math.max(0.3, z)
const py = (set: Setting, Y: number, z: number): number => set.cam.HZ + ((set.cam.CH - Y) * set.cam.F) / Math.max(0.3, z)

/** Where a standing thing shows. */
export function rectOf(set: Setting, it: Item, b: Box): Rect {
  const z = Math.max(0.5, it.p.part === 'tree' || it.p.part === 'tent' ? it.z : b.z0)
  const X = (b.x0 + b.x1) / 2
  const r = it.p.part === 'tree' ? crown(it) : 0
  const y0 = b.y0 ?? 0
  return { x0: px(set, Math.min(b.x0, X - r), z), x1: px(set, Math.max(b.x1, X + r), z), y0: py(set, y0 + b.h, z), y1: py(set, y0, z), z }
}
/** Where a house's front door shows. */
export function doorRect(set: Setting, h: Item): Rect {
  const [turn, [, , near, far]] = [turnOf(set, h), footOf(set, h)]
  const [cs, sn, deep] = [Math.cos(turn), Math.sin(turn), (far - near) / 2]
  const [X, z] = [h.X + deep * sn, h.z + midOf(set, h) - deep * cs]
  const half = Math.max(0.2, 0.7 * Math.abs(cs))
  return { x0: px(set, X - half, z), x1: px(set, X + half, z), y0: py(set, (h.e ?? 0) + 2.2, z), y1: py(set, h.e ?? 0, z), z }
}
/** Where a hanging lamp shows. */
export function lampRect(set: Setting, X: number, z: number): Rect {
  const top = Math.min(set.ceil - 0.3, set.cam.CH + 1 + ((set.cam.HZ - 60) * z) / set.cam.F)
  return { x0: px(set, X - 0.2, z), x1: px(set, X + 0.2, z), y0: py(set, top - lampDrop(set) + 0.65, z), y1: py(set, top - lampDrop(set) - 0.05, z), z }
}
/** Where a thing shows that runs away from us, near end and far end: a bench along a street, a hitching post. */
export function rectAlong(set: Setting, b: Box): Rect {
  const [near, far] = [b.z0, b.z1].map((z) => Math.max(0.5, z))
  const xs = [px(set, b.x0, near), px(set, b.x1, near), px(set, b.x0, far), px(set, b.x1, far)]
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: py(set, b.h, near), y1: py(set, 0, near), z: near }
}
export const size = (r: Rect): number => Math.max(1, (r.x1 - r.x0) * (r.y1 - r.y0))
export const overlap = (a: Omit<Rect, 'z'>, b: Omit<Rect, 'z'>): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0))
/** How much of what stands further off a thing hides. Under a tree's branches there is only its trunk, and bare ones hide little. */
export function covers(front: Item, a: Rect, b: Rect): number {
  if (front.p.part !== 'tree') return overlap(a, b)
  const kind = treeStyle(front.p).kind ?? 'round'
  const foot = a.y1 - (a.y1 - a.y0) * { pine: 0.1, bare: 0.4, round: 0.35 }[kind]
  const [mid, stem] = [(a.x0 + a.x1) / 2, (a.x1 - a.x0) * 0.05]
  return overlap({ ...a, y1: foot }, b) * { pine: 0.7, bare: 0.3, round: 1 }[kind] + overlap({ x0: mid - stem, x1: mid + stem, y0: foot, y1: a.y1 }, b)
}
/** How much of a rect further off a bridge hides, 0 to 1. You see a little through a wooden one. */
export function behindBridge(set: Setting, br: Item, q: Rect): number {
  const [long, turn] = [br.bridge?.long ?? 8, br.turn ?? 0]
  const [cs, sn, top] = [Math.cos(turn), Math.sin(turn), deck(br)]
  const strips = Array.from({ length: 10 }, (_, i) => {
    const us = [(i / 5 - 1) * long, ((i + 1) / 5 - 1) * long]
    const at = us.flatMap((u) => [-1.84, 1.84].map((v): [number, number] => [br.X + u * cs - v * sn, Math.max(1, br.z + u * sn + v * cs)]))
    const near = Math.min(...at.map((a) => a[1]))
    if (near > q.z) return 0
    const xs = at.map((a) => px(set, ...a))
    return overlap({ x0: Math.min(...xs), x1: Math.max(...xs), y0: py(set, top((us[0] + us[1]) / 2) + 0.9, near), y1: py(set, 0, near) }, q)
  })
  // Seen from its road its lengths stand one behind the other.
  const all = Math.abs(cs) > 0.5 ? strips.reduce((a, b) => a + b, 0) : Math.max(...strips)
  return Math.min(1, all / size(q)) * (kindOf(br) === 'stone' ? 1 : 0.7)
}
/** The share of it inside the picture's sides. */
export const inView = (r: Rect): number => overlap(r, { x0: 0, x1: CARD_W, y0: -400, y1: 400 }) / size(r)

// ---------------------------------------------------------------- on the walls

/** How high up a wall a thing hangs, from and to. */
export function wallHeight(set: Setting, p: CardPart): [number, number] {
  const room = set.kind === 'room'
  const city = ON_WALLS[p.part]
  if (city) return room ? city.room : city.street
  switch (p.part) {
    case 'door':
      return [0, 2.15]
    case 'arch':
      return [0, room ? Math.min(3.2, set.ceil - 0.2) : 3.2]
    case 'hallway':
      return [0, hallwaySize(set, { p, on: 'none' })[1]]
    case 'window':
      return room ? [1.25, Math.min(set.ceil - 0.4, p.style === 'arched' ? 5.7 : 3.1)] : [1, 2.5]
    case 'banner':
      return room ? [set.ceil - 2.65, set.ceil - 0.4] : [2.9, 5.1]
    case 'shelf':
      return [1.2, 3.1]
    case 'sign':
      return tradeOf(p.style) ? (room ? [2, 3.35] : [2.6, 4.3]) : room ? [2.55, 3.3] : [3.3, 4.2]
    case 'awning':
      return [2.4, 3.1]
    default:
      return [0, set.ceil]
  }
}

const WALL_WIDTH: Partial<Record<Part, number>> = { door: 1.1, window: 1.1, arch: 2.4, hallway: 2.1, sign: 1.3, banner: 1, awning: 2.8, shelf: 2.6, hearth: 3, rack: 1 }
export const wallWidth = (it: Item, set?: Setting): number => (it.p.part === 'hallway' && set?.wallStyle === 'rock' && it.on === 'back' ? 3 : it.p.part === 'window' && it.p.style === 'arched' ? (it.on === 'back' ? 1.8 : 1.4) : (ON_WALLS[it.p.part]?.width ?? WALL_WIDTH[it.p.part] ?? 1))

/** The stretch of wall a thing really takes: windows and hearths are drawn at least this wide. */
export function wallSpan(it: Item): [number, number] {
  if (it.p.part === 'hearth') return it.on === 'back' ? [it.X - 1.6, it.X + 1.6] : [it.z - 1.35, it.z + 1.35]
  if (it.p.part === 'window' && it.on === 'back') {
    const mid = (it.span[0] + it.span[1]) / 2
    const half = (it.p.style === 'arched' ? 0.9 : 0.55) + 0.12
    return [mid - half, mid + half]
  }
  return it.span
}
/** Where a stretch of wall shows. */
export function wallRect(set: Setting, on: Item['on'], u: [number, number], v: [number, number]): Rect {
  if (on === 'back') return { x0: px(set, u[0], set.deep), x1: px(set, u[1], set.deep), y0: py(set, v[1], set.deep), y1: py(set, v[0], set.deep), z: set.deep }
  const X = (on === 'left' ? -1 : 1) * set.half
  const xs = [px(set, X, u[0]), px(set, X, u[1])]
  const z = (u[0] + u[1]) / 2
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: py(set, v[1], z), y1: py(set, v[0], z), z }
}
/** At the top of stairs it stands on their landing. */
const highUp = (set: Setting, it: Item): [number, number] => (it.up ? [it.up, it.up + (it.p.part === 'door' ? 2.15 : hallwaySize(set, it)[1])] : wallHeight(set, it.p))
export const onWallRect = (set: Setting, it: Item): Rect => wallRect(set, it.on, wallSpan(it), highUp(set, it))

const meet = (a: [number, number], b: [number, number]): number => Math.min(a[1], b[1]) - Math.max(a[0], b[0])
/** Under what is at the top of stairs is their landing, so the wall there is taken as well. */
const reach = (set: Setting, it: Item): [number, number] => (it.up ? [0, highUp(set, it)[1]] : wallHeight(set, it.p))
/** Do two things on a wall cover each other? */
export const wallClash = (set: Setting, a: Item, b: Item, spanA = wallSpan(a), spanB = wallSpan(b)): boolean =>
  a.on === b.on && meet(spanA, spanB) > 0.02 && meet(reach(set, a), reach(set, b)) > 0.05

// ---------------------------------------------------------------- what is still wrong

export interface CardFault {
  it: Item
  kind: 'in something' | 'same place' | 'on the wall' | 'nothing under it' | 'hidden' | 'in the way' | Sense
  /** What is wrong, after the thing's name: "stands in the water". */
  text: string
}

const NAMES: Partial<Record<CardPart['part'], string>> = {
  hearth: 'fireplace',
  building: 'house',
  sacks: 'pile of sacks',
  rocks: 'pile of rocks',
  steps: 'flight of steps',
  stairs: 'staircase',
  crops: 'field',
  mushrooms: 'mushroom',
  flowers: 'flower',
  ferns: 'fern',
  bushes: 'bush'
}
export const say = (it: Item): string => NAMES[it.p.part] ?? CITY[it.p.part]?.name ?? ON_WALLS[it.p.part]?.name ?? it.p.part.replace('-', ' ')

/** What may lie before a door: steps up to it, a field, and what the GM's own words put there to block it. */
export const mayBlock = (it: Item): boolean => it.p.part === 'steps' || it.p.part === 'crops' || (it.tie?.to === 'door' && it.tie.how === 'in front of')

/** Every mistake left in a laid-out card. */
export function cardFaults(set: Setting, items: Item[], site: Site): CardFault[] {
  const out: CardFault[] = []
  const w = worldOf(set, items, site)
  const things = items.filter((i) => standing(i) && !inTheRow(set, i) && !hangs(set, i)).map((it) => ({ it, b: boxOf(set, it), r: rectOf(set, it, boxOf(set, it)) }))
  const ground = things.filter((q) => !q.it.host)
  for (const { it, b } of ground) {
    // Long rows leave out whatever ground is taken.
    const what = !it.long && standsIn(w, it, b, 0.4)
    if (what) out.push({ it, kind: 'in something', text: `stands in ${what}` })
  }
  ground.forEach((a, i) => {
    for (const b of ground.slice(i + 1)) if (clash(a.it, a.b, b.it, b.b)) out.push({ it: a.it.own < 0 ? b.it : a.it, kind: 'same place', text: `stands in the ${say(a.it.own < 0 ? a.it : b.it)}` })
  })
  for (const { it, b } of ground) if (!mayBlock(it) && site.doorways?.some((d) => shared(b, d) > 0.15)) out.push({ it, kind: 'in the way', text: 'stands in front of a door' })
  // Only the thing that is in the wrong is named, once.
  for (const me of ground) for (const x of senseless(set, site, me, ground).filter(minds).slice(0, 1)) {
    if (out.some((o) => (o.it === x.by && o.kind === 'no room') || (o.it === me.it && o.kind === 'in the way'))) continue
    out.push({ it: me.it, kind: x.what, text: senseText(x, say) })
  }
  if (set.kind !== 'open') {
    const hung = items.filter((i) => i.on !== 'none' && !i.gone)
    hung.forEach((a, i) => {
      for (const b of hung.slice(i + 1)) if (wallClash(set, a, b)) out.push({ it: a, kind: 'on the wall', text: `hangs over the ${say(b)}` })
    })
  }
  for (const it of items) {
    if (it.gone || it.fort) continue
    if ((it.p.part === 'candle' && !it.host && !it.stand) || (set.kind === 'open' && WALLISH.has(it.p.part) && !it.host && !it.stand)) out.push({ it, kind: 'nothing under it', text: 'has nothing to hold it up' })
  }
  for (const q of things) {
    if (['fence', 'crops', 'rocks'].includes(q.it.p.part) || q.it.planted || (q.it.group && q.it.p.part !== 'tree')) continue
    if (inView(q.r) < 0.45) out.push({ it: q.it, kind: 'hidden', text: "is mostly outside the picture" })
    else {
      const front = things.find((o) => o !== q && o.it.host !== q.it && q.it.host !== o.it && o.r.z < q.r.z - 0.05 && !['fence', 'crops', 'rack'].includes(o.it.p.part) && covers(o.it, o.r, q.r) / size(q.r) > 0.7)
      const br = items.find((i) => i.p.part === 'bridge' && !i.gone && i.bridge && q.it.host !== i)
      if (front) out.push({ it: q.it, kind: 'hidden', text: `is mostly hidden behind the ${say(front.it)}` })
      else if (br && behindBridge(set, br, q.r) > 0.7) out.push({ it: q.it, kind: 'hidden', text: 'is mostly hidden behind the bridge' })
    }
  }
  return out
}
