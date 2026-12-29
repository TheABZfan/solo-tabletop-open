import { formatCell, parseCell } from '../shared/grid'
import { pathFeet } from '../shared/geometry'
import type { GmPath } from '../shared/ipc'
import { TableError } from './jsonStore'
import { newId } from './tableDice'
import type { Table } from './table'

/** The paths the GM is showing on the map (the last 8; cleared when the scene changes). */
export class GmPaths {
  list: GmPath[] = []

  show(t: Table, points: string[], opts: { label?: string; color?: string } = {}): GmPath {
    const scene = t.scene
    if (!scene) throw new TableError('No scene is loaded.')
    const cells = points.map((p) => {
      try {
        return parseCell(p, scene.grid)
      } catch (err) {
        throw new TableError((err as Error).message)
      }
    })
    const { legs, total } = pathFeet(cells, t.rule, scene.grid.feet)
    const p: GmPath = { id: newId(), points: cells.map(formatCell), label: opts.label, color: opts.color, legs, total }
    this.list = [...this.list, p].slice(-8)
    t.emit('change')
    return p
  }
}
