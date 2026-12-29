/**
 * The same place in another season, another world, another country or a worse state: a finished map is given other
 * ground, other trees and what a fire or the years have left. Walls, doors and rooms stay where they were laid.
 */
import { formatCell, parseCell } from '../grid'
import { objectDef, type ObjectName } from '../mapObjects'
import { fillName } from '../mapStuff'
import { solidRock } from '../raise'
import type { MapLook, SceneInput, Shape } from '../scene'
import { blob, pointInPoly, type P } from './outline'
import type { Rng } from './rng'

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
export type Season = (typeof SEASONS)[number]
/** Themes that are another world. */
export const PLANES = ['feywild', 'shadowfell', 'hell'] as const
export type Plane = (typeof PLANES)[number]
export const CONDITIONS = ['burning', 'ruined', 'abandoned', 'after-battle'] as const
export type Condition = (typeof CONDITIONS)[number]
export const LANDS = ['desert', 'northern', 'eastern'] as const
export type Region = (typeof LANDS)[number]

export interface Mood {
  season?: Season
  plane?: Plane
  condition?: Condition
  region?: Region
}

type Obj = Extract<Shape, { type: 'object' }>
type Area = Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>
const isArea = (s: Shape): s is Area => s.type === 'rect' || s.type === 'circle' || s.type === 'polygon'
const LEAFY = new Set<ObjectName>(['tree', 'birch', 'willow', 'autumn-tree', 'blossom-tree', 'palm'])
const TREES = new Set<ObjectName>([...LEAFY, 'pine', 'dead-tree'])
const GREEN = new Set<ObjectName>(['bush', 'ferns', 'flowers', 'reeds', 'bamboo'])
/** Wooden furniture and goods: what fire and thieves leave as splinters. */
const WOODEN = new Set<ObjectName>(['table', 'round-table', 'chair', 'bench', 'shelf', 'crate', 'barrel', 'cart', 'wardrobe', 'cupboard', 'pew', 'desk', 'bookcase', 'stall', 'wagon', 'keg-rack'])

/** Fires that go out when nobody feeds them (`broken`: cold ash). */
const FIRES = new Set<ObjectName>(['hearth', 'brazier', 'campfire', 'stove', 'candelabra', 'forge', 'kiln', 'lamp-post', 'cauldron'])
const cold = (scene: SceneInput): void => {
  scene.map = (scene.map as Shape[]).filter((s) => s.type !== 'light')
  swap(scene, (s) => (FIRES.has(s.what) ? { broken: true } : undefined))
}

/** Another ground for some fills, on every area and the background. */
const repaint = (scene: SceneInput, to: Record<string, string>): void => {
  const change = (f: string): string => to[fillName(f)] ?? f
  if (scene.background) scene.background = change(scene.background)
  for (const s of scene.map as Shape[]) if (isArea(s) && s.fill && s.kind !== 'void') s.fill = change(s.fill)
}
const swap = (scene: SceneInput, each: (s: Obj) => Partial<Obj> | null | undefined): void => {
  scene.map = (scene.map as Shape[]).flatMap((s): Shape[] => {
    if (s.type !== 'object') return [s]
    const d = each(s)
    return d === null ? [] : d ? [{ ...s, ...d } as Shape] : [s]
  })
}

/** Squares where something small may still be put: on the ground, off water, walls, doorways and other things. */
export class Room {
  private readonly taken = new Set<number>()
  readonly inside = new Set<number>()
  /** Water, where only what swims or flies goes. */
  readonly water = new Set<number>()
  readonly beside = new Set<number>()
  /** Rooms cut from the rock: nothing stands where no floor was laid. */
  readonly dug: boolean
  /** What lies on each square, where something was laid. */
  readonly ground = new Map<number, string>()
  constructor(
    readonly scene: SceneInput,
    readonly rng: Rng,
    keep: string[]
  ) {
    const { cols, rows } = scene.grid
    this.dug = !!solidRock({ grid: { feet: 5, ...scene.grid }, background: scene.background, map: (scene.map as Shape[]).filter((s) => s.type !== 'object' && s.type !== 'light') })
    const mark = (x: number, y: number): void => void (x >= 0 && y >= 0 && x < cols && y < rows && this.taken.add(y * cols + x))
    for (const c of keep) {
      const p = parseCell(c)
      mark(p.col, p.row)
    }
    for (const s of scene.map as Shape[]) {
      if (s.type === 'object') {
        const p = parseCell(s.cell)
        const turned = Math.abs(((s.rotate ?? 0) % 180) - 90) < 45
        const [w, h] = [s.w ?? 2, s.h ?? 2]
        for (let y = 0; y < Math.ceil(turned ? w : h); y++) for (let x = 0; x < Math.ceil(turned ? h : w); x++) mark(p.col + x, p.row + y)
      } else if (s.type === 'door') {
        const p = parseCell(s.cell)
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) mark(p.col + x, p.row + y)
      } else if (s.type === 'line') {
        // Beside a wall or a fence is too close for something that would stand in it.
        const pts = s.points.map((p): P => (Array.isArray(p) ? [p[0], p[1]] : [parseCell(p).col + 0.5, parseCell(p).row + 0.5]))
        for (let k = 1; k < pts.length; k++) {
          const [a, b] = [pts[k - 1], pts[k]]
          const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)
          for (let q = 0; q <= steps; q++) for (const d of [-0.3, 0.3]) this.beside.add(Math.floor(a[1] + ((b[1] - a[1]) * q) / steps + d) * cols + Math.floor(a[0] + ((b[0] - a[0]) * q) / steps + d))
        }
      } else if (isArea(s)) {
        const laid = s.kind === undefined || s.kind === 'floor'
        if (laid) this.each(s, (x, y) => void this.ground.set(y * cols + x, fillName(s.fill)))
        const bad = s.kind === 'water' || s.kind === 'void' || s.kind === 'wall' || s.kind === 'hazard'
        const roofed = laid && (this.dug || ['planks', 'wood', 'flagstone', 'stone'].includes(fillName(s.fill))) && s.elevation === undefined
        if (bad || roofed) this.each(s, (x, y) => (s.kind === 'water' ? this.water.add(y * cols + x) : bad ? mark(x, y) : this.inside.add(y * cols + x)))
      }
    }
  }
  private each(s: Area, f: (x: number, y: number) => void): void {
    if (s.type === 'rect') {
      const [a, b] = [parseCell(s.from), parseCell(s.to)]
      for (let y = Math.min(a.row, b.row); y <= Math.max(a.row, b.row); y++) for (let x = Math.min(a.col, b.col); x <= Math.max(a.col, b.col); x++) f(x, y)
    } else if (s.type === 'polygon') {
      const pts = s.points.map((p): P => (Array.isArray(p) ? [p[0], p[1]] : [parseCell(p).col, parseCell(p).row]))
      for (let y = 0; y < this.scene.grid.rows; y++) for (let x = 0; x < this.scene.grid.cols; x++) if (pointInPoly(x + 0.5, y + 0.5, pts)) f(x, y)
    }
  }
  /** Put `n` of something on free squares (`where`: only there). */
  put(what: ObjectName, n: number, where?: (i: number) => boolean, more: Partial<Obj> | (() => Partial<Obj>) = {}, wet = false): string[] {
    const { cols, rows } = this.scene.grid
    const d = objectDef(what)
    const side = Math.ceil(Math.max(d.w, d.h) - 0.01)
    const at: string[] = []
    for (let t = 0; t < n * 25 && at.length < n; t++) {
      const [x, y] = [this.rng.int(0, cols - 1), this.rng.int(0, rows - 1)]
      const i = y * cols + x
      // Every square it covers, whichever way it is turned.
      const spots: number[] = []
      for (let v = 0; v < side; v++) for (let u = 0; u < side; u++) spots.push((y + v) * cols + x + u)
      if (x + side > cols || y + side > rows || spots.some((j) => this.taken.has(j) || (this.dug && !this.ground.has(j)) || (!wet && this.water.has(j)) || (where && !where(j)))) continue
      for (const j of spots) this.taken.add(j)
      const cell = formatCell({ col: x, row: y })
      at.push(cell)
      ;(this.scene.map as Shape[]).push({ type: 'object', cell, what, ...(typeof more === 'function' ? more() : more) } as Shape)
    }
    return at
  }
  /** Patches of other ground, under everything that stands. */
  patches(n: number, more: Partial<Area>, size: [number, number], where?: (i: number) => boolean): P[] {
    const { cols, rows } = this.scene.grid
    const at: P[] = []
    const made: Shape[] = []
    for (let t = 0; t < n * 25 && at.length < n; t++) {
      const [x, y] = [this.rng.range(1, cols - 1), this.rng.range(1, rows - 1)]
      const i = Math.floor(y) * cols + Math.floor(x)
      const r = this.rng.range(...size)
      const pts = blob(x, y, r, r * this.rng.range(0.7, 1), this.rng, cols, rows, 12)
      const ok = (j: number): boolean => !this.taken.has(j) && !(this.dug && !this.ground.has(j)) && !this.water.has(j) && (!where || where(j))
      if (!ok(i) || pts.some((p) => !ok(Math.min(rows - 1, Math.floor(p[1])) * cols + Math.min(cols - 1, Math.floor(p[0]))))) continue
      at.push([x, y])
      made.push({ type: 'polygon', points: pts.map(([a, b]): P => [Math.round(a * 100) / 100, Math.round(b * 100) / 100]), ...more } as Shape)
    }
    const map = this.scene.map as Shape[]
    let last = -1
    map.forEach((s, i) => { if (isArea(s)) last = i })
    map.splice(last + 1, 0, ...made)
    return at
  }
}
const light = (scene: SceneInput, cells: string[], color: string, bright = 10, dim = 15): void => void (scene.map as Shape[]).push(...cells.map((cell): Shape => ({ type: 'light', cell, bright, dim, color })))
const look = (scene: SceneInput, more: MapLook): void => void (scene.look = { ...scene.look, ...more })

/** `open`: the ground is under the sky. `dressed`: things may be added. Returns what the GM should know of it. */
export function setMood(scene: SceneInput, mood: Mood, o: { open: boolean; dressed: boolean; lit: boolean; keep: string[] }, rng: Rng): string[] {
  const said: string[] = []
  const n = scene.grid.cols * scene.grid.rows
  const { season, plane, condition, region } = mood
  if (region) said.push(settle(scene, region, o.open))
  if (season && o.open && !plane) said.push(turn(scene, season, rng))
  const room = new Room(scene, rng, o.keep)
  const outdoors = (i: number): boolean => o.open && !room.inside.has(i)
  if (season === 'spring' && o.open && o.dressed && !plane) room.put('flowers', Math.round(n / 60), outdoors)
  if (season === 'autumn' && o.open && !plane) room.patches(Math.round(n / 90), { kind: 'floor', fill: 'leaves', note: 'Fallen leaves' }, [1, 2.2], outdoors)

  if (plane === 'feywild') {
    repaint(scene, { grass: 'meadow#2f6f5c', meadow: 'meadow#3a7a66', leaves: 'moss#4a7a6a', dirt: 'dirt#5a4a62', earth: 'earth#54465c', road: 'road#6a5a72', moss: 'moss#3a7a5c', rock: 'rock#3c3a58', water: 'water#4a9ab0' })
    swap(scene, (s) => (LEAFY.has(s.what) ? { what: rng.pick(['tree', 'tree', 'blossom-tree', 'willow'] as const), color: rng.pick(['#b06ac0', '#4fb0a8', '#d87ab0', '#7a7ad8']) } : s.what === 'pine' ? { color: '#2f8a8a' } : s.what === 'bush' ? { color: rng.pick(['#8a5ab0', '#3f9a8a', '#c05a8a']) } : undefined))
    if (o.dressed) {
      const caps = room.put('giant-mushroom', Math.round(n / 170), outdoors, { color: '#c06ad0' })
      room.put('flowers', Math.round(n / 60), outdoors)
      room.put('mushrooms', Math.round(n / 110), outdoors)
      room.put('butterflies', Math.round(n / 250), outdoors)
      room.put('fireflies', Math.round(n / 200), outdoors)
      if (o.lit) light(scene, caps.slice(0, 6), '#e08af0', 5, 15)
    }
    said.push('The Feywild: colours too strong, lights that drift, mushrooms as big as doors.')
  } else if (plane === 'shadowfell') {
    repaint(scene, { grass: 'grass#565a58', meadow: 'grass#5c605e', 'dry-grass': 'grass#5c5a54', leaves: 'leaves#4c4a4c', dirt: 'dirt#4a4648', earth: 'earth#403c40', road: 'road#4e4a4e', moss: 'moss#4a504c', sand: 'ash', mud: 'mud#38343a', marsh: 'marsh#3c423e', snow: 'snow#9aa0a8', rock: 'rock#2c2a32', water: 'water#26303a', planks: 'planks#5c544e', cobble: 'cobble#5a5a60' })
    swap(scene, (s) => (TREES.has(s.what) ? { what: 'dead-tree', color: undefined } : s.what === 'bush' || s.what === 'ferns' ? { color: '#5a5a5c' } : s.what === 'flowers' ? null : undefined))
    if (o.dressed) {
      room.put('crows', Math.max(1, Math.round(n / 260)), outdoors)
      room.put('bones', Math.max(1, Math.round(n / 260)))
      room.put('broken-pillar', Math.round(n / 500), outdoors)
    }
    if (o.open) look(scene, { weather: 'fog' })
    if (o.open && scene.fog?.light === 'bright') scene.fog = { ...scene.fog, light: 'dim' }
    said.push('The Shadowfell: colour and warmth gone, no light brighter than dusk.')
  } else if (plane === 'hell') {
    repaint(scene, { grass: 'red-earth', meadow: 'red-earth', 'dry-grass': 'red-earth', leaves: 'ash', dirt: 'dirt#5a2c22', earth: 'earth#4a241c', road: 'road#5c3a30', moss: 'red-earth', sand: 'red-earth', mud: 'ash', marsh: 'ash', snow: 'ash', ice: 'ash', rock: 'rock#4a2824', cobble: 'cobble#5a4440', flagstone: 'flagstone#5c4a48', planks: 'planks#5a3a2e' })
    // Water runs as fire here.
    for (const s of scene.map as Shape[]) if (isArea(s) && (s.kind === 'water' || fillName(s.fill) === 'water')) Object.assign(s, { kind: 'hazard', fill: 'lava', terrain: undefined, depth: undefined, says: undefined, note: 'Lava (fire damage)' })
    swap(scene, (s) => (TREES.has(s.what) ? { what: 'dead-tree', color: undefined } : s.what === 'bush' || s.what === 'reeds' ? { what: 'rocks', color: undefined } : GREEN.has(s.what) || ['lily-pads', 'seaweed', 'hens', 'butterflies'].includes(s.what) ? null : s.what === 'fountain' ? { color: '#ff5a1a' } : undefined))
    if (o.dressed) {
      room.patches(Math.round(n / 170), { kind: 'hazard', terrain: 'embers', note: 'Hot embers (fire damage)' } as Partial<Area>, [0.9, 1.8])
      const vents = room.put('vent', Math.round(n / 140))
      room.put('bones', Math.round(n / 160))
      room.put('ribcage', Math.round(n / 600), outdoors)
      room.put('rock-spire', Math.round(n / 260), outdoors)
      if (o.lit) light(scene, vents.slice(0, 8), '#ff5a22', 5, 15)
    }
    if (o.open) look(scene, { weather: 'heat' })
    said.push('The Hells: red earth, ash, and fire where water should run.')
  }

  if (condition) said.push(worsen(scene, condition, o, room, outdoors, rng))
  return said
}

function turn(scene: SceneInput, season: Season, rng: Rng): string {
  if (season === 'spring') {
    repaint(scene, { grass: 'meadow' })
    swap(scene, (s) => (LEAFY.has(s.what) && s.what !== 'palm' && rng.chance(0.45) ? { what: 'blossom-tree' } : undefined))
    return 'Spring: blossom on the trees, flowers everywhere.'
  }
  if (season === 'autumn') {
    repaint(scene, { grass: 'grass#6f6c3a', meadow: 'meadow#7a7038', moss: 'moss#66643a' })
    swap(scene, (s) => (LEAFY.has(s.what) && s.what !== 'palm' ? { what: 'autumn-tree', color: rng.pick(['#b0662a', '#c48a2c', '#9a4426', '#8a7a2e']) } : s.what === 'bush' ? { color: rng.pick(['#8a6a2c', '#7a4a26', '#6f6c3a']) } : s.what === 'flowers' ? { what: 'mushrooms' } : undefined))
    return 'Autumn: red and gold trees, fallen leaves.'
  }
  if (season === 'winter') {
    swap(scene, (s) => (LEAFY.has(s.what) && s.what !== 'palm' ? { what: 'dead-tree', color: undefined } : s.what === 'bush' ? { color: '#8a9094' } : s.what === 'flowers' || s.what === 'butterflies' || s.what === 'lily-pads' ? null : undefined))
    return 'Winter: bare trees, snow on the ground.'
  }
  return 'High summer.'
}

function settle(scene: SceneInput, region: Region, open: boolean): string {
  const walls = (each: (style: string | undefined, fill: string | undefined) => { style?: string; fill?: string } | null): void => {
    const maps = [scene.map as Shape[], ...(scene.floors ?? []).map((f) => f.map as Shape[])]
    for (const m of maps) for (const s of m) if (s.type === 'line' && (s.kind ?? 'wall') === 'wall') Object.assign(s, each(s.style, s.fill) ?? {})
  }
  const floors = (to: Record<string, string>): void => {
    for (const f of scene.floors ?? []) for (const s of f.map as Shape[]) if (isArea(s) && s.fill && to[fillName(s.fill)]) s.fill = to[fillName(s.fill)]
    for (const s of scene.map as Shape[]) if (isArea(s) && s.fill && (s.kind ?? 'floor') === 'floor' && to[fillName(s.fill)]) s.fill = to[fillName(s.fill)]
  }
  if (region === 'desert') {
    walls((style, fill) => (style === 'timber' || style === 'logs' ? { style: 'wall', fill: 'adobe' } : (style === 'wall' || style === 'battlement') && !fill ? { fill: 'sandstone' } : style === 'hedge' ? { style: 'drystone' } : null))
    floors({ planks: 'tiles#a87a52', wood: 'tiles#a87a52', flagstone: 'sandstone' })
    if (open) repaint(scene, { grass: 'sand', meadow: 'sand', moss: 'sand', leaves: 'sand', dirt: 'dirt#a07848', road: 'road#b08c5c', cobble: 'cobble#a08a68', earth: 'earth#9a7048' })
    swap(scene, (s) => (TREES.has(s.what) ? { what: 'palm' } : s.what === 'bush' || s.what === 'ferns' ? { what: 'cactus' } : s.what === 'haystack' ? { what: 'sacks' } : undefined))
    look(scene, { roof: 'flat' })
    return 'A desert town: clay and sandstone walls, flat roofs, palms.'
  }
  if (region === 'northern') {
    walls((style) => (style === 'timber' ? { style: 'logs' } : null))
    swap(scene, (s) => (LEAFY.has(s.what) ? { what: 'pine' } : undefined))
    look(scene, { roof: 'thatch' })
    return 'The north: log walls, thatched roofs, pines.'
  }
  walls((style, fill) => (style === 'timber' ? { style: 'wall', fill: 'plaster' } : style === 'hedge' ? { style: 'fence' } : style === 'wall' && !fill ? { fill: 'limestone' } : null))
  floors({ planks: 'pale-wood', wood: 'pale-wood' })
  swap(scene, (s) => (LEAFY.has(s.what) ? { what: 'blossom-tree' } : s.what === 'bush' ? { what: 'bamboo' } : s.what === 'statue' ? { what: 'shrine' } : undefined))
  look(scene, { roof: 'tile' })
  return 'The east: white plaster walls, pale floors, tiled roofs, blossom and bamboo.'
}

function worsen(scene: SceneInput, condition: Condition, o: { dressed: boolean; lit: boolean; open: boolean }, room: Room, outdoors: (i: number) => boolean, rng: Rng): string {
  const n = scene.grid.cols * scene.grid.rows
  const indoors = room.inside.size
  const inHouse = (i: number): boolean => room.inside.has(i)
  const doors = (p: number): void => {
    for (const s of scene.map as Shape[]) if (s.type === 'door' && !s.secret && s.style !== 'curtain' && rng.chance(p)) Object.assign(s, { broken: true, open: true, locked: undefined })
    for (const s of scene.map as Shape[]) if (s.type === 'window' && s.style !== 'slit' && rng.chance(p + 0.2)) Object.assign(s, { broken: true })
  }
  const wreck = (p: number): void => swap(scene, (s) => (WOODEN.has(s.what) && !s.to && rng.chance(p) ? null : undefined))
  if (condition === 'burning') {
    wreck(0.3)
    doors(0.2)
    const where = indoors ? inHouse : undefined
    const share = indoors || n
    const patches = room.patches(Math.max(2, Math.round(share / 26)), { kind: 'hazard', terrain: 'burning', note: 'Burning: fire damage to whoever enters or starts a turn there' } as Partial<Area>, [0.7, 1.5], where)
    const fires = room.put('fire', Math.max(2, Math.round(share / 34)), where)
    room.put('scorch', Math.max(1, Math.round(share / 40)), where)
    light(scene, [...fires, ...patches.map(([x, y]) => formatCell({ col: Math.floor(x), row: Math.floor(y) }))].slice(0, 16), '#ff7a2a', 15, 15)
    if (indoors) look(scene, { roofs: 'off' })
    return 'It is on fire: the burning squares spread as you decide, smoke makes it hard to see and breathe.'
  }
  if (condition === 'ruined') {
    wreck(0.55)
    doors(0.6)
    if (o.dressed) {
      room.patches(Math.round(indoors / 40), { kind: 'difficult', terrain: 'wreckage', note: 'Fallen beams' } as Partial<Area>, [0.8, 1.6], inHouse)
      room.patches(Math.round((indoors || n) / 45), { kind: 'difficult', terrain: 'rubble', note: 'Fallen stone' } as Partial<Area>, [0.7, 1.4], indoors ? inHouse : undefined)
      room.put('rubble', Math.round((indoors || n) / (room.dug ? 22 : 30)))
      room.put('bush', Math.round(indoors / 50), inHouse)
      room.put('ferns', Math.round(indoors / 60), inHouse)
    }
    look(scene, { roofs: 'off' })
    cold(scene)
    return room.dug ? 'In ruins: doors broken in, stone fallen from the roof, nobody lives here.' : 'In ruins: roofs gone, walls broken down in places, nobody lives here.'
  }
  if (condition === 'abandoned') {
    wreck(0.25)
    doors(0.2)
    if (o.dressed) {
      room.put('cobwebs', Math.round((indoors || n) / 26), indoors ? inHouse : undefined)
      room.put('rats', Math.max(1, Math.round((indoors || n) / 160)), indoors ? inHouse : undefined)
      room.put('bones', Math.round((indoors || n) / 150))
      room.put('bush', Math.round(n / 130), outdoors)
      room.put('ferns', Math.round(n / 130), outdoors)
      room.patches(Math.round(indoors / 110), { kind: 'difficult', terrain: 'wreckage', note: 'A fallen ceiling' } as Partial<Area>, [0.7, 1.2], inHouse)
    }
    cold(scene)
    swap(scene, (s) => (['hens', 'horse', 'cow', 'sheep'].includes(s.what) ? null : undefined))
    return 'Abandoned years ago: no light, webs, rats, weeds at the doors.'
  }
  doors(0.35)
  wreck(0.15)
  if (o.dressed) {
    room.put('corpse', Math.max(3, Math.round(n / 90)))
    room.put('blood', Math.max(3, Math.round(n / 80)))
    room.put('scorch', Math.round(n / 200))
    room.put('crows', Math.max(1, Math.round(n / 330)), outdoors)
    room.put('barricade', Math.round(n / 400), outdoors)
  }
  return 'After a fight: the dead lie where they fell, doors are broken in.'
}
