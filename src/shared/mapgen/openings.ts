/**
 * What doors and windows a generated map gets: grand doors on a keep, bars on a cell, shutters on a cottage. It runs
 * over a finished recipe, so nothing else on the map moves, and it has its own luck, so older seeds keep their rooms.
 */
import { groundAt } from '../cover'
import { formatCell, parseCell } from '../grid'
import { objectDef } from '../mapObjects'
import { MoveGrid } from '../movement'
import { isOpening, nameOf, spanOf, type DoorSh, type DoorStyle, type WindowSh, type WindowStyle } from '../openings'
import type { Shape } from '../scene'
import { objectBox } from '../sight'
import { DIRS, type CellGrid, type Room, type Side } from './cells'
import type { BuildingKind } from './plans'
import type { Rng } from './rng'

export interface OpeningPlan {
  /** Dungeon, crypt, sewer and the like; buildings go by the kind on each room. */
  place: string
  locked: 'none' | 'some' | 'many'
  night: boolean
  /** Which squares are outside, under the sky. Left out: no windows (a cellar). */
  outside?: (x: number, y: number) => boolean
}

const STRONG = /strongroom|treasur|armou?ry|vault|reliquary/
const GAOL = /^(prison|lock-up|cells?)$/
const FRONT: Partial<Record<BuildingKind, DoorStyle>> = { temple: 'grand', keep: 'grand', manor: 'grand', inn: 'double', warehouse: 'gate', stable: 'gate', smithy: 'double', barracks: 'iron', tower: 'iron', prison: 'iron', library: 'grand', bathhouse: 'double', theatre: 'grand', guildhall: 'double', mill: 'double' }
const GLASS: Partial<Record<BuildingKind, WindowStyle>> = { temple: 'stained', keep: 'slit', tower: 'slit', prison: 'bars', library: 'leaded', bathhouse: 'leaded', theatre: 'stained', guildhall: 'leaded', mill: 'shutters', manor: 'leaded', inn: 'leaded', shop: 'glass', warehouse: 'bars', smithy: 'shutters', barracks: 'shutters', stable: 'shutters' }
const SHUTTERS = ['#4f6b4a', '#3f5f7a', '#7a3b2e', '#8a6a3a', '#5a4a66']
/** Too tall to put a window behind. */
const TALL = new Set(['hearth', 'bookcase', 'shelf', 'weapon-rack', 'altar', 'statue', 'pillar', 'throne', 'stairs-up', 'stairs-down', 'ladder', 'sarcophagus'])

const plain = (r: Room | undefined): string => (r?.name ?? '').replace(/^.*: /, '').replace(/^hidden /, '')
const key = (x: number, y: number, side: Side): string => (side === 's' ? key(x, y + 1, 'n') : side === 'e' ? key(x + 1, y, 'w') : `${side}${x},${y}`)

export function dressOpenings(map: Shape[], g: CellGrid, rooms: Room[], plan: OpeningPlan, rng: Rng): Shape[] {
  const byNumber = new Map(rooms.filter((r) => !r.has).map((r) => [r.n, r]))
  const roomAt = (x: number, y: number): Room | undefined => (g.inside(x, y) ? byNumber.get(g.get(x, y)) : undefined)
  // What stands where, and every edge that has a door already.
  const stood = new Map<number, string>()
  const taken = new Set<string>()
  for (const s of map) {
    if (s.type === 'object' && s.what !== 'rug' && s.what !== 'cobwebs') {
      const b = objectBox(s)
      const [w, h] = Math.abs(Math.sin(b.rot)) > 0.7 ? [b.h, b.w] : [b.w, b.h]
      for (let y = Math.floor(b.cy - h / 2 + 0.05); y < b.cy + h / 2 - 0.05; y++) for (let x = Math.floor(b.cx - w / 2 + 0.05); x < b.cx + w / 2 - 0.05; x++) stood.set(g.idx(x, y), s.what)
    } else if (isOpening(s)) {
      const c = parseCell(s.cell)
      const [ax, ay] = along(s.side)
      for (let i = 0; i < spanOf(s); i++) taken.add(key(c.col + ax * i, c.row + ay * i, s.side))
    }
  }

  /** The other square of an opening two wide: along the wall, between the same two rooms, with nothing in the way. */
  const widen = (x: number, y: number, side: Side): { x: number; y: number } | null => {
    const [ax, ay] = along(side)
    const [dx, dy] = DIRS[side]
    const [here, there] = [g.get(x, y), g.inside(x + dx, y + dy) ? g.get(x + dx, y + dy) : 0]
    for (const s of [1, -1]) {
      const [nx, ny] = [x + ax * s, y + ay * s]
      const [ox, oy] = [nx + dx, ny + dy]
      if (!g.inside(nx, ny) || !g.inside(ox, oy) || g.get(nx, ny) !== here || g.get(ox, oy) !== there || !here || !there) continue
      if (taken.has(key(nx, ny, side)) || !g.wallOn(nx, ny, side) || stood.has(g.idx(nx, ny)) || stood.has(g.idx(ox, oy))) continue
      return { x: nx, y: ny }
    }
    return null
  }
  /** The door beside this one, one square on (or back), through the same wall between the same two places. */
  const beside = (s: DoorSh, step: 1 | -1): DoorSh | undefined => {
    const c = parseCell(s.cell)
    const [ax, ay] = along(s.side)
    const [dx, dy] = DIRS[s.side]
    const [x, y] = [c.col + ax * step, c.row + ay * step]
    if (s.secret || !g.inside(x, y) || !g.inside(x + dx, y + dy) || g.get(x, y) !== g.get(c.col, c.row) || g.get(x + dx, y + dy) !== g.get(c.col + dx, c.row + dy)) return undefined
    return map.find((o): o is DoorSh => o.type === 'door' && !o.style && !o.secret && o.side === s.side && parseCell(o.cell).col === x && parseCell(o.cell).row === y)
  }
  const out = map.flatMap((s): Shape[] => {
    if (s.type !== 'door' || s.style) return [s]
    return s.secret || !beside(s, -1) ? [dressDoor(s)] : []
  })

  function dressDoor(s: DoorSh): DoorSh {
    const c = parseCell(s.cell)
    const [dx, dy] = DIRS[s.side]
    const op = g.openingAt(c.col, c.row, s.side)
    const done = (d: DoorSh): DoorSh => {
      if (op) op.what = nameOf(d)
      return d
    }
    // Two doors side by side are the leaves of one gate.
    const [a, b] = [roomAt(c.col, c.row), roomAt(c.col + dx, c.row + dy)]
    const names = [plain(a), plain(b)]
    const kind = a?.of ?? b?.of
    const front = !a?.of || !b?.of
    const twin = beside(s, 1)
    if (twin) return done({ ...s, span: 2, style: !kind ? 'gate' : front ? (FRONT[kind] ?? 'double') : 'double', ...(twin.locked ? { locked: true } : {}) })
    const wide = (style: DoorStyle, or: DoorStyle): DoorSh => {
      const more = widen(c.col, c.row, s.side)
      if (!more) return done(or === 'wood' ? s : { ...s, style: or })
      taken.add(key(more.x, more.y, s.side))
      return done({ ...s, style, cell: formatCell({ col: Math.min(c.col, more.x), row: Math.min(c.row, more.y) }) })
    }
    if (s.secret) return kind ? s : done({ ...s, style: 'stone' })
    if (names.some((n) => GAOL.test(n))) return done({ ...s, style: 'barred' })
    if (names.some((n) => STRONG.test(n))) return done({ ...s, style: 'iron' })
    if (kind) {
      if (front && FRONT[kind]) return FRONT[kind] === 'iron' ? done({ ...s, style: 'iron' }) : wide(FRONT[kind], 'wood')
      if (!front && (kind === 'temple' || kind === 'keep' || kind === 'manor') && rng.chance(0.35)) return wide('double', 'wood')
      return s
    }
    const luck = rng.next()
    if (plan.place === 'crypt') return luck < 0.55 ? done({ ...s, style: 'stone' }) : s
    if (plan.place === 'sewer') return done({ ...s, style: luck < 0.5 ? 'barred' : 'iron' })
    if (names.some((n) => /hall|chapel|shrine|throne|court/.test(n)) && luck < 0.7) return wide(luck < 0.15 ? 'portcullis' : 'double', 'wood')
    return luck < 0.15 ? done({ ...s, style: 'iron' }) : luck < 0.22 ? done({ ...s, style: 'barred' }) : s
  }
  if (!plan.outside) return out

  // Windows: a few along each outer wall, evenly spaced, not behind a bookcase.
  const ground = new MoveGrid({ grid: { cols: g.cols, rows: g.rows }, map: out })
  const windows: Shape[] = []
  const coat = new Map<string, { color: string; glass: boolean }>()
  for (const r of rooms) {
    if (!r.of || r.has) continue
    const name = plain(r)
    const house = r.name.includes(': ') ? r.name.split(': ')[0] : plan.place
    // One household, one sort of window and one colour.
    if (!coat.has(house)) coat.set(house, { color: rng.pick(SHUTTERS), glass: rng.chance(0.45) })
    const look = coat.get(house)!
    const style: WindowStyle = GAOL.test(name) || STRONG.test(name) ? 'bars' : r.of === 'temple' && !/nave|chapel/.test(name) ? 'leaded' : r.of === 'keep' && /chamber|great hall|library/.test(name) ? 'leaded' : (GLASS[r.of] ?? (look.glass ? 'glass' : 'shutters'))
    for (const side of ['n', 'e', 's', 'w'] as const) {
      const [dx, dy] = DIRS[side]
      const [ax, ay] = along(side)
      const length = (ax ? r.x1 - r.x0 : r.y1 - r.y0) + 1
      const spot = (i: number): { x: number; y: number } | null => {
        const [x, y] = [ax ? r.x0 + i : side === 'w' ? r.x0 : r.x1, ay ? r.y0 + i : side === 'n' ? r.y0 : r.y1]
        const [ox, oy] = [x + dx, y + dy]
        if (i < 0 || i >= length || g.get(x, y) !== r.n || !g.inside(ox, oy) || !plan.outside!(ox, oy) || !g.wallOn(x, y, side)) return null
        // Not in a door or right beside one, not behind a cupboard, and not onto a tree trunk or a rampart.
        if ([-1, 0, 1].some((k) => taken.has(key(x + ax * k, y + ay * k, side))) || TALL.has(stood.get(g.idx(x, y)) ?? '') || objectDef((stood.get(g.idx(x, y)) as 'rug') ?? 'rug').blocks !== 'none') return null
        return ground.standable(ox, oy, true) && groundAt({ map: out }, ox, oy) <= 5 ? { x, y } : null
      }
      const n = Math.min(4, Math.floor((length + 1) / 3))
      for (let k = 0; k < n; k++) {
        const mid = Math.floor(((k + 0.5) * length) / n)
        const at = spot(mid) ?? spot(mid - 1) ?? spot(mid + 1)
        if (!at) continue
        taken.add(key(at.x, at.y, side))
        const w: WindowSh = { type: 'window', cell: formatCell({ col: at.x, row: at.y }), side, style }
        if (style === 'shutters') w.color = look.color
        if (style === 'shutters' || style === 'glass' || style === 'leaded') {
          if (!plan.night && rng.chance(style === 'shutters' ? 0.7 : 0.12)) w.open = true
          else if (plan.locked !== 'none' && rng.chance(plan.locked === 'many' ? 0.6 : 0.3)) w.locked = true
        }
        windows.push(w)
      }
    }
  }
  const lights = out.findIndex((s) => s.type === 'light')
  out.splice(lights < 0 ? out.length : lights, 0, ...windows)
  return out
}

/** Along a wall, in the direction openings are counted: east, or south. */
function along(side: Side): [number, number] {
  return side === 'n' || side === 's' ? [1, 0] : [0, 1]
}

