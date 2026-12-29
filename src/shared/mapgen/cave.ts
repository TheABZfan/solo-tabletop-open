/**
 * Natural caves: noise smoothed by a cellular automaton, pockets joined by tunnels, split into
 * chambers for the key, outlined with rounded rock walls.
 */
import type { Shape } from '../scene'
import { CellGrid, CORRIDOR, SOLID, type Room, type Side } from './cells'
import { area, blob, round2, smooth, traceLoops, type P } from './outline'
import type { Rng } from './rng'

export interface CaveOptions {
  chambers: number
  anchors: { x: number; y: number; w: number; h: number }[]
  entrance: Side | null
  /** Open share of the map at the start (0.5 normal; higher for roomier caves). */
  openness?: number
}

export interface CaveLayout {
  rooms: Room[]
  entrance: { x: number; y: number }
  chamberOf: Int16Array
}

const N8 = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1]
]
const N4: [number, number, Side][] = [
  [0, -1, 'n'],
  [1, 0, 'e'],
  [0, 1, 's'],
  [-1, 0, 'w']
]

export function layCave(g: CellGrid, o: CaveOptions, rng: Rng): CaveLayout {
  const { cols, rows } = g
  let open = new Uint8Array(cols * rows)
  const fill = o.openness ?? 0.5
  for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) open[y * cols + x] = rng.chance(fill) ? 1 : 0
  for (let it = 0; it < 5; it++) {
    const nxt = new Uint8Array(cols * rows)
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1; x++) {
        let walls = 0
        for (const [dx, dy] of N8) if (!open[(y + dy) * cols + x + dx]) walls++
        const self = open[y * cols + x]
        nxt[y * cols + x] = walls >= 5 || (!self && walls >= 4) ? 0 : 1
      }
    open = nxt
  }
  const carve = (cx: number, cy: number, r: number): void => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        if (x >= 1 && y >= 1 && x < cols - 1 && y < rows - 1 && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) open[y * cols + x] = 1
  }
  for (const a of o.anchors) carve(a.x + a.w / 2, a.y + a.h / 2, Math.max(a.w, a.h) / 2 + 2.2)

  // Join every pocket to the biggest with a 2-wide wandering tunnel; drop tiny ones.
  const label = (): { id: Int32Array; sizes: number[] } => {
    const id = new Int32Array(cols * rows).fill(-1)
    const sizes: number[] = []
    for (let i = 0; i < open.length; i++) {
      if (!open[i] || id[i] >= 0) continue
      const k = sizes.length
      let n = 0
      const q = [i]
      id[i] = k
      while (q.length) {
        const j = q.pop()!
        n++
        const x = j % cols
        const y = (j - x) / cols
        for (const [dx, dy] of N4) {
          const m = (y + dy) * cols + x + dx
          if (x + dx < 0 || y + dy < 0 || x + dx >= cols || y + dy >= rows) continue
          if (open[m] && id[m] < 0) {
            id[m] = k
            q.push(m)
          }
        }
      }
      sizes.push(n)
    }
    return { id, sizes }
  }
  let { id, sizes } = label()
  if (!sizes.length) {
    carve(cols / 2, rows / 2, Math.min(cols, rows) / 3)
    ;({ id, sizes } = label())
  }
  const main = sizes.indexOf(Math.max(...sizes))
  for (let k = 0; k < sizes.length; k++) {
    if (k === main) continue
    if (sizes[k] < 10) {
      for (let i = 0; i < open.length; i++) if (id[i] === k) open[i] = 0
      continue
    }
    // Closest pair of squares between this pocket and the main cave.
    const mine: number[] = []
    const theirs: number[] = []
    for (let i = 0; i < open.length; i++) {
      if (id[i] === k) mine.push(i)
      else if (id[i] === main) theirs.push(i)
    }
    let best: [number, number, number] = [mine[0], theirs[0], Infinity]
    for (let s = 0; s < mine.length; s += 2)
      for (let t = 0; t < theirs.length; t += 3) {
        const ax = mine[s] % cols
        const ay = (mine[s] - ax) / cols
        const bx = theirs[t] % cols
        const by = (theirs[t] - bx) / cols
        const d = Math.abs(ax - bx) + Math.abs(ay - by)
        if (d < best[2]) best = [mine[s], theirs[t], d]
      }
    tunnel(best[0] % cols, Math.floor(best[0] / cols), best[1] % cols, Math.floor(best[1] / cols))
  }
  // Anchors may have been cut off from the main cave too: tunnel them in.
  ;({ id, sizes } = label())
  const mainNow = sizes.indexOf(Math.max(...sizes))
  for (const a of o.anchors) {
    const i = (a.y + Math.floor(a.h / 2)) * cols + a.x + Math.floor(a.w / 2)
    if (id[i] === mainNow) continue
    let target = -1
    let bd = Infinity
    for (let j = 0; j < open.length; j++)
      if (id[j] === mainNow) {
        const d = Math.abs((j % cols) - (i % cols)) + Math.abs(Math.floor(j / cols) - Math.floor(i / cols))
        if (d < bd) {
          bd = d
          target = j
        }
      }
    if (target >= 0) tunnel(i % cols, Math.floor(i / cols), target % cols, Math.floor(target / cols))
  }

  function tunnel(ax: number, ay: number, bx: number, by: number): void {
    let x = ax
    let y = ay
    for (let guard = 0; guard < cols * rows; guard++) {
      carve(x + 0.5, y + 0.5, 1.2)
      if (x === bx && y === by) break
      const horiz = Math.abs(bx - x) > Math.abs(by - y) ? rng.chance(0.75) : rng.chance(0.25)
      if (horiz && x !== bx) x += Math.sign(bx - x)
      else if (y !== by) y += Math.sign(by - y)
      else x += Math.sign(bx - x)
    }
  }

  // The way in: a tunnel from the edge.
  let entrance = { x: Math.floor(cols / 2), y: Math.floor(rows / 2) }
  if (o.entrance) {
    const s = o.entrance
    let ex = s === 'w' ? 0 : s === 'e' ? cols - 1 : Math.floor(cols / 2) + rng.int(-3, 3)
    let ey = s === 'n' ? 0 : s === 's' ? rows - 1 : Math.floor(rows / 2) + rng.int(-2, 2)
    ex = Math.max(1, Math.min(cols - 2, ex))
    ey = Math.max(1, Math.min(rows - 2, ey))
    if (s === 'w') ex = 0
    if (s === 'e') ex = cols - 1
    if (s === 'n') ey = 0
    if (s === 's') ey = rows - 1
    let x = ex
    let y = ey
    const [dx, dy] = s === 'n' ? [0, 1] : s === 's' ? [0, -1] : s === 'w' ? [1, 0] : [-1, 0]
    const before = open.slice()
    for (let guard = 0; guard < cols + rows; guard++) {
      const i = y * cols + x
      open[i] = 1
      if (dx === 0 && x + 1 < cols) open[i + 1] = 1
      if (dy === 0 && y + 1 < rows) open[i + cols] = 1
      x += dx
      y += dy
      if (x < 0 || y < 0 || x >= cols || y >= rows) break
      if (before[y * cols + x] && !isEdgeTunnel(x, y)) break
    }
    entrance = { x: ex, y: ey }
    // Also open the square beside it so the way in is 2 wide.
    if (dx === 0 && ex + 1 < cols) open[ey * cols + ex + 1] = 1
    if (dy === 0 && ey + 1 < rows) open[(ey + 1) * cols + ex] = 1
  }
  function isEdgeTunnel(x: number, y: number): boolean {
    return x === 0 || y === 0 || x === cols - 1 || y === rows - 1
  }

  /** Open the first square if it's inside the border, else the second. */
  function openInner(x1: number, y1: number, x2: number, y2: number): void {
    const ok = (x: number, y: number): boolean => x >= 1 && y >= 1 && x < cols - 1 && y < rows - 1
    if (ok(x1, y1)) open[y1 * cols + x1] = 1
    else if (ok(x2, y2)) open[y2 * cols + x2] = 1
  }
  // No pinches: two squares touching only at a corner get one of their shared neighbours opened.
  for (let pass = 0; pass < 2; pass++)
    for (let y = 0; y < rows - 1; y++)
      for (let x = 0; x < cols - 1; x++) {
        const a = open[y * cols + x]
        const b = open[y * cols + x + 1]
        const c = open[(y + 1) * cols + x]
        const d = open[(y + 1) * cols + x + 1]
        if (a && d && !b && !c) openInner(x + 1, y, x, y + 1)
        else if (b && c && !a && !d) openInner(x, y, x + 1, y + 1)
      }
  // No 1-wide squeezes: rounded walls would close them.
  for (let pass = 0; pass < 3; pass++)
    for (let y = 1; y < rows - 1; y++)
      for (let x = 1; x < cols - 1; x++) {
        if (!open[y * cols + x]) continue
        const n = !open[(y - 1) * cols + x]
        const s = !open[(y + 1) * cols + x]
        const w = !open[y * cols + x - 1]
        const e = !open[y * cols + x + 1]
        if (n && s) {
          if (y + 1 < rows - 1) open[(y + 1) * cols + x] = 1
          else if (y - 1 >= 1) open[(y - 1) * cols + x] = 1
        }
        if (w && e) {
          if (x + 1 < cols - 1) open[y * cols + x + 1] = 1
          else if (x - 1 >= 1) open[y * cols + x - 1] = 1
        }
      }
  // Pinches again (widening can make new ones).
  for (let y = 0; y < rows - 1; y++)
    for (let x = 0; x < cols - 1; x++) {
      const a = open[y * cols + x]
      const b = open[y * cols + x + 1]
      const c = open[(y + 1) * cols + x]
      const d = open[(y + 1) * cols + x + 1]
      if (a && d && !b && !c) openInner(x + 1, y, x, y + 1)
      else if (b && c && !a && !d) openInner(x, y, x + 1, y + 1)
    }
  // Lone rock squares and specks fill in or open up.
  for (let y = 1; y < rows - 1; y++)
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x
      if (open[i]) continue
      let n = 0
      for (const [dx, dy] of N4) if (open[(y + dy) * cols + x + dx]) n++
      if (n >= 4) open[i] = 1
    }

  for (let i = 0; i < open.length; i++) g.region[i] = open[i] ? CORRIDOR : SOLID
  if (o.entrance) g.openEdge(entrance.x, entrance.y, o.entrance)
  if (o.entrance) {
    const s = o.entrance
    const ex2 = s === 'n' || s === 's' ? entrance.x + 1 : entrance.x
    const ey2 = s === 'e' || s === 'w' ? entrance.y + 1 : entrance.y
    if (g.isFloor(ex2, ey2)) g.openEdge(ex2, ey2, s)
  }
  // Only what's reachable from the way in counts.
  const seen = g.reach(entrance.x, entrance.y)
  if (!g.isFloor(entrance.x, entrance.y)) {
    // No edge entrance: start from the biggest area.
    const first = g.region.findIndex((r) => r !== SOLID)
    if (first >= 0) entrance = { x: first % cols, y: Math.floor(first / cols) }
  } else for (let i = 0; i < open.length; i++) if (g.region[i] !== SOLID && !seen[i]) g.region[i] = SOLID

  // Chambers: seeds far apart, each square to its nearest seed by walking distance.
  const floor: number[] = []
  for (let i = 0; i < g.region.length; i++) if (g.region[i] !== SOLID) floor.push(i)
  const seeds: number[] = []
  const distTo = new Int32Array(cols * rows).fill(1 << 29)
  const chamberOf = new Int16Array(cols * rows)
  const bfs = (from: number, k: number): void => {
    const q = [from]
    distTo[from] = 0
    chamberOf[from] = k
    for (let h = 0; h < q.length; h++) {
      const j = q[h]
      const x = j % cols
      const y = (j - x) / cols
      for (const [dx, dy] of N4) {
        const nx = x + dx
        const ny = y + dy
        if (!g.inside(nx, ny) || !g.isFloor(nx, ny)) continue
        const m = ny * cols + nx
        if (distTo[m] > distTo[j] + 1) {
          distTo[m] = distTo[j] + 1
          chamberOf[m] = k
          q.push(m)
        }
      }
    }
  }
  const want = Math.max(1, Math.min(o.chambers, Math.floor(floor.length / 18)))
  // First seed near the way in; then the farthest square each time.
  const first = g.idx(Math.min(cols - 1, Math.max(0, entrance.x)), Math.min(rows - 1, Math.max(0, entrance.y)))
  seeds.push(g.region[first] !== SOLID ? first : floor[0])
  bfs(seeds[0], 1)
  for (let k = 2; k <= want; k++) {
    let far = -1
    let fd = -1
    for (const i of floor)
      if (distTo[i] > fd && distTo[i] < 1 << 29) {
        fd = distTo[i]
        far = i
      }
    if (far < 0 || fd < 4) break
    seeds.push(far)
    bfs(far, k)
  }
  const rooms: Room[] = seeds.map((_, i) => {
    const n = i + 1
    let x0 = cols
    let y0 = rows
    let x1 = 0
    let y1 = 0
    for (const j of floor)
      if (chamberOf[j] === n) {
        const x = j % cols
        const y = (j - x) / cols
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
    return { n, name: '', x0, y0, x1, y1, contents: [], has: (x: number, y: number) => g.inside(x, y) && chamberOf[g.idx(x, y)] === n }
  })
  return { rooms, entrance, chamberOf }
}

/** Rounded rock outlines for a cave grid: floor polygons, rock islands, and the rough walls. */
export function emitCave(g: CellGrid, rng: Rng, floor: string, rock: string, style: 'rough' | 'cliff' = 'rough'): Shape[] {
  const loops = traceLoops(g.cols, g.rows, (x, y) => g.isFloor(x, y))
  // Loops that run along the map edge at an entrance: keep, the map edge cuts them anyway.
  const shaped = loops.map((l) => ({ loop: l, a: area(l), pts: smooth(l, rng, 2, 0.12, (p) => p[0] <= 0 || p[1] <= 0 || p[0] >= g.cols || p[1] >= g.rows).map((p): P => round2([Math.max(0, Math.min(g.cols, p[0])), Math.max(0, Math.min(g.rows, p[1]))])) }))
  shaped.sort((a, b) => Math.abs(b.a) - Math.abs(a.a))
  const out: Shape[] = []
  for (const s of shaped) {
    out.push({ type: 'polygon', points: s.pts, kind: 'floor', fill: s.a > 0 ? floor : rock })
  }
  // Walls along the loops, but not along the map's edge (where a way in leaves the map).
  const onEdge = (p: P): boolean => p[0] < 0.35 || p[1] < 0.35 || p[0] > g.cols - 0.35 || p[1] > g.rows - 0.35
  for (const s of shaped) {
    const pts = s.pts
    const n = pts.length
    const start = pts.findIndex((p, i) => onEdge(p) && !onEdge(pts[(i + 1) % n]))
    if (start < 0) {
      out.push({ type: 'line', points: [...pts, pts[0]], kind: 'wall', style, width: 0.35 })
      continue
    }
    let run: P[] = []
    for (let k = 0; k <= n; k++) {
      const p = pts[(start + k) % n]
      if (onEdge(p) && run.length) {
        run.push(p)
        if (run.length >= 2) out.push({ type: 'line', points: run, kind: 'wall', style, width: 0.35 })
        run = []
      }
      if (onEdge(p)) {
        const q = pts[(start + k + 1) % n]
        if (!onEdge(q)) run = [p]
      } else run.push(p)
    }
    if (run.length >= 2) out.push({ type: 'line', points: run, kind: 'wall', style, width: 0.35 })
  }
  return out
}

/** A pool in a chamber (shape and the squares it covers). */
export function caveWater(g: CellGrid, room: Room, rng: Rng): { shape: Shape; squares: number[] } | null {
  const spots: [number, number][] = []
  for (let y = room.y0; y <= room.y1; y++)
    for (let x = room.x0; x <= room.x1; x++) {
      if (!room.has?.(x, y)) continue
      // Needs open floor all round.
      let ok = true
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1 && ok; dx++) if (!g.isFloor(x + dx, y + dy) || g.keepClear.has(g.idx(x + dx, y + dy))) ok = false
      if (ok) spots.push([x, y])
    }
  if (spots.length < 4) return null
  const [cx, cy] = rng.pick(spots)
  const rx = rng.range(1.1, 2)
  const ry = rng.range(0.9, 1.6)
  const pts: P[] = blob(cx + 0.5, cy + 0.5, rx, ry, rng, g.cols, g.rows, 12)
  const squares: number[] = []
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) if (g.isFloor(x, y) && Math.hypot((x + 0.5 - cx - 0.5) / rx, (y + 0.5 - cy - 0.5) / ry) < 0.9) squares.push(g.idx(x, y))
  return { shape: { type: 'polygon', points: pts, kind: 'water', fill: 'water', note: 'A cold pool' }, squares }
}
