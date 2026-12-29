import { P, K, clamp, f, groundShadow, inkC, inkW, mix, raw, shade, tint, type Ctx, type Pt } from './cardDraw'
import { bareTree } from './cardCommon'
import { kitAt, type Kit } from './cardKit'
import { blob, sunSide } from './cardRich'
import { planted, type Kind, type Season, type Species } from './cardTrees'
import type { CardPart } from './places'

/**
 * Planted trees (2026-12-25): fruit, nut and olive trees, and the cypresses, poplars, willows and palms of farming country,
 * in blossom, in fruit, in autumn colours or bare. An orchard has dozens, so a tree far off is made of far fewer strokes.
 */

type Limb = [number, number, number, number, number]
const dot = ([x, y]: Pt, r: number): string => `M${f(x - r)},${f(y)} a${f(r)},${f(r)} 0 1,0 ${f(2 * r)},0 a${f(r)},${f(r)} 0 1,0 ${f(-2 * r)},0`

export function plantedTree(c: Ctx, p: CardPart, X: number, z: number, scale: number, snow: boolean, frost: boolean): { height: number; kind: string; limbs: Limb[] } {
  const { kind, q, season: said } = planted(p)!
  const { r } = c
  const size = scale * (0.92 + r() * 0.16)
  const H = q.high * size
  const k = K(c, z)
  // In snow only what keeps its leaves has any.
  const season: Season = snow && q.autumn ? 'bare' : said
  groundShadow(c, X, z, q.reach * size * 1.7)
  if (!snow) litter(c, q, season, X, z, q.reach * size, H * k)
  if (season === 'bare') return { height: H, kind: 'bare', limbs: bareTree(c, X, z, H * 1.06, p.color2 ?? shade(q.bark, 0.86), snow ? 'snow' : frost ? 'frost' : undefined) }
  const leaf = p.color ?? (season === 'autumn' ? q.autumn![Math.floor(r() * q.autumn!.length)] : season === 'blossom' ? mix(q.blossom!, q.leaf, q.autumn ? 0.08 : 0.86) : q.leaf)
  const col = tint(c, frost ? mix(leaf, '#dce7ee', 0.5) : leaf, z)
  const bark = tint(c, p.color2 ?? q.bark, z)
  const o: Form = { c, q, kind, season, X, z, k, H, reach: q.reach * size, col, bark, snow, frost, soft: season === 'blossom' }
  if (q.habit === 'palm') palm(o)
  else if (q.habit === 'cane') canes(o)
  else if (q.habit === 'column') column(o)
  else crowned(o)
  return { height: H, kind: 'round', limbs: [] }
}

/** A tree as old as the world, `y` above the ground, on roots that grip it; `girdle` is drawn on its trunk. */
export function giantTree(c: Ctx, X: number, z: number, t: { y: number; high: number; reach: number; trunk: number; leaf: string; bark: string; blossom?: string }, girdle: (k: Kit) => void): void {
  const k = K(c, z)
  if (!t.y) groundShadow(c, X, z, t.reach * 1.6)
  const q: Species = { words: /^$/, habit: 'round', high: t.high, reach: t.reach, leaf: t.leaf, bark: t.bark, gnarled: true, apart: 9, ...(t.blossom ? { blossom: t.blossom } : {}) }
  const o: Form = { c, q, kind: 'walnut', season: t.blossom ? 'blossom' : 'green', X, z, k, H: t.high, reach: t.reach, col: tint(c, t.blossom ?? t.leaf, z), bark: tint(c, t.bark, z), snow: !!c.snow, frost: false, soft: !!t.blossom, Y: t.y }
  const [x, y] = P(c, X, t.y, z)
  const { high: H, trunk: T, reach: R } = t
  const at = (u: number, v: number): Pt => [x + u * k, y - v * k]
  // Every root and bough is one with the trunk: all their ink first, then all their bark.
  const limbs: [at: Pt[], w0: number, w1: number][] = [
    ...([[-0.36, -0.95, 0], [0.36, 1, 0.05], [-0.24, -0.62, -0.24], [0.26, 0.6, -0.28], [0, 0.12, -0.32]] as const).map(([u, end, v]): [Pt[], number, number] => [[[u * T * 0.7, 2.3], [u * T, 1.1], [end * T * 0.72, 0.28 + v * 0.5], [end * T, v]], T * 0.46, 0.14]),
    [[[0, -0.1], [-T * 0.04, H * 0.12], [T * 0.05, H * 0.26], [0, H * 0.4]], T, T * 0.74],
    ...([[-0.44, 0.62, 0.42], [0.42, 0.64, 0.4], [-0.16, 0.76, 0.36], [0.2, 0.75, 0.36]] as const).map(([u, v, w]): [Pt[], number, number] => [[[Math.sign(u) * T * 0.14, H * 0.3], [u * R * 0.28, H * 0.42], [u * R * 0.66, H * (0.42 + (v - 0.42) * 0.5)], [u * R, H * v]], T * w, 0.2])
  ]
  const bent = (pts: Pt[], w0: number, w1: number): string => {
    const N = 14
    const spot = (i: number): Pt => {
      const [p, f2] = [Math.min(pts.length - 2, Math.floor((i / N) * (pts.length - 1))), (i / N) * (pts.length - 1)]
      const u = f2 - p
      const g = [pts[Math.max(0, p - 1)], pts[p], pts[p + 1], pts[Math.min(pts.length - 1, p + 2)]]
      const one = (j: 0 | 1): number => 0.5 * (2 * g[1][j] + (g[2][j] - g[0][j]) * u + (2 * g[0][j] - 5 * g[1][j] + 4 * g[2][j] - g[3][j]) * u * u + (3 * g[1][j] - g[0][j] - 3 * g[2][j] + g[3][j]) * u ** 3)
      return [one(0), one(1)]
    }
    const [left, right]: Pt[][] = [[], []]
    for (let i = 0; i <= N; i++) {
      const [[xa, ya], [xm, ym], [xb, yb]] = [spot(Math.max(0, i - 1)), spot(i), spot(Math.min(N, i + 1))]
      const l = Math.hypot(xb - xa, yb - ya) || 1
      const w = (w0 + ((w1 - w0) * i) / N) / 2
      left.push(at(xm - ((yb - ya) / l) * w, ym + ((xb - xa) / l) * w))
      right.push(at(xm + ((yb - ya) / l) * w, ym - ((xb - xa) / l) * w))
    }
    return `M${[...left, ...right.reverse()].map(([a, b]) => `${f(a)},${f(b)}`).join(' L')} Z`
  }
  const stem = (): void => {
    const d = limbs.map(([pts, w0, w1]) => bent(pts, w0, w1))
    const { r } = c
    const s = sunSide(c)
    const ink = inkC(c, z)
    raw(c, `<path d="${d.join(' ')}" fill="${ink}" stroke="${ink}" stroke-width="${f(2 * inkW(c, z))}" stroke-linejoin="round"/>${d.map((q) => `<path d="${q}" fill="${o.bark}"/>`).join('')}`)
    raw(c, `<path d="${bent([[-s * T * 0.27, 0.2], [-s * T * 0.3, H * 0.13], [-s * T * 0.2, H * 0.26], [-s * T * 0.22, H * 0.4]], T * 0.4, T * 0.3)}" fill="#000" opacity="0.2"/>`)
    const grain = Array.from({ length: 26 }, () => {
      const [u, v, l] = [(r() - 0.5) * T * 0.8, 0.3 + r() * H * 0.34, 0.5 + r() * 1.2]
      const [a, b] = [at(u, v), at(u * 0.92 + (r() - 0.5) * 0.2, v + l)]
      return `M${f(a[0])},${f(a[1])} Q${f((a[0] + b[0]) / 2 + (r() - 0.5) * 0.4 * k)},${f((a[1] + b[1]) / 2)} ${f(b[0])},${f(b[1])}`
    })
    raw(c, `<path d="${grain.join(' ')}" fill="none" stroke="${shade(o.bark, 0.6)}" stroke-width="${f(Math.max(0.6, 0.06 * k))}" stroke-linecap="round" opacity="0.75"/>`)
    girdle(kitAt(c, z, k, (u, v) => [x + u * k, y - v * k]))
  }
  crowned({ ...o, stem })
}

interface Form {
  c: Ctx
  q: Species
  kind: Kind
  season: Season
  X: number
  z: number
  k: number
  H: number
  reach: number
  col: string
  bark: string
  snow: boolean
  frost: boolean
  /** How high its foot is. */
  Y?: number
  /** A trunk drawn in its own way. */
  stem?: () => void
  /** Blossom is pale: its shade is milder than that of leaves. */
  soft: boolean
}
const lightOf = (o: Form): string => (o.c.time === 'night' ? '#93a8dc' : o.frost || o.soft ? '#ffffff' : '#f0e27a')

/** Petals, leaves, windfalls or bare earth under it. */
function litter(c: Ctx, q: Species, season: Season, X: number, z: number, reach: number, h: number): void {
  if (h < 45) return
  const [[x, y], k, { r }] = [P(c, X, 0, z), K(c, z), c]
  const wide = reach * k * 1.15
  const deep = Math.min(wide * 0.3, ((reach * 1.7 * k) / z) * 0.95)
  if (q.dry) raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(wide * 0.95)}" ry="${f(deep)}" fill="${tint(c, '#8e6c44', z)}" opacity="0.32"/>`)
  const what = season === 'blossom' && q.blossom ? q.blossom : season === 'autumn' ? q.autumn?.[0] : season === 'fruit' && q.fruit && q.fruit[1] > 0.07 ? q.fruit[0] : undefined
  if (!what) return
  const n = season === 'fruit' ? 6 : h > 150 ? 46 : 20
  const s = (season === 'fruit' ? q.fruit![1] * 0.9 : 0.045) * k
  const spots = Array.from({ length: n }, (): Pt => {
    const [a, d] = [r() * 6.283, Math.sqrt(r())]
    return [x + Math.cos(a) * d * wide, y + Math.sin(a) * d * deep]
  })
  raw(c, `<path d="${spots.map((at) => dot(at, Math.max(0.6, s * (0.7 + r() * 0.5)))).join(' ')}" fill="${tint(c, what, z)}" opacity="0.85"/>`)
}

/** A branch or a stem: a line with ink round it, thinner toward its end. */
function branch(o: Form, pts: Pt[], w0: number, w1: number): void {
  const { c, z } = o
  const left: Pt[] = []
  const right: Pt[] = []
  for (const [i, [x, y]] of pts.entries()) {
    const [[xa, ya], [xb, yb]] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
    const l = Math.hypot(xb - xa, yb - ya) || 1
    const w = (w0 + ((w1 - w0) * i) / (pts.length - 1)) / 2
    left.push([x - ((yb - ya) / l) * w, y + ((xb - xa) / l) * w])
    right.push([x + ((yb - ya) / l) * w, y - ((xb - xa) / l) * w])
  }
  raw(c, `<path d="M${[...left, ...right.reverse()].map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z" fill="${o.bark}" stroke="${inkC(c, z)}" stroke-width="${f(Math.min(inkW(c, z), 0.03 * o.k + 0.4))}" stroke-linejoin="round"/>`)
}

/** A trunk that forks low, as pruned trees do, under a crown of many heads of leaves. */
function crowned(o: Form): void {
  const { c, q, X, z, k, H, reach, bark } = o
  const { r } = c
  const [x, y] = P(c, X, o.Y ?? 0, z)
  const h = H * k
  const s = sunSide(c)
  const fork = o.stem ? H * 0.42 : q.habit === 'round' && H < 7 ? 1.05 + r() * 0.25 : H * 0.26
  const foot = q.habit === 'upright' ? fork * 0.95 : fork * 1.25
  const [cv, rv] = [(H + foot) / 2, (H - foot) / 2]
  const thick = (0.09 + H * 0.022) * (q.gnarled ? 1.9 : 1)
  const at = (u: number, v: number): Pt => [x + u * k, y - v * k]
  const lean = (r() - 0.5) * (q.gnarled ? 0.5 : 0.2)
  // Trunk and limbs.
  if (o.stem) o.stem()
  else {
    if (q.gnarled) for (const e of [-1, 1]) branch(o, [at(e * thick * 0.7, 0), at(e * thick * 0.2 + lean * 0.4, fork * 0.5), at(-e * thick * 0.3 + lean, fork)], thick * k * 0.85, thick * k * 0.6)
    branch(o, [at(0, 0), at(lean * 0.2, fork * 0.12), at(lean * 0.7, fork * 0.6), at(lean, fork)], thick * k * 1.55, thick * k * 0.92)
    const ways: Pt[] = q.habit === 'upright' ? [[-0.35, 0.3], [0.38, 0.4], [0.02, 0.8]] : [[-0.68, 0], [0.66, 0.08], [-0.26, 0.5], [0.3, 0.45]]
    for (const [du, dv] of ways) branch(o, [at(lean, fork * 0.92), at(lean + du * reach * 0.36, fork + (cv - fork) * 0.42), at(du * reach, cv + dv * rv)], thick * k * 0.6, thick * k * 0.22)
    // A banyan lets down roots from its boughs, which become trunks of their own.
    if (o.kind === 'banyan') for (const [u, w] of [[-0.72, 0.5], [-0.5, 0.3], [-0.3, 0.55], [0.26, 0.35], [0.46, 0.6], [0.7, 0.34]] as const) branch(o, [at(u * reach, cv), at(u * reach * 1.03 + (r() - 0.5) * 0.2, fork * 0.6), at(u * reach * 0.98, 0)], thick * k * w * 0.7, thick * k * w)
    if (h > 70) {
      const lines = Array.from({ length: q.gnarled ? 9 : 5 }, () => {
        const [u, v] = [(r() - 0.5) * thick * 0.8, fork * (0.1 + r() * 0.65)]
        const [a, b] = [at(u + lean * 0.5 * (v / fork), v), at(u * 0.8 + lean * (v / fork), v + 0.16)]
        return `M${f(a[0])},${f(a[1])} Q${f(a[0] + (r() - 0.5) * 3)},${f((a[1] + b[1]) / 2)} ${f(b[0])},${f(b[1])}`
      })
      raw(c, `<path d="${lines.join(' ')}" fill="none" stroke="${shade(bark, 0.55)}" stroke-width="${f(Math.max(0.6, 0.02 * k))}" opacity="0.7"/>`)
    }
  }
  // The crown.
  const n = h > 170 ? 22 : h > 90 ? 15 : h > 50 ? 9 : 6
  const heads: { x: number; y: number; r: number; d: string }[] = []
  for (let i = 0; i < n; i++) {
    const a = (i * 2.4 + r() * 0.8) % 6.283
    const d = Math.sqrt((i + 0.5) / n) * 0.76
    const [bx, by] = at(Math.cos(a) * reach * d, cv + Math.sin(a) * rv * d * (Math.sin(a) < 0 ? 0.75 : 1))
    const br = Math.min(reach, rv * 1.15) * k * (n > 12 ? 0.27 + r() * 0.12 : 0.38 + r() * 0.12)
    heads.push({ x: bx, y: by, r: br, d: blob(c, bx, by, br, br * 0.8, n > 9 ? 9 : 7) })
  }
  const [mx, my] = at(0, cv)
  const [rx, ry] = [reach * k, rv * k]
  hang(o, mx, my, rx, ry, at, [[0.6, 0], [0.8, 1]])
  const sw = inkW(c, z)
  raw(c, `<path d="${heads.map((b) => b.d).join(' ')}" fill="${inkC(c, z)}" stroke="${inkC(c, z)}" stroke-width="${f(Math.min(sw * 2, h * 0.018 + 0.5))}" stroke-linejoin="round"/>`)
  heads.sort((a, b) => b.y - b.x * s * 0.4 - (a.y - a.x * s * 0.4))
  const hi = lightOf(o)
  const dark = o.soft ? mix(o.col, '#8a5a78', 0.42) : shade(o.col, 0.58)
  for (const b of heads) {
    const t = clamp(0.5 + (((b.x - mx) * s) / rx) * 0.35 - ((b.y - my) / ry) * 0.45, 0, 1)
    raw(c, `<path d="${b.d}" fill="${mix(dark, mix(o.col, hi, o.soft ? 0.5 : 0.24), t)}"/>`)
  }
  // Leaves (or petals) picked out, light on the sunny side of every head and dark on the other.
  const each = h > 170 ? 9 : h > 90 ? 6 : h > 50 ? 3 : 0
  const [bright, deep]: string[][] = [[], []]
  for (const b of heads)
    for (let i = 0; i < each; i++) {
      const [a, d] = [r() * 6.283, r() * 0.86]
      const [lx, ly] = [b.x + Math.cos(a) * b.r * d, b.y + Math.sin(a) * b.r * 0.75 * d]
      const l = b.r * 0.22
      const up = (lx - b.x) * s - (ly - b.y) > 0
      ;(up ? bright : deep).push(`M${f(lx - l)},${f(ly)} q${f(l * 0.6)},${f(-l * 0.9)} ${f(l * 1.6)},${f(-l * 0.1)}`)
    }
  const pen = f(Math.max(0.7, h * 0.0062))
  if (deep.length) raw(c, `<path d="${deep.join(' ')}" fill="none" stroke="${o.soft ? mix(o.col, '#a06080', 0.4) : shade(o.col, 0.52)}" stroke-width="${pen}" opacity="0.7" stroke-linecap="round"/>`)
  if (bright.length) raw(c, `<path d="${bright.join(' ')}" fill="none" stroke="${mix(o.col, hi, o.soft ? 0.8 : 0.42)}" stroke-width="${pen}" opacity="0.85" stroke-linecap="round"/>`)
  hang(o, mx, my + ry * 0.35, rx, ry, at, [[0.74, 1], [0.92, 1], [1.14, 2]])
  dots(o, heads)
  if (o.snow) raw(c, `<path d="${heads.filter((b) => b.y < my).map((b) => blob(c, b.x, b.y - b.r * 0.35, b.r * 0.8, b.r * 0.32, 7)).join(' ')}" fill="#f2f5fb" opacity="0.9"/>`)
}

/** Its fruit among the leaves, or its flowers and the first green. */
function dots(o: Form, heads: { x: number; y: number; r: number }[]): void {
  const { c, q, season, k, z, H } = o
  const h = H * k
  const { r } = c
  if (h < 34) return
  const spots = (n: number): Pt[] =>
    Array.from({ length: n }, (): Pt => {
      const b = heads[Math.floor(r() * heads.length)]
      const [a, d] = [r() * 6.283, Math.sqrt(r()) * 0.9]
      return [b.x + Math.cos(a) * b.r * d, b.y + Math.sin(a) * b.r * 0.78 * d]
    })
  if (season === 'blossom' && q.blossom) {
    const n = h > 150 ? 90 : h > 80 ? 46 : 20
    const s = Math.max(0.8, 0.05 * k)
    if (q.autumn) raw(c, `<path d="${spots(n / 4).map((at) => dot(at, s * 1.1)).join(' ')}" fill="${tint(c, q.leaf, z)}" opacity="0.7"/>`)
    raw(c, `<path d="${spots(n).map((at) => dot(at, s * (0.8 + r() * 0.6))).join(' ')}" fill="${mix(tint(c, q.blossom, z), '#ffffff', c.time === 'night' ? 0 : 0.45)}" opacity="0.9"/>`)
    return
  }
  if (season !== 'fruit' || !q.fruit) return
  const [col, size] = q.fruit
  const s = Math.max(0.9, size * k * 0.95)
  const at = spots(Math.round((h > 150 ? 34 : h > 80 ? 22 : 12) * (size < 0.07 ? 1.6 : 1)))
  const own = tint(c, col, z)
  raw(c, `<path d="${at.map((p) => dot(p, s)).join(' ')}" fill="${own}" stroke="${mix(own, inkC(c, z), 0.6)}" stroke-width="${f(Math.min(1, s * 0.28))}"/>`)
  if (s > 2.2) raw(c, `<path d="${at.map(([x, y]) => dot([x + sunSide(c) * s * 0.3, y - s * 0.35], s * 0.3)).join(' ')}" fill="#fff" opacity="0.5"/>`)
}

/** A willow's branches hang to the grass: those at the back of its crown, then, over it, those in front. */
function hang(o: Form, mx: number, my: number, rx: number, ry: number, at: (u: number, v: number) => Pt, layers: [tone: number, short: number][]): void {
  if (o.q.habit !== 'weeping') return
  const { c, k, H } = o
  const { r } = c
  const [, floor] = at(0, 0.5)
  const n = H * k > 120 ? 46 : 22
  for (const [tone, seed] of layers) {
    const d = Array.from({ length: n / 2 }, (_, i) => {
      const e = ((i + r()) / (n / 2)) * 2 - 1
      const [x0, y0] = [mx + e * rx * 0.92, my - Math.sqrt(1 - e * e * 0.9) * ry * 0.55]
      const [out, end] = [e * rx * (0.12 + r() * 0.1), floor - r() * H * k * 0.2 - (1 - Math.abs(e)) * (seed ? 0.16 : 0) * H * k]
      return `M${f(x0)},${f(y0)} C${f(x0 + out)},${f(y0 + ry * 0.2)} ${f(x0 + out)},${f((y0 + end) / 2)} ${f(x0 + out * 0.9)},${f(end)}`
    })
    raw(c, `<path d="${d.join(' ')}" fill="none" stroke="${tone > 1 ? mix(o.col, lightOf(o), 0.25) : shade(o.col, tone)}" stroke-width="${f(Math.max(0.8, 0.1 * k * (1.1 - seed * 0.2)))}" stroke-linecap="round" opacity="0.92"/>`)
  }
}

/** A cypress or a poplar: one tall flame of leaves. */
function column(o: Form): void {
  const { c, X, z, k, H, reach } = o
  const { r } = c
  const [x, y] = P(c, X, 0, z)
  const s = sunSide(c)
  const foot = H * (o.kind === 'cypress' ? 0.045 : 0.13)
  const wide = (t: number): number => reach * (o.kind === 'cypress' ? Math.min(1, t * 5 + 0.35) * Math.pow(1 - t, 0.62) * 1.12 : Math.pow(Math.sin(Math.min(1, t * 0.96 + 0.04) * Math.PI), 0.6))
  const at = (u: number, t: number): Pt => [x + u * k, y - (foot + t * (H - foot)) * k]
  branch(o, [[x, y], [x, y - foot * k * 1.6]], 0.34 * k, 0.24 * k)
  const n = H * k > 140 ? 17 : 10
  const side = (e: number): Pt[] => Array.from({ length: n + 1 }, (_, i) => at(e * wide(i / n) * (0.88 + (i % 2) * 0.12 + r() * 0.08), i / n))
  const [left, right] = [side(-1), side(1).reverse()]
  const d = `M${[...left, ...right].map(([a, b]) => `${f(a)},${f(b)}`).join(' L')} Z`
  raw(c, `<path d="${d}" fill="${o.col}" stroke="${inkC(c, z)}" stroke-width="${f(Math.min(inkW(c, z), 0.03 * k + 0.5))}" stroke-linejoin="round"/>`)
  // The side away from the sun, then upright brushes of leaves.
  const half = Array.from({ length: n + 1 }, (_, i) => at(-s * wide(i / n) * (0.05 + (i % 2) * 0.16), i / n))
  raw(c, `<path d="M${[...(s > 0 ? left : [...right].reverse()), ...half.reverse()].map(([a, b]) => `${f(a)},${f(b)}`).join(' L')} Z" fill="#000" opacity="0.24"/>`)
  const m = H * k > 140 ? 44 : 20
  for (const [tone, sun] of [[shade(o.col, 0.56), -1], [mix(o.col, lightOf(o), 0.32), 1]] as const) {
    const lines = Array.from({ length: m }, () => {
      const t = r() * 0.9
      const u = sun * s * wide(t) * (r() * 0.95 - (sun > 0 ? 0.1 : 0.3))
      const [a, b] = [at(u, t), at(u * 0.8, Math.min(1, t + 0.05 + r() * 0.03))]
      return `M${f(a[0])},${f(a[1])} Q${f(a[0] + s * 1.5)},${f((a[1] + b[1]) / 2)} ${f(b[0])},${f(b[1])}`
    })
    raw(c, `<path d="${lines.join(' ')}" fill="none" stroke="${tone}" stroke-width="${f(Math.max(0.8, 0.05 * k))}" stroke-linecap="round" opacity="0.8"/>`)
  }
  if (o.snow) raw(c, `<path d="${Array.from({ length: 9 }, (_, i) => blob(c, ...at(s * wide(i / 9) * (r() - 0.4) * 0.7, i / 9 + 0.05), reach * k * 0.34, reach * k * 0.2, 7)).join(' ')}" fill="#f2f5fb" opacity="0.9"/>`)
}

/** A clump of bamboo: jointed canes that lean out at their tops, with sprays of narrow leaves. */
function canes(o: Form): void {
  const { c, X, z, k, H, reach } = o
  const { r } = c
  const [x, y] = P(c, X, 0, z)
  const h = H * k
  const n = h > 90 ? 15 : 8
  const list = Array.from({ length: n }, (_, i) => {
    const u = ((i + 0.5) / n) * 2 - 1
    return { u: u * reach * 0.42 + (r() - 0.5) * 0.2, lean: u * reach * 0.75 + (r() - 0.5) * 0.6, high: H * (0.74 + r() * 0.26), near: r() }
  }).sort((a, b) => a.near - b.near)
  const leaf = (x0: number, y0: number, a: number, l: number): string => {
    const [dx, dy] = [Math.cos(a) * l, Math.sin(a) * l]
    return `M${f(x0)},${f(y0)} Q${f(x0 + dx * 0.5 - dy * 0.16)},${f(y0 + dy * 0.5 + dx * 0.16)} ${f(x0 + dx)},${f(y0 + dy)} Q${f(x0 + dx * 0.5 + dy * 0.16)},${f(y0 + dy * 0.5 - dx * 0.16)} ${f(x0)},${f(y0)} Z`
  }
  for (const q of list) {
    const at = (t: number): Pt => [x + (q.u + q.lean * t ** 2.4) * k, y + q.near * 0.12 * k - t * q.high * k * (1 - 0.06 * t ** 6)]
    const tone = 0.66 + q.near * 0.5
    const cane = shade(o.bark, tone)
    const w = 0.15 * k
    const joints = Array.from({ length: 10 }, (_, i) => at(i / 9))
    branch({ ...o, bark: cane }, joints, w, w * 0.35)
    raw(c, `<path d="${joints.slice(1, 8).map(([a, b], i) => `M${f(a - w * (0.62 - i * 0.05))},${f(b)} h${f(w * (1.24 - i * 0.1))}`).join(' ')}" stroke="${shade(cane, 0.6)}" stroke-width="${f(Math.max(0.5, 0.035 * k))}"/>`)
    const m = h > 90 ? 34 : 14
    const [dark, light2]: string[][] = [[], []]
    for (let i = 0; i < m; i++) {
      const t = 0.36 + 0.64 * Math.sqrt(r())
      const [a, b] = at(t)
      const e = r() < 0.5 ? -1 : 1
      const off = r() * 0.55 * k
      const l = (0.42 + r() * 0.3) * k
      ;(i % 2 ? light2 : dark).push(leaf(a + e * off, b + off * 0.35, e > 0 ? 0.35 + r() * 0.7 : Math.PI - 0.35 - r() * 0.7, l))
    }
    raw(c, `<path d="${dark.join(' ')}" fill="${shade(o.col, 0.6 + q.near * 0.25)}"/><path d="${light2.join(' ')}" fill="${mix(shade(o.col, tone), lightOf(o), 0.16)}"/>`)
    if (o.snow) raw(c, `<path d="${blob(c, ...at(0.95), 0.5 * k, 0.16 * k, 7)}" fill="#f2f5fb" opacity="0.9"/>`)
  }
}

/** A palm: a ringed stem that leans, fronds that arch over, and dates under them. */
function palm(o: Form): void {
  const { c, q, X, z, k, H, reach } = o
  const { r } = c
  const [x, y] = P(c, X, 0, z)
  const lean = (r() - 0.5) * 1.5
  const top = H - 1.5
  const at = (u: number, v: number): Pt => [x + u * k, y - v * k]
  const stem = Array.from({ length: 9 }, (_, i): Pt => at(lean * (i / 8) ** 2, (i / 8) * top))
  branch(o, stem, 0.46 * k, 0.3 * k)
  const rings = Array.from({ length: H * k > 90 ? 18 : 8 }, (_, i) => {
    const t = (i + 0.7) / ((H * k > 90 ? 18 : 8) + 0.7)
    const [a, b] = at(lean * t * t, t * top)
    const w = (0.2 - t * 0.06) * k
    return `M${f(a - w)},${f(b)} Q${f(a)},${f(b + w * 0.6)} ${f(a + w)},${f(b)}`
  })
  raw(c, `<path d="${rings.join(' ')}" fill="none" stroke="${shade(o.bark, 0.6)}" stroke-width="${f(Math.max(0.6, 0.035 * k))}"/>`)
  const [cx, cy] = at(lean, top)
  const front = (e: number, up: number, tone: number): void => {
    // Its rib arches out and droops; the leaflets hang from it on both sides.
    const [rx, ry] = [e * reach * k, up * reach * k]
    const rib = (t: number): Pt => [cx + rx * t, cy - ry * t * 1.7 + (0.55 + Math.max(0, ry / (reach * k)) * 0.85) * reach * k * t * t]
    const [under, over]: Pt[][] = [[], []]
    const n = 9
    for (let i = 0; i <= n; i++) {
      const [px, py] = rib(i / n)
      const w = Math.sin(Math.min(1, i / n + 0.12) * Math.PI * 0.9) * 0.36 * k
      over.push([px, py - w * 0.42])
      under.push([px - Math.sign(e || 1) * (i % 2) * w * 0.2, py + w * (0.66 + (i % 2) * 0.55)])
    }
    const col = tone > 1 ? mix(o.col, lightOf(o), tone - 1) : shade(o.col, tone)
    raw(c, `<path d="M${[...over, ...under.reverse()].map(([a, b]) => `${f(a)},${f(b)}`).join(' L')} Z" fill="${col}" stroke="${inkC(c, z)}" stroke-width="${f(Math.min(1.4, 0.02 * k + 0.3))}" stroke-linejoin="round"/>`)
    raw(c, `<path d="M${Array.from({ length: 7 }, (_, i) => rib(i / 6).map(f).join(',')).join(' L')}" fill="none" stroke="${shade(o.col, 1.3)}" stroke-width="${f(Math.max(0.6, 0.03 * k))}"/>`)
  }
  for (const [e, up] of [[-0.75, 0.55], [0.72, 0.6], [-0.3, 0.85], [0.35, 0.82]] as const) front(e + (r() - 0.5) * 0.12, up, 0.66)
  for (const e of [-1, 1]) front(e * (0.95 + r() * 0.1), 0.18, 0.86)
  if (o.season === 'fruit') for (const e of [-1, 1, 0.1]) raw(c, `<path d="${Array.from({ length: 14 }, () => dot([cx + e * 0.34 * k + (r() - 0.5) * 0.3 * k, cy + (0.2 + r() * 0.6) * k], Math.max(0.8, 0.06 * k))).join(' ')}" fill="${tint(c, q.fruit![0], z)}"/>`)
  for (const [e, up, t] of [[-0.82, 0.3, 0.96], [0.86, 0.32, 1.12], [-0.5, 0.62, 1.05], [0.52, 0.6, 1.2], [0.06, 0.5, 1.12]] as const) front(e + (r() - 0.5) * 0.1, up, t)
}
