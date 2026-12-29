import { CARD_H, CARD_W, K, P, clamp, f, flat, line, mix, raw, rng, shade, tint, type Ctx, type Pt } from './cardDraw'
import { edgesOf } from './cardBridge'
import { landHeight, type Way } from './cardRoads'
import { farTree } from './cardRich'
import type { Course, Item } from './cardTypes'

/**
 * Roads and the land they run into (2026-12-27). The near part of a road is one shape with ruts, stones and grass at its
 * edges; from there it is drawn in short lengths, each as high as the land under it, between the slices of the hills, so a
 * rise hides it and it comes back on the next.
 */

/** Nearer than this a road is drawn over the ground, further off with the land behind. */
export const NEAR_TO = 34
/** The near shape runs a little into the far part, so that no edge of the ground cuts through the road where the two meet. */
const nearTo = (forest: boolean): number => (forest ? 35 : 42)

const roadColour = (c: Ctx, own?: string): string => (c.snow ? mix(own ?? '#b0905e', '#d9dde8', 0.8) : (own ?? '#b0905e'))
/** The road's colour at a distance: it pales slowly and keeps its own hue, so that it stays one road from front to back. */
export const earthAt = (c: Ctx, own: string | undefined, z: number): string => {
  const col = tint(c, roadColour(c, own), 12)
  return mix(mix(col, c.snow ? col : '#ddd2a6', clamp((z - 12) / 80, 0, 1) * 0.45), c.haze, clamp((z - 12) / 120, 0, 1) * 0.2)
}

/** A road as it is seen: both its edges in the picture, all the way. */
interface Seen {
  a: Pt[]
  b: Pt[]
  /** how much nearer to us than life its lower edge comes, in metres */
  over: number[]
}
function seenRoad(c: Ctx, way: Way, course: Course, worn = true): Seen {
  const at = ([X, z]: [number, number]): Pt => P(c, X, landHeight(way.swells, X, z), Math.max(1.05, z))
  const mid = course.pts.map(at)
  const [a, b] = edgesOf(course, (i, side) => {
    const z = course.pts[i][1]
    if (!worn) return 1
    return 1 + Math.sin(z * 1.7 + side * 2) * 0.06 + Math.sin(z * 0.63 - side) * 0.05
  }).map((e) => e.at.map(at))
  const over = mid.map((_, i) => {
    const [p, q] = [mid[Math.max(0, i - 1)], mid[Math.min(mid.length - 1, i + 1)]]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [nx, ny] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]
    // Where it runs across the view on level ground it would shrink to a thread and look broken: it keeps some of its width.
    const wide = Math.max(0, (a[i][0] - b[i][0]) * nx + (a[i][1] - b[i][1]) * ny)
    const z = course.pts[i][1]
    const share = way.swells.length ? 0.26 : 0.27 - 0.13 * clamp((z - 24) / 40, 0, 1)
    const least = Math.max(1.6, share * 2 * course.half * K(c, z))
    const more = ((wide ** 4 + least ** 4) ** 0.25 - wide) / 2
    a[i] = [a[i][0] + nx * more, a[i][1] + ny * more]
    b[i] = [b[i][0] - nx * more, b[i][1] - ny * more]
    const X = course.pts[i][0]
    const falls = (at([X, z - 1])[1] - at([X, z + 1])[1]) / 2
    return falls > 0.05 ? Math.min(7, (more * Math.abs(ny)) / falls) : 0
  })
  return { a, b, over }
}
const between = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
/** Its verges and the two tracks worn in it, fainter and finer the further off. */
const verge = (z: number): { sw: number; o: number } => ({ sw: clamp(34 / z, 0.5, 2), o: clamp(7 / z, 0.16, 0.42) })
const rut = (z: number): { sw: number; o: number } => ({ sw: clamp(26 / z, 0.4, 1.7), o: clamp(9 / z, 0, 0.5) * clamp((95 - z) / 40, 0, 1) })
const vergeInk = (c: Ctx, grass: string): string => (c.snow ? '#6a7488' : shade(grass, 0.5))
const stroke = (pts: Pt[], ink: string, { sw, o }: { sw: number; o: number }): string => `<path d="M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')}" fill="none" stroke="${ink}" stroke-width="${f(sw)}" stroke-linecap="butt" opacity="${o.toFixed(2)}"/>`

/** The stretches of a road that satisfy a test, as runs of points. */
function runs(course: Course, ok: (z: number) => boolean): [number, number][] {
  const out: [number, number][] = []
  let from = -1
  course.pts.forEach(([, z], i) => {
    if (ok(z) && from < 0) from = i
    const last = i === course.pts.length - 1
    if (from >= 0 && (!ok(z) || last)) {
      if (i > from) out.push([from, i])
      from = -1
    }
  })
  return out
}

/** The outlines of the near part: one for each stretch in view. */
export function nearShapes(c: Ctx, way: Way, forest: boolean): Pt[][] {
  return way.ways.flatMap((course) => {
    const { a, b } = seenRoad(c, way, course)
    return runs(course, (z) => z <= nearTo(forest) + 2).map(([i, j]) => [...a.slice(i, j + 1), ...b.slice(i, j + 1).reverse()])
  })
}

export const blades = (c: Ctx, X: number, z: number, l: number, col: string): string => {
  const [x, y] = P(c, X, 0, z)
  const h = l * K(c, z)
  return `<path d="M${f(x)},${f(y)} q${f(-h * 0.1)},${f(-h * 0.6)} ${f(-h * 0.45)},${f(-h)} M${f(x)},${f(y)} q${f(h * 0.02)},${f(-h * 0.7)} ${f(h * 0.08)},${f(-h * 1.25)} M${f(x)},${f(y)} q${f(h * 0.15)},${f(-h * 0.5)} ${f(h * 0.5)},${f(-h * 0.8)}" stroke="${col}" stroke-width="${f(clamp(h * 0.09, 0.6, 1.7))}" fill="none" stroke-linecap="round"/>`
}

/** The road from our feet on, flat on the ground. */
export function drawNearRoad(c: Ctx, it: Item, forest: boolean, grass: string): void {
  const way = it.way!
  const shapes = nearShapes(c, way, forest)
  const id = `road${c.id}`
  const y = (z: number): number => P(c, 0, 0, z)[1]
  const [top, foot] = [y(nearTo(forest) + 2), y(12)]
  const stops = [nearTo(forest) + 2, 30, 25, 21, 18, 15, 12].map((z) => `<stop offset="${clamp((y(z) - top) / (foot - top), 0, 1).toFixed(3)}" stop-color="${earthAt(c, it.p.color, z)}"/>`)
  raw(c, `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(top)}" x2="0" y2="${f(foot)}">${stops.join('')}</linearGradient>`)
  const earth = earthAt(c, it.p.color, 12)
  const lines: string[] = []
  // Its verges and tracks run on into the far part, each length as fine as its distance makes it.
  for (const course of way.ways) {
    const { a, b } = seenRoad(c, way, course)
    const even = seenRoad(c, way, course, false)
    for (const [i, j] of runs(course, (z) => z <= nearTo(forest) + 2))
      for (let k = i; k < j; k += 3) {
        const e = Math.min(j, k + 3)
        const z = course.pts[k][1]
        const part = (t: number, p = a, q = b): Pt[] => Array.from({ length: e - k + 1 }, (_, n) => between(p[k + n], q[k + n], t))
        for (const t of [0, 1]) raw(c, stroke(part(t), vergeInk(c, grass), { ...verge(z), sw: verge(z).sw * 1.8 }))
        for (const t of [0.3, 0.7]) lines.push(stroke(part(t, even.a, even.b), shade(earth, 0.78), rut(z)))
      }
  }
  for (const s of shapes) flat(c, s, `url(#${id})`)
  raw(c, lines.join(''))
  const near = way.ways.map(({ pts }) => pts.filter(([X, z]) => z > 2.4 && z < 26 && Math.abs(X) < z * 1.3))
  for (const [n, pts] of near.entries()) {
    if (!pts.length) continue
    for (let i = 0; i < (n ? 16 : 38); i++) {
      const [X, z] = pts[Math.floor(c.r() * pts.length)]
      const [gx, gy] = P(c, X + (c.r() - 0.5) * 2.6, 0, z)
      raw(c, `<ellipse cx="${f(gx)}" cy="${f(gy)}" rx="${f(0.09 * K(c, z))}" ry="${f(0.03 * K(c, z))}" fill="${shade(earth, c.r() < 0.5 ? 0.75 : 1.15)}" opacity="0.7"/>`)
    }
  }
  // Grass grows over its edges, but not where another road joins it.
  const free = (X: number, z: number, own: number): boolean => way.ways.every((q, n) => n === own || !q.pts.some(([x, zz]) => Math.hypot(x - X, zz - z) < q.half + 0.2))
  const tufts: { X: number; z: number }[] = []
  for (const [n, course] of way.ways.entries())
    for (const { at } of edgesOf(course, () => 1)) {
      const seen = at.filter(([X, z]) => z > 3.4 && z < 24 && Math.abs(X) < z * 1.25)
      for (let i = 0; i < Math.min(34, seen.length * 1.5); i++) {
        const [X, z] = seen[Math.floor(c.r() * seen.length)]
        if (free(X, z, n)) tufts.push({ X: X + (c.r() - 0.5) * 0.3, z })
      }
    }
  for (const { X, z } of tufts.sort((a, b) => b.z - a.z)) raw(c, blades(c, X, z, 0.1 + c.r() * 0.13, c.snow ? mix('#b8b090', c.haze, 0.3) : mix(c.r() < 0.55 ? shade(grass, 0.66) : mix(grass, '#e8e08a', 0.3), c.haze, clamp(z / 45, 0, 0.5))))
}

// ---------------------------------------------------------------- far off

/** Between which screen edges a far wood stays open, for the road that goes through it at this distance. */
export function openings(c: Ctx, way: Way, z: number): [number, number][] {
  const out: [number, number][] = []
  for (const { pts } of way.ways) {
    // Where it passes the trees, and all that is still to be seen of it behind them.
    const at = pts.filter(([X, zz]) => zz > z - 5 && Math.abs(X) < zz * 0.55 && zz < 400).map(([X, zz]) => P(c, X, 0, zz)[0])
    const by = pts.filter(([, zz]) => zz > z - 5 && zz < z + 8).map(([X, zz]) => P(c, X, 0, zz)[0])
    const all = [...at, ...by].filter((x) => x > -40 && x < CARD_W + 40)
    if (all.length) out.push([Math.min(...all) - 1.2 * K(c, z) - 14, Math.max(...all) + 1.2 * K(c, z) + 14])
  }
  return out
}

interface Bit {
  z: number
  run: () => void
}

/** The road's far lengths, each on the land where it lies, with its verges and tracks. */
function lengths(c: Ctx, it: Item, from: number, to: number, grass: string): Bit[] {
  const way = it.way!
  return way.ways.flatMap((course) => {
    const { a, b, over } = seenRoad(c, way, course)
    const even = seenRoad(c, way, course, false)
    return runs(course, (z) => z >= from && z <= to).flatMap(([i, j]) =>
      Array.from({ length: j - i }, (_, n): Bit => {
        const k = i + n
        const z = course.pts[k][1]
        const col = earthAt(c, it.p.color, z)
        return {
          z: Math.min(z, course.pts[k + 1][1]) - course.half * 0.9 - Math.max(over[k], over[k + 1]),
          run: () => {
            const on = [a[k], a[k + 1], b[k + 1], b[k]]
            if (on.every(([x]) => x < -20) || on.every(([x]) => x > CARD_W + 20)) return
            const ink = mix(vergeInk(c, grass), c.haze, clamp(z / 400, 0, 0.4))
            flat(c, on, col, ` stroke="${col}" stroke-width="0.7" stroke-linejoin="round"`)
            const lines = [0, 1].map((t) => stroke([between(a[k], b[k], t), between(a[k + 1], b[k + 1], t)], ink, verge(z)))
            if (rut(z).o > 0.02) lines.push(...[0.3, 0.7].map((t) => stroke([between(even.a[k], even.b[k], t), between(even.a[k + 1], even.b[k + 1], t)], shade(col, 0.78), rut(z))))
            raw(c, lines.join(''))
          }
        }
      })
    )
  })
}

/** The far road over flat land, between two distances. */
export function farRoad(c: Ctx, it: Item, from: number, to: number, grass: string): void {
  for (const b of lengths(c, it, from, to, grass).sort((p, q) => q.z - p.z)) b.run()
}

/** Hills behind the scene with the road over them, and woods on their slopes. */
export function farHills(c: Ctx, it: Item, grass: string, o: { seed: number; bare: boolean; pines: boolean; gaps: [number, number][] }): void {
  const { ways, swells } = it.way!
  const r = rng(o.seed)
  const high = (X: number, z: number): number => landHeight(swells, X, z)
  const land = (z: number): string => mix(grass, c.haze, clamp(0.12 + (z - 34) / 260, 0.12, 0.62))
  const bits: Bit[] = []
  const FAR = 235
  const zs: number[] = []
  for (let z = NEAR_TO; z < FAR; z *= 1.052) zs.push(z)
  const cols = Array.from({ length: 41 }, (_, i) => -20 + i * 26)
  const y = (x: number, z: number): number => P(c, 0, high(((x - CARD_W / 2) * z) / c.cam.F, z), z)[1]
  for (const z of zs) {
    const top = cols.map((x): Pt => [x, y(x, z)])
    const col = land(z)
    bits.push({ z, run: () => flat(c, [...top, [CARD_W + 20, CARD_H], [-20, CARD_H]], col) })
  }
  // The brow of each hill, where it hides what lies behind: a thin line of ink.
  const brows: { x: number; z: number; y: number }[][] = []
  for (const x of cols) {
    for (let i = 1; i + 1 < zs.length; i++) {
      const [a, b, d] = [y(x, zs[i - 1]), y(x, zs[i]), y(x, zs[i + 1])]
      if (!(b < a && b <= d) || high(((x - CARD_W / 2) * zs[i]) / c.cam.F, zs[i]) < 0.8) continue
      const on = brows.find((l) => l[l.length - 1].x === x - 26 && Math.abs(Math.log(l[l.length - 1].z / zs[i])) < 0.17)
      if (on) on.push({ x, z: zs[i], y: b })
      else brows.push([{ x, z: zs[i], y: b }])
    }
  }
  for (const l of brows) {
    if (l.length < 3) continue
    const z = Math.min(...l.map((p) => p.z))
    bits.push({ z: z - 0.01, run: () => line(c, l.map((p): Pt => [p.x, p.y]), z, { sw: clamp(80 / z, 0.6, 1.1), ink: mix(shade(land(z), 0.45), c.haze, clamp(z / 330, 0.15, 0.6)) }) })
  }
  bits.push(...lengths(c, it, NEAR_TO - 2, FAR, grass))
  // Tussocks and bushes give the slopes their shape.
  for (let i = 0; i < 90; i++) {
    const z = 36 + r() ** 1.3 * 150
    const X = (r() - 0.5) * 2.5 * z
    const w = 1 + r() * 2.6
    const lit = r() < 0.5
    if (high(X, z) < 0.5 || ways.some((q) => q.pts.some(([x, zz]) => Math.hypot(x - X, zz - z) < 4))) continue
    bits.push({
      z,
      run: () => {
        const [px, py] = P(c, X, high(X, z), z)
        raw(c, `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(w * K(c, z))}" ry="${f(Math.max(0.6, w * 0.2 * K(c, z)))}" fill="${lit ? mix(land(z), c.snow ? '#ffffff' : '#e0dc8a', 0.22) : shade(land(z), 0.86)}" opacity="0.55"/>`)
      }
    })
  }
  if (!o.bare) {
    // Trees in copses, none of them before the road.
    const seen = ways.flatMap(({ pts }) => pts.filter(([, z]) => z > 30).map(([X, z]) => ({ p: P(c, X, high(X, z), z), z })))
    const copse = [r() * 6, r() * 6]
    for (const [row, step] of [[50, 0.26], [66, 0.5], [92, 0.55], [128, 0.6], [168, 0.7]] as const) {
      for (let X = -1.25 * row; X < 1.25 * row; ) {
        const pine = o.pines || r() < 0.5
        const h = 7 + r() * 4
        const z = row * (0.96 + r() * 0.1)
        const [luck, tone] = [r(), r()]
        const here = X
        X += h * (step + r() * 0.3)
        const thick = 0.5 + 0.5 * Math.sin((here / row) * 5 + copse[0] + row) * Math.cos((here / row) * 2.3 + copse[1])
        const [x, yy] = P(c, here, high(here, z), z)
        const tall = h * K(c, z)
        // Along the foot of the hills they stand thick at the sides, and leave the middle open.
        const share = row === 50 ? clamp(Math.abs(x - CARD_W / 2) / 260 - 0.35, 0, 1) * 1.1 : thick > 0.62 ? 0.75 : 0.05
        if (luck > share || o.gaps.some(([a, b]) => x > a && x < b)) continue
        if (seen.some((q) => q.z > z - 4 && Math.abs(q.p[0] - x) < tall * 0.3 + 7 && q.p[1] > yy - tall - 3 && q.p[1] < yy + 5)) continue
        const green = pine ? '#3a5636' : '#56703a'
        const col = shade(mix(tint(c, c.snow ? mix(green, '#c8d2d8', 0.25) : green, 50), c.haze, clamp((z - 50) / 260, 0, 0.45)), 0.92 + tone * 0.16)
        bits.push({ z: z - 0.02, run: () => farTree(c, pine ? 'pine' : 'round', x, yy, tall, col, z, r) })
      }
    }
  }
  for (const b of bits.sort((p, q) => q.z - p.z)) b.run()
}

/** The far band of ground runs softly into the near one. */
export function softEdge(c: Ctx, grass: string, pale: number, from = NEAR_TO): void {
  const [y0, y1] = [P(c, 0, 0, from)[1], P(c, 0, 0, 15)[1]]
  raw(c, `<linearGradient id="meet${c.id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(y0)}" x2="0" y2="${f(y1)}"><stop offset="0" stop-color="${mix(grass, c.haze, pale)}"/><stop offset="1" stop-color="${grass}"/></linearGradient>`)
  flat(c, [[-10, y0], [CARD_W + 10, y0], [CARD_W + 10, y1], [-10, y1]], `url(#meet${c.id})`)
}
