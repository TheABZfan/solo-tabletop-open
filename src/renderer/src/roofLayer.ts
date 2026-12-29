import { Container, Texture, type TextureSource } from 'pixi.js'
import type { SceneView } from '../../shared/scene'
import { onFloor } from '../../shared/floors'
import { WALL } from '../../shared/raise'
import { buildingAt, buildingsOn, roofBaseFeet, roofMesh, underSky, SEEN_FROM, type Building } from '../../shared/roofs'
import { PLAIN_LIGHT, RaisedPart, type Camera, type LightRead } from './raisedLayer'

/**
 * The roofs of the houses on the floor they look at. A roof lifts by itself while one of the party is under it (or
 * somebody they can see has the turn there), and stays off when the player or the GM took it off (scene.look).
 */

interface Roof {
  b: Building
  part: RaisedPart
  /** Taken off by hand. */
  off: boolean
  /** On (1) or lifted (0), and on the way between. */
  on: number
  shut: boolean
  /** How high its eaves hang, in squares. */
  eaves: number
}

/** How fast a roof comes off, in ms. */
const LIFT_MS = 320

export class RoofLayer {
  readonly view = new Container()
  private roofs: Roof[] = []
  private key = ''
  private cam: Camera = { x: 0, y: 0, h: 20 }
  private light: LightRead = PLAIN_LIGHT
  /** The fog, read from further off: a house is seen by its roof before anyone has walked round it. */
  private fogCanvas = document.createElement('canvas')
  private fogTexture: Texture | null = null
  private foggy = false

  clear(): void {
    this.view.removeChildren()
    for (const r of this.roofs) r.part.destroy()
    this.roofs = []
    this.key = ''
  }

  /** The scene, the floor or who took which roof off changed. */
  show(scene: SceneView, level: number): void {
    const one = onFloor(scene, level)
    const ground = onFloor(scene, 0)
    const list = level >= 0 && underSky(ground, scene.look?.sky) ? buildingsOn(one) : []
    const key = JSON.stringify([scene.id, level, scene.grid, scene.look?.roof, list.map((b) => [b.id, b.size]), (scene.floors ?? []).map((f) => [f.level, f.height, f.map.length])])
    if (key !== this.key) {
      const was = new Map(this.roofs.map((r) => [r.b.id, r.on]))
      const same = this.key.split(',')[0] === key.split(',')[0]
      this.clear()
      this.key = key
      for (const b of list) {
        const base = (roofBaseFeet(scene, level, b) * WALL) / 10
        const part = new RaisedPart(roofMesh(scene.grid, b, base, scene.look?.roof), Texture.EMPTY, scene.grid, 'ROOF')
        this.view.addChild(part.mesh)
        this.roofs.push({ b, part, off: false, on: (same ? was.get(b.id) : undefined) ?? -1, shut: false, eaves: base + WALL })
      }
      this.camera(this.cam)
      this.setLight(this.light)
      this.passFog()
    }
    const all = scene.look?.roofs === 'off'
    const open = new Set((scene.look?.open ?? []).map((c) => { try { return buildingAt(one, c)?.id } catch { return undefined } }))
    for (const r of this.roofs) r.off = all || open.has(r.b.id)
  }

  /** `under`: does this house keep its roof off for somebody in it? Returns whether any roof changed over. */
  settle(under: (b: Building) => boolean, dtMs: number): boolean {
    let changed = false
    for (const r of this.roofs) {
      const shut = !r.off && !under(r.b)
      if (shut !== r.shut) changed = true
      r.shut = shut
      // The first time it is simply there.
      if (r.on < 0) r.on = shut ? 1 : 0
      const step = dtMs / LIFT_MS
      r.on = shut ? Math.min(1, r.on + step) : Math.max(0, r.on - step)
      r.part.u.uAlpha = r.on * r.on * (3 - 2 * r.on)
      r.part.mesh.visible = r.on > 0.01
    }
    return changed
  }

  get houses(): Building[] {
    return this.roofs.map((r) => r.b)
  }

  /** The house whose closed roof covers a point (in squares). */
  over(x: number, y: number): Building | null {
    return this.roofs.find((r) => r.shut && r.b.has(x, y))?.b ?? null
  }

  /** The house whose closed roof is drawn at a point: it leans out over the ground beside it. */
  drawnAt(x: number, y: number): Building | null {
    return this.roofs.find((r) => r.shut && (r.b.has(x, y) || r.b.has(...this.foot(x, y, r.eaves))))?.b ?? null
  }

  /** The spot under something drawn at a point that hangs `z` over the ground. */
  foot(x: number, y: number, z: number): [number, number] {
    const k = 1 - z / this.cam.h
    return [this.cam.x + (x - this.cam.x) * k, this.cam.y + (y - this.cam.y) * k]
  }

  /** The house at a point, and whether its roof was taken off by hand. */
  houseAt(x: number, y: number): { b: Building; off: boolean; shut: boolean } | null {
    const shut = this.drawnAt(x, y)
    const r = this.roofs.find((h) => (shut ? h.b === shut : h.b.has(x, y)))
    return r ? { b: r.b, off: r.off, shut: r.shut } : null
  }

  shut(b: Building): boolean {
    return this.roofs.some((r) => r.b === b && r.shut)
  }

  camera(c: Camera): void {
    this.cam = c
    for (const r of this.roofs) r.part.camera(c)
  }

  setLight(l: LightRead): void {
    this.light = l
    for (const r of this.roofs) r.part.light(l)
  }

  /** The fog changed. */
  fog(source: TextureSource | null, grid: { cols: number; rows: number }): void {
    this.foggy = !!source
    if (!source || !this.roofs.length) return this.passFog()
    const k = 3
    const [w, h] = [grid.cols * k, grid.rows * k]
    // How clear each spot is...
    const clear = document.createElement('canvas')
    clear.width = w
    clear.height = h
    const c = clear.getContext('2d')!
    c.fillStyle = '#000'
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'destination-out'
    c.drawImage(source.resource as HTMLCanvasElement, 0, 0, w, h)
    // ...spread out as far as a roof can be made out.
    if (!this.fogTexture || this.fogCanvas.width !== w || this.fogCanvas.height !== h) {
      this.fogCanvas = document.createElement('canvas')
      this.fogCanvas.width = w
      this.fogCanvas.height = h
      this.fogTexture?.destroy(true)
      this.fogTexture = Texture.from(this.fogCanvas)
    }
    const f = this.fogCanvas.getContext('2d')!
    f.globalCompositeOperation = 'source-over'
    f.fillStyle = 'rgb(9,7,5)'
    f.fillRect(0, 0, w, h)
    f.globalCompositeOperation = 'destination-out'
    for (let y = -SEEN_FROM; y <= SEEN_FROM; y++) for (let x = -SEEN_FROM; x <= SEEN_FROM; x++) if (Math.hypot(x, y) <= SEEN_FROM + 0.3) f.drawImage(clear, x * k, y * k)
    this.fogTexture.source.update()
    this.passFog()
  }

  private passFog(): void {
    for (const r of this.roofs) r.part.fog(this.foggy ? (this.fogTexture?.source ?? null) : null)
  }
}
