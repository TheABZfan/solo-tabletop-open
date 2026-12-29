import { floorName, floorSeenAt, hasFloor, levelsOf, parseFloorCell } from '../shared/floors'
import { formatCell, parseCell, type Cell } from '../shared/grid'
import type { Scene } from '../shared/scene'
import { TableError } from './jsonStore'

export interface SquareRef {
  at: Cell
  cell: string
  floor: number
  /** The square written so that it always means this floor ("C4@1"); plain "C4" on a map with one floor. */
  ref: string
  /** The middle of the square. */
  point: { x: number; y: number }
}

/** Is this written like a square ("C4", "C4@1")? */
export const isSquare = (ref: string): boolean => parseFloorCell(ref) !== null

/**
 * A square of the map, with its floor. "C4@1" says which; plain "C4" is the floor of whoever acts (`from`), or
 * the first one below with something there when that square is a hole in it.
 */
export function squareRef(scene: Scene, ref: string, from = 0): SquareRef {
  const r = parseFloorCell(ref)
  let at: Cell
  try {
    at = parseCell(r?.cell ?? ref.trim().toUpperCase(), scene.grid)
  } catch (err) {
    throw new TableError((err as Error).message)
  }
  const point = { x: at.col + 0.5, y: at.row + 0.5 }
  if (r?.floor !== undefined && !hasFloor(scene, r.floor)) throw new TableError(noFloor(scene, r.floor))
  const floor = r?.floor ?? floorSeenAt(scene, from, point.x, point.y)
  const cell = formatCell(at)
  return { at, cell, floor, ref: scene.floors?.length ? `${cell}@${floor}` : cell, point }
}

export const floorList = (scene: Scene): string => levelsOf(scene).map((l) => `${l} ${floorName(scene, l)}`).join(', ')
export const noFloor = (scene: Scene, level: number): string => `This map has no floor ${level}. Its floors: ${floorList(scene)}.`
