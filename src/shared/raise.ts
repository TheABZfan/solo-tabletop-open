import earcut from 'earcut'
import { floorHeight } from './floors'
import { fillColor, fillName, sideOfFill, stuffOf } from './mapStuff'
import { objectDef, stands, type ObjectName, type Stand } from './mapObjects'
import type { Shape } from './scene'
import { corner, objectBox, seenOver } from './sight'
import { JAMB, build, frame, isOpening, spanOf, type Opening } from './openings'
import { area, band, cutOut, joined, type P, type Region } from './town/geo'
import { parseCell } from './grid'
import { areaHas } from './movement'

/**
 * The raised look of a battlemap: what stands up from the floor, worked out from the same recipe the flat map is
 * painted from, so every map has it and the GM has nothing to draw. The camera looks straight down, so the floor
 * (and with it every square, token, ruler and spell) is exactly the flat map; only what stands leans away from the
 * middle of the view. This file makes the shapes; raisedLayer.ts draws them.
 *
 * Everything is in squares, heights too. The tops of things show their own flat drawing, lifted: a wall's stones,
 * a table's boards. Sides are textures of their own.
 */

/** How high an ordinary 10 ft wall is drawn, in squares. Lower than life, so it never hides the square behind it. */
export const WALL = 1.25
const FEET = WALL / 10
/** Nothing is drawn taller than this, whatever its height in feet. */
const TALLEST = 1.7

/** The textures for sides, in the order they lie in the sheet (raisedLayer.ts paints it). */
export const SIDES = ['stone', 'timber', 'rock', 'boards', 'logs', 'leaves', 'brick', 'thatch', 'shingle', 'slate', 'tile', 'plaster', 'iron', 'glass', 'stained', 'cloth', 'cabin', 'canvas'] as const
export type SideName = (typeof SIDES)[number]

/** Numbers for each corner of a triangle, see the attributes in raisedLayer.ts. */
export const STRIDE = 20

/** One mesh: corners and triangles. */
export interface Mesh3 {
  v: number[]
  i: number[]
}

export interface RaisedMap {
  /** Solid rock round dug-out rooms: its top is the ground picture. */
  rock: Mesh3
  /** Walls, doors and fences: their tops are their own flat drawing. */
  walls: Mesh3
  /** Furniture and small plants, from a picture of their own (a chest against a wall mustn't show on top of it). */
  things: Mesh3
  /** Crowns of trees, masts: high over the ground, from their own picture. */
  crowns: Mesh3
}

type Line = Extract<Shape, { type: 'line' }>
type Obj = Extract<Shape, { type: 'object' }>
type Area = Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>

export const mesh3 = (): Mesh3 => ({ v: [], i: [] })

/** For the sides of a coloured wall: its colour, over the brightness of the texture it is laid on. Below 0: the texture as it is. */
export type Tint = [number, number, number]

/** The usual colour of the sides that come in other materials too (sideSheet.ts). */
const BASE: Partial<Record<SideName, Tint>> = {
  stone: [116, 116, 120], brick: [138, 78, 58], boards: [128, 88, 54], cabin: [122, 88, 56], logs: [122, 88, 56], rock: [112, 104, 94], plaster: [184, 168, 136],
  timber: [184, 168, 136], leaves: [78, 104, 52], iron: [89, 97, 109], thatch: [140, 111, 61], canvas: [196, 180, 146]
}

export function tintOf(fill: string | undefined, side: SideName): Tint | undefined {
  const c = fillColor(fill)
  const base = BASE[side]
  if (!c || !base) return undefined
  const grey = (base[0] + base[1] + base[2]) / 3
  return [1, 3, 5].map((k) => Math.max(0.12, Math.min(3, parseInt(c.slice(k, k + 2), 16) / grey))) as Tint
}

/** What a corner shows. */
interface Look {
  /** Place in the picture (squares), or along and up a side texture. */
  u: number
  v: number
  /** Where a slice takes its colour: a little further in, so a side isn't all ink outline. */
  iu?: number
  iv?: number
  /** Where the fog and the light are read, and how far round that spot. */
  sx: number
  sy: number
  sr: number
  /** Side texture, or -1 for the picture. */
  mat: number
  shade: number
  nx?: number
  ny?: number
  /** Cut to a round shape: place from the middle (1 is the edge) and how much of it stays. */
  cx?: number
  cy?: number
  cut?: number
  tint?: Tint
}

const PLAIN: Tint = [-1, -1, -1]

export function vertex(m: Mesh3, x: number, y: number, z: number, l: Look): number {
  m.v.push(x, y, z, l.u, l.v, l.iu ?? l.u, l.iv ?? l.v, l.sx, l.sy, l.sr, l.mat, l.shade, l.nx ?? 0, l.ny ?? 0, l.cx ?? 0, l.cy ?? 0, l.cut ?? 0, ...(l.tint ?? PLAIN))
  return m.v.length / STRIDE - 1
}

const signed = (p: P[]): number => {
  let s = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]
  return s
}

/** How far from a side its light and fog are read: out in the room it faces. */
const FACE = 0.3

/** The upright sides of a piece of ground, from one height to another. */
export function sides(m: Mesh3, r: Region, z0: number, z1: number, side: SideName, shade = 1, tint?: Tint): void {
  const mat = SIDES.indexOf(side)
  const turn = Math.sign(signed(r[0])) || 1
  for (const ring of r) {
    let run = 0
    for (let i = 0; i < ring.length; i++) {
      const [ax, ay] = ring[i]
      const [bx, by] = ring[(i + 1) % ring.length]
      const len = Math.hypot(bx - ax, by - ay)
      if (len < 1e-4) continue
      const nx = ((by - ay) / len) * turn
      const ny = (-(bx - ax) / len) * turn
      const at = (x: number, y: number, z: number, u: number): number =>
        vertex(m, x, y, z, { u, v: z / WALL, sx: x + nx * FACE, sy: y + ny * FACE, sr: 0, mat, shade, nx, ny, tint })
      const a = at(ax, ay, z0, run)
      const b = at(bx, by, z0, run + len)
      const c = at(bx, by, z1, run + len)
      const d = at(ax, ay, z1, run)
      m.i.push(a, b, c, a, c, d)
      run += len
    }
  }
}

/** The flat top of a piece of ground at a height: its own drawing, or a texture. */
export function top(m: Mesh3, r: Region, z: number, o: { side?: SideName; shade?: number; reach?: number; tint?: Tint } = {}): void {
  const flat = r.flat(2)
  const holes: number[] = []
  let n = 0
  for (const ring of r.slice(0, -1)) holes.push((n += ring.length))
  const mat = o.side ? SIDES.indexOf(o.side) : -1
  const first = m.v.length / STRIDE
  for (const ring of r) for (const [x, y] of ring) vertex(m, x, y, z, { u: x, v: o.side ? y / WALL : y, sx: x, sy: y, sr: o.reach ?? 0.42, mat, shade: o.shade ?? 1, tint: o.side && o.tint })
  for (const i of earcut(flat, holes)) m.i.push(first + i)
}

const block = (m: Mesh3, r: Region, z0: number, z1: number, side: SideName, o: { side?: SideName; shade?: number; reach?: number; tint?: Tint } = {}): void => {
  sides(m, r, z0, z1, side, o.shade, o.tint)
  top(m, r, z1, o)
}

/** A straight strip of ground, `w` wide, running `over` past both its ends. */
function strip(a: P, b: P, w: number, over = w / 2): P[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const ux = (b[0] - a[0]) / len
  const uy = (b[1] - a[1]) / len
  const [px, py] = [(-uy * w) / 2, (ux * w) / 2]
  const [x0, y0, x1, y1] = [a[0] - ux * over, a[1] - uy * over, b[0] + ux * over, b[1] + uy * over]
  return [[x0 + px, y0 + py], [x0 - px, y0 - py], [x1 - px, y1 - py], [x1 + px, y1 + py]]
}

const linePts = (sh: Line): P[] => sh.points.map((p) => { const c = corner(p); return [c.x, c.y] })

/** Points spread evenly along a line, both ends included. */
function posts(line: P[], step: number): P[] {
  const out: P[] = []
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

/** The teeth of a battlement: its two edges stand higher than the walk between them. */
export function merlons(line: P[]): P[][] {
  const at = posts(line, 0.32)
  return at.slice(1).flatMap((b, i) => (i % 2 || Math.hypot(b[0] - at[i][0], b[1] - at[i][1]) < 0.1 ? [] : [strip(at[i], b, 0.34, 0)]))
}

/** A broken wall: short lengths of uneven height, some gone altogether. */
export function stumps(line: P[], w: number): [P[], number][] {
  const at = posts(line, 0.42)
  return at.slice(1).flatMap((b, i): [P[], number][] => {
    const a = at[i]
    const k = Math.abs(Math.sin(a[0] * 12.9898 + a[1] * 78.233) * 43758.5453) % 1
    return k < 0.14 ? [] : [[strip(a, b, w * (0.8 + k * 0.4), 0.02), 0.14 + Math.round(k * 5) * 0.09]]
  })
}

const square = ([x, y]: P, s: number): Region => [[[x - s, y - s], [x + s, y - s], [x + s, y + s], [x - s, y + s]]]

/** The outline of an area, in squares. */
export function outlineOf(sh: Area): P[] {
  if (sh.type === 'rect') {
    const a = parseCell(sh.from)
    const b = parseCell(sh.to)
    const [x0, y0] = [Math.min(a.col, b.col), Math.min(a.row, b.row)]
    const [x1, y1] = [Math.max(a.col, b.col) + 1, Math.max(a.row, b.row) + 1]
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
  }
  if (sh.type === 'circle') {
    const c = parseCell(sh.center)
    return Array.from({ length: 40 }, (_, i) => [c.col + 0.5 + Math.cos((i / 40) * Math.PI * 2) * sh.radius, c.row + 0.5 + Math.sin((i / 40) * Math.PI * 2) * sh.radius])
  }
  return sh.points.map((p) => { const c = corner(p); return [c.x, c.y] })
}

export const isArea = (s: Shape): s is Area => s.type === 'rect' || s.type === 'circle' || s.type === 'polygon'

/** Drawn height of something with a height in feet. */
const tall = (feet: number | undefined, else_: number): number => (feet === undefined || !Number.isFinite(feet) ? else_ : Math.max(0.12, Math.min(TALLEST, feet * FEET)))

const lineStyle = (sh: Line): NonNullable<Line['style']> => sh.style ?? ((sh.kind ?? 'wall') === 'wall' ? 'wall' : 'rope')

/** A wall people can't see over: the thick sort, which may stand on the edge of a room. */
export function fullWall(sh: Shape): sh is Line {
  return sh.type === 'line' && (sh.kind ?? 'wall') === 'wall' && !seenOver(sh) && ['wall', 'timber', 'rough', 'logs', 'battlement'].includes(lineStyle(sh))
}

const WOODEN = new Set(['wood', 'planks', 'timber'])

function sideOf(sh: Line): SideName {
  const s = lineStyle(sh)
  if (s === 'logs') return 'cabin'
  if (s === 'canvas' || s === 'hedge' || s === 'palisade') return s === 'canvas' ? 'canvas' : s === 'hedge' ? 'leaves' : 'logs'
  if (s === 'wall' && fillName(sh.fill) === 'rock') return 'stone'
  if (s !== 'timber' && s !== 'rough' && s !== 'cliff') return sideOfFill(sh.fill) ?? (sh.fill === 'timber' ? 'boards' : 'stone')
  if (['brick', 'boards'].includes(sideOfFill(sh.fill) ?? '')) return sideOfFill(sh.fill)!
  return s === 'timber' ? 'timber' : 'rock'
}

/** The gap a door or a window makes in its wall. */
function doorway(o: Opening, thick: number): P[] {
  const at = frame(o)
  const [a, b, v] = [JAMB, spanOf(o) - JAMB, thick / 2]
  return [at(a, -v), at(b, -v), at(b, v), at(a, v)]
}

// ---------------------------------------------------------------- furniture and plants

const s = stands

/** How each piece of furniture stands. What isn't here lies flat (rugs, bones, stairs, grates). */
const STANDS: Partial<Record<ObjectName, Stand>> = {
  table: s(0.4), 'round-table': s(0.4), chair: s(0.32), bench: s(0.24), bed: s(0.3), chest: s(0.34), barrel: s(0.5), crate: s(0.5),
  shelf: s(0.95), bookcase: s(1.05), counter: s(0.48), hearth: s(1.1), brazier: s(0.45), altar: s(0.45), statue: s(1.15, 'dome'),
  pillar: s(WALL), sarcophagus: s(0.42), coffin: s(0.3), well: s(0.36), 'weapon-rack': s(0.7), cage: s(0.9), anvil: s(0.36),
  rubble: s(0.16), stalagmite: s(1, 'cone'), mushrooms: s(0.16), crystals: s(0.55, 'cone'), campfire: s(0.08),
  tree: s(2.1, 'crown', { from: 0.8, trunk: 0.17 }), pine: s(2.6, 'cone', { from: 0.25, trunk: 0.14 }), 'dead-tree': s(1.7, 'sail', { from: 0.9, trunk: 0.13 }),
  bush: s(0.42, 'dome'), boulder: s(0.55, 'dome'), stone: s(0.18, 'dome'), log: s(0.24), stump: s(0.24), reeds: s(0.35), tent: s(0.95, 'ridge'),
  cart: s(0.42), stall: s(0.95, 'sail', { from: 0.9 }), haystack: s(0.8, 'dome'), grave: s(0.14), signpost: s(0.85, 'sail', { from: 0.8, trunk: 0.05 }), woodpile: s(0.4),
  fountain: s(0.36), throne: s(0.6), desk: s(0.4), rowboat: s(0.22), mast: s(2.2, 'sail', { from: 2.1, trunk: 0.14 }), 'ship-wheel': s(0.5), hatch: s(0.08),
  crane: s(1.3, 'sail', { from: 1.2, trunk: 0.09 }), 'rope-coil': s(0.14), post: s(0.5), 'lamp-post': s(1.2, 'sail', { from: 1.05, trunk: 0.05 }), cactus: s(0.6, 'dome'), dummy: s(0.8)
}

const standOf = (sh: Obj): Stand | undefined => {
  const st = (STANDS as Record<string, Stand | undefined>)[sh.what] ?? objectDef(sh.what).stand
  if (!st || sh.height === undefined || st.form === 'crown' || sh.what === 'pine' || sh.what === 'mast') return st
  const z = tall(sh.height, st.z)
  return { ...st, z, from: st.from && (st.from * z) / st.z }
}

/** Does this shape float over the ground (a tree's crown)? Then the flat map underneath leaves it out. */
export const isLifted = (sh: Shape): boolean => sh.type === 'object' && !!standOf(sh)?.from

/** Which picture this shape's top is taken from; null: it lies flat, or its top is lifted off the ground. */
export function standsAs(sh: Shape): 'wall' | 'thing' | null {
  if (sh.type === 'object') return standOf(sh) && !isLifted(sh) ? 'thing' : null
  return sh.type === 'line' || isOpening(sh) || (isArea(sh) && sh.kind === 'wall') ? 'wall' : null
}

/** The drawings reach a little past the squares they stand on. */
const MORE = 0.14

function object(out: RaisedMap, sh: Obj): void {
  const st = standOf(sh)
  if (!st) return
  const b = objectBox(sh)
  const lifted = !!st.from
  const m = lifted ? out.crowns : out.things
  const [cos, sin] = [Math.cos(b.rot), Math.sin(b.rot)]
  const at = (x: number, y: number): P => [b.cx + x * cos - y * sin, b.cy + x * sin + y * cos]
  const [w, h] = [b.w / 2 + MORE, b.h / 2 + MORE]
  // What blocks sight is dark inside for the lamps: its light is read round it.
  const reach = objectDef(sh.what).blocks === 'none' ? 0.12 : Math.max(b.w, b.h) / 2 + 0.12
  const z0 = st.from ?? 0
  // A slice for every bit of height, thin enough to melt together.
  const n = st.form === 'sail' ? 2 : Math.max(3, Math.ceil((st.z - z0) / 0.065))
  const small = Math.min(b.w, b.h)
  if (st.trunk) {
    const r = Math.max(0.05, st.trunk * (small > 1 ? small / 2 : 1))
    const ring: P[] = Array.from({ length: 9 }, (_, i) => [b.cx + Math.cos((i / 9) * Math.PI * 2) * r, b.cy + Math.sin((i / 9) * Math.PI * 2) * r])
    sides(out.things, [ring], 0, st.form === 'crown' ? z0 + 0.3 : st.z * 0.96, 'boards', 0.8)
  } else if (sh.what === 'stall') for (const c of [at(-b.w / 2 + 0.08, -b.h / 2 + 0.08), at(b.w / 2 - 0.08, -b.h / 2 + 0.08), at(b.w / 2 - 0.08, b.h / 2 - 0.08), at(-b.w / 2 + 0.08, b.h / 2 - 0.08)]) sides(out.things, square(c, 0.04), 0, z0, 'boards')
  for (let k = lifted ? 0 : 1; k <= n; k++) {
    const t = k / n
    const z = z0 + (st.z - z0) * t
    let [kx, ky, cut] = [1, 1, 0]
    if (st.form === 'dome') cut = Math.sqrt(1 - (t * 0.93) ** 2) * 1.02
    else if (st.form === 'cone') cut = 1.04 - t * 0.92
    else if (st.form === 'ridge') [kx, ky] = b.w <= b.h * 1.05 ? [1 - t * 0.96, 1] : [1, 1 - t * 0.96]
    else if (st.form === 'crown') cut = 1.1 * Math.sqrt(1 - ((t - 0.25) / 0.78) ** 2)
    const last = k === n
    const shade = last && st.form === 'solid' ? 1 : st.form === 'solid' ? 0.42 + 0.3 * t : 0.6 + 0.42 * t
    const four = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const [x, y] = at(i * w * kx, j * h * ky)
      // The colour of a side is taken from further in, past the ink outline.
      const deep = last || st.form !== 'solid' ? 1 : 0.8
      const [iu, iv] = at(i * w * kx * deep, j * h * ky * deep)
      return vertex(m, x, y, z, { u: x, v: y, iu, iv, sx: x, sy: y, sr: reach, mat: -1, shade, cx: (i * w * 2) / b.w, cy: (j * h * 2) / b.h, cut })
    })
    m.i.push(four[0], four[1], four[2], four[0], four[2], four[3])
  }
}

// ---------------------------------------------------------------- the whole floor

export interface RaiseInput {
  grid: { cols: number; rows: number }
  background?: string
  map: Shape[]
}

const DUG = new Set(['rock', 'stone', 'earth', 'brick', 'cliffrock'])
/** Could a dungeon or a cave be cut out of this? */
export const dugOut = (fill: string): boolean => DUG.has(fillName(fill)) || stuffOf(fill)?.is === 'rock' || (stuffOf(fill)?.is === 'laid' && stuffOf(fill)?.side === 'stone')

/** Everything people can stand on or fall into: the rest of a dug-out map is solid rock. */
const openGround = (map: Shape[]): Region[] => joined(map.filter((sh): sh is Area => isArea(sh) && sh.kind !== 'wall' && sh.kind !== 'prop').map(outlineOf))

/**
 * The solid ground round the rooms of a dungeon or a cave, when that is what this map is: a dark or rocky background,
 * floors with walls round most of them, and nothing that matters outside. Null: it is open ground.
 */
export function solidRock(input: RaiseInput): Region[] | null {
  const bg = input.background
  if (bg !== undefined && !dugOut(bg) && !bg.startsWith('#')) return null
  if (bg?.startsWith('#') && parseInt(bg.slice(1, 3), 16) + parseInt(bg.slice(3, 5), 16) + parseInt(bg.slice(5, 7), 16) > 240) return null
  const floors = openGround(input.map)
  if (!floors.length) return null
  const walls = input.map.filter(fullWall).map(linePts)
  if (!walls.length) return null
  const nearWall = (x: number, y: number): boolean =>
    walls.some((line) => line.some((b, i) => {
      if (!i) return false
      const a = line[i - 1]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) < 0.35
    }))
  let [n, walled] = [0, 0]
  const { cols, rows } = input.grid
  for (const r of floors)
    for (const ring of r)
      for (const [x, y] of posts([...ring, ring[0]], 0.7)) {
        if (x < 0.1 || y < 0.1 || x > cols - 0.1 || y > rows - 0.1) continue
        n++
        if (nearWall(x, y)) walled++
      }
  if (!n || walled / n < 0.75) return null
  const onFloor = (x: number, y: number): boolean => input.map.some((sh) => isArea(sh) && sh.kind !== 'wall' && sh.kind !== 'prop' && areaHas(sh, x, y))
  // A thing standing out there says it is ground after all.
  for (const sh of input.map) {
    if (sh.type !== 'object' && sh.type !== 'light') continue
    const c = sh.type === 'object' ? objectBox(sh) : { cx: parseCell(sh.cell).col + 0.5, cy: parseCell(sh.cell).row + 0.5 }
    if (![[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].some(([x, y]) => onFloor(c.cx + x, c.cy + y))) return null
  }
  return cutOut([[[-0.4, -0.4], [cols + 0.4, -0.4], [cols + 0.4, rows + 0.4], [-0.4, rows + 0.4]]], floors.flat())
}

/** Raise one floor of a map. A shape with a mistake in it is left out, as on the flat map. */
export function raiseMap(input: RaiseInput): RaisedMap {
  const out: RaisedMap = { rock: mesh3(), walls: mesh3(), things: mesh3(), crowns: mesh3() }
  const tryIt = (f: () => void): void => {
    try {
      f()
    } catch {
      // drawn flat, or not at all
    }
  }
  const doors = input.map.filter(isOpening)
  // Walls of one kind and height are joined into one piece, with the doorways cut out.
  const kinds = new Map<string, { h: number; side: SideName; parts: P[][]; rough: boolean; tint?: Tint }>()
  const add = (side: SideName, h: number, parts: P[][], rough = false, fill?: string): void => {
    const tint = tintOf(fill, side)
    const key = `${side}:${h.toFixed(2)}:${rough}:${tint ?? ''}`
    const k = kinds.get(key) ?? { h, side, parts: [], rough, tint }
    k.parts.push(...parts)
    kinds.set(key, k)
  }
  for (const sh of input.map)
    tryIt(() => {
      if (isArea(sh) && sh.kind === 'wall') return add(fillName(sh.fill) === 'stone' ? 'rock' : (sideOfFill(sh.fill) ?? (sh.fill === 'timber' ? 'boards' : 'stone')), tall(sh.height, WALL), [outlineOf(sh)], false, sh.fill)
      if (sh.type === 'object') return object(out, sh)
      if (sh.type !== 'line') return
      const line = linePts(sh)
      if (line.length < 2) return
      const W = sh.width ?? 0.2
      const style = lineStyle(sh)
      const segs = (w: number): P[][] => line.slice(1).map((b, i) => strip(line[i], b, w))
      switch (style) {
        case 'wall':
        case 'timber':
          return seenOver(sh) ? add(sideOf(sh), tall(sh.height, 0.38), segs(Math.max(0.2, Math.min(0.4, W))), false, sh.fill) : add(sideOf(sh), tall(sh.height, WALL), segs(W), false, sh.fill)
        case 'rough':
          return add('rock', tall(sh.height, WALL), seenOver(sh) ? segs(0.24) : band(line, W * 1.6), true, sh.fill ?? (input.background && !input.background.startsWith('#') && dugOut(input.background) ? input.background : undefined))
        case 'cliff':
          return add('rock', 0.42, band(line, W * 1.3), true, sh.fill)
        case 'hedge':
          return add('leaves', tall(sh.height, 0.72), band(line, W * 1.25), true, sh.fill)
        case 'palisade':
          return add('logs', tall(sh.height, 1.05), band(line, W * 1.15), true, sh.fill)
        case 'logs':
          return add('cabin', tall(sh.height, WALL), segs(Math.max(W, 0.26)), false, sh.fill)
        case 'canvas':
          return add('canvas', tall(sh.height, 0.95), segs(0.1), false, sh.fill)
        case 'drystone':
          return add('rock', tall(sh.height, 0.4), band(line, Math.max(W, 0.26)), true, sh.fill)
        case 'battlement': {
          const h = tall(sh.height, WALL)
          add(sideOf(sh), h, segs(Math.max(W, 0.3)), false, sh.fill)
          for (const p of merlons(line)) add(sideOf(sh), h + 0.2, [p], true, sh.fill)
          return
        }
        case 'ruined':
          for (const [p, h] of stumps(line, Math.max(W, 0.24))) add(sideOf(sh), h, [p], true, sh.fill)
          return
        case 'iron-fence': {
          const h = tall(sh.height, 0.62)
          const tint = tintOf(sh.fill, 'iron')
          for (const p of posts(line, 0.2)) block(out.walls, square(p, 0.022), 0, h, 'iron', { side: 'iron', shade: 0.7, tint })
          for (const p of posts(line, 2)) block(out.walls, square(p, 0.06), 0, h + 0.05, 'iron', { side: 'iron', shade: 0.8, tint })
          for (const z of [0.2, 0.88]) for (const r of joined(line.slice(1).map((b, i) => strip(line[i], b, 0.045, 0)))) block(out.walls, r, h * z - 0.04, h * z, 'iron', { side: 'iron', shade: 0.75, tint })
          return
        }
        case 'chain': {
          for (const p of posts(line, 1.5)) block(out.walls, square(p, 0.05), 0, 0.42, 'iron', { side: 'iron', shade: 0.8 })
          for (const r of joined(line.slice(1).map((b, i) => strip(line[i], b, 0.06, 0)))) block(out.walls, r, 0.28, 0.32, 'iron', { side: 'iron', shade: 0.9 })
          return
        }
        case 'railing':
          if (W >= 0.3) return add('boards', tall(sh.height, 0.36), band(line, W), true)
          for (const p of posts(line, 0.5)) sides(out.walls, square(p, 0.045), 0, 0.3, 'boards', 0.8)
          for (const r of joined(line.slice(1).map((b, i) => strip(line[i], b, 0.1, 0.05)))) block(out.walls, r, 0.28, tall(sh.height, 0.36), 'boards')
          return
        case 'fence': {
          const h = tall(sh.height, 0.42)
          for (const p of posts(line, 0.5)) block(out.walls, square(p, 0.055), 0, h + 0.05, 'boards', { side: 'boards', shade: 1.15 })
          for (const z of [0.42, 0.84]) for (const r of joined(line.slice(1).map((b, i) => strip(line[i], b, 0.05, 0)))) block(out.walls, r, h * z - 0.05, h * z, 'boards', { side: 'boards', shade: 1.2 })
          return
        }
        default:
          for (const p of posts(line, 1.5)) block(out.walls, square(p, 0.05), 0, 0.42, 'boards', { side: 'boards' })
          for (const r of joined(line.slice(1).map((b, i) => strip(line[i], b, 0.05, 0)))) block(out.walls, r, 0.32, 0.36, 'thatch', { side: 'thatch' })
      }
    })
  const gaps = doors.flatMap((d) => {
    try {
      return [doorway(d, 1)]
    } catch {
      return []
    }
  })
  let rock: Region[] | null = null
  tryIt(() => (rock = solidRock(input)))
  const solid = rock as Region[] | null
  for (const k of kinds.values())
    tryIt(() => {
      const walls = gaps.length && !k.rough ? cutOut(k.parts, gaps) : joined(k.parts)
      for (const r of walls) block(out.walls, r, 0, k.h, k.side, { tint: k.tint })
    })
  if (solid)
    tryIt(() => {
      const inWalls = [...kinds.values()].filter((k) => k.h >= WALL - 0.01).flatMap((k) => k.parts)
      for (const r of cutOut(solid.flat(), [...inWalls, ...gaps])) if (area(r[0]) > 0.02) block(out.rock, r, 0, WALL, 'rock', { shade: 0.62, reach: 0.12, tint: input.background?.startsWith('#') ? undefined : tintOf(input.background, 'rock') })
    })
  for (const d of doors) tryIt(() => { for (const p of build(d).parts) block(out.walls, [p.p], p.z[0], p.z[1], p.side) })
  return out
}

/** How high (in squares) one floor is drawn over another. */
export const floorRise = (scene: Parameters<typeof floorHeight>[0], from: number, to: number): number => (floorHeight(scene, to) - floorHeight(scene, from)) * FEET

