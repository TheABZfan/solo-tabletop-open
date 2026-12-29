/**
 * Smooth outlines for natural shapes: trace the edge of a set of squares into closed loops, then
 * round the corners (Chaikin) with a little wobble, and drop points that don't change the shape.
 */
import type { Rng } from './rng'

export type P = [number, number]

/**
 * Closed loops round the squares where `isIn` is true. Loops go clockwise round filled areas
 * (positive area, y down) and anticlockwise round holes.
 */
export function traceLoops(cols: number, rows: number, isIn: (x: number, y: number) => boolean): P[][] {
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < cols && y < rows && isIn(x, y)
  // Directed edges keyed by start point.
  const next = new Map<string, P[]>()
  const add = (a: P, b: P): void => {
    const k = `${a[0]},${a[1]}`
    const list = next.get(k)
    if (list) list.push(b)
    else next.set(k, [b])
  }
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (!inside(x, y)) continue
      if (!inside(x, y - 1)) add([x, y], [x + 1, y])
      if (!inside(x + 1, y)) add([x + 1, y], [x + 1, y + 1])
      if (!inside(x, y + 1)) add([x + 1, y + 1], [x, y + 1])
      if (!inside(x - 1, y)) add([x, y + 1], [x, y])
    }
  const loops: P[][] = []
  for (;;) {
    let startKey: string | undefined
    for (const [k, v] of next) if (v.length) {
      startKey = k
      break
    }
    if (!startKey) break
    const start = startKey.split(',').map(Number) as P
    const loop: P[] = [start]
    let cur = start
    let prevDir: P = [0, 0]
    for (let guard = 0; guard < cols * rows * 4 + 8; guard++) {
      const k = `${cur[0]},${cur[1]}`
      const outs = next.get(k)
      if (!outs || !outs.length) break
      // At a pinch (two ways out), turn right first so loops stay apart.
      let pick = 0
      if (outs.length > 1) {
        const right: P = [-prevDir[1], prevDir[0]]
        const idx = outs.findIndex((o) => o[0] - cur[0] === right[0] && o[1] - cur[1] === right[1])
        pick = idx >= 0 ? idx : 0
      }
      const nxt = outs.splice(pick, 1)[0]
      prevDir = [nxt[0] - cur[0], nxt[1] - cur[1]]
      cur = nxt
      if (cur[0] === start[0] && cur[1] === start[1]) break
      loop.push(cur)
    }
    if (loop.length >= 4) loops.push(dropStraight(loop))
  }
  return loops
}

/** Keep only corner points. */
function dropStraight(loop: P[]): P[] {
  const out: P[] = []
  for (let i = 0; i < loop.length; i++) {
    const a = loop[(i - 1 + loop.length) % loop.length]
    const b = loop[i]
    const c = loop[(i + 1) % loop.length]
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    if (Math.abs(cross) > 1e-9) out.push(b)
  }
  return out
}

export function area(loop: P[]): number {
  let s = 0
  for (let i = 0; i < loop.length; i++) {
    const [x1, y1] = loop[i]
    const [x2, y2] = loop[(i + 1) % loop.length]
    s += x1 * y2 - x2 * y1
  }
  return s / 2
}

/** Round the corners of a closed loop; `wobble` moves new points a little at random. */
export function smooth(loop: P[], rng: Rng, passes = 2, wobble = 0.12, pinned: (p: P) => boolean = () => false): P[] {
  let pts = loop
  for (let p = 0; p < passes; p++) {
    const out: P[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const j = p === 0 ? wobble : wobble / 3
      // Pinned points (on the map's edge) stay where they are.
      if (pinned(a)) out.push(a)
      else out.push([a[0] * 0.75 + b[0] * 0.25 + (rng.next() - 0.5) * j, a[1] * 0.75 + b[1] * 0.25 + (rng.next() - 0.5) * j])
      if (!pinned(b)) out.push([a[0] * 0.25 + b[0] * 0.75 + (rng.next() - 0.5) * j, a[1] * 0.25 + b[1] * 0.75 + (rng.next() - 0.5) * j])
    }
    pts = out
  }
  return simplify(pts, 0.1)
}

/** Douglas-Peucker on a closed loop. */
export function simplify(loop: P[], tol: number): P[] {
  if (loop.length < 8) return loop
  const keep = new Uint8Array(loop.length)
  const dp = (i: number, j: number): void => {
    const [ax, ay] = loop[i]
    const [bx, by] = loop[j % loop.length]
    let best = -1
    let bi = -1
    for (let k = i + 1; k < j; k++) {
      const [px, py] = loop[k]
      const vx = bx - ax
      const vy = by - ay
      const len = Math.hypot(vx, vy) || 1
      const d = Math.abs((px - ax) * vy - (py - ay) * vx) / len
      if (d > best) {
        best = d
        bi = k
      }
    }
    if (best > tol && bi > 0) {
      keep[bi] = 1
      dp(i, bi)
      dp(bi, j)
    }
  }
  const half = Math.floor(loop.length / 2)
  keep[0] = 1
  keep[half] = 1
  dp(0, half)
  dp(half, loop.length)
  return loop.filter((_, i) => keep[i])
}

/** A wobbly blob round a centre (radii in squares), kept inside the map. */
export function blob(cx: number, cy: number, rx: number, ry: number, rng: Rng, cols: number, rows: number, n = 14): P[] {
  const out: P[] = []
  const phase = rng.next() * Math.PI * 2
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    const k = 0.78 + rng.next() * 0.3 + 0.08 * Math.sin(3 * t + phase)
    out.push([clamp(cx + Math.cos(t) * rx * k, 0, cols), clamp(cy + Math.sin(t) * ry * k, 0, rows)])
  }
  return out.map(round2)
}

/** A wobbly strip along a path (a road, a stream), as a closed polygon. */
export function strip(path: P[], width: number, rng: Rng, cols: number, rows: number): P[] {
  const left: P[] = []
  const right: P[] = []
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)]
    const b = path[Math.min(path.length - 1, i + 1)]
    let dx = b[0] - a[0]
    let dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    dx /= len
    dy /= len
    const w = (width / 2) * (0.85 + rng.next() * 0.3)
    left.push([clamp(path[i][0] - dy * w, 0, cols), clamp(path[i][1] + dx * w, 0, rows)])
    right.push([clamp(path[i][0] + dy * w, 0, cols), clamp(path[i][1] - dx * w, 0, rows)])
  }
  return [...left, ...right.reverse()].map(round2)
}

/** A meandering path between two points. */
export function meander(a: P, b: P, rng: Rng, step = 2, sway = 1.2): P[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(2, Math.round(len / step))
  const nx = -(b[1] - a[1]) / (len || 1)
  const ny = (b[0] - a[0]) / (len || 1)
  const out: P[] = []
  let off = 0
  for (let i = 0; i <= n; i++) {
    const t = i / n
    if (i > 0 && i < n) off = Math.max(-sway * 2, Math.min(sway * 2, off + (rng.next() - 0.5) * sway))
    else off = 0
    out.push([a[0] + (b[0] - a[0]) * t + nx * off, a[1] + (b[1] - a[1]) * t + ny * off])
  }
  return out
}

export function pointInPoly(x: number, y: number, poly: P[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Distance from a point to a polyline. */
export function distToPath(x: number, y: number, path: P[]): number {
  let best = Infinity
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]
    const [bx, by] = path[i]
    const vx = bx - ax
    const vy = by - ay
    const l = vx * vx + vy * vy
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l)) : 0
    best = Math.min(best, Math.hypot(ax + vx * t - x, ay + vy * t - y))
  }
  return best
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
export const round2 = (p: P): P => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]
