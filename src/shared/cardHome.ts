import { K, P, box, eyeOf, flat, frontQuad, inkW, line, mix, onto, outOf, poly, shade, tint, type Ctx, type Pt } from './cardDraw'
import { towerFront } from './cardCommon'
import { hull } from './cardGround'
import { isEast } from './cardEast'
import { eastHome } from './cardEastHomes'
import { GROUND, WAYS, dormer, groundWindows, overhang, wall, type WallKind } from './cardHouses'
import { dressFront, roofSlope, snowCap, sunSide } from './cardRich'
import { rubble, ruinWall, type Ruin } from './cardScenery'
import { wreckSlope } from './cardDamage'
import { bareSpire } from './cardWorks'
import type { CardHouses, CardWealth } from './places'

/**
 * A house or a tower that stands by itself, seen from any side (2026-12-24). It has four walls and a roof; each wall in view
 * is painted by the same hands as a house that faces us, on its own turned metres (`onto` in cardDraw.ts).
 */

type Spot = [number, number]

export interface Home {
  /** Where the middle of its ground is. */
  X: number
  z: number
  wide: number
  deep: number
  high: number
  /** 0 has its door toward us; a quarter turn to the plus shows the door to the right. */
  turn: number
  wall: string
  roof: string
  /** turned (the long side of the roof over the door), gable, flat, battlement, cone, dome, ruined */
  style: string
  kind?: CardHouses
  lit: boolean
  wealth: CardWealth
  /** Told where the chimney's top is; it gets one for certain. */
  flue?: (x: number, y: number, z: number) => void
  /** Ruined: how its walls are broken off. */
  broken?: Pick<Ruin, 'low' | 'bare' | 'brick' | 'land'>
}

/** One of its walls: its ends, left to right as seen from outside. */
export interface Side {
  c: ReturnType<typeof onto>
  long: number
  /** How light it is for the way it faces. */
  lit: number
  seen: boolean
  front: boolean
  /** The near walls last. */
  far: number
}

const spotOf = (o: { X: number; z: number; turn: number }, u: number, w: number): Spot => [o.X + u * Math.cos(o.turn) - w * Math.sin(o.turn), o.z + u * Math.sin(o.turn) + w * Math.cos(o.turn)]

/** The four walls of anything with a square foot: front, right, back, left. */
export function sidesOf(c: Ctx, o: { X: number; z: number; turn: number; wide: number; deep: number }): Side[] {
  const [a, b] = [o.wide / 2, o.deep / 2]
  const at = ([[-a, -b], [a, -b], [a, b], [-a, b]] as Spot[]).map(([u, w]) => spotOf(o, u, w))
  return at.map((p, i) => {
    const q = at[(i + 1) % 4]
    const on = onto(c, p, q)
    // The way it looks: to the right of the way from q to p.
    const [nx, nz] = [on.on.sn, -on.on.cs]
    return { c: on, long: Math.hypot(q[0] - p[0], q[1] - p[1]), lit: Math.min(1, 0.76 + 0.24 * Math.max(0, -nz) + 0.06 * nx * sunSide(c)), seen: eyeOf(on)[1] < on.on.z0 - 0.02, front: i === 0, far: on.on.z0 }
  })
}

/** Darker, for the way it faces. */
const dim = (c: Ctx, pts: Pt[], lit: number): void => {
  if (lit < 0.985) flat(c, pts, '#100a08', ` opacity="${(1 - lit).toFixed(2)}"`)
}

export function drawHome(c: Ctx, o: Home): void {
  const all = sidesOf(c, o)
  if (o.style === 'ruined' || o.style === 'ruins') return ruin(c, o, all)
  if (isEast(o.kind)) return eastHome(c, o, o.kind)
  const seen = all.filter((s) => s.seen).sort((a, b) => b.far - a.far)
  if (['flat', 'battlement', 'cone', 'dome'].includes(o.style)) return tower(c, o, seen)
  const kind: WallKind | undefined = o.kind && o.kind !== 'timber' ? o.kind : undefined
  const { high: h, z } = o
  // The ridge runs along the front, or away from it.
  const along = o.style === 'turned'
  const across = along ? o.deep : o.wide
  const length = along ? o.wide : o.deep
  const [slope, most] = kind ? WAYS[kind].pitch : along ? [0.49, 3] : [0.45, 9]
  // Patterned houses have their roofs drawn in at the ends.
  const drawn = kind === 'patterned' && along ? Math.min(o.wide * 0.2, 1.9) : 0
  const out = kind ? overhang(kind, h) : 0
  const ridge = h + Math.min(most, (kind && along ? o.wide : across) * slope)
  const roof = tint(c, c.snow ? mix(o.roof, '#f4f4f8', 0.78) : o.roof, z)
  const timber = tint(c, kind === 'stone' ? '#8a7a64' : '#3e2a1a', z)
  /** A spot under the roof: metres along the ridge and across it from the middle, and up. */
  const at = (l: number, a: number, y: number): Pt => P(c, ...xyz(l, a, y))
  const xyz = (l: number, a: number, y: number): [number, number, number] => {
    const [X, zz] = spotOf(o, along ? l : a, along ? a : l)
    return [X, y, zz]
  }
  // Where we stand, along the ridge and across it.
  const [ex, ez] = [-o.X * Math.cos(o.turn) - o.z * Math.sin(o.turn), o.X * Math.sin(o.turn) - o.z * Math.cos(o.turn)]
  const [el, ea] = along ? [ex, ez] : [ez, ex]
  const [half, reach] = [length / 2, across / 2]
  /** Is this slope of the roof (or its drawn-in end) turned toward us? */
  const shows = (d: number, edge: number, run: number): boolean => c.cam.CH > h - ((ridge - h) / run) * (d - edge)

  // The chimneys stand on the ridge: the walls and the roof hide the foot of them.
  const chance = c.r()
  const chimney = chance * (o.flue ? 0.6 : 1)
  const square = nearCtx(c, o)
  const stack = (l: number, wide = 0.38): void => {
    const [X, , zz] = xyz(l, 0, 0)
    o.flue?.(X, ridge + (kind ? 1.2 : 0.7), zz)
    const [x, w] = [X, zz]
    const col = kind === 'brick' ? '#a05a42' : kind === 'townhouse' ? '#a8664c' : kind ? '#9c8c76' : '#8a7468'
    const [mx, mz] = square.into(x, w)
    box(square.c, mx - wide, mx + wide, ridge - 1.4, ridge + (kind ? 1.1 : 0.7), mz - wide, mz + wide, col)
    if (kind) box(square.c, mx - wide - 0.08, mx + wide + 0.08, ridge + 0.85, ridge + 1.02, mz - wide - 0.08, mz + wide + 0.08, shade(col, 0.85))
    if (c.snow) snowCap(c, P(square.c, mx - wide, ridge + (kind ? 1.1 : 0.7), mz - wide), P(square.c, mx + wide, ridge + (kind ? 1.1 : 0.7), mz - wide), 0.14 * K(c, z))
  }
  if (kind === 'brick' && along) for (const s of el > 0 ? [-1, 1] : [1, -1]) stack(s * (half - 0.5))
  else if (kind === 'patterned' && along) stack(half * 0.32, 0.62)
  else if (chimney < 0.7) stack(along ? half * (chimney * 1.6 - 0.6) : half * 0.2)
  else if (o.flue) o.flue(...xyz(0, 0, ridge))

  // With its roof gone we look at the far slope from inside, and at the far gable.
  if (c.wreck?.roof === 'bare') {
    for (const e of [-1, 1])
      if (!drawn && !seen.includes(all[along ? (e > 0 ? 1 : 3) : e > 0 ? 2 : 0])) poly(c, [at(e * half, -reach, h), at(e * half, reach, h), at(e * half, 0, ridge)], shade(tint(c, o.wall, z), 0.5), z)
    const far = c.wreck.vents.length
    for (const s of [-1, 1]) if (!shows(s * ea, reach, reach)) wreckSlope(c, c.wreck, [at(-half, s * reach, h), at(half, s * reach, h), at(half, 0, ridge), at(-half, 0, ridge)], o.roof, z, () => undefined)
    c.wreck.vents.length = far
  }
  // The walls. A gable stands on those at the ends of the ridge.
  const gables: { s: Side; e: number }[] = []
  for (const s of seen) {
    const i = all.indexOf(s)
    const end = along === (i % 2 === 1)
    const gable = end && !drawn
    if (gable) gables.push({ s, e: along ? (i === 1 ? 1 : -1) : i === 2 ? 1 : -1 })
    const q = s.c
    const z0 = q.on.z0
    const L = s.long
    const shape: Pt[] = [P(q, 0, 0, z0), P(q, L, 0, z0), ...(kind ? [P(q, L, GROUND, z0), P(q, L, GROUND, z0 - out), P(q, L, h, z0 - out)] : [P(q, L, h, z0)]), ...(gable ? [P(q, L / 2, ridge, z0 - out)] : []), ...(kind ? [P(q, 0, h, z0 - out), P(q, 0, GROUND, z0 - out), P(q, 0, GROUND, z0)] : [P(q, 0, h, z0)])]
    // As good as edge-on there is only its colour to see.
    const [eu, ew] = eyeOf(q)
    if ((z0 - ew) / Math.hypot(eu - L / 2, z0 - ew) < 0.07) {
      poly(c, shape, shade(tint(c, o.wall, z0), s.lit), z0)
      continue
    }
    if (kind) {
      const front = s.front
      if (out) {
        // The corner between two storeys that stand out: seen past the end of this wall.
        const face = tint(c, shade(o.wall, 0.72), z)
        for (const [u, g] of [[0, -1], [L, 1]] as const) flat(c, [P(q, u, GROUND, z0 - out), P(q, u + g * out, GROUND, z0), P(q, u + g * out, h, z0), P(q, u, h, z0 - out)], face, ` stroke="${face}" stroke-width="0.8"`)
      }
      wall(q, kind, { at: (u, y, far = 0) => P(q, u, y, z0 - far), u: [0, L], h, ...(gable ? { gable: ridge - h } : {}), z: z0, door: front ? L / 2 - 0.55 : undefined, windows: groundWindows(kind, 0, L, front).map((u) => ({ u })), busy: [], lit: o.lit, q: o.wealth }, o.wall)
      if (front) frontQuad(q, z0 - 0.3, L / 2 - 0.85, L / 2 + 0.85, 0, 0.15, tint(c, '#b4aa98', z), { sw: inkW(c, z) * 0.5 })
    } else {
      poly(c, shape, tint(c, o.wall, z0), z0)
      dressFront(q, z0, 0, L, h, o.wealth, { lit: o.lit, door: s.front, timber: true, ...(s.front ? {} : { windows: (L > 6.5 ? [0.28, 0.72] : [0.5]).map((t) => ({ u: L * t })) }), ...(gable ? { ridge } : {}) })
    }
    dim(c, shape, s.lit)
  }

  // Under the eaves at an open end we look up at the far slope.
  const eaves = reach + out + 0.35
  const low = h - 0.2
  const far = half + out + 0.35
  for (const { e } of c.wreck?.roof === 'bare' ? [] : gables)
    for (const s of [-1, 1]) {
      poly(c, [at(e * (half + out), s * (reach + out), h - 0.3), at(e * far, s * eaves, low), at(e * far, 0, ridge + 0.1), at(e * (half + out), 0, ridge - 0.1)], shade(timber, 0.7), z, { sw: inkW(c, z) * 0.4 })
    }
  // The slopes in view, the drawn-in ends, and the windows in the roof.
  if (drawn)
    for (const e of [-1, 1])
      if (shows(e * el, half, drawn)) poly(c, [at(e * far, -eaves, low), at(e * far, eaves, low), at(e * (half - drawn), 0, ridge)], shade(roof, 0.8), z)
  const list = [-1, 1].filter((s) => shows(s * ea, reach, reach))
  for (const s of list) {
    const top = drawn ? half - drawn : half + out + 0.3
    // Left to right as we see it.
    const g = s * (along ? 1 : -1)
    const quad: [Pt, Pt, Pt, Pt] = [at(g * far, s * eaves, low), at(-g * far, s * eaves, low), at(-g * top, 0, ridge + 0.06), at(g * top, 0, ridge + 0.06)]
    const tone = shade(roof, along && s < 0 ? 0.92 + 0.08 * Math.cos(o.turn) : 0.9)
    roofSlope(c, quad, tone, z, { wobble: o.wealth === 'poor' ? 2.5 : undefined })
    if (c.snow) snowCap(c, quad[1][0] < quad[0][0] ? quad[1] : quad[0], quad[1][0] < quad[0][0] ? quad[0] : quad[1], 0.16 * K(c, z))
    if (!kind || c.wreck?.roof === 'bare') continue
    // On the metres of the wall under it.
    const under = all[along ? (s < 0 ? 0 : 2) : s < 0 ? 3 : 1]
    const n = along ? { brick: under.long > 5 ? 3 : 2, townhouse: Math.max(1, Math.floor(under.long / 3)), patterned: 1, stone: chance < 0.5 ? 1 : 0 }[kind] : kind === 'stone' ? 0 : 2
    const t = kind === 'patterned' ? 0.06 : 0.24
    const run = reach + out + 0.35
    const z0 = under.c.on.z0
    const spots = Array.from({ length: Math.min(n, 5) }, (_, i) => ((i + 0.5) * under.long) / n)
    const mid = eyeOf(under.c)[0]
    for (const u of spots.sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid)))
      dormer(under.c, kind, u, low + (ridge - low) * t, z0 - out - 0.35 + run * t, (ridge - low) / run, kind === 'patterned' ? o.wall : kind === 'brick' ? '#eee9dc' : kind === 'townhouse' ? '#9a6a42' : o.wall, tone, { lit: o.lit, q: o.wealth })
  }
  // Seen from below, its fire shows over the edges of the roof.
  if (c.wreck && c.wreck.roof !== 'whole' && !c.wreck.vents.length)
    for (const { e } of gables) for (const s of [-1, 1]) c.wreck.vents.push({ a: at(e * half, s * reach * 0.62, h + (ridge - h) * 0.4), b: at(e * half, s * reach * 0.06, h + (ridge - h) * 0.92), k: K(c, z) })
  // Boards along the edge of the roof at an open end.
  for (const { e } of gables) {
    const edge = [at(e * far, -eaves, low), at(e * far, 0, ridge + 0.08), at(e * far, eaves, low)]
    line(c, edge, z, { sw: inkW(c, z) * 3.2, ink: timber })
    if (c.wreck?.roof !== 'bare') line(c, edge.map(([x, y]): Pt => [x, y - 0.12 * K(c, z)]), z, { sw: Math.max(1.6, 0.16 * K(c, z)), ink: roof })
  }
}

/** Metres turned with a house, on whichever of its sides looks most toward us: for square things on top of it. */
function nearCtx(c: Ctx, o: Home): { c: Ctx; into: (X: number, z: number) => Spot } {
  const s = sidesOf(c, { ...o, wide: 2, deep: 2 }).sort((a, b) => a.far - b.far)[0]
  const { X, z, cs, sn, x0, z0 } = s.c.on
  return { c: s.c, into: (x, w) => [x0 + (x - X) * cs + (w - z) * sn, z0 - (x - X) * sn + (w - z) * cs] }
}

/** A square tower of dressed stone, under battlements, a pointed roof or a dome. */
function tower(c: Ctx, o: Home, seen: Side[]): void {
  const { high: h, z } = o
  const face = tint(c, o.wall, z)
  const roof = tint(c, c.snow ? mix(o.roof, '#f4f4f8', 0.78) : o.roof, z)
  if (o.style === 'dome') dome(c, o, roof)
  for (const s of seen) {
    const { c: q, long: L } = s
    const z0 = q.on.z0
    const shape: Pt[] = [P(q, 0, 0, z0), P(q, L, 0, z0), P(q, L, h, z0), P(q, 0, h, z0)]
    const [eu, ew] = eyeOf(q)
    poly(c, shape, face, z0)
    if ((z0 - ew) / Math.hypot(eu - L / 2, z0 - ew) > 0.07) towerFront(q, 0, L, z0, h, o.wall, { lit: o.lit, door: s.front })
    dim(c, shape, s.lit)
    if (o.style !== 'battlement') continue
    const n = Math.max(3, Math.round(L / 0.9)) | 1
    for (let i = 0; i < n; i += 2) {
      frontQuad(q, z0, (L * i) / n, (L * (i + 1)) / n, h, h + 0.7, shade(face, s.lit))
      if (c.snow) snowCap(c, P(q, (L * i) / n, h + 0.7, z0), P(q, (L * (i + 1)) / n, h + 0.7, z0), 0.12 * K(c, z0))
    }
  }
  if (o.style !== 'cone') return
  const tip = h + o.wide * 1.1
  const rim = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, w]) => spotOf(o, u * (o.wide / 2 + 0.3), w * (o.deep / 2 + 0.3)))
  const top = P(c, o.X, tip, o.z)
  // Each slope in view, darker the more it turns away.
  for (let i = 0; i < 4; i++) {
    const [p, q] = [rim[i], rim[(i + 1) % 4]]
    const on = onto(c, p, q)
    if (eyeOf(on)[1] >= on.on.z0) continue
    const quad = [P(c, p[0], h, p[1]), P(c, q[0], h, q[1]), top]
    const tone = shade(roof, 0.8 + 0.2 * Math.max(0, on.on.cs) + 0.05 * on.on.sn * sunSide(c))
    if (c.wreck?.work === 'roofing') bareSpire(c, c.wreck.timber, [[quad[0], quad[1]]], top, z)
    else roofSlope(c, [quad[0], quad[1], top, top], tone, z)
  }
}

/** A dome in eight panels, drawn before the walls, which hide the foot of it. */
function dome(c: Ctx, o: Home, roof: string): void {
  const { high: h, z } = o
  const rise = o.wide * 0.5
  const ring = (t: number): Pt[] =>
    Array.from({ length: 24 }, (_, i): Pt => {
      const a = (i / 24) * 2 * Math.PI
      // Nearly square at the foot, round above.
      const r = (1 - t) * Math.min(1.25, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))) + t
      const k = Math.cos((t * Math.PI) / 2) * r
      const [X, zz] = spotOf(o, (Math.cos(a) * k * o.wide) / 2, (Math.sin(a) * k * o.deep) / 2)
      return P(c, X, h + Math.sin((t * Math.PI) / 2) * rise, zz)
    })
  const rings = [0, 0.2, 0.4, 0.6, 0.8, 1].map(ring)
  const outline = hull(rings.flat())
  poly(c, outline, roof, z)
  const [x0, x1] = [Math.min(...outline.map(([x]) => x)), Math.max(...outline.map(([x]) => x))]
  const dark = (x: number): boolean => (x - (x0 + x1) / 2) * sunSide(c) < -(x1 - x0) * 0.12
  flat(c, outline.map(([x, y]): Pt => [dark(x) ? x : (x0 + x1) / 2 - (x1 - x0) * 0.12 * sunSide(c), y]), '#000', ' opacity="0.14"')
  for (let i = 0; i < 24; i += 3) {
    const rib = rings.map((q) => q[i])
    const [X, zz] = spotOf(o, Math.cos((i / 24) * 2 * Math.PI), Math.sin((i / 24) * 2 * Math.PI))
    // Only those on the side toward us.
    if ((X - o.X) * -o.X + (zz - o.z) * -o.z > 0) line(c, rib, z, { sw: Math.max(0.6, inkW(c, z) * 0.5), ink: shade(roof, 0.66) })
  }
}

/** Roofless and broken: ragged walls, empty windows, a gap for a door, fallen stones. We see into it over the near ones. */
function ruin(c: Ctx, o: Home, all: Side[]): void {
  const stone = o.high > 9
  const heap: Spot[] = []
  for (const s of [...all].sort((a, b) => Number(a.seen) - Number(b.seen) || b.far - a.far)) {
    const { c: q, long: L } = s
    const z0 = q.on.z0
    const high = o.high * (s.front ? 1 : 0.72)
    // From inside we see it the other way about.
    if (!s.seen) {
      ruinWall(q, { at: (u, v, back) => P(q, L - u, v, back ? z0 : z0 + 0.5), long: L, high: high * 0.85, z: z0, wall: shade(o.wall, 0.62), stone, ...o.broken })
      continue
    }
    ruinWall(q, { at: (u, v, back) => P(q, u, v, back ? z0 + 0.5 : z0), long: L, high, z: z0, wall: shade(o.wall, s.lit), stone, ...(s.front && !(o.broken?.low && o.broken.low[1] < 0.5) ? { door: L / 2 } : {}), ...o.broken })
    for (let i = 0; i < L / 2.4; i++) {
      const u = c.r() * L
      if (!s.front || Math.abs(u - L / 2) > 1.1) heap.push(outOf(q, u, z0 - 0.4 - c.r() * 0.9))
    }
  }
  rubble(c, heap, mix(o.wall, '#8a8478', 0.6))
}
