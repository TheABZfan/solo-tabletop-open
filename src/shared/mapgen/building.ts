/**
 * Buildings: an outer wall split into rooms (a split tree), a door through every split so each
 * room can be reached, and a front door.
 */
import { CellGrid, type Room, type Side } from './cells'
import type { Rng } from './rng'

export interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface BuildingLayout {
  rooms: Room[]
  front: { x: number; y: number; side: Side } | null
}

/**
 * Split a box into rooms. `first` is the next room number. Every split gets a door, so all rooms are
 * joined. `anchors` must not be cut by a wall.
 */
export function layBuilding(
  g: CellGrid,
  box: Box,
  o: { rooms: number; minSide: number; first: number; front: Side | null; anchors: { x: number; y: number; w: number; h: number }[] },
  rng: Rng
): BuildingLayout {
  const leaves: Box[] = []
  const splits: { box: Box; at: number; vertical: boolean }[] = []
  const cuts = (b: Box, at: number, vertical: boolean): boolean =>
    o.anchors.some((a) =>
      vertical ? a.x < at && a.x + a.w > at && a.y <= b.y1 && a.y + a.h - 1 >= b.y0 : a.y < at && a.y + a.h > at && a.x <= b.x1 && a.x + a.w - 1 >= b.x0
    )
  const split = (b: Box, depth: number): void => {
    const w = b.x1 - b.x0 + 1
    const h = b.y1 - b.y0 + 1
    const area = w * h
    const target = ((box.x1 - box.x0 + 1) * (box.y1 - box.y0 + 1)) / Math.max(1, o.rooms)
    const canV = w >= o.minSide * 2
    const canH = h >= o.minSide * 2
    if ((!canV && !canH) || (area < target * 1.3 && depth > 0) || depth > 6) {
      leaves.push(b)
      return
    }
    for (let t = 0; t < 8; t++) {
      const vertical = canV && (!canH || (w > h ? rng.chance(0.75) : rng.chance(0.25)))
      const lo = (vertical ? b.x0 : b.y0) + o.minSide
      const hi = (vertical ? b.x1 : b.y1) - o.minSide + 1
      if (hi < lo) continue
      const at = rng.int(lo, hi)
      if (cuts(b, at, vertical)) continue
      splits.push({ box: b, at, vertical })
      if (vertical) {
        split({ ...b, x1: at - 1 }, depth + 1)
        split({ ...b, x0: at }, depth + 1)
      } else {
        split({ ...b, y1: at - 1 }, depth + 1)
        split({ ...b, y0: at }, depth + 1)
      }
      return
    }
    leaves.push(b)
  }
  split(box, 0)
  const rooms: Room[] = leaves.map((b, i) => ({ n: o.first + i, name: '', ...b, contents: [] }))
  for (const r of rooms) g.fillRect(r.x0, r.y0, r.x1, r.y1, r.n)
  // A door on every split line, where the rooms on both sides meet.
  for (const s of splits) {
    const spots: [number, number][] = []
    if (s.vertical) {
      for (let y = s.box.y0; y <= s.box.y1; y++) if (g.isFloor(s.at - 1, y) && g.isFloor(s.at, y) && g.get(s.at - 1, y) !== g.get(s.at, y)) spots.push([s.at - 1, y])
    } else {
      for (let x = s.box.x0; x <= s.box.x1; x++) if (g.isFloor(x, s.at - 1) && g.isFloor(x, s.at) && g.get(x, s.at - 1) !== g.get(x, s.at)) spots.push([x, s.at - 1])
    }
    // Not in a corner: keep a square of wall either side where possible.
    const inner = spots.filter(([x, y]) =>
      s.vertical ? g.get(x, y - 1) === g.get(x, y) && g.get(x, y + 1) === g.get(x, y) : g.get(x - 1, y) === g.get(x, y) && g.get(x + 1, y) === g.get(x, y)
    )
    const pick = (inner.length ? inner : spots).length ? rng.pick(inner.length ? inner : spots) : null
    if (pick) g.addOpening({ x: pick[0], y: pick[1], side: s.vertical ? 'e' : 's', kind: 'door' })
  }
  // Rooms not joined (a split whose two sides only touched other leaves): join neighbours until all reach.
  const start = rooms[0]
  for (let pass = 0; pass < rooms.length; pass++) {
    const seen = g.reach(start.x0, start.y0)
    const cut = rooms.find((r) => !seen[g.idx(r.x0, r.y0)])
    if (!cut) break
    let done = false
    for (let y = cut.y0; y <= cut.y1 && !done; y++)
      for (let x = cut.x0; x <= cut.x1 && !done; x++)
        for (const [dx, dy, side] of [
          [1, 0, 'e'],
          [-1, 0, 'w'],
          [0, 1, 's'],
          [0, -1, 'n']
        ] as [number, number, Side][]) {
          const nx = x + dx
          const ny = y + dy
          if (g.isFloor(nx, ny) && seen[g.idx(nx, ny)] && g.get(nx, ny) !== cut.n && rooms.some((r) => r.n === g.get(nx, ny))) {
            g.addOpening({ x, y, side, kind: 'door' })
            done = true
            break
          }
        }
  }
  // Front door on the chosen side, into the room that touches it.
  let front: BuildingLayout['front'] = null
  if (o.front) {
    const s = o.front
    const along: [number, number][] = []
    if (s === 'n' || s === 's') for (let x = box.x0 + 1; x < box.x1; x++) along.push([x, s === 'n' ? box.y0 : box.y1])
    else for (let y = box.y0 + 1; y < box.y1; y++) along.push([s === 'w' ? box.x0 : box.x1, y])
    // Prefer the biggest room on that side, and the middle of its wall.
    const byRoom = new Map<number, [number, number][]>()
    for (const p of along) {
      const r = g.get(p[0], p[1])
      byRoom.set(r, [...(byRoom.get(r) ?? []), p])
    }
    const roomArea = (n: number): number => {
      const r = rooms.find((q) => q.n === n)!
      return (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)
    }
    const best = [...byRoom.keys()].sort((a, b) => roomArea(b) - roomArea(a))[0]
    const spots = byRoom.get(best) ?? along
    const [fx, fy] = spots[Math.floor(spots.length / 2)]
    front = { x: fx, y: fy, side: s }
  }
  return { rooms, front }
}
