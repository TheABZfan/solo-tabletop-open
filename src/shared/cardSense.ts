import { alongWall, boxOf, mayBlock, shared, type Box } from './cardSpace'
import { cityParts } from './cardCity'
import { turnOf } from './cardTurn'
import type { Item, Setting, Site } from './cardTypes'
import type { CardPart } from './places'

/**
 * Common sense about where things stand in a scene card (2026-12-25): a seat has room before it, the way through is
 * clear, goods stand by a wall and not out in the open, a pile is a pile, and nobody ties a horse across a door.
 * cardSettle.ts asks what a spot costs (`senseless`); `cardFaults` lists what is still wrong. What the GM does on purpose
 * is left alone: a thing at the centre, in a ring or scattered, or tied to another part (`at`).
 */

type Part = CardPart['part']

/** What is put down somewhere until it is wanted. */
export const GOODS = new Set<Part>(['barrel', 'crate', 'sacks', 'chest', 'kegs', 'pottery', 'basket', 'rubbish', 'woodpile', 'armour-stand'])

/** How many metres before a thing its user needs. */
const ROOM: Partial<Record<Part, number>> = {
  bench: 0.9, chair: 0.6, seating: 0.5, desk: 0.7, chest: 0.6, counter: 0.8, 'notice-board': 1, pump: 0.8, trough: 0.7, 'hitching-post': 0.9, shrine: 0.8, altar: 0.8,
  workbench: 0.7, loom: 0.6, oven: 0.9, throne: 1, bed: 0.5, well: 0.8, lectern: 0.6, stall: 0.8, anvil: 0.6
}
/** What people sit down at or work at together: these may stand in each other's room. */
const TOGETHER = new Set<Part>(['table', 'campfire', 'desk', 'hearth', 'candle', 'pet', 'workbench', 'counter', 'stage', 'chair', 'bench', 'seating', 'rug', 'steps', 'anvil', 'cauldron', 'crops', 'stairs', 'grate'])
/** Stands along a wall too, when there is a choice. */
const ALONG = new Set<Part>(['bench', 'hitching-post', 'trough', 'notice-board', 'shrine'])
/** Goods may stand by these as well as by a wall. */
const FIXED = new Set<Part>(['barn', 'watermill', 'wine-press', 'pen', 'building', 'tower', 'stall', 'counter', 'table', 'desk', 'workbench', 'loom', 'oven', 'bed', 'stairs', 'pillar', 'cart', 'carriage', 'tent', 'shopfront', 'guard-house', 'gatehouse', 'vat', 'crane', 'stage', 'kiln', ...cityParts((q) => !!q.rooted)])
/** Belongs in the way. */
const ON_THE_WAY = new Set<Part>(['cart', 'carriage', 'signpost', 'fence', 'gatehouse', 'gateway', 'barricade', 'steps', 'crops', 'pet', 'grate', 'boat', 'stairs', 'ditch', 'bridge'])

/** One thing with the ground it takes. */
export interface Stood {
  it: Item
  b: Box
}

const onPurpose = (it: Item): boolean => (it.side === 'centre' && (it.own >= 0 || !GOODS.has(it.p.part))) || !!it.tie || !!it.host || it.group === 'ring' || it.group === 'scattered'

const ground = (b: Box): number => Math.max(0.1, (b.x1 - b.x0) * (b.z1 - b.z0))
/** Between two pieces of ground, metres. */
const gap = (a: Box, b: Box): number => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1))

/** The same for what has its place: asked again and again while the rest look for theirs. */
const known = new WeakMap<Box, Box | null>()
function roomOf(set: Setting, o: Stood): Box | null {
  let room = known.get(o.b)
  if (room === undefined) known.set(o.b, (room = roomFor(set, o.it, o.b)))
  return room
}

/** The ground before a thing that must stay free for whoever uses it. */
export function roomFor(set: Setting, it: Item, b: Box): Box | null {
  const deep = ROOM[it.p.part]
  if (!deep || it.fall || it.host || it.ruined) return null
  // A well can be used from any side: the one toward us will do.
  const t = it.p.part === 'well' ? 0 : alongWall(set, it) ? (it.X > 0 ? -Math.PI / 2 : Math.PI / 2) : turnOf(set, it, it.X, it.z)
  const [x, z] = [Math.sin(t), -Math.cos(t)]
  if (Math.abs(x) > Math.abs(z)) return x > 0 ? { ...b, parts: undefined, x0: b.x1, x1: b.x1 + deep } : { ...b, parts: undefined, x0: b.x0 - deep, x1: b.x0 }
  return z < 0 ? { ...b, parts: undefined, z0: b.z0 - deep, z1: b.z0 } : { ...b, parts: undefined, z0: b.z1, z1: b.z1 + deep }
}

/** The strip people and carts go along: down the middle of a street or a yard. */
export function lane(set: Setting): [number, number] | null {
  if (set.kind !== 'street' || set.deck) return null
  if (set.docks) return [0.2, 2.2]
  const half = Math.min(1.5, set.half * 0.3)
  return [-half, half]
}

/** The ground before a street's door, as far as someone coming out with their arms full needs it. */
const doorstep = (set: Setting, d: Box): Box => (d.x0 < -set.half + 0.01 ? { ...d, x1: d.x1 + 0.9 } : d.x1 > set.half - 0.01 ? { ...d, x0: d.x0 - 0.9 } : d)

/** How far goods are from a wall, a house or something else they can be put against. */
function outInTheOpen(set: Setting, b: Box, others: Stood[]): number {
  const wall = (q: Box): number => Math.max(0, Math.min(...[set.half - q.x1, set.docks ? Infinity : q.x0 + set.half, set.kind === 'room' ? set.deep - q.z1 : Infinity]))
  // A second row of goods may stand before the first.
  const rows = others.filter((o) => GOODS.has(o.it.p.part) && !o.it.host && gap(b, o.b) < 0.4 && wall(o.b) < 0.5).map((o) => gap(b, o.b) + 0.3)
  return Math.max(0, Math.min(set.kind === 'open' ? Infinity : wall(b), ...rows, ...others.filter((o) => FIXED.has(o.it.p.part)).map((o) => gap(b, o.b) + 0.3)))
}

export type Sense = 'no room' | 'in the lane' | 'in the open' | 'apart' | 'at a door'

/** `by`: the thing that can't be used, or (`mine`) the one that stands before this one. */
interface Senseless {
  what: Sense
  much: number
  by?: Item
  mine?: boolean
}

/** What is senseless about a thing standing where it does, with how much of it there is. */
export function senseless(set: Setting, site: Site, me: Stood, others: Stood[]): Senseless[] {
  const { it, b } = me
  const k = it.p.part
  const out: Senseless[] = []
  if (it.host || it.built || (it.e ?? 0) > 0) return out
  const mine = roomFor(set, it, b)
  for (const o of others) {
    if (o.it === it || o.it.host || o.it.built) continue
    const theirs = roomOf(set, o)
    if (it.tie?.to === o.it.p.part || o.it.tie?.to === k) continue
    const inIts = theirs && !TOGETHER.has(k) ? shared(b, theirs) / ground(theirs) : 0
    const inMine = mine && !TOGETHER.has(o.it.p.part) ? shared(o.b, mine) / ground(mine) : 0
    if (inIts > 0.02) out.push({ what: 'no room', much: inIts, by: o.it })
    if (inMine > 0.02) out.push({ what: 'no room', much: inMine, by: o.it, mine: true })
  }
  if (onPurpose(it)) return out
  const way = lane(set)
  // What is wider than the ground beside the way can't help it.
  if (way && !ON_THE_WAY.has(k) && b.x1 - b.x0 < set.half - way[1] - 0.2) {
    const over = Math.min(b.x1, way[1]) - Math.max(b.x0, way[0])
    if (over > 0.05) out.push({ what: 'in the lane', much: Math.min(1, over / (way[1] - way[0])) })
  }
  if (set.kind !== 'open' && !mayBlock(it) && !ON_THE_WAY.has(k))
    for (const d of site.doorways ?? []) if (set.kind === 'room' ? shared(b, d) > 0.1 : d.z0 < 14 && shared(b, doorstep(set, d)) > 0.02) out.push({ what: 'at a door', much: 1 })
  if (GOODS.has(k)) {
    if (set.kind !== 'open') {
      const off = outInTheOpen(set, b, others)
      if (off > 0.35) out.push({ what: 'in the open', much: off - 0.35 })
    }
    const kin = others.filter((o) => o.it !== it && o.it.p === it.p)
    if (kin.length) {
      const far = Math.min(...kin.map((o) => gap(b, o.b)))
      if (far > 0.35) out.push({ what: 'apart', much: far - 0.35 })
    }
  }
  return out
}

/** Bad enough to put right; less than this nobody minds. */
export const minds = (x: Senseless): boolean => x.much > { 'no room': 0.25, 'in the lane': 0.12, 'at a door': 0, 'in the open': 0.75, apart: 1.25 }[x.what]

/** What a spot costs by common sense; about 2.5 is too much for what the app itself sets out. */
export function senseCost(set: Setting, site: Site, me: Stood, others: Stood[]): number {
  return senseless(set, site, me, others).reduce((c, x) => c + { 'no room': 2.6 + 3 * x.much, 'in the lane': 3 + 2 * x.much, 'at a door': 3.5, 'in the open': 0.3 + Math.min(3, x.much * 1.5), apart: 0.5 + Math.min(4, x.much * 1.5) }[x.what], 0)
}

/** Where it makes sense for goods to stand: against the walls, and close to more of the same. No chance in it, so other spots stay as they were. */
export function goodSpots(set: Setting, it: Item, others: Stood[], from: number, to: number): [number, number][] {
  if ((!GOODS.has(it.p.part) && !(ALONG.has(it.p.part) && set.kind === 'street')) || onPurpose(it) || set.kind === 'open') return []
  const out: [number, number][] = []
  const sign = it.X < 0 ? -1 : 1
  // Its size as it is turned there, by the wall.
  const at = sign * (set.half - 0.6)
  const there = boxOf(set, it, at, from)
  const foot = { x0: there.x0 - at, x1: there.x1 - at, z0: there.z0 - from, z1: there.z1 - from }
  for (const { it: o, b } of others) if (o.p === it.p) for (const f of [0.08, 0.25]) for (const [X, z] of [[b.x0 - f - foot.x1, o.z], [b.x1 + f - foot.x0, o.z], [o.X, b.z0 - f - foot.z1], [o.X, b.z1 + f - foot.z0]]) out.push([X, z])
  if (set.docks && sign < 0) return out
  const X = sign * (set.half - (it.p.part === 'hitching-post' ? 0.45 : 0.18)) - (sign < 0 ? foot.x0 : foot.x1)
  for (let z = from - foot.z0; z <= to; z += 0.35) out.push([X, z])
  if (set.kind === 'room' && it.depth === 'back') for (let u = 0.1; u < 0.95; u += 0.08) out.push([sign * set.half * u, set.deep - 0.15 - foot.z1])
  return out
}

const TELL: Record<Sense, string> = { 'no room': 'takes the room needed to use the', 'in the lane': 'stands in the middle of the way', 'at a door': 'stands right before a door', 'in the open': 'stands out in the open, not by a wall', apart: 'stands apart from the others' }
/** In words, after the thing's name. */
export const senseText = (x: Senseless, name: (it: Item) => string): string => (x.mine ? `can't be used, for right before it stands the` : TELL[x.what] ) + (x.by ? ` ${name(x.by)}` : '')
