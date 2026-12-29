/**
 * Cover between two creatures on the grid, by the 5e grid rule: pick a corner of the attacker's
 * space, trace lines to the four corners of one square the target occupies, and count how many a
 * wall cuts. The attacker uses its best corner and the best target square. 0 cut: no cover; 1–2:
 * half cover; 3–4: three-quarters cover, or total cover when nothing at all gets through.
 *
 * Heights: walls have a height (by style, or set on the shape) and creatures stand at an elevation
 * (raised ground like a tower top, plus their own, e.g. flying). A line passes over a wall when it
 * is higher than the wall where it crosses, so an archer on a tower sees over the palisade but not
 * into the blind spot right behind a shed. Grid units as in sight.ts: square A1 runs from (0, 0) to (1, 1).
 */
import { footprint, sizeSquares, type TokenSize } from './geometry'
import { parseCell } from './grid'
import { objectDef } from './mapObjects'
import type { Scene, Shape } from './scene'
import { floorHeight, levelsOf, nextFloor, onFloor, seenThrough, type FlooredScene } from './floors'
import { coverOf, isOpening, letsThrough, type Lets, type Opening } from './openings'
import { RowSpans, corner, openingEdges, sightBlockers, type Pt, type Seg } from './sight'

export type CoverLevel = 'none' | 'half' | 'three-quarters' | 'total'

/** A wall piece and how tall it is in feet (Infinity: floor to ceiling, or solid rock). */
export interface Wall extends Seg {
  /** How high its top is. */
  h: number
  /** How high its foot is, for a wall on another floor (left out: it goes down for ever). */
  base?: number
  /** Not a wall at all but bars, a slit or an open window: it stops nothing, and gives this cover to whoever is behind it. */
  gives?: 'half' | 'three-quarters'
}

/** The floor between two storeys: nothing passes it except where it is open. */
export interface Slab {
  z: number
  open: (x: number, y: number) => boolean
}

/** A creature's space: top-left square, size, and the height its feet are at (feet). */
export interface Space {
  cell: string
  size: string
  z?: number
}

/** Default heights in feet of the things that block sight. */
export const LINE_HEIGHTS: Record<string, number> = {
  wall: 15,
  rough: Infinity,
  timber: 12,
  palisade: 10,
  fence: 4,
  hedge: 6,
  cliff: Infinity,
  rope: 0,
  railing: 3,
  drystone: 4,
  ruined: 4,
  logs: 12,
  battlement: 15,
  'iron-fence': 4,
  chain: 0,
  canvas: 8
}
export const DOOR_HEIGHT = 10
const OBJECT_HEIGHTS: Record<string, number> = {
  bookcase: 7,
  statue: 7,
  pillar: Infinity,
  stalagmite: 8,
  tree: 30,
  pine: 40,
  'dead-tree': 25,
  boulder: 5,
  tent: 8,
  haystack: 6,
  mast: 40
}

/** How tall creatures are, in feet. Eyes are near the top. */
export const CREATURE_HEIGHT: Record<string, number> = { tiny: 1, small: 3, medium: 6, large: 8, huge: 14, gargantuan: 20 }
const tall = (size: string): number => CREATURE_HEIGHT[size] ?? 6

/** How tall a blocking shape is. */
export function shapeHeight(sh: Shape): number {
  if (sh.height !== undefined) return sh.height
  if (sh.type === 'line') return LINE_HEIGHTS[sh.style ?? 'wall'] ?? 15
  if (isOpening(sh)) return DOOR_HEIGHT
  if (sh.type === 'object') return OBJECT_HEIGHTS[sh.what] ?? objectDef(sh.what).tall ?? (objectDef(sh.what).blocks === 'none' ? 6 : 8)
  // Wall rects, polygons and circles are solid rock or masonry.
  return Infinity
}

const unitKey = (x: number, y: number, horiz: boolean): string => `${horiz ? 'h' : 'v'}${x},${y}`
const isInt = (n: number): boolean => Math.abs(n - Math.round(n)) < 1e-9

/**
 * Everything that blocks shots (or sight: `what`), with heights. Like sightBlockers (open doors clear their edge),
 * but each wall keeps its own height; where two meet on one edge the taller counts. Openings that let shots
 * through but give cover (bars, slits, open windows) are listed too, with `gives`.
 */
export function heightWalls(scene: { grid: { cols: number; rows: number }; map: Shape[] }, what: keyof Lets = 'shoot'): Wall[] {
  const units = new Map<string, number>()
  const out: Wall[] = []
  const doors: Opening[] = []
  for (const sh of scene.map) {
    if (isOpening(sh)) {
      doors.push(sh)
      continue
    }
    const h = shapeHeight(sh)
    if (h <= 0) continue
    for (const s of sightBlockers({ grid: scene.grid, map: [sh] })) {
      const horiz = isInt(s.a.y) && Math.abs(s.a.y - s.b.y) < 1e-9 && isInt(s.a.x) && isInt(s.b.x)
      const vert = isInt(s.a.x) && Math.abs(s.a.x - s.b.x) < 1e-9 && isInt(s.a.y) && isInt(s.b.y)
      if (horiz && s.a.x !== s.b.x) {
        const y = Math.round(s.a.y)
        for (let x = Math.round(Math.min(s.a.x, s.b.x)); x < Math.round(Math.max(s.a.x, s.b.x)); x++) {
          const k = unitKey(x, y, true)
          units.set(k, Math.max(units.get(k) ?? 0, h))
        }
      } else if (vert && s.a.y !== s.b.y) {
        const x = Math.round(s.a.x)
        for (let y = Math.round(Math.min(s.a.y, s.b.y)); y < Math.round(Math.max(s.a.y, s.b.y)); y++) {
          const k = unitKey(x, y, false)
          units.set(k, Math.max(units.get(k) ?? 0, h))
        }
      } else out.push({ ...s, h })
    }
  }
  for (const d of doors) {
    const [through, gives] = [letsThrough(d)[what], coverOf(d)]
    let edges: Seg[] = []
    try {
      edges = openingEdges(d)
    } catch {
      // A bad square is reported elsewhere.
    }
    for (const e of edges) {
      const k = unitKey(e.a.x, e.a.y, e.a.y === e.b.y)
      if (through) units.delete(k)
      // A shut door is as tall as its wall (there is wall above it), or its own height.
      else units.set(k, d.height ?? units.get(k) ?? DOOR_HEIGHT)
      if (through && gives) out.push({ ...e, h: d.height ?? DOOR_HEIGHT, gives })
    }
  }
  // Join neighbouring unit edges of the same height back into long walls.
  const done = new Set<string>()
  for (const [k, h] of units) {
    if (done.has(k)) continue
    const horiz = k[0] === 'h'
    const [x, y] = k.slice(1).split(',').map(Number)
    let s = horiz ? x : y
    let e = s + 1
    const key = (i: number): string => (horiz ? unitKey(i, y, true) : unitKey(x, i, false))
    while (units.get(key(s - 1)) === h && !done.has(key(s - 1))) s--
    while (units.get(key(e)) === h && !done.has(key(e))) e++
    for (let i = s; i < e; i++) done.add(key(i))
    out.push(horiz ? { a: { x: s, y }, b: { x: e, y }, h } : { a: { x, y: s }, b: { x, y: e }, h })
  }
  return out
}

/** Raised ground under a square: the highest elevation of the floor areas covering its centre (0 when none). */
export function groundAt(scene: { map: Shape[] }, col: number, row: number): number {
  const x = col + 0.5
  const y = row + 0.5
  let best: number | null = null
  for (const sh of scene.map) {
    if (sh.elevation === undefined) continue
    let inside = false
    try {
      if (sh.type === 'rect') {
        const a = parseCell(sh.from)
        const b = parseCell(sh.to)
        inside = col >= Math.min(a.col, b.col) && col <= Math.max(a.col, b.col) && row >= Math.min(a.row, b.row) && row <= Math.max(a.row, b.row)
      } else if (sh.type === 'polygon') inside = new RowSpans(sh.points.map(corner)).has(x, y)
      else if (sh.type === 'circle') {
        const c = parseCell(sh.center)
        inside = Math.hypot(x - (c.col + 0.5), y - (c.row + 0.5)) <= sh.radius + 1e-9
      }
    } catch {
      inside = false
    }
    if (inside) best = best === null ? sh.elevation : Math.max(best, sh.elevation)
  }
  return best ?? 0
}

/** Where a creature's feet are: the highest ground under it (raised, or sunken like a pit), plus its own elevation. */
export function standingHeight(scene: { map: Shape[] }, t: { cell: string; size: string; elevation?: number }): number {
  const c = parseCell(t.cell)
  let ground = -Infinity
  for (const q of footprint(c, t.size as TokenSize)) ground = Math.max(ground, groundAt(scene, q.col, q.row))
  return (Number.isFinite(ground) ? ground : 0) + (t.elevation ?? 0)
}

/** Points are pulled this far into their square, so a line along a wall or through its end is never a coin toss. */
const INSET = 0.02

const side = (p: Pt, q: Pt, r: Pt): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)

/** Does the line from a to b cross the wall s? Touching a wall's end counts as crossing it. */
export function cuts(a: Pt, b: Pt, s: Seg): boolean {
  const d1 = side(s.a, s.b, a)
  const d2 = side(s.a, s.b, b)
  if (!((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9))) return false
  const d3 = side(a, b, s.a)
  const d4 = side(a, b, s.b)
  return d3 * d4 <= 1e-12
}

/** Is a line from a (ha feet up) to b (hb feet up) stopped by a wall, or by the floor of a storey between them? */
function blocked(a: Pt, ha: number, b: Pt, hb: number, walls: Wall[], slabs: Slab[]): boolean {
  for (const s of slabs) {
    if (ha >= s.z === hb >= s.z) continue
    const t = (s.z - ha) / (hb - ha)
    if (!s.open(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return true
  }
  for (const w of walls) {
    if (!cuts(a, b, w)) continue
    if (w.h === Infinity && w.base === undefined) return true
    // How far along the line it crosses, and how high the line is there.
    const d1 = side(w.a, w.b, a)
    const d2 = side(w.a, w.b, b)
    const t = d1 / (d1 - d2)
    const z = ha + (hb - ha) * t
    if (z < w.h && (w.base === undefined || z >= w.base)) return true
  }
  return false
}

function box(sp: Space): { x0: number; y0: number; n: number } {
  const c = parseCell(sp.cell)
  return { x0: c.col, y0: c.row, n: sizeSquares(sp.size as TokenSize) }
}

/** Pull a point a little toward a centre. */
function inset(p: Pt, cx: number, cy: number): Pt {
  const dx = cx - p.x
  const dy = cy - p.y
  return { x: p.x + Math.sign(dx) * Math.min(INSET, Math.abs(dx)), y: p.y + Math.sign(dy) * Math.min(INSET, Math.abs(dy)) }
}

/** Every grid corner of a space (a large creature has 9), pulled into the space. */
function spaceCorners(sp: Space): Pt[] {
  const { x0, y0, n } = box(sp)
  const cx = x0 + n / 2
  const cy = y0 + n / 2
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) out.push(inset({ x: x0 + i, y: y0 + j }, cx, cy))
  return out
}

/** The four corners of one square, pulled into it. */
function squareCorners(col: number, row: number): Pt[] {
  const cx = col + 0.5
  const cy = row + 0.5
  return [
    { x: col, y: row },
    { x: col + 1, y: row },
    { x: col, y: row + 1 },
    { x: col + 1, y: row + 1 }
  ].map((p) => inset(p, cx, cy))
}

/** Points tested to see if anything at all gets through: square centres and points near their corners. */
const SAMPLES: [number, number][] = [
  [0.5, 0.5],
  [0.15, 0.15],
  [0.85, 0.15],
  [0.15, 0.85],
  [0.85, 0.85]
]

function samplePoints(sp: Space): Pt[] {
  const c = parseCell(sp.cell)
  return footprint(c, sp.size as TokenSize).flatMap((q) => SAMPLES.map(([dx, dy]) => ({ x: q.col + dx, y: q.row + dy })))
}

/** Eye height of the attacker, and the height its lines aim at on the target (the middle of it). */
const eye = (sp: Space): number => (sp.z ?? 0) + tall(sp.size) * 0.9
const middle = (sp: Space): number => (sp.z ?? 0) + tall(sp.size) * 0.5

/** The fewest lines cut, over the attacker's corners and the target's squares (0 to 4). */
export function fewestCut(walls: Wall[], from: Space, to: Space, slabs: Slab[] = []): number {
  let best = 4
  const ha = eye(from)
  const hb = middle(to)
  const corners = spaceCorners(from)
  const squares = footprint(parseCell(to.cell), to.size as TokenSize)
  for (const c of corners) {
    for (const q of squares) {
      let n = 0
      for (const p of squareCorners(q.col, q.row)) {
        if (blocked(c, ha, p, hb, walls, slabs)) n++
        if (n >= best) break
      }
      if (n < best) best = n
      if (best === 0) return 0
    }
  }
  return best
}

/** Can anything get from one space to the other at all (an arrow slit, a head over a wall)? */
export function anyLine(walls: Wall[], from: Space, to: Space, slabs: Slab[] = []): boolean {
  const a = [...spaceCorners(from), ...samplePoints(from)]
  const b = samplePoints(to)
  const ha = eye(from)
  const heights = [middle(to), (to.z ?? 0) + tall(to.size) * 0.95]
  return a.some((p) => b.some((q) => heights.some((hb) => !blocked(p, ha, q, hb, walls, slabs))))
}

/**
 * Cover from walls (and anything else given as walls). Shooting through bars, a slit or a window gives the target
 * its cover, unless the shooter stands right at it.
 */
export function coverFrom(walls: Wall[], from: Space, to: Space, slabs: Slab[] = []): CoverLevel {
  if (!walls.some((w) => w.gives)) return plainCover(walls, from, to, slabs)
  const solid = walls.filter((w) => !w.gives)
  let cover = plainCover(solid, from, to, slabs)
  if (cover === 'total') return cover
  const { x0, y0, n } = box(from)
  const at = (p: Pt): boolean => p.x >= x0 && p.x <= x0 + n && p.y >= y0 && p.y <= y0 + n
  for (const gives of ['half', 'three-quarters'] as const) {
    const far = walls.filter((w) => w.gives === gives && !(at(w.a) && at(w.b)))
    if (!far.length) continue
    // As much of the target as is seen only through them.
    const shut = plainCover([...solid, ...far], from, to, slabs)
    if (shut !== 'none') cover = moreCover(cover, shut === 'half' ? 'half' : gives)
  }
  return cover
}

function plainCover(walls: Wall[], from: Space, to: Space, slabs: Slab[]): CoverLevel {
  const n = fewestCut(walls, from, to, slabs)
  if (n === 0) return 'none'
  if (n <= 2) return 'half'
  return n === 4 && !anyLine(walls, from, to, slabs) ? 'total' : 'three-quarters'
}

/** A creature's space as four walls as tall as it is (shrunk a little, so creatures side by side leave a gap). */
export function spaceWalls(sp: Space, shrink = 0.1): Wall[] {
  const { x0, y0, n } = box(sp)
  const h = (sp.z ?? 0) + tall(sp.size)
  const base = sp.z ?? 0
  const a = { x: x0 + shrink, y: y0 + shrink }
  const b = { x: x0 + n - shrink, y: y0 + shrink }
  const c = { x: x0 + n - shrink, y: y0 + n - shrink }
  const d = { x: x0 + shrink, y: y0 + n - shrink }
  return [
    { a, b, h, base },
    { a: b, b: c, h, base },
    { a: c, b: d, h, base },
    { a: d, b: a, h, base }
  ]
}

/** The walls of a scene for cover checks: every floor's, each at its own height. */
export function sceneWalls(scene: Pick<Scene, 'grid' | 'map' | 'floors' | 'tokens'>, what: keyof Lets = 'shoot'): Wall[] {
  if (!scene.floors?.length) return heightWalls(scene, what)
  return levelsOf(scene).flatMap((level) => {
    const base = floorHeight(scene, level)
    // Nothing on one storey stands taller than the floor above it.
    const up = nextFloor(scene, level, 1)
    const roof = up === undefined ? Infinity : floorHeight(scene, up)
    const lowest = nextFloor(scene, level, -1) === undefined
    return heightWalls(onFloor(scene, level), what).map((w) => ({ ...w, h: Math.min(base + w.h, roof), ...(lowest ? {} : { base }) }))
  })
}

/** The floors between the storeys of a scene. */
export function sceneSlabs(scene: FlooredScene): Slab[] {
  return levelsOf(scene)
    .slice(1)
    .map((level) => ({ z: floorHeight(scene, level), open: (x, y) => seenThrough(scene, level, x, y) }))
}

export const COVER_TEXT: Record<CoverLevel, string> = {
  none: 'clear',
  half: 'half cover (+2 AC and Dex saves)',
  'three-quarters': 'three-quarters cover (+5 AC and Dex saves)',
  total: "total cover (can't be targeted directly)"
}

/** The stronger of two cover levels. */
export function moreCover(a: CoverLevel, b: CoverLevel): CoverLevel {
  const order: CoverLevel[] = ['none', 'half', 'three-quarters', 'total']
  return order[Math.max(order.indexOf(a), order.indexOf(b))]
}
