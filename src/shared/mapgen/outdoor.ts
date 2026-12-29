/**
 * Outdoor battlemaps. This file lays out the forest, road, village, camp and swamp; town.ts has the built-up places,
 * ship.ts the ships, wilds.ts the other open country. The ground is open; trees, boulders, hedges, palisades, cliffs
 * and building walls block sight.
 */
import { formatCell, parseCell } from '../grid'
import type { ObjectName } from '../mapObjects'
import type { Shape } from '../scene'
import { CellGrid, CORRIDOR, emitIndoor, type Room, type Side } from './cells'
import type { Box } from './building'
import { placeItem, furnish } from './dressing'
import { blob, distToPath, meander, pointInPoly, round2, strip, type P } from './outline'
import { Frame, furnishPlan, layPlan, placeFixture, type BuildingKind, type Feature, type Fixture, type PlanRoom } from './plans'
import type { Rng } from './rng'
import { atSea } from './ship'
import { courtyard, docks, market, stand, street, whole } from './town'
import { BRIDGES, layBridge, type BridgeStyle } from '../bridges'
import { areaHas } from '../movement'
import { canyon, fields, hills, jungle, river, seabed, skyIslands, underdark, volcano } from './lands'
import { airship, arena, battlefield, gate } from './works'
import { bridge, desert, graveyard, mountain, sewer, shore, snowfield } from './wilds'

export const OUTDOOR_STYLES = ['forest', 'road', 'village', 'camp', 'swamp', 'mountain', 'street', 'market', 'docks', 'courtyard', 'ship', 'bridge', 'graveyard', 'sewer', 'shore', 'snowfield', 'desert', 'fields', 'hills', 'canyon', 'river', 'jungle', 'underdark', 'seabed', 'volcano', 'sky-islands', 'gate', 'arena', 'battlefield', 'airship'] as const
export type OutdoorStyle = (typeof OUTDOOR_STYLES)[number]
const LANDS = { fields, hills, canyon, river, jungle, underdark, seabed, volcano, 'sky-islands': skyIslands }
/** Stone houses rather than timber. */
const STONE_BUILT = new Set<OutdoorStyle>(['docks', 'courtyard', 'graveyard', 'bridge'])

export interface OutdoorOptions {
  style: OutdoorStyle
  entrance: Side
  dressing: 'none' | 'light' | 'full'
  night: boolean
  lights: 'none' | 'few' | 'many'
  secret: 'none' | 'few' | 'some'
  locked: 'none' | 'some' | 'many'
  /** Snow lies on the ground. */
  snow?: boolean
  /** What a scene card of the same place shows. */
  features?: Feature[]
  /** Where the way up is, on a level below another (the sewers). */
  anchor?: { x: number; y: number }
}

export interface OutdoorLayout {
  background: string
  map: Shape[]
  rooms: Room[]
  entrance: { x: number; y: number }
  /** For checks: start of the walk. */
  start: { x: number; y: number }
  /** Dark whatever the hour (the sewers). */
  dark?: boolean
  /** The part of a ship that is hollow below. */
  hold?: Box
}

const edgePoint = (side: Side, cols: number, rows: number, rng: Rng): P => {
  const t = rng.range(0.3, 0.7)
  if (side === 'n') return [cols * t, 0]
  if (side === 's') return [cols * t, rows]
  if (side === 'w') return [0, rows * t]
  return [cols, rows * t]
}
const OPP: Record<Side, Side> = { n: 's', s: 'n', e: 'w', w: 'e' }
const ACROSS: Record<Side, Side[]> = { n: ['e', 'w'], s: ['e', 'w'], e: ['n', 's'], w: ['n', 's'] }

/** Points at even steps along a line. */
function along(pts: P[], step: number): P[] {
  const out: P[] = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]]
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step))
    for (let k = 1; k <= n; k++) out.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n])
  }
  return out
}

export class Out {
  map: Shape[] = []
  rooms: Room[] = []
  trunks: P[] = []
  /** Carpets and the like: over the floors of the buildings, under their furniture. */
  over: Shape[] = []
  constructor(
    readonly g: CellGrid,
    readonly rng: Rng,
    readonly o: OutdoorOptions
  ) {
    g.region.fill(CORRIDOR)
  }
  get cols(): number {
    return this.g.cols
  }
  get rows(): number {
    return this.g.rows
  }
  area(name: string, has: (x: number, y: number) => boolean, box?: Box): Room {
    let b = box
    if (!b) {
      let x0 = this.cols
      let y0 = this.rows
      let x1 = -1
      let y1 = -1
      for (let y = 0; y < this.rows; y++)
        for (let x = 0; x < this.cols; x++)
          if (has(x, y)) {
            x0 = Math.min(x0, x)
            y0 = Math.min(y0, y)
            x1 = Math.max(x1, x)
            y1 = Math.max(y1, y)
          }
      b = x1 < 0 ? { x0: 0, y0: 0, x1: 0, y1: 0 } : { x0, y0, x1, y1 }
    }
    const r: Room = { n: this.rooms.length + 1, name, ...b, contents: [], has }
    this.rooms.push(r)
    return r
  }
  /** Keep squares near a path clear of furniture. */
  clearAlong(path: P[], width: number): void {
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (distToPath(x + 0.5, y + 0.5, path) <= width / 2 + 0.2) this.g.keepClear.add(this.g.idx(x, y))
  }
  clearIn(poly: P[]): void {
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (pointInPoly(x + 0.5, y + 0.5, poly)) this.g.keepClear.add(this.g.idx(x, y))
  }
  markUsedIn(poly: P[]): void {
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (pointInPoly(x + 0.5, y + 0.5, poly)) this.g.used.add(this.g.idx(x, y))
  }
  /** Scatter things over a room's area (or anywhere free). */
  scatter(what: ObjectName, n: number, room?: Room, color?: string): number {
    const box = room ?? { x0: 0, y0: 0, x1: this.cols - 1, y1: this.rows - 1 }
    let placed = 0
    for (let k = 0; k < n; k++) {
      const sh = placeItem(this.g, box, { what, place: 'any', color }, this.rng, null)
      if (sh) {
        this.map.push(sh)
        placed++
      }
    }
    return placed
  }
  /** Trees as a loose wood: trunks kept apart, canopies may overlap. */
  trees(n: number, allowed: (x: number, y: number) => boolean, kinds: ObjectName[] = ['tree', 'tree', 'pine']): number {
    let placed = 0
    for (let k = 0; k < n * 6 && placed < n; k++) {
      const size = this.rng.chance(0.3) ? 3 : 2
      const x = this.rng.int(-1, this.cols - size + 1)
      const y = this.rng.int(-1, this.rows - size + 1)
      const cx = x + size / 2
      const cy = y + size / 2
      if (cx < 0.6 || cy < 0.6 || cx > this.cols - 0.6 || cy > this.rows - 0.6) continue
      const tx = Math.floor(cx)
      const ty = Math.floor(cy)
      if (!allowed(tx, ty) || !this.g.isFloor(tx, ty)) continue
      if (this.g.keepClear.has(this.g.idx(tx, ty)) || this.g.used.has(this.g.idx(tx, ty))) continue
      if (this.trunks.some(([px, py]) => Math.hypot(px - cx, py - cy) < 1.9)) continue
      if (x < 0 || y < 0) continue
      // Canopies don't hang over roofs.
      let roof = false
      for (let yy = y; yy < y + size && !roof; yy++) for (let xx = x; xx < x + size && !roof; xx++) if (this.g.get(xx, yy) > 0) roof = true
      if (roof) continue
      this.trunks.push([cx, cy])
      this.map.push({ type: 'object', cell: formatCell({ col: x, row: y }), what: this.rng.pick(kinds), w: size, h: size, ...(this.rng.chance(0.5) ? { rotate: this.rng.int(0, 3) * 90 } : {}) })
      placed++
    }
    return placed
  }
  poly(points: P[], kind: Shape['kind'], fill: string, note?: string): void {
    this.map.push({ type: 'polygon', points: points.map(round2), kind, fill, ...(note ? { note } : {}) })
  }
  /** Is this square (by the map) inside a box given as seen from the way in? */
  inFrame(F: Frame, x: number, y: number, u0: number, v0: number, u1: number, v1: number): boolean {
    const b = F.rect(u0, v0, u1, v1)
    return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1
  }
  idx(F: Frame, u: number, v: number): number {
    const c = F.cell(u, v)
    return this.g.idx(c.x, c.y)
  }
  /** Keep a box clear of furniture and houses. */
  keep(F: Frame, u0: number, v0: number, u1: number, v1: number): void {
    const b = F.rect(u0, v0, u1, v1)
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (this.g.inside(x, y)) this.g.keepClear.add(this.g.idx(x, y))
  }
  free(b: Box): boolean {
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (!this.g.inside(x, y) || this.g.used.has(this.g.idx(x, y)) || this.g.keepClear.has(this.g.idx(x, y))) return false
    return true
  }
  fixture(F: Frame, spec: PlanRoom, room: Room, fx: Fixture): Shape | null {
    return placeFixture(this.g, F, spec, room, fx, null)
  }
  /** The whole map seen from a side next to the way in. */
  turned(): Frame {
    return new Frame({ x0: 0, y0: 0, x1: this.cols - 1, y1: this.rows - 1 }, ACROSS[this.o.entrance][0])
  }
  /** A building with its rooms, walls, furniture and a door facing `face`. Returns its rooms, numbered for the key. */
  house(box: Box, kind: BuildingKind, face: Side, label: string): Room[] {
    const { g, rng, o } = this
    if (!g.inside(box.x0, box.y0) || !g.inside(box.x1, box.y1) || !this.free(box)) return []
    const laid = layPlan(g, box, kind, { front: face, first: this.rooms.length + 1 }, rng)
    if (!laid) return []
    // Some keep their street door locked.
    if (o.locked !== 'none' && kind !== 'inn' && rng.chance(o.locked === 'many' ? 0.6 : 0.2)) {
      const front = g.openings.find((op) => op.kind === 'door' && laid.rooms.some((r) => r.n === g.get(op.x, op.y)) && g.get(laid.step.x, laid.step.y) !== g.get(op.x, op.y) && Math.abs(op.x - laid.step.x) + Math.abs(op.y - laid.step.y) === 1)
      if (front) front.locked = true
    }
    if (g.inside(laid.step.x, laid.step.y)) g.keepClear.add(g.idx(laid.step.x, laid.step.y))
    for (const r of laid.rooms) {
      for (const s of furnishPlan(g, laid, r, rng, null, o.dressing, o.lights)) (s.type === 'rect' ? this.over : this.map).push(s)
      r.name = `${label}: ${r.name}`
      r.of = kind
      this.rooms.push(r)
    }
    for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) g.used.add(g.idx(x, y))
    return laid.rooms
  }
}

export function layOutdoor(g: CellGrid, o: OutdoorOptions, rng: Rng): OutdoorLayout {
  const out = new Out(g, rng, o)
  const { cols, rows } = g
  const a = edgePoint(o.entrance, cols, rows, rng)
  const b = edgePoint(OPP[o.entrance], cols, rows, rng)
  const entrance = { x: Math.min(cols - 1, Math.max(0, Math.floor(a[0] - (o.entrance === 'e' ? 0.5 : 0)))), y: Math.min(rows - 1, Math.max(0, Math.floor(a[1] - (o.entrance === 's' ? 0.5 : 0)))) }
  let background = 'grass'
  let begin: { x: number; y: number } | undefined
  let hold: Box | undefined
  const full = o.dressing === 'full' ? 1 : o.dressing === 'light' ? 0.55 : 0
  const area = cols * rows

  switch (o.style) {
    case 'forest': {
      background = rng.chance(0.5) ? 'leaves' : 'grass'
      const trail = meander(a, b, rng, 2, 1.4)
      const tw = rng.range(1.6, 2.4)
      const trailPoly = strip(trail, tw, rng, cols, rows)
      out.clearAlong(trail, tw + 0.6)
      const mid = trail[Math.floor(trail.length * rng.range(0.35, 0.65))]
      const clearing = blob(mid[0] + rng.range(-3, 3), mid[1] + rng.range(-3, 3), rng.range(3.5, 5.5), rng.range(3, 4.5), rng, cols, rows, 16)
      out.poly(clearing, 'floor', background === 'leaves' ? 'grass' : 'moss', 'The clearing')
      out.poly(trailPoly, 'floor', 'dirt', 'The trail')
      out.clearIn(clearing)
      let stream: P[] | null = null
      if (rng.chance(0.55)) {
        const [s1, s2] = ACROSS[o.entrance]
        stream = meander(edgePoint(s1, cols, rows, rng), edgePoint(s2, cols, rows, rng), rng, 2, 1.6)
        const sw = rng.range(1.4, 2.2)
        out.poly(strip(stream, sw, rng, cols, rows), 'water', 'water', 'A stream (shallow, difficult terrain)')
        out.clearAlong(stream, sw)
      }
      const trailRoom = out.area('the trail', (x, y) => distToPath(x + 0.5, y + 0.5, trail) <= tw / 2 + 0.3)
      trailRoom.contents.push('a dirt trail')
      const clearRoom = out.area('the clearing', (x, y) => pointInPoly(x + 0.5, y + 0.5, clearing))
      if (stream) {
        const st = stream
        out.area('the stream', (x, y) => distToPath(x + 0.5, y + 0.5, st) <= 1.2).contents.push('shallow running water')
      }
      const woods = out.area('the woods', (x, y) => !trailRoom.has!(x, y) && !clearRoom.has!(x, y))
      const n = Math.round((area / 13) * (0.6 + full * 0.5))
      const t = out.trees(n, (x, y) => woods.has!(x, y), ['tree', 'tree', 'pine', 'pine', 'dead-tree'])
      woods.contents.push(`${t} trees`)
      if (full) {
        woods.contents.push('undergrowth')
        out.scatter('bush', Math.round(area / 40 * full), woods)
        out.scatter('log', Math.round(2 * full), woods)
        out.scatter('boulder', rng.int(1, 3), woods)
        out.scatter('ferns', Math.round((area / 70) * full), woods)
        out.scatter('rocks', rng.int(0, 2), woods)
        if (rng.chance(0.5) && out.scatter('fallen-tree', 1, woods)) woods.contents.push('a fallen tree')
        if (rng.chance(0.2) && out.scatter('standing-stone', rng.int(1, 3), woods)) woods.contents.push('old standing stones')
        out.scatter('stump', rng.int(1, 3), woods)
        out.scatter('flowers', rng.int(1, 3), clearRoom)
        out.scatter('mushrooms', rng.int(0, 2), woods)
        if (rng.chance(0.4)) {
          out.scatter('campfire', 1, clearRoom)
          clearRoom.contents.push('a cold campfire')
        }
      }
      break
    }
    case 'road': {
      const road = meander(a, b, rng, 2.5, 0.9)
      const rw = rng.range(3, 4)
      out.poly(strip(road, rw, rng, cols, rows), 'floor', 'road', 'The road')
      out.clearAlong(road, rw + 0.6)
      const roadRoom = out.area('the road', (x, y) => distToPath(x + 0.5, y + 0.5, road) <= rw / 2 + 0.3)
      roadRoom.contents.push('a packed-earth road with cart ruts')
      // Hedges along part of each side, with gaps.
      for (const sideSign of [1, -1]) {
        if (!rng.chance(0.65)) continue
        const off = rw / 2 + rng.range(1.2, 2.2)
        const start = rng.int(0, Math.floor(road.length / 3))
        const end = rng.int(Math.floor((road.length * 2) / 3), road.length - 1)
        const line: P[] = []
        for (let i = start; i <= end; i++) {
          const p = road[i]
          const q = road[Math.min(road.length - 1, i + 1)]
          const r0 = road[Math.max(0, i - 1)]
          let dx = q[0] - r0[0]
          let dy = q[1] - r0[1]
          const l = Math.hypot(dx, dy) || 1
          dx /= l
          dy /= l
          line.push([p[0] - dy * off * sideSign, p[1] + dx * off * sideSign])
        }
        // Cut a gap or two (field gates).
        const cut = rng.int(2, Math.max(2, line.length - 3))
        const parts = [line.slice(0, cut), line.slice(cut + 1)].filter((p) => p.length >= 2)
        for (const pt of parts) out.map.push({ type: 'line', points: pt.map((p) => round2([Math.max(0, Math.min(cols, p[0])), Math.max(0, Math.min(rows, p[1]))])), kind: 'wall', style: 'hedge', width: 0.6, note: 'A hedge' })
      }
      let bridge = false
      if (rng.chance(0.5)) {
        const [s1, s2] = ACROSS[o.entrance]
        const stream = meander(edgePoint(s1, cols, rows, rng), edgePoint(s2, cols, rows, rng), rng, 2, 1.2)
        const sw = rng.range(2, 3)
        out.poly(strip(stream, sw, rng, cols, rows), 'water', 'water', 'A brook')
        // The hedges stop at its banks.
        out.map = out.map.flatMap((s): Shape[] => {
          if (s.type !== 'line' || s.style !== 'hedge') return [s]
          const runs: P[][] = [[]]
          for (const p of along(s.points as P[], 0.5)) {
            if (distToPath(p[0], p[1], stream) < sw / 2 + 0.8) runs.push([])
            else runs[runs.length - 1].push(p)
          }
          return runs.filter((r) => r.length > 3).map((r) => ({ ...s, points: r.filter((_, i) => i % 3 === 0 || i === r.length - 1).map(round2) }))
        })
        // A bridge where road and brook cross.
        let best: [number, number, number] = [0, 0, Infinity]
        for (const p of road) {
          const d = distToPath(p[0], p[1], stream)
          if (d < best[2]) best = [p[0], p[1], d]
        }
        if (best[2] < 2) {
          const bx = Math.floor(best[0])
          const by = Math.floor(best[1])
          const horizRoad = o.entrance === 'e' || o.entrance === 'w'
          const half = Math.ceil(rw / 2)
          const from = horizRoad ? formatCell({ col: Math.max(0, bx - 2), row: Math.max(0, by - half + 1) }) : formatCell({ col: Math.max(0, bx - half + 1), row: Math.max(0, by - 2) })
          const to = horizRoad
            ? formatCell({ col: Math.min(cols - 1, bx + 2), row: Math.min(rows - 1, by + half - 1) })
            : formatCell({ col: Math.min(cols - 1, bx + half - 1), row: Math.min(rows - 1, by + 2) })
          const style = rng.pick<BridgeStyle>(['wood', 'wood', 'stone', 'stone', 'pontoon', 'log'])
          const name = BRIDGES[style].name
          const fc = parseCell(from)
          const laid = layBridge({ from, to: horizRoad ? formatCell({ col: parseCell(to).col, row: fc.row }) : formatCell({ col: fc.col, row: parseCell(to).row }), width: horizRoad ? parseCell(to).row - fc.row + 1 : parseCell(to).col - fc.col + 1, style, note: name }, { grid: { cols, rows }, map: out.map, background: 'grass' })
          out.map.push(...laid.deck, ...laid.rails)
          bridge = true
          out.area('the bridge', (x, y) => laid.deck.some((d) => areaHas(d, x + 0.5, y + 0.5))).contents.push(`a ${name.toLowerCase()} over the brook`)
        }
        out.clearAlong(stream, sw)
      }
      const fields = out.area('the verges and fields', (x, y) => !roadRoom.has!(x, y))
      out.trees(Math.round((area / 30) * (0.5 + full)), (x, y) => fields.has!(x, y))
      if (full) {
        out.scatter('bush', Math.round(area / 50), fields)
        out.scatter('boulder', rng.int(1, 3), fields)
        out.scatter('stone', rng.int(2, 5), fields)
        out.scatter('flowers', rng.int(1, 4), fields)
        if (out.scatter('signpost', 1, fields)) fields.contents.push('a signpost')
        if (rng.chance(0.5) && out.scatter(rng.pick(['cart', 'wagon'] as const), 1, fields)) fields.contents.push('an abandoned cart')
      }
      if (!bridge) roadRoom.contents.push('open country either side')
      break
    }
    case 'village': {
      const lane = meander(a, b, rng, 3, 0.6)
      const lw = rng.range(2.6, 3.4)
      out.poly(strip(lane, lw, rng, cols, rows), 'floor', 'road', 'The main lane')
      out.clearAlong(lane, lw + 0.4)
      const midp = lane[Math.floor(lane.length / 2)]
      const [s1, s2] = ACROSS[o.entrance]
      const cross = meander(edgePoint(s1, cols, rows, rng), midp, rng, 3, 0.5)
      if (rng.chance(0.7)) {
        out.poly(strip(cross, lw * 0.75, rng, cols, rows), 'floor', 'road', 'A side lane')
        out.clearAlong(cross, lw * 0.75 + 0.4)
      }
      const green = blob(midp[0] + rng.range(-4, 4), midp[1] + rng.range(-4, 4), rng.range(3, 4.5), rng.range(2.5, 3.5), rng, cols, rows, 14)
      out.poly(green, 'floor', 'moss', 'The village green')
      const greenRoom = out.area('the village green', (x, y) => pointInPoly(x + 0.5, y + 0.5, green))
      out.scatter('well', 1, greenRoom) && greenRoom.contents.push('a well')
      if (full) {
        const st = out.scatter('stall', rng.int(1, 3), greenRoom, rng.pick(['#7a2a2a', '#2a4a7a', '#7a6a2a']))
        if (st) greenRoom.contents.push(`${st} market stall${st > 1 ? 's' : ''}`)
      }
      out.clearIn(green)
      out.area('the lanes', (x, y) => distToPath(x + 0.5, y + 0.5, lane) <= lw / 2 + 0.3).contents.push('rutted lanes')
      // Buildings beside the lanes.
      const kinds = rng.shuffle<BuildingKind>(['inn', 'house', 'house', 'shop', 'smithy', 'temple', 'house', 'stable'])
      let made = 0
      const gardens: (() => void)[] = []
      const want = Math.max(2, Math.min(7, Math.round(area / 170)))
      for (let t = 0; t < 200 && made < want; t++) {
        const w = rng.int(5, 9)
        const h = rng.int(4, 7)
        const x0 = rng.int(1, cols - w - 1)
        const y0 = rng.int(1, rows - h - 1)
        const box = { x0, y0, x1: x0 + w - 1, y1: y0 + h - 1 }
        // Facing the lane: the side nearest it.
        const cx = x0 + w / 2
        const cy = y0 + h / 2
        const d = distToPath(cx, cy, lane)
        if (d > Math.max(w, h) / 2 + 4) continue
        // Leave a square of ground round each building.
        let clash = false
        for (let y = y0 - 1; y <= box.y1 + 1 && !clash; y++)
          for (let x = x0 - 1; x <= box.x1 + 1 && !clash; x++) {
            if (!g.inside(x, y)) continue
            const i = g.idx(x, y)
            if (g.used.has(i) || g.keepClear.has(i) || g.get(x, y) !== CORRIDOR) clash = true
          }
        if (clash) continue
        const sides: [Side, number][] = (['n', 's', 'e', 'w'] as Side[]).map((s) => {
          const px = s === 'w' ? x0 - 1 : s === 'e' ? box.x1 + 1 : cx
          const py = s === 'n' ? y0 - 1 : s === 's' ? box.y1 + 1 : cy
          return [s, distToPath(px, py, lane)]
        })
        sides.sort((p, q) => p[1] - q[1])
        const kind = kinds[made % kinds.length]
        const label = { inn: 'the inn', temple: 'the shrine', shop: 'a shop', smithy: 'the smithy', stable: 'a barn' }[kind as string] ?? 'a cottage'
        if (!out.house(box, kind, sides[0][0], label).length) continue
        made++
        // A fence round a garden on one side, sometimes.
        if (full && rng.chance(0.4)) {
          const gy = sides[0][0] === 'n' ? box.y1 + 1 : y0 - 3
          if (gy >= 1 && gy + 2 < rows) {
            const pts: P[] = [
              [x0, gy + (gy > y0 ? 0 : 2)],
              [x0, gy + (gy > y0 ? 2 : 0)],
              [box.x1 + 1, gy + (gy > y0 ? 2 : 0)],
              [box.x1 + 1, gy + (gy > y0 ? 0 : 2)]
            ]
            gardens.push(() => {
              // Not through a house or a lane that came later.
              for (let y = gy; y < gy + 2; y++) for (let x = x0; x <= box.x1; x++) if (g.get(x, y) !== CORRIDOR || g.keepClear.has(g.idx(x, y))) return
              out.map.push({ type: 'line', points: pts, kind: 'prop', style: 'fence', width: 0.15, note: 'A garden fence' })
            })
          }
        }
      }
      for (const lay of gardens) lay()
      const rest = out.area('around the houses', (x, y) => g.get(x, y) === CORRIDOR && !greenRoom.has!(x, y))
      out.trees(Math.round(area / 45 * (0.4 + full)), (x, y) => rest.has!(x, y), ['tree', 'tree', 'pine'])
      if (full) {
        out.scatter('barrel', rng.int(2, 4), rest)
        out.scatter('crate', rng.int(1, 3), rest)
        out.scatter('cart', rng.int(0, 1), rest)
        out.scatter('haystack', rng.int(0, 2), rest)
        out.scatter('hay-bale', rng.int(0, 2), rest)
        out.scatter('trough', rng.int(0, 1), rest)
        out.scatter('beehive', rng.int(0, 2), rest)
        out.scatter('wheelbarrow', rng.int(0, 1), rest)
        out.scatter('woodpile', rng.int(1, 2), rest)
        out.scatter('bush', rng.int(2, 5), rest)
        out.scatter('flowers', rng.int(1, 3), rest)
      }
      // Lanterns by the doors at night.
      if (o.night && o.lights !== 'none') {
        for (const op of g.openings.filter((p) => p.kind === 'door').slice(0, o.lights === 'many' ? 12 : 5)) {
          out.map.push({ type: 'light', cell: formatCell({ col: op.x, row: op.y }), bright: 10, dim: 15, color: '#ffc46b' })
        }
      }
      break
    }
    case 'camp': {
      background = rng.chance(0.5) ? 'grass' : 'leaves'
      const cx = cols / 2 + rng.range(-2, 2)
      const cy = rows / 2 + rng.range(-2, 2)
      const r = Math.min(cols, rows) * 0.34
      const ground = blob(cx, cy, r, r * 0.85, rng, cols, rows, 18)
      out.poly(ground, 'floor', 'dirt', 'The camp')
      const campRoom = out.area('the camp', (x, y) => pointInPoly(x + 0.5, y + 0.5, ground))
      // The fire in the middle.
      const fx = Math.floor(cx)
      const fy = Math.floor(cy)
      out.map.push({ type: 'object', cell: formatCell({ col: fx, row: fy }), what: 'campfire' })
      g.used.add(g.idx(fx, fy))
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g.keepClear.add(g.idx(fx + dx, fy + dy))
      if (o.lights !== 'none' || o.night) out.map.push({ type: 'light', cell: formatCell({ col: fx, row: fy }), bright: 20, dim: 20, color: '#ff9a3c' })
      campRoom.contents.push('a campfire in the middle')
      // The way in stays clear.
      const gate = meander(a, [cx, cy], rng, 2, 0.4)
      out.clearAlong(gate, 2.4)
      // Palisade with a gap at the gate.
      if (rng.chance(0.6)) {
        const ring: P[] = blob(cx, cy, r + 1.4, r * 0.85 + 1.4, rng, cols, rows, 22)
        let gi = 0
        let gd = Infinity
        ring.forEach((p, i) => {
          const d = Math.hypot(p[0] - a[0], p[1] - a[1])
          if (d < gd) {
            gd = d
            gi = i
          }
        })
        const pts: P[] = []
        for (let k = 1; k < ring.length; k++) pts.push(ring[(gi + k) % ring.length])
        out.map.push({ type: 'line', points: pts, kind: 'wall', style: 'palisade', width: 0.35, note: 'Palisade (gap at the gate)' })
        campRoom.contents.push('a palisade with a gate gap')
      }
      // Tents round the fire.
      const tents = rng.int(3, 6)
      let tentN = 0
      for (let k = 0; k < tents; k++) {
        const ang = (k / tents) * Math.PI * 2 + rng.range(-0.3, 0.3)
        const tx = Math.floor(cx + Math.cos(ang) * r * 0.6 - 1)
        const ty = Math.floor(cy + Math.sin(ang) * r * 0.55 - 1)
        let ok = true
        for (let y = ty; y < ty + 2; y++) for (let x = tx; x < tx + 2; x++) if (!g.inside(x, y) || g.used.has(g.idx(x, y)) || g.keepClear.has(g.idx(x, y))) ok = false
        if (!ok) continue
        for (let y = ty; y < ty + 2; y++) for (let x = tx; x < tx + 2; x++) g.used.add(g.idx(x, y))
        const deg = Math.round(((Math.atan2(cy - ty - 1, cx - tx - 1) * 180) / Math.PI + 90) / 90) * 90
        out.map.push({ type: 'object', cell: formatCell({ col: tx, row: ty }), what: 'tent', rotate: ((deg % 360) + 360) % 360, color: rng.pick(['#8a7a5a', '#6b5a3a', '#7a4a3a', '#5a6a4a']) })
        tentN++
      }
      campRoom.contents.push(`${tentN} tents`)
      if (full) {
        furnish(g, campRoom, { name: 'camp', items: [
          { what: 'barrel', place: 'any', n: [1, 3] },
          { what: 'crate', place: 'any', n: [1, 3] },
          { what: 'woodpile', place: 'any', n: [1, 1] },
          { what: 'weapon-rack', place: 'any', n: [0, 1] },
          { what: 'cart', place: 'any', n: [0, 1] },
          { what: 'log', place: 'any', n: [1, 2] }
        ] }, rng, null, o.dressing).forEach((s) => out.map.push(s))
      }
      const outside = out.area('outside the camp', (x, y) => !campRoom.has!(x, y))
      out.trees(Math.round(area / 18 * (0.5 + full)), (x, y) => outside.has!(x, y) && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r + 2.5)
      if (full) out.scatter('bush', rng.int(3, 7), outside)
      break
    }
    case 'swamp': {
      background = 'marsh'
      const walk = meander(a, b, rng, 2, 1.8)
      const ww = 1.3
      const pools = Math.round(area / 70)
      const poolPolys: P[][] = []
      for (let k = 0; k < pools * 3 && poolPolys.length < pools; k++) {
        const px = rng.range(2, cols - 2)
        const py = rng.range(2, rows - 2)
        if (distToPath(px, py, walk) < 3) continue
        const pl = blob(px, py, rng.range(1.5, 3.5), rng.range(1.2, 2.8), rng, cols, rows, 14)
        out.poly(pl, 'water', 'water#2f4a3a', 'Stagnant water, knee deep (difficult terrain)')
        poolPolys.push(pl)
        out.markUsedIn(pl)
      }
      out.poly(strip(walk, ww, rng, cols, rows), 'floor', 'planks', 'The boardwalk')
      out.clearAlong(walk, ww + 0.4)
      const walkRoom = out.area('the boardwalk', (x, y) => distToPath(x + 0.5, y + 0.5, walk) <= ww / 2 + 0.3)
      walkRoom.contents.push('a rotting boardwalk')
      out.area('the pools', (x, y) => poolPolys.some((p) => pointInPoly(x + 0.5, y + 0.5, p))).contents.push(`${poolPolys.length} pools of black water`)
      // A hummock with a hut.
      const bog = out.area('the bog', (x, y) => !walkRoom.has!(x, y) && !poolPolys.some((p) => pointInPoly(x + 0.5, y + 0.5, p)))
      if (rng.chance(0.6)) {
        for (let t = 0; t < 60; t++) {
          const w = rng.int(4, 6)
          const h = rng.int(4, 5)
          const x0 = rng.int(2, cols - w - 2)
          const y0 = rng.int(2, rows - h - 2)
          const d = distToPath(x0 + w / 2, y0 + h / 2, walk)
          if (d > 6 || d < 3) continue
          const hum = blob(x0 + w / 2, y0 + h / 2, w / 2 + 1.5, h / 2 + 1.5, rng, cols, rows, 12)
          let ok = true
          for (let y = y0 - 1; y <= y0 + h && ok; y++) for (let x = x0 - 1; x <= x0 + w && ok; x++) if (!g.inside(x, y) || g.used.has(g.idx(x, y)) || g.keepClear.has(g.idx(x, y))) ok = false
          if (!ok) continue
          out.poly(hum, 'floor', 'mud', 'A hummock')
          const face: Side = (['n', 's', 'e', 'w'] as Side[]).sort(
            (p, q) =>
              distToPath(p === 'w' ? x0 - 1 : p === 'e' ? x0 + w : x0 + w / 2, p === 'n' ? y0 - 1 : p === 's' ? y0 + h : y0 + h / 2, walk) -
              distToPath(q === 'w' ? x0 - 1 : q === 'e' ? x0 + w : x0 + w / 2, q === 'n' ? y0 - 1 : q === 's' ? y0 + h : y0 + h / 2, walk)
          )[0]
          out.house({ x0, y0, x1: x0 + w - 1, y1: y0 + h - 1 }, 'house', face, 'a stilt hut')
          break
        }
      }
      out.trees(Math.round(area / 30 * (0.5 + full)), (x, y) => bog.has!(x, y), ['dead-tree', 'dead-tree', 'tree'])
      if (full) {
        out.scatter('reeds', Math.round(area / 25), bog)
        out.scatter('log', rng.int(1, 3), bog)
        out.scatter('ferns', rng.int(1, 4), bog)
        if (rng.chance(0.5)) out.scatter('fallen-tree', 1, bog)
        out.scatter('stump', rng.int(1, 3), bog)
        out.scatter('mushrooms', rng.int(1, 3), bog)
        bog.contents.push('reeds, rotten logs and dead trees')
      }
      break
    }
    case 'street':
      background = street(out)
      break
    case 'market':
      background = market(out)
      break
    case 'docks':
      background = docks(out)
      break
    case 'courtyard':
      background = courtyard(out)
      break
    case 'bridge':
      background = bridge(out)
      break
    case 'graveyard':
      background = graveyard(out)
      break
    case 'shore':
      background = shore(out)
      break
    case 'snowfield':
      background = snowfield(out)
      break
    case 'desert':
      background = desert(out)
      break
    case 'mountain':
      background = mountain(out)
      break
    case 'fields':
    case 'hills':
    case 'canyon':
    case 'river':
    case 'jungle':
    case 'underdark':
    case 'seabed':
    case 'volcano':
    case 'sky-islands':
      background = LANDS[o.style](out)
      break
    case 'gate':
      background = gate(out)
      break
    case 'arena':
      background = arena(out)
      break
    case 'battlefield':
      background = battlefield(out)
      break
    case 'airship':
    case 'ship': {
      const ship = o.style === 'airship' ? airship(out) : atSea(out)
      background = ship.background
      begin = ship.start
      hold = ship.hold
      break
    }
    case 'sewer': {
      const s = sewer(out)
      background = s.background
      begin = s.start
      break
    }
  }
  const frame = whole(out)
  if (FROM_EDGE.has(o.style)) begin ??= wayIn(out, frame)
  // What the scene card of this place shows and the map doesn't have yet.
  if (o.dressing !== 'none')
    for (const f of o.features ?? []) {
      if (out.map.some((s) => s.type === 'object' && s.what === f.what)) continue
      const u = frame.w * (f.side === 'left' ? 0.25 : f.side === 'right' ? 0.75 : 0.5)
      const v = frame.d * (f.depth === 'front' ? 0.25 : f.depth === 'middle' ? 0.5 : 0.75)
      for (let k = 0; k < Math.min(6, f.count ?? 1); k++) stand(out, frame, f.what, Math.floor(u), Math.floor(v), { near: 8, color: f.color })
    }
  if (o.snow) snowOver(out)
  // Building walls only (outdoor ground has no walls at the map edge).
  const only = (x: number, y: number, side: Side): boolean => {
    const [dx, dy] = side === 'n' ? [0, -1] : side === 's' ? [0, 1] : side === 'w' ? [-1, 0] : [1, 0]
    return g.get(x, y) > 0 || (g.inside(x + dx, y + dy) && g.get(x + dx, y + dy) > 0)
  }
  const roomsInBuildings = out.rooms.filter((r) => !r.has)
  if (roomsInBuildings.length || g.openings.length) {
    const indoor = emitIndoor(g, roomsInBuildings, { floor: STONE_BUILT.has(o.style) ? 'flagstone' : o.style === 'sewer' ? 'stone' : 'planks', corridor: 'stone', wallStyle: STONE_BUILT.has(o.style) || o.style === 'sewer' ? 'wall' : 'timber', wallFill: o.style === 'sewer' ? 'brick' : undefined, wallWidth: 0.3 }, o.style === 'sewer' ? {} : { only, floors: 'rooms' })
    // Floors first (under the furniture already placed), then walls and doors.
    const floors = [...indoor.filter((s) => s.type === 'rect'), ...out.over]
    const rest = indoor.filter((s) => s.type !== 'rect')
    // In the sewers the water lies on the tunnel floor; everywhere else the houses stand on the ground.
    if (o.style === 'sewer') out.map.unshift(...floors)
    else out.map.push(...floors)
    out.map.push(...rest)
  }
  // Draw order: ground shapes, then objects, then walls, doors and lights.
  const rank = (s: Shape): number => (s.type === 'polygon' || s.type === 'rect' ? 0 : s.type === 'object' ? 1 : s.type === 'line' && s.kind !== 'wall' ? 2 : 3)
  const map = out.map.map((s, i) => [s, i] as const).sort((p, q) => rank(p[0]) - rank(q[0]) || p[1] - q[1]).map((p) => p[0])
  const start = begin ?? entrance
  return { background: o.snow && SNOWED.has(background) ? 'snow' : background, map, rooms: out.rooms, entrance: start, start, dark: o.style === 'sewer' || o.style === 'underdark', hold }
}

/** Laid out from the way in, so the party starts by the middle of that edge. In some, on the ground of the first area. */
const FROM_EDGE = new Set<OutdoorStyle>(['street', 'market', 'docks', 'courtyard', 'bridge', 'graveyard', 'shore', 'snowfield', 'desert', 'mountain', 'fields', 'hills', 'canyon', 'river', 'jungle', 'underdark', 'seabed', 'volcano', 'sky-islands', 'gate', 'arena', 'battlefield'])
const IN_FIRST = new Set<OutdoorStyle>(['street', 'docks', 'courtyard', 'shore', 'snowfield', 'mountain', 'fields', 'hills', 'canyon', 'jungle', 'sky-islands', 'gate', 'arena', 'battlefield'])
function wayIn(out: Out, F: Frame): { x: number; y: number } {
  const first = IN_FIRST.has(out.o.style) ? out.rooms[0] : null
  let best = F.cell(Math.floor(F.w / 2), 0)
  let score = Infinity
  for (let v = 0; v < F.d; v++)
    for (let u = 0; u < F.w; u++) {
      const c = F.cell(u, v)
      const i = out.g.idx(c.x, c.y)
      if (out.g.get(c.x, c.y) > 0 || (first && !first.has?.(c.x, c.y)) || out.g.used.has(i) || out.g.blocked.has(i)) continue
      const n = v * 4 + Math.abs(u + 0.5 - F.w / 2)
      if (n < score) {
        score = n
        best = c
      }
    }
  return best
}

/** Ground that snow covers; paving is swept or trodden, water and floors indoors are not touched. */
const SNOWED = new Set(['grass', 'leaves', 'moss', 'dirt', 'sand', 'mud', 'marsh', 'road'])
function snowOver(out: Out): void {
  for (const s of out.map) {
    if ((s.type !== 'polygon' && s.type !== 'rect') || !s.fill || s.kind === 'water') continue
    if (s.fill === 'road' || s.fill === 'dirt' || s.fill === 'gravel') s.fill = '#c4ccd4'
    else if (SNOWED.has(s.fill)) s.fill = 'snow'
  }
}
