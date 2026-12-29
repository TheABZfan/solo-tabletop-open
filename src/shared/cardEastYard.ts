import { f, light, mix, raw, shade, type Pt } from './cardDraw'
import { landOf, type EastKind } from './cardEast'
import { arched, brackets, columns, domed, hallRoof, lampion, lines, manyRoofed, pointed, railing, roofed, screen, terrace } from './cardEastDraw'
import { dragonHead, elephant, naga, serpent, toriiPosts } from './cardEastFable'
import { rope, torana } from './cardEastGreat'
import { JADE, RED, chhatri } from './cardEastHomes'
import { dusky, type Build } from './cardFurniture'
import { smoke } from './cardFort'
import type { Kit } from './cardKit'
import type { P3, Solid } from './cardSolid'
import type { Item } from './cardTypes'

/**
 * The smaller things of the east (2026-12-27): gateways, pavilions, guardian beasts and incense burners, which are parts of their own, and
 * the lamps, stalls, wells, shrines, bells and town gates that take the place of the plain ones in such a land.
 */

const PI = Math.PI
const STONE = '#b6b0a2'
const landIn = (it: Item): EastKind => landOf(it.p.style) ?? 'chinese'
const isLit = (S: Solid, it: Item): boolean => it.p.lit ?? dusky(S)
/** A roof of four slopes that meet in a point or a short ridge. */
const roof4 = (S: Solid, layer: number, o: { half: number; deep?: number; y: number; out: number; rise: number; col: string; wood: string; lift?: number; crest?: 'ball' | 'spire' | 'none' }, walls: () => void = () => undefined): number =>
  roofed(S, layer, { hu: o.half, hw: o.deep ?? o.half, y: o.y, out: o.out, rise: o.rise, to: [Math.max(0, o.half - (o.deep ?? o.half)), 0], lift: o.lift ?? 0.3, curve: 1.4, col: o.col, wood: o.wood, crest: o.crest ?? 'ball' }, walls)

// ---------------------------------------------------------------- gateways

/** Three bays of red posts under stepped roofs, the middle one highest. */
function paifang(S: Solid, it: Item): void {
  const post = it.p.color ?? '#b03a2c'
  const tile = it.p.color2 ?? '#3f7260'
  const text = (it.p.text ?? '').slice(0, 12)
  const bays: [u0: number, u1: number, y: number][] = [[-3.1, -1.5, 3.7], [1.5, 3.1, 3.7], [-1.5, 1.5, 4.8]]
  for (const u of [-3.1, -1.5, 1.5, 3.1]) {
    const high = Math.abs(u) > 2 ? 3.8 : 4.9
    S.layer = 1
    S.box(u - 0.32, u + 0.32, 0, 0.75, -0.42, 0.42, STONE, { thin: 0.6 })
    S.layer = 2
    S.post(u, 0, 0.75, high, 0.17, post)
  }
  bays.forEach(([a, b, y], i) => {
    const m = (a + b) / 2
    const half = (b - a) / 2
    S.layer = 3
    for (const v of [y - 1.35, y - 0.35]) S.box(a, b, v, v + 0.26, -0.12, 0.12, v > y - 1 ? JADE[1] : JADE[0], { thin: 0.6 })
    S.layer = 4
    S.box(a + 0.17, b - 0.17, y - 1.09, y - 0.35, -0.07, 0.07, i === 2 ? '#2c3a52' : '#d8c08a', { thin: 0.5, on: (k, h2, h, side) => {
      if (side !== 'front' && side !== 'back') return
      if (i < 2) return lines(k, Array.from({ length: 5 }, (_, j): Pt[] => [[-h2 + ((j + 0.5) * 2 * h2) / 5, 0.08], [-h2 + ((j + 0.5) * 2 * h2) / 5, h - 0.08]]), RED, 0.05)
      k.rect(-h2 + 0.08, h2 - 0.08, 0.06, h - 0.06, '#2c3a52', 0.3)
      if (text && side === 'front' && k.k > 7) {
        const [x, v] = k.m(0, h * 0.26)
        raw(S.c, `<text x="${f(x)}" y="${f(v)}" font-family="Georgia, serif" font-weight="bold" font-size="${f(Math.min(0.5, (3.4 * h2) / Math.max(4, text.length)) * k.k)}" text-anchor="middle" fill="#e8c060">${text.replace(/[<&]/g, '')}</text>`)
      } else for (const x of [-0.7, 0, 0.7]) lines(k, [[[x - 0.16, h * 0.7], [x + 0.16, h * 0.7]], [[x, h * 0.84], [x, h * 0.2]], [[x - 0.18, h * 0.42], [x + 0.18, h * 0.42]], [[x - 0.05, h * 0.42], [x - 0.16, h * 0.2]], [[x + 0.05, h * 0.42], [x + 0.16, h * 0.2]]], '#e8c060', 0.055)
    } })
    S.layer = 0
    S.part([m, y, 0], 0, (q) => {
      roofed(q, 1, { hu: half + 0.05, hw: 0.32, y: 0.42, out: 0.5, rise: 0.62, to: [half - 0.2, 0], lift: 0.34, curve: 1.3, col: tile, ridge: '#c89a3a', wood: JADE[0], crest: i === 2 ? 'dragons' : 'horns' }, () =>
        q.box(-half - 0.05, half + 0.05, 0, 0.42, -0.2, 0.2, JADE[0], { sits: true, on: (k, h2, h) => brackets(k, h2, h, { beam: JADE[1], paint: ['#c8a040', JADE[0]], high: h, every: 0.5 }) })
      )
    })
    if (i === 2) for (const u of [-0.75, 0.75]) S.put([u, y - 1.38, 0], (k) => lampion(k, 0, 0, 0.24, '#d0382a', isLit(S, it)), 6)
  })
}

/** A wall with a round way through it, tiles along its top. */
function moonGate(S: Solid, it: Item): void {
  const wall = it.p.color ?? '#efe8d8'
  const tile = it.p.color2 ?? '#565c5e'
  const [half, high, r, y] = [3, 3, 1.25, 1.35]
  roofed(S, 1, { hu: half, hw: 0.18, y: high, out: 0.26, rise: 0.34, to: [half, 0], gable: true, curve: 1.1, col: tile, crest: 'none' }, () => {
    S.box(-half, half, 0, high, -0.18, 0.18, wall, { sits: true, on: (k, h2, _h, side) => {
      if (side === 'left' || side === 'right') return
      k.rect(-h2, h2, 0, 0.35, shade(wall, 0.8), 0.4)
      const ring = (rr: number): Pt[] => {
        const a0 = Math.asin(Math.min(1, y / rr))
        return Array.from({ length: 33 }, (_, i): Pt => {
          const a = -a0 + ((PI + 2 * a0) * i) / 32
          return [Math.cos(a) * rr, Math.max(0, y + Math.sin(a) * rr)]
        })
      }
      k.shape(ring(r + 0.2), shade(tile, 1.2), 0.7)
      // A garden shows through it.
      k.shape(ring(r), S.c.time === 'night' ? '#26343a' : '#9fc0c4', 0.6)
      const green = S.c.time === 'night' ? '#1f3528' : '#6d9152'
      k.shape(ring(r - 0.02).filter(([, v]) => v < 0.75), green, 0.2)
      for (const [x, t] of [[-0.62, 1.2], [-0.35, 1.55], [0.5, 1.35]] as const) {
        k.ln([[x, 0.4], [x + 0.05, t + 0.4]], shade(green, 0.75), 0.06)
        for (const v of [0.6, 0.85, 1]) k.ln([[x - 0.18, t * v + 0.15], [x + 0.03, t * v + 0.32], [x + 0.24, t * v + 0.1]], shade(green, 1.15), 0.07)
      }
      for (const e of [-1, 1]) screen(k, e * 2.1 - 0.35, e * 2.1 + 0.35, 1.05, 1.95, 'ice', shade(tile, 1.1), false, { ground: '#8fae9c' })
    } })
  })
}

export const gateway: Build = (S, it, _s, style) => {
  const { p } = it
  if (style === 'moon gate') return moonGate(S, it)
  if (style === 'torii') return toriiPosts(S, { half: 1.75, high: 4.3, col: p.color ?? '#c8452e', top: p.color2, layer: 0, rope: true })
  if (style === 'torana') {
    torana(S, { half: 1.5, high: 4.9, col: p.color ?? '#cfa878' })
    return
  }
  paifang(S, it)
}

// ---------------------------------------------------------------- pavilions

export const pavilion: Build = (S, it, _s, style) => {
  const { p } = it
  const on = isLit(S, it)
  if (style === 'indian') {
    const stone = p.color ?? '#e6d8bc'
    terrace(S, 1.9, 1.9, 0, 0.5, shade(stone, 0.92), { steps: 1.3 })
    S.layer = 2
    return S.part([0, 0.5, 0], 0, (q) => chhatri(q, 1.5, 4.3, { stone, roof: p.color2 ?? '#f2e6cc', onion: true }))
  }
  if (style === 'japanese') {
    const wood = p.color ?? '#6e4c34'
    terrace(S, 1.8, 1.8, 0, 0.3, '#a8a092', { steps: 1.2 })
    roofed(S, 1, { hu: 1.45, hw: 1.45, y: 2.55, out: 0.6, rise: 1.35, to: [0, 0], lift: 0.12, curve: 1.25, col: p.color2 ?? '#8a7450', wood, kind: 'thatch', crest: 'none' }, () => {
      const was = S.layer
      columns(S, [[-1.35, 1.35], [1.35, 1.35], [-1.35, -1.35], [1.35, -1.35]], 0.3, 2.55, 0.15, wood)
      // A bench along the back, and low rails.
      S.layer = was - 0.4
      S.box(-1.3, 1.3, 0.68, 0.76, 0.85, 1.3, shade(wood, 1.3), { thin: 0.5 })
      railing(S, 1.35, 1.35, 0.3, wood, { gap: 1.4, far: was - 0.5, near: was + 0.3, style: 'wood', high: 0.7 })
      S.layer = was
      S.put([0, 2.42, 0], (k) => lampion(k, 0, 0, 0.2, '#f0e2c0', on, { long: true }), was + 0.2)
    })
    return
  }
  const post = p.color ?? '#b03a2c'
  terrace(S, 2, 2, 0, 0.45, '#beb6a6', { steps: 1.4 })
  manyRoofed(S, 1, { n: 6, r: 1.55, y: 3.1, out: 0.75, rise: 1.75, to: 0, lift: 0.6, col: p.color2 ?? '#3f7260', ridge: '#c89a3a', wood: JADE[0], crest: 'ball' }, () => {
    const was = S.layer
    for (let i = 0; i < 6; i++) {
      const a = -PI / 2 + ((i + 0.5) * PI) / 3
      const at: P3 = [Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7]
      const near = S.far(at) < S.far([0, 0, 0])
      S.layer = was + (near ? 0.3 : -0.3)
      columns(S, [[at[0], at[2]]], 0.45, 3.1, 0.17, post)
      const b = a + PI / 3
      const to: P3 = [Math.cos(b) * 1.7, 0, Math.sin(b) * 1.7]
      const mid: P3 = [(at[0] + to[0]) / 2, 0, (at[2] + to[2]) / 2]
      S.layer = was + (S.far(mid) < S.far([0, 0, 0]) ? 0.2 : -0.4)
      S.beam([at[0], 2.95, at[2]], [to[0], 2.95, to[2]], 0.26, JADE[1], 0.5)
      // The way in is at the front.
      if (i === 5) continue
      for (const v of [0.85, 1.15]) S.beam([at[0], v, at[2]], [to[0], v, to[2]], v > 1 ? 0.09 : 0.06, post, 0.4)
      for (const t of [0.25, 0.5, 0.75]) S.beam([at[0] + (to[0] - at[0]) * t, 0.45, at[2] + (to[2] - at[2]) * t], [at[0] + (to[0] - at[0]) * t, 1.15, at[2] + (to[2] - at[2]) * t], 0.05, post, 0.3)
    }
    S.layer = was
    S.put([0, 2.85, 0], (k) => lampion(k, 0, 0, 0.24, '#d0382a', on), was + 0.1)
  })
}

// ---------------------------------------------------------------- guardians and incense

/** A sitting stone lion with a curled mane, looking along its front. */
function lion(S: Solid, col: string, mane: string): void {
  const front = S.sees([0, 0, -1], [0, 1, -0.4])
  const haunch = (): void => {
    for (const e of [-1, 1]) S.flesh([{ balls: [[[e * 0.24, 0.3, 0.24], 0.23], [[e * 0.27, 0.1, 0], 0.11], [[e * 0.27, 0.08, -0.16], 0.09]], col: shade(col, 0.94) }])
    S.rod([[0, 0.25, 0.44], [0.06, 0.6, 0.55], [-0.04, 0.85, 0.5]], mane, 0.15)
  }
  const face = (): void => {
    const at: P3 = [0, 1.08, -0.2]
    const curls: P3[] = Array.from({ length: 15 }, (_, i) => [Math.sin((i % 5) * 1.256 + i * 0.4) * 0.36, 1.08 + Math.cos((i % 5) * 1.256 + i * 0.4) * 0.34, -0.12 + Math.floor(i / 5) * 0.15])
    for (const p of curls.sort((a, b) => S.far(b) - S.far(a))) S.put(p, (k) => {
      k.oval(0, 0, 0.13, 0.13, mane, 0.5)
      k.ln([[-0.05, 0.02], [0, 0.06], [0.05, 0.01], [0.01, -0.04]], shade(mane, 0.68), 0.025)
    }, S.layer - 0.05)
    S.flesh([{ balls: [[at, 0.27]], col }, { balls: [[[0, 1, -0.4], 0.17], [[0, 0.98, -0.5], 0.14]], col: shade(col, 1.05) }])
    for (const e of [-1, 1]) {
      S.mark([e * 0.13, 1.17, -0.43], [e * 0.5, 0, -0.9], (k) => {
        k.oval(0, 0, 0.055, 0.055, '#efe8d4', 0.5)
        k.oval(0, 0, 0.022, 0.03, '#241a14', 0.2)
        k.ln([[-0.08, 0.07], [0.08, 0.09]], mane, 0.045)
      }, S.layer + 0.2)
    }
    S.mark([0, 0.95, -0.63], [0, 0, -1], (k) => {
      k.shape([[-0.13, 0.03], [0.13, 0.03], [0.09, -0.07], [-0.09, -0.07]], '#7a2e24', 0.4)
      for (const e of [-1, 1]) k.shape([[e * 0.1, 0.03], [e * 0.06, 0.03], [e * 0.08, -0.04]], '#f4eedc', 0.2)
      k.oval(0, 0.11, 0.06, 0.04, shade(col, 0.66), 0.3)
    }, S.layer + 0.2)
  }
  S.layer = front ? 0 : 3
  haunch()
  S.layer = 1
  S.flesh([{ balls: [[[0, 0.36, 0.2], 0.3], [[0, 0.68, 0], 0.27], [[0, 0.95, -0.08], 0.22]], col }])
  S.layer = front ? 2 : 0
  for (const e of [-1, 1]) S.flesh([{ balls: [[[e * 0.17, 0.68, -0.16], 0.13], [[e * 0.18, 0.3, -0.28], 0.095], [[e * 0.18, 0.09, -0.36], 0.11]], col: shade(col, 1.02) }])
  // One paw on a ball.
  S.put([0.2, 0.1, -0.52], (k) => k.oval(0, 0.02, 0.13, 0.13, mane, 0.5), front ? 2.5 : -1)
  S.layer = front ? 3 : 0.5
  face()
}
/** A slim fox sitting upright, a red bib round its neck. */
function fox(S: Solid, col: string): void {
  const front = S.sees([0, 0, -1], [0, 1, -0.4])
  S.layer = front ? 0 : 3
  S.flesh([{ balls: [[[0, 0.15, 0.3], 0.1], [[0.05, 0.5, 0.44], 0.17], [[0.02, 0.95, 0.42], 0.16], [[-0.02, 1.25, 0.34], 0.05]], col: shade(col, 0.96) }])
  S.layer = 1
  S.flesh([
    { balls: [[[-0.17, 0.2, 0.12], 0.16], [[-0.18, 0.07, -0.1], 0.07]], col: shade(col, 0.94) },
    { balls: [[[0.17, 0.2, 0.12], 0.16], [[0.18, 0.07, -0.1], 0.07]], col: shade(col, 0.94) },
    { balls: [[[0, 0.26, 0.12], 0.2], [[0, 0.62, 0], 0.16], [[0, 0.92, -0.06], 0.12]], col },
    ...[-1, 1].map((e) => ({ balls: [[[e * 0.09, 0.62, -0.1], 0.08], [[e * 0.09, 0.08, -0.2], 0.055]] as [P3, number][], col: shade(col, 1.03) }))
  ])
  S.layer = front ? 2 : 0
  S.add([0, 0.86, -0.1], () => {
    if (front) S.sheetNow([[-0.17, 0.92, -0.12], [0.17, 0.92, -0.12], [0.13, 0.68, -0.24], [0, 0.6, -0.26], [-0.13, 0.68, -0.24]], '#c0302a', 0.5, { snow: false })
    else S.lineNow([[-0.14, 0.9, 0.06], [0, 0.88, 0.1], [0.14, 0.9, 0.06]], '#c0302a', 0.08)
  })
  S.layer = front ? 3 : 0.5
  for (const e of [-1, 1]) S.sheet([[e * 0.03, 1.2, -0.08], [e * 0.17, 1.17, -0.06], [e * 0.14, 1.44, -0.06]], shade(col, 0.95), 0.5, { snow: false })
  S.layer += 0.1
  S.flesh([{ balls: [[[0, 1.1, -0.1], 0.155], [[0, 1.05, -0.26], 0.08], [[0, 1.02, -0.38], 0.04]], col }])
  for (const e of [-1, 1]) S.mark([e * 0.1, 1.13, -0.2], [e * 0.7, 0, -0.7], (k) => k.ln([[-0.05, -0.01], [0, 0.02], [0.05, 0.03]], '#a8322a', 0.03), S.layer + 0.1)
  S.mark([0, 1.03, -0.42], [0, 0, -1], (k) => k.oval(0, 0, 0.025, 0.02, '#2a1e1a', 0.2), S.layer + 0.1)
}

/** A stone beast on its block, by a gate or a stair. */
export const guardian: Build = (S, it, _s, style) => {
  const { p } = it
  const col = p.color ?? { lion: '#a8a698', fox: '#c9c6ba', elephant: '#b9a286', serpent: '#8d9a88', dragon: '#7c9c8c', tortoise: '#8f9384' }[style] ?? '#a8a698'
  const accent = p.color2
  const [hu, hw] = style === 'tortoise' ? [0.62, 0.85] : style === 'elephant' ? [0.62, 0.85] : [0.5, 0.62]
  S.box(-hu, hu, 0, 0.18, -hw, hw, shade(STONE, 0.9), { sits: true })
  S.layer = 1
  S.box(-hu * 0.88, hu * 0.88, 0.18, 0.78, -hw * 0.88, hw * 0.88, STONE, { sits: true, on: (k, half, h) => {
    if (k.k > 14) lines(k, [[[-half + 0.08, 0.08], [half - 0.08, 0.08], [half - 0.08, h - 0.08], [-half + 0.08, h - 0.08], [-half + 0.08, 0.08]]], shade(STONE, 0.74), 0.03)
  } })
  S.layer = 2
  S.part([0, 0.78, 0], 0, (q) => {
    if (style === 'fox') return fox(q, col)
    if (style === 'elephant') return elephant(q, 1.05, { col, cloth: accent ?? '#a8342c' })
    if (style === 'serpent') return naga(q, 1.9, 5, { col, belly: shade(col, 1.25), fin: shade(col, 0.75), gold: accent ?? '#c9a040' })
    if (style === 'tortoise') return tortoise(q, col, accent)
    if (style === 'dragon') {
      const o = { col, belly: shade(col, 1.3), fin: accent ?? shade(col, 0.72) }
      const loops = Array.from({ length: 13 }, (_, i): [P3, number] => {
        const a = i * 0.8 + 0.4
        const r = 0.36 - i * 0.008
        return [[Math.cos(a) * r, 0.09 + i * 0.035, Math.sin(a) * r], 0.05 + 0.07 * Math.min(1, i / 5)]
      })
      serpent(q, [...loops, [[0.1, 0.75, 0.1], 0.13], [[0, 1, 0.02], 0.12], [[0, 1.2, -0.12], 0.11]], o, (b) => (q.far(b) < q.far([0, 0.3, 0]) ? 1 : 0), 3)
      return dragonHead(q, [0, 1.26, -0.2], 0, 0.36, o, 2)
    }
    lion(q, col, accent ?? shade(col, 0.82))
  })
}
/** A tortoise that bears a carved stone on its back. */
function tortoise(S: Solid, col: string, accent?: string): void {
  for (const [u, w] of [[-0.42, -0.4], [0.42, -0.4], [-0.42, 0.4], [0.42, 0.4]] as const) S.flesh([{ balls: [[[u * 0.8, 0.2, w * 0.8], 0.13], [[u, 0.08, w * 1.1], 0.1]], col }])
  const front = S.sees([0, 0, -1], [0, 0.3, -0.7])
  S.layer = front ? 3 : 0
  S.flesh([{ balls: [[[0, 0.28, -0.5], 0.14], [[0, 0.44, -0.72], 0.12], [[0, 0.45, -0.88], 0.1]], col }])
  for (const e of [-1, 1]) S.mark([e * 0.09, 0.51, -0.84], [e * 0.8, 0, -0.6], (k) => k.oval(0, 0, 0.022, 0.025, '#241a14', 0.3), S.layer + 0.1)
  S.layer = 1
  S.turned(0, 0, [[0.56, 0.14], [0.58, 0.24], [0.48, 0.42], [0.28, 0.52]], shade(col, 0.88), { flat: 1.2, after: (k) => {
    if (k.k > 14) lines(k, [[[-0.3, 0.2], [-0.16, 0.46]], [[0.3, 0.2], [0.16, 0.46]], [[-0.5, 0.33], [-0.2, 0.36], [0.2, 0.36], [0.5, 0.33]]], shade(col, 0.6), 0.03)
  } })
  S.layer = 2
  S.box(-0.3, 0.3, 0.46, 1.75, -0.09, 0.09, shade(STONE, 1.05), { on: (k, half, h, side) => {
    if (side !== 'front' || k.k < 12) return
    const all: Pt[][] = []
    for (const u of [-0.16, 0, 0.16]) for (let v = 0.12; v < h - 0.35; v += 0.13) all.push([[u - 0.04, v], [u + 0.03 + (v * 7) % 0.03, v]], [[u, v - 0.03], [u, v + 0.05]])
    lines(k, all, shade(STONE, 0.6), 0.02)
    k.rect(-half + 0.05, half - 0.05, h - 0.26, h - 0.08, accent ?? shade(STONE, 0.85), 0.3)
  } })
}

/** A bronze burner on three legs, sticks of incense smoking in its ash. */
export const incense: Build = (S, it, _s, style) => {
  const metal = it.p.color ?? '#8a7440'
  const roof = style === 'roofed'
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3 + 0.5
    S.beam([Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46], [Math.cos(a) * 0.34, 0.5, Math.sin(a) * 0.34], 0.15, shade(metal, 0.85), 0.6)
  }
  S.layer = 1
  S.turned(0, 0, [[0.3, 0.38], [0.52, 0.52], [0.6, 0.75], [0.52, 0.94], [0.6, 1.02]], metal, { top: '#b8ae9c', lines: [[0.66, shade(metal, 1.35), 0.03], [0.9, shade(metal, 0.65), 0.03]] })
  for (const e of [-1, 1]) S.rod([[e * 0.52, 0.95, 0], [e * 0.76, 1.05, 0], [e * 0.74, 1.32, 0], [e * 0.56, 1.34, 0]], shade(metal, 1.05), 0.09, 1.2)
  S.layer = 2
  const on = it.p.lit !== false && !S.harm?.empty
  for (const [u, w] of [[-0.24, 0.1], [-0.08, -0.12], [0.1, 0.12], [0.26, -0.06], [0.02, 0.02]] as const) {
    const top: P3 = [u * 1.15, 1.5 + (u + w) * 0.2, w * 1.15]
    S.beam([u, 0.98, w], top, 0.028, '#a8322a', 0.3)
    if (on) S.put(top, (k) => {
      const [x, y] = k.m(0, 0)
      raw(S.c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(0.8, 0.022 * k.k))}" fill="#ffb050"/>`)
    })
  }
  if (roof) {
    S.layer = 3
    for (const [u, w] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]] as const) S.beam([u, 0.98, w], [u, 1.75, w], 0.06, shade(metal, 0.95), 0.5, S.far([u, 1, w]) < S.far([0, 1, 0]) ? 2.6 : 1.5)
    S.layer = 0
    S.part([0, 1.75, 0], 0, (q) => roof4(q, 1, { half: 0.5, y: 0, out: 0.2, rise: 0.5, col: metal, wood: shade(metal, 0.7), lift: 0.14 }))
  }
  if (on) {
    const [X, , z] = S.world([0, 0, 0])
    S.add([0, 2, 0], () => smoke(S.c, X, S.foot[1] + (roof ? 1.9 : 1.3), z, { size: 0.24, lean: 0.5, col: S.c.time === 'night' ? '#7c8496' : '#dcd8d2' }), 9)
  }
}

// ---------------------------------------------------------------- lamps

const shine = (S: Solid, p: P3, r: number, much: number): void => {
  const at = S.at(p)
  light(S.c, ...at, r * S.k(p), much)
}
/** A lamp of each land by the road: stone in a Japanese garden, paper on a red post, flames in a tower of brass bowls. */
export const eastLamp: Build = (S, it) => {
  const land = landIn(it)
  const on = isLit(S, it)
  const words = (it.p.style ?? '').toLowerCase()
  if (land === 'indian') {
    const metal = it.p.color ?? '#c09038'
    S.turned(0, 0, [[0.34, 0], [0.36, 0.08], [0.12, 0.2], [0.06, 0.5]], metal, { thin: 0.7 })
    S.layer = 1
    S.beam([0, 0.4, 0], [0, 2.1, 0], 0.07, shade(metal, 0.9))
    for (const [i, v] of [0.75, 1.2, 1.62, 2].entries()) {
      const r = 0.42 - i * 0.075
      S.layer = 2 + i
      S.turned(0, 0, [[0.08, v - 0.1], [r, v], [r, v + 0.05]], metal, { top: shade(metal, 0.7), thin: 0.6 })
      const n = 7 - i
      for (let j = 0; j < n; j++) {
        const a = (j / n) * 2 * PI + i * 0.4
        if (on) S.put([Math.cos(a) * r * 0.9, v + 0.05, Math.sin(a) * r * 0.9], (k) => {
          const [x, y] = k.m(0, 0)
          const h = 0.13 * k.k
          raw(S.c, `<path d="M${f(x - h * 0.28)},${f(y)} Q${f(x - h * 0.3)},${f(y - h * 0.5)} ${f(x)},${f(y - h)} Q${f(x + h * 0.3)},${f(y - h * 0.5)} ${f(x + h * 0.28)},${f(y)} Z" fill="#ffc45a"/>`)
        }, 2.5 + i)
      }
    }
    S.layer = 7
    S.turned(0, 0, [[0.05, 2.1], [0.1, 2.2], [0.02, 2.42]], metal, { thin: 0.5 })
    if (on) S.add([0, 1.5, 0], () => shine(S, [0, 1.5, 0], 2.4, 0.9), 8)
    return
  }
  if (land === 'japanese' && !/paper|chochin|post|street/.test(words)) {
    const stone = it.p.color ?? '#a39e92'
    S.turned(0, 0, [[0.42, 0], [0.4, 0.14], [0.2, 0.24]], stone)
    S.layer = 1
    S.post(0, 0, 0.2, 0.95, 0.13, stone)
    S.layer = 2
    S.turned(0, 0, [[0.14, 0.92], [0.33, 1.08], [0.33, 1.16]], stone)
    S.layer = 3
    S.box(-0.22, 0.22, 1.16, 1.54, -0.22, 0.22, stone, { sits: true, on: (k, _half, h) => {
      k.rect(-0.12, 0.12, 0.06, h - 0.06, on ? '#ffd27a' : '#4a443c', 0.5)
      lines(k, [[[0, 0.06], [0, h - 0.06]]], shade(stone, 0.8), 0.03)
    } })
    S.part([0, 1.54, 0], 0, (q) => roof4(q, 4, { half: 0.24, y: 0, out: 0.24, rise: 0.32, col: shade(stone, 0.94), wood: shade(stone, 0.7), lift: 0.1, crest: 'none' }))
    S.layer = 4
    S.turned(0, 0, [[0.05, 1.8], [0.1, 1.92], [0.02, 2.06]], stone, { thin: 0.6 })
    if (on) S.add([0, 1.35, 0], () => shine(S, [0, 1.35, 0], 2.2, 0.85), 9)
    return
  }
  const post = land === 'chinese' ? RED : '#4a3a2e'
  const paper = it.p.color ?? (land === 'chinese' ? '#d0382a' : '#f0e4c8')
  S.box(-0.22, 0.22, 0, 0.3, -0.22, 0.22, STONE, { sits: true })
  S.layer = 1
  S.beam([0, 0.25, 0], [0, 3.15, 0], 0.13, post)
  S.layer = 2
  S.beam([-0.62, 2.92, 0], [0.62, 2.92, 0], 0.09, post)
  S.part([0, 3.1, 0], 0, (q) => roof4(q, 1, { half: 0.5, deep: 0.12, y: 0, out: 0.16, rise: 0.2, col: '#4a565a', wood: post, lift: 0.1, crest: 'none' }))
  for (const u of [-0.45, 0.45]) S.put([u, 2.86, 0], (k) => lampion(k, 0, 0, land === 'chinese' ? 0.24 : 0.18, paper, on, { long: land === 'japanese', glow: 0.9 }), 3)
  if (on) S.add([0, 0, 0], () => shine(S, [0, 0, 0], 1.8, 0.4), 4)
}
/** The same in a room, on its cord: its foot is where the solid stands. */
export function eastHanging(land: EastKind, S: Solid, on: boolean, col?: string): void {
  if (land === 'indian') {
    const metal = col ?? '#c09038'
    S.turnedNow(0, 0, [[0.04, 0], [0.16, 0.1], [0.24, 0.24], [0.2, 0.42], [0.1, 0.54], [0.03, 0.62]], on ? mix(metal, '#ffd27a', 0.4) : metal, { after: (k) => {
      for (const [u, v] of [[-0.13, 0.2], [0, 0.17], [0.13, 0.2], [-0.07, 0.33], [0.07, 0.33], [0, 0.45]] as const) k.oval(u, v, 0.03, 0.04, on ? '#fff0b8' : shade(metal, 0.5), 0.2)
    } })
    return
  }
  const k = S.here([0, 0.62, 0])
  lampion(k, 0, 0, land === 'chinese' ? 0.26 : 0.21, col ?? (land === 'chinese' ? '#d0382a' : '#f2e6ca'), on, { long: land === 'japanese', glow: 0.5 })
}

// ---------------------------------------------------------------- the rest of a street

/** The roof, posts and lanterns over a stall's goods; `near` are those drawn after the goods. */
export function eastStall(S: Solid, it: Item, near: boolean, dye: string): void {
  const land = landIn(it)
  const post = land === 'chinese' ? RED : land === 'japanese' ? '#5e4430' : '#8a6238'
  for (const u of [-1.45, 1.45]) for (const w of [-0.62, 0.62]) if ((S.far([u, 1, w]) < S.far([u, 1, 0])) === near) S.beam([u, 0.9, w], [u, 2.35, w], 0.09, post)
  if (!near) return
  S.layer = 1
  if (land === 'indian') {
    // A canopy that swells between its poles, with a scalloped hem.
    S.add([0, 2.6, 0], () => {
      const peak: P3 = [0, 3.15, 0]
      const c4: P3[] = [[-1.6, 2.3, -0.9], [1.6, 2.3, -0.9], [1.6, 2.3, 0.8], [-1.6, 2.3, 0.8]]
      const sides = [0, 1, 2, 3].map((i): [P3, P3] => [c4[i], c4[(i + 1) % 4]]).sort((a, b) => S.far([(b[0][0] + b[1][0]) / 2, 2.3, (b[0][2] + b[1][2]) / 2]) - S.far([(a[0][0] + a[1][0]) / 2, 2.3, (a[0][2] + a[1][2]) / 2]))
      for (const [i, [a, b]] of sides.entries()) {
        const n = Math.hypot(a[0] - b[0], a[2] - b[2]) > 2 ? 6 : 3
        const at = (t: number, up: number): P3 => {
          const g: P3 = [a[0] + (b[0] - a[0]) * t, 2.3, a[2] + (b[2] - a[2]) * t]
          return [g[0] * (1 - up), 2.3 + (peak[1] - 2.3) * up ** 1.35, g[2] * (1 - up)]
        }
        for (let j = 0; j < n; j++) S.sheetNow([at(j / n, 0), at((j + 1) / n, 0), at((j + 1) / n, 0.5), at((j + 1) / n, 1), at(j / n, 1), at(j / n, 0.5)], j % 2 ? '#e8b440' : dye, 0.5, { lit: i < 2 ? 0.75 : 1 })
        if (i < 2) continue
        for (let j = 0; j < n; j++) {
          const [p, q, m] = [at(j / n, 0), at((j + 1) / n, 0), at((j + 0.5) / n, 0)]
          S.sheetNow([p, q, [(q[0] + m[0]) / 2, 2.12, (q[2] + m[2]) / 2], [m[0], 2.05, m[2]], [(p[0] + m[0]) / 2, 2.12, (p[2] + m[2]) / 2]], j % 2 ? dye : '#e8b440', 0.5, { snow: false })
        }
      }
      S.turnedNow(0, 0, [[0.05, 3.1], [0.1, 3.2], [0.02, 3.4]], '#d8a93e', { thin: 0.5 })
    })
    // Garlands of marigolds.
    for (const e of [-1, 1]) S.put([e * 0.72, 2.28, -0.92], (k) => {
      const pts = Array.from({ length: 9 }, (_, i): Pt => [-0.7 + i * 0.175, -Math.sin((i / 8) * PI) * 0.3])
      raw(S.c, `<path d="${pts.map(([u, v]) => { const [x, y] = k.m(u, v); const r = 0.06 * k.k; return `M${f(x - r)},${f(y)} a${f(r)},${f(r)} 0 1,0 ${f(2 * r)},0 a${f(r)},${f(r)} 0 1,0 ${f(-2 * r)},0` }).join(' ')}" fill="${k.t('#f0a02c')}"/>`)
    }, S.sees([0, 0, -1], [0, 2, -0.9]) ? 2 : 0.5)
    return
  }
  const tile = it.p.color2 ?? (land === 'chinese' ? '#4f6a62' : '#5a5450')
  S.part([0, 2.35, 0], 0, (q) => {
    roofed(q, 1, { hu: 1.5, hw: 0.68, y: 0, out: 0.36, rise: 0.62, to: [1.5, 0], gable: true, ends: 0.2, lift: land === 'chinese' ? 0.18 : 0, curve: 1.15, col: tile, wood: post, crest: land === 'chinese' ? 'horns' : 'none' }, () => undefined)
  })
  const front = S.sees([0, 0, -1], [0, 2, -0.7])
  const on = dusky(S)
  if (land === 'japanese') S.mark([0, 2.28, -0.7], [0, 0, -1], (k) => {
    for (let i = 0; i < 6; i++) k.shape([[-1.38 + i * 0.46, 0], [-0.94 + i * 0.46, 0], [-0.95 + i * 0.46, -0.45], [-1.37 + i * 0.46, -0.45]], i % 2 ? shade(dye, 1.12) : dye, 0.5)
  }, 2)
  for (const u of land === 'chinese' ? [-1.2, 0, 1.2] : [-1.5, 1.5]) S.put([u, 2.22, -0.92], (k) => lampion(k, 0, 0, 0.17, land === 'chinese' ? '#d0382a' : '#f0e2c0', on, { long: land === 'japanese', glow: 0.6 }), front ? 3 : 0.4)
}

export const eastWell: Build = (S, it) => {
  const land = landIn(it)
  const stone = it.p.color ?? (land === 'indian' ? '#c9a882' : '#a09a8c')
  const wood = land === 'chinese' ? '#a83a2c' : '#6a4a32'
  const water = (k: Kit): void => {
    const flat = Math.max(0.05, (S.c.cam.CH - S.foot[1] - 0.8) / S.foot[2])
    k.oval(0, 0.8, 0.66, 0.66 * flat, '#1c2630', 0.7)
  }
  if (land === 'japanese') S.box(-0.85, 0.85, 0, 0.8, -0.85, 0.85, '#8a6a48', { onTop: (k) => k.rect(-0.66, 0.66, -0.66, 0.66, '#1c2630', 0.6), on: (k, half) => lines(k, [0.2, 0.4, 0.6].map((v): Pt[] => [[-half, v], [half, v]]), '#5a4028', 0.03) })
  else S.turned(0, 0, land === 'indian' ? [[1.05, 0], [1.05, 0.3], [0.9, 0.32], [0.9, 0.8]] : [[0.95, 0], [0.9, 0.8]], stone, { top: shade(stone, 1.12), lines: [[0.42, shade(stone, 0.7), 0.02]], after: water })
  S.layer = 1
  for (const u of [-0.95, 0.95]) S.beam([u, 0, 0], [u, 2.2, 0], 0.13, wood)
  S.tube([-1, 1.75, 0], [1, 1.75, 0], 0.06, 0.06, shade(wood, 1.2))
  S.line([[0, 1.72, 0], [0, 1.25, 0]], '#c8b080', 0.03)
  S.turned(0, 0, [[0.11, 0.98], [0.14, 1.26]], '#85592f', { top: '#3a2a1c' })
  S.layer = 2
  if (land === 'indian') return S.part([0, 2.15, 0], 0, (q) => {
    q.box(-1.1, 1.1, 0, 0.14, -0.7, 0.7, shade(stone, 1.1))
    q.layer = 1
    q.add([0, 0.14, 0], () => domed(q, 0, 0, 0.62, 0.14, it.p.color2 ?? '#e4d6b8', {}))
  })
  S.part([0, 2.15, 0], 0, (q) => roofed(q, 1, { hu: 1.05, hw: 0.5, y: 0, out: 0.35, rise: 0.6, to: [1.05, 0], gable: true, ends: 0.2, lift: land === 'chinese' ? 0.2 : 0, curve: 1.2, col: it.p.color2 ?? (land === 'chinese' ? '#4f6a62' : '#7a6a50'), wood, kind: land === 'japanese' ? 'thatch' : 'tile', crest: land === 'chinese' ? 'horns' : 'none' }, () => undefined))
}

export const eastShrine: Build = (S, it, _s, style) => {
  const land = landIn(it)
  const { p } = it
  const on = p.lit !== false
  const candles = (v: number, w: number): void => {
    const front = S.sees([0, 0, -1], [0, v, w])
    for (const u of [-0.32, 0.32]) S.put([u, v, w], (k) => {
      k.rect(-0.03, 0.03, 0, 0.14, land === 'chinese' ? '#c8382c' : '#f3e6c2', 0.4)
      if (!on) return
      const [x, y] = k.m(0, 0.2)
      raw(S.c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(Math.max(1, 0.028 * k.k))}" ry="${f(Math.max(2, 0.065 * k.k))}" fill="#ffd27a"/>`)
    }, front ? 8 : -1)
    if (on && front) S.put([0, v + 0.3, w], (k) => light(S.c, ...k.m(0, 0), 1.8 * k.k, 0.6), 8)
  }
  if (land === 'indian') {
    const col = p.color ?? '#d8b48a'
    S.box(-0.62, 0.62, 0, 0.45, -0.45, 0.6, shade(col, 0.9), { sits: true })
    S.layer = 1
    S.box(-0.48, 0.48, 0.45, 1.5, -0.3, 0.5, col, { sits: true, on: (k, _h, h, side) => {
      if (side !== 'front') return
      arched(k, -0.3, 0.3, 0.08, h - 0.14, { frame: shade(col, 1.15), on, scallops: 5 })
      // A flame-shaped stone with a garland.
      k.shape(pointed(-0.12, 0.12, 0.1, 0.55), '#4a4a52', 0.4)
      k.ln([[-0.12, 0.42], [-0.06, 0.24], [0.06, 0.24], [0.12, 0.42]], '#f0a02c', 0.05)
    } })
    S.layer = 2
    S.box(-0.58, 0.58, 1.5, 1.6, -0.4, 0.6, shade(col, 1.1), { thin: 0.6 })
    S.layer = 3
    S.turned(0, 0.1, [[0.42, 1.6], [0.44, 1.85], [0.34, 2.15], [0.16, 2.36], [0.2, 2.42], [0.05, 2.52], [0.02, 2.7]], p.color2 ?? shade(col, 1.05), { lines: [1.72, 1.9, 2.06, 2.2].map((v): [number, string, number] => [v, shade(col, 0.7), 0.025]) })
    return candles(0.45, -0.4)
  }
  const wood = p.color ?? (land === 'chinese' ? '#b03a2c' : '#8a6444')
  const small = style === 'tree-post'
  S.box(-0.5, 0.5, 0, small ? 0.2 : 0.6, -0.36, 0.42, STONE, { sits: true })
  S.layer = 1
  const y0 = small ? 0.9 : 0.6
  if (small) S.beam([0, 0.2, 0.05], [0, 0.95, 0.05], 0.16, wood)
  S.layer = 2
  const [half, y1] = [small ? 0.3 : 0.4, y0 + (small ? 0.62 : 0.9)]
  S.box(-half, half, y0, y1, -0.24, 0.34, land === 'chinese' ? wood : '#a8825a', { on: (k, h2, h, side) => {
    if (side !== 'front') return
    k.rect(-h2 + 0.07, h2 - 0.07, 0.05, h - 0.06, on ? '#f0c070' : '#2c2420', 0.4)
    k.shape([[-0.1, 0.06], [0.1, 0.06], [0.07, h * 0.5], [-0.07, h * 0.5]], '#c9a040', 0.3)
    k.oval(0, h * 0.58, 0.06, 0.07, '#c9a040', 0.3)
    for (const e of [-1, 1]) screen(k, Math.min(e * h2, e * (h2 - 0.14)), Math.max(e * h2, e * (h2 - 0.14)), 0.04, h - 0.05, 'grid', shade(wood, 0.8), false)
    if (land === 'japanese') rope(k, -h2, h2, h - 0.02, 0.05)
  } })
  S.layer = 0
  S.part([0, y1, 0.05], 0, (q) => roofed(q, 3, { hu: half, hw: 0.3, y: 0, out: 0.24, rise: 0.36, to: [half, 0], gable: true, ends: 0.18, lift: land === 'chinese' ? 0.14 : 0, curve: 1.25, col: p.color2 ?? (land === 'chinese' ? '#4f6a62' : '#6e5a44'), wood, kind: land === 'japanese' ? 'thatch' : 'tile', crest: 'none' }, () => undefined))
  // Roofs come last but for the candles.
  candles(small ? 0.2 : 0.6, -0.32)
}

/** A post that carries the roof: lacquered, of plain dark timber, or carved out of stone. */
export function eastPillar(S: Solid, it: Item, top: number): void {
  const land = landIn(it)
  const { color, color2 } = it.p
  if (land === 'japanese') {
    S.box(-0.4, 0.4, 0, 0.14, -0.4, 0.4, color2 ?? STONE)
    S.layer = 1
    S.box(-0.22, 0.22, 0.14, top, -0.22, 0.22, color ?? '#5e4230', { on: (k, half, h) => lines(k, [-0.5, 0.1, 0.55].map((u): Pt[] => [[u * half, 0], [u * half, h]]), shade(color ?? '#5e4230', 0.8), 0.015) })
    S.layer = 2
    return S.box(-0.6, 0.6, top - 0.5, top - 0.2, -0.16, 0.16, shade(color ?? '#5e4230', 0.92))
  }
  if (land === 'chinese') {
    S.turned(0, 0, [[0.46, 0], [0.5, 0.12], [0.36, 0.3]], color2 ?? STONE)
    S.layer = 1
    const [post, gold] = [color ?? RED, '#d8a93e']
    S.turned(0, 0, [[0.28, 0.28], [0.28, top - 0.75]], post, { lines: [[0.5, gold, 0.05], [top - 1, gold, 0.05]] })
    S.layer = 2
    S.box(-0.42, 0.42, top - 0.75, top - 0.42, -0.34, 0.34, JADE[1])
    S.layer = 3
    return S.box(-0.72, 0.72, top - 0.42, top, -0.3, 0.3, JADE[0])
  }
  const stone = color ?? '#e6d2ae'
  S.box(-0.45, 0.45, 0, 0.3, -0.45, 0.45, shade(stone, 0.92))
  S.layer = 1
  S.turned(0, 0, [[0.4, 0.3], [0.24, 0.62], [0.32, 0.95], [0.24, 1.15], [0.24, top - 1.15], [0.34, top - 0.9], [0.26, top - 0.72], [0.4, top - 0.45]], stone, { lines: [0.95, 1.2, top - 1.2, top - 0.9].map((v): [number, string, number] => [v, shade(color2 ?? stone, 0.72), 0.04]) })
  S.layer = 2
  S.box(-0.66, 0.66, top - 0.45, top, -0.42, 0.42, shade(stone, 1.03))
}

/** A great bronze bell, or a gong, in a frame of its land. */
export const eastBell: Build = (S, it) => {
  const land = landIn(it)
  const metal = it.p.color ?? '#7f8a62'
  const wood = land === 'chinese' ? '#a83a2c' : land === 'japanese' ? '#6a4a32' : '#c9a882'
  for (const e of [-1, 1]) for (const w of [-0.3, 0.3]) S.beam([e * 0.75, 0, w], [e * 0.72, 2.15, w * 0.9], 0.12, wood)
  S.layer = 1
  const words = it.p.style ?? ''
  if (/gong/.test(words)) {
    S.tube([0, 1.2, -0.05], [0, 1.2, 0.05], 0.52, 0.52, it.p.color ?? '#c09038', { onEnd: (k) => {
      k.oval(0, 0, 0.4, 0.4, shade('#c09038', 1.12), 0.4)
      k.oval(0, 0, 0.14, 0.14, shade('#c09038', 0.8), 0.4)
    } })
    for (const e of [-1, 1]) S.line([[e * 0.3, 1.62, 0], [e * 0.36, 2.05, 0]], '#c8b080', 0.03)
  } else {
    S.turned(0, 0, [[0.42, 0.75], [0.4, 0.9], [0.37, 1.35], [0.3, 1.68], [0.12, 1.8], [0.08, 1.92]], metal, { lines: [[0.95, shade(metal, 0.65), 0.03], [1.3, shade(metal, 0.65), 0.03]], after: (k) => {
      if (k.k > 12) for (const u of [-0.22, -0.08, 0.08, 0.22]) for (const v of [1.42, 1.54]) k.oval(u, v, 0.03, 0.03, shade(metal, 1.25), 0.2)
    } })
    // The log that strikes it.
    if (land === 'japanese') S.tube([0.55, 1.05, 0], [1.3, 1.05, 0], 0.07, 0.07, '#a08058')
  }
  S.layer = 2
  S.beam([-0.86, 2.12, 0], [0.86, 2.12, 0], 0.15, wood)
  if (land === 'indian') return S.part([0, 2.2, 0], 0, (q) => {
    q.box(-0.95, 0.95, 0, 0.12, -0.45, 0.45, shade(wood, 1.08))
    q.layer = 1
    q.add([0, 0.1, 0], () => domed(q, 0, 0, 0.38, 0.12, '#e4d6b8'))
  })
  S.part([0, 2.2, 0], 0, (q) => roofed(q, 1, { hu: 0.85, hw: 0.35, y: 0, out: 0.3, rise: 0.45, to: [0.85, 0], gable: true, ends: 0.2, lift: land === 'chinese' ? 0.2 : 0, curve: 1.2, col: land === 'chinese' ? '#4f6a62' : '#565c60', wood, crest: land === 'chinese' ? 'horns' : 'none' }, () => undefined))
}

// ---------------------------------------------------------------- the town's gate

/** A gate through a great foot of stone or brick with a hall on top of it, `half` wide and `deep` from its middle. */
export function eastGate(S: Solid, land: EastKind, o: { half: number; deep: number; lit: boolean; wall?: string; roof?: string; arch?: number }): void {
  const { half, deep, lit } = o
  const arch = o.arch ?? 1.55
  const base = o.wall ?? { chinese: '#8f8d88', japanese: '#a19a8e', indian: '#c98a68' }[land]
  const y = 4.9
  const way = (k: Kit, half2: number, h: number): void => {
    const rows: Pt[][] = []
    if (k.k > 7) for (let v = 0, n = 0; v < h; v += 0.42, n++) {
      if (v) rows.push([[-half2, v], [half2, v]])
      for (let u = -half2 + (n % 2 ? 0.45 : 0.9); u < half2; u += 0.9) rows.push([[u, v], [u, Math.min(h, v + 0.42)]])
    }
    lines(k, rows, shade(base, 0.76), 0.03)
  }
  S.box(-half, half, 0, y, -deep, deep, base, { on: (k, half2, h, side) => {
    way(k, half2, h)
    if (side === 'left' || side === 'right') return
    if (land === 'indian') {
      k.rect(-arch - 0.55, arch + 0.55, 0, h - 0.2, shade(base, 1.15), 0.6)
      lines(k, [[[-arch - 0.35, 0], [-arch - 0.35, h - 0.45], [arch + 0.35, h - 0.45], [arch + 0.35, 0]]], '#f0e2c4', 0.12)
      k.shape(pointed(-arch, arch, 0, h - 0.7, 7), '#1e1610', 0.8)
      for (const e of [-1, 1]) if (half2 > arch + 1) arched(k, e * (arch + 1) - 0.32, e * (arch + 1) + 0.32, 1.6, 3.2, { frame: '#f0e2c4', on: lit, scallops: 5 })
    } else if (land === 'japanese') {
      k.rect(-arch - 0.3, arch + 0.3, 0, 3.7, '#5a4030', 0.7)
      k.rect(-arch, arch, 0, 3.4, '#1e1610', 0.6)
      for (const e of [-1, 1]) {
        k.rect(Math.min(e * arch, e * arch * 0.62), Math.max(e * arch, e * arch * 0.62), 0, 3.4, '#6e4e38', 0.5)
        for (const v of [0.5, 1.6, 2.7]) k.rect(Math.min(e * arch, e * arch * 0.62), Math.max(e * arch, e * arch * 0.62), v, v + 0.16, '#3a3634', 0.3)
      }
      k.rect(-arch - 0.7, arch + 0.7, 3.6, 4, '#6e4e38', 0.6)
    } else {
      const round = (r: number): Pt[] => [[-r, 0], ...Array.from({ length: 15 }, (_, i): Pt => [Math.cos(PI - (i / 14) * PI) * r, 2.3 + Math.sin((i / 14) * PI) * r]), [r, 0]]
      k.shape(round(arch + 0.28), shade(base, 1.18), 0.7)
      k.shape(round(arch), '#1e1610', 0.7)
      // Red doors thrown open, with their brass studs.
      for (const e of [-1, 1]) {
        k.shape([[e * arch, 0], [e * arch * 0.66, 0], [e * arch * 0.66, 3.1], [e * arch, 2.3]], '#a3342a', 0.5)
        if (k.k > 10) for (let v = 0.35; v < 2.4; v += 0.42) for (const u of [0.74, 0.9]) k.oval(e * arch * u, v, 0.055, 0.055, '#e0b448', 0.2)
      }
      k.rect(-0.75, 0.75, 4.05, 4.65, '#2c3a52', 0.6)
      lines(k, [[-0.35, 0], [0.35, 0]].map(([u]): Pt[] => [[u, 4.15], [u, 4.55]]).concat([[[-0.5, 4.38], [-0.2, 4.38]], [[0.2, 4.38], [0.5, 4.38]]]), '#e8c060', 0.07)
    }
    if (lit) for (const u of [-arch - 0.55, arch + 0.55]) {
      const [x, v] = k.m(u, 2.4)
      k.c.lights.push({ x, y: v, r: 2.4 * k.k, s: 0.55, color: '#ffc070' })
    }
  } })
  if (land !== 'indian') for (const u of [-arch - 0.62, arch + 0.62]) for (const w of [-1, 1]) S.mark([u, 2.95, w * (deep + 0.05)], [0, 0, w], (k) => lampion(k, 0, 0, 0.26, land === 'chinese' ? '#d0382a' : '#f0e2c0', lit, { long: land === 'japanese' }), 1.5)
  S.layer = 0
  S.layer = 0
  S.part([0, y, 0], 0, (q) => gateHall(q, land, { half, deep, lit, roof: o.roof }))
  if (land === 'indian') {
    S.layer = 3
    merlons(S, half, deep, y, base)
  }
}

/** The points along the top of an Indian wall, from its middle. */
function merlons(S: Solid, half: number, deep: number, y: number, col: string): void {
  for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) S.mark([nu * half, y, nw * deep], [nu, 0, nw], (k) => {
    const h2 = nu ? deep : half
    k.rect(-h2 - 0.1, h2 + 0.1, 0, 0.16, '#f0e2c4', 0.5)
    const n = Math.max(1, Math.round(h2 / 0.35))
    const w = (2 * h2) / n
    for (let i = 0; i < n; i++) {
      const a = -h2 + i * w
      k.shape([[a + 0.03, 0.14], [a + 0.03, 0.5], [a + w / 2, 0.85], [a + w - 0.03, 0.5], [a + w - 0.03, 0.14]], col, 0.5)
    }
  }, S.layer)
}

/** What stands on top of a gate or a tower: a hall under a great roof, or domes on posts. */
export function gateHall(q: Solid, land: EastKind, o: { half: number; deep: number; lit: boolean; roof?: string }): void {
  const { half, deep, lit } = o
  if (land === 'indian') {
    const white = '#f0e2c4'
    if (half > 3) for (const u of [-half + 0.75, half - 0.75]) q.part([u, 0, 0], 0, (t) => chhatri(t, 0.66, 2.9, { stone: white, roof: o.roof ?? white, onion: true }))
    q.layer = 5
    return q.part([0, 0, 0], 0, (t) => chhatri(t, half > 3 ? 0.95 : Math.min(half, deep) - 0.5, 3.7, { stone: white, roof: o.roof ?? white, onion: true }))
  }
  const tile = o.roof ?? (land === 'chinese' ? '#3f7260' : '#4b525b')
  const wood = land === 'chinese' ? JADE[0] : '#6a4a34'
  const [hu, hw] = [half - 0.55, deep - 0.45]
  const wall = land === 'chinese' ? '#b8493a' : '#f0eadc'
  hallRoof(q, 1, { hu, hw, y: 2.05, out: 0.95, rise: 1.75, lift: land === 'chinese' ? 0.55 : 0.28, curve: 1.35, half: Math.max(0.5, hu - 0.8), col: tile, wood, crest: land === 'chinese' ? 'dragons' : 'fish', end: land === 'chinese' ? '#a8382c' : '#5a4030' }, () => {
    q.box(-hu, hu, 0, 2.05, -hw, hw, wall, { sits: true, on: (k, h2, h) => {
      const n = Math.max(2, Math.round((2 * h2) / 1.15))
      for (let i = 0; i < n; i++) {
        const [a, b] = [-h2 + (2 * h2 * i) / n + 0.1, -h2 + (2 * h2 * (i + 1)) / n - 0.1]
        screen(k, a, b, 0.55, h - 0.5, land === 'chinese' ? 'grid' : 'slats', land === 'chinese' ? '#7a2a22' : '#5a4030', lit && k.c.r() < 0.7, { paper: true })
        k.rect(a - 0.14, a - 0.02, 0, h, land === 'chinese' ? '#8f2f26' : '#5a4030', 0.3)
      }
      if (land === 'chinese') brackets(k, h2, h, { beam: JADE[1], paint: JADE, high: 0.42 })
    } })
    railing(q, hu + 0.35, hw + 0.3, 0, land === 'chinese' ? '#a8382c' : '#5a4030', { far: q.layer - 0.4, near: q.layer + 0.4, style: 'wood', high: 0.6 })
  })
}

/** A stretch of a town's wall, `half` long to each side: under tiles, or with a row of points along its top. */
export function eastWall(S: Solid, land: EastKind, half: number, high: number, col: string, tile = '#4b525b'): void {
  const deep = land === 'indian' ? 0.9 : 0.6
  const face = (k: Kit, h2: number, h: number): void => {
    const foot = land === 'japanese' ? h * 0.42 : h
    if (land === 'japanese') k.rect(-h2, h2, 0, foot, '#a19a8e', 0.5)
    const rows: Pt[][] = []
    for (let v = 0.45, n = 0; v < foot; v += 0.45, n++) {
      rows.push([[-h2, v], [h2, v]])
      for (let u = -h2 + (n % 2 ? 0.5 : 1); u < h2; u += 1) rows.push([[u, v - 0.45], [u, v]])
    }
    lines(k, rows, shade(land === 'japanese' ? '#a19a8e' : col, 0.8), 0.03)
  }
  if (land === 'indian') {
    S.box(-half, half, 0, high, -deep, deep, col, { on: face })
    S.layer = 1
    return merlons(S, half, deep, high, col)
  }
  roofed(S, 1, { hu: half, hw: deep, y: high, out: 0.4, rise: 0.55, to: [half, 0], gable: true, curve: 1.1, col: tile, crest: 'none' }, () => S.box(-half, half, 0, high, -deep, deep, col, { sits: true, on: face }))
}

export const EAST_BUILDS: Partial<Record<Item['p']['part'], Build>> = { gateway, pavilion, guardian, incense }
