import { K, P, clamp, f, groundShadow, inkC, mix, raw, shade, tint, type Pt } from './cardDraw'
import type { Great } from './cardEast'
import { BEFORE_ROOFS, arched, domed, evening, faceOf, lampion, lines, manyRoofed, manySided, railing, screen, shikhara, terrace } from './cardEastDraw'
import { chineseHall, mandapa, pennant, rope, shrineHall, type Grandly, type Raise } from './cardEastGreat'
import { JADE, RED } from './cardEastHomes'
import type { Kit } from './cardKit'
import { giantTree } from './cardOrchard'
import { blob } from './cardRich'
import { Solid, type P3 } from './cardSolid'

/**
 * The marvels of the east (2026-12-27): a temple with a dragon on its roof, a tower of lanterns, a shrine under a spirit tree,
 * one on the back of a giant tortoise, a palace in a lotus, temples of elephants and of the many-headed serpent, and the rock
 * and the mist under anything that floats. The beasts are carved or alive, as the GM says; they serve as statues too.
 */

const PI = Math.PI
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const lamp = (S: Solid, o: Grandly): boolean => o.lit && S.c.r() < 0.75

// ---------------------------------------------------------------- beasts

export interface Scales {
  col: string
  belly: string
  fin: string
}
type Bend = [p: P3, r: number]

/** A smooth run through these points. */
function smooth(all: Bend[], each: number): Bend[] {
  const out: Bend[] = []
  for (let i = 0; i < all.length - 1; i++) {
    const g = [all[Math.max(0, i - 1)], all[i], all[i + 1], all[Math.min(all.length - 1, i + 2)]]
    for (let j = 0; j < each; j++) {
      const t = j / each
      const mix4 = (get: (b: Bend) => number): number => {
        const [a, b, c, d] = g.map(get)
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
      }
      out.push([[mix4((b) => b[0][0]), mix4((b) => b[0][1]), mix4((b) => b[0][2])], Math.max(0.03, mix4((b) => b[1]))])
    }
  }
  return [...out, all[all.length - 1]]
}

/** A long scaled body along these bends, with fins on its back; `layer` says where each stretch of it belongs. */
export function serpent(S: Solid, bends: Bend[], o: Scales, layer: (p: P3) => number, each = 7): void {
  const all = smooth(bends, each)
  const runs: { layer: number; at: Bend[] }[] = []
  for (const b of all) {
    const l = layer(b[0])
    const last = runs[runs.length - 1]
    if (last?.layer === l) last.at.push(b)
    else runs.push({ layer: l, at: last ? [last.at[last.at.length - 1], b] : [b] })
  }
  for (const { layer: l, at } of runs) {
    if (at.length < 2) continue
    S.add(at[Math.floor(at.length / 2)][0], () => {
      const k = S.k(at[0][0])
      if (k > 5) for (let i = 1; i < at.length; i += 2) {
        const [[p, r], [q]] = [at[i - 1], at[i]]
        const m: P3 = [(p[0] + q[0]) / 2, p[1] + r * 1.75, (p[2] + q[2]) / 2]
        S.sheetNow([[p[0], p[1] + r * 0.7, p[2]], [q[0], q[1] + r * 0.7, q[2]], m], o.fin, 0.4, { snow: false })
      }
      S.fleshNow([{ balls: at, col: o.col }], 0.7, at[0][0])
      if (k < 6) return
      // Scales across it, and a paler belly below.
      const [scales, under]: string[][] = [[], []]
      const pts = at.map(([p, r]) => ({ s: S.at(p), r: r * S.k(p) }))
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1].s, pts[i].s]
        const l2 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const [dx, dy] = [(b[0] - a[0]) / l2, (b[1] - a[1]) / l2]
        const down = dx >= 0 ? 1 : -1
        const [nx, ny] = [-dy * down, dx * down]
        const R = pts[i].r
        under.push(`${i === 1 ? 'M' : 'L'}${f(b[0] + nx * R * 0.62)},${f(b[1] + ny * R * 0.62)}`)
        scales.push(`M${f(b[0] - nx * R * 0.8)},${f(b[1] - ny * R * 0.8)} Q${f(b[0] + dx * R * 0.7)},${f(b[1] + dy * R * 0.7)} ${f(b[0] + nx * R * 0.4)},${f(b[1] + ny * R * 0.4)}`)
      }
      const z = Math.max(0.5, S.world(at[0][0])[2])
      const R = Math.max(...pts.map((q) => q.r))
      raw(S.c, `<path d="${under.join(' ').replace(/^L/, 'M')}" fill="none" stroke="${tint(S.c, o.belly, z)}" stroke-width="${f(Math.max(0.8, R * 0.42))}" stroke-linecap="round" opacity="0.9"/><path d="${scales.join(' ')}" fill="none" stroke="${tint(S.c, shade(o.col, 0.62), z)}" stroke-width="${f(clamp(R * 0.1, 0.6, 2))}"/>`)
    }, l)
  }
}

/** A dragon's head looking along its own front, s times life size. */
export function dragonHead(S: Solid, at: P3, turn: number, s: number, o: Scales, layer: number): void {
  const was = S.layer
  S.layer = layer
  S.part(at, turn, (q) => {
    const g = (u: number, v: number, w: number): P3 => [u * s, v * s, w * s]
    // Its mane, then horns, head and beard.
    for (const [u, v, w] of [[-0.75, 0.5, 0.75], [0.75, 0.5, 0.75], [-0.85, 0, 0.8], [0.85, 0, 0.8], [-0.5, 0.95, 0.8], [0.5, 0.95, 0.8], [-0.6, -0.5, 0.7], [0.6, -0.5, 0.7], [0, 1.1, 0.9]] as const) q.sheet([g(u * 0.35 - 0.12, v * 0.35, 0.15), g(u * 0.35 + 0.12, v * 0.35 + 0.1, 0.15), g(u * 1.1, v * 1.1, w)], o.fin, 0.5, { snow: false, layer: -1 })
    for (const e of [-1, 1]) {
      q.rod([g(e * 0.22, 0.38, 0.1), g(e * 0.36, 0.8, 0.35), g(e * 0.62, 1.1, 0.5)], '#e6d8b0', 0.11 * s, 0)
      q.rod([g(e * 0.33, 0.72, 0.3), g(e * 0.24, 1.02, 0.42)], '#e6d8b0', 0.08 * s, 0)
    }
    q.layer = 1
    q.flesh([
      { balls: [[g(0, -0.16, -0.1), 0.26 * s], [g(0, -0.34, -0.75), 0.13 * s]], col: o.belly },
      { balls: [[g(0, 0.1, 0.25), 0.42 * s], [g(0, 0.12, -0.15), 0.36 * s], [g(0, 0.06, -0.62), 0.24 * s], [g(0, 0.08, -0.92), 0.2 * s]], col: o.col }
    ], 0.7)
    q.layer = 2
    for (const e of [-1, 1]) {
      q.rod([g(e * 0.16, 0.06, -1.02), g(e * 0.6, 0.12, -1.25), g(e * 1, -0.2, -1.05), g(e * 1.25, 0.05, -0.8)], '#e8c868', 0.05 * s)
      q.mark(g(e * 0.27, 0.32, -0.28), [e * 0.8, 0, -0.6], (k) => {
        k.oval(0, 0, 0.13 * s, 0.12 * s, '#ffd84a', 0.6)
        k.oval(0, 0, 0.05 * s, 0.09 * s, '#241a14', 0.2)
        k.ln([[-0.17 * s, 0.17 * s], [0.17 * s, 0.13 * s]], o.fin, 0.09 * s)
      })
      q.mark(g(e * 0.12, 0.14, -1.1), [e * 0.3, 0, -1], (k) => k.oval(0, 0, 0.05 * s, 0.04 * s, '#241a14', 0.2))
    }
    // Teeth.
    if (q.k([0, 0, 0]) * s > 12) for (const [u, w] of [[-0.14, -0.95], [0.14, -0.95], [-0.2, -0.62], [0.2, -0.62]] as const) q.beam(g(u, -0.1, w), g(u, -0.27, w), 0.06 * s, '#f6f0dc', 0.3)
  })
  S.layer = was
}

/** An elephant looking along its own front, s metres high at the shoulder; carved of `col`, dressed when `cloth` is given. */
export function elephant(S: Solid, s: number, o: { col: string; cloth?: string; gold?: string; layer?: number }): void {
  const g = (u: number, v: number, w: number): P3 => [u * s, v * s, w * s]
  const was = S.layer
  const l = o.layer ?? S.layer
  const front = S.sees([0, 0, -1], g(0, 0.5, -0.7))
  const { col } = o
  const gold = o.gold ?? '#d8a93e'
  const legs = (w: number): void => {
    for (const e of [-1, 1]) {
      S.tube(g(e * 0.2, 0, w), g(e * 0.2, 0.55, w), 0.125 * s, 0.14 * s, shade(col, 0.95), { thin: 0.6 })
      S.mark(g(e * 0.2, 0.03, w - 0.125), [0, 0, -1], (k) => {
        for (const x of [-0.06, 0, 0.06]) k.oval(x * s, 0.02 * s, 0.025 * s, 0.03 * s, shade(col, 1.3), 0.2)
      }, l + 0.2)
    }
  }
  S.layer = l
  legs(0.34)
  legs(-0.3)
  const head = (): void => {
    for (const e of [-1, 1]) {
      const ear = [g(e * 0.17, 0.98, -0.5), g(e * 0.36, 1.06, -0.42), g(e * 0.52, 0.92, -0.36), g(e * 0.5, 0.66, -0.38), g(e * 0.36, 0.5, -0.42), g(e * 0.2, 0.62, -0.5)]
      S.sheet(ear, shade(col, 1.03), 0.7, { snow: false })
      S.line(ear.slice(1, 5).map((p) => add(p, g(e * -0.05, 0, -0.02))), shade(col, 0.76), 0.02 * s, S.layer + 0.05)
    }
    S.layer += 0.1
    S.flesh([
      { balls: [[g(0, 0.86, -0.52), 0.22 * s], [g(0, 0.72, -0.64), 0.17 * s], [g(0, 0.5, -0.74), 0.1 * s], [g(0, 0.28, -0.78), 0.075 * s], [g(0, 0.1, -0.82), 0.06 * s], [g(0, 0.08, -0.94), 0.05 * s]], col }
    ], 0.7)
    S.layer += 0.1
    for (const e of [-1, 1]) {
      S.rod([g(e * 0.13, 0.62, -0.68), g(e * 0.17, 0.46, -0.86), g(e * 0.16, 0.44, -1.04)], '#f4ecd6', 0.055 * s)
      S.mark(g(e * 0.17, 0.86, -0.65), [e * 0.8, 0, -0.6], (k) => k.oval(0, 0, 0.022 * s, 0.026 * s, '#241a14', 0.2))
    }
    S.mark(g(0, 0.74, -0.8), [0, 0, -1], (k) => {
      if (k.k * s > 8) for (const v of [0, -0.12, -0.22, -0.32]) k.ln([[-0.08 * s, v * s], [0.08 * s, v * s]], shade(col, 0.72), 0.014 * s)
    })
    if (o.cloth) S.mark(g(0, 0.94, -0.76), [0, 0, -1], (k) => {
      k.shape([[-0.15 * s, 0.12 * s], [0.15 * s, 0.12 * s], [0.09 * s, -0.08 * s], [0, -0.2 * s], [-0.09 * s, -0.08 * s]], o.cloth!, 0.5)
      k.oval(0, 0.02 * s, 0.045 * s, 0.045 * s, gold, 0.3)
    })
  }
  if (!front) {
    S.layer = l + 0.2
    head()
  }
  S.layer = l + 0.6
  S.flesh([{ balls: [[g(0, 0.72, 0.34), 0.3 * s], [g(0, 0.78, 0), 0.33 * s], [g(0, 0.76, -0.3), 0.27 * s]], col }], 0.8)
  if (o.cloth) {
    S.layer = l + 0.7
    S.add(g(0, 0.8, 0), () => {
      for (const e of [-1, 1]) {
        if (!S.sees([e, 0.2, 0], g(e * 0.33, 0.8, 0))) continue
        const q = S.face(g(e * 0.34, 0.45, 0.02), [0, 0, e], [0, 1, 0], [e, 0, 0])
        q.shape([[-0.25 * s, 0], [0.25 * s, 0], [0.24 * s, 0.6 * s], [-0.24 * s, 0.6 * s]], o.cloth!, 0.6)
        q.rect(-0.25 * s, 0.25 * s, 0, 0.07 * s, gold, 0.4)
        for (const x of [-0.16, 0, 0.16]) q.oval(x * s, 0.3 * s, 0.045 * s, 0.05 * s, gold, 0.3)
      }
      S.sheetNow([g(-0.24, 1.05, -0.22), g(0.24, 1.05, -0.22), g(0.24, 1.05, 0.26), g(-0.24, 1.05, 0.26)], o.cloth!, 0.5, { snow: false })
      if (S.sees([0, 0, -1], g(0, 1, -0.24))) S.sheetNow([g(-0.3, 0.84, -0.25), g(0.3, 0.84, -0.25), g(0.22, 1.07, -0.23), g(-0.22, 1.07, -0.23)], o.cloth!, 0.5, { snow: false })
    })
  }
  if (front) {
    S.layer = l + 0.8
    head()
  } else S.rod([g(0, 0.9, 0.62), g(0.03, 0.6, 0.7), g(0, 0.35, 0.66)], shade(col, 0.9), 0.045 * s, l + 0.8)
  S.layer = was
}

/** The great serpent rearing up with its hood spread: its foot here, `high` metres tall, an odd number of heads. */
export function naga(S: Solid, high: number, heads: number, o: Scales & { gold?: string }, layer = S.layer): void {
  const g = high / 5
  const p = (u: number, v: number, w: number): P3 => [u * g, v * g, w * g]
  const n = (heads - 1) / 2
  const front = S.sees([0, 0, -1], p(0, 3, -0.6))
  const tips = Array.from({ length: heads }, (_, i) => ({ i, a: ((i - n) / Math.max(1, n)) * 1.02 })).sort((a, b) => Math.abs(b.i - n) - Math.abs(a.i - n))
  // Every head has a hood of its own; together they make one great fan, the middle one before the rest.
  const [side, hide] = front ? [o.belly, o.col] : [o.col, o.col]
  for (const [j, { i, a }] of tips.entries()) {
    const w = -0.05 - j * 0.05
    const long = 2.35 - Math.abs(i - n) * 0.13
    const out = (t: number, s: number, ahead = 0): P3 => {
      const [l, h] = [t * long, s * 0.62 * Math.sin(Math.min(1, t * 0.78 + 0.1) * PI) ** 0.8]
      return p(Math.sin(a) * l + Math.cos(a) * h, 2.1 + Math.cos(a) * l - Math.sin(a) * h, w + ahead)
    }
    const at = out(0.97, 0, -0.45)
    S.add(p(0, 3, 0), () => {
      const T = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.88, 1]
      const leaf = (g2: number, a2 = 0): P3[] => [...T.map((t) => out(t * (1 - a2) + a2 * 0.5, -g2)), ...[...T].reverse().map((t) => out(t * (1 - a2) + a2 * 0.5, g2))]
      S.sheetNow(leaf(1), hide, 0.8, { snow: false })
      const k = S.k(at) * g
      if (front) {
        S.sheetNow(leaf(0.66, 0.08), side, 0.3, { snow: false })
        if (k > 6) for (let t = 0.2; t < 0.86; t += 0.11) S.lineNow([out(t, -0.6), out(t - 0.02, 0), out(t, 0.6)], shade(o.belly, 0.74), 0.05 * g)
      } else if (k > 6) for (let t = 0.2; t < 0.86; t += 0.11) S.lineNow([out(t, -0.7), out(t - 0.05, 0), out(t, 0.7)], shade(o.col, 0.74), 0.05 * g)
      const nose = add(at, p(Math.sin(a) * 0.05, -0.12, -0.42))
      S.fleshNow([{ balls: [[out(0.86, 0), 0.24 * g], [at, 0.27 * g], [nose, 0.15 * g]], col: o.col }], 0.7, at)
      for (const e of [-1, 1]) {
        const eye = add(at, p(e * 0.19, 0.1, -0.2))
        if (!S.sees([e * 0.6, 0, -0.8], eye)) continue
        const [x, y] = S.at(eye)
        const r = Math.max(0.6, 0.06 * k)
        raw(S.c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#ffd23a" stroke="#241a14" stroke-width="${f(r * 0.4)}"/>`)
      }
      if (front && k > 8) S.rodNow([add(nose, p(0, -0.04, -0.12)), add(nose, p(0.03, -0.24, -0.34))], '#c8302a', 0.05 * g)
      if (o.gold) S.sheetNow([[-0.2, 0.22], [0.2, 0.22], [0.12, 0.34], [0, 0.62], [-0.12, 0.34]].map(([u, v]) => add(at, p(u, v, 0))), o.gold, 0.4, { snow: false })
    }, layer + 0.3 + j * 0.02)
  }
  // Its body lies in coils under it.
  const coil = Array.from({ length: 26 }, (_, i): Bend => {
    const [a, t] = [i * 0.75 + 1, i / 25]
    const r = 1.25 - t * 0.45
    return [p(Math.cos(a) * r, 0.3 + t * 0.75, Math.sin(a) * r * 0.85), (0.32 - (1 - t) * 0.06) * g]
  })
  serpent(S, coil, { ...o, fin: o.col }, (q) => layer + (S.far(q) < S.far(p(0, 0.5, 0)) ? 0.2 : 0), 2)
  serpent(S, [[p(-0.6, 1, -0.5), 0.32 * g], [p(-0.2, 1.15, -0.75), 0.38 * g], [p(0.05, 1.5, -0.5), 0.42 * g], [p(0, 2.2, -0.05), 0.45 * g], [p(0, 2.7, 0), 0.4 * g]], { ...o, fin: o.col, belly: front ? o.belly : o.col }, () => layer + (front ? 0.25 : 0.6), 4)
}

// ---------------------------------------------------------------- China

const DRAGONS: Scales[] = [{ col: '#3f8f78', belly: '#e2cd8e', fin: '#d8603a' }, { col: '#c04a32', belly: '#ecd08a', fin: '#e0a83a' }, { col: '#3e6fa0', belly: '#dcd6b0', fin: '#e0a83a' }]

/** A dragon winds along the ridge of a temple hall, its head reared over the eaves. */
const dragonTemple: Raise = (S, o) => {
  terrace(S, 6.2, 4.3, 0, 1, '#a9b0a8', { steps: 2.6 })
  railing(S, 6.1, 4.2, 1, '#c8cec4', { gap: 2.8, far: 0.5, near: BEFORE_ROOFS - 100, style: 'stone' })
  const roof = o.roof ?? '#3a5e6c'
  chineseHall(S, 1, { ...o, hu: 5.2, hw: 3.3, y: 1, high: 3.1, roof, ridge: '#c89a3a', crest: 'none', rise: 2.9 })
  const d = o.roof ? DRAGONS[1] : DRAGONS[Math.floor(S.c.r() * DRAGONS.length)]
  // How high the upper roof is, so far from its ridge.
  const top = (w: number): number => 5.75 + 3 * Math.max(0, 1 - Math.abs(w) / 3.4) ** 1.4
  const bends: Bend[] = [[[-5.1, 8.9, 0.2], 0.05], [[-4.7, 8, 0.5], 0.14]]
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    const w = Math.cos(t * PI * 3.5) * 1.7
    bends.push([[-4 + t * 6.6, top(w) + 0.36 + (Math.abs(w) < 0.5 ? 0.22 : 0), w], 0.26 + 0.2 * Math.sin(t * PI * 0.72)])
  }
  bends.push([[3.4, 9.3, -0.5], 0.44], [[3.7, 10.4, -0.9], 0.42], [[3.2, 11.2, -1.5], 0.4], [[2.6, 11.15, -2.3], 0.38])
  const near = (p: P3): boolean => S.sees([0, 0, p[2] < 0 ? -1 : 1], [0, 8, 0])
  serpent(S, bends, d, (p) => (p[1] > 9.4 || near(p) ? 3.8 : 3.4))
  dragonHead(S, [2.4, 11.1, -2.6], 0.35, 1.15, d, 3.9)
  // Clawed feet on the tiles.
  for (const [u, w, e] of [[-1.7, 1.2, 1], [1.5, -1.5, -1], [2.3, -1.6, 1], [-2.6, -1.2, -1]] as const) {
    const y = top(w)
    const at: P3 = [u, y + 0.4, w]
    S.add(at, () => {
      const foot: P3 = [u + e * 0.55, top(w * 1.35) + 0.14, w * 1.35]
      S.fleshNow([{ balls: [[at, 0.2], [[u + e * 0.5, y + 0.55, w * 1.12], 0.15], [foot, 0.12]], col: d.col }], 0.6, at)
      for (const a of [-0.22, 0, 0.22]) S.beamNow(foot, [foot[0] + a, foot[1] - 0.12, foot[2] + Math.sign(w) * 0.26], 0.07, '#f0e6c8', 0.3)
    }, near(at) ? 3.85 : 3.45)
  }
}

/** Six sides hung with lanterns on every floor, and one great lantern for a crown. */
const lanternTower: Raise = (S, o) => {
  const on = o.lit
  const wall = o.wall ?? '#b8442e'
  const roof = o.roof ?? '#3f5f58'
  terrace(S, 3.7, 3.7, 0, 0.7, '#beb6a6', { steps: 1.8 })
  const N = 5
  let [layer, y] = [1, 0.7]
  for (let i = 0; i < N; i++) {
    const [r, r2, high] = [2.45 - i * 0.24, 2.45 - (i + 1) * 0.24, 2.4 - i * 0.12]
    const [y0, top] = [y, y + high * 0.76]
    layer = manyRoofed(S, layer, { n: 6, r, y: top, out: 0.85, rise: high * 0.24, to: i === N - 1 ? 1 : r2, lift: 0.5, col: roof, ridge: '#c89a3a', wood: RED, crest: 'none' }, () => {
      manySided(S, 6, r, y0, top, wall, (k, half, h, side) => {
        k.rect(-half, half, h - 0.3, h - 0.08, JADE[0], 0.4)
        for (const s of [-1, 0, 1]) screen(k, s * half * 0.62 - half * 0.27, s * half * 0.62 + half * 0.27, i || side ? 0.35 : 0.05, h - 0.4, 'ice', '#7a2a22', on, { paper: true, glow: 0.5 })
      })
      // A lantern at each corner and one before each window.
      for (let a = 0; a < 12; a++) {
        const [t, R] = [(a * PI) / 6 - PI / 2, (r + 0.55) / (a % 2 ? 0.92 : 1)]
        const p: P3 = [Math.cos(t) * R, top - 0.02, Math.sin(t) * R]
        S.mark(p, [Math.cos(t), 0, Math.sin(t)], (k) => lampion(k, 0, 0, a % 2 ? 0.3 : 0.22, a % 2 ? '#d83a2a' : '#e8a83a', on, { glow: a % 2 ? 0.7 : 0.4 }), S.layer + 0.6)
      }
    })
    y += high
  }
  S.layer = 0
  // The great lantern on top.
  const y2 = y - 0.35
  S.add([0, y2, 0], () => {
    const col = on ? '#f0803a' : '#c8402c'
    S.turnedNow(0, 0, [[0.7, y2], [0.8, y2 + 0.18]], '#c89a3a', { thin: 0.6 })
    S.turnedNow(0, 0, [[0.6, y2 + 0.18], [1.05, y2 + 0.55], [1.2, y2 + 1.05], [1.05, y2 + 1.55], [0.6, y2 + 1.9]], col, { after: (k) => {
      lines(k, [-0.7, -0.35, 0, 0.35, 0.7].map((x) => [[0.6, 0.18], [1.05, 0.55], [1.2, 1.05], [1.05, 1.55], [0.6, 1.9]].map(([r, v]): Pt => [r * x, y2 + v])), shade(col, 0.7), 0.05)
      if (!on) return
      k.dark(Array.from({ length: 14 }, (_, i): Pt => [Math.cos(i * 0.449) * 0.7, y2 + 1 + Math.sin(i * 0.449) * 0.6]), 0.5, '#ffe49a')
      const [lx, ly] = k.m(0, y2 + 1)
      k.c.lights.push({ x: lx, y: ly, r: 5 * k.k, s: 0.8, color: '#ffa850' })
    } })
    S.turnedNow(0, 0, [[0.75, y2 + 1.88], [0.6, y2 + 2.08], [0.12, y2 + 2.5], [0.03, y2 + 3.1]], '#c89a3a', { thin: 0.6 })
  }, 1080)
  // Strings of small ones down to posts on the ground.
  for (const [u, w] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const [a, b]: [P3, P3] = [[u * 1.5, y - 2.6, w * 1.5], [u * 3.6, 2.4, w * 3.6]]
    const l = S.far(b) < S.far([0, 2, 0]) ? 1085 : 0.2
    S.beam([b[0], 0, b[2]], [b[0], 2.6, b[2]], 0.14, RED, 0.6, l)
    const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * 1.1, a[2] + (b[2] - a[2]) * t]
    S.line(Array.from({ length: 11 }, (_, i) => at(i / 10)), '#4a3226', 0.04, l)
    for (let i = 1; i < 9; i++) S.put(at(i / 9), (k) => lampion(k, 0, 0, 0.17, i % 3 ? '#d83a2a' : '#e8a83a', on, { glow: 0.35 }), l + 0.1)
  }
}

// ---------------------------------------------------------------- Japan

/** Small blue lights that hang in the air. */
function foxfires(S: Solid, at: P3[], layer: number): void {
  const { c } = S
  for (const p of at) S.put(p, (k) => {
    const [x, y] = k.m(0, 0)
    const r = 0.14 * k.k
    if (evening(S)) c.lights.push({ x, y, r: 1.5 * k.k, s: 0.5, color: '#8fd8f0' })
    raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 2.4)}" fill="#8fe0f4" opacity="0.28"/><path d="M${f(x - r)},${f(y)} Q${f(x - r * 0.9)},${f(y - r * 1.5)} ${f(x + r * 0.3)},${f(y - r * 3)} Q${f(x + r * 1.3)},${f(y - r * 1.2)} ${f(x + r)},${f(y)} Q${f(x)},${f(y + r * 1.3)} ${f(x - r)},${f(y)} Z" fill="#6cc8ec"/><circle cx="${f(x)}" cy="${f(y - r * 0.1)}" r="${f(r * 0.55)}" fill="#f2fdff"/>`)
  }, layer)
}
/** A gate of two posts and a curved beam. */
export function toriiPosts(S: Solid, o: { half: number; high: number; col: string; top?: string; layer: number; rope?: boolean }): void {
  const { half, high, col } = o
  const top = o.top ?? '#3a302c'
  const thick = high * 0.075
  for (const s of [-1, 1]) {
    S.tube([s * half, 0, 0], [s * half * 0.93, high * 0.9, 0], thick * 0.62, thick * 0.5, col, { thin: 0.6 })
    S.post(s * half, 0, 0, high * 0.07, thick * 0.85, top, { thin: 0.5 })
  }
  const was = S.layer
  S.layer += 0.1
  S.box(-half * 1.22, half * 1.22, high * 0.72, high * 0.72 + thick * 1.1, -thick * 0.42, thick * 0.42, col, { thin: 0.6 })
  S.layer += 0.1
  S.box(-thick * 0.45, thick * 0.45, high * 0.72 + thick * 1.1, high * 0.89, -thick * 0.4, thick * 0.4, col, { thin: 0.5 })
  const L = half * 1.52
  const bow = (x: number): number => high * 0.05 * x * x
  const xs = [-1, -0.8, -0.5, 0, 0.5, 0.8, 1]
  S.layer += 0.1
  S.add([0, high, 0], () => {
    for (const [v0, v1, d, c2] of [[0.89, 0.95, 0.5, col], [0.95, 1, 0.75, top]] as const) {
      const w = thick * d
      const edge = (v: number, ww: number): P3[] => xs.map((x): P3 => [x * L * (v > 0.96 ? 1.04 : 1), high * v + bow(x), ww])
      if (S.sees([0, -1, 0], [0, high * v0, 0])) S.sheetNow([...edge(v0, -w), ...edge(v0, w).reverse()], shade(c2, 0.7), 0.4, { snow: false })
      else S.sheetNow([...edge(v1, -w), ...edge(v1, w).reverse()], c2, 0.4)
      const near = S.sees([0, 0, -1], [0, high, -w]) ? -w : w
      S.sheetNow([...edge(v0, near), ...edge(v1, near).reverse()], c2, 0.6, { snow: false })
      for (const e of [-1, 1]) if (S.sees([e, 0, 0], [e * L, high, 0])) S.sheetNow([[e * L, high * v0 + bow(1), -w], [e * L, high * v0 + bow(1), w], [e * L * 1.02, high * v1 + bow(1), w], [e * L * 1.02, high * v1 + bow(1), -w]], c2, 0.5, { snow: false })
    }
  })
  if (o.rope) S.mark([0, high * 0.7, -thick], [0, 0, -1], (k) => rope(k, -half * 0.86, half * 0.86, 0, high * 0.035), S.layer + 0.1)
  S.layer = was
}

/** A tree older than the hills, a rope round its trunk, a shrine and its gate among the roots. */
const spiritTree: Raise = (S, o) => {
  const back = 1.6
  S.add([0, 1, back], () => {
    const [x, y, z] = S.world([0, 0, back])
    giantTree(S.c, x, z, { y, high: 14.6, reach: 6.2, trunk: 3.3, leaf: o.roof ?? '#5f8a44', bark: '#6a5240', blossom: o.roof ? undefined : S.c.r() < 0.4 ? '#f3c2d2' : undefined }, (k: Kit) => {
      rope(k, -1.3, 1.3, 3.5, 0.26)
    })
  }, 0)
  S.layer = 1
  S.part([3.3, 0, -0.9], -0.35, (q) => {
    terrace(q, 2.1, 1.9, 0, 0.3, '#9a9488', { steps: 1 })
    shrineHall(q, 1, { ...o, y: 0.3, size: 0.56, roof: undefined })
  })
  S.layer = S.sees([0, 0, -1], [0, 1, -4]) ? 1090 : -1
  S.part([-1, 0, -3.6], 0, (q) => toriiPosts(q, { half: 1.5, high: 3.6, col: '#c8452e', layer: 0, rope: true }))
  const spots: P3[] = [[-2.6, 1.7, -2.6], [2.9, 2.3, -2.2], [-3.6, 3.2, 0.4], [3.8, 1.3, 0.3], [1.9, 4.6, -1.4], [-1.9, 5.2, -1.2], [-4.4, 1.1, -1.4]]
  foxfires(S, spots, 1095)
}

/** A tortoise as big as a hill, a shrine and a pine or two on its mossy shell. */
const turtleShrine: Raise = (S, o) => {
  const [skin, shell] = [o.wall ?? '#7a8a5a', '#6a6044']
  const moss = S.c.snow ? '#eef2f8' : '#6f8c46'
  const near = (p: P3): number => (S.far(p) < S.far([0, 0, 0]) ? 3 : 0)
  const old = S.layer
  // Feet, tail, then the head on its long neck.
  for (const [u, w] of [[-4.2, -2.4], [4.2, -2.4], [-4.1, 2.5], [4.1, 2.5]] as const) {
    S.layer = near([u, 0, w]) / 2
    S.flesh([{ balls: [[[u * 0.8, 1.35, w * 0.8], 0.8], [[u, 0.85, w * 1.05], 0.68], [[u * 1.06, 0.45, w * 1.2], 0.55]], col: skin }])
    for (const a of [-0.45, 0, 0.45]) S.beam([u * 1.06 + a, 0.25, w * 1.2 - 0.45], [u * 1.06 + a * 1.15, 0.08, w * 1.2 - 0.85], 0.26, '#e2d8b8', 0.5, S.layer + 0.1)
  }
  S.layer = near([0, 0, 4.4])
  S.flesh([{ balls: [[[0, 1, 3.6], 0.5], [[0.3, 0.6, 4.6], 0.25], [[0.6, 0.35, 5.2], 0.08]], col: skin }])
  S.layer = near([0, 0, -4.4]) / 2
  S.flesh([{ balls: [[[0, 1.6, -3], 0.85], [[0, 1.95, -4], 0.68], [[0, 2.6, -4.8], 0.64], [[0, 2.85, -5.4], 0.72], [[0, 2.65, -6.05], 0.5]], col: skin }])
  for (const e of [-1, 1]) S.mark([e * 0.56, 3.12, -5.75], [e * 0.85, 0, -0.55], (k) => {
    k.oval(0, 0, 0.17, 0.15, '#e8c84a', 0.6)
    k.oval(0, 0, 0.08, 0.12, '#1e1a14', 0.2)
    k.ln([[-0.26, 0.2], [0, 0.27], [0.26, 0.2]], shade(skin, 0.7), 0.09)
  }, S.layer + 0.1)
  S.mark([0, 2.5, -6.5], [0, 0, -1], (k) => {
    k.ln([[-0.42, 0.02], [-0.2, -0.08], [0.2, -0.08], [0.42, 0.02]], shade(skin, 0.5), 0.05)
    for (const e of [-1, 1]) k.oval(e * 0.13, 0.28, 0.05, 0.05, shade(skin, 0.4), 0.2)
    // A beard of weed.
    for (const x of [-0.3, -0.1, 0.12, 0.3]) k.ln([[x, -0.3], [x * 1.1 + 0.05, -0.85 - Math.abs(x)]], '#c8ccb0', 0.09)
  }, S.layer + 0.1)
  // The shell.
  const Y = 4.05
  S.layer = 2
  S.turned(0, 0, [[4.7, 1.05], [5.2, 1.4], [5.05, 1.85]], shade(shell, 1.3), { flat: 0.86 })
  S.layer = 2.1
  S.turned(0, 0, [[4.95, 1.7], [4.85, 2.3], [4.45, 2.95], [3.7, 3.55], [2.6, Y]], shell, { flat: 0.86, top: moss, after: (k) => {
    const rim = (t: number, x: number): Pt => {
      const [[r0, v0], [r1, v1]] = [[4.9, 1.8], [2.5, 3.95]]
      const r = r0 + (r1 - r0) * t ** 1.5
      return [r * x, v0 + (v1 - v0) * Math.sin((t * PI) / 2)]
    }
    const all: Pt[][] = [Array.from({ length: 13 }, (_, i) => rim(0.45, (i / 6 - 1) * 0.94))]
    for (let i = 0; i < 7; i++) {
      const x = (i / 6 - 0.5) * 1.8
      all.push([rim(0, x), rim(0.25, x * 0.98), rim(0.45, x * 0.93)])
      if (i < 6) all.push([rim(0.45, x + 0.16), rim(0.75, (x + 0.16) * 0.92), rim(1, (x + 0.16) * 0.85)])
    }
    lines(k, all, shade(shell, 0.55), 0.13)
    lines(k, all.map((l) => l.map(([u, v]): Pt => [u + 0.1, v + 0.06])), shade(shell, 1.35), 0.05)
  } })
  // Moss hangs over its edge.
  S.layer = 2.2
  S.add([0, Y, 0], () => {
    const k = S.here([0, Y, 0])
    const d = Array.from({ length: 9 }, (_, i) => {
      const u = -2.3 + i * 0.575
      const [x, y] = k.m(u, -0.25 - Math.cos(u * 0.6) * 0.25 - S.c.r() * 0.3)
      return blob(S.c, x, y, 0.55 * k.k, 0.36 * k.k, 8)
    })
    raw(S.c, `<path d="${d.join(' ')}" fill="${k.t(moss)}" stroke="${inkC(S.c, k.z)}" stroke-width="${f(k.sw(0.5))}"/>`)
  })
  S.layer = 2.4
  S.part([0, Y - 0.12, 0.2], 0, (q) => {
    shrineHall(q, 1, { ...o, wall: undefined, y: 0, size: 0.78 })
  })
  for (const [u, w, h] of [[-2.7, 0.8, 2.3], [2.8, 0.3, 1.8]] as const) S.put([u, Y - 0.75, w], (k) => {
    k.beam([0, 0], [0.12 * Math.sign(u), h * 0.6], 0.16, '#6a4a34', 0.5)
    for (const [i, v] of [0.5, 0.72, 0.94].entries()) {
      const [x, y] = k.m((i - 1) * 0.3 * Math.sign(u), h * v)
      raw(S.c, `<path d="${blob(S.c, x, y, (0.95 - i * 0.2) * k.k, 0.3 * k.k, 9)}" fill="${k.t(S.c.snow ? '#e8eef4' : shade('#4c7040', 0.9 + i * 0.12))}" stroke="${inkC(S.c, k.z)}" stroke-width="${f(k.sw(0.6))}"/>`)
    }
  }, w > 0.5 ? 2.3 : 2.35)
  S.layer = old
}

// ---------------------------------------------------------------- India

/** One petal: its foot at r0, y0 from the middle, its tip out at r1, y1. */
function petal(S: Solid, a: number, o: { r0: number; y0: number; r1: number; y1: number; half: number; col: string; tip: string }): void {
  const [ca, sa] = [Math.sin(a), -Math.cos(a)]
  const at = (t: number, s: number): P3 => {
    // It leaves its foot outward and turns up to its tip.
    const r = o.r0 + (o.r1 - o.r0) * Math.sin(t * PI * 0.62) * 1.04
    const v = o.y0 + (o.y1 - o.y0) * t ** 1.35
    const wide = o.half * Math.sin(Math.min(1, t * 0.8 + 0.2) * PI) ** 0.75 * s
    const cup = Math.abs(s) * 0.25 * o.half * Math.sin(t * PI)
    return [ca * (r - cup) - sa * wide, v + cup * 0.4, sa * (r - cup) + ca * wide]
  }
  const mid = at(0.5, 0)
  S.add(mid, () => {
    const T = Array.from({ length: 11 }, (_, i) => i / 10)
    const edge = [...T.map((t) => at(t, -1)), ...[...T].reverse().map((t) => at(t, 1))]
    const lit = 0.86 + 0.16 * Math.max(0, -S.way([ca, 0, sa])[2])
    S.sheetNow(edge, shade(o.col, lit), 0.8, { lit: 1 / S.lit([0, 1, 0]), snow: false })
    const k = S.face(mid, [1, 0, 0], [0, 1, 0])
    const c = S.c
    const tipped = [...[0.55, 0.7, 0.85, 1].map((t) => at(t, -0.96)), ...[1, 0.85, 0.7, 0.55].map((t) => at(t, 0.96)), at(0.72, 0)]
    raw(c, `<path d="M${tipped.map((p) => S.at(p).map(f).join(',')).join(' L')} Z" fill="${k.t(c.snow ? '#f4f6fb' : o.tip)}" opacity="0.65"/>`)
    if (k.k > 6) raw(c, `<path d="${[-0.6, -0.3, 0, 0.3, 0.6].map((s) => `M${[0.05, 0.35, 0.65, 0.92].map((t) => S.at(at(t, s * (1.1 - t * 0.3))).map(f).join(',')).join(' L')}`).join(' ')}" fill="none" stroke="${k.t(shade(o.col, 0.72))}" stroke-width="${f(Math.max(0.6, 0.05 * k.k))}" opacity="0.7"/>`)
  })
}

/** A domed palace in the heart of an opening lotus. */
const lotusPalace: Raise = (S, o) => {
  const stone = o.wall ?? '#f4ead8'
  const pink = o.roof ?? '#f0a8b8'
  const tip = shade(pink, 0.82)
  const rings: [number, number, number, number, number, number, number][] = [
    // how many, turned by, foot, foot height, tip out, tip height, half width
    [12, 0.26, 4.3, 0.1, 6.4, 1.9, 1.5],
    [12, 0, 3.7, 0.4, 5.3, 3.9, 1.4],
    [10, 0.31, 3, 1, 3.9, 6, 1.25]
  ]
  rings.forEach(([n, off, r0, y0, r1, y1, half], i) => {
    for (let j = 0; j < n; j++) {
      const a = off + (j / n) * 2 * PI
      const p: P3 = [Math.sin(a) * r1, 1, -Math.cos(a) * r1]
      const near = S.far(p) < S.far([0, 1, 0])
      // A way in is left open at the front.
      if (i && near && (Math.abs(a) < 0.24 || Math.abs(a - 2 * PI) < 0.24)) continue
      S.layer = near ? 1050 - i : i * 0.1
      petal(S, a, { r0, y0, r1, y1: !i && (a < 0.3 || a > 5.9) ? 1.1 : near && i ? y1 * 0.62 : y1, half, col: i === 1 ? mix(pink, '#ffffff', 0.18) : pink, tip })
    }
  })
  S.layer = 0
  const next = manyRoofed(S, 2, { n: 8, r: 3.1, y: 5.6, out: 0.55, rise: 0.2, to: 3.1, lift: 0, col: '#ecdcc0', wood: shade(stone, 0.75), crest: 'none' }, () =>
    manySided(S, 8, 3.1, 0.3, 5.6, stone, (k, half, h, side) => {
      for (const v of [2.5, h - 0.35]) k.rect(-half, half, v, v + 0.2, '#d8a93e', 0.3)
      arched(k, -0.72, 0.72, 0.1, 2.35, { frame: shade(stone, 1.05), on: lamp(S, o), scallops: 7, door: side ? undefined : '#7a4a3a' })
      arched(k, -0.62, 0.62, 3, h - 0.55, { frame: shade(stone, 1.05), on: lamp(S, o), scallops: 5, net: '#f8f0e2' })
      faceOf(k, half, h, stone)
    })
  )
  S.layer = 0
  const bud = o.roof ? shade(o.roof, 1.1) : '#f6d5d6'
  S.add([0, 5.8, 0], () => {
    S.turnedNow(0, 0, [[2.1, 5.7], [2.1, 6.9]], stone, { lines: [[6.7, '#d8a93e', 0.12]] })
    // The dome is a bud: its petals stand round it.
    domed(S, 0, 0, 2.2, 6.9, bud, { onion: true, ribs: 7 })
    const k = S.here([0, 6.9, 0])
    for (const x of [-1.5, -0.5, 0.5, 1.5, -1, 0, 1]) k.shape([[x - 0.5, 0], [x - 0.56, 0.5], [x, 1.25], [x + 0.56, 0.5], [x + 0.5, 0]], shade(pink, 1.02 - Math.abs(x) * 0.06), 0.5)
  }, next - 2 + 0.5)
  for (let i = 0; i < 8; i += 1) {
    const a = ((i + 0.5) / 8) * 2 * PI
    const p: P3 = [Math.sin(a) * 2.9, 5.8, -Math.cos(a) * 2.9]
    S.turned(p[0], p[2], [[0.3, 5.8], [0.3, 6.3], [0.44, 6.6], [0.4, 6.9], [0.15, 7.2], [0.03, 7.6]], '#e8b94a', { thin: 0.6 })
  }
}

/** Great stone elephants carry the front of a carved temple. */
const elephantTemple: Raise = (S, o) => {
  const col = o.wall ?? '#c89a72'
  const on = (): boolean => lamp(S, o)
  terrace(S, 6, 4.4, 0, 0.8, shade(col, 0.88), { steps: 2.2 })
  const sees = S.sees([0, 0, -1], [0, 2, -4])
  S.layer = 1
  S.add([0, 6, 1.6], () => {
    shikhara(S, 0, 1.6, 2.1, 4.6, 7.4, o.roof ?? shade(col, 1.08))
    pennant(S, 0, 1.6, 13, '#c8382c')
  })
  for (const s of [-1, 1]) S.add([s * 3.9, 5, 1.2], () => shikhara(S, s * 3.9, 1.2, 1, 4.3, 3.2, o.roof ?? shade(col, 1.04)), 1)
  mandapa(S, 3, { w: 1, hu: 5.1, hw: 2.7, y: 0.8, high: 3.5, col, on, steps: 1 })
  const herd = sees ? BEFORE_ROOFS : 0.5
  const beasts = [-1, 1].sort((a, b) => S.far([b * 3.3, 2, -2.7]) - S.far([a * 3.3, 2, -2.7]))
  for (const [i, s] of beasts.entries()) {
    S.layer = herd + i
    S.part([s * 3.3, 0.8, -2.2], 0, (q) => elephant(q, 2.75, { col: mix(col, '#8f8a88', 0.5), cloth: '#b0342c' }))
  }
  // More of them along its foot.
  S.layer = 1
  for (const [nu, nw] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) S.mark([nu * 6.02, 0.06, nw * 4.42], [nu, 0, nw], (k) => {
    if (k.k < 9) return
    const half = nu ? 4.2 : 5.8
    for (let x = -half; x <= half; x += 0.95) {
      if (nw === -1 && Math.abs(x) < 1.3) continue
      const g = shade(col, 0.74)
      k.oval(x, 0.36, 0.3, 0.2, g, 0.2)
      k.oval(x + 0.3, 0.44, 0.14, 0.15, g, 0.2)
      k.ln([[x + 0.4, 0.4], [x + 0.46, 0.18]], g, 0.08)
      for (const u of [-0.2, 0.16]) k.ln([[x + u, 0.24], [x + u, 0.05]], g, 0.1)
    }
  }, 1.5)
}

/** The many-headed serpent spreads its hood over a temple. */
const serpentTemple: Raise = (S, o) => {
  const col = o.wall ?? '#8f9a86'
  const on = (): boolean => lamp(S, o)
  const snake: Scales & { gold: string } = { col: o.roof ?? '#3f7a62', belly: '#d8cc96', fin: '#c85a34', gold: '#d8a93e' }
  terrace(S, 5.6, 4.4, 0, 0.8, shade(col, 0.88), { steps: 2.2 })
  S.layer = S.sees([0, 0, 1], [0, 2, 1.4]) ? 1080 : 0.5
  S.part([0, 0.8, 1.9], 0, (q) => naga(q, 13.2, 7, snake))
  mandapa(S, 5, { w: -0.7, hu: 3.3, hw: 2.1, y: 0.8, high: 3.3, col, on, steps: 4 })
  // A tail winds round the platform, and a small one rears on each side of the steps.
  const ring = Array.from({ length: 15 }, (_, i): Bend => {
    const a = -0.5 + (i / 14) * 5.2
    return [[Math.sin(a + 0.5) * 5, 1.12 + Math.sin(i * 1.3) * 0.12, -Math.cos(a + 0.5) * 3.7], 0.42 - 0.34 * (i / 14) ** 2]
  }).filter(([p]) => p[2] > -3.4)
  serpent(S, ring, snake, (p) => (S.far(p) < S.far([0, 1, 0]) ? BEFORE_ROOFS : 0.6), 4)
  S.layer = S.sees([0, 0, -1], [0, 1, -4.6]) ? BEFORE_ROOFS + 5 : -1
  for (const s of [-1, 1]) S.part([s * 2, 0, -5], 0, (q) => naga(q, 2.5, 3, { ...snake, col: shade(col, 1.05), belly: shade(col, 1.2), fin: shade(col, 0.8), gold: undefined }))
}

export const FABLES: Record<string, Raise> = {
  'chinese dragon temple': dragonTemple,
  'chinese lantern tower': lanternTower,
  'japanese spirit tree': spiritTree,
  'japanese turtle shrine': turtleShrine,
  'indian lotus palace': lotusPalace,
  'indian elephant temple': elephantTemple,
  'indian serpent temple': serpentTemple
}

// ---------------------------------------------------------------- what floats

/** The rock that carries a building through the air, and the shade it throws on the ground. */
function rock(S: Solid, g: Great): void {
  const { c } = S
  const [X, , z] = S.world([0, 0, 0])
  groundShadow(c, X, z, g.half * 1.7, 0.3)
  const [hu, hw] = [g.half + 0.5, g.deep / 2 + 0.5]
  const stone = '#8d8478'
  const deep = g.floats - 1.3
  S.add([0, -1, 0], () => {
    const N = 22
    const rim = (t: number, i: number): P3 => {
      const a = (i / N) * 2 * PI
      // A squared round at the top, a jagged point below.
      const sq = 1 / Math.max(Math.abs(Math.cos(a)) ** 0.75, Math.abs(Math.sin(a)) ** 0.75)
      const r = Math.min(1.32, sq) * (1 - t) ** 0.8 * (0.94 + 0.1 * Math.sin(i * 2.3 + t * 7))
      return [Math.cos(a) * hu * r, -deep * (t + (t > 0 && t < 1 ? 0.07 * Math.sin(i * 1.7) : 0)), Math.sin(a) * hw * r]
    }
    const T = [0, 0.16, 0.42, 0.72, 1]
    const facing = (i: number, t: number): boolean => {
      const a = ((i + 0.5) / N) * 2 * PI
      return S.sees([Math.cos(a) * 0.7, -0.55, Math.sin(a) * 0.7], rim(t, i))
    }
    for (let j = T.length - 2; j >= 0; j--) for (let i = 0; i < N; i++) {
      if (!facing(i, T[j])) continue
      const a = ((i + 0.5) / N) * 2 * PI
      const lit = S.lit([Math.cos(a) * 0.8, -0.4, Math.sin(a) * 0.8]) * (0.92 + 0.16 * Math.abs(Math.sin(i * 3.1 + j * 2)))
      const q = [rim(T[j], i), rim(T[j], i + 1), rim(T[j + 1], i + 1), rim(T[j + 1], i)]
      const col = tint(c, shade(j ? stone : '#7a6448', lit), z)
      raw(c, `<path d="M${q.map((p) => S.at(p).map(f).join(',')).join(' L')} Z" fill="${col}" stroke="${shade(col, 0.72)}" stroke-width="0.8" stroke-linejoin="round"/>`)
    }
    // Grass and roots along its edge.
    const k = K(c, z)
    const edge = Array.from({ length: N }, (_, i) => i).filter((i) => facing(i, 0))
    const green = tint(c, c.snow ? '#eef2f8' : '#7a9448', z)
    raw(c, `<path d="${edge.map((i) => {
      const [x, y] = S.at(rim(0.02, i + 0.5))
      return blob(c, x, y, 0.75 * k, 0.24 * k, 8)
    }).join(' ')}" fill="${green}" stroke="${inkC(c, z)}" stroke-width="0.7"/><path d="${edge.map((i) => {
      const [x, y] = S.at(rim(0.05, i + 0.3))
      const l = (0.5 + c.r() * 1.1) * k
      return `M${f(x)},${f(y)} q${f((c.r() - 0.5) * 0.5 * k)},${f(l * 0.5)} ${f((c.r() - 0.5) * 0.4 * k)},${f(l)}`
    }).join(' ')}" fill="none" stroke="${tint(c, '#5f7a3c', z)}" stroke-width="${f(Math.max(0.7, 0.05 * k))}" stroke-linecap="round"/>`)
  }, 2000)
  // Small rocks that drift along with it.
  for (const [u, v, r] of [[-hu * 0.75, -2.6, 0.5], [hu * 0.7, -2.2, 0.62], [hu * 0.42, -3.3, 0.3], [-hu * 1.05, -0.9, 0.34]] as const) S.put([u, v, -hw * 0.4], (k) => {
    k.shape([[-r, 0.1], [-r * 0.6, r * 0.45], [r * 0.4, r * 0.5], [r, r * 0.1], [r * 0.4, -r * 0.8], [-r * 0.3, -r * 1.1]], stone, 0.7)
    k.shape([[-r, 0.1], [-r * 0.6, r * 0.45], [r * 0.4, r * 0.5], [r, r * 0.1], [0, r * 0.12]], c.snow ? '#eef2f8' : '#7a9448', 0.5)
  }, 2002)
  // Water falls from its side.
  S.put([-hu * 0.62, -0.05, -hw * 0.86], (k) => {
    const [x, y] = k.m(0, 0)
    const [w, h] = [0.5 * k.k, (g.floats - 0.1) * k.k]
    raw(c, `<path d="M${f(x - w * 0.5)},${f(y)} C${f(x - w * 0.6)},${f(y + h * 0.4)} ${f(x - w)},${f(y + h * 0.8)} ${f(x - w * 1.3)},${f(y + h)} L${f(x + w * 1.3)},${f(y + h)} C${f(x + w)},${f(y + h * 0.8)} ${f(x + w * 0.6)},${f(y + h * 0.4)} ${f(x + w * 0.5)},${f(y)} Z" fill="${k.t('#cfe4ee')}" opacity="0.62"/><path d="${[-0.3, -0.05, 0.25].map((u) => `M${f(x + u * w)},${f(y + 2)} C${f(x + u * w)},${f(y + h * 0.4)} ${f(x + u * w * 2)},${f(y + h * 0.7)} ${f(x + u * w * 2.6)},${f(y + h * 0.92)}`).join(' ')}" fill="none" stroke="#fff" stroke-width="${f(Math.max(0.7, 0.05 * k.k))}" opacity="0.7"/>`)
  }, 2001)
}
/** Clouds that gather round its foot. */
function mist(S: Solid, g: Great): void {
  const { c } = S
  const z = Math.max(1, S.world([0, 0, 0])[2] - g.deep * 0.3)
  const [X] = S.world([0, 0, 0])
  const k = K(c, z)
  const night = evening(S)
  const col = tint(c, night ? '#8f9ab8' : '#fbf8f2', z)
  const all: string[] = []
  for (const [u, v, w] of [[-1.12, -0.4, 2.6], [-0.72, -1, 2], [0.95, -0.7, 2.7], [1.3, 0.3, 1.7], [0.45, -1.7, 1.9]] as const) {
    const [x, y] = P(c, X + u * g.half, g.floats + v, z)
    for (let i = 0; i < 4; i++) all.push(blob(c, x + (i - 1.5) * w * 0.5 * k, y - (i % 2) * 0.25 * k, w * 0.42 * k, (0.34 + (i % 3) * 0.1) * k, 9))
  }
  raw(c, `<g filter="url(#soft${c.id})"><path d="${all.join(' ')}" fill="${shade(col, 0.88)}" opacity="0.6" transform="translate(0 ${f(0.16 * k)})"/><path d="${all.join(' ')}" fill="${col}" opacity="0.88"/></g>`)
}
export const FLOAT = { rock, mist }
