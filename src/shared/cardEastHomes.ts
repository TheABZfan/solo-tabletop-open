import { clamp, mix, shade, type Ctx, type Pt } from './cardDraw'
import { BEFORE_ROOFS, OVER_ALL, arched, brackets, columns, domed, evening, faceOf, hallRoof, leaves, lines, opening, pane, railing, roofed, screen, terrace, type Net, type RoofPlan } from './cardEastDraw'
import type { EastKind } from './cardEast'
import type { Home } from './cardHome'
import { solid, type P3, type Solid } from './cardSolid'
import type { FarWindow, HousePlan } from './cardStreet'
import type { Kit } from './cardKit'
import type { CardWealth } from './places'

/**
 * Houses and towers of the east (2026-12-27), whole ones that can be seen from any side: the same painter does a house that
 * stands by itself, one along a street and one across its far end. Two ways of building in each land, and a poor one, so that
 * a street has some variety: Chinese shop houses with red lacquer and white houses between stepped walls, Japanese town houses
 * of dark lattice and thatched farmhouses, Indian houses with balconies under little domes.
 */

type Span = [number, number]
const Q = Math.PI / 2
const GROUND = 3.1
export const RED = '#a5342a'
export const JADE: [string, string] = ['#2f7a68', '#2f5f96']

export interface EastHouse {
  kind: EastKind
  /** Half its front and half its depth, and how high its walls are. */
  hu: number
  hw: number
  h: number
  wall: string
  roof: string
  lit: boolean
  wealth: CardWealth
  /** The middle of its door, in metres right of the middle of its front. */
  door?: number
  windows: FarWindow[]
  /** What hangs in front of its upper windows. */
  busy: Span[]
  /** Houses stand close on both sides of it. */
  row?: boolean
}

const lampsIn = (S: Solid, o: { lit: boolean }): boolean => o.lit && S.c.r() < 0.62
/** Which windows of a row are free of what hangs there. */
const free = (o: EastHouse, a: number, b: number): boolean => !o.busy.some(([p, q]) => a - 0.15 < q && b + 0.15 > p)
const bays = (long: number, each: number): number => Math.max(2, Math.round(long / each))

export function eastHouse(S: Solid, o: EastHouse): void {
  const v = S.c.r()
  if (o.kind === 'chinese') return v < (o.wealth === 'rich' ? 0.8 : o.wealth === 'poor' ? 0.25 : 0.5) ? lacquered(S, o) : whitewashed(S, o)
  if (o.kind === 'japanese') return v < (o.wealth === 'poor' ? 0.6 : o.wealth === 'rich' ? 0 : o.row ? 0.16 : 0.42) ? thatched(S, o) : townHouse(S, o)
  return haveli(S, o)
}

/** The windows of the ground floor that are not the front's: one or two to a side. */
const others = (half: number): number[] => (half > 2.4 ? [-half * 0.5, half * 0.5] : half > 1.1 ? [0] : [])

// ---------------------------------------------------------------- China

/** Red columns, lattice doors, painted beams and a tiled roof over each floor. */
function lacquered(S: Solid, o: EastHouse): void {
  const { hu, hw, h, wealth } = o
  const poor = wealth === 'poor'
  const col = poor ? '#7a5238' : S.c.r() < 0.75 ? RED : '#7c3a26'
  const green = S.c.r() < 0.5 ? '#3e6a58' : shade(col, 0.86)
  const net: Net = S.c.r() < 0.5 ? 'steps' : S.c.r() < 0.5 ? 'ice' : 'grid'
  const n = bays(2 * hu, 1.9)
  const tall = h > 4.6
  const top = tall ? GROUND : h
  if (!o.row) terrace(S, hu + 0.35, hw + 0.35, 0, 0.18, '#b4ab9a')
  const post = (k: Kit, half: number, v0: number, v1: number, keep: Span[], each = 1.9): void => {
    const m = bays(2 * half, each)
    for (let i = 0; i <= m; i++) {
      const x = clamp(-half + (2 * half * i) / m, -half + 0.12, half - 0.12)
      if (!keep.some(([a, b]) => x + 0.12 > a && x - 0.12 < b)) k.round(x - 0.12, x + 0.12, v0, v1, col, 0.6)
    }
  }
  const low = (): void => S.box(-hu, hu, 0, top, -hw, hw, o.wall, { on: (k, half, high, face) => {
    k.rect(-half, half, 0, 0.42, '#a09888', 0.5)
    if (face === 'front') {
      const keep: Span[] = []
      if (o.door !== undefined) {
        keep.push([o.door - 0.72, o.door + 0.72])
        leaves(k, o.door - 0.62, o.door + 0.62, 0.05, 2.25, 2, col, lampsIn(S, o), { net, paper: true })
      }
      for (const w of o.windows) {
        keep.push([w.u - 0.72, w.u + 0.72])
        k.rect(w.u - 0.68, w.u + 0.68, 0.42, 0.98, shade(green, 0.9), 0.5)
        screen(k, w.u - 0.6, w.u + 0.6, 1.05, 2.25, net, green, w.asked ? (w.lit ?? o.lit) : lampsIn(S, o), { paper: true })
      }
      post(k, half, 0.1, high - 0.5, keep)
    } else for (const u of face === 'back' ? others(half) : half > 2.6 ? [0] : []) screen(k, u - 0.5, u + 0.5, 1.2, 2.1, net, green, lampsIn(S, o), { paper: true })
    if (!poor) brackets(k, half, high, { beam: col, paint: JADE, high: 0.56 })
    faceOf(k, half, high, o.wall)
  } })
  const roof = { col: o.roof, ridge: shade(o.roof, 0.78), wood: shade(col, 0.8) }
  let layer = 1
  if (tall) {
    const [iu, iw] = [hu - (o.row ? 0 : 0.35), hw - 0.35]
    layer = roofed(S, layer, { ...roof, hu, hw, y: top, out: 0.75, ends: o.row ? 0.02 : 0.75, rise: 0.42, to: [iu, iw], lift: o.row ? 0 : 0.35 }, low)
    const mid = h > 8.6 ? 5.9 : h
    const upper = (y0: number, y1: number, first: boolean) => (): void => {
      S.box(-iu, iu, y0, y1, -iw, iw, o.wall, { sits: true, on: (k, half, high, face) => {
        const m = bays(2 * half, 1.5)
        const w = (2 * half) / m
        const v0 = first ? 0.62 : 0.5
        for (let i = 0; i < m; i++) {
          const x = -half + (i + 0.5) * w
          if (face === 'front' ? !free(o, x - w * 0.36, x + w * 0.36) : i % 2 === 1) continue
          screen(k, x - w * 0.36, x + w * 0.36, v0 + 0.45, Math.min(high - 0.7, v0 + 1.75), net, green, lampsIn(S, o), { paper: true })
        }
        post(k, half, face === 'front' ? v0 : 0, high - 0.45, [], 1.5)
        if (!poor) brackets(k, half, high, { beam: col, paint: JADE, high: 0.52 })
        faceOf(k, half, high, o.wall)
      } })
      if (first && !poor) railing(S, iu, iw + 0.18, y0 + 0.35, col, { far: S.layer - 0.5, near: S.layer + 0.5, high: 0.7, style: 'wood', front: true })
    }
    if (mid < h) layer = roofed(S, layer, { ...roof, hu: iu, hw: iw, y: mid, out: 0.65, ends: o.row ? 0.02 : 0.65, rise: 0.36, to: [iu, iw - 0.02], lift: o.row ? 0 : 0.3 }, upper(top, mid, true))
    topRoof(S, layer, o, { ...roof, hu: iu, hw: iw, y: h }, upper(mid < h ? mid : top, h, mid === h))
  } else topRoof(S, layer, o, { ...roof, hu, hw, y: h }, low)
  lanterns(S, o, top, n)
}

/** Red lanterns by the door of a house that is doing well. */
function lanterns(S: Solid, o: EastHouse, top: number, n: number): void {
  if (o.wealth === 'poor' || o.door === undefined || n < 2 || S.c.r() < 0.35) return
  if (!S.sees([0, 0, -1], [0, 0, -o.hw])) return
  for (const s of [-1, 1]) {
    const u = o.door + s * 1.02
    if (Math.abs(u) > o.hu - 0.1 || !free(o, u - 0.2, u + 0.2)) continue
    S.put([u, 0, -o.hw - 0.5], (k) => lampionAt(k, 0, top - 0.32, evening(S) && o.lit), 90)
  }
}
const lampionAt = (k: Kit, u: number, v: number, on: boolean): void => {
  k.ln([[u, v], [u, v + 0.2]], '#3a2a20', 0.025)
  k.oval(u, v - 0.26, 0.24, 0.22, on ? '#f07a4a' : '#c2382c', 0.6)
  k.rect(u - 0.1, u + 0.1, v - 0.07, v, '#d8a93e', 0.3)
  k.rect(u - 0.1, u + 0.1, v - 0.52, v - 0.46, '#d8a93e', 0.3)
  k.ln([[u, v - 0.52], [u, v - 0.72]], '#d8a93e', 0.045)
  if (on) k.c.lights.push({ x: k.m(u, v - 0.26)[0], y: k.m(u, v - 0.26)[1], r: 1.5 * k.k, s: 0.6, color: '#ffb060' })
}

function topRoof(S: Solid, layer: number, o: EastHouse, r: Omit<RoofPlan, 'out' | 'rise' | 'to'>, walls: () => void): number {
  const rise = Math.min(2.7, r.hw * 0.8)
  if (o.row || o.wealth === 'poor') return roofed(S, layer, { ...r, out: 0.85, ends: o.row ? 0.06 : 0.45, rise, to: [r.hu, 0], gable: true, lift: 0, crest: o.row ? 'scroll' : 'horns' }, () => gabled(S, r, rise, o, walls))
  return hallRoof(S, layer, { ...r, out: 0.95, rise: rise + 0.3, lift: 0.6, curve: 1.4, half: r.hu - Math.min(1.5, r.hw * 0.5), crest: 'horns', end: o.wealth === 'rich' ? '#8a2f26' : undefined }, walls)
}
/** The walls of a house with its gable ends built up to the ridge. */
function gabled(S: Solid, r: { hu: number; hw: number; y: number }, rise: number, o: { wall: string; row?: boolean }, walls: () => void): void {
  walls()
  for (const s of [-1, 1]) {
    const p: P3 = [s * r.hu, r.y, 0]
    S.add(p, () => {
      if (!S.sees([s, 0, 0], p)) return
      const k = S.face(p, [0, 0, s], [0, 1, 0], [s, 0, 0])
      k.shape([[-r.hw, 0], [r.hw, 0], [r.hw * 0.45, rise * 0.48], [0, rise], [-r.hw * 0.45, rise * 0.48]], o.wall, 0.6)
      k.oval(0, rise * 0.38, 0.22, 0.22, shade(o.wall, 0.5), 0.5)
    }, S.layer + 0.2)
  }
}

/** White walls, small windows under hoods of tile, and end walls that climb over the roof in steps. */
function whitewashed(S: Solid, o: EastHouse): void {
  const { hu, hw, h, wealth } = o
  const wall = wealth === 'poor' ? o.wall : mix(o.wall, '#f4f0e6', 0.62)
  const dark = shade(o.roof, 0.9)
  const wood = wealth === 'rich' ? RED : '#6a4a34'
  const net: Net = S.c.r() < 0.5 ? 'ice' : 'grid'
  const hood = (k: Kit, a: number, b: number, v: number): void => {
    k.shape([[a - 0.2, v], [b + 0.2, v], [b + 0.08, v + 0.26], [a - 0.08, v + 0.26]], o.roof, 0.6)
    if (k.k > 9) lines(k, Array.from({ length: Math.round((b - a + 0.4) / 0.16) }, (_, i): Pt[] => [[a - 0.12 + i * 0.16, v + 0.02], [a - 0.08 + i * 0.155, v + 0.24]]), shade(o.roof, 0.6), 0.03)
    k.rect(a - 0.26, b + 0.26, v - 0.05, v + 0.03, dark, 0.4)
  }
  const small = (k: Kit, u: number, v: number, on: boolean, big = false): void => {
    const [w, g] = big ? [0.5, 1.2] : [0.34, 0.75]
    k.rect(u - w - 0.1, u + w + 0.1, v - 0.1, v + g + 0.08, '#8f8a82', 0.4)
    screen(k, u - w, u + w, v, v + g, net, wood, on, { paper: big })
    hood(k, u - w, u + w, v + g + 0.14)
  }
  const walls = (): void => S.box(-hu, hu, 0, h, -hw, hw, wall, { on: (k, half, high, face) => {
    k.rect(-half, half, 0, 0.5, '#8f8a82', 0.5)
    // Rain has drawn grey streaks down the plaster.
    for (let i = 0; i < half * 2.4; i++) {
      const [x, g] = [(k.c.r() * 2 - 1) * (half - 0.2), 0.4 + k.c.r() * 1.4]
      k.dark([[x - 0.12, high], [x + 0.14, high], [x + 0.05, high - g], [x - 0.03, high - g * 0.8]], 0.07)
    }
    const m = bays(2 * half, 2.6)
    if (face === 'front') {
      if (o.door !== undefined) {
        const d = o.door
        k.rect(d - 0.86, d + 0.86, 0, 2.62, '#a7a198', 0.6)
        k.rect(d - 0.7, d + 0.7, 2.28, 2.52, '#8a8478', 0.4)
        leaves(k, d - 0.55, d + 0.55, 0.05, 2.14, 2, wood, lampsIn(S, o), { net, paper: true })
        hood(k, d - 0.86, d + 0.86, 2.68)
      }
      for (const w of o.windows) small(k, w.u, 1.15, w.asked ? (w.lit ?? o.lit) : lampsIn(S, o), true)
    } else for (const u of others(half)) small(k, u, 1.5, lampsIn(S, o))
    if (high > 4.6)
      for (let i = 0; i < m; i++) {
        const u = -half + ((i + 0.5) * 2 * half) / m
        if (face !== 'front' || free(o, u - 0.5, u + 0.5)) small(k, u, GROUND + 0.95, lampsIn(S, o), face === 'front' && wealth !== 'poor')
        if (high > 8.6 && face === 'front' && free(o, u - 0.5, u + 0.5)) small(k, u, 6.8, lampsIn(S, o))
      }
    faceOf(k, half, high, wall)
  } })
  const rise = Math.min(1.7, hw * 0.55)
  const steps = [[hw + 0.32, h + 0.35], [hw * 0.66, h + rise * 0.62 + 0.3], [hw * 0.3, h + rise + 0.55]] as const
  roofed(S, 1, { hu: hu - 0.12, hw, y: h, out: 0.5, ends: -0.04, rise, to: [hu, 0], gable: true, col: o.roof, crest: 'none' }, walls)
  for (const s of [-1, 1]) {
    const near = S.sees([s, 0, 0], [s * hu, h, 0])
    const was = S.layer
    S.layer = near ? 1050 : 0.5
    const [u0, u1] = [s * hu - 0.16, s * hu + 0.16]
    S.add([s * hu, h, 0], () => {
      for (const [b, y] of steps) {
        S.boxNow(u0, u1, h - 0.3, y, -b, b, wall, { thin: 0.6 })
        for (const e of S.world([0, 0, -1])[2] < S.world([0, 0, 1])[2] ? [1, -1] : [-1, 1]) {
          S.boxNow(u0 - 0.12, u1 + 0.12, y, y + 0.2, e > 0 ? b * 0.4 : -b - 0.16, e > 0 ? b + 0.16 : -b * 0.4, dark, { thin: 0.5 })
          S.rodNow([[s * hu, y + 0.16, e * (b - 0.1)], [s * hu, y + 0.22, e * (b + 0.12)], [s * hu, y + 0.45, e * (b + 0.32)]], dark, 0.1)
        }
      }
    })
    S.layer = was
  }
}

// ---------------------------------------------------------------- Japan

const NOREN = ['#2e4468', '#7a2e2c', '#3e5a48', '#54406a', '#8a5a2c']
/** Short curtains over a doorway. */
export function noren(k: Kit, a: number, b: number, v: number, col: string, drop = 0.62): void {
  k.beam([a - 0.1, v], [b + 0.1, v], 0.05, '#5a3d28', 0.4)
  const n = Math.max(2, Math.round((b - a) / 0.42))
  for (let i = 0; i < n; i++) {
    const [p, q] = [a + ((b - a) * i) / n + 0.02, a + ((b - a) * (i + 1)) / n - 0.02]
    k.shape([[p, v], [q, v], [q - 0.01, v - drop + 0.03], [(p + q) / 2, v - drop - 0.02], [p + 0.02, v - drop + 0.02]], col, 0.5)
  }
  if (k.k > 12) k.oval((a + b) / 2, v - drop * 0.48, drop * 0.24, drop * 0.24, '#efe8d8', 0.2)
}
/** Upright boards, dark with age. */
const boards = (k: Kit, half: number, v0: number, v1: number, col: string): void => {
  k.rect(-half, half, v0, v1, col, 0.5)
  const every = Math.max(0.24, 4 / k.k)
  if (k.k > 7) lines(k, Array.from({ length: Math.floor((2 * half) / every) }, (_, i): Pt[] => [[-half + (i + 1) * every, v0], [-half + (i + 1) * every, v1]]), shade(col, 0.68), 0.025)
}
/** Plaster between dark posts. */
const framed = (k: Kit, half: number, v0: number, v1: number, wood: string, each: number): void => {
  const m = bays(2 * half, each)
  for (let i = 0; i <= m; i++) {
    const x = clamp(-half + (2 * half * i) / m, -half + 0.08, half - 0.08)
    k.rect(x - 0.08, x + 0.08, v0, v1, wood, 0.4)
  }
  for (const v of [v0, v1 - 0.14]) k.rect(-half, half, v, v + 0.14, wood, 0.4)
}

/** Dark lattice below, plaster and paper windows above, a tiled roof over each floor. */
function townHouse(S: Solid, o: EastHouse): void {
  const { hu, hw, h, wealth } = o
  const wood = wealth === 'rich' ? '#4a3024' : ['#5c402c', '#4e3a2c', '#6a4a30'][Math.floor(S.c.r() * 3)]
  const cloth = NOREN[Math.floor(S.c.r() * NOREN.length)]
  const slits = S.c.r() < 0.4
  const tall = h > 4.6
  const top = tall ? 2.95 : h
  const low = (): void => S.box(-hu, hu, 0, top, -hw, hw, o.wall, { on: (k, half, high, face) => {
    k.rect(-half, half, 0, 0.2, '#8f887a', 0.4)
    if (face === 'front') {
      boards(k, half, 0.2, high, wood)
      if (o.door !== undefined) {
        const d = o.door
        const on = lampsIn(S, o)
        screen(k, d - 0.72, d + 0.72, 0.08, 2.12, 'slats', shade(wood, 0.8), on, { paper: true, door: true })
        k.rect(d - 0.04, d + 0.04, 0.08, 2.12, shade(wood, 0.7), 0.4)
        if (wealth !== 'poor') noren(k, d - 0.72, d + 0.72, 2.16, cloth)
      }
      for (const w of o.windows) screen(k, w.u - 0.68, w.u + 0.68, 0.72, 2.05, 'slats', shade(wood, 0.82), w.asked ? (w.lit ?? o.lit) : lampsIn(S, o), { paper: true })
      k.rect(-half, half, high - 0.24, high - 0.06, shade(wood, 0.8), 0.4)
    } else {
      framed(k, half, 1.25, high, wood, 1.9)
      boards(k, half, 0.2, 1.3, shade(wood, 0.86))
      for (const u of others(half).slice(0, face === 'back' ? 2 : 1)) screen(k, u - 0.5, u + 0.5, 1.5, 2.3, 'shoji', wood, lampsIn(S, o), { paper: true })
    }
    faceOf(k, half, high, o.wall)
  } })
  const roof = { col: o.roof, ridge: shade(o.roof, 0.82), wood: shade(wood, 1.1) }
  if (!tall) {
    top2(S, 1, o, { ...roof, hu, hw, y: h }, low)
    return
  }
  const [iu, iw] = [hu - (o.row ? 0 : 0.4), hw - 0.4]
  let layer = roofed(S, 1, { ...roof, hu, hw, y: top, out: 0.8, ends: o.row ? 0.02 : 0.6, rise: 0.46, curve: 1.05, to: [iu, iw], lift: o.row ? 0 : 0.1 }, low)
  const upper = (y0: number, y1: number): (() => void) => () => S.box(-iu, iu, y0, y1, -iw, iw, o.wall, { sits: true, on: (k, half, high, face) => {
    framed(k, half, 0.3, high, wood, 1.9)
    const m = bays(2 * half, 1.9)
    for (let i = 0; i < m; i++) {
      const u = -half + ((i + 0.5) * 2 * half) / m
      if (face === 'front' ? !free(o, u - 0.6, u + 0.6) : i % 2 === 1) continue
      const g = Math.min(high - 0.4, 2)
      if (slits && face === 'front') {
        // Thick plaster, with slits to look out of.
        k.rect(u - 0.62, u + 0.62, 0.95, g, shade(o.wall, 0.9), 0.5)
        const on = lampsIn(S, o)
        for (let j = 0; j < 5; j++) k.rect(u - 0.5 + j * 0.22, u - 0.4 + j * 0.22, 1.05, g - 0.1, pane(k, on), 0.3)
        opening(k, u - 0.55, u + 0.55, 1, g)
      } else {
        screen(k, u - 0.64, u + 0.64, 0.85, g, 'shoji', wood, lampsIn(S, o), { paper: true })
        if (face === 'front') {
          k.rect(u - 0.8, u + 0.8, 1.2, 1.28, wood, 0.4)
          lines(k, Array.from({ length: 6 }, (_, j): Pt[] => [[u - 0.75 + j * 0.3, 0.72], [u - 0.75 + j * 0.3, 1.2]]), wood, 0.05)
        }
      }
    }
    faceOf(k, half, high, o.wall)
  } })
  if (h > 8.6) layer = roofed(S, layer, { ...roof, hu: iu, hw: iw, y: 5.9, out: 0.6, ends: o.row ? 0.02 : 0.5, rise: 0.36, curve: 1.05, to: [iu, iw - 0.02], lift: o.row ? 0 : 0.1 }, upper(top, 5.9))
  layer = top2(S, layer, o, { ...roof, hu: iu, hw: iw, y: h }, upper(h > 8.6 ? 5.9 : top, h))
  // A long paper lantern, and at an inn a second one.
  if (wealth !== 'poor' && o.door !== undefined && S.c.r() < 0.55 && S.sees([0, 0, -1], [0, 0, -hw])) {
    const u = o.door + (o.door > 0 ? -1 : 1) * 1.0
    if (free(o, u - 0.2, u + 0.2) && Math.abs(u) < hu - 0.1) S.put([u, 0, -hw - 0.55], (k) => {
      const on = evening(S) && o.lit
      k.oval(0, 2.15, 0.17, 0.36, on ? '#ffd890' : '#ece2cc', 0.6)
      if (k.k > 12) lines(k, [1.95, 2.08, 2.22, 2.35].map((v): Pt[] => [[-0.16, v], [0, v - 0.02], [0.16, v]]), '#a8987a', 0.015)
      for (const v of [1.77, 2.5]) k.rect(-0.1, 0.1, v - 0.03, v + 0.03, '#2a2220', 0.3)
      k.ln([[0, 2.5], [0, 2.75]], '#2a2220', 0.02)
      if (on) k.c.lights.push({ x: k.m(0, 2.15)[0], y: k.m(0, 2.15)[1], r: 1.5 * k.k, s: 0.6, color: '#ffcf80' })
    }, OVER_ALL)
  }
}
function top2(S: Solid, layer: number, o: EastHouse, r: Omit<RoofPlan, 'out' | 'rise' | 'to'>, walls: () => void): number {
  const rise = Math.min(2.5, r.hw * 0.72)
  if (o.row || S.c.r() < 0.35) return roofed(S, layer, { ...r, out: 0.8, ends: o.row ? 0.06 : 0.6, rise, curve: 1.1, to: [r.hu, 0], gable: true, crest: 'scroll' }, () => gabled(S, r, rise, o, walls))
  return hallRoof(S, layer, { ...r, out: 0.95, rise: rise + 0.2, lift: 0.18, curve: 1.15, half: r.hu - Math.min(1.3, r.hw * 0.42), crest: 'scroll' }, walls)
}

/** A farmhouse: paper screens and a veranda under a great roof of thatch. */
function thatched(S: Solid, o: EastHouse): void {
  const { hu, hw } = o
  const wood = '#6a4c32'
  const h = 2.75
  const straw = o.wealth === 'poor' ? '#8f7f58' : '#a08a58'
  const walls = (): void => {
    S.box(-hu, hu, 0, h, -hw, hw, o.wall, { on: (k, half, high, face) => {
      k.rect(-half, half, 0, 0.45, shade(wood, 0.6), 0.4)
      framed(k, half, 0.45, high, wood, 1.8)
      if (face === 'front') {
        const m = bays(2 * half, 1.8)
        const w = (2 * half) / m
        const taken: Span[] = []
        if (o.door !== undefined) {
          taken.push([o.door - 0.7, o.door + 0.7])
          screen(k, o.door - 0.62, o.door + 0.62, 0.12, 2.1, 'shoji', shade(wood, 0.8), lampsIn(S, o), { paper: true, door: true })
        }
        for (const q of o.windows) {
          taken.push([q.u - 0.75, q.u + 0.75])
          screen(k, q.u - 0.66, q.u + 0.66, 0.55, 2.1, 'shoji', shade(wood, 0.8), q.asked ? (q.lit ?? o.lit) : lampsIn(S, o), { paper: true })
        }
        for (let i = 0; i < m; i++) {
          const [a, b] = [-half + i * w + 0.14, -half + (i + 1) * w - 0.14]
          if (!taken.some(([p, q]) => a < q && b > p)) screen(k, a, b, 0.55, 2.1, 'shoji', shade(wood, 0.8), lampsIn(S, o), { paper: true })
        }
      } else {
        boards(k, half, 0.45, 1.4, shade(wood, 0.9))
        for (const u of others(half)) screen(k, u - 0.45, u + 0.45, 1.55, 2.2, 'slats', wood, lampsIn(S, o), { paper: true })
      }
      faceOf(k, half, high, o.wall)
    } })
    if (!o.row) {
      // The veranda along its front.
      const was = S.layer
      S.layer = S.sees([0, 0, -1], [0, 0, -hw]) ? was + 0.4 : 0.4
      S.box(-hu, hu, 0.38, 0.5, -hw - 0.95, -hw, shade(wood, 1.25), { thin: 0.6 })
      for (const u of [-hu + 0.2, hu - 0.2]) S.beam([u, 0, -hw - 0.85], [u, h, -hw - 0.85], 0.14, wood)
      S.layer = was
    }
  }
  const rise = Math.min(4.2, hw * 1.25 + 0.4)
  if (o.row) roofed(S, 1, { hu, hw, y: h, out: 0.75, ends: 0.08, rise, curve: 0.96, to: [hu, 0], gable: true, col: straw, kind: 'thatch', wood }, () => gabled(S, o.row ? { hu, hw, y: h } : { hu, hw, y: h }, rise, o, walls))
  else hallRoof(S, 1, { hu, hw, y: h, out: 1.05, rise, curve: 0.96, cut: 0.72, half: Math.max(0.9, hu - hw * 0.72), col: straw, kind: 'thatch', wood, end: '#5a4430' }, walls)
}

// ---------------------------------------------------------------- India

/** Plaster in a strong colour, pointed arches, stone eaves over every floor, and a balcony under a little dome. */
function haveli(S: Solid, o: EastHouse): void {
  const { hu, hw, h, wealth, wall } = o
  const [poor, rich] = [wealth === 'poor', wealth === 'rich']
  const white = poor ? shade(wall, 1.16) : '#f3ead6'
  const roll = S.c.r()
  const door = ['#4a6a86', '#7a4426', '#3e6a56', '#8a3a30'][Math.floor(S.c.r() * 4)]
  const shut = ['#5a86a0', '#4e7a5c', '#a4583a'][Math.floor(S.c.r() * 3)]
  const floors: Span[] = h <= 4.6 ? [[0, h]] : h > 8.6 ? [[0, GROUND], [GROUND, 5.9], [5.9, h]] : [[0, GROUND], [GROUND, h]]
  const balcony = !poor && floors.length > 1 && hu > 1.5 && free(o, -0.95, 0.95)
  if (!o.row) terrace(S, hu + 0.3, hw + 0.3, 0, 0.16, '#c0b094')
  const window = (k: Kit, u: number, v: number, high: number, on: boolean, plain: boolean): void => {
    if (poor || plain) {
      k.rect(u - 0.52, u + 0.52, v - 0.08, v + high + 0.1, white, 0.4)
      arched(k, u - 0.38, u + 0.38, v, v + high, { frame: white, on, net: on ? undefined : '#7a5a40' })
    } else {
      arched(k, u - 0.4, u + 0.4, v, v + high, { frame: white, on, scallops: rich ? 5 : 0, net: roll > 0.5 ? white : undefined })
      if (roll <= 0.5) for (const s of [-1, 1]) {
        const [a, b] = [u + s * 0.44, u + s * 0.82]
        k.rect(Math.min(a, b), Math.max(a, b), v, v + high * 0.8, shut, 0.5)
        if (k.k > 12) lines(k, [0.2, 0.4, 0.6, 0.8].map((t): Pt[] => [[a, v + high * 0.8 * t], [b, v + high * 0.8 * t]]), shade(shut, 0.7), 0.025)
      }
    }
  }
  let layer = 1
  let roof = 1
  floors.forEach(([y0, y1], i) => {
    const last = i === floors.length - 1
    roof = layer + 0.5
    const walls = (): void => S.box(-hu, hu, y0, y1, -hw, hw, wall, { sits: true, on: (k, half, high, face) => {
      const front = face === 'front'
      if (!i) k.rect(-half, half, 0, 0.45, poor ? shade(wall, 0.8) : mix(wall, '#8a5a40', 0.4), 0.4)
      // Painted bands, and a row of flowers in the plaster.
      k.rect(-half, half, high - 0.34, high - 0.12, white, 0.3)
      if (k.k > 10 && !poor) for (let x = -half + 0.25; x < half - 0.1; x += 0.42) k.oval(x, high - 0.23, 0.07, 0.07, mix(wall, '#8a3020', 0.5), 0.2)
      for (const s of [-1, 1]) if (!poor) k.rect(s > 0 ? half - 0.24 : -half, s > 0 ? half : -half + 0.24, i ? 0 : 0.45, high - 0.34, shade(wall, 1.12), 0.3)
      if (!i) {
        if (front && o.door !== undefined) {
          const d = o.door
          k.rect(d - 0.95, d + 0.95, 0, 2.66, white, 0.5)
          k.rect(d - 0.8, d + 0.8, 0, 2.54, mix(door, white, 0.45), 0.4)
          arched(k, d - 0.55, d + 0.55, 0.04, 2.2, { frame: white, on: false, door, scallops: poor ? 0 : 5 })
          if (!poor && k.k > 9) for (const s of [-1, 1]) k.oval(d + s * 0.68, 1.5, 0.08, 0.16, '#d8a93e', 0.3)
        }
        if (front) for (const w of o.windows) window(k, w.u, 1.05, 1.25, w.asked ? (w.lit ?? o.lit) : lampsIn(S, o), false)
        else for (const u of others(half)) window(k, u, 1.15, 1.1, lampsIn(S, o), true)
      } else {
        const m = bays(2 * half, 1.75)
        for (let j = 0; j < m; j++) {
          const u = -half + ((j + 0.5) * 2 * half) / m
          if (front && (!free(o, u - 0.55, u + 0.55) || (balcony && i === 1 && Math.abs(u) < 1.55))) continue
          if (!front && j % 2) continue
          window(k, u, 0.75, Math.min(1.35, high - 1.35), lampsIn(S, o), !front)
        }
      }
      if (poor && !i && k.k > 9) for (let x = -half + 0.3; x < half - 0.2; x += 0.3) if (!front || o.door === undefined || Math.abs(x - o.door) > 1.05) k.oval(x, 0.6, 0.045, 0.045, '#f3ead6', 0.1)
      faceOf(k, half, high, wall)
    } })
    if (poor && last) {
      const was = S.layer
      S.layer = layer + 1
      walls()
      // The ends of the roof beams.
      for (const w of [-1, 1]) if (S.sees([0, 0, w], [0, y1, w * hw])) for (let x = -hu + 0.4; x < hu; x += 0.7) S.beam([x, y1 - 0.5, w * hw], [x, y1 - 0.5, w * (hw + 0.28)], 0.13, '#6a4a30', 0.5, layer + 1.5)
      S.layer = was
      layer += 3
    } else {
      const out = last ? 0.75 : 0.62
      layer = roofed(S, layer, { hu, hw, y: y1 + 0.1, out, ends: o.row ? 0.02 : out, rise: 0.12, to: [hu, hw], curve: 1, col: white, kind: 'slab', wood: shade(white, 0.8) }, walls)
    }
  })
  if (balcony) jharokha(S, 0, floors[1][0] + 0.42, -hw, { wall: mix(wall, white, 0.35), white, roof: rich ? '#d8a93e' : o.roof, on: lampsIn(S, o), high: Math.min(2.35, floors[1][1] - floors[1][0] - 0.75) }, BEFORE_ROOFS)
  const y = h + (poor ? 0 : 0.22)
  // What stands on the roof is hidden by the walls from anyone close by.
  S.layer = roof
  if (!poor && !o.row && (rich || roll > 0.55)) for (const s of rich ? [-1, 1] : [1]) S.part([s * (hu - 1), y, hw - 1.1], 0, (q) => chhatri(q, 0.72, 2.6, { stone: white, roof: rich ? '#efe2c4' : o.roof }))
  else if (o.row && roll > 0.72 && !poor) S.part([0, y, 0.3], 0, (q) => chhatri(q, 0.75, 2.5, { stone: white, roof: o.roof }))
  parapet(S, hu, hw, y, poor ? wall : shade(wall, 1.05), white, poor, BEFORE_ROOFS)
}

/** The wall round a flat roof, its top cut in round-headed teeth. Only the sides toward us. */
export function parapet(S: Solid, hu: number, hw: number, y: number, col: string, trim: string, plain: boolean, layer: number, at: [number, number] = [0, 0]): void {
  for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const p: P3 = [at[0] + nu * hu, y, at[1] + nw * hw]
    S.add(p, () => {
      if (!S.sees([nu, 0, nw], p)) return
      const k = S.face(p, [-nw, 0, nu], [0, 1, 0], [nu, 0, nw])
      const half = nu ? hw : hu
      if (plain) {
        k.rect(-half, half, 0, 0.5, col, 0.6)
        return k.snow(-half, half, 0.5, 0.1)
      }
      const n = Math.max(3, Math.round((half * 2) / 0.62))
      const w = (2 * half) / n
      const top: Pt[] = []
      for (let i = 0; i < n; i++) {
        const a = -half + i * w
        for (const [x, v] of [[0.06, 0.3], [0.06, 0.52], [0.2, 0.68], [0.4, 0.74], [0.5, 0.88], [0.6, 0.74], [0.8, 0.68], [0.94, 0.52], [0.94, 0.3]] as const) top.push([a + x * w, v])
      }
      k.shape([[-half, 0], ...top, [half, 0]], col, 0.6)
      k.rect(-half, half, 0, 0.14, trim, 0.4)
      if (k.k > 12) for (let i = 0; i < n; i++) k.oval(-half + (i + 0.5) * w, 0.5, 0.07, 0.1, shade(col, 0.6), 0.3)
      k.snow(-half, half, 0.62, 0.12)
    }, layer)
  }
}

/** A little domed roof on four pillars. */
export function chhatri(S: Solid, r: number, high: number, o: { stone: string; roof: string; base?: number; onion?: boolean }): void {
  const top = high - r * 1.15
  S.box(-r - 0.12, r + 0.12, 0, o.base ?? 0.22, -r - 0.12, r + 0.12, o.stone, { sits: true })
  S.layer = 1
  const thick = Math.max(0.12, r * 0.2)
  columns(S, [[-r + 0.08, r - 0.08], [r - 0.08, r - 0.08], [-r + 0.08, -r + 0.08], [r - 0.08, -r + 0.08]], o.base ?? 0.22, top, thick, o.stone, o.stone)
  S.layer = 2
  // The arches between them.
  for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) S.mark([nu * (r - 0.04), top, nw * (r - 0.04)], [nu, 0, nw], (k) => {
    const h = r * 0.6
    k.shape([[-r + 0.1, 0], [-r + 0.1, -h], [-r * 0.6, -h * 0.5], [0, -h * 0.12], [r * 0.6, -h * 0.5], [r - 0.1, -h], [r - 0.1, 0]], shade(o.stone, 0.95), 0.5)
  })
  S.layer = 0
  roofed(S, 10, { hu: r, hw: r, y: top + 0.06, out: r * 0.45, rise: 0.1, to: [r, r], curve: 1, col: o.stone, kind: 'slab', wood: shade(o.stone, 0.75) }, () => undefined)
  S.add([0, top, 0], () => domed(S, 0, 0, r * 0.98, top + 0.14, o.roof, { onion: o.onion, tall: 0.95 }), 11)
}

/** A window that stands out over the street on brackets, under a roof of its own; its foot is at v on the wall at w. */
export function jharokha(S: Solid, u: number, v: number, w: number, o: { wall: string; white: string; roof: string; on: boolean; high?: number; half?: number }, layer: number): void {
  const [half, high, deep] = [o.half ?? 0.95, o.high ?? 2.3, 0.62]
  const at: P3 = [u, v, w]
  S.add(at, () => {
    if (!S.sees([0, 0, -1], at) && S.sees([0, 0, 1], at)) return
    // Its brackets.
    for (const s of [-0.75, 0, 0.75]) S.beamNow([u + s * half, v - 0.55, w], [u + s * half, v - 0.02, w - deep * 0.85], 0.16, o.white, 0.5)
    const low = high * 0.32
    const top = high * 0.74
    const bay = (k: Kit, h2: number, n: number): void => {
      k.rect(-h2, h2, 0, low, o.wall, 0.4)
      if (k.k > 9) lines(k, Array.from({ length: n * 3 }, (_, i): Pt[] => {
        const x = -h2 + ((i + 0.5) * 2 * h2) / (n * 3)
        return [[x, 0.1], [x, low - 0.1]]
      }), shade(o.wall, 0.7), 0.04)
      for (let i = 0; i < n; i++) {
        const [a, b] = [-h2 + (2 * h2 * i) / n + 0.05, -h2 + (2 * h2 * (i + 1)) / n - 0.05]
        arched(k, a + 0.06, b - 0.06, low + 0.04, top - 0.1, { frame: o.white, on: o.on && (i === Math.floor(n / 2) || n === 1), scallops: 3 })
      }
    }
    S.boxNow(u - half, u + half, v, v + top, w - deep, w, o.white, { thin: 0.6, on: (k, h2, _, face) => (face === 'front' ? bay(k, h2, 3) : face !== 'back' && bay(k, h2, 1)) })
    const [y, e] = [v + top, 0.22]
    S.sheetNow([[u - half - e, y - 0.12, w - deep - e], [u + half + e, y - 0.12, w - deep - e], [u + half, y + 0.1, w - deep + 0.05], [u - half, y + 0.1, w - deep + 0.05]], o.white, 0.6)
    for (const s of [-1, 1]) if (S.sees([s, 0, 0], [u + s * half, y, w])) S.sheetNow([[u + s * (half + e), y - 0.12, w - deep - e], [u + s * (half + e), y - 0.12, w], [u + s * half, y + 0.1, w], [u + s * half, y + 0.1, w - deep + 0.05]], o.white, 0.6)
    // A bowed roof, higher in the middle.
    const bow = Array.from({ length: 11 }, (_, i): P3 => [u + half * (1 - i / 5), y + 0.06 + Math.sin((i / 10) * Math.PI) ** 0.7 * high * 0.24, w - deep * 0.6])
    S.sheetNow(bow, o.roof, 0.7)
    S.turnedNow(u, w - deep * 0.6, [[0.05, y + high * 0.28], [0.12, y + high * 0.33], [0.02, y + high * 0.45]], '#d8a93e', { thin: 0.5 })
  }, layer)
}

// ---------------------------------------------------------------- towers

export interface Tiers {
  half: number
  n: number
  /** Where the first floor stands, and the height of all the storeys. */
  y: number
  high: number
  /** What is left of its width at the top. */
  shrink: number
  out: number
  lift: number
  rise?: number
  roof: string
  ridge?: string
  wood?: string
  curve?: number
  wall: string
  tip?: number
  crest?: RoofPlan['crest']
  /** Paints a wall of storey `i`. */
  on: (k: Kit, half: number, high: number, i: number, front: boolean) => void
  /** Added to storey `i`: a railing, lanterns. */
  more?: (i: number, half: number, y0: number, y1: number, layer: number) => void
}
/** Storeys of ever smaller size one on another, each under its own roof. Returns the next free layer. */
export function tiers(S: Solid, from: number, o: Tiers): number {
  const each = o.high / o.n
  const half = (i: number): number => o.half * (1 - (1 - o.shrink) * (i / Math.max(1, o.n - 1)))
  let layer = from
  for (let i = 0; i < o.n; i++) {
    const [h0, h1] = [half(i), i < o.n - 1 ? half(i + 1) : 0]
    const [y0, y1] = [o.y + i * each, o.y + (i + 1) * each]
    const last = i === o.n - 1
    const wall = (): void => {
      S.box(-h0, h0, y0 - 0.02, y1 - each * 0.2, -h0, h0, o.wall, { sits: true, on: (k, half2, high, face) => {
        o.on(k, half2, high, i, face === 'front')
        faceOf(k, half2, high, o.wall)
      } })
      o.more?.(i, h0, y0, y1 - each * 0.2, S.layer)
    }
    layer = roofed(S, layer, { hu: h0, hw: h0, y: y1 - each * 0.2, out: o.out * (0.7 + 0.3 * (h0 / o.half)), rise: last ? (o.rise ?? h0 * 1.1) : each * 0.26, to: last ? [0, 0] : [h1, h1], lift: o.lift, curve: o.curve ?? 1.3, col: o.roof, ridge: o.ridge, wood: o.wood, crest: last ? (o.crest ?? 'ball') : 'none' }, wall)
  }
  return layer
}

/** A foot of great stones that leans in as it rises. */
export function stoneFoot(S: Solid, hu: number, hw: number, y: number, inset: number, col = '#8f887c', at: [number, number] = [0, 0]): void {
  for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const long = nu ? hw : hu
    const deep = nu ? hu : hw
    const p = (s: number, t: number): P3 => {
      const [d, l] = [deep - inset * t ** 0.7, long - inset * t ** 0.7]
      return [at[0] + nu * d - nw * s * l, y * t, at[1] + nw * d + nu * s * l]
    }
    S.add([at[0] + nu * deep, y / 2, at[1] + nw * deep], () => {
      if (!S.sees([nu, 0.2, nw], p(0, 0.5))) return
      const T = [0, 0.2, 0.5, 0.75, 1]
      const lit = S.lit([nu, 0.25, nw])
      S.sheetNow([...T.map((t) => p(-1, t)), ...[...T].reverse().map((t) => p(1, t))], shade(col, lit * 0.98), 0.8, { lit: 1 / lit, snow: false })
      const k = S.k(p(0, 0.5))
      if (k < 6) return
      const rows = Math.max(2, Math.round(y / Math.max(0.55, 7 / k)))
      for (let r = 0; r < rows; r++) {
        const [t0, t1] = [r / rows, (r + 1) / rows]
        if (r) S.lineNow([p(-1, t0), p(0, t0 + 0.01), p(1, t0)], shade(col, 0.62), 0.04)
        const m = Math.round(long * 1.5)
        for (let i = 0; i < m; i++) {
          const s = ((i + (r % 2 ? 0.25 : 0.7) + (S.c.r() - 0.5) * 0.3) / m) * 2 - 1
          if (Math.abs(s) < 0.97) S.lineNow([p(s, t0), p(s + (S.c.r() - 0.5) * 0.05, t1)], shade(col, 0.62), 0.04)
        }
      }
    })
  }
}

/** A tower of a town or a farmstead, on a foot some four metres wide. */
export function eastTower(S: Solid, o: { kind: EastKind; half: number; h: number; wall: string; roof: string; lit: boolean; door: boolean }): void {
  const lamp = (): boolean => o.lit && S.c.r() < 0.6
  if (o.kind === 'chinese') {
    S.layer = 0
    terrace(S, o.half + 0.4, o.half + 0.4, 0, 0.3, '#b0a898')
    const n = Math.max(3, Math.round(o.h / 3))
    tiers(S, 1, { half: o.half, n, y: 0.3, high: o.h - 0.3, shrink: 0.7, out: 0.75, lift: 0.45, roof: o.roof, wood: RED, wall: o.wall, on: (k, half, high, i, front) => {
      for (const s of [-1, 1]) k.round(s * half - (s > 0 ? 0.2 : 0), s * half + (s < 0 ? 0.2 : 0), 0, high, RED, 0.5)
      if (!i && front && o.door) leaves(k, -0.6, 0.6, 0, 2, 2, RED, lamp())
      else k.c.r() < 0.9 && arched(k, -0.42, 0.42, 0.5, Math.min(1.7, high - 0.5), { frame: shade(o.wall, 0.8), on: lamp(), net: RED })
      brackets(k, half, high, { beam: RED, paint: JADE, high: 0.4, every: 0.9 })
    } })
    return
  }
  if (o.kind === 'japanese') {
    const foot = Math.min(3.2, o.h * 0.25)
    S.layer = 0
    stoneFoot(S, o.half + 0.5, o.half + 0.5, foot, 0.6)
    const n = Math.max(2, Math.round((o.h - foot) / 3.6))
    tiers(S, 1, { half: o.half - 0.1, n, y: foot, high: o.h - foot, shrink: 0.68, out: 0.8, lift: 0.22, curve: 1.15, roof: o.roof, wall: mix(o.wall, '#f4f1e8', 0.6), crest: 'ball', on: (k, half, high, i) => {
      boards(k, half, 0, high * 0.36, '#4a3a30')
      k.rect(-half, half, high * 0.36, high * 0.42, '#3a2c24', 0.3)
      for (const u of i ? [-half * 0.45, half * 0.45] : [0]) screen(k, u - 0.34, u + 0.34, high * 0.5, high * 0.82, 'slats', '#4a3a30', lamp())
    } })
    return
  }
  const white = '#f3ead6'
  S.layer = 0
  terrace(S, o.half + 0.35, o.half + 0.35, 0, 0.35, '#c0b094')
  const n = Math.max(3, Math.round(o.h / 3.6))
  const top = o.h - 1.2
  let layer = 1
  for (let i = 0; i < n; i++) {
    const [y0, y1, half] = [0.35 + ((top - 0.35) * i) / n, 0.35 + ((top - 0.35) * (i + 1)) / n, o.half * (1 - 0.07 * i)]
    layer = roofed(S, layer, { hu: half, hw: half, y: y1, out: 0.5, rise: 0.12, to: [half, half], curve: 1, col: white, kind: 'slab', wood: shade(white, 0.75) }, () => S.box(-half, half, y0, y1, -half, half, o.wall, { sits: true, on: (k, h2, high, face) => {
      k.rect(-h2, h2, high - 0.4, high - 0.16, white, 0.3)
      for (const s of [-1, 1]) k.rect(s > 0 ? h2 - 0.26 : -h2, s > 0 ? h2 : -h2 + 0.26, 0, high - 0.4, shade(o.wall, 1.12), 0.3)
      if (!i && face === 'front' && o.door) arched(k, -0.55, 0.55, 0, 2.2, { frame: white, on: false, door: '#6a4026', scallops: 5 })
      else for (const u of i === n - 1 ? [-0.62, 0.62] : [0]) arched(k, u - 0.42, u + 0.42, 0.8, Math.min(2.3, high - 0.8), { frame: white, on: lamp(), scallops: 5, net: white })
      faceOf(k, h2, high, o.wall)
    } }))
  }
  const half = o.half * (1 - 0.07 * (n - 1))
  S.layer = layer - 1.5
  S.part([0, top + 0.12, 0], 0, (q) => chhatri(q, half * 0.62, half * 1.9, { stone: white, roof: o.roof }))
  parapet(S, half, half, top + 0.12, shade(o.wall, 1.05), white, false, BEFORE_ROOFS)
}

// ---------------------------------------------------------------- the three places a house stands

/** Free-standing, seen from any side. */
export function eastHome(c: Ctx, o: Home, kind: EastKind): void {
  const S = solid(c, o.X, o.z, o.turn)
  if (['flat', 'battlement', 'cone', 'dome'].includes(o.style)) eastTower(S, { kind, half: o.wide / 2, h: o.high, wall: o.wall, roof: o.roof, lit: o.lit, door: true })
  else {
    // The gable end to the front: the same house, turned about.
    const [hu, hw] = [o.wide / 2, o.deep / 2]
    const at = hu * 0.58
    eastHouse(S, { kind, hu, hw, h: o.high, wall: o.wall, roof: o.roof, lit: o.lit, wealth: o.wealth, door: 0, windows: [-at, at].map((u) => ({ u })), busy: [] })
    if (o.flue) o.flue(o.X, o.high + 1.6, o.z)
  }
  S.done()
}

/** Across the far end of a street, its front from x0 to x1 at distance z. */
export function eastFront(c: Ctx, x0: number, x1: number, z: number, h: number, kind: EastKind, wall: string, roof: string, o: { lit: boolean; door: boolean; deep: number; wealth: CardWealth; windows?: FarWindow[]; busy?: Span[]; tower?: boolean; flue?: (x: number, y: number, z: number) => void }): void {
  const [xm, hu] = [(x0 + x1) / 2, (x1 - x0) / 2]
  const S = solid(c, xm, z + o.deep / 2)
  if (o.tower) eastTower(S, { kind, half: Math.min(hu, 2.2), h, wall, roof, lit: o.lit, door: o.door })
  else {
    const spot = hu > 2.2 ? [-hu * 0.6, hu * 0.6] : []
    eastHouse(S, { kind, hu: hu - 0.04, hw: o.deep / 2, h, wall, roof, lit: o.lit, wealth: o.wealth, row: true, ...(o.door ? { door: 0 } : {}), windows: (o.windows ?? spot.map((u) => ({ u: xm + u }))).map((w) => ({ ...w, u: w.u - xm })), busy: (o.busy ?? []).map(([a, b]): Span => [a - xm, b - xm]) })
  }
  o.flue?.(xm, h + 1.4, z + o.deep / 2)
  S.done()
}

/** Along a street: its front is the wall at X. */
export function eastSide(c: Ctx, X: number, plan: HousePlan, kind: EastKind, wealth: CardWealth, lamps: boolean, busy: Span[], asked: { u: number; lit?: boolean }[]): void {
  const { sign, z0, z1, h } = plan
  const [mid, half, deep] = [(z0 + z1) / 2, (z1 - z0) / 2, 5]
  const S = solid(c, X + (sign * deep) / 2, mid, -sign * Q)
  const own = (z: number): number => (z - mid) * -sign
  const span = ([a, b]: Span): Span => (sign > 0 ? [own(b), own(a)] : [own(a), own(b)])
  const lit = c.time === 'night' || c.time === 'dusk' || lamps
  const windows: FarWindow[] = [...(plan.window ? [{ u: own(plan.window.at + 0.475) }] : []), ...asked.map((w) => ({ u: own(w.u), asked: true, ...(w.lit === undefined ? {} : { lit: w.lit }) }))]
  const o: EastHouse = { kind, hu: half - 0.03, hw: deep / 2, h, wall: plan.wall, roof: plan.roof, lit, wealth, row: true, ...(plan.door === undefined ? {} : { door: own(plan.door + 0.55) }), windows, busy: busy.map(span) }
  if (h > 12) eastTower(S, { kind, half: Math.min(half, 2.4), h, wall: plan.wall, roof: plan.roof, lit, door: true })
  else eastHouse(S, o)
  S.done()
}
