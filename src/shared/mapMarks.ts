import { z } from 'zod'
import { formatCell, parseCell, type Cell, type GridSize } from './grid'
import { footprint, sizeSquares, type TokenSize } from './geometry'

/**
 * Shapes on the battlemap ("marks"): cones, circles, squares, rectangles, lines and custom outlines that
 * the player (or the GM) puts down to plan an area spell, mark a kill zone or outline a room. They are markers
 * only: they don't block sight or movement, and the app never rolls anything for them. The app does say
 * who is inside one (a square counts when its centre is inside, the same rule as auras).
 *
 * Positions are in squares from A1's top-left corner (x right, y down), so 0.5 is the middle of a square
 * and 1 is the line between two squares. Sizes are in feet.
 */

export const MARK_KINDS = ['circle', 'square', 'rect', 'cone', 'line', 'custom'] as const
export type MarkKind = (typeof MARK_KINDS)[number]

/** The names the player sees for each kind. */
export const MARK_LABELS: Record<MarkKind, string> = {
  circle: 'Circle',
  square: 'Square',
  rect: 'Rectangle',
  cone: 'Cone',
  line: 'Line',
  custom: 'Custom'
}

/** Colours on offer in the shapes panel (the first is the default). */
export const MARK_COLORS = ['#f2c94c', '#ff6b4a', '#4fb4ff', '#7ee07e', '#c58cff', '#ffffff', '#ff9ad5', '#2b2b2b'] as const

/** How many shapes one map can hold. */
export const MARK_LIMIT = 40

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like "#ff7a1a".')
const Pt = z.object({ x: z.number().min(-400).max(400), y: z.number().min(-400).max(400) })

export const MarkSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(MARK_KINDS),
  /** A name shown on the map ("Fireball", "Kill zone"). */
  name: z.string().max(40).optional(),
  /** circle: the centre; square/rect: the centre; cone/line: the point it starts from; custom: its anchor. Squares from A1's corner. */
  x: z.number().min(-50).max(250),
  y: z.number().min(-50).max(250),
  /** Feet. circle: radius; square: side; cone/line: length. */
  size: z.number().min(1).max(1000).optional(),
  /** Feet. rect: width (along facing); line: width (default 5). */
  width: z.number().min(1).max(1000).optional(),
  /** Feet. rect: height (across facing). */
  height: z.number().min(1).max(1000).optional(),
  /** Degrees (0 = east/right, 90 = south/down): where a cone or line points, how a square, rectangle or custom shape is turned. */
  facing: z.number().min(-720).max(720).optional(),
  /** custom: the corners, in squares from the anchor (before turning). */
  points: z.array(Pt).min(3).max(64).optional(),
  color: Color.optional(),
  /** Follows this token (its id): x and y are then from the token's centre. */
  token: z.string().max(80).optional(),
  /** The floor it lies on (left out: the ground floor); one that follows a token is on the token's floor. */
  floor: z.number().int().min(-20).max(40).optional(),
  /** Who put it down. */
  by: z.enum(['player', 'gm']).default('player')
})
export type Mark = z.infer<typeof MarkSchema>
export type MarkInput = z.input<typeof MarkSchema>

/** What the window gets: where the shape is now (a followed token resolved) and who the player can see inside. */
export interface MarkView extends Mark {
  /** The shape's position after following its token (squares). */
  at: { x: number; y: number }
  /** Names of the tokens inside that the player can see. */
  inside: string[]
  /** The followed token's name (if the player can see it). */
  follows?: string
}

/** What the window sends: a shape where it is now (absolute squares, even when it follows a token). */
export interface PlayerMarkInput {
  kind: Mark['kind']
  name?: string
  x: number
  y: number
  size?: number
  width?: number
  height?: number
  facing?: number
  points?: Pt2[]
  color?: string
  /** The floor it lies on (left out: the ground floor). */
  floor?: number
  /** Follow this token (one of the player's, or any they can see). */
  token?: string | null
}

/** A shape saved for reuse ("my shapes"): everything but where it is. */
export const SavedMarkSchema = MarkSchema.pick({ kind: true, name: true, size: true, width: true, height: true, facing: true, points: true, color: true })
export type SavedMark = z.infer<typeof SavedMarkSchema>

export interface Pt2 {
  x: number
  y: number
}

/** The shape as geometry in squares: a circle or a polygon. */
export type MarkGeometry = { circle: { x: number; y: number; r: number } } | { poly: Pt2[] }

const rad = (deg: number): number => (deg * Math.PI) / 180

function turn(p: Pt2, deg: number): Pt2 {
  const a = rad(deg)
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

/** The shape's geometry in squares, placed at `at` (its x/y, or where its token puts it). */
export function markGeometry(m: Mark, at: Pt2 = { x: m.x, y: m.y }, feetPerSquare = 5): MarkGeometry {
  const sq = (ft: number | undefined, dflt: number): number => (ft ?? dflt) / (feetPerSquare || 5)
  const f = m.facing ?? 0
  const place = (pts: Pt2[]): MarkGeometry => ({ poly: pts.map((p) => turn(p, f)).map((p) => ({ x: at.x + p.x, y: at.y + p.y })) })
  switch (m.kind) {
    case 'circle':
      return { circle: { x: at.x, y: at.y, r: sq(m.size, 20) } }
    case 'square': {
      const h = sq(m.size, 10) / 2
      return place([{ x: -h, y: -h }, { x: h, y: -h }, { x: h, y: h }, { x: -h, y: h }])
    }
    case 'rect': {
      const w = sq(m.width ?? m.size, 10) / 2
      const h = sq(m.height ?? m.size, 10) / 2
      return place([{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }])
    }
    case 'cone': {
      // A cone's width at any point along it equals its distance from the start (2024 rules).
      const l = sq(m.size, 15)
      return place([{ x: 0, y: 0 }, { x: l, y: -l / 2 }, { x: l, y: l / 2 }])
    }
    case 'line': {
      const l = sq(m.size, 30)
      const w = sq(m.width, 5) / 2
      return place([{ x: 0, y: -w }, { x: l, y: -w }, { x: l, y: w }, { x: 0, y: w }])
    }
    case 'custom':
      return place(m.points ?? [])
  }
}

/** Is a point (in squares) inside the shape? Points on the edge count. */
export function pointInMark(g: MarkGeometry, px: number, py: number): boolean {
  const eps = 1e-6
  if ('circle' in g) return Math.hypot(px - g.circle.x, py - g.circle.y) <= g.circle.r + eps
  const pts = g.poly
  if (pts.length < 3) return false
  // On an edge?
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < eps) continue
    const cross = Math.abs((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) / len
    const dot = ((px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y)) / (len * len)
    if (cross <= eps && dot >= -eps && dot <= 1 + eps) return true
  }
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** The shape's bounding box in squares. */
export function markBounds(g: MarkGeometry): { x0: number; y0: number; x1: number; y1: number } {
  if ('circle' in g) return { x0: g.circle.x - g.circle.r, y0: g.circle.y - g.circle.r, x1: g.circle.x + g.circle.r, y1: g.circle.y + g.circle.r }
  const xs = g.poly.map((p) => p.x)
  const ys = g.poly.map((p) => p.y)
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}

/** The squares inside (a square counts when its centre is inside). */
export function markSquares(g: MarkGeometry, grid: GridSize): Cell[] {
  const b = markBounds(g)
  const out: Cell[] = []
  for (let r = Math.max(0, Math.floor(b.y0)); r <= Math.min(grid.rows - 1, Math.ceil(b.y1)); r++)
    for (let c = Math.max(0, Math.floor(b.x0)); c <= Math.min(grid.cols - 1, Math.ceil(b.x1)); c++) if (pointInMark(g, c + 0.5, r + 0.5)) out.push({ col: c, row: r })
  return out
}

/** Is any square of a token inside? */
export function tokenInMark(g: MarkGeometry, t: { cell: string; size: string }): boolean {
  return footprint(parseCell(t.cell), t.size as TokenSize).some((c) => pointInMark(g, c.col + 0.5, c.row + 0.5))
}

/** A token's centre in squares. */
export function tokenCentre(t: { cell: string; size: string }): Pt2 {
  const c = parseCell(t.cell)
  const n = sizeSquares(t.size as TokenSize)
  return { x: c.col + n / 2, y: c.row + n / 2 }
}

/** Where a shape is now: its x/y, or offset from the centre of the token it follows. Null when that token is gone. */
export function markPlace(m: Mark, tokens: { id: string; cell: string; size: string }[]): Pt2 | null {
  if (!m.token) return { x: m.x, y: m.y }
  const t = tokens.find((x) => x.id === m.token)
  if (!t) return null
  const c = tokenCentre(t)
  return { x: c.x + m.x, y: c.y + m.y }
}

/** Snap to the nearest half square (square corners, edge middles and centres). */
export function snapHalf(v: number): number {
  return Math.round(v * 2) / 2
}

/** Snap a length in feet to whole squares (at least one). */
export function snapFeet(ft: number, feetPerSquare = 5): number {
  const f = feetPerSquare || 5
  return Math.max(f, Math.round(ft / f) * f)
}

/** A short id from a name or kind: "Fireball" -> "fireball", then "fireball-2". */
export function markIdFrom(base: string, taken: Set<string>): string {
  const stem =
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'shape'
  let id = stem
  for (let i = 2; taken.has(id); i++) id = `${stem}-${i}`
  return id
}

/** "15 ft cone", "20 ft radius circle", "10 × 20 ft rectangle", "custom shape". */
export function markSizeText(m: Mark): string {
  switch (m.kind) {
    case 'circle':
      return `${m.size ?? 20} ft radius circle`
    case 'square':
      return `${m.size ?? 10} ft square`
    case 'rect':
      return `${m.width ?? m.size ?? 10} × ${m.height ?? m.size ?? 10} ft rectangle`
    case 'cone':
      return `${m.size ?? 15} ft cone`
    case 'line':
      return `${m.size ?? 30} × ${m.width ?? 5} ft line`
    case 'custom':
      return `custom shape with ${m.points?.length ?? 0} corners`
  }
}

/** Compass words for a facing: 0 = east, 90 = south. */
export function facingWord(deg: number): string {
  const names = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8
  return names[i]
}

/** The square a point (in squares) lies in, or on the corner of: "D4". */
export function pointCell(p: Pt2): string {
  return formatCell({ col: Math.max(0, Math.floor(p.x)), row: Math.max(0, Math.floor(p.y)) })
}

/** Where a point sits, for the GM: "H6", or "the top-left corner of H6" when it is on a grid corner. */
export function pointWhere(p: Pt2): string {
  const onCorner = Math.abs(p.x - Math.round(p.x)) < 0.01 && Math.abs(p.y - Math.round(p.y)) < 0.01
  if (!onCorner) return pointCell(p)
  return `the top-left corner of ${pointCell({ x: Math.round(p.x) + 0.5, y: Math.round(p.y) + 0.5 })}`
}

/** One line about a shape: "Fireball (20 ft radius circle) centred at D4". */
export function describeMark(m: Mark, at: Pt2 | null, followsName?: string): string {
  const name = m.name ? `"${m.name}" ` : ''
  const where = !at
    ? 'its token is gone'
    : m.kind === 'cone' || m.kind === 'line'
      ? `from ${pointWhere(at)} pointing ${facingWord(m.facing ?? 0)}`
      : `centred on ${pointWhere(at)}`
  const follow = m.token ? `, following ${followsName ?? m.token}` : ''
  return `${name}${markSizeText(m)} ${where}${follow}`
}
