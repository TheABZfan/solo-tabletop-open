import { floorName, floorOf, onFloor, parseFloorCell } from './floors'
import { parseCell } from './grid'
import { isOpen, isOpening, nameOf } from './openings'
import { openingSquares } from './sight'
import { OBJECT_DEFS, type ObjectName } from './mapObjects'
import type { SceneView } from './scene'

/** Labels this many squares away still name a square ("Bar", written beside the counter). */
const LABEL_REACH = 2

const squares = (a: { col: number; row: number }, b: { col: number; row: number }): number => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row))

/** The square and its floor, from "C4" or "C4@1" (floor 1). */
export function onWhichFloor(cell: string): { cell: string; floor: number } {
  const r = parseFloorCell(cell)
  return { cell: r?.cell ?? cell, floor: r?.floor ?? 0 }
}

/** Has the player's side seen this square? (Without fog, everything is.) */
export function squareSeen(scene: SceneView, cell: string): boolean {
  if (!scene.fog) return true
  const c = parseCell(cell)
  const ch = scene.fog.cells[c.row]?.[c.col]
  return ch !== undefined && ch !== '.'
}

/**
 * What the player would call a square they point at: who stands there, a door, a thing on the map, or the nearest label.
 * null when there is nothing to call it, or when they have not seen it (nothing under the fog is given away).
 */
export function squareName(whole: SceneView, ref: string, tokenId?: string | null): string | null {
  const { cell, floor } = onWhichFloor(ref)
  const scene = onFloor(whole, floor)
  const token = scene.tokens.find((t) => (tokenId ? t.id === tokenId : t.cell === cell))
  if (token) return token.name
  if (!squareSeen(scene, cell)) return null
  const at = parseCell(cell)
  let near: { text: string; d: number } | null = null
  for (const s of scene.map) {
    if (isOpening(s) && openingSquares(s).some((q) => q.col === at.col && q.row === at.row) && s.cell === cell) return `the ${isOpen(s) ? 'open ' : ''}${nameOf(s)}`
    if (s.type === 'object') {
      const def = OBJECT_DEFS[s.what as ObjectName] as { w: number; h: number; about: string }
      const c = parseCell(s.cell)
      const turned = Math.round((s.rotate ?? 0) / 90) % 2 !== 0
      const [w, h] = turned ? [s.h ?? def.h, s.w ?? def.w] : [s.w ?? def.w, s.h ?? def.h]
      if (at.col >= c.col && at.col < c.col + Math.max(1, w) && at.row >= c.row && at.row < c.row + Math.max(1, h)) return s.label ?? def.about.replace(/^an? /, 'the ')
    }
    if (s.type === 'label') {
      const d = squares(at, parseCell(s.cell))
      if (d <= LABEL_REACH && (!near || d < near.d) && squareSeen(scene, s.cell)) near = { text: s.text, d }
    }
  }
  return near?.text ?? null
}

/** "6 squares away (30 ft)", counted the simple way; on another floor, which one. */
export function howFar(scene: SceneView, from: { cell: string; floor?: number }, to: string): string {
  const at = onWhichFloor(to)
  const n = squares(parseCell(from.cell), parseCell(at.cell))
  if (at.floor !== floorOf(from)) return `on another floor (${floorName(scene, at.floor)})`
  return n === 0 ? 'where you stand' : `${n} square${n === 1 ? '' : 's'} away (${n * (scene.grid.feet || 5)} ft)`
}

