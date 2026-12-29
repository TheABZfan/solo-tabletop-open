import { CARD_H, CARD_W, P, clamp, f, mix, moves, raw, rng, shade, type Camera, type Ctx, type Pt } from '../cardDraw'
import { blob, sunSide } from '../cardRich'
import type { Box } from '../cardSpace'
import type { CardAir } from '../places'

/**
 * Painting a whole city as it is seen from a height (2026-12-27). A city view is not made of parts in metres like every
 * other picture: it is composed on the card, far to near, from rows of houses and great buildings drawn by hand. This file
 * is the kit all of them share. Every landmark has a file of its own beside it and a line in index.ts: whole cities, and
 * the famous places inside them, out of doors and indoors.
 *
 * The hour, the haze and the snow are mixed into every colour here (`col`), so that lit windows stay bright at night.
 */

/** A famous place of one of the player's worlds, seen from one spot (layout `landmark`). */
export interface Landmark {
  /** The world it belongs to (the world folder's name): no other campaign hears of it. */
  world: string
  name: string
  /** Where we stand, as the GM would say it. */
  from: string
  /** Words in a card's name that mean this very place. */
  spot: RegExp
  /** For a city seen whole from afar: the words for the city itself. */
  whole?: RegExp
  /** HZ is the horizon in pixels from the top, CH how high our eyes are in metres, F always 420. */
  cam: Camera
  /** How far off the ground on which things can stand ends, in metres. */
  edge: number
  /**
   * The ground before us is the brow of a height: its colour, its tufts of grass, and a road over the edge (its colour, its
   * middle at our feet and at the edge, half its width). Without it the painter paints all ground themselves (a square, a floor).
   */
  crest?: { ground: string; road: { col: string; near: number; far: number; half: number }; tufts?: number }
  /** Under a roof: no weather, no snow, lamps lit at every hour, and a warm dimness instead of haze. */
  indoors?: boolean
  /** What the picture itself has standing within that ground, so that nothing is put there. Metres: x across, z away from us. */
  stands: { what: string; box: Box }[]
  /** The card's crowd sits in the picture's own seats (`people`), and not on the ground before us. */
  seats?: boolean
  /** Lines in which most of a crowd waits, one behind the other: from the head of each to its tail, [X, z] in metres. */
  queues?: { from: [number, number]; to: [number, number] }[]
  air: CardAir
  seed: number
  /** Everything behind the GM's things and the crowd. */
  paint: (V: Paint) => void
  /** What stands nearest of all, still behind the GM's things. */
  front?: (V: Paint) => void
}

/** Which way a face is turned: to the sun, away from it, or neither. */
export type Face = 'lit' | 'shade' | 'flat'

export interface Paint {
  c: Ctx
  /** The city's own random numbers: it is the same city on every card. */
  r: () => number
  /** A colour at this hour, so far off (0 is near, 1 lost in the haze). `plain` leaves the dark of night out. */
  col: (hex: string, d: number, face?: Face, plain?: boolean) => string
  indoors: boolean
  /** 1: the light comes from the right; -1: from the left. */
  sun: 1 | -1
  /** Lamps and windows are lit. */
  lamps: boolean
  night: boolean
  snow: boolean
  fog: boolean
  /** How much of the city is burnt or broken (0 is none), and whether it is burning now. */
  harm: number
  burning: boolean
  /** How full the card's crowd makes the place: 0 (nobody) to 1. */
  people: number
  /** What is painted, far (small numbers) to near. */
  jobs: { k: number; run: () => void }[]
  add: (k: number, run: () => void) => void
}

const SUNLIGHT = { dawn: ['#ffcf9a', 0.3], day: ['#fff3cf', 0.2], dusk: ['#ffa45c', 0.34], night: ['#a8bcf0', 0.12] } as const
const SHADOW = { dawn: '#56486e', day: '#4a5478', dusk: '#42305e', night: '#10183a' } as const

export function paintOf(c: Ctx, seed: number, o: { harm: number; burning: boolean; indoors?: boolean; people?: number }): Paint {
  const { sky, time } = c
  const inside = !!o.indoors
  const clear = inside || sky.base === 'clear'
  const [sunCol, sunK] = SUNLIGHT[time]
  const fog = !inside && sky.base === 'fog'
  const haze = inside ? '#6a5a4a' : c.haze
  const thick = inside ? 0.8 : fog ? 1.75 : sky.base === 'rain' ? 1.15 : sky.base === 'clear' ? 0.72 : 0.95
  const dim = inside ? { dawn: 0.16, day: 0.06, dusk: 0.26, night: 0.36 }[time] : Math.min(0.66, sky.dark * (time === 'night' ? 1.05 : 0.9))
  const darkCol = inside ? '#140a10' : sky.darkCol
  const known = new Map<string, string>()
  const jobs: Paint['jobs'] = []
  return {
    c,
    r: rng(seed),
    col: (hex, d, face = 'flat', plain = false) => {
      const key = `${hex}${face}${d.toFixed(2)}${plain}`
      let out = known.get(key)
      if (!out) {
        out = hex
        if (face === 'lit') out = clear ? mix(shade(out, 1.05), sunCol, sunK) : shade(out, 1.03)
        if (face === 'shade') out = clear ? mix(shade(out, 0.74), SHADOW[time], 0.2) : mix(shade(out, 0.84), SHADOW[time], 0.1)
        out = mix(out, haze, clamp(d * thick + (fog ? 0.12 : 0), 0, 0.94))
        if (dim > 0 && !plain) out = mix(out, darkCol, dim * (1 - d * 0.25))
        known.set(key, out)
      }
      return out
    },
    sun: sunSide(c) > 0 ? 1 : -1,
    indoors: inside,
    lamps: inside || time === 'night' || time === 'dusk' || (time === 'dawn' && !clear),
    night: time === 'night',
    snow: !inside && !!c.snow,
    fog,
    harm: o.harm,
    burning: o.burning,
    people: o.people ?? 0,
    jobs,
    add: (k, run) => void jobs.push({ k, run })
  }
}

/** Paint all that was added, far to near. */
export function paintAll(V: Paint): void {
  for (const j of V.jobs.sort((a, b) => a.k - b.k)) j.run()
}

// ---------------------------------------------------------------- shapes

export const path = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}Z`
export const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

/** Many shapes of a few colours as a few paths, in the order the colours first came. */
export class Batch {
  private of = new Map<string, string[]>()
  constructor(private V: Paint) {}
  /** `ink` is the outline's colour, or none. */
  put(fill: string, pts: Pt[], ink = '', sw = 0.5): void {
    const key = `fill="${fill}"${ink ? ` stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"` : ''}`
    const list = this.of.get(key)
    if (list) list.push(path(pts))
    else this.of.set(key, [path(pts)])
  }
  done(): void {
    for (const [key, d] of this.of) raw(this.V.c, `<path d="${d.join('')}" ${key}/>`)
    this.of.clear()
  }
}

/** The top half of a round or pointed arch, from (x0, y) over to (x1, y). */
export function archTop(x0: number, x1: number, y: number, rise: number, n = 8): Pt[] {
  const [m, w] = [(x0 + x1) / 2, (x1 - x0) / 2]
  return Array.from({ length: n + 1 }, (_, i): Pt => [m - Math.cos((i / n) * Math.PI) * w, y - Math.sin((i / n) * Math.PI) * rise])
}
/** An arched opening standing on y, w wide and h high. */
export const opening = (x: number, y: number, w: number, h: number, n = 6): Pt[] => [[x - w / 2, y], ...archTop(x - w / 2, x + w / 2, y - h + w / 2, w / 2, n), [x + w / 2, y]]
/** The same for a pen, whose heights run upward. */
export const arch = (u: number, v: number, w: number, h: number, n = 6): Pt[] => opening(u, 0, w, h, n).map(([a, b]) => [a, v - b])

/**
 * A pen for one great building: its own units, u to the right and v up from its foot at (x, y), `k` pixels to the unit,
 * so far off as `d`.
 */
export interface Pen {
  V: Paint
  k: number
  d: number
  at: (u: number, v: number) => Pt
  /** An inked shape. */
  shape: (pts: Pt[], col: string, face?: Face, ink?: number) => void
  box: (u0: number, u1: number, v0: number, v1: number, col: string, face?: Face, ink?: number) => void
  /** Openings of one kind, all in one: windows, arches, doors. They glow when lamps are lit; `share` of them do. */
  holes: (list: Pt[][], share?: number, dark?: string, lit?: string) => void
  /** Straight strokes, `w` pixels thick. */
  lines: (list: Pt[][], col: string, w?: number, face?: Face) => void
  /** Something round and upright: the side to the sun lighter, the other darker. */
  drum: (u: number, r: number, v0: number, v1: number, col: string, r1?: number) => void
  /** A dome on v: r wide to each side, h high, with ribs. */
  dome: (u: number, v: number, r: number, h: number, col: string, ribs?: number) => void
  /** Snow along a flat top. */
  snow: (u0: number, u1: number, v: number, thick?: number) => void
}

const INK = '#2a1c14'
export function pen(V: Paint, x: number, y: number, k: number, d: number): Pen {
  const at = (u: number, v: number): Pt => [x + u * k, y - v * k]
  const ink = V.col(INK, Math.min(1, d + 0.22))
  const P = (pts: Pt[]): string => path(pts.map(([u, v]) => at(u, v)))
  const put = (s: string): void => raw(V.c, s)
  const q: Pen = {
    V, k, d, at,
    shape: (pts, col, face = 'flat', w = 0.7) => put(`<path d="${P(pts)}" fill="${V.col(col, d, face)}"${w ? ` stroke="${ink}" stroke-width="${w}" stroke-linejoin="round"` : ''}/>`),
    box: (u0, u1, v0, v1, col, face, w) => q.shape(rect(u0, v0, u1, v1), col, face, w),
    holes: (list, share = 0.7, dark = '#3a3440', lit = '#ffd27a') => {
      const [on, off]: Pt[][][] = [[], []]
      for (const h of list) (V.lamps && V.r() < share ? on : off).push(h)
      if (off.length) put(`<path d="${off.map(P).join('')}" fill="${V.col(dark, d * 0.9)}"/>`)
      if (on.length) put(`<path d="${on.map(P).join('')}" fill="${glowing(V, lit, d)}"/>`)
    },
    lines: (list, col, w = 0.6, face = 'flat') => put(`<path d="${list.map((l) => `M${l.map(([u, v]) => at(u, v).map(f).join(',')).join('L')}`).join('')}" fill="none" stroke="${V.col(col, d, face)}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`),
    drum: (u, r, v0, v1, col, r1 = r) => {
      q.shape([[u - r, v0], [u + r, v0], [u + r1, v1], [u - r1, v1]], col)
      const s = V.sun
      const strip = (a: number, b: number): Pt[] => [[u + a * r * s, v0], [u + b * r * s, v0], [u + b * r1 * s, v1], [u + a * r1 * s, v1]]
      q.shape(strip(0.15, 0.8), col, 'lit', 0)
      q.shape(strip(-1, -0.35), col, 'shade', 0)
    },
    dome: (u, v, r, h, col, ribs = 5) => {
      const arc = (a: number, b: number): Pt[] => Array.from({ length: 9 }, (_, i): Pt => { const t = a + ((b - a) * i) / 8; return [u + Math.cos(t) * r, v + Math.sin(t) * h] })
      q.shape(arc(0, Math.PI), col)
      const s = V.sun
      // A sliver of shade on one side, of light on the other.
      const side = (e: number, w: number): Pt[] => {
        const outer = Array.from({ length: 8 }, (_, i): Pt => { const t = ((i / 7) * Math.PI) / 2; return [u + e * Math.cos(t) * r, v + Math.sin(t) * h] })
        return [...outer, ...[...outer].reverse().map(([a, b]): Pt => [u + (a - u) * w, b])]
      }
      q.shape(side(-s, 0.35), col, 'shade', 0)
      q.shape(side(s, 0.5), col, 'lit', 0)
      if (ribs) q.lines(Array.from({ length: ribs }, (_, i) => { const m = ((i + 1) / (ribs + 1)) * 2 - 1; return Array.from({ length: 6 }, (_, j): Pt => { const t = ((j / 5) * Math.PI) / 2; return [u + m * Math.cos(t) * r, v + Math.sin(t) * h] }) }), shade(col, 0.6), 0.5)
    },
    snow: (u0, u1, v, thick = 1.2) => {
      if (V.snow) q.lines([[[u0, v], [u1, v]]], '#f4f7fd', thick, 'lit')
    }
  }
  return q
}

/** A pen in metres for something upright that stands at (X, z) on level ground: u and v are metres, right and up. */
export function stand(V: Paint, X: number, z: number, d = clamp((z - 8) / 140, 0, 0.7)): Pen {
  const [x, y] = P(V.c, X, 0, z)
  return pen(V, x, y, V.c.cam.F / z, d)
}

/** The colour of a lit window: it keeps its light at night, and pales a little far off. */
export const glowing = (V: Paint, lit: string, d: number): string => mix(lit, V.c.haze, clamp(d * (V.fog ? 0.8 : 0.35), 0, 0.8))

/** A row of arches between two uprights: `a` and `b` are its ends, each [x, the foot's y, height in pixels]. Sees through. */
export function arcade(V: Paint, a: [number, number, number], b: [number, number, number], n: number, col: string, o: { d: [number, number]; tiers?: number; pier?: number; spring?: number; brick?: boolean; deck?: number }): void {
  const { tiers = 1, pier = 0.26, spring = 0.62, deck = 0.13 } = o
  // Equal lengths come closer together the further off they are: by one over the height.
  const spot = (t: number): [number, number, number] => {
    const [p, q] = [1 / a[2], 1 / b[2]]
    const h = 1 / (p + (q - p) * t)
    const s = Math.abs(a[2] - b[2]) < 0.01 ? t : (h - a[2]) / (b[2] - a[2])
    return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, h]
  }
  const steps = Math.max(1, Math.ceil(n / 5))
  for (let g = 0; g < steps; g++) {
    // In lengths, far to near, each with its own haze.
    const m = a[2] < b[2] ? g : steps - 1 - g
    const [t0, t1] = [m / steps, (m + 1) / steps]
    const [i0, i1] = [Math.round(t0 * n), Math.round(t1 * n)]
    if (i1 <= i0) continue
    const d = o.d[0] + (o.d[1] - o.d[0]) * ((i0 + i1) / 2 / n)
    const top = (t: number, v: number): Pt => { const [x, y, h] = spot(t); return [x, y - h * v] }
    const holes: Pt[][] = []
    const inner: Pt[][] = []
    for (let i = i0; i < i1; i++)
      for (let k = 0; k < tiers; k++) {
        const [v0, v1] = [k / tiers, (k + 1) / tiers - (k === tiers - 1 ? deck : 0.07)]
        const [ta, tb] = [(i + pier / 2) / n, (i + 1 - pier / 2) / n]
        const sp = v0 + (v1 - v0) * spring
        const arch = Array.from({ length: 9 }, (_, j): Pt => { const w = (1 - Math.cos((j / 8) * Math.PI)) / 2; return top(ta + (tb - ta) * w, sp + (v1 - sp) * Math.sin((j / 8) * Math.PI)) })
        const hole = [top(ta, v0), ...arch, top(tb, v0)]
        holes.push(hole)
        // The thickness of the wall, seen inside each arch on one side.
        const w = 0.16 * (tb - ta)
        inner.push([top(ta, v0), ...arch.slice(0, 5), ...arch.slice(0, 5).reverse().map(([x, y], j): Pt => { const p = top(ta + w, 0)[0] - top(ta, 0)[0]; return [x + p * (j ? 1 : 0.3), y + (j ? 0 : 1)] }), [top(ta + w, 0)[0], top(ta, v0)[1]]])
      }
    const [e0, e1] = [i0 / n, i1 / n]
    const wall: Pt[] = [top(e0, 0), top(e0, 1), top(e1, 1), top(e1, 0)]
    const ink = V.col(INK, Math.min(1, d + 0.25))
    raw(V.c, `<path d="${inner.map(path).join('')}" fill="${V.col(col, d, 'shade')}"/>`)
    raw(V.c, `<path d="${path(wall)}${holes.map(path).join('')}" fill-rule="evenodd" fill="${V.col(col, d, 'lit')}"/><path d="${holes.map(path).join('')}M${top(e0, 1).map(f).join(',')}L${top(e1, 1).map(f).join(',')}" fill="none" stroke="${ink}" stroke-width="0.6" stroke-linejoin="round"/>`)
    // Its cornice, and the lines between the tiers.
    const rail = (v: number, w: number, tone: string): string => { const [p, q] = [top(e0, v), top(e1, v)]; return `<path d="M${p.map(f).join(',')}L${q.map(f).join(',')}" stroke="${tone}" stroke-width="${f(w)}"/>` }
    const h = spot((e0 + e1) / 2)[2]
    raw(V.c, rail(1 - deck * 0.55, clamp(h * 0.018, 0.5, 1.6), V.col(shade(col, 0.6), d)) + rail(1, clamp(h * 0.03, 0.7, 2.4), V.snow ? V.col('#f4f7fd', d) : V.col(shade(col, 1.18), d, 'lit')))
    for (let k = 1; k < tiers; k++) raw(V.c, rail(k / tiers - 0.02, clamp(h * 0.02, 0.5, 1.6), V.col(shade(col, 0.7), d)))
  }
}

// ---------------------------------------------------------------- houses

export interface Houses {
  walls: string[]
  roofs: string[]
  /** width and height to the eaves in metres */
  w: [number, number]
  h: [number, number]
  /** how steep the roof is (its height as a share of the depth), or flat */
  pitch: number
  /** share of flat roofs, and of gables turned to us */
  flat?: number
  gables?: number
  /** share of houses with a chimney */
  chimneys?: number
  /** share of windows lit when lamps are, and in what colour */
  lit?: number
  glow?: string
  /** share of the houses that are in ruins */
  broken?: number
}
export interface Lot { x: number; y: number }

/** Houses side by side along a line, each a solid with a front, one side and a roof. `s` is pixels to the metre. */
export function houseRow(V: Paint, lots: Lot[], H: Houses, s: number, d: number): void {
  const { r } = V
  const [back, front, roofs, marks, lights] = [new Batch(V), new Batch(V), new Batch(V), new Batch(V), new Batch(V)]
  const ink = V.col(INK, Math.min(1, d + 0.3))
  const sw = +clamp(s * 0.22, 0.3, 0.8).toFixed(1)
  const pick = <T,>(l: T[]): T => l[Math.floor(r() * l.length)]
  for (const { x, y } of lots) {
    const w = (H.w[0] + r() * (H.w[1] - H.w[0])) * s
    const h = (H.h[0] + r() * (H.h[1] - H.h[0])) * s
    let [wall, roof] = [pick(H.walls), pick(H.roofs)]
    const luck = r()
    const down = luck < (H.broken ?? 0) + V.harm
    if (down && V.harm) wall = mix(wall, '#2a2422', 0.6)
    if (V.snow) roof = mix(roof, '#eef2fa', 0.86)
    // The side we see is the one toward the middle of the picture.
    const e = x < CARD_W / 2 ? 1 : -1
    const sd = w * (0.3 + r() * 0.3)
    const up = sd * 0.34
    const x0 = x - w / 2
    const X = (u: number): number => (e > 0 ? x0 + u : x0 + w - u)
    const [fFace, sFace]: Face[] = e === V.sun ? ['flat', 'lit'] : ['lit', 'shade']
    const [fc, sc] = [V.col(wall, d, fFace), V.col(wall, d, sFace)]
    const rh = w * 0.5 * H.pitch * (0.85 + r() * 0.3)
    const style = down ? 'down' : r() < (H.flat ?? 0) ? 'flat' : r() < (H.gables ?? 0.4) ? 'gable' : 'eaves'
    const over = s * 0.45
    if (style === 'down') {
      const j = (): number => h * (0.35 + r() * 0.6)
      back.put(V.col(shade(wall, 0.6), d), [[X(0), y], [X(w + sd), y - up], [X(w + sd), y - up - j()], [X(w * 0.6), y - j()], [X(0), y - j()]], ink, sw)
      front.put(V.col(wall, d, 'shade'), [[X(0), y], [X(w), y], [X(w), y - j()], [X(w * 0.7), y - j()], [X(w * 0.5), y - j() * 0.6], [X(w * 0.2), y - j()], [X(0), y - j()]], ink, sw)
    } else {
      back.put(sc, [[X(w), y], [X(w + sd), y - up], [X(w + sd), y - h - up], [X(w), y - h]], ink, sw)
      front.put(fc, [[X(0), y], [X(w), y], [X(w), y - h], [X(0), y - h]], ink, sw)
      const [rl, rs] = [V.col(roof, d, e === V.sun ? 'flat' : 'lit'), V.col(roof, d, e === V.sun ? 'lit' : 'shade')]
      if (style === 'flat') roofs.put(V.col(V.snow ? '#eef2fa' : shade(wall, 0.9), d, 'lit'), [[X(0), y - h], [X(w), y - h], [X(w + sd), y - h - up], [X(sd), y - h - up]], ink, sw)
      else if (style === 'gable') {
        roofs.put(rs, [[X(w + over * 0.4), y - h + over * 0.3], [X(w + sd + over * 0.4), y - h - up], [X(w / 2 + sd), y - h - up - rh], [X(w / 2), y - h - rh]], ink, sw)
        front.put(fc, [[X(0), y - h], [X(w), y - h], [X(w / 2), y - h - rh]], ink, sw)
        roofs.put(rl, [[X(-over * 0.4), y - h + over * 0.3], [X(w / 2), y - h - rh], [X(w / 2), y - h - rh - over * 0.5], [X(-over), y - h - over * 0.1]], '', 0)
      } else {
        front.put(sc, [[X(w), y - h], [X(w + sd), y - h - up], [X(w + sd / 2), y - h - up / 2 - rh]], ink, sw)
        roofs.put(rl, [[X(-over * 0.5), y - h + over * 0.4], [X(w + over * 0.3), y - h + over * 0.4], [X(w + sd / 2), y - h - up / 2 - rh], [X(sd / 2), y - h - up / 2 - rh]], ink, sw)
      }
      if (r() < (H.chimneys ?? 0)) {
        const cx = X(w * (0.25 + r() * 0.5))
        const cy = y - h - rh * 0.8
        roofs.put(V.col(shade(wall, 0.7), d), rect(cx - s * 0.6, cy - s * 2.6, cx + s * 0.6, cy), ink, sw)
      }
    }
    // Windows, floor by floor.
    const floors = Math.max(1, Math.round(h / s / 3.3))
    const across = Math.max(1, Math.round(w / s / 3.2))
    const [ww, wh] = [Math.max(0.7, s * 0.95), Math.max(0.9, s * 1.5)]
    const awake = V.lamps && style !== 'down'
    for (let i = 0; i < floors; i++)
      for (let j = 0; j < across; j++) {
        if (r() < 0.12) continue
        const wx = X(((j + 0.5) / across) * w)
        const wy = y - ((i + 0.35) / floors) * h
        const lit = awake && r() < (H.lit ?? 0.45)
        ;(lit ? lights : marks).put(lit ? glowing(V, r() < 0.25 ? '#ffb95e' : (H.glow ?? '#ffd98a'), d) : V.col('#4a3c3a', d), rect(wx - ww / 2, wy - wh, wx + ww / 2, wy))
      }
  }
  back.done()
  front.done()
  roofs.done()
  marks.done()
  lights.done()
}

export interface Town {
  /** The foot of the houses at x, for t from 0 (far) to 1 (near). */
  ground: (x: number, t: number) => number
  rows: number
  /** Pixels to the metre. */
  size: (t: number) => number
  haze: (t: number) => number
  /** From where to where each row runs. */
  from: (t: number) => number
  to: (t: number) => number
  houses: (x: number, t: number) => Houses
  /** Nothing is built here (streets, squares, great buildings). */
  bare?: (x: number, y: number, t: number) => boolean
  /** Parks: trees close together, no houses. */
  park?: (x: number, y: number) => boolean
  /** Share of the plots that are gardens, and what grows there. */
  green?: number
  tree?: (x: number, t: number) => Leaf
  /** Order among the jobs: far and near end. */
  k: [number, number]
}

/** Row upon row of houses, far to near, with trees between them. */
export function town(V: Paint, T: Town): void {
  for (let i = 0; i < T.rows; i++) {
    const t = i / Math.max(1, T.rows - 1)
    V.add(T.k[0] + (T.k[1] - T.k[0]) * t, () => {
      const [s, d] = [T.size(t), T.haze(t)]
      const sorts = new Map<Houses, Lot[]>()
      const trees: [number, number, Leaf][] = []
      for (let x = T.from(t) + V.r() * s * 8; x < T.to(t); ) {
        const H = T.houses(x, t)
        const w = ((H.w[0] + H.w[1]) / 2) * s
        const y = T.ground(x, t) + (V.r() - 0.5) * s * 2.4
        const here = x
        x += w * (0.98 + V.r() * 0.42)
        if (T.bare?.(here, y, t)) continue
        const park = T.park?.(here, y)
        if (park) x = here + s * 6
        if (park || V.r() < (T.green ?? 0.08)) {
          trees.push([here, y, T.tree?.(here, t) ?? 'round'])
          continue
        }
        const list = sorts.get(H)
        if (list) list.push({ x: here, y })
        else sorts.set(H, [{ x: here, y }])
      }
      for (const [H, lots] of sorts) houseRow(V, lots, H, s, d)
      leaves(V, trees.map(([x, y, kind]) => ({ x, y, h: s * (kind === 'cypress' ? 13 : 8) * (0.7 + V.r() * 0.6), kind })), d)
    })
  }
}

// ---------------------------------------------------------------- trees, water, smoke

export type Leaf = 'round' | 'cypress' | 'bare'
const GREENS = { round: '#6c7c3c', cypress: '#3f5a38', bare: '#6a5a4a' }

/** Trees too far off for branches. Each stands on y and is h pixels high. */
export function leaves(V: Paint, list: { x: number; y: number; h: number; kind: Leaf }[], d: number): void {
  if (!list.length) return
  const { c, r } = V
  const by = new Map<string, { dark: string[]; lit: string[] }>()
  for (const { x, y, h, kind } of list) {
    let g = by.get(kind)
    if (!g) by.set(kind, (g = { dark: [], lit: [] }))
    if (kind === 'cypress') {
      const w = h * (0.1 + r() * 0.04)
      g.dark.push(`M${f(x)},${f(y)}Q${f(x - w * 1.7)},${f(y - h * 0.3)} ${f(x)},${f(y - h)}Q${f(x + w * 1.7)},${f(y - h * 0.3)} ${f(x)},${f(y)}Z`)
      g.lit.push(`M${f(x + w * 0.2 * V.sun)},${f(y - h * 0.1)}Q${f(x + w * 1.4 * V.sun)},${f(y - h * 0.32)} ${f(x)},${f(y - h * 0.95)}Z`)
    } else if (kind === 'bare') {
      const limb = (a: number, l: number, from: number): string => `M${f(x)},${f(y - h * from)}l${f(Math.sin(a) * h * l)},${f(-Math.cos(a) * h * l)}`
      g.dark.push(`M${f(x)},${f(y)}l${f(h * 0.04)},${f(-h * 0.9)}${limb(-0.7 - r() * 0.3, 0.42, 0.36)}${limb(0.7 + r() * 0.3, 0.4, 0.46)}${limb(-0.5, 0.3, 0.62)}${limb(0.55, 0.26, 0.7)}`)
    } else {
      g.dark.push(blob(c, x, y - h * 0.55, h * 0.52, h * 0.46, 7))
      g.lit.push(blob(c, x + h * 0.14 * V.sun, y - h * 0.68, h * 0.32, h * 0.26, 6))
    }
  }
  for (const [kind, g] of by) {
    const base = V.snow ? mix(GREENS[kind as Leaf], '#e4eaf2', 0.55) : GREENS[kind as Leaf]
    if (kind === 'bare') {
      raw(c, `<path d="${g.dark.join('')}" fill="none" stroke="${V.col(base, d, 'shade')}" stroke-width="1" stroke-linecap="round"/>`)
      continue
    }
    raw(c, `<path d="${g.dark.join('')}" fill="${V.col(base, d, 'shade')}" stroke="${V.col(shade(base, 0.4), Math.min(1, d + 0.1))}" stroke-width="0.6"/><path d="${g.lit.join('')}" fill="${V.col(V.snow ? '#f0f4fb' : shade(base, 1.12), d, 'lit')}"/>`)
  }
}

/** Water inside an outline, with the sky in it, ripples between y0 and y1, and the lights of the town drawn down into it. */
export function water(V: Paint, outline: Pt[], o: { d: number; id: string; ripples?: number; lights?: Pt[]; box: [number, number, number, number]; deep?: [number, number]; ink?: boolean }): void {
  const { c, r } = V
  const [x0, y0, x1, y1] = o.box
  const [g0, g1] = o.deep ?? [y0, y1]
  const sky = c.sky
  const deep = V.col('#3f6f86', o.d)
  const pale = mix(V.col(mix(sky.mid, '#5a8898', 0.3), o.d), deep, 0.25)
  raw(c, `<linearGradient id="${o.id}${c.id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(g0)}" x2="0" y2="${f(g1)}"><stop offset="0" stop-color="${mix(pale, c.haze, 0.35)}"/><stop offset="0.4" stop-color="${mix(pale, deep, 0.45)}"/><stop offset="1" stop-color="${deep}"/></linearGradient><clipPath id="${o.id}c${c.id}"><path d="${path(outline)}"/></clipPath>`)
  raw(c, `<path d="${path(outline)}" fill="url(#${o.id}${c.id})"${o.ink === false ? '' : ` stroke="${V.col('#2c3a40', o.d)}" stroke-width="0.8"`}/>`)
  const [light, dark]: string[][] = [[], []]
  for (let i = 0; i < (o.ripples ?? 90); i++) {
    const t = r()
    const [x, y, l] = [x0 + r() * (x1 - x0), y0 + t * (y1 - y0), 3 + r() * 14 * (0.4 + t)]
    ;(i % 3 ? light : dark).push(`M${f(x)},${f(y)}q${f(l / 2)},${f(-0.6 - t)} ${f(l)},0`)
  }
  const glints = (o.lights ?? []).map(([x, y]) => `M${f(x)},${f(y)}l0,${f(5 + r() * 12)}`).join('')
  raw(c, `<g clip-path="url(#${o.id}c${c.id})" fill="none" stroke-linecap="round"><path d="${light.join('')}" stroke="${mix(pale, '#ffffff', V.night ? 0.12 : 0.4)}" stroke-width="0.8" opacity="0.7"/><path d="${dark.join('')}" stroke="${shade(deep, 0.7)}" stroke-width="0.8" opacity="0.6"/>${glints && V.lamps ? `<path d="${glints}" stroke="#ffc870" stroke-width="1.6" stroke-dasharray="1.6 1.8" opacity="0.65"/>` : ''}</g>`)
}

/** A smoke that leans with the wind (`lean` pixels sideways for each pixel up) and spreads as it goes. */
export function plume(V: Paint, x: number, y: number, o: { h: number; w: number; lean: number; col: string; d: number; o?: number }): void {
  const { c, r } = V
  const n = 7
  const puffs = Array.from({ length: n }, (_, i): [number, number, number] => {
    const t = (i + 0.4) / n
    return [x + o.lean * o.h * t ** 1.25 + (r() - 0.5) * o.w * t, y - o.h * t, o.w * (0.18 + t * 0.95) * (0.85 + r() * 0.3)]
  })
  const col = V.col(o.col, o.d)
  const still = `<g filter="url(#blur6${c.id})" fill="${col}">${puffs.map(([a, b, q], i) => `<circle cx="${f(a)}" cy="${f(b)}" r="${f(q)}" opacity="${((o.o ?? 0.6) * (1 - (i / n) * 0.75)).toFixed(2)}"/>`).join('')}</g>`
  moves(c, { kind: 'smoke', puffs, col }, still)
}

/** Points of light along streets and quays: a soft halo and a bright heart. */
export function lampDots(V: Paint, pts: Pt[], col: string, size = 1, d = 0.2): void {
  if (!V.lamps || !pts.length) return
  const dots = (k: number): string => pts.map(([x, y]) => `M${f(x - k)},${f(y)}a${f(k)},${f(k)} 0 1 0 ${f(2 * k)},0a${f(k)},${f(k)} 0 1 0 ${f(-2 * k)},0`).join('')
  raw(V.c, `<path d="${dots(size * 4)}" fill="${glowing(V, col, d)}" opacity="0.16"/><path d="${dots(size * 2)}" fill="${glowing(V, col, d)}" opacity="0.3"/><path d="${dots(size * 0.75)}" fill="${mix(glowing(V, col, d), '#ffffff', 0.45)}"/>`)
}

/** A soft glow behind or over something. */
export function halo(V: Paint, x: number, y: number, rx: number, ry: number, col: string, o: number, id: string): void {
  raw(V.c, `<radialGradient id="${id}${V.c.id}"><stop offset="0" stop-color="${col}" stop-opacity="${o}"/><stop offset="0.45" stop-color="${col}" stop-opacity="${(o * 0.4).toFixed(2)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#${id}${V.c.id})"/>`)
}

/** Fires and black smoke here and there in a city that burns, or thin smoke over one that has burnt. */
export function fires(V: Paint, spots: Pt[], lean: number, k: number): void {
  if (!V.burning && !V.harm) return
  V.add(k, () => {
    for (const [i, [x, y]] of spots.entries()) {
      if (V.burning) {
        halo(V, x, y - 6, 60, 34, '#ff7a24', 0.75, `fire${i}`)
        const licks = Array.from({ length: 9 }, (): [number, number, number, number] => [x + (V.r() - 0.5) * 40, y + V.r() * 4, 6 + V.r() * 6, 10 + V.r() * 16])
        moves(V.c, { kind: 'blaze', licks }, licks.map(([a, b, w, h]) => `<path d="M${f(a - w / 2)},${f(b)}Q${f(a - w / 2)},${f(b - h * 0.5)} ${f(a)},${f(b - h)}Q${f(a + w / 2)},${f(b - h * 0.4)} ${f(a + w / 2)},${f(b)}Z" fill="#ff9a34"/><path d="M${f(a - w / 4)},${f(b)}Q${f(a - w / 4)},${f(b - h * 0.3)} ${f(a)},${f(b - h * 0.6)}Q${f(a + w / 4)},${f(b - h * 0.3)} ${f(a + w / 4)},${f(b)}Z" fill="#ffe08a"/>`).join(''))
      }
      plume(V, x, y - 8, { h: V.burning ? 150 : 90, w: V.burning ? 34 : 16, lean, col: V.burning ? '#2e2826' : '#7c7672', d: 0.1, o: V.burning ? 0.75 : 0.4 })
    }
  })
}

/** A hill or bank as one shape from its brow down to the foot of the picture. */
export function land(V: Paint, brow: (x: number) => number, col: string, d: number, o: { from?: number; to?: number; foot?: number; ink?: boolean } = {}): void {
  const [a, b] = [o.from ?? -10, o.to ?? CARD_W + 10]
  const pts: Pt[] = []
  for (let x = a; x < b; x += 14) pts.push([x, brow(x)])
  pts.push([b, brow(b)])
  const base = V.snow ? mix(col, '#e8edf6', 0.82) : col
  raw(V.c, `<path d="${path([...pts, [b, o.foot ?? CARD_H + 5], [a, o.foot ?? CARD_H + 5]])}" fill="${V.col(base, d)}"/>`)
  if (o.ink !== false) raw(V.c, `<path d="M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join('L')}" fill="none" stroke="${V.col(shade(col, 0.5), Math.min(1, d + 0.15))}" stroke-width="0.8"/>`)
}

/** A smooth line through points given by x. */
export function curve(...pts: Pt[]): (x: number) => number {
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1]
    const i = pts.findIndex(([px]) => px >= x)
    if (i < 0) return pts[pts.length - 1][1]
    const [[x0, y0], [x1, y1]] = [pts[i - 1], pts[i]]
    const t = (x - x0) / (x1 - x0)
    return y0 + (y1 - y0) * (t * t * (3 - 2 * t))
  }
}

/** A banner: purple, with the silver winged sword. Its top at (u, v), w wide and h long. */
export function wingedSwordBanner(q: Pen, u: number, v: number, w: number, h: number, ink = 0.4): void {
  q.shape([[u - w / 2, v], [u + w / 2, v], [u + w / 2, v - h], [u, v - h * 1.08], [u - w / 2, v - h]], '#6a3f8e', 'lit', ink)
  // A sword point down, between two raised wings.
  const m = v - h * 0.36
  const wing = (e: number, rows: [number, number][]): Pt[] => rows.map(([a, b]) => [u + e * a * w, m + b * w])
  if (w * q.k < 12) {
    for (const e of [-1, 1]) q.shape(wing(e, [[0, -0.1], [0.2, 0], [0.4, 0.42], [0.14, 0.24], [0, 0.12]]), '#dfe2ea', 'lit', 0)
    q.lines([[[u, m + w * 0.3], [u, v - h * 0.84]]], '#dfe2ea', 0.8, 'lit')
    return
  }
  for (const e of [-1, 1]) {
    // Five feathers, the outermost the longest, and the shoulder of the wing over them.
    for (const [a, b, l] of [[0.36, 0.5, 0], [0.42, 0.3, 1], [0.38, 0.12, 2], [0.29, -0.04, 3], [0.18, -0.16, 4]] as const)
      q.shape(wing(e, [[0.05, 0.1 - l * 0.045], [a * 0.6, b * 0.62 + 0.09 - l * 0.02], [a, b], [a * 0.72, b * 0.5 - 0.02 - l * 0.012], [0.05, 0 - l * 0.045]]), '#dfe2ea', l % 2 ? 'flat' : 'lit', ink * 0.6)
    q.shape(wing(e, [[0.02, 0.14], [0.12, 0.2], [0.2, 0.3], [0.17, 0.16], [0.1, 0.04], [0.02, -0.06]]), '#f1f3f8', 'lit', ink * 0.6)
  }
  q.shape([[u - w * 0.045, m + w * 0.12], [u + w * 0.045, m + w * 0.12], [u + w * 0.035, v - h * 0.8], [u, v - h * 0.88], [u - w * 0.035, v - h * 0.8]], '#f1f3f8', 'lit', ink * 0.7)
  q.shape(rect(u - w * 0.15, m + w * 0.12, u + w * 0.15, m + w * 0.18), '#e0a93a', 'lit', ink * 0.6)
  q.shape(rect(u - w * 0.03, m + w * 0.18, u + w * 0.03, m + w * 0.38), '#9aa0b0', 'lit', ink * 0.6)
  q.shape(rect(u - w * 0.05, m + w * 0.38, u + w * 0.05, m + w * 0.46), '#e0a93a', 'lit', ink * 0.6)
}
