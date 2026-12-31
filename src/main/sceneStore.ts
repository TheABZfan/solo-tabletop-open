import { nameOf, spanOf } from '../shared/openings'
import { SceneSchema, type Scene, type Shape, type Token } from '../shared/scene'
import { CellError, formatCell, parseCell, type Cell, type GridSize } from '../shared/grid'
import { assertFits, facingToward, pathFeet, type DiagonalRule, type TokenSize } from '../shared/geometry'
import { floorHeight, floorName, floorOf, levelsOf, onFloor, parseFloorCell } from '../shared/floors'
import { JsonStore, TableError } from './jsonStore'
import { MoveError, planRoute, type RouteOpts } from '../shared/movement'
import { isVehicle, ridersOf, seatOf, settleAboard, shiftPath } from '../shared/vehicleRides'

export { TableError }

export interface MoveResult {
  token: Token
  from: string
  to: string
  /** Squares visited, start first. */
  path: string[]
  feet: number
  /** Where it turned (start, corners, waypoints, end): for the log. Same as path for unrouted moves. */
  turns: string[]
  /** It went round a wall or creature (not the straight lines between the given squares). */
  rerouted: boolean
  /** A big creature that squeezed through (a space one size smaller). */
  squeezed: boolean
  /** A vehicle's riders, carried along: each walks the vehicle's path from its own place aboard. */
  riders: { token: Token; path: string[] }[]
}

function cellIn(ref: string, grid: GridSize, what: string): Cell {
  try {
    return parseCell(ref, grid)
  } catch (err) {
    throw new TableError(`${what}: ${(err as Error).message}`)
  }
}

/** Corners run from A1 (top-left) to one past the last square. */
function cornerIn(ref: string, grid: GridSize, what: string): Cell {
  try {
    return parseCell(ref, { cols: grid.cols + 1, rows: grid.rows + 1 })
  } catch (err) {
    throw new TableError(
      `${what}: ${(err as Error).message.replace(/This map runs.*$/, '')}Corner points run from A1 to ${formatCell({
        col: grid.cols,
        row: grid.rows
      })} (one past the last square, for the far edges).`
    )
  }
}

export function validateShape(sh: Shape, i: number, grid: GridSize): void {
  const what = `map shape #${i + 1} (${sh.type})`
  switch (sh.type) {
    case 'rect':
      cellIn(sh.from, grid, what)
      cellIn(sh.to, grid, what)
      break
    case 'circle':
      cellIn(sh.center, grid, what)
      break
    case 'polygon':
    case 'line':
      sh.points.forEach((p) => {
        if (typeof p === 'string') cornerIn(p, grid, what)
        else if (p[0] > grid.cols || p[1] > grid.rows)
          throw new TableError(`${what}: the point [${p[0]}, ${p[1]}] is off the map (it runs to [${grid.cols}, ${grid.rows}]).`)
      })
      break
    case 'door':
    case 'window':
      cellIn(sh.cell, grid, what)
      if (spanOf(sh) > 1) {
        const c = parseCell(sh.cell)
        const wide = sh.side === 'n' || sh.side === 's'
        if ((wide ? c.col : c.row) + spanOf(sh) > (wide ? grid.cols : grid.rows)) throw new TableError(`${what}: the ${nameOf(sh)} at ${sh.cell} is ${spanOf(sh)} squares wide, counted ${wide ? 'east' : 'south'} from there, and runs off the map. Start it further ${wide ? 'west' : 'north'}, or give it a smaller span.`)
      }
      break
    case 'label':
    case 'light':
    case 'object':
      cellIn(sh.cell, grid, what)
      break
  }
}

export function validateScene(s: Scene): void {
  s.map.forEach((sh, i) => validateShape(sh, i, s.grid))
  const levels = new Set([0])
  for (const f of s.floors ?? []) {
    if (levels.has(f.level)) throw new Error(`Two floors are both level ${f.level}. Each floor needs its own level.`)
    levels.add(f.level)
    f.map.forEach((sh, i) => {
      try {
        validateShape(sh, i, s.grid)
      } catch (err) {
        throw new Error(`Floor ${f.level} ("${f.name}"), ${(err as Error).message}`)
      }
    })
  }
  const order = levelsOf(s)
  order.slice(1).forEach((l, i) => {
    if (floorHeight(s, l) <= floorHeight(s, order[i]))
      throw new Error(`"${floorName(s, l)}" (level ${l}, ${floorHeight(s, l)} ft) must lie higher than "${floorName(s, order[i])}" (level ${order[i]}, ${floorHeight(s, order[i])} ft).`)
  })
  for (const l of order)
    for (const sh of onFloor(s, l).map) {
      if (sh.type !== 'object' || !sh.to || !('floor' in sh.to)) continue
      if (sh.to.floor === l) throw new Error(`The ${sh.what} at ${sh.cell} lead to their own floor (${l}).`)
      if (sh.to.cell) cellIn(sh.to.cell, s.grid, `The ${sh.what} at ${sh.cell}`)
    }
  const ids = new Set<string>()
  for (const t of s.tokens) {
    if (ids.has(t.id.toLowerCase())) throw new Error(`Two tokens share the id "${t.id}". Ids must be unique.`)
    ids.add(t.id.toLowerCase())
    if (!levels.has(floorOf(t))) throw new Error(`Token "${t.name}" is on floor ${t.floor}, which this map doesn't have (it has ${order.join(', ')}).`)
    let c: Cell
    try {
      c = parseCell(t.cell, s.grid)
      assertFits(c, t.size as TokenSize, s.grid, t.name)
    } catch (err) {
      throw new Error(`Token "${t.name}": ${(err as Error).message}`)
    }
  }
}

/**
 * The current scene. The scene file on disk is the source of truth: tool calls write it,
 * and edits made by anyone else are picked up by the watcher.
 */
export class SceneStore extends JsonStore<typeof SceneSchema> {
  constructor(file: string) {
    super(file, SceneSchema, { validate: validateScene })
  }

  /** Every change keeps riders with their vehicles, and gets tokens on and off by where they stand. */
  override update<R>(fn: (cur: Scene) => { next: Scene; result: R } | Promise<{ next: Scene; result: R }>): Promise<R> {
    return super.update(async (cur) => {
      const out = await fn(cur)
      return { ...out, next: { ...out.next, tokens: settleAboard(cur.tokens, out.next.tokens) } }
    })
  }

  findToken(ref: string, scene: Scene | null = this.current): Token {
    if (!scene) throw new TableError(this.lastError ?? 'No scene is loaded.')
    const key = ref.trim().toLowerCase()
    const token =
      scene.tokens.find((t) => t.id.toLowerCase() === key) ?? scene.tokens.find((t) => t.name.toLowerCase() === key)
    if (!token) {
      const names = scene.tokens.map((t) => `"${t.name}" (id ${t.id})`).join(', ')
      throw new TableError(`There is no token called "${ref}". Tokens on this map: ${names || 'none'}.`)
    }
    return token
  }

  /**
   * Move a token, optionally through waypoints. `steps` are the squares after the start,
   * ending at the destination. `check` may refuse the move (used for the player's permission rule).
   */
  moveToken(
    ref: string,
    steps: string[],
    opts: { rule?: DiagonalRule; check?: (t: Token) => void; route?: Omit<RouteOpts, 'rule'> } = {}
  ): Promise<MoveResult> {
    if (!steps.length) return Promise.reject(new TableError('Say where to move the token.'))
    return this.update((scene) => {
      const token = this.findToken(ref, scene)
      opts.check?.(token)
      const cells: Cell[] = [parseCell(token.cell)]
      // Walls, closed doors and other creatures: the move goes the legal way round, or is refused.
      steps = steps.map((s) => {
        const q = parseFloorCell(s)
        if (q?.floor !== undefined && q.floor !== floorOf(token)) throw new TableError(`${token.name} is on ${floorName(scene, floorOf(token))}: walking doesn't take it to floor ${q.floor}. Move it to the stairs, then use change_floor.`)
        return q?.cell ?? s
      })
      let squares = steps
      let routed: { turns: string[]; rerouted: boolean; squeezed: boolean } | null = null
      if (opts.route) {
        for (const s of steps) cellIn(s, scene.grid, token.name)
        try {
          const r = planRoute(onFloor(scene, floorOf(token)), token, steps, { ...opts.route, rule: opts.rule })
          routed = { turns: r.turns, rerouted: r.rerouted, squeezed: r.squeezed }
          squares = r.path.length > 1 ? r.path.slice(1) : [token.cell]
        } catch (err) {
          if (err instanceof MoveError || err instanceof CellError) throw new TableError(err.message)
          throw err
        }
      }
      for (const s of squares) {
        let c: Cell
        try {
          c = parseCell(s, scene.grid)
          assertFits(c, token.size as TokenSize, scene.grid, token.name)
        } catch (err) {
          if (err instanceof CellError) throw new TableError(err.message)
          throw err
        }
        cells.push(c)
      }
      const target = formatCell(cells[cells.length - 1])
      const from = formatCell(cells[0])
      const { total } = pathFeet(cells, opts.rule ?? '5', scene.grid.feet)
      // It turns to face the way it went (its last step that changed square).
      let facing = token.facing
      for (let i = cells.length - 1; i > 0; i--) {
        const a = cells[i - 1]
        const b = cells[i]
        if (a.col !== b.col || a.row !== b.row) {
          facing = facingToward({ x: a.col, y: a.row }, { x: b.col, y: b.row })
          break
        }
      }
      const moved = { ...token, cell: target, ...(facing !== undefined ? { facing } : {}) }
      // A vehicle carries its riders: each keeps its place aboard and faces the way the vehicle goes.
      const riders: MoveResult['riders'] = []
      const carried = new Map<string, Token>()
      if (isVehicle(token))
        for (const r of ridersOf(scene.tokens, token.id)) {
          const { dc, dr } = seatOf(r, token)
          const path = shiftPath(cells.map(formatCell), dc, dr)
          const rt = { ...r, cell: path[path.length - 1], ...(facing !== undefined ? { facing } : {}) }
          carried.set(r.id, rt)
          riders.push({ token: rt, path })
        }
      return {
        next: { ...scene, tokens: scene.tokens.map((t) => (t.id === token.id ? moved : carried.get(t.id) ?? t)) },
        result: {
          token: moved,
          from,
          to: target,
          path: cells.map(formatCell),
          feet: total,
          turns: routed?.turns ?? cells.map(formatCell),
          rerouted: routed?.rerouted ?? false,
          squeezed: routed?.squeezed ?? false,
          riders
        }
      }
    })
  }

  /** The squares a move would take, start first, without making it. Null when it isn't possible. */
  wayOf(token: Token, steps: string[], route: RouteOpts): string[] | null {
    const scene = this.current
    if (!scene) return null
    try {
      return planRoute(onFloor(scene, floorOf(token)), token, steps.map((s) => parseFloorCell(s)?.cell ?? s), route).path
    } catch (err) {
      if (err instanceof MoveError || err instanceof CellError) return null
      throw err
    }
  }

  addToken(token: Token): Promise<Token> {
    return this.update((scene) => {
      if (scene.tokens.some((t) => t.id.toLowerCase() === token.id.toLowerCase())) {
        throw new TableError(`A token with id "${token.id}" is already on this map. Pick another id.`)
      }
      return { next: { ...scene, tokens: [...scene.tokens, token] }, result: token }
    })
  }

  updateToken(ref: string, patch: (t: Token) => Token): Promise<Token> {
    return this.update((scene) => {
      const token = this.findToken(ref, scene)
      const next = patch({ ...token })
      return { next: { ...scene, tokens: scene.tokens.map((t) => (t.id === token.id ? next : t)) }, result: next }
    })
  }

  removeToken(ref: string): Promise<Token> {
    return this.update((scene) => {
      const token = this.findToken(ref, scene)
      return { next: { ...scene, tokens: scene.tokens.filter((t) => t.id !== token.id) }, result: token }
    })
  }

  setMap(fn: (s: Scene) => Partial<Scene>): Promise<Scene> {
    return this.update((scene) => {
      const next = { ...scene, ...fn(scene) }
      return { next, result: next }
    })
  }
}
