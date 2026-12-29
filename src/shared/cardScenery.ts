import type { EastKind } from './cardEast'
import { CARD_W, K, P, clamp, eyeOf, flat, frontQuad, inkC, inkW, line, mix, onto, poly, raw, rng, shade, tint, type Ctx, type Pt } from './cardDraw'
import { hedge, scree } from './cardCommon'
import { kitOn } from './cardKit'
import { blob, sunSide } from './cardRich'

/**
 * Scenery that used to be flat shapes (2026-12-23): rock faces, ruined walls, walls of field stone and palisades.
 */

const f = (n: number): string => n.toFixed(1)
const path = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`

/** A rock face across the view from x0 to x1, in facets lit by which way they turn, `tall` metres high at each spot. */
export function rockFace(c: Ctx, x0: number, x1: number, z: number, tall: (x: number) => number, rock: string, seed: number): void {
  const r = rng(seed)
  const step = Math.max(1.15, 26 / K(c, z))
  const rows = 7
  type V = { X: number; y: number; d: number }
  const net: V[][] = []
  for (let x = x0; x <= x1 + step; x += step) {
    // Buttresses stand out and gullies run back between them, all the way up.
    const out = Math.sin(x * 0.7 + seed) * 0.9 + Math.sin(x * 1.9 + seed * 2) * 0.5
    const top = tall(x) * (0.86 + r() * 0.22)
    net.push(
      Array.from({ length: rows + 1 }, (_, i) => {
        const t = i / rows
        return { X: x + (r() - 0.5) * step * (i ? 0.75 : 0.3), y: i ? top * clamp(t + (i < rows ? (r() - 0.5) * 0.09 : 0), 0, 1) : 0, d: out + (r() - 0.5) * 1.5 + t * 1.2 }
      })
    )
  }
  const at = (v: V): Pt => P(c, v.X, v.y, z + v.d * 0.35)
  const lit = sunSide(c)
  const facets: string[] = []
  const facet = (a: V, b: V, e: V): void => {
    const [u, v] = [[b.X - a.X, b.y - a.y, b.d - a.d], [e.X - a.X, e.y - a.y, e.d - a.d]]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (n[2] > 0) n = n.map((q) => -q)
    const l = Math.hypot(...n) || 1
    const glow = (n[0] * lit * 0.6 + n[1] * 0.55 - n[2] * 0.35) / l
    const ledge = n[1] / l > 0.5
    const fill = tint(c, c.snow && ledge ? '#e6eaf2' : shade(rock, clamp(0.72 + glow * 0.42, 0.48, 1.16)), z)
    facets.push(`<path d="${path([at(a), at(b), at(e)])}" fill="${fill}" stroke="${mix(fill, '#1a1410', 0.16)}" stroke-width="0.6" stroke-linejoin="round"/>`)
  }
  for (let i = 0; i + 1 < net.length; i++)
    for (let k = 0; k < rows; k++) {
      const [a, b, d, e] = [net[i][k], net[i + 1][k], net[i + 1][k + 1], net[i][k + 1]]
      if (r() < 0.5) facet(a, b, d), facet(a, d, e)
      else facet(a, b, e), facet(b, d, e)
    }
  const rim = net.map((n) => at(n[rows]))
  // An outline round the whole, not round each slab.
  raw(c, facets.join(''))
  line(c, rim, z, { sw: inkW(c, z) * 1.1 })
  // Turf along the brink, with tufts hanging over it.
  const green = c.snow ? '#eef1f7' : '#61713a'
  for (let i = 0; i + 1 < rim.length; i++) {
    if (!c.snow && r() < 0.3) continue
    const [a, b] = [rim[i], rim[i + 1]]
    const k = K(c, z)
    const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    raw(c, `<path d="${path([[a[0], a[1] - 0.12 * k], [b[0], b[1] - 0.12 * k], [b[0], b[1] + 0.1 * k], [m[0] + (r() - 0.5) * 0.4 * k, m[1] + (0.2 + r() * 0.3) * k], [a[0], a[1] + 0.12 * k]])}" fill="${tint(c, shade(green, 0.85 + r() * 0.3), z)}"/>`)
  }
  // Bushes on some of the ledges, and loose stones at the foot.
  for (let i = 0; i < (x1 - x0) / 7; i++) {
    const v = net[Math.floor(r() * net.length)][2 + Math.floor(r() * 3)]
    const [x, y] = at(v)
    const k = K(c, z)
    raw(c, `<path d="${blob(c, x, y, 0.45 * k, 0.3 * k, 7)}" fill="${tint(c, c.snow ? '#aab6ac' : shade('#5c6e36', 0.8 + r() * 0.4), z)}" stroke="${inkC(c, z)}" stroke-width="0.6"/>`)
  }
  for (let x = x0; x < x1; x += 1.6 + r() * 3) {
    const [sx, sy] = P(c, x, 0, z - 0.3 - r())
    const k = K(c, z)
    scree(c, sx, sy - 0.12 * k, (0.25 + r() * 0.4) * k, (0.18 + r() * 0.25) * k, tint(c, shade(rock, 0.85 + r() * 0.2), z), z)
  }
}

export interface Ruin {
  /** An eastern house: pointed windows with white rims, or what is left of its red or dark lattices. */
  land?: EastKind
  /** A spot on the wall: metres along it, metres up, and `back` through its thickness. */
  at: (u: number, v: number, back?: boolean) => Pt
  long: number
  high: number
  z: number
  wall: string
  /** All of stone, such as a tower. */
  stone?: boolean
  door?: number
  /** Its top is out of the picture. */
  whole?: boolean
  /** Between which parts of its height it is broken off. */
  low?: [number, number]
  /** Too fresh for ivy. */
  bare?: boolean
  brick?: boolean
}

/** One wall of a ruined house: broken courses, plaster fallen from the stone, charred beams, holes for windows, ivy. */
export function ruinWall(c: Ctx, o: Ruin): void {
  const { at, long, high, z, wall } = o
  const k = K(c, z)
  const fine = k > 14
  // How high it still stands, from corner to corner, broken off in steps of a stone.
  const bays = Math.max(3, Math.round(long / 1.7))
  const [lo, hi] = o.low ?? [0.38, 0.88]
  const marks = Array.from({ length: bays + 1 }, (_, i) => (o.whole ? 1 : i === 0 || i === bays ? hi - 0.16 + c.r() * 0.28 : lo + c.r() * (hi - lo)))
  const top = (u: number): number => {
    const t = clamp(u / long, 0, 1) * (marks.length - 1)
    const i = Math.min(marks.length - 2, Math.floor(t))
    return high * (marks[i] + (marks[i + 1] - marks[i]) * (t - i))
  }
  const rim: Pt[] = []
  for (let u = 0; u < long; ) {
    const w = Math.min(long - u, 0.3 + c.r() * 0.45)
    const v = o.whole ? high : Math.round((top(u + w / 2) + (c.r() - 0.5) * 0.3) / 0.26) * 0.26
    rim.push([u, v], [u + w, v])
    u += w
  }
  const reach = (u: number): number => {
    for (let i = 0; i < rim.length; i += 2) if (u <= rim[i + 1][0]) return rim[i][1]
    return rim[rim.length - 1][1]
  }
  const face = (pts: Pt[], back = false): Pt[] => pts.map(([u, v]) => at(u, v, back))
  const body: Pt[] = [[0, 0], [long, 0], ...[...rim].reverse()]
  const stone = tint(c, o.stone || o.brick ? wall : mix(wall, '#8f887a', 0.75), z)
  const plaster = tint(c, mix(wall, '#8a7c66', 0.18), z)
  // The thickness of the wall shows behind its broken top.
  if (!o.whole) poly(c, face(body, true), shade(stone, 0.6), z)
  poly(c, face(body), stone, z)
  // Its stones.
  const rows = (fine ? 0.42 : 0.7) * (o.brick ? 0.55 : 1)
  for (let v = 0, i = 0; v < high; v += rows, i++)
    for (let u = i % 2 ? -0.35 : 0; u < long; ) {
      const w = (fine ? 0.5 : 0.9) + c.r() * 0.5
      const [a, b] = [Math.max(0, u) + 0.03, Math.min(long, u + w) - 0.03]
      u += w
      const h = Math.min(v + rows - 0.04, reach((a + b) / 2) - 0.03)
      if (b - a < 0.12 || h - v < 0.12 || c.r() < 0.3) continue
      flat(c, face([[a, v + 0.03], [b, v + 0.03], [b, h], [a, h]]), c.r() < 0.55 ? '#1c140c' : '#fff4e0', ` opacity="${(0.05 + c.r() * 0.13).toFixed(2)}"`)
    }
  // What is left of the plaster, in patches with ragged edges.
  if (!o.stone && !o.brick)
    for (let u = 0.2; u < long - 0.6; u += 1.3 + c.r() * 1.2) {
      const w = Math.min(long - u - 0.05, 1 + c.r() * 1.3)
      const lo = c.r() < 0.4 ? 0.5 + c.r() : 2.5 + c.r() * 0.6
      const hi = Math.min(reach(u + 0.1), reach(u + w / 2), reach(u + w - 0.1)) - 0.08
      if (hi - lo < 0.5) continue
      const n = 7
      const lower = Array.from({ length: n + 1 }, (_, i): Pt => [u + (w * i) / n, lo + (c.r() - 0.3) * 0.5])
      const upper = Array.from({ length: n + 1 }, (_, i): Pt => [u + w - (w * i) / n, hi - c.r() * (o.whole ? 0.1 : 0.45)])
      flat(c, face([...lower, ...upper]), plaster, ` stroke="${shade(plaster, 0.66)}" stroke-width="${f(Math.max(0.6, 0.03 * k))}"`)
    }
  const beam = tint(c, o.land === 'chinese' ? '#8a3228' : o.land === 'japanese' ? '#4e382a' : '#33241a', z)
  const bar = (a: Pt, b: Pt, w: number): void => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [nu, nv] = [((a[1] - b[1]) / l) * w, ((b[0] - a[0]) / l) * w]
    poly(c, face([[a[0] + nu, a[1] + nv], [b[0] + nu, b[1] + nv], [b[0] - nu, b[1] - nv], [a[0] - nu, a[1] - nv]]), beam, z, { sw: inkW(c, z) * 0.5 })
  }
  /** The empty windows of an eastern house. */
  const eastHole = (u: number, v: number, w: number, h: number): void => {
    const dark = tint(c, c.time === 'night' ? '#1a1e2c' : '#2b2622', z)
    if (o.land === 'indian') {
      const point = (more: number): Pt[] => [[u - more, v - more], [u + w + more, v - more], [u + w + more, v + h * 0.7], [u + w * 0.82 + more, v + h * 0.95], [u + w / 2, v + h * 1.16 + more], [u + w * 0.18 - more, v + h * 0.95], [u - more, v + h * 0.7]]
      poly(c, face(point(0.14)), tint(c, '#dccdb0', z), z, { sw: inkW(c, z) * 0.6 })
      return poly(c, face(point(0)), dark, z, { sw: inkW(c, z) * 0.6 })
    }
    const [a, b] = [u - 0.25, u + w + 0.25]
    poly(c, face([[a - 0.1, v - 0.1], [b + 0.1, v - 0.1], [b + 0.1, v + h + 0.1], [a - 0.1, v + h + 0.1]]), beam, z, { sw: inkW(c, z) * 0.6 })
    poly(c, face([[a, v], [b, v], [b, v + h], [a, v + h]]), dark, z, { sw: inkW(c, z) * 0.4 })
    // Some of its lattice hangs in it yet, with a rag of paper.
    const n = 4
    const cell = (b - a) / n
    if (c.r() < 0.6) flat(c, face([[a, v + h], [a + cell * 1.6, v + h], [a + cell * 1.3, v + h * 0.55], [a, v + h * 0.4]]), tint(c, '#d8cdb2', z), ' opacity="0.8"')
    for (let i = 1; i < n; i++) if (c.r() < 0.7) bar([a + i * cell, v + h], [a + i * cell + (c.r() - 0.5) * 0.12, v + h * (1 - 0.35 - c.r() * 0.65)], 0.025)
    bar([a, v + h * 0.66], [b, v + h * (0.66 - c.r() * 0.2)], 0.025)
  }
  // Holes for the windows: the sky or the dark behind, a sill, and here and there a shutter on one hinge.
  const hole = (u: number, v: number, w: number, h: number): void => {
    if (reach(u - 0.1) < v + h + 0.25 || reach(u + w + 0.1) < v + h + 0.25) return
    if (o.land) return eastHole(u, v, w, h)
    poly(c, face([[u - 0.12, v - 0.12], [u + w + 0.12, v - 0.12], [u + w + 0.12, v + h + 0.14], [u - 0.12, v + h + 0.14]]), shade(stone, 1.14), z, { sw: inkW(c, z) * 0.6 })
    poly(c, face([[u, v], [u + w, v], [u + w, v + h], [u, v + h]]), tint(c, c.time === 'night' ? '#1a1e2c' : '#2b2622', z), z, { sw: inkW(c, z) * 0.6 })
    flat(c, face([[u, v], [u + 0.16, v], [u + 0.16, v + h], [u, v + h]]), shade(stone, 0.7))
    if (c.r() < 0.4) poly(c, face([[u + w, v + h], [u + w + 0.42, v + h - 0.2], [u + w + 0.26, v - 0.28], [u + w - 0.12, v - 0.05]]), tint(c, '#5d5a48', z), z, { sw: inkW(c, z) * 0.5 })
    else if (c.r() < 0.5) bar([u - 0.1, v + h * 0.25], [u + w + 0.1, v + h * 0.7], 0.09)
  }
  const door = o.door
  if (door !== undefined) {
    const arch: Pt[] = [[door - 0.62, 0], [door + 0.62, 0], [door + 0.62, 1.6], [door + 0.4, 2.02], [door, 2.2], [door - 0.4, 2.02], [door - 0.62, 1.6]]
    poly(c, face(arch.map(([u, v]): Pt => [door + (u - door) * 1.3, v ? v + 0.2 : 0])), shade(stone, 1.14), z, { sw: inkW(c, z) * 0.7 })
    poly(c, face(arch), tint(c, '#1f1813', z), z)
    // The door itself hangs askew.
    poly(c, face([[door - 0.6, 0.05], [door - 0.12, 0], [door + 0.02, 1.62], [door - 0.5, 1.78]]), tint(c, '#5a4632', z), z, { sw: inkW(c, z) * 0.6 })
  }
  const n = Math.max(1, Math.floor(long / 2.3))
  for (let floor = 0; 1.05 + floor * 2.9 < high; floor++)
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) * long) / n - 0.4
      if (c.r() < 0.82 && (!o.low || reach(u + 0.4) > 1.6 + floor * 2.9) && (floor || door === undefined || Math.abs(u + 0.4 - door) > 1.5)) hole(u, 1.05 + floor * 2.9, 0.8, 1.1)
    }
  if (!o.stone && !o.brick && o.land !== 'indian') {
    if (reach(long / 2) > 2.9) bar([0, 2.62], [long, 2.62], 0.1)
    for (let u = 0.12; u < long; u += Math.max(1.9, long / 4)) {
      const v = reach(u)
      if (v > 3) bar([u, 2.6], [u + (c.r() - 0.5) * 0.25, o.whole ? v : v + (c.r() < 0.5 ? 0.35 + c.r() * 0.9 : -0.1)], 0.09)
    }
  }
  if (c.snow) for (let i = 0; i < rim.length; i += 2) flat(c, face([rim[i], rim[i + 1], [rim[i + 1][0], rim[i + 1][1] + 0.14], [rim[i][0], rim[i][1] + 0.14]]), '#f2f5fb')
  // Ivy has the corners.
  for (const side of o.bare ? [] : [0, 1]) {
    if (c.r() < 0.35) continue
    const u0 = side ? long - 0.3 : 0.3
    const climb = Math.min(reach(u0), 1.6 + c.r() * 3)
    const leaf = c.snow ? '#7e8c7a' : '#4d6a2c'
    let d = ''
    let hi = ''
    for (let i = 0; i < climb * (k > 45 ? 16 : 8); i++) {
      const v = c.r() ** 0.8 * climb
      const [x, y] = at(clamp(u0 + (c.r() - 0.5) * (1.5 - v * 0.2), 0.05, long - 0.05), v)
      const s = Math.min((0.13 + c.r() * 0.1) * k, 6 + c.r() * 5)
      if (c.r() < 0.6) d += `${blob(c, x, y, s, s * 0.8, 6)} `
      else hi += `${blob(c, x, y, s * 0.8, s * 0.6, 6)} `
    }
    raw(c, `<path d="${d}" fill="${tint(c, leaf, z)}" stroke="${inkC(c, z)}" stroke-width="${f(Math.max(0.5, inkW(c, z) * 0.35))}"/><path d="${hi}" fill="${tint(c, shade(leaf, 1.3), z)}"/>`)
  }
}

/** Fallen stones and a beam or two along the foot of a ruin. */
export function rubble(c: Ctx, spots: [number, number][], col: string): void {
  for (const [X, z] of [...spots].sort((a, b) => b[1] - a[1])) {
    const k = K(c, z)
    for (let i = 0; i < 4; i++) {
      const [x, y] = P(c, X + (c.r() - 0.5) * 1, 0, z - c.r() * 0.3)
      const s = (0.13 + c.r() * 0.2) * k
      scree(c, x, y - s * 0.55, s, s * 0.7, tint(c, shade(col, 0.82 + c.r() * 0.3), z), z)
    }
  }
}

/**
 * One length of a fence from a to b, `first` or `last` when it has an end there. They all have some thickness, so that one
 * that runs away from us is not a sheet of paper.
 */
export function fenceBit(c: Ctx, style: string, a: [number, number], b: [number, number], own: string | undefined, first: boolean, last: boolean): void {
  const q = onto(c, a, b)
  const z = q.on.z0
  const long = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [eye] = eyeOf(q)
  /** The top and the end in view of something `deep` metres thick. */
  const solid = (h: number, deep: number, col: string, ends: boolean): void => {
    if (h < c.cam.CH) poly(c, [P(q, 0, h, z), P(q, long, h, z), P(q, long, h, z + deep), P(q, 0, h, z + deep)], tint(c, c.snow ? '#eef1f7' : col, z), z, { sw: inkW(c, z) * 0.6 })
    if (!ends) return
    if (first && eye < 0) poly(c, [P(q, 0, 0, z), P(q, 0, 0, z + deep), P(q, 0, h, z + deep), P(q, 0, h, z)], tint(c, shade(col, 0.72), z), z)
    if (last && eye > long) poly(c, [P(q, long, 0, z), P(q, long, 0, z + deep), P(q, long, h, z + deep), P(q, long, h, z)], tint(c, shade(col, 0.72), z), z)
  }
  if (style === 'stone') {
    const col = own ?? '#9a9288'
    solid(1.05, 0.5, shade(col, 1.08), true)
    return fieldWall(q, 0, long, z, 0.95, col)
  }
  if (style === 'hedge') {
    const col = own ?? '#4e6a32'
    // A second row behind the first makes it as thick as it is high.
    const [dx, dz] = [-q.on.sn * 0.55, q.on.cs * 0.55]
    hedge(onto(c, [a[0] + dx, a[1] + dz], [b[0] + dx, b[1] + dz]), first ? 0.3 : 0, last ? long - 0.3 : long, z, col)
    return hedge(q, 0, long, z, col)
  }
  if (style === 'palisade') return palisade(q, 0, long, z, own ?? '#7a5232')
  const wood = own ?? '#7a5232'
  const post = (x: number): void => {
    const [X, zz] = [a[0] + x * q.on.cs, a[1] + x * q.on.sn]
    const lean = (c.r() - 0.5) * 0.08
    const k = kitOn({ ...c, on: undefined }, X, zz)
    k.shape([[-0.07, 0], [0.07, 0], [0.07 + lean, 1.22], [-0.07 + lean, 1.22]], own ? shade(own, 0.86) : '#6a4428', 0.7)
    k.snow(-0.08, 0.08, 1.22, 0.05)
  }
  for (const y of [0.5, 1.0]) frontQuad(q, z, -0.05, long + 0.05, y + (c.r() - 0.5) * 0.05, y + 0.1, tint(c, wood, z), { sw: inkW(c, z) * 0.6 })
  post(0)
  if (last) post(long)
}

/** A low wall of field stones under a row of copings. */
export function fieldWall(c: Ctx, x0: number, x1: number, z: number, h: number, col: string): void {
  const q = kitOn(c, 0, z)
  q.rect(x0, x1, 0, h, shade(col, 0.62))
  const size = Math.max(0.24, 7 / q.k)
  for (let v = 0, i = 0; v < h - 0.08; v += size, i++)
    for (let u = x0 + (i % 2 ? -size * 0.5 : 0); u < x1; ) {
      const w = size * (1.1 + c.r() * 1.3)
      const [a, b] = [Math.max(x0, u) + 0.015, Math.min(x1, u + w) - 0.015]
      u += w
      const t = Math.min(h, v + size) - 0.015
      if (b - a < 0.08) continue
      const j = size * 0.16
      flat(c, [[a + j, v + 0.015], [b - j * c.r(), v + 0.015], [b, v + j], [b - j * c.r(), t], [a + j, t], [a, t - j]].map(([m, n]) => q.m(m, n)), q.t(shade(col, 0.84 + c.r() * 0.3)))
    }
  for (let u = x0 - 0.05; u < x1; ) {
    const w = Math.min(x1 + 0.05 - u, size * 1.4 + c.r() * size)
    const v = h + size * (0.45 + c.r() * 0.3)
    q.shape([[u + 0.01, h - 0.02], [u + w - 0.01, h - 0.02], [u + w - 0.03, v - 0.03], [u + w * 0.7, v], [u + 0.04, v - 0.04]], shade(col, 0.95 + c.r() * 0.2), 0.6)
    u += w
  }
  q.snow(x0, x1, h + size * 0.55, 0.12)
}

/** Sharpened logs side by side, lashed to a rail. */
export function palisade(c: Ctx, x0: number, x1: number, z: number, wood: string): void {
  const q = kitOn(c, 0, z)
  for (const v of [0.75, 1.85]) q.rect(x0, x1, v, v + 0.16, shade(wood, 0.6), 0.6)
  for (let u = x0; u < x1 - 0.1; ) {
    const w = 0.3 + c.r() * 0.1
    const h = 2.35 + c.r() * 0.3
    const col = shade(wood, 0.85 + c.r() * 0.28)
    q.round(u, u + w, 0, h, col, 0.8)
    q.shape([[u, h], [u + w, h], [u + w * 0.55, h + 0.36]], shade(col, 1.4), 0.7)
    q.ln([[u + w * 0.45, 0.2 + c.r()], [u + w * 0.5, 1.3 + c.r()]], shade(col, 0.68), 0.02)
    for (const v of [0.8, 1.9]) if (c.r() < 0.5) q.ln([[u, v], [u + w, v + 0.09]], '#b89a62', 0.05)
    q.snow(u, u + w, h + 0.1, 0.12)
    u += w + 0.01
  }
}

/** Foam where the sea runs up the sand. */
export function surf(c: Ctx, near: Pt[], z: number): void {
  const w = clamp(0.12 * K(c, z), 1.5, 7)
  for (const [i, o] of [[0, 0.85], [1, 0.45]] as const) {
    const pts = near.filter(([x]) => x > -60 && x < CARD_W + 60).map(([x, y]): Pt => [x, y - i * w * 2.2 + Math.sin(x * 0.03 + i * 2) * w * 0.7])
    if (pts.length > 1) raw(c, `<path d="M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')}" fill="none" stroke="#f4f8fa" stroke-width="${f(w * (1 - i * 0.45))}" stroke-linecap="round" opacity="${o}"/>`)
  }
}
