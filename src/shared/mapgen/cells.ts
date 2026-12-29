/**
 * The working grid a generator carves into, and turning it into a map recipe: floor rectangles,
 * long straight wall lines, doors and archways. Walls go on every edge between floor and rock and
 * between two different rooms, except where an opening was made.
 */
import { formatCell } from '../grid'
import type { Shape } from '../scene'
import type { BuildingKind } from './plans'
import type { Rng } from './rng'

export type Side = 'n' | 'e' | 's' | 'w'
export const SOLID = 0
export const CORRIDOR = -1

export interface Opening {
  /** The square on one side, and the side of it the opening is on. */
  x: number
  y: number
  side: Side
  kind: 'door' | 'arch' | 'secret'
  locked?: boolean
  open?: boolean
  /** In a planned building: whether it may be locked (someone's own room, a strongroom), or hidden. */
  priv?: boolean
  hide?: boolean
  /** What sort of door it became, for the key ("iron door"). */
  what?: string
}

export interface Room {
  /** 1-based room number (as used in the key). */
  n: number
  name: string
  x0: number
  y0: number
  x1: number
  y1: number
  /** What's in it (for the key). */
  contents: string[]
  /** Optional rooms may sit behind a secret door. */
  vault?: boolean
  /** The kind of building it is part of (its doors and windows go by it). */
  of?: BuildingKind
  /** Floor fill for this room (else the map's floor). */
  fill?: string
  /** Which squares belong to it, when that isn't "region equals n" (caves, outdoor areas). */
  has?: (x: number, y: number) => boolean
}

export const inRoom = (g: CellGrid, r: { n?: number; has?: (x: number, y: number) => boolean }, x: number, y: number): boolean =>
  r.has ? r.has(x, y) && g.isFloor(x, y) : g.get(x, y) === r.n

const DIRS: Record<Side, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }
export const OPPOSITE: Record<Side, Side> = { n: 's', s: 'n', e: 'w', w: 'e' }

export class CellGrid {
  /** 0 rock, >0 room number, -1 corridor or other open ground. */
  readonly region: Int16Array
  readonly openings: Opening[] = []
  /** Edges that are open even between different regions (e.g. map edge entrances). */
  private open = new Set<string>()
  /** Extra wall edges (e.g. fences between floor squares). */
  readonly extraWalls = new Set<string>()
  /** Squares taken by furniture. */
  readonly used = new Set<number>()
  /** Squares that must stay clear (doorways, paths). */
  readonly keepClear = new Set<number>()
  /** Squares where a sight-blocking object stands. */
  readonly blocked = new Set<number>()

  constructor(
    readonly cols: number,
    readonly rows: number
  ) {
    this.region = new Int16Array(cols * rows)
  }

  idx(x: number, y: number): number {
    return y * this.cols + x
  }
  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows
  }
  get(x: number, y: number): number {
    return this.inside(x, y) ? this.region[this.idx(x, y)] : SOLID
  }
  set(x: number, y: number, v: number): void {
    if (this.inside(x, y)) this.region[this.idx(x, y)] = v
  }
  isFloor(x: number, y: number): boolean {
    return this.get(x, y) !== SOLID
  }
  fillRect(x0: number, y0: number, x1: number, y1: number, v: number): void {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, v)
  }

  /** Key for the edge on `side` of square (x, y); both squares beside it give the same key. */
  static edgeKey(x: number, y: number, side: Side): string {
    if (side === 'n') return `h${x},${y}`
    if (side === 's') return `h${x},${y + 1}`
    if (side === 'w') return `v${x},${y}`
    return `v${x + 1},${y}`
  }

  addOpening(o: Opening): void {
    const k = CellGrid.edgeKey(o.x, o.y, o.side)
    if (this.open.has(k)) return
    this.open.add(k)
    this.openings.push(o)
    const [dx, dy] = DIRS[o.side]
    this.keepClear.add(this.idx(o.x, o.y))
    if (this.inside(o.x + dx, o.y + dy)) this.keepClear.add(this.idx(o.x + dx, o.y + dy))
  }
  isOpen(x: number, y: number, side: Side): boolean {
    return this.open.has(CellGrid.edgeKey(x, y, side))
  }
  openingAt(x: number, y: number, side: Side): Opening | undefined {
    const k = CellGrid.edgeKey(x, y, side)
    return this.openings.find((o) => CellGrid.edgeKey(o.x, o.y, o.side) === k)
  }
  /** Open an edge without a door (e.g. the map edge where a road leaves). */
  openEdge(x: number, y: number, side: Side): void {
    this.open.add(CellGrid.edgeKey(x, y, side))
  }

  /** Is there a wall on this edge of a floor square? */
  wallOn(x: number, y: number, side: Side): boolean {
    const a = this.get(x, y)
    if (a === SOLID) return false
    const k = CellGrid.edgeKey(x, y, side)
    if (this.extraWalls.has(k)) return true
    if (this.open.has(k)) return false
    const [dx, dy] = DIRS[side]
    const nx = x + dx
    const ny = y + dy
    if (!this.inside(nx, ny)) return true
    const b = this.get(nx, ny)
    return b === SOLID || b !== a
  }

  /** Can you step from (x, y) to the side? (Closed and locked doors count as passable; secret ones only if asked.) */
  passable(x: number, y: number, side: Side, secret = true): boolean {
    const [dx, dy] = DIRS[side]
    if (!this.isFloor(x + dx, y + dy)) return false
    if (this.wallOn(x, y, side)) return false
    const o = this.openingAt(x, y, side)
    if (o && o.kind === 'secret' && !secret) return false
    if (this.blocked.has(this.idx(x + dx, y + dy))) return false
    return true
  }

  /** Floor squares reachable from a start (4 ways). */
  reach(sx: number, sy: number, secret = true): Uint8Array {
    const seen = new Uint8Array(this.cols * this.rows)
    if (!this.isFloor(sx, sy)) return seen
    const q = [this.idx(sx, sy)]
    seen[q[0]] = 1
    while (q.length) {
      const i = q.pop()!
      const x = i % this.cols
      const y = (i - x) / this.cols
      for (const s of ['n', 'e', 's', 'w'] as Side[]) {
        const [dx, dy] = DIRS[s]
        const j = this.idx(x + dx, y + dy)
        if (!this.inside(x + dx, y + dy) || seen[j]) continue
        if (!this.passable(x, y, s, secret)) continue
        seen[j] = 1
        q.push(j)
      }
    }
    return seen
  }

  /** Are all floor squares (not blocked by furniture) reachable from the start? */
  allReachable(sx: number, sy: number, skip?: (i: number) => boolean): boolean {
    const seen = this.reach(sx, sy)
    for (let i = 0; i < this.region.length; i++) {
      if (this.region[i] === SOLID || this.blocked.has(i) || seen[i]) continue
      if (skip?.(i)) continue
      return false
    }
    return true
  }
}

/** Greedy merge of a set of squares into rectangles. */
export function mergeRects(cols: number, rows: number, isIn: (x: number, y: number) => boolean): { x0: number; y0: number; x1: number; y1: number }[] {
  const done = new Uint8Array(cols * rows)
  const out = []
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (done[y * cols + x] || !isIn(x, y)) continue
      let x1 = x
      while (x1 + 1 < cols && !done[y * cols + x1 + 1] && isIn(x1 + 1, y)) x1++
      let y1 = y
      grow: while (y1 + 1 < rows) {
        for (let k = x; k <= x1; k++) if (done[(y1 + 1) * cols + k] || !isIn(k, y1 + 1)) break grow
        y1++
      }
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) done[yy * cols + xx] = 1
      out.push({ x0: x, y0: y, x1, y1 })
    }
  return out
}

/** Unit wall edges joined into long straight lines. */
export function wallLines(g: CellGrid, only?: (x: number, y: number, side: Side) => boolean): [number, number][][] {
  const h = new Set<string>()
  const v = new Set<string>()
  const w = (x: number, y: number, side: Side): boolean => g.wallOn(x, y, side) && (!only || only(x, y, side))
  for (let y = 0; y < g.rows; y++)
    for (let x = 0; x < g.cols; x++) {
      if (!g.isFloor(x, y)) continue
      if (w(x, y, 'n')) h.add(`${x},${y}`)
      if (w(x, y, 's')) h.add(`${x},${y + 1}`)
      if (w(x, y, 'w')) v.add(`${x},${y}`)
      if (w(x, y, 'e')) v.add(`${x + 1},${y}`)
    }
  // A door edge that isn't a wall (between two floor squares of different rooms) still needs the wall
  // either side of it to meet it, which the joined runs below give.
  const lines: [number, number][][] = []
  const takeRuns = (set: Set<string>, horiz: boolean): void => {
    const done = new Set<string>()
    for (const k of [...set].sort()) {
      if (done.has(k)) continue
      const [x, y] = k.split(',').map(Number)
      let s = horiz ? x : y
      let e = s + 1
      const key = (i: number): string => (horiz ? `${i},${y}` : `${x},${i}`)
      while (set.has(key(s - 1))) s--
      while (set.has(key(e))) e++
      for (let i = s; i < e; i++) done.add(key(i))
      lines.push(horiz ? [[s, y], [e, y]] : [[x, s], [x, e]])
    }
  }
  takeRuns(h, true)
  takeRuns(v, false)
  return lines
}

export interface EmitStyle {
  floor: string
  corridor?: string
  wallStyle: 'wall' | 'rough' | 'timber' | 'palisade'
  wallFill?: string
  wallWidth?: number
}

/** The recipe for an indoor grid: floors, walls, doors. */
export function emitIndoor(
  g: CellGrid,
  rooms: Room[],
  style: EmitStyle,
  opts: { only?: (x: number, y: number, side: Side) => boolean; floors?: 'all' | 'rooms' } = {}
): Shape[] {
  const out: Shape[] = []
  const regions = new Set<number>()
  for (const r of g.region) if (r !== SOLID && (opts.floors !== 'rooms' || r > 0)) regions.add(r)
  for (const reg of [...regions].sort((a, b) => a - b)) {
    const room = reg > 0 ? rooms.find((r) => r.n === reg) : undefined
    const fill = reg === CORRIDOR ? (style.corridor ?? style.floor) : (room?.fill ?? style.floor)
    const rects = mergeRects(g.cols, g.rows, (x, y) => g.get(x, y) === reg)
    rects.forEach((r, i) => {
      const sh: Shape = { type: 'rect', from: formatCell({ col: r.x0, row: r.y0 }), to: formatCell({ col: r.x1, row: r.y1 }), kind: 'floor', fill }
      if (i === 0 && room) sh.note = `Room ${room.n}: ${room.name}`
      out.push(sh)
    })
  }
  for (const pts of wallLines(g, opts.only)) {
    out.push({
      type: 'line',
      points: pts,
      kind: 'wall',
      style: style.wallStyle,
      width: style.wallWidth ?? 0.3,
      ...(style.wallFill ? { fill: style.wallFill } : {})
    })
  }
  for (const o of g.openings) {
    if (o.kind === 'arch') continue
    out.push({
      type: 'door',
      cell: formatCell({ col: o.x, row: o.y }),
      side: o.side,
      open: !!o.open,
      ...(o.locked ? { locked: true } : {}),
      ...(o.kind === 'secret' ? { secret: true } : {})
    })
  }
  return out
}

/** The squares inside a room, not next to an opening, optionally only those against a wall. */
export function roomSpots(g: CellGrid, room: Room, opts: { wall?: boolean; centre?: boolean } = {}): [number, number][] {
  const out: [number, number][] = []
  for (let y = room.y0; y <= room.y1; y++)
    for (let x = room.x0; x <= room.x1; x++) {
      if (!inRoom(g, room, x, y)) continue
      const i = g.idx(x, y)
      if (g.used.has(i) || g.keepClear.has(i)) continue
      const walls = (['n', 'e', 's', 'w'] as Side[]).filter((s) => g.wallOn(x, y, s))
      if (opts.wall && !walls.length) continue
      if (opts.centre && walls.length) continue
      out.push([x, y])
    }
  return out
}

/** Pick a random square in a room (for lights, party, etc.). */
export function anySpot(g: CellGrid, room: Room, rng: Rng): [number, number] | null {
  const s = roomSpots(g, room)
  return s.length ? rng.pick(s) : null
}

export { DIRS }
