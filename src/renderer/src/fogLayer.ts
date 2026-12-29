import { Container, Graphics, Sprite, Texture, type TextureSource } from 'pixi.js'
import type { SceneView } from '../../shared/scene'
import { isOpening } from '../../shared/openings'
import { computeSight, pointVisible, type LightSource, type Pt, type Viewer } from '../../shared/sight'
import { parseCell } from '../../shared/grid'
import { sizeSquares, type TokenSize } from '../../shared/geometry'
import { CELL, MARGIN } from './mapDraw'

/**
 * The fog over the map: black where nothing has been seen, dimmed where it has been explored,
 * clear where the party sees now. Worked out here with the same sight rules the main process
 * uses, so it follows tokens smoothly while they walk.
 */
export class FogLayer {
  readonly view = new Container()
  /**
   * What the party sees now, as a mask for what is drawn above the fog (spell effects in the air). `on` is false
   * without fog. `open` is every square but the ones the GM keeps dark whatever anyone sees (needed when `keptDark`).
   */
  readonly seen = new Graphics()
  readonly open = new Graphics()
  on = false
  keptDark = false
  private sprite: Sprite | null = null
  private canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d')!
  private res = 16
  private key = ''
  private sceneKey = ''
  /** Squares seen while walking, before the main process has saved them. */
  private localSeen = new Set<number>()
  private lastViewerCells = ''
  private sight: ReturnType<typeof computeSight> | null = null
  /**
   * The part of the change key (and the map's lights) that only changes with the scene's map or fog: worked out
   * once per scene update, not on every frame a token walks.
   */
  private staticFor: { map: SceneView['map']; fog: SceneView['fog']; feet: number } | null = null
  private staticKey = ''
  private mapLights: LightSource[] = []
  private gaps: (col: number, row: number) => boolean = () => false

  /** Where each token is drawn now, in squares (centre). */
  constructor(private positionOf: (id: string) => { x: number; y: number } | null) {}

  /** The fog's own picture (its alpha is how dark it is), for what stands on the map; null without fog. */
  get source(): TextureSource | null {
    return this.on && this.sprite?.visible && this.view.visible ? this.sprite.texture.source : null
  }

  clear(): void {
    if (this.sprite) this.sprite.visible = false
    this.on = this.keptDark = false
    this.seen.clear()
    this.open.clear()
  }

  /** `level` and `gaps`: on a map with several floors, which one this is and where the floor below shows through it. */
  update(scene: SceneView | null, level = 0, gaps: (col: number, row: number) => boolean = () => false): void {
    this.gaps = gaps
    const fog = scene?.fog
    if (!scene || !fog) {
      this.clear()
      this.key = ''
      return
    }
    const sk = `${scene.id}:${level}:${scene.grid.cols}x${scene.grid.rows}`
    if (sk !== this.sceneKey) {
      this.sceneKey = sk
      this.localSeen.clear()
      this.lastViewerCells = ''
      this.key = ''
      const { cols, rows } = scene.grid
      this.res = Math.max(4, Math.min(16, Math.floor(4096 / Math.max(cols, rows))))
      this.canvas.width = cols * this.res
      this.canvas.height = rows * this.res
      this.sprite?.destroy({ texture: true })
      this.sprite = new Sprite(Texture.from(this.canvas))
      this.sprite.position.set(MARGIN, MARGIN)
      this.sprite.scale.set(CELL / this.res)
      this.view.addChild(this.sprite)
    }
    const feet = scene.grid.feet || 5
    const st = this.staticFor
    if (!st || st.map !== scene.map || st.fog !== fog || st.feet !== feet) {
      this.staticFor = { map: scene.map, fog, feet }
      this.staticKey = JSON.stringify([scene.map.filter((m) => isOpening(m) || m.type === 'line' || m.type === 'light' || m.kind === 'wall').length, scene.map, fog])
      this.mapLights = []
      for (const s of scene.map) {
        if (s.type !== 'light') continue
        try {
          const c = parseCell(s.cell)
          this.mapLights.push({ x: c.col + 0.5, y: c.row + 0.5, bright: s.bright / feet, dim: (s.bright + s.dim) / feet })
        } catch {
          // skip a bad light
        }
      }
    }
    const viewers: Viewer[] = []
    const lights: LightSource[] = [...this.mapLights]
    for (const t of scene.tokens) {
      const at = this.positionOf(t.id) ?? centreOf(t)
      if (t.sight) viewers.push({ ...at, darkvision: t.sight.darkvision })
      if (t.light) lights.push({ ...at, bright: t.light.bright, dim: t.light.dim })
    }
    for (const a of scene.auras ?? []) {
      if (!a.light) continue
      const at = (a.token ? this.positionOf(a.token) : null) ?? { x: a.x, y: a.y }
      lights.push({ ...at, bright: a.light.bright, dim: a.light.dim })
    }
    lights.push(...fog.otherLights)
    const key = `${this.staticKey}|${JSON.stringify([viewers, lights.slice(this.mapLights.length)])}`
    if (key === this.key) return
    this.key = key
    const sight = (this.sight = computeSight(scene, fog.light, viewers, lights))
    this.markSeen(scene, sight, viewers)
    this.draw(scene, sight)
  }

  /** Has the party seen this square (now or before)? Always, on a map without fog. */
  knows(scene: SceneView, col: number, row: number): boolean {
    if (!scene.fog) return true
    const ch = scene.fog.cells[row]?.[col]
    return ch === 'x' || ch === 'L' || scene.fog.through?.[row]?.[col] === '1' || (ch !== 'D' && this.localSeen.has(row * scene.grid.cols + col))
  }

  /** How well they see a spot now (in squares): 1 in sight, less where they only remember it, 0 where they have never looked. */
  sees(scene: SceneView, x: number, y: number): number {
    if (!scene.fog) return 1
    const [c, r] = [Math.floor(x), Math.floor(y)]
    if (scene.fog.cells[r]?.[c] === 'D') return 0
    if ((this.sight && pointVisible(this.sight, x, y)) || scene.fog.cells[r]?.[c] === 'L' || scene.fog.through?.[r]?.[c] === '1') return 1
    return this.knows(scene, c, r) ? 0.3 : 0
  }

  private markSeen(scene: SceneView, sight: ReturnType<typeof computeSight>, viewers: Viewer[]): void {
    const cells = viewers.map((v) => `${Math.floor(v.x)},${Math.floor(v.y)}`).join(';')
    if (cells === this.lastViewerCells) return
    this.lastViewerCells = cells
    const { cols, rows } = scene.grid
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (pointVisible(sight, c + 0.5, r + 0.5)) this.localSeen.add(r * cols + c)
  }

  private draw(scene: SceneView, sight: ReturnType<typeof computeSight>): void {
    const fog = scene.fog!
    const { cols, rows } = scene.grid
    const R = this.res
    const ctx = this.ctx
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.fillStyle = 'rgb(9,7,5)'
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    // Explored squares: dimmed.
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0,0,0,0.45)'
    ctx.beginPath()
    for (let r = 0; r < rows; r++) {
      const row = fog.cells[r] ?? ''
      for (let c = 0; c < cols; c++) {
        const ch = row[c]
        if (ch === 'x' || ch === 'L' || (ch !== 'D' && this.localSeen.has(r * cols + c))) ctx.rect(c * R, r * R, R, R)
      }
    }
    ctx.fill()
    // Always in sight.
    ctx.fillStyle = 'rgba(0,0,0,1)'
    ctx.beginPath()
    for (let r = 0; r < rows; r++) {
      const row = fog.cells[r] ?? ''
      const through = fog.through?.[r]
      for (let c = 0; c < cols; c++) {
        // Seen now from another floor through a gap; and over a gap they know, the floor below has its own fog.
        const gap = (row[c] === 'x' || (row[c] !== 'D' && this.localSeen.has(r * cols + c))) && this.gaps(c, r)
        if (row[c] === 'L' || gap || (through?.[c] === '1' && row[c] !== 'D')) ctx.rect(c * R, r * R, R, R)
      }
    }
    ctx.fill()
    // In sight now.
    const path = (poly: Pt[]): void => {
      ctx.beginPath()
      poly.forEach((p, i) => (i ? ctx.lineTo(p.x * R, p.y * R) : ctx.moveTo(p.x * R, p.y * R)))
      ctx.closePath()
    }
    for (const v of sight.viewers) {
      ctx.save()
      path(v.poly)
      ctx.clip()
      if (!sight.dark) {
        ctx.fillStyle = 'rgba(0,0,0,1)'
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
      } else {
        if (v.at.darkvision > 0) {
          const g = ctx.createRadialGradient(v.at.x * R, v.at.y * R, 0, v.at.x * R, v.at.y * R, v.at.darkvision * R)
          g.addColorStop(0, 'rgba(0,0,0,0.78)')
          g.addColorStop(0.92, 'rgba(0,0,0,0.7)')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = g
          ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
        }
        for (const l of sight.lights) {
          const outer = Math.max(l.at.dim, l.at.bright)
          if (outer <= 0) continue
          ctx.save()
          path(l.poly)
          ctx.clip()
          const g = ctx.createRadialGradient(l.at.x * R, l.at.y * R, 0, l.at.x * R, l.at.y * R, outer * R)
          const b = Math.min(0.999, l.at.bright / outer)
          g.addColorStop(0, 'rgba(0,0,0,1)')
          g.addColorStop(b, 'rgba(0,0,0,1)')
          g.addColorStop(Math.min(1, b + 0.001), 'rgba(0,0,0,0.82)')
          g.addColorStop(0.97, 'rgba(0,0,0,0.74)')
          g.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = g
          ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
          ctx.restore()
        }
      }
      ctx.restore()
    }
    // Kept dark, whatever else.
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'rgb(9,7,5)'
    ctx.beginPath()
    for (let r = 0; r < rows; r++) {
      const row = fog.cells[r] ?? ''
      for (let c = 0; c < cols; c++) if (row[c] === 'D') ctx.rect(c * R, r * R, R, R)
    }
    ctx.fill()
    this.drawMasks(scene, sight)
    if (fog.light === 'dim') {
      ctx.fillStyle = 'rgba(10,12,30,0.22)'
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    }
    if (this.sprite) {
      this.sprite.visible = true
      this.sprite.texture.source.update()
    }
  }

  /** The light of an effect shows wherever the party has a line to it, lit or not. */
  private drawMasks(scene: SceneView, sight: ReturnType<typeof computeSight>): void {
    this.on = true
    this.keptDark = false
    this.seen.clear()
    this.open.clear()
    const box = (g: Graphics, c: number, r: number, n: number): void => void g.rect(MARGIN + c * CELL, MARGIN + r * CELL, n * CELL, CELL).fill(0xffffff)
    for (const v of sight.viewers) if (v.poly.length > 2) this.seen.poly(v.poly.flatMap((p) => [MARGIN + p.x * CELL, MARGIN + p.y * CELL])).fill(0xffffff)
    for (const [r, row] of scene.fog!.cells.entries()) {
      for (const m of row.matchAll(/L+/g)) box(this.seen, m.index, r, m[0].length)
      // Over a gap, and where another floor sees this one through it, as in the fog itself.
      for (let c = 0; c < row.length; c++) {
        if (row[c] === 'D' || row[c] === 'L') continue
        const known = row[c] === 'x' || this.localSeen.has(r * scene.grid.cols + c)
        if (scene.fog!.through?.[r]?.[c] === '1' || (known && this.gaps(c, r))) box(this.seen, c, r, 1)
      }
      for (const m of row.matchAll(/[^D]+/g)) box(this.open, m.index, r, m[0].length)
      if (row.includes('D')) this.keptDark = true
    }
    // Only a mask in use is left out of the picture: an idle one would be drawn, as a white sheet over the map.
    if (!this.keptDark) this.open.clear()
  }
}

function centreOf(t: { cell: string; size: string }): { x: number; y: number } {
  const c = parseCell(t.cell)
  const n = sizeSquares(t.size as TokenSize)
  return { x: c.col + n / 2, y: c.row + n / 2 }
}
