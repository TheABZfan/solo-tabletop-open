import { LOOK_COLORS } from '../shared/auras'
import { z } from 'zod'
import { JsonStore } from './jsonStore'
import { parseCell, formatCell, type Cell } from '../shared/grid'
import { footprint, sizeSquares, type TokenSize } from '../shared/geometry'
import { computeSight, feetToSquares, visibleSquares, RowSpans, type LightSource, type Sight, type Viewer } from '../shared/sight'
import type { FogSettings, Scene, Token } from '../shared/scene'

/** scenes/<id>.fog.json: one string per row, one letter per square. */
export const FogFileSchema = z.object({
  schemaVersion: z.literal(1),
  /** "." never seen, "x" explored, "L" always in sight, "D" kept dark. */
  cells: z.array(z.string().max(400)).max(400).default([]),
  /** The same for the other floors of the map, by level ("1", "-1"). */
  floors: z.record(z.string(), z.array(z.string().max(400)).max(400)).optional()
})
export type FogFile = z.infer<typeof FogFileSchema>

export const FOG_MARKS = ['.', 'x', 'L', 'D'] as const
export type FogMark = (typeof FOG_MARKS)[number]

export class FogStore extends JsonStore<typeof FogFileSchema> {
  constructor(file: string) {
    super(file, FogFileSchema, { whenMissing: () => ({ schemaVersion: 1, cells: [] }) })
  }
}

/** The fog file with one floor's rows changed. */
export const withRows = (f: FogFile | null, level: number, rows: string[]): FogFile =>
  level === 0 ? { schemaVersion: 1, ...f, cells: rows } : { schemaVersion: 1, cells: [], ...f, floors: { ...f?.floors, [level]: rows } }

/** The fog rows for a grid, padded or cut to size; unknown letters count as never seen. */
export function fogRows(f: FogFile | null, grid: { cols: number; rows: number }, level = 0): string[] {
  const cells = level === 0 ? f?.cells : f?.floors?.[level]
  const out: string[] = []
  for (let r = 0; r < grid.rows; r++) {
    const row = cells?.[r] ?? ''
    let s = ''
    for (let c = 0; c < grid.cols; c++) {
      const ch = row[c]
      s += ch === 'x' || ch === 'L' || ch === 'D' ? ch : '.'
    }
    out.push(s)
  }
  return out
}

export function fogSettings(scene: Scene | null): FogSettings | null {
  return scene?.fog?.enabled ? scene.fog : null
}

export function tokenCentre(t: { cell: string; size: string }): { x: number; y: number } {
  const c = parseCell(t.cell)
  const n = sizeSquares(t.size as TokenSize)
  return { x: c.col + n / 2, y: c.row + n / 2 }
}

export function tokenSquares(t: { cell: string; size: string }): Cell[] {
  return footprint(parseCell(t.cell), t.size as TokenSize)
}

/** Lights in the scene: light shapes, and lights carried by tokens that aren't hidden. */
export function sceneLights(scene: Scene, positions: Map<string, string> = new Map()): (LightSource & { tokenId?: string })[] {
  const feet = scene.grid.feet || 5
  const out: (LightSource & { tokenId?: string })[] = []
  for (const sh of scene.map) {
    if (sh.type !== 'light') continue
    try {
      const c = parseCell(sh.cell)
      out.push({ x: c.col + 0.5, y: c.row + 0.5, bright: feetToSquares(sh.bright, feet), dim: feetToSquares(sh.bright + sh.dim, feet), color: sh.color })
    } catch {
      // reported by the scene checks
    }
  }
  for (const t of scene.tokens) {
    if (t.hidden || !t.light) continue
    const at = tokenCentre({ cell: positions.get(t.id) ?? t.cell, size: t.size })
    out.push({ ...at, bright: feetToSquares(t.light.bright, feet), dim: feetToSquares(t.light.bright + t.light.dim, feet), color: t.light.color, tokenId: t.id })
  }
  // Auras that give light (Daylight, a flaming sphere): at their centre, following their token.
  for (const a of scene.auras ?? []) {
    if (!a.light || a.hidden) continue
    let at: { x: number; y: number } | null = null
    let tokenId: string | undefined
    if (a.token) {
      const tok = scene.tokens.find((x) => x.id === a.token)
      if (!tok || tok.hidden) continue
      at = tokenCentre({ cell: positions.get(tok.id) ?? tok.cell, size: tok.size })
      tokenId = tok.id
    } else if (a.cell) {
      try {
        const c = parseCell(a.cell)
        at = { x: c.col + 0.5, y: c.row + 0.5 }
      } catch {
        continue
      }
    }
    if (!at) continue
    out.push({ ...at, bright: feetToSquares(a.light.bright, feet), dim: feetToSquares(a.light.bright + a.light.dim, feet), color: a.color ?? LOOK_COLORS[a.look]?.[0], ...(tokenId ? { tokenId } : {}) })
  }
  return out
}

export interface SightNow {
  sight: Sight
  /** 1 = the party sees this square now (after "always in sight" / "kept dark" marks). */
  visible: Uint8Array
  rows: string[]
  /** Squares seen from another floor through a gap (or by a light from there). */
  through?: Uint8Array
  /** Every floor of a map with several; this object itself is the ground floor's. */
  floors?: Map<number, SightNow>
}

/** Work out the party's sight. `positions` moves tokens for the calculation (squares walked through). */
export function partySight(
  scene: Scene,
  settings: FogSettings,
  rows: string[],
  isViewer: (t: Token) => boolean,
  positions: Map<string, string> = new Map()
): SightNow {
  const feet = scene.grid.feet || 5
  const viewers: Viewer[] = scene.tokens
    .filter(isViewer)
    .map((t) => ({ ...tokenCentre({ cell: positions.get(t.id) ?? t.cell, size: t.size }), darkvision: feetToSquares(t.vision?.darkvision ?? 0, feet) }))
  const sight = computeSight(scene, settings.light, viewers, sceneLights(scene, positions))
  const raw = visibleSquares(sight, scene.grid)
  const { cols } = scene.grid
  const visible = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    const mark = rows[Math.floor(i / cols)]?.[i % cols] ?? '.'
    visible[i] = mark === 'L' ? 1 : mark === 'D' ? 0 : raw[i]
  }
  return { sight, visible, rows }
}

export function squareSeen(now: SightNow, grid: { cols: number; rows: number }, c: Cell, level = 0): boolean {
  const on = now.floors?.get(level) ?? now
  if (c.col < 0 || c.row < 0 || c.col >= grid.cols || c.row >= grid.rows) return false
  return on.visible[c.row * grid.cols + c.col] === 1
}

/** Mark what is seen as explored. Returns the new rows, or null if nothing changed. */
export function exploreRows(rows: string[], seen: Uint8Array[], grid: { cols: number }): string[] | null {
  let changed = false
  const out = rows.map((row, r) => {
    let s = ''
    for (let c = 0; c < row.length; c++) {
      const ch = row[c]
      if (ch === '.' && seen.some((v) => v[r * grid.cols + c] === 1)) {
        s += 'x'
        changed = true
      } else s += ch
    }
    return s
  })
  return changed ? out : null
}

/** An area for reveal_area / hide_area. Circles are in squares, like map circles. */
export const AreaSchema = z.object({
  cells: z.array(z.string().min(2)).max(2000).optional().describe('Single squares, e.g. ["C4", "C5"]'),
  rect: z.object({ from: z.string().min(2), to: z.string().min(2) }).optional().describe('Squares from one corner square to the other, inclusive'),
  circle: z.object({ center: z.string().min(2), radius: z.number().positive().max(200) }).optional().describe('Squares whose centre is within radius squares of this square'),
  polygon: z.array(z.string().min(2)).min(3).max(100).optional().describe('Grid corners, like map polygons'),
  all: z.boolean().optional().describe('The whole map'),
  floor: z.number().int().min(-20).max(40).optional().describe('Which floor of the map (default 0, the ground floor)')
})
export type Area = z.infer<typeof AreaSchema>

export function areaSquares(area: Area, grid: { cols: number; rows: number }): Cell[] {
  const out = new Map<string, Cell>()
  const add = (c: Cell): void => {
    if (c.col >= 0 && c.row >= 0 && c.col < grid.cols && c.row < grid.rows) out.set(`${c.col},${c.row}`, c)
  }
  if (area.all) for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) add({ col: c, row: r })
  for (const ref of area.cells ?? []) add(parseCell(ref, grid))
  if (area.rect) {
    const a = parseCell(area.rect.from, grid)
    const b = parseCell(area.rect.to, grid)
    for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++)
      for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++) add({ col: c, row: r })
  }
  if (area.circle) {
    const m = parseCell(area.circle.center, grid)
    const R = area.circle.radius
    for (let r = Math.floor(m.row - R); r <= Math.ceil(m.row + R); r++)
      for (let c = Math.floor(m.col - R); c <= Math.ceil(m.col + R); c++) if (Math.hypot(c - m.col, r - m.row) <= R + 1e-9) add({ col: c, row: r })
  }
  if (area.polygon) {
    const pts = area.polygon.map((p) => {
      const c = parseCell(p, { cols: grid.cols + 1, rows: grid.rows + 1 })
      return { x: c.col, y: c.row }
    })
    const spans = new RowSpans(pts)
    for (let r = 0; r < grid.rows; r++) for (let c = 0; c < grid.cols; c++) if (spans.has(c + 0.5, r + 0.5)) add({ col: c, row: r })
  }
  return [...out.values()]
}

export function paintRows(rows: string[], squares: Cell[], mark: FogMark, keep?: (old: string) => boolean): string[] {
  const grid = rows.map((r) => r.split(''))
  for (const c of squares) {
    const row = grid[c.row]
    if (!row || c.col >= row.length) continue
    if (keep && keep(row[c.col])) continue
    row[c.col] = mark
  }
  return grid.map((r) => r.join(''))
}

export function countMarks(rows: string[]): { explored: number; lit: number; dark: number; total: number } {
  let explored = 0
  let lit = 0
  let dark = 0
  let total = 0
  for (const r of rows)
    for (const ch of r) {
      total++
      if (ch === 'x') explored++
      else if (ch === 'L') lit++
      else if (ch === 'D') dark++
    }
  return { explored, lit, dark, total }
}

export { formatCell }
