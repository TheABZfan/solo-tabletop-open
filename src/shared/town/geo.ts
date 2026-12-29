/** Plane geometry for town maps: polygons cut, joined and set back from each other (on top of clipper-lib). */
import ClipperLib from 'clipper-lib'

export type P = [number, number]
/** A piece of ground: its outline, then any holes in it. */
export type Region = P[][]

const K = 100
const { Clipper, ClipperOffset, ClipType, PolyType, PolyFillType, PolyTree, JoinType, EndType } = ClipperLib
type Path = { X: number; Y: number }[]
const into = (p: P[]): Path => p.map(([x, y]) => ({ X: Math.round(x * K), Y: Math.round(y * K) }))
const back = (p: Path): P[] => p.map((q) => [q.X / K, q.Y / K])

function run(type: number, a: P[][], b: P[][]): Region[] {
  const c = new Clipper()
  c.AddPaths(a.map(into), PolyType.ptSubject, true)
  if (b.length) c.AddPaths(b.map(into), PolyType.ptClip, true)
  const tree = new PolyTree()
  c.Execute(type, tree, PolyFillType.pftNonZero, PolyFillType.pftNonZero)
  const out: Region[] = []
  const walk = (n: { Childs(): unknown[]; Contour(): Path; IsHole(): boolean }): void => {
    for (const ch of n.Childs() as (typeof n)[]) {
      if (!ch.IsHole()) out.push([back(ch.Contour()), ...(ch.Childs() as (typeof n)[]).map((h) => back(h.Contour()))])
      walk(ch)
    }
  }
  walk(tree as never)
  return out
}

export const cutOut = (a: P[][], b: P[][]): Region[] => run(ClipType.ctDifference, a, b)
export const common = (a: P[][], b: P[][]): Region[] => run(ClipType.ctIntersection, a, b)
export const joined = (a: P[][]): Region[] => run(ClipType.ctUnion, a, [])

/** Grown (or shrunk, when d is less than 0) by d all round. */
export function grown(r: P[][], d: number, corners: 'round' | 'sharp' = 'round'): Region[] {
  const o = new ClipperOffset(2, K * 0.15)
  o.AddPaths(r.map(into), corners === 'round' ? JoinType.jtRound : JoinType.jtMiter, EndType.etClosedPolygon)
  const out: Path[] = []
  o.Execute(out as never, d * K)
  return joined(out.map(back))
}

/** The ground a line covers when it is `width` wide. */
export function band(line: P[], width: number): P[][] {
  const o = new ClipperOffset(2, K * 0.15)
  o.AddPath(into(line), JoinType.jtRound, EndType.etOpenRound)
  const out: Path[] = []
  o.Execute(out as never, (width * K) / 2)
  return out.map(back)
}

export function area(p: P[]): number {
  let s = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]
  return Math.abs(s / 2)
}

export function centre(p: P[]): P {
  let s = 0
  let x = 0
  let y = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const c = p[j][0] * p[i][1] - p[i][0] * p[j][1]
    s += c
    x += (p[j][0] + p[i][0]) * c
    y += (p[j][1] + p[i][1]) * c
  }
  if (Math.abs(s) < 1e-6) return p[0]
  return [x / (3 * s), y / (3 * s)]
}

export function inside(x: number, y: number, poly: P[]): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}
export const within = (x: number, y: number, r: Region): boolean => inside(x, y, r[0]) && !r.slice(1).some((h) => inside(x, y, h))

export function toLine(x: number, y: number, line: P[], closed = false): number {
  let best = Infinity
  const n = line.length
  for (let i = closed ? 0 : 1; i < n; i++) {
    const [ax, ay] = line[(i + n - 1) % n]
    const [bx, by] = line[i]
    const dx = bx - ax
    const dy = by - ay
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t))
  }
  return best
}

/** A smooth curve through points. */
export function smooth(pts: P[], closed: boolean, n = 8): P[] {
  const out: P[] = []
  const L = pts.length
  for (let i = 0; i < (closed ? L : L - 1); i++) {
    const p = [-1, 0, 1, 2].map((j) => (closed ? pts[(i + j + L) % L] : pts[Math.min(L - 1, Math.max(0, i + j))]))
    for (let k = 0; k < n; k++) {
      const t = k / n
      const at = (a: 0 | 1): number => 0.5 * (2 * p[1][a] + (-p[0][a] + p[2][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (-p[0][a] + 3 * p[1][a] - 3 * p[2][a] + p[3][a]) * t ** 3)
      out.push([at(0), at(1)])
    }
  }
  if (!closed) out.push(pts[L - 1])
  return out
}

/** Points along a line, `step` apart. */
export function along(line: P[], step: number, closed = false): P[] {
  const pts = closed ? [...line, line[0]] : line
  const out: P[] = [pts[0]]
  let need = step
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]
    const len = Math.hypot(pts[i][0] - ax, pts[i][1] - ay)
    let at = need
    while (at <= len) {
      out.push([ax + ((pts[i][0] - ax) * at) / len, ay + ((pts[i][1] - ay) * at) / len])
      at += step
    }
    need = at - len
  }
  return out
}

/** Where a ray from a point first meets a closed line. */
export function firstHit(from: P, angle: number, ring: P[]): P {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]
    const [ex, ey] = [ring[i][0] - ax, ring[i][1] - ay]
    const den = dx * ey - dy * ex
    if (Math.abs(den) < 1e-9) continue
    const t = ((ax - from[0]) * ey - (ay - from[1]) * ex) / den
    const s = ((ax - from[0]) * dy - (ay - from[1]) * dx) / den
    if (t > 0 && s >= 0 && s <= 1 && t < best) best = t
  }
  return best === Infinity ? from : [from[0] + dx * best, from[1] + dy * best]
}

/** The smallest box, at any angle, round a shape: four corners, its long side first. */
export function snugBox(p: P[]): [P, P, P, P] {
  let best = Infinity
  let out: [P, P, P, P] = [p[0], p[0], p[0], p[0]]
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const len = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1])
    if (len < 0.3) continue
    const [ux, uy] = [(p[i][0] - p[j][0]) / len, (p[i][1] - p[j][1]) / len]
    let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [x, y] of p) {
      const a = x * ux + y * uy
      const b = -x * uy + y * ux
      a0 = Math.min(a0, a)
      a1 = Math.max(a1, a)
      b0 = Math.min(b0, b)
      b1 = Math.max(b1, b)
    }
    const size = (a1 - a0) * (b1 - b0)
    if (size >= best) continue
    best = size
    const at = (a: number, b: number): P => [a * ux - b * uy, a * uy + b * ux]
    out = a1 - a0 >= b1 - b0 ? [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)] : [at(a0, b0), at(a0, b1), at(a1, b1), at(a1, b0)]
  }
  return out
}

function convex(p: P[]): boolean {
  let sign = 0
  for (let i = 0; i < p.length; i++) {
    const [a, b, c] = [p[i], p[(i + 1) % p.length], p[(i + 2) % p.length]]
    const z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
    if (Math.abs(z) < 0.05) continue
    if (sign && Math.sign(z) !== sign) return false
    sign = Math.sign(z)
  }
  return true
}

/** What lies on the side of a line where nx·x + ny·y ≥ d. */
function half(p: P[], nx: number, ny: number, d: number): P[] {
  const out: P[] = []
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j][0] * nx + p[j][1] * ny - d
    const b = p[i][0] * nx + p[i][1] * ny - d
    if (a >= 0 !== b >= 0) out.push([p[j][0] + ((p[i][0] - p[j][0]) * a) / (a - b), p[j][1] + ((p[i][1] - p[j][1]) * a) / (a - b)])
    if (b >= 0) out.push(p[i])
  }
  return out
}

/** Cut across the long way, near the middle, leaving a gap between the parts. */
export function halve(r: Region, gap: number, t: number): Region[] {
  const [a, b, , d] = snugBox(r[0])
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const [nx, ny] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const m = (a[0] + (b[0] - a[0]) * t) * nx + (a[1] + (b[1] - a[1]) * t) * ny
  if (r.length === 1 && convex(r[0])) return [half(r[0], -nx, -ny, -(m - gap / 2)), half(r[0], nx, ny, m + gap / 2)].filter((q) => q.length > 2).map((q) => [q])
  const wide = Math.hypot(d[0] - a[0], d[1] - a[1]) + len + 10
  const side = (from: number, to: number): P[] => {
    const at = (u: number, v: number): P => [nx * u - ny * v, ny * u + nx * v]
    const v0 = -a[0] * ny + a[1] * nx
    return [at(from, v0 - wide), at(to, v0 - wide), at(to, v0 + wide), at(from, v0 + wide)]
  }
  return [...common(r, [side(m - wide, m - gap / 2)]), ...common(r, [side(m + gap / 2, m + wide)])]
}

/** Cut a piece of ground up until every part is about the size wanted. */
export function cutUp(r: Region, want: number, gap: number, rand: () => number, depth = 0): Region[] {
  const size = area(r[0]) - r.slice(1).reduce((s, h) => s + area(h), 0)
  if ((r.length === 1 && size < want * (0.75 + rand() * 0.6)) || depth > 14) return [r]
  const parts = halve(r, gap, 0.38 + rand() * 0.24)
  return parts.length < 2 ? parts : parts.flatMap((q) => cutUp(q, want, gap, rand, depth + 1))
}

/** The outline running the way clipper wants an outer edge to run; shapes made by hand need it before they are joined. */
export function outer(p: P[]): P[] {
  let s = 0
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]
  return s >= 0 ? p : [...p].reverse()
}
