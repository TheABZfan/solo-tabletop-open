import { surfaceAt, type Surface } from '../../shared/sfxLibrary'
import { Application, ColorMatrixFilter, Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent, type Texture } from 'pixi.js'
import 'pixi.js/unsafe-eval'
import { healthLost, type Injury, type SceneView, type TokenView } from '../../shared/scene'
import type { CombatView } from '../../shared/combat'
import type { GmPath } from '../../shared/ipc'
import { SPEED_FACTOR, cueDuration, type FloorHow, type FloorMove, type StageCue } from '../../shared/stage'
import { actEnd, actPose, actReach, type TokenAct } from '../../shared/reactions'
import { stanceOf, type Stance } from '../../shared/stance'
import { autoSprite } from '../../shared/spriteRules'
import { Figure } from './figure'
import { formatCell, indexToColumn, parseCell, type Cell } from '../../shared/grid'
import { pathFeet, sizeSquares, type DiagonalRule, type TokenSize } from '../../shared/geometry'
import { CELL, MARGIN } from './mapDraw'
import { FloorStack, drawFloor, floorsUnder, shadeOver } from './floorStack'
import { floorCell, floorHeight, floorName, floorOf, hasFloor, onFloor } from '../../shared/floors'
import { FogLayer } from './fogLayer'
import type { RoofLayer } from './roofLayer'
import { PORCH, houseShows } from '../../shared/roofs'
import type { ResolvedEffect } from '../../shared/effects'
import { SpellFx } from './spellFx'
import { AuraLayer } from './auraLayer'
import { MarkLayer, type MarkCallbacks } from './markLayer'
import { artTextures } from './tokenTextures'
import { SOFT_BASE_ALPHA, figureScale, isPerson, softBase } from '../../shared/creatureArt'
import { baseOf, colorOf, type ArtRecipe } from '../../shared/tokenArt'
import { canMove, isOpen, isOpening, isTrapdoor } from '../../shared/openings'
import { objectBox, openingEdges } from '../../shared/sight'
import { nameAt, type MapName } from '../../shared/mapNames'
import { planRoute } from '../../shared/movement'
import { MoveRangeLayer } from './moveRange'
import { creationArt, drawLooks } from './spellLooks'
import { enlargedScale } from '../../shared/looks'
import { filmMove } from './moveFilm'
import type { MapSnapshotAnswer, MapSnapshotRequest, MoveFilmRequest } from '../../shared/look'
import { playCreation, playTeleport, type CueHost } from './spellCues'

/** Shortest time between fog redraws while sight-giving tokens walk (about 15 a second). */
const FOG_STEP_MS = 66
/** How high the camera over a raised map hangs: this many times the height of the pane, and never lower than this (squares). */
const CAMERA_HEIGHT = 1.24
const LOWEST_CAMERA = 15
/** What nameAt calls a hole with nothing to say about it. */
const OPEN_DROP = 'Open drop'
const COLORS = { bg: 0x17110b, line: 0x000000, label: 0xb59f78, ruler: 0xf2c94c, gmPath: 0x7fb3ff }

export type Tool = 'select' | 'ruler' | 'shapes'

export type EffectsLevel = 'full' | 'gentle' | 'off'

export interface RulerState {
  points: string[]
  legs: number[]
  total: number
}

export interface MapCallbacks {
  onMove(tokenId: string, steps: string[]): Promise<boolean>
  onSelect(tokenId: string | null): void
  onRuler(r: RulerState): void
  onError(message: string): void
  /** A click on someone else's token (an enemy, a companion, a bystander): where, in canvas pixels. */
  onTokenClick?(tokenId: string, at: { x: number; y: number }): void
  /** The map was clicked, dragged or zoomed: close any pop-up. */
  onMapTouched?(): void
  /** A door was clicked. */
  onDoor?(cell: string, side?: 'n' | 'e' | 's' | 'w'): void
  /** A loot sack was clicked: where, in canvas pixels. */
  onSackClick?(pileId: string, at: { x: number; y: number }): void
  /** Stairs (or a ladder, a trapdoor) that lead to another level were clicked. */
  onStairs?(cell: string, label: string, trapdoor?: boolean): void
  /** A token walking a path put a foot down (about once a square, all along the way): where, and how far across the screen (-1..1). */
  onStep?(token: TokenView, surface: Surface, pan: number, running: boolean): void
  /** A token on the map lit a light (a torch). */
  onLit?(token: TokenView): void
  /** The pointer rests on a piece of the map worth naming (ground, wall, furniture): where, in canvas pixels. Null: nothing. */
  onPoint?(name: MapName | null, at: { x: number; y: number }): void
  /** A square was right-clicked (with whoever stands on it): where, in canvas pixels. */
  /** `roof`: a house stands there, with its roof on or taken off. */
  onSquareMenu?(cell: string, tokenId: string | null, at: { x: number; y: number }, roof?: 'on' | 'off'): void
  /** Room the panels, the turn strip and the action bar take along each edge, in pixels: Fit map leaves it free. */
  insets?(): { top: number; right: number; bottom: number; left: number }
  /** Shapes the player draws with the Shapes tool. */
  marks?: MarkCallbacks
  /** The map turned to another floor. */
  onFloor?(level: number): void
}

/** A loot pile lying on a square of this battlemap. */
export interface SackMark {
  id: string
  cell: string
  /** The floor it lies on (left out: the ground floor). */
  floor?: number
  name: string
}

/** Something drawn for a short time over the map (damage numbers, flashes). */
interface Effect {
  view: Container
  age: number
  life: number
  tick(e: Effect, k: number): void
  done(): void
}

function colorNumber(css: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(css)
  return m ? parseInt(m[1], 16) : 0xd4a017
}

const cellOrigin = (c: Cell): { x: number; y: number } => ({ x: MARGIN + c.col * CELL, y: MARGIN + c.row * CELL })
const cellMid = (c: Cell): { x: number; y: number } => ({ x: MARGIN + c.col * CELL + CELL / 2, y: MARGIN + c.row * CELL + CELL / 2 })

function tokenCenter(t: { cell: string; size: string }): { x: number; y: number } {
  const n = sizeSquares(t.size as TokenSize)
  const o = cellOrigin(parseCell(t.cell))
  return { x: o.x + (n * CELL) / 2, y: o.y + (n * CELL) / 2 }
}

/** Pixels between two footsteps of a walking token: about one a square, longer strides for big creatures. */
function strideOf(s: { token: { size?: unknown } }): number {
  const n = sizeSquares(s.token.size as TokenSize)
  return CELL * (n >= 2 ? 0.75 * n : 0.9)
}

interface TokenSprite {
  /** The floor it is drawn on. */
  floor: number
  /** On its way to another floor: the cue moves it, not the new state. */
  held?: boolean
  view: Container
  key: string
  token: TokenView
  target: { x: number; y: number }
  queue: { x: number; y: number }[]
  /** Squares per second while walking a queued path. */
  walkSpeed?: number
  /** Called when the queued path has been walked. */
  arrived?: () => void
  /** Pixels walked since the last footstep (unset while not walking a path). */
  stride?: number
  /** Being faded out by a hide step: update() leaves it alone. */
  fading?: boolean
  /** Picture frames (an idle loop when more than one). */
  frames?: Texture[]
  fps?: number
  pic?: Sprite
  /** A creature sprite's shadow: it turns with the figure and always falls the same way. */
  shadow?: Sprite
  /** Held still by a spell cue (a teleport, a hand's punch): no easing toward the target. */
  pinned?: boolean
  /** A creature sprite: turns to face the way it moves. */
  turns?: boolean
  /** How far its idle loop has run (ms), from a start of its own so a pack of the same monster doesn't breathe in step. */
  loopAt?: number
  /** Standing, or how it lies on the ground. */
  stance?: Stance
  /** How the figure steps, swings, flinches, falls and gets up (a creature sprite). */
  figure?: Figure
  /** The light on it, on its way to that of its spot. */
  lit?: number[]
  /** The picture it had before it fell or got up, to change over from. */
  before?: { texture: Texture; side: number; rotation: number }
}

/** A steady number from a token's id. */
const idNumber = (id: string): number => [...id].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 9973, 7)

/** Half the side of a creature sprite's square base. */
const baseHalf = (n: number, tiny = false): number => (tiny ? CELL * 0.26 : n * CELL * 0.48)
/** Above this many idle sprites only the big ones, the current turn and movers keep their idle loop. */
const IDLE_ALL_LIMIT = 24

export class MapView {
  readonly app = new Application()
  private world = new Container()
  private gridLayer = new Container()
  /** The letters and numbers round the map: over the walls that lean out. */
  private gridNames = new Container()
  private pathLayer = new Container()
  /** Squares the current creature can still walk to. */
  readonly moveRange = new MoveRangeLayer()
  /** The player has panned or zoomed since the map was last fitted. */
  private viewTouched = false
  private tokenLayer = new Container()
  private rulerLayer = new Container()
  private sackLayer = new Container()
  private sacks: SackMark[] = []
  private sackKey = ''
  private allSacks: SackMark[] = []
  private sackViews: Container[] = []
  private sprites = new Map<string, TokenSprite>()
  private gridKey = ''
  private destroyed = false
  /** The whole battlemap, with all its floors. */
  private full: SceneView | null = null
  /** The floor the player looks at, as a scene of its own: its map, its fog and what is on it. */
  private scene: SceneView | null = null
  private level = 0
  /** The player's own choice: raised walls and real light, or the flat map. */
  private raised = true
  /** Turn to the floor where a turn or the action is. */
  private follow = true
  /** Whose turn the map last turned to. */
  private turnKey = ''
  private combat: CombatView | null = null
  private rule: DiagonalRule = '5'
  private tool: Tool = 'select'
  private selected: string | null = null
  private ruler: Cell[] = []
  private hover: Cell | null = null
  private drag: { id: string; startCell: Cell; offset: { x: number; y: number }; moved: boolean; riders?: { id: string; x: number; y: number }[]; from?: { x: number; y: number } } | null = null
  private pan: { x: number; y: number; wx: number; wy: number; moved: boolean; token: TokenView | null } | null = null
  private effects: Effect[] = []
  private effectLayer = new Container()
  private locked = false
  private rulerDown: Cell | null = null
  private pulse = 0
  private ringG = new Graphics()
  /** Lasting spell looks: under the tokens and over them. */
  private lookUnder = new Graphics()
  private lookOver = new Graphics()
  private host: HTMLElement | null = null
  private worldKey = ''
  /** Spell effects: what lies on the floor (under the fog and the tokens) and what is in the air (over the tokens). */
  private spellLayer = new Container()
  private airLayer = new Container()
  /** The room dims while a big spell goes off (over the creatures, under the spell). */
  private dimG = new Graphics()
  private dim: { strength: number; ms: number; age: number } | null = null
  /** The air layer's frame: it carries the mask of what the party sees. */
  private airBox = new Container()
  private aimLayer = new Graphics()
  private fog = new FogLayer((id) => {
    const s = this.sprites.get(id)
    return s && !s.fading ? { x: (s.view.x - MARGIN) / CELL, y: (s.view.y - MARGIN) / CELL } : null
  })
  private mapLayer = new FloorStack(
    (id) => {
      const s = this.sprites.get(id)
      return s && !s.fading ? { x: (s.view.x - MARGIN) / CELL, y: (s.view.y - MARGIN) / CELL } : null
    },
    (id) => {
      const s = this.sprites.get(id)
      return s && !s.fading ? { x: s.view.x, y: s.view.y } : null
    },
    () => this.app.renderer
  )
  private fx = new SpellFx(
    this.spellLayer,
    this.airLayer,
    (a, ms) => this.startShake(a, ms),
    (color, strength, ms) => this.flashMap(color, strength, ms),
    (strength, ms) => this.dimMap(strength, ms)
  )
  private auras = new AuraLayer((id) => {
    const s = this.sprites.get(id)
    return s && !s.fading ? { x: s.view.x, y: s.view.y } : null
  })
  /** Shapes on the map (cones, circles, custom outlines) and the Shapes tool. */
  readonly marks = new MarkLayer(
    (id) => {
      const s = this.sprites.get(id)
      return s && !s.fading ? { x: s.view.x, y: s.view.y } : null
    },
    { add: (i) => this.cb.marks?.add(this.level ? { ...i, floor: this.level } : i), update: (id, p) => this.cb.marks?.update(id, p), select: (id) => this.cb.marks?.select(id), draft: (d) => this.cb.marks?.draft(d), stamped: () => this.cb.marks?.stamped?.() }
  )
  private shakeT: { until: number; amount: number; start: number } | null = null
  private art: Record<string, ArtRecipe> = {}
  /** Which way each creature sprite faces (radians, 0 = up), kept when its token is redrawn. */
  private facing = new Map<string, number>()
  private effectsOn = true
  private aim: { resolve: (v: string | null) => void } | null = null
  private posKey = ''
  private loaded = false
  /** The token under the pointer: drawn on top so its name can be read in a crowd. */
  private hovered: string | null = null
  /** What the pointer rests on, named after a short pause. */
  private pointed = ''
  private pointTimer: ReturnType<typeof setTimeout> | null = null
  /** On screen (see setActive). */
  private active = true
  /** What the rings were last drawn for, when they don't pulse (no current-turn ring): unchanged means no redraw. */
  private ringKey = ''
  private looksDrawn = false
  /** The fog follows walking tokens at most this often (and once more when they stop). */
  private fogDirty = false
  private fogAt = 0

  private sizes: ResizeObserver | null = null

  constructor(private cb: MapCallbacks) {}

  async init(host: HTMLElement): Promise<void> {
    await this.app.init({
      resizeTo: host,
      // Clear, so the pane's own background (the theme's) shows round the map.
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1
    })
    if (this.destroyed) return
    this.host = host
    host.appendChild(this.app.canvas)
    // Pixi follows the window's size only: the divider beside the GM console, and hiding the console, change the pane alone.
    let [w, h] = [host.clientWidth, host.clientHeight]
    this.sizes = new ResizeObserver(() => {
      if ((host.clientWidth === w && host.clientHeight === h) || !host.clientWidth || !host.clientHeight) return
      ;[w, h] = [host.clientWidth, host.clientHeight]
      this.app.resize()
      this.refit()
      if (!this.active) this.app.render()
    })
    this.sizes.observe(host)
    this.app.canvas.addEventListener('contextmenu', (e) => e.preventDefault())
    this.world.addChild(this.mapLayer.view, this.gridLayer, this.auras.under, this.marks.view, this.spellLayer, this.moveRange.view, this.fog.view, this.mapLayer.weather.ground, this.mapLayer.standing, this.mapLayer.shine, this.mapLayer.roofs.view, this.mapLayer.weather.mist, this.gridNames, this.pathLayer, this.ringG, this.lookUnder, this.tokenLayer, this.mapLayer.weather.air, this.dimG, this.airBox, this.lookOver, this.sackLayer, this.auras.over, this.effectLayer, this.aimLayer, this.rulerLayer, this.marks.over)
    this.airBox.addChild(this.airLayer)
    this.world.addChild(this.fog.seen, this.fog.open)
    this.app.stage.addChild(this.world)
    this.enablePointer()
    this.app.ticker.add((t) => this.animate(t.deltaMS))
    if (!this.active) this.app.ticker.stop()
  }

  /**
   * Animate and draw only while the battlemap is on screen: hidden behind another tab or a scene card it costs
   * nothing. Anything that changed meanwhile is drawn at once when it shows again (walks and effects carry on then).
   */
  setActive(on: boolean): void {
    if (on === this.active) return
    this.active = on
    if (this.destroyed || !this.host) return
    if (on) {
      this.app.ticker.start()
      this.app.render()
    } else {
      this.app.ticker.stop()
      this.point(null, { x: 0, y: 0 })
      this.setHovered(null)
    }
  }

  // ------------------------------------------------------------ input

  private toWorld(e: FederatedPointerEvent): { x: number; y: number } {
    return this.world.toLocal(e.global)
  }

  private cellAt(p: { x: number; y: number }, clamp = true): Cell | null {
    if (!this.scene) return null
    let col = Math.floor((p.x - MARGIN) / CELL)
    let row = Math.floor((p.y - MARGIN) / CELL)
    const { cols, rows } = this.scene.grid
    if (!clamp && (col < 0 || row < 0 || col >= cols || row >= rows)) return null
    col = Math.max(0, Math.min(cols - 1, col))
    row = Math.max(0, Math.min(rows - 1, row))
    return { col, row }
  }

  private tokenAt(p: { x: number; y: number }): TokenView | null {
    if (!this.scene || !this.full) return null
    const here = this.tokenOn(this.scene, p)
    if (here) return here
    // Through a gap: whoever stands on the floor below.
    const below = this.floorAt(p)
    return below === this.level ? null : this.tokenOn(onFloor(this.full, below), p)
  }

  private tokenOn(floor: SceneView, p: { x: number; y: number }): TokenView | null {
    // Topmost first; riders stand on top of their vehicle.
    const order = [...floor.tokens].reverse()
    for (const t of [...order.filter((x) => !x.vehicle), ...order.filter((x) => x.vehicle)]) {
      // Nobody sees who is under a closed roof.
      if (this.sprites.get(t.id)?.view.visible === false) continue
      const n = sizeSquares(t.size as TokenSize)
      const o = cellOrigin(parseCell(t.cell))
      if (p.x >= o.x && p.x < o.x + n * CELL && p.y >= o.y && p.y < o.y + n * CELL) return t
    }
    return null
  }

  /** The floor they see at a point: the one they look at, or the one below its gap. */
  private floorAt(p: { x: number; y: number }): number {
    return this.full?.floors ? this.mapLayer.floorAt(p) : 0
  }

  /** A square as the table reads it: with its floor, on a map that has several. */
  private refAt(c: Cell, p: { x: number; y: number }): string {
    return this.full?.floors ? `${formatCell(c)}@${this.floorAt(p)}` : formatCell(c)
  }

  /** The player moves their own tokens, and a vehicle one of them rides on (they drive). */
  private canDrag(t: TokenView): boolean {
    if (t.owner === 'player') return true
    return !!t.vehicle && !!this.full?.tokens.some((r) => r.aboard === t.id && r.owner === 'player')
  }

  /** Those riding on a vehicle (none for anything else). */
  private ridersOf(id: string): TokenView[] {
    return this.full?.tokens.filter((r) => r.aboard === id) ?? []
  }

  /** Where a token sits when nothing raises it: vehicles under everyone (riders stand on them). */
  private baseZ(s: TokenSprite): number {
    // The dead lie under whoever stands over them.
    return s.token.vehicle ? -1 : this.stance(s.token) === 'dead' ? -0.5 : 0
  }

  /** A sack sits in the lower right corner of its square (so a token standing there doesn't hide it). */
  private sackAt(p: { x: number; y: number }): SackMark | null {
    for (const k of this.sacks) {
      const m = cellMid(parseCell(k.cell))
      if (Math.abs(p.x - (m.x + CELL * 0.24)) <= CELL * 0.24 && Math.abs(p.y - (m.y + CELL * 0.24)) <= CELL * 0.24) return k
    }
    return null
  }

  /** Loot sacks on this map (the window only gets the ones the player has seen). */
  setSacks(list: SackMark[]): void {
    this.allSacks = list
    this.drawSacks()
  }

  private drawSacks(): void {
    const key = JSON.stringify([this.allSacks, this.full?.id, this.level, this.mapLayer.visibleBelow])
    if (key === this.sackKey) return
    this.sackKey = key
    this.sacks = this.allSacks.filter((k) => floorOf(k) === this.level)
    for (const c of this.sackViews) c.destroy({ children: true })
    this.sackViews = []
    for (const k of this.allSacks) {
      const layer = floorOf(k) === this.level ? this.sackLayer : this.mapLayer.sacksOf(floorOf(k))
      if (!layer) continue
      const m = cellMid(parseCell(k.cell))
      const v = new Container()
      v.position.set(m.x + CELL * 0.24, m.y + CELL * 0.26)
      const r = CELL * 0.2
      const g = new Graphics()
      // Shadow, bag, neck, tie and a glint of coin.
      g.ellipse(0, r * 0.95, r * 1.05, r * 0.3).fill({ color: 0x000000, alpha: 0.35 })
      g.moveTo(-r * 0.45, -r * 0.55)
        .bezierCurveTo(-r * 1.25, -r * 0.1, -r * 1.2, r * 1.0, 0, r * 1.0)
        .bezierCurveTo(r * 1.2, r * 1.0, r * 1.25, -r * 0.1, r * 0.45, -r * 0.55)
        .closePath()
        .fill(0x8a5a2b)
        .stroke({ color: 0x2a1a0c, width: 2 })
      g.moveTo(-r * 0.45, -r * 0.55).lineTo(-r * 0.6, -r * 1.0).lineTo(r * 0.6, -r * 1.0).lineTo(r * 0.45, -r * 0.55).closePath().fill(0x9c6b37).stroke({ color: 0x2a1a0c, width: 2 })
      g.rect(-r * 0.55, -r * 0.62, r * 1.1, r * 0.16).fill(0xc9a45a)
      g.circle(r * 0.35, r * 0.25, r * 0.16).fill(0xe8c25a).stroke({ color: 0x6b4a12, width: 1 })
      v.addChild(g)
      v.label = `sack-${k.id}`
      layer.addChild(v)
      this.sackViews.push(v)
    }
  }

  private enablePointer(): void {
    const stage = this.app.stage
    stage.eventMode = 'static'
    stage.hitArea = this.app.screen
    stage.on('pointerdown', (e: FederatedPointerEvent) => {
      const p = this.toWorld(e)
      if (this.aim && e.button === 0) {
        const t = this.tokenAt(p)
        const c = this.cellAt(p, false)
        if (t || c) {
          const a = this.aim
          this.aim = null
          this.aimLayer.clear()
          this.app.canvas.style.cursor = this.tool === 'ruler' ? 'crosshair' : 'default'
          a.resolve(t ? t.id : this.refAt(c!, p))
          return
        }
      }
      if (this.tool === 'shapes' && this.marks.down(p, e.button)) return
      if (e.button === 0 && this.tool === 'select') {
        const d = this.doorClick(p)
        if (d) {
          this.cb.onDoor?.(floorCell(d.cell, this.level), d.side)
          return
        }
        const st = this.tokenAt(p) ? null : this.stairsAt(p)
        if (st) {
          if (st.opens) this.cb.onDoor?.(floorCell(st.cell, this.level))
          else this.cb.onStairs?.(floorCell(st.cell, this.level), st.label, st.trapdoor)
          return
        }
      }
      if (e.button === 0 && this.tool === 'ruler') {
        const c = this.cellAt(p, false)
        if (c) {
          if (!this.ruler.length) {
            const sel = this.selectedToken()
            this.ruler = [sel ? parseCell(sel.cell) : c]
          }
          this.rulerDown = c
          this.emitRuler()
          return
        }
      }
      if (e.button === 0 && this.tool === 'select') {
        const k = this.sackAt(p)
        if (k) {
          const m = cellMid(parseCell(k.cell))
          const at = this.world.toGlobal({ x: m.x + CELL * 0.24, y: m.y + CELL / 2 })
          this.cb.onSackClick?.(k.id, { x: at.x, y: at.y })
          return
        }
        const t = this.tokenAt(p)
        if (t && this.canDrag(t) && this.locked) {
          this.cb.onError("The GM's turn is playing. Your tokens unlock when it's done.")
        } else if (t && this.canDrag(t)) {
          const c = tokenCenter(t)
          // A vehicle takes its riders along while it is dragged.
          const riders = this.ridersOf(t.id).flatMap((r) => {
            const rs = this.sprites.get(r.id)
            return rs ? [{ id: r.id, x: rs.view.x, y: rs.view.y }] : []
          })
          const vs = this.sprites.get(t.id)
          this.drag = { id: t.id, startCell: parseCell(t.cell), offset: { x: p.x - c.x, y: p.y - c.y }, moved: false, riders, from: vs ? { x: vs.view.x, y: vs.view.y } : c }
          this.sprites.get(t.id)?.view.position && (this.sprites.get(t.id)!.view.zIndex = 10)
          return
        }
      }
      this.cb.onMapTouched?.()
      this.pan = { x: e.global.x, y: e.global.y, wx: this.world.x, wy: this.world.y, moved: false, token: this.tokenAt(p) }
    })
    stage.on('globalpointermove', (e: FederatedPointerEvent) => {
      const p = this.toWorld(e)
      // Pixi hears the pointer all over the window: over a panel, a dialog or another tab it is not on the map.
      const onMap = this.active && e.nativeEvent.target === this.app.canvas
      this.point(!onMap || this.drag || this.pan || this.tool === 'shapes' ? null : p, e.global)
      if (this.tool === 'shapes' && !this.pan && this.marks.move(p)) return
      if (this.drag) {
        const s = this.sprites.get(this.drag.id)
        if (s) {
          s.queue = []
          s.view.position.set(p.x - this.drag.offset.x, p.y - this.drag.offset.y)
          const from = this.drag.from
          for (const r of this.drag.riders ?? []) {
            const rs = this.sprites.get(r.id)
            if (!rs || !from) continue
            rs.queue = []
            rs.view.position.set(r.x + s.view.x - from.x, r.y + s.view.y - from.y)
          }
          this.drag.moved = true
          this.drawRuler()
        }
        return
      }
      if (this.pan) {
        const dx = e.global.x - this.pan.x
        const dy = e.global.y - this.pan.y
        if (Math.abs(dx) + Math.abs(dy) > 3) this.pan.moved = this.viewTouched = true
        this.world.position.set(this.pan.wx + dx, this.pan.wy + dy)
        return
      }
      if (this.aim) {
        const c = this.cellAt(p, false)
        this.aimLayer.clear()
        const t = this.tokenAt(p)
        if (t) {
          const n = sizeSquares(t.size as TokenSize)
          const o = cellOrigin(parseCell(t.cell))
          this.aimLayer.rect(o.x, o.y, n * CELL, n * CELL).stroke({ color: 0xff6b5a, width: 4 })
        } else if (c) {
          const o = cellOrigin(c)
          this.aimLayer.rect(o.x, o.y, CELL, CELL).stroke({ color: 0xffd27a, width: 3 })
        }
        return
      }
      if (this.tool === 'select' && !this.drag) {
        const t = onMap ? this.tokenAt(p) : null
        this.setHovered(t?.id ?? null)
        if (!onMap) return
        const over = !!this.doorClick(p) || (!t && !!this.stairsAt(p)) || (t && !this.canDrag(t)) || !!this.sackAt(p)
        this.app.canvas.style.cursor = over ? 'pointer' : t ? 'grab' : 'default'
      }
      if (this.tool === 'ruler') {
        const c = this.cellAt(p, false)
        if (c?.col !== this.hover?.col || c?.row !== this.hover?.row) {
          this.hover = c
          this.drawRuler()
        }
      }
    })
    const end = (e: FederatedPointerEvent): void => {
      const p = this.toWorld(e)
      if (this.tool === 'shapes' && this.marks.up()) return
      if (this.drag) {
        const d = this.drag
        this.drag = null
        const s = this.sprites.get(d.id)
        if (s) s.view.zIndex = this.baseZ(s)
        const tok = this.full?.tokens.find((t) => t.id === d.id)
        if (!tok || !d.moved) {
          // A click on your own token selects it (and starts rulers from it).
          this.setSelected(this.selected === d.id ? null : d.id)
          this.drawRuler()
          return
        }
        const n = sizeSquares(tok.size as TokenSize)
        const topLeft = this.cellAt({ x: p.x - d.offset.x - ((n - 1) * CELL) / 2, y: p.y - d.offset.y - ((n - 1) * CELL) / 2 })
        this.drawRuler()
        if (!topLeft || (topLeft.col === d.startCell.col && topLeft.row === d.startCell.row)) return
        void this.cb.onMove(d.id, [formatCell(topLeft)])
        return
      }
      if (this.rulerDown && this.tool === 'ruler') {
        const c = this.cellAt(p, true)
        const last = this.ruler[this.ruler.length - 1]
        if (c && last && (c.col !== last.col || c.row !== last.row)) this.ruler.push(c)
        this.rulerDown = null
        this.emitRuler()
        return
      }
      if (this.pan && !this.pan.moved && this.tool === 'select' && e.button === 0) {
        this.setSelected(null)
        const tok = this.pan.token
        if (tok && !this.canDrag(tok)) {
          // Just below the token, in canvas pixels.
          const n = sizeSquares(tok.size as TokenSize)
          const c = tokenCenter(tok)
          const below = this.world.toGlobal({ x: c.x, y: c.y + (n * CELL) / 2 })
          this.cb.onTokenClick?.(tok.id, { x: below.x, y: below.y })
        }
      }
      // A right-click that didn't pan: what to do with that square.
      if (this.pan && !this.pan.moved && this.tool === 'select' && !this.aim && e.button === 2) {
        const c = this.cellAt(p, false)
        const house = c && !this.pan.token ? this.houseAt(p) : null
        // On a roof, the menu is about its house.
        if (c) this.cb.onSquareMenu?.(house?.shut && !house.b.has(...this.squaresOf(p)) ? floorCell(house.b.id, this.level) : this.refAt(c, p), this.pan.token?.id ?? null, { x: e.global.x, y: e.global.y }, house ? (house.off ? 'off' : house.shut ? 'on' : undefined) : undefined)
      }
      this.pan = null
    }
    this.app.canvas.addEventListener('pointerleave', () => this.point(null, { x: 0, y: 0 }))
    stage.on('pointerup', end).on('pointerupoutside', end)
    this.app.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.cb.onMapTouched?.()
        const rect = this.app.canvas.getBoundingClientRect()
        const px = e.clientX - rect.left
        const py = e.clientY - rect.top
        const old = this.world.scale.x
        const next = Math.min(3, Math.max(0.2, old * Math.exp(-e.deltaY * 0.0015)))
        const k = next / old
        this.viewTouched = true
        this.world.position.set(px - (px - this.world.x) * k, py - (py - this.world.y) * k)
        this.world.scale.set(next)
      },
      { passive: false }
    )
  }

  /** Name what is under the pointer once it rests there: the kind of ground, a wall and whether it can be seen over. */
  private point(p: { x: number; y: number } | null, at: { x: number; y: number }): void {
    let name: MapName | null = null
    const c = p && this.cellAt(p, false)
    // Only what the party has seen; a token there speaks for itself.
    if (p && c && this.scene && !this.tokenAt(p) && this.fog.knows(this.scene, c.col, c.row)) name = this.nameOf(p, c)
    const key = name ? `${name.title}|${name.says ?? ''}` : ''
    if (key === this.pointed) return
    if (this.pointTimer) clearTimeout(this.pointTimer)
    this.pointed = key
    this.cb.onPoint?.(null, at)
    if (!name) return
    const spot = { x: at.x, y: at.y }
    this.pointTimer = setTimeout(() => !this.destroyed && this.cb.onPoint?.(name, spot), 250)
  }

  private squaresOf(p: { x: number; y: number }): [number, number] {
    return [(p.x - MARGIN) / CELL, (p.y - MARGIN) / CELL]
  }

  /** The house they point at, once they have seen it. */
  private houseAt(p: { x: number; y: number }): ReturnType<RoofLayer['houseAt']> {
    const h = this.mapLayer.roofs.houseAt(...this.squaresOf(p))
    return h && houseShows(this.scene!, h.b) ? h : null
  }

  private nameOf(p: { x: number; y: number }, c: Cell): MapName | null {
    const at = [(p.x - MARGIN) / CELL, (p.y - MARGIN) / CELL] as const
    const full = this.full!
    if (this.mapLayer.roofs.drawnAt(...at)) return { title: 'Roof', says: 'right-click to take it off' }
    const here = nameAt(this.scene!, ...at)
    const below = this.floorAt(p)
    // A railing or a wall over the gap is what they point at; else what lies below it.
    if (below === this.level || (here && here.title !== OPEN_DROP)) return here
    const name = this.mapLayer.knows(below, c.col, c.row) ? nameAt(onFloor(full, below), ...at) : null
    const where = `${floorName(full, below)}, ${floorHeight(full, this.level) - floorHeight(full, below)} ft below`
    return { title: name?.title ?? OPEN_DROP, says: name?.says ? `${name.says} (${where})` : where }
  }

  /** Linked stairs under the pointer. */
  private stairsAt(p: { x: number; y: number }): { cell: string; label: string; opens?: boolean; trapdoor?: boolean } | null {
    for (const sh of this.scene?.map ?? []) {
      if (sh.type !== 'object' || (!sh.to && !isTrapdoor(sh))) continue
      try {
        const b = objectBox(sh)
        const quarter = Math.abs(Math.round((sh.rotate ?? 0) / 90)) % 2 === 1
        const w = (quarter ? b.h : b.w) * CELL
        const h = (quarter ? b.w : b.h) * CELL
        const cx = MARGIN + b.cx * CELL
        const cy = MARGIN + b.cy * CELL
        if (Math.abs(p.x - cx) <= w / 2 && Math.abs(p.y - cy) <= h / 2) {
          // A shut trapdoor is opened first; one that leads nowhere only opens and shuts.
          const opens = isTrapdoor(sh) && canMove(sh) && (!sh.to || !isOpen(sh))
          if (!sh.to && !opens) continue
          return { cell: sh.cell, label: sh.label ?? (isTrapdoor(sh) ? 'Go down' : `Take the ${sh.what.replace('-', ' ')}`), ...(opens ? { opens } : {}), ...(isTrapdoor(sh) && canMove(sh) ? { trapdoor: true } : {}) }
        }
      } catch {
        // skip
      }
    }
    return null
  }

  /** A door under the pointer (near its edge). */
  /**
   * The door a click here works. The player's own token stands next to the door they open, so along the door's edge the door
   * takes the click (the rest of the token still picks it up); someone else's token there is clicked itself.
   */
  private doorClick(p: { x: number; y: number }): { cell: string; side: 'n' | 'e' | 's' | 'w' } | null {
    const t = this.tokenAt(p)
    return t && !this.canDrag(t) ? null : this.doorAt(p)
  }

  private doorAt(p: { x: number; y: number }): { cell: string; side: 'n' | 'e' | 's' | 'w' } | null {
    // The door itself, or the little roof that hangs over it.
    const porch = this.mapLayer.roofs.houses.length ? this.mapLayer.roofs.foot(...this.squaresOf(p), PORCH) : null
    return this.doorNear(p) ?? (porch && this.mapLayer.roofs.houses.some((b) => this.mapLayer.roofs.shut(b)) ? this.doorNear({ x: MARGIN + porch[0] * CELL, y: MARGIN + porch[1] * CELL }) : null)
  }

  private doorNear(p: { x: number; y: number }): { cell: string; side: 'n' | 'e' | 's' | 'w' } | null {
    for (const sh of this.scene?.map ?? []) {
      if (!isOpening(sh) || !canMove(sh)) continue
      try {
        const edges = openingEdges(sh)
        const e = { a: edges[0].a, b: edges[edges.length - 1].b }
        const long = CELL * (edges.length / 2 - 0.05)
        const mx = MARGIN + ((e.a.x + e.b.x) / 2) * CELL
        const my = MARGIN + ((e.a.y + e.b.y) / 2) * CELL
        const horiz = e.a.y === e.b.y
        const dx = Math.abs(p.x - mx)
        const dy = Math.abs(p.y - my)
        if (horiz ? dx < long && dy < CELL * 0.22 : dy < long && dx < CELL * 0.22) return { cell: sh.cell, side: sh.side }
      } catch {
        // skip
      }
    }
    return null
  }

  /** Ask the player to click a target (a token or a square). Esc cancels (null). */
  startAim(): Promise<string | null> {
    this.aim?.resolve(null)
    this.app.canvas.style.cursor = 'crosshair'
    return new Promise((resolve) => (this.aim = { resolve }))
  }

  cancelAim(): void {
    const a = this.aim
    this.aim = null
    this.aimLayer.clear()
    this.app.canvas && (this.app.canvas.style.cursor = this.tool === 'ruler' ? 'crosshair' : 'default')
    a?.resolve(null)
  }

  get aiming(): boolean {
    return !!this.aim
  }

  /** Spell animations: full, gentle (less shake and flash, calmer auras) or off. */
  setEffects(level: boolean | EffectsLevel): void {
    const l = level === true ? 'full' : level === false ? 'off' : level
    this.effectsOn = l !== 'off'
    this.fx.intensity = l === 'gentle' ? 0.35 : 1
    this.auras.setMotion(l === 'off' ? 0 : l === 'gentle' ? 0.5 : 1)
    this.mapLayer.setMotion(l === 'off' ? 0 : l === 'gentle' ? 0.5 : 1)
    this.mapLayer.weather.setStrength(l === 'off' ? 0 : l === 'gentle' ? 0.6 : 1)
    if (!this.effectsOn) {
      this.fx.stopAll()
      for (const a of this.acts) this.sprites.get(a.act.id)?.view.pivot.set(0, 0)
      this.acts = []
    }
  }

  /** A quick flash of light over the whole map (big spells). */
  private flashMap(color: number, strength: number, ms: number): void {
    // In real light the spell lights the place itself: only a breath of this is left.
    if (this.auras.realLight) strength *= 0.3
    if (strength <= 0.01 || !this.scene) return
    const { cols, rows } = this.scene.grid
    const g = new Graphics().rect(-CELL * 4, -CELL * 4, cols * CELL + MARGIN * 2 + CELL * 8, rows * CELL + MARGIN * 2 + CELL * 8).fill({ color, alpha: 1 })
    g.blendMode = 'add'
    g.alpha = strength
    void this.addEffect(ms, g, (e, k) => {
      e.view.alpha = strength * (k < 0.15 ? k / 0.15 : (1 - k) ** 2)
    })
  }

  private dimMap(strength: number, ms: number): void {
    if (!this.scene) return
    if (this.auras.realLight) strength *= 0.35
    const { cols, rows } = this.scene.grid
    this.dimG.clear().rect(-CELL * 4, -CELL * 4, cols * CELL + MARGIN * 2 + CELL * 8, rows * CELL + MARGIN * 2 + CELL * 8).fill({ color: 0x05060c })
    this.dimG.alpha = 0
    this.dim = { strength, ms, age: 0 }
  }

  /** Walls and roofs that stand up in real light (true), or everything drawn flat as it always was. The GM can keep one map flat (look.flat). */
  setRaised(on: boolean): void {
    this.raised = on
    this.mapLayer.setRaised((this.auras.realLight = on && !this.full?.look?.flat))
    if (this.scene) this.updateFog(this.scene)
  }

  /** Roofs come off for whoever is under them; creatures under a closed roof don't show, and everyone stands in the light of their spot. */
  private lightTokens(dtMs: number): void {
    const flat = !this.raised || !!this.full?.look?.flat
    const c = this.combat
    const turn = c?.active ? c.entries.find((e) => e.id === c.currentId)?.tokenId : undefined
    const { roofs } = this.mapLayer
    const at = (s: TokenSprite): [number, number] => [(s.view.x - MARGIN) / CELL, (s.view.y - MARGIN) / CELL]
    if (!flat && roofs.houses.length) {
      const inside: [number, number][] = []
      for (const [id, s] of this.sprites) if (!s.fading && (s.token.owner === 'player' || s.token.companion || id === turn || id === this.drag?.id || (this.full?.fog && !s.token.vehicle && s.view.alpha > 0.5))) inside.push(at(s))
      if (roofs.settle((b) => inside.some((p) => b.has(...p)), dtMs)) this.mapLayer.relight()
    }
    const k = 1 - Math.exp(-dtMs / 90)
    for (const [id, s] of this.sprites) {
      if (s.view.destroyed) continue
      const [x, y] = at(s)
      s.view.visible = flat || s.floor !== this.level || !roofs.over(x, y)
      const want = flat ? [1, 1, 1] : (this.mapLayer.lightOn(s.floor, x, y, id) ?? [1, 1, 1])
      const lit = (s.lit ??= [...want])
      for (let i = 0; i < 3; i++) lit[i] += (want[i] - lit[i]) * k
      const tint = (Math.round(lit[0] * 255) << 16) | (Math.round(lit[1] * 255) << 8) | Math.round(lit[2] * 255)
      for (const p of [s.pic, s.view.getChildByLabel('disc')]) if (p && !p.destroyed && p.tint !== tint) p.tint = tint
    }
  }

  /** The camera hangs over the middle of the free part of the pane, higher the further they zoom out. */
  private hangCamera(): void {
    const k = this.world.scale.x * CELL
    if (!this.host || !(k > 0)) return
    const edge = this.cb.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const { width, height } = this.app.screen
    this.mapLayer.setCamera({
      x: ((width + edge.left - edge.right) / 2 - this.world.x - MARGIN * this.world.scale.x) / k,
      y: ((height + edge.top - edge.bottom) / 2 - this.world.y - MARGIN * this.world.scale.x) / k,
      h: Math.max(LOWEST_CAMERA, (height * CAMERA_HEIGHT) / k)
    })
  }

  /** A bright spell lights up the place for a moment. */
  private flare(fx: ResolvedEffect, floor: number, ms: number): void {
    if (fx.miss || fx.glow < 0.7 || fx.recipe === 'hit') return
    const [a, b] = [colorNumber(fx.color), colorNumber(fx.color2)]
    const part = (shift: number): number => (((a >> shift) & 255) * 0.62 + ((b >> shift) & 255) * 0.38) / 255
    const color: [number, number, number] = [part(16), part(8), part(0)]
    if (color[0] + color[1] + color[2] < 0.7) return
    const wide = fx.recipe === 'burst' || fx.recipe === 'storm' || fx.recipe === 'nova'
    const half = fx.recipe === 'cone' || fx.recipe === 'beam' ? 0.5 : 1
    this.mapLayer.burst(floor, {
      x: fx.from.x + (fx.to.x - fx.from.x) * half,
      y: fx.from.y + (fx.to.y - fx.from.y) * half,
      r: Math.min(22, wide ? 3 + fx.radius * 2.4 : 3.5 + Math.max(fx.size * 1.5, fx.length * 0.5)),
      color,
      power: Math.min(1, (0.4 + fx.glow * 0.3) * this.fx.intensity),
      ms: ms * (wide ? 1.15 : 0.8)
    })
  }

  private startShake(amount: number, ms: number): void {
    const now = performance.now()
    this.shakeT = { start: now, until: now + ms, amount }
  }

  /** Esc: cancel a drag, or clear the ruler. */
  cancel(): void {
    if (this.tool === 'shapes' && this.marks.cancel()) return
    if (this.aim) {
      this.cancelAim()
      return
    }
    if (this.drag) {
      const s = this.sprites.get(this.drag.id)
      this.drag = null
      if (s) s.view.zIndex = this.baseZ(s)
      this.drawRuler()
      return
    }
    this.clearRuler()
  }

  undoWaypoint(): void {
    if (this.ruler.length) {
      this.ruler.pop()
      this.emitRuler()
    }
  }

  clearRuler(): void {
    this.ruler = []
    this.rulerDown = null
    this.emitRuler()
  }

  setTool(t: Tool): void {
    this.tool = t
    this.hover = null
    this.marks.setActive(t === 'shapes')
    this.app.canvas && (this.app.canvas.style.cursor = t === 'ruler' || t === 'shapes' ? 'crosshair' : 'default')
    this.drawRuler()
  }

  setSelected(id: string | null): void {
    const was = this.selected
    this.selected = id
    this.showDetails(was)
    this.showDetails(id)
    this.cb.onSelect(id)
    this.drawRings()
  }

  private selectedToken(): TokenView | null {
    return this.full?.tokens.find((t) => t.id === this.selected && this.canDrag(t)) ?? null
  }

  /** Walk the selected token along the planned path. */
  async moveAlongPath(): Promise<void> {
    const tok = this.selectedToken()
    if (!tok || this.ruler.length < 2) return
    const start = parseCell(tok.cell)
    let pts = this.ruler.slice()
    if (pts[0].col === start.col && pts[0].row === start.row) pts = pts.slice(1)
    if (!pts.length) return
    const s = this.sprites.get(tok.id)
    const n = sizeSquares(tok.size as TokenSize)
    // Walk the way the table will allow: round walls and through open doors (the main process checks it again).
    let walk = pts
    if (this.full) {
      try {
        walk = planRoute(onFloor(this.full, floorOf(tok)), tok, pts.map(formatCell), { rule: this.rule }).path.slice(1).map((p) => parseCell(p))
      } catch {
        // The table says why when it refuses.
      }
    }
    if (s) s.queue = walk.map((c) => ({ x: cellOrigin(c).x + (n * CELL) / 2, y: cellOrigin(c).y + (n * CELL) / 2 }))
    // A vehicle's riders walk the same way from their places on it.
    const riders = this.ridersOf(tok.id).flatMap((r) => {
      const rs = this.sprites.get(r.id)
      if (!rs) return []
      const at = parseCell(r.cell)
      const rn = sizeSquares(r.size as TokenSize)
      const dc = at.col - start.col
      const dr = at.row - start.row
      rs.queue = walk.map((c) => ({ x: cellOrigin({ col: c.col + dc, row: c.row + dr }).x + (rn * CELL) / 2, y: cellOrigin({ col: c.col + dc, row: c.row + dr }).y + (rn * CELL) / 2 }))
      return [rs]
    })
    const ok = await this.cb.onMove(tok.id, pts.map(formatCell))
    if (!ok && s) s.queue = []
    if (!ok) for (const rs of riders) rs.queue = []
    if (ok) this.clearRuler()
  }

  // ------------------------------------------------------------ drawing

  private emitRuler(): void {
    this.drawRuler()
    const feet = this.scene?.grid.feet ?? 5
    const { legs, total } = pathFeet(this.ruler, this.rule, feet)
    this.cb.onRuler({ points: this.ruler.map(formatCell), legs, total })
  }

  private drawPathLine(g: Graphics, cells: Cell[], color: number, labels: Container, dashedLast?: Cell | null): void {
    const pts = cells.map(cellMid)
    const feet = this.scene?.grid.feet ?? 5
    if (pts.length) {
      g.moveTo(pts[0].x, pts[0].y)
      for (const p of pts.slice(1)) g.lineTo(p.x, p.y)
      g.stroke({ color, width: 5, alpha: 0.9, cap: 'round', join: 'round' })
      for (const p of pts) g.circle(p.x, p.y, 7).fill({ color, alpha: 0.95 })
    }
    const all = dashedLast ? [...cells, dashedLast] : cells
    if (dashedLast && pts.length) {
      const a = pts[pts.length - 1]
      const b = cellMid(dashedLast)
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      for (let d = 0; d < len; d += 16) {
        const t0 = d / len
        const t1 = Math.min(1, (d + 9) / len)
        g.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0).lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1)
      }
      g.stroke({ color, width: 4, alpha: 0.7 })
      g.circle(b.x, b.y, 6).stroke({ color, width: 2 })
    }
    const { legs } = pathFeet(all, this.rule, feet)
    let run = 0
    legs.forEach((l, i) => {
      run += l
      const at = cellMid(all[i + 1])
      const t = new Text({
        text: legs.length > 1 ? `${l} ft · ${run} ft` : `${run} ft`,
        style: { fill: 0x101215, fontSize: 15, fontWeight: '700', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' }
      })
      t.anchor.set(0.5)
      const bg = new Graphics()
        .roundRect(at.x - t.width / 2 - 6, at.y - 34 - t.height / 2, t.width + 12, t.height + 4, 6)
        .fill({ color, alpha: 0.95 })
      t.position.set(at.x, at.y - 32)
      labels.addChild(bg, t)
    })
  }

  private drawRuler(): void {
    this.rulerLayer.removeChildren().forEach((c) => c.destroy())
    const g = new Graphics()
    const labels = new Container()
    this.rulerLayer.addChild(g, labels)
    if (this.drag && this.scene) {
      // While dragging a token, show how far it is going.
      const s = this.sprites.get(this.drag.id)
      const tok = this.full?.tokens.find((t) => t.id === this.drag!.id)
      if (s && tok) {
        const n = sizeSquares(tok.size as TokenSize)
        const to = this.cellAt({ x: s.view.x - ((n - 1) * CELL) / 2, y: s.view.y - ((n - 1) * CELL) / 2 })
        if (to) this.drawPathLine(g, [this.drag.startCell, to], COLORS.ruler, labels)
      }
      return
    }
    if (!this.ruler.length) return
    const hover = this.tool === 'ruler' && this.hover ? this.hover : null
    const last = this.ruler[this.ruler.length - 1]
    const preview = hover && (hover.col !== last.col || hover.row !== last.row) ? hover : null
    this.drawPathLine(g, this.ruler, COLORS.ruler, labels, preview)
  }

  private drawGmPaths(paths: GmPath[]): void {
    this.pathLayer.removeChildren().forEach((c) => c.destroy())
    for (const p of paths) {
      const g = new Graphics()
      const labels = new Container()
      this.pathLayer.addChild(g, labels)
      try {
        this.drawPathLine(g, p.points.map((x) => parseCell(x)), p.color ? colorNumber(p.color) : COLORS.gmPath, labels)
      } catch {
        continue
      }
      if (p.label) {
        const at = cellMid(parseCell(p.points[0]))
        const t = new Text({ text: p.label, style: { fill: 0xffffff, fontSize: 14, fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif', stroke: { color: 0x000000, width: 3 } } })
        t.anchor.set(0.5)
        t.position.set(at.x, at.y + 28)
        labels.addChild(t)
      }
    }
  }

  private drawGrid(scene: SceneView): void {
    const key = `${scene.grid.cols}x${scene.grid.rows}`
    if (key === this.gridKey) return
    this.gridKey = key
    for (const l of [this.gridLayer, this.gridNames]) l.removeChildren().forEach((c) => c.destroy())
    const { cols, rows } = scene.grid
    const w = cols * CELL
    const h = rows * CELL
    const g = new Graphics()
    for (let c = 0; c <= cols; c++) g.moveTo(MARGIN + c * CELL, MARGIN).lineTo(MARGIN + c * CELL, MARGIN + h)
    for (let r = 0; r <= rows; r++) g.moveTo(MARGIN, MARGIN + r * CELL).lineTo(MARGIN + w, MARGIN + r * CELL)
    g.stroke({ color: COLORS.line, width: 1, alpha: 0.35 })
    this.gridLayer.addChild(g)
    const style = { fill: COLORS.label, fontSize: 18, fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' }
    for (let c = 0; c < cols; c++) {
      for (const y of [MARGIN / 2, MARGIN + h + MARGIN / 2]) {
        const t = new Text({ text: indexToColumn(c), style })
        t.anchor.set(0.5)
        t.position.set(MARGIN + c * CELL + CELL / 2, y)
        this.gridNames.addChild(t)
      }
    }
    for (let r = 0; r < rows; r++) {
      for (const x of [MARGIN / 2, MARGIN + w + MARGIN / 2]) {
        const t = new Text({ text: String(r + 1), style })
        t.anchor.set(0.5)
        t.position.set(x, MARGIN + r * CELL + CELL / 2)
        this.gridNames.addChild(t)
      }
    }
    this.fitToView()
  }

  /** Show the whole map in the part of the pane that the panels, the turn strip and the action bar leave free. */
  fitToView(): void {
    if (!this.scene) return
    this.viewTouched = false
    const edge = this.cb.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const W = Math.max(200, this.app.screen.width - edge.left - edge.right)
    const H = Math.max(150, this.app.screen.height - edge.top - edge.bottom)
    const w = this.scene.grid.cols * CELL + MARGIN * 2
    const h = this.scene.grid.rows * CELL + MARGIN * 2
    const s = Math.min(1.5, Math.max(0.2, Math.min(W / w, H / h) * 0.95))
    this.world.scale.set(s)
    this.world.position.set(edge.left + (W - w * s) / 2, edge.top + (H - h * s) / 2)
  }

  /** The free part of the pane changed (a fight began): fit again, unless the player has placed the map themselves. */
  refit(): void {
    if (!this.viewTouched) this.fitToView()
  }

  /** Bring a token to the middle of the free part of the pane. */
  centreOn(tokenId: string): void {
    const t = this.scene?.tokens.find((x) => x.id === tokenId)
    if (!t) return
    const c = tokenCenter(t)
    const s = this.world.scale.x
    const edge = this.cb.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 }
    this.viewTouched = true
    this.world.position.set((this.app.screen.width + edge.left - edge.right) / 2 - c.x * s, (this.app.screen.height + edge.top - edge.bottom) / 2 - c.y * s)
  }

  /** Standing, lying on its base (unconscious, prone) or dead on the floor. Things without a figure stay as they are. */
  private stance(token: TokenView): Stance {
    const art = token.art ? this.art[token.art] : undefined
    if (!art || (art.kind === 'svg' && token.owner !== 'player' && !token.companion)) return 'up'
    return stanceOf({ ...token, side: art.side })
  }

  /** What a token's picture is drawn from. Someone on a plain disc who goes down lies there as a figure, on the disc's colours. */
  private recipeOf(token: TokenView): ArtRecipe | undefined {
    const art = token.art ? this.art[token.art] : undefined
    if (art?.kind !== 'svg' || this.stance(token) === 'up') return art
    return { ...autoSprite({ name: token.name, owner: token.owner, companion: token.companion, description: token.description, side: 'party' }), baseShape: 'disc', baseColor: art.color, borderColor: art.borderColor }
  }

  private tokenKey(token: TokenView): string {
    const recipe = this.recipeOf(token)
    return JSON.stringify([this.stance(token), token.name, token.color, token.owner, token.size, token.hp, token.bloodied, token.injury, token.conditions, token.art, recipe, token.spell, token.rank, token.elevation, token.aloft, token.bleeds])
  }

  /** Put a token's picture on its view once it has been drawn. */
  private dressToken(s: TokenSprite): void {
    const recipe = this.recipeOf(s.token)
    if (!recipe) return
    const view = s.view
    const stance = (s.stance = this.stance(s.token))
    const fallen = stance === 'up' ? undefined : stance === 'dead' ? 'dead' : 'down'
    void artTextures(recipe, sizeSquares(s.token.size as TokenSize), fallen, s.token.bleeds).then((tex) => {
      if (!tex || view.destroyed || s.view !== view) return
      const n = sizeSquares(s.token.size as TokenSize)
      if (tex.creature) {
        // A creature sprite: drawn over its square base, a little bigger than its squares.
        const pic = new Sprite(tex.frames[0])
        pic.anchor.set(0.5)
        const box = n * CELL * tex.creature.spread * (s.token.size === 'tiny' ? 0.55 : 1)
        pic.width = pic.height = box * (recipe.kind === 'creature' ? figureScale(recipe, s.token.size) * (fallen && isPerson(recipe.template) ? 0.9 : 1) : 1)
        // Creature drawings face up; they turn to face the way they move (pixel art stays upright).
        const turns = recipe.kind === 'creature'
        pic.rotation = turns ? (this.facing.get(s.token.id) ?? (s.token.facing ?? 0) * (Math.PI / 180)) : 0
        // Nobody falls quite straight.
        if (fallen) pic.rotation += ((idNumber(s.token.id) % 100) / 100 - 0.5) * 1.5
        const disc = view.getChildByLabel('disc')
        const initials = view.getChildByLabel('initials')
        disc && (disc.visible = false)
        initials && (initials.visible = false)
        const base = view.getChildByLabel('base')
        view.addChildAt(pic, base ? view.getChildIndex(base) + 1 : 0)
        if (tex.creature.shadow) {
          const shadow = new Sprite(tex.creature.shadow)
          shadow.anchor.set(0.5)
          shadow.width = shadow.height = pic.width
          shadow.rotation = pic.rotation
          // What lies on the floor throws hardly any shadow.
          const off = (fallen ? 1.1 : 2.4) * Math.sqrt(n)
          shadow.position.set(off, off * 1.4)
          view.addChildAt(shadow, view.getChildIndex(pic))
          s.shadow = shadow
        }
        // Keep the rank number above the picture.
        for (const l of ['rank', 'rankNumber']) {
          const c = view.getChildByLabel(l)
          if (c) view.setChildIndex(c, view.children.length - 1)
        }
        if (tex.creature.badge) {
          // The base's badge stays put while the creature turns.
          const badge = new Sprite(tex.creature.badge)
          badge.anchor.set(0.5)
          badge.width = badge.height = box
          view.addChildAt(badge, view.getChildIndex(pic) + 1)
        }
        s.pic = pic
        s.frames = tex.frames
        s.fps = tex.fps
        s.turns = turns && !fallen
        s.loopAt ??= idNumber(s.token.id) * 37
        s.figure = new Figure(pic, s.shadow, { walker: !fallen && recipe.kind === 'creature' && isPerson(recipe.template) && !recipe.mount, size: n, colors: recipe.kind === 'creature' ? recipe.colors : undefined })
        const was = s.before
        s.before = undefined
        if (was) s.figure.changeFrom(was, stance !== 'up', this.effectsOn ? 1 : 0)
        return
      }
      const radius = s.token.size === 'tiny' ? CELL * 0.25 : n * CELL * 0.42
      const pic = new Sprite(tex.frames[0])
      pic.anchor.set(0.5)
      const side = tex.fill ? n * CELL * (s.token.size === 'tiny' ? 0.5 : 0.98) : radius * 2.12
      pic.width = side
      pic.height = side
      const disc = view.getChildByLabel('disc')
      const initials = view.getChildByLabel('initials')
      disc && (disc.visible = false)
      initials && (initials.visible = false)
      // Above a flyer's shadow and a burrower's pit rim, below everything else.
      const ground = ['lift-shadow', 'below-rim'].map((l) => view.getChildByLabel(l)).filter((c) => !!c)
      view.addChildAt(pic, ground.length ? Math.max(...ground.map((c) => view.getChildIndex(c!))) + 1 : 0)
      s.pic = pic
      s.frames = tex.frames
      s.fps = tex.fps
    })
  }

  /** A sprite's name and exact health show while it is pointed at or selected (a lone creature's name always shows). */
  private showDetails(id: string | null): void {
    const s = id ? this.sprites.get(id) : undefined
    if (!s || s.view.destroyed) return
    const on = id === this.hovered || id === this.selected
    for (const c of s.view.children) if (c.label === 'detail') c.visible = on
  }

  /** Raise the token under the pointer (and its name) above its neighbours. */
  private setHovered(id: string | null): void {
    if (id === this.hovered) return
    const old = this.hovered ? this.sprites.get(this.hovered) : undefined
    if (old && old.view.zIndex === 5) old.view.zIndex = this.baseZ(old)
    const was = this.hovered
    this.hovered = id
    this.showDetails(was)
    this.showDetails(id)
    const now = id ? this.sprites.get(id) : undefined
    // A vehicle stays under its riders.
    if (now && now.view.zIndex === this.baseZ(now) && !now.token.vehicle) now.view.zIndex = 5
  }

  /** Injury marks for a plain disc: a coloured rim round the token and blood drops at its shoulder (1 hurt, 2 bloodied, 3 badly hurt), or a cross when down. */
  private drawInjury(view: Container, injury: Injury, radius: number): void {
    const color = { hurt: 0xd9a441, bloodied: 0xc0392b, badly: 0x8a0f0f, down: 0x5a5a5a }[injury]
    const rim = new Graphics()
    if (injury === 'down') {
      rim.circle(0, 0, radius + 1).stroke({ color: 0x2a2a2a, width: 4, alpha: 0.9 })
    } else {
      // The rim fills in as the wounds grow: a quarter, half, three quarters of the way round.
      const part = { hurt: 0.3, bloodied: 0.55, badly: 0.85 }[injury]
      const start = -Math.PI / 2
      const R = radius + 4
      // A dark track first, so the colour shows on red tokens too.
      rim.circle(0, 0, R).stroke({ color: 0x120b06, width: 6, alpha: 0.55 })
      rim.moveTo(Math.cos(start) * R, Math.sin(start) * R).arc(0, 0, R, start, start + Math.PI * 2 * part).stroke({ color, width: injury === 'badly' ? 5 : 4, alpha: 1, cap: 'round' })
    }
    rim.label = 'injury-rim'
    // The badge: a small brass-rimmed disc at the token's upper right.
    const badge = new Container()
    badge.label = 'injury-badge'
    const r = 10
    const disc = new Graphics().circle(0, 0, r).fill(0x1d140c).stroke({ color: 0xb8913f, width: 1.5 })
    badge.addChild(disc)
    const mark = new Graphics()
    if (injury === 'down') {
      mark
        .moveTo(-4.5, -4.5)
        .lineTo(4.5, 4.5)
        .moveTo(4.5, -4.5)
        .lineTo(-4.5, 4.5)
        .stroke({ color: 0xd8d2c4, width: 2.2, cap: 'round' })
    } else {
      const drops = { hurt: 1, bloodied: 2, badly: 3 }[injury]
      const xs = drops === 1 ? [0] : drops === 2 ? [-3, 3] : [-4.5, 0, 4.5]
      const scale = drops === 3 ? 0.85 : 1.1
      for (const x of xs) {
        // A drop: round at the bottom, pointed at the top.
        const y = drops === 3 && x === 0 ? -1 : 1
        mark
          .moveTo(x, y - 6 * scale)
          .quadraticCurveTo(x + 3.4 * scale, y - 1 * scale, x + 3 * scale, y + 1.2 * scale)
          .arc(x, y + 1.2 * scale, 3 * scale, 0, Math.PI)
          .quadraticCurveTo(x - 3.4 * scale, y - 1 * scale, x, y - 6 * scale)
          .fill(injury === 'hurt' ? 0xe0b04a : 0xd23a2a)
      }
    }
    badge.addChild(mark)
    badge.position.set((radius + 4) * 0.74, -(radius + 4) * 0.74)
    view.addChild(rim, badge)
  }

  /** The part of a base's rim that has gone dark with lost health, clockwise from the top (a disc or a square of half side R). */
  private lostHealth(R: number, square: boolean, lost: number): Graphics {
    const g = new Graphics()
    if (square) this.squareArc(g, R, lost)
    else g.moveTo(0, -R).arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lost)
    return g.stroke({ color: 0x140d08, width: 4.4, join: 'round' })
  }

  /** A line round a base-shaped square of half side R, clockwise from the top middle, for this part of the way round. */
  private squareArc(g: Graphics, R: number, part: number): void {
    const r = CELL * 0.14
    const corners: [number, number][] = [[0, -R]]
    // Each corner is rounded like the base's own.
    for (const [x, y, from] of [[R - r, r - R, -90], [R - r, R - r, 0], [r - R, R - r, 90], [r - R, r - R, 180]])
      for (let d = 0; d <= 90; d += 22.5) corners.push([x + r * Math.cos(((from + d) * Math.PI) / 180), y + r * Math.sin(((from + d) * Math.PI) / 180)])
    corners.push([0, -R])
    let left = part * (8 * (R - r) + 2 * Math.PI * r)
    g.moveTo(0, -R)
    for (let i = 1; i < corners.length && left > 0; i++) {
      const [x0, y0] = corners[i - 1]
      const [x1, y1] = corners[i]
      const len = Math.hypot(x1 - x0, y1 - y0)
      const k = Math.min(1, left / len)
      g.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k)
      left -= len
    }
  }

  /** The base the token stands on, if any (creature sprites, pixel art with base): rim colour and shape. */
  private baseOf(token: TokenView): ReturnType<typeof baseOf> {
    return baseOf(this.recipeOf(token))
  }

  private makeToken(token: TokenView): Container {
    const view = new Container()
    const n = sizeSquares(token.size as TokenSize)
    const creature = this.baseOf(token)
    const dead = !!creature && this.stance(token) === 'dead'
    const half = baseHalf(n, token.size === 'tiny')
    // A creature sprite's marks sit round its base.
    const radius = creature ? half : token.size === 'tiny' ? CELL * 0.25 : n * CELL * 0.42
    const disc = new Graphics()
      .circle(0, 0, radius)
      .fill(colorNumber(token.color))
      .stroke({ color: token.owner === 'player' ? 0xf5f1e6 : 0x9b2d2d, width: 3 })
    disc.label = 'disc'
    const initials = token.name
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
    const text = new Text({
      text: initials,
      style: { fill: 0x101215, fontSize: Math.max(12, 20 * Math.min(n, 2.5)), fontWeight: '700', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' }
    })
    text.anchor.set(0.5)
    text.label = 'initials'
    const label = new Text({
      text: token.name,
      style: { fill: 0xe6e1d6, fontSize: 12, fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif', stroke: { color: 0x000000, width: 3 } }
    })
    label.anchor.set(0.5, 0)
    label.position.set(0, radius + 2)
    // Rank and file show only their number, and the fallen nothing, until pointed at.
    const pointed = token.id === this.hovered || token.id === this.selected
    if (creature && (token.rank || dead)) {
      label.label = 'detail'
      label.visible = pointed
    }
    view.addChild(disc, text, label)
    if (creature && dead) {
      // The dead lie on the bare floor: no base, no number.
      disc.visible = false
      text.visible = false
    } else if (creature) {
      // The base shows exactly which squares it stands on, rimmed in its side's colour.
      disc.visible = false
      text.visible = false
      const rim = colorNumber(creature.rim)
      const a = this.recipeOf(token)
      const own = a?.kind === 'creature' && a.baseColor ? colorNumber(colorOf(a.baseColor, '#1a120b')) : null
      const fill = own === null ? { color: colorNumber(softBase(creature.rim)), alpha: SOFT_BASE_ALPHA } : { color: own, alpha: 0.6 }
      const plate =
        creature.shape === 'disc'
          ? new Graphics()
              .circle(0, 0, half)
              .fill(fill)
              .stroke({ color: rim, width: 4 })
              .circle(0, 0, half + 2)
              .stroke({ color: 0x140d08, width: 1.2, alpha: 0.8 })
          : new Graphics()
              .roundRect(-half, -half, half * 2, half * 2, CELL * 0.14)
              .fill(fill)
              .stroke({ color: rim, width: 4 })
              .roundRect(-half - 2, -half - 2, half * 2 + 4, half * 2 + 4, CELL * 0.16)
              .stroke({ color: 0x140d08, width: 1.2, alpha: 0.8 })
      const base = new Container()
      base.label = 'base'
      base.addChild(plate)
      const lost = healthLost(token)
      if (lost > 0) base.addChild(this.lostHealth(half, creature.shape === 'square', lost))
      view.addChildAt(base, 0)
      if (token.rank) {
        // Rank-and-file share one picture: a number on the base's lower left tells them apart.
        const r = Math.max(7, Math.min(11, half * 0.3))
        const at = creature.shape === 'disc' ? half * 0.7071 : half - r * 0.6
        const numberPlate = new Graphics().circle(-at, at, r).fill({ color: 0x14100b, alpha: 0.92 }).stroke({ color: rim, width: 1.5 })
        const num = new Text({
          text: String(token.rank),
          style: { fill: 0xf1e6c8, fontSize: Math.round(r * 1.25), fontWeight: '700', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' }
        })
        num.anchor.set(0.5)
        num.position.set(-at, at)
        numberPlate.label = 'rank'
        num.label = 'rankNumber'
        view.addChild(numberPlate, num)
      }
    }
    if (token.spell) {
      // A spell's creation (Arcane Hand, Mage Hand, Arcane Eye) is drawn as itself, not as a disc.
      disc.visible = false
      text.visible = false
      view.addChildAt(creationArt(token.spell.kind, token.spell.pose, radius, token.color), 0)
    }
    if (token.hp && creature) {
      // The rim shows how hurt it is; the exact numbers wait until it is pointed at.
      const hp = new Text({
        text: `${token.hp.current}/${token.hp.max}${token.hp.temp ? ` +${token.hp.temp}` : ''}`,
        style: { fill: 0xe6e1d6, fontSize: 11, fontWeight: '700', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif', stroke: { color: 0x000000, width: 3 } }
      })
      hp.anchor.set(0.5, 0)
      hp.position.set(0, radius + 17)
      hp.label = 'detail'
      hp.visible = pointed
      view.addChild(hp)
    } else if (token.hp) {
      const y = radius + 18
      const w = Math.max(CELL * 0.8, radius * 1.6)
      const frac = Math.max(0, Math.min(1, token.hp.current / token.hp.max))
      const bar = new Graphics()
        .roundRect(-w / 2, y, w, 6, 3)
        .fill(0x2a1010)
        .roundRect(-w / 2, y, w * frac, 6, 3)
        .fill(frac > 0.5 ? 0x4caf7a : frac > 0.25 ? 0xd4a017 : 0xc0392b)
      const hpText = new Text({
        text: `${token.hp.current}/${token.hp.max}${token.hp.temp ? ` +${token.hp.temp}` : ''}`,
        style: { fill: 0xe6e1d6, fontSize: 10, fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif', stroke: { color: 0x000000, width: 2 } }
      })
      hpText.anchor.set(0.5, 0)
      hpText.position.set(0, y + 6)
      view.addChild(bar, hpText)
    }
    // On a base the rim itself is the health ring, and the fallen lie down.
    if (token.injury && !creature) this.drawInjury(view, token.injury, radius)
    if (token.injury === 'down' && !creature) {
      // Down: greyed out.
      const grey = new ColorMatrixFilter()
      grey.desaturate()
      grey.brightness(0.75, true)
      view.filters = [grey]
    }
    if ((token.elevation || token.aloft) && !dead) this.drawElevation(view, token, radius, creature?.shape === 'square')
    // Older saves without injury marks still get the Bloodied badge.
    const badges: string[] = [...(token.bloodied && !token.injury ? ['Bloodied'] : []), ...token.conditions]
    badges.forEach((b, i) => {
      const t = new Text({ text: b, style: { fill: 0xffffff, fontSize: 10, fontWeight: '600', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' } })
      const bg = new Graphics()
        .roundRect(-t.width / 2 - 4, -1, t.width + 8, t.height + 2, 5)
        .fill(b === 'Bloodied' ? 0x8e1b1b : 0x3a4a7a)
      const holder = new Container()
      holder.addChild(bg, t)
      t.anchor.set(0.5, 0)
      // Stack the badges above the token.
      holder.position.set(0, -radius - 16 - i * 15)
      // A body's conditions show when it is pointed at.
      if (dead) {
        holder.label = 'detail'
        holder.visible = pointed
      }
      view.addChild(holder)
    })
    return view
  }

  /**
   * How high or low a token is: a brass-rimmed tag at its lower right ("▲ 30 ft" sky blue, "▼ 10 ft" earth brown).
   * A flyer's picture floats over a soft shadow that falls further away the higher it is; a token below
   * ground level (burrowing, down a pit) is darkened inside a rim of broken earth.
   */
  private drawElevation(view: Container, token: TokenView, radius: number, square: boolean): void {
    const up = token.elevation ?? 0
    if (token.aloft && up > 0) {
      // The shadow on the ground: offset down and right, fainter and further the higher it flies.
      const off = Math.min(CELL * 0.3, 4 + (up / 5) * 1.6)
      const fade = Math.max(0.16, 0.36 - up / 400)
      const rx = radius * (square ? 0.95 : 0.9)
      const shadow = new Graphics()
        .ellipse(off, off, rx * 1.08, rx * 0.98)
        .fill({ color: 0x000000, alpha: fade * 0.45 })
        .ellipse(off, off, rx * 0.92, rx * 0.82)
        .fill({ color: 0x000000, alpha: fade })
      shadow.label = 'lift-shadow'
      view.addChildAt(shadow, 0)
    }
    if (up < 0) {
      // Below ground level: a rim of broken earth round it, and the token itself darkened.
      const rim = new Graphics()
      if (square) rim.roundRect(-radius - 3, -radius - 3, (radius + 3) * 2, (radius + 3) * 2, CELL * 0.16)
      else rim.circle(0, 0, radius + 3)
      rim.fill({ color: 0x120c07, alpha: 0.45 }).stroke({ color: 0x6b4a2b, width: 4, alpha: 0.85 })
      rim.label = 'below-rim'
      view.addChildAt(rim, 0)
      if (token.injury !== 'down') {
        const dark = new ColorMatrixFilter()
        dark.brightness(0.72, false)
        view.filters = [dark]
      }
    }
    if (!up) return
    const t = new Text({
      text: `${up > 0 ? '▲' : '▼'} ${Math.abs(up)} ft`,
      style: { fill: 0xf6ecd2, fontSize: 10, fontWeight: '700', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' }
    })
    t.anchor.set(0.5)
    const w = t.width + 10
    const h = 15
    const tag = new Container()
    tag.label = 'elevation-tag'
    const bg = new Graphics()
      .roundRect(-w / 2, -h / 2, w, h, 7)
      .fill({ color: up > 0 ? 0x2a5577 : 0x5b3a1e, alpha: 0.95 })
      .stroke({ color: 0xc9a54a, width: 1.5 })
    tag.addChild(bg, t)
    // Lower right, just off the token's edge (the rank number sits lower left, the injury mark upper right).
    const at = square ? radius : radius * 0.78
    tag.position.set(at + w / 2 - 6, at - 2)
    view.addChild(tag)
  }

  /** Lasting spell looks on the tokens (Haste, Shield, Mirror Image...), redrawn every frame. */
  private drawLooks(): void {
    const under = this.lookUnder
    const over = this.lookOver
    this.growTokens()
    // Most of the time nobody has a lasting look: clear once, then nothing to do each frame.
    if (!this.scene || !this.effectsOn || !this.scene.tokens.some((t) => t.looks?.length)) {
      if (this.looksDrawn) {
        under.clear()
        over.clear()
        this.looksDrawn = false
      }
      return
    }
    this.looksDrawn = true
    under.clear()
    over.clear()
    for (const t of this.scene.tokens) {
      if (!t.looks?.length) continue
      const s = this.sprites.get(t.id)
      if (!s || s.view.destroyed || s.view.alpha < 0.05) continue
      const n = sizeSquares(t.size as TokenSize)
      const r = t.size === 'tiny' ? CELL * 0.25 : n * CELL * 0.42
      drawLooks(under, over, t.looks, { x: s.view.x, y: s.view.y, r, t: this.pulse, color: colorNumber(t.color), where: (id) => this.sprites.get(id)?.view })
    }
  }

  /** Enlarge and its like: an "enlarged:N" look grows the token to N squares
   *  across, easing in and back out when the look ends. */
  private grown = new Set<string>()
  private growTokens(): void {
    if (!this.full) return
    if (!this.grown.size && !this.full.tokens.some((t) => t.looks?.some((l) => l.startsWith('enlarged') || l.startsWith('wildshape')))) return
    for (const t of this.full.tokens) {
      const s = this.sprites.get(t.id)
      if (!s || s.view.destroyed) continue
      const want = this.effectsOn ? enlargedScale(t.looks, sizeSquares(t.size as TokenSize)) : 1
      const cur = s.view.scale.x
      if (Math.abs(cur - want) < 0.003) {
        if (cur !== want) s.view.scale.set(want)
        if (want === 1) this.grown.delete(t.id)
        continue
      }
      this.grown.add(t.id)
      s.view.scale.set(cur + (want - cur) * 0.12)
    }
    for (const id of this.grown) if (!this.sprites.has(id)) this.grown.delete(id)
  }

  private drawRings(): void {
    const g = this.ringG
    const cur = this.combat?.active ? this.combat.entries.find((e) => e.id === this.combat!.currentId) : null
    const curId = cur?.tokenId ?? null
    // The current-turn ring pulses (drawn every frame); otherwise redraw only when the selection ring moves.
    if (!curId || !this.full?.tokens.some((t) => t.id === curId)) {
      const sel = this.selected ? this.sprites.get(this.selected) : undefined
      const key = this.scene && sel ? `${this.selected}:${sel.view.x.toFixed(1)},${sel.view.y.toFixed(1)}:${sel.token.size}:${sel.floor}/${this.level}` : ''
      if (key === this.ringKey) return
      this.ringKey = key
    } else this.ringKey = '-'
    g.clear()
    if (!this.full) return
    for (const t of this.full.tokens) {
      if (t.id !== curId && t.id !== this.selected) continue
      const s = this.sprites.get(t.id)
      if (!s || !this.inView(s.floor, s.view)) continue
      const n = sizeSquares(t.size as TokenSize)
      // A creature sprite's rings follow its base (round for a disc base).
      const b = this.baseOf(t)
      const sq = b?.shape === 'square' ? baseHalf(n, t.size === 'tiny') + 2 : 0
      const r = b?.shape === 'disc' ? baseHalf(n, t.size === 'tiny') + 2 : t.size === 'tiny' ? CELL * 0.3 : n * CELL * 0.48
      const ring = (rad: number): Graphics => (sq ? g.roundRect(s.view.x - rad, s.view.y - rad, rad * 2, rad * 2, CELL * 0.18) : g.circle(s.view.x, s.view.y, rad))
      if (curId === t.id) {
        const a = 0.55 + 0.4 * Math.sin(this.pulse / 250)
        // White with four pointers: no side's colour, and nothing else on the map looks like it.
        ring((sq || r) + 5).stroke({ color: 0x000000, width: 7, alpha: 0.45 })
        ring((sq || r) + 5).stroke({ color: 0xffffff, width: 3.5, alpha: 0.6 + a * 0.4 })
        for (let i = 0; i < 4; i++) {
          const q = (i * Math.PI) / 2 + (sq ? 0 : Math.PI / 4)
          const at = (turn: number, far: number): number[] => [s.view.x + Math.cos(q) * ((sq || r) + 9) + Math.cos(q + turn) * far, s.view.y + Math.sin(q) * ((sq || r) + 9) + Math.sin(q + turn) * far]
          g.poly([...at(Math.PI, 7), ...at(1.2, 6), ...at(-1.2, 6)]).fill(0xffffff).stroke({ color: 0x2a1a08, width: 1 })
        }
      }
      if (this.selected === t.id) ring(sq || r).stroke({ color: 0x9ad1ff, width: 3, alpha: 0.95 })
    }
  }

  update(scene: SceneView | null, combat: CombatView, paths: GmPath[], rule: DiagonalRule, art: Record<string, ArtRecipe> = {}): void {
    this.combat = combat
    this.rule = rule
    this.art = art
    if (!scene) return
    const sceneChanged = this.full?.id !== scene.id
    this.full = scene
    const was = this.level
    this.level = this.floorNow(scene, sceneChanged)
    this.scene = onFloor(scene, this.level)
    if (sceneChanged) {
      this.point(null, { x: 0, y: 0 })
      this.gridKey = ''
      this.ruler = []
      this.emitRuler()
    }
    this.mapLayer.setRaised((this.auras.realLight = this.raised && !scene.look?.flat))
    this.mapLayer.show(scene, this.level)
    this.drawGrid(scene)
    this.drawGmPaths(paths)
    this.tokenLayer.sortableChildren = true
    const seen = new Set<string>()
    for (const token of scene.tokens) {
      seen.add(token.id)
      const target = tokenCenter(token)
      const key = this.tokenKey(token)
      let sprite = this.sprites.get(token.id)
      const wasLit = sprite ? !!sprite.token.light : true
      if (sprite && sprite.key !== key) {
        const pos = sprite.view.position.clone()
        const alpha = sprite.view.alpha
        const grown = sprite.view.scale.x
        // Falling or getting up: the old picture changes over to the new one.
        const now = this.stance(token) === 'up'
        sprite.before = sprite.pic && !sprite.pic.destroyed && sprite.stance && (sprite.stance === 'up') !== now ? { texture: sprite.pic.texture, side: sprite.pic.width, rotation: sprite.pic.rotation } : undefined
        sprite.view.destroy({ children: true })
        sprite.token = token
        sprite.view = this.makeToken(token)
        sprite.view.position.copyFrom(pos)
        sprite.view.alpha = alpha
        sprite.view.scale.set(grown)
        sprite.key = key
        sprite.pic = undefined
        sprite.shadow = undefined
        sprite.figure = undefined
        sprite.frames = undefined
        this.putOnFloor(sprite)
        this.dressToken(sprite)
      }
      if (!sprite) {
        sprite = { view: this.makeToken(token), key, token, target, queue: [], floor: floorOf(token) }
        sprite.view.position.set(target.x, target.y)
        this.putOnFloor(sprite)
        this.sprites.set(token.id, sprite)
        this.dressToken(sprite)
        // Something new comes into view: fade it in (not when the map first loads). A spell's
        // creation waits for its own appear cue (with a fallback in case none comes).
        if (this.loaded && !sceneChanged && token.spell) {
          sprite.view.alpha = 0
          const v = sprite.view
          setTimeout(() => {
            if (!v.destroyed && v.alpha === 0) void this.fade(v, 0, 1, 350)
          }, 2500)
        } else if (this.loaded && !sceneChanged) void this.fade(sprite.view, 0, 1, 350)
      }
      // A torch (or other light) is lit by a token already on the map: its sound.
      if (this.loaded && !sceneChanged && token.light && !wasLit) this.cb.onLit?.(token)
      sprite.token = token
      sprite.target = target
      if (sprite.view.zIndex <= 0) sprite.view.zIndex = this.baseZ(sprite)
      // A new map: no gliding over from where the token stood on the old one.
      if (sceneChanged && !sprite.queue.length) sprite.view.position.set(target.x, target.y)
      // Nor from one floor to another; its cue shows how it went there.
      if (!sprite.held && !sprite.pinned && sprite.floor !== floorOf(token)) {
        sprite.floor = floorOf(token)
        sprite.queue = []
        sprite.view.position.set(target.x, target.y)
      }
    }
    for (const [id, sprite] of this.sprites) {
      if (!seen.has(id)) {
        if (sprite.fading) continue
        if (this.selected === id) this.setSelected(null)
        if (this.loaded && !sceneChanged) {
          // Out of sight (or gone): fade it out.
          sprite.fading = true
          const v = sprite.view
          void this.fade(v, v.alpha, 0, 350).then(() => {
            const now = this.sprites.get(id)
            if (now?.view === v && !this.full?.tokens.some((t) => t.id === id)) {
              v.destroy({ children: true })
              this.sprites.delete(id)
            } else if (now?.view === v) {
              now.fading = false
              v.alpha = 1
            }
          })
          continue
        }
        sprite.view.destroy({ children: true })
        this.sprites.delete(id)
      }
    }
    this.drawFloor()
    this.loaded = true
    if (was !== this.level || sceneChanged) this.cb.onFloor?.(this.level)
    if (this.selected && !scene.tokens.some((t) => t.id === this.selected && this.canDrag(t))) this.setSelected(null)
    this.drawRuler()
    this.drawRings()
  }

  /** Everything that belongs to the floor they look at: its fog, auras, shapes and loot, and every token in its place. */
  private drawFloor(): void {
    if (!this.scene) return
    for (const s of this.sprites.values()) this.putOnFloor(s)
    this.updateFog(this.scene)
    this.auras.update(this.scene)
    this.marks.update(this.scene)
    this.drawSacks()
    if (this.host) this.host.dataset.floor = String(this.level)
  }

  /** The floor to show for a new state: where the turn is, on a new map where their token is, else the one they look at. */
  private floorNow(scene: SceneView, sceneChanged: boolean): number {
    if (!scene.floors) return 0
    const c = this.combat
    const id = c?.active ? c.entries.find((e) => e.id === c.currentId)?.tokenId : undefined
    const turn = c?.active ? `${scene.id}:${c.round}:${c.currentId}` : ''
    const newTurn = turn !== this.turnKey
    this.turnKey = turn
    const acting = id && (sceneChanged || (newTurn && this.follow)) ? scene.tokens.find((t) => t.id === id) : undefined
    if (acting) return floorOf(acting)
    if (sceneChanged) return floorOf(scene.tokens.find((t) => t.owner === 'player'))
    return hasFloor(scene, this.level) ? this.level : 0
  }

  /** Put a token on the layer of its floor: the one they look at, one below it, or out of view. */
  private putOnFloor(s: TokenSprite): void {
    const layer = this.layerOf(s.floor)
    if (s.view.parent !== layer) layer.addChild(s.view)
  }

  private layerOf(floor: number): Container {
    return floor === this.level ? this.tokenLayer : (this.mapLayer.tokensOf(floor) ?? this.mapLayer.attic)
  }

  /** Does something at this point (in pixels) of a floor show: on the floor they look at, or through a gap? */
  private inView(floor: number, at: { x: number; y: number }): boolean {
    return this.full?.floors ? this.mapLayer.inView(floor, at) : true
  }

  /** Turn the map to a floor. */
  setLevel(level: number): void {
    if (!this.full || level === this.level || !hasFloor(this.full, level)) return
    if (this.drag) this.cancel()
    this.level = level
    this.scene = onFloor(this.full, level)
    this.mapLayer.show(this.full, level)
    this.setHovered(null)
    this.point(null, { x: 0, y: 0 })
    this.drawFloor()
    const sel = this.selected ? this.sprites.get(this.selected) : undefined
    if (sel && !this.inView(sel.floor, sel.view)) this.setSelected(null)
    this.ringKey = '-'
    this.drawRings()
    this.cb.onFloor?.(level)
  }

  /** Turn to the floor where the turn and the action are, or stay where they put it. */
  setFollow(on: boolean): void {
    this.follow = on
  }

  /** Before something plays: turn to its floor when they can't see it from here. False: it stays out of their view. */
  private async bringIntoView(floor: number, at: { x: number; y: number }[]): Promise<boolean> {
    if (at.every((p) => this.inView(floor, p))) return true
    if (!this.follow || !this.full || !hasFloor(this.full, floor)) return false
    this.setLevel(floor)
    await this.delay(250)
    return true
  }

  /** The fog, and with it where effects in the air may be seen. */
  private updateFog(scene: SceneView): void {
    this.fog.update(scene, this.level, this.mapLayer.gapsOf(this.level))
    this.mapLayer.setFog(this.fog)
    const { seen, open, on, keptDark } = this.fog
    if (!!this.airBox.mask !== on) this.airBox.mask = on ? seen : null
    if (!!this.airLayer.mask !== keptDark) this.airLayer.mask = keptDark ? open : null
  }

  /**
   * Creatures moving with the blows (shared/reactions.ts): only the picture shifts (the view's pivot), the token stays
   * where it is for everything else: its square, the fog, a drag.
   */
  private acts: { act: TokenAct; age: number; factor: number; tint: number; landed: boolean }[] = []
  /** Creatures lately struck, so the damage that follows doesn't jolt them again, and shows a critical as one. */
  private struck = new Map<string, { at: number; crit: boolean }>()

  private startActs(acts: TokenAct[], factor: number, tint: number): void {
    if (!this.effectsOn) return
    for (const act of acts) this.acts.push({ act, age: 0, factor, tint, landed: false })
  }

  private stepActs(dtMs: number): void {
    if (!this.acts.length) return
    const gentle = this.fx.intensity < 1
    const shift = new Map<string, { x: number; y: number }>()
    const ended: string[] = []
    this.acts = this.acts.filter((a) => {
      a.age += dtMs
      const { act } = a
      const t = a.age / a.factor
      if (!a.landed && t >= act.at && (act.act === 'hit' || act.act === 'crit')) {
        a.landed = true
        this.struck.set(act.id, { at: performance.now(), crit: act.act === 'crit' })
        if (!gentle) this.blink(act.id, a.tint)
        if (act.act === 'crit' && !gentle) {
          this.fx.hold(90)
          this.startShake(0.45, 260 * a.factor)
        }
      }
      const at = shift.get(act.id) ?? { x: 0, y: 0 }
      const r = actReach(act, t) * CELL * (gentle ? 0.6 : 1)
      shift.set(act.id, { x: at.x + act.dx * r, y: at.y + act.dy * r })
      if (t < actEnd(act)) return true
      ended.push(act.id)
      return false
    })
    for (const [id, v] of shift) {
      const view = this.sprites.get(id)?.view
      if (view && !view.destroyed) view.pivot.set(-v.x, -v.y)
    }
    for (const id of ended) if (!this.acts.some((a) => a.act.id === id)) this.sprites.get(id)?.view.pivot.set(0, 0)
  }

  /** Every figure's step, swing, flinch or fall for this frame, on top of the way it faces. */
  private poseFigures(dtMs: number): void {
    const gentle = this.fx.intensity < 1 ? 0.5 : 1
    for (const s of this.sprites.values()) {
      if (!s.figure || s.view.destroyed) continue
      let turn = 0
      let size = 1
      let lunging = false
      if (s.stance === 'up')
        for (const a of this.acts) {
          if (a.act.id !== s.token.id) continue
          const p = actPose(a.act, a.age / a.factor)
          lunging ||= a.act.act === 'lunge'
          turn += p.turn * gentle
          size *= 1 + (p.size - 1) * gentle
        }
      // A blow lands over the one it hits, not under their base.
      if (lunging && s.view.zIndex <= 0) s.view.zIndex = 4
      else if (!lunging && s.view.zIndex === 4) s.view.zIndex = this.baseZ(s)
      s.figure.pose(dtMs, s.view.position, s.stance === 'up' && this.effectsOn ? gentle : 0, turn, size)
    }
  }

  /** A creature flashes bright as it is struck. */
  private blink(id: string, color: number): void {
    const s = this.sprites.get(id)
    if (!s || s.view.destroyed) return
    const g = new Graphics().circle(0, 0, sizeSquares(s.token.size as TokenSize) * CELL * 0.46).fill({ color })
    g.blendMode = 'add'
    void this.addEffect(150, g, (e, k) => {
      const now = this.sprites.get(id)?.view
      if (now && !now.destroyed) e.view.position.set(now.x - now.pivot.x, now.y - now.pivot.y)
      e.view.alpha = 0.75 * (1 - k)
    })
  }

  /** A creature hurled or dragged across the floor: it slides, facing as it was, and lands in dust. */
  private async throwTo(s: TokenSprite, to: { x: number; y: number }, ms: number): Promise<void> {
    const from = { x: s.view.x, y: s.view.y }
    const r = sizeSquares(s.token.size as TokenSize) * CELL * 0.4
    const g = new Graphics()
    s.pinned = true
    s.queue = []
    s.target = to
    const slide = ms * 0.6
    await this.addEffect(ms, g, (_e, k) => {
      const u = Math.min(1, (k * ms) / slide)
      const e = 1 - (1 - u) ** 3
      if (!s.view.destroyed) s.view.position.set(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e)
      g.clear()
      if (u < 1) return
      const d = (k * ms - slide) / (ms - slide)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + i * 1.7
        g.circle(to.x + Math.cos(a) * r * (0.9 + d * 0.8), to.y + Math.sin(a) * r * (0.9 + d * 0.8), r * (0.2 + 0.25 * d)).fill({ color: 0x9a8f7c, alpha: 0.35 * (1 - d) })
      }
    })
    s.pinned = false
  }

  /** Lock the player's tokens while the GM's turn plays. */
  setLocked(v: boolean): void {
    this.locked = v
    if (v && this.drag) this.cancel()
  }

  private async sprite(id: string, waitMs = 600): Promise<TokenSprite | null> {
    const start = performance.now()
    for (;;) {
      const s = this.sprites.get(id)
      if (s || performance.now() - start > waitMs || this.destroyed) return s ?? null
      await new Promise((r) => setTimeout(r, 16))
    }
  }

  private addEffect(life: number, view: Container, tick: Effect['tick']): Promise<void> {
    return new Promise((resolve) => {
      this.effectLayer.addChild(view)
      this.effects.push({ view, age: 0, life, tick, done: resolve })
    })
  }

  /** Words that rise off a creature and fade; `follow` keeps them over it as it is thrown. */
  private floatText(at: { x: number; y: number }, text: string, color: number, life: number, size = 26, opts: { edge?: number; follow?: Container } = {}): Promise<void> {
    const t = new Text({
      text,
      style: { fill: color, fontSize: size, fontWeight: '800', fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif', stroke: { color: opts.edge ?? 0x000000, width: opts.edge ? 5 : 4 } }
    })
    t.anchor.set(0.5)
    t.position.set(at.x, at.y - 20)
    return this.addEffect(life, t, (e, k) => {
      const p = opts.follow && !opts.follow.destroyed ? opts.follow : at
      e.view.position.set(p.x, p.y - 20 - k * 40)
      e.view.alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
      e.view.scale.set(k < 0.15 ? 0.6 + (k / 0.15) * 0.6 : 1.2 - Math.min(0.2, (k - 0.15) * 0.5))
    })
  }

  private flash(at: { x: number; y: number }, radius: number, color: number, life: number, follow?: Container): Promise<void> {
    const g = new Graphics().circle(0, 0, radius).stroke({ color, width: 6 })
    g.position.set(at.x, at.y)
    return this.addEffect(life, g, (e, k) => {
      if (follow && !follow.destroyed) e.view.position.set(follow.x, follow.y)
      e.view.alpha = 1 - k
      e.view.scale.set(1 + k * 0.5)
    })
  }

  private delay(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms))
  }

  private async fade(view: Container, from: number, to: number, ms: number): Promise<void> {
    const start = performance.now()
    while (performance.now() - start < ms && !view.destroyed && !this.destroyed) {
      view.alpha = from + ((to - from) * (performance.now() - start)) / ms
      await this.delay(16)
    }
    if (!view.destroyed) view.alpha = to
  }

  /** Show one GM step. Resolves when it has finished on screen. */
  async playCue(cue: StageCue): Promise<void> {
    const f = SPEED_FACTOR[cue.speed] ?? 1
    const ms = cueDuration(cue) * f
    switch (cue.kind) {
      case 'move': {
        // In a group walk, the ones behind wait their turn (single file through a corridor).
        if (cue.wait) await this.delay(cue.wait * f)
        if (cue.runs) return this.moveInAndOut(cue, f)
        const s = await this.sprite(cue.tokenId)
        if (!s || cue.path.length < 2) return
        await this.bringIntoView(s.floor, cue.path.map((ref) => cellMid(parseCell(ref))))
        const n = sizeSquares(s.token.size as TokenSize)
        const pts = cue.path.map((ref) => {
          const o = cellOrigin(parseCell(ref))
          return { x: o.x + (n * CELL) / 2, y: o.y + (n * CELL) / 2 }
        })
        s.view.position.set(pts[0].x, pts[0].y)
        if (cue.thrown && this.effectsOn) return this.throwTo(s, pts[pts.length - 1], ms)
        s.target = pts[pts.length - 1]
        s.walkSpeed = 5 / f
        await new Promise<void>((resolve) => {
          s.arrived?.()
          s.arrived = resolve
          s.queue = pts.slice(1)
        })
        return
      }
      case 'moves':
        // A group walks together: every token sets off at once; done when the last has arrived.
        await Promise.all(cue.moves.map((m) => this.playCue({ ...m, kind: 'move', id: cue.id, speed: cue.speed })))
        return
      case 'hp': {
        const s = await this.sprite(cue.tokenId)
        if (!s) return
        if (!(await this.bringIntoView(s.floor, [s.view]))) return this.delay(ms)
        const dmg = cue.change < 0
        const n = sizeSquares(s.token.size as TokenSize)
        const p = { x: s.view.x, y: s.view.y }
        const life = 900 * f
        const blow = this.struck.get(cue.tokenId)
        const fresh = !!blow && performance.now() - blow.at < 900 * f
        // Damage with no blow drawn for it (a burn, a fall) still jolts: back from the way it faces.
        if (dmg && !fresh) {
          const a = ((s.token.facing ?? 0) * Math.PI) / 180
          this.startActs([{ id: cue.tokenId, act: 'hit', at: 0, dx: -Math.sin(a), dy: Math.cos(a), far: 1 / Math.sqrt(Math.max(1, n)) }], f, 0xffc0b0)
        }
        const crit = dmg && fresh && blow.crit
        void this.flash(p, n * CELL * 0.45, dmg ? 0xe04545 : 0x4caf7a, life * 0.6, s.view)
        const label = `${dmg ? '−' : '+'}${Math.abs(cue.change)}${cue.label ? ` ${cue.label}` : ''}${crit ? '!' : ''}`
        const shown = this.floatText(p, label, crit ? 0xffd05a : dmg ? 0xffe9e0 : 0xd8ffe4, life, (cue.label ? 20 : 28) * (crit ? 1.35 : 1), { edge: dmg ? 0x8a0f0f : 0x0f5a2e, follow: s.view })
        // More damage from the same blow follows: the numbers come up together.
        await (cue.join ? this.delay(ms) : shown)
        return
      }
      case 'condition': {
        const s = await this.sprite(cue.tokenId)
        if (!s) return
        if (!(await this.bringIntoView(s.floor, [s.view]))) return this.delay(ms)
        const n = sizeSquares(s.token.size as TokenSize)
        const p = { x: s.view.x, y: s.view.y }
        const label = [...cue.added.map((c) => `+${c}`), ...cue.removed.map((c) => `−${c}`)].join('  ')
        void this.flash(p, n * CELL * 0.45, 0x8f7fff, ms)
        await this.floatText(p, label, 0xc9c1ff, ms, 18)
        return
      }
      case 'reveal': {
        const s = await this.sprite(cue.tokenId, 1500)
        if (!s) return
        await this.bringIntoView(s.floor, [s.view])
        await this.fade(s.view, 0, 1, ms)
        return
      }
      case 'hide': {
        const s = this.sprites.get(cue.tokenId)
        let view: Container
        if (s) {
          s.fading = true
          view = s.view
          await this.bringIntoView(s.floor, [view])
        } else {
          // The new state already removed it: fade a stand-in.
          view = this.makeToken({
            id: cue.tokenId,
            name: cue.name,
            owner: 'gm',
            cell: cue.cell,
            color: cue.color,
            size: cue.size as TokenView['size'],
            conditions: []
          })
          const c = tokenCenter({ cell: cue.cell, size: cue.size })
          view.position.set(c.x, c.y)
          await this.bringIntoView(cue.floor ?? 0, [c])
          this.layerOf(cue.floor ?? 0).addChild(view)
        }
        await this.fade(view, 1, 0, ms)
        const now = this.sprites.get(cue.tokenId)
        if (now && now.view === view) {
          now.fading = false
          if (!this.full?.tokens.some((t) => t.id === cue.tokenId)) {
            view.destroy({ children: true })
            this.sprites.delete(cue.tokenId)
          } else view.alpha = 1
        } else if (!view.destroyed) view.destroy({ children: true })
        return
      }
      case 'aura':
      case 'path':
      case 'turn':
      case 'fog':
        await this.delay(ms)
        return
      case 'door':
        await this.bringIntoView(cue.floor ?? 0, [cellMid(parseCell(cue.cell))])
        await this.delay(ms)
        return
      case 'show_floor':
        this.setLevel(cue.floor)
        await this.delay(ms)
        return
      case 'floor':
        await Promise.all(cue.moves.map((m) => this.changeFloor(m, cue.how, f)))
        return
      case 'effect':
        if (!this.effectsOn) return
        if (!(await this.bringIntoView(cue.floor ?? 0, [{ x: MARGIN + cue.fx.to.x * CELL, y: MARGIN + cue.fx.to.y * CELL }]))) return this.delay(ms)
        this.fx.shine = (fx, shineMs) => this.flare(fx, cue.floor ?? this.level, shineMs)
        if (cue.acts) this.startActs(cue.acts, f, colorNumber(cue.fx.color2))
        // More of the same spell, or its damage, follows: it starts while this part is still on screen.
        {
          const move = cue.also || cue.wait || cue.fx.drawn ? this.fx.playAll([{ fx: cue.fx, start: cue.wait ?? 0 }, ...(cue.also ?? [])], f) : this.fx.play(cue.fx, f)
          await (cue.join ? Promise.race([move, this.delay(ms)]) : move)
        }
        return
      case 'teleport':
        await this.teleport(cue, f)
        return
      case 'creation': {
        const s = await this.sprite(cue.tokenId, 1500)
        if (s && !(await this.bringIntoView(s.floor, [s.view]))) return this.delay(ms)
        await playCreation(this.cueHost, cue, f)
        return
      }
      case 'say':
        return
    }
  }

  /** A teleport; to another floor it goes in two halves, vanishing on one and appearing on the other. */
  private async teleport(cue: Extract<StageCue, { kind: 'teleport' }>, f: number): Promise<void> {
    const from = cue.floor ?? 0
    const to = cue.toFloor ?? from
    if (from === to) {
      await this.bringIntoView(to, [cellMid(parseCell(cue.showTo ? cue.to : cue.from))])
      return playTeleport(this.cueHost, cue, f)
    }
    const carry = cue.carry ?? []
    // Before the new state puts them on the other floor.
    const going = [cue, ...carry].flatMap((c) => this.sprites.get(c.tokenId) ?? [])
    const looks = new Map(going.map((s) => [s.token.id, s.token]))
    for (const s of going) s.held = true
    if (cue.showFrom) {
      await this.bringIntoView(from, [cellMid(parseCell(cue.from))])
      await playTeleport(this.cueHost, { ...cue, showTo: false }, f * 0.6)
      for (const c of carry) {
        const s = this.sprites.get(c.tokenId)
        if (s) this.cueHost.drop(c.tokenId, s)
      }
    }
    for (const s of going) s.held = false
    if (!cue.showTo) return
    if (this.follow && looks.get(cue.tokenId)?.owner === 'player') this.setLevel(to)
    else await this.bringIntoView(to, [cellMid(parseCell(cue.to))])
    const arriving = (id: string, token?: TokenView): TokenView | undefined => {
      const t = this.full?.tokens.find((x) => x.id === id) ?? token ?? looks.get(id)
      return t && { ...t, floor: to || undefined }
    }
    const come = { ...cue, showFrom: false, token: arriving(cue.tokenId, cue.token), carry: carry.map((c) => ({ ...c, from: c.to, token: arriving(c.tokenId, c.token) })) }
    await playTeleport(this.cueHost, come, f * 0.6)
  }

  /** A creature goes to another floor: it leaves one (up or down the stairs, off the edge) and comes out on the other. */
  private async changeFloor(m: FloorMove, how: FloorHow, f: number): Promise<void> {
    let s = this.sprites.get(m.tokenId) ?? null
    if (!s && m.token) {
      s = this.cueHost.makeSprite(m.token, m.to) as TokenSprite
      s.view.alpha = 0
    }
    if (!s) return
    s.held = s.pinned = s.fading = true
    const size = s.token.size
    const from = tokenCenter({ cell: m.from, size })
    const to = tokenCenter({ cell: m.to, size })
    const v = (): Container => s!.view
    const down = m.toFloor < m.fromFloor
    const grown = v().scale.x
    try {
      if (m.showFrom) {
        s.floor = m.fromFloor
        this.putOnFloor(s)
        v().position.set(from.x, from.y)
        await this.bringIntoView(m.fromFloor, [from])
        // Going down it gets smaller, going up it rises toward the eye.
        const end = how === 'fall' ? 0.45 : down ? 0.7 : 1.3
        await this.tween((how === 'fall' ? 380 : 450) * f, (k) => {
          v().scale.set(grown * (1 + (end - 1) * k * (how === 'fall' ? k : 1)))
          v().alpha = 1 - k * k
          if (how === 'fall') v().rotation = k * 0.8
        })
      }
      v().rotation = 0
      s.floor = m.toFloor
      s.target = to
      s.queue = []
      v().position.set(to.x, to.y)
      if (!m.showTo) return
      const own = s.token.owner === 'player' || this.isCurrent(m.tokenId)
      // Their own token, or whoever's turn it is, takes the map along; anyone else only when out of their view.
      if (own && this.follow) this.setLevel(m.toFloor)
      else await this.bringIntoView(m.toFloor, [to])
      this.putOnFloor(s)
      const start = how === 'fall' ? 1.6 : down ? 1.25 : 0.75
      await this.tween((how === 'fall' ? 260 : 420) * f, (k) => {
        v().scale.set(grown * (start + (1 - start) * k))
        v().alpha = Math.min(1, k * 1.6)
      })
      if (how === 'fall' && this.inView(m.toFloor, to)) {
        if (this.effectsOn) this.startShake(0.35, 260)
        void this.flash(to, sizeSquares(size as TokenSize) * CELL * 0.5, 0xd8c7a0, 420 * f)
      }
    } finally {
      s.held = s.pinned = s.fading = false
      const now = this.full?.tokens.find((t) => t.id === m.tokenId)
      if (this.sprites.get(m.tokenId) === s) {
        if (now && !v().destroyed) {
          v().scale.set(grown)
          v().rotation = 0
          v().alpha = 1
          s.floor = floorOf(now)
          s.target = tokenCenter(now)
          this.putOnFloor(s)
        } else {
          this.sprites.delete(m.tokenId)
          if (!v().destroyed) v().destroy({ children: true })
        }
      }
    }
  }

  private isCurrent(tokenId: string): boolean {
    const c = this.combat
    return !!c?.active && c.entries.some((e) => e.id === c.currentId && e.tokenId === tokenId)
  }

  /** Run a frame callback for a while (k from 0 to 1). */
  private tween(ms: number, tick: (k: number) => void): Promise<void> {
    return this.addEffect(Math.max(16, ms), new Container(), (_e, k) => tick(k))
  }

  /** What the spell cues (teleports, creations) may do to the map. */
  private cueHost: CueHost = {
    sprite: (id, waitMs) => this.sprite(id, waitMs),
    makeSprite: (token, cell) => {
      const t = { ...token, cell }
      const c = tokenCenter(t)
      const s: TokenSprite = { view: this.makeToken(t), key: this.tokenKey(t), token: t, target: c, queue: [], floor: floorOf(t) }
      s.view.position.set(c.x, c.y)
      s.view.alpha = 0
      this.putOnFloor(s)
      this.sprites.set(token.id, s)
      this.dressToken(s)
      return s
    },
    onMap: (id) => this.full?.tokens.find((t) => t.id === id),
    drop: (id, s) => {
      if (this.sprites.get(id) === s) this.sprites.delete(id)
      if (!s.view.destroyed) s.view.destroy({ children: true })
    },
    addEffect: (life, view, tick) => this.addEffect(life, view, (_e, k) => tick(k)),
    shake: (amount, ms) => {
      if (this.effectsOn) this.startShake(amount, ms)
    },
    effectsOn: () => this.effectsOn
  }

  /** A GM token that walks in and out of the player's sight: only the parts they can see. */
  private async moveInAndOut(cue: Extract<StageCue, { kind: 'move' }>, f: number): Promise<void> {
    let s = this.sprites.get(cue.tokenId) ?? null
    if (!s && cue.token) {
      // Not on screen yet: make it, invisible, at the start of the first stretch it is seen on.
      const token = { ...cue.token, cell: cue.runs![0][0] }
      const c = tokenCenter(token)
      s = { view: this.makeToken(token), key: this.tokenKey(token), token, target: c, queue: [], floor: floorOf(token) }
      s.view.position.set(c.x, c.y)
      s.view.alpha = 0
      this.putOnFloor(s)
      this.sprites.set(cue.tokenId, s)
      this.dressToken(s)
    }
    if (!s) return
    s.fading = true
    await this.bringIntoView(s.floor, cue.runs!.flat().map((ref) => cellMid(parseCell(ref))))
    const n = sizeSquares(s.token.size as TokenSize)
    const at = (ref: string): { x: number; y: number } => {
      const o = cellOrigin(parseCell(ref))
      return { x: o.x + (n * CELL) / 2, y: o.y + (n * CELL) / 2 }
    }
    const runs = cue.runs!
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i]
      const first = at(run[0])
      const fadeIn = i > 0 || cue.enter || s.view.alpha < 0.5
      if (fadeIn) {
        s.view.position.set(first.x, first.y)
        s.queue = []
        s.target = first
        await this.fade(s.view, 0, 1, 300 * f)
      }
      if (run.length > 1) {
        const pts = run.map(at)
        s.target = pts[pts.length - 1]
        s.walkSpeed = 5 / f
        const sp = s
        await new Promise<void>((resolve) => {
          sp.arrived?.()
          sp.arrived = resolve
          sp.queue = fadeIn ? pts.slice(1) : pts
        })
      }
      if (i < runs.length - 1 || cue.leave) await this.fade(s.view, 1, 0, 300 * f)
    }
    const still = this.full?.tokens.find((t) => t.id === cue.tokenId)
    const now = this.sprites.get(cue.tokenId)
    if (now === s) {
      s.fading = false
      if (!still) {
        s.view.destroy({ children: true })
        this.sprites.delete(cue.tokenId)
      } else {
        s.view.alpha = 1
        s.target = tokenCenter(still)
      }
    }
  }

  /** A walking token put a foot down: tell the window, for a footstep. */
  private stepAt(s: TokenSprite, at: { x: number; y: number }): void {
    if (!this.cb.onStep || !this.full) return
    const ground = onFloor(this.full, s.floor)
    const n = sizeSquares(s.token.size as TokenSize)
    const col = Math.round((at.x - MARGIN - (n * CELL) / 2) / CELL)
    const row = Math.round((at.y - MARGIN - (n * CELL) / 2) / CELL)
    if (col < 0 || row < 0) return
    // Pan by where it is on screen; a long way still to go is a run.
    const host = this.host
    const sx = this.world.x + at.x * this.world.scale.x
    const pan = host && host.clientWidth ? Math.max(-1, Math.min(1, (sx / host.clientWidth) * 2 - 1)) * 0.6 : 0
    // Still four squares or more to go: a run.
    let left = 0
    let from = at
    for (const q of s.queue) {
      left += Math.hypot(q.x - from.x, q.y - from.y)
      from = q
    }
    const running = left >= CELL * 4
    const surface = surfaceAt({ background: ground.background, shapes: ground.map }, formatCell({ col, row }))
    this.cb.onStep(s.token, surface, Math.round(pan * 100) / 100, running)
  }

  /** A creature sprite turns (smoothly) to face the way it is moving. */
  private turnToward(s: TokenSprite, dx: number, dy: number, dtMs: number): void {
    if (!s.pic || s.pic.destroyed) return
    if (Math.hypot(dx, dy) >= CELL * 0.2) this.turnTo(s, Math.atan2(dy, dx) + Math.PI / 2, dtMs)
    // Standing still: it turns to the way it faces (where it last went, whom it attacked, or the GM's choice).
    else if (s.token.facing !== undefined) this.turnTo(s, s.token.facing * (Math.PI / 180), dtMs)
  }

  private turnTo(s: TokenSprite, want: number, dtMs: number): void {
    if (!s.pic || s.pic.destroyed) return
    const at = s.figure?.facing ?? s.pic.rotation
    let d = want - at
    while (d > Math.PI) d -= Math.PI * 2
    while (d < -Math.PI) d += Math.PI * 2
    const k = 1 - Math.exp(-dtMs / 120)
    if (s.figure) s.figure.facing = at + d * k
    else s.pic.rotation = at + d * k
    this.facing.set(s.token.id, at + d * k)
  }

  private animate(dtMs: number): void {
    this.pulse += dtMs
    // Idle loops. With a crowd on the map only Large and bigger, the current turn and movers breathe.
    let looping = 0
    for (const s of this.sprites.values()) if (s.frames && s.frames.length > 1) looping++
    const few = looping <= IDLE_ALL_LIMIT
    const curId = few ? null : this.combat?.active ? (this.combat.entries.find((e) => e.id === this.combat!.currentId)?.tokenId ?? null) : null
    for (const s of this.sprites.values()) {
      if (s.pic && s.frames && s.frames.length > 1 && !s.pic.destroyed) {
        if (!few && !s.queue.length && s.token.id !== curId && sizeSquares(s.token.size as TokenSize) < 2) {
          const moving = Math.hypot(s.view.x - s.target.x, s.view.y - s.target.y) > 1
          if (!moving) {
            if (s.pic.texture !== s.frames[0]) s.pic.texture = s.frames[0]
            continue
          }
        }
        // On the move its limbs work faster.
        s.loopAt = (s.loopAt ?? 0) + dtMs * (1 + 2.5 * (s.figure?.pace ?? 0))
        const i = Math.floor((s.loopAt / 1000) * (s.fps || 2)) % s.frames.length
        if (s.pic.texture !== s.frames[i]) s.pic.texture = s.frames[i]
      }
    }
    if (this.dim) {
      this.dim.age += dtMs
      const k = this.dim.age / this.dim.ms
      this.dimG.alpha = this.dim.strength * Math.min(1, k / 0.2) * (k < 0.5 ? 1 : Math.max(0, 1 - (k - 0.5) / 0.5))
      if (k >= 1) {
        this.dim = null
        this.dimG.clear()
      }
    }
    // Map shake from effects.
    if (this.shakeT) {
      const now = performance.now()
      if (now >= this.shakeT.until) {
        this.mapLayer.view.position.set(0, 0)
        this.spellLayer.position.set(0, 0)
        for (const v of [this.mapLayer.standing, this.mapLayer.shine, this.mapLayer.roofs.view]) v.position.set(0, 0)
        this.airLayer.position.set(0, 0)
        this.shakeT = null
      } else {
        const k = 1 - (now - this.shakeT.start) / (this.shakeT.until - this.shakeT.start)
        const a = this.shakeT.amount * 12 * k
        const dx = (Math.random() - 0.5) * a
        const dy = (Math.random() - 0.5) * a
        this.mapLayer.view.position.set(dx, dy)
        this.spellLayer.position.set(dx, dy)
        for (const v of [this.mapLayer.standing, this.mapLayer.shine, this.mapLayer.roofs.view]) v.position.set(dx, dy)
        this.airLayer.position.set(dx, dy)
      }
    }
    for (const e of [...this.effects]) {
      e.age += dtMs
      const k = Math.min(1, e.age / Math.max(1, e.life))
      e.tick(e, k)
      if (k >= 1) {
        this.effects.splice(this.effects.indexOf(e), 1)
        e.view.destroy({ children: true })
        e.done()
      }
    }
    // Publish the view transform (used by the end-to-end tests to find squares on screen).
    const wk = `${this.world.x.toFixed(2)},${this.world.y.toFixed(2)},${this.world.scale.x.toFixed(4)}`
    if (wk !== this.worldKey && this.host) {
      this.worldKey = wk
      this.host.dataset.world = wk
    }
    this.hangCamera()
    // Ease each token toward its target (about 300 ms), walking any queued waypoints first.
    const k = 1 - Math.exp(-dtMs / 70)
    for (const [id, s] of this.sprites) {
      if (this.drag?.id === id || s.pinned || (this.drag?.moved && this.drag.riders?.some((r) => r.id === id))) continue
      const p = s.view.position
      const goal = s.queue[0] ?? s.target
      if (s.turns) this.turnToward(s, goal.x - p.x, goal.y - p.y, dtMs)
      if (s.queue.length) {
        // Walk at a steady pace along a path.
        const dx = goal.x - p.x
        const dy = goal.y - p.y
        const d = Math.hypot(dx, dy)
        const step = (dtMs / 1000) * CELL * (s.walkSpeed ?? 6)
        // Footsteps all the way along, one each stride (the first comes almost at once).
        const stride = strideOf(s)
        s.stride = (s.stride ?? stride * 0.75) + Math.min(d, step)
        if (s.stride >= stride) {
          s.stride -= stride
          this.stepAt(s, { x: p.x, y: p.y })
        }
        if (d <= step) {
          p.set(goal.x, goal.y)
          s.queue.shift()
          if (!s.queue.length) {
            s.walkSpeed = undefined
            s.stride = undefined
            const done = s.arrived
            s.arrived = undefined
            done?.()
          }
        } else p.set(p.x + (dx / d) * step, p.y + (dy / d) * step)
        continue
      }
      s.stride = undefined
      const dx = goal.x - p.x
      const dy = goal.y - p.y
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) p.set(goal.x, goal.y)
      else p.set(p.x + dx * k, p.y + dy * k)
    }
    if (!this.fx.held) this.stepActs(dtMs)
    this.poseFigures(dtMs)
    this.drawRings()
    this.drawLooks()
    this.auras.animate(dtMs)
    this.mapLayer.animate(dtMs)
    this.lightTokens(dtMs)
    this.marks.animate()
    this.fx.tick(dtMs)
    // The fog follows tokens that give sight (or carry light) while they move.
    if (this.scene?.fog) {
      let k = ''
      for (const t of this.full!.tokens) {
        if (!t.sight && !t.light) continue
        const s = this.sprites.get(t.id)
        if (s) k += `${t.id}:${Math.round(s.view.x / 4)},${Math.round(s.view.y / 4)};`
      }
      if (k !== this.posKey) {
        this.posKey = k
        this.fogDirty = true
      }
      // About 15 fog updates a second while tokens walk, and always one more once they have stopped.
      const now = performance.now()
      if (this.fogDirty && now - this.fogAt >= FOG_STEP_MS) {
        this.fogDirty = false
        this.fogAt = now
        this.updateFog(this.scene)
        this.mapLayer.updateFog()
      }
    }
  }

  /** The scene the battlemap is drawing, if any. */
  get sceneId(): string | null {
    return this.full?.id ?? null
  }

  /**
   * A picture of a battlemap for the GM (look tool). The live map when it shows that scene: everything as the player sees
   * it, or with the fog left off. Another scene is drawn on its own (map, grid, tokens as plain discs). Drawn into a
   * texture, never on the player's screen; the fog and the camera are put back before anything else can draw.
   */
  snapshot(req: MapSnapshotRequest): MapSnapshotAnswer {
    if (this.destroyed || !this.host) return { ok: false, reason: 'The battlemap is not ready.' }
    const live = !req.scene
    const scene = req.scene ?? this.full
    const floor = req.floor ?? 0
    if (!scene) return { ok: false, reason: 'No battlemap is loaded.' }
    if (live && scene.id.toLowerCase() !== req.sceneId.toLowerCase()) return { ok: false, reason: `The battlemap shows "${scene.id}", not "${req.sceneId}".` }
    if (!hasFloor(scene, floor)) return { ok: false, reason: `The battlemap has no floor ${floor}.` }
    const { cols, rows } = scene.grid
    const box = req.area
      ? new Rectangle(MARGIN + (req.area.c1 - 0.25) * CELL, MARGIN + (req.area.r1 - 0.25) * CELL, (req.area.c2 - req.area.c1 + 1.5) * CELL, (req.area.r2 - req.area.r1 + 1.5) * CELL)
      : new Rectangle(0, 0, cols * CELL + MARGIN * 2, rows * CELL + MARGIN * 2)
    const maxPx = Math.max(400, Math.min(2000, req.maxPx ?? 1400))
    const resolution = Math.min(req.area ? 2 : 1, maxPx / Math.max(box.width, box.height))
    let canvas: HTMLCanvasElement
    if (live) {
      const pos = { x: this.world.x, y: this.world.y, s: this.world.scale.x }
      const fogShown = this.fog.view.visible
      const aimShown = this.aimLayer.visible
      const level = this.level
      const tell = this.cb.onFloor
      const selected = this.selected
      try {
        // Only for the picture: the player's own floor is back before anything is drawn on screen.
        this.cb.onFloor = undefined
        this.selected = null
        this.setLevel(floor)
        this.mapLayer.setFogShown(req.fog)
        this.mapLayer.plain(true, req.fog)
        for (const s of this.sprites.values()) {
          s.view.visible = true
          for (const pic of [s.pic, s.view.getChildByLabel('disc')]) if (pic && !pic.destroyed) pic.tint = 0xffffff
        }
        this.world.position.set(0, 0)
        this.world.scale.set(1)
        this.fog.view.visible = req.fog
        this.aimLayer.visible = false
        canvas = this.app.renderer.extract.canvas({ target: this.world, frame: box, resolution, clearColor: COLORS.bg }) as HTMLCanvasElement
      } finally {
        this.world.position.set(pos.x, pos.y)
        this.world.scale.set(pos.s)
        this.mapLayer.setFogShown(true)
        this.setLevel(level)
        this.mapLayer.plain(false)
        if (this.scene) this.updateFog(this.scene)
        this.mapLayer.updateFog()
        this.mapLayer.relight()
        this.lightTokens(0)
        this.selected = selected
        this.cb.onFloor = tell
        this.fog.view.visible = fogShown
        this.aimLayer.visible = aimShown
      }
    } else {
      const c = new Container()
      try {
        const layer = (level: number): Container => {
          const l = new Container()
          drawFloor(scene, level, l)
          return l
        }
        const discs = (level: number): Container[] => onFloor(scene, level).tokens.map(plainDisc)
        for (const below of floorsUnder(scene, floor).reverse()) c.addChild(layer(below), ...discs(below), shadeOver(scene))
        c.addChild(layer(floor), gridInto(cols, rows), ...discs(floor))
        canvas = this.app.renderer.extract.canvas({ target: c, frame: box, resolution, clearColor: COLORS.bg }) as HTMLCanvasElement
      } finally {
        c.destroy({ children: true })
      }
    }
    // Live renders the picture in a moment (the next frame on screen), so the camera put back above is what the player sees.
    if (this.active) this.app.render()
    return { ok: true, url: canvas.toDataURL('image/jpeg', 0.88), live }
  }

  /** Stills of a signature move for the GM who made it (moveFilm.ts), drawn off screen. */
  film(req: MoveFilmRequest): Promise<string | null> {
    return this.destroyed || !this.host ? Promise.resolve(null) : filmMove(this.app.renderer, req)
  }

  destroy(): void {
    if (this.pointTimer) clearTimeout(this.pointTimer)
    this.aim?.resolve(null)
    this.fx.stopAll()
    this.destroyed = true
    for (const e of this.effects) e.done()
    for (const s of this.sprites.values()) s.arrived?.()
    try {
      this.app.destroy(true, { children: true })
    } catch {
      // init may not have finished
    }
  }
}

/** Grid lines and square labels (A, B... along the top and bottom, 1, 2... down the sides), for pictures. */
function gridInto(cols: number, rows: number): Container {
  const out = new Container()
  const w = cols * CELL
  const h = rows * CELL
  const g = new Graphics()
  for (let c = 0; c <= cols; c++) g.moveTo(MARGIN + c * CELL, MARGIN).lineTo(MARGIN + c * CELL, MARGIN + h)
  for (let r = 0; r <= rows; r++) g.moveTo(MARGIN, MARGIN + r * CELL).lineTo(MARGIN + w, MARGIN + r * CELL)
  g.stroke({ color: COLORS.line, width: 1, alpha: 0.35 })
  out.addChild(g)
  const style = { fill: COLORS.label, fontSize: 18, fontFamily: 'Palatino Linotype, Book Antiqua, Georgia, serif' }
  for (let c = 0; c < cols; c++) {
    for (const y of [MARGIN / 2, MARGIN + h + MARGIN / 2]) {
      const t = new Text({ text: indexToColumn(c), style })
      t.anchor.set(0.5)
      t.position.set(MARGIN + c * CELL + CELL / 2, y)
      out.addChild(t)
    }
  }
  for (let r = 0; r < rows; r++) {
    for (const x of [MARGIN / 2, MARGIN + w + MARGIN / 2]) {
      const t = new Text({ text: String(r + 1), style })
      t.anchor.set(0.5)
      t.position.set(x, MARGIN + r * CELL + CELL / 2)
      out.addChild(t)
    }
  }
  return out
}

/** A token as a plain disc with its name, for pictures of scenes that are not on the table. */
function plainDisc(t: TokenView): Container {
  const c = tokenCenter(t)
  const r = (sizeSquares(t.size as TokenSize) * CELL) / 2 - 4
  const out = new Container()
  const side = t.owner === 'player' ? 0xd9b45a : 0x8a8f98
  out.addChild(new Graphics().circle(c.x, c.y, r).fill({ color: 0x2a2018, alpha: 0.9 }).stroke({ color: side, width: 4 }))
  const label = new Text({ text: t.name.slice(0, 14), style: { fill: 0xf3e6c8, fontSize: 14, fontFamily: 'Georgia, serif', stroke: { color: 0x000000, width: 3 } } })
  label.anchor.set(0.5)
  label.position.set(c.x, c.y)
  out.addChild(label)
  return out
}
