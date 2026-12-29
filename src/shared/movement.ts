/**
 * Where a token can walk on a battlemap. Walls (wall lines, the edges of wall areas), closed doors
 * (locked or secret ones too) and sight-blocking objects (pillars, statues, tree trunks) stop it;
 * open doors let it through, and an open window does for more movement (climbing the sill; nothing big
 * fits). Solid areas (a wall rectangle, polygon or circle) and void (a chasm)
 * can't be stood in; a flying token (elevation above 0) crosses void. Shared by the main process,
 * which enforces it for every move (the GM's and the player's), and the window, which walks the player's
 * planned path the same way.
 *
 * Squares are grid units: A1 runs from (0, 0) to (1, 1). A step goes from the centre of one square
 * to the centre of a neighbour (diagonals too); it is blocked when that line crosses or touches a
 * wall, so a token can't slip diagonally past a wall's corner or through a doorway's jamb.
 */
import { formatCell, parseCell, type Cell } from './grid'
import { sizeSquares, type DiagonalRule, type TokenSize } from './geometry'
import { objectDef } from './mapObjects'
import type { Shape } from './scene'
import { isOpen, isOpening, kindOf, letsThrough, nameOf, type Opening } from './openings'
import { corner, objectBlocks, objectBox, openingEdges, openingSquares, sightBlockers, type Pt, type Seg } from './sight'
import { vehicleKind } from './vehicleRides'

export class MoveError extends Error {}

/** What a route needs to know about a token. */
export interface MoverLike {
  id: string
  name: string
  cell: string
  size: string
  elevation?: number
  hidden?: boolean
  side?: string
  owner?: string
  companion?: boolean
  /** Creature type ("vehicle" or "boat" for vehicles, scene tokens). */
  kind?: string
  /** The window's view of a vehicle: land or boat. */
  vehicle?: 'land' | 'boat'
  /** The vehicle it rides on (by id). */
  aboard?: string
}

/** What a route needs to know about the scene. */
export interface MoveScene {
  grid: { cols: number; rows: number; feet?: number }
  map: Shape[]
  tokens: (MoverLike & { spell?: unknown })[]
}

export interface RouteOpts {
  rule?: DiagonalRule
  /** Pass through walls and closed doors (a ghost, Etherealness, climbing over): the line is walked as given. */
  throughWalls?: boolean
  /** Token ids that are not in the way (the others moving with it). */
  ignore?: Set<string>
  /** Spots already taken by others in the same group move (where they end). */
  taken?: { cell: string; size: string }[]
  /** Whose side a token is on (by id); default: its own side, else the player's tokens are the party and the rest enemies. */
  sideOf?: (id: string) => Side | undefined
}

export interface Route {
  /** Every square the token stands on, from where it starts to where it ends. */
  path: string[]
  /** The squares where it turns (start, corners, waypoints, end): for the log. */
  turns: string[]
  /** It had to go round something (the route isn't the straight lines between the given squares). */
  rerouted: boolean
  /** A big creature that only got through by squeezing (a space one size smaller). */
  squeezed: boolean
}

const DIRS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [-1, 1]
]
const NEIGHBOURS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1]
]
const EPS = 1e-7

const shapeKind = (sh: Shape): string =>
  sh.kind ?? (sh.type === 'line' ? 'wall' : isOpening(sh) ? 'prop' : sh.type === 'object' ? (objectBlocks(sh) ? 'wall' : 'prop') : 'floor')

/** Does segment p-q cross or touch segment s (end points count)? */
export function segTouches(p: Pt, q: Pt, s: Seg): boolean {
  const o = (a: Pt, b: Pt, c: Pt): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const on = (a: Pt, b: Pt, c: Pt): boolean =>
    Math.min(a.x, b.x) - EPS <= c.x && c.x <= Math.max(a.x, b.x) + EPS && Math.min(a.y, b.y) - EPS <= c.y && c.y <= Math.max(a.y, b.y) + EPS
  const d1 = o(s.a, s.b, p)
  const d2 = o(s.a, s.b, q)
  const d3 = o(p, q, s.a)
  const d4 = o(p, q, s.b)
  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true
  if (Math.abs(d1) <= EPS && on(s.a, s.b, p)) return true
  if (Math.abs(d2) <= EPS && on(s.a, s.b, q)) return true
  if (Math.abs(d3) <= EPS && on(p, q, s.a)) return true
  if (Math.abs(d4) <= EPS && on(p, q, s.b)) return true
  return false
}

function inPoly(x: number, y: number, pts: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Is the point (in squares) inside the area shape? */
export function areaHas(sh: Shape, x: number, y: number): boolean {
  switch (sh.type) {
    case 'rect': {
      const a = parseCell(sh.from)
      const b = parseCell(sh.to)
      return x > Math.min(a.col, b.col) && x < Math.max(a.col, b.col) + 1 && y > Math.min(a.row, b.row) && y < Math.max(a.row, b.row) + 1
    }
    case 'circle': {
      const c = parseCell(sh.center)
      return Math.hypot(x - c.col - 0.5, y - c.row - 0.5) < sh.radius
    }
    case 'polygon':
      return inPoly(x, y, sh.points.map(corner))
    default:
      return false
  }
}

/** Is the point inside a sight-blocking object's solid part (a pillar's core, a tent)? */
function objectHas(sh: Extract<Shape, { type: 'object' }>, x: number, y: number): boolean {
  const b = objectBox(sh)
  const d = objectDef(sh.what)
  if (d.blocks === 'round' && sh.blocks !== false) return Math.hypot(x - b.cx, y - b.cy) < (Math.min(b.w, b.h) / 2) * (d.core ?? 0.8)
  const cos = Math.cos(-b.rot)
  const sin = Math.sin(-b.rot)
  const dx = x - b.cx
  const dy = y - b.cy
  const lx = dx * cos - dy * sin
  const ly = dx * sin + dy * cos
  // A centre right on its edge counts too (a bookcase at the back of its square fills that square).
  return Math.abs(lx) <= b.w / 2 + 1e-6 && Math.abs(ly) <= b.h / 2 + 1e-6
}

/** The walkable grid of a scene: solid squares, void, difficult squares and blocked steps. */
export class MoveGrid {
  readonly cols: number
  readonly rows: number
  /** 1 = solid (inside a wall area or a blocking object). */
  readonly solid: Uint8Array
  /** 1 = void (a chasm; only flyers cross). */
  readonly voids: Uint8Array
  /** 1 = difficult terrain or water (routes prefer to go round). */
  readonly rough: Uint8Array
  /** 1 = water (boats keep to it). */
  readonly water: Uint8Array
  /** Blocked steps: index (row * cols + col) * 4 + direction (E, S, SE, SW). */
  readonly blocked: Uint8Array
  /** Steps over the sill of an open window, by the same index: climbed, one square of movement more. */
  readonly sills: Uint8Array
  /** Doors and windows that are shut and could be opened. */
  readonly closedDoors: { cell: string; side: string; name: string; locked: boolean; secret: boolean; squares: number[] }[] = []

  constructor(scene: Pick<MoveScene, 'grid' | 'map'>, throughWalls = false) {
    const W = (this.cols = scene.grid.cols)
    const H = (this.rows = scene.grid.rows)
    this.solid = new Uint8Array(W * H)
    this.voids = new Uint8Array(W * H)
    this.rough = new Uint8Array(W * H)
    this.water = new Uint8Array(W * H)
    this.blocked = new Uint8Array(W * H * 4)
    this.sills = new Uint8Array(W * H * 4)
    const windows: Opening[] = []
    for (const sh of scene.map) {
      try {
        if (isOpening(sh)) {
          if (sh.type === 'window' && isOpen(sh)) windows.push(sh)
          if (!letsThrough(sh).walk && !kindOf(sh).fixed) {
            const squares = openingSquares(sh).filter((q) => q.col >= 0 && q.row >= 0 && q.col < W && q.row < H).map((q) => q.row * W + q.col)
            this.closedDoors.push({ cell: formatCell(parseCell(sh.cell)), side: sh.side, name: nameOf(sh), locked: !!sh.locked, secret: sh.type === 'door' && !!sh.secret, squares })
          }
          continue
        }
        const kind = shapeKind(sh)
        const area = sh.type === 'rect' || sh.type === 'circle' || sh.type === 'polygon'
        if (sh.type === 'object') {
          // Pillars, statues, tents, tree trunks: solid. Rubble, bushes, logs: difficult.
          const blocking = kind === 'wall'
          const difficult = !blocking && (kind === 'difficult' || !!objectDef(sh.what).difficult)
          if (!blocking && !difficult) continue
          this.paint((x, y) => (blocking ? objectHas(sh, x, y) : objectBoxHas(sh, x, y)), blocking ? 'solid' : 'rough-only')
          continue
        }
        if (!area) continue
        // Areas are drawn in order and the top one says what the ground is: a wall rectangle with a floor
        // drawn over it is a building (its rim is the wall); one with nothing over it is solid.
        const what = kind === 'wall' ? 'solid' : kind === 'void' ? 'void' : kind === 'floor' ? 'floor' : kind === 'water' ? 'water' : kind === 'difficult' ? 'rough' : null
        if (what) this.paint((x, y) => areaHas(sh, x, y), what)
      } catch {
        // A bad shape is reported elsewhere; it doesn't stop anyone.
      }
    }
    if (throughWalls) {
      this.solid.fill(0)
      return
    }
    for (const s of sightBlockers({ grid: scene.grid, map: scene.map }, 'walk')) this.markSeg(s, this.blocked)
    for (const w of windows) for (const e of openingEdges(w)) this.markSeg(e, this.sills)
  }

  /** Mark every square whose centre is in the shape: solid, void, rough, or plain floor (which clears the others). */
  private paint(has: (x: number, y: number) => boolean, what: 'solid' | 'void' | 'rough' | 'rough-only' | 'floor' | 'water'): void {
    const W = this.cols
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < W; c++) {
        if (!has(c + 0.5, r + 0.5)) continue
        const i = r * W + c
        if (what === 'rough-only') this.rough[i] = 1
        else if (what === 'floor' || what === 'rough' || what === 'water') {
          this.solid[i] = 0
          this.voids[i] = 0
          if (what === 'water') this.water[i] = 1
          else if (what === 'floor') this.water[i] = 0
          if (what === 'rough' || what === 'water') this.rough[i] = 1
        } else if (what === 'solid') this.solid[i] = 1
        else this.voids[i] = 1
      }
  }

  private markSeg(s: Seg, on: Uint8Array): void {
    const W = this.cols
    const H = this.rows
    const x0 = Math.max(0, Math.floor(Math.min(s.a.x, s.b.x) - 1.5))
    const x1 = Math.min(W - 1, Math.ceil(Math.max(s.a.x, s.b.x) + 0.5))
    const y0 = Math.max(0, Math.floor(Math.min(s.a.y, s.b.y) - 1.5))
    const y1 = Math.min(H - 1, Math.ceil(Math.max(s.a.y, s.b.y) + 0.5))
    for (let r = y0; r <= y1; r++)
      for (let c = x0; c <= x1; c++) {
        const p = { x: c + 0.5, y: r + 0.5 }
        for (let d = 0; d < 4; d++) {
          const [dx, dy] = DIRS[d]
          const nc = c + dx
          const nr = r + dy
          if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue
          if (segTouches(p, { x: nc + 0.5, y: nr + 0.5 }, s)) on[(r * W + c) * 4 + d] = 1
        }
      }
  }

  /** Can a one-square step go from (c, r) by (dx, dy)? Only the walls between, not what's there. */
  stepClear(c: number, r: number, dx: number, dy: number): boolean {
    const i = this.stepIndex(c, r, dx, dy)
    return i >= 0 && !this.blocked[i]
  }

  /** Does this one-square step climb through an open window? */
  overSill(c: number, r: number, dx: number, dy: number): boolean {
    const i = this.stepIndex(c, r, dx, dy)
    return i >= 0 && !!this.sills[i]
  }

  private stepIndex(c: number, r: number, dx: number, dy: number): number {
    const W = this.cols
    for (let d = 0; d < 4; d++) {
      const [ex, ey] = DIRS[d]
      if (ex === dx && ey === dy) return (r * W + c) * 4 + d
      if (ex === -dx && ey === -dy) return ((r + dy) * W + (c + dx)) * 4 + d
    }
    return -1
  }

  /** Is the square in the map and standable (not solid; not void unless flying)? */
  standable(c: number, r: number, flying: boolean): boolean {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return false
    const i = r * this.cols + c
    return !this.solid[i] && (flying || !this.voids[i])
  }

  /** Clear for something big: it doesn't fit through a window either. */
  private wideClear(c: number, r: number, dx: number, dy: number): boolean {
    return this.stepClear(c, r, dx, dy) && !this.overSill(c, r, dx, dy)
  }

  /** Can a token n squares wide stand with its top-left square at (c, r)? No wall may run through it either. */
  fits(c: number, r: number, n: number, flying: boolean): boolean {
    for (let dc = 0; dc < n; dc++)
      for (let dr = 0; dr < n; dr++) {
        if (!this.standable(c + dc, r + dr, flying)) return false
        if (dc + 1 < n && !this.wideClear(c + dc, r + dr, 1, 0)) return false
        if (dr + 1 < n && !this.wideClear(c + dc, r + dr, 0, 1)) return false
      }
    return true
  }

  /** Can a token n squares wide step from top-left (c, r) by (dx, dy)? */
  canStep(c: number, r: number, dx: number, dy: number, n: number, flying: boolean): boolean {
    if (!this.fits(c + dx, r + dy, n, flying)) return false
    if (n === 1) return this.stepClear(c, r, dx, dy)
    for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) if (!this.wideClear(c + dc, r + dr, dx, dy)) return false
    return true
  }
}

function objectBoxHas(sh: Extract<Shape, { type: 'object' }>, x: number, y: number): boolean {
  const b = objectBox(sh)
  const cos = Math.cos(-b.rot)
  const sin = Math.sin(-b.rot)
  const dx = x - b.cx
  const dy = y - b.cy
  return Math.abs(dx * cos - dy * sin) < b.w / 2 && Math.abs(dx * sin + dy * cos) < b.h / 2
}

/** A small binary heap of [priority, value]. */
class Heap {
  private p: number[] = []
  private v: number[] = []
  get size(): number {
    return this.v.length
  }
  push(pri: number, val: number): void {
    const p = this.p
    const v = this.v
    p.push(pri)
    v.push(val)
    let i = v.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (p[up] <= p[i]) break
      ;[p[up], p[i]] = [p[i], p[up]]
      ;[v[up], v[i]] = [v[i], v[up]]
      i = up
    }
  }
  pop(): number {
    const p = this.p
    const v = this.v
    const top = v[0]
    const lp = p.pop()!
    const lv = v.pop()!
    if (v.length) {
      p[0] = lp
      v[0] = lv
      let i = 0
      for (;;) {
        const l = i * 2 + 1
        const r = l + 1
        let m = i
        if (l < v.length && p[l] < p[m]) m = l
        if (r < v.length && p[r] < p[m]) m = r
        if (m === i) break
        ;[p[m], p[i]] = [p[i], p[m]]
        ;[v[m], v[i]] = [v[i], v[m]]
        i = m
      }
    }
    return top
  }
}

interface Leg {
  cells: Cell[]
  found: boolean
}

/**
 * The cheapest walk between two top-left squares: steps cost 1 (diagonals a little more, 1.5 with
 * 5-10-5), squares where others stand or difficult ground cost extra so the route goes round when
 * it can.
 */
function walk(g: MoveGrid, from: Cell, to: Cell, n: number, flying: boolean, rule: DiagonalRule, crowd: Uint8Array): Leg {
  const W = g.cols
  const start = from.row * W + from.col
  const goal = to.row * W + to.col
  if (start === goal) return { cells: [from], found: true }
  const cost = new Float64Array(W * g.rows).fill(Infinity)
  const prev = new Int32Array(W * g.rows).fill(-1)
  const heap = new Heap()
  cost[start] = 0
  heap.push(0, start)
  const diag = rule === '5-10-5' ? 1.5 : 1.001
  // Extra cost of standing there: a friend's square a little (go round when it's as short), difficult
  // ground more; a foe's square can't be entered at all (Infinity), except where the walk ends.
  const extra = (c: number, r: number): number => {
    let e = 0
    for (let dc = 0; dc < n; dc++)
      for (let dr = 0; dr < n; dr++) {
        const i = (r + dr) * W + (c + dc)
        if (crowd[i] === 2 && i !== goal) return Infinity
        if (g.rough[i]) e = Math.max(e, 1)
        if (crowd[i] === 1) e = Math.max(e, 0.5)
      }
    return e
  }
  while (heap.size) {
    const i = heap.pop()
    if (i === goal) break
    const c = i % W
    const r = (i - c) / W
    const base = cost[i]
    for (const [dx, dy] of NEIGHBOURS) {
      const nc = c + dx
      const nr = r + dy
      if (nc < 0 || nr < 0 || nc + n > W || nr + n > g.rows) continue
      if (!g.canStep(c, r, dx, dy, n, flying)) continue
      const j = nr * W + nc
      // Nobody climbs through a window when a door is near.
      const step = (dx && dy ? diag : 1) + extra(nc, nr) + (g.overSill(c, r, dx, dy) ? 3 : 0)
      if (!Number.isFinite(step)) continue
      const nb = base + step
      if (nb < cost[j] - 1e-9) {
        cost[j] = nb
        prev[j] = i
        const h = Math.max(Math.abs(to.col - nc), Math.abs(to.row - nr))
        heap.push(nb + h, j)
      }
    }
  }
  if (!Number.isFinite(cost[goal])) return { cells: [], found: false }
  const out: Cell[] = []
  for (let i = goal; i !== -1; i = prev[i]) out.push({ col: i % W, row: Math.floor(i / W) })
  return { cells: out.reverse(), found: true }
}

/** All top-left squares a token can reach from a square. */
function reachable(g: MoveGrid, from: Cell, n: number, flying: boolean): Uint8Array {
  const W = g.cols
  const seen = new Uint8Array(W * g.rows)
  const q = [from.row * W + from.col]
  seen[q[0]] = 1
  for (let h = 0; h < q.length; h++) {
    const c = q[h] % W
    const r = (q[h] - c) / W
    for (const [dx, dy] of NEIGHBOURS) {
      const nc = c + dx
      const nr = r + dy
      if (nc < 0 || nr < 0 || nc + n > W || nr + n > g.rows) continue
      const j = nr * W + nc
      if (seen[j] || !g.canStep(c, r, dx, dy, n, flying)) continue
      seen[j] = 1
      q.push(j)
    }
  }
  return seen
}

/** The squares a straight line between two squares passes (one per step, like the window draws it). */
function straight(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [a]
  const steps = Math.max(Math.abs(b.col - a.col), Math.abs(b.row - a.row))
  for (let k = 1; k <= steps; k++) out.push({ col: Math.round(a.col + ((b.col - a.col) * k) / steps), row: Math.round(a.row + ((b.row - a.row) * k) / steps) })
  return out
}

/** The squares of a path where it turns (and its ends). */
export function turnsOf(path: string[], keep: Set<number> = new Set()): string[] {
  if (path.length <= 2) return path.slice()
  const cells = path.map((p) => parseCell(p))
  const out = [path[0]]
  for (let i = 1; i < cells.length - 1; i++) {
    const a = cells[i - 1]
    const b = cells[i]
    const c = cells[i + 1]
    const turn = Math.sign(b.col - a.col) !== Math.sign(c.col - b.col) || Math.sign(b.row - a.row) !== Math.sign(c.row - b.row)
    if (turn || keep.has(i)) out.push(path[i])
  }
  out.push(path[path.length - 1])
  return out
}

const overlap = (a: Cell, an: number, b: Cell, bn: number): boolean =>
  a.col < b.col + bn && b.col < a.col + an && a.row < b.row + bn && b.row < a.row + an

type Side = 'party' | 'ally' | 'neutral' | 'enemy'
const SIZE_ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']

/** Whose side a token is on when nobody says: the player's tokens and companions are the party, the rest enemies. */
export function defaultSide(t: { side?: string; owner?: string; companion?: boolean }): Side {
  return (t.side as Side | undefined) ?? (t.owner === 'player' || t.companion ? 'party' : 'enemy')
}
const hostileTo = (a: Side | undefined, b: Side | undefined): boolean =>
  !!a && !!b && (((a === 'party' || a === 'ally') && b === 'enemy') || (a === 'enemy' && (b === 'party' || b === 'ally')))

/**
 * Others that a token may not end on: creatures, not spell markers or tiny things. A foe's squares
 * can't be walked through either (unless one is two sizes bigger than the other); a friend's can.
 */
function obstacles(scene: MoveScene, mover: MoverLike, opts: RouteOpts): { cell: Cell; n: number; name: string; hostile: boolean }[] {
  const out: { cell: Cell; n: number; name: string; hostile: boolean }[] = []
  const tiny = mover.size === 'tiny'
  const sideOf = opts.sideOf ?? ((id: string) => {
    const t = scene.tokens.find((x) => x.id === id) ?? (id === mover.id ? mover : undefined)
    return t ? defaultSide(t) : undefined
  })
  const mine = sideOf(mover.id)
  const myRank = SIZE_ORDER.indexOf(mover.size)
  const driving = vehicleKind(mover) !== null
  for (const t of scene.tokens) {
    if (t.id === mover.id || opts.ignore?.has(t.id) || t.spell || t.size === 'tiny' || tiny) continue
    // A vehicle is something to climb onto, not in anyone's way; a vehicle's riders go with it.
    const isVeh = vehicleKind(t) !== null
    if ((isVeh && !driving) || (driving && t.aboard === mover.id)) continue
    try {
      const hostile = !isVeh && hostileTo(mine, sideOf(t.id)) && Math.abs(SIZE_ORDER.indexOf(t.size) - myRank) < 2
      out.push({ cell: parseCell(t.cell), n: sizeSquares(t.size as TokenSize), name: t.name, hostile })
    } catch {
      // A token with a bad square is nobody's obstacle.
    }
  }
  if (!tiny)
    for (const s of opts.taken ?? [])
      if (s.size !== 'tiny') out.push({ cell: parseCell(s.cell), n: sizeSquares(s.size as TokenSize), name: 'another of the group', hostile: false })
  return out
}

function doorText(d: MoveGrid['closedDoors'][number]): string {
  return `${/doors$/.test(d.name) ? '' : 'a '}${d.secret ? 'secret' : d.locked ? 'locked' : 'closed'} ${d.name} at ${d.cell} (${d.side})`
}

/**
 * Plan a token's walk through waypoints (the squares after its start, ending where it stops). Each
 * stretch goes the shortest legal way; throws MoveError (saying why, and where it could go) when
 * a square can't be stood on, is taken, or can't be reached.
 */
export function planRoute(scene: MoveScene, mover: MoverLike, waypoints: string[], opts: RouteOpts = {}): Route {
  if (!waypoints.length) throw new MoveError('Say where to move the token.')
  const rule = opts.rule ?? '5'
  const full = sizeSquares(mover.size as TokenSize)
  const flying = (mover.elevation ?? 0) > 0
  const from = parseCell(mover.cell)
  const stops = waypoints.map((w) => parseCell(w, scene.grid))
  const last = stops[stops.length - 1]
  const g = new MoveGrid(scene, !!opts.throughWalls)
  const W = g.cols
  // A boat keeps to water, when the map has water drawn on it (through_walls hauls it over land).
  const waterOnly = vehicleKind(mover) === 'boat' && !opts.throughWalls && g.water.some((w) => w === 1)
  if (waterOnly) for (let i = 0; i < g.water.length; i++) if (!g.water[i]) g.solid[i] = 1
  const boatNote = waterOnly ? ' A boat keeps to water (map areas of kind "water"); through_walls: true hauls it over land.' : ''
  const others = obstacles(scene, mover, opts)
  // Where it ends must be free of other creatures.
  const inTheWay = others.find((o) => overlap(last, full, o.cell, o.n))
  const crowd = new Uint8Array(W * g.rows)
  for (const o of others) for (let dc = 0; dc < o.n; dc++) for (let dr = 0; dr < o.n; dr++) {
    const c = o.cell.col + dc
    const r = o.cell.row + dr
    if (c < W && r < g.rows) crowd[r * W + c] = Math.max(crowd[r * W + c], o.hostile ? 2 : 1)
  }

  const suggest = (n: number, near: Cell): string => {
    const reach = reachable(g, from, n, flying)
    const cand: { k: string; d: number }[] = []
    for (let r = 0; r + n <= g.rows; r++)
      for (let c = 0; c + n <= W; c++) {
        if (!reach[r * W + c]) continue
        const here = { col: c, row: r }
        if (others.some((o) => overlap(here, n, o.cell, o.n))) continue
        const d = Math.max(Math.abs(c - near.col), Math.abs(r - near.row)) + Math.hypot(c - near.col, r - near.row) / 100
        cand.push({ k: formatCell(here), d })
      }
    cand.sort((a, b) => a.d - b.d)
    return cand.slice(0, 4).map((x) => x.k).join(', ')
  }

  if (inTheWay) {
    const near = suggest(full, last)
    throw new MoveError(
      `${mover.name} can't end on ${formatCell(last)}: ${inTheWay.name} is there. Creatures don't share squares.` +
        (near ? ` Free squares it can reach near there: ${near}.` : '')
    )
  }

  if (opts.throughWalls) {
    // Walked as given (still not into void unless flying, and inside the map).
    const cells: Cell[] = [from]
    for (const s of stops) cells.push(...straight(cells[cells.length - 1], s).slice(1))
    for (const s of stops)
      if (!g.fits(s.col, s.row, full, flying)) throw new MoveError(`${mover.name} can't stand on ${formatCell(s)}: it's ${flying ? 'off the map' : 'a drop (void) or off the map'}.`)
    const path = cells.map(formatCell)
    return { path, turns: turnsOf(path), rerouted: false, squeezed: false }
  }

  const crowdAt = (c: Cell, n: number): boolean => {
    for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) if (crowd[(c.row + dr) * W + c.col + dc] === 2) return true
    return false
  }
  const tryWith = (n: number): { cells: Cell[]; legStarts: number[]; detour?: boolean; badStop?: Cell; stuck?: [Cell, Cell] } => {
    for (const s of stops) if (!g.fits(s.col, s.row, n, flying)) return { cells: [], legStarts: [], badStop: s }
    const cells: Cell[] = [from]
    const legStarts: number[] = []
    let detour = false
    let at = from
    for (const s of stops) {
      legStarts.push(cells.length - 1)
      // The straight line that was meant, when it is clear; the shortest legal way round when not.
      const line = straight(at, s)
      let clear = true
      for (let i = 1; i < line.length && clear; i++) {
        const a = line[i - 1]
        const b = line[i]
        if (!g.canStep(a.col, a.row, b.col - a.col, b.row - a.row, n, flying)) clear = false
        else if (i < line.length - 1 && crowdAt(b, n)) clear = false
      }
      if (clear) cells.push(...line.slice(1))
      else {
        const leg = walk(g, at, s, n, flying, rule, crowd)
        if (!leg.found) return { cells: [], legStarts: [], stuck: [at, s] }
        cells.push(...leg.cells.slice(1))
        detour = true
      }
      at = s
    }
    return { cells, legStarts, detour }
  }

  let squeezed = false
  let res = tryWith(full)
  if (!res.cells.length && full > 1) {
    const small = tryWith(full - 1)
    if (small.cells.length) {
      res = small
      squeezed = true
    }
  }
  if (!res.cells.length) {
    if (res.badStop) {
      const s = res.badStop
      const what = full > 1 ? `${mover.name} (${mover.size}, ${full}×${full} squares from its top-left) doesn't fit at ${formatCell(s)}: a wall, solid rock${flying ? '' : ', a drop'} or the map edge is in the way.` : `${formatCell(s)} is ${flying ? 'inside a wall or solid' : 'inside a wall, solid or a drop (void)'}: ${mover.name} can't stand there.`
      const near = suggest(full, s)
      throw new MoveError(`${what}${near ? ` Squares it can reach near there: ${near}.` : ''}${boatNote}`)
    }
    const [a, b] = res.stuck!
    const inside = a === from && !g.fits(from.col, from.row, full, flying)
    const reach = reachable(g, a, full, flying)
    const doors = g.closedDoors.filter((d) => d.squares.some((i) => reach[i]) && !d.squares.every((i) => reach[i]))
    const near = suggest(full, b)
    throw new MoveError(
      `${mover.name} can't get from ${formatCell(a)} to ${formatCell(b)}: walls, closed doors or foes are in the way (creatures can't walk through walls, or through a foe's square).` +
        (doors.length ? ` On its side: ${doors.slice(0, 4).map(doorText).join('; ')}. Open the way first (set_door, or a door step) if it can.` : '') +
        (near ? ` Squares it can reach nearest to ${formatCell(b)}: ${near}.` : '') +
        (inside ? ` It stands inside a wall or solid area now (${formatCell(from)}); move it out with through_walls: true.` : '') +
        ' Only if it truly passes walls (incorporeal, Etherealness) or climbs over, give through_walls: true; for magic use teleport.' +
        boatNote
    )
  }
  const path = res.cells.map(formatCell)
  const rerouted = !!res.detour
  // A straight walk lists just the given squares; a detour lists its corners and the waypoints.
  if (!rerouted) return { path, turns: [formatCell(from), ...stops.map(formatCell)], rerouted, squeezed }
  const keep = new Set<number>()
  for (let k = 1; k < res.legStarts.length; k++) keep.add(res.legStarts[k])
  return { path, turns: turnsOf(path, keep), rerouted, squeezed }
}

/**
 * Marching order for a group that walks together: how many squares' worth each one waits before
 * setting off, so nobody walks into a square someone ahead is standing in (single file through a
 * corridor). `walks` are the full paths in the order given (the first leads).
 */
export function marchWaits(walks: { path: string[]; size: string }[], maxWait = 40): number[] {
  const parsed = walks.map((w) => ({ cells: w.path.map((p) => parseCell(p)), n: sizeSquares(w.size as TokenSize) }))
  const waits: number[] = []
  const at = (i: number, t: number): Cell => {
    const cells = parsed[i].cells
    return cells[Math.max(0, Math.min(cells.length - 1, t - waits[i]))]
  }
  for (let i = 0; i < parsed.length; i++) {
    let best = 0
    let bestClash = Infinity
    for (let d = 0; d <= maxWait; d++) {
      waits[i] = d
      const horizon = d + parsed[i].cells.length + 1
      let clash = 0
      for (let j = 0; j < i; j++) {
        const end = Math.max(horizon, waits[j] + parsed[j].cells.length + 1)
        for (let t = 0; t <= end; t++) if (overlap(at(i, t), parsed[i].n, at(j, t), parsed[j].n)) clash++
      }
      if (clash < bestClash) {
        bestClash = clash
        best = d
      }
      if (clash === 0) break
    }
    waits[i] = best
  }
  return waits
}

/** The grid a token walks on: water only for a boat, foes' squares shut, friends' squares passable but taken. */
function gridFor(scene: MoveScene, mover: MoverLike, opts: RouteOpts): { g: MoveGrid; others: ReturnType<typeof obstacles>; foe: Uint8Array } {
  const g = new MoveGrid(scene, !!opts.throughWalls)
  if (vehicleKind(mover) === 'boat' && !opts.throughWalls && g.water.some((w) => w === 1)) for (let i = 0; i < g.water.length; i++) if (!g.water[i]) g.solid[i] = 1
  const others = obstacles(scene, mover, opts)
  const foe = new Uint8Array(g.cols * g.rows)
  for (const o of others)
    if (o.hostile)
      for (let dc = 0; dc < o.n; dc++) for (let dr = 0; dr < o.n; dr++) if (o.cell.col + dc < g.cols && o.cell.row + dr < g.rows) foe[(o.cell.row + dr) * g.cols + o.cell.col + dc] = 1
  return { g, others, foe }
}

/** What one step costs in feet: difficult ground costs a square more, climbing through a window another, and every second diagonal does with 5-10-5. */
function stepFeet(g: MoveGrid, from: Cell, c: number, r: number, n: number, second: boolean, rule: DiagonalRule, feet: number): number {
  const diagonal = from.col !== c && from.row !== r
  const cost = (diagonal && rule === '5-10-5' && second ? 2 * feet : feet) + (g.overSill(from.col, from.row, c - from.col, r - from.row) ? feet : 0)
  for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) if (g.rough[(r + dr) * g.cols + c + dc]) return cost + feet
  return cost
}

/**
 * Every square a token can walk to with this many feet of movement, and what the shortest way there costs:
 * round walls, closed doors and foes, never ending on another creature. The square it stands on is left out.
 */
export function reachWithin(scene: MoveScene, mover: MoverLike, feet: number, opts: RouteOpts = {}): Map<string, number> {
  const out = new Map<string, number>()
  if (feet <= 0) return out
  const rule = opts.rule ?? '5'
  const n = sizeSquares(mover.size as TokenSize)
  const flying = (mover.elevation ?? 0) > 0
  const from = parseCell(mover.cell)
  const { g, others, foe } = gridFor(scene, mover, opts)
  const W = g.cols
  const square = scene.grid.feet ?? 5
  // Two layers: an even and an odd number of diagonals so far (5-10-5 counts every second one double).
  const cost = new Float64Array(W * g.rows * 2).fill(Infinity)
  const heap = new Heap()
  const start = (from.row * W + from.col) * 2
  cost[start] = 0
  heap.push(0, start)
  while (heap.size) {
    const s = heap.pop()
    const odd = s & 1
    const i = s >> 1
    const c = i % W
    const r = (i - c) / W
    for (const [dx, dy] of NEIGHBOURS) {
      const nc = c + dx
      const nr = r + dy
      if (nc < 0 || nr < 0 || nc + n > W || nr + n > g.rows || !g.canStep(c, r, dx, dy, n, flying)) continue
      let shut = false
      for (let dc = 0; dc < n && !shut; dc++) for (let dr = 0; dr < n; dr++) if (foe[(nr + dr) * W + nc + dc]) shut = true
      if (shut) continue
      const diagonal = dx !== 0 && dy !== 0
      const total = cost[s] + stepFeet(g, { col: c, row: r }, nc, nr, n, odd === 1, rule, square)
      const to = (nr * W + nc) * 2 + (diagonal && rule === '5-10-5' ? 1 - odd : odd)
      if (total > feet || total >= cost[to]) continue
      cost[to] = total
      heap.push(total, to)
    }
  }
  for (let r = 0; r + n <= g.rows; r++)
    for (let c = 0; c + n <= W; c++) {
      const best = Math.min(cost[(r * W + c) * 2], cost[(r * W + c) * 2 + 1])
      if (!Number.isFinite(best) || (r === from.row && c === from.col)) continue
      if (others.some((o) => overlap({ col: c, row: r }, n, o.cell, o.n))) continue
      out.set(formatCell({ col: c, row: r }), best)
    }
  return out
}

/** What a walked path costs in feet of movement (difficult ground and window sills count double, unlike the distance itself). */
export function walkFeet(scene: MoveScene, mover: MoverLike, path: string[], rule: DiagonalRule = '5'): number {
  const g = new MoveGrid(scene, false)
  const n = sizeSquares(mover.size as TokenSize)
  const square = scene.grid.feet ?? 5
  // Every square on the way (a path may list only its corners).
  const cells = path.map((p) => parseCell(p)).reduce<Cell[]>((all, c) => (all.length ? [...all, ...straight(all[all.length - 1], c).slice(1)] : [c]), [])
  let total = 0
  let diagonals = 0
  for (let i = 1; i < cells.length; i++) {
    const diagonal = cells[i].col !== cells[i - 1].col && cells[i].row !== cells[i - 1].row
    total += stepFeet(g, cells[i - 1], cells[i].col, cells[i].row, n, diagonals % 2 === 1, rule, square)
    if (diagonal) diagonals++
  }
  return total
}
