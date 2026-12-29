import { CellError, formatCell, parseCell } from './grid'
import { objectDef, type ObjectName } from './mapObjects'
import { fillName } from './mapStuff'
import type { Shape } from './scene'
import { corner, objectBox, openingEdges, type Pt } from './sight'
import { terrainOf } from './terrain'

/**
 * Finds the objects on a battlemap that stand in a wall, a doorway, water, a drop or one another, and moves each to the
 * nearest free square on the same side of the walls (2026-12-23). Used for the maps the GM draws and by the map generator.
 */

type Obj = Extract<Shape, { type: 'object' }>
type Area = Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>
type Grid = { cols: number; rows: number }
type Box = ReturnType<typeof objectBox>

export interface MapFault {
  /** Which shape (0 is the first). */
  i: number
  kind: 'off the map' | 'in a wall' | 'in a doorway' | 'in the water' | 'over a drop' | 'in another'
  /** "in the wall", "in the tree"... */
  text: string
}

export interface SettledMap {
  map: Shape[]
  moved: { what: string; from: string; to: string; why: string }[]
  /** Nowhere free near: left where they were, or left out (`drop`). */
  stuck: { what: string; cell: string; why: string }[]
  /** Bridges that ended at the water's edge, now a square onto each bank. */
  bridged?: { from: string; to: string }[]
  /** Bridges with a wall in the way of that. */
  blocked?: string[]
}

export interface SettleOptions {
  /** Only these shapes may move (those just added); the rest stay as they are. */
  only?: (i: number) => boolean
  /** Squares nothing may be moved onto. */
  avoid?: Iterable<string>
  /** An upper floor: where nothing is drawn, there is no floor. */
  upper?: boolean
  /** Leave out what fits nowhere (never a way up or down). */
  drop?: boolean
}

/** They go where they must: part of the building, or draped over whatever is there. */
const FIXED = new Set<ObjectName>(['stairs-up', 'stairs-down', 'ladder', 'hatch', 'trapdoor', 'grate', 'mast', 'ship-wheel', 'cobwebs', 'rug'])
/** Lies on the floor: other things may stand on it. */
const LOW = new Set<ObjectName>([...FIXED, 'rubble', 'bones', 'mushrooms', 'flowers', 'stone', 'reeds', 'bush', 'rope-coil', 'crystals', 'log'])
/** At home in deep water. */
const WET = new Set<ObjectName>(['rowboat', 'reeds', 'boulder', 'stone', 'post', 'rope-coil', 'log', 'rubble', 'pillar', 'stalagmite', 'crane', 'lamp-post', 'bones', 'statue', 'crystals', 'fountain'])
const isFixed = (w: ObjectName): boolean => FIXED.has(w) || objectDef(w).lies === 'fixed'
const isLow = (w: ObjectName): boolean => LOW.has(w) || !!objectDef(w).lies
const TREE = new Set<ObjectName>(['tree', 'pine', 'dead-tree', 'palm', 'willow', 'birch', 'blossom-tree', 'autumn-tree'])
/** What grew there makes way for what people built. */
const WILD = new Set<ObjectName>([...TREE, 'boulder', 'stump', 'stalagmite', 'cactus'])
/** Stands in shallow water. */
const WADES = new Set<ObjectName>([...TREE, 'stump', 'bush'])

/** How much of a thing's size counts: leaning on a wall is fine as it is, but a new spot has to be a little better. */
const AS_IT_IS = 0.7
const NEW_SPOT = 0.8
const REACH = 6

interface Wall {
  a: Pt
  b: Pt
  half: number
}
interface Ground {
  is: 'wall' | 'water' | 'shallow' | 'drop' | 'floor'
  holds: (p: Pt) => boolean
  x0: number
  x1: number
  y0: number
  y1: number
}
interface World {
  grid: Grid
  walls: Wall[]
  ground: Ground[]
  /** Just inside and just outside each door. */
  doors: Pt[]
  upper: boolean
}

const kindOf = (s: Shape): string => s.kind ?? (s.type === 'line' ? 'wall' : 'floor')

const inPolygon = (q: Pt[], p: Pt): boolean => {
  let hit = false
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i].y > p.y !== q[j].y > p.y && p.x < ((q[j].x - q[i].x) * (p.y - q[i].y)) / (q[j].y - q[i].y) + q[i].x) hit = !hit
  return hit
}

function groundIs(s: Shape): Ground['is'] {
  const kind = kindOf(s)
  if (kind === 'wall' && s.type !== 'line') return 'wall'
  if (kind === 'void') return 'drop'
  const t = s.type === 'line' ? s.terrain : terrainOf(s as Area)
  if (t === 'shallow-water') return 'shallow'
  if (t && ['water', 'deep-water', 'rapids', 'lava', 'acid', 'tar', 'quicksand'].includes(t)) return 'water'
  if (t === 'pit') return 'drop'
  return !t && (kind === 'water' || fillName(s.fill) === 'water' || fillName(s.fill) === 'lava') ? 'water' : 'floor'
}

const nearLine = (p: Pt, a: Pt, b: Pt): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t)
}

function worldOf(map: Shape[], grid: Grid, upper: boolean): World {
  const w: World = { grid, walls: [], ground: [], doors: [], upper }
  for (const s of map) {
    if (s.type === 'line') {
      const q = s.points.map(corner)
      const pairs = q.slice(1).map((b, i) => ({ a: q[i], b }))
      if (kindOf(s) === 'wall') {
        if (s.style !== 'rope' && s.style !== 'chain') w.walls.push(...pairs.map((p) => ({ ...p, half: (s.width ?? 0.2) / 2 })))
      } else {
        // A path, a plank or a brook.
        const r = (s.width ?? 0.2) / 2
        w.ground.push({ is: groundIs(s), holds: (p) => pairs.some((g) => nearLine(p, g.a, g.b) <= r), ...around(q, r) })
      }
    } else if (s.type === 'rect') {
      const [a, b] = [parseCell(s.from), parseCell(s.to)]
      const e = { x0: Math.min(a.col, b.col), x1: Math.max(a.col, b.col) + 1, y0: Math.min(a.row, b.row), y1: Math.max(a.row, b.row) + 1 }
      w.ground.push({ is: groundIs(s), holds: () => true, ...e })
    } else if (s.type === 'circle') {
      const c = parseCell(s.center)
      const m = { x: c.col + 0.5, y: c.row + 0.5 }
      w.ground.push({ is: groundIs(s), holds: (p) => Math.hypot(p.x - m.x, p.y - m.y) <= s.radius, ...around([m], s.radius) })
    } else if (s.type === 'polygon') {
      const q = s.points.map(corner)
      w.ground.push({ is: groundIs(s), holds: (p) => inPolygon(q, p), ...around(q, 0) })
    } else if (s.type === 'door') {
      for (const e of openingEdges(s)) {
        const [x, y] = [(e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2]
        const [dx, dy] = s.side === 'n' || s.side === 's' ? [0, 0.4] : [0.4, 0]
        w.doors.push({ x: x - dx, y: y - dy }, { x: x + dx, y: y + dy })
      }
    }
  }
  return w
}
const around = (q: Pt[], r: number): { x0: number; x1: number; y0: number; y1: number } => ({
  x0: Math.min(...q.map((p) => p.x)) - r,
  x1: Math.max(...q.map((p) => p.x)) + r,
  y0: Math.min(...q.map((p) => p.y)) - r,
  y1: Math.max(...q.map((p) => p.y)) + r
})

/** A point as the box sees it: its middle at 0, 0 and its sides straight. */
const local = (b: Box, p: Pt): Pt => {
  const [dx, dy, c, s] = [p.x - b.cx, p.y - b.cy, Math.cos(b.rot), Math.sin(b.rot)]
  return { x: dx * c + dy * s, y: dy * c - dx * s }
}
/** Points spread over the box. */
const spread = (b: Box, share: number, n = 5): Pt[] => {
  const [c, s] = [Math.cos(b.rot), Math.sin(b.rot)]
  return Array.from({ length: (n + 1) ** 2 }, (_, i) => {
    const [x, y] = [((i % (n + 1)) / n - 0.5) * b.w * share, (Math.floor(i / (n + 1)) / n - 0.5) * b.h * share]
    return { x: b.cx + x * c - y * s, y: b.cy + x * s + y * c }
  })
}

/** Does the wall run through the box? */
function cuts(b: Box, w: Wall, share: number): boolean {
  const reach = Math.hypot(b.w, b.h) / 2 + w.half
  if (Math.min(w.a.x, w.b.x) > b.cx + reach || Math.max(w.a.x, w.b.x) < b.cx - reach || Math.min(w.a.y, w.b.y) > b.cy + reach || Math.max(w.a.y, w.b.y) < b.cy - reach) return false
  const [p, q] = [local(b, w.a), local(b, w.b)]
  let [lo, hi] = [0, 1]
  for (const [from, by, side] of [
    [p.x, q.x - p.x, (b.w / 2) * share + w.half * 0.2],
    [p.y, q.y - p.y, (b.h / 2) * share + w.half * 0.2]
  ]) {
    if (Math.abs(by) < 1e-9) {
      if (Math.abs(from) >= side) return false
      continue
    }
    const [t, u] = [(-side - from) / by, (side - from) / by]
    lo = Math.max(lo, Math.min(t, u))
    hi = Math.min(hi, Math.max(t, u))
  }
  return hi - lo > 1e-6
}

type Why = Omit<MapFault, 'i'>

/** What is wrong with an object standing here, but for other objects. */
function misplaced(w: World, what: ObjectName, b: Box, share: number): Why | null {
  if (isFixed(what)) return null
  const at = spread(b, share)
  if (at.some((p) => p.x < -0.2 || p.y < -0.2 || p.x > w.grid.cols + 0.2 || p.y > w.grid.rows + 0.2)) return { kind: 'off the map', text: 'off the edge of the map' }
  if (w.walls.some((s) => cuts(b, s, share))) return { kind: 'in a wall', text: 'in the wall' }
  if (!isLow(what)) {
    for (const d of w.doors) {
      const p = local(b, d)
      if (Math.abs(p.x) < b.w / 2 && Math.abs(p.y) < b.h / 2) return { kind: 'in a doorway', text: 'in the doorway' }
    }
  }
  // What the ground is: the last thing drawn there.
  const near = w.ground.filter((g) => g.x1 >= b.cx - 3 - b.w && g.x0 <= b.cx + 3 + b.w && g.y1 >= b.cy - 3 - b.h && g.y0 <= b.cy + 3 + b.h)
  const count = { wall: 0, water: 0, shallow: 0, drop: 0, floor: 0 }
  for (const p of at) {
    let is: Ground['is'] = w.upper ? 'drop' : 'floor'
    for (const g of near) if (p.x >= g.x0 && p.x <= g.x1 && p.y >= g.y0 && p.y <= g.y1 && g.holds(p)) is = g.is
    count[is]++
  }
  const most = at.length * (share === NEW_SPOT ? 0.02 : 0.4)
  if (count.wall > Math.min(most, at.length * 0.2)) return { kind: 'in a wall', text: 'in the wall' }
  if (WET.has(what) || objectDef(what).wet) return null
  const wet = count.water + (WADES.has(what) ? 0 : count.shallow)
  if (wet + count.drop <= most) return null
  return wet >= count.drop ? { kind: 'in the water', text: 'in the water' } : { kind: 'over a drop', text: 'over a drop' }
}

interface Placed {
  what: ObjectName
  b: Box
}

/** Do two objects stand in the same place? */
function clash(a: Placed, o: Placed): boolean {
  if (isLow(a.what) || isLow(o.what)) return false
  const trees = Number(TREE.has(a.what)) + Number(TREE.has(o.what))
  // Chairs are pushed in under tables.
  if ((a.what === 'chair' || o.what === 'chair') && !trees) return false
  if (Math.hypot(a.b.cx - o.b.cx, a.b.cy - o.b.cy) > (Math.hypot(a.b.w, a.b.h) + Math.hypot(o.b.w, o.b.h)) / 2) return false
  const [small, big] = a.b.w * a.b.h < o.b.w * o.b.h ? [a.b, o.b] : [o.b, a.b]
  const at = spread(small, 0.98)
  const share = at.filter((p) => ((q) => Math.abs(q.x) <= big.w / 2 && Math.abs(q.y) <= big.h / 2)(local(big, p))).length / at.length
  // The crowns of a wood grow into one another.
  return share > (trees === 2 ? 0.45 : 0.25)
}

const named = (what: string): string => what.replace(/-/g, ' ')

/** Everything wrong on one floor. Of two things in one place, it is the lesser that is at fault. */
export function mapFaults(map: Shape[], grid: Grid, upper = false): MapFault[] {
  const w = worldOf(map, grid, upper)
  const all = map.flatMap((s, i) => (s.type === 'object' ? [{ i, what: s.what, b: objectBox(s) }] : []))
  return all.flatMap((o) => {
    const why = misplaced(w, o.what, o.b, AS_IT_IS) ?? inAnother(o, all)
    return why ? [{ i: o.i, ...why }] : []
  })
}

type One = Placed & { i: number }
/** Who keeps its place when two want it: what people built before what grew, then the bigger. */
const rank = (o: One): number => o.b.w * o.b.h + (WILD.has(o.what) ? 0 : 1000)
function inAnother(o: One, all: One[], mayMove: (i: number) => boolean = () => true): Why | null {
  const host = all.find((q) => q.i !== o.i && (!mayMove(q.i) || rank(q) > rank(o) || (rank(q) === rank(o) && q.i < o.i)) && clash(o, q))
  return host ? { kind: 'in another', text: `in the ${named(host.what)}` } : null
}

const BRIDGE = /\b(foot)?bridge\b|\bcrossing\b/i

/**
 * A bridge drawn exactly as wide as its water looks half built: the water's drawn edge is uneven and shows past its ends.
 * One that spans from bank to bank gets a square of landing on each side. A jetty (water beyond its end), a raft, a floor
 * with a wall at its edge and a bridge that rests on land already stay as they are.
 */
function landBridges(map: Shape[], grid: Grid, opts: SettleOptions, out: SettledMap): Shape[] {
  if (opts.upper) return map
  return map.map((s, i) => {
    if (s.type !== 'rect' || kindOf(s) !== 'floor' || (opts.only && !opts.only(i))) return s
    const called = BRIDGE.test(`${s.says ?? ''} ${s.note ?? ''}`)
    if (s.fill !== 'planks' && !called) return s
    // What it lies on: only what was drawn before it.
    const w = worldOf(map.slice(0, i), grid, false)
    if (!w.ground.some((g) => g.is === 'water' || g.is === 'shallow')) return s
    const walls = worldOf(map, grid, false).walls
    const wet = (x: number, y: number): boolean => {
      let is: Ground['is'] = 'floor'
      for (const g of w.ground) if (x >= g.x0 && x <= g.x1 && y >= g.y0 && y <= g.y1 && g.holds({ x, y })) is = g.is
      return is === 'water' || is === 'shallow'
    }
    const [a, b] = [parseCell(s.from), parseCell(s.to)]
    const [c1, c2, r1, r2] = [Math.min(a.col, b.col), Math.max(a.col, b.col), Math.min(a.row, b.row), Math.max(a.row, b.row)]
    // Along the rows, then along the columns: the squares at each end, and those just past it.
    for (const across of [true, false]) {
      const [lo, hi, s1, s2, size] = across ? [c1, c2, r1, r2, grid.cols] : [r1, r2, c1, c2, grid.rows]
      const side = Array.from({ length: s2 - s1 + 1 }, (_, k) => s1 + k + 0.5)
      const share = (n: number): number => side.filter((k) => (across ? wet(n + 0.5, k) : wet(k, n + 0.5))).length / side.length
      if (lo < 1 || hi > size - 2 || share(lo) + share(hi) === 0 || share(lo - 1) > 0 || share(hi + 1) > 0) continue
      const at = (n: number, k: number): Pt => (across ? { x: n, y: k } : { x: k, y: n })
      const walled = (n: number, by: number): boolean => side.some((k) => walls.some((g) => crosses(at(n, k), at(n + by, k), g)))
      if (walled(lo + 0.45, -1) || walled(hi + 0.55, 1)) {
        if (called) (out.blocked ??= []).push(s.from)
        continue
      }
      const [n1, n2] = [share(lo) > 0 ? lo - 1 : lo, share(hi) > 0 ? hi + 1 : hi]
      const [from, to] = across ? [{ col: n1, row: r1 }, { col: n2, row: r2 }] : [{ col: c1, row: n1 }, { col: c2, row: n2 }]
      const next = { ...s, from: formatCell(from), to: formatCell(to) }
      ;(out.bridged ??= []).push({ from: next.from, to: next.to })
      return next
    }
    return s
  })
}

/** Moves each misplaced thing to the nearest free spot; what is right stays exactly where it is. */
export function settleMap(map: Shape[], grid: Grid, opts: SettleOptions = {}): SettledMap {
  const out: SettledMap = { map: [...map], moved: [], stuck: [] }
  let w: World
  let all: One[]
  let avoid: Pt[]
  try {
    out.map = landBridges(map, grid, opts, out)
    map = [...out.map]
    w = worldOf(map, grid, !!opts.upper)
    all = map.flatMap((s, i) => (s.type === 'object' ? [{ i, what: s.what, b: objectBox(s) }] : []))
    avoid = [...(opts.avoid ?? [])].map((c) => parseCell(c)).map((c) => ({ x: c.col + 0.5, y: c.row + 0.5 }))
  } catch (e) {
    // A square that doesn't exist: the scene's own check says so.
    if (e instanceof CellError) return out
    throw e
  }
  const mayMove = (i: number): boolean => {
    const s = map[i] as Obj
    return !(opts.only && !opts.only(i)) && !s.exact && !s.to
  }
  const gone = new Set<number>()
  // The greater first: the rest then find their place round them.
  for (const o of [...all].sort((a, b) => rank(b) - rank(a))) {
    if (!mayMove(o.i)) continue
    const why = misplaced(w, o.what, o.b, AS_IT_IS) ?? inAnother(o, all, mayMove)
    if (!why) continue
    const s = map[o.i] as Obj
    const spot = nearest(w, s, all.filter((q) => q !== o), avoid)
    if (!spot) {
      out.stuck.push({ what: named(s.what), cell: s.cell, why: why.text })
      if (opts.drop) {
        gone.add(o.i)
        all = all.filter((q) => q !== o)
      }
      continue
    }
    const [from, to] = [parseCell(s.cell), parseCell(spot.cell)]
    out.map[o.i] = spot
    // Its light and its name go with it.
    out.map = out.map.map((q, i) => {
      if ((q.type !== 'light' && q.type !== 'label') || (opts.only && !opts.only(i))) return q
      const c = parseCell(q.cell)
      const p = local(o.b, { x: c.col + 0.5, y: c.row + 0.5 })
      if (q.cell !== s.cell && (Math.abs(p.x) > o.b.w / 2 || Math.abs(p.y) > o.b.h / 2)) return q
      const n = { col: c.col + to.col - from.col, row: c.row + to.row - from.row }
      return n.col >= 0 && n.row >= 0 && n.col < grid.cols && n.row < grid.rows ? { ...q, cell: formatCell(n) } : q
    })
    o.b = objectBox(spot)
    out.moved.push({ what: named(s.what), from: s.cell, to: spot.cell, why: why.text })
  }
  if (gone.size) {
    const lost = new Set([...gone].map((i) => (map[i] as Obj).cell))
    out.map = out.map.filter((s, i) => !gone.has(i) && !(s.type === 'light' && lost.has(s.cell) && !all.some((q) => (map[q.i] as Obj).cell === s.cell)))
  }
  return out
}

function nearest(w: World, s: Obj, others: One[], avoid: Pt[]): Obj | null {
  const c = parseCell(s.cell)
  const from = objectBox(s)
  const backed = !!objectDef(s.what).back && againstWall(w, from)
  let best: { cost: number; s: Obj } | null = null
  for (let dy = -REACH; dy <= REACH; dy++)
    for (let dx = -REACH; dx <= REACH; dx++) {
      const [col, row, away] = [c.col + dx, c.row + dy, Math.hypot(dx, dy)]
      if (!away || away > REACH || col < 0 || row < 0 || col >= w.grid.cols || row >= w.grid.rows || (best && away >= best.cost)) continue
      const t: Obj = { ...s, cell: formatCell({ col, row }) }
      const b = objectBox(t)
      // What stood with its back to a wall still wants one.
      const cost = away + (backed && !againstWall(w, b) ? 2.5 : 0)
      if (best && cost >= best.cost) continue
      if (avoid.some((p) => ((q) => Math.abs(q.x) < b.w / 2 && Math.abs(q.y) < b.h / 2)(local(b, p)))) continue
      if (misplaced(w, s.what, b, NEW_SPOT) || others.some((o) => clash({ what: s.what, b }, o))) continue
      // Through a wall is another room.
      if (w.walls.some((g) => crosses({ x: from.cx, y: from.cy }, { x: b.cx, y: b.cy }, g))) continue
      best = { cost, s: t }
    }
  return best?.s ?? null
}

function crosses(a: Pt, b: Pt, w: Wall): boolean {
  const side = (p: Pt, q: Pt, r: Pt): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  return side(a, b, w.a) * side(a, b, w.b) < 0 && side(w.a, w.b, a) * side(w.a, w.b, b) < 0
}

/** Is there a wall right behind it? */
function againstWall(w: World, b: Box): boolean {
  const back = { x: b.cx + Math.sin(b.rot) * (b.h / 2 + 0.1), y: b.cy - Math.cos(b.rot) * (b.h / 2 + 0.1) }
  return w.walls.some((g) => nearLine(back, g.a, g.b) < 0.3 + g.half) || w.ground.some((g) => g.is === 'wall' && back.x >= g.x0 && back.x <= g.x1 && back.y >= g.y0 && back.y <= g.y1 && g.holds(back))
}

/** What was moved, and what is still in the way, in words for the GM ('' when all is well). */
export function settledWords(r: Pick<SettledMap, 'moved' | 'stuck' | 'bridged' | 'blocked'>): string {
  const moved = r.moved.map((m) => `${m.what} ${m.from} to ${m.to} (it stood ${m.why})`)
  const stuck = r.stuck.map((m) => `${m.what} at ${m.cell} stands ${m.why}`)
  return (
    (r.bridged?.length ? `\nBridges made a square longer so that they rest on the bank: ${r.bridged.map((b) => `${b.from}-${b.to}`).join(', ')}.` : '') +
    (r.blocked?.length ? `\nA wall stands at the end of the bridge at ${r.blocked.join(', ')}: move the bridge.` : '') +
    (moved.length ? `\nMoved to the nearest free square: ${moved.join('; ')}. If one belongs where you put it (a barricade in a doorway), add it again with exact: true.` : '') +
    (stuck.length ? `\nFix these, there is no free square near: ${stuck.join('; ')}.` : '')
  )
}
