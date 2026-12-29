/**
 * Dice shapes, shared by the physics (main process) and the 3D view (renderer),
 * so both agree exactly on which face carries which number.
 * Units are centimetres; y is up.
 */
export type DieKind = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20'
export const DIE_KINDS: DieKind[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20']

export type V3 = [number, number, number]
/** Quaternion as [x, y, z, w]. */
export type Quat = [number, number, number, number]

export interface Polyhedron {
  kind: DieKind
  sides: number
  vertices: V3[]
  /** Vertex indices of each face, counter-clockwise seen from outside. */
  faces: number[][]
  /** Outward unit normal of each face. */
  normals: V3[]
  /** Distance from the centre to each face's plane. */
  faceDistance: number[]
  /** Number shown on each face (d6..d20). For d4: number at each vertex. */
  faceValues: number[]
  vertexValues: number[]
  /** d4 is read from the vertex that points up; the rest from the face that points up. */
  readMode: 'face' | 'vertex'
}

const PHI = (1 + Math.sqrt(5)) / 2

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V3): number => Math.sqrt(dot(a, a))
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const norm = (a: V3): V3 => scale(a, 1 / len(a))

function rawVertices(kind: DieKind): V3[] {
  switch (kind) {
    case 'd4':
      return [
        [1, 1, 1],
        [1, -1, -1],
        [-1, 1, -1],
        [-1, -1, 1]
      ]
    case 'd6': {
      const v: V3[] = []
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x, y, z])
      return v
    }
    case 'd8':
      return [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1]
      ]
    case 'd10': {
      // Pentagonal trapezohedron. With ring heights ±a, the kite faces are flat when
      // the poles sit at h = a(1+cos36°)/(1-cos36°).
      const c = Math.cos(Math.PI / 5)
      const a = 0.105
      const h = (a * (1 + c)) / (1 - c)
      const v: V3[] = [
        [0, h, 0],
        [0, -h, 0]
      ]
      for (let k = 0; k < 10; k++) {
        const ang = (k * Math.PI) / 5
        v.push([Math.cos(ang), k % 2 === 0 ? a : -a, Math.sin(ang)])
      }
      return v
    }
    case 'd12': {
      const v: V3[] = []
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) v.push([x, y, z])
      const p = PHI
      const q = 1 / PHI
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          v.push([0, s * q, t * p])
          v.push([s * q, t * p, 0])
          v.push([s * p, 0, t * q])
        }
      return v
    }
    case 'd20': {
      const v: V3[] = []
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          v.push([0, s, t * PHI])
          v.push([s, t * PHI, 0])
          v.push([t * PHI, 0, s])
        }
      return v
    }
  }
}

/** Size of each die (circumradius, cm): a chunky 24 mm set, so the numbers read well on screen. */
const RADIUS: Record<DieKind, number> = { d4: 2.0, d6: 1.95, d8: 1.85, d10: 1.8, d12: 1.9, d20: 1.9 }
const SIDES: Record<DieKind, number> = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20 }

/** Find the faces of a convex point set by brute force (fine for 20 points). */
function hullFaces(vs: V3[]): { faces: number[][]; normals: V3[] } {
  const eps = 1e-6
  const seen = new Set<string>()
  const faces: number[][] = []
  const normals: V3[] = []
  for (let i = 0; i < vs.length; i++)
    for (let j = i + 1; j < vs.length; j++)
      for (let k = j + 1; k < vs.length; k++) {
        let n = cross(sub(vs[j], vs[i]), sub(vs[k], vs[i]))
        if (len(n) < eps) continue
        n = norm(n)
        let d = dot(n, vs[i])
        let above = 0
        let below = 0
        for (const v of vs) {
          const s = dot(n, v) - d
          if (s > eps) above++
          else if (s < -eps) below++
        }
        if (above > 0 && below > 0) continue
        if (above > 0) {
          n = scale(n, -1)
          d = -d
        }
        const key = n.map((x) => Math.round(x * 1e4)).join(',')
        if (seen.has(key)) continue
        seen.add(key)
        const on = vs.map((v, idx) => ({ v, idx })).filter(({ v }) => Math.abs(dot(n, v) - d) < 1e-5)
        const c = scale(
          on.reduce<V3>((acc, { v }) => [acc[0] + v[0], acc[1] + v[1], acc[2] + v[2]], [0, 0, 0]),
          1 / on.length
        )
        const u = norm(sub(on[0].v, c))
        const w = cross(n, u)
        on.sort((A, B) => {
          const a = sub(A.v, c)
          const b = sub(B.v, c)
          return Math.atan2(dot(a, w), dot(a, u)) - Math.atan2(dot(b, w), dot(b, u))
        })
        faces.push(on.map((o) => o.idx))
        normals.push(n)
      }
  return { faces, normals }
}

/** Number opposite faces so they add up to sides + 1, as on real dice. */
function pairValues(normals: V3[]): number[] {
  const n = normals.length
  const values = new Array<number>(n).fill(0)
  // Deterministic order: by normal, highest first.
  const order = normals
    .map((v, i) => ({ v, i }))
    .sort((a, b) => b.v[1] - a.v[1] || b.v[0] - a.v[0] || b.v[2] - a.v[2])
    .map((o) => o.i)
  let next = 1
  for (const i of order) {
    if (values[i]) continue
    const opp = normals.findIndex((m, j) => j !== i && !values[j] && dot(m, normals[i]) < -0.999)
    values[i] = next
    if (opp >= 0) values[opp] = n + 1 - next
    next++
  }
  return values
}

const cache = new Map<DieKind, Polyhedron>()

export function polyhedron(kind: DieKind): Polyhedron {
  const hit = cache.get(kind)
  if (hit) return hit
  const raw = rawVertices(kind)
  const r = Math.max(...raw.map(len))
  const vertices = raw.map((v) => scale(v, RADIUS[kind] / r))
  const { faces, normals } = hullFaces(vertices)
  if (faces.length !== (kind === 'd4' ? 4 : SIDES[kind])) throw new Error(`Bad ${kind} geometry: ${faces.length} faces`)
  const faceDistance = faces.map((f, i) => dot(normals[i], vertices[f[0]]))
  let faceValues: number[]
  let vertexValues: number[] = []
  if (kind === 'd4') {
    vertexValues = [1, 2, 3, 4]
    // Each face shows the numbers of its corners; the "face value" is the vertex opposite it.
    faceValues = faces.map((f) => vertexValues[[0, 1, 2, 3].find((v) => !f.includes(v))!])
  } else {
    faceValues = pairValues(normals)
  }
  const p: Polyhedron = {
    kind,
    sides: SIDES[kind],
    vertices,
    faces,
    normals,
    faceDistance,
    faceValues,
    vertexValues,
    readMode: kind === 'd4' ? 'vertex' : 'face'
  }
  cache.set(kind, p)
  return p
}

export function rotate(v: V3, q: Quat): V3 {
  const [x, y, z, w] = q
  // v' = v + 2w(q×v) + 2 q×(q×v)
  const ux = y * v[2] - z * v[1]
  const uy = z * v[0] - x * v[2]
  const uz = x * v[1] - y * v[0]
  const vx = y * uz - z * uy
  const vy = z * ux - x * uz
  const vz = x * uy - y * ux
  return [v[0] + 2 * (w * ux + vx), v[1] + 2 * (w * uy + vy), v[2] + 2 * (w * uz + vz)]
}

/** How flat a die must sit to count: the down face within about 8° of the table. */
export const FLAT_DOT = 0.99

export interface DieReading {
  value: number
  /** cos of the angle between the down face and the table. 1 = perfectly flat. */
  flatness: number
  /** Index of the face resting on the table. */
  downFace: number
}

/** Read a die from its orientation: which face is down, and so which number is up. */
export function readDie(kind: DieKind, q: Quat): DieReading {
  const p = polyhedron(kind)
  let best = -2
  let down = 0
  p.normals.forEach((n, i) => {
    const d = -rotate(n, q)[1]
    if (d > best) {
      best = d
      down = i
    }
  })
  let value: number
  if (p.readMode === 'vertex') {
    const top = [0, 1, 2, 3].find((v) => !p.faces[down].includes(v))!
    value = p.vertexValues[top]
  } else {
    // The face opposite the down face is the top face.
    let top = 0
    let topDot = -2
    p.normals.forEach((n, i) => {
      const d = rotate(n, q)[1]
      if (d > topDot) {
        topDot = d
        top = i
      }
    })
    value = p.faceValues[top]
  }
  return { value, flatness: best, downFace: down }
}

/** Orientation that rests a die on the given face (that face pointing straight down). */
export function restingOn(kind: DieKind, face: number): Quat {
  const n = polyhedron(kind).normals[face]
  // Rotate n onto (0,-1,0).
  const target: V3 = [0, -1, 0]
  const c = dot(n, target)
  if (c > 0.999999) return [0, 0, 0, 1]
  if (c < -0.999999) return [1, 0, 0, 0]
  const axis = norm(cross(n, target))
  const half = Math.acos(c) / 2
  const s = Math.sin(half)
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)]
}
