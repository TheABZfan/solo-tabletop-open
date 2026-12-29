/**
 * The floors above a planned building's ground floor: the same walls again, the private rooms as bedrooms, studies or
 * stores, and round the big room below a gallery with a rail, so a fight in the common room can be seen (and shot
 * into) from upstairs. Each flight of stairs takes the same squares on both of its floors.
 */
import { formatCell } from '../grid'
import type { Shape } from '../scene'
import { CellGrid, emitIndoor, inRoom, SOLID, type Room, type Side } from './cells'
import { furnish, lightRoom, PURPOSES, type Purpose } from './dressing'
import { STONE, type BuildingKind } from './plans'
import type { Rng } from './rng'

const DIR: Record<Side, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }

export interface Storey {
  level: number
  name: string
  map: Shape[]
  rooms: Room[]
  g: CellGrid
  /** The flight down to the floor below, and the one going on up. */
  stairs: Flight[]
}
export interface Flight {
  cell: string
  up: boolean
  /** The floor it goes to. */
  floor: number
}

/** Kinds whose big room is open to the roof, with a gallery round it. */
const GALLERY = new Set<BuildingKind>(['inn', 'temple', 'keep', 'manor', 'warehouse', 'stable', 'barracks', 'library', 'theatre', 'guildhall'])

const from = (kind: string, ...names: string[]): Purpose[] => names.map((n) => PURPOSES[kind].find((p) => p.name === n)!).filter(Boolean)
const ABOVE: Partial<Record<BuildingKind, Purpose[]>> = {
  inn: from('inn', 'guest room', 'guest room', "innkeeper's room", 'guest room', 'private dining room'),
  temple: from('temple', "priest's cell", 'library', "priest's cell", 'refectory'),
  keep: from('keep', "lord's chamber", 'barracks room', 'armoury', "steward's room", 'guard room'),
  manor: from('manor', 'bedchamber', 'study', 'bedchamber', "servants' room", 'music room'),
  warehouse: from('warehouse', "clerk's office", 'strongroom', "watchman's room"),
  tower: from('tower', 'library', 'laboratory', 'summoning room', 'bedchamber'),
  prison: from('prison', 'cell', 'cell', 'guard room', 'cell'),
  library: from('library', 'reading room', 'copying room', 'map room', "librarian's study"),
  theatre: from('theatre', 'private box', 'private box', 'dressing room'),
  guildhall: from('guildhall', "guildmaster's office", 'records room', 'meeting room', 'store'),
  barracks: from('barracks', "captain's room", 'store', 'armoury')
}
const HOMELY = from('house', 'bedroom', 'bedroom', 'workshop')
const item = (what: Purpose['items'][number]['what'], place: 'wall' | 'any', lo: number, hi: number): Purpose['items'][number] => ({ what, place, n: [lo, hi] })
const WALKWAY: Purpose = { name: 'gallery', items: [item('bench', 'wall', 1, 2), item('chest', 'wall', 0, 1), item('barrel', 'wall', 0, 2)], light: 'candles' }
const LANDING: Purpose = { name: 'landing', items: [item('chest', 'wall', 1, 1), item('chair', 'any', 1, 2), item('shelf', 'wall', 0, 1)], light: 'candles' }
const LOFT: Purpose = { name: 'loft', items: [item('crate', 'any', 2, 5), item('chest', 'wall', 1, 2), item('cobwebs', 'wall', 1, 2)], light: 'none' }

const size = (r: Room): number => (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)

/** Two squares along a wall of a room for a flight of stairs, clear of doors. */
function flight(g: CellGrid, r: Room, rng: Rng, ring: ((x: number, y: number) => boolean) | null, taken: Set<number>, away: { x: number; y: number } | null): { squares: number[]; shape: { cell: string; rotate?: number } } | null {
  const free = (x: number, y: number): boolean => {
    const i = g.idx(x, y)
    return g.inside(x, y) && inRoom(g, r, x, y) && !g.used.has(i) && !g.keepClear.has(i) && !g.blocked.has(i) && !taken.has(i) && (!ring || ring(x, y))
  }
  const spots: { score: number; squares: number[]; shape: { cell: string; rotate?: number } }[] = []
  for (let y = r.y0; y <= r.y1; y++)
    for (let x = r.x0; x <= r.x1; x++)
      for (const flat of [false, true]) {
        const [x2, y2] = flat ? [x + 1, y] : [x, y + 1]
        if (!free(x, y) || !free(x2, y2)) continue
        const walls: Side[] = flat ? ['n', 's'] : ['w', 'e']
        if (!walls.some((s) => g.wallOn(x, y, s) && g.wallOn(x2, y2, s))) continue
        const far = away ? Math.min(8, Math.abs(x - away.x) + Math.abs(y - away.y)) : 0
        spots.push({ score: far + rng.next() * 2, squares: [g.idx(x, y), g.idx(x2, y2)], shape: { cell: formatCell({ col: x, row: y }), ...(flat ? { rotate: rng.chance(0.5) ? 90 : 270 } : rng.chance(0.5) ? { rotate: 180 } : {}) } })
      }
  spots.sort((a, b) => b.score - a.score)
  return spots[0] ?? null
}

export interface Upstairs {
  /** Squares and stairs to put on the ground floor before it is furnished. */
  ground: Shape | null
  /** Builds the floors, once the ground floor is done. */
  build(): Storey[]
}

/** Plan the floors above. `count`: how many. */
export function upstairs(g: CellGrid, rooms: Room[], kind: BuildingKind, count: number, start: { x: number; y: number }, rng: Rng, opts: { dressing: 'none' | 'light' | 'full'; lights: 'none' | 'few' | 'many' }): Upstairs {
  const hall = rooms.reduce((a, b) => (size(b) > size(a) ? b : a))
  const w = hall.x1 - hall.x0 + 1
  const h = hall.y1 - hall.y0 + 1
  // The gap in the first floor up: two squares of gallery all round where there is room, one at the least.
  const edge = Math.min(w, h) >= 8 ? 2 : 1
  const gap = GALLERY.has(kind) && Math.min(w, h) >= edge * 2 + 2 && Math.max(w, h) >= edge * 2 + 3 ? { x0: hall.x0 + edge, y0: hall.y0 + edge, x1: hall.x1 - edge, y1: hall.y1 - edge } : null
  const inGap = (x: number, y: number): boolean => !!gap && x >= gap.x0 && x <= gap.x1 && y >= gap.y0 && y <= gap.y1
  const taken = new Set<number>()
  const flights: NonNullable<ReturnType<typeof flight>>[] = []
  const others = rooms.filter((r) => r !== hall && !r.vault).sort((a, b) => size(b) - size(a))
  for (let k = 0; k < count; k++) {
    // Out of the big room if it can be; else out of whichever other room has a wall free.
    let f: ReturnType<typeof flight> = null
    for (const r of [hall, ...others]) if ((f = flight(g, r, rng, (x, y) => !inGap(x, y), taken, start))) break
    if (!f) break
    f.squares.forEach((i) => taken.add(i))
    flights.push(f)
  }
  if (flights.length) flights[0].squares.forEach((i) => g.used.add(i))
  const wood = '#8a5c34'
  const step = (f: { shape: { cell: string; rotate?: number } }, up: boolean, floor: number): Shape => ({ type: 'object', what: up ? 'stairs-up' : 'stairs-down', ...f.shape, color: wood, to: { floor, cell: f.shape.cell }, label: up ? 'Up the stairs' : 'Down the stairs' })
  return {
    ground: flights.length ? step(flights[0], true, 1) : null,
    build: () => flights.map((f, i) => storey(i + 1, f, flights[i + 1]))
  }

  function storey(level: number, down: (typeof flights)[number], next: (typeof flights)[number] | undefined): Storey {
    const top = level === flights.length
    const u = new CellGrid(g.cols, g.rows)
    const base = 100 * level
    const open = level === 1 && !!gap
    const mine: Room[] = rooms.map((r) => ({ n: base + r.n, name: '', x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, contents: [], of: kind }))
    for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) if (g.get(x, y) > 0 && !(open && inGap(x, y))) u.set(x, y, base + g.get(x, y))
    for (const o of g.openings) {
      const [dx, dy] = DIR[o.side]
      if (u.get(o.x, o.y) !== SOLID && u.inside(o.x + dx, o.y + dy) && u.get(o.x + dx, o.y + dy) !== SOLID) u.addOpening({ x: o.x, y: o.y, side: o.side, kind: o.kind === 'arch' ? 'arch' : 'door' })
    }
    for (const f of [down, next]) f?.squares.forEach((i) => u.used.add(i))
    const at = { sx: down.squares[0] % g.cols, sy: Math.floor(down.squares[0] / g.cols) }
    const list = ABOVE[kind] ?? HOMELY
    const extras: Shape[] = []
    let k = 0
    mine.forEach((r, i) => {
      const purpose = rooms[i] === hall ? (open ? WALKWAY : top && level > 1 ? LOFT : LANDING) : list[k++ % list.length]
      r.name = purpose.name
      if (open && rooms[i] === hall) r.contents.push('a railed gap in the middle, looking down into the room below')
      extras.push(...lightRoom(u, r, purpose, rng, opts.lights), ...furnish(u, r, purpose, rng, at, opts.dressing))
    })
    const stone = STONE.has(kind)
    const map = emitIndoor(u, mine, { floor: 'planks', wallStyle: stone ? 'wall' : 'timber', wallWidth: kind === 'keep' ? 0.45 : 0.3 }, {
      floors: 'rooms',
      // No wall round the gap: a rail stands there.
      only: (x, y, side) => !(open && inGap(x + DIR[side][0], y + DIR[side][1]))
    })
    if (open && gap) {
      const [a, b, c, d] = [gap.x0, gap.y0, gap.x1 + 1, gap.y1 + 1]
      map.push({ type: 'line', points: [[a, b], [c, b], [c, d], [a, d], [a, b]], kind: 'wall', style: 'railing', height: 3, note: 'The gallery rail: over it is a drop to the room below' })
    }
    map.push(...extras.filter((s) => s.type !== 'light'), step(down, false, level - 1))
    if (next) map.push(step(next, true, level + 1))
    map.push(...extras.filter((s) => s.type === 'light'))
    const stairs: Flight[] = [{ cell: down.shape.cell, up: false, floor: level - 1 }, ...(next ? [{ cell: next.shape.cell, up: true, floor: level + 1 }] : [])]
    return { level, name: level === 1 ? 'Upstairs' : top && flights.length > 2 ? 'Attic' : level === 2 ? 'Second floor' : `Floor ${level}`, map, rooms: mine, g: u, stairs }
  }
}
