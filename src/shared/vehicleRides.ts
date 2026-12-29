/**
 * Vehicles that carry tokens: carts, wagons, carriages and boats. A token whose squares all lie
 * on a vehicle's squares is aboard it (token.aboard = the vehicle's id); when the vehicle moves,
 * everyone aboard moves with it, keeping their places on it. Stepping off the vehicle's squares
 * gets a token off. Boats keep to water when the map has water drawn on it.
 *
 * Shared by the main process (which keeps token.aboard right after every change to a scene) and
 * the window (which carries riders along while the player drags a vehicle).
 */
import { formatCell, parseCell, type Cell } from './grid'
import { sizeSquares, type TokenSize } from './geometry'

/** Boats by name: the name ends with the boat ("Ferry", "Fishing Boat 2", "Longship"; not "Ship's Captain"). */
export const BOAT_MATCH = /\b(boat|rowboat|rowing boat|skiff|punt|raft|canoe|coracle|dinghy|ferry|barge|keelboat|longship|sailboat|sailing boat|ship|cog|galley|sloop|knarr|galleon|caravel|carrack|brig|brigantine|frigate|schooner|warship)s?( \d+)?$/i

/** A ship that flies: drawn as a boat, and it goes anywhere. */
export const AIRSHIP = /\b(?:air|sky|cloud|flying )[ -]?(?:ship|galleon|barge|boat)s?( \d+)?$/i

/** What a vehicle check needs to know about a token (a scene token or the window's view of one). */
export interface RideLike {
  id: string
  name: string
  cell: string
  /** The floor of the map it is on (left out: the ground floor). */
  floor?: number
  size: string
  /** Creature type; "vehicle" or "boat" for vehicles (scene tokens). */
  kind?: string
  /** The window's view: "land" or "boat" for vehicles. */
  vehicle?: 'land' | 'boat'
  /** The vehicle it rides on (by id). */
  aboard?: string
  spell?: unknown
}

/** Is it a vehicle, and which sort: land (carts, wagons, carriages) or boat. */
export function vehicleKind(t: Pick<RideLike, 'kind' | 'vehicle' | 'name'>): 'land' | 'boat' | null {
  if (t.vehicle) return t.vehicle
  const k = t.kind?.toLowerCase()
  if ((k === 'boat' || k === 'ship' || k === 'vehicle') && AIRSHIP.test(t.name.trim())) return 'land'
  if (k === 'boat' || k === 'ship') return 'boat'
  if (k === 'vehicle') return BOAT_MATCH.test(t.name.trim()) ? 'boat' : 'land'
  return null
}

export const isVehicle = (t: Pick<RideLike, 'kind' | 'vehicle' | 'name'>): boolean => vehicleKind(t) !== null

function squaresOf(t: Pick<RideLike, 'cell' | 'size'>): { at: Cell; n: number } | null {
  try {
    return { at: parseCell(t.cell), n: sizeSquares(t.size as TokenSize) }
  } catch {
    return null
  }
}

/** Do all of a token's squares lie on the vehicle's squares (on the same floor)? */
export function standsOn(t: Pick<RideLike, 'cell' | 'size' | 'floor'>, v: Pick<RideLike, 'cell' | 'size' | 'floor'>): boolean {
  if ((t.floor ?? 0) !== (v.floor ?? 0)) return false
  const a = squaresOf(t)
  const b = squaresOf(v)
  if (!a || !b) return false
  return a.at.col >= b.at.col && a.at.row >= b.at.row && a.at.col + a.n <= b.at.col + b.n && a.at.row + a.n <= b.at.row + b.n
}

/** The vehicle a token stands on (the smallest, if one stands on another), else undefined. */
export function vehicleUnder<T extends RideLike>(tokens: T[], t: RideLike): T | undefined {
  if (isVehicle(t) || t.spell) return undefined
  let best: T | undefined
  for (const v of tokens) {
    if (v.id === t.id || !isVehicle(v) || !standsOn(t, v)) continue
    if (!best || sizeSquares(v.size as TokenSize) < sizeSquares(best.size as TokenSize)) best = v
  }
  return best
}

/** Everyone aboard a vehicle. */
export function ridersOf<T extends RideLike>(tokens: T[], vehicleId: string): T[] {
  return tokens.filter((t) => t.aboard === vehicleId && t.id !== vehicleId)
}

/** A path moved by (dc, dr): where a rider goes when its vehicle walks that path. */
export function shiftPath(path: string[], dc: number, dr: number): string[] {
  return path.map((p) => {
    const c = parseCell(p)
    return formatCell({ col: c.col + dc, row: c.row + dr })
  })
}

/** A rider's place on its vehicle: squares from the vehicle's top-left square. */
export function seatOf(rider: Pick<RideLike, 'cell'>, vehicle: Pick<RideLike, 'cell'>): { dc: number; dr: number } {
  const a = parseCell(rider.cell)
  const b = parseCell(vehicle.cell)
  return { dc: a.col - b.col, dr: a.row - b.row }
}

/**
 * Free places aboard for tokens getting on, in order: each a top-left square on the vehicle that
 * nobody aboard (or getting on before it) stands on. null for a token that doesn't fit.
 */
export function seatsAboard(vehicle: RideLike, aboard: RideLike[], boarding: { size: string }[]): (string | null)[] {
  const v = squaresOf(vehicle)
  if (!v) return boarding.map(() => null)
  const taken = new Set<string>()
  const mark = (c: Cell, n: number): void => {
    for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) taken.add(`${c.col + dc},${c.row + dr}`)
  }
  for (const r of aboard) {
    const q = squaresOf(r)
    if (q) mark(q.at, q.n)
  }
  return boarding.map((b) => {
    const n = sizeSquares(b.size as TokenSize)
    // Back to front, so the front (the driver's box, the bow) fills last.
    for (let r = v.at.row + v.n - n; r >= v.at.row; r--)
      for (let c = v.at.col; c + n <= v.at.col + v.n; c++) {
        let free = true
        for (let dc = 0; dc < n && free; dc++) for (let dr = 0; dr < n && free; dr++) if (taken.has(`${c + dc},${r + dr}`)) free = false
        if (!free) continue
        mark({ col: c, row: r }, n)
        return formatCell({ col: c, row: r })
      }
    return null
  })
}

/** How many of a size fit on a vehicle: a Large cart holds 4 Medium, a Huge wagon 9. */
export function roomAboard(vehicle: Pick<RideLike, 'size'>, size = 'medium'): number {
  const v = sizeSquares(vehicle.size as TokenSize)
  const n = sizeSquares(size as TokenSize)
  return Math.floor(v / n) ** 2
}

/**
 * After any change to a scene: riders whose vehicle moved (by a move, a push, a teleport or the GM's
 * edit) go with it, keeping their places, unless they moved themselves in the same change; then
 * everyone whose square changed gets on or off by where they now stand. Riders of a vehicle that is
 * gone get off where they are.
 */
export function settleAboard<T extends RideLike>(before: T[] | undefined, after: T[]): T[] {
  const was = new Map((before ?? []).map((t) => [t.id, t]))
  const vehicles = new Map(after.filter((t) => isVehicle(t)).map((t) => [t.id, t]))
  // 1. carry riders of vehicles that moved
  const carried = new Set<string>()
  let out = after.map((t) => {
    if (!t.aboard) return t
    const v = vehicles.get(t.aboard)
    const prevV = was.get(t.aboard)
    const prevT = was.get(t.id)
    const moved = (a: RideLike, b: RideLike): boolean => a.cell !== b.cell || (a.floor ?? 0) !== (b.floor ?? 0)
    if (!v || !prevV || !prevT || !moved(prevV, v) || moved(prevT, t)) return t
    try {
      const a = parseCell(prevV.cell)
      const b = parseCell(v.cell)
      const c = parseCell(t.cell)
      carried.add(t.id)
      return { ...t, cell: formatCell({ col: c.col + b.col - a.col, row: c.row + b.row - a.row }), ...(t.floor || v.floor ? { floor: v.floor } : {}) }
    } catch {
      return t
    }
  })
  // 2. on or off by where they stand (only those who moved, are new, or whose vehicle went)
  out = out.map((t) => {
    if (carried.has(t.id) || isVehicle(t)) {
      if (isVehicle(t) && t.aboard) {
        const { aboard: _a, ...rest } = t
        return rest as T
      }
      return t
    }
    const prev = was.get(t.id)
    const lost = !!t.aboard && !vehicles.has(t.aboard)
    const vehicleMoved = !!t.aboard && was.get(t.aboard)?.cell !== vehicles.get(t.aboard)?.cell
    if (prev && prev.cell === t.cell && (prev.floor ?? 0) === (t.floor ?? 0) && prev.size === t.size && !lost && !vehicleMoved && prev.aboard === t.aboard) return t
    const v = vehicleUnder(out, t)
    if (v?.id === t.aboard) return t
    if (v) return { ...t, aboard: v.id }
    if (!t.aboard) return t
    const { aboard: _a, ...rest } = t
    return rest as T
  })
  return out
}
