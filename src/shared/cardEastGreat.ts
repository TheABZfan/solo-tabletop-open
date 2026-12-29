import { mix, shade, type Ctx, type Pt } from './cardDraw'
import { greatOf, type Great } from './cardEast'
import { BEFORE_ROOFS, arched, brackets, columns, domed, evening, faceOf, finial, hallRoof, lampion, leaves, lines, manyRoofed, manySided, opening, pointed, railing, roofed, rowOf, screen, shikhara, terrace, type RoofPlan } from './cardEastDraw'
import { FABLES, FLOAT } from './cardEastFable'
import { JADE, RED, chhatri, jharokha, noren, parapet, stoneFoot, tiers } from './cardEastHomes'
import type { Kit } from './cardKit'
import { solid, type P3, type Solid } from './cardSolid'
import type { CardPart } from './places'

/**
 * The great buildings of the east (2026-12-27), seen from any side: Chinese temples, palaces, pagodas and teahouses; Japanese
 * temples, shrines, castles, pagodas and bathhouses; Indian temples, gate towers, palaces, mausoleums and stupas. Each
 * stands about the middle of its ground (sizes in cardEast.ts), in its own metres. Any of them can float on a rock.
 */

export interface Grandly {
  /** Colours the GM asked for. */
  wall?: string
  roof?: string
  lit: boolean
}
export type Raise = (S: Solid, o: Grandly) => void

const WHITE = '#f3ead6'
const lamp = (S: Solid, o: Grandly): boolean => o.lit && S.c.r() < 0.75
const one = <T>(S: Solid, list: readonly T[]): T => list[Math.floor(S.c.r() * list.length)]

// ---------------------------------------------------------------- China

/** A hall under two roofs, with a colonnade round it: its floor is at y. */
export function chineseHall(S: Solid, layer: number, o: Grandly & { hu: number; hw: number; y: number; high?: number; at?: [number, number]; roof: string; ridge?: string; rise?: number; crest?: RoofPlan['crest'] }): number {
  const { hu, hw, y } = o
  const wall = o.wall ?? '#b8493a'
  const high = o.high ?? 3.5
  const [u, w] = o.at ?? [0, 0]
  const [iu, iw] = [hu - 0.9, hw - 0.9]
  const n = Math.max(4, Math.round((hu * 2) / 1.9))
  const ends = Math.max(2, Math.round((hw * 2) / 1.9))
  const roof = { col: o.roof, ridge: o.ridge ?? shade(o.roof, 0.8), wood: '#2f6a5a', u, w }
  const next = roofed(S, layer, { ...roof, hu, hw, y: y + high, out: 0.95, rise: 0.95, to: [iu, iw], lift: 0.6, curve: 1.35 }, () => {
    S.box(u - iu, u + iu, y, y + high, w - iw, w + iw, wall, { sits: true, on: (k, half, h, face) => {
      const m = face === 'front' || face === 'back' ? n - 2 : Math.max(1, ends - 2)
      for (let i = 0; i < m; i++) {
        const [a, b] = [-half + (2 * half * i) / m + 0.16, -half + (2 * half * (i + 1)) / m - 0.16]
        if (face === 'front') leaves(k, a, b, 0.05, h - 1, Math.max(2, Math.round((b - a) / 0.62)), '#9a2f26', lamp(S, o), { net: 'grid', paper: true, door: i === Math.floor(m / 2) })
        else if (i % 2 === 0 && face !== 'back') screen(k, (a + b) / 2 - 0.5, (a + b) / 2 + 0.5, 1.1, h - 1.1, 'grid', '#7a2a22', lamp(S, o), { paper: true })
      }
      faceOf(k, half, h, wall)
    } })
    const spots = [...rowOf(hu - 0.15, n, -hw + 0.15), ...rowOf(hu - 0.15, n, hw - 0.15), ...rowOf(hw - 0.15, ends, 0).slice(1, -1).flatMap(([a]): [number, number][] => [[-hu + 0.15, a], [hu - 0.15, a]])]
    // Those in front hide the walls, the walls those behind.
    for (const [a, b] of spots) {
      const was = S.layer
      S.layer += Math.hypot(...S.world([u + a, 0, w + b])) < Math.hypot(...S.world([u, 0, w])) ? 0.4 : -0.4
      columns(S, [[u + a, w + b]], y, y + high - 0.35, 0.34, '#a83428')
      S.layer = was
    }
    for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) S.mark([u + nu * hu, y + high - 0.75, w + nw * hw], [nu, 0, nw], (k) => brackets(k, nu ? hw : hu, 0.75, { beam: '#2c5c88', paint: JADE, high: 0.75 }), S.layer + 0.5)
  })
  const y2 = y + high + 1.75
  return hallRoof(S, next, { ...roof, hu: iu, hw: iw, y: y2, out: 1.05, rise: o.rise ?? iw * 1.05 + 0.6, lift: 0.7, curve: 1.45, half: iu - iw * 0.42, crest: o.crest ?? 'dragons', end: '#a8382c' }, () =>
    S.box(u - iu, u + iu, y + high + 0.9, y2, w - iw, w + iw, wall, { sits: true, on: (k, half, h) => brackets(k, half, h, { beam: '#2c5c88', paint: JADE, high: h }) })
  )
}

const chineseTemple: Raise = (S, o) => {
  terrace(S, 6.2, 4.3, 0, 1, '#c8c0b0', { steps: 2.6 })
  railing(S, 6.1, 4.2, 1, '#dcd6c8', { gap: 2.8, far: 0.5, near: BEFORE_ROOFS - 100, style: 'stone' })
  chineseHall(S, 1, { ...o, hu: 5.2, hw: 3.3, y: 1, high: 3.1, roof: o.roof ?? one(S, ['#3f7260', '#c08a34', '#4c5a62']) })
}

const chinesePalace: Raise = (S, o) => {
  const gold = o.roof ?? '#c98f2e'
  terrace(S, 8.9, 4.9, 0, 0.9, '#d6d0c2', { steps: 3.4 })
  S.layer = 0.2
  terrace(S, 7.6, 4, 0.9, 1.8, '#dcd6c8', { steps: 3.4 })
  railing(S, 8.8, 4.8, 0.9, '#e6e1d4', { gap: 3.6, far: 0.1, near: BEFORE_ROOFS + 20, style: 'stone', high: 0.7 })
  railing(S, 7.5, 3.9, 1.8, '#e6e1d4', { gap: 3.6, far: 0.5, near: BEFORE_ROOFS, style: 'stone', high: 0.7 })
  const wing = (s: number) => (q: Solid): void => {
    q.box(-0.95, 0.95, 0, 3.2, -0.95, 0.95, o.wall ?? '#b8493a', { sits: true, on: (k, half, h) => {
      screen(k, -0.45, 0.45, 1, 2.1, 'grid', '#7a2a22', lamp(S, o), { paper: true })
      brackets(k, half, h, { beam: '#2c5c88', paint: JADE, high: 0.5, every: 0.8 })
    } })
    roofed(q, 2, { hu: 0.95, hw: 0.95, y: 3.2, out: 0.7, rise: 1.5, to: [0, 0], lift: 0.45, curve: 1.5, col: gold, crest: 'ball' }, () => void s)
  }
  // The pavilions at its sides: the one further off first.
  for (const s of [-1, 1]) {
    S.layer = S.far([s * 7.6, 2, 1]) > S.far([0, 2, 0]) ? 0.8 : 1050
    S.part([s * 7.7, 0.9, 1.4], 0, wing(s))
  }
  S.layer = 0
  chineseHall(S, 1, { ...o, hu: 6.3, hw: 3.3, y: 1.8, high: 3.3, roof: gold, ridge: '#d8a848' })
}

/** Eight sides, a balcony and a roof to every floor. */
const chinesePagoda: Raise = (S, o) => {
  const wall = o.wall ?? one(S, ['#d8c8a8', '#b8604a', '#d9d2c0'])
  const roof = o.roof ?? one(S, ['#3f6f5e', '#50565a', '#7a5a34'])
  terrace(S, 3.5, 3.5, 0, 0.7, '#beb6a6', { steps: 1.8 })
  const N = 7
  let layer = 1
  let y = 0.7
  for (let i = 0; i < N; i++) {
    const [r, r2, high] = [2.45 - i * 0.2, 2.45 - (i + 1) * 0.2, 2.15 - i * 0.12]
    const last = i === N - 1
    const [y0, top] = [y, y + high * 0.74]
    layer = manyRoofed(S, layer, { n: 8, r, y: top, out: 0.72, rise: last ? 1.6 : high * 0.26, to: last ? 0 : r2, lift: 0.34, col: roof, wood: RED, crest: last ? 'spire' : 'none' }, () =>
      manySided(S, 8, r, y0, top, wall, (k, half, h, side) => {
        k.rect(-half, half, h - 0.24, h - 0.06, RED, 0.3)
        for (const s of [-1, 1]) k.ln([[s * (half - 0.06), 0], [s * (half - 0.06), h]], RED, 0.12)
        if (side % 2 === 0) {
          const on = lamp(S, o)
          if (i || side) arched(k, -half * 0.42, half * 0.42, h * 0.22, h * 0.76, { frame: shade(wall, 0.8), on, net: RED })
          else leaves(k, -0.55, 0.55, 0, h - 0.3, 2, RED, on)
        }
        if (i) lines(k, [[[-half, 0.36], [half, 0.36]], ...[-0.6, -0.2, 0.2, 0.6].map((x): Pt[] => [[x * half, 0], [x * half, 0.36]])], RED, 0.06)
      })
    )
    y += high
  }
}

/** Two floors of balconies hung with lanterns. */
const teahouse: Raise = (S, o) => {
  const roof = o.roof ?? one(S, ['#46655a', '#50565a', '#6a5038'])
  const wood = '#8a3628'
  const on = evening(S) && o.lit
  terrace(S, 4.6, 3.3, 0, 0.5, '#b8b0a0', { steps: 1.8 })
  const floor = (hu: number, hw: number, y: number, high: number, up: boolean): void => {
    const [iu, iw] = [hu - 0.75, hw - 0.75]
    S.box(-iu, iu, y, y + high, -iw, iw, o.wall ?? '#e0d2b2', { sits: true, on: (k, half, h, face) => {
      const m = Math.max(2, Math.round((half * 2) / 1.3))
      for (let i = 0; i < m; i++) {
        const [a, b] = [-half + (2 * half * i) / m + 0.1, -half + (2 * half * (i + 1)) / m - 0.1]
        leaves(k, a, b, 0.05, h - 0.75, 2, wood, lamp(S, o), { net: 'ice', paper: true, door: !up && face === 'front' && i === Math.floor(m / 2) })
      }
      faceOf(k, half, h, '#e0d2b2')
    } })
    const was = S.layer
    for (const [a, b] of [...rowOf(hu - 0.1, 5, -hw + 0.1), ...rowOf(hu - 0.1, 5, hw - 0.1), [-hu + 0.1, 0], [hu - 0.1, 0]] as [number, number][]) {
      S.layer = was + (S.far([a, 0, b]) < S.far([0, 0, 0]) ? 0.4 : -0.4)
      columns(S, [[a, b]], y, y + high - 0.2, 0.2, wood)
    }
    S.layer = was
    railing(S, hu - 0.05, hw - 0.05, y, wood, { gap: up ? undefined : 1.8, far: was - 0.3, near: was + 0.45, style: 'wood', high: 0.75 })
    for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) S.mark([nu * hu, y + high - 0.4, nw * hw], [nu, 0, nw], (k) => {
      const half = nu ? hw : hu
      k.rect(-half, half, 0, 0.3, wood, 0.4)
      const m = Math.round(half * 1.1)
      for (let i = 0; i < m; i++) lampion(k, -half + ((i + 0.5) * 2 * half) / m, -0.12, 0.2, '#c8382c', on)
    }, was + 0.6)
  }
  const next = roofed(S, 1, { hu: 4.3, hw: 3, y: 3.5, out: 0.7, rise: 0.55, to: [3.8, 2.5], lift: 0.6, curve: 1.3, col: roof, wood }, () => floor(4.3, 3, 0.5, 3, false))
  hallRoof(S, next, { hu: 3.9, hw: 2.6, y: 6.8, out: 0.9, rise: 2.4, lift: 0.8, curve: 1.45, half: 2.7, col: roof, wood, crest: 'horns' }, () => floor(3.9, 2.6, 4, 2.8, true))
}

// ---------------------------------------------------------------- Japan

const TILE = ['#4b525b', '#565d66', '#47505a']

/** Posts, white plaster and paper screens on one floor of a wooden hall. */
const timbered = (S: Solid, o: Grandly, wood: string, each: number, door: boolean) => (k: Kit, half: number, h: number, front: boolean): void => {
  const m = Math.max(3, Math.round((half * 2) / each)) | 1
  const w = (2 * half) / m
  for (let i = 0; i < m; i++) {
    const [a, b] = [-half + i * w + 0.14, -half + (i + 1) * w - 0.14]
    const mid = i === (m - 1) / 2
    if (front && mid && door) leaves(k, a, b, 0.05, h - 0.85, 2, shade(wood, 1.1), lamp(S, o), { net: 'grid', paper: true })
    else if (front || i % 2 === 0) screen(k, a + 0.05, b - 0.05, front ? 0.3 : 0.9, h - 0.85, front ? 'shoji' : 'slats', wood, lamp(S, o), { paper: true })
  }
  for (let i = 0; i <= m; i++) {
    const x = Math.min(half - 0.11, Math.max(-half + 0.11, -half + i * w))
    k.round(x - 0.11, x + 0.11, 0, h, wood, 0.5)
  }
  for (const v of [h - 0.75, h - 0.2]) k.rect(-half, half, v, v + 0.16, wood, 0.4)
}

const japaneseTemple: Raise = (S, o) => {
  const wood = '#5a3d2a'
  const roof = o.roof ?? one(S, TILE)
  const wall = o.wall ?? '#ece4d2'
  terrace(S, 6.4, 4.5, 0, 0.35, '#a8a092')
  S.layer = 0.3
  S.box(-5.9, 5.9, 0.75, 0.95, -4, 4, '#8a6242', { thin: 0.6 })
  for (const [u, w] of [...rowOf(5.6, 7, -3.8), ...rowOf(3.8, 4, 0).flatMap(([a]): [number, number][] => [[-5.6, a], [5.6, a]])]) S.beam([u, 0.35, w], [u, 0.8, w], 0.2, wood, 0.6, 0.25)
  for (let i = 0; i < 4; i++) S.box(-1.4, 1.4, 0.35, 0.92 - i * 0.16, -4.35 - i * 0.3, -4.05 - i * 0.3, '#94704c', { thin: 0.6 })
  railing(S, 5.8, 3.9, 0.95, '#6a4630', { gap: 3, far: 0.6, near: BEFORE_ROOFS, style: 'wood', high: 0.65 })
  S.layer = 0
  // The great roof comes forward over the steps, on four posts.
  const next = hallRoof(S, 1, { hu: 4.9, hw: 3.1, y: 4.7, out: 1.75, rise: 5, lift: 0.5, curve: 1.42, half: 3.5, col: roof, wood: '#6a4a34', crest: 'scroll', end: '#4a3424' }, () =>
    S.box(-4.9, 4.9, 0.95, 4.7, -3.1, 3.1, wall, { sits: true, on: (k, half, h, face) => {
      timbered(S, o, wood, 1.7, true)(k, half, h, face === 'front')
      faceOf(k, half, h, wall)
    } })
  )
  void next
  porch(S, { w: -4.3, y: 3.75, half: 1.7, deep: 1.5, roof, wood, floor: 0.4 })
}

/** A porch over the steps with a bowed gable of its own. */
function porch(S: Solid, o: { w: number; y: number; half: number; deep: number; roof: string; wood: string; floor: number }): void {
  const front: P3 = [0, o.y, o.w - o.deep / 2]
  if (!S.sees([0, 0, -1], front)) return
  const { half, y, w, deep } = o
  const line = (x: number, up: number, ww: number): P3 => [x, y + up, ww]
  const bow = (g: number): [number, number][] => Array.from({ length: 13 }, (_, i) => {
    const x = (i / 12) * 2 - 1
    // Flat at the ends, high in the middle.
    return [x * (half + g), 0.95 * (0.5 + 0.5 * Math.cos(x * Math.PI)) + 0.16 * Math.abs(x) ** 6]
  })
  S.add(front, () => {
    for (const s of [-1, 1]) {
      S.beamNow([s * half * 0.86, o.floor, w - deep / 2 + 0.2], [s * half * 0.86, y - 0.1, w - deep / 2 + 0.2], 0.26, o.wood)
    }
    S.beamNow([-half - 0.2, y - 0.15, w - deep / 2 + 0.2], [half + 0.2, y - 0.15, w - deep / 2 + 0.2], 0.3, o.wood)
    const pts = bow(0.35)
    const [f0, f1] = [w - deep / 2 - 0.25, w + deep / 2]
    for (let i = 0; i < pts.length - 1; i++) {
      const [[a, va], [b, vb]] = [pts[i], pts[i + 1]]
      S.sheetNow([line(a, va + 0.1, f0), line(b, vb + 0.1, f0), line(b, vb + 0.5, f1), line(a, va + 0.5, f1)], o.roof, 0.2)
    }
    S.sheetNow([...pts.map(([x, v]) => line(x, v + 0.12, f0)), ...[...pts].reverse().map(([x, v]) => line(x, v - 0.16, f0))], shade(o.wood, 1.15), 0.7, { snow: false })
    S.sheetNow([...pts.map(([x, v]) => line(x * 0.86, v - 0.16, f0 + 0.02)), line(half * 0.9, -0.05, f0 + 0.02), line(-half * 0.9, -0.05, f0 + 0.02)], '#e9dfc8', 0.5, { snow: false })
    S.lineNow(pts.map(([x, v]) => line(x, v + 0.18, f0)), shade(o.roof, 1.2), 0.1)
    S.turnedNow(0, f0, [[0.05, y + 0.45], [0.16, y + 0.55], [0.05, y + 0.72]], '#c9973a', { thin: 0.4 })
  }, 1090)
}

/** Red posts and white walls on a high floor, under a bark roof with crossed horns. */
export function shrineHall(S: Solid, layer: number, o: Grandly & { y: number; size?: number; roof?: string }): number {
  const g = o.size ?? 1
  const { y } = o
  const red = o.wall ?? '#c8452e'
  const roof = o.roof ?? '#6e5140'
  const [hu, hw, top] = [2.5 * g, 1.7 * g, y + 1.1 * g + 2.5 * g]
  const floor = y + 1.1 * g
  const walls = (): void => {
    for (const [u, w] of [[-1, 1], [1, 1], [-1, -1], [1, -1], [0, -1], [0, 1]] as const) S.beam([u * hu * 1.1, y, w * hw * 1.1], [u * hu * 1.1, floor, w * hw * 1.1], 0.24 * g, red, 0.6, S.layer - 0.5)
    S.box(-hu - 0.55 * g, hu + 0.55 * g, floor - 0.18, floor, -hw - 0.7 * g, hw + 0.55 * g, '#a8764c', { thin: 0.6 })
    S.layer += 0.2
    S.box(-hu, hu, floor, top, -hw, hw, '#f2ecde', { sits: true, on: (k, half, h, face) => {
      const m = face === 'front' || face === 'back' ? 3 : 2
      for (let i = 0; i < m; i++) {
        const [a, b] = [-half + (2 * half * i) / m + 0.12 * g, -half + (2 * half * (i + 1)) / m - 0.12 * g]
        if (face === 'front' && i === 1) leaves(k, a, b, 0, h - 0.5 * g, 2, '#b8402c', lamp(S, o), { net: 'grid', paper: true })
        else if (face === 'front') screen(k, a + 0.05, b - 0.05, 0.6 * g, h - 0.6 * g, 'grid', '#4a6a52', lamp(S, o))
      }
      for (let i = 0; i <= m; i++) {
        const x = Math.min(half - 0.1 * g, Math.max(-half + 0.1 * g, -half + (2 * half * i) / m))
        k.round(x - 0.1 * g, x + 0.1 * g, 0, h, red, 0.5)
      }
      k.rect(-half, half, h - 0.42 * g, h - 0.24 * g, red, 0.4)
      k.rect(-half, half, 0, 0.14 * g, red, 0.4)
      if (face === 'front') rope(k, -half * 0.42, half * 0.42, h - 0.5 * g, 0.12 * g)
      faceOf(k, half, h, '#f2ecde')
    } })
    railing(S, hu + 0.5 * g, hw + 0.5 * g, floor, red, { gap: 1.5 * g, far: S.layer - 0.4, near: S.layer + 0.4, style: 'wood', high: 0.6 * g })
    S.layer += 0.3
    for (const s of [-1, 1]) S.beam([s * hu * 0.62, y, -hw - 1.35 * g], [s * hu * 0.62, top - 0.3 * g, -hw - 1.35 * g], 0.2 * g, red, 0.6)
    S.layer -= 0.3
    const n = Math.round(1.1 * g / 0.2)
    for (let i = 0; i < n; i++) S.box(-0.75 * g, 0.75 * g, y, floor - (i + 1) * (1.1 * g / (n + 0.5)), -hw - 0.7 * g - (i + 1) * 0.24, -hw - 0.7 * g - i * 0.24, '#a8764c', { thin: 0.5 })
    S.layer -= 0.2
  }
  const rise = 2.1 * g
  const plan: RoofPlan = { hu, hw, y: top, out: 1.35 * g, ends: 0.7 * g, rise, to: [hu, 0], gable: true, curve: 1.45, col: roof, ridge: '#5a4030', wood: '#8a5638', kind: 'thatch', crest: 'none' }
  const next = roofed(S, layer, plan, () => {
    walls()
    for (const s of [-1, 1]) S.add([s * hu, top, 0], () => {
      if (S.sees([s, 0, 0], [s * hu, top, 0])) S.sheetNow([[s * hu, top - 0.05, -hw], [s * hu, top - 0.05, hw], [s * hu, top + rise, 0]], '#f2ecde', 0.6, { snow: false })
    }, S.layer + 0.4)
  })
  // The ridge: logs laid across it, and the ends of the gable boards crossing over it.
  S.add([0, top + rise, 0], () => {
    const L = hu + 0.7 * g
    const v = top + rise
    S.beamNow([-L, v + 0.14, 0], [L, v + 0.14, 0], 0.42 * g, '#5a4030')
    for (let i = 0; i < 5; i++) S.beamNow([(-0.72 + i * 0.36) * L, v + 0.42 * g, -0.6 * g], [(-0.72 + i * 0.36) * L, v + 0.42 * g, 0.6 * g], 0.26 * g, '#8a6238')
    for (const s of [-1, 1]) for (const e of [-1, 1]) {
      S.beamNow([s * L, v - 0.4 * g, -e * 0.42 * g], [s * L, v + 1.2 * g, e * 0.72 * g], 0.2 * g, red)
      S.beamNow([s * L, v + 1.02 * g, e * 0.6 * g], [s * L, v + 1.2 * g, e * 0.72 * g], 0.22 * g, '#d8a93e')
    }
  }, 1000 - layer + 0.5)
  return next
}
/** A twisted straw rope with folded paper hanging from it. */
export function rope(k: Kit, a: number, b: number, v: number, thick: number): void {
  const pts = Array.from({ length: 9 }, (_, i): Pt => [a + ((b - a) * i) / 8, v - Math.sin((i / 8) * Math.PI) * (b - a) * 0.08])
  k.ln(pts, '#8a6e3c', thick * 1.3)
  k.ln(pts, '#d2b676', thick)
  for (const i of [2, 4, 6]) {
    const [x, y] = pts[i]
    const s = thick * 1.1
    k.shape([[x, y], [x + s, y - s * 0.6], [x + s * 0.2, y - s * 1.6], [x + s * 1.2, y - s * 2.4], [x + s * 0.3, y - s * 4], [x - s * 0.5, y - s * 3], [x + s * 0.3, y - s * 2.2], [x - s * 0.6, y - s * 1.3]], '#fbfaf4', 0.3)
  }
}

const japaneseShrine: Raise = (S, o) => {
  terrace(S, 4.2, 3.8, 0, 0.4, '#a8a092', { steps: 2 })
  shrineHall(S, 1, { ...o, y: 0.4, roof: o.roof })
}

/** White walls in ever smaller storeys on a great foot of stone, gables on its roofs and golden fish on its ridge. */
export function keep(S: Solid, layer: number, o: Grandly & { y: number }): number {
  const wall = o.wall ?? '#f3efe4'
  const roof = o.roof ?? one(S, ['#4a5560', '#3f4a52', '#4c6a62'])
  const floors = [[4.7, 3.9, 3.1], [3.8, 3, 2.8], [2.8, 2.1, 2.6]] as const
  let y = o.y
  floors.forEach(([hu, hw, high], i) => {
    const [y0, y1] = [y, y + high - 0.55]
    const walls = (): void => S.box(-hu, hu, y0 - 0.02, y1, -hw, hw, wall, { sits: true, on: (k, half, h, face) => {
      k.rect(-half, half, 0, h * 0.34, '#3f362f', 0.4)
      if (k.k > 9) lines(k, Array.from({ length: Math.round(half * 4) }, (_, j): Pt[] => [[-half + 0.25 + j * 0.5, 0], [-half + 0.25 + j * 0.5, h * 0.34]]), '#2c2520', 0.03)
      const m = Math.max(2, Math.round(half / 0.9))
      for (let j = 0; j < m; j++) {
        const u = -half + ((j + 0.5) * 2 * half) / m
        screen(k, u - 0.36, u + 0.36, h * 0.46, h * 0.82, 'slats', '#5a4a3c', lamp(S, o), { paper: i === 2 })
      }
      faceOf(k, half, h, wall)
    } })
    const col = { col: roof, ridge: shade(roof, 1.12), wood: '#e6dfd0' }
    if (i < 2) {
      const [nu, nw] = floors[i + 1]
      layer = roofed(S, layer, { ...col, hu, hw, y: y1, out: 0.95, rise: 0.55, to: [nu, nw], lift: 0.3, curve: 1.2 }, walls)
      // A gable set on the roof, front and back, or at the sides.
      for (const s of [-1, 1]) (i ? gableOn : gableOn)(S, i ? 'u' : 'w', s, { at: i ? hu + 0.35 : hw + 0.35, y: y1 + 0.05, half: i ? 1.35 : 1.9, rise: i ? 1.25 : 1.7, deep: i ? 1.2 : 1.3, roof, layer: 1000 - layer + 2.5 })
    } else layer = hallRoof(S, layer, { ...col, hu, hw, y: y1, out: 1, rise: 2.3, lift: 0.4, curve: 1.3, half: hu - 0.95, crest: 'fish', end: '#e9e3d6' }, () => {
      walls()
      railing(S, hu + 0.35, hw + 0.35, y0, '#6a4630', { far: S.layer - 0.3, near: S.layer + 0.3, style: 'wood', high: 0.6 })
    })
    y += high
  })
  return layer
}
/** A triangular gable standing on a roof, looking along u or w. */
function gableOn(S: Solid, way: 'u' | 'w', s: number, o: { at: number; y: number; half: number; rise: number; deep: number; roof: string; layer: number }): void {
  const p = (x: number, v: number, back = 0): P3 => (way === 'w' ? [x, o.y + v, s * (o.at - back)] : [s * (o.at - back), o.y + v, x])
  const n: P3 = way === 'w' ? [0, 0, s] : [s, 0, 0]
  S.add(p(0, 0), () => {
    if (!S.sees(n, p(0, 0))) return
    const { half, rise, deep } = o
    const curve = [1, 0.72, 0.45, 0.2, 0].map((x): [number, number] => [x * half, rise * (1 - x) ** 1.25])
    for (const e of [-1, 1]) {
      const m: P3 = way === 'w' ? [e * 0.7, 0.7, 0] : [0, 0.7, e * 0.7]
      if (S.sees(m, p(e * half * 0.5, rise * 0.4))) S.sheetNow([...curve.map(([x, v]) => p(e * x, v)), p(0, rise, deep), p(e * half * 0.4, rise * 0.35, deep)], o.roof, 0.6)
    }
    S.sheetNow([p(-half * 0.86, 0.02), ...[...curve].map(([x, v]) => p(-x * 0.84, v * 0.86)), ...[...curve].reverse().map(([x, v]) => p(x * 0.84, v * 0.86))], '#f3efe4', 0.6, { snow: false })
    for (const e of [-1, 1]) S.rodNow(curve.map(([x, v]) => p(e * x * 1.06, v + 0.05)), shade(o.roof, 0.86), 0.2)
    const k = S.k(p(0, 0))
    if (k > 7) S.lineNow([p(0, rise * 0.72), p(0, rise * 0.4)], '#c9973a', 0.16)
  }, o.layer)
}

const japaneseCastle: Raise = (S, o) => {
  stoneFoot(S, 6.4, 5.4, 4, 1.45, '#9a9286')
  keep(S, 1, { ...o, y: 4 })
}

const japanesePagoda: Raise = (S, o) => {
  const red = '#b8412c'
  terrace(S, 3.4, 3.4, 0, 0.6, '#b0a898', { steps: 1.8 })
  tiers(S, 1, { half: 2.15, n: 5, y: 0.6, high: 12.4, shrink: 0.72, out: 1.45, lift: 0.3, curve: 1.25, rise: 1.25, roof: o.roof ?? one(S, TILE), wood: red, wall: o.wall ?? '#f0e8d6', crest: 'none', on: (k, half, h, i, front) => {
    for (const x of [-1, -0.36, 0.36, 1]) {
      const u = x * (half - 0.1)
      k.round(u - 0.1, u + 0.1, 0, h, red, 0.5)
    }
    if (!i && front) leaves(k, -half * 0.3, half * 0.3, 0, h - 0.5, 2, '#6a3a26', lamp(S, o))
    else k.rect(-half * 0.28, half * 0.28, 0.12, h - 0.5, '#6a3a26', 0.4)
    for (const s of [-1, 1]) screen(k, Math.min(s * half * 0.42, s * half * 0.84), Math.max(s * half * 0.42, s * half * 0.84), 0.45, h - 0.55, 'slats', '#3e6a56', lamp(S, o))
    k.rect(-half, half, h - 0.42, h - 0.2, red, 0.4)
    if (i) k.rect(-half, half, 0, 0.16, red, 0.3)
  } })
  S.add([0, 13.4, 0], () => finial(S, 0, 0, 13.7, 3.2, '#8a7a4c', 8), 1090)
}

/** Three floors of lit windows and red rails, a great curtain over the door and a chimney that steams. */
const bathhouse: Raise = (S, o) => {
  const roof = o.roof ?? '#3f6a62'
  const red = '#b8412c'
  const wall = o.wall ?? '#e8d8b4'
  const on = evening(S) && o.lit
  terrace(S, 5.7, 3.7, 0, 0.35, '#a8a092')
  const floor = (hu: number, hw: number, y0: number, y1: number, i: number) => (): void => {
    S.box(-hu, hu, y0 - 0.02, y1, -hw, hw, wall, { sits: true, on: (k, half, h, face) => {
      const m = Math.max(3, Math.round((half * 2) / 1.35)) | 1
      const w = (2 * half) / m
      const front = face === 'front' && !i
      for (let j = 0; j < m; j++) {
        const [a, b] = [-half + j * w + 0.12, -half + (j + 1) * w - 0.12]
        if (front && Math.abs(j - (m - 1) / 2) < 1.5) continue
        screen(k, a, b, i ? 0.55 : 0.75, h - 0.55, 'shoji', red, o.lit && k.c.r() < 0.88, { paper: true, glow: 0.8 })
      }
      if (front) {
        k.rect(-1.5 * w, 1.5 * w, 0, h - 0.35, o.lit ? '#e0a050' : '#4a3426', 0.5)
        k.rect(-1.5 * w, 1.5 * w, 0, 0.12, red, 0.3)
        noren(k, -1.45 * w, 1.45 * w, h - 0.4, '#a8322c', 1)
        opening(k, -1.4 * w, 1.4 * w, 0.02, h - 0.5, true)
        if (o.lit) k.c.lights.push({ x: k.m(0, 1)[0], y: k.m(0, 1)[1], r: 2.4 * k.k, s: 0.6, color: '#ffc070' })
      }
      for (let j = 0; j <= m; j++) {
        const x = Math.min(half - 0.09, Math.max(-half + 0.09, -half + j * w))
        if (!front || Math.abs(x) > 1.4 * w) k.rect(x - 0.09, x + 0.09, 0, h, red, 0.4)
      }
      k.rect(-half, half, h - 0.42, h - 0.24, red, 0.4)
      faceOf(k, half, h, wall)
    } })
    if (i) railing(S, hu + 0.3, hw + 0.3, y0, red, { far: S.layer - 0.4, near: S.layer + 0.4, style: 'wood', high: 0.65 })
    for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) S.mark([nu * (hu + 0.4), y1 - 0.12, nw * (hw + 0.4)], [nu, 0, nw], (k) => {
      const half = nu ? hw : hu
      const m = Math.round(half * 1.2)
      for (let j = 0; j < m; j++) lampion(k, -half + ((j + 0.5) * 2 * half) / m, 0, 0.17, i % 2 ? '#d8c89a' : '#c8382c', on, { long: i % 2 === 1 })
    }, S.layer + 0.6)
  }
  const r = { col: roof, wood: red, ridge: shade(roof, 0.75) }
  let layer = roofed(S, 1, { ...r, hu: 5.1, hw: 3.1, y: 3.35, out: 0.9, rise: 0.5, to: [4.5, 2.6], lift: 0.4 }, floor(5.1, 3.1, 0.35, 3.35, 0))
  layer = roofed(S, layer, { ...r, hu: 4.5, hw: 2.6, y: 6.3, out: 0.85, rise: 0.5, to: [3.5, 2.1], lift: 0.4 }, floor(4.5, 2.6, 3.85, 6.3, 1))
  hallRoof(S, layer, { ...r, hu: 3.5, hw: 2.1, y: 9.1, out: 0.95, rise: 2.2, lift: 0.5, curve: 1.35, half: 2.5, crest: 'fish', end: '#8a3426' }, floor(3.5, 2.1, 6.8, 9.1, 2))
}

// ---------------------------------------------------------------- India

/** Bands of carving along a wall: mouldings, and a frieze of small shapes. */
const carved = (k: Kit, half: number, h: number, col: string): void => {
  for (const v of [0, 0.3, h - 0.55, h - 0.18]) k.rect(-half, half, v, v + 0.16, shade(col, 1.08), 0.35)
  if (k.k < 8) return
  const n = Math.max(3, Math.round(half * 3.2))
  for (let i = 0; i < n; i++) {
    const x = -half + ((i + 0.5) * 2 * half) / n
    k.oval(x, h - 0.32, 0.07, 0.09, shade(col, 0.72), 0.2)
  }
}
/** A hall with a stepped roof of stone slabs. */
export function mandapa(S: Solid, layer: number, o: { u?: number; w: number; hu: number; hw: number; y: number; high: number; col: string; on: () => boolean; steps?: number; open?: boolean }): void {
  const { hu, hw, y, high, col } = o
  const u = o.u ?? 0
  const top = y + high
  const was = S.layer
  roofed(S, layer, { u, w: o.w, hu, hw, y: top, out: 0.5, rise: 0.14, to: [hu, hw], curve: 1, col: shade(col, 1.1), kind: 'slab', wood: shade(col, 0.7) }, () => {
    S.box(u - hu, u + hu, y, top, o.w - hw, o.w + hw, col, { sits: true, on: (k, half, h, face) => {
      carved(k, half, h, col)
      const n = Math.max(1, Math.round(half / 0.85)) | 1
      for (let i = 0; i < n; i++) {
        const x = -half + ((i + 0.5) * 2 * half) / n
        const door = face === 'front' && i === (n - 1) / 2
        arched(k, x - (door ? 0.6 : 0.4), x + (door ? 0.6 : 0.4), door ? 0.05 : 0.7, h - 0.75, { frame: shade(col, 1.12), on: o.on(), scallops: 5, inside: '#3a2a26' })
      }
      faceOf(k, half, h, col)
    } })
  })
  const n = o.steps ?? 5
  // The steps of its roof, hidden by the walls from below.
  S.add([u, top, o.w], () => {
    for (let i = 0; i < n; i++) {
      const g = 1 - (i / n) * 0.82
      S.boxNow(u - hu * g, u + hu * g, top + 0.14 + i * 0.34, top + 0.14 + (i + 1) * 0.34, o.w - hw * g, o.w + hw * g, shade(col, i % 2 ? 1.1 : 0.98), { thin: 0.5, on: (k, half) => k.k > 9 && lines(k, [[[-half, 0.12], [half, 0.12]]], shade(col, 0.72), 0.05) })
    }
    const y2 = top + 0.14 + n * 0.34
    const r = Math.min(hu, hw) * 0.34
    S.turnedNow(u, o.w, [[r, y2], [r * 1.25, y2 + r * 0.4], [r * 0.8, y2 + r * 0.8]], shade(col, 1.08))
    S.turnedNow(u, o.w, [[0.1, y2 + r * 0.8], [0.26, y2 + r * 0.8 + 0.2], [0.08, y2 + r * 0.8 + 0.5], [0.02, y2 + r * 0.8 + 0.9]], '#d8a93e', { thin: 0.5 })
  }, layer + 0.5)
  S.layer = was
}
/** A long pennant on a pole. */
export function pennant(S: Solid, u: number, w: number, y: number, col: string): void {
  S.beamNow([u, y - 0.4, w], [u, y + 1.3, w], 0.07, '#8a6a3a', 0.4)
  const k = S.here([u, y + 1.25, w])
  k.shape([[0, 0], [1.5, -0.12], [1.1, -0.34], [1.5, -0.62], [0, -0.55]], col, 0.5)
}

const indianTemple: Raise = (S, o) => {
  const col = o.wall ?? one(S, ['#d2ab74', '#cf9468', '#d9c6a0'])
  const on = (): boolean => lamp(S, o)
  terrace(S, 4.6, 5.7, 0, 1, shade(col, 0.9), { steps: 2.4 })
  // The tower over the sanctuary, a hall before it and a porch: the furthest first.
  const parts: [number, (q: Solid) => void][] = [
    [2.7, (q) => {
      q.layer = 1
      q.box(-2.5, 2.5, 1, 4.2, 0.4, 5.2, col, { sits: true, on: (k, half, h) => {
        carved(k, half, h, col)
        arched(k, -0.55, 0.55, 0.8, h - 0.8, { frame: shade(col, 1.12), on: on(), scallops: 5, inside: '#3a2a26' })
        for (const s of [-1, 1]) k.rect(s * half * 0.66 - 0.28, s * half * 0.66 + 0.28, 0.8, h - 0.9, shade(col, 1.08), 0.4)
        faceOf(k, half, h, col)
      } })
      q.add([0, 8, 2.8], () => {
        shikhara(q, 0, 2.8, 2.35, 4.2, 8.6, o.roof ?? shade(col, 1.04))
        pennant(q, 0, 2.8, 14.2, '#e0752c')
      }, 0)
    }],
    [-1.6, (q) => mandapa(q, 1, { w: -1.6, hu: 2.9, hw: 1.95, y: 1, high: 3, col, on, steps: 5 })],
    [-4.4, (q) => mandapa(q, 1, { w: -4.3, hu: 1.6, hw: 0.9, y: 1, high: 2.5, col: shade(col, 1.05), on, steps: 3 })]
  ]
  parts.sort((a, b) => S.far([0, 2, b[0]]) - S.far([0, 2, a[0]])).forEach(([, draw], i) => {
    S.layer = i + 1
    S.part([0, 0, 0], 0, draw)
  })
}

/** A gate tower of ever smaller storeys, each crowded with painted figures. */
const gopuram: Raise = (S, o) => {
  const stone = o.wall ?? '#cdb48a'
  const paint = o.roof ? [o.roof, shade(o.roof, 1.2), shade(o.roof, 0.8)] : ['#c8553c', '#3f86a0', '#d8a63c', '#4f8a5e', '#c87a9a', '#7a62a0']
  terrace(S, 4.7, 2.9, 0, 0.4, shade(stone, 0.9), { steps: 2.2 })
  S.layer = 1
  S.box(-4.3, 4.3, 0.4, 5, -2.5, 2.5, stone, { sits: true, on: (k, half, h, face) => {
    carved(k, half, h, stone)
    if (face === 'front' || face === 'back') {
      k.rect(-1.25, 1.25, 0, 3.9, shade(stone, 1.12), 0.5)
      k.rect(-0.95, 0.95, 0, 3.6, lamp(S, o) ? '#e0a050' : '#2e2420', 0.5)
      if (k.k > 8) for (const s of [-1, 1]) for (let v = 0.2; v < 3.4; v += 0.42) k.oval(s * 1.1, v, 0.07, 0.07, '#d8a93e', 0.2)
      opening(k, -0.95, 0.95, 0.02, 3.6, true)
    }
    for (const s of [-1, 1]) for (const t of half > 3 ? [0.5, 0.82] : [0.45]) {
      const x = s * half * t
      k.rect(x - 0.1 - 0.35, x - 0.35 + 0.1, 0.5, h - 0.6, shade(stone, 1.1), 0.3)
      k.rect(x + 0.25, x + 0.45, 0.5, h - 0.6, shade(stone, 1.1), 0.3)
      arched(k, x - 0.2, x + 0.2, 1, 2.6, { frame: shade(stone, 1.06), on: false, inside: '#6a5038' })
    }
    faceOf(k, half, h, stone)
  } })
  const N = 6
  let y = 5
  for (let i = 0; i < N; i++) {
    const g = 1 - i * 0.105
    const [hu, hw, high] = [4 * g, 2.2 * g, 1.55 - i * 0.07]
    S.layer = 2 + i * 2
    S.box(-hu - 0.1, hu + 0.1, y, y + 0.2, -hw - 0.1, hw + 0.1, shade(stone, 1.12), { thin: 0.5, sits: true })
    S.layer += 1
    S.box(-hu, hu, y + 0.18, y + high, -hw, hw, mix(stone, paint[i % paint.length], 0.4), { sits: true, thin: 0.6, on: (k, half, h, face) => {
      const m = Math.max(3, Math.round(half * 2.1)) | 1
      const w = (2 * half) / m
      for (let j = 0; j < m; j++) {
        const x = -half + (j + 0.5) * w
        const mid = j === (m - 1) / 2 && (face === 'front' || face === 'back')
        const c1 = paint[(i + j * 2) % paint.length]
        if (mid) {
          k.rect(x - 0.42, x + 0.42, 0, h * 0.94, '#e8d2a0', 0.4)
          k.shape(pointed(x - 0.3, x + 0.3, 0, h * 0.8), '#33262a', 0.4)
          continue
        }
        if (j % 2) {
          // A little pavilion with its own domed roof.
          k.rect(x - w * 0.36, x + w * 0.36, 0, h * 0.62, c1, 0.4)
          k.shape([[x - w * 0.44, h * 0.62], [x - w * 0.3, h * 0.92], [x, h * 1.04], [x + w * 0.3, h * 0.92], [x + w * 0.44, h * 0.62]], shade(c1, 1.22), 0.4)
          if (k.k > 9) k.rect(x - w * 0.14, x + w * 0.14, 0, h * 0.42, '#33262a', 0.2)
        } else {
          // A carved figure standing in its niche.
          k.shape([[x - w * 0.2, 0], [x + w * 0.2, 0], [x + w * 0.16, h * 0.5], [x + w * 0.3, h * 0.66], [x + w * 0.12, h * 0.68], [x - w * 0.12, h * 0.68], [x - w * 0.3, h * 0.4], [x - w * 0.14, h * 0.5]], c1, 0.35)
          k.oval(x, h * 0.78, w * 0.12, h * 0.1, mix(c1, '#e8c898', 0.5), 0.3)
          if (k.k > 9) k.shape([[x - w * 0.1, h * 0.86], [x + w * 0.1, h * 0.86], [x, h * 1.02]], '#d8a93e', 0.2)
        }
      }
    } })
    y += high
  }
  S.layer = 20
  S.box(-1.9, 1.9, y, y + 0.28, -1.15, 1.15, shade(stone, 1.12), { thin: 0.5 })
  S.layer = 21
  S.vault(-1.75, 1.75, -0.95, 0.95, y + 0.28, 1.5, paint[2], { ribs: [0.44, shade(paint[2], 0.7)], full: 0.8, onEnd: (k) => k.oval(0, 0.6, 0.42, 0.42, paint[0], 0.5) })
  S.layer = 22
  for (let i = 0; i < 5; i++) S.turned(-1.4 + i * 0.7, 0, [[0.07, y + 1.74], [0.17, y + 1.9], [0.06, y + 2.1], [0.02, y + 2.5]], '#d8a93e', { thin: 0.5 })
  for (const s of [-1, 1]) S.rod([[s * 1.8, y + 0.6, 0], [s * 2.15, y + 1.2, 0], [s * 2.05, y + 1.9, 0]], paint[1], 0.16)
}

/** Walls full of arches under a white eave, with domes, balconies and little pavilions along the top. */
const indianPalace: Raise = (S, o) => {
  const wall = o.wall ?? one(S, ['#d98f78', '#e0b468', '#ecdfc4'])
  const dome = o.roof ?? one(S, ['#efe4cc', '#d8a93e', '#7fa592'])
  terrace(S, 8.9, 4.4, 0, 0.7, '#cdb998', { steps: 3 })
  const block = (q: Solid, hu: number, hw: number, floors: number, high: number, door: boolean): void => {
    let layer = 1
    for (let i = 0; i < floors; i++) {
      const [a, b] = [i * high, (i + 1) * high]
      layer = roofed(q, layer, { hu, hw, y: b, out: 0.45, rise: 0.12, to: [hu, hw], curve: 1, col: WHITE, kind: 'slab', wood: shade(WHITE, 0.75) }, () => q.box(-hu, hu, a, b, -hw, hw, wall, { sits: true, on: (k, half, h, face) => {
        k.rect(-half, half, h - 0.42, h - 0.18, WHITE, 0.3)
        if (k.k > 9) for (let x = -half + 0.3; x < half; x += 0.5) k.oval(x, h - 0.3, 0.06, 0.06, shade(wall, 0.72), 0.1)
        const m = Math.max(1, Math.round((half * 2) / 1.35)) | 1
        for (let j = 0; j < m; j++) {
          const x = -half + ((j + 0.5) * 2 * half) / m
          if (door && !i && face === 'front' && Math.abs(x) < 1.7) continue
          arched(k, x - 0.42, x + 0.42, i ? 0.5 : 0.35, h - 0.65, { frame: WHITE, on: lamp(S, o), scallops: 5, net: (i + j) % 2 ? shade(WHITE, 0.95) : undefined })
        }
        if (door && !i && face === 'front') {
          k.rect(-1.5, 1.5, 0, h - 0.1, WHITE, 0.5)
          arched(k, -1, 1, 0, h - 0.35, { frame: shade(wall, 0.9), on: false, door: '#6a3a26', scallops: 7 })
        }
        faceOf(k, half, h, wall)
      } }))
    }
    parapet(q, hu, hw, floors * high + 0.1, shade(wall, 1.06), WHITE, false, 1010)
    q.layer = 0
  }
  // The middle block, and the wings: one we see the outer side of stands before it.
  const wings = [-1, 1].sort((a, b) => S.far([b * 6, 2, 0]) - S.far([a * 6, 2, 0]))
  for (const s of wings) {
    S.layer = S.sees([s, 0, 0], [s * 3.8, 2, 0]) ? 30 : 10
    S.part([s * 5.9, 0.7, 0], 0, (q) => {
      block(q, 2.1, 2.7, 2, 2.6, false)
      q.part([0, 5.3, 0], 0, (t) => chhatri(t, 0.9, 2.8, { stone: WHITE, roof: dome, onion: true }))
    })
  }
  S.layer = 20
  S.part([0, 0.7, 0], 0, (q) => {
    block(q, 3.8, 3.3, 3, 2.55, true)
    q.add([0, 8.3, 0], () => {
      q.turnedNow(0, 0, [[1.75, 7.7], [1.75, 8.6]], shade(WHITE, 0.95), { lines: [[8.45, shade(WHITE, 0.7), 0.06]] })
      domed(q, 0, 0, 1.85, 8.5, dome, { onion: true, ribs: 9 })
    })
    for (const s of [-1, 1]) q.part([s * 2.9, 7.75, -2.4], 0, (t) => chhatri(t, 0.62, 2.3, { stone: WHITE, roof: dome }))
    for (const s of [-1.9, 1.9]) jharokha(q, s, 3.05, -3.3, { wall: mix(wall, WHITE, 0.4), white: WHITE, roof: dome, on: lamp(S, o), high: 2.05, half: 0.8 }, BEFORE_ROOFS + 5)
  })
  for (const s of wings) for (const e of [1, -1]) {
    const p: P3 = [s * 8.05, 0, e * 2.7]
    S.layer = S.far(p) > S.far([s * 5.9, 0, 0]) ? 0.7 : 1080
    S.part([p[0], 0.7, p[2]], 0, (q) => {
      manySided(q, 8, 0.72, 0, 6.2, shade(wall, 1.05), (k, half, h) => {
        for (const v of [1, 3.4]) arched(k, -half * 0.5, half * 0.5, v, v + 1.2, { frame: WHITE, on: false })
        for (const v of [2.6, 5.7]) k.rect(-half, half, v, v + 0.18, WHITE, 0.3)
        void h
      })
      q.layer = 1
      manySided(q, 8, 0.95, 6.2, 6.4, WHITE)
      q.layer = 2
      q.add([0, 6.4, 0], () => domed(q, 0, 0, 0.78, 6.4, dome, { onion: true }))
    })
  }
}

/** White marble: a great pointed arch in every side, one swelling dome, and four slender towers at the corners of its platform. */
const mausoleum: Raise = (S, o) => {
  const stone = o.wall ?? '#f1ebdf'
  const pale = shade(stone, 0.86)
  const inlay = '#8a7a6a'
  const [HU, HW] = [8.2, 6.1]
  terrace(S, HU, HW, 0, 1.2, pale, { steps: 2.4 })
  railing(S, HU - 0.1, HW - 0.1, 1.2, stone, { gap: 2.6, far: 0.2, near: 900, style: 'jali', high: 0.55 })
  const minaret = (q: Solid): void => {
    q.tube([0, 0, 0], [0, 9.6, 0], 0.62, 0.42, stone, { thin: 0.7 })
    q.layer = 1
    for (const v of [3.1, 6.3, 9.5]) q.turned(0, 0, [[0.46, v - 0.2], [0.84, v], [0.84, v + 0.26]], stone, { thin: 0.6 })
    q.layer = 2
    for (let i = 0; i < 6; i++) q.beam([Math.cos(i) * 0.46, 9.75, Math.sin(i * 1.047) * 0.46], [Math.cos(i * 1.047) * 0.46, 10.6, Math.sin(i * 1.047) * 0.46], 0.09, stone, 0.4)
    q.layer = 3
    q.turned(0, 0, [[0.62, 10.55], [0.62, 10.66]], stone, { thin: 0.5 })
    q.layer = 4
    q.add([0, 10.7, 0], () => domed(q, 0, 0, 0.52, 10.66, o.roof ?? stone, { onion: true, ribs: 4 }))
  }
  for (const [u, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const p: P3 = [u * (HU - 0.9), 1.2, w * (HW - 0.9)]
    S.layer = S.far(p) > S.far([0, 1.2, 0]) ? 0.4 : 1050
    S.part(p, 0, minaret)
  }
  const [half, y0, y1] = [4, 1.2, 7.2]
  S.layer = 2
  S.add([0, 9, 0], () => {
    S.turnedNow(0, 0, [[2.15, y1 - 0.2], [2.15, y1 + 1.2]], stone, { lines: [[y1 + 1, inlay, 0.07], [y1 + 0.35, inlay, 0.05]] })
    domed(S, 0, 0, 2.4, y1 + 1.1, o.roof ?? stone, { onion: true, ribs: 11 })
  })
  S.layer = 2.4
  for (const [u, w] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) S.part([u * 2.75, y1, w * 2.75], 0, (q) => chhatri(q, 0.8, 2.6, { stone, roof: o.roof ?? stone, onion: true }))
  S.layer = 3
  S.box(-half, half, y0, y1, -half, half, stone, { sits: true, on: (k, h2, h) => {
    const night = evening(S)
    const small = (u: number, v: number): void => {
      k.rect(u - 0.62, u + 0.62, v, v + 2.3, pale, 0.4)
      arched(k, u - 0.44, u + 0.44, v + 0.12, v + 1.95, { frame: stone, on: lamp(S, o) && night, inside: '#8f8a8a', net: '#e6dfd2' })
    }
    for (const s of [-1, 1]) for (const v of [0.35, 3.05]) small(s * 2.9, v)
    // The great arch stands a little higher than the wall beside it.
    k.rect(-1.95, 1.95, 0, h + 0.7, stone, 0.6)
    lines(k, [[[-1.7, 0.1], [-1.7, h + 0.45], [1.7, h + 0.45], [1.7, 0.1]]], inlay, 0.1)
    k.shape(pointed(-1.35, 1.35, 0, h - 0.15), '#a39d9a', 0.6)
    k.dark(pointed(-1.35, 1.35, 0, h - 0.15), 0.25)
    arched(k, -0.62, 0.62, 0, 2.7, { frame: stone, on: lamp(S, o), inside: '#5a5254' })
    lines(k, [[[-half, h - 0.2], [-2, h - 0.2]], [[2, h - 0.2], [half, h - 0.2]]], inlay, 0.08)
    if (k.k > 9) for (const s of [-1, 1]) for (const v of [h - 0.4, h - 0.9]) k.oval(s * 1.32, v, 0.14, 0.14, mix('#b8604a', stone, 0.4), 0.2)
    k.snow(-h2, h2, h, 0.1)
    faceOf(k, h2, h, stone)
  } })
}

/** A great white mound with a railing round it, a carved gateway before it and a spire of discs. */
const stupa: Raise = (S, o) => {
  const white = o.wall ?? '#ece4d2'
  const gold = o.roof ?? '#d0a040'
  const rail = '#c9a878'
  S.turned(0, 0, [[5.4, 0], [5.4, 1.5]], shade(white, 0.92), { lines: [[1.3, shade(white, 0.7), 0.08], [0.5, shade(white, 0.76), 0.05]] })
  S.layer = 1
  S.turned(0, 0, [[4.75, 1.5], [4.7, 2.4], [4.3, 3.7], [3.5, 4.9], [2.4, 5.7], [1.2, 6.1], [0.9, 6.15]], S.c.snow ? mix(white, '#f4f7fd', 0.7) : white, { after: (k) => {
    if (k.k < 8) return
    // Garlands painted along the swell of the dome.
    lines(k, [Array.from({ length: 41 }, (_, i): Pt => [-4.1 + i * 0.205, 3.35 - Math.abs(Math.sin(i * 0.471)) * 0.42])], shade(gold, 0.95), 0.09)
  } })
  S.layer = 2
  S.box(-0.9, 0.9, 6.05, 7.2, -0.9, 0.9, shade(white, 0.98), { on: (k, half, h) => {
    k.rect(-half, half, h - 0.22, h, gold, 0.4)
    lines(k, [-0.6, -0.2, 0.2, 0.6].map((x): Pt[] => [[x, 0], [x, h - 0.22]]), shade(white, 0.7), 0.05)
  } })
  S.layer = 3
  S.add([0, 7.2, 0], () => {
    for (let i = 0; i < 9; i++) {
      const [r, v] = [0.78 - i * 0.075, 7.25 + i * 0.32]
      S.turnedNow(0, 0, [[r * 0.8, v], [r, v + 0.1], [r * 0.85, v + 0.26]], gold, { thin: 0.5 })
    }
    S.turnedNow(0, 0, [[0.08, 10.1], [0.24, 10.3], [0.06, 10.6], [0.02, 11.2]], '#e0b850', { thin: 0.5 })
  })
  // The stone fence round it, the near half over all else.
  const N = 28
  for (let i = 0; i < N; i++) {
    const at = (j: number): [number, number] => [Math.sin((j / N) * 2 * Math.PI) * 6.2, -Math.cos((j / N) * 2 * Math.PI) * 6.2]
    const [[u0, w0], [u1, w1]] = [at(i), at(i + 1)]
    const near = S.far([u0, 0, w0]) < S.far([0, 0, 0])
    if (i === 0 || i === N - 1) continue
    S.beam([u0, 0, w0], [u0, 1.35, w0], 0.2, rail, 0.5, near ? 6 : -1)
    for (const v of [0.45, 0.85]) S.beam([u0, v, w0], [u1, v, w1], 0.16, shade(rail, 0.95), 0.4, near ? 5.8 : -1.2)
    S.beam([u0, 1.35, w0], [u1, 1.35, w1], 0.2, rail, 0.5, near ? 6.1 : -0.9)
  }
  S.layer = S.sees([0, 0, -1], [0, 1, -6.2]) ? 7 : -2
  S.part([0, 0, -6.2], 0, (q) => torana(q, { half: 1.35, high: 5, col: rail }))
}

/** A gateway of carved stone: two posts and three curling beams. */
export function torana(S: Solid, o: { half: number; high: number; col: string }): void {
  const { half, high, col } = o
  for (const s of [-1, 1]) S.box(s * half - 0.24, s * half + 0.24, 0, high * 0.94, -0.24, 0.24, col, { on: (k, h2, h) => {
    if (k.k < 8) return
    for (let v = 0.5; v < h - 0.4; v += 0.62) {
      k.rect(-h2 * 0.72, h2 * 0.72, v, v + 0.46, shade(col, 0.88), 0.2)
      k.oval(0, v + 0.23, 0.1, 0.14, shade(col, 1.16), 0.2)
    }
  } })
  S.layer += 1
  for (const [i, v] of [0.62, 0.78, 0.94].entries()) {
    const y = high * v
    const L = half * 1.75
    const e = (x: number): number => 0.16 * Math.abs(x) ** 2.4
    const xs = Array.from({ length: 13 }, (_, j) => (j / 12) * 2 - 1)
    for (const w of [0.16, -0.16]) S.sheet([...xs.map((x): P3 => [x * L, y + e(x), w]), ...[...xs].reverse().map((x): P3 => [x * L, y + e(x) + 0.36, w])], shade(col, w < 0 ? 1.04 : 0.85), 0.7, { snow: false, layer: S.layer + (S.sees([0, 0, -1], [0, y, 0]) === w < 0 ? 0.5 : 0) })
    for (const s of [-1, 1]) S.mark([s * L * 0.93, y + 0.32, -0.18], [0, 0, -1], (k) => {
      k.oval(0, 0, 0.27, 0.27, shade(col, 1.08), 0.5)
      k.oval(0, 0, 0.13, 0.13, shade(col, 0.82), 0.3)
    }, S.layer + 0.7)
    S.mark([0, y, -0.18], [0, 0, -1], (k) => {
      if (k.k > 8) for (let x = -L * 0.72; x <= L * 0.73; x += 0.4) k.oval(x, 0.2, 0.12, 0.11, shade(col, 0.82), 0.2)
    }, S.layer + 0.7)
    if (i < 2) for (const x of [-0.5, 0, 0.5]) S.beam([x * half, y + 0.36, 0], [x * half, high * [0.78, 0.94][i], 0], 0.14, col, 0.4, S.layer + 0.2)
  }
  S.add([0, high, 0], () => {
    S.turnedNow(0, 0, [[0.16, high * 0.94 + 0.36], [0.32, high * 0.94 + 0.6], [0.3, high * 0.94 + 0.86], [0.04, high * 0.94 + 1.1]], shade(col, 1.12), { thin: 0.5 })
    for (const s of [-1, 1]) S.turnedNow(s * half, 0, [[0.14, high * 0.94 + 0.4], [0.2, high * 0.94 + 0.7], [0.02, high * 0.94 + 0.95]], shade(col, 1.12), { thin: 0.5 })
  }, S.layer + 1)
}

const PLAIN: Record<string, Raise> = {
  'chinese temple': chineseTemple,
  'chinese palace': chinesePalace,
  'chinese pagoda': chinesePagoda,
  'chinese teahouse': teahouse,
  'japanese temple': japaneseTemple,
  'japanese shrine': japaneseShrine,
  'japanese castle': japaneseCastle,
  'japanese pagoda': japanesePagoda,
  'japanese bathhouse': bathhouse,
  'indian temple': indianTemple,
  'indian gopuram': gopuram,
  'indian palace': indianPalace,
  'indian mausoleum': mausoleum,
  'indian stupa': stupa
}

/** One of them: the middle of its front at x, z before it is turned about its middle, `mid` further off. */
export function eastGreat(c: Ctx, p: CardPart, x: number, z: number, lit: boolean, turn = 0, mid = 0): void {
  const g = greatOf(p.style) as Great
  const S = solid(c, x, z + mid, turn, { Y: g.floats })
  if (g.floats) FLOAT.rock(S, g)
  const name = `${g.kind} ${g.name}`
  // The marvels are looked up here: their file and this one need each other.
  ;(PLAIN[name] ?? FABLES[name])(S, { wall: p.color, roof: p.color2, lit })
  S.done()
  if (g.floats) FLOAT.mist(S, g)
}
