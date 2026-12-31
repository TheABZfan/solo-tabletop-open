import { CLOTHS, esc, f, light, mix, raw, shade, type Pt } from './cardDraw'
import { arc, planks } from './cardCityDraw'
import { kitAt, type Kit } from './cardKit'
import { IRON, WOOD, boards, boardsOnTop, caskAt, dusky, goodsRow, slab, slats, type Build } from './cardFurniture'
import { landOf } from './cardEast'
import { eastBell, eastPillar, eastShrine, eastStall } from './cardEastYard'
import { ROPE, STONE, stones } from './cardYard'
import type { P3, Solid } from './cardSolid'
import type { Item, Setting } from './cardTypes'
import { hangingSign, ironArm, lamp, moonShape, tradeOf, wareOf } from './cardWares'

/** Carts, carriages, boats, tents, stalls and whatever else is built of posts, planks and walls, at any angle (2026-12-24). */

type Builds = Partial<Record<Item['p']['part'], Build>>
const PI = Math.PI
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const archway = (u: number, r: number, v0: number, v1: number, rise = r * 0.75): Pt[] => [[u - r, v0], [u + r, v0], [u + r, v1], ...arc(u, v1, r, rise, 0, PI, 9), [u - r, v1]]
const WAYS: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]
const NAMES = ['front', 'right', 'back', 'left'] as const

/** Four walls that lean in (or out): half as wide and as deep at the foot and at the top. `on` draws on a wall in metres from the middle of its foot. */
function taper(S: Solid, [hu0, hw0]: Pt, [hu1, hw1]: Pt, v0: number, v1: number, col: string, o: { top?: string; thin?: number; on?: (k: Kit, half: number, high: number, side: (typeof NAMES)[number]) => void } = {}): void {
  S.add([0, (v0 + v1) / 2, 0], () => {
    const ring = (hu: number, hw: number, v: number): P3[] => [[-hu, v, -hw], [hu, v, -hw], [hu, v, hw], [-hu, v, hw]]
    const [lo, hi] = [ring(hu0, hw0, v0), ring(hu1, hw1, v1)]
    if (S.sees([0, 1, 0], [0, v1, 0])) S.sheetNow(hi, o.top ?? col, o.thin ?? 0.8)
    if (S.sees([0, -1, 0], [0, v0, 0])) S.sheetNow(lo, shade(col, 0.6), o.thin ?? 0.8)
    for (let i = 0; i < 4; i++) {
      const n = WAYS[i]
      if (!S.sees(n, lo[i])) continue
      S.sheetNow([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], col, o.thin ?? 0.8, { snow: false })
      if (!o.on) continue
      const [d0, d1, half] = i % 2 ? [hu0, hu1, hw0] : [hw0, hw1, hu0]
      const at = (u: number, v: number): P3 => {
        const d = lerp(d0, d1, v / (v1 - v0))
        return [n[0] * d - n[2] * u, v0 + v, n[2] * d + n[0] * u]
      }
      const mid = at(0, 0)
      o.on(kitAt(S.c, Math.max(0.5, S.world(mid)[2]), S.k(mid), (u, v) => S.at(at(u, v)), S.lit(n), true), half, v1 - v0, NAMES[i])
    }
  })
}

/** Lettering on a flat piece, leaning with it. */
function letters(q: Kit, text: string, u: number, v: number, wide: number, high: number, col: string): void {
  const t = text.slice(0, 24)
  const size = Math.min(high, wide / Math.max(1, t.length * 0.52))
  const [o, a, b] = [q.m(u, v), q.m(u + size, v), q.m(u, v - size)]
  const n = (x: number): string => (x / 100).toFixed(4)
  raw(q.c, `<text transform="matrix(${n(a[0] - o[0])} ${n(a[1] - o[1])} ${n(b[0] - o[0])} ${n(b[1] - o[1])} ${f(o[0])} ${f(o[1])})" font-family="Georgia, serif" font-style="italic" font-size="100" text-anchor="middle" fill="${q.t(col)}">${esc(t)}</text>`)
}
/** Boards nailed flat, with lettering or a picture that reads the right way from either side. */
const bothSides = (S: Solid, at: P3, draw: (B: Solid) => void): void => S.part(at, S.sees([0, 0, -1], at) ? 0 : PI, draw)

/** A ladder from its foot to where it leans. */
export function ladder(S: Solid, u: number, a: [v: number, w: number], b: [v: number, w: number], col: string, wide = 0.24): void {
  for (const e of [-wide, wide]) S.beam([u + e, a[0], a[1]], [u + e * 0.92, b[0], b[1]], 0.06, col)
  const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.34)
  for (let i = 1; i < n; i++) S.beam([u - wide, lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)], [u + wide, lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)], 0.045, col, 0.6)
}

// ---------------------------------------------------------------- a load that stands inside

export const CART = { half: 1.5, wide: 0.7, foot: 0.62, bed: 0.82, top: 1.16 }
/** The four boards of a cart: those whose outside we see are in front of its load. */
function cartSides(S: Solid, wood: string, near: boolean): void {
  const { half, wide, foot, bed, top } = CART
  const sides: { n: P3; a: P3; b: P3; h: number }[] = [
    { n: [0, 0, 1], a: [half, 0, wide], b: [-half, 0, wide], h: half },
    { n: [-1, 0, 0], a: [-half, 0, wide], b: [-half, 0, -wide], h: wide },
    { n: [1, 0, 0], a: [half, 0, -wide], b: [half, 0, wide], h: wide },
    { n: [0, 0, -1], a: [-half, 0, -wide], b: [half, 0, -wide], h: half }
  ]
  for (const { n, a, b, h } of sides) {
    const mid: P3 = [(a[0] + b[0]) / 2, foot, (a[2] + b[2]) / 2]
    if (S.sees(n, mid) !== near) continue
    S.add(mid, () => {
      const v0 = near ? foot : bed
      S.sheetNow([[a[0], v0, a[2]], [b[0], v0, b[2]], [b[0], top, b[2]], [a[0], top, a[2]]], shade(wood, near ? 1 : 0.74), 0.8, { snow: false })
      const k = S.face([mid[0], 0, mid[2]], [(b[0] - a[0]) / (2 * h), 0, (b[2] - a[2]) / (2 * h)], [0, 1, 0], near ? n : undefined)
      k.ln([[-h, (v0 + top) / 2], [h, (v0 + top) / 2]], shade(wood, 0.62), 0.02)
      if (!near) return
      for (const u of h > 1 ? [-h + 0.08, 0, h - 0.08] : [-h + 0.08, h - 0.08]) k.rect(u - 0.05, u + 0.05, foot - 0.02, top + 0.05, shade(wood, 0.82), 0.6)
      k.snow(-h, h, top, 0.07)
    }, 1)
  }
}
const cartWheels = (S: Solid, wood: string, near: boolean): void => {
  for (const u of [-0.85, 0.85]) for (const w of [-1, 1]) if (S.sees([0, 0, w], [u, 0.45, w * 0.8]) === near) S.wheel([u, 0.45, w * 0.8], 0.45, shade(wood, near ? 0.8 : 0.6), [0, 0, 1], 0.09)
}
const cartWood = (it: Item): string => it.p.color ?? '#8a5a30'
export const stallDye = (it: Item): string => it.p.color ?? CLOTHS[Math.abs(Math.round(it.X * 7 + it.z * 3)) % CLOTHS.length]

/** What is drawn after the load: the near boards and wheels of a cart, the near posts and the awning of a stall. */
export const NEAR_BUILDS: Builds = {
  cart(S, it) {
    const wood = cartWood(it)
    cartSides(S, wood, true)
    S.layer = 2
    cartWheels(S, wood, true)
    // The shafts, drawn last when they come toward us.
    if (S.sees([1, 0, 0], [1.5, 0.7, 0])) shafts(S, wood)
  },
  stall(S, it) {
    if (landOf(it.p.style)) return eastStall(S, it, true, stallDye(it))
    const { c } = S
    const dye = stallDye(it)
    const cloth = c.snow ? mix(dye, '#f2f5fb', 0.6) : dye
    stallPosts(S, true)
    S.layer = 1
    const [w0, w1, v0, v1, n] = [-0.98, 0.72, 2.28, 2.92, 6]
    S.add([0, 2.6, 0], () => {
      const at = (i: number): number => -1.55 + (3.1 * i) / n
      const strip = (i: number): string => (i % 2 ? '#efe2c4' : cloth)
      const hang = (w: number, v: number): void => {
        for (let i = 0; i < n; i++) S.sheetNow([[at(i), v, w], [at(i + 1), v, w], [at(i + 0.5), v - 0.24, w]], strip(i), 0.7, { snow: false })
      }
      const front = S.sees([0, 0, -1], [0, 2.2, w0])
      if (!front) hang(w0, v0)
      // Seen from under it, its shaded inside.
      const above = S.sees([0, w1 - w0, v0 - v1], [0, 2.6, 0])
      for (let i = 0; i < n; i++) S.sheetNow([[at(i), v0, w0], [at(i + 1), v0, w0], [at(i + 1), v1, w1], [at(i), v1, w1]], strip(i), 0.7, { snow: false, lit: above ? 1 : 0.88 })
      if (front) hang(w0, v0)
    })
  }
}
const stallPosts = (S: Solid, near: boolean): void => {
  for (const u of [-1.45, 1.45])
    for (const [w, top] of [[-0.66, 2.4], [0.66, 2.88]] as const) {
      const p: P3 = [u, 0.9, w]
      // Behind the goods or before them.
      if (S.far(p) < S.far([0, 0.9, 0]) === near) S.beam([u, near ? 0.88 : 0.8, w], [u, top, w], 0.075, '#5a3a22')
    }
}
function shafts(S: Solid, wood: string): void {
  for (const w of [-0.4, 0.4]) S.beam([1.45, 0.72, w], [2.6, 0.42, w * 0.9], 0.075, shade(wood, 0.72))
  S.beam([2.42, 0.47, -0.37], [2.42, 0.47, 0.37], 0.05, shade(wood, 0.72))
}

/** The hull of a boat: planks bent round its ribs, the far side seen from inside. */
function hull(S: Solid, it: Item, s: Setting): void {
  const { p } = it
  const g = s.kind === 'open' ? 0.65 : 1
  const low = it.afloat ? -0.25 : s.kind === 'open' ? 0 : -0.3
  const wood = p.color ?? '#7a4e2c'
  const rowing = p.style === 'rowing' || p.style === 'rowboat'
  const at = (u: number, v: number, w: number): P3 => [u * g, (it.afloat ? Math.max(-low / g + 0.02, v) : v) * g + low, w * g]
  // From stern to bow: where, how wide, and how high its rim, its turn and its keel are.
  const ribs = [
    [-2.85, 0.62, 1.04, 0.46, 0.3],
    [-2, 0.88, 0.9, 0.3, 0.06],
    [-0.9, 1, 0.82, 0.22, 0],
    [0.3, 0.98, 0.8, 0.22, 0],
    [1.4, 0.8, 0.88, 0.28, 0.02],
    [2.3, 0.45, 1.04, 0.42, 0.12],
    [3.05, 0.03, 1.32, 0.85, 0.5]
  ] as const
  const strake = (i: number, e: number, part: 0 | 1): P3[] => {
    const row = ([u, w, rim, bilge, keel]: (typeof ribs)[number]): [P3, P3] => (part === 0 ? [at(u, rim, e * w), at(u, bilge, e * w * 0.82)] : [at(u, bilge, e * w * 0.82), at(u, keel, 0)])
    const [a, b] = [row(ribs[i]), row(ribs[i + 1])]
    return [a[0], b[0], b[1], a[1]]
  }
  const mids = ribs.slice(0, -1).map((_, i) => i)
  const near = (i: number, e: number): boolean => {
    const [q0, q1] = [ribs[i], ribs[i + 1]]
    return S.sees([q0[1] - q1[1], 0, e * (q1[0] - q0[0])], at((q0[0] + q1[0]) / 2, 0.8, (e * (q0[1] + q1[1])) / 2))
  }
  const back = S.sees([-1, 0, 0], at(-2.85, 0.7, 0))
  const stern: P3[] = [at(-2.85, 1.04, -0.62), at(-2.85, 1.04, 0.62), at(-2.85, 0.46, 0.5), at(-2.85, 0.3, 0), at(-2.85, 0.46, -0.5)]
  const row = (i: number, e: number, col: string): void => {
    for (const part of [1, 0] as const) S.sheetNow(strake(i, e, part), shade(col, part ? 0.84 : 1), 0, { snow: false })
  }
  const lines = (list: [number, number][], col: string, inside: boolean): void => {
    for (const [i, e] of list) {
      const [a, b, b1, a1] = strake(i, e, 0)
      if (!inside) for (const t of [0.33, 0.66]) S.lineNow([a, b].map((q, j): P3 => [0, 1, 2].map((n) => lerp(q[n], [a1, b1][j][n], t)) as P3), shade(col, 0.64), 0.03 * g)
      S.lineNow([a, a1], shade(col, 0.7), 0.024 * g)
    }
  }
  S.add(at(0, 0, 0), () => {
    const list = mids.flatMap((i) => [-1, 1].map((e): [number, number] => [i, e])).sort((a, b) => S.far(strake(...b, 0)[0]) - S.far(strake(...a, 0)[0]))
    const inside = list.filter(([i, e]) => !near(i, e))
    for (const [i, e] of inside) row(i, e, shade(wood, 0.62))
    if (!back) S.sheetNow(stern, shade(wood, 0.6), 0.6, { snow: false })
    lines(inside, shade(wood, 0.62), true)
    for (const [i, e] of inside) S.rodNow(strake(i, e, 0).slice(0, 2), shade(wood, 1.05), 0.07 * g)
  }, 0)
  S.layer = 1
  const seat = (u: number, w: number): void => S.sheet([at(u, 0.74, -w), at(u + 0.36, 0.74, -w), at(u + 0.36, 0.74, w), at(u, 0.74, w)], shade(wood, 1.2), 0.6)
  for (const [u, w] of rowing ? [[-1.7, 0.86], [-0.5, 0.95], [0.75, 0.9]] : [[-1.9, 0.84], [1.1, 0.82]]) seat(u, w)
  if (rowing) {
    for (const w of [-1, 1]) {
      const layer = S.sees([0, 0, w], at(0, 1, w)) ? 4 : 1.5
      S.beam(at(0.1, 0.92, w * 0.35), at(-1.3, 0.98, w * 1.05), 0.06 * g, '#a8783e', 0.7, layer)
      S.beam(at(-1.3, 0.98, w * 1.05), at(-2.3, 0.45, w * 1.6), 0.06 * g, '#a8783e', 0.7, layer)
      S.sheet([at(-2.24, 0.52, w * 1.55), at(-2.34, 0.4, w * 1.64), at(-2.9, 0.12, w * 1.92), at(-2.82, 0.3, w * 1.84)], '#a8783e', 0.7, { snow: false, layer })
    }
  } else {
    const cloth = p.color2 ?? '#efe2c4'
    S.tube(at(0, 0.2, 0), at(0, 7, 0), 0.075 * g, 0.055 * g, '#5a3a24')
    // The sail swings a little to one side of the keel.
    const sail = (d: number, v: number): P3 => at(-d * 0.96, v, d * 0.28)
    S.line([at(0, 6.9, 0), at(3, 1.32, 0)], '#6a5a44', 0.02, 2)
    S.line([at(0, 6.9, 0), at(-2.8, 1.05, 0)], '#6a5a44', 0.02, 2)
    S.layer = 2
    S.beam(sail(0, 1.5), sail(2.55, 1.6), 0.09 * g, '#5a3a24')
    S.add(sail(1, 3), () => {
      S.sheetNow([sail(0.1, 6.6), sail(0.95, 4.7), sail(1.85, 2.9), sail(2.45, 1.7), sail(1.2, 1.6), sail(0.1, 1.64)], cloth, 0.8, { snow: false, lit: 1.08 })
      for (const v of [2.8, 4, 5.2]) S.lineNow([sail(0.12, v), sail(2.42 - (v - 1.7) * 0.475, v + 0.06)], shade(cloth, 0.8), 0.025 * g)
    })
    S.sheet([at(0, 7.05, 0), at(-0.62, 6.9, 0.18), at(0, 6.72, 0)], '#a83428', 0.6, { snow: false })
  }
  S.add(at(0, 0.5, 0), () => {
    const list = mids.flatMap((i) => [-1, 1].map((w): [number, number] => [i, w])).filter(([i, w]) => near(i, w)).sort((a, b) => S.far(strake(...b, 0)[0]) - S.far(strake(...a, 0)[0]))
    for (const [i, w] of list) row(i, w, wood)
    if (back) S.sheetNow(stern, wood, 0.8, { snow: false })
    lines(list, wood, false)
    for (const w of [-1, 1]) {
      const own = list.filter(([, q]) => q === w).map(([i]) => i).sort((a, b) => a - b)
      if (!own.length) continue
      const pts = [...own, own[own.length - 1] + 1].map((i) => ribs[i])
      S.rodNow(pts.map(([u, wide, rim]) => at(u, rim, w * wide)), shade(wood, 1.25), 0.085 * g)
      S.lineNow(pts.map(([u, , , , keel]) => at(u, keel, 0)), '#2c2014', 0.035 * g)
    }
    if (back) S.rodNow([at(-2.85, 1.04, -0.62), at(-2.85, 1.04, 0.62)], shade(wood, 1.25), 0.085 * g)
    S.rodNow([at(3.05, 0.5, 0), at(3.12, 1.4, 0)], shade(wood, 1.1), 0.09 * g)
  }, 3)
}

/** The body of a coach: its side cut from one board, as deep as it is wide. */
function carriage(S: Solid, { p }: Item, style: string): void {
  const paint = p.color ?? { coach: '#5a2230', wagon: '#8a5c34', vardo: '#2e6a5a', sedan: '#2e3e62' }[style] ?? '#5a2230'
  const gold = p.color2 ?? '#d8a83e'
  const lit = p.lit ?? dusky(S)
  const { c } = S
  const glass = lit ? '#ffcf6a' : '#31405a'
  const glow = (at: P3, r: number): void => {
    if (lit) S.put(at, (k) => light(c, ...k.m(0, 0), r * k.k, 0.5), 9)
  }
  if (style === 'sedan') {
    for (const w of [-0.4, 0.4]) S.beam([-1.45, 0.72, w], [1.45, 0.72, w], 0.06, '#5a3a22', 0.7, S.sees([0, 0, w], [0, 0.7, w]) ? 2 : 0)
    for (const u of [-0.4, 0.4]) for (const w of [-0.3, 0.3]) S.beam([u, 0, w], [u, 0.2, w], 0.08, '#3a2416')
    S.layer = 1
    S.box(-0.46, 0.46, 0.18, 1.78, -0.38, 0.38, paint, {
      on: (k, half, _h, side) => {
        const w = half - 0.13
        if (side === 'back') return k.rect(-w, w, 0.1, 1.45, shade(paint, 1.15), 0.6)
        k.rect(-w, w, 0.84, 1.42, glass, 0.7)
        for (const e of [-1, 1]) k.shape([[e * w, 1.42], [0, 1.42], [e * w * 0.62, 1.12], [e * w, 0.84]], '#e8d8b8', 0.5)
        k.rect(-w, w, 0.1, 0.74, shade(paint, 1.2), 0.6)
        k.oval(0, 0.42, 0.12, 0.14, gold, 0.5)
      }
    })
    S.layer = 2
    taper(S, [0.56, 0.48], [0.3, 0.24], 1.77, 1.93, shade(paint, 0.7))
    S.layer = 3
    S.gable(-0.3, 0.3, -0.24, 0.24, 1.93, 0.1, shade(paint, 0.7), { hip: 0.3, rows: 0 })
    S.put([0, 2.06, 0], (k) => k.oval(0, 0, 0.05, 0.05, gold, 0.5), 4)
    return
  }
  const spokes = style === 'coach' ? gold : '#8a5c34'
  const track = 0.82
  for (const [u, r] of [[-1.25, 0.57], [1.3, 0.45]] as const) for (const w of [-track, track]) {
    const near = S.sees([0, 0, w], [u, r, w])
    S.layer = near ? 6 : 0
    S.wheel([u, r, w], r, near ? spokes : shade(spokes, 0.6), [0, 0, 1], 0.09)
  }
  S.layer = 1
  for (const u of [-1.25, 1.3]) S.beam([u, 0.5, -track], [u, 0.5, track], 0.08, '#4a3222')
  S.beam([1.6, 0.66, 0], [2.9, 0.56, 0], 0.09, '#6a4a2c', 0.7, S.sees([1, 0, 0], [1.9, 0.7, 0]) ? 7 : 0)
  const wide = 0.7
  if (style === 'wagon') {
    S.box(-1.85, 1.85, 0.62, 1.3, -wide, wide, paint, {
      on: (k, half, high, side) => {
        for (const v of [0.23, 0.45]) k.ln([[-half, v], [half, v]], shade(paint, 0.66), 0.02)
        for (const u of side === 'front' || side === 'back' ? [-1.2, 0, 1.2] : [-0.5, 0.5]) k.rect(u - 0.04, u + 0.04, -0.02, high + 0.06, shade(paint, 0.8), 0.6)
      }
    })
    S.layer = 3
    const cover = c.snow ? '#eef0f4' : '#e8dcc0'
    S.vault(-1.98, 1.9, -0.78, 0.78, 1.26, 1.6, cover, {
      full: 0.72,
      snow: false,
      ribs: [0.78, shade(cover, 0.8)],
      onEnd: (k) => {
        const hole = Array.from({ length: 11 }, (_, i): Pt => [Math.cos((i / 10) * PI) * 0.52, 0.12 + Math.sin((i / 10) * PI) * 1.12])
        k.shape(hole, '#3a2a1e', 0.7)
        k.ln(hole, shade(cover, 0.82), 0.05)
      }
    })
    // Its water cask, slung on the side.
    S.layer = 5
    for (const w of [-1, 1]) if (S.sees([0, 0, w], [0, 0.8, w])) caskAt(S, [-0.32, 0.86, w * 0.86], [0.18, 0.86, w * 0.86], 0.17)
    S.layer = 4
    S.box(1.85, 2.15, 0.95, 1.02, -0.6, 0.6, shade(paint, 0.9))
    return
  }
  if (style === 'vardo') {
    // Walls that lean out toward the roof.
    S.box(-1.85, 1.65, 0.7, 0.84, -wide - 0.02, wide + 0.02, gold, { thin: 0.7 })
    S.layer = 2
    taper(S, [1.7, 0.68], [1.86, 0.84], 0.84, 2.35, paint, {
      on: (k, half, _h, side) => {
        const pane = (u: number, w: number, v0: number, v1: number): void => {
          for (const e of [-1, 1]) k.rect(u + e * (w + 0.09) - 0.08, u + e * (w + 0.09) + 0.08, v0 - 0.02, v1 + 0.02, '#b83a2a', 0.6)
          k.rect(u - w, u + w, v0, v1, glass, 0.7)
          k.ln([[u, v0], [u, v1]], gold, 0.035)
          k.ln([[u - w, (v0 + v1) / 2], [u + w, (v0 + v1) / 2]], gold, 0.035)
        }
        if (side === 'front' || side === 'back') {
          for (const u of [-1.5, -0.42, 0.42, 1.5]) k.ln([[u, 0.03], [u * 1.06, 1.46]], gold, 0.045)
          for (const u of [-0.96, 0.96]) pane(u, 0.24, 0.62, 1.22)
          k.rect(-0.2, 0.2, 0.42, 0.92, shade(paint, 1.25), 0.5)
          k.oval(0, 0.67, 0.12, 0.13, gold, 0.4)
          return
        }
        for (const e of [-1, 1]) k.ln([[e * (half - 0.05), 0.03], [e * (half + 0.08), 1.46]], gold, 0.045)
        if (side === 'left') return pane(0, 0.24, 0.6, 1.2)
        // Its door, in two halves.
        k.rect(-0.3, 0.3, 0.02, 1.32, shade(paint, 1.3), 0.7)
        k.rect(-0.22, 0.22, 0.72, 1.24, glass, 0.6)
        k.ln([[-0.3, 0.64], [0.3, 0.64]], gold, 0.04)
      }
    })
    S.layer = 3
    S.vault(-2.12, 2.05, -0.98, 0.98, 2.32, 0.55, c.snow ? '#eef0f4' : '#8a3428', { ribs: [0.8, '#6e2820'], onEnd: (k) => k.rect(-0.8, 0.8, 0, 0.05, gold, 0.5) })
    S.layer = 4
    S.beam([-1.2, 2.7, 0.3], [-1.2, 3.18, 0.3], 0.14, '#3a3634')
    S.put([1.98, 1.75, -0.5], (k) => lamp(k.sub(0, 0, 1.1), lit), S.sees([1, 0, 0], [1.98, 1.75, 0]) ? 4 : 1)
    // Steps to the door.
    S.layer = S.sees([1, 0, 0], [1.7, 0.8, 0]) ? 5 : 0
    for (const [i, v] of [0.3, 0.6].entries()) S.box(1.75, 2.15 - i * 0.18, i * 0.3, v, -0.3, 0.3, '#8a5c34', { thin: 0.6 })
    glow([-0.96, 1.75, -0.8], 1.5)
    glow([0.96, 1.75, -0.8], 1.5)
    return
  }
  // A coach: a curved body slung between the wheels, a door with a crest, the driver's seat in front.
  for (const w of [-0.45, 0.45]) S.rod([[-1.75, 0.72, w], [-1, 0.55, w], [0.9, 0.55, w], [1.75, 0.85, w]], '#3a2a20', 0.07)
  S.layer = 2
  const side: Pt[] = [[-1.3, 0.8], [-0.9, 0.62], [0.8, 0.62], [1.05, 0.85], [1.12, 1.45], [1.25, 2.3], [-1.38, 2.3], [-1.32, 1.45]]
  S.add([0, 1.4, 0], () => {
    slab(S, side, -0.68, 0.68, paint, (k) => {
      k.dark([[-1.3, 0.8], [-0.9, 0.62], [0.8, 0.62], [1.05, 0.85], [1.08, 1.05], [-1.32, 1.05]], 0.18)
      k.shape([[-1.2, 1.5], [-0.6, 1.5], [-0.6, 2.12], [-1.24, 2.12]], glass, 0.7)
      k.shape([[0.55, 1.5], [1.02, 1.5], [1.1, 2.12], [0.55, 2.12]], glass, 0.7)
      k.rect(-0.46, 0.42, 0.68, 2.2, shade(paint, 1.16), 0.7)
      k.rect(-0.34, 0.3, 1.5, 2.1, glass, 0.7)
      k.shape([[-0.34, 2.1], [-0.02, 2.1], [-0.26, 1.8], [-0.34, 1.5]], '#e8d8b8', 0.4)
      k.oval(-0.02, 1.12, 0.17, 0.2, gold, 0.6)
      k.oval(-0.02, 1.12, 0.1, 0.12, shade(paint, 0.8), 0.4)
      k.ln([[-1.32, 1.44], [1.12, 1.44]], gold, 0.035)
    })
    // The windows in its ends.
    for (const [n, u0, u1] of [[1, 1.13, 1.23], [-1, -1.33, -1.37]] as const) {
      if (!S.sees([n, 0, 0], [u1, 1.8, 0])) continue
      S.sheetNow([[u0, 1.52, -0.42], [u0, 1.52, 0.42], [u1, 2.14, 0.42], [u1, 2.14, -0.42]], glass, 0.7, { snow: false, lit: 1.1 })
      S.lineNow([[u0, 1.44, -0.66], [u0, 1.44, 0.66]], gold, 0.035)
    }
  })
  S.layer = 3
  S.box(-1.52, 1.4, 2.28, 2.38, -0.8, 0.8, shade(paint, 0.62), { thin: 0.7 })
  S.layer = 3.5
  S.gable(-1.46, 1.34, -0.74, 0.74, 2.38, 0.17, shade(paint, 0.7), { hip: 0.6, rows: 0 })
  S.layer = 4
  for (const u of [-1.44, 1.32]) for (const w of [-0.72, 0.72]) S.put([u, 2.42, w], (k) => k.oval(0, 0, 0.055, 0.07, gold, 0.5))
  // The driver's seat, and a trunk behind.
  S.layer = S.sees([1, 0, 0], [1.3, 1.2, 0]) ? 4.5 : 1.5
  S.box(1.3, 1.9, 0.95, 1.14, -0.55, 0.55, '#6a2a24')
  S.sheet([[1.32, 1.14, -0.55], [1.32, 1.14, 0.55], [1.24, 1.66, 0.55], [1.24, 1.66, -0.55]], '#6a2a24')
  S.sheet([[1.75, 0.72, -0.5], [1.75, 0.72, 0.5], [2.12, 1.02, 0.5], [2.12, 1.02, -0.5]], '#3a2620', 0.7, { snow: false })
  S.layer = S.sees([-1, 0, 0], [-1.3, 1.2, 0]) ? 4.5 : 1.5
  S.box(-1.9, -1.38, 0.84, 1.28, -0.5, 0.5, '#6e4a2c', { on: (k, half, high) => [-half * 0.6, half * 0.6].forEach((u) => k.ln([[u, 0], [u, high]], '#3a2616', 0.05)) })
  for (const w of [-0.74, 0.74]) S.put([1.2, 1.7, w], (k) => lamp(k.sub(0, 0, 0.95), lit), S.sees([0, 0, w], [1.2, 1.7, w]) ? 5 : 1)
  glow([0, 1.8, S.sees([0, 0, -1], [0, 1.8, -0.7]) ? -0.7 : 0.7], 1.9)
}

export const GREAT_BUILDS: Builds = {
  cart(S, it) {
    const wood = cartWood(it)
    const { half, wide, bed } = CART
    cartWheels(S, wood, false)
    for (const u of [-0.85, 0.85]) S.beam([u, 0.45, -0.8], [u, 0.45, 0.8], 0.07, shade(wood, 0.6))
    if (!S.sees([1, 0, 0], [1.5, 0.7, 0])) shafts(S, wood)
    S.layer = 1
    S.add([0, bed, 0], () => {
      // Its floor, or the boards under it when it lies on its side.
      const above = S.sees([0, 1, 0], [0, bed, 0])
      if (!above && !it.fall) return
      S.sheetNow([[-half, bed, -wide], [half, bed, -wide], [half, bed, wide], [-half, bed, wide]], shade(wood, above ? 0.84 : 0.7), 0.6, { snow: above })
      if (!above || !S.c.snow) for (const w of [-0.35, 0, 0.35]) S.lineNow([[-half, bed, w], [half, bed, w]], shade(wood, 0.6), 0.014)
    }, 0.5)
    cartSides(S, wood, false)
  },

  stall(S, it) {
    const { p } = it
    const wood = '#7a5232'
    const goods = wareOf(p.style) ?? ['fruit', 'vegetables', 'bread', 'pottery', 'cloth'][Math.floor(S.c.r() * 5)]
    S.box(-1.5, 1.5, 0, 0.9, -0.7, 0.7, wood, { top: '#9a6a3a', on: boards(wood, 0.3), onTop: boardsOnTop('#9a6a3a', 1.5, 0.7, 4) })
    S.layer = 1
    if (landOf(p.style)) eastStall(S, it, false, stallDye(it))
    else stallPosts(S, false)
    S.layer = 2
    if (!it.fall) for (const [n, w] of [0.42, -0.02, -0.44].entries()) goodsRow(S, -1.36, 1.36, 0.9, w, goods, n * 3, 0.34)
  },

  carriage(S, it, _s, style) {
    carriage(S, it, style)
  },

  barrow(S, { p }, _s, style) {
    const wood = p.color ?? '#8a5c34'
    const goods = wareOf(p.style?.replace(/wheel|hand|push|cart|barrow/g, '')) ?? wareOf(p.text)
    const from = Math.floor(S.c.r() * 5)
    if (style === 'handcart') {
      const [half, wide] = [1.05, 0.42]
      for (const w of [-1, 1]) {
        const near = S.sees([0, 0, w], [0.1, 0.44, w * 0.5])
        S.layer = near ? 4 : 0
        S.wheel([0.1, 0.44, w * 0.5], 0.44, shade(wood, near ? 0.78 : 0.6))
      }
      S.layer = 1
      S.box(-half, half, 0.62, 0.72, -wide, wide, shade(wood, 0.85))
      const wall = (near: boolean): void => {
        for (const [n, a, b] of [[[0, 0, -1], [-half, -wide], [half, -wide]], [[0, 0, 1], [half, wide], [-half, wide]], [[1, 0, 0], [half, -wide], [half, wide]], [[-1, 0, 0], [-half, wide], [-half, -wide]]] as [P3, Pt, Pt][])
          if (S.sees(n, [(a[0] + b[0]) / 2, 0.8, (a[1] + b[1]) / 2]) === near) S.sheet([[a[0], near ? 0.62 : 0.72, a[1]], [b[0], near ? 0.62 : 0.72, b[1]], [b[0], 0.92, b[1]], [a[0], 0.92, a[1]]], shade(wood, near ? 1 : 0.75), 0.8, { snow: false })
      }
      wall(false)
      S.layer = 2
      goodsRow(S, -0.92, 0.92, 0.74, 0.18, goods, from, 0.3, 1.2)
      goodsRow(S, -0.92, 0.92, 0.74, -0.16, goods, from + 2, 0.3, 1.2)
      goodsRow(S, -0.55, 0.55, 0.92, 0, goods, from + 4, 0.3, 1.15)
      S.layer = 3
      wall(true)
      for (const w of [-0.34, 0.34]) {
        S.beam([1.05, 0.74, w], [1.75, 0.92, w], 0.06, shade(wood, 0.85))
        S.beam([0.95, 0.62, w], [0.95, 0, w], 0.055, shade(wood, 0.75), 0.6, S.sees([0, 0, w], [0.95, 0.3, w]) ? 3 : 0)
      }
      S.beam([1.72, 0.91, -0.34], [1.72, 0.91, 0.34], 0.05, shade(wood, 0.85))
      return
    }
    // Its wheel goes first; the handles are behind.
    S.wheel([0.72, 0.24, 0], 0.24, shade(wood, 0.78), [0, 0, 1], 0.07)
    for (const w of [-0.24, 0.24]) {
      S.beam([0.74, 0.25, w * 0.35], [-0.92, 0.54, w * 1.15], 0.055, shade(wood, 0.8))
      S.beam([-0.32, 0.36, w], [-0.42, 0, w * 1.1], 0.05, shade(wood, 0.75), 0.6)
    }
    S.layer = 1
    // A tray that widens upward.
    const lo: P3[] = [[-0.36, 0.34, -0.22], [0.4, 0.3, -0.2], [0.4, 0.3, 0.2], [-0.36, 0.34, 0.22]]
    const hi: P3[] = [[-0.5, 0.64, -0.34], [0.58, 0.62, -0.32], [0.58, 0.62, 0.32], [-0.5, 0.64, 0.34]]
    const near = (i: number): boolean => S.sees(WAYS[i], hi[i])
    const wall = (i: number): void => S.sheetNow([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], shade(wood, near(i) ? 1 : 0.7), 0.8, { snow: false })
    S.add([0, 0.4, 0], () => [0, 1, 2, 3].forEach((i) => near(i) || wall(i)))
    S.layer = 2
    if (goods) for (const w of [0.12, -0.12]) goodsRow(S, -0.36, 0.4, 0.5, w, goods, from, 0.24, 1.2)
    else
      S.put([0.03, 0.46, 0], (k) => {
        k.shape([[-0.42, 0], [-0.32, 0.24], [-0.05, 0.34], [0.22, 0.26], [0.42, 0]].map(([u, v]): Pt => [u * (S.broad ? 1 : 0.66), v]), '#7a6244')
        for (let i = 0; i < 5; i++) k.ln([[-0.2 + i * 0.08, 0.1], [-0.16 + i * 0.08, 0.2]], '#c8a860', 0.02)
      })
    S.add([0, 0.4, 0], () => [0, 1, 2, 3].forEach((i) => near(i) && wall(i)), 3)
  },

  crane(S, { p }) {
    const wood = p.color ?? '#6e4a2c'
    S.box(-0.95, 0.95, 0, 0.24, -0.6, 0.6, shade(wood, 0.8), { on: slats(shade(wood, 0.8), 2), onTop: boardsOnTop(shade(wood, 0.8), 0.95, 0.6, 5) })
    S.layer = 1
    for (const [u, w] of [[-0.8, 0], [0.8, 0], [0, -0.5], [0, 0.5]]) S.beam([u, 0.2, w], [0, 2.1, 0], 0.12, shade(wood, 0.9))
    S.beam([0, 0.2, 0], [0, 4.6, 0], 0.24, wood)
    S.layer = 2
    S.beam([0, 2.7, 0], [1.4, 4.85, 0], 0.11, wood)
    S.beam([-0.9, 3.9, 0], [2.6, 5.5, 0], 0.17, shade(wood, 1.1))
    // The great wheel that winds it, on the side of the mast.
    S.layer = S.sees([0, 0, -1], [0, 1.1, 0]) ? 3 : 0.5
    S.wheel([-0.62, 1.1, -0.42], 0.62, shade(wood, 1.2), [0, 0, 1], 0.2)
    S.beam([-0.62, 1.1, -0.42], [0, 1.1, 0], 0.08, wood)
    S.layer = 3
    S.wheel([2.55, 5.42, 0], 0.13, '#3a3634', [0, 0, 1], 0.08)
    S.line([[2.66, 5.42, 0], [2.66, 2.2, 0]], ROPE, 0.035)
    S.line([[2.5, 5.54, 0], [0.1, 4.45, 0], [-0.62, 1.7, -0.3]], ROPE, 0.03)
    for (const [u, w] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) S.line([[2.66, 2.2, 0], [2.66 + u, 1.86, w]], ROPE, 0.03)
    S.box(2.26, 3.06, 1.2, 1.86, -0.4, 0.4, '#a07644', { on: (k, half, high) => k.beam([-half + 0.05, 0.05], [half - 0.05, high - 0.05], 0.08, '#7a5630', 0.6) })
  },

  boat(S, it, s) {
    hull(S, it, s)
  },

  tent(S, { p }) {
    const [hw, d, h] = [1.3, 1.5, 1.9]
    const { c } = S
    const dye = p.color ?? '#c8a878'
    const col = c.snow ? mix(dye, '#f2f5fb', 0.55) : dye
    for (const e of [-1, 1])
      for (const w of [-1.1, 1.1]) {
        S.line([[e * hw * 0.62, 0.72, w], [e * 1.95, 0, w * 1.12]], ROPE, 0.025, S.sees([e, 0, 0], [e, 0.4, w]) ? 3 : -1)
        S.beam([e * 1.95, 0.12, w * 1.12], [e * 1.9, -0.02, w * 1.12], 0.05, '#6a4628', 0.6, 0)
      }
    S.layer = 1
    const side = (e: number): void => {
      S.sheetNow([[e * hw, 0, -d], [e * hw, 0, d], [0, h - 0.05, d], [0, h, -d]], col, 0.8, { lit: 0.98 })
      for (const t of [0.33, 0.67]) S.lineNow([[e * hw, 0, lerp(-d, d, t)], [0, h - 0.03, lerp(-d, d, t)]], shade(col, 0.72), 0.02)
      S.lineNow([[e * hw * 0.94, 0.09, -d], [e * hw * 0.94, 0.09, d]], shade(col, 0.72), 0.018)
    }
    const end = (w: number, front: boolean): void => {
      const k = S.face([0, 0, w], [1, 0, 0], [0, 1, 0], [0, 0, front ? -1 : 1])
      k.shape([[-hw, 0], [hw, 0], [0, h]], col)
      if (!front) return k.ln([[0, 0], [0, h - 0.05]], shade(col, 0.72), 0.02)
      k.shape([[-0.5, 0], [0.5, 0], [0, 1.62]], '#21160f', 0.8)
      for (const g of [-1, 1]) {
        k.shape([[0, 1.66], [g * 0.52, 0], [g * 0.86, 0.02], [g * 0.52, 0.62]], shade(col, 1.12), 0.8)
        k.ln([[g * 0.4, 0.66], [g * 0.62, 0.58]], '#7a5632', 0.035)
        k.ln([[g * 1.22, 0.08], [g * 0.1, 1.7]], shade(col, 0.78), 0.02)
      }
    }
    S.add([0, 0.9, 0], () => {
      for (const e of [-1, 1]) if (S.sees([e * h, hw, 0], [e * hw * 0.5, h / 2, 0])) side(e)
      if (S.sees([0, 0, -1], [0, 0.5, -d])) end(-d, true)
      if (S.sees([0, 0, 1], [0, 0.5, d])) end(d, false)
    })
    S.layer = 2
    for (const w of [-d, d]) S.beam([0, h - 0.1, w], [0, h + (w < 0 ? 0.38 : 0.16), w], 0.05, '#6a4628')
    S.sheet([[0, h + 0.38, -d], [0.34, h + 0.3, -d + 0.12], [0, h + 0.2, -d]], p.color2 ?? '#a83428', 0.7, { snow: false })
  },

  signpost(S, { p }) {
    const trade = tradeOf(p.style)
    for (const [u, w, r] of [[-0.14, 0.02, 0.12], [0.13, 0.04, 0.13], [0.02, -0.12, 0.1]] as const) S.put([u, 0, w], (k) => k.oval(0, 0.04, r, 0.08, '#8c867a', 0.7), w < 0 ? 2 : -1)
    if (trade) {
      S.post(-0.55, 0, 0, 3.05, 0.075, '#5a3a22')
      S.panel(0, (k) => ironArm(k.sub(0, 1.75), -0.48, 0.42, 1.06), [0, 2.4, 0], 1)
      S.layer = 2
      bothSides(S, [0, 1.75, 0], (B) => B.panel(0, (k) => hangingSign(k, trade, { board: p.color, gold: p.color2, text: p.text, chains: true }), [0, 0.4, 0]))
      return
    }
    S.post(0, 0, 0.02, 2.5, 0.07, '#6a4628', { end: '#a87c4c' })
    /** A pointed board on the post, its tip away to the right of S. */
    const arm = (v: number, turn: number, col: string): void =>
      S.part([0, v, 0], turn, (A) => {
        const front = A.sees([0, 0, -1], [0, 0, 0])
        A.add([0.4, 0, 0], () => {
          slab(A, [[-0.14, -0.13], [0.72, -0.13], [0.92, 0], [0.72, 0.13], [-0.14, 0.13]], front ? -0.12 : 0.08, front ? -0.08 : 0.12, col, (k) => {
            k.ln([[-0.06, 0.05], [0.62, 0.055]], shade(col, 0.74), 0.012)
            k.ln([[0.1, -0.03], [0.6, -0.025]], '#3a2a1c', 0.03)
            k.oval(0, 0, 0.018, 0.018, '#2a2018', 0.1)
          })
        })
      })
    S.layer = 1
    if (p.text) {
      const wide = Math.max(0.65, 0.085 * p.text.slice(0, 24).length + 0.2)
      const col = p.color ?? '#7a5434'
      bothSides(S, [0, 1.85, 0], (B) =>
        B.add([0, 0.3, 0], () =>
          slab(B, [[-wide, 0], [wide, 0], [wide, 0.62], [-wide, 0.62]], -0.13, -0.07, col, (k) => {
            planks(k, -wide, wide, 0, 0.62, col, 99)
            k.ln([[-wide, 0.31], [wide, 0.31]], shade(col, 0.72), 0.014)
            letters(k, p.text!, 0, 0.2, wide * 1.86, 0.36, p.color2 ?? '#f0e2bf')
          })
        )
      )
    } else arm(2.06, 0.25, '#a87c4a')
    arm(1.62, PI - 0.4, '#96693c')
  },

  'notice-board'(S, { p }, _s, style) {
    const wood = p.color ?? '#6e4a2c'
    const { r } = S.c
    const paper = (k0: Kit, u: number, v: number, w: number, h: number, a: number, col: string): void => {
      const k = k0.sub(u, v, 1, a)
      k.rect(-w, w, -h, h, col, 0.5)
      for (let y = h * 0.55; y > -h * 0.7; y -= 0.055) k.ln([[-w * 0.7, y], [w * (0.4 + r() * 0.3), y]], '#6a5a44', 0.012)
      k.oval(0, h * 0.86, 0.016, 0.016, '#b83a2a', 0.2)
    }
    const field = (hu: number, v0: number, v1: number, notes: [number, number, number, number, number, string][]): void =>
      S.add([0, (v0 + v1) / 2, 0], () =>
        slab(S, [[-hu, v0], [hu, v0], [hu, v1], [-hu, v1]], -0.05, 0.05, shade(wood, 1.24), (k, front) => {
          planks(k, -hu, hu, v0, v1, shade(wood, 1.24), 0.27)
          if (front) for (const n of notes) paper(k, ...n)
        })
      )
    if (style === 'post') {
      S.beam([0, 0, 0.09], [0, 2.1, 0.09], 0.13, wood)
      return field(0.4, 1.05, 1.85, [[-0.17, 1.5, 0.15, 0.2, 0.06, '#efe2c0'], [0.18, 1.4, 0.14, 0.18, -0.08, '#e6d4a8']])
    }
    for (const u of [-0.89, 0.89]) S.beam([u, 0, 0], [u, 2.15, 0], 0.14, wood)
    field(0.82, 0.85, 1.95, [
      [-0.56, 1.58, 0.17, 0.24, 0.05, '#f2e6c6'],
      [-0.12, 1.52, 0.2, 0.28, -0.04, '#ead8ae'],
      [0.4, 1.62, 0.16, 0.19, 0.09, '#f2e6c6'],
      [0.55, 1.18, 0.18, 0.2, -0.07, '#e2cfa0'],
      [-0.45, 1.08, 0.18, 0.15, -0.05, '#efe2c0'],
      [0.08, 1.04, 0.13, 0.13, 0.12, '#d8c49a']
    ])
    S.layer = 1
    S.gable(-1.1, 1.1, -0.32, 0.32, 2.08, 0.32, '#7a3e2a', { rows: 3, end: shade(wood, 1.1) })
    if (p.text)
      bothSides(S, [0, 1.84, 0], (B) =>
        B.add([0, 0.1, 0], () =>
          slab(B, [[-0.62, 0], [0.62, 0], [0.62, 0.23], [-0.62, 0.23]], -0.14, -0.08, shade(wood, 0.8), (k) => letters(k, p.text!, 0, 0.06, 1.18, 0.17, '#f4e6c2'))
        )
      )
  },

  barricade(S, { p }, _s, style) {
    const wood = p.color ?? '#7a5434'
    const { r } = S.c
    if (style === 'planks') {
      caskAt(S, [-1, 0, 0.22], [-1, 0.95, 0.22], 0.36)
      S.box(0.55, 1.35, 0, 0.8, 0.02, 0.45, '#9a7040', { on: slats('#9a7040', 4) })
      S.layer = 1
      for (const [i, [a, b, w]] of ([[[-1.45, 0.25], [1.3, 0.5], 0.22], [[-1.35, 0.95], [1.45, 0.72], 0.2], [[-1.2, 0.1], [0.4, 1.25], 0.17], [[1.2, 0.05], [-0.3, 1.18], 0.18]] as [Pt, Pt, number][]).entries()) {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1])
        const [nx, ny] = [(-(b[1] - a[1]) / l) * w * 0.5, ((b[0] - a[0]) / l) * w * 0.5]
        const w0 = -0.2 - (i % 4) * 0.05
        const col = shade(wood, 0.86 + r() * 0.3)
        S.add([0, 0.6, w0], () =>
          slab(S, [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], w0, w0 + 0.045, col, (k) => {
            for (const e of [a, b]) k.oval(e[0] * 0.93, e[1] * 0.93 + 0.04, 0.02, 0.02, '#2a2624', 0.2)
          })
        )
      }
      return
    }
    // A log on crossed stakes, every one of them sharp.
    S.tube([-1.5, 0.58, 0], [1.5, 0.58, 0], 0.085, 0.085, shade(wood, 0.8), { end: '#c89c60' })
    for (const dir of [1, -1])
      for (let i = 0; i < 6; i++) {
        const u = -1.25 + i * 0.5
        const [a, b]: [P3, P3] = [[u - dir * 0.16, 0, dir * 0.42], [u + dir * 0.16, 1.14, -dir * 0.42]]
        const tip: P3 = [b[0] + (b[0] - a[0]) * 0.16, b[1] + (b[1] - a[1]) * 0.16, b[2] + (b[2] - a[2]) * 0.16]
        S.tube(a, b, 0.043, 0.043, shade(wood, 0.9 + (i % 3) * 0.1), { plain: true })
        S.tube(b, tip, 0.045, 0.006, '#d8c09a', { plain: true })
      }
    for (const u of [-1, 0, 1]) S.tube([u - 0.05, 0.58, 0], [u + 0.05, 0.58, 0], 0.1, 0.1, '#c8b48a', { plain: true })
  },

  pillory(S, { p }, _s, style) {
    const wood = p.color ?? '#74502f'
    const board = (hu: number, v0: number, vm: number, v1: number, w: number, holes: Pt[]): void =>
      S.add([0, vm, w], () => {
        for (const [a, b, col] of [[v0, vm, wood], [vm, v1, shade(wood, 1.1)]] as const) slab(S, [[-hu, a], [hu, a], [hu, b], [-hu, b]], w - 0.05, w + 0.05, col)
        const front = S.sees([0, 0, -1], [0, vm, w])
        const k = S.face([0, 0, w + (front ? -0.05 : 0.05)], [1, 0, 0], [0, 1, 0])
        for (const [u, rad] of holes) k.oval(u, vm, rad, rad, '#1c130e', 0.7)
        k.rect(hu - 0.14, hu - 0.04, vm - 0.06, vm + 0.06, '#4a4a4c', 0.6)
        S.sheetNow([[-hu, v1, w - 0.05], [hu, v1, w - 0.05], [hu, v1, w + 0.05], [-hu, v1, w + 0.05]], shade(wood, 1.15), 0.5)
      })
    if (style === 'stocks') {
      for (const u of [-0.7, 0.7]) for (const w of [0.22, 0.42]) S.beam([u, 0, w], [u, 0.36, w], 0.07, shade(wood, 0.7))
      S.box(-0.85, 0.85, 0.35, 0.42, 0.16, 0.48, shade(wood, 0.95))
      for (const u of [-0.93, 0.93]) S.beam([u, 0, -0.18], [u, 0.9, -0.18], 0.1, shade(wood, 0.8))
      return board(0.88, 0.2, 0.5, 0.8, -0.18, [[-0.55, 0.075], [-0.2, 0.075], [0.2, 0.075], [0.55, 0.075]])
    }
    S.box(-0.9, 0.9, 0, 0.5, -0.65, 0.65, shade(wood, 0.92), { on: boards(wood, 0.3), onTop: boardsOnTop(wood, 0.9, 0.65, 5) })
    S.layer = 1
    S.beam([0, 0.5, 0], [0, 1.6, 0], 0.16, shade(wood, 0.8))
    for (const [u, w] of [[-0.4, 0], [0.4, 0], [0, -0.36], [0, 0.36]]) S.beam([u, 0.52, w], [0, 1.15, 0], 0.07, shade(wood, 0.8))
    S.layer = 2
    board(0.72, 1.55, 1.8, 2.05, 0, [[0, 0.13], [-0.45, 0.07], [0.45, 0.07]])
  },

  portal(S, { p }) {
    const col = p.color ?? '#7a6cf0'
    const stone = '#8a8492'
    const { c } = S
    S.box(-1.3, 1.3, 0, 0.22, -0.55, 0.55, stone)
    S.layer = 1
    S.box(-1.08, 1.08, 0.22, 0.4, -0.38, 0.38, shade(stone, 1.08))
    const [v, r, th] = [1.8, 1.42, 0.2]
    const on = p.lit !== false
    if (on)
      S.panel(0, (q) => {
        q.oval(0, v, r * 0.86, r * 0.86, shade(col, 0.55))
        q.oval(0, v, r * 0.72, r * 0.72, col, 0)
        for (let i = 0; i < 4; i++) q.ln(Array.from({ length: 11 }, (_, n): Pt => [Math.cos(i * 1.57 + n * 0.28) * r * (0.78 - n * 0.07), v + Math.sin(i * 1.57 + n * 0.28) * r * (0.78 - n * 0.07)]), mix(col, '#ffffff', 0.45 + i * 0.1), 0.06)
        q.oval(0, v, r * 0.18, r * 0.18, mix(col, '#ffffff', 0.85), 0)
        light(c, ...q.m(0, v), 4.6 * q.k, 1, col)
      }, [0, v, 0], 2)
    S.layer = 3
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i * PI) / 8, ((i + 1) * PI) / 8]
      const at = (t: number, q: number): Pt => [Math.cos(t) * r * q, v + Math.sin(t) * r * q]
      const own = shade(stone, 0.88 + (i % 3) * 0.1)
      const [m0, m1] = at((a + b) / 2, 0.9)
      S.add([m0, m1, 0], () =>
        slab(S, [at(a, 1), at(b, 1), at(b, 0.8), at(a, 0.8)], -th, th, own, (k) => i % 2 && k.oval(m0, m1, 0.05, 0.05, on ? mix(col, '#ffffff', 0.5) : '#4a4450', 0.4), 0.7)
      )
    }
  },

  shrine(S, it, s, style) {
    const { p } = it
    if (landOf(p.style)) return eastShrine(S, it, s, style)
    const on = p.lit !== false
    const holy = p.color2 ?? '#d8b04a'
    const roof = (hu: number, hw: number, v: number, rise: number, col: string, onEnd?: (k: Kit) => void): void => S.part([0, 0, 0], PI / 2, (G) => G.gable(-hw, hw, -hu, hu, v, rise, col, { rows: 2, end: shade(col, 1.08), onEnd }))
    if (style === 'tree-post') {
      const wood = p.color ?? '#6e4a2c'
      S.beam([0, 0, 0], [0, 1.3, 0], 0.12, wood)
      S.layer = 1
      S.box(-0.24, 0.24, 1.2, 1.86, -0.14, 0.14, shade(wood, 1.16), {
        on: (k, _h, _v, side) => {
          if (side !== 'front') return
          k.shape(archway(0, 0.17, 0.06, 0.42, 0.15), '#2a3a5a', 0.7)
          k.shape([[-0.08, 0.07], [0.08, 0.07], [0.05, 0.32], [-0.05, 0.32]], holy, 0.5)
          k.oval(0, 0.37, 0.045, 0.05, holy, 0.5)
        }
      })
      S.layer = 2
      roof(0.36, 0.24, 1.84, 0.32, '#6a3a28')
      S.layer = S.sees([0, 0, -1], [0, 0, 0]) ? 3 : -1
      return goodsRow(S, -0.2, 0.2, 0, -0.16, 'flowers', 1, 0.2)
    }
    const col = p.color ?? '#b4ac9c'
    S.box(-0.6, 0.6, 0, 0.3, -0.42, 0.42, shade(col, 0.88))
    S.layer = 1
    S.box(-0.5, 0.5, 0.3, 1.9, -0.32, 0.32, col, {
      on: (k, _h, _v, side) => {
        if (side !== 'front') return
        k.shape(archway(0, 0.32, 0.55, 1.15, 0.27), '#2c3450')
        k.shape([[-0.14, 0.56], [0.14, 0.56], [0.09, 1.02], [-0.09, 1.02]], '#ded6c4', 0.7)
        k.oval(0, 1.1, 0.07, 0.08, '#ded6c4', 0.6)
        k.ln(arc(0, 1.12, 0.14, 0.14, 0, 2 * PI, 14), holy, 0.025)
      }
    })
    S.layer = 2
    roof(0.64, 0.42, 1.88, 0.5, shade(col, 0.92), (k) => k.oval(0, 0.18, 0.09, 0.09, holy, 0.6))
    const front = S.sees([0, 0, -1], [0, 0.8, -0.32])
    S.layer = front ? 3 : 0.5
    S.box(-0.56, 0.56, 0.78, 0.85, -0.48, -0.32, shade(col, 1.1), { thin: 0.7 })
    S.layer += 0.1
    for (const [i, u] of [-0.46, -0.36, 0.36, 0.46].entries())
      S.put([u, 0.85, -0.4], (k) => {
        const h = 0.12 + (i % 2) * 0.06
        k.rect(-0.03, 0.03, 0, h, '#f3e6c2', 0.5)
        if (!on) return
        const [x, y] = k.m(0, h + 0.05)
        raw(S.c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(Math.max(1, 0.028 * k.k))}" ry="${f(Math.max(2, 0.065 * k.k))}" fill="#ffd27a"/>`)
      })
    if (on && front) S.put([0, 1.1, -0.4], (k) => light(S.c, ...k.m(0, 0), 1.8 * k.k, 0.6))
    S.layer = front ? 4 : -1
    goodsRow(S, -0.55, 0.55, 0, -0.5, 'flowers', 0, 0.4)
  },

  bell(S, it, s, style) {
    const { p } = it
    if (landOf(p.style)) return eastBell(S, it, s, style)
    const metal = p.color ?? '#b8863a'
    for (const e of [-1, 1]) {
      for (const w of [-0.34, 0.34]) S.beam([e * 0.72, 0, w], [e * 0.66, 2.1, w * 0.2], 0.11, WOOD)
      S.beam([e * 0.71, 0.5, -0.26], [e * 0.71, 0.5, 0.26], 0.07, shade(WOOD, 0.85))
    }
    S.layer = 1
    S.line([[0.02, 1.12, 0], [0.05, 0.6, 0]], ROPE, 0.03)
    S.put([0, 1.1, 0], (k) => k.oval(0, 0, 0.06, 0.07, IRON, 0.6))
    S.layer = 2
    S.beam([0, 1.88, 0], [0, 2.08, 0], 0.1, IRON)
    S.turned(0, 0, [[0.36, 1.16], [0.25, 1.36], [0.2, 1.7], [0.12, 1.9]], metal, { top: metal, lines: [[1.24, shade(metal, 0.66), 0.025]] })
    S.layer = 3
    S.beam([-0.84, 2.13, 0], [0.84, 2.13, 0], 0.15, WOOD)
    S.layer = 4
    S.gable(-0.95, 0.95, -0.45, 0.45, 2.2, 0.36, '#6a3e2a', { rows: 3, end: WOOD })
  },

  kiln(S, { p }) {
    const stone = p.color ?? '#a8a090'
    const lit = p.lit !== false
    const { r } = S.c
    taper(S, [2.2, 2.1], [1.55, 1.5], 0, 3.5, stone, {
      on: (k, half, high, side) => {
        const wide = (v: number): number => half - v * 0.186
        for (let v = 0.34, row = 0; v < high; v += 0.34, row++) {
          k.ln([[-wide(v), v], [wide(v), v]], shade(stone, 0.7), 0.016)
          for (let u = -wide(v) + (row % 2 ? 0.28 : 0.55); u < wide(v); u += 0.58) k.ln([[u, v], [u, v - 0.34]], shade(stone, 0.75), 0.014)
        }
        for (let i = 0; i < 12; i++) {
          const v = Math.floor(r() * 9) * 0.34 + 0.02
          const u = (r() * 2 - 1) * (wide(v) - 0.6)
          k.dark([[u, v], [u + 0.5, v], [u + 0.5, v + 0.28], [u, v + 0.28]], 0.09, r() < 0.5 ? '#000' : '#fff0d8')
        }
        if (side !== 'front') return
        k.shape(archway(0, 0.86, 0, 1.1, 0.74), shade(stone, 1.14))
        for (let i = 1; i < 9; i++) k.ln([[Math.cos((i / 9) * PI) * 0.66, 1.1 + Math.sin((i / 9) * PI) * 0.54], [Math.cos((i / 9) * PI) * 0.86, 1.1 + Math.sin((i / 9) * PI) * 0.74]], shade(stone, 0.68), 0.02)
        k.shape(archway(0, 0.66, 0, 1.05, 0.56), lit ? '#4a1a0c' : '#1c1310')
        if (!lit) return
        k.oval(0, 0.3, 0.52, 0.28, '#f0742a', 0.4)
        k.oval(0, 0.24, 0.36, 0.17, '#ffd474', 0)
        const [x, y] = k.m(0, 0.3)
        S.c.moves?.push({ kind: 'coals', x, y, w: k.k, h: k.k })
        light(S.c, x, y, 4.2 * k.k, 0.9)
      }
    })
    S.layer = 1
    S.box(-1.7, 1.7, 3.46, 3.82, -1.64, 1.64, shade(stone, 0.92), { onTop: (k) => k.oval(0, 0, 1.1, 1.1, '#2a2420', 0.7) })
    S.layer = -1
    for (const [u, w, q] of [[-1.5, -2.2, 0.2], [-1.2, -2.3, 0.16], [1.35, -2.25, 0.22], [2.3, 1.2, 0.2], [-2.3, 0.6, 0.18]] as const) S.put([u, 0, w], (k) => k.oval(0, q * 0.7, q, q * 0.75, shade(stone, 0.86), 0.7), S.far([u, 0, w]) < S.far([0, 0, 0]) ? 1 : -1)
  },

  gallows(S, { p }) {
    const wood = p.color ?? '#6a4a2c'
    S.box(-1.6, 1.6, 0, 1, -1, 1, shade(wood, 0.95), { on: boards(wood, 0.32), onTop: boardsOnTop(wood, 1.6, 1, 7) })
    S.layer = S.sees([0, 0, -1], [0, 0.5, -1]) ? 1 : -1
    for (let i = 0; i < 4; i++) S.box(0.75, 1.45, 0, 1 - i * 0.24, -1.2 - i * 0.2, -1 - i * 0.2, shade(wood, 1.12))
    S.layer = 2
    S.beam([-1.11, 1, 0], [-1.11, 4.6, 0], 0.22, wood)
    S.beam([-1.05, 3.55, 0], [-0.3, 4.42, 0], 0.14, wood)
    for (const w of [-0.6, 0.6]) S.beam([-1.11, 1, w], [-1.11, 1.9, 0], 0.12, wood)
    S.layer = 3
    S.beam([-1.34, 4.51, 0], [0.86, 4.51, 0], 0.22, shade(wood, 1.1))
    S.line([[0.5, 4.4, 0], [0.5, 3.34, 0]], ROPE, 0.045)
    S.panel(0, (k) => {
      for (const v of [3.36, 3.42, 3.48]) k.ln([[0.455, v], [0.545, v + 0.02]], shade(ROPE, 0.8), 0.045)
      k.ln(arc(0.5, 3.14, 0.13, 0.2, 0, 2 * PI, 14), ROPE, 0.045)
    }, [0.5, 3.2, 0])
  },

  windmill(S, { p }) {
    const wall = p.color ?? '#d8cdb4'
    const cap = p.color2 ?? '#6e5640'
    const { c } = S
    const lit = p.lit ?? dusky(S)
    const rad = (v: number): number => 2.2 - v * 0.083
    S.turned(0, 0, [[2.2, 0], [rad(8.5), 8.5]], wall, { top: wall })
    S.turned(0, 0, [[2.3, 0], [2.3, 0.35]], '#98907f', { plain: true })
    const on = (a: number, v: number, draw: (k: Kit) => void, layer = 1): void => S.mark([Math.sin(a) * rad(v), v, -Math.cos(a) * rad(v)], [Math.sin(a), 0, -Math.cos(a)], draw, layer)
    for (let i = 0; i < 44; i++) {
      const v = 0.5 + c.r() * 7.6
      const tone = shade(wall, 0.9 + c.r() * 0.16)
      on(c.r() * 2 * PI, v, (k) => k.rect(-0.18, 0.2, 0, 0.17, tone, 0.35))
    }
    // A door, small windows, and a boarded cap that carries the sails.
    on(0, 0.3, (k) => {
      k.shape(archway(0, 0.6, 0, 1.6, 0.45), shade(wall, 0.76))
      k.shape(archway(0, 0.47, 0, 1.55, 0.36), '#6a4426')
      planks(k, -0.47, 0.47, 0.02, 1.65, '#6a4426', 0.19)
    }, 1.1)
    for (const [a, v] of [[0.55, 3.1], [-0.4, 5.3], [0.35, 7], [2.2, 3.4], [-2.3, 4.6], [3.1, 6.4], [1.6, 5.6], [-1.5, 2.8]] as Pt[])
      on(a, v, (k) => {
        k.rect(-0.3, 0.3, -0.08, 0.72, shade(wall, 0.72), 0.7)
        k.rect(-0.22, 0.22, 0, 0.64, lit ? '#ffcf6a' : '#33404f', 0.6)
        k.ln([[0, 0], [0, 0.64]], '#5a3a22', 0.04)
        if (lit) light(c, ...k.m(0, 0.3), 1.4 * k.k, 0.45)
      }, 1.1)
    S.layer = 2
    // Still going up: no cap on it yet, or only the ribs of one, and its sails come last.
    const work = S.harm?.work
    if (work && !['repairs', 'nearly-done'].includes(work)) {
      if (work !== 'roofing') return
      const wood = S.harm!.wood
      for (const [r0, v0, r1, v1] of [[1.72, 8.45, 1.55, 9.4], [1.55, 9.4, 0.95, 10.15], [0.95, 10.15, 0.08, 10.5]]) for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 2 * PI
        const b = ((i + 1) / 10) * 2 * PI
        S.beam([Math.sin(a) * r0, v0, Math.cos(a) * r0], [Math.sin(a) * r1, v1, Math.cos(a) * r1], 0.1, wood, 0.5, Math.cos(a) > 0 ? 2 : 3)
        S.beam([Math.sin(a) * r0, v0, Math.cos(a) * r0], [Math.sin(b) * r0, v0, Math.cos(b) * r0], 0.09, wood, 0.5, Math.cos(a) > 0 ? 2 : 3)
      }
      return
    }
    const roof = c.snow ? mix(cap, '#f2f5fb', 0.75) : cap
    S.turned(0, 0, [[1.72, 8.4], [1.55, 9.4], [0.95, 10.15], [0.1, 10.5]], roof, { top: roof, lines: [[8.75, shade(cap, 0.7), 0.035], [9.2, shade(cap, 0.7), 0.035], [9.7, shade(cap, 0.7), 0.035]] })
    const front = S.sees([0, 0, -1], [0, 9.2, -2.1])
    S.beam([0, 9.2, -1.4], [0, 9.2, -2.15], 0.4, '#4a3020', 0.7, front ? 3 : 0)
    const a0 = 0.35 + (c.r() - 0.5) * 0.3
    S.add([0, 9.2, -2.15], () => {
      const hub = S.face([0, 9.2, -2.15], [1, 0, 0], [0, 1, 0], [0, 0, front ? -1 : 1])
      for (let i = 0; i < 4; i++) {
        const w = hub.sub(0, 0, 1, a0 + (i * PI) / 2)
        const sail = '#efe2c4'
        const h = S.harm
        if (h && h.r() < 0.35 + h.much) {
          // Its cloth is gone or in rags; the frame may have snapped.
          const end = h.r() < h.much ? 2.4 + h.r() * 2.4 : 6
          if (h.r() < 0.6) w.shape([[1.1, 0.06], [end * 0.8, 0.06], [end * 0.62, 0.4], [end * 0.7, 0.62], [end * 0.45, 0.8], [end * 0.5, 1.02], [1.1, 1.02]], shade(sail, 0.92), 0.6)
          for (let u = 1.6; u < end; u += 0.55) if (h.r() > 0.2) w.ln([[u, 0.06], [u, h.r() < 0.3 ? 0.6 : 1.02]], '#6e5234', 0.06)
          for (const v of [0.38, 0.7, 1.02]) w.ln([[1.1, v], [end * (0.7 + h.r() * 0.3), v]], '#6e5234', 0.05)
          w.beam([0, 0], [end + 0.1, 0], 0.17, '#6a4426', 0.8)
          continue
        }
        w.shape([[1.1, 0.06], [6, 0.06], [6, 1.02], [1.1, 1.02]], shade(sail, 0.98), 0.8)
        for (let u = 1.6; u < 6; u += 0.55) w.ln([[u, 0.06], [u, 1.02]], '#8a6a44', 0.05)
        for (const v of [0.38, 0.7]) w.ln([[1.1, v], [6, v]], '#8a6a44', 0.045)
        w.beam([0, 0], [6.1, 0], 0.17, '#6a4426', 0.8)
      }
      hub.oval(0, 0, 0.32, 0.32, '#4a3020')
      hub.oval(0, 0, 0.12, 0.12, '#c8963c', 0.6)
    }, front ? 4 : -1)
  },

  scaffold(S, { p }) {
    const wood = p.color ?? '#a87c48'
    const [hu, hw, tall] = [1.75, 0.55, 5.4]
    // Floor by floor from the ground up.
    const floors = [0, 1.9, 3.7, tall]
    for (let n = 0; n < 3; n++) {
      S.layer = n * 2
      for (const w of [-hw, hw]) {
        for (const u of [-hu, 0, hu]) S.beam([u, floors[n], w], [u, floors[n + 1], w], 0.09, shade(wood, w > 0 ? 0.86 : 1))
        if (n) S.beam([-hu, floors[n] + 0.85, w], [hu, floors[n] + 0.85, w], 0.06, wood)
      }
      if (n < 2) {
        S.beam(n ? [hu, 2, -hw] : [-hu, 0.2, -hw], [0, floors[n + 1] - 0.1, -hw], 0.06, shade(wood, 0.9))
        S.layer = n * 2 + 1
        S.box(-hu - 0.1, hu + 0.1, floors[n + 1] - 0.09, floors[n + 1], -hw - 0.08, hw + 0.08, shade(wood, 1.1), { onTop: boardsOnTop(wood, hu, hw, 4) })
      }
      if (n !== 1) continue
      S.layer = 2
      S.turned(-1.1, 0, [[0.17, 1.9], [0.21, 2.22]], '#7e5634', { top: '#b8b0a0', lines: [[1.98, IRON, 0.02], [2.14, IRON, 0.02]] })
      for (let b = 0; b < 6; b++) S.box(-0.5 + (b % 2) * 0.26, -0.26 + (b % 2) * 0.26, 1.9 + Math.floor(b / 2) * 0.1, 1.99 + Math.floor(b / 2) * 0.1, -0.1, 0.08, b % 3 ? '#a8553c' : '#b86a4c', { thin: 0.5 })
    }
    S.layer = S.sees([0, 0, -1], [0, 1, -hw]) ? 2.5 : -1
    ladder(S, 0.9, [0, -1], [2.05, -hw - 0.06], '#8a6238', 0.2)
  },

  stage(S, { p }, _s, style) {
    const cloth = p.color ?? '#a03030'
    const trim = p.color2 ?? '#e0b448'
    const pale = '#efe2c4'
    if (style === 'puppet') {
      const stripes = (k: Kit, half: number, v0: number, v1: number): void => {
        const n = Math.round(half / 0.094)
        for (let i = 0; i < n; i++) k.rect(-half + (2 * half * i) / n, -half + (2 * half * (i + 1)) / n, v0, v1, i % 2 ? pale : cloth, 0.6)
      }
      S.box(-0.75, 0.75, 0, 2.3, -0.4, 0.4, cloth, {
        on: (k, half, high, side) => {
          if (side !== 'front') return stripes(k, half, 0, high)
          stripes(k, half, 0, 1.08)
          k.rect(-0.75, 0.75, 1.12, 2.3, '#2a2030')
          k.shape(moonShape(0.42, 2.0, 0.13), '#f0e2a0', 0.4)
          for (const [u, col] of [[-0.24, '#4a7ab8'], [0.2, '#4a9a5a']] as const) {
            k.shape([[u - 0.13, 1.14], [u + 0.13, 1.14], [u + 0.07, 1.42], [u - 0.07, 1.42]], col, 0.6)
            k.oval(u, 1.5, 0.085, 0.095, '#e8c49a', 0.6)
            k.shape([[u - 0.1, 1.54], [u + 0.1, 1.54], [u + 0.03, 1.72]], shade(col, 0.7), 0.5)
          }
          for (const s of [-1, 1]) k.shape([[s * 0.75, 2.3], [s * 0.42, 2.3], [s * 0.6, 1.75], [s * 0.66, 1.15], [s * 0.75, 1.15]], cloth, 0.7)
        }
      })
      S.layer = 1
      if (S.sees([0, 0, -1], [0, 1.1, -0.4])) S.box(-0.84, 0.84, 1.06, 1.16, -0.52, -0.4, trim, { thin: 0.7 })
      S.layer = 2
      taper(S, [0.86, 0.5], [0.86, 0.5], 2.2, 2.34, cloth, { on: (k, half) => stripes(k, half, -0.06, 0.14) })
      S.layer = 3
      S.gable(-0.88, 0.88, -0.52, 0.52, 2.34, 0.5, cloth, { hip: 0.88, rows: 0 })
      S.put([0, 2.88, 0], (k) => k.oval(0, 0, 0.06, 0.06, trim, 0.6), 4)
      return
    }
    const wood = '#8a6038'
    const back = 0.95
    S.box(-2.2, 2.2, 0, 0.95, -1.05, 1.05, shade(wood, 0.95), {
      top: wood,
      on: (k, half, high, side) => {
        planks(k, -half, half, 0, high, wood, 0.31)
        if (side === 'back') return
        const n = Math.round(half / 0.366)
        const at = (i: number): number => -half + (2 * half * i) / n
        for (let i = 0; i < n; i++) k.shape([[at(i), high], [at(i + 1), high], [at(i + 0.75), 0.7], [at(i + 0.5), 0.64], [at(i + 0.25), 0.7]], i % 2 ? pale : cloth, 0.6)
      },
      onTop: boardsOnTop(wood, 2.2, 1.05, 7)
    })
    const front = S.sees([0, 0, -1], [0, 2, back])
    S.layer = 1
    for (const u of [-2.1, 2.1]) S.beam([u, 0.95, back], [u, 3.75, back], 0.13, shade(wood, 0.8))
    S.panel(back, (k) => {
      if (!front) {
        // Behind the scenes: bare cloth on a frame.
        k.rect(-2.05, 2.05, 0.95, 3.6, '#c8b894')
        for (const v of [1.8, 2.7]) k.rect(-2.05, 2.05, v, v + 0.1, shade(wood, 0.9), 0.6)
        return k.beam([-1.9, 1.05], [1.9, 3.5], 0.1, shade(wood, 0.9), 0.6)
      }
      k.rect(-2.05, 2.05, 0.95, 3.5, '#5a6a8a')
      k.shape([[-2.05, 0.95], [2.05, 0.95], [2.05, 1.7], [1.2, 2.2], [0.5, 1.6], [-0.4, 2.35], [-1.3, 1.7], [-2.05, 2.1]], '#6a8a5a', 0.4)
      k.oval(1.2, 2.9, 0.26, 0.26, '#f0e0a0', 0.4)
    }, [0, 2, back])
    if (front) S.layer = 2
    const w = back - 0.18
    S.panel(w, (k) => {
      if (front)
        for (const s of [-1, 1]) {
          k.shape([[s * 2.1, 3.6], [s * 1.2, 3.6], [s * 1.55, 2.6], [s * 1.75, 0.95], [s * 2.1, 0.95]], cloth)
          k.ln([[s * 1.95, 3.5], [s * 1.95, 1]], shade(cloth, 0.7), 0.03)
          k.ln([[s * 1.7, 3.4], [s * 1.84, 1]], shade(cloth, 0.7), 0.03)
        }
      for (let i = 0; i < 10; i++) k.shape([[-2.15 + i * 0.43, 3.75], [-1.72 + i * 0.43, 3.75], [-1.72 + i * 0.43, 3.45], [-1.935 + i * 0.43, 3.28], [-2.15 + i * 0.43, 3.45]], i % 2 ? trim : cloth, 0.6)
    }, [0, 2, w], front ? 2 : 0.5)
    S.layer = S.sees([0, 0, -1], [0, 0.5, -1.05]) ? 3 : -1
    for (let i = 0; i < 3; i++) S.box(-2, -1.2, 0, 0.72 - i * 0.24, -1.25 - i * 0.2, -1.05 - i * 0.2, '#9a6e42', { thin: 0.7 })
  },

  grave(S, { p }) {
    const { c } = S
    const lean = (c.r() - 0.5) * 0.14
    const cross = p.style === 'cross'
    const stone = p.color ?? (cross ? '#8a8478' : '#9a968c')
    // A low mound of earth in front.
    S.add([0, 0, -0.55], () => {
      const pts = Array.from({ length: 16 }, (_, i): P3 => [Math.cos((i * PI) / 8) * 0.38, 0, -0.55 + Math.sin((i * PI) / 8) * 0.55])
      const own = c.snow ? '#e6ebf2' : '#5e5a3c'
      S.sheetNow(pts, own, 0.4, { snow: false })
      S.sheetNow(pts.map(([u, , w]): P3 => [u * 0.7, 0.13, -0.55 + (w + 0.55) * 0.75]), mix(own, '#ffffff', 0.1), 0, { snow: false })
    }, -1)
    const shape: Pt[] = cross
      ? [[-0.08, 0], [0.08, 0], [0.08, 0.75], [0.3, 0.75], [0.3, 0.9], [0.08, 0.9], [0.08, 1.15], [-0.08, 1.15], [-0.08, 0.9], [-0.3, 0.9], [-0.3, 0.75], [-0.08, 0.75]]
      : [[-0.3, 0], [0.3, 0], [0.3, 0.65], ...arc(0, 0.65, 0.3, 0.25, 0, PI, 8), [-0.3, 0.65]]
    S.add([0, 0.5, 0], () =>
      slab(S, shape.map(([u, v]): Pt => [u + lean * v, v]), -0.07, 0.07, stone, (k, front) => {
        if (cross || !front) return
        for (const [v, h] of [[0.62, 0.15], [0.54, 0.18], [0.46, 0.12]]) k.ln([[-h + lean * v, v], [h + lean * v, v]], shade(stone, 0.62), 0.022)
        k.oval(lean * 0.75, 0.75, 0.05, 0.05, shade(stone, 0.8), 0.4)
      })
    )
    if (c.snow) S.put([lean, cross ? 1.15 : 0.88, 0], (k) => k.snow(cross ? -0.09 : -0.16, cross ? 0.09 : 0.16, 0, 0.07), 1)
  },

  banner(S, { p }) {
    const col = p.color ?? CLOTHS[Math.floor(S.c.r() * CLOTHS.length)]
    const pole = '#4a3020'
    for (const [u, w] of [[-0.12, 0.04], [0.12, 0.06], [0, -0.1]]) S.put([u, 0, w], (k) => k.oval(0, 0.05, 0.13, 0.08, '#8c867a', 0.7), w < 0 ? 1 : -1)
    S.beam([0, 0, 0], [0, 5.3, 0], 0.09, pole)
    S.put([0, 5.34, 0], (k) => k.oval(0, 0, 0.07, 0.07, p.color2 ?? '#d8b04a', 0.6), 1)
    S.beam([-0.55, 5.05, -0.07], [0.55, 5.05, -0.07], 0.06, pole, 0.7, 1)
    S.panel(-0.08, (k, front) => {
      k.shape([[-0.45, 5], [0.45, 5], [0.45, 2.9], [0, 3.3], [-0.45, 2.9]], col)
      k.ln([[-0.38, 4.94], [-0.38, 3.06]], p.color2 ?? '#d8b04a', 0.03)
      k.ln([[0.38, 4.94], [0.38, 3.06]], p.color2 ?? '#d8b04a', 0.03)
      if (front) k.oval(0, 4.2, 0.17, 0.17, p.color2 ?? '#d8b04a', 0.6)
    }, [0, 4, -0.08], 1)
  },

  pillar(S, it, s) {
    const { p } = it
    // Out in the open a pillar is a standing stone in any land.
    if (landOf(p.style) && (s.kind !== 'open' || /column/.test(p.style ?? ''))) return eastPillar(S, it, s.kind === 'room' ? s.ceil : 5)
    const col = p.color
    const { c } = S
    if (s.kind === 'open' && p.style !== 'column') {
      // In open land a pillar is a standing stone or waymarker: rough, leaning a touch, lichened.
      const h = p.style === 'post' ? 1.4 : 2.4 + c.r() * 0.8
      const [lean, sag, own] = [(c.r() - 0.5) * 0.25, 0.8 + c.r() * 0.15, col ?? '#8f8a80']
      const ring = (hu: number, hw: number, v: number, off: number): P3[] => ([[-hu, v, -hw], [hu, v * (v ? sag : 1), -hw], [hu * 0.94, v * (v > 1.8 ? 0.94 : 1), hw], [-hu, v, hw]] as P3[]).map(([u, y, w]): P3 => [u + off, y, w])
      const rows = [ring(0.48, 0.3, 0, 0), ring(0.44, 0.27, h * 0.5, lean * 0.5), ring(0.28, 0.2, h, lean)]
      S.add([0, h / 2, 0], () => {
        if (S.sees([0, 1, 0], rows[2][0])) S.sheetNow(rows[2], own, 0.7)
        for (const j of [0, 1]) for (let i = 0; i < 4; i++) if (S.sees(WAYS[i], rows[j][i])) S.sheetNow([rows[j][i], rows[j][(i + 1) % 4], rows[j + 1][(i + 1) % 4], rows[j + 1][i]], own, 0.7, { snow: false })
        for (let i = 0; i < 6; i++) {
          const [u, v] = [(c.r() - 0.5) * 0.5, h * (0.15 + c.r() * 0.6)]
          const k = S.here([u, v, 0])
          k.dark([[-0.07, 0], [0.05, -0.03], [0.09, 0.05], [-0.02, 0.09]], 0.5, i % 2 ? '#6a7a4a' : shade(own, 0.7))
        }
      })
      return
    }
    const top = s.kind === 'room' ? s.ceil : 6
    const w = it.thick ?? 1
    const [stone, base] = [col ?? '#cfc6b4', col ?? '#b8b0a0']
    S.box(-0.45 * w, 0.45 * w, 0, 0.3 * w, -0.45 * w, 0.45 * w, base)
    S.layer = 1
    S.tube([0, 0.3 * w, 0], [0, 0.42 * w, 0], 0.4 * w, 0.38 * w, base, { plain: true })
    S.layer = 2
    S.tube([0, 0.42 * w, 0], [0, top - 0.4 * w, 0], 0.33 * w, 0.3 * w, stone, { staves: 12 })
    S.layer = 3
    S.tube([0, top - 0.44 * w, 0], [0, top - 0.3 * w, 0], 0.32 * w, 0.42 * w, base, { plain: true })
    S.layer = 4
    S.box(-0.45 * w, 0.45 * w, top - 0.3 * w, top, -0.45 * w, 0.45 * w, base)
  },

  steps(S, { p }) {
    for (let i = 0; i < 3; i++) {
      S.layer = i
      S.box(-1.8 + i * 0.25, 1.8 - i * 0.25, i * 0.22, (i + 1) * 0.22, -1 + i * 0.4, 1, p.color ?? STONE)
    }
  },

  rug(S, { p }, s) {
    const half = s.kind === 'room' ? 1.5 : 1.2
    S.add([0, 0.01, 0], () => {
      const k = S.face([0, 0.01, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
      const [a, b] = [p.color ?? '#7d2a1a', p.color2 ?? '#d8b04a']
      k.rect(-half, half, -0.9, 0.9, a, 0.6)
      k.rect(-half + 0.14, half - 0.14, -0.76, 0.76, b, 0.3)
      k.rect(-half + 0.19, half - 0.19, -0.71, 0.71, a, 0.3)
    })
  }
}
