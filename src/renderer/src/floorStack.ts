import { Container, Graphics, Sprite, type Renderer } from 'pixi.js'
import type { SceneView } from '../../shared/scene'
import { floorSeenAt, nextFloor, onFloor, openSquare } from '../../shared/floors'
import { AuraLayer } from './auraLayer'
import { FogLayer } from './fogLayer'
import { CELL, MARGIN, drawMap } from './mapDraw'
import { PLAIN_LIGHT, RaisedLayer, type Camera } from './raisedLayer'
import { LightLayer, type Burst } from './lightLayer'
import { RoofLayer } from './roofLayer'
import { WeatherLayer } from './weatherLayer'
import { buildingsOn, underSky, type Building } from '../../shared/roofs'
import type { RGB } from '../../shared/mapLight'
import { floorRise, isLifted } from '../../shared/raise'

type P = { x: number; y: number }

/** Behind an unpainted ground floor (upper floors are left open instead). */
const BARE = '#1c1f25'
/** How much darker each floor down is drawn, so it reads as lying below. */
const SHADE = 0.36
const LIGHT_STEP_MS = 32

/** One floor as it is drawn: its map, and when it lies under the floor the player looks at, everything on it. */
interface Floor {
  level: number
  root: Container
  map: Container
  mapKey: string
  /** Only shown while it is seen through a gap from above. */
  below: Container
  auras: AuraLayer
  fog: FogLayer
  sacks: Container
  tokens: Container
  shade: Graphics
  /** Its walls and furniture standing up (empty on the flat map). */
  raised: RaisedLayer
  light: LightLayer
}

/** Is the map painted with its gaps left open (there is a floor under it)? */
export const openBelow = (scene: SceneView, level: number): boolean => nextFloor(scene, level, -1) !== undefined

/** Draw one floor's map into a layer, open where the floor below shows. `raised`: without what the raised layer draws instead. */
export function drawFloor(scene: SceneView, level: number, layer: Container, raised = false): void {
  const one = onFloor(scene, level)
  const upper = openBelow(scene, level)
  drawMap(level <= 0 && upper ? { ...one, background: one.background ?? BARE } : one, layer, raised ? { upper, without: isLifted, feet: true } : { upper })
}

/** The dimming over a floor seen from above. */
export function shadeOver(scene: SceneView, g = new Graphics()): Graphics {
  const { cols, rows } = scene.grid
  return g.clear().rect(MARGIN, MARGIN, cols * CELL, rows * CELL).fill({ color: 0x080a12, alpha: SHADE })
}

/** The floors that can be seen from a floor through its gaps, the nearest first. */
export function floorsUnder(scene: SceneView, level: number): number[] {
  const out: number[] = []
  const { cols, rows } = scene.grid
  const open = (l: number): boolean => {
    if (!openBelow(scene, l)) return false
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) if (openSquare(scene, l, { col, row })) return true
    return false
  }
  for (let at = level; open(at); at = out[out.length - 1]) out.push(nextFloor(scene, at, -1)!)
  return out
}

/**
 * The floors of a battlemap, drawn over each other: the one the player looks at, and through its gaps the ones below,
 * dimmed, with their own fog and their tokens moving. Every floor's map is painted once and kept, so turning from
 * floor to floor is quick. What lies on the floor they look at (tokens, fog, auras) is MapView's own.
 */
export class FloorStack {
  readonly view = new Container()
  private floors = new Map<number, Floor>()
  private under: number[] = []
  private scene: SceneView | null = null
  private level = 0
  private motion = 1
  /** Tokens on floors that can't be seen now: kept, not drawn. */
  readonly attic = new Container()
  /** What stands on the floor they look at: MapView puts it over the fog and under the tokens. */
  readonly standing = new Container()
  private raised = false
  /** The roofs over the houses on the floor they look at, over everything that stands there. */
  readonly roofs = new RoofLayer()
  /** The shine of flames on that floor. */
  readonly shine = new Container()
  private lightAt = 0
  /** Rain, snow and mist on that floor. */
  readonly weather = new WeatherLayer()
  private weatherFor = ''
  private own: FogLayer | null = null
  private camera: Camera = { x: 0, y: 0, h: 20 }

  constructor(
    private squareOf: (id: string) => P | null,
    private pixelOf: (id: string) => P | null,
    private renderer: () => Renderer
  ) {
    this.view.sortableChildren = true
  }

  private floor(level: number): Floor {
    const have = this.floors.get(level)
    if (have) return have
    const f: Floor = {
      level,
      root: new Container(),
      map: new Container(),
      mapKey: '',
      below: new Container(),
      auras: new AuraLayer(this.pixelOf),
      fog: new FogLayer(this.squareOf),
      sacks: new Container(),
      tokens: new Container(),
      shade: new Graphics(),
      raised: new RaisedLayer(),
      light: new LightLayer()
    }
    f.auras.setMotion(this.motion)
    f.tokens.sortableChildren = true
    f.below.addChild(f.auras.under, f.fog.view, f.sacks, f.tokens, f.auras.over, f.shade)
    f.root.addChild(f.map, f.light.film, f.below)
    f.root.zIndex = level
    this.view.addChild(f.root)
    this.floors.set(level, f)
    return f
  }

  /** Walls and furniture that stand up, or the flat map. */
  setRaised(on: boolean): void {
    if (on === this.raised) return
    this.raised = on
    for (const f of this.floors.values()) {
      f.mapKey = ''
      if (!on) {
        f.raised.clear()
        f.light.clear()
      }
    }
    if (!on) {
      this.roofs.clear()
      this.weather.hide()
    }
    if (this.scene) this.show(this.scene, this.level)
  }

  /** Where the camera hangs: what stands leans away from the point below it. */
  setCamera(c: Camera): void {
    this.camera = c
    this.roofs.camera(c)
    for (const l of [this.level, ...this.under]) this.floors.get(l)?.raised.camera(c)
  }

  /** The window's scene, or the floor they look at, changed. */
  show(scene: SceneView, level: number): void {
    const other = this.scene?.id !== scene.id
    this.scene = scene
    this.level = level
    this.under = floorsUnder(scene, level)
    for (const [l, f] of this.floors) {
      const gone = l !== 0 && !scene.floors?.some((x) => x.level === l)
      if (other || gone) f.mapKey = ''
      f.root.visible = false
      f.raised.view.removeFromParent()
      f.light.glow.removeFromParent()
      if (gone) f.raised.clear()
    }
    for (const l of [level, ...this.under]) {
      const f = this.floor(l)
      const one = onFloor(scene, l)
      const key = JSON.stringify([scene.id, scene.grid, one.background, one.map, openBelow(scene, l)])
      if (key !== f.mapKey) {
        f.mapKey = key
        f.light.letGo()
        f.raised.clear()
        drawFloor(scene, l, f.map, this.raised)
        const ground = f.map.children[0]
        if (this.raised) f.raised.show(this.renderer(), one, key, ground instanceof Sprite ? ground.texture : null)
      }
      if (this.raised) {
        if (l === level) {
          this.standing.addChild(f.raised.view)
          this.shine.addChild(f.light.glow)
        } else {
          f.below.addChildAt(f.raised.view, f.below.getChildIndex(f.fog.view) + 1)
          f.below.addChildAt(f.light.glow, f.below.getChildIndex(f.raised.view) + 1)
        }
        f.raised.setBase(floorRise(scene, level, l))
        f.raised.camera(this.camera)
      }
      f.root.visible = true
      f.below.visible = l !== level
      if (l === level) continue
      f.auras.update(one)
      shadeOver(scene, f.shade)
    }
    if (this.raised) this.roofs.show(scene, level)
    this.updateFog()
    this.relight()
  }

  /** The floors under the one they look at that show through its gaps. */
  get visibleBelow(): readonly number[] {
    return this.under
  }

  updateFog(): void {
    if (!this.scene) return
    for (const l of this.under) {
      const f = this.floor(l)
      f.fog.update(onFloor(this.scene, l), l, this.gapsOf(l))
      if (this.raised) f.raised.fog(f.fog.source)
    }
  }

  /** Is a square of this floor a gap that shows the floor below? */
  gapsOf(level: number): (col: number, row: number) => boolean {
    const s = this.scene
    return (col, row) => !!s && openSquare(s, level, { col, row })
  }

  /** Has the party seen this square of a floor below? */
  knows(level: number, col: number, row: number): boolean {
    return !!this.scene && this.floor(level).fog.knows(onFloor(this.scene, level), col, row)
  }

  /** Where the tokens of a floor under them are drawn; null when that floor doesn't show. */
  tokensOf(level: number): Container | null {
    return this.under.includes(level) ? this.floor(level).tokens : null
  }

  sacksOf(level: number): Container | null {
    return this.under.includes(level) ? this.floor(level).sacks : null
  }

  /** Is this point (in pixels) of a floor in view: on the floor they look at, or below one of its gaps? */
  inView(level: number, p: P): boolean {
    if (level === this.level) return true
    return !!this.scene && this.under.includes(level) && this.floorAt(p) === level
  }

  /** The floor they see at a point (in pixels): the one they look at, or the one below its gap. */
  floorAt(p: P): number {
    return this.scene ? floorSeenAt(this.scene, this.level, (p.x - MARGIN) / CELL, (p.y - MARGIN) / CELL) : 0
  }

  setMotion(m: number): void {
    this.motion = m
    for (const f of this.floors.values()) f.auras.setMotion(m)
  }

  /** The fog over the floor they look at (MapView's own), for its walls and roofs. */
  setFog(fog: FogLayer): void {
    if (!this.raised || !this.scene) return
    this.floors.get(this.level)?.raised.fog(fog.source)
    this.roofs.fog(fog.source, this.scene.grid)
    this.weather.fog(fog.source)
    this.own = fog
  }

  /** The light on every floor in view: worked out again where the hour, a lamp or somebody's place changed. */
  relight(): void {
    const scene = this.scene
    if (!scene || !this.raised) return
    const sky = underSky(onFloor(scene, 0), scene.look?.sky)
    for (const l of [this.level, ...this.under]) {
      const f = this.floor(l)
      const one = onFloor(scene, l)
      const open = sky && l >= 0
      const ground = f.map.children[0]
      f.light.update(
        { scene: one, level: l, mapKey: f.mapKey, sky: open, time: scene.look?.time, weather: scene.look?.weather, houses: open ? buildingsOn(one) : [], roofed: (b: Building) => l === this.level && this.roofs.shut(b), at: this.squareOf, sees: (x, y) => (l === this.level ? this.own : f.fog)?.sees(one, x, y) ?? (one.fog ? 0 : 1) },
        ground instanceof Sprite ? ground.texture : null
      )
      f.raised.light(f.light.read())
      if (l !== this.level) continue
      this.roofs.setLight(f.light.read())
      const place = `${scene.id}:${l}`
      this.weather.update(scene.grid, open ? scene.look?.weather : undefined, open ? buildingsOn(one).filter((b) => !this.roofs.shut(b)) : [], f.light.sky, place !== this.weatherFor)
      this.weatherFor = place
    }
  }

  /** The light on a creature on this floor (null: the flat map, or a floor out of view). */
  lightOn(level: number, x: number, y: number, id?: string): RGB | null {
    return this.raised && (level === this.level || this.under.includes(level)) ? this.floor(level).light.on(x, y, id) : null
  }

  /** Something flares up on a floor. */
  burst(level: number, b: Omit<Burst, 'age'>): void {
    if (this.raised) this.floors.get(level)?.light.burst(b)
  }

  animate(dtMs: number): void {
    for (const l of this.under) this.floor(l).auras.animate(dtMs)
    if (!this.raised || !this.scene) return
    this.weather.animate(dtMs)
    // Shadows follow whoever walks, some thirty times a second.
    this.lightAt += dtMs
    const follow = this.lightAt >= LIGHT_STEP_MS
    if (follow) this.lightAt = 0
    for (const l of [this.level, ...this.under]) {
      const { light } = this.floor(l)
      light.animate(dtMs)
      if (follow) light.follow()
    }
  }

  /** For a picture of the plain map: nothing leans, no roofs, no light, no weather. `show` or `relight` puts it all back. */
  plain(on: boolean, fog = true): void {
    if (!this.raised) return
    this.roofs.view.visible = !on
    this.weather.view(!on)
    if (!on) return this.setCamera(this.camera)
    for (const l of [this.level, ...this.under]) {
      const f = this.floor(l)
      f.light.film.visible = f.light.glow.visible = false
      f.raised.camera({ x: 0, y: 0, h: 1e6 })
      f.raised.light(PLAIN_LIGHT)
      if (!fog) f.raised.fog(null)
    }
  }

  setFogShown(on: boolean): void {
    for (const f of this.floors.values()) f.fog.view.visible = on
  }
}
