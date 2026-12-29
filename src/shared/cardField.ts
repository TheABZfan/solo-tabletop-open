import { K, P, flat, line, mix, shade, tint, type Ctx, type Pt } from './cardDraw'
import { kit, type Kit } from './cardKit'
import { turnOf } from './cardTurn'
import type { Item, Setting } from './cardTypes'
import type { Damage } from './places'

/**
 * Fields in rows (2026-12-25, out of cardCommon.ts). The earth lies flat under everything, but what grows on it stands up:
 * every row comes with its own distance, so a wall behind the vines is behind them. Vines can be bare, all but one row.
 */

export type Crop = 'wheat' | 'barley' | 'flax' | 'poppies' | 'green' | 'cabbage' | 'vines' | 'pergola' | 'bush vines' | 'hops' | 'lavender' | 'sunflowers' | 'pumpkins' | 'fallow'
const GROWN: [Crop, RegExp][] = [
  ['pergola', /pergola|trellis|arbou?r|overhead/i],
  ['bush vines', /bush vine|low vine|goblet|stak/i],
  ['vines', /vine|grape/i],
  ['hops', /\bhops?\b|\bbeans?\b/i],
  ['lavender', /lavender|heather|saffron/i],
  ['sunflowers', /sunflower/i],
  ['pumpkins', /pumpkin|gourd|melon|squash|marrow/i],
  ['flax', /flax|linen/i],
  ['poppies', /popp(?:y|ies)/i],
  ['barley', /barley|rye|\boats?\b/i],
  ['cabbage', /cabbage|lettuce/i],
  ['green', /green|turnip|leek|vegetable|potato|beet/i],
  ['fallow', /fallow|bare|plough|plow|empty|stubble/i]
]
const VINES = new Set<Crop>(['vines', 'pergola', 'bush vines', 'hops'])
const EARS = new Set<Crop>(['wheat', 'barley', 'flax', 'poppies'])

/** What is grown, from the GM's words, and whether its leaves are off or have turned. */
export function cropOf(style = 'wheat'): { kind: Crop; bare: boolean; one: boolean; autumn: boolean } {
  const kind = GROWN.find(([, re]) => re.test(style))?.[0] ?? 'wheat'
  const one = VINES.has(kind) && /\bone\b|single|except|but/i.test(style)
  return { kind, one, bare: VINES.has(kind) && (one || /\bbare|brown|dead|winter|dormant|leafless|wither/i.test(style)), autumn: VINES.has(kind) && /autumn|\bfall\b|russet|golden|turning/i.test(style) }
}
const COLOR: Record<Crop, string> = { wheat: '#c8a84a', barley: '#d2b860', flax: '#7a94b0', poppies: '#8a9a4a', green: '#6e8a3a', cabbage: '#7a9a4a', vines: '#5a7a32', pergola: '#5a7a32', 'bush vines': '#64823a', hops: '#5e8a36', lavender: '#8a72b8', sunflowers: '#5e7e34', pumpkins: '#557a34', fallow: '#7a5a3a' }
const TURNED = ['#c8862e', '#a8482c', '#d0a53a', '#b8662c']
/** Metres between rows, and from plant to plant along one. */
const GAPS: Partial<Record<Crop, [row: number, plant: number]>> = { vines: [1.45, 0.62], pergola: [2.7, 1.05], 'bush vines': [1.5, 1.1], hops: [2.3, 1.3], lavender: [1, 0.5], sunflowers: [0.95, 0.62], pumpkins: [1.5, 0.95] }

/** One vine on its post: in leaf with grapes, or a gnarled stem and a few canes along the wire. */
function vine(c: Ctx, k: Kit, col: string, bare: boolean, post: boolean, char = false): void {
  if (post) k.rect(-0.04, 0.04, 0, 1.2, char ? '#3a2e26' : '#7a5632', 0.6)
  if (bare) {
    const bark = shade(char ? '#2e2520' : '#5e4634', 0.85 + c.r() * 0.3)
    const lean = (c.r() - 0.5) * 0.14
    k.ln([[-0.34, 0.84], [0.34, 0.84]], '#8a8078', 0.016)
    k.ln([[lean * -0.4, 0], [lean, 0.28], [lean * 0.3, 0.52], [lean * 0.6, 0.76]], bark, 0.085)
    for (const s of [-1, 1]) {
      const [u, v] = [s * (0.2 + c.r() * 0.12), 0.82 + c.r() * 0.08]
      k.ln([[lean * 0.6, 0.74], [u * 0.55, 0.83], [u, v]], bark, 0.045)
      k.ln([[u * 0.6, 0.83], [u * 0.6 + s * 0.05, 1.02 + c.r() * 0.16]], bark, 0.024)
      if (c.r() < 0.6) k.ln([[u, v], [u + s * 0.09, v + 0.14 + c.r() * 0.1]], bark, 0.02)
    }
  } else {
    for (const [u, v] of [[-0.18, 0.62], [0.16, 0.78], [0, 1.02]] as const) leaves(c, k, u + (c.r() - 0.5) * 0.16, v + (c.r() - 0.5) * 0.16, 0.27, 0.22, shade(col, 0.82 + c.r() * 0.34))
    if (c.r() < 0.6 && !char) grapes(k, (c.r() - 0.5) * 0.4, 0.6 + c.r() * 0.2)
  }
  if (c.snow) k.snow(-0.22, 0.22, bare ? 0.9 : 1.18, bare ? 0.03 : 0.06)
}

/** A head of leaves; near enough to tell, its edge is ragged and single leaves show on it. */
function leaves(c: Ctx, k: Kit, u: number, v: number, ru: number, rv: number, col: string): void {
  const { r } = c
  if (k.k < 34) return k.oval(u, v, ru, rv, col, 0.35)
  const n = 8
  const from = r() * 6
  k.shape(Array.from({ length: n * 2 }, (_, i): Pt => {
    const [a, q] = [from + ((i + r() * 0.7) / (n * 2)) * 6.283, i % 2 ? 0.8 + r() * 0.12 : 0.98 + r() * 0.24]
    return [u + Math.cos(a) * ru * q, v + Math.sin(a) * rv * q]
  }), col, 0.4)
  for (let i = 0; i < 9; i++) {
    const [a, d] = [r() * 6.283, 0.2 + r() * 0.66]
    const [x, y, s] = [u + Math.cos(a) * ru * d, v + Math.sin(a) * rv * d, 0.05 + r() * 0.025]
    k.shape([[x - s, y + s * 0.3], [x - s * 0.4, y + s * 0.9], [x + s * 0.5, y + s * 0.8], [x + s, y], [x + s * 0.3, y - s], [x - s * 0.5, y - s * 0.7]], shade(col, i % 2 ? 1.2 : 0.8), 0)
  }
}
/** A bunch of grapes, its top at (u, v). */
function grapes(k: Kit, u: number, v: number, s = 1): void {
  if (k.k < 34) return k.oval(u, v - 0.08 * s, 0.06 * s, 0.09 * s, '#5a2a58', 0.2)
  for (const [a, b, dark] of [[-0.045, 0, 0], [0.045, 0, 1], [0, 0.012, 0], [-0.028, -0.05, 1], [0.03, -0.052, 0], [0, -0.1, 1], [0.002, -0.145, 0]]) k.oval(u + a * s, v + b * s, 0.033 * s, 0.033 * s, dark ? '#54244f' : '#6e3868', 0.3)
}

/** A vine far off on a hillside: a few strokes are enough. */
export function farVine(c: Ctx, k: Kit, bare: boolean, col?: string, char = false): void {
  if (bare) {
    k.ln([[0, 0], [0.05, 0.8]], char ? '#2e2520' : '#5e4634', 0.12)
    k.ln([[-0.5, 0.95 + c.r() * 0.2], [0, 0.72], [0.5, 1 + c.r() * 0.2]], char ? '#3a2e26' : '#6a5040', 0.07)
    return
  }
  k.ln([[0, 0], [0, 0.6]], '#6a5040', 0.1)
  k.oval(0, 0.85, 0.5, 0.36, shade(col ?? '#5a7a32', 0.75 + c.r() * 0.2), 0)
  k.oval(-0.05 + c.r() * 0.1, 1, 0.36, 0.24, shade(col ?? '#6e8e3e', 0.9 + c.r() * 0.25), 0)
}

/**
 * What grows there and what became of it. Fire takes the leaves off vines and turns all the rest brown or black, and what is
 * left stands thinner: in the colours themselves, for a filter on every plant would make a slow picture.
 */
function grownOn(it: Item): { style: Crop; one: boolean; autumn: boolean; bare: boolean; crop: string; gone: number; char: boolean } {
  const { kind: style, bare, one, autumn } = cropOf(it.p.style)
  const own = it.p.color ?? COLOR[style]
  const [to, much, gone, stripped] = it.harm ? SPOILT[it.harm] : ['', 0, 0, false]
  return { style, one, autumn: autumn && !stripped, bare: bare || (VINES.has(style) && stripped), crop: much ? mix(own, to, much) : own, gone, char: it.harm === 'burnt' || it.harm === 'burnt-long-ago' }
}
const SPOILT: Record<Damage, [to: string, much: number, gone: number, stripped: boolean]> = {
  burning: ['#4a2f1a', 0.42, 0.2, false],
  burnt: ['#1e1916', 0.8, 0.4, true],
  'burnt-long-ago': ['#6a5a40', 0.55, 0.42, true],
  damaged: ['#8a7a4a', 0.28, 0.35, false],
  destroyed: ['#6a5a40', 0.5, 0.6, true],
  ruined: ['#7a7a4a', 0.35, 0.3, false]
}
/** The ground under a field that burnt. */
const underFire = (it: Item, earth: string): string => (it.harm === 'burnt' ? mix(earth, '#2a2420', 0.6) : it.harm === 'burning' ? mix(earth, '#2a2420', 0.3) : earth)

/** A field, as pieces that sort in with everything else: the earth first, then row after row, each as far off as it is. */
export function fieldDraws(c: Ctx, it: Item, s: Setting, land?: string): { key: number; run: () => void }[] {
  const { p, X, z } = it
  const { style, one, autumn, bare, crop, gone, char } = grownOn(it)
  const earth = c.snow ? '#dfe3ea' : style === 'fallow' ? (land && !p.color ? shade(land, 0.86) : crop) : mix(land ? shade(land, 0.74) : '#6e5636', bare && p.color ? COLOR.vines : crop, 0.18)
  const hw = Math.min(9, (500 / s.cam.F) * z * 0.4)
  const [za, zb] = [z - 3, z + 4]
  const wide = (zz: number): number => hw * (1 + ((zz - za) / 7) * 0.1)
  const out: { key: number; run: () => void }[] = []
  // Rows that run their own way over it: [from, to] of each, further ones first.
  const turn = turnOf(s, it)
  const lines = (gap: number): [Pt, Pt][] => {
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
    const mid = z + 0.4
    const rows: [Pt, Pt][] = []
    for (let d = -14; d <= 14; d += gap) {
      // Where this row meets the edges of the field.
      let [t0, t1] = [-30, 30]
      for (const [q, v, lo, hi] of [[X - d * sn, cs, X - hw, X + hw], [mid + d * cs, sn, za, zb - 0.2]] as const) {
        if (Math.abs(v) < 1e-4) {
          if (q < lo || q > hi) t1 = -99
          continue
        }
        const [a, b] = [(lo - q) / v, (hi - q) / v]
        ;[t0, t1] = [Math.max(t0, Math.min(a, b)), Math.min(t1, Math.max(a, b))]
      }
      if (t1 - t0 > 0.6) rows.push([[X - d * sn + t0 * cs, mid + d * cs + t0 * sn], [X - d * sn + t1 * cs, mid + d * cs + t1 * sn]])
    }
    return rows
  }
  out.push({ key: 800 + z, run: () => {
    ground(c, X, hw, za, zb, tint(c, underFire(it, earth), z))
    if (style !== 'fallow') {
      // Turned earth between the rows.
      for (const [q, w] of lines(GAPS[style]?.[0] ?? 0.82)) line(c, [P(c, q[0], 0, q[1]), P(c, w[0], 0, w[1])], z, { sw: 0.22 * K(c, (q[1] + w[1]) / 2), ink: tint(c, shade(earth, 0.86), z), extra: ' opacity="0.55"' })
      return
    }
    for (const [i, [a0, b0]] of lines(0.42).entries()) {
      const n = Math.max(2, Math.round(Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) / 1.4))
      for (let j = 0; j < n; j++) {
        const at = (t: number): Pt => [a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t]
        const [[xa, a], [xb, b]] = [at(j / n), at((j + 1) / n)]
        const zz = (a + b) / 2
        line(c, [P(c, xa, 0.02 + c.r() * 0.04, a), P(c, xb, 0.02 + c.r() * 0.04, b)], zz, { sw: 0.05 * K(c, zz) * 1.2, ink: tint(c, shade(earth, i % 2 ? 0.7 : 1.16), zz) })
      }
    }
  } })
  if (style === 'fallow') return out
  if (!EARS.has(style)) {
    // Plant by plant along the rows, far to near.
    const [gap, each] = GAPS[style] ?? [0.82, 0.74]
    const rows = lines(gap)
    // The row in leaf is the one that shows best: whole, and not at the very front.
    const alive = one ? rows.indexOf([...rows].sort((a, b) => worth(b) - worth(a))[0]) : -1
    for (const [i, [a, b]] of rows.entries()) {
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / each))
      for (let j = 0; j <= n; j++) {
        if (gone && c.r() < gone) continue
        const [x, zz] = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]
        const to: Pt = [((b[0] - a[0]) * each) / Math.hypot(b[0] - a[0], b[1] - a[1]), ((b[1] - a[1]) * each) / Math.hypot(b[0] - a[0], b[1] - a[1])]
        out.push({ key: zz, run: () => plant(c, x, zz, { style, char, col: shade(i === alive && !p.color ? COLOR.vines : crop, 0.84 + ((zb - zz) / 7) * 0.2), bare: bare && i !== alive, autumn: autumn && !p.color, post: j % 2 === 0, to: j < n ? to : null }) })
      }
    }
    return out
  }
  const rows = 13
  for (let i = 0; i < rows; i++) {
    const zz = zb - (i / (rows - 1)) * 6.8
    out.push({ key: zz, run: () => ears(c, style, X - wide(zz), X + wide(zz), zz, i, shade(crop, 0.82 + (i / rows) * 0.2 + (i % 2) * 0.05), i > rows - 4) })
  }
  return out
}

/** A swaying band of ears across the field, with the stalks showing under it. */
function ears(c: Ctx, style: Crop, x0: number, x1: number, zz: number, i: number, col: string, near: boolean): void {
  const tall = style === 'flax' || style === 'poppies' ? 0.62 : 0.85
  const k = kit(c, (x0 + x1) / 2, 0, zz)
  const w = (x1 - x0) / 2
  const n = Math.max(4, Math.min(90, Math.round(w * 5)))
  const top: Pt[] = Array.from({ length: n + 1 }, (_, j): Pt => [-w + (j / n) * 2 * w, tall * (0.9 + (j % 2) * 0.13 + c.r() * 0.08) + Math.sin(j * 0.23 + i) * 0.04])
  k.shape([[-w, 0], [w, 0], ...top.reverse()], shade(col, 0.74), 0.35)
  // Stalks in shade below, the ripe ears above.
  if (near)
    for (let j = 0; j < n * 3; j++) {
      const u = -w + ((j + c.r()) / (n * 3)) * 2 * w
      k.ln([[u, 0], [u + (c.r() - 0.5) * 0.06, tall * (0.55 + c.r() * 0.25)]], shade(col, [0.56, 0.92, 0.68, 1.06][j % 4]), 0.022)
    }
  k.shape([...Array.from({ length: n + 1 }, (_, j): Pt => [w - (j / n) * 2 * w, tall * (0.52 + (j % 2) * 0.12 + c.r() * 0.1)]), ...[...top].reverse()], col, 0)
  const blooms = style === 'flax' ? ['#6a8ad8', '#8aa8e8'] : style === 'poppies' ? ['#d03a2a', '#e05a3a'] : null
  for (let j = 0; j < (near ? n * 2.4 : n * (blooms ? 1.1 : 0.5)); j++) {
    const u = -w + c.r() * 2 * w
    const v = tall * (0.75 + c.r() * 0.3)
    if (blooms) {
      k.oval(u, v + 0.04, 0.055, 0.045, blooms[j % 2], 0.2)
      continue
    }
    k.ln([[u, v * 0.5], [u + 0.02, v]], shade(col, 0.74), 0.02)
    k.ln([[u + 0.02, v], [u + 0.05 + c.r() * 0.04, v + 0.15]], shade(col, 1.35), 0.045)
  }
  if (c.snow) k.snow(-w * 0.9, w * 0.9, tall * 0.92, 0.08)
}

/** Rows that run away from us, from our feet to the woods, down one side of the picture or both. */
export function longRows(c: Ctx, it: Item, s: Setting, free: (X: number, z: number) => boolean, land?: string): { key: number; run: () => void }[] {
  const { p } = it
  const { style, one, autumn, bare, crop, gone, char } = grownOn(it)
  const [gap, each] = GAPS[style] ?? [0.95, 0.7]
  const [za, zb] = p.depth ? { front: [4, 12], middle: [11, 20], back: [19, 31] }[p.depth] : [3.6, 31]
  const sides = it.side === 'centre' ? [-1, 1] : [it.side === 'left' ? -1 : 1]
  const inner = 2.1
  const half = (z: number): number => (500 / s.cam.F) * z * 1.08 + 0.4
  const reach = 19
  const out: { key: number; run: () => void }[] = []
  const earth = c.snow ? '#dfe3ea' : style === 'fallow' ? shade(land ?? '#7a5a3a', 0.86) : mix(land ? shade(land, 0.74) : '#7a6040', style === 'lavender' || style === 'poppies' || style === 'flax' ? '#8a7a4a' : crop, 0.2)
  for (const e of sides) {
    out.push({ key: 800 + zb, run: () => {
      const jag = (v: number, much = 0.3): number => v + (c.r() - 0.5) * much
      const step = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => za + ((zb - za) * i) / n)
      const pts = [...step(14).map((z): Pt => P(c, e * jag(inner - 0.6), 0, jag(z, 0.2))), ...step(6).reverse().map((z): Pt => P(c, e * Math.min(reach + 0.8, half(z) + 2), 0, z))]
      flat(c, pts, tint(c, underFire(it, earth), 12))
    } })
    if (EARS.has(style) || style === 'fallow') {
      for (let z = zb - 0.4, i = 0; z > za; z -= Math.max(0.5, z * 0.055), i++) {
        const zz = z
        const x = Math.min(reach, half(zz))
        // In stretches, so that what stands in the field has room.
        for (let a = inner; a < x; a += 2) {
          const b = Math.min(x, a + 2)
          if (!free((e * (a + b)) / 2, zz)) continue
          if (style === 'fallow') out.push({ key: 790 + zz, run: () => line(c, [P(c, e * a, 0.03, zz), P(c, e * b, 0.03, zz)], zz, { sw: 0.12 * K(c, zz), ink: tint(c, shade(earth, i % 2 ? 0.74 : 1.12), zz) }) })
          else out.push({ key: zz, run: () => ears(c, style, Math.min(e * a, e * b), Math.max(e * a, e * b), zz, i, shade(crop, 0.86 + (i % 2) * 0.06), zz < 8) })
        }
      }
      continue
    }
    const count = Math.floor((reach - inner) / gap)
    for (let i = 0; i <= count; i++) {
      const x = e * (inner + i * gap)
      const alive = one && i === 1 && e === sides[0]
      let from = za
      while (Math.abs(x) > half(from) && from < zb) from += 0.3
      for (let z = from + 0.15, j = 0; z < zb; j++) {
        const wide = each * (z < 9 ? 1 : z < 15 ? 1.35 : 2)
        const zz = z
        z += wide
        if (!free(x, zz) || (gone && c.r() < gone)) continue
        out.push({ key: zz, run: () => plant(c, x, zz, { style, char, col: shade(alive && !p.color ? COLOR.vines : crop, 0.86 + c.r() * 0.18), bare: bare && !alive, autumn: autumn && !p.color, post: j % 2 === 0, to: z < zb && free(x, z) ? [0, wide] : null, far: zz > 15 }) })
      }
    }
  }
  return out
}

const worth = ([a, b]: [Pt, Pt]): number => Math.hypot(b[0] - a[0], b[1] - a[1]) - Math.abs((a[1] + b[1]) / 2 - 8) * 0.4

const CHARRED = ['#4a3626', '#3a2c22', '#5a4028']
interface Grown {
  style: Crop
  /** burnt or withered */
  char?: boolean
  col: string
  bare: boolean
  autumn: boolean
  post: boolean
  /** From here to the next one of its row, metres. */
  to: Pt | null
  far?: boolean
}
/** Wire, string or a beam from one plant to the next, so high up. */
function along(c: Ctx, X: number, z: number, to: Pt | null, v: number, col: string, thick: number): void {
  if (to) line(c, [P(c, X, v, z), P(c, X + to[0], v, Math.max(1, z + to[1]))], z, { sw: Math.max(0.6, thick * K(c, z)), ink: tint(c, col, z) })
}

function plant(c: Ctx, X: number, z: number, o: Grown): void {
  const k = kit(c, X, 0, z)
  const { style, bare, far } = o
  const { r } = c
  const col = o.autumn ? shade(TURNED[Math.floor(r() * TURNED.length)], 0.85 + r() * 0.25) : o.col
  // Under snow a vine has no leaves.
  const off = bare || (!!c.snow && VINES.has(style))
  if (style === 'vines') return far ? farVine(c, k, off, o.autumn ? col : undefined, o.char) : vine(c, k, col, off, o.post, o.char)
  if (style === 'pergola') return overhead(c, k, X, z, o, col, off)
  if (style === 'hops') return hop(c, k, X, z, o, col, off)
  if (style === 'bush vines') {
    k.ln([[0, 0], [0.03, 0.2], [-0.02, 0.36]], '#5e4634', 0.11)
    if (off) for (const s of [-1, -0.4, 0.5, 1]) k.ln([[0, 0.32], [s * 0.16, 0.44], [s * 0.2, 0.62 + r() * 0.12]], '#5e4634', 0.045)
    else {
      for (const [u, v] of [[-0.24, 0.4], [0.24, 0.42], [0, 0.58]] as const) k.oval(u + (r() - 0.5) * 0.1, v, 0.27, 0.2, shade(col, 0.82 + r() * 0.36), 0.35)
      if (!far) for (const u of [-0.16, 0.2]) k.oval(u, 0.3, 0.06, 0.08, '#5a2a58', 0.2)
    }
    if (c.snow) k.snow(-0.18, 0.18, 0.4, 0.05)
    return
  }
  if (style === 'lavender') {
    k.oval(0, 0.17, 0.32, 0.19, c.snow ? '#a8aca0' : o.char ? shade(col, 0.7) : '#7a8a64', 0.35)
    if (c.snow) return k.snow(-0.24, 0.24, 0.3, 0.09)
    k.oval(0, 0.36, 0.36, 0.2, shade(col, 0.86), 0)
    const n = far ? 5 : 13
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1)) * 2 - 1
      const top: Pt = [a * 0.42, 0.62 - a * a * 0.16 + r() * 0.08]
      k.ln([[a * 0.24, 0.3], top], shade(col, i % 2 ? 1.22 : 0.84), far ? 0.07 : 0.05)
    }
    return
  }
  if (style === 'sunflowers') {
    const high = 1.45 + r() * 0.35
    const dead = !!c.snow || !!o.char
    k.ln([[0, 0], [0.02, high]], dead ? '#7a6a4a' : shade(col, 0.8), 0.055)
    if (!far) for (const [s, v] of [[-1, 0.5], [1, 0.72], [-1, 0.98]] as const) k.shape([[0, v], [s * 0.18, v + 0.11], [s * 0.34, v + 0.02], [s * 0.18, v - 0.06]], dead ? '#8a7a54' : shade(col, 0.9 + r() * 0.3), 0.35)
    const u = (r() - 0.5) * 0.08
    if (dead) return k.oval(u, high, 0.13, 0.12, '#5a4632', 0.4)
    if (!far) for (let i = 0; i < 10; i++) k.oval(u + Math.cos(i * 0.628) * 0.17, high + Math.sin(i * 0.628) * 0.17, 0.075, 0.075, i % 2 ? '#f0c030' : '#e0a424', 0)
    else k.oval(u, high, 0.23, 0.23, '#ecb82c', 0)
    return k.oval(u, high, 0.125, 0.125, '#5e3c1e', 0.35)
  }
  if (style === 'pumpkins') {
    if (!c.snow) for (const [u, v] of [[-0.42, 0.13], [0.4, 0.15], [0.05, 0.2]] as const) k.oval(u + (r() - 0.5) * 0.2, v, 0.24, 0.13, shade(col, 0.8 + r() * 0.36), 0.3)
    if (r() < 0.62) {
      const [u, s, own] = [(r() - 0.5) * 0.4, 0.17 + r() * 0.09, shade((o.char ? CHARRED : ['#e08a2a', '#d8762a', '#e8a83c'])[Math.floor(r() * 3)], 0.95)]
      k.oval(u, s * 0.82, s * 1.15, s * 0.86, own, 0.6)
      if (!far) for (const e of [-0.55, 0, 0.55]) k.ln([[u + e * s * 0.6, s * 1.62], [u + e * s * 1.15, s * 0.8], [u + e * s * 0.6, s * 0.06]], shade(own, 0.74), 0.018)
      k.ln([[u, s * 1.62], [u + 0.05, s * 2]], '#5a6a34', 0.045)
      if (c.snow) k.snow(u - s * 0.7, u + s * 0.7, s * 1.5, 0.06)
    }
    return
  }
  k.oval(0, 0.13, 0.22, 0.17, shade(col, 0.8), 0.5)
  k.oval(0, 0.17, 0.14, 0.12, shade(col, style === 'green' ? 1.08 : 1.3), 0.3)
  if (style === 'green') for (const a of [-0.13, 0, 0.13]) k.ln([[0, 0.16], [a, 0.4]], shade(col, 1.15), 0.035)
}

/** Vines on high posts, their leaves a roof and the grapes hanging under it. */
function overhead(c: Ctx, k: Kit, X: number, z: number, o: Grown, col: string, off: boolean): void {
  const { r } = c
  const wood = '#7a5632'
  if (o.post) {
    k.rect(-0.06, 0.06, 0, 2.15, wood, 0.6)
    k.beam([-1.15, 2.12], [1.15, 2.12], 0.09, wood, 0.5)
    k.ln([[0.12, 0], [0.05, 0.7], [0.13, 1.4], [0.02, 2.1]], '#5e4634', 0.07)
  }
  for (const u of [-1.05, 0, 1.05]) along(c, X + u, z, o.to, 2.17, '#8a6a48', 0.04)
  if (off) {
    for (const u of [-0.8, -0.3, 0.35, 0.85]) k.ln([[u * 0.3, 2.14], [u, 2.24], [u * 1.15, 2.4 + r() * 0.1]], '#5e4634', 0.035)
    if (c.snow) k.snow(-1.1, 1.1, 2.2, 0.05)
    return
  }
  for (let i = 0; i < (o.far ? 4 : 8); i++) leaves(c, k, ((i + 0.5) / (o.far ? 4 : 8) - 0.5) * 2.5, 2.24 + r() * 0.2, o.far ? 0.42 : 0.29, 0.2, shade(col, 0.78 + r() * 0.36))
  if (!o.far) for (let i = 0; i < 3; i++) {
    grapes(k, (r() - 0.5) * 2, 2.08, 1.3)
  }
}

/** Hops climb a tall pole; strings run from top to top. */
function hop(c: Ctx, k: Kit, X: number, z: number, o: Grown, col: string, off: boolean): void {
  const { r } = c
  const high = 4.3
  k.ln([[0, 0], [0.02, high]], '#7a5e40', 0.075)
  along(c, X, z, o.to, high - 0.05, '#8a7a60', 0.022)
  if (off) return
  const n = o.far ? 5 : 11
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const s = (0.17 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.1 + t * 0.07) * (o.far ? 1.35 : 1)
    leaves(c, k, (r() - 0.5) * 0.16, 0.25 + t * (high - 0.3), s, o.far ? 0.48 : 0.27, shade(col, 0.78 + r() * 0.36))
  }
  if (!o.far) for (let i = 0; i < 12; i++) k.oval((r() - 0.5) * 0.5, 1.2 + r() * 2.9, 0.05, 0.065, '#b8c86a', 0.25)
}

/** The earth of a field, worn at its edges: it runs out into the grass in crumbs instead of ending in a straight line. */
function ground(c: Ctx, X: number, hw: number, za: number, zb: number, col: string): void {
  const edge = (much: number): Pt[] => {
    const jag = (v: number): number => v + (c.r() - 0.5) * much
    const n = 16
    const near = Array.from({ length: n }, (_, i): Pt => [jag(X - hw + (2 * hw * i) / n), jag(za - 0.2)])
    const right = Array.from({ length: 9 }, (_, i): Pt => [jag(X + hw), jag(za + ((zb - za) * i) / 9)])
    const far = Array.from({ length: n }, (_, i): Pt => [jag(X + hw - (2 * hw * i) / n), jag(zb)])
    const left = Array.from({ length: 9 }, (_, i): Pt => [jag(X - hw), jag(zb - ((zb - za) * i) / 9)])
    return [...near, ...right, ...far, ...left].map(([x, zz]) => P(c, x, 0, Math.max(1.2, zz)))
  }
  flat(c, edge(0.7), col, ' opacity="0.45"')
  flat(c, edge(0.35), col)
  for (let i = 0; i < 26; i++) {
    const side = c.r()
    const [x, zz] = side < 0.6 ? [X + (c.r() - 0.5) * 2 * hw, za - 0.25 - c.r() * 0.35] : [X + (side < 0.8 ? -1 : 1) * (hw + 0.1 + c.r() * 0.4), za + c.r() * (zb - za)]
    if (zz < 1.4) continue
    const [[x0, y], k] = [P(c, x, 0, zz), K(c, zz)]
    const w = (0.05 + c.r() * 0.09) * k
    flat(c, [[x0 - w, y], [x0 - w * 0.4, y - w * 0.4], [x0 + w * 0.6, y - w * 0.35], [x0 + w, y], [x0, y + w * 0.25]], shade(col, 0.86 + c.r() * 0.2))
  }
}
