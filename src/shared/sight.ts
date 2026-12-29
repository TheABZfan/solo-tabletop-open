/**
 * Line of sight and light, in grid units: square A1 runs from (0, 0) to (1, 1), so the centre of
 * a square at column c, row r is (c + 0.5, r + 0.5). Shared by the main process (which decides
 * what the player may see) and the window (which draws the fog the same way).
 */
import { parseCell } from './grid'
import type { MapPoint, Shape } from './scene'
import { objectDef } from './mapObjects'
import { isOpening, letsThrough, spanOf, type Lets, type Opening } from './openings'

export interface Pt {
  x: number
  y: number
}
export interface Seg {
  a: Pt
  b: Pt
}

export type SceneLight = 'bright' | 'dim' | 'dark'

/** Something that sees: a point, and how far it sees in the dark (grid units, 0 = no darkvision). */
export interface Viewer {
  x: number
  y: number
  darkvision: number
}

/** A light: bright and dim radius in grid units. */
export interface LightSource {
  x: number
  y: number
  bright: number
  dim: number
  color?: string
}

export interface Sight {
  dark: boolean
  viewers: { at: Viewer; poly: Pt[]; rows: RowSpans }[]
  lights: { at: LightSource; poly: Pt[]; rows: RowSpans }[]
}

type Grid = { cols: number; rows: number }

/** A map point: a grid corner ("C4") or [x, y] in squares. */
export const corner = (ref: MapPoint): Pt => {
  if (Array.isArray(ref)) return { x: ref[0], y: ref[1] }
  const c = parseCell(ref)
  return { x: c.col, y: c.row }
}

const shapeKind = (sh: Shape): string =>
  sh.kind ?? (sh.type === 'line' ? 'wall' : isOpening(sh) ? 'prop' : sh.type === 'object' ? (objectBlocks(sh) ? 'wall' : 'prop') : 'floor')

type ObjectSh = Extract<Shape, { type: 'object' }>

/** Walls up to this many feet are low: people see (and shoot) over them, though they still stop a walk and give cover. */
export const LOW_WALL = 5

/** A wall, gate or object low enough to see over: its height says so, or it is a fence, a railing or a boulder (cover.ts gives those 4, 3 and 5 ft). */
export function seenOver(sh: Shape): boolean {
  // Bars and chains hide nothing, however tall.
  if (sh.type === 'line' && (sh.style === 'iron-fence' || sh.style === 'chain')) return true
  if (sh.height !== undefined) return sh.height <= LOW_WALL
  return (sh.type === 'line' && ['fence', 'railing', 'drystone', 'ruined'].includes(sh.style ?? '')) || (sh.type === 'object' && (sh.what === 'boulder' || (objectDef(sh.what).tall ?? 99) <= LOW_WALL))
}

/** Does this object block sight? */
export function objectBlocks(sh: ObjectSh): boolean {
  if (sh.blocks !== undefined) return sh.blocks
  if (sh.kind) return sh.kind === 'wall'
  return objectDef(sh.what).blocks !== 'none'
}

/** An object's footprint: middle, size in squares, and turn (radians). */
export function objectBox(sh: ObjectSh): { cx: number; cy: number; w: number; h: number; rot: number } {
  const c = parseCell(sh.cell)
  const d = objectDef(sh.what)
  const w = sh.w ?? d.w
  const h = sh.h ?? d.h
  // Turned a quarter, the footprint (from the top-left square) is h wide and w tall.
  const quarter = Math.abs(Math.round((sh.rotate ?? 0) / 90)) % 2 === 1 && (sh.rotate ?? 0) % 90 === 0
  const fw = quarter ? h : w
  const fh = quarter ? w : h
  // Centred in the squares it covers; things that stand against a wall sit at the back of them.
  const sw = Math.max(1, Math.ceil(fw - 1e-6))
  const shh = Math.max(1, Math.ceil(fh - 1e-6))
  const rot = ((sh.rotate ?? 0) * Math.PI) / 180
  let cx = c.col + sw / 2
  let cy = c.row + shh / 2
  if (d.back) {
    const gap = (Math.max(1, Math.ceil(h - 1e-6)) - h) / 2
    cx += Math.sin(rot) * gap
    cy -= Math.cos(rot) * gap
  }
  return { cx, cy, w, h, rot }
}

/** The outline that blocks sight for a blocking object. */
function objectOutline(sh: ObjectSh): Pt[] {
  const b = objectBox(sh)
  const d = objectDef(sh.what)
  if (d.blocks === 'round' && sh.blocks !== false) {
    const r = (Math.min(b.w, b.h) / 2) * (d.core ?? 0.8)
    const n = 6
    return Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2 + Math.PI / 6
      return { x: b.cx + Math.cos(t) * r, y: b.cy + Math.sin(t) * r }
    })
  }
  const cos = Math.cos(b.rot)
  const sin = Math.sin(b.rot)
  return [
    [-b.w / 2, -b.h / 2],
    [b.w / 2, -b.h / 2],
    [b.w / 2, b.h / 2],
    [-b.w / 2, b.h / 2]
  ].map(([x, y]) => ({ x: b.cx + x * cos - y * sin, y: b.cy + x * sin + y * cos }))
}

/** The edge a door sits on. */
export function doorEdge(cell: string, side: 'n' | 'e' | 's' | 'w'): Seg {
  const c = parseCell(cell)
  const x = c.col
  const y = c.row
  switch (side) {
    case 'n':
      return { a: { x, y }, b: { x: x + 1, y } }
    case 's':
      return { a: { x, y: y + 1 }, b: { x: x + 1, y: y + 1 } }
    case 'w':
      return { a: { x, y }, b: { x, y: y + 1 } }
    case 'e':
      return { a: { x: x + 1, y }, b: { x: x + 1, y: y + 1 } }
  }
}

/** Every square's edge a door or a window sits on: one, or more for a wide one. */
export function openingEdges(o: Opening): Seg[] {
  const first = doorEdge(o.cell, o.side)
  const [dx, dy] = o.side === 'n' || o.side === 's' ? [1, 0] : [0, 1]
  return Array.from({ length: spanOf(o) }, (_, i) => ({ a: { x: first.a.x + dx * i, y: first.a.y + dy * i }, b: { x: first.b.x + dx * i, y: first.b.y + dy * i } }))
}

const unitKey = (x: number, y: number, horiz: boolean): string => `${horiz ? 'h' : 'v'}${x},${y}`
const isInt = (n: number): boolean => Math.abs(n - Math.round(n)) < 1e-9

/** The squares either side of a door or window, all along it (some may lie off the map). */
export function openingSquares(o: Pick<Opening, 'cell' | 'side'> & { type: Opening['type'] }): { col: number; row: number }[] {
  return openingEdges(o as Opening).flatMap(({ a, b }) => (a.y === b.y ? [{ col: a.x, row: a.y - 1 }, { col: a.x, row: a.y }] : [{ col: a.x - 1, row: a.y }, { col: a.x, row: a.y }]))
}

/**
 * Everything that blocks sight (or light, shots or a walk: `what`): wall lines, the edges of wall rectangles,
 * polygons and circles, and the doors and windows that don't let it through. A wall that runs across a doorway is cut there, so an open door lets sight through.
 */
export function sightBlockers(scene: { grid: Grid; map: Shape[] }, what: keyof Lets = 'see'): Seg[] {
  const raw: Seg[] = []
  const doors: { edge: Seg; open: boolean }[] = []
  for (const sh of scene.map) {
    try {
      if (isOpening(sh)) {
        for (const edge of openingEdges(sh)) doors.push({ edge, open: letsThrough(sh)[what] })
        continue
      }
      if (shapeKind(sh) !== 'wall') continue
      switch (sh.type) {
        case 'object': {
          const pts = objectOutline(sh)
          for (let i = 0; i < pts.length; i++) raw.push({ a: pts[i], b: pts[(i + 1) % pts.length] })
          break
        }
        case 'line': {
          const pts = sh.points.map(corner)
          for (let i = 1; i < pts.length; i++) raw.push({ a: pts[i - 1], b: pts[i] })
          break
        }
        case 'polygon': {
          const pts = sh.points.map(corner)
          for (let i = 0; i < pts.length; i++) raw.push({ a: pts[i], b: pts[(i + 1) % pts.length] })
          break
        }
        case 'rect': {
          const a = parseCell(sh.from)
          const b = parseCell(sh.to)
          const x0 = Math.min(a.col, b.col)
          const y0 = Math.min(a.row, b.row)
          const x1 = Math.max(a.col, b.col) + 1
          const y1 = Math.max(a.row, b.row) + 1
          raw.push(
            { a: { x: x0, y: y0 }, b: { x: x1, y: y0 } },
            { a: { x: x1, y: y0 }, b: { x: x1, y: y1 } },
            { a: { x: x1, y: y1 }, b: { x: x0, y: y1 } },
            { a: { x: x0, y: y1 }, b: { x: x0, y: y0 } }
          )
          break
        }
        case 'circle': {
          const c = parseCell(sh.center)
          const cx = c.col + 0.5
          const cy = c.row + 0.5
          const n = 16
          for (let i = 0; i < n; i++) {
            const t0 = (i / n) * Math.PI * 2
            const t1 = ((i + 1) / n) * Math.PI * 2
            raw.push({
              a: { x: cx + Math.cos(t0) * sh.radius, y: cy + Math.sin(t0) * sh.radius },
              b: { x: cx + Math.cos(t1) * sh.radius, y: cy + Math.sin(t1) * sh.radius }
            })
          }
          break
        }
      }
    } catch {
      // A bad shape is reported elsewhere; it just doesn't block sight.
    }
  }
  // Grid-aligned walls are cut into unit edges, so doorways can be cut out of them.
  const units = new Set<string>()
  const other: Seg[] = []
  for (const s of raw) {
    const horiz = isInt(s.a.y) && isInt(s.b.y) && Math.abs(s.a.y - s.b.y) < 1e-9 && isInt(s.a.x) && isInt(s.b.x)
    const vert = isInt(s.a.x) && isInt(s.b.x) && Math.abs(s.a.x - s.b.x) < 1e-9 && isInt(s.a.y) && isInt(s.b.y)
    if (horiz && s.a.x !== s.b.x) {
      const y = Math.round(s.a.y)
      for (let x = Math.round(Math.min(s.a.x, s.b.x)); x < Math.round(Math.max(s.a.x, s.b.x)); x++) units.add(unitKey(x, y, true))
    } else if (vert && s.a.y !== s.b.y) {
      const x = Math.round(s.a.x)
      for (let y = Math.round(Math.min(s.a.y, s.b.y)); y < Math.round(Math.max(s.a.y, s.b.y)); y++) units.add(unitKey(x, y, false))
    } else if (s.a.x !== s.b.x || s.a.y !== s.b.y) other.push(s)
  }
  for (const d of doors) {
    const horiz = d.edge.a.y === d.edge.b.y
    const k = unitKey(Math.min(d.edge.a.x, d.edge.b.x), Math.min(d.edge.a.y, d.edge.b.y), horiz)
    if (d.open) units.delete(k)
    else units.add(k)
  }
  // Join neighbouring unit edges back into long walls (fewer segments, faster sight).
  const out: Seg[] = [...other]
  const done = new Set<string>()
  for (const k of units) {
    if (done.has(k)) continue
    const horiz = k[0] === 'h'
    const [x, y] = k.slice(1).split(',').map(Number)
    let s = horiz ? x : y
    let e = s + 1
    while (units.has(horiz ? unitKey(s - 1, y, true) : unitKey(x, s - 1, false))) s--
    while (units.has(horiz ? unitKey(e, y, true) : unitKey(x, e, false))) e++
    for (let i = s; i < e; i++) done.add(horiz ? unitKey(i, y, true) : unitKey(x, i, false))
    out.push(horiz ? { a: { x: s, y }, b: { x: e, y } } : { a: { x, y: s }, b: { x, y: e } })
  }
  return out
}

function borderSegs(grid: Grid): Seg[] {
  const { cols: w, rows: h } = grid
  return [
    { a: { x: 0, y: 0 }, b: { x: w, y: 0 } },
    { a: { x: w, y: 0 }, b: { x: w, y: h } },
    { a: { x: w, y: h }, b: { x: 0, y: h } },
    { a: { x: 0, y: h }, b: { x: 0, y: 0 } }
  ]
}

/** Distance along a ray from o in direction (dx, dy) to segment s, or Infinity. */
function rayHit(o: Pt, dx: number, dy: number, s: Seg): number {
  const sx = s.b.x - s.a.x
  const sy = s.b.y - s.a.y
  const den = dx * sy - dy * sx
  if (Math.abs(den) < 1e-12) return Infinity
  const ax = s.a.x - o.x
  const ay = s.a.y - o.y
  const t = (ax * sy - ay * sx) / den
  const u = (ax * dy - ay * dx) / den
  if (t < 1e-9 || u < -1e-9 || u > 1 + 1e-9) return Infinity
  return t
}

/**
 * What can be seen from o: a polygon (points in angle order). Blockers outside the map are
 * cut off by the map edge.
 */
export function visibilityPolygon(o: Pt, blockers: Seg[], grid: Grid): Pt[] {
  const segs = [...blockers, ...borderSegs(grid)]
  const angles: number[] = []
  const seen = new Set<string>()
  for (const s of segs) {
    for (const p of [s.a, s.b]) {
      const k = `${p.x.toFixed(6)},${p.y.toFixed(6)}`
      if (seen.has(k)) continue
      seen.add(k)
      const a = Math.atan2(p.y - o.y, p.x - o.x)
      angles.push(a - 1e-5, a, a + 1e-5)
    }
  }
  angles.sort((a, b) => a - b)
  const pts: Pt[] = []
  for (const a of angles) {
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    let best = Infinity
    for (const s of segs) {
      const t = rayHit(o, dx, dy, s)
      if (t < best) best = t
    }
    if (best === Infinity) continue
    pts.push({ x: o.x + dx * best, y: o.y + dy * best })
  }
  return pts
}

/** For quick "is this point inside" tests: the polygon's inside spans on horizontal lines. */
export class RowSpans {
  private cache = new Map<number, number[]>()
  constructor(private poly: Pt[]) {}

  /** Sorted x crossings on the line at height y (pairs of in/out). */
  private crossings(y: number): number[] {
    const hit = this.cache.get(y)
    if (hit) return hit
    const xs: number[] = []
    const p = this.poly
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[i]
      const b = p[j]
      if (a.y > y !== b.y > y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x))
    }
    xs.sort((m, n) => m - n)
    this.cache.set(y, xs)
    return xs
  }

  has(x: number, y: number): boolean {
    const xs = this.crossings(y)
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (x >= xs[i] - 1e-9 && x <= xs[i + 1] + 1e-9) return true
      if (xs[i] > x) break
    }
    return false
  }
}

/** Shortest distance from a point to a segment. */
export function segDistance(p: Pt, s: Seg): number {
  const vx = s.b.x - s.a.x
  const vy = s.b.y - s.a.y
  const len = vx * vx + vy * vy
  const t = len ? Math.max(0, Math.min(1, ((p.x - s.a.x) * vx + (p.y - s.a.y) * vy) / len)) : 0
  return Math.hypot(s.a.x + vx * t - p.x, s.a.y + vy * t - p.y)
}

export function computeSight(scene: { grid: Grid; map: Shape[] }, light: SceneLight, viewers: Viewer[], lights: LightSource[]): Sight {
  const high = { grid: scene.grid, map: scene.map.filter((s) => !seenOver(s)) }
  const blockers = sightBlockers(high)
  // Light comes through stained glass, which nobody can see through.
  const shades = light === 'dark' && high.map.some(isOpening) ? sightBlockers(high, 'light') : blockers
  const dark = light === 'dark'
  const v = viewers.map((at) => {
    const poly = visibilityPolygon(at, blockers, scene.grid)
    return { at, poly, rows: new RowSpans(poly) }
  })
  const l = dark
    ? lights
        .filter((x) => x.dim > 0 || x.bright > 0)
        .map((at) => {
          // Walls beyond a light's reach can't change what it lights.
          const r = Math.max(at.bright, at.dim) + 0.01
          const near = shades.filter((s) => segDistance(at, s) <= r)
          const poly = visibilityPolygon(at, near, scene.grid)
          return { at, poly, rows: new RowSpans(poly) }
        })
    : []
  return { dark, viewers: v, lights: l }
}

/** Can the party see this point? */
export function pointVisible(sight: Sight, x: number, y: number): boolean {
  for (const v of sight.viewers) {
    if (!v.rows.has(x, y)) continue
    if (!sight.dark) return true
    if (v.at.darkvision > 0 && Math.hypot(x - v.at.x, y - v.at.y) <= v.at.darkvision + 1e-9) return true
    for (const l of sight.lights) {
      const r = Math.max(l.at.bright, l.at.dim)
      if (Math.hypot(x - l.at.x, y - l.at.y) <= r + 1e-9 && l.rows.has(x, y)) return true
    }
  }
  return false
}

/** Points tested in each square: the centre and four points near the corners. */
export const SAMPLES: [number, number][] = [
  [0.5, 0.5],
  [0.15, 0.15],
  [0.85, 0.15],
  [0.15, 0.85],
  [0.85, 0.85]
]

/** Which squares the party can see now (1 = seen), row by row. A square counts when any test point in it is seen. */
export function visibleSquares(sight: Sight, grid: Grid): Uint8Array {
  const out = new Uint8Array(grid.cols * grid.rows)
  if (!sight.viewers.length) return out
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      for (const [dx, dy] of SAMPLES) {
        if (pointVisible(sight, c + dx, r + dy)) {
          out[r * grid.cols + c] = 1
          break
        }
      }
    }
  }
  return out
}

/** Feet to grid units. */
export const feetToSquares = (feet: number, feetPerSquare: number): number => (feetPerSquare > 0 ? feet / feetPerSquare : feet / 5)
