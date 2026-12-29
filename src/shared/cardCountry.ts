import { clamp, light, shade, type Pt } from './cardDraw'
import { bird, planks } from './cardCityDraw'
import { IRON, WOOD, boards, boardsOnTop, caskAt, dusky, slab, slats, type Build } from './cardFurniture'
import { ware, wareOf } from './cardWares'
import { STONE, stones } from './cardYard'
import { archway, ladder } from './cardGreat'
import { flock, grazer } from './cardFigures'
import type { Kit } from './cardKit'
import type { P3, Solid } from './cardSolid'
import type { Item } from './cardTypes'

/** The things of farms, vineyards and orchards, at any angle (2026-12-25): barns and mills, pens and gates, tools and harvests. */

const PI = Math.PI
const STRAW = '#d2b258'
const OLD = '#8f7453'
const HAY = [0.7, 0.85, 1.2, 1.35]

/** Loose hay or straw in a heap, `hu` by `hw` metres to each side. */
function hay(S: Solid, u: number, v: number, w: number, hu: number, h: number, col = STRAW): void {
  const { r } = S.c
  S.put([u, v, w], (k) => {
    const edge = Array.from({ length: 13 }, (_, i): Pt => [Math.cos(PI - (i / 12) * PI) * hu * (0.92 + r() * 0.12), Math.sin((i / 12) * PI) ** 0.8 * h * (0.9 + r() * 0.16)])
    k.shape([[-hu, -0.03], ...edge, [hu, -0.03]], col, 0.7)
    for (let i = 0; i < 26; i++) {
      const [a, b] = [(r() * 2 - 1) * hu * 0.86, r()]
      const y = b * h * Math.sqrt(1 - (a / hu) ** 2) * 0.9
      k.ln([[a - 0.05, y + 0.05], [a + 0.05 + (r() - 0.5) * 0.08, y - 0.04]], shade(col, HAY[i % 4]), 0.016)
    }
    k.snow(-hu * 0.7, hu * 0.7, h * 0.92, 0.09)
  })
}

/** A window with a shutter to each side. */
function window(S: Solid, k: Kit, u: number, v: number, lit: boolean, shutter: string): void {
  k.rect(u - 0.36, u + 0.36, v - 0.06, v + 0.82, '#5a4632', 0.7)
  k.rect(u - 0.28, u + 0.28, v, v + 0.74, lit ? '#ffcf6a' : '#33404f', 0.5)
  k.ln([[u, v], [u, v + 0.74]], '#5a4632', 0.05)
  k.ln([[u - 0.28, v + 0.4], [u + 0.28, v + 0.4]], '#5a4632', 0.04)
  for (const e of [-1, 1]) k.rect(u + e * 0.54 - 0.17, u + e * 0.54 + 0.17, v - 0.04, v + 0.8, shutter, 0.6)
  if (lit) light(S.c, ...k.m(u, v + 0.35), 1.6 * k.k, 0.5)
}
const doorOn = (k: Kit, u: number, half: number, high: number, wood: string): void => {
  k.rect(u - half - 0.1, u + half + 0.1, 0, high + 0.12, shade(wood, 0.7), 0.7)
  k.rect(u - half, u + half, 0, high, wood, 0.6)
  planks(k, u - half, u + half, 0, high, wood, 0.2)
  for (const v of [high * 0.22, high * 0.78]) k.ln([[u - half, v], [u + half * 0.6, v]], IRON, 0.05)
  k.oval(u + half * 0.7, high * 0.5, 0.05, 0.05, IRON, 0.3)
}

function barn(S: Solid, { p }: Item): void {
  const wood = p.color ?? '#94704a'
  const roof = p.color2 ?? '#8e5a3c'
  const [hu, hw, high] = [4, 2.9, 3.3]
  S.box(-hu - 0.08, hu + 0.08, 0, 0.55, -hw - 0.08, hw + 0.08, STONE, { on: stones(STONE, 0.27) })
  S.layer = 1
  S.box(-hu, hu, 0.55, high, -hw, hw, wood, {
    sits: true,
    on: (k, half, h, side) => {
      planks(k, -half, half, 0, h, wood, 0.3)
      for (const u of [-half + 0.09, half - 0.09, ...(side === 'front' || side === 'back' ? [-1.65, 1.65] : [0])]) k.rect(u - 0.09, u + 0.09, 0, h, shade(wood, 0.72), 0.6)
      k.rect(-half, half, h - 0.2, h, shade(wood, 0.72), 0.6)
      if (side !== 'front') return
      // Its great doors stand open: hay inside, in the dark.
      k.rect(-1.45, 1.45, -0.5, 2.25, '#2a1f18', 0.8)
      k.shape([[-1.4, -0.5], [1.4, -0.5], [1.4, 0.7], [0.9, 1.15], [0.3, 0.95], [-0.3, 1.35], [-0.9, 1.1], [-1.4, 0.5]], '#a08a48', 0.4)
      for (let i = 0; i < 24; i++) k.ln([[-1.3 + i * 0.11, -0.4 + ((i * 7) % 10) * 0.12], [-1.2 + i * 0.11, -0.5 + ((i * 7) % 10) * 0.12]], shade('#a08a48', HAY[i % 4]), 0.025)
      k.rect(-1.62, 1.62, 2.25, 2.42, shade(wood, 0.66), 0.6)
    }
  })
  // The doors themselves, folded back.
  S.layer = 2
  if (S.sees([0, 0, -1], [0, 1, -hw]))
    for (const e of [-1, 1]) {
      const [a, b]: [P3, P3] = [[e * 1.5, 0.08, -hw - 0.05], [e * 2.72, 0.08, -hw - 0.6]]
      S.add([e * 2.1, 1.3, -hw - 0.35], () => {
        S.sheetNow([a, b, [b[0], 2.72, b[2]], [a[0], 2.72, a[2]]], shade(wood, 1.06), 0.8, { snow: false })
        for (const v of [0.45, 2.35]) S.lineNow([[a[0], v, a[2] - 0.02], [b[0], v, b[2] - 0.02]], shade(wood, 0.62), 0.1)
        S.lineNow([[a[0], 0.45, a[2] - 0.02], [b[0], 2.35, b[2] - 0.02]], shade(wood, 0.62), 0.08)
      })
    }
  S.layer = 3
  S.gable(-hu - 0.35, hu + 0.35, -hw - 0.45, hw + 0.45, high, 3, roof, {
    rows: 8,
    end: wood,
    onEnd: (k) => {
      for (let u = -2.8; u <= 2.8; u += 0.3) k.ln([[u, 0.02], [u, 3 * (1 - Math.abs(u) / 3.35) - 0.1]], shade(wood, 0.72), 0.02)
      k.rect(-0.55, 0.55, 0.2, 1.35, '#2a1f18', 0.8)
      k.shape([[-0.5, 0.2], [0.5, 0.2], [0.5, 0.55], [0, 0.75], [-0.5, 0.5]], '#a08a48', 0.3)
      for (const e of [-1, 1]) k.beam([e * 3.3, 0], [0, 2.98], 0.16, shade(wood, 0.7), 0.6)
    }
  })
}

/** An open-fronted shed for carts and tools: posts, a back and two sides under a low roof. */
function shed(S: Solid, { p }: Item): void {
  const wood = p.color ?? OLD
  const [hu, hw, high] = [2.6, 1.5, 2.3]
  const inside = shade(wood, 0.62)
  S.layer = -1
  S.box(-hu, hu, 0, high, hw - 0.1, hw, inside, { on: (k, half, h) => planks(k, -half, half, 0, h, inside, 0.24) })
  for (const e of [-1, 1]) S.box(e * hu - 0.05, e * hu + 0.05, 0, high, -hw + 0.2, hw, wood, { on: (k, half, h) => planks(k, -half, half, 0, h, wood, 0.24) })
  S.layer = 0
  hay(S, -1.5, 0, 0.6, 1, 1.15)
  caskAt(S, [1.9, 0, 0.7], [1.9, 0.9, 0.7], 0.34)
  S.wheel([0.7, 0.62, 1.1], 0.6, '#7a5632', [0, 0, 1], 0.1)
  for (const [u, l] of [[1.2, 1.5], [1.36, 1.35]]) S.beam([u, 0, 1], [u, l, 1.3], 0.045, '#a8804c')
  S.layer = 1
  for (const u of [-hu + 0.05, 0, hu - 0.05]) {
    S.beam([u, 0, -hw + 0.1], [u, high, -hw + 0.1], 0.17, shade(wood, 0.85))
    if (u < 1) S.beam([u, high - 0.6, -hw + 0.1], [u + 0.55, high - 0.04, -hw + 0.1], 0.09, shade(wood, 0.8))
  }
  S.layer = 2
  S.gable(-hu - 0.3, hu + 0.3, -hw - 0.35, hw + 0.35, high, 1.15, p.color2 ?? '#a88c50', { rows: 5, end: wood, onEnd: (k) => planks(k, -0.9, 0.9, 0, 0.5, wood, 0.24) })
}

/** A corn store on mushroom stones, where no rat can climb. */
function granary(S: Solid, { p }: Item): void {
  const wood = p.color ?? '#a07a4c'
  for (const u of [-1.35, 0, 1.35]) for (const w of [-1.25, 1.25]) {
    S.turned(u, w, [[0.24, 0], [0.15, 0.5]], STONE)
    S.turned(u, w, [[0.34, 0.5], [0.38, 0.58], [0.26, 0.7]], shade(STONE, 1.05), { top: STONE })
  }
  S.layer = 1
  S.box(-1.65, 1.65, 0.7, 2.7, -1.5, 1.5, wood, {
    on: (k, half, h, side) => {
      slats(wood, 9)(k, half, h)
      for (const u of [-half + 0.08, half - 0.08]) k.rect(u - 0.08, u + 0.08, 0, h, shade(wood, 0.74), 0.6)
      if (side === 'front') doorOn(k, 0, 0.42, 1.55, shade(wood, 0.8))
      else k.rect(-0.2, 0.2, 1.15, 1.5, '#2a1f18', 0.6)
    }
  })
  S.layer = 2
  for (const [v, w] of [[0.24, -2.1], [0.48, -1.8]]) S.box(-0.45, 0.45, v - 0.24, v, w - 0.17, w + 0.17, STONE)
  S.gable(-1.95, 1.95, -1.85, 1.85, 2.7, 1.65, p.color2 ?? '#a88c50', { rows: 6, end: wood, onEnd: (k) => slats(wood, 5)(k, 1, 0.9) })
}

/** A shepherd's or a vine-dresser's hut of dry stones, one ring on another to a point. */
function stoneHut(S: Solid, { p }: Item): void {
  const col = p.color ?? '#b4a88e'
  const { r } = S.c
  const out: [number, number][] = [[1.95, 0], [1.9, 1.5], [1.66, 2.05], [1.2, 2.65], [0.62, 3.15], [0.16, 3.4]]
  const rad = (v: number): number => {
    const i = Math.max(1, out.findIndex(([, y]) => y >= v))
    return out[i - 1][0] + (out[i][0] - out[i - 1][0]) * ((v - out[i - 1][1]) / (out[i][1] - out[i - 1][1]))
  }
  // The dome is drawn as seen from the front, so its stones and its door are laid on that same picture, bent round it.
  const turned = (a: number): number => {
    const [x, , z] = S.way([Math.sin(a), 0, -Math.cos(a)])
    return Math.atan2(x, -z)
  }
  const depth = Math.max(1, S.foot[2])
  const bent = (at: number, pts: Pt[]): Pt[] =>
    pts.map(([u, v]) => {
      const [q, a] = [rad(clamp(v, 0, 3.3)), at + u / 1.9]
      return [Math.sin(a) * q, v - Math.cos(a) * q * (Math.max(0.05, S.c.cam.CH - v) / depth)]
    })
  const block = (u0: number, u1: number, v0: number, v1: number): Pt[] => [[u0, v0], [(u0 + u1) / 2, v0], [u1, v0], [u1, v1], [(u0 + u1) / 2, v1], [u0, v1]]
  S.turned(0, 0, out, col, {
    top: col,
    lines: Array.from({ length: 13 }, (_, i): [number, string, number] => [0.25 + i * 0.24, shade(col, 0.66), 0.024]),
    after: (k) => {
      for (let i = 0; i < 80; i++) {
        const [row, w, tone, a] = [Math.floor(r() * 12), 0.13 + r() * 0.14, shade(col, 0.82 + r() * 0.3), (r() - 0.5) * 2.5]
        k.shape(bent(a, block(-w, w, 0.02 + row * 0.24, 0.22 + row * 0.24)), tone, 0.3)
      }
      // Being round, it may as well have its door where we can see it.
      const door = clamp(turned(0), -0.7, 0.7)
      k.shape(bent(door, archway(0, 0.62, 0, 1.45, 0.3)), shade(col, 0.78))
      k.shape(bent(door, archway(0, 0.44, 0, 1.4, 0.2)), '#221a16')
      k.shape(bent(door, block(-0.72, 0.72, 1.5, 1.72)), shade(col, 1.08), 0.7)
    }
  })
  S.box(-0.6, -0.2, 3.38, 3.6, -0.2, 0.2, shade(col, 0.95))
  if (S.c.snow) S.put([0, 0, 0], (k) => k.snow(-1.1, 1.1, 2.75, 0.5), 3)
}

/** A shepherd's hut on wheels: a tin chimney, a curved roof, steps to its door. */
function wheeledHut(S: Solid, { p }: Item): void {
  const wood = p.color ?? '#5e7a68'
  const lit = p.lit ?? dusky(S)
  for (const u of [-1.05, 1.05]) for (const w of [-0.86, 0.86]) S.wheel([u, 0.4, w], 0.4, '#4a4442', [0, 0, 1], 0.09)
  S.box(-1.5, 1.5, 0.55, 0.72, -0.8, 0.8, shade(WOOD, 0.9))
  S.layer = 1
  S.box(-1.55, 1.55, 0.72, 2.35, -0.9, 0.9, wood, {
    on: (k, half, h, side) => {
      planks(k, -half, half, 0, h, wood, 0.18)
      if (side === 'right') doorOn(k, 0, 0.36, 1.5, shade(wood, 1.25))
      else if (side !== 'left') window(S, k, 0, 0.55, lit, shade(wood, 1.3))
    }
  })
  S.layer = 2
  S.vault(-1.72, 1.72, -1.06, 1.06, 2.32, 0.55, p.color2 ?? '#6e6a6a', { ribs: [0.42, '#4e4a4a'], onEnd: (k) => planks(k, -0.8, 0.8, 0, 0.3, wood, 0.18) })
  S.post(-0.9, 0.35, 2.7, 3.3, 0.08, '#3a3836')
  S.layer = 0
  for (const [v, u] of [[0.24, 2.05], [0.48, 1.78]]) S.box(u - 0.15, u + 0.15, v - 0.06, v, -0.36, 0.36, WOOD)
}

/** A mill turned by water: a stone house, the great wheel at its side, and the trough on trestles that feeds it. */
function watermill(S: Solid, { p }: Item): void {
  const wall = p.color ?? '#c4b698'
  const wood = '#7a5632'
  const lit = p.lit ?? dusky(S)
  const [hu, hw, high] = [2.6, 2.5, 4.1]
  const [axle, R] = [1.95, 1.8]
  const uw = 3.55
  const water = S.c.snow ? '#b8c8d4' : '#5a8ca4'
  // The race the wheel stands in.
  S.layer = -2
  S.sheet([[uw - 0.75, 0.02, -4.3], [uw + 0.75, 0.02, -4.3], [uw + 0.75, 0.02, 3.2], [uw - 0.75, 0.02, 3.2]], water, 0.6, { snow: false })
  for (let i = 0; i < 9; i++) S.line([[uw - 0.5 + (i % 3) * 0.4, 0.03, -4 + i * 0.75], [uw - 0.2 + (i % 3) * 0.4, 0.03, -3.8 + i * 0.75]], '#d8eaf2', 0.035)
  for (const e of [-1, 1]) for (let i = 0; i < 10; i++) S.box(uw + e * 0.9 - 0.17, uw + e * 0.9 + 0.17, 0, 0.2 + (i % 3) * 0.04, -4.3 + i * 0.76, -3.62 + i * 0.76, shade(STONE, 0.9 + (i % 4) * 0.06), { thin: 0.6 })
  S.layer = 0
  const right = S.sees([1, 0, 0], [hu, 1.5, 0])
  S.box(-hu, hu, 0, high, -hw, hw, wall, {
    on: (k, half, h, side) => {
      stones(wall, 0.32)(k, half, h)
      k.rect(-half, half, 0, 0.4, shade(wall, 0.82), 0.6)
      if (side === 'front') {
        doorOn(k, -0.9, 0.5, 1.95, wood)
        window(S, k, 1.1, 1, lit, '#6a7a5a')
        window(S, k, 0.3, 2.75, lit, '#6a7a5a')
      } else if (side === 'right') k.oval(0, axle, 0.34, 0.34, '#2a1f18', 0.7)
      else window(S, k, 0, 2.2, lit, '#6a7a5a')
    }
  })
  S.layer = 1
  S.gable(-hu - 0.3, hu + 0.3, -hw - 0.4, hw + 0.4, high, 2.5, p.color2 ?? '#7e5440', { rows: 7, end: shade(wall, 0.98), onEnd: (k) => {
    for (let v = 0.32; v < 1.8; v += 0.32) k.ln([[-2.6 * (1 - v / 2.4), v], [2.6 * (1 - v / 2.4), v]], shade(wall, 0.72), 0.018)
    k.rect(-0.3, 0.3, 0.5, 1.2, '#33404f', 0.7)
  } })
  // The wheel: two rims, arms between them and boards all round, turning on its axle.
  S.layer = right ? 2 : -1
  const at = (a: number, r: number, u: number): P3 => [u, axle + Math.sin(a) * r, Math.cos(a) * r]
  S.tube([hu, axle, 0], [uw + 0.6, axle, 0], 0.16, 0.16, shade(wood, 0.8), { end: '#a87c4c' })
  S.wheel([uw - 0.42, axle, 0], R, shade(wood, 0.85), [1, 0, 0], 0.1)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * PI + 0.12
    S.sheet([at(a, R * 0.78, uw - 0.4), at(a, R * 0.78, uw + 0.4), at(a + 0.1, R * 1.04, uw + 0.4), at(a + 0.1, R * 1.04, uw - 0.4)], shade(wood, 0.95), 0.6, { snow: false })
  }
  S.wheel([uw + 0.42, axle, 0], R, wood, [1, 0, 0], 0.1)
  // Water comes along the trough and falls over the wheel.
  const top = axle + R + 0.22
  S.sheet([[uw - 0.32, top + 0.02, 0.1], [uw + 0.32, top + 0.02, 0.1], [uw + 0.32, top + 0.02, 3.2], [uw - 0.32, top + 0.02, 3.2]], water, 0.5, { snow: false })
  for (const e of [-1, 1]) S.box(uw + e * 0.36 - 0.05, uw + e * 0.36 + 0.05, top - 0.16, top + 0.2, 0.1, 3.2, shade(wood, 1.1))
  for (const w of [1.9, 3.1]) for (const e of [-1, 1]) S.beam([uw + e * 0.7, 0, w], [uw + e * 0.34, top - 0.1, w], 0.13, shade(wood, 0.9))
  // A mill that is broken has no water on its wheel.
  if (S.harm) return
  S.layer += 0.5
  for (let i = 0; i < 7; i++) {
    const u = uw - 0.27 + i * 0.09
    S.line([[u, top, 0.12], [u, top - 0.15, -0.35], [u, top - 0.9, -1.35], [u, axle - 0.3, -R - 0.1], [u, 0.15, -R - 0.05]], i % 2 ? '#e4f2f8' : '#a8cede', 0.06)
  }
  S.put([uw, 0.06, -R - 0.15], (k) => {
    for (const [u, v, q] of [[-0.45, 0.04, 0.2], [0, 0.08, 0.26], [0.42, 0.03, 0.2], [0.2, 0.2, 0.13]]) k.oval(u, v, q, q * 0.55, '#eef6fa', 0.1)
  })
}

/** Hurdles of split wood round a piece of grass, or low walls of field stones; `who` are the beasts inside. */
function pen(S: Solid, { p }: Item, style: string): void {
  const [hu, hw] = [2, 1.55]
  const wood = p.color ?? '#a8875a'
  const wall = style === 'stone'
  const kind = /goat|pig|cattle|cow|calf|calves|horse|pony/i.exec(p.style ?? '')?.[0].toLowerCase()
  const beasts = { goat: 'goats', pig: 'pigs', cattle: 'cattle', cow: 'cattle', calf: 'cattle', calves: 'cattle', horse: 'horses', pony: 'horses' }[kind ?? ''] ?? 'sheep'
  S.sheet([[-hu, 0.01, -hw], [hu, 0.01, -hw], [hu, 0.01, hw], [-hu, 0.01, hw]], S.c.snow ? '#e4e6ec' : '#8a7a4c', 0, { layer: -5 })
  const empty = /empty/i.test(p.style ?? '')
  const n = beasts === 'cattle' || beasts === 'horses' ? 2 : 4
  if (!empty) for (const [i, [u, w]] of ([[-1.1, 0.5], [0.9, 0.6], [-0.3, -0.5], [1.05, -0.65]] as Pt[]).slice(0, n).entries()) S.part([u * (n === 2 ? 0.7 : 1), 0, w], (i % 2 ? PI : 0) + (S.c.r() - 0.5), (B) => grazer(B, beasts))
  const corners: Pt[] = [[-hu, -hw], [hu, -hw], [hu, hw], [-hu, hw]]
  const outs: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]
  for (let i = 0; i < 4; i++) {
    const [[ua, wa], [ub, wb]] = [corners[i], corners[(i + 1) % 4]]
    const near = S.sees(outs[i], [(ua + ub) / 2, 0.4, (wa + wb) / 2])
    S.layer = near ? 3 : -3
    if (wall) {
      const [a, b] = [Math.min(ua, ub), Math.max(ua, ub)]
      const [c, d] = [Math.min(wa, wb), Math.max(wa, wb)]
      const [gap] = [i === 0]
      for (const [q0, q1] of gap ? [[a, -0.55], [0.55, b]] : [[a, b]]) S.box(q0 - 0.17, q1 + 0.17, 0, 0.85, c - 0.17, d + 0.17, p.color ?? '#a39c8c', { on: stones(p.color ?? '#a39c8c', 0.2) })
      if (gap) for (const v of [0.2, 0.45, 0.7]) S.beam([-0.55, v, wa], [0.55, v, wa], 0.06, WOOD)
      continue
    }
    for (const [t0, t1] of [[0.02, 0.48], [0.52, 0.98]]) {
      const q = (t: number, v: number): P3 => [ua + (ub - ua) * t, v, wa + (wb - wa) * t]
      for (const t of [t0, t1]) S.beam(q(t, 0), q(t, 1.12), 0.075, shade(wood, 0.8))
      for (const v of [0.2, 0.42, 0.64, 0.86]) S.beam(q(t0, v), q(t1, v), 0.055, wood, 0.6)
      S.beam(q(t0, 0.15), q((t0 + t1) / 2, 0.95), 0.05, shade(wood, 0.9), 0.5)
      S.beam(q((t0 + t1) / 2, 0.95), q(t1, 0.15), 0.05, shade(wood, 0.9), 0.5)
    }
  }
}

function pigsty(S: Solid, it: Item): void {
  const wall = it.p.color ?? '#a39a88'
  const { r } = S.c
  // The yard before it, all mud, with a low wall; the pigs' own house behind.
  S.sheet([[-1.7, 0.015, -1.5], [1.7, 0.015, -1.5], [1.7, 0.015, 0.4], [-1.7, 0.015, 0.4]], '#6e5438', 0.3, { snow: false, layer: -5 })
  S.box(-1.7, 1.7, 0, 1.35, 0.35, 1.7, wall, { on: (k, half, h, side) => {
    stones(wall, 0.24)(k, half, h)
    if (side === 'front') k.shape(archway(-0.5, 0.42, 0, 0.72, 0.3), '#231a15', 0.8)
  } })
  S.layer = 1
  S.gable(-1.9, 1.9, 0.15, 1.9, 1.35, 0.72, it.p.color2 ?? '#a88c50', { rows: 3, end: wall })
  S.layer = 0
  for (const [u, w, a] of [[-0.75, -0.45, 0.4], [0.7, -0.7, 2.7]]) S.part([u, 0, w], a + r() * 0.5, (B) => grazer(B, 'pigs'))
  S.box(0.1, 1.15, 0, 0.22, -0.28, 0, WOOD, { top: '#c8b078', thin: 0.6 })
  const wallAt = (u0: number, u1: number, w0: number, w1: number, n: P3): void => {
    S.layer = S.sees(n, [(u0 + u1) / 2, 0.4, (w0 + w1) / 2]) ? 2 : -2
    S.box(u0, u1, 0, 0.72, w0, w1, wall, { on: stones(wall, 0.22) })
  }
  wallAt(-1.7, -1.45, -1.5, 0.35, [-1, 0, 0])
  wallAt(1.45, 1.7, -1.5, 0.35, [1, 0, 0])
  wallAt(-1.7, 0.4, -1.72, -1.5, [0, 0, -1])
  wallAt(1.2, 1.7, -1.72, -1.5, [0, 0, -1])
  S.layer = S.sees([0, 0, -1], [0.8, 0.4, -1.6]) ? 2 : -2
  S.box(0.42, 1.18, 0.06, 0.78, -1.65, -1.58, WOOD, { on: boards(WOOD, 0.19) })
}

function coop(S: Solid, { p }: Item): void {
  const wood = p.color ?? '#a0683c'
  for (const u of [-0.62, 0.62]) for (const w of [-0.42, 0.42]) S.beam([u, 0, w], [u, 0.6, w], 0.09, WOOD)
  S.layer = 1
  S.box(-0.75, 0.75, 0.55, 1.4, -0.52, 0.52, wood, { on: (k, half, h, side) => {
    planks(k, -half, half, 0, h, wood, 0.17)
    if (side === 'front') {
      k.shape(archway(-0.32, 0.17, 0.04, 0.3, 0.12), '#231a15', 0.7)
      k.rect(0.12, 0.58, 0.24, 0.6, '#3a3028', 0.7)
      for (const u of [0.23, 0.35, 0.47]) k.ln([[u, 0.24], [u, 0.6]], shade(wood, 1.3), 0.025)
    }
  } })
  S.layer = 2
  S.gable(-0.95, 0.95, -0.72, 0.72, 1.4, 0.55, p.color2 ?? '#6e5640', { rows: 3, end: wood })
  S.sheet([[-0.48, 0, -1.25], [-0.16, 0, -1.25], [-0.16, 0.58, -0.54], [-0.48, 0.58, -0.54]], shade(wood, 1.12), 0.7, { snow: false, layer: S.sees([0, 0, -1], [0, 0.4, -0.5]) ? 3 : -1 })
  for (let i = 1; i < 6; i++) S.line([[-0.48, i * 0.097 + 0.02, -1.25 + i * 0.118], [-0.16, i * 0.097 + 0.02, -1.25 + i * 0.118]], shade(wood, 0.6), 0.03, S.sees([0, 0, -1], [0, 0.4, -0.5]) ? 3.1 : -0.9)
  S.layer = 0
  S.part([0.55, 0, -1.05], 0, (B) => flock(B, 'hens', 3))
}

/** Bars between two posts, with a strut; the posts have a little fence to each side, to meet whatever it is a gate in. */
function farmGate(S: Solid, { p }: Item, style: string): void {
  const wood = p.color ?? '#a8906c'
  if (style === 'stile') {
    for (const e of [-1, 1]) {
      S.beam([e * 0.62, 0, 0], [e * 0.62, 1.5, 0], 0.13, shade(wood, 0.85))
      for (const v of [0.35, 0.68, 1]) S.beam([e * 0.62, v, 0], [e * 1.7, v, 0], 0.09, wood)
      S.beam([e * 1.7, 0, 0], [e * 1.7, 1.2, 0], 0.11, shade(wood, 0.85))
    }
    for (const v of [0.62, 1]) S.beam([-0.62, v, 0], [0.62, v, 0], 0.09, wood)
    S.layer = 1
    S.box(-0.48, 0.48, 0.36, 0.43, -0.6, 0.55, shade(wood, 1.08), { onTop: boardsOnTop(wood, 0.48, 0.57, 2) })
    for (const w of [-0.45, 0.4]) S.box(-0.12, 0.12, 0, 0.36, w - 0.09, w + 0.09, shade(wood, 0.8), { thin: 0.6 })
    return
  }
  const open = style === 'open'
  for (const e of [-1, 1]) {
    S.beam([e * 1.62, 0, 0], [e * 1.62, 1.55, 0], 0.19, shade(wood, 0.82))
    for (const v of [0.4, 0.75, 1.1]) S.beam([e * 1.62, v, 0], [e * 2.7, v, 0], 0.085, wood)
    S.beam([e * 2.7, 0, 0], [e * 2.7, 1.3, 0], 0.12, shade(wood, 0.82))
    if (S.c.snow) S.put([e * 1.62, 1.55, 0], (k) => k.snow(-0.11, 0.11, 0, 0.08), 2)
  }
  // Swung away from us, or shut.
  S.part([-1.5, 0, 0], open ? 1.15 : 0, (G) => {
    for (const v of [0.25, 0.46, 0.68, 0.92, 1.18]) G.beam([0, v, 0], [2.96, v, 0], v > 1 ? 0.1 : 0.07, wood)
    for (const u of [0.04, 2.92]) G.beam([u, 0.18, 0], [u, 1.26, 0], 0.1, wood, 0.7, 1)
    G.beam([0.08, 0.25, -0.03], [1.55, 1.18, -0.03], 0.075, shade(wood, 0.94), 0.7, 1)
    G.beam([1.55, 0.2, -0.03], [1.55, 1.2, -0.03], 0.075, wood, 0.7, 1)
    for (const v of [0.46, 1.18]) G.beam([-0.08, v, -0.05], [0.35, v, -0.05], 0.045, IRON, 0.5, 2)
  })
}

function winePress(S: Solid, { p }: Item, style: string): void {
  const wood = p.color ?? '#8a5a34'
  if (style === 'treading') {
    // A great open tub of grapes, with steps up to it.
    S.turned(0, 0, [[1.12, 0], [1.2, 0.95]], wood, { top: '#5a2448', lines: [[0.14, IRON, 0.06], [0.76, IRON, 0.06]] })
    S.put([0, 0.95, 0], (k) => {
      for (let i = 0; i < 46; i++) {
        const [a, d] = [S.c.r() * 2 * PI, Math.sqrt(S.c.r())]
        k.oval(Math.cos(a) * d * 1.02, 0.03 + Math.sin(a) * d * 0.12, 0.075, 0.065, ['#6a2a58', '#4a1e44', '#7e3a68', '#8a4a50'][i % 4], 0.3)
      }
    }, 1)
    S.box(-0.35, 0.35, 0, 0.32, -1.75, -1.3, wood)
    S.box(-0.35, 0.35, 0, 0.62, -1.32, -1, wood)
    S.layer = 1
    S.tube([1.1, 0.25, -0.2], [1.55, 0.18, -0.32], 0.05, 0.05, wood)
    S.turned(1.68, -0.38, [[0.24, 0], [0.28, 0.3]], shade(wood, 1.1), { top: '#6a1e34', lines: [[0.2, IRON, 0.03]] })
    return
  }
  if (style === 'cider') {
    // A round trough of stone and the wheel that runs in it.
    S.turned(0, 0, [[1.35, 0], [1.4, 0.48]], STONE, { top: shade(STONE, 1.08) })
    S.add([0, 0.49, 0], () => {
      const k = S.face([0, 0.49, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
      k.oval(0, 0, 1.12, 1.12, '#9a6a34', 0.6)
      k.oval(0, 0, 0.62, 0.62, shade(STONE, 1.08), 0.6)
      for (let i = 0; i < 30; i++) k.oval(Math.cos(i * 2.4) * (0.74 + (i % 4) * 0.09), Math.sin(i * 2.4) * (0.74 + (i % 4) * 0.09), 0.055, 0.055, ['#b8402c', '#a8a43a', '#c88a3a'][i % 3], 0.2)
    }, 1)
    S.layer = 2
    S.beam([0, 0.45, 0], [0, 1.55, 0], 0.18, wood)
    S.beam([0, 1.02, 0], [2.15, 1.02, 0], 0.12, wood)
    S.tube([0.74, 1.02, 0], [0.98, 1.02, 0], 0.54, 0.54, shade(STONE, 0.94), { end: shade(STONE, 1.02) })
    return
  }
  // A screw press: two stout uprights, a beam, the screw, and a slatted basket over a tray.
  S.box(-1, 1, 0.12, 0.34, -0.72, 0.72, shade(wood, 0.9), { onTop: (k) => k.oval(0, 0, 0.62, 0.62, '#5a2030', 0.6) })
  for (const u of [-0.8, 0.8]) for (const w of [-0.5, 0.5]) S.box(u - 0.12, u + 0.12, 0, 0.14, w - 0.12, w + 0.12, shade(wood, 0.7), { thin: 0.6 })
  S.layer = 1
  S.tube([0, 0.34, 0], [0, 1.12, 0], 0.56, 0.56, '#a8763e', { end: '#5a2040', staves: 24, hoops: [[0.16, 0.05, IRON], [0.82, 0.05, IRON]] })
  S.layer = 2
  S.tube([0, 1.14, 0], [0, 1.26, 0], 0.48, 0.48, shade(wood, 1.1), { end: shade(wood, 1.2) })
  S.tube([0, 1.26, 0], [0, 2.4, 0], 0.085, 0.085, '#b08a5a', { hoops: Array.from({ length: 11 }, (_, i): [number, number, string] => [0.05 + i * 0.09, 0.025, '#5a3a22']) })
  S.beam([-0.62, 1.5, -0.12], [0.62, 1.5, 0.12], 0.07, '#a8804c', 0.7, 3)
  for (const u of [-0.88, 0.88]) S.box(u - 0.11, u + 0.11, 0.3, 2.15, -0.13, 0.13, wood)
  S.layer = 3
  S.box(-1.08, 1.08, 2, 2.3, -0.17, 0.17, wood, { on: slats(wood, 2) })
  S.layer = 1
  S.turned(0.1, -0.98, [[0.2, 0], [0.24, 0.28]], shade(wood, 1.15), { top: '#6a1e34', lines: [[0.2, IRON, 0.03]] })
}

/** A picker's ladder on three legs, or one of its baskets full at its foot. */
function pickLadder(S: Solid, { p }: Item): void {
  const wood = p.color ?? '#b08a56'
  ladder(S, 0, [0, -0.55], [2.75, 0.18], wood, 0.34)
  S.beam([0, 2.7, 0.2], [0, 0, 1.1], 0.06, shade(wood, 0.85))
  S.layer = 1
  S.turned(0.72, -0.35, [[0.2, 0], [0.29, 0.32]], '#b98a4c', { top: '#7a5a30', lines: [0.08, 0.16, 0.25].map((v) => [v, '#8a6434', 0.02]) })
  const kind = wareOf(p.style)
  S.put([0.72, 0.32, -0.35], (k) => {
    for (const [i, u] of [-0.12, 0.12, 0].entries()) ware(k.sub(u, i === 2 ? 0.04 : -0.04), kind && kind !== 'fruit' ? kind : 'apples', i)
  }, 2)
}

function scarecrow(S: Solid, { p }: Item): void {
  const coat = p.color ?? '#6a5a44'
  const { r } = S.c
  S.beam([0, 0, 0.02], [0, 1.75, 0.02], 0.085, '#7a5632')
  S.beam([-0.95, 1.42, 0.02], [0.95, 1.5, 0.02], 0.07, '#7a5632')
  S.layer = 1
  S.panel(-0.04, (k) => {
    // An old coat on a cross of poles, straw at every end of it.
    for (const [u, v, e] of [[-0.8, 1.41, -1], [0.8, 1.46, 1]]) for (let i = 0; i < 7; i++) k.ln([[u, v + (i - 3) * 0.018], [u + e * (0.16 + r() * 0.12), v + (i - 3) * 0.05]], shade(STRAW, HAY[i % 4]), 0.022)
    for (let i = 0; i < 12; i++) k.ln([[-0.26 + i * 0.047, 0.62], [-0.3 + i * 0.054 + (r() - 0.5) * 0.05, 0.42]], shade(STRAW, HAY[i % 4]), 0.024)
    k.shape([[-0.17, 1.62], [-0.8, 1.52], [-0.84, 1.3], [-0.31, 1.28], [-0.27, 1], [-0.4, 0.6], [-0.22, 0.66], [-0.1, 0.57], [0.06, 0.65], [0.2, 0.56], [0.38, 0.62], [0.27, 1], [0.31, 1.31], [0.84, 1.36], [0.82, 1.57], [0.17, 1.62]], coat)
    k.ln([[0, 1.6], [0.02, 0.64]], shade(coat, 0.6), 0.02)
    k.rect(-0.24, -0.08, 0.82, 0.98, '#a8783e', 0.5)
    k.rect(0.12, 0.26, 1.12, 1.24, '#7a4a48', 0.5)
    k.beam([-0.28, 1], [0.28, 1.01], 0.05, '#c4a469', 0.5)
    // A sack for a head and a hat that has seen better days.
    k.oval(0, 1.8, 0.17, 0.2, '#c8ae7c')
    for (const u of [-0.06, 0.07]) k.ln([[u - 0.025, 1.8], [u + 0.025, 1.85]], '#3a2a20', 0.022), k.ln([[u - 0.025, 1.85], [u + 0.025, 1.8]], '#3a2a20', 0.022)
    k.ln([[-0.08, 1.71], [0, 1.69], [0.09, 1.72]], '#3a2a20', 0.018)
    k.shape([[-0.34, 1.9], [0.33, 1.94], [0.18, 1.99], [0.13, 2.24], [-0.02, 2.3], [-0.14, 2.2], [-0.19, 1.97]], '#5a4a34')
    k.ln([[-0.18, 1.97], [0.18, 2]], '#8a3a34', 0.045)
    k.snow(-0.26, 0.26, 1.95, 0.06)
  })
  S.put([-0.62, 1.5, 0], (k) => bird(k, 1, '#2a2830'), 2)
}

function plough(S: Solid, { p }: Item, style: string): void {
  const wood = p.color ?? '#9a7040'
  if (style === 'harrow') {
    for (const u of [-0.75, -0.25, 0.25, 0.75]) S.beam([u, 0.24, -0.7], [u, 0.24, 0.7], 0.1, wood)
    S.layer = 1
    for (const w of [-0.55, 0, 0.55]) S.beam([-0.85, 0.32, w], [0.85, 0.32, w], 0.09, shade(wood, 1.05))
    S.layer = -1
    for (const u of [-0.75, -0.25, 0.25, 0.75]) for (const w of [-0.55, 0, 0.55]) S.beam([u, 0.24, w], [u, 0, w], 0.035, IRON, 0.5)
    return
  }
  // Two handles, a long beam, the iron share and a wheel in front.
  S.beam([-0.75, 0.2, 0], [1.45, 0.62, 0], 0.13, wood)
  for (const w of [-1, 1]) S.rod([[-0.35, 0.22, w * 0.08], [-0.95, 0.62, w * 0.2], [-1.35, 0.98, w * 0.27], [-1.55, 1, w * 0.28]], wood, 0.06)
  S.beam([-0.98, 0.62, -0.2], [-0.98, 0.62, 0.2], 0.045, shade(wood, 0.85))
  S.layer = 1
  S.sheet([[-0.6, 0.06, -0.12], [0.28, 0, 0], [-0.1, 0.42, -0.02], [-0.65, 0.44, -0.18]], '#8a8a92', 0.8, { snow: false })
  S.beam([0.42, 0.42, 0], [0.34, 0.02, 0], 0.05, IRON)
  S.wheel([1.3, 0.3, -0.16], 0.3, shade(wood, 0.85), [0, 0, 1], 0.07)
  S.beam([1.3, 0.3, -0.16], [1.3, 0.6, 0], 0.06, IRON)
}

function churn(S: Solid, { p }: Item, style: string): void {
  const wood = p.color ?? '#b08a58'
  if (style === 'pails') {
    for (const [u, w] of [[-0.42, 0.05], [0.4, -0.06]]) {
      S.turned(u, w, [[0.17, 0], [0.23, 0.36]], wood, { top: '#f4f0e2', lines: [[0.08, IRON, 0.03], [0.28, IRON, 0.03]] })
      S.rod(Array.from({ length: 7 }, (_, i): P3 => [u + Math.cos((i / 6) * PI) * 0.22, 0.36 + Math.sin((i / 6) * PI) * 0.22, w]), IRON, 0.02, 1)
    }
    S.rod([[-0.7, 0.05, -0.3], [-0.35, 0.1, -0.32], [0.35, 0.1, -0.36], [0.72, 0.05, -0.38]], shade(wood, 0.85), 0.07, 2)
    return
  }
  S.turned(0, 0, [[0.27, 0], [0.19, 0.78]], wood, { top: shade(wood, 1.15), lines: [[0.1, IRON, 0.035], [0.4, IRON, 0.035], [0.68, IRON, 0.035]] })
  S.layer = 1
  S.turned(0, 0, [[0.21, 0.78], [0.12, 0.86]], shade(wood, 1.1), { top: shade(wood, 1.2) })
  S.beam([0, 0.84, 0], [0, 1.4, 0], 0.04, '#c8a878', 0.6, 2)
  S.layer = 0
  S.turned(0.52, -0.08, [[0.17, 0], [0.22, 0.3]], wood, { top: '#f4f0e2', lines: [[0.2, IRON, 0.03]] })
}

function dryingRack(S: Solid, { p }: Item, style: string): void {
  const wood = '#8a6a44'
  if (style === 'hay') {
    // Hay on a tripod of poles, clear of the wet ground.
    for (const a of [0.4, 2.5, 4.6]) S.beam([Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85], [Math.cos(a) * -0.12, 2.25, Math.sin(a) * -0.12], 0.075, wood, 0.7, -1)
    const col = p.color ?? '#b8b060'
    S.turned(0, 0, [[0.92, 0.38], [0.98, 0.6], [0.72, 1.25], [0.34, 1.85], [0.06, 2.05]], col, { flat: 0.95, top: col })
    S.put([0, 0, 0], (k) => {
      for (let i = 0; i < 60; i++) {
        const v = 0.45 + S.c.r() * 1.4
        const u = (S.c.r() * 2 - 1) * 0.9 * (1 - (v - 0.45) / 1.75)
        k.ln([[u, v + 0.1], [u * 1.06, v - 0.1]], shade(col, HAY[i % 4]), 0.02)
      }
      for (let i = 0; i < 16; i++) k.ln([[-0.85 + i * 0.113, 0.48], [-0.9 + i * 0.12, 0.3]], shade(col, HAY[i % 4]), 0.022)
      k.snow(-0.5, 0.5, 1.55, 0.3)
    }, 1)
    return
  }
  // Two trestles and poles across them, with bunches hung to dry.
  for (const u of [-1.05, 1.05]) for (const w of [-1, 1]) S.beam([u, 0, w * 0.42], [u, 1.95, -w * 0.05], 0.08, wood)
  const col = p.color ?? { herbs: '#7a8a4a', flax: '#c8b478', tobacco: '#8a5a2c' }[style] ?? '#7a8a4a'
  for (const [v, w] of [[1.86, 0], [1.05, -0.22]] as Pt[]) {
    S.beam([-1.2, v, w], [1.2, v, w], 0.055, shade(wood, 1.1), 0.6, 1)
    for (let i = 0; i < 9; i++) S.put([-0.94 + i * 0.235, v - 0.04, w], (k) => {
      const long = 0.46 + S.c.r() * 0.16
      const own = shade(style === 'herbs' ? [col, '#8a6a9a', '#9a9a5a'][i % 3] : col, 0.86 + S.c.r() * 0.26)
      k.shape([[-0.025, 0], [0.025, 0], [0.095, -long * 0.8], [0.05, -long], [-0.04, -long * 0.94], [-0.1, -long * 0.84]], own, 0.5)
      for (const u of [-0.04, 0.03]) k.ln([[0, -0.06], [u, -long * 0.85]], shade(own, 0.7), 0.014)
      k.ln([[-0.03, -0.05], [0.03, -0.05]], '#c4a469', 0.03)
    }, 1.2)
  }
}

/** Cut corn bound in sheaves, leaning together. */
function sheaves(S: Solid, { p }: Item): void {
  const col = p.color ?? '#d8b454'
  const { r } = S.c
  const one = (u: number, w: number, lean: Pt): void =>
    S.add([u, 0.4, w], () => {
      const at = (t: number, x: number): P3 => [u + lean[0] * t + x, t * 1.15, w + lean[1] * t]
      const [side, k] = [0.23, S.here([u, 0, w])]
      const pt = (q: P3): Pt => {
        const [a, b] = S.at(q)
        const [o, m] = [S.at([u, 0, w]), S.k([u, 0, w])]
        return [(a - o[0]) / m, (o[1] - b) / m]
      }
      const own = shade(col, 0.88 + r() * 0.2)
      k.shape([pt(at(0, -side)), pt(at(0, side)), pt(at(0.55, side * 0.5)), pt(at(0.93, side * 1.5)), pt(at(1.06, 0)), pt(at(0.93, -side * 1.5)), pt(at(0.55, -side * 0.5))], own, 0.7)
      for (let i = 0; i < 9; i++) {
        const e = (i / 8) * 2 - 1
        k.ln([pt(at(0.02, e * side * 0.9)), pt(at(0.55, e * side * 0.42))], shade(own, HAY[i % 4]), 0.014)
        const [x, y] = [e * side * 1.3, 0.86 + (1 - Math.abs(e)) * 0.1]
        k.ln([pt(at(0.57, e * side * 0.42)), pt(at(y, x))], shade(own, HAY[(i + 1) % 4]), 0.014)
        // The ears, heavy with grain.
        for (const d of [0, 0.075]) k.oval(...pt(at(y + d, x * (1 + d))), 0.026, 0.05, shade(own, i % 2 ? 0.86 : 1.12), 0.3)
      }
      k.ln([pt(at(0.55, -side * 0.52)), pt(at(0.55, side * 0.52))], '#8a6a34', 0.045)
      k.snow(pt(at(1, -side))[0], pt(at(1, side))[0], pt(at(1, 0))[1], 0.06)
    })
  for (const u of [-0.42, 0, 0.42]) for (const e of [-1, 1]) one(u + (r() - 0.5) * 0.06, e * 0.3, [0, -e * 0.2])
  one(-0.72, 0, [0.22, 0])
  one(0.72, 0, [-0.22, 0])
}

/** A walk of posts and beams with something growing over it. */
function pergola(S: Solid, { p }: Item, style: string): void {
  const wood = p.color2 ?? '#8a6a48'
  const { r } = S.c
  const [hu, hw, top] = [1.7, 1.15, 2.35]
  const bare = S.c.snow || /bare|winter/i.test(p.style ?? '')
  const leaf = p.color ?? (style === 'roses' || style === 'wisteria' ? '#5e7e40' : /autumn/i.test(p.style ?? '') ? '#b8702c' : '#5f8236')
  for (const u of [-hu, 0, hu]) for (const w of [-hw, hw]) S.beam([u, 0, w], [u, top, w], 0.14, wood)
  S.layer = 1
  for (const w of [-hw, hw]) S.beam([-hu - 0.3, top, w], [hu + 0.3, top, w], 0.13, wood)
  for (let i = 0; i < 7; i++) S.beam([-hu + (i * hu) / 3, top + 0.12, -hw - 0.35], [-hu + (i * hu) / 3, top + 0.12, hw + 0.35], 0.085, shade(wood, 1.06))
  // The stems climb two of the posts.
  for (const [u, w] of [[-hu, -hw], [hu, hw], [0, hw]]) S.rod(Array.from({ length: 7 }, (_, i): P3 => [u + Math.sin(i * 1.7) * 0.11, (i / 6) * top, w - 0.06 + Math.cos(i * 1.7) * 0.1]), '#5e4634', 0.05)
  if (bare) return
  const bloom = style === 'roses' ? ['#d8486a', '#f0a0b4', '#f4e4e0'] : style === 'wisteria' ? ['#9a7ac8', '#b8a0dc'] : ['#5a2a58', '#6e3a6a']
  for (let i = 0; i < 62; i++) {
    const [u, w, tone, s] = [(r() * 2 - 1) * (hu + 0.3), (r() * 2 - 1) * (hw + 0.28), 0.76 + r() * 0.5, 0.2 + r() * 0.12]
    S.put([u, top + 0.16 + r() * 0.22, w], (k) => k.oval(0, 0, s, s * 0.72, shade(leaf, tone), 0.35), 2)
  }
  for (let i = 0; i < 24; i++) {
    const [u, w, col] = [(r() * 2 - 1) * hu, (r() * 2 - 1) * hw, bloom[i % bloom.length]]
    if (style === 'roses') S.put([u, top + 0.1 + r() * 0.4, w - 0.1], (k) => k.oval(0, 0, 0.07, 0.065, col, 0.4), 3)
    else S.put([u, top - 0.05, w], (k) => {
      const long = style === 'wisteria' ? 0.46 : 0.26
      k.shape([[-0.085, 0.02], [0.085, 0.02], [0.06, -long * 0.6], [0, -long], [-0.06, -long * 0.6]], col, 0.4)
      for (const [a, b] of [[-0.03, -0.06], [0.035, -0.1], [0, -long * 0.6]]) k.oval(a, b, 0.024, 0.024, shade(col, 1.3), 0)
    }, 1.5)
  }
}

function milestone(S: Solid, { p }: Item, style: string): void {
  const col = p.color ?? '#b0a898'
  if (style === 'cairn') {
    const { r } = S.c
    for (const [n, q, v] of [[6, 0.42, 0.16], [5, 0.3, 0.44], [3, 0.17, 0.7], [1, 0, 0.92]]) {
      S.layer = v * 10
      for (let i = 0; i < n; i++) {
        const [u, w, s, tone] = [Math.cos((i / n) * 2 * PI + v) * q, Math.sin((i / n) * 2 * PI + v) * q * 0.8, 0.2 - v * 0.08 + r() * 0.05, 0.84 + r() * 0.3]
        S.put([u, v, w], (k) => {
          k.oval(0, 0, s * 1.25, s * 0.8, shade(col, tone), 0.7)
          k.snow(-s * 0.8, s * 0.8, s * 0.6, 0.05)
        })
      }
    }
    return
  }
  if (style === 'cross') {
    // A wayside cross on three steps.
    for (const [i, h] of [0.72, 0.52, 0.34].entries()) {
      S.layer = i
      S.box(-h, h, i * 0.2, (i + 1) * 0.2, -h, h, shade(col, 0.94 + i * 0.04))
    }
    S.layer = 3
    S.box(-0.13, 0.13, 0.6, 2.35, -0.1, 0.1, col)
    S.add([0, 2, -0.02], () => slab(S, [[-0.46, 1.78], [0.46, 1.78], [0.46, 2.02], [-0.46, 2.02]], -0.11, 0.11, col), 3.5)
    S.add([0, 2.1, -0.03], () => slab(S, Array.from({ length: 18 }, (_, i): Pt => [Math.cos((i / 18) * 2 * PI) * 0.2, 1.9 + Math.sin((i / 18) * 2 * PI) * 0.2]), -0.13, 0.13, shade(col, 1.05), (k) => k.oval(0, 1.9, 0.09, 0.09, shade(col, 0.82), 0.5)), 4)
    return
  }
  S.add([0, 0.5, 0], () => slab(S, [[-0.27, 0], [0.27, 0], [0.26, 0.78], [0.17, 0.95], [0, 1.02], [-0.17, 0.95], [-0.26, 0.78]], -0.11, 0.11, col, (k) => {
    for (const [v, w] of [[0.74, 0.13], [0.6, 0.17], [0.46, 0.1]]) k.ln([[-w, v], [w, v]], shade(col, 0.6), 0.03)
    k.dark([[-0.27, 0], [0.27, 0], [0.24, 0.16], [-0.2, 0.2]], 0.3, '#4a5a2a')
    k.snow(-0.18, 0.18, 0.97, 0.06)
  }))
}

function log(S: Solid, { p }: Item, style: string): void {
  const bark = p.color ?? '#6e5640'
  const moss = S.c.snow ? '#eef1f6' : '#6c8a3e'
  const rings = (k: Kit, r: number): void => {
    for (const t of [0.75, 0.5, 0.25]) k.oval(0, 0, r * t, r * t, 'none', 0.4)
  }
  if (style === 'stump') {
    S.turned(0, 0, [[0.5, 0], [0.36, 0.2], [0.34, 0.55]], bark, { top: '#c8a474', lines: [[0.3, shade(bark, 0.7), 0.02]] })
    S.put([0, 0.55, 0], (k) => {
      for (const t of [0.24, 0.15, 0.07]) k.oval(0, 0, t, t * 0.2, 'none', 0.4)
    }, 1)
    S.put([-0.3, 0.12, -0.2], (k) => k.oval(0, 0, 0.16, 0.09, moss, 0.2), 1)
    return
  }
  S.tube([-1.5, 0.33, 0], [1.4, 0.27, 0.05], 0.34, 0.27, bark, { end: '#c8a474', staves: 8, onEnd: (k, far) => rings(k, far ? 0.27 : 0.34) })
  S.layer = 1
  S.tube([0.45, 0.45, 0], [0.75, 0.95, -0.15], 0.1, 0.06, bark, { end: '#c8a474' })
  S.tube([-0.6, 0.35, -0.1], [-0.75, 0.62, -0.6], 0.08, 0.05, bark, { end: '#c8a474' })
  for (const [u, s] of [[-1, 0.3], [-0.3, 0.38], [0.2, 0.22], [1, 0.28]]) S.put([u, 0.6 - Math.abs(u) * 0.02, -0.05], (k) => k.shape([[-s, -0.06], [s, -0.05], [s * 0.7, 0.05], [0, 0.075], [-s * 0.8, 0.045]], moss, 0.2))
  if (!S.c.snow) for (const u of [-0.75, -0.62, 0.95]) S.put([u, 0.3, -0.33], (k) => k.shape([[-0.09, 0], [0.09, 0], [0.05, 0.05], [-0.05, 0.05]], '#d8a860', 0.4), 2)
}

function hayRack(S: Solid, { p }: Item): void {
  const wood = p.color ?? '#8a6844'
  const ends = [-0.95, 0.95]
  for (const u of ends) for (const w of [-1, 1]) S.beam([u, 0, w * 0.45], [u, 1.25, -w * 0.35], 0.09, shade(wood, 0.86))
  S.layer = 1
  hay(S, 0, 0.62, 0, 1, 0.85)
  S.layer = 2
  for (const w of [-1, 1]) {
    const near = S.sees([0, 0, w], [0, 0.9, w * 0.3])
    const layer = near ? 2 : 0
    S.beam([-1.05, 1.22, w * 0.42], [1.05, 1.22, w * 0.42], 0.075, wood, 0.7, layer)
    S.beam([-1.05, 0.55, w * 0.06], [1.05, 0.55, w * 0.06], 0.075, wood, 0.7, layer)
    for (let i = 0; i < 9; i++) S.beam([-0.88 + i * 0.22, 0.55, w * 0.06], [-0.88 + i * 0.22, 1.22, w * 0.42], 0.035, wood, 0.5, layer)
  }
}

export const COUNTRY_BUILDS: Partial<Record<Item['p']['part'], Build>> = {
  barn: (S, it, _s, style) => ({ shed, granary, hut: stoneHut, shepherd: wheeledHut }[style] ?? barn)(S, it),
  watermill,
  coop,
  pigsty,
  pen: (S, it, _s, style) => pen(S, it, style),
  'farm-gate': (S, it, _s, style) => farmGate(S, it, style),
  'wine-press': (S, it, _s, style) => winePress(S, it, style),
  ladder: pickLadder,
  scarecrow,
  plough: (S, it, _s, style) => plough(S, it, style),
  churn: (S, it, _s, style) => churn(S, it, style),
  'drying-rack': (S, it, _s, style) => dryingRack(S, it, style),
  sheaves,
  pergola: (S, it, _s, style) => pergola(S, it, style),
  milestone: (S, it, _s, style) => milestone(S, it, style),
  log: (S, it, _s, style) => log(S, it, style),
  'hay-rack': hayRack
}
