import { CARD_W, clamp } from './cardDraw'
import type { Course, Depth, Item, Setting, Side } from './cardTypes'

/**
 * Which way a river runs through open land, and how a bridge and its road cross it (2026-12-24). A bridge is seen from its
 * side, at a slant or from the road: the river always passes under it and the road always goes over it.
 */

type Spot = [number, number]
const PI = Math.PI
const Q = PI / 2
const deg = (d: number): number => (d / 180) * PI
const STEP = 0.7

/** Is any of this ground within r metres of a river's or a road's middle line? */
export function nearCourse(course: Course, b: { x0: number; x1: number; z0: number; z1: number }, r = course.half): boolean {
  return course.pts.some(([x, z]) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) < r)
}

/** The shorter way from one heading to another. */
const swing = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from))

/**
 * Walk from a spot: `straight` metres on, then bending toward `to` (radians, 0 is to the right and a quarter turn is away
 * from us), no sharper than a curve of `round` metres, until it is out of the picture. `sway` makes it wind.
 */
function walk(set: Setting, from: Spot, way: number, o: { straight: number; to: number; round: number; far: number; sway?: number; wide: number }): Spot[] {
  const pts: Spot[] = []
  let [x, z] = from
  for (let i = 1; i < 190; i++) {
    const s = i * STEP
    if (s > o.straight) {
      const most = STEP / o.round
      way += Math.max(-most, Math.min(most, swing(way, o.to + (o.sway ? Math.sin((s - o.straight) / 6) * o.sway : 0))))
    }
    x += Math.cos(way) * STEP
    z += Math.sin(way) * STEP
    if (z < 1.1 || z > o.far) break
    pts.push([x, z])
    if (Math.abs(x) > (CARD_W / 2 / set.cam.F) * z * 1.1 + o.wide + 3) break
  }
  return pts
}

const joined = (set: Setting, at: Spot, back: [way: number, o: Omit<Parameters<typeof walk>[3], 'wide'>], on: [way: number, o: Omit<Parameters<typeof walk>[3], 'wide'>], half: number): Course => ({
  half,
  pts: [...walk(set, at, back[0], { ...back[1], wide: half }).reverse(), at, ...walk(set, at, on[0], { ...on[1], wide: half })]
})

/** A river through a spot. `way` is where it comes from (away from us, or from the left); it leaves toward us or to the right. */
function river(set: Setting, at: Spot, way: number, half: number, straight: number, sway: number): Course {
  const flat = Math.abs(Math.sin(way)) < 0.45
  // Running away from us it bends off to one side before the woods, and toward us it passes us by.
  const left = Math.cos(way) < 0 ? 1 : -1
  const [far, near] = flat ? [way, way + PI] : [left > 0 ? PI - deg(8) : deg(8), left > 0 ? -deg(36) : PI + deg(36)]
  return joined(set, at, [way, { straight, to: far, round: 7.5, far: 34, sway }], [way + PI, { straight: straight * 0.7, to: near, round: 7, far: 34, sway: -sway }], half)
}

const MIDDLE: Record<Side, number> = { left: -1, centre: 0, right: 1 }

/** A river with no bridge: across the view, but never quite level; or away from us, when the GM says so. */
export function riverAlone(set: Setting, it: Item, near: number, far: number): Course {
  const [a, b] = it.spin ?? [0, 0]
  const away = it.turn !== undefined && Math.abs(Math.sin(it.turn * 2)) < 0.5 && Math.abs(Math.cos(it.turn)) > 0.5
  const half = ((far - near) / 2) * (away ? 0.8 : 0.92)
  if (away) {
    const side = MIDDLE[it.side] || Math.sign(a) || 1
    return river(set, [side * 4.5, 12], Q + side * deg(14), half, 2, 0.12)
  }
  const slant = it.turn !== undefined ? Math.sign(Math.sin(it.turn)) * deg(24) : Math.sign(a) * deg(5 + 13 * Math.abs(a))
  return river(set, [0, (near + far) / 2 + 0.5], PI - slant, half, 1, 0.1 + 0.12 * Math.abs(b))
}

export type View = 'side' | 'slant' | 'road'
/** From where we see a bridge: as the GM says, or by its own numbers; with a road in the scene more often from the road. */
export function viewOf(it: Item, road: boolean): View {
  if (it.turn !== undefined) {
    const off = Math.abs(Math.sin(it.turn))
    return off < 0.4 ? 'road' : off < 0.93 ? 'slant' : 'side'
  }
  const t = ((it.spin?.[0] ?? 0) + 1) / 2
  const [side, slant] = road ? [0.24, 0.7] : [0.36, 0.78]
  return t < side ? 'side' : t < slant ? 'slant' : 'road'
}

/** Put a bridge over its river: where it stands, how it is turned, and the ways of the water and the road. */
export function bridgeOver(set: Setting, br: Item, depth: Depth, view: View, site: { at?: (z: number) => number } = {}): { water: Course; road: Course } {
  const b = br.spin?.[1] ?? 0
  const step = { front: 0, middle: 1, back: 2 }[depth]
  const water = [3.5, 4.2, 4.8][step]
  const long = water + 4
  const lean = b < 0 ? -1 : 1
  // Its near end to the left, when it is said to face half left.
  const hand = br.turn !== undefined && view === 'slant' ? (Math.sin(br.turn) < 0 ? 1 : -1) : lean
  const turn = view === 'side' ? lean * deg(5 + 8 * Math.abs(b)) : view === 'slant' ? hand * deg(33 + 13 * Math.abs(b)) : site.at ? Q : Q + lean * deg(5 + 6 * Math.abs(b))
  const z = view === 'road' ? long + [3.4, 5, 10][step] : view === 'slant' ? [10, 12.5, 19][step] : [9.5, 12, 18][step]
  const wide = (CARD_W / 2 / set.cam.F) * z
  const x = site.at ? site.at(z) : view === 'road' ? MIDDLE[br.side] * 1.6 + (long + 1) * Math.cos(turn) + 0.3 : MIDDLE[br.side] * wide * 0.28
  ;[br.X, br.z, br.turn] = [x, z, turn]
  br.bridge = { long, water, low: view === 'road' }
  // The river, square to it.
  const across = turn + Q
  const wet = river(set, [x, z], view === 'road' ? turn + lean * deg(1) + Q : across, water, view === 'road' ? 5 : 3, view === 'road' ? 0.1 : 0.06)
  const away = view === 'road' ? Q : deg(66)
  const right = Math.cos(turn) >= 0
  // One end of the road goes on into the distance; the other comes out of the picture at our side.
  const [here, there] = turn > 0 ? [turn + PI, turn] : [turn, turn + PI]
  const off = right === turn > 0 ? 1 : -1
  const near = view === 'side' ? (Math.cos(here) < 0 ? PI + deg(16) : -deg(16)) : view === 'road' ? -Q : here
  const far = view === 'side' ? (Math.cos(there) < 0 ? PI - deg(14) : deg(14)) : off > 0 || view === 'road' ? away : PI - away
  return { water: wet, road: joined(set, [x, z], [here, { straight: long + 0.5, to: near, round: 8, far: 40 }], [there, { straight: long + 0.5, to: far, round: 9, far: 40, sway: 0.14 }], 1.5) }
}

/** Does the bridge stand between us and this spot (1), or this spot before the bridge (-1)? 0 when neither. */
export function pastBridge(br: Item, X: number, z: number): -1 | 0 | 1 {
  const long = br.bridge?.long ?? 8
  const [cs, sn] = [Math.cos(br.turn ?? 0), Math.sin(br.turn ?? 0)]
  let hit = Infinity
  // Where the line from us through the spot meets either side of it.
  for (const w of [-1.8, 1.8]) {
    const [ox, oz] = [br.X - sn * w, br.z + cs * w]
    const cross = X * sn - z * cs
    if (Math.abs(cross) < 1e-6) continue
    const t = (ox * sn - oz * cs) / cross
    const u = (t * X - ox) * cs + (t * z - oz) * sn
    if (t > 0 && Math.abs(u) < long + 0.6) hit = Math.min(hit, t)
  }
  return hit === Infinity ? 0 : hit < 1 ? 1 : -1
}

// ---------------------------------------------------------------- what a bridge is

export const kindOf = (it: Item): 'stone' | 'timber' | 'rope' => (/rope|hanging/.test(it.p.style ?? '') ? 'rope' : /timber|wood|plank|log/.test(it.p.style ?? '') ? 'timber' : 'stone')
export const sizeOf = (it: Item): { long: number; water: number; low: boolean } => it.bridge ?? { long: 8, water: 4, low: false }

/** How high its road is at u. */
export function deck(it: Item): (u: number) => number {
  const { long, water, low } = sizeOf(it)
  const kind = kindOf(it)
  if (kind === 'stone') return (u) => (low ? 1.45 : 2.75) * Math.max(0, 1 - (u / long) ** 2) ** 1.25
  const top = low ? 1.1 : kind === 'rope' ? 1.9 : 1.75
  const flatTo = water + 0.6
  const ramp = (u: number): number => top * clamp((long - Math.abs(u)) / (long - flatTo), 0, 1)
  return kind === 'rope' ? (u) => ramp(u) - (Math.abs(u) < flatTo ? 0.62 * (low ? 0.6 : 1) * (1 - (u / flatTo) ** 2) : 0) : ramp
}
/** How high the middle of its road is: a cart can stand there. */
export const crownOf = (it: Item): number => deck(it)(0)
