/**
 * Grid coordinates. Columns are letters (A..Z, AA..AZ, BA..), rows are numbers from 1.
 * "C4" is column C, row 4. Internally both are zero-based: { col: 2, row: 3 }.
 */
export interface Cell {
  col: number
  row: number
}

export interface GridSize {
  cols: number
  rows: number
}

export class CellError extends Error {}

const CELL_RE = /^\s*([A-Za-z]{1,3})\s*([0-9]{1,4})\s*$/

export function columnToIndex(letters: string): number {
  let n = 0
  for (const ch of letters.toUpperCase()) {
    n = n * 26 + (ch.charCodeAt(0) - 64)
  }
  return n - 1
}

export function indexToColumn(index: number): string {
  if (!Number.isInteger(index) || index < 0) throw new CellError(`Invalid column index ${index}`)
  let n = index + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

export function formatCell(cell: Cell): string {
  if (!Number.isInteger(cell.row) || cell.row < 0) throw new CellError(`Invalid row index ${cell.row}`)
  return `${indexToColumn(cell.col)}${cell.row + 1}`
}

/** Parse "C4" into a zero-based cell. If a grid is given, the cell must be inside it. */
export function parseCell(input: string, grid?: GridSize): Cell {
  const m = CELL_RE.exec(input)
  if (!m) {
    throw new CellError(
      `"${input}" is not a grid reference. Use a column letter then a row number, like C4 or AA12.`
    )
  }
  const col = columnToIndex(m[1])
  const rowNumber = Number(m[2])
  if (rowNumber < 1) throw new CellError(`Row numbers start at 1, so "${input}" is not on the grid.`)
  const cell = { col, row: rowNumber - 1 }
  if (grid) assertInGrid(cell, grid, input)
  return cell
}

export function assertInGrid(cell: Cell, grid: GridSize, label = formatCell(cell)): void {
  if (cell.col >= grid.cols || cell.row >= grid.rows || cell.col < 0 || cell.row < 0) {
    throw new CellError(
      `${label.trim().toUpperCase()} is off the map. This map runs from A1 to ${formatCell({
        col: grid.cols - 1,
        row: grid.rows - 1
      })}.`
    )
  }
}
