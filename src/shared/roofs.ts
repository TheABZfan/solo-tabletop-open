import { formatCell, parseCell } from './grid'
import { floorHeight, levelsOf, onFloor, type FlooredScene } from './floors'
import { areaHas } from './movement'
import { SIDES, WALL, fullWall, isArea, mesh3, solidRock, vertex, type Mesh3, type SideName } from './raise'
import type { MapLook, ROOFS, Shape } from './scene'
import { isOpening } from './openings'
import { objectDef } from './mapObjects'
import { fillName, sideOfFill, stuffOf } from './mapStuff'
import { corner, openingEdges, objectBox, segDistance, type Seg } from './sight'

/**
 * Which parts of a map lie under the open sky, which are houses, and the roofs over them. All of it is worked out
 * from the walls and the floors already on the map: a house is ground shut in by walls and doors with a floor
 * somebody laid (boards, flagstones), not a yard of grass or a dungeon.
 */

/** Points per square along each side. */
const FINE = 4

export type RoofKind = (typeof ROOFS)[number]

export interface Building {
  /** A square inside it: what the GM and the window call it by. */
  id: string
  /** Squares of floor, more or less. */
  size: number
  walls: SideName
  roof: RoofKind
  /** Is this point (in squares) under its roof? */
  has(x: number, y: number): boolean
  /** The points it covers, FINE to a square, row by row. */
  mask: Uint8Array
  /** Where a chimney comes out. */
  chimneys: { x: number; y: number }[]
  /** Its ways in from outside: the middle of each door, and which way is out. */
  doors: { x: number; y: number; nx: number; ny: number }[]
}

interface One {
  grid: { cols: number; rows: number }
  background?: string
  map: Shape[]
}

const OPEN_FILLS = new Set(['grass', 'dirt', 'earth', 'road', 'cobble', 'sand', 'gravel', 'snow', 'ice', 'water', 'moss', 'leaves', 'mud', 'marsh'])
const OPEN_THINGS = new Set(['tree', 'pine', 'dead-tree', 'bush', 'haystack', 'tent', 'lamp-post', 'signpost', 'mast', 'cactus', 'log'])
const openFill = (fill: string): boolean => OPEN_FILLS.has(fillName(fill)) || stuffOf(fill)?.is === 'ground'
const LAID = new Set(['planks', 'wood', 'timber', 'stone', 'flagstone', 'cobble', 'brick'])
/** Trodden earth is a floor too in a small house or a stable. */
const TRODDEN = new Set(['dirt', 'earth', 'road'])
const SMALL = 70

/** Is this map under the open sky (sun, moon and rain reach it)? A dungeon or a cave isn't; `sky` is the GM's own word. */
export function underSky(scene: One, sky?: boolean): boolean {
  if (sky !== undefined) return sky
  if (scene.background && openFill(scene.background) && scene.background !== 'earth') return true
  if (solidRock(scene)) return false
  return (scene.background !== undefined && openFill(scene.background)) || scene.map.some((sh) => (sh.type === 'object' && (OPEN_THINGS.has(sh.what) || objectDef(sh.what).outdoors)) || (sh.type === 'line' && sh.style === 'cliff'))
}

const known = new WeakMap<Shape[], Building[]>()
/** The same map comes to the window anew with every change at the table: the last few are remembered by what they say. */
const lately = new Map<string, Building[]>()

/** The houses on one floor of a map. */
export function buildingsOn(scene: One): Building[] {
  const hit = known.get(scene.map)
  if (hit) return hit
  const key = JSON.stringify([scene.grid, scene.background, scene.map])
  let out = lately.get(key)
  if (!out) {
    try {
      out = find(scene)
    } catch {
      // a map with a mistake in it has no roofs
      out = []
    }
    lately.set(key, out)
    if (lately.size > 12) lately.delete(lately.keys().next().value!)
  }
  known.set(scene.map, out)
  return out
}

function wallSegs(map: Shape[]): { seg: Seg; style: SideName }[] {
  const out: { seg: Seg; style: SideName }[] = []
  for (const sh of map) {
    try {
      if (fullWall(sh)) {
        const pts = sh.points.map(corner)
        const made = sideOfFill(sh.fill)
        const style: SideName = made === 'brick' ? 'brick' : sh.style === 'logs' ? 'cabin' : made === 'boards' || made === 'plaster' ? made : sh.style === 'timber' ? 'timber' : sh.style === 'rough' ? 'rock' : 'stone'
        for (let i = 1; i < pts.length; i++) out.push({ seg: { a: pts[i - 1], b: pts[i] }, style })
      } else if (isOpening(sh)) for (const seg of openingEdges(sh)) out.push({ seg, style: 'boards' })
    } catch {
      // a bad shape is no wall
    }
  }
  return out
}

function find(scene: One): Building[] {
  const { cols, rows } = scene.grid
  const [W, H] = [cols * FINE, rows * FINE]
  const walls = wallSegs(scene.map)
  if (walls.length < 3) return []
  const mid = (k: number): number => (k + 0.5) / FINE
  // 1: a wall runs here. 2: outside. 3: a room.
  const kind = new Uint8Array(W * H)
  const near = 0.17
  for (const { seg } of walls) {
    const x0 = Math.max(0, Math.floor((Math.min(seg.a.x, seg.b.x) - near) * FINE))
    const x1 = Math.min(W - 1, Math.ceil((Math.max(seg.a.x, seg.b.x) + near) * FINE))
    const y0 = Math.max(0, Math.floor((Math.min(seg.a.y, seg.b.y) - near) * FINE))
    const y1 = Math.min(H - 1, Math.ceil((Math.max(seg.a.y, seg.b.y) + near) * FINE))
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (segDistance({ x: mid(i), y: mid(j) }, seg) <= near) kind[j * W + i] = 1
  }
  const solids = scene.map.filter((sh) => isArea(sh) && sh.kind === 'wall')
  if (solids.length) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (solids.some((sh) => areaHas(sh, mid(i), mid(j)))) kind[j * W + i] = 1
  const spread = (from: number[], mark: number): number[] => {
    const all: number[] = []
    const todo = from.filter((k) => !kind[k] && (kind[k] = mark))
    while (todo.length) {
      const k = todo.pop()!
      all.push(k)
      const i = k % W
      for (const n of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && !kind[n]) {
        kind[n] = mark
        todo.push(n)
      }
    }
    return all
  }
  const edge: number[] = []
  for (let i = 0; i < W; i++) edge.push(i, (H - 1) * W + i)
  for (let j = 0; j < H; j++) edge.push(j * W, j * W + W - 1)
  spread(edge, 2)
  const areas = scene.map.filter((sh) => isArea(sh) && sh.kind !== 'prop' && sh.kind !== 'wall').reverse()
  const ground = (x: number, y: number): { kind?: string; fill?: string } | undefined => areas.find((a) => areaHas(a, x, y))
  const room = new Uint8Array(W * H)
  for (let k = 0; k < W * H; k++) {
    if (kind[k]) continue
    const cells = spread([k], 3)
    // What most of it is floored with.
    let [laid, trodden, n] = [0, 0, 0]
    for (let q = 0; q < cells.length; q += Math.max(1, Math.floor(cells.length / 60))) {
      const g = ground(mid(cells[q] % W), mid(Math.floor(cells[q] / W)))
      n++
      const fill = g ? (g.fill ?? (g.kind === 'floor' || !g.kind ? 'flagstone' : '')) : (scene.background ?? '')
      if (g?.kind === 'void') laid++
      else if (LAID.has(fillName(fill)) || stuffOf(fill)?.is === 'laid' || (g && fill.startsWith('#'))) laid++
      else if (g && TRODDEN.has(fill)) trodden++
    }
    if (laid / n > 0.5 || ((laid + trodden) / n > 0.6 && cells.length / FINE ** 2 <= SMALL)) for (const c of cells) room[c] = 1
  }
  // Rooms with their half of the walls round them; rooms that share a wall are one house.
  const cover = room.slice()
  for (let step = 0; step < 2; step++) {
    const now = cover.slice()
    for (let k = 0; k < W * H; k++) {
      if (now[k] || kind[k] !== 1) continue
      const i = k % W
      const j = Math.floor(k / W)
      search: for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (i + di >= 0 && i + di < W && j + dj >= 0 && j + dj < H && now[k + dj * W + di]) {
        cover[k] = 1
        break search
      }
    }
  }
  const out: Building[] = []
  const left = cover.slice()
  for (let k = 0; k < W * H; k++) {
    if (!left[k]) continue
    const mask = new Uint8Array(W * H)
    const todo = [k]
    left[k] = 0
    let first = -1
    let inside = 0
    while (todo.length) {
      const c = todo.pop()!
      mask[c] = 1
      if (room[c]) {
        inside++
        if (first < 0 || c < first) first = c
      }
      const i = c % W
      for (const n of [i ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < W * H && left[n]) {
        left[n] = 0
        todo.push(n)
      }
    }
    const size = inside / FINE ** 2
    if (size < 3) continue
    const has = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < cols && y < rows && mask[Math.floor(y * FINE) * W + Math.floor(x * FINE)] === 1
    const count = new Map<SideName, number>()
    for (const w of walls) if (w.style !== 'boards' && has((w.seg.a.x + w.seg.b.x) / 2 + 0.01, (w.seg.a.y + w.seg.b.y) / 2 + 0.01)) count.set(w.style, (count.get(w.style) ?? 0) + Math.hypot(w.seg.b.x - w.seg.a.x, w.seg.b.y - w.seg.a.y))
    const style = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'stone'
    const id = formatCell({ col: Math.floor((first % W) / FINE), row: Math.floor(first / W / FINE) })
    const luck = (first * 7919) % 100
    const chimneys = scene.map.flatMap((sh) => {
      if (sh.type !== 'object' || sh.what !== 'hearth') return []
      const b = objectBox(sh)
      return has(b.cx, b.cy) ? [{ x: b.cx, y: b.cy }] : []
    })
    const doors = scene.map.flatMap((sh) => {
      if (sh.type !== 'door') return []
      const edges = openingEdges(sh)
      const [a, b] = [edges[0].a, edges[edges.length - 1].b]
      const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2]
      const [nx, ny] = a.y === b.y ? [0, 1] : [1, 0]
      const [one, other] = [has(x + nx * 0.6, y + ny * 0.6), has(x - nx * 0.6, y - ny * 0.6)]
      return one === other ? [] : [{ x, y, nx: one ? -nx : nx, ny: one ? -ny : ny }]
    })
    out.push({ id, size, walls: style, roof: style === 'timber' ? (size < 34 && luck < 60 ? 'thatch' : 'shingle') : style === 'brick' ? 'tile' : 'slate', has, mask, chimneys, doors })
  }
  return out
}

/** The house a square lies in, if any. */
export function buildingAt(scene: One, cell: string): Building | undefined {
  const c = parseCell(cell.split('@')[0])
  return buildingsOn(scene).find((b) => b.has(c.col + 0.5, c.row + 0.5))
}

/** The highest floor that stands over a house (its own floor when nothing does): that is where its roof sits. */
export function topFloorOf(scene: FlooredScene, level: number, b: Building): number {
  let best = level
  const { cols, rows } = scene.grid
  for (const l of levelsOf(scene)) {
    if (l <= level) continue
    const above = buildingsOn(onFloor(scene, l))
    let [n, over] = [0, 0]
    for (let y = 0.5; y < rows; y++) for (let x = 0.5; x < cols; x++) if (b.has(x, y)) {
      n++
      if (above.some((a) => a.has(x, y))) over++
    }
    if (n && over / n > 0.4) best = l
  }
  return best
}

/** How far from a spot they know a roof still shows, in squares. */
export const SEEN_FROM = 5

/** With the fog on, a house shows (as a roof) once a spot near it is known. */
export function houseShows(scene: One & { fog?: { cells: string[] } }, b: Building): boolean {
  if (!scene.fog) return true
  const { cells } = scene.fog
  const seen = (x: number, y: number): boolean => !'.D'.includes(cells[y]?.[x] ?? '.')
  const { cols, rows } = scene.grid
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!b.has(x + 0.5, y + 0.5)) continue
      for (let j = -SEEN_FROM; j <= SEEN_FROM; j++) for (let i = -SEEN_FROM; i <= SEEN_FROM; i++) if (Math.hypot(i, j) <= SEEN_FROM && seen(x + i, y + j)) return true
    }
  return false
}

/** Somebody puts a roof on or takes it off: every roof on the map (no `cell`), or the house over one square. */
export function turnRoof(scene: FlooredScene & One, look: MapLook | undefined, on: boolean, cell?: string): MapLook {
  const now = look ?? {}
  if (!cell) return { ...now, roofs: on ? 'on' : 'off', open: undefined }
  const one = onFloor(scene, Number(cell.split('@')[1] ?? 0) || 0)
  const house = buildingAt(one, cell)
  if (!house) return now
  const same = (c: string): boolean => {
    try {
      return buildingAt(one, c)?.id === house.id
    } catch {
      return false
    }
  }
  // With every roof off, putting one back leaves the others off.
  const open = now.roofs === 'off' ? buildingsOn(one).map((b) => b.id) : (now.open ?? [])
  const rest = open.filter((c) => !same(c))
  const next = on ? rest : [...rest, house.id]
  return { ...now, roofs: 'on', open: next.length ? next.slice(-60) : undefined }
}

/** The little roof over a door hangs this high. */
export const PORCH = WALL * 0.66

/** How steep a roof is, and how high its ridge may stand over the walls. */
const PITCH = 0.62
const RIDGE = 1.7
/** The low wall round a flat roof. */
const LIP = 0.22

/**
 * The roof over a house: sloping in from every wall to a ridge, with its eaves a little out over the walls, chimneys
 * where there are hearths, and under it the outer walls of any floors above. `base`: how high the walls it sits on
 * stand over the floor they look at, in squares, without the wall itself.
 */
export function roofMesh(grid: { cols: number; rows: number }, b: Building, base: number, kind: RoofKind = b.roof): Mesh3 {
  const m = mesh3()
  const [W, H] = [grid.cols * FINE, grid.rows * FINE]
  const at = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < W && j < H && b.mask[j * W + i] === 1
  // How far each corner point lies in from the edge, in steps.
  const V = W + 1
  const deep = new Int32Array(V * (H + 1)).fill(-1)
  let ring: number[] = []
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
    const around = [at(i - 1, j - 1), at(i, j - 1), at(i - 1, j), at(i, j)]
    if (around.every(Boolean)) continue
    deep[j * V + i] = 0
    if (around.some(Boolean)) ring.push(j * V + i)
  }
  let most = 0
  for (let d = 1; ring.length; d++) {
    const next: number[] = []
    for (const k of ring) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const n = k + dj * V + di
      if (n >= 0 && n < deep.length && deep[n] < 0) {
        deep[n] = d
        next.push(n)
        most = d
      }
    }
    ring = next
  }
  const eave = base + WALL
  const flat = kind === 'flat'
  const pitch = flat ? 0 : Math.min(PITCH, RIDGE / Math.max(1, most / FINE)) / FINE
  const mat = SIDES.indexOf(flat ? (b.walls === 'plaster' || b.walls === 'brick' ? b.walls : 'stone') : kind)
  const z = (i: number, j: number): number => eave + deep[j * V + i] * pitch
  const corners = new Map<number, number>()
  const point = (i: number, j: number): number => {
    const k = j * V + i
    let n = corners.get(k)
    if (n === undefined) corners.set(k, (n = vertex(m, i / FINE, j / FINE, z(i, j), { u: i / FINE, v: j / FINE, iu: deep[k] / FINE, iv: 0, sx: i / FINE, sy: j / FINE, sr: 0, mat, shade: 1 })))
    return n
  }
  const wall = SIDES.indexOf(b.walls)
  const board = SIDES.indexOf('boards')
  const upright = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, lo: number, hi: number, side: number, shade: number): void => {
    const q = [[x0, y0, lo], [x1, y1, lo], [x1, y1, hi], [x0, y0, hi]].map(([x, y, h], i) => vertex(m, x, y, h, { u: i === 0 || i === 3 ? x0 + y0 : x1 + y1, v: h / WALL, sx: x, sy: y, sr: 0, mat: side, shade, nx, ny }))
    m.i.push(q[0], q[1], q[2], q[0], q[2], q[3])
  }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      if (!at(i, j)) continue
      const [a, c, d, e] = [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)]
      // Along the fold, so ridges and valleys come out straight.
      if (Math.abs(z(i, j) - z(i + 1, j + 1)) > Math.abs(z(i + 1, j) - z(i, j + 1))) m.i.push(a, c, d, a, d, e)
      else m.i.push(a, c, e, c, d, e)
      for (const [di, dj, x0, y0, x1, y1] of [[0, -1, i, j, i + 1, j], [1, 0, i + 1, j, i + 1, j + 1], [0, 1, i + 1, j + 1, i, j + 1], [-1, 0, i, j + 1, i, j]]) {
        if (at(i + di, j + dj)) continue
        const p = [x0 / FINE, y0 / FINE, x1 / FINE, y1 / FINE] as const
        upright(...p, di, dj, eave - 0.1, eave + (flat ? LIP : 0), flat ? wall : board, flat ? 0.95 : 0.6)
        // A flat roof has a low wall round it: its inner face and its top.
        if (flat) {
          const q = [p[0] - di * 0.2, p[1] - dj * 0.2, p[2] - di * 0.2, p[3] - dj * 0.2] as const
          upright(...q, -di, -dj, eave, eave + LIP, wall, 0.7)
          const top = [[p[0], p[1]], [p[2], p[3]], [q[2], q[3]], [q[0], q[1]]].map(([x, y], k) => vertex(m, x, y, eave + LIP, { u: x + y, v: k < 2 ? 0 : 0.2, sx: x, sy: y, sr: 0, mat: wall, shade: 1.2 }))
          m.i.push(top[0], top[1], top[2], top[0], top[2], top[3])
        }
        const inset = [p[0] - di * 0.1, p[1] - dj * 0.1, p[2] - di * 0.1, p[3] - dj * 0.1] as const
        if (base > 0) upright(...inset, di, dj, WALL * 0.98, eave, wall, 1)
      }
    }
  // A little boarded roof over each door, so the way in shows from above.
  for (const d of b.doors) {
    const [hi, lo, out, half] = [WALL * 0.94, PORCH, 0.8, 0.62]
    const [px, py] = [-d.ny, d.nx]
    const spot = (along: number, away: number): [number, number] => [d.x + px * along + d.nx * away, d.y + py * along + d.ny * away]
    const q = ([[-half, 0.05, hi], [half, 0.05, hi], [half, out, lo], [-half, out, lo]] as const).map(([along, away, h]) => {
      const [x, y] = spot(along, away)
      return vertex(m, x, y, h, { u: along, v: away, iu: away, iv: 0, sx: x, sy: y, sr: 0, mat: board, shade: 1.25 })
    })
    m.i.push(q[0], q[1], q[2], q[0], q[2], q[3])
    upright(...spot(-half, out), ...spot(half, out), d.nx, d.ny, lo - 0.09, lo, board, 0.7)
    for (const s of [-half, half]) upright(...spot(s, out), ...spot(s, 0.05), px * Math.sign(s), py * Math.sign(s), lo - 0.09, lo, board, 0.7)
  }
  for (const c of b.chimneys) {
    const [s, lo, hi] = [0.24, eave, eave + most * pitch * 0.5 + 0.75]
    upright(c.x - s, c.y - s, c.x + s, c.y - s, 0, -1, lo, hi, SIDES.indexOf('stone'), 0.9)
    upright(c.x + s, c.y - s, c.x + s, c.y + s, 1, 0, lo, hi, SIDES.indexOf('stone'), 0.9)
    upright(c.x + s, c.y + s, c.x - s, c.y + s, 0, 1, lo, hi, SIDES.indexOf('stone'), 0.9)
    upright(c.x - s, c.y + s, c.x - s, c.y - s, -1, 0, lo, hi, SIDES.indexOf('stone'), 0.9)
    // Its top: a rim of stone round a dark flue.
    for (const [r, h, side, shade] of [[s, hi, SIDES.indexOf('stone'), 1.15], [s * 0.6, hi + 0.005, SIDES.indexOf('boards'), 0.12]]) {
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([dx, dy]) => vertex(m, c.x + dx * r, c.y + dy * r, h, { u: c.x + dx * r, v: 0.5 + dy * r, sx: c.x, sy: c.y, sr: 0, mat: side, shade }))
      m.i.push(q[0], q[1], q[2], q[0], q[2], q[3])
    }
  }
  return m
}

/** Feet between a floor and the walls a house's roof sits on. */
export const roofBaseFeet = (scene: FlooredScene, level: number, b: Building): number => floorHeight(scene, topFloorOf(scene, level, b)) - floorHeight(scene, level)
