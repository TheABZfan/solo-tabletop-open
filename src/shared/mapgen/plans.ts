/**
 * Building plans (2026-12-22): what an inn, a temple or a keep is laid out like, rather than a box split at random.
 * Every plan is written once, as seen from its front door: `u` runs from left to right, `v` from the front wall to the
 * back. A Frame turns that to face any side of the map. The main room is always the one behind the front door, and
 * every other room opens off it (or off the entrance hall), so nobody walks through a bedroom to reach the kitchen.
 */
import { formatCell } from '../grid'
import { objectDef, type ObjectName } from '../mapObjects'
import type { Shape } from '../scene'
import type { Box } from './building'
import { CellGrid, inRoom, type Room, type Side } from './cells'
import { furnish, lightRoom, PURPOSES, type Purpose } from './dressing'
import type { Rng } from './rng'

export const BUILDING_KINDS = ['inn', 'house', 'temple', 'keep', 'shop', 'manor', 'smithy', 'warehouse', 'barracks', 'stable', 'tower', 'prison', 'library', 'mill', 'bathhouse', 'theatre', 'guildhall'] as const
/** The parts of a ship are laid out the same way, but aren't asked for by name. */
export type BuildingKind = (typeof BUILDING_KINDS)[number] | 'cabin' | 'hold'

export type Rel = 'front' | 'back' | 'left' | 'right'
/** Clockwise from the front, looking at a front door in the south wall. */
const TURN: Record<Side, Record<Rel, Side>> = {
  s: { front: 's', back: 'n', left: 'w', right: 'e' },
  n: { front: 'n', back: 's', left: 'e', right: 'w' },
  w: { front: 'w', back: 'e', left: 'n', right: 's' },
  e: { front: 'e', back: 'w', left: 's', right: 'n' }
}
const ROT: Record<Side, number> = { n: 0, e: 90, s: 180, w: 270 }

/** A box on the map seen from its front side. */
export class Frame {
  readonly w: number
  readonly d: number
  constructor(
    readonly box: Box,
    readonly front: Side
  ) {
    const bw = box.x1 - box.x0 + 1
    const bh = box.y1 - box.y0 + 1
    const upright = front === 's' || front === 'n'
    this.w = upright ? bw : bh
    this.d = upright ? bh : bw
  }
  /** A grid corner, in squares. */
  corner(u: number, v: number): [number, number] {
    const { x0, y0, x1, y1 } = this.box
    if (this.front === 's') return [x0 + u, y1 + 1 - v]
    if (this.front === 'n') return [x1 + 1 - u, y0 + v]
    if (this.front === 'w') return [x0 + v, y0 + u]
    return [x1 + 1 - v, y1 + 1 - u]
  }
  cell(u: number, v: number): { x: number; y: number } {
    const [x, y] = this.corner(u + 0.5, v + 0.5)
    return { x: Math.floor(x), y: Math.floor(y) }
  }
  /** A square of the grid, as seen from the front. */
  local(x: number, y: number): { u: number; v: number } {
    const { x0, y0, x1, y1 } = this.box
    if (this.front === 's') return { u: x - x0, v: y1 - y }
    if (this.front === 'n') return { u: x1 - x, v: y - y0 }
    if (this.front === 'w') return { u: y - y0, v: x - x0 }
    return { u: y1 - y, v: x1 - x }
  }
  side(r: Rel): Side {
    return TURN[this.front][r]
  }
  rect(u0: number, v0: number, u1: number, v1: number): Box {
    const a = this.cell(u0, v0)
    const b = this.cell(u1, v1)
    return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) }
  }
}

/** One thing in its place. `back` is the wall (or direction) its back is turned to. */
export interface Fixture {
  what: ObjectName
  u: number
  v: number
  back?: Rel
  /** Length along its long side, when not the usual one. */
  long?: number
  color?: string
  /** Look for the nearest free spot instead of giving up. */
  near?: boolean
  /** Left out when the GM asks for light dressing. */
  extra?: boolean
  light?: { bright: number; dim: number; color: string }
}

export interface PlanRoom {
  u0: number
  v0: number
  u1: number
  v1: number
  purpose: Purpose
  /** Set out by hand; the purpose's own items are then left out. */
  fixed?: Fixture[]
  floor?: string
  /** Fences and the like, as corners. */
  lines?: { points: [number, number][]; style: 'fence' | 'railing' }[]
  /** Patches of other flooring. */
  patches?: { u0: number; v0: number; u1: number; v1: number; fill: string; note?: string }[]
}

interface PlanDoor {
  u: number
  v: number
  side: Rel
  kind?: 'door' | 'arch'
  /** Someone's own room or a strongroom: may be locked. */
  priv?: boolean
  /** Could be hidden behind a panel. */
  hide?: boolean
}

export interface Plan {
  rooms: PlanRoom[]
  /** The first (or first two, side by side) lead outside. */
  doors: PlanDoor[]
}

/** Something a scene card shows, where it shows it (as seen from the door). */
export interface Feature {
  what: ObjectName
  side: 'left' | 'centre' | 'right'
  depth: 'front' | 'middle' | 'back'
  count?: number
  color?: string
}

const P = (kind: string, name: string): Purpose => PURPOSES[kind].find((p) => p.name === name)!

/** Cut a length into parts of about `want` squares, none under `min`. */
function cut(length: number, want: number, min: number, rng: Rng): number[] {
  const n = Math.max(1, Math.min(Math.floor(length / min), Math.round(length / want)))
  const parts = Array.from({ length: n }, () => Math.floor(length / n))
  for (let left = length - parts.reduce((a, b) => a + b, 0); left > 0; left--) parts[rng.int(0, n - 1)]++
  return parts
}

interface HallOptions {
  /** Rooms behind the main room, in order from the left. */
  back: Purpose[]
  /** Rooms down the sides. */
  wings: Purpose[]
  /** Both sides get a wing, the same width (a temple, a keep). */
  even?: boolean
  /** Rooms either side of an entrance hall. */
  gate?: { hall: Purpose; sides: Purpose[] }
  /** How deep the back rooms are, as a share of the whole. */
  backShare?: number
  /** Widest the main room gets before a second wing is added. */
  widest: number
  hide?: (p: Purpose) => boolean
  open?: (p: Purpose) => boolean
  wideDoor?: boolean
  few?: boolean
}

/**
 * The plan nearly every building shares: a main room in the middle, rooms behind it and down its sides, each with its
 * own door onto it. `main` sets the main room out once its size is known.
 */
function hallPlan(W: number, D: number, main: (w: number, d: number, at: { door: number; backDoors: number[] }) => Omit<PlanRoom, 'u0' | 'v0' | 'u1' | 'v1'>, o: HallOptions, rng: Rng): Plan {
  const rooms: PlanRoom[] = []
  const doors: PlanDoor[] = []
  const gateD = o.gate && W >= 12 && D >= 13 ? (D >= 17 ? 4 : 3) : 0
  const backD = o.back.length && D - gateD >= 7 && !(o.few && D < 9) ? Math.max(3, Math.min(5, Math.round((D - gateD) * (o.backShare ?? 0.3)))) : 0
  const wingW = Math.max(3, Math.min(5, Math.round(W * 0.23)))
  let left = 0
  let right = 0
  if (o.wings.length) {
    if (o.even) left = right = W >= 13 ? wingW : 0
    else if (W - wingW * 2 >= 7 && W > o.widest) left = right = wingW
    else if (W >= 8) {
      if (rng.chance(0.5)) left = wingW
      else right = wingW
    }
  }
  const hu0 = left
  const hu1 = W - 1 - right
  const hv0 = gateD
  const hv1 = D - 1 - backD
  const hw = hu1 - hu0 + 1
  const hd = hv1 - hv0 + 1
  const mid = Math.floor((hu0 + hu1) / 2)
  // The way in.
  const wide = (o.wideDoor && hw >= 4) || (o.even && hw % 2 === 0 && hw >= 6)
  const fronts = wide ? [mid, mid + 1] : [mid]
  for (const u of fronts) doors.push({ u, v: 0, side: 'front' })
  // Rooms behind.
  const backDoors: number[] = []
  const behind: PlanRoom[] = []
  if (backD) {
    let u = hu0
    const parts = cut(hw, 5, 3, rng).slice(0, 6)
    parts.forEach((n, i) => {
      const p = o.back[i % o.back.length]
      behind.push({ u0: u, v0: hv1 + 1, u1: u + n - 1, v1: D - 1, purpose: p })
      const at = parts.length === 1 ? (o.even ? Math.max(hu0, mid - 2) : mid) : u + Math.floor(n / 2)
      backDoors.push(at - hu0)
      doors.push({ u: at, v: hv1, side: 'back', priv: !o.open?.(p), hide: o.hide?.(p) })
      u += n
    })
  }
  rooms.push({ u0: hu0, v0: hv0, u1: hu1, v1: hv1, ...main(hw, hd, { door: mid - hu0, backDoors }) })
  rooms.push(...behind)
  // Down the sides. A room beside the entrance hall opens onto that.
  let k = 0
  const wing = (side: 'left' | 'right', width: number): void => {
    if (!width) return
    const from = gateD ? gateD : 0
    let v = from
    // As many as reach the main room with a wall of their own.
    let want = o.even ? 5 : 4
    let parts = cut(D - from, want, 3, rng)
    while (parts.length > 1 && D - parts[parts.length - 1] > hv1) parts = cut(D - from, ++want, 3, rng)
    for (const n of parts) {
      const p = o.wings[k++ % o.wings.length]
      const u0 = side === 'left' ? 0 : W - width
      rooms.push({ u0, v0: v, u1: u0 + width - 1, v1: v + n - 1, purpose: p })
      const at = Math.floor((v + Math.min(v + n - 1, hv1)) / 2)
      doors.push({ u: side === 'left' ? hu0 : hu1, v: at, side, priv: !o.open?.(p), hide: o.hide?.(p) })
      v += n
    }
  }
  wing('left', left)
  wing('right', right)
  if (gateD && o.gate) {
    const half = wide ? 1 : 2
    const a = mid - (wide ? 1 : half)
    const b = mid + (wide ? 2 : half)
    rooms.push({ u0: a, v0: 0, u1: b, v1: gateD - 1, purpose: o.gate.hall })
    for (const u of fronts) doors.push({ u, v: gateD - 1, side: 'back', kind: 'arch' })
    rooms.push({ u0: 0, v0: 0, u1: a - 1, v1: gateD - 1, purpose: o.gate.sides[0] })
    doors.push({ u: a, v: Math.floor(gateD / 2), side: 'left', priv: false })
    rooms.push({ u0: b + 1, v0: 0, u1: W - 1, v1: gateD - 1, purpose: o.gate.sides[1 % o.gate.sides.length] })
    doors.push({ u: b, v: Math.floor(gateD / 2), side: 'right', priv: false })
  }
  return { rooms, doors }
}

const FIRE = { bright: 15, dim: 15, color: '#ff9a3c' }
const CANDLE = { bright: 10, dim: 10, color: '#ffd27a' }

/** Tables in rows with seats round them, leaving the way from the door to the back open. */
function tables(w: number, v0: number, v1: number, aisle: number, rng: Rng, skip: (u: number, v: number) => boolean = () => false): Fixture[] {
  const out: Fixture[] = []
  // Counted outwards from the aisle, so both sides fill up.
  const us = Array.from({ length: Math.ceil(w / 3) }, (_, i) => [aisle - 3 - i * 3, aisle + 3 + i * 3]).flat().filter((u) => u >= 1 && u <= w - 2)
  for (let v = v0 + 1; v <= v1; v += 3)
    for (const u of us) {
      if (skip(u, v) || rng.chance(0.1)) continue
      out.push({ what: 'round-table', u, v })
      const seats: [number, number, Rel][] = [
        [u - 1, v, 'left'],
        [u + 1, v, 'right'],
        [u, v - 1, 'front'],
        [u, v + 1, 'back']
      ]
      for (const [su, sv, back] of seats) if (rng.chance(0.75)) out.push({ what: 'chair', u: su, v: sv, back, extra: true })
    }
  return out
}

const PLANS: Record<BuildingKind, (W: number, D: number, rng: Rng) => Plan> = {
  inn: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const purpose = P('inn', 'common room')
        const barLeft = rng.chance(0.5)
        const long = Math.max(2, Math.min(6, Math.floor(w * 0.45)))
        const bu = barLeft ? 0 : w - long
        const fire: Rel = barLeft ? 'right' : 'left'
        const roomy = d >= 6
        const fixed: Fixture[] = [
          // The bar stands out from the back wall, with room behind it for the innkeeper.
          { what: 'counter', u: bu, v: roomy ? d - 3 : d - 1, long, back: 'back' },
          { what: 'hearth', u: fire === 'right' ? w - 1 : 0, v: Math.max(1, Math.floor(d / 2) - 1), back: fire, light: FIRE, near: true },
          { what: 'barrel', u: barLeft ? 0 : w - 1, v: d - 1, near: true },
          { what: 'barrel', u: barLeft ? 1 : w - 2, v: d - 1, near: true, extra: true }
        ]
        if (roomy) fixed.push({ what: 'shelf', u: barLeft ? 2 : w - 4, v: d - 1, back: 'back', near: true })
        fixed.push(...tables(w, 0, roomy ? d - 4 : d - 2, at.door, rng, (u) => (fire === 'right' ? u >= w - 2 && w < 9 : u <= 1 && w < 9)))
        return { purpose, fixed }
      },
      {
        back: [P('inn', 'kitchen'), P('inn', 'storeroom'), P('inn', 'pantry')],
        wings: [P('inn', 'guest room'), P('inn', 'guest room'), P('inn', "innkeeper's room"), P('inn', 'guest room'), P('inn', 'private dining room'), P('inn', 'guest room')],
        widest: 14,
        open: (p) => p.name === 'kitchen' || p.name === 'private dining room',
        hide: (p) => p.name === 'storeroom'
      },
      rng
    ),
  temple: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const purpose = P('temple', 'nave')
        const cu = at.door
        const evenW = w % 2 === 0
        const fixed: Fixture[] = [{ what: 'altar', u: evenW ? cu : cu - 0, v: d - 2, back: 'back', near: true, light: CANDLE }]
        const statue = w >= 5
        if (statue) fixed.push({ what: 'statue', u: evenW ? cu - 2 : cu - 2, v: d - 1, back: 'back', near: true }, { what: 'statue', u: evenW ? cu + 3 : cu + 2, v: d - 1, back: 'back', near: true, extra: true })
        fixed.push({ what: 'brazier', u: 0, v: d - 2, light: FIRE, near: true }, { what: 'brazier', u: w - 1, v: d - 2, light: FIRE, near: true })
        // Pillars down both sides, seats between them and the aisle.
        const pillars = w >= 8
        const inner = pillars ? 2 : 0
        if (pillars) for (let v = 2; v <= d - 4; v += 3) fixed.push({ what: 'pillar', u: 1, v }, { what: 'pillar', u: w - 2, v })
        const l1 = cu - 1
        const r0 = evenW ? cu + 2 : cu + 1
        for (let v = 2; v <= d - 5; v += 2) {
          const n = l1 - inner + 1
          if (n >= 1) fixed.push({ what: 'pew', u: inner, v, back: 'front', long: n }, { what: 'pew', u: r0, v, back: 'front', long: n })
        }
        const patches = [
          { u0: Math.max(0, cu - 2), v0: d - 2, u1: Math.min(w - 1, evenW ? cu + 3 : cu + 2), v1: d - 1, fill: 'stone', note: 'The altar steps' },
          { u0: cu, v0: 0, u1: evenW ? cu + 1 : cu, v1: d - 3, fill: '#5a2226', note: 'A long red carpet' }
        ]
        return { purpose, fixed, patches: d >= 6 ? patches : [] }
      },
      {
        back: D >= 15 ? [P('temple', 'reliquary'), P('temple', 'vestry')] : [],
        wings: [P('temple', 'vestry'), P('temple', "priest's cell"), P('temple', 'side chapel'), P('temple', 'library'), P('temple', "priest's cell"), P('temple', 'refectory')],
        even: true,
        backShare: 0.22,
        widest: 12,
        open: (p) => p.name === 'side chapel' || p.name === 'refectory',
        hide: (p) => p.name === 'reliquary'
      },
      rng
    ),
  keep: (W, D, rng) => greatHall(W, D, rng, 'keep'),
  manor: (W, D, rng) => greatHall(W, D, rng, 'manor'),
  house: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const fire: Rel = rng.chance(0.5) ? 'left' : 'right'
        const tu = Math.max(0, Math.floor(w / 2) - 1)
        const tv = Math.max(1, Math.floor(d / 2))
        const fixed: Fixture[] = [
          { what: 'hearth', u: fire === 'left' ? 0 : w - 1, v: Math.max(0, Math.floor(d / 2) - 1), back: fire, light: FIRE, near: true },
          { what: 'table', u: tu, v: tv, near: true },
          { what: 'chair', u: tu, v: tv - 1, back: 'front', extra: true },
          { what: 'chair', u: tu + 1, v: tv + 1, back: 'back', extra: true },
          { what: 'shelf', u: Math.max(0, at.door - 3), v: d - 1, back: 'back', near: true },
          { what: 'barrel', u: fire === 'left' ? w - 1 : 0, v: d - 1, near: true },
          { what: 'woodpile', u: fire === 'left' ? 0 : w - 1, v: Math.max(0, Math.floor(d / 2) + 2), back: fire, near: true, extra: true }
        ]
        if (w >= 7 && d >= 6) fixed.push({ what: 'bench', u: fire === 'left' ? 2 : w - 3, v: Math.max(0, Math.floor(d / 2) - 1), back: fire === 'left' ? 'right' : 'left', near: true, extra: true }, { what: 'chest', u: fire === 'left' ? w - 1 : 0, v: 0, back: 'front', near: true, extra: true })
        // A one-roomed cottage sleeps by the wall.
        if (W < 8) fixed.push({ what: 'bed', u: fire === 'left' ? w - 1 : 0, v: Math.max(0, d - 2), back: 'back', near: true }, { what: 'chest', u: 0, v: 0, near: true, back: 'left' })
        return { purpose: P('house', 'main room'), fixed }
      },
      { back: [P('house', 'pantry'), P('house', 'workshop')], wings: [P('house', 'bedroom'), P('house', 'bedroom'), P('house', 'workshop')], widest: 16, few: true, open: (p) => p.name === 'pantry' || p.name === 'workshop' },
      rng
    ),
  shop: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d) => {
        const fixed: Fixture[] = []
        const gap = rng.chance(0.5) ? 0 : w - 1
        const cv = d >= 5 ? d - 2 : d - 1
        fixed.push({ what: 'counter', u: gap === 0 ? 1 : 0, v: cv, long: Math.max(2, Math.min(8, w - 1)), back: 'back', light: CANDLE })
        for (let v = 0; v + 1 < cv; v += 2) fixed.push({ what: 'shelf', u: 0, v, back: 'left' }, { what: 'shelf', u: w - 1, v, back: 'right' })
        // Goods set out on a table and in crates down the middle.
        if (w >= 6 && d >= 6) fixed.push({ what: 'table', u: 2, v: 2 }, { what: 'crate', u: w - 3, v: 2 }, { what: 'crate', u: w - 3, v: 3, extra: true })
        return { purpose: P('shop', 'shop floor'), fixed }
      },
      { back: [P('shop', 'back room'), P('shop', 'back room')], wings: [P('shop', "owner's room"), P('shop', 'back room')], widest: 14, few: true, hide: (p) => p.name === 'back room' },
      rng
    ),
  smithy: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d) => {
        const cu = Math.floor(w / 2)
        return {
          purpose: P('smithy', 'forge'),
          floor: 'cobble',
          fixed: [
            { what: 'hearth', u: Math.max(0, cu - 1), v: d - 1, back: 'back', light: { bright: 20, dim: 20, color: '#ff7a2c' }, near: true },
            { what: 'anvil', u: cu, v: Math.max(1, d - 3), near: true },
            { what: 'barrel', u: Math.min(w - 1, cu + 1), v: Math.max(1, d - 3), near: true },
            { what: 'weapon-rack', u: 0, v: 1, back: 'left', near: true },
            { what: 'table', u: w - 1, v: 1, back: 'right', near: true },
            { what: 'woodpile', u: 0, v: d - 1, back: 'back', near: true, extra: true },
            { what: 'crate', u: w - 1, v: d - 1, near: true, extra: true },
            { what: 'crate', u: w - 2, v: d - 1, near: true, extra: true },
            ...(w >= 8 ? ([{ what: 'weapon-rack', u: w - 1, v: d - 3, back: 'right', near: true }, { what: 'cart', u: 1, v: 1, back: 'back', near: true, extra: true }] as Fixture[]) : [])
          ]
        }
      },
      { back: [P('smithy', 'store of iron and coal')], wings: [P('smithy', "smith's room")], widest: 16, few: true, wideDoor: true, open: (p) => p.name !== "smith's room" },
      rng
    ),
  warehouse: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const fixed: Fixture[] = []
        // Goods in rows, with lanes a cart can pass.
        for (let u = 0; u < w; u++) {
          if (u % 4 === 2 || u % 4 === 3 || Math.abs(u - at.door) < 2 || u === at.door + 2) continue
          for (let v = 1; v < d - 1; v++) if (v % 5 !== 4 && rng.chance(0.72)) fixed.push({ what: rng.pick(['crate', 'crate', 'crate', 'barrel', 'barrel', 'sacks'] as const), u, v, extra: rng.chance(0.4) })
        }
        fixed.push({ what: 'cart', u: at.door, v: Math.max(1, d - 3), near: true })
        return { purpose: P('warehouse', 'warehouse floor'), fixed }
      },
      { back: [], wings: [P('warehouse', "clerk's office"), P('warehouse', 'strongroom'), P('warehouse', "watchman's room")], widest: 40, wideDoor: true, open: (p) => p.name === "clerk's office", hide: (p) => p.name === 'strongroom' },
      rng
    ),
  barracks: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d) => {
        const fixed: Fixture[] = []
        for (let v = 1; v < d; v += 2) {
          fixed.push({ what: 'bunk-bed', u: 0, v, back: 'left', near: true }, { what: 'bunk-bed', u: w - 2, v, back: 'right', near: true })
          if (w >= 8) fixed.push({ what: 'chest', u: 2, v, extra: true }, { what: 'chest', u: w - 3, v, extra: true })
        }
        if (w >= 8) for (let v = 2; v < d - 2; v += 4) fixed.push({ what: 'table', u: Math.floor(w / 2) - 1, v, back: 'left' })
        return { purpose: P('barracks', 'bunk room'), fixed }
      },
      { back: [P('barracks', 'mess'), P('barracks', 'armoury')], wings: [P('barracks', "captain's room"), P('barracks', 'store'), P('barracks', 'lock-up')], widest: 14, open: (p) => p.name === 'mess' },
      rng
    ),
  // One room to a floor: what it is for is upstairs.
  tower: (W, D) => ({
    rooms: [
      {
        u0: 0,
        v0: 0,
        u1: W - 1,
        v1: D - 1,
        purpose: P('tower', 'entry'),
        fixed: [
          { what: 'round-table', u: Math.floor(W / 2) + 1, v: Math.floor(D / 2), near: true, light: CANDLE },
          { what: 'chair', u: Math.floor(W / 2) + 2, v: Math.floor(D / 2), back: 'right', near: true, extra: true },
          { what: 'weapon-rack', u: W - 1, v: 1, back: 'right', near: true },
          { what: 'barrel', u: W - 1, v: D - 1, near: true },
          { what: 'crate', u: W - 2, v: D - 1, near: true, extra: true }
        ]
      }
    ],
    doors: [{ u: Math.floor(W / 2), v: 0, side: 'front' }]
  }),
  prison: (W, D, rng) => {
    // The guards' room in front, then a passage with cells down both sides.
    const cu = Math.floor(W / 2)
    const [a, b] = [cu - 1, cu]
    const front = D >= 12 ? 5 : 4
    const back = D - front >= 11 ? 3 : 0
    const rooms: PlanRoom[] = [
      { u0: 0, v0: 0, u1: W - 1, v1: front - 1, purpose: P('prison', 'guard room') },
      { u0: a, v0: front, u1: b, v1: D - 1 - back, purpose: P('prison', 'passage') }
    ]
    const doors: PlanDoor[] = [{ u: a, v: 0, side: 'front' }, { u: a, v: front - 1, side: 'back', priv: true }]
    for (const side of ['left', 'right'] as const) {
      let v = front
      for (const n of cut(D - front - back, 3, 2, rng)) {
        rooms.push({ u0: side === 'left' ? 0 : b + 1, v0: v, u1: side === 'left' ? a - 1 : W - 1, v1: v + n - 1, purpose: P('prison', 'cell') })
        doors.push({ u: side === 'left' ? a : b, v: v + Math.floor((n - 1) / 2), side, priv: true })
        v += n
      }
    }
    if (back) {
      rooms.push({ u0: 0, v0: D - back, u1: W - 1, v1: D - 1, purpose: P('prison', 'questioning room') })
      doors.push({ u: b, v: D - back - 1, side: 'back', priv: true })
    }
    return { rooms, doors }
  },
  library: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const fixed: Fixture[] = []
        // Shelves in rows with aisles between, a reading table by the door.
        for (let v = Math.min(3, d - 3); v < d - 1; v += 3)
          for (const [from, to] of [[1, at.door - 2], [at.door + 2, w - 2]] as const) if (to - from >= 1) fixed.push({ what: 'bookcase', u: from, v, back: 'back', long: Math.min(6, to - from + 1) })
        for (const u of [0, w - 1]) fixed.push({ what: 'desk', u, v: 1, back: u ? 'right' : 'left', near: true, light: CANDLE }, { what: 'chair', u: u ? w - 2 : 1, v: 1, back: u ? 'left' : 'right', near: true, extra: true })
        fixed.push({ what: 'lectern', u: at.door, v: d - 1, back: 'back', near: true }, { what: 'orb', u: at.door + 1, v: Math.max(1, d - 3), near: true, extra: true })
        return { purpose: P('library', 'stacks'), fixed, patches: [{ u0: at.door, v0: 0, u1: at.door, v1: d - 2, fill: '#2f4a3a', note: 'A long green carpet' }] }
      },
      { back: [P('library', "librarian's study"), P('library', 'locked archive')], wings: [P('library', 'reading room'), P('library', 'copying room'), P('library', 'map room')], widest: 16, open: (p) => p.name !== 'locked archive', hide: (p) => p.name === 'locked archive' },
      rng
    ),
  mill: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d) => {
        const [cu, cv] = [Math.floor(w / 2), Math.floor(d / 2)]
        const fixed: Fixture[] = [
          { what: 'gears', u: Math.max(0, cu - 1), v: cv, near: true },
          { what: 'grindstone', u: cu + 1, v: cv, near: true },
          { what: 'sacks', u: 0, v: d - 1, near: true },
          { what: 'sacks', u: 1, v: d - 1, near: true },
          { what: 'sacks', u: 0, v: d - 2, near: true, extra: true },
          { what: 'barrel', u: w - 1, v: d - 1, near: true },
          { what: 'wheelbarrow', u: w - 1, v: 1, near: true, extra: true },
          { what: 'ladder', u: w - 1, v: Math.max(0, cv - 1), back: 'right', near: true }
        ]
        return { purpose: P('mill', 'grinding floor'), fixed }
      },
      { back: [P('mill', 'grain store')], wings: [P('mill', "miller's room")], widest: 14, few: true, open: (p) => p.name === 'grain store' },
      rng
    ),
  bathhouse: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d) => {
        const m = w >= 8 && d >= 8 ? 2 : 1
        const fixed: Fixture[] = [{ what: 'statue', u: Math.floor(w / 2), v: d - 1, back: 'back', near: true }]
        for (const u of [0, w - 1]) for (let v = 1; v < d; v += 3) fixed.push({ what: v % 2 ? 'bench' : 'potted-plant', u, v, back: u ? 'right' : 'left', near: true, extra: v > 4 })
        return { purpose: P('bathhouse', 'great bath'), floor: 'mosaic', fixed, patches: [{ u0: m, v0: m, u1: w - 1 - m, v1: d - 1 - m, fill: 'water#4fa0a8', note: 'The hot pool, shallow at the edge' }] }
      },
      { back: [P('bathhouse', 'furnace room'), P('bathhouse', 'cold plunge')], wings: [P('bathhouse', 'changing room'), P('bathhouse', 'steam room'), P('bathhouse', 'massage room')], widest: 16, open: () => true },
      rng
    ),
  theatre: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const stage = Math.max(3, Math.round(d * 0.3))
        const fixed: Fixture[] = []
        for (let v = 2; v < d - stage - 1; v += 2) for (const [from, to] of [[0, at.door - 1], [at.door + 1, w - 1]] as const) if (to - from >= 1) fixed.push({ what: 'pew', u: from, v, back: 'front', long: to - from + 1 })
        fixed.push({ what: 'harp', u: 1, v: d - 1, near: true, extra: true }, { what: 'throne', u: at.door, v: d - 2, back: 'back', near: true, extra: true }, { what: 'screen', u: w - 2, v: d - 1, near: true, extra: true })
        for (const u of [0, w - 1]) fixed.push({ what: 'candelabra', u, v: d - stage, near: true, light: CANDLE })
        return { purpose: P('theatre', 'auditorium'), fixed, patches: [{ u0: 0, v0: d - stage, u1: w - 1, v1: d - 1, fill: 'pale-wood', note: 'The stage' }, { u0: at.door, v0: 0, u1: at.door, v1: d - stage - 1, fill: 'carpet', note: 'The aisle' }] }
      },
      { back: [P('theatre', 'dressing room'), P('theatre', 'props store')], wings: [P('theatre', 'foyer bar'), P('theatre', 'private box')], widest: 20, open: () => true },
      rng
    ),
  guildhall: (W, D, rng) =>
    hallPlan(
      W,
      D,
      (w, d, at) => {
        const fixed: Fixture[] = [{ what: 'counter', u: w >= 8 ? 1 : 0, v: d - 3, long: Math.max(2, Math.min(7, w - 3)), back: 'back', light: CANDLE }, { what: 'shelf', u: 1, v: d - 1, back: 'back', near: true }, { what: 'shelf', u: w - 3, v: d - 1, back: 'back', near: true }, { what: 'banner', u: 0, v: 1, back: 'left', near: true }, { what: 'banner', u: w - 1, v: 1, back: 'right', near: true }]
        fixed.push(...tables(w, 0, d - 5, at.door, rng))
        return { purpose: P('guildhall', 'members\' hall'), fixed }
      },
      { back: [P('guildhall', "guildmaster's office"), P('guildhall', 'strongroom'), P('guildhall', 'records room')], wings: [P('guildhall', 'meeting room'), P('guildhall', 'workshop'), P('guildhall', 'store')], widest: 14, open: (p) => p.name === 'meeting room' || p.name === 'workshop', hide: (p) => p.name === 'strongroom' },
      rng
    ),
  cabin: (W, D) => ({
    rooms: [
      {
        u0: 0,
        v0: 0,
        u1: W - 1,
        v1: D - 1,
        purpose: P('ship', "captain's cabin"),
        fixed: [
          { what: 'bed', u: 0, v: D - 1, back: 'back', near: true },
          { what: 'chest', u: W - 1, v: D - 1, back: 'back', near: true },
          { what: 'desk', u: Math.max(1, W - 3), v: 1, near: true, light: CANDLE },
          { what: 'chair', u: Math.max(1, W - 3), v: 0, back: 'front', near: true, extra: true }
        ]
      }
    ],
    doors: [{ u: Math.floor(W / 2), v: 0, side: 'front' }]
  }),
  hold: (W, D, rng) => {
    // Bulkheads across her, a door through each: stores aft, cargo amidships, the crew forward.
    const n = D >= 15 ? 3 : 2
    const aft = Math.max(3, Math.round(D * 0.25))
    const fore = n === 3 ? Math.max(4, Math.round(D * 0.3)) : 0
    const cu = Math.floor(W / 2)
    const cargo: Fixture[] = []
    for (let u = 0; u < W; u++) for (let v = 1; v < D - aft - fore - 1; v++) if (Math.abs(u - cu) > 0 && v % 4 !== 3 && rng.chance(0.6)) cargo.push({ what: rng.chance(0.6) ? 'crate' : 'barrel', u, v, extra: rng.chance(0.4) })
    const rooms: PlanRoom[] = [{ u0: 0, v0: aft, u1: W - 1, v1: D - 1 - fore, purpose: P('ship', 'cargo hold'), fixed: cargo }, { u0: 0, v0: 0, u1: W - 1, v1: aft - 1, purpose: P('ship', 'galley and stores') }]
    const doors: PlanDoor[] = [{ u: Math.max(0, cu - 2), v: aft - 1, side: 'back', priv: false }]
    if (fore) {
      rooms.push({ u0: 0, v0: D - fore, u1: W - 1, v1: D - 1, purpose: P('ship', "crew's quarters") })
      doors.push({ u: Math.max(0, cu - 2), v: D - fore - 1, side: 'back', priv: false })
    }
    return { rooms, doors }
  },
  stable: (W, D, rng) => {
    const mid = Math.floor(W / 2) - 1
    const stall = 3
    const lines: PlanRoom['lines'] = []
    const fixed: Fixture[] = []
    const deep = Math.max(2, mid - 1)
    for (let v = 0; v + stall <= D; v += stall) {
      if (v) lines.push({ points: [[0, v], [deep, v]], style: 'fence' }, { points: [[W - deep, v], [W, v]], style: 'fence' })
      for (const u of [0, W - 1]) fixed.push(rng.chance(0.7) ? { what: 'haystack', u, v: v + 1 } : { what: 'barrel', u, v: v + 1 })
      // Horses stand in some of the stalls, heads to the manger.
      if (deep >= 3) for (const u of [1, W - 3]) if (rng.chance(0.55)) fixed.push({ what: 'horse', u, v: v + 1, extra: true, back: u === 1 ? 'left' : 'right' })
    }
    fixed.push({ what: 'barrel', u: mid, v: D - 1, near: true }, { what: 'crate', u: mid + 1, v: D - 1, near: true, extra: true })
    return { rooms: [{ u0: 0, v0: 0, u1: W - 1, v1: D - 1, purpose: P('stable', 'stalls'), floor: 'dirt', fixed, lines }], doors: [{ u: mid, v: 0, side: 'front' }, ...(W >= 5 ? [{ u: mid + 1, v: 0, side: 'front' } as PlanDoor] : [])] }
  }
}

/** A keep or a manor: an entrance hall, a great hall with the high table at the far end, and the household round it. */
function greatHall(W: number, D: number, rng: Rng, kind: 'keep' | 'manor'): Plan {
  const keep = kind === 'keep'
  return hallPlan(
    W,
    D,
    (w, d, at) => {
      const cu = at.door
      const fire: Rel = rng.chance(0.5) ? 'left' : 'right'
      const fixed: Fixture[] = [
        { what: 'throne', u: cu, v: d - 1, back: 'back', near: true },
        { what: 'table', u: Math.max(0, cu - 1), v: Math.max(1, d - 2), long: w >= 9 ? 4 : 2, near: true, light: CANDLE },
        { what: 'hearth', u: fire === 'left' ? 0 : w - 1, v: Math.floor(d / 2) - 1, back: fire, light: FIRE, near: true }
      ]
      // Long tables down the hall with benches both sides, an open way up the middle.
      const long = Math.min(4, d - 6)
      if (long >= 2)
        for (const u of w >= 11 ? [cu - 4, cu + 4] : w >= 7 ? [cu - 2, cu + 3] : []) {
          fixed.push({ what: 'table', u, v: 2, back: 'left', long })
          fixed.push({ what: 'bench', u: u - 1, v: 2, back: 'left', long, extra: true }, { what: 'bench', u: u + 1, v: 2, back: 'right', long, extra: true })
        }
      if (keep && w >= 12) for (let v = 2; v < d - 2; v += 4) fixed.push({ what: 'pillar', u: 1, v }, { what: 'pillar', u: w - 2, v })
      const patches = d >= 7 ? [{ u0: cu, v0: 0, u1: w % 2 === 0 ? cu + 1 : cu, v1: d - 4, fill: keep ? '#4a1c1c' : '#2f3a5a', note: 'A carpet' }] : []
      return { purpose: P(kind, 'great hall'), fixed, patches }
    },
    keep
      ? {
          back: [P('keep', "lord's chamber"), P('keep', 'armoury'), P('keep', 'strongroom')],
          wings: [P('keep', 'kitchen'), P('keep', 'guard room'), P('keep', 'store'), P('keep', 'chapel'), P('keep', 'barracks room'), P('keep', "steward's room")],
          gate: { hall: P('keep', 'entrance hall'), sides: [P('keep', 'guard post'), P('keep', 'guard post')] },
          even: true,
          widest: 14,
          open: (p) => ['kitchen', 'guard room', 'chapel', 'barracks room'].includes(p.name),
          hide: (p) => p.name === 'strongroom'
        }
      : {
          back: [P('manor', 'library'), P('manor', 'study'), P('manor', 'music room')],
          wings: [P('manor', 'kitchen'), P('manor', 'bedchamber'), P('manor', 'parlour'), P('manor', 'bedchamber'), P('manor', "servants' room"), P('manor', 'dining room')],
          gate: { hall: P('manor', 'entrance hall'), sides: [P('manor', 'cloakroom'), P('manor', 'parlour')] },
          even: true,
          widest: 14,
          open: (p) => ['kitchen', 'parlour', 'library', 'dining room', 'cloakroom', 'music room'].includes(p.name),
          hide: (p) => p.name === 'study'
        },
    rng
  )
}

/** Largest sensible size of each, across and deep: beyond it the rest of the map is yard. */
export const LARGEST: Record<BuildingKind, [number, number]> = {
  inn: [24, 18],
  temple: [21, 24],
  keep: [28, 24],
  manor: [28, 22],
  house: [15, 11],
  shop: [15, 11],
  smithy: [15, 11],
  warehouse: [26, 18],
  barracks: [22, 18],
  stable: [10, 18],
  tower: [8, 8],
  prison: [14, 20],
  library: [22, 18],
  mill: [12, 11],
  bathhouse: [22, 18],
  theatre: [20, 22],
  guildhall: [22, 18],
  cabin: [11, 6],
  hold: [11, 30]
}
/** Stone ones; the rest are timber. */
export const STONE = new Set<BuildingKind>(['temple', 'keep', 'warehouse', 'tower', 'prison', 'library', 'bathhouse'])

export interface Laid {
  kind: BuildingKind
  frame: Frame
  rooms: Room[]
  /** The square outside the front door. */
  step: { x: number; y: number }
  spec: Map<number, PlanRoom>
}

/** Put a plan onto the grid: rooms numbered from `first`, doors, the front door on `front`. Null when it can't fit. */
export function layPlan(
  g: CellGrid,
  box: Box,
  kind: BuildingKind,
  o: { front: Side; first: number; anchors?: { x: number; y: number; w: number; h: number }[]; openDoors?: boolean; features?: Feature[]; closedFront?: boolean },
  rng: Rng
): Laid | null {
  const frame = new Frame(box, o.front)
  let plan: Plan | null = null
  for (let t = 0; t < 12 && !plan; t++) {
    const p = PLANS[kind](frame.w, frame.d, rng.fork(t + 1))
    // Stairs from the floor above must land inside one room.
    const whole = (o.anchors ?? []).every((a) =>
      p.rooms.some((r) => {
        const b = frame.rect(r.u0, r.v0, r.u1, r.v1)
        return a.x >= b.x0 && a.y >= b.y0 && a.x + a.w - 1 <= b.x1 && a.y + a.h - 1 <= b.y1
      })
    )
    if (whole) plan = p
  }
  if (!plan) return null
  const rooms: Room[] = []
  const spec = new Map<number, PlanRoom>()
  plan.rooms.forEach((r, i) => {
    const n = o.first + i
    const b = frame.rect(r.u0, r.v0, r.u1, r.v1)
    g.fillRect(b.x0, b.y0, b.x1, b.y1, n)
    rooms.push({ n, name: r.purpose.name, ...b, contents: [], ...(r.floor ?? r.purpose.fill ? { fill: r.floor ?? r.purpose.fill } : {}) })
    spec.set(n, i === 0 && o.features?.length ? { ...r, fixed: asShown(r, o.features) } : r)
  })
  for (const a of o.anchors ?? []) for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) g.used.add(g.idx(x, y))
  for (const d of plan.doors) {
    if (d.side === 'front' && d.v === 0 && o.closedFront) continue
    const c = frame.cell(d.u, d.v)
    g.addOpening({ ...c, side: frame.side(d.side), kind: d.kind ?? 'door', priv: d.priv ?? false, hide: d.hide, ...(o.openDoors ? { open: true } : {}) })
  }
  const step = frame.cell(plan.doors[0].u, -1)
  return { kind, frame, rooms, step, spec }
}

/** The main room set out as the scene card shows it: the same things on the same sides, near and far. */
export function asShown(r: PlanRoom, features: Feature[]): Fixture[] {
  const w = r.u1 - r.u0 + 1
  const d = r.v1 - r.v0 + 1
  const out: Fixture[] = []
  const seats: Fixture[] = []
  for (const x of features) {
    const def = objectDef(x.what)
    const u = x.side === 'left' ? 0.2 : x.side === 'right' ? 0.8 : 0.5
    const v = x.depth === 'front' ? 0.2 : x.depth === 'middle' ? 0.5 : 0.85
    const wall: Rel | undefined = 'back' in def || x.what === 'counter' ? (x.side === 'centre' ? 'back' : x.side) : undefined
    for (let k = 0; k < Math.min(6, x.count ?? 1); k++) {
      const fu = wall === 'left' ? (x.what === 'counter' ? 1 : 0) : wall === 'right' ? w - 1 - (x.what === 'counter' ? 1 : 0) : Math.floor(u * (w - 1)) + (k % 3)
      const fv = wall === 'back' ? d - 1 - (x.what === 'counter' ? 2 : 0) : Math.floor(v * (d - 1)) + Math.floor(k / 3)
      out.push({ what: x.what, u: fu, v: Math.max(0, fv), back: wall, near: true, ...(x.color ? { color: x.color } : {}), ...(x.what === 'hearth' ? { light: FIRE } : x.what === 'altar' ? { light: CANDLE } : {}) })
      if (x.what === 'table' || x.what === 'round-table') seats.push({ what: 'chair', u: fu, v: Math.max(0, fv - 1), back: 'front', near: true, extra: true }, { what: 'chair', u: fu + 1, v: fv + 1, back: 'back', near: true, extra: true })
    }
  }
  return [...out, ...seats]
}

/** Stand one fixture in its room. Null when there is no place for it. */
export function placeFixture(g: CellGrid, frame: Frame, room: PlanRoom & { n?: number }, r: Room, fx: Fixture, check: { sx: number; sy: number } | null): Shape | null {
  const def = objectDef(fx.what)
  const back = fx.back ?? 'back'
  const across = back === 'back' || back === 'front'
  const w = fx.long ?? def.w
  const cu = Math.max(1, Math.ceil(across ? w : def.h))
  const cv = Math.max(1, Math.ceil(across ? def.h : w))
  const roomW = room.u1 - room.u0 + 1
  const roomD = room.v1 - room.v0 + 1
  const onWall = fx.back !== undefined && ('back' in def)
  const tryAt = (u: number, v: number): Shape | null => {
    // Keep the whole of it in the room, its back to the wall it was given.
    const pu = back === 'right' && onWall ? roomW - cu : Math.max(0, Math.min(roomW - cu, u))
    const pv = back === 'back' && onWall && v >= roomD - cv ? roomD - cv : Math.max(0, Math.min(roomD - cv, v))
    if (pu < 0 || pv < 0) return null
    const b = frame.rect(room.u0 + pu, room.v0 + pv, room.u0 + pu + cu - 1, room.v0 + pv + cv - 1)
    const squares: number[] = []
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        const i = g.idx(x, y)
        if (!g.inside(x, y) || !inRoom(g, r, x, y) || g.used.has(i) || g.keepClear.has(i)) return null
        squares.push(i)
      }
    if (def.blocks !== 'none') {
      for (const i of squares) g.blocked.add(i)
      if (check && !g.allReachable(check.sx, check.sy)) {
        for (const i of squares) g.blocked.delete(i)
        return null
      }
    }
    for (const i of squares) g.used.add(i)
    const rotate = ROT[frame.side(back)]
    return {
      type: 'object',
      cell: formatCell({ col: b.x0, row: b.y0 }),
      what: fx.what,
      ...(fx.long ? { w: fx.long } : {}),
      ...(rotate ? { rotate } : {}),
      ...(fx.color ? { color: fx.color } : {})
    }
  }
  const first = tryAt(fx.u, fx.v)
  if (first || !fx.near) return first
  // The nearest free place; something for a wall slides along that wall.
  const spots: [number, number, number][] = []
  for (let v = 0; v < roomD; v++)
    for (let u = 0; u < roomW; u++) {
      if (onWall && ((back === 'left' && u > 0) || (back === 'right' && u < roomW - 1) || (back === 'back' && v < roomD - 1) || (back === 'front' && v > 0))) continue
      spots.push([u, v, Math.hypot(u - fx.u, v - fx.v)])
    }
  spots.sort((a, b) => a[2] - b[2])
  for (const [u, v, far] of spots) {
    if (far > 9) break
    const sh = tryAt(u, v)
    if (sh) return sh
  }
  return null
}

/** Everything in one room of a laid plan: patches of floor, fences, furniture and lights. */
export function furnishPlan(g: CellGrid, laid: Laid, room: Room, rng: Rng, check: { sx: number; sy: number } | null, dressing: 'none' | 'light' | 'full', lights: 'none' | 'few' | 'many'): Shape[] {
  const spec = laid.spec.get(room.n)
  if (!spec) return []
  const { frame } = laid
  const out: Shape[] = []
  if (dressing !== 'none') {
    for (const p of spec.patches ?? []) {
      const b = frame.rect(spec.u0 + p.u0, spec.v0 + p.v0, spec.u0 + p.u1, spec.v0 + p.v1)
      out.push({ type: 'rect', from: formatCell({ col: b.x0, row: b.y0 }), to: formatCell({ col: b.x1, row: b.y1 }), kind: 'floor', fill: p.fill, ...(p.note ? { note: p.note } : {}) })
    }
    for (const l of spec.lines ?? []) out.push({ type: 'line', points: l.points.map(([u, v]) => frame.corner(spec.u0 + u, spec.v0 + v)), kind: 'prop', style: l.style, width: 0.15 })
  }
  if (!spec.fixed) {
    out.push(...lightRoom(g, room, spec.purpose, rng, lights))
    out.push(...furnish(g, room, spec.purpose, rng, check, dressing))
    return out
  }
  if (dressing === 'none') return out
  const count = new Map<string, number>()
  for (const fx of spec.fixed) {
    if (fx.extra && dressing === 'light') continue
    const sh = placeFixture(g, frame, spec, room, fx, check)
    if (!sh || sh.type !== 'object') continue
    out.push(sh)
    count.set(fx.what, (count.get(fx.what) ?? 0) + 1)
    if (fx.light && lights !== 'none') out.push({ type: 'light', cell: sh.cell, ...fx.light })
  }
  for (const [what, n] of count) room.contents.push(n > 1 ? `${n} × ${objectDef(what).about}` : objectDef(what).about)
  return out
}
