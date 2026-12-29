/**
 * The map generator: one call makes a battlemap (or a stack of linked levels) as an ordinary map
 * recipe, with walls and doors for fog and sight, furniture, lights, and a room key for the GM.
 */
import { BUILDING_STONES } from '../mapStuff'
import { pickStone, restone } from './stone'
import { settleMap } from '../mapSettle'
import { formatCell, parseCell } from '../grid'
import { doorEdgePoints, type FogSettings, type MapPoint, type SceneInput, type Shape } from '../scene'
import { objectDef } from '../mapObjects'
import { CellGrid, CORRIDOR, DIRS, emitIndoor, inRoom, SOLID, type Opening, type Room, type Side } from './cells'
import { layRooms } from './dungeon'
import { caveWater, emitCave, layCave } from './cave'
import { layBuilding, type Box } from './building'
import { dressOpenings } from './openings'
import { asShown, Frame, placeFixture, BUILDING_KINDS, furnishPlan, layPlan, LARGEST, STONE, type BuildingKind, type Feature, type Laid } from './plans'
import { furnish, lightRoom, placeItem, PURPOSES, type Purpose } from './dressing'
import { upstairs, type Storey } from './storeys'
import { layOutdoor, OUTDOOR_STYLES, type OutdoorStyle } from './outdoor'
import { enliven } from './wildlife'
import { PLANES, setMood, type Condition, type Plane, type Region, type Season } from './moods'
import { Rng, seedOf } from './rng'

export const MAP_STYLES = ['dungeon', 'cave', 'building', 'crypt', 'ruins', 'mine', ...OUTDOOR_STYLES] as const
export type MapStyle = (typeof MAP_STYLES)[number]
export { BUILDING_KINDS, type BuildingKind, type Feature }
export const THEMES = ['default', 'ice', 'lava', 'overgrown', 'sandstone', ...PLANES] as const
export const SIZES = { small: [20, 15], medium: [30, 22], large: [44, 32] } as const

export interface GenerateOptions {
  style: MapStyle
  id: string
  name: string
  size?: keyof typeof SIZES
  cols?: number
  rows?: number
  rooms?: number
  seed?: string | number
  theme?: (typeof THEMES)[number]
  /** What it is built of or cut from (mapStuff.ts); left out: dungeons, crypts and caves pick one. */
  stone?: string
  building?: BuildingKind
  /** What a scene card of the same place shows, where it shows it: the map puts the same things there. */
  features?: Feature[]
  locked?: 'none' | 'some' | 'many'
  open_doors?: boolean
  secret_doors?: 'none' | 'few' | 'some'
  lights?: 'none' | 'few' | 'many'
  dressing?: 'none' | 'light' | 'full'
  entrance?: Side
  time?: 'day' | 'dusk' | 'night'
  season?: Season
  /** What has become of it. */
  condition?: Condition
  /** How they build and what grows there. */
  region?: Region
  /** Snow on the ground outdoors. */
  snow?: boolean
  /** Floors of one building or ship, all on this map: a building's ground floor and those above it, a ship's deck and hold. */
  floors?: number
  levels?: number
  level_styles?: MapStyle[]
}

export interface KeyRoom {
  n: number
  name: string
  from: string
  to: string
  ways: string[]
  contents: string[]
  vault?: boolean
}

export interface GeneratedLevel {
  scene: SceneInput
  style: MapStyle
  rooms: KeyRoom[]
  entrance: string
  party: string[]
  stairs: { what: string; cell: string; to: { scene: string; cell: string } }[]
  secretDoors: string[]
  lockedDoors: string[]
  /** The other floors on the same map. */
  floors?: { level: number; name: string; rooms: KeyRoom[]; stairs: { what: string; cell: string }[] }[]
}

export interface Generated {
  seed: number
  levels: GeneratedLevel[]
  key: string
}

const OUTDOOR = new Set<MapStyle>(OUTDOOR_STYLES)
const AFLOAT = new Set<MapStyle | undefined>(['ship', 'airship'])
const SIDES: Side[] = ['n', 'e', 's', 'w']
const SIDE_WORD: Record<Side, string> = { n: 'north', e: 'east', s: 'south', w: 'west' }

interface Anchor {
  x: number
  y: number
  w: number
  h: number
}

/** The default style for levels below the first. */
function lowerStyle(s: MapStyle): MapStyle {
  if (s === 'building' || s === 'village' || s === 'ruins' || s === 'courtyard') return 'dungeon'
  // Below a ship's deck is her hold; below a street or a market, the sewers.
  if (AFLOAT.has(s)) return 'building'
  if (s === 'street' || s === 'market' || s === 'docks') return 'sewer'
  if (s === 'crypt' || s === 'graveyard') return 'crypt'
  if (s === 'dungeon') return 'dungeon'
  if (s === 'mine') return 'mine'
  if (s === 'gate' || s === 'arena') return 'dungeon'
  return 'cave'
}

/** A theme in the words each style has for it: ice outdoors is snow, a sandstone building is built of it, fire goes with black rock. */
function themed(o: GenerateOptions): GenerateOptions {
  if (o.season === 'winter' && OUTDOOR.has(o.style) && o.snow === undefined) return themed({ ...o, snow: true })
  if (o.theme === 'ice' && OUTDOOR.has(o.style)) return { snow: true, ...o }
  if (o.theme === 'sandstone' && o.style === 'building') return { stone: 'sandstone', ...o }
  if (o.building === 'tower' && o.style === 'building' && !o.floors) return themed({ ...o, floors: 3 })
  if (o.theme === 'lava' && ROCKY.has(o.style)) return { stone: 'basalt', ...o }
  return o
}
/** Places cut from the rock: they pick a stone for themselves. */
const CUT_FROM = new Set<MapStyle>(['dungeon', 'crypt', 'cave', 'mine'])
const ROCKY = new Set<MapStyle>(['dungeon', 'crypt', 'cave', 'mine'])
/** Does this theme change anything on this kind of map? */
export const themeWorks = (style: MapStyle, theme: string): boolean =>
  theme === 'default' || (PLANES as readonly string[]).includes(theme) || ROCKY.has(style) || (style === 'ruins' ? theme !== 'lava' : theme === 'ice' ? OUTDOOR.has(style) : style === 'building' && theme === 'sandstone')

export function generateMap(asked: GenerateOptions): Generated {
  const opts = themed(asked)
  const seed = seedOf(opts.seed)
  const root = new Rng(seed)
  const [dc, dr] = SIZES[opts.size ?? 'medium']
  const cols = Math.max(12, Math.min(80, Math.round(opts.cols ?? dc)))
  const rows = Math.max(10, Math.min(60, Math.round(opts.rows ?? dr)))
  // A ship with her hold on the same map has no level below it.
  const levels = AFLOAT.has(opts.style) && (opts.floors ?? 1) > 1 ? 1 : Math.max(1, Math.min(4, Math.round(opts.levels ?? 1)))
  const styles: MapStyle[] = []
  for (let i = 0; i < levels; i++) styles.push(opts.level_styles?.[i] ?? (i === 0 ? opts.style : lowerStyle(styles[i - 1])))
  const ids = levels === 1 ? [opts.id] : Array.from({ length: levels }, (_, i) => `${opts.id}-${i + 1}`)
  const names = levels === 1 ? [opts.name] : Array.from({ length: levels }, (_, i) => `${opts.name}, level ${i + 1}`)

  // A ship with floors has her hold on the same map, seen down through the cargo hatch.
  const holds = AFLOAT.has(styles[0]) && (opts.floors ?? 1) > 1
  const out: GeneratedLevel[] = []
  let anchor: Anchor | null = null
  let buildingBox: Box | null = null
  for (let i = 0; i < levels; i++) {
    const rng = root.fork(i + 1)
    const lvl = makeLevel({
      ...opts,
      style: styles[i],
      id: ids[i],
      name: names[i],
      cols,
      rows,
      anchor,
      buildingBox,
      wantDown: i < levels - 1 || (i === 0 && holds),
      isFirst: i === 0,
      above: styles[i - 1],
      rng
    })
    buildingBox = lvl.buildingBox ?? buildingBox
    if (i === 0 && holds && lvl.down) addHold(lvl, makeLevel({ ...opts, style: 'building', id: ids[0], name: names[0], cols, rows, anchor: lvl.down, buildingBox: lvl.buildingBox ?? null, wantDown: false, isFirst: false, above: 'ship', rng: root.fork(90) }))
    // Link the stairs: this level's up stairs to the last level's down stairs.
    if (i > 0 && lvl.up && out[i - 1].stairs.length) {
      const down = out[i - 1].stairs[out[i - 1].stairs.length - 1]
      down.to = { scene: ids[i], cell: lvl.up.cell }
      lvl.up.to = { scene: ids[i - 1], cell: down.cell }
      // Write the links into the shapes.
      for (const s of out[i - 1].scene.map ?? []) if (s.type === 'object' && s.cell === down.cell && ['stairs-down', 'trapdoor', 'ladder', 'hatch', 'grate'].includes(s.what)) {
        s.to = { scene: ids[i], cell: lvl.up.cell }
        s.label = `Down to ${names[i]}`
      }
      for (const s of lvl.level.scene.map ?? []) if (s.type === 'object' && s.cell === lvl.up.cell && (s.what === 'stairs-up' || s.what === 'ladder')) {
        s.to = { scene: ids[i - 1], cell: down.cell }
        s.label = `Up to ${names[i - 1]}`
      }
      lvl.level.stairs.unshift({ what: 'stairs up', cell: lvl.up.cell, to: lvl.up.to })
    }
    out.push(lvl.level)
    anchor = lvl.down
  }
  // One stone for the whole place. A map after a scene card stays as the card shows it.
  const own = opts.stone ?? (opts.features || (opts.theme && opts.theme !== 'default') ? undefined : pickStone(root.fork(300)))
  const made = own && own in BUILDING_STONES ? out.filter((l) => opts.stone || CUT_FROM.has(l.style)) : []
  for (const l of made) restone(l.scene, own!)
  const plane = PLANES.find((p) => p === opts.theme)
  const told: string[] = []
  const dressed = (opts.dressing ?? 'full') === 'full'
  // Animals keep away from fire, war and the other worlds. A map after a scene card shows what the card shows.
  if (dressed && !opts.features && !plane && !opts.condition && opts.region !== 'desert')
    out.forEach((l, i) => {
      if (enliven(l.scene, l.style, { snow: !!opts.snow, night: opts.time === 'night', keep: l.party }, root.fork(340 + i))) l.scene.map = settleMap(l.scene.map as Shape[], l.scene.grid, { drop: true, avoid: l.party }).map
    })
  if (plane || opts.season || opts.condition || opts.region)
    out.forEach((l, i) => {
      const open = OUTDOOR.has(l.style) && l.style !== 'sewer' && l.style !== 'underdark' && l.style !== 'seabed'
      // A wall cut from the rock has only rock behind it: there the ruin is what lies on the floor.
      if (opts.condition === 'ruined' && (open || !ROCKY.has(l.style)) && l.style !== 'sewer') for (const f of [l.scene, ...(l.scene.floors ?? [])]) f.map = breakWalls(f.map as Shape[], root.fork(320 + i))
      const lines = setMood(l.scene, { plane, season: opts.season, condition: opts.condition, region: opts.region }, { open: open || l.style === 'building' || l.style === 'ruins', dressed: (opts.dressing ?? 'full') !== 'none', lit: (opts.lights ?? 'few') !== 'none', keep: [l.entrance, ...l.party, ...l.stairs.map((s) => s.cell)] }, root.fork(310 + i))
      l.scene.map = settleMap(l.scene.map as Shape[], l.scene.grid, { drop: true, avoid: l.party }).map
      if (!i) told.push(...lines)
    })
  return { seed, levels: out, key: writeKey(opts, seed, out, made.length ? own : undefined, told) }
}

/** Put a ship's hold under her deck, on the same map: a ladder down the small hatch, and the cargo hatch open to it. */
function addHold(deck: LevelOutput, below: LevelOutput): void {
  const { level } = deck
  const map = level.scene.map!
  const way = level.stairs[level.stairs.length - 1]
  for (const s of map) if (s.type === 'object' && s.cell === way.cell && s.what === 'hatch') {
    s.to = { floor: -1, cell: below.up!.cell }
    s.label = 'Down the hatch'
  }
  way.to = { scene: '', cell: '' }
  way.what = 'hatch and ladder down to the hold (floor -1)'
  const under = below.level.scene.map!
  for (const s of under) if (s.type === 'object' && s.cell === below.up!.cell && s.what === 'ladder') {
    s.to = { floor: 0, cell: way.cell }
    s.label = 'Up to the deck'
  }
  // The cargo hatch stands open: a drop into the hold inside a low coaming.
  const at = map.findIndex((s) => s.type === 'object' && s.what === 'hatch' && (s.w ?? 1) > 1)
  if (at >= 0) {
    const s = map[at] as Extract<Shape, { type: 'object' }>
    const c = parseCell(s.cell)
    const [x0, y0, x1, y1] = [c.col, c.row, c.col + (s.w ?? 1), c.row + (s.h ?? 1)]
    map.splice(
      at,
      1,
      { type: 'rect', from: s.cell, to: formatCell({ col: x1 - 1, row: y1 - 1 }), kind: 'void', note: 'The open cargo hatch: a drop into the hold' },
      { type: 'line', points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], kind: 'wall', style: 'railing', width: 0.3, height: 2, note: 'The coaming of the cargo hatch: a step up, then the drop' }
    )
    for (const r of level.rooms) r.contents = r.contents.map((x) => (x === 'a cargo hatch under a grating' ? 'the open cargo hatch, a drop into the hold' : x))
  }
  level.scene.ground = 'Deck'
  level.scene.floors = [{ level: -1, name: 'Below decks', height: -8, background: '#0d1b26', map: under, light: 'dark' }]
  level.floors = [{ level: -1, name: 'Below decks', rooms: below.level.rooms, stairs: [{ what: 'ladder up to the deck', cell: below.up!.cell }] }]
}

interface LevelInput extends GenerateOptions {
  cols: number
  rows: number
  anchor: Anchor | null
  buildingBox: Box | null
  wantDown: boolean
  isFirst: boolean
  /** The style of the level above. */
  above?: MapStyle
  rng: Rng
}

interface LevelOutput {
  level: GeneratedLevel
  down: Anchor | null
  up: { cell: string; to?: { scene: string; cell: string } } | null
  buildingBox?: Box
}

function makeLevel(o: LevelInput): LevelOutput {
  const { cols, rows, rng } = o
  const g = new CellGrid(cols, rows)
  const theme = o.theme ?? 'default'
  const dressing = o.dressing ?? 'full'
  const lights = o.lights ?? 'few'
  const time = o.time ?? 'day'
  const entranceSide: Side | null = o.isFirst ? (o.entrance ?? rng.pick(SIDES)) : null
  const anchors = o.anchor ? [o.anchor] : []
  let map: Shape[] = []
  let rooms: Room[] = []
  let background = 'rock'
  let start = { x: 0, y: 0 }
  let entranceCell = { x: 0, y: 0 }
  let fog: FogSettings = { enabled: true, light: 'dark', sight: 'party' }
  let buildingBox: Box | undefined
  const notes: string[] = []
  /** Furniture and lights made while furnishing. */
  const extras: Shape[] = []
  /** Where the stairs down go (when there's a level below). */
  let down: Anchor | null = null
  /** A planned building's own furnishing. */
  let laid: Laid | null = null
  let above: Storey[] = []
  let purposesFor: (r: Room, i: number) => Purpose = () => PURPOSES.dungeon[0]
  const style = o.style
  const dark = time === 'night' ? 'dark' : time === 'dusk' ? 'dim' : 'bright'

  const lava = (r: Room, w: { shape: Shape; squares: number[] }): void => {
    extras.push({ ...w.shape, kind: 'hazard', fill: 'lava', note: 'Lava (fire damage)' } as Shape)
    extras.push({ type: 'light', cell: formatCell({ col: w.squares[0] % cols, row: Math.floor(w.squares[0] / cols) }), bright: 10, dim: 20, color: '#ff5a1a' })
    r.contents.push('a pool of lava')
    for (const i of w.squares) g.used.add(i)
  }

  if (style === 'dungeon' || style === 'crypt' || style === 'ruins' || style === 'mine') {
    const area = cols * rows
    const want = o.rooms ?? Math.max(3, Math.round(area / (style === 'crypt' ? 55 : 70)))
    const lay = layRooms(
      g,
      {
        rooms: want,
        minSize: style === 'crypt' ? 3 : 4,
        maxSize: style === 'crypt' ? 6 : style === 'ruins' ? 9 : 8,
        loops: style === 'crypt' ? 0.15 : 0.25,
        anchors,
        entrance: entranceSide
      },
      rng
    )
    rooms = lay.rooms
    start = lay.entrance
    entranceCell = lay.entrance
    const list = PURPOSES[style]
    const shuffled = rng.shuffle([...list])
    purposesFor = (r, i) => {
      const area = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)
      const fit = shuffled.filter((p) => !p.min || p.min <= area)
      return (fit.length ? fit : shuffled)[i % (fit.length || shuffled.length)]
    }
    // Doors: some archways, some open, locked and secret ones.
    for (const op of g.openings) {
      if (op.kind !== 'door') continue
      const archChance = style === 'mine' ? 0.92 : style === 'ruins' ? 0.6 : style === 'crypt' ? 0.15 : 0.25
      if (rng.chance(archChance)) op.kind = 'arch'
      else if (o.open_doors || rng.chance(0.15)) op.open = true
    }
    // Secret doors on loop corridors (never needed to reach a room), and maybe a hidden vault.
    const secret = o.secret_doors ?? 'few'
    if (secret !== 'none') {
      const loops = lay.links.filter((l) => !l.tree && l.openings.length)
      const n = secret === 'few' ? 1 : 2
      for (const l of rng.shuffle(loops).slice(0, n)) {
        const op = rng.pick(l.openings)
        op.kind = 'secret'
        op.open = false
      }
      // A leaf room (one way in, not the way in or the stairs room) becomes a vault.
      const degree = new Map<number, number>()
      for (const l of lay.links) {
        degree.set(l.a, (degree.get(l.a) ?? 0) + 1)
        degree.set(l.b, (degree.get(l.b) ?? 0) + 1)
      }
      const leaves = rooms.filter(
        (r) =>
          degree.get(r.n) === 1 &&
          r.n !== lay.entranceRoom &&
          !anchors.some((a) => a.x >= r.x0 && a.x <= r.x1 && a.y >= r.y0 && a.y <= r.y1)
      )
      if (leaves.length && (secret === 'some' || rng.chance(0.5)) && rooms.length >= 4) {
        const v = rng.pick(leaves)
        const link = lay.links.find((l) => l.a === v.n || l.b === v.n)!
        const into = link.openings.filter((op) => {
          const [dx, dy] = op.side === 'n' ? [0, -1] : op.side === 's' ? [0, 1] : op.side === 'w' ? [-1, 0] : [1, 0]
          return g.get(op.x, op.y) === v.n || g.get(op.x + dx, op.y + dy) === v.n
        })
        // Only when every way into it can be hidden.
        if (into.length && into.every((op) => op.kind !== 'arch' || true)) {
          for (const op of into) {
            op.kind = 'secret'
            op.open = false
          }
          v.vault = true
        }
      }
    }
    lockDoors(g, o.locked ?? 'some', rng)
    if (style === 'ruins') {
      // Broken walls: gaps between rooms and passages.
      for (let k = 0; k < Math.round(cols * rows * 0.01); k++) {
        const r = rng.pick(rooms)
        const x = rng.int(r.x0, r.x1)
        const y = rng.int(r.y0, r.y1)
        const side = rng.pick(SIDES)
        const [dx, dy] = side === 'n' ? [0, -1] : side === 's' ? [0, 1] : side === 'w' ? [-1, 0] : [1, 0]
        if (g.isFloor(x + dx, y + dy) && g.get(x + dx, y + dy) !== r.n && !g.openingAt(x, y, side)) g.openEdge(x, y, side)
      }
    }
    background = style === 'ruins' ? 'grass' : theme === 'sandstone' ? 'sand' : 'rock'
    const floor = theme === 'ice' ? 'ice' : theme === 'sandstone' ? 'sand' : theme === 'overgrown' ? 'moss' : style === 'mine' ? 'earth' : style === 'crypt' ? 'stone' : style === 'ruins' ? 'cobble' : 'flagstone'
    const corridor = theme === 'ice' ? 'snow' : theme === 'sandstone' ? 'sand' : style === 'ruins' ? 'gravel' : style === 'mine' ? 'dirt' : 'stone'
    fog = { enabled: true, light: style === 'ruins' ? (time === 'night' ? 'dark' : 'dim') : 'dark', sight: 'party' }
    if (theme === 'lava')
      for (const r of rooms) {
        const pool = rng.chance(0.45) && (r.x1 - r.x0) > 3 ? caveWater(g, { ...r, has: (x, y) => inRoom(g, r, x, y) }, rng) : null
        if (pool) lava(r, pool)
      }
    // The rails are laid first; everything else stands beside them.
    const track = style === 'mine' && dressing !== 'none' ? tracks(g, rooms, start, rng.fork(41)) : []
    furnishRooms()
    map = emitIndoor(g, rooms, { floor, corridor, wallStyle: style === 'mine' ? 'rough' : 'wall', wallFill: theme === 'sandstone' ? 'brick' : theme === 'ice' ? 'ice' : undefined, wallWidth: 0.32 })
    if (style === 'ruins') map = breakWalls(map, rng)
    if (style === 'mine' && dressing !== 'none') map.push(...track)
    map.push(...extras)
    // Corridor torches.
    if (lights !== 'none') {
      const n = lights === 'many' ? 6 : 2
      for (let k = 0; k < n * 4 && n > 0; k++) {
        const x = rng.int(0, cols - 1)
        const y = rng.int(0, rows - 1)
        if (g.get(x, y) !== CORRIDOR) continue
        map.push({ type: 'light', cell: formatCell({ col: x, row: y }), bright: 15, dim: 15, color: '#ffb347' })
        if (map.filter((s) => s.type === 'light').length > n + rooms.length) break
      }
    }
  } else if (style === 'cave') {
    const area = cols * rows
    const lay = layCave(g, { chambers: o.rooms ?? Math.max(3, Math.round(area / 80)), anchors, entrance: entranceSide }, rng)
    rooms = lay.rooms
    start = lay.entrance
    entranceCell = lay.entrance
    const list = rng.shuffle([...PURPOSES.cave])
    purposesFor = (_r, i) => list[i % list.length]
    background = theme === 'ice' ? 'ice' : 'rock'
    fog = { enabled: true, light: 'dark', sight: 'party' }
    // Pools (or lava with the lava theme) in some chambers.
    for (const r of rooms) {
      if (!rng.chance(theme === 'lava' ? 0.5 : 0.35)) continue
      const w = caveWater(g, r, rng)
      if (!w) continue
      if (theme === 'lava') {
        lava(r, w)
        continue
      }
      r.contents.push(theme === 'ice' ? 'a frozen pool' : 'a cold pool')
      if (theme === 'ice') Object.assign(w.shape, { kind: 'difficult', fill: 'ice', terrain: 'ice', note: 'A frozen pool' })
      extras.push(w.shape)
      for (const i of w.squares) g.used.add(i)
    }
    furnishRooms()
    map = [...emitCave(g, rng, theme === 'ice' ? 'snow' : theme === 'overgrown' ? 'moss' : 'earth', theme === 'ice' ? 'ice' : 'rock')]
    // Pools go over the floor, under the walls.
    const firstLine = map.findIndex((s) => s.type === 'line')
    const pools = extras.filter((s) => s.type === 'polygon')
    map.splice(firstLine < 0 ? map.length : firstLine, 0, ...pools)
    map.push(...extras.filter((s) => s.type !== 'polygon'))
    // Crystals glow.
    for (const s of map.filter((m) => m.type === 'object' && m.what === 'crystals')) {
      if (s.type === 'object') map.push({ type: 'light', cell: s.cell, bright: 5, dim: 10, color: '#7fd4ff' })
    }
  } else if (style === 'building') {
    // Under a ship's deck.
    const kind: BuildingKind = AFLOAT.has(o.above) ? 'hold' : (o.building ?? 'inn')
    // Bulkheads run across a ship, so her hold is seen from one end.
    const face = kind === 'hold' && o.buildingBox && o.buildingBox.x1 - o.buildingBox.x0 > o.buildingBox.y1 - o.buildingBox.y0 ? 'w' : (entranceSide ?? 's')
    const box: Box = o.buildingBox ?? (() => {
      // As big as such a building gets; the rest of the map is its yard.
      const upright = face === 'n' || face === 's'
      const [across, deep] = LARGEST[kind]
      const w = Math.min(cols - 2 * Math.max(2, Math.round(cols * 0.12)), upright ? across : deep)
      const h = Math.min(rows - 2 * Math.max(2, Math.round(rows * 0.12)), upright ? deep : across)
      const x0 = Math.floor((cols - w) / 2)
      const y0 = Math.floor((rows - h) / 2)
      return { x0, y0, x1: x0 + w - 1, y1: y0 + h - 1 }
    })()
    buildingBox = box
    g.region.fill(CORRIDOR)
    const area = (box.x1 - box.x0 + 1) * (box.y1 - box.y0 + 1)
    const planned = layPlan(g, box, kind, { front: face, first: 1, anchors, openDoors: !!o.open_doors, features: (o.floors ?? 1) > 1 ? o.features?.filter((f) => f.what !== 'stairs-up') : o.features, closedFront: !o.isFirst }, rng)
    const lay = planned ? { rooms: planned.rooms, front: null } : layBuilding(g, box, { rooms: o.rooms ?? Math.max(3, Math.round(area / 45)), minSide: 3, first: 1, front: entranceSide, anchors }, rng)
    rooms = lay.rooms
    if (lay.front) {
      g.addOpening({ x: lay.front.x, y: lay.front.y, side: lay.front.side, kind: 'door', open: !!o.open_doors })
      const [dx, dy] = lay.front.side === 'n' ? [0, -1] : lay.front.side === 's' ? [0, 1] : lay.front.side === 'w' ? [-1, 0] : [1, 0]
      start = { x: lay.front.x + dx, y: lay.front.y + dy }
      entranceCell = start
    } else if (planned && o.isFirst) {
      laid = planned
      start = planned.step
      entranceCell = start
    } else {
      laid = planned
      start = { x: rooms[0].x0, y: rooms[0].y0 }
      entranceCell = start
    }
    // The biggest room gets the main purpose (common room, nave, great hall, shop floor).
    const list = PURPOSES[kind === 'hold' ? 'ship' : kind]
    const order = [...rooms].sort((a, b) => (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) - (a.x1 - a.x0 + 1) * (a.y1 - a.y0 + 1))
    const assigned = new Map<number, Purpose>()
    order.forEach((r, i) => assigned.set(r.n, i === 0 ? list[0] : list[1 + ((i - 1) % (list.length - 1))]))
    purposesFor = (r) => assigned.get(r.n)!
    // Secret door: a back room behind a bookcase-wall in keeps and temples.
    lockDoors(g, o.locked ?? 'some', rng)
    if ((o.secret_doors ?? 'few') !== 'none' && rooms.length >= 3) {
      const inner = g.openings.filter((op) => op.kind === 'door' && (planned ? op.hide : op !== g.openings[g.openings.length - 1]))
      const cand = rng.shuffle(inner).find((op) => {
        op.kind = 'secret'
        const ok = g.allReachable(start.x, start.y) && reachableWithout(g, start, rooms) >= rooms.length - 1
        if (!ok) op.kind = 'door'
        return ok
      })
      if (cand) {
        cand.open = false
        // The room cut off from the rest (if any) is the vault.
        const seen = g.reach(start.x, start.y, false)
        for (const r of rooms) if (!seen[g.idx(r.x0, r.y0)]) r.vault = true
      }
    }
    for (const r of rooms) if (kind !== 'hold') r.of = kind
    const stone = STONE.has(kind)
    background = kind === 'keep' || kind === 'temple' ? 'cobble' : 'grass'
    const floor = stone ? 'flagstone' : 'planks'
    fog = { enabled: true, light: time === 'night' ? 'dark' : 'bright', sight: 'party' }
    const more = o.isFirst ? Math.min(3, Math.round(o.floors ?? 1) - 1) : 0
    const over = more > 0 ? upstairs(g, rooms, kind, more, start, rng.fork(61), { dressing, lights }) : null
    furnishRooms()
    if (over?.ground) {
      extras.push(over.ground)
      above = over.build()
    }
    map = emitIndoor(g, rooms, { floor, wallStyle: stone ? 'wall' : 'timber', wallWidth: kind === 'keep' ? 0.45 : 0.3 }, {
      floors: 'rooms',
      only: (x, y, side) => {
        const [dx, dy] = side === 'n' ? [0, -1] : side === 's' ? [0, 1] : side === 'w' ? [-1, 0] : [1, 0]
        return g.get(x, y) > 0 || (g.inside(x + dx, y + dy) && g.get(x + dx, y + dy) > 0)
      }
    })
    // The yard.
    const yard = { n: 0, name: 'outside', x0: 0, y0: 0, x1: cols - 1, y1: rows - 1, contents: [] as string[], has: (x: number, y: number) => g.get(x, y) === CORRIDOR }
    const yardBits: Shape[] = []
    if (dressing !== 'none' && o.isFirst) {
      for (const what of ['barrel', 'crate', 'woodpile', 'cart', 'bush', 'bush', 'tree'] as const) {
        const sh = placeItem(g, yard, { what, place: 'any' }, rng, null)
        if (sh) yardBits.push(sh)
      }
    }
    if (!o.isFirst) background = kind === 'hold' ? 'water' : 'rock'
    else if (o.snow) background = 'snow'
    map = [...map.filter((s) => s.type === 'rect'), ...extras.filter((s) => s.type === 'rect'), ...extras.filter((s) => s.type === 'object'), ...yardBits, ...map.filter((s) => s.type !== 'rect'), ...extras.filter((s) => s.type !== 'object' && s.type !== 'rect')]
    notes.push(`The building is ${box.x1 - box.x0 + 1} × ${box.y1 - box.y0 + 1} squares; the ground round it is open.`)
  } else if (OUTDOOR.has(style)) {
    const lay = layOutdoor(
      g,
      {
        style: style as OutdoorStyle,
        entrance: entranceSide ?? 'w',
        dressing,
        night: time === 'night',
        lights,
        secret: o.secret_doors ?? 'few',
        locked: o.locked ?? 'some',
        snow: o.snow,
        features: o.features,
        anchor: anchors[0]
      },
      rng
    )
    rooms = lay.rooms
    map = lay.map
    background = lay.background
    start = lay.start
    entranceCell = lay.entrance
    fog = { enabled: true, light: lay.dark ? 'dark' : dark, sight: 'party' }
    buildingBox = lay.hold
    if (o.wantDown) {
      // A way down: the drain in the street or the ship's hatch; else steps in a cellar, or into the dark somewhere open.
      const lid = map.find((s): s is Extract<Shape, { type: 'object' }> => s.type === 'object' && (s.what === 'grate' || s.what === 'hatch'))
      if (lid) {
        const c = parseCell(lid.cell)
        down = { x: c.col, y: c.row, w: 1, h: 1 }
      } else {
        const inside = rooms.filter((r) => !r.has)
        const open = rooms.filter((r) => r.has && r.name !== 'the trail')
        down = findSpot(g, style === 'village' || style === 'courtyard' || style === 'graveyard' ? [...inside, ...open] : [...open, ...inside], 1, 2, rng, start)
      }
    }
  }

  // Furnishing shared by indoor styles.
  function furnishRooms(): void {
    // The place on a scene card, when it is a cellar or a cave: the room you come into has what the card shows.
    const away = (r: Room): number => Math.max(r.x0 - start.x, start.x - r.x1, 0) + Math.max(r.y0 - start.y, start.y - r.y1, 0)
    const shown = o.features?.length && o.isFirst && entranceSide ? rooms.reduce((a, b) => (away(b) < away(a) ? b : a)) : null
    rooms.forEach((r, i) => {
      if (laid) {
        r.name = r.vault ? `hidden ${r.name}` : r.name
        extras.push(...furnishPlan(g, laid, r, rng, { sx: start.x, sy: start.y }, dressing, lights))
        return
      }
      const p = purposesFor(r, i)
      r.name = r.vault ? `hidden ${p.name}` : p.name
      if (p.fill && style !== 'cave') r.fill = p.fill
      if (theme === 'overgrown' && rng.chance(0.4)) r.fill = 'moss'
      extras.push(...lightRoom(g, r, p, rng, lights))
      if (r === shown && dressing !== 'none') {
        const spec = { purpose: p, u0: 0, v0: 0, u1: 0, v1: 0 }
        const frame = new Frame(r, entranceSide!)
        spec.u1 = frame.w - 1
        spec.v1 = frame.d - 1
        for (const fx of asShown(spec, o.features!)) {
          const sh = placeFixture(g, frame, spec, r, fx, { sx: start.x, sy: start.y })
          if (!sh || sh.type !== 'object') continue
          extras.push(sh)
          if (fx.light && lights !== 'none') extras.push({ type: 'light', cell: sh.cell, ...fx.light })
        }
        return
      }
      extras.push(...furnish(g, r, p, rng, { sx: start.x, sy: start.y }, dressing))
      if (theme === 'overgrown' && dressing !== 'none') {
        const sh = placeItem(g, r, { what: 'bush', place: 'any' }, rng, null)
        if (sh) extras.push(sh)
      }
    })
    // The way down, then the way up.
    if (o.wantDown) {
      const far = farthestRooms(g, rooms, start)
      const spot = findSpot(g, far, 1, 2, rng, start)
      if (spot) down = spot
    }
  }

  // Stairs.
  const stairs: GeneratedLevel['stairs'] = []
  let up: LevelOutput['up'] = null
  if (o.anchor) {
    const a = o.anchor
    for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) g.used.add(g.idx(x, y))
    const what = AFLOAT.has(o.above) ? 'ladder' : style === 'building' ? 'stairs-up' : OUTDOOR.has(style) ? 'ladder' : 'stairs-up'
    map.push({ type: 'object', cell: formatCell({ col: a.x, row: a.y }), what })
    up = { cell: formatCell({ col: a.x, row: a.y }) }
    const r = rooms.find((q) => inRoom(g, q, a.x, a.y))
    if (r) r.contents.push('stairs up')
    if (!o.isFirst) {
      start = { x: a.x, y: a.y }
      entranceCell = start
    }
  }
  if (down) {
    const d: Anchor = down
    const lid = map.find((s) => s.type === 'object' && s.cell === formatCell({ col: d.x, row: d.y }) && (s.what === 'grate' || s.what === 'hatch'))
    // Out of doors places: a trapdoor in the floor of a house, steps anywhere else.
    const indoors = OUTDOOR.has(style) && rooms.some((r) => !r.has && inRoom(g, r, d.x, d.y))
    if (!lid) map.push({ type: 'object', cell: formatCell({ col: d.x, row: d.y }), what: indoors ? 'trapdoor' : 'stairs-down' })
    stairs.push({ what: 'stairs down', cell: formatCell({ col: d.x, row: d.y }), to: { scene: '', cell: '' } })
    const r = rooms.find((q) => inRoom(g, q, d.x, d.y))
    if (r) r.contents.push('stairs down')
  }
  // Lights last, over everything.
  map = [...map.filter((s) => s.type !== 'light'), ...map.filter((s) => s.type === 'light')]

  // Nothing in a wall, a doorway, the water or something else; what has no room is left out.
  const party = partySquares(g, start, 6)
  const settled = (m: Shape[], upper: boolean): Shape[] => settleMap(m, { cols, rows }, { upper, drop: true, avoid: upper ? [] : [...party, formatCell({ col: entranceCell.x, row: entranceCell.y })] }).map
  map = settled(map, false)
  // Doors and windows to suit each place. A cellar or a hold has no windows.
  const open = { place: style, locked: o.locked ?? 'some', night: time === 'night' }
  const outside = (x: number, y: number): boolean => !g.inside(x, y) || g.get(x, y) <= 0
  map = dressOpenings(map, g, rooms, { ...open, ...((style === 'building' && o.isFirst) || (OUTDOOR.has(style) && style !== 'sewer') ? { outside } : {}) }, rng.fork(77))
  above.forEach((f) => (f.map = dressOpenings(settled(f.map, true), f.g, f.rooms, { ...open, outside }, rng.fork(78 + f.level))))
  const key = keyRooms(g, rooms, style === 'building' || (OUTDOOR.has(style) && style !== 'sewer'))
  const secretDoors = g.openings.filter((op) => op.kind === 'secret').map((op) => `${formatCell({ col: op.x, row: op.y })} (${SIDE_WORD[op.side]} side)`)
  const lockedDoors = g.openings.filter((op) => op.locked).map((op) => `${formatCell({ col: op.x, row: op.y })} (${SIDE_WORD[op.side]} side)`)
  const scene: SceneInput = {
    schemaVersion: 1,
    // A ruin has lost its roofs.
    ...(style === 'ruins' ? { look: { roofs: 'off' as const } } : style === 'underdark' ? { look: { sky: false } } : style === 'airship' ? { look: { sky: true } } : style === 'seabed' ? { look: { weather: 'clear' as const } } : {}),
    id: o.id,
    name: o.name,
    grid: { cols, rows, feet: 5 },
    background,
    map,
    tokens: [],
    fog
  }
  if (above.length) scene.floors = above.map((f) => ({ level: f.level, name: f.name, map: f.map }))
  void notes
  return {
    level: {
      scene,
      style,
      rooms: key,
      entrance: formatCell({ col: entranceCell.x, row: entranceCell.y }),
      party,
      stairs,
      secretDoors,
      lockedDoors,
      ...(above.length
        ? {
            floors: above.map((f) => ({
              level: f.level,
              name: f.name,
              rooms: keyRooms(f.g, f.rooms, true),
              stairs: f.stairs.map((s) => ({ what: `stairs ${s.up ? 'up' : 'down'} to floor ${s.floor}`, cell: s.cell }))
            }))
          }
        : {})
    },
    down,
    up,
    buildingBox
  }
}

function lockDoors(g: CellGrid, locked: 'none' | 'some' | 'many', rng: Rng): void {
  if (locked === 'none') return
  const p = locked === 'many' ? 0.45 : 0.18
  for (const op of g.openings) if (op.kind === 'door' && !op.open && op.priv !== false && rng.chance(p)) op.locked = true
}

/** How many rooms can be reached without secret doors. */
function reachableWithout(g: CellGrid, start: { x: number; y: number }, rooms: Room[]): number {
  const seen = g.reach(start.x, start.y, false)
  return rooms.filter((r) => seen[g.idx(r.x0, r.y0)]).length
}

/** Rooms by walking distance from the start, farthest first (vaults left out). */
function farthestRooms(g: CellGrid, rooms: Room[], start: { x: number; y: number }): Room[] {
  const dist = new Int32Array(g.cols * g.rows).fill(-1)
  const q = [g.idx(start.x, start.y)]
  if (!g.isFloor(start.x, start.y)) return rooms
  dist[q[0]] = 0
  for (let h = 0; h < q.length; h++) {
    const i = q[h]
    const x = i % g.cols
    const y = (i - x) / g.cols
    for (const s of SIDES) {
      const [dx, dy] = s === 'n' ? [0, -1] : s === 's' ? [0, 1] : s === 'w' ? [-1, 0] : [1, 0]
      const j = g.idx(x + dx, y + dy)
      if (!g.inside(x + dx, y + dy) || dist[j] >= 0 || !g.passable(x, y, s, false)) continue
      dist[j] = dist[i] + 1
      q.push(j)
    }
  }
  const score = (r: Room): number => {
    let best = -1
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (inRoom(g, r, x, y)) best = Math.max(best, dist[g.idx(x, y)])
    return best
  }
  return rooms.filter((r) => !r.vault && score(r) >= 0).sort((a, b) => score(b) - score(a))
}

/** A free w × h spot inside one of the rooms (first rooms first), with a free square beside it. */
function findSpot(g: CellGrid, rooms: Room[], w: number, h: number, rng: Rng, start: { x: number; y: number }): Anchor | null {
  for (const r of rooms) {
    const spots: Anchor[] = []
    // Off the map's edge: the level below needs a room round it.
    for (let y = Math.max(3, r.y0); y <= Math.min(g.rows - 3, r.y1 + 1) - h; y++)
      for (let x = Math.max(3, r.x0); x <= Math.min(g.cols - 3, r.x1 + 1) - w; x++) {
        let ok = true
        for (let yy = y - 1; yy <= y + h && ok; yy++)
          for (let xx = x - 1; xx <= x + w && ok; xx++) {
            const inner = xx >= x && xx < x + w && yy >= y && yy < y + h
            if (inner) {
              if (!inRoom(g, r, xx, yy) || g.used.has(g.idx(xx, yy)) || g.keepClear.has(g.idx(xx, yy)) || g.blocked.has(g.idx(xx, yy))) ok = false
            }
          }
        // Something to stand on beside it.
        if (ok && !(inRoom(g, r, x - 1, y) || inRoom(g, r, x + w, y) || inRoom(g, r, x, y + h) || inRoom(g, r, x, y - 1))) ok = false
        if (ok && Math.abs(x - start.x) + Math.abs(y - start.y) < 3) ok = false
        if (ok) spots.push({ x, y, w, h })
      }
    if (spots.length) {
      const s = rng.pick(spots)
      for (let yy = s.y; yy < s.y + h; yy++) for (let xx = s.x; xx < s.x + w; xx++) g.used.add(g.idx(xx, yy))
      return s
    }
  }
  return null
}

/** Squares near the way in for the party to start on. */
function partySquares(g: CellGrid, start: { x: number; y: number }, n: number): string[] {
  const out: string[] = []
  if (!g.inside(start.x, start.y)) return out
  const seen = new Set<number>()
  const q = [g.idx(start.x, start.y)]
  seen.add(q[0])
  for (let h = 0; h < q.length && out.length < n; h++) {
    const i = q[h]
    const x = i % g.cols
    const y = (i - x) / g.cols
    if (g.isFloor(x, y) && !g.used.has(i) && !g.blocked.has(i)) out.push(formatCell({ col: x, row: y }))
    for (const s of SIDES) {
      const [dx, dy] = s === 'n' ? [0, -1] : s === 's' ? [0, 1] : s === 'w' ? [-1, 0] : [1, 0]
      const j = g.idx(x + dx, y + dy)
      if (!g.inside(x + dx, y + dy) || seen.has(j) || !g.passable(x, y, s, false)) continue
      seen.add(j)
      q.push(j)
    }
  }
  return out
}

function keyRooms(g: CellGrid, rooms: Room[], open: boolean): KeyRoom[] {
  const nameOf = (x: number, y: number): string => {
    if (!g.inside(x, y)) return 'off the map'
    const r = rooms.find((q) => inRoom(g, q, x, y))
    if (r) return `${r.n} (${r.name})`
    return g.get(x, y) === CORRIDOR && !open ? 'the passage' : 'outside'
  }
  return rooms.map((r) => {
    const ways: string[] = []
    for (const op of g.openings) {
      const [dx, dy] = op.side === 'n' ? [0, -1] : op.side === 's' ? [0, 1] : op.side === 'w' ? [-1, 0] : [1, 0]
      const here = inRoom(g, r, op.x, op.y)
      const there = inRoom(g, r, op.x + dx, op.y + dy)
      if (here === there) continue
      const other = here ? nameOf(op.x + dx, op.y + dy) : nameOf(op.x, op.y)
      const door = op.what ?? 'door'
      const what = op.kind === 'secret' ? 'secret door' : op.kind === 'arch' ? 'archway' : op.locked ? `locked ${door}` : op.open ? `open ${door}` : door
      ways.push(`${what} at ${formatCell({ col: op.x, row: op.y })} ${op.side} to ${other}`)
    }
    return {
      n: r.n,
      name: r.name,
      from: formatCell({ col: r.x0, row: r.y0 }),
      to: formatCell({ col: r.x1, row: r.y1 }),
      ways: [...new Set(ways)],
      contents: r.contents,
      ...(r.vault ? { vault: true } : {})
    }
  })
}

function writeKey(o: GenerateOptions, seed: number, levels: GeneratedLevel[], stone?: string, told: string[] = []): string {
  const lines: string[] = []
  lines.push(`# Map key: ${o.name}`)
  lines.push('')
  lines.push(`GM only. Made with generate_map (style ${o.style}, seed ${seed}${o.theme && o.theme !== 'default' ? `, theme ${o.theme}` : ''}${o.stone ? `, stone ${o.stone}` : ''}${[['season', o.season], ['condition', o.condition], ['region', o.region]].map(([k, v]) => (v ? `, ${k} ${v}` : '')).join('')}). Same seed and options give the same map.`)
  for (const t of told) lines.push('', t)
  if (stone) lines.push('', `Built of or cut from ${stone.replace(/-/g, ' ')}.`)
  for (const l of levels) {
    lines.push('')
    lines.push(`## ${l.scene.name} (scene "${l.scene.id}", ${l.style}, ${l.scene.grid.cols} × ${l.scene.grid.rows})`)
    lines.push('')
    lines.push(`- Way in: ${l.entrance}. Party squares: ${l.party.join(', ') || 'none found'}.`)
    for (const s of l.stairs) lines.push(`- ${s.what[0].toUpperCase()}${s.what.slice(1)} at ${s.cell}${s.to.scene ? ` → ${s.to.scene} ${s.to.cell}` : ''}.`)
    if (l.secretDoors.length) lines.push(`- Secret doors (the player sees wall): ${l.secretDoors.join(', ')}. Reveal with set_door reveal: true.`)
    if (l.lockedDoors.length) lines.push(`- Locked doors: ${l.lockedDoors.join(', ')}.`)
    lines.push('')
    lines.push(...roomLines(l.rooms))
    for (const f of l.floors ?? []) {
      lines.push('')
      lines.push(`### ${f.name} (floor ${f.level} of the same map)`)
      lines.push('')
      for (const s of f.stairs) lines.push(`- ${cap(s.what)} at ${s.cell}.`)
      lines.push('')
      lines.push(...roomLines(f.rooms))
    }
  }
  return lines.join('\n') + '\n'
}

function roomLines(rooms: KeyRoom[]): string[] {
  return rooms.flatMap((r) => [
    `${r.n}. **${r.name}**${r.vault ? ' (hidden: only through a secret door)' : ''}, ${r.from}–${r.to}.${r.contents.length ? ` ${cap(r.contents.join(', '))}.` : ''}`,
    ...(r.ways.length ? [`   Ways: ${r.ways.join('; ')}.`] : [])
  ])
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

/** Short words for each object, for the GM's notes. */
export function describeObject(what: string): string {
  return objectDef(what).about
}

export type { Opening }
export { SOLID }

/** Rails from the mouth of a mine to its farthest rooms, round whatever stands in the way. */
function tracks(g: CellGrid, rooms: Room[], start: { x: number; y: number }, rng: Rng): Shape[] {
  const goals = farthestRooms(g, rooms, start).slice(0, 2)
  const from = new Int32Array(g.cols * g.rows).fill(-1)
  const q = [g.idx(start.x, start.y)]
  from[q[0]] = q[0]
  for (let h = 0; h < q.length; h++) {
    const x = q[h] % g.cols
    const y = (q[h] - x) / g.cols
    // Straight on before turning.
    const back = from[q[h]]
    const order = [...SIDES].sort((a, b) => Number(isAhead(b)) - Number(isAhead(a)))
    function isAhead(s: Side): boolean {
      const [dx, dy] = DIRS[s]
      return g.inside(x - dx, y - dy) && g.idx(x - dx, y - dy) === back
    }
    for (const s of order) {
      const [dx, dy] = DIRS[s]
      if (!g.inside(x + dx, y + dy)) continue
      const j = g.idx(x + dx, y + dy)
      if (from[j] >= 0 || !g.passable(x, y, s, false)) continue
      from[j] = q[h]
      q.push(j)
    }
  }
  const ways = new Map<number, Set<'v' | 'h'>>()
  for (const r of goals) {
    let at = -1
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) if (inRoom(g, r, x, y) && from[g.idx(x, y)] >= 0) at = g.idx(x, y)
    while (at >= 0 && from[at] !== at) {
      const p = from[at]
      const way = Math.abs(at - p) === 1 ? 'h' : 'v'
      for (const i of [at, p]) ways.set(i, (ways.get(i) ?? new Set()).add(way))
      at = p
    }
  }
  for (const i of ways.keys()) g.used.add(i)
  // A cart or two left standing on them.
  const straight = rng.shuffle([...ways].filter(([i, w]) => w.size === 1 && Math.abs((i % g.cols) - start.x) + Math.abs(Math.floor(i / g.cols) - start.y) > 5)).slice(0, 2)
  const carts = straight.map(([i, w]): Shape => ({ type: 'object', cell: formatCell({ col: i % g.cols, row: Math.floor(i / g.cols) }), what: 'minecart', ...(w.has('h') ? { rotate: 90 } : {}) }))
  return [...[...ways].flatMap(([i, w]) => [...w].map((k): Shape => ({ type: 'object', cell: formatCell({ col: i % g.cols, row: Math.floor(i / g.cols) }), what: 'rails', w: 1, h: 1, ...(k === 'h' ? { rotate: 90 } : {}), exact: true }))), ...carts]
}

/** Old walls: some straight stretches have fallen to about chest height, away from the doors. */
function breakWalls(map: Shape[], rng: Rng): Shape[] {
  const doors = map.flatMap((s) => (s.type === 'door' ? (doorEdgePoints(s.cell, s.side) ?? []) : []))
  return map.flatMap((s): Shape[] => {
    if (s.type !== 'line') return [s]
    const out: Shape[] = []
    let whole: MapPoint[] = [s.points[0]]
    const at = (p: MapPoint): [number, number] => (typeof p === 'string' ? doorEdgePoints(p, 'n')![0] : p)
    for (let i = 1; i < s.points.length; i++) {
      const [p, q] = [at(s.points[i - 1]), at(s.points[i])]
      const by = doors.some(([x, y]) => Math.abs(Math.hypot(x - p[0], y - p[1]) + Math.hypot(x - q[0], y - q[1]) - Math.hypot(p[0] - q[0], p[1] - q[1])) < 0.01)
      if (by || Math.hypot(p[0] - q[0], p[1] - q[1]) < 3 || !rng.chance(0.45)) {
        whole.push(s.points[i])
        continue
      }
      if (whole.length > 1) out.push({ ...s, points: whole })
      out.push({ ...s, points: [s.points[i - 1], s.points[i]], style: 'ruined', ...(s.style === 'timber' && !s.fill ? { fill: 'wood' } : {}), height: 4, note: 'A broken wall' })
      whole = [s.points[i]]
    }
    if (whole.length > 1) out.push({ ...s, points: whole })
    return out
  })
}
