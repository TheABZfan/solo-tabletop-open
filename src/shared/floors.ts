import { parseCell } from './grid'
import { areaHas } from './movement'
import { isTrapdoor, letsThrough } from './openings'
import type { Shape } from './scene'
import { objectBox } from './sight'
import { footprint, type TokenSize } from './geometry'

/**
 * Battlemaps with several floors. One scene holds them all: `scene.map` is the ground floor (level 0) and
 * `scene.floors` the ones above (1, 2...) and below (-1, -2...), square for square over each other. Every token
 * stands on one floor (`token.floor`, 0 when left out), so one fight, one initiative order and one set of rules
 * cover the whole building.
 *
 * What is open to the floor below: a `void` area, and on upper floors anywhere nothing is drawn (unless the floor
 * has a background). Cellars are dug out of the ground, so nothing drawn there is not a hole.
 *
 * `onFloor` cuts one floor out as an ordinary one-floor scene, so everything that only cares about one floor
 * (walking, auras, areas) works on that and never has to know about the others.
 */

/** Feet between floors when the GM gives no height. */
export const FLOOR_FEET = 10
export const GROUND_NAME = 'Ground floor'

export interface FloorLike {
  level: number
  name: string
  height?: number
  map: Shape[]
  background?: string
  light?: 'bright' | 'dim' | 'dark'
  /** The window's view of a floor brings that floor's own fog. */
  fog?: object
}

type Placed = { floor?: number }
/** An aura or a shape: on a square of its floor, or following a token (then it is wherever that is). */
type Following = Placed & { token?: string }

/** What the helpers need from a scene (the main process's or the window's view of it). */
export interface FlooredScene {
  grid: { cols: number; rows: number; feet?: number }
  map: Shape[]
  background?: string
  ground?: string
  floors?: FloorLike[]
  tokens: (Placed & { id?: string })[]
  auras?: Following[]
  marks?: Following[]
  fog?: object
}

/** The floor a token, aura or shape is on. */
export const floorOf = (t: Placed | null | undefined): number => t?.floor ?? 0
/** The floor an aura or a shape is on: its token's, when it follows one. */
export const floorOfArea = (s: Pick<FlooredScene, 'tokens'>, a: Following): number => floorOf(a.token ? s.tokens.find((t) => t.id === a.token) : a)
/** The field to store for a floor: nothing for the ground floor. */
export const floorField = (level: number): Placed => ({ floor: level || undefined })

/** Every level of a scene, lowest first. */
export function levelsOf(s: Pick<FlooredScene, 'floors'>): number[] {
  return [0, ...(s.floors ?? []).map((f) => f.level)].sort((a, b) => a - b)
}

export const hasFloor = (s: Pick<FlooredScene, 'floors'>, level: number): boolean => level === 0 || !!s.floors?.some((f) => f.level === level)

export function floorName(s: Pick<FlooredScene, 'floors' | 'ground'>, level: number): string {
  if (level === 0) return s.ground ?? GROUND_NAME
  return s.floors?.find((f) => f.level === level)?.name ?? `Floor ${level}`
}

/** How high a floor lies above the ground floor, in feet. */
export function floorHeight(s: Pick<FlooredScene, 'floors'>, level: number): number {
  if (level === 0) return 0
  return s.floors?.find((f) => f.level === level)?.height ?? level * FLOOR_FEET
}

/** The next floor up or down, if there is one. */
export function nextFloor(s: Pick<FlooredScene, 'floors'>, level: number, dir: 1 | -1): number | undefined {
  const all = levelsOf(s)
  return all[all.indexOf(level) + dir]
}

const cut = new WeakMap<object, Map<number, object>>()

/** One floor as an ordinary scene: its map, and only the tokens, auras and shapes on it. */
export function onFloor<S extends FlooredScene>(s: S, level: number): S {
  if (!s.floors?.length && level === 0) return s
  let all = cut.get(s)
  if (!all) cut.set(s, (all = new Map()))
  const hit = all.get(level)
  if (hit) return hit as S
  const f = s.floors?.find((x) => x.level === level)
  const areas = <T extends Following>(list: T[]): T[] => list.filter((x) => floorOfArea(s, x) === level)
  const { cols, rows } = s.grid
  // An upper floor starts out as nothing but air: what the GM draws is what there is to stand on.
  const air: Shape = { type: 'rect', from: 'A1', to: cellName(cols - 1, rows - 1), kind: 'void' }
  const map = level === 0 ? s.map : [...(level > 0 && !f?.background ? [air] : []), ...(f?.map ?? [])]
  const one = {
    ...s,
    map,
    background: level === 0 ? s.background : f?.background,
    floors: undefined,
    tokens: s.tokens.filter((x) => floorOf(x) === level),
    ...(s.auras ? { auras: areas(s.auras) } : {}),
    ...(s.marks ? { marks: areas(s.marks) } : {}),
    ...(f && 'fog' in f ? { fog: f.fog } : s.fog && f?.light ? { fog: { ...s.fog, light: f.light } } : {})
  } as S
  all.set(level, one)
  return one
}

function cellName(col: number, row: number): string {
  let s = ''
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return `${s}${row + 1}`
}

/** Points per square along each side for `openAt`: fine enough for a round gap. */
const FINE = 4
const gaps = new WeakMap<object, Map<number, (x: number, y: number) => boolean>>()

/** Is there a hole in this floor at a point (in squares), so that the floor below can be seen and fallen to? Off the map: no. */
export function openAt(s: FlooredScene, level: number, x: number, y: number): boolean {
  if (nextFloor(s, level, -1) === undefined) return false
  let all = gaps.get(s)
  if (!all) gaps.set(s, (all = new Map()))
  let test = all.get(level)
  if (!test) all.set(level, (test = gapTest(onFloor(s, level))))
  return test(x, y)
}

/** Can people see and shoot through this floor at a point: a gap, an open trapdoor or a grate? */
export function seenThrough(s: FlooredScene, level: number, x: number, y: number): boolean {
  if (openAt(s, level, x, y)) return true
  if (nextFloor(s, level, -1) === undefined) return false
  return onFloor(s, level).map.some((sh) => {
    if (!isTrapdoor(sh) || !letsThrough(sh).see) return false
    try {
      const b = objectBox(sh)
      return Math.abs(x - b.cx) < b.w / 2 && Math.abs(y - b.cy) < b.h / 2
    } catch {
      return false
    }
  })
}

function gapTest(one: FlooredScene): (x: number, y: number) => boolean {
  const { cols, rows } = one.grid
  const W = cols * FINE
  const known = new Int8Array(W * rows * FINE).fill(-1)
  const areas = one.map.filter((sh) => (sh.type === 'rect' || sh.type === 'circle' || sh.type === 'polygon') && sh.kind !== 'prop').reverse()
  if (!areas.some((a) => a.kind === 'void')) return () => false
  return (x, y) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return false
    const i = Math.floor(x * FINE)
    const j = Math.floor(y * FINE)
    const k = j * W + i
    if (known[k] < 0) {
      const px = (i + 0.5) / FINE
      const py = (j + 0.5) / FINE
      const top = areas.find((a) => {
        try {
          return areaHas(a, px, py)
        } catch {
          return false
        }
      })
      known[k] = top?.kind === 'void' ? 1 : 0
    }
    return known[k] === 1
  }
}

/** Is a whole square a hole? (Its middle decides, as for walking.) */
export const openSquare = (s: FlooredScene, level: number, c: { col: number; row: number }): boolean => openAt(s, level, c.col + 0.5, c.row + 0.5)

/** Is there a hole under every square of a token here? */
export function overGap(s: FlooredScene, level: number, t: { cell: string; size: string }): boolean {
  return footprint(parseCell(t.cell), t.size as TokenSize).every((q) => openSquare(s, level, q))
}

/** Where something let go of over a hole lands: the first floor below with ground under any of its squares, and how far that is. */
export function landing(s: FlooredScene, level: number, t: { cell: string; size: string }): { level: number; feet: number } {
  let at = level
  while (overGap(s, at, t)) {
    const down = nextFloor(s, at, -1)
    if (down === undefined) break
    at = down
  }
  return { level: at, feet: floorHeight(s, level) - floorHeight(s, at) }
}

/** The floor seen at a point when looking down from `level`: that floor, or the first one below with something there. */
export function floorSeenAt(s: FlooredScene, level: number, x: number, y: number): number {
  let at = level
  while (openAt(s, at, x, y)) {
    const down = nextFloor(s, at, -1)
    if (down === undefined) break
    at = down
  }
  return at
}

const REF = /^\s*([A-Za-z]{1,3}\s*[0-9]{1,3})\s*(?:@\s*(-?\d+))?\s*$/

/** "C4", or "C4@1" for the same square on floor 1. Null when it is neither. */
export function parseFloorCell(ref: string): { cell: string; floor?: number } | null {
  const m = REF.exec(ref)
  if (!m) return null
  return { cell: m[1].replace(/\s+/g, '').toUpperCase(), ...(m[2] !== undefined ? { floor: Number(m[2]) } : {}) }
}

/** A square as the GM reads it: "C4" on the ground floor, "C4@1" elsewhere. */
export const floorCell = (cell: string, floor: number | undefined): string => (floor ? `${cell}@${floor}` : cell)
