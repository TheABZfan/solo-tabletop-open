/**
 * Rooms and corridors (dungeon, crypt, ruins): rooms placed apart, joined by a spanning tree of
 * corridors plus a few loops, doors where corridors meet rooms.
 */
import { CellGrid, CORRIDOR, SOLID, type Opening, type Room, type Side } from './cells'
import type { Rng } from './rng'

export interface RoomsOptions {
  rooms: number
  /** Room size range (squares, each side). */
  minSize: number
  maxSize: number
  /** Share of extra corridors beyond the tree (loops). */
  loops: number
  /** Squares that must lie inside a room (stairs from the level above). */
  anchors: { x: number; y: number; w: number; h: number }[]
  /** Which edge the way in is on (null when the way in is stairs). */
  entrance: Side | null
}

export interface RoomsLayout {
  rooms: Room[]
  /** Pairs of rooms joined by corridors; `tree` ones are needed to reach everything. */
  links: { a: number; b: number; tree: boolean; openings: Opening[] }[]
  entrance: { x: number; y: number }
  /** The room the way in leads to. */
  entranceRoom: number
}

const overlaps = (a: Room, b: Room, gap: number): boolean =>
  a.x0 - gap <= b.x1 && b.x0 - gap <= a.x1 && a.y0 - gap <= b.y1 && b.y0 - gap <= a.y1

export function layRooms(g: CellGrid, o: RoomsOptions, rng: Rng): RoomsLayout {
  const rooms: Room[] = []
  const margin = 1
  const tryRoom = (x0: number, y0: number, w: number, h: number): boolean => {
    const r: Room = { n: rooms.length + 1, name: '', x0, y0, x1: x0 + w - 1, y1: y0 + h - 1, contents: [] }
    if (r.x0 < margin || r.y0 < margin || r.x1 > g.cols - 1 - margin || r.y1 > g.rows - 1 - margin) return false
    if (rooms.some((q) => overlaps(q, r, 2))) return false
    rooms.push(r)
    return true
  }
  // Rooms round each anchor first.
  for (const a of o.anchors) {
    for (let t = 0; t < 60; t++) {
      const w = Math.max(a.w + 2, rng.int(o.minSize, o.maxSize))
      const h = Math.max(a.h + 2, rng.int(o.minSize, o.maxSize))
      const x0 = a.x - rng.int(1, Math.max(1, w - a.w - 1))
      const y0 = a.y - rng.int(1, Math.max(1, h - a.h - 1))
      if (tryRoom(x0, y0, w, h)) break
      if (t === 59) {
        // Squeeze: the smallest room that holds it.
        tryRoom(Math.max(1, a.x - 1), Math.max(1, a.y - 1), a.w + 2, a.h + 2)
      }
    }
  }
  let tries = 0
  while (rooms.length < o.rooms && tries++ < o.rooms * 80) {
    const w = rng.int(o.minSize, o.maxSize)
    const h = rng.int(o.minSize, o.maxSize)
    tryRoom(rng.int(margin, g.cols - w - margin), rng.int(margin, g.rows - h - margin), w, h)
  }
  for (const r of rooms) g.fillRect(r.x0, r.y0, r.x1, r.y1, r.n)

  // Spanning tree by closeness (Prim), then loops.
  const centre = (r: Room): [number, number] => [Math.floor((r.x0 + r.x1) / 2), Math.floor((r.y0 + r.y1) / 2)]
  const dist = (a: Room, b: Room): number => {
    const [ax, ay] = centre(a)
    const [bx, by] = centre(b)
    return Math.abs(ax - bx) + Math.abs(ay - by)
  }
  const links: RoomsLayout['links'] = []
  const inTree = new Set([0])
  while (inTree.size < rooms.length) {
    let best: [number, number, number] | null = null
    for (const i of inTree)
      for (let j = 0; j < rooms.length; j++) {
        if (inTree.has(j)) continue
        const d = dist(rooms[i], rooms[j])
        if (!best || d < best[2]) best = [i, j, d]
      }
    if (!best) break
    inTree.add(best[1])
    links.push({ a: best[0] + 1, b: best[1] + 1, tree: true, openings: [] })
  }
  const extra: [number, number, number][] = []
  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      if (links.some((l) => (l.a === i + 1 && l.b === j + 1) || (l.a === j + 1 && l.b === i + 1))) continue
      extra.push([i, j, dist(rooms[i], rooms[j])])
    }
  extra.sort((a, b) => a[2] - b[2])
  const loops = Math.round(rooms.length * o.loops)
  for (const [i, j] of extra.slice(0, loops * 2).filter(() => rng.chance(0.5)).slice(0, loops)) links.push({ a: i + 1, b: j + 1, tree: false, openings: [] })

  for (const l of links) l.openings = carveCorridor(g, rooms[l.a - 1], rooms[l.b - 1], rng)

  // The way in.
  let entrance = { x: 0, y: 0 }
  let entranceRoom = 1
  if (o.entrance && rooms.length) {
    const side = o.entrance
    const near = (r: Room): number => (side === 'n' ? r.y0 : side === 's' ? g.rows - 1 - r.y1 : side === 'w' ? r.x0 : g.cols - 1 - r.x1)
    const er = [...rooms].sort((a, b) => near(a) - near(b))[0]
    entranceRoom = er.n
    const [cx, cy] = centre(er)
    const x = side === 'n' || side === 's' ? cx : side === 'w' ? 0 : g.cols - 1
    const y = side === 'e' || side === 'w' ? cy : side === 'n' ? 0 : g.rows - 1
    // A passage from the map edge into the room.
    let px = x
    let py = y
    const [dx, dy] = side === 'n' ? [0, 1] : side === 's' ? [0, -1] : side === 'w' ? [1, 0] : [-1, 0]
    let prev: [number, number] | null = null
    while (g.inside(px, py) && g.get(px, py) !== er.n) {
      if (g.get(px, py) === SOLID) g.set(px, py, CORRIDOR)
      prev = [px, py]
      px += dx
      py += dy
    }
    if (prev && g.inside(px, py)) {
      const s: Side = side === 'n' ? 's' : side === 's' ? 'n' : side === 'w' ? 'e' : 'w'
      if (g.get(prev[0], prev[1]) === CORRIDOR) g.addOpening({ x: prev[0], y: prev[1], side: s, kind: 'arch' })
    }
    g.openEdge(x, y, side)
    entrance = { x, y }
  } else if (rooms.length) {
    const [cx, cy] = centre(rooms[0])
    entrance = { x: cx, y: cy }
  }
  return { rooms, links, entrance, entranceRoom }
}

/** An L-shaped corridor between two room centres; openings where it enters and leaves rooms. */
function carveCorridor(g: CellGrid, a: Room, b: Room, rng: Rng): Opening[] {
  const made: Opening[] = []
  const ax = rng.int(a.x0, a.x1)
  const ay = rng.int(a.y0, a.y1)
  const bx = rng.int(b.x0, b.x1)
  const by = rng.int(b.y0, b.y1)
  const path: [number, number][] = []
  const horizFirst = rng.chance(0.5)
  let x = ax
  let y = ay
  path.push([x, y])
  const stepX = (): void => {
    while (x !== bx) {
      x += Math.sign(bx - x)
      path.push([x, y])
    }
  }
  const stepY = (): void => {
    while (y !== by) {
      y += Math.sign(by - y)
      path.push([x, y])
    }
  }
  if (horizFirst) {
    stepX()
    stepY()
  } else {
    stepY()
    stepX()
  }
  for (let i = 1; i < path.length; i++) {
    const [px, py] = path[i - 1]
    const [cx, cy] = path[i]
    if (g.get(cx, cy) === SOLID) g.set(cx, cy, CORRIDOR)
    const from = g.get(px, py)
    const to = g.get(cx, cy)
    if (from !== to) {
      const side: Side = cx > px ? 'e' : cx < px ? 'w' : cy > py ? 's' : 'n'
      const before = g.openings.length
      g.addOpening({ x: px, y: py, side, kind: 'door' })
      if (g.openings.length > before) made.push(g.openings[g.openings.length - 1])
    }
  }
  return made
}
