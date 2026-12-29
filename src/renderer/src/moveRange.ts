import { Container, Graphics } from 'pixi.js'
import { parseCell } from '../../shared/grid'
import { CELL, MARGIN } from './mapDraw'

/** The blue squares: where the creature whose turn it is can still walk. Drawn under the tokens. */
export class MoveRangeLayer {
  readonly view = new Container()
  private g = new Graphics()
  private key = ''

  constructor() {
    this.view.addChild(this.g)
    this.view.label = 'move-range'
  }

  /** `size`: how many squares wide the token is (every square it could cover is coloured). */
  set(cells: readonly string[], size = 1): void {
    const key = `${size}:${cells.join(',')}`
    if (key === this.key) return
    this.key = key
    this.g.clear()
    const seen = new Set<string>()
    for (const name of cells) {
      const c = parseCell(name)
      for (let dc = 0; dc < size; dc++)
        for (let dr = 0; dr < size; dr++) {
          const k = `${c.col + dc},${c.row + dr}`
          if (seen.has(k)) continue
          seen.add(k)
          this.g.roundRect(MARGIN + (c.col + dc) * CELL + 3, MARGIN + (c.row + dr) * CELL + 3, CELL - 6, CELL - 6, 5)
        }
    }
    if (seen.size) this.g.fill({ color: 0x2b7de9, alpha: 0.4 }).stroke({ color: 0xbfe6ff, width: 1.5, alpha: 0.7 })
  }
}
