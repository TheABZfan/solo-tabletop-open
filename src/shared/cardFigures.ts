import { shade, type Pt } from './cardDraw'
import { statueKind } from './cardCityDraw'
import { type Build } from './cardFurniture'
import type { P3, Solid } from './cardSolid'
import type { Item } from './cardTypes'

/** Statues and animals, modelled in the round so that they can be seen from any side (2026-12-24). Animals look along u. */

const PI = Math.PI
type Ball = [P3, number]

export interface Beast {
  /** Half the length of its back, how thick its body is, how high its belly's middle is, how thick its legs are. */
  long: number
  body: number
  high: number
  leg: number
  /** From its shoulder to its head: forward, up; then how long and thick the head is. */
  neck: [number, number]
  throat: number
  head: [long: number, thick: number]
  tail: [number, number][]
  tailThick: number
  ears?: number
  horns?: 'cow' | 'goat' | 'stag'
  mane?: string
}

/** Any four-footed animal: a body, four legs, a neck, a head and a tail, joined into one shape. */
export function beast(S: Solid, q: Beast, col: string, o: { g?: number; y?: number; step?: boolean; thin?: number } = {}): void {
  const g = o.g ?? 1
  const at = (u: number, v: number, w = 0): P3 => [u * g, (o.y ?? 0) + v * g, w * g]
  const ball = (u: number, v: number, w: number, r: number): Ball => [at(u, v, w), r * g]
  const { long, body, high, leg } = q
  const side = body * 0.62
  const rows: { balls: Ball[]; col: string }[] = []
  for (const [u, w, s] of [[-long * 0.86, -side, 0.05], [-long * 0.86, side, -0.05], [long * 0.8, -side, -0.05], [long * 0.8, side, 0.07]] as const) {
    const k = o.step === false ? 0 : s * high
    const lift = o.step && u > 0 && w < 0 ? high * 0.34 : 0
    rows.push({ balls: [ball(u, high * 0.95, w, leg * 1.7), ball(u + k * 0.4 + lift * 0.7, high * 0.48 + lift * 0.4, w, leg), ball(u + k + lift * 0.3, leg * 0.8 + lift, w, leg * 0.82)], col: S.sees([0, 0, w], at(u, high * 0.5, w)) ? col : shade(col, 0.8) })
  }
  rows.push({ balls: [ball(-long, high, 0, body * 0.96), ball(-long * 0.1, high - body * 0.06, 0, body), ball(long * 0.86, high + body * 0.05, 0, body * 0.95)], col })
  const hd: [number, number] = [long + q.neck[0], high + body * 0.35 + q.neck[1]]
  rows.push({ balls: [ball(long * 0.85, high + body * 0.25, 0, body * 0.72), ball(hd[0] - q.head[1] * 0.3, hd[1], 0, q.throat)], col })
  rows.push({ balls: [ball(...hd, 0, q.head[1]), ball(hd[0] + q.head[0], hd[1] - q.head[0] * 0.45, 0, q.head[1] * 0.62)], col: shade(col, 1.04) })
  if (q.tail.length) rows.push({ balls: q.tail.map(([u, v], i) => ball(-long - body * 0.7 + u, high + v, 0, q.tailThick * (1 - i * 0.12))), col: shade(col, 0.9) })
  if (q.mane) rows.push({ balls: [ball(long * 0.62, high + body * 1.02, 0, body * 0.3), ball(hd[0] - q.head[1] * 1.1, hd[1] + q.head[1] * 0.55, 0, body * 0.26)], col: q.mane })
  const e = q.ears ?? 0
  if (e) for (const w of [-1, 1]) rows.push({ balls: [ball(hd[0] - q.head[1] * 0.2, hd[1] + q.head[1] * 0.8, w * q.head[1] * 0.6, e), ball(hd[0] - q.head[1] * 0.3, hd[1] + q.head[1] * 0.8 + e * 1.8, w * q.head[1] * 0.8, e * 0.45)], col: shade(col, 0.82) })
  S.add(at(0, high), () => {
    S.fleshNow(rows, o.thin ?? 0.7, at(0, high))
    // Horns and antlers, and its eyes where they show.
    const bone = '#d8cca8'
    const horn = (pts: [number, number, number][], thick: number): void => {
      for (const w of [-1, 1]) S.rodNow(pts.map(([u, v, x]) => at(hd[0] + u, hd[1] + v, x * w)), bone, thick * g)
    }
    const r = q.head[1]
    if (q.horns === 'cow') horn([[-0.02, r * 0.7, r * 0.6], [0.02, r * 1, r * 1.5], [0.08, r * 1.7, r * 1.6]], 0.045)
    if (q.horns === 'goat') horn([[-0.02, r * 0.8, r * 0.4], [-0.1, r * 2, r * 0.6], [-0.24, r * 2.2, r * 0.8]], 0.035)
    if (q.horns === 'stag') {
      horn([[0, r * 0.8, r * 0.4], [-0.12, r * 2.6, r * 1.6], [0.02, r * 4.6, r * 2]], 0.03)
      horn([[-0.09, r * 2.2, r * 1.3], [0.12, r * 3, r * 1.6]], 0.026)
      horn([[-0.08, r * 3.2, r * 1.8], [0.14, r * 4, r * 2.2]], 0.024)
    }
  })
}

export const HERD: Record<string, Beast & { cols: string[] }> = {
  sheep: { long: 0.32, body: 0.29, high: 0.55, leg: 0.045, neck: [0.18, 0.02], throat: 0.13, head: [0.13, 0.095], tail: [[0, 0], [-0.03, -0.12]], tailThick: 0.05, ears: 0.035, cols: ['#e8e2d2', '#ddd5c0', '#f0eadc', '#4a4038'] },
  goats: { long: 0.32, body: 0.21, high: 0.62, leg: 0.042, neck: [0.2, 0.24], throat: 0.09, head: [0.16, 0.085], tail: [[0, 0.08], [-0.05, 0.18]], tailThick: 0.035, ears: 0.035, horns: 'goat', cols: ['#e8e0d0', '#8a6a4a', '#5a4a3a', '#c8b8a0'] },
  cattle: { long: 0.66, body: 0.39, high: 0.98, leg: 0.075, neck: [0.34, 0.06], throat: 0.2, head: [0.27, 0.15], tail: [[0, 0.1], [-0.08, -0.2], [-0.05, -0.55]], tailThick: 0.04, ears: 0.05, horns: 'cow', cols: ['#7a4a2a', '#5a3a22', '#2a2420', '#c8b8a0', '#a06a3a'] },
  horses: { long: 0.6, body: 0.33, high: 1.15, leg: 0.065, neck: [0.42, 0.52], throat: 0.13, head: [0.32, 0.115], tail: [[0, 0.12], [-0.13, -0.15], [-0.12, -0.55]], tailThick: 0.075, ears: 0.04, mane: '#2a1e18', cols: ['#6a3a1a', '#3a2418', '#8a5a2a', '#c8c0b0', '#4a3a34'] },
  pigs: { long: 0.36, body: 0.28, high: 0.42, leg: 0.05, neck: [0.16, -0.06], throat: 0.18, head: [0.18, 0.13], tail: [[0.02, 0.05], [-0.06, 0.12]], tailThick: 0.022, ears: 0.05, cols: ['#e0a898', '#c88a7a', '#5a4a40'] },
  deer: { long: 0.42, body: 0.23, high: 0.95, leg: 0.042, neck: [0.24, 0.42], throat: 0.085, head: [0.2, 0.08], tail: [[0, 0.06], [-0.05, -0.04]], tailThick: 0.04, ears: 0.04, horns: 'stag', cols: ['#9a6a3a', '#8a5a30', '#a8784a'] }
}
const ALIAS: Record<string, string> = { goat: 'goats', cow: 'cattle', cows: 'cattle', oxen: 'cattle', ox: 'cattle', horse: 'horses', ponies: 'horses', pony: 'horses', pig: 'pigs', elk: 'deer', stag: 'deer' }

/** One of a herd: grazing or looking up. */
export function grazer(S: Solid, kind: string, colour?: string): void {
  // None stays where it burns or has been wrecked.
  if (S.harm) return
  const { r } = S.c
  const { cols, ...q } = HERD[ALIAS[kind] ?? kind] ?? HERD.sheep
  const col = colour ?? cols[Math.floor(r() * cols.length)]
  const stag = r() < 0.4
  if (r() < 0.45 && kind !== 'pigs') beast(S, { ...q, neck: [q.neck[0] + 0.1, 0.12 - q.high * 0.75], head: [q.head[0] * 0.8, q.head[1]], horns: stag || q.horns !== 'stag' ? q.horns : undefined }, col)
  else beast(S, { ...q, horns: stag || q.horns !== 'stag' ? q.horns : undefined }, col)
}

const DOG: Beast = { long: 0.23, body: 0.125, high: 0.44, leg: 0.034, neck: [0.09, 0.17], throat: 0.08, head: [0.15, 0.088], tail: [[0, 0.06], [-0.1, 0.18], [-0.08, 0.3]], tailThick: 0.03, ears: 0.035 }

/** A little flock of the farmyard, each its own way. */
export function flock(S: Solid, kind: 'hens' | 'geese' | 'ducks', n = 4, colour?: string): void {
  if (S.harm) return
  const { r } = S.c
  const spots: Pt[] = [[-0.55, 0.1], [0.2, -0.25], [0.72, 0.25], [-0.1, 0.42], [-0.95, -0.3]]
  for (const [i, [u, w]] of spots.slice(0, n).entries()) {
    const cols = { hens: ['#a8542c', '#e8e0d0', '#5a4038', '#c88a4a'], geese: ['#f0eee6', '#c8c4ba', '#f0eee6'], ducks: ['#8a6a4a', '#b8b0a0', '#6e5a44'] }[kind]
    const col = colour ?? cols[Math.floor(r() * cols.length)]
    const g = kind === 'geese' ? 1.45 : kind === 'ducks' ? 0.9 : 1
    const pecks = r() < 0.4
    S.part([u, 0, w], r() * 2 * PI, (B) => {
      const leg = kind === 'hens' ? '#d8a040' : '#e08a30'
      for (const e of [-0.05, 0.05]) B.line([[0, 0.16 * g, e * g], [0.02, 0, e * g]], leg, 0.022, -1)
      const long = kind === 'geese' ? 0.42 : kind === 'ducks' ? 0.24 : 0.27
      const head: P3 = pecks ? [0.3 * g, 0.08, 0] : [0.19 * g, (0.2 + long * 0.75) * g, 0]
      B.flesh([
        { balls: [[[-0.24 * g, 0.29 * g, 0], 0.035 * g], [[-0.1 * g, 0.22 * g, 0], 0.1 * g], [[0.05 * g, 0.21 * g, 0], 0.115 * g]], col },
        { balls: [[[0.1 * g, 0.25 * g, 0], 0.07 * g], [head, 0.045 * g]], col: kind === 'ducks' && i % 2 ? '#2e6a4a' : shade(col, 1.04) }
      ], 0.55)
      B.line([[head[0] + 0.03 * g, head[1], 0], [head[0] + 0.1 * g, head[1] - 0.02, 0]], leg, 0.035 * g, 1)
      if (kind === 'hens') B.line([[head[0] - 0.02, head[1] + 0.055, 0], [head[0] + 0.03, head[1] + 0.05, 0]], '#c8302a', 0.04, 1)
      B.line([[-0.13 * g, 0.26 * g, -0.09 * g], [0.03 * g, 0.2 * g, -0.1 * g]], shade(col, 0.72), 0.03, 1)
    })
  }
}

export const FIGURE_BUILDS: Partial<Record<Item['p']['part'], Build>> = {
  pet(S, { p }, _s, style) {
    if (style === 'hens' || style === 'geese' || style === 'ducks') return flock(S, style, 4, p.color)
    const roll = S.c.r()
    if (style === 'cat') {
      const col = p.color ?? ['#d08a42', '#4a4242', '#a8a09a', '#e8dcc8', '#7a6450'][Math.floor(roll * 5)]
      // Sitting, tail round its feet.
      S.add([0, 0.2, 0], () => {
        S.fleshNow(
          [
            { balls: [[[-0.1, 0.05, 0.09], 0.028], [[-0.02, 0.03, 0.15], 0.028], [[0.1, 0.03, 0.13], 0.024]], col: shade(col, 0.88) },
            { balls: [[[-0.08, 0.1, 0], 0.1], [[-0.02, 0.2, 0], 0.09], [[0.03, 0.29, 0], 0.065]], col },
            { balls: [[[0.05, 0.2, -0.04], 0.035], [[0.09, 0.025, -0.04], 0.026]], col },
            { balls: [[[0.05, 0.2, 0.04], 0.035], [[0.09, 0.025, 0.04], 0.026]], col },
            { balls: [[[0.06, 0.385, 0], 0.082], [[0.11, 0.37, 0], 0.045]], col },
            { balls: [[[0.05, 0.44, -0.045], 0.03], [[0.04, 0.5, -0.06], 0.009]], col },
            { balls: [[[0.05, 0.44, 0.045], 0.03], [[0.04, 0.5, 0.06], 0.009]], col }
          ],
          0.6,
          [0, 0.2, 0]
        )
        for (const w of [-0.035, 0.035]) if (S.sees([1, 0, w * 8], [0.12, 0.4, w])) S.here([0.13, 0.395, w]).oval(0, 0, 0.012, 0.014, '#d8c040', 0.2)
      })
      return
    }
    const col = p.color ?? ['#8a6038', '#5a4a40', '#c8a878', '#6e6a66'][Math.floor(roll * 4)]
    beast(S, DOG, col)
    const [hu, hv] = [DOG.long + 0.09, 0.44 + 0.125 * 0.35 + 0.17]
    S.add([hu, hv, 0], () => {
      for (const w of [-0.055, 0.055]) if (S.sees([1, 0.2, w * 14], [hu, hv, w])) S.here([hu + 0.06, hv + 0.025, w]).oval(0, 0, 0.012, 0.014, '#1a1412', 0.2)
      if (S.sees([1, 0, 0], [hu + 0.2, hv, 0])) S.here([hu + 0.2, hv - 0.06, 0]).oval(0, 0, 0.022, 0.02, '#1a1412', 0.2)
    }, 1)
  },

  statue(S, { p }) {
    const { r } = S.c
    const kind = statueKind(p.style) ?? (r() < 0.5 ? 'robed' : 'knight')
    const col = p.color ?? '#b4ac9c'
    const dark = shade(col, 0.9)
    if (kind === 'obelisk') {
      S.box(-0.55, 0.55, 0, 0.35, -0.55, 0.55, dark)
      S.layer = 1
      S.box(-0.42, 0.42, 0.35, 0.55, -0.42, 0.42, col)
      S.layer = 2
      S.add([0, 1.7, 0], () => {
        const ring = (h: number, v: number): P3[] => [[-h, v, -h], [h, v, -h], [h, v, h], [-h, v, h]]
        const [lo, hi] = [ring(0.3, 0.55), ring(0.17, 2.95)]
        const ways: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]
        for (let i = 0; i < 4; i++) {
          if (!S.sees(ways[i], lo[i])) continue
          const [a, b, c, d] = [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]]
          S.sheetNow([a, b, c, d], col, 0.8, { snow: false })
          S.sheetNow([d, c, [0, 3.3, 0]], shade(col, 1.06), 0.8)
          for (const t of [0.15, 0.3, 0.45, 0.6, 0.75]) {
            const on = (x: number, y: number): P3 => [0, 1, 2].map((j) => (a[j] + (b[j] - a[j]) * x) * (1 - y) + (d[j] + (c[j] - d[j]) * x) * y) as P3
            S.lineNow([on(0.28, t), on(0.45, t + 0.035), on(0.72, t)], shade(col, 0.6), 0.03)
          }
        }
      })
      return
    }
    const deep = kind === 'rider' ? 0.45 : 0.5
    const wide = kind === 'rider' ? 0.85 : kind === 'lion' || kind === 'dragon' ? 0.68 : 0.54
    S.box(-wide - 0.08, wide + 0.08, 0, 0.16, -deep - 0.08, deep + 0.08, dark)
    S.layer = 1
    S.box(-wide, wide, 0.16, 0.95, -deep, deep, col, { on: (k, half) => k.rect(-half + 0.16, half - 0.16, 0.18, 0.58, shade(col, 1.1), 0.5) })
    S.layer = 2
    S.box(-wide - 0.06, wide + 0.06, 0.93, 1.05, -deep - 0.06, deep + 0.06, dark)
    const Y = 1.05
    const [s1, s2] = [shade(col, 1.06), shade(col, 0.84)]
    const metal = p.color2
    const v = (rows: { balls: Ball[]; col: string }[]): { balls: Ball[]; col: string }[] => rows.map((q) => ({ ...q, balls: q.balls.map(([[a, b, c], n]): Ball => [[a, b + Y, c], n]) }))
    const all = (rows: { balls: Ball[]; col: string }[], layer: number, at: P3 = [0, 1, 0]): void => S.add([at[0], at[1] + Y, at[2]], () => S.fleshNow(v(rows), 0.8, [at[0], at[1] + Y, at[2]]), layer)
    const head = (u: number, h: number, w: number, n = 0.115): Ball[] => [[[u, h, w], n], [[u, h - 0.05, w - 0.01], n * 0.86]]
    S.layer = 3
    switch (kind) {
      case 'rider': {
        beast(S, { ...HERD.horses, mane: s2, cols: undefined } as Beast, s1, { y: Y, g: 0.8, step: true, thin: 0.8 })
        // The rider, a sword held high.
        const near = S.sees([0, 0, -1], [0, 2, 0]) ? -1 : 1
        all([{ balls: [[[0, 1.16, near * 0.16], 0.1], [[0.12, 0.9, near * 0.3], 0.08], [[0.04, 0.62, near * 0.3], 0.06]], col: s2 }], 4)
        S.layer = 5
        S.part([-0.06, Y + 1.12, 0], -PI / 2, (B) => B.turned(0, 0, [[0.16, 0], [0.15, 0.2], [0.21, 0.46], [0.12, 0.56]], s1, { flat: 0.7, top: s1 }))
        all([{ balls: head(-0.05, 1.86, 0, 0.11), col: s1 }, { balls: [[[0, 1.6, -0.2], 0.06], [[0.2, 1.72, -0.24], 0.05], [[0.34, 1.9, -0.22], 0.045]], col: s1 }, { balls: [[[0, 1.6, 0.2], 0.06], [[0.12, 1.38, 0.2], 0.05], [[0.28, 1.36, 0.08], 0.045]], col: s1 }], 6)
        S.beam([0.33, Y + 1.88, -0.22], [0.56, Y + 2.5, -0.22], 0.045, metal ?? s2, 0.6, 6)
        return
      }
      case 'lion':
        // Sitting up, looking ahead of itself along its plinth.
        S.part([0, 0, 0], 0, (L) => {
          L.add([0, Y + 0.6, 0], () => {
            L.fleshNow(v([
              { balls: [[[-0.44, 0.1, 0.12], 0.06], [[-0.62, 0.1, 0.2], 0.05], [[-0.6, 0.3, 0.24], 0.05]], col: s2 },
              { balls: [[[-0.3, 0.24, 0], 0.24], [[0, 0.55, 0], 0.23], [[0.14, 0.78, 0], 0.2]], col: s1 },
              ...[-1, 1].map((e) => ({ balls: [[[-0.28, 0.2, e * 0.18], 0.16], [[0, 0.07, e * 0.22], 0.07]] as Ball[], col: shade(col, 0.96) })),
              ...[-1, 1].map((e) => ({ balls: [[[0.2, 0.62, e * 0.12], 0.11], [[0.26, 0.07, e * 0.13], 0.075], [[0.34, 0.06, e * 0.13], 0.06]] as Ball[], col: s1 }))
            ]), 0.8, [0, Y + 0.6, 0])
            // The mane, then the face on the side we see.
            const face = (): void => {
              if (!L.sees([1, 0, 0], [0.4, Y + 1, 0]) && !L.broad) return
              L.fleshNow(v([{ balls: [[[0.36, 1.04, 0], 0.17], [[0.52, 0.97, 0], 0.1]], col: s1 }, ...[-1, 1].map((e) => ({ balls: [[[0.24, 1.28, e * 0.17], 0.065]] as Ball[], col: s2 }))]), 0.7, [0.4, Y + 1, 0])
              for (const e of [-0.07, 0.07]) if (L.sees([1, 0, e * 8], [0.5, Y + 1.08, e])) L.here([0.5, Y + 1.08, e]).oval(0, 0, 0.018, 0.02, '#2c2014', 0.2)
            }
            const mane = (): void => L.fleshNow(v([{ balls: [[[0.16, 0.98, 0], 0.31], [[0.12, 0.72, 0], 0.24]], col: s2 }]), 0.8, [0.2, Y + 1, 0])
            if (L.far([0.5, Y + 1, 0]) > L.far([0.1, Y + 1, 0]) + 0.1) {
              face()
              mane()
            } else {
              mane()
              face()
            }
          })
        })
        return
      case 'dragon': {
        const wing = (e: number): void => {
          const at = (u: number, h: number, w: number): P3 => [u, Y + h, w * e]
          S.sheetNow([at(0.05, 0.8, 0.12), at(-0.42, 1.95, 0.42), at(-0.36, 1.55, 0.5), at(-0.62, 1.5, 0.66), at(-0.46, 1.12, 0.5), at(-0.6, 0.9, 0.52), at(-0.2, 0.62, 0.16)], s2, 0.8)
          S.lineNow([at(0.05, 0.8, 0.12), at(-0.62, 1.5, 0.66)], shade(col, 0.66), 0.03)
          S.lineNow([at(0.05, 0.8, 0.12), at(-0.6, 0.9, 0.52)], shade(col, 0.66), 0.03)
        }
        for (const e of [-1, 1]) S.add([-0.3, Y + 1, e * 0.3], () => wing(e), S.sees([0, 0, e], [0, Y + 1, e * 0.3]) && Math.abs(S.axes[2][2]) > 0.35 ? 4 : 2.5)
        all([
          { balls: [[[-0.3, 0.14, 0], 0.1], [[-0.56, 0.08, 0.16], 0.07], [[-0.4, 0.06, 0.36], 0.05], [[-0.1, 0.05, 0.42], 0.03]], col: s1 },
          { balls: [[[-0.2, 0.26, 0], 0.24], [[0, 0.6, 0], 0.21], [[0.1, 0.84, 0], 0.15]], col: s1 },
          ...[-1, 1].map((e) => ({ balls: [[[-0.18, 0.22, e * 0.18], 0.14], [[0.08, 0.07, e * 0.22], 0.07]] as Ball[], col: shade(col, 0.96) })),
          ...[-1, 1].map((e) => ({ balls: [[[0.14, 0.6, e * 0.12], 0.08], [[0.26, 0.3, e * 0.14], 0.05], [[0.26, 0.06, e * 0.14], 0.06]] as Ball[], col: s1 })),
          { balls: [[[0.1, 0.84, 0], 0.13], [[0.27, 1.12, 0], 0.1], [[0.2, 1.42, 0], 0.09]], col: s1 },
          { balls: [[[0.22, 1.48, 0], 0.115], [[0.52, 1.4, 0], 0.06]], col: s1 },
          ...[-1, 1].map((e) => ({ balls: [[[0.16, 1.55, e * 0.07], 0.035], [[-0.06, 1.72, e * 0.12], 0.012]] as Ball[], col: s2 }))
        ], 3)
        return S.add([0.3, Y + 1.52, 0], () => [-0.08, 0.08].forEach((w) => S.sees([0.6, 0, w * 10], [0.3, Y + 1.5, w]) && S.here([0.32, Y + 1.51, w]).oval(0, 0, 0.022, 0.022, metal ?? '#2c2014', 0.2)), 3.1)
      }
      case 'robed':
        S.turned(0, 0, [[0.34, Y], [0.27, Y + 0.6], [0.23, Y + 0.9], [0.27, Y + 1.25], [0.13, Y + 1.4]], s1, { flat: 0.72, top: s1 })
        S.put([0, Y, 0], (k) => {
          for (const u of [-0.18, -0.06, 0.08, 0.19]) k.ln([[u * 1.25, 0.02], [u * 0.9, 0.86]], s2, 0.025)
          k.ln([[-0.21, 0.88], [0.21, 0.9]], s2, 0.04)
        }, 3.1)
        // One hand on a staff, the other before the chest; a hood.
        S.beam([0.46, Y, -0.14], [0.46, Y + 1.85, -0.14], 0.05, s2, 0.6, S.far([0.46, Y, -0.14]) < S.far([0, Y, 0]) ? 5 : 2.5)
        S.put([0.46, Y + 1.88, -0.14], (k) => k.oval(0, 0, 0.08, 0.08, metal ?? s2, 0.6), S.far([0.46, Y, -0.14]) < S.far([0, Y, 0]) ? 5 : 2.5)
        for (const [pts, u] of [[[[0.24, 1.2, 0], [0.38, 0.98, -0.06], [0.46, 1.14, -0.14]], 0.24], [[[-0.24, 1.2, 0], [-0.32, 0.94, -0.1], [-0.08, 0.98, -0.24]], -0.24]] as [P3[], number][]) all([{ balls: pts.map((q, i): Ball => [q, 0.085 - i * 0.015]), col: s1 }], S.far([u, Y, -0.2]) < S.far([0, Y, 0]) ? 4 : 2.6, [u, 1.1, -0.1])
        S.layer = 4.5
        S.add([0, Y + 1.52, 0], () => {
          S.fleshNow(v([{ balls: [[[0, 1.42, 0.02], 0.15], [[0, 1.55, 0.02], 0.155], [[0, 1.64, 0.05], 0.1]], col: s1 }]), 0.8, [0, Y + 1.5, 0])
          if (S.sees([0, 0, -1], [0, Y + 1.5, -0.1])) S.face([0, Y + 1.5, -0.13], [1, 0, 0], [0, 1, 0]).oval(0, 0, 0.09, 0.115, s2, 0.5)
        })
        return
      default: {
        // A knight leaning on a great sword.
        for (const e of [-1, 1]) all([{ balls: [[[e * 0.12, 0.82, 0], 0.11], [[e * 0.14, 0.42, -0.02], 0.085], [[e * 0.15, 0.06, 0], 0.07], [[e * 0.16, 0.05, -0.12], 0.06]], col: s1 }], 3, [e * 0.13, 0.4, 0])
        S.layer = 4
        S.turned(0, 0, [[0.27, Y + 0.72], [0.21, Y + 1.0], [0.29, Y + 1.32], [0.14, Y + 1.46]], s1, { flat: 0.66, top: s1, lines: [[Y + 0.98, s2, 0.05]] })
        const front = S.sees([0, 0, -1], [0, Y + 1, 0])
        const sword = (): void => {
          S.panel(-0.34, (k) => {
            k.shape([[-0.045, Y + 0.92], [0.045, Y + 0.92], [0.04, Y + 0.1], [0, Y], [-0.04, Y + 0.1]], metal ?? shade(col, 1.2), 0.6)
            k.rect(-0.2, 0.2, Y + 0.9, Y + 0.96, s2, 0.6)
            k.rect(-0.03, 0.03, Y + 0.96, Y + 1.2, s2, 0.5)
          }, [0, Y + 0.6, -0.34], front ? 5 : 2.5)
        }
        sword()
        for (const e of [-1, 1]) all([{ balls: [[[e * 0.27, 1.28, 0], 0.075], [[e * 0.33, 1.05, -0.12], 0.06], [[e * 0.04, 1.05, -0.34], 0.05]], col: s1 }, { balls: [[[e * 0.27, 1.32, 0], 0.095]], col: shade(col, 1.1) }], S.far([e * 0.34, Y, -0.16]) < S.far([0, Y, 0]) ? 6 : 2.6, [e * 0.3, 1.2, -0.1])
        S.layer = 7
        S.turned(0, 0, [[0.13, Y + 1.45], [0.16, Y + 1.62], [0.13, Y + 1.78], [0.03, Y + 1.88]], s1, { top: s1 })
        S.mark([0, Y + 1.65, -0.16], [0, 0, -1], (k) => k.ln([[-0.1, 0], [0.1, 0]], '#3a3430', 0.03), 8)
        S.panel(0, (k) => k.shape([[-0.03, Y + 1.84], [0.03, Y + 1.84], [0.02, Y + 1.98], [-0.02, Y + 1.98]], s2, 0.6), [0, Y + 1.9, 0], 7.5)
      }
    }
  }
}
