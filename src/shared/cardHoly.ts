import { bareSpire } from './cardWorks'
import { K, P, clamp, ellipse, eyeOf, flat, inkW, light, line, mix, onto, poly, shade, tint, type Ctx, type Pt } from './cardDraw'
import { sidesOf, type Side } from './cardHome'
import { arch, glassOf, many, patch, rubble, strokes, type At } from './cardHouses'
import { roofSlope, snowCap, sunSide } from './cardRich'
import type { CardPart } from './places'

/**
 * Churches and abbeys, seen from any side (2026-12-24): towers, a nave and an apse, each with its own walls and roof, put
 * together far to near. Where they stand is given by the middle of their front, before they are turned about their middle.
 */

type Spot = [number, number]

/** The ground of one: metres right of its door and away from it. */
interface Plan {
  c: Ctx
  at: (u: number, w: number) => Spot
  turn: number
  /** Where we stand, in its own metres. */
  eye: Spot
}

/** A block of it: its walls in view, far to near, painted by `paint` on [metres along, up, out]. */
function block(p: Plan, [u, w]: Spot, wide: number, deep: number, paint: (at: At, s: Side, z: number, i: number) => void): void {
  const [X, z] = p.at(u, w)
  const all = sidesOf(p.c, { X, z, turn: p.turn, wide, deep })
  for (const s of all.filter((q) => q.seen).sort((a, b) => b.far - a.far)) {
    const z0 = s.c.on.z0
    paint((x, y, out = 0) => P(s.c, x, y, z0 - out), s, z0, all.indexOf(s))
  }
}
const dim = (c: Ctx, pts: Pt[], lit: number): void => {
  if (lit < 0.985) flat(c, pts, '#100a08', ` opacity="${(1 - lit).toFixed(2)}"`)
}

/** A four-sided spire over a square tower, with a cross; `flare` has it spread at the foot. */
function spire(p: Plan, mid: Spot, half: number, y: number, tip: number, col: string, flare: boolean): void {
  const { c } = p
  const [X, z] = p.at(...mid)
  const slate = tint(c, c.snow ? mix(col, '#eef1f8', 0.45) : col, z)
  const rise = tip - y
  const top = P(c, X, tip, z)
  const ring = (r: number, h: number): Pt[] => ([[-r, -r], [r, -r], [r, r], [-r, r]] as Spot[]).map(([a, b]): Pt => {
    const [x, zz] = p.at(mid[0] + a, mid[1] + b)
    return P(c, x, h, zz)
  })
  const at = (t: number): number => (flare ? (t < 0.14 ? half + 0.18 - (half * 0.38 + 0.18) * (t / 0.14) : (half * 0.62 * (1 - t)) / 0.86) : (half + 0.18) * (1 - t))
  const rings = [0, ...(flare ? [0.14] : [])].map((t) => ring(at(t), y + rise * t))
  for (const [i, n] of ([[0, [0, -1]], [1, [1, 0]], [2, [0, 1]], [3, [-1, 0]]] as [number, Spot][]).filter(([, [a, b]]) => a * (p.eye[0] - mid[0]) + b * (p.eye[1] - mid[1]) > half)) {
    const j = (i + 1) % 4
    const lit = 0.8 + 0.2 * Math.max(0, -n[0] * Math.sin(p.turn) - n[1] * Math.cos(p.turn)) + 0.05 * (n[0] * Math.cos(p.turn) - n[1] * Math.sin(p.turn)) * sunSide(c)
    const tone = shade(slate, Math.min(1.03, lit))
    if (c.wreck?.work === 'roofing') {
      bareSpire(c, c.wreck.timber, rings.map((q) => [q[i], q[j]]), top, z)
      continue
    }
    poly(c, [rings[0][i], rings[0][j], ...rings.slice(1).map((q) => q[j]), top, ...rings.slice(1).map((q) => q[i]).reverse()], tone, z)
    const ribs: Pt[][] = []
    for (let t = 0.12; t < 0.9; t += 0.09) {
      const q = ring(at(t), y + rise * t)
      ribs.push([q[i], q[j]])
    }
    const foot = rings[rings.length - 1]
    for (const k of [0.3, 0.7]) ribs.push([[foot[i][0] + (foot[j][0] - foot[i][0]) * k, foot[i][1] + (foot[j][1] - foot[i][1]) * k], top])
    strokes(c, ribs, shade(tone, 0.7), Math.max(0.4, inkW(c, z) * 0.35), 0.6)
  }
  if (c.wreck?.work === 'roofing') return
  const gold = tint(c, '#d8ac48', z)
  const k = K(c, z)
  const [x, by] = P(c, X, tip + 0.1, z)
  const bar = 0.24 * Math.max(0.35, Math.abs(Math.cos(p.turn)))
  ellipse(c, x, by, 0.12 * k, 0.12 * k, gold, z, { sw: 0.5 })
  line(c, [[x, by], [x, by - 0.85 * k]], z, { sw: Math.max(1, 0.07 * k), ink: shade(gold, 0.75) })
  line(c, [[x - bar * k, by - 0.52 * k], [x + bar * k, by - 0.52 * k]], z, { sw: Math.max(1, 0.07 * k), ink: shade(gold, 0.75) })
}

/** A tall round-headed opening: a lit window, or dark behind louvres. */
function lancet(c: Ctx, at: At, u: number, y0: number, wide: number, high: number, z: number, on: boolean, surround: string, louvres = false): void {
  const sw = inkW(c, z)
  poly(c, arch(at, u - wide / 2 - 0.13, u + wide / 2 + 0.13, y0 - 0.05, y0 + high + 0.13), surround, z, { sw: sw * 0.5 })
  poly(c, arch(at, u - wide / 2, u + wide / 2, y0, y0 + high), on ? glassOf(c, true, z) : tint(c, louvres ? '#2c2824' : c.time === 'day' || c.time === 'dawn' ? '#4a5868' : '#20283c', z), z, { sw: sw * 0.6 })
  const bars: Pt[][] = []
  for (let y = y0 + 0.22; y < y0 + high - wide * 0.4; y += louvres ? 0.18 : 0.34) bars.push([at(u - wide / 2, y), at(u + wide / 2, y)])
  strokes(c, bars, tint(c, louvres ? '#6a5a48' : '#3a3430', z), Math.max(0.4, sw * 0.4))
  if (on) {
    const [x, y] = at(u, y0 + high / 2)
    light(c, x, y, 1.8 * K(c, z), 0.45)
  }
  if (y0 < 9 && !louvres) gap(c, at, u, wide / 2, y0, y0 + high, z, false)
}
const gap = (c: Ctx, at: At, u: number, half: number, y0: number, y1: number, z: number, door: boolean): void => {
  c.wreck?.openings.push({ q: [at(u - half, y0, 0.04), at(u + half, y0, 0.04), at(u + half, y1, 0.04), at(u - half, y1, 0.04)], door, z })
}
const front = (c: Ctx, at: At, long: number, high: number, z: number, stone: string): void => {
  c.wreck?.faces.push({ at: (u, v) => at(u, v, 0.04), long, high, z, stone })
}

/** A round-headed doorway of several orders, one inside the other. */
function portal(c: Ctx, at: At, u: number, z: number, pale: string): void {
  for (const [half, top, col] of [[0.95, 2.75, pale], [0.8, 2.58, shade(pale, 0.82)], [0.62, 2.38, tint(c, '#4a3222', z)]] as const) poly(c, arch(at, u - half, u + half, 0, top), col, z, { sw: inkW(c, z) * 0.7 })
  line(c, [at(u, 0), at(u, 2.3)], z, { sw: inkW(c, z) * 0.6 })
  poly(c, patch(at, u - 1.1, u + 1.1, 0, 0.15, 0.4), tint(c, '#b4aa98', z), z, { sw: inkW(c, z) * 0.5 })
  gap(c, at, u, 0.62, 0.05, 2.3, z, true)
}

/** A nave under a pitched roof with its ridge along `along` ('w' away from the door, 'u' across it): the slopes we see. */
function pitched(p: Plan, along: 'u' | 'w', [a0, a1]: Spot, [b0, b1]: Spot, h: number, ridge: number, col: string): void {
  const { c } = p
  const at = (a: number, b: number, y: number): Pt => {
    const [X, z] = along === 'u' ? p.at(a, b) : p.at(b, a)
    return P(c, X, y, z)
  }
  const mid = (b0 + b1) / 2
  const eye = along === 'u' ? p.eye[1] : p.eye[0]
  const z = p.at(0, 0)[1]
  for (const [edge, s] of [[b0, -1], [b1, 1]] as const) {
    if (s * (eye - edge) < 0) continue
    const quad: [Pt, Pt, Pt, Pt] = [at(a0 - 0.25, edge + s * 0.35, h - 0.15), at(a1 + 0.25, edge + s * 0.35, h - 0.15), at(a1 + 0.1, mid, ridge), at(a0 - 0.1, mid, ridge)]
    roofSlope(c, quad, col, z)
    const [l, r] = quad[0][0] < quad[1][0] ? [quad[0], quad[1]] : [quad[1], quad[0]]
    if (c.snow) snowCap(c, l, r, 0.14 * K(c, z))
  }
}

/** A plain country church: a weathered tower with a tall spire, and the nave behind it. */
function church(p: Plan, wallCol: string, roofCol: string, lit: boolean): void {
  const { c } = p
  const z = p.at(0, 0)[1]
  const plaster = tint(c, wallCol, z)
  const pale = tint(c, shade(wallCol, 1.12), z)
  const roof = tint(c, c.snow ? mix(roofCol, '#f4f4f8', 0.75) : roofCol, z)
  const nave = (): void => {
    block(p, [0, 4.65], 7.2, 6.5, (at, s, zz, i) => {
      const L = s.long
      const end = i % 2 === 0
      const shape = [at(0, 0), at(L, 0), at(L, 3.6), ...(end ? [at(L / 2, 6.3)] : []), at(0, 3.6)]
      poly(c, shape, shade(plaster, 0.95), zz)
      for (const u of end ? [1, L - 1] : [1.2, 3.25, 5.3]) lancet(c, at, u, 1.2, 0.5, 1.5, zz, lit, pale)
      // The altar's window, at the far end.
      if (i === 2) lancet(c, at, L / 2, 1.3, 1.1, 3, zz, lit, pale)
      dim(c, shape, s.lit)
      front(c, at, L, 3.6, zz, wallCol)
    })
    pitched(p, 'w', [1.4, 7.9], [-3.6, 3.6], 3.6, 6.35, roof)
    for (const w of [1.4, 7.9]) {
      if ((w < 4 ? w - p.eye[1] : p.eye[1] - w) < 0) continue
      line(c, [[-3.85, 3.4], [0, 6.4], [3.85, 3.4]].map(([u, y]) => P(c, p.at(u, w)[0], y, p.at(u, w)[1])), z, { sw: Math.max(1.6, 0.18 * K(c, z)), ink: roof })
    }
  }
  const [half, h] = [1.55, 6.6]
  const tower = (): void => {
    block(p, [0, half], 2 * half, 2 * half, (at, s, zz, i) => {
      const L = s.long
      const shape = patch(at, 0, L, 0, h)
      poly(c, shape, plaster, zz)
      // Old plaster, worn through to the stone here and there.
      const stains: Pt[][] = []
      const [xa, xb] = [at(0, 0)[0], at(L, 0)[0]]
      for (let n = 0; n < 16; n++) {
        const [u, y, q] = [L / 2 + (c.r() - 0.5) * 2.6, 0.3 + c.r() * (h - 0.9), 0.15 + c.r() * 0.35]
        stains.push([at(u - q, y), at(u - q * 0.3, y - q * 0.7), at(u + q, y - q * 0.2), at(u + q * 0.7, y + q * 0.8), at(u - q * 0.5, y + q * 0.6)].map(([X, Y]): Pt => [clamp(X, xa, xb), Y]))
      }
      many(c, stains, '#4a3e30', 0.12)
      for (const y of [3.05, h - 0.18]) poly(c, patch(at, -0.06, L + 0.06, y, y + 0.14, 0.05), pale, zz, { sw: inkW(c, zz) * 0.4 })
      for (const y of i ? [5] : [3.35, 5]) lancet(c, at, L / 2, y, 0.5, 1.1, zz, false, pale, true)
      if (!i) portal(c, at, L / 2, zz, pale)
      dim(c, shape, s.lit)
      front(c, at, L, h, zz, wallCol)
    })
    spire(p, [0, half], half, h, h + 6, c.snow ? mix(roofCol, '#eef1f8', 0.3) : roofCol, true)
  }
  // Whichever is further off first.
  const far = (w: number): number => Math.hypot(p.eye[0], p.eye[1] - w)
  for (const part of far(half) > far(4.65) ? [tower, nave] : [nave, tower]) part()
}

/** An abbey of warm stone: the nave and its buttresses, a round apse, three towers with stone spires, a gabled porch. */
function abbey(p: Plan, wallCol: string, roofCol: string, lit: boolean): void {
  const { c } = p
  const z = p.at(0, 0)[1]
  const k = K(c, z)
  const sw = inkW(c, z)
  const stone = tint(c, wallCol, z)
  const pale = tint(c, shade(wallCol, 1.18), z)
  const slate = tint(c, c.snow ? mix(roofCol, '#f4f4f8', 0.7) : roofCol, z)
  const RIDGE = 2.3
  const tower = (u: number, half: number, y0: number, h: number, tip: number, wide: boolean): void => {
    block(p, [u, RIDGE], 2 * half, 2 * half, (at, s, zz) => {
      const L = s.long
      const shape = patch(at, 0, L, y0, h)
      poly(c, shape, stone, zz)
      rubble(c, at, [0, L], [y0, h], k)
      for (const v of wide ? [0.22, 0.5, 0.78] : [0.29, 0.71]) lancet(c, at, v * L, h - 1.5, wide && v !== 0.5 ? 0.32 : 0.42, 1.1, zz, false, pale, true)
      poly(c, patch(at, -0.08, L + 0.08, h - 0.16, h, 0.1), pale, zz, { sw: sw * 0.5 })
      dim(c, shape, s.lit)
    })
    spire(p, [u, RIDGE], half, h, tip, roofCol, false)
  }
  const far = ([u, w]: Spot): number => Math.hypot(p.eye[0] - u, p.eye[1] - w)
  const towers = [[-5.4, 0.95, 4.5, 8.2, 11.4, false], [-3, 0.95, 4.5, 8.2, 11.4, false], [2.6, 1.6, 5.5, 9, 13.2, true]] as const
  for (const [u, half, y0, h, tip, wide] of [...towers].sort((a, b) => far([b[0], RIDGE]) - far([a[0], RIDGE]))) tower(u, half, y0, h, tip, wide)
  // The apse, round, under half a cone; seen as its outline from here.
  const [u0, u1] = [-6.4, 4.4]
  const apse = (): void => {
    const round = (r: number, y0: number, y1: number, U: number, col: string): void => {
      const rim = (y: number, grow = 0): { q: Pt; near: number }[] =>
        Array.from({ length: 13 }, (_, i) => {
          const t = ((i - 6) / 12) * Math.PI
          const [a, b] = [U + Math.cos(t) * (r + grow), RIDGE + Math.sin(t) * (r + grow)]
          const [X, zz] = p.at(a, b)
          return { q: P(c, X, y, zz), near: Math.cos(t) * (p.eye[0] - a) + Math.sin(t) * (p.eye[1] - b) }
        })
      const [lo, hi, lip] = [rim(y0), rim(y1), rim(y1, 0.15)]
      const tip = P(c, p.at(U, RIDGE)[0], y1 + r * 0.62, p.at(U, RIDGE)[1])
      for (let i = 1; i < lo.length; i++) {
        if (lo[i].near + lo[i - 1].near <= 0) continue
        const t = ((i - 6.5) / 12) * Math.PI
        // The way this bit of it looks, in the scene.
        const [nx, nz] = [Math.cos(t) * Math.cos(p.turn) - Math.sin(t) * Math.sin(p.turn), Math.cos(t) * Math.sin(p.turn) + Math.sin(t) * Math.cos(p.turn)]
        const own = shade(col, Math.min(1.04, 0.78 + 0.22 * Math.max(0, -nz) + 0.06 * nx * sunSide(c)))
        flat(c, [lo[i - 1].q, lo[i].q, hi[i].q, hi[i - 1].q], own, ` stroke="${own}" stroke-width="0.8"`)
        const cap = shade(slate, Math.min(1.04, 0.82 + 0.2 * Math.max(0, -nz) + 0.06 * nx * sunSide(c)))
        flat(c, [lip[i - 1].q, lip[i].q, tip], cap, ` stroke="${cap}" stroke-width="0.8"`)
      }
      const seen = lo.map((q, i) => ({ ...q, i })).filter((q) => q.near > 0)
      if (seen.length > 1) {
        const [a, b] = [seen[0].i, seen[seen.length - 1].i]
        line(c, lo.slice(a, b + 1).map((q) => q.q), z, { sw: sw * 0.8 })
        line(c, lip.slice(a, b + 1).map((q) => q.q), z, { sw: sw * 0.8 })
        for (const e of [a, b]) line(c, [lo[e].q, hi[e].q, tip], z, { sw: sw * 0.8 })
      }
    }
    round(2.1, 0, 3.9, 4.4, stone)
    round(2.7, 0, 1.7, 4.4, tint(c, shade(wallCol, 0.95), z))
    for (const t of [-1.05, 0, 1.05]) {
      const [a, b] = [4.4 + Math.cos(t) * 2.1, RIDGE + Math.sin(t) * 2.1]
      if (Math.cos(t) * (p.eye[0] - a) + Math.sin(t) * (p.eye[1] - b) < 2) continue
      // A window on the round of it: flat on to the way that bit looks.
      const [q0, q1] = [p.at(a + Math.sin(t) * -0.5, b + Math.cos(t) * 0.5), p.at(a - Math.sin(t) * -0.5, b - Math.cos(t) * 0.5)]
      const on = onto(c, q1, q0)
      const face = eyeOf(on)[1] < on.on.z0 ? on : onto(c, q0, q1)
      lancet(c, (x, y, out = 0) => P(face, x, y, face.on.z0 - out), 0.5, 2.35, 0.42, 1.1, face.on.z0, lit, pale)
    }
  }
  const bays = 6
  const nave = (): void => {
    block(p, [(u0 + u1) / 2, RIDGE], u1 - u0, 4.6, (at, s, zz, i) => {
      const L = s.long
      const end = i % 2 === 1
      const shape = [at(0, 0), at(L, 0), at(L, 4.7), ...(end ? [at(L / 2, 6.9)] : []), at(0, 4.7)]
      poly(c, shape, stone, zz)
      rubble(c, at, [0, L], [0, 4.7], k)
      if (end) {
        if (i === 3) lancet(c, at, L / 2, 2.2, 1.3, 2.9, zz, lit, pale)
        dim(c, shape, s.lit)
        return
      }
      front(c, at, L, 4.7, zz, wallCol)
      const bay = L / bays
      const door = i === 0 ? 2.96 : -1
      for (let n = 0; n < bays; n++) if (i || Math.abs((n + 0.5) - door - 0.5) > 0.6) lancet(c, at, (n + 0.5) * bay, 1.5, 0.62, 2.3, zz, lit, pale)
      dim(c, shape, s.lit)
      for (let n = 0; n <= bays; n++) {
        const u = clamp(n * bay, 0.2, L - 0.2)
        // Each buttress stands out from the wall: its side, and its sloping front.
        const side = eyeOf(s.c)[0] > u ? 0.2 : -0.2
        poly(c, [at(u + side, 0), at(u + side, 0, 0.5), at(u + side, 3.5, 0.5), at(u + side, 4.1)], shade(stone, s.lit * 0.72), zz, { sw: sw * 0.5 })
        poly(c, [at(u - 0.2, 0, 0.5), at(u + 0.2, 0, 0.5), at(u + 0.2, 3.5, 0.5), at(u + 0.2, 4.1, 0.05), at(u - 0.2, 4.1, 0.05), at(u - 0.2, 3.5, 0.5)], shade(tint(c, shade(wallCol, 1.06), z), s.lit), zz, { sw: sw * 0.6 })
        line(c, [at(u - 0.2, 3.5, 0.5), at(u + 0.2, 3.5, 0.5)], zz, { sw: sw * 0.5 })
      }
    })
    pitched(p, 'u', [u0, u1], [0, 4.6], 4.7, 6.95, slate)
  }
  for (const part of p.eye[0] > u1 ? [nave, apse] : [apse, nave]) part()
  // The door, in a gabled porch: gone when we see it from behind.
  if (p.eye[1] > -0.5) return
  block(p, [0, 0.2], 2.7, 2.4, (at, s, zz, i) => {
    const L = s.long
    if (i % 2) {
      const shape = patch(at, 0, L, 0, 2.9)
      poly(c, shape, stone, zz)
      dim(c, shape, s.lit)
      return
    }
    const shape = [at(0, 0), at(L, 0), at(L, 2.9), at(L / 2, 4.3), at(0, 2.9)]
    poly(c, shape, tint(c, shade(wallCol, 1.08), z), zz)
    portal(c, at, L / 2, zz, pale)
    dim(c, shape, s.lit)
  })
  pitched(p, 'w', [-1, 1.4], [-1.35, 1.35], 2.9, 4.35, slate)
  const gable = [[-1.6, 2.7], [0, 4.4], [1.6, 2.7]].map(([u, y]) => P(c, p.at(u, -1.1)[0], y, p.at(u, -1.1)[1]))
  line(c, gable, z, { sw: Math.max(1.6, 0.18 * k), ink: slate })
}

/** A church or an abbey: the middle of its front at x, z before it is turned about its middle. */
export function holyHouse(c: Ctx, q: CardPart, x: number, z: number, lit: boolean, turn = 0, mid = 0): void {
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  const p: Plan = {
    c,
    turn,
    at: (u, w) => [x + u * cs - (w - mid) * sn, z + mid + u * sn + (w - mid) * cs],
    eye: [-x * cs - (z + mid) * sn, mid + x * sn - (z + mid) * cs]
  }
  if (q.style === 'abbey') abbey(p, q.color ?? '#c8a274', q.color2 ?? '#525862', lit)
  else church(p, q.color ?? '#d2ccbe', q.color2 ?? '#565c64', lit)
}
