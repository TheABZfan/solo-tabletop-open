import { CellError, type Cell, type GridSize, formatCell } from './grid'

export type TokenSize = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan'
export const TOKEN_SIZES: TokenSize[] = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']

/** Squares on a side. A token's cell is its top-left square. */
export function sizeSquares(size: TokenSize): number {
  return { tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 }[size]
}

export function footprint(cell: Cell, size: TokenSize): Cell[] {
  const n = sizeSquares(size)
  const out: Cell[] = []
  for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) out.push({ col: cell.col + dc, row: cell.row + dr })
  return out
}

export function assertFits(cell: Cell, size: TokenSize, grid: GridSize, name = 'The token'): void {
  const n = sizeSquares(size)
  if (cell.col < 0 || cell.row < 0 || cell.col + n > grid.cols || cell.row + n > grid.rows) {
    const last = formatCell({ col: grid.cols - n, row: grid.rows - n })
    throw new CellError(
      n === 1
        ? `${formatCell(cell)} is off the map.`
        : `${name} is ${size} (${n}×${n} squares), so its top-left square must be between A1 and ${last}.`
    )
  }
}

export type DiagonalRule = '5' | '5-10-5'

/** Cost of one leg in feet. `parity` is how many diagonals came before (for 5-10-5). */
export function legFeet(
  from: Cell,
  to: Cell,
  rule: DiagonalRule,
  feetPerSquare = 5,
  parity = 0
): { feet: number; diagonals: number } {
  const dx = Math.abs(to.col - from.col)
  const dy = Math.abs(to.row - from.row)
  const diagonals = Math.min(dx, dy)
  const straight = Math.max(dx, dy) - diagonals
  if (rule === '5') return { feet: (straight + diagonals) * feetPerSquare, diagonals }
  let squares = straight
  for (let k = 0; k < diagonals; k++) squares += (parity + k) % 2 === 0 ? 1 : 2
  return { feet: squares * feetPerSquare, diagonals }
}

/** Distance along a path of waypoints. With 5-10-5 the diagonal count carries across legs. */
export function pathFeet(
  cells: Cell[],
  rule: DiagonalRule,
  feetPerSquare = 5
): { legs: number[]; total: number } {
  const legs: number[] = []
  let parity = 0
  for (let i = 1; i < cells.length; i++) {
    const r = legFeet(cells[i - 1], cells[i], rule, feetPerSquare, parity)
    parity += r.diagonals
    legs.push(r.feet)
  }
  return { legs, total: legs.reduce((a, b) => a + b, 0) }
}

/** The way from one point to another, in whole degrees clockwise from north (the top of the map); 0 to 359. */
export function facingToward(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const d = Math.round((Math.atan2(to.x - from.x, -(to.y - from.y)) * 180) / Math.PI)
  return ((d % 360) + 360) % 360
}
