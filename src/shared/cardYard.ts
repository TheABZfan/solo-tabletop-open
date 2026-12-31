import { CLOTHS, light, mix, moves, shade, type Pt } from './cardDraw'
import { arc, bird, courses, planks } from './cardCityDraw'
import { FLAMES, coals, flame, type Kit } from './cardKit'
import { IRON, WOOD, board, caskAt, slab, slats, type Build } from './cardFurniture'
import { landOf } from './cardEast'
import { eastLamp, eastWell } from './cardEastYard'
import type { P3, Solid } from './cardSolid'
import type { Item } from './cardTypes'
import { anchor, mug, ware, wareOf } from './cardWares'

/** Things of the yard, the street and the workshop floor, at any angle (2026-12-24): casks, wells, fires, tubs and the rest. */

const STONE = '#a59e90'
const ROPE = '#c4a469'
const PI = Math.PI
/** The colour of a magic fire, or nothing for an ordinary one. */
export const fireOf = (style = '', color2?: string): string | undefined => color2 ?? Object.entries(FLAMES).find(([n]) => style.toLowerCase().includes(n))?.[1]
export const stones = (col: string, high = 0.28) => (k: Kit, half: number, h: number): void => courses(k, -half, half, 0, h, col, high)
const round = (n: number, r: number, at: (i: number, u: number, w: number, a: number) => void, from = 0.4): void => {
  for (let i = 0; i < n; i++) at(i, Math.cos(from + (i * 2 * PI) / n) * r, Math.sin(from + (i * 2 * PI) / n) * r, from + (i * 2 * PI) / n)
}

/** Fire and coals on top of a basket or a bowl. */
function burning(S: Solid, v: number, w: number, h: number, lit: boolean, col?: string, glow = 1.2): void {
  S.put([0, v, 0], (q) => {
    // On its side it has spilled what it held.
    if (S.axes[1][1] > 0.5) coals(q, 0, 0, w, lit ? col : '#4a4442')
    if (lit) flame(q, 0, 0.02, w * 0.82, h, col, glow)
  })
}
/** A round basket of iron bars; those behind the fire first, then the fire, then those before it. */
function basket(S: Solid, v: number, r0: number, r1: number, h: number, metal: string, fire: () => void): void {
  S.layer = 1
  S.turned(0, 0, [[r0, v], [r1, v + h]], '#7a3018', { thin: 0.6, top: '#5a2a18', plain: true })
  S.layer = 2
  fire()
  S.layer = 3
  round(10, 1, (_i, u, w) => {
    if (S.sees([u, 0, w], [u * r1, v, w * r1])) S.rod([[u * r0, v, w * r0], [u * r1, v + h, w * r1], [u * r1 * 1.1, v + h + 0.08, w * r1 * 1.1]], metal, 0.03)
  }, 0.1)
  // Hoops round the near side.
  for (const [t, wide] of [[0.06, 0.045], [0.5, 0.035], [0.98, 0.045]]) {
    const q = r0 + (r1 - r0) * t
    const pts = Array.from({ length: 25 }, (_, i): P3 => [Math.cos((i * PI) / 12) * q, v + h * t, Math.sin((i * PI) / 12) * q])
    for (let i = 0; i < 24; i++) if (S.sees([pts[i][0], 0, pts[i][2]], pts[i])) S.line([pts[i], pts[i + 1]], metal, wide)
  }
}
/** Flowers and leaves in a heap over a tub `hu` by `hw` metres to each side. */
function bush(S: Solid, hu: number, hw: number, v: number, h: number, leaf: string, petals: string[], blooms: number): void {
  const { r } = S.c
  const n = Math.max(6, Math.round((hu * hw * 4) / 0.045) + 4)
  for (let i = 0; i < n; i++) {
    const [u, w] = [(r() * 2 - 1) * hu, (r() * 2 - 1) * hw]
    const [size, tone, up] = [0.13 + r() * 0.05, 0.86 + r() * 0.28, h * (0.2 + r() * 0.25)]
    S.put([u, v + up, w], (k) => k.oval(0, 0, size, size * 0.9, shade(leaf, tone), 0.5))
  }
  for (let i = 0; i < blooms; i++) {
    const [u, w, up, col] = [(r() * 2 - 1) * hu, (r() * 2 - 1) * hw, h * (0.4 + r() * 0.38), petals[Math.floor(r() * petals.length)]]
    S.put([u, v + up, w], (k) => k.oval(0, 0, 0.045, 0.043, col, 0.4), S.layer + 0.1)
  }
}

export const YARD_BUILDS: Partial<Record<Item['p']['part'], Build>> = {
  barrel(S, { p }) {
    caskAt(S, [0, 0, 0], [0, 1, 0], 0.38, p.color ?? '#8a5a30')
  },

  crate(S, { p }) {
    const wood = p.color ?? '#9a7040'
    const edge = shade(wood, 1.12)
    S.box(-0.42, 0.42, 0, 0.8, -0.42, 0.42, wood, {
      on: (k, half, high, side) => {
        for (const v of [0.2, 0.4, 0.6]) k.ln([[-half, v], [half, v]], shade(wood, 0.7), 0.014)
        k.beam(side === 'left' || side === 'back' ? [0.36, 0.08] : [-0.36, 0.08], side === 'left' || side === 'back' ? [-0.36, 0.72] : [0.36, 0.72], 0.1, shade(wood, 1.06), 0.6)
        for (const u of [-half, half - 0.1]) k.rect(u, u + 0.1, 0, high, edge, 0.6)
        for (const v of [0, high - 0.1]) k.rect(-half, half, v, v + 0.1, edge, 0.6)
        for (const u of [-0.37, 0.37]) for (const v of [0.05, 0.75]) k.oval(u, v, 0.014, 0.014, '#3a2a1c', 0.1)
      },
      onTop: (k) => {
        for (const w of [-0.21, 0, 0.21]) k.ln([[-0.42, w], [0.42, w]], shade(wood, 0.72), 0.014)
        for (const u of [-0.34, 0.24]) k.rect(u, u + 0.1, -0.42, 0.42, edge, 0.5)
      }
    })
  },

  sacks(S, { p, pile }) {
    const { r } = S.c
    const places: Record<number, P3[]> = { 1: [[0, 0, 0]], 2: [[-0.29, 0, 0.03], [0.29, 0, -0.03]], 3: [[-0.28, 0, 0.12], [0.28, 0, 0.06], [0, 0, -0.26]] }
    // Full sacks, slumped, tied at the neck; the third leans on the other two, or lies across them.
    const across = (pile ?? 3) === 3 && r() < 0.5
    for (const [i, [u, , w]] of places[pile ?? 3].entries()) {
      const cloth = shade(p.color ?? '#b89c6c', 0.9 + r() * 0.18)
      const [lean, turn] = [(r() - 0.5) * 0.12, r() * 6]
      if (i === 2 && across) {
        S.layer = 1
        S.flesh([{ balls: [[[-0.2, 0.57, 0.08], 0.18], [[0.14, 0.57, 0.08], 0.19], [[0.27, 0.55, 0.08], 0.12], [[0.36, 0.55, 0.08], 0.05], [[0.44, 0.55, 0.08], 0.07]], col: cloth }])
        S.line([[0.36, 0.5, 0.02], [0.36, 0.6, 0.02]], '#6a5028', 0.03, 2)
        S.layer = 0
        continue
      }
      S.part([u, 0, w], turn, (K) => {
        K.turned(0, 0, [[0.23, 0], [0.29, 0.18], [0.22, 0.4], [0.07, 0.5]], cloth, { flat: 0.82, top: cloth, plain: false })
        K.put([lean, 0.48, 0], (k) => {
          k.shape([[-0.05, 0], [0.05, 0], [0.11, 0.13], [0.03, 0.1], [-0.03, 0.14], [-0.1, 0.11]], cloth, 0.7)
          k.ln([[-0.05, 0.01], [0.05, 0.01]], '#6a5028', 0.03)
          k.ln([[-0.02, -0.05], [-0.09, -0.24]], shade(cloth, 0.68), 0.016)
          k.ln([[0.03, -0.05], [0.11, -0.2]], shade(cloth, 0.68), 0.016)
          k.snow(-0.17, 0.17, -0.06, 0.08)
        }, 1)
      })
    }
  },

  rocks(S, { p }) {
    const { r } = S.c
    for (const [u, w, size, h] of [[-0.5, 0.1, 0.4, 0.55], [0.35, 0.08, 0.46, 0.75], [0.02, -0.28, 0.28, 0.35]] as const) {
      const col = shade(p.color ?? '#8a8478', 0.92 + r() * 0.18)
      // A lump with flat faces: a wide foot, a waist and a small top, none of them regular.
      const n = 6
      const ring = (k: number, v: number): P3[] => Array.from({ length: n }, (_, i): P3 => [u + Math.cos((i / n) * 2 * PI + size * 9) * size * k * (0.82 + r() * 0.3), v * (0.9 + r() * 0.2), w + Math.sin((i / n) * 2 * PI + size * 9) * size * 0.8 * k * (0.82 + r() * 0.3)])
      const [a, b, t] = [ring(1, 0), ring(0.92, h * 0.55), ring(0.45, h)]
      S.add([u, h / 2, w], () => {
        const face = (pts: P3[]): void => {
          const m = pts.reduce((s, q): P3 => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0] as P3)
          if (S.sees([m[0] - u, (m[1] - h * 0.42) * 0.7, m[2] - w], m)) S.sheetNow(pts, col, 0.5)
        }
        for (let i = 0; i < n; i++) face([a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]].map((q, j): P3 => (j < 2 ? [q[0], 0, q[2]] : q)))
        for (let i = 0; i < n; i++) face([b[i], b[(i + 1) % n], t[(i + 1) % n], t[i]])
        face(t)
      })
    }
  },

  campfire(S, { p }) {
    const lit = p.lit !== false
    round(9, 0.6, (i, u, w) => S.put([u, 0, w], (k) => k.oval(0, 0.06, 0.13 + (i % 3) * 0.02, 0.09, shade('#7a7068', 0.9 + (i % 4) * 0.08), 0.6)), 0.2)
    // Logs leaning together over the flames, their burnt ends in the middle.
    S.put([0, 0.03, 0], (k) => k.oval(0, 0, 0.42, 0.1, lit ? '#8a3a18' : '#3a322c', 0.3), -1)
    round(5, 0.42, (i, u, w) => S.tube([u, 0.05, w], [-u * 0.18, 0.3 + (i % 2) * 0.08, -w * 0.18], 0.065, 0.045, i % 2 ? '#5a3820' : '#4a2e1a', { end: '#c89c60', plain: true }), 0.9)
    if (!lit) return
    S.put([0, 0.05, 0.02], (q) => {
      const [x, y] = q.m(0, 0)
      const k = q.k
      flame(q, 0, 0, 0.7, 0.98, fireOf(p.style, p.color2), 0)
      light(q.c, x, y - 0.4 * k, 5 * k, 1, fireOf(p.style, p.color2) ?? '#ffd27a')
      moves(
        q.c,
        { kind: 'smoke', puffs: Array.from({ length: 8 }, (_, i): [number, number, number] => [x + (i * i * 0.022 + Math.sin(i * 1.3) * 0.06) * k, y - (1.1 + i * 0.5) * k, (0.1 + i * 0.075) * k]), col: '#d8d0c8' },
        `<path d="M${x.toFixed(1)},${(y - 1.1 * k).toFixed(1)} q${(0.4 * k).toFixed(1)},${(-0.8 * k).toFixed(1)} 0,${(-1.6 * k).toFixed(1)} q${(-0.4 * k).toFixed(1)},${(-0.8 * k).toFixed(1)} ${(0.2 * k).toFixed(1)},${(-1.8 * k).toFixed(1)}" fill="none" stroke="#d8d0c8" stroke-width="${Math.max(2, 0.18 * k).toFixed(1)}" opacity="0.3" stroke-linecap="round"/>`
      )
    })
  },

  well(S, it, s, style) {
    const { p } = it
    if (landOf(p.style)) return eastWell(S, it, s, style)
    const stone = p.color ?? '#989082'
    const wood = '#6a4628'
    // The far side of the ring, its dark water, then the near side; the posts stand in the wall.
    S.turned(0, 0, [[0.97, 0], [0.95, 0.85]], stone, {
      top: shade(stone, 1.14),
      lines: [[0.28, shade(stone, 0.68), 0.018], [0.56, shade(stone, 0.68), 0.018]],
      after: (k) => {
        const flat = Math.max(0.05, (S.c.cam.CH - S.foot[1] - 0.85) / S.foot[2])
        k.oval(0, 0.85, 0.68, 0.68 * flat, '#1c2630', 0.7)
      }
    })
    S.add([0, 0.4, 0], () => {
      for (let row = 0; row < 3; row++)
        round(14, 0.965, (_i, u, w) => {
          if (S.sees([u, 0, w], [u, 0.4, w])) S.lineNow([[u, row * 0.28 + 0.02, w], [u, row * 0.28 + 0.27, w]], shade(stone, 0.72), 0.016)
        }, row % 2 ? 0.22 : 0)
    }, 0.5)
    S.layer = 1
    for (const u of [-0.8, 0.8]) S.beam([u, 0.5, 0], [u, 2.15, 0], 0.13, wood)
    S.tube([-0.86, 1.72, 0], [0.86, 1.72, 0], 0.06, 0.06, '#7e5634')
    S.tube([-0.16, 1.72, 0], [0.16, 1.72, 0], 0.1, 0.1, ROPE, { staves: 0, plain: true })
    S.rod([[0.86, 1.72, 0], [1.04, 1.72, 0], [1.04, 1.5, 0], [1.14, 1.5, 0]], IRON, 0.045)
    S.line([[0, 1.66, -0.1], [0, 1.24, -0.1]], ROPE, 0.03)
    S.turned(0, -0.1, [[0.1, 0.94], [0.13, 1.2]], '#85592f', { top: '#3a2a1c', lines: [[1.0, IRON, 0.02], [1.14, IRON, 0.02]] })
    S.layer = 2
    S.gable(-1.15, 1.15, -0.75, 0.75, 2.08, 0.62, p.color2 ?? '#8a4a2a', { end: shade(wood, 1.05), onEnd: (k) => planks(k, -0.6, 0.6, 0, 0.1, wood, 0.2) })
  },

  fountain(S, { p }) {
    const stone = p.color ?? '#a9a294'
    const { c } = S
    // A broken one is dry, but for what the rain left in it.
    const dry = !!S.harm?.empty
    const water = dry ? '#6e6a50' : c.snow ? '#a8c4d4' : '#5f8ea8'
    // An eight-sided basin: its far walls from inside, the water, then the near walls.
    const ring = (r: number, v: number): P3[] => Array.from({ length: 8 }, (_, i): P3 => [Math.cos((i + 0.5) * (PI / 4)) * r, v, Math.sin((i + 0.5) * (PI / 4)) * r])
    const [out0, out1, in1, in0] = [ring(1.72, 0), ring(1.72, 0.6), ring(1.5, 0.6), ring(1.5, 0.45)]
    const wall = (i: number, a: P3[], b: P3[]): P3[] => [a[i], a[(i + 1) % 8], b[(i + 1) % 8], b[i]]
    const way = (i: number): P3 => [Math.cos((i + 1) * (PI / 4)), 0, Math.sin((i + 1) * (PI / 4))]
    S.add([0, 0, 0], () => {
      S.sheetNow(in0, water, 0.5, { snow: false })
      for (let i = 0; i < 8; i++) if (!S.sees(way(i), out1[i])) S.sheetNow(wall(i, in0, in1), stone, 0.6)
      for (let i = 0; i < 8; i++) if (!S.sees(way(i), out1[i])) S.sheetNow(wall(i, in1, out1), shade(stone, 1.06), 0.7)
      if (!dry) for (const [u, w] of [[-0.9, -0.5], [0.7, -0.8], [-0.2, -1.1], [1.1, 0.2]]) S.lineNow([[u - 0.16, 0.455, w], [u + 0.16, 0.455, w + 0.05]], '#cfe6f2', 0.02)
    })
    S.layer = 1
    // Its bowls may have come down into the basin.
    const stump = dry && !S.harm?.work && c.r() < 0.75
    const low = stump && c.r() < 0.6
    if (low) {
      S.turned(0, 0, [[0.24, 0.45], [0.12, 0.7], [0.11, 0.95]], stone, { top: shade(stone, 1.12) })
      S.tube([0.75, 0.62, -0.55], [0.95, 0.98, -0.75], 0.2, 0.72, stone, { end: shade(stone, 0.8) })
    } else S.turned(0, 0, [[0.24, 0.45], [0.12, 0.7], [0.1, 1.2], [0.18, 1.3], [0.5, 1.36], [0.8, 1.52]], stone, { top: shade(stone, 1.12) })
    S.layer = 2
    if (!low) S.put([0, 1.52, 0], (k) => k.oval(0, 0, 0.7, 0.7 * Math.max(0.03, Math.abs(c.cam.CH - S.foot[1] - 1.52) / S.foot[2]), water, 0.4))
    S.layer = 3
    if (!stump) S.turned(0, 0, [[0.1, 1.5], [0.06, 1.98], [0.2, 2.02], [0.38, 2.12]], stone, { top: shade(stone, 1.12) })
    const jet = '#e4f2fa'
    if (dry) {
      // No water.
    } else if (!c.snow) {
      S.line([[0, 2.1, 0], [0, 2.5, 0]], jet, 0.045, 4)
      round(6, 1, (_i, u, w) => {
        const near = S.sees([u, 0, w], [0, 1, 0])
        S.line([[0, 2.52, 0], [u * 0.16, 2.5, w * 0.16], [u * 0.26, 2.14, w * 0.26]], jet, 0.028, 4)
        S.line([[u * 0.36, 2.1, w * 0.36], [u * 0.5, 1.98, w * 0.5], [u * 0.58, 1.55, w * 0.58]], jet, 0.032, near ? 4 : 2)
        S.line([[u * 0.78, 1.5, w * 0.78], [u * 0.98, 1.3, w * 0.98], [u * 1.1, 0.48, w * 1.1]], jet, 0.042, near ? 4 : 0.5)
        S.put([u * 1.1, 0.47, w * 1.1], (k) => k.oval(0, 0, 0.14, 0.03, '#f2fafe', 0), near ? 4 : 0.5)
      }, 0.3)
    } else round(7, 0.76, (_i, u, w) => S.put([u, 1.05, w], (k) => k.shape([[-0.035, 0.38], [0.035, 0.38], [0, 0]], '#dcecf6', 0.4), S.sees([u, 0, w], [u, 1, w]) ? 4 : 0.5))
    const gaps = Array.from({ length: 8 }, (_, i) => i).filter((i) => S.sees(way(i), out1[i]))
    const gap = dry && !S.harm?.work ? gaps[Math.floor(c.r() * gaps.length)] : -1
    S.add([0, 0, -0.1], () => {
      for (const near of [false, true])
        for (let i = 0; i < 8; i++) {
          if (!S.sees(way(i), out1[i])) continue
          if (!near) i !== gap && S.sheetNow(wall(i, in1, out1), shade(stone, 1.06), 0.7)
          else {
            const side = wall(i, out0, out1)
            if (dry && i === gap) {
              // One side has given way.
              const [a, b] = side
              const at = (t: number, v: number): P3 => [a[0] + (b[0] - a[0]) * t, v, a[2] + (b[2] - a[2]) * t]
              S.sheetNow([at(0.1, 0), at(0.9, 0), at(0.9, 0.42), at(0.1, 0.42)], shade(stone, 0.5), 0.3)
              S.sheetNow([at(0, 0), at(1, 0), at(1, 0.6), at(0.86, 0.58), at(0.74, 0.36), at(0.62, 0.3), at(0.5, 0.12), at(0.33, 0.2), at(0.24, 0.44), at(0.1, 0.6), at(0, 0.6)], stone, 0.8)
              continue
            }
            S.sheetNow(side, stone, 0.8)
            for (const t of [0.07, 0.5]) S.lineNow(wall(i, out0, out1).slice(0, 2).map((q): P3 => [q[0], t, q[2]]), shade(stone, 0.75), 0.028)
          }
        }
    }, 5)
  },

  haystack(S, { p }) {
    const straw = p.color ?? '#d2b258'
    const { r } = S.c
    S.beam([0.02, 1.9, 0], [0.06, 2.75, 0.02], 0.07, '#7a5632', 0.7, -1)
    S.turned(0, 0, [[1.38, 0], [1.48, 0.35], [1.42, 0.8], [1.2, 1.4], [0.82, 1.95], [0.4, 2.32], [0.06, 2.46]], straw, { flat: 0.86, plain: false, top: straw })
    S.put([0, 0, 0], (k) => {
      for (let i = 0; i < 75; i++) {
        const v = 0.08 + r() * 2.1
        const half = 1.38 * Math.sqrt(Math.max(0.03, 1 - ((v - 0.3) / 2.25) ** 2)) * 0.92
        const u = (r() * 2 - 1) * half
        k.ln([[u, v + 0.12], [u + (u / 1.4) * 0.12 + (r() - 0.5) * 0.08, v - 0.08]], shade(straw, [0.68, 0.8, 1.25, 1.4][i % 4]), 0.018)
      }
      for (let i = 0; i < 18; i++) k.ln([[-1.28 + i * 0.15, 0.12], [-1.31 + i * 0.154 + (r() - 0.5) * 0.12, -0.03]], shade(straw, 0.9), 0.025)
      k.snow(-1.1, 1.1, 1.75, 0.95)
    }, 1)
    // Ropes over it with stones to weigh them down, and the place where hay has been pulled out.
    S.layer = 2
    round(5, 1, (_i, u, w) => {
      if (S.way([u, 0, w])[2] > -0.4) return
      S.line([[u * 0.1, 2.44, w * 0.09], [u * 0.8, 1.95, w * 0.69], [u * 1.15, 1.38, w * 0.99], [u * 1.36, 0.7, w * 1.17]], '#7e6238', 0.03)
      S.put([u * 1.38, 0.6, w * 1.19], (k) => k.oval(0, 0, 0.1, 0.08, '#8c867a', 0.7), 3)
    }, 0.7)
    if (S.way([0.1, 0, -1])[2] < -0.6) S.mark([0.25, 0.5, -1.24], [0.1, 0, -1], (k) => k.shape([[-0.45, -0.5], [0.4, -0.5], [0.36, 0.05], [0.1, 0.3], [-0.24, 0.24], [-0.44, -0.05]], shade(straw, 0.72), 0.3))
  },

  anvil(S, { p }) {
    const iron = p.color ?? '#4a4a52'
    S.tube([0, 0, 0], [0, 0.45, 0], 0.22, 0.19, '#5a3820', { hoops: [[0.2, 0.03, IRON], [0.85, 0.03, IRON]], end: '#a87c4c' })
    S.layer = 1
    S.box(-0.15, 0.15, 0.45, 0.52, -0.11, 0.11, shade(iron, 0.85), { thin: 0.7 })
    S.box(-0.09, 0.09, 0.52, 0.62, -0.06, 0.06, shade(iron, 0.85), { thin: 0.6 })
    S.layer = 2
    S.box(-0.16, 0.32, 0.62, 0.79, -0.08, 0.08, iron, { top: shade(iron, 1.25) })
    S.tube([-0.14, 0.72, 0], [-0.56, 0.75, 0], 0.068, 0.012, iron, { end: iron })
    // A hammer left on it.
    S.layer = 3
    S.beam([0.02, 0.81, -0.03], [0.34, 0.82, 0.05], 0.035, '#a8783e', 0.5)
    S.box(-0.03, 0.06, 0.79, 0.86, -0.1, 0.05, '#5a5a62', { thin: 0.5 })
  },

  forge(S, { p }) {
    const stone = p.color ?? '#8a8070'
    const lit = p.lit !== false
    S.box(-0.9, 0.9, 0, 0.9, -0.6, 0.6, stone, { top: shade(stone, 0.8), on: stones(stone, 0.3) })
    S.layer = 1
    // The bellows beside it, blowing in at its side.
    S.sheet([[0.9, 0.55, -0.1], [0.9, 0.55, 0.1], [1.35, 0.85, 0.28], [1.35, 0.85, -0.28]], '#6a4426', 0.7, { snow: false })
    S.sheet([[0.9, 0.5, -0.1], [0.9, 0.5, 0.1], [1.35, 0.4, 0.28], [1.35, 0.4, -0.28]], '#5a3820', 0.7, { snow: false })
    S.sheet([[1.35, 0.4, -0.28], [1.35, 0.85, -0.28], [1.35, 0.85, 0.28], [1.35, 0.4, 0.28]], '#7a5232', 0.7, { snow: false })
    // A fire that burns is there however knocked about the forge is.
    S.add([0, 0.92, 0], () => {
      const q = S.here([0, 0.92, 0])
      q.oval(0, 0, 0.58, 0.11, lit ? '#ff8a2a' : '#3a3030', 0.6)
      if (!lit) return
      q.oval(0, 0.01, 0.35, 0.06, '#ffe08a', 0)
      const [x, y] = q.m(0, 0)
      q.c.moves?.push({ kind: 'coals', x, y, w: 0.9 * q.k, h: q.k })
      light(q.c, x, y - 0.3 * q.k, 4 * q.k, 0.9, '#ff9a4a')
    })
    S.layer = 1
    for (const u of [-0.82, 0.82]) for (const w of [-0.52, 0.52]) S.beam([u, 0.9, w], [u, 1.92, w], 0.13, shade(stone, 0.8), 0.6)
    // A hood that narrows to the chimney.
    S.layer = 3
    const [a, b]: [Pt, Pt] = [[1, 0.66], [0.36, 0.34]]
    const ring = ([hu, hw]: Pt, v: number): P3[] => [[-hu, v, -hw], [hu, v, -hw], [hu, v, hw], [-hu, v, hw]]
    const [lo, hi] = [ring(a, 1.9), ring(b, 2.75)]
    const ways: P3[] = [[0, 0.3, -1], [1, 0.4, 0], [0, 0.3, 1], [-1, 0.4, 0]]
    S.add([0, 2.3, 0], () => {
      if (S.sees([0, -1, 0], [0, 1.9, 0])) S.sheetNow(lo, '#2a221c', 0.6, { snow: false })
      for (let i = 0; i < 4; i++) if (S.sees(ways[i], lo[i])) S.sheetNow([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], shade(stone, 0.92), 0.8, { snow: false })
    })
    S.layer = 4
    S.box(-0.36, 0.36, 2.75, 4.2, -0.34, 0.34, shade(stone, 0.88), { on: stones(shade(stone, 0.88), 0.3) })
  },

  brazier(S, { p }, _s, style) {
    const lit = p.lit !== false
    const fire = fireOf(p.style, p.color2)
    const metal = p.color ?? (style === 'bowl' ? '#b0a898' : style === 'tripod' ? '#b07a3a' : style === 'dragon' ? '#5a6a5c' : IRON)
    switch (style) {
      case 'bowl':
        S.box(-0.34, 0.34, 0, 0.12, -0.34, 0.34, metal)
        S.layer = 1
        S.turned(0, 0, [[0.24, 0.12], [0.13, 0.3], [0.12, 0.62], [0.2, 0.74], [0.42, 0.88], [0.48, 1.04]], metal, { top: '#4a4038', lines: [[0.95, shade(metal, 0.7), 0.025], [0.3, shade(metal, 0.7), 0.02]] })
        S.layer = 2
        return burning(S, 1.05, 0.8, 0.66, lit, fire, 1.5)
      case 'tripod':
        round(3, 0.36, (_i, u, w) => {
          S.beam([u * 0.72, 1.06, w * 0.72], [u * 1.05, 0.03, w * 1.05], 0.05, metal)
          S.put([u * 1.08, 0, w * 1.08], (k) => k.shape([[-0.08, 0], [0.08, 0], [0, 0.09]], metal, 0.6))
        }, 0.5)
        round(3, 0.31, (i, u, w) => {
          const a = 0.5 + ((i + 1) * 2 * PI) / 3
          S.beam([u, 0.42, w], [Math.cos(a) * 0.31, 0.42, Math.sin(a) * 0.31], 0.035, metal, 0.6)
        }, 0.5)
        S.layer = 1
        S.turned(0, 0, [[0.1, 0.8], [0.3, 0.92], [0.39, 1.12]], metal, { top: shade(metal, 0.6), lines: [[1.05, shade(metal, 0.7), 0.02]] })
        round(3, 0.4, (_i, u, w) => S.put([u, 1.0, w], (k) => k.ln(arc(0, 0, 0.05, 0.07, 0, 2 * PI), shade(metal, 0.7), 0.025), S.sees([u, 0, w], [u, 1, w]) ? 1.5 : 0.5), 1.5)
        S.layer = 2
        return burning(S, 1.13, 0.64, 0.62, lit, fire, 1.4)
      case 'cresset':
        round(4, 0.26, (_i, u, w) => {
          S.beam([0, 0.04, 0], [u, 0.03, w], 0.05, metal)
          S.beam([u * 0.85, 0.05, w * 0.85], [0, 0.4, 0], 0.035, metal)
        })
        S.beam([0, 0, 0], [0, 2.35, 0], 0.07, metal)
        return basket(S, 2.35, 0.2, 0.27, 0.42, metal, () => burning(S, 2.6, 0.38, 0.6, lit, fire, 1.5))
      case 'hanging':
        for (const e of [-1, 1]) {
          S.beam([e * 0.6, 0, -0.25], [e * 0.52, 2.1, 0], 0.06, metal)
          S.beam([e * 0.6, 0, 0.25], [e * 0.52, 2.1, 0], 0.06, metal)
          S.beam([e * 0.58, 0.5, -0.19], [e * 0.58, 0.5, 0.19], 0.035, metal)
        }
        S.layer = 1
        S.turned(0, 0, [[0.06, 0.76], [0.24, 0.84], [0.34, 1.02]], metal, { top: shade(metal, 0.6) })
        S.layer = 2
        burning(S, 1.03, 0.56, 0.56, lit, fire, 1.3)
        S.layer = 3
        round(3, 0.31, (_i, u, w) => S.line([[0, 2.08, 0], [u, 1.02, w]], shade(metal, 0.8), 0.022, S.sees([u, 0, w], [0, 1, 0]) ? 3 : 0.5))
        S.beam([-0.6, 2.12, 0], [0.6, 2.12, 0], 0.07, metal)
        return
      case 'dragon':
        S.box(-0.34, 0.34, 0, 0.14, -0.34, 0.34, shade(metal, 0.8))
        S.layer = 1
        // Serpents twined into a stem, their heads holding up the bowl.
        for (const [a, col] of [[0, metal], [2.1, shade(metal, 0.82)], [4.2, shade(metal, 1.12)]] as const)
          for (let j = 0; j < 4; j++) S.rod(Array.from({ length: 5 }, (_, i): P3 => [Math.sin(a + (j * 4 + i) * 0.55) * 0.1, 0.14 + (j * 4 + i) * 0.052, Math.cos(a + (j * 4 + i) * 0.55) * 0.1]), col, 0.085)
        S.layer = 3
        S.turned(0, 0, [[0.24, 1.08], [0.38, 1.3]], shade(metal, 1.12), { top: shade(metal, 0.5) })
        round(3, 1, (_i, u, w) => {
          const layer = S.sees([u, 0, w], [0, 1, 0]) ? 3.5 : 2
          S.rod([[u * 0.06, 0.92, w * 0.06], [u * 0.3, 1.02, w * 0.3], [u * 0.46, 1.24, w * 0.46]], metal, 0.085, layer)
          S.add([u * 0.5, 1.3, w * 0.5], () => {
            S.fleshNow([{ balls: [[[u * 0.44, 1.3, w * 0.44], 0.075], [[u * 0.62, 1.28, w * 0.62], 0.04]], col: metal }], 0.7)
            S.here([u * 0.47, 1.33, w * 0.47]).oval(0, 0, 0.018, 0.018, '#ffcf4a', 0.2)
          }, layer + 0.1)
        }, 0.5)
        S.layer = 4
        return burning(S, 1.31, 0.62, 0.66, lit, fire, 1.5)
      default:
        round(4, 0.32, (_i, u, w) => S.beam([u * 0.72, 0.5, w * 0.72], [u, 0, w], 0.05, metal), 0.6)
        S.turned(0, 0, [[0.27, 0.2], [0.27, 0.225]], metal, { thin: 0.4, plain: true, top: 'none' })
        return basket(S, 0.45, 0.24, 0.35, 0.5, metal, () => burning(S, 0.76, 0.54, 0.7, lit, fire, 1.4))
    }
  },

  trough(S, { p }, _s, style) {
    const col = p.color ?? (style === 'wood' ? '#7e5634' : STONE)
    const [w, h, d] = [0.95, 0.52, 0.3]
    const { c } = S
    S.box(-w, w, 0, h, -d, d, col, {
      top: shade(col, 1.08),
      on: style === 'wood' ? slats(col) : stones(col, 0.26),
      onTop: undefined
    })
    S.add([0, h, 0], () => {
      const k = S.face([0, h, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
      k.rect(-w + 0.09, w - 0.09, -d + 0.08, d - 0.08, c.snow ? '#c8dce8' : '#5f8296', 0.7)
      k.ln([[-0.5, 0.06], [-0.1, 0.06]], '#a8c8d8', 0.014)
      k.ln([[0.15, -0.07], [0.55, -0.07]], '#a8c8d8', 0.014)
    }, 1)
    if (style === 'wood') for (const u of [-w + 0.12, w - 0.12]) for (const e of [-d - 0.02, d + 0.02]) S.beam([u, 0, e], [u, h + 0.02, e], 0.08, shade(col, 0.8), 0.6, S.sees([0, 0, Math.sign(e)], [u, 0.3, e]) ? 2 : -1)
  },

  'hitching-post'(S, { p }, _s, style) {
    if (style === 'ring') {
      const col = p.color ?? '#8f897c'
      S.post(0, 0, 0, 1.05, 0.11, col)
      S.put([0, 1.12, 0], (k) => k.oval(0, 0, 0.14, 0.14, col), 1)
      S.mark([0, 0.86, -0.12], [0, 0, -1], (k) => k.ln(arc(0, 0, 0.09, 0.11, 0, 2 * PI), '#2a2624', 0.03), 1)
      return
    }
    const wood = p.color ?? '#74502f'
    for (const u of [-0.95, 0.95]) S.post(u, 0, 0, 1.08, 0.07, wood)
    S.tube([-1.12, 0.88, -0.1], [1.12, 0.9, -0.1], 0.06, 0.055, shade(wood, 1.12), { end: '#c89c60' })
    S.layer = 1
    const e = S.sees([0, 0, -1], [0, 0.9, 0]) ? -0.17 : -0.03
    S.line([[0.3, 0.96, e], [0.33, 0.7, e], [0.42, 0.45, e], [0.38, 0.3, e]], '#c8a868', 0.03)
    for (const u of [0.26, 0.34]) S.line([[u, 0.97, e], [u, 0.83, e]], '#c8a868', 0.03)
  },

  planter(S, { p }, _s, style) {
    const leaf = S.c.snow ? '#7a927e' : '#5a8440'
    const petals = p.color2 ? [p.color2] : ['#d8485a', '#f0c840', '#f0ead8', '#a86ad0', '#e88ab0']
    const { r } = S.c
    if (style === 'box' || style === 'herbs') {
      const col = p.color ?? '#7a5434'
      S.box(-0.75, 0.75, 0, 0.44, -0.24, 0.24, col, { top: '#4a3826', on: slats(col) })
      for (const u of [-0.72, 0.72]) for (const e of [-0.22, 0.22]) S.beam([u, 0, e], [u, 0.49, e], 0.08, shade(col, 0.84), 0.6)
      S.layer = 1
      if (style === 'herbs')
        for (const [i, u] of [-0.58, -0.3, 0, 0.28, 0.58].entries())
          for (const e of [-0.1, 0.1]) S.put([u, 0.42, e], (k) => {
            for (const a of [-0.1, -0.04, 0.03, 0.1]) k.ln([[0, 0], [a, 0.17 + r() * 0.14]], ['#5a8a44', '#7aa05a', '#8a92b8', '#6a8a3a', '#a8b86a'][i], 0.045)
          })
      else bush(S, 0.66, 0.15, 0.4, 0.42, leaf, petals, 18)
      return
    }
    if (style === 'urn') {
      const col = p.color ?? '#b8b0a0'
      S.box(-0.26, 0.26, 0, 0.14, -0.26, 0.26, col)
      S.layer = 1
      S.turned(0, 0, [[0.09, 0.14], [0.13, 0.42], [0.32, 0.66], [0.36, 0.98]], col, { top: '#4a3826', lines: [[0.86, shade(col, 0.74), 0.025]] })
      S.layer = 2
      bush(S, 0.26, 0.22, 0.96, 0.46, leaf, petals, 12)
      round(4, 0.36, (_i, u, w) => S.line([[u * 0.8, 1, w * 0.8], [u * 1.05, 0.8, w * 1.05], [u * 0.95, 0.62, w * 0.95]], shade(leaf, 0.9), 0.05, S.sees([u, 0, w], [u, 0.8, w]) ? 3 : 0.5), 0.2)
      return
    }
    const wood = p.color ?? '#85592f'
    // A square tub that widens upward.
    S.add([0, 0.2, 0], () => {
      const ring = (h: number, v: number): P3[] => [[-h, v, -h], [h, v, -h], [h, v, h], [-h, v, h]]
      const [lo, hi] = [ring(0.27, 0), ring(0.33, 0.46)]
      const ways: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]
      if (S.sees([0, 1, 0], [0, 0.46, 0])) S.sheetNow(hi, '#4a3826', 0.7, { snow: false })
      for (let i = 0; i < 4; i++) {
        if (!S.sees(ways[i], hi[i])) continue
        const [a, b, d, e] = [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]]
        S.sheetNow([a, b, d, e], wood)
        const at = (t: number, v: number): P3 => [0, 1, 2].map((j) => (a[j] + (b[j] - a[j]) * t) * (1 - v) + (e[j] + (d[j] - e[j]) * t) * v) as P3
        for (const t of [0.25, 0.5, 0.75]) S.lineNow([at(t, 0.03), at(t, 0.97)], shade(wood, 0.68), 0.014)
        for (const v of [0.22, 0.78]) S.lineNow([at(0.01, v), at(0.99, v)], IRON, 0.045)
      }
    })
    S.layer = 1
    if (style !== 'tree') return bush(S, 0.27, 0.27, 0.44, 0.55, leaf, petals, 13)
    S.beam([0, 0.4, 0], [0, 1.25, 0], 0.08, '#5a3a22', 0.6)
    S.put([0, 1.62, 0], (k) => {
      k.oval(0, 0, 0.5, 0.5, leaf)
      for (let i = 0; i < 26; i++) {
        const [a, d] = [r() * 2 * PI, Math.sqrt(r()) * 0.42]
        k.oval(Math.cos(a) * d, Math.sin(a) * d, 0.065, 0.05, shade(leaf, 0.8 + r() * 0.45), 0.15)
      }
      k.dark(arc(-0.1, -0.07, 0.36, 0.38, PI * 0.7, PI * 1.6), 0.16)
      k.snow(-0.34, 0.34, 0.33, 0.2)
    }, 2)
  },

  pump(S, { p }) {
    const iron = p.color ?? '#3e5048'
    S.box(-0.32, 0.2, 0, 0.16, -0.26, 0.26, STONE)
    S.turned(0.45, 0, [[0.14, 0], [0.18, 0.26]], '#7e5634', { top: '#6a90a4', lines: [[0.06, IRON, 0.02], [0.2, IRON, 0.02]] })
    S.layer = 1
    S.post(-0.04, 0, 0.16, 1.2, 0.115, iron, { hoops: [[0.42, 0.07, shade(iron, 1.25)], [0.95, 0.05, shade(iron, 1.25)]] })
    S.turned(-0.04, 0, [[0.16, 1.2], [0.08, 1.42]], iron, { top: iron })
    S.put([-0.04, 1.47, 0], (k) => k.oval(0, 0, 0.06, 0.06, '#c8a04a', 0.6), 2)
    S.rod([[0.06, 0.92, 0], [0.36, 0.92, 0], [0.45, 0.78, 0]], iron, 0.065)
    S.rod([[-0.05, 1.24, 0], [-0.4, 1.12, 0], [-0.55, 0.62, 0]], iron, 0.045)
    S.line([[0.45, 0.74, 0], [0.45, 0.3, 0]], '#bcd8e6', 0.03)
  },

  sundial(S, { p }) {
    const col = p.color ?? '#b4ac9c'
    S.box(-0.34, 0.34, 0, 0.12, -0.34, 0.34, shade(col, 0.9))
    S.layer = 1
    S.turned(0, 0, [[0.24, 0.12], [0.14, 0.24], [0.12, 0.78], [0.22, 0.9]], col)
    S.layer = 2
    S.tube([0, 0.9, 0], [0, 0.98, 0], 0.38, 0.39, shade(col, 0.95), { plain: true, end: shade(col, 1.06) })
    S.layer = 3
    S.add([0, 0.985, 0], () => {
      const k = S.face([0, 0.985, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
      k.oval(0, 0, 0.3, 0.3, '#c8a04a', 0.5)
      for (let i = 0; i < 12; i++) k.ln([[Math.cos((i * PI) / 6) * 0.22, Math.sin((i * PI) / 6) * 0.22], [Math.cos((i * PI) / 6) * 0.28, Math.sin((i * PI) / 6) * 0.28]], '#6a4a1a', 0.02)
    })
    S.layer = 4
    S.sheet([[-0.13, 0.985, 0], [0.16, 0.985, 0], [0.14, 1.24, 0]], '#8a6a2a', 0.8, { snow: false })
    S.beam([0.15, 0.985, 0], [0.14, 1.24, 0], 0.025, '#8a6a2a', 0.5)
  },

  dovecote(S, { p }) {
    const col = p.color ?? '#e4dcc8'
    const post = '#6e4a2c'
    S.beam([0, 0, 0], [0, 2.2, 0], 0.16, post)
    for (const [u, w] of [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]]) S.beam([0, 1.85, 0], [u, 2.2, w], 0.06, post)
    S.layer = 1
    S.box(-0.44, 0.44, 2.2, 2.98, -0.44, 0.44, col, {
      on: (k) => {
        for (const v of [0.16, 0.5])
          for (const u of [-0.26, 0, 0.26]) {
            k.shape([[u - 0.065, v], [u + 0.065, v], [u + 0.065, v + 0.09], ...arc(u, v + 0.09, 0.065, 0.06, 0, PI, 6), [u - 0.065, v + 0.09]], '#241a14', 0.5)
            k.rect(u - 0.1, u + 0.1, v - 0.04, v, '#8a6a48', 0.4)
          }
      }
    })
    S.layer = 2
    // Four slopes to a point.
    const roof = p.color2 ?? '#6a4a3a'
    S.gable(-0.58, 0.58, -0.58, 0.58, 2.96, 0.5, roof, { hip: 0.58, rows: 3 })
    for (const [u, v, w, e, layer] of [[-0.3, 3.2, -0.3, 1, 3], [0.27, 2.36, -0.5, -1, S.sees([0, 0, -1], [0, 2.4, -0.5]) ? 3 : 0], [0.4, 0.02, -0.3, 1, 0]] as const) S.put([u, v, w], (k) => bird(k, S.axes[0][0] >= 0 ? e : -e, '#e8e8ec'), layer)
  },

  beehive(S, { p }) {
    const straw = p.color ?? '#d2a850'
    board(S, 1.84, 0.44, 0.5, WOOD, { leg: 0.09 })
    for (const u of [-0.58, 0, 0.58]) {
      S.layer = 2
      S.turned(u, 0, [[0.24, 0.44], [0.26, 0.56], [0.25, 0.72], [0.2, 0.88], [0.1, 1], [0.03, 1.03]], straw, { lines: [0.5, 0.6, 0.7, 0.8, 0.9].map((v) => [v, shade(straw, 0.7), 0.018]), top: straw })
      S.mark([u, 0.49, -0.26], [0, 0, -1], (k) => k.shape([[-0.05, -0.04], [0.05, -0.04], [0.04, 0.05], [-0.04, 0.05]], '#2a1c10', 0.4))
      if (S.c.snow) S.put([u, 0.96, 0], (k) => k.snow(-0.14, 0.14, 0, 0.1), 3)
    }
    if (!S.c.snow) for (const [u, v, w] of [[-0.32, 0.86, -0.3], [0.27, 1.05, -0.2], [0.36, 0.72, -0.4], [-0.2, 1.12, 0], [0.86, 0.94, 0.1]] as P3[]) S.put([u, v, w], (k) => k.oval(0, 0, 0.016, 0.012, '#3a2a10', 0.2), 4)
  },

  bollard(S, { p }, _s, style) {
    const iron = style === 'iron'
    const col = p.color ?? (iron ? '#34343a' : '#9a9486')
    if (iron) {
      S.turned(0, 0, [[0.13, 0], [0.13, 0.06], [0.09, 0.1], [0.085, 0.56], [0.12, 0.6], [0.12, 0.66], [0.13, 0.72], [0.1, 0.8], [0.03, 0.84]], col, { top: col })
      return
    }
    // A squared stone, its top cut to a low point.
    S.box(-0.14, 0.14, 0, 0.66, -0.14, 0.14, col, { on: (k, half) => k.ln([[-half, 0.55], [half, 0.55]], shade(col, 0.7), 0.025) })
    S.layer = 1
    S.gable(-0.15, 0.15, -0.15, 0.15, 0.66, 0.12, shade(col, 1.04), { hip: 0.15, rows: 0 })
  },

  grate(S) {
    S.add([0, 0.01, 0], () => {
      const k = S.face([0, 0.01, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
      k.rect(-0.5, 0.5, -0.4, 0.4, '#7a7468', 0.7)
      k.rect(-0.4, 0.4, -0.31, 0.31, '#15100e', 0.7)
      for (const u of [-0.27, -0.09, 0.09, 0.27]) k.rect(u - 0.03, u + 0.03, -0.31, 0.31, '#5a5a5e', 0.4)
      k.rect(-0.4, 0.4, -0.03, 0.03, '#5a5a5e', 0.4)
    })
  },

  rubbish(S) {
    const { r } = S.c
    S.turned(0, 0, [[0.86, 0], [0.7, 0.16], [0.42, 0.32], [0.12, 0.42]], '#5e5040', { flat: 0.55, top: '#5e5040', plain: true })
    S.layer = 1
    S.beam([-0.55, 0.1, -0.1], [-0.15, 0.66, 0.05], 0.09, '#8a6238')
    S.beam([0.1, 0.62, 0.1], [0.62, 0.14, 0], 0.1, '#76522e')
    S.wheel([0.42, 0.3, -0.24], 0.26, '#6e4a2c', [0.25, 0.35, -1], 0.05)
    S.box(-0.72, -0.4, 0, 0.24, -0.34, -0.08, '#8a6a44', { thin: 0.6, on: slats('#8a6a44', 2), top: '#3a2c20' })
    const dye = CLOTHS[Math.floor(r() * CLOTHS.length)]
    S.put([-0.05, 0.28, 0.02], (k) => ware(k.sub(0, 0, 0.9, 1.3), 'pottery', 1))
    S.put([-0.08, 0, -0.44], (k) => k.shape([[-0.24, 0.02], [0.2, 0], [0.26, 0.16], [0.02, 0.24], [-0.2, 0.16]], dye, 0.6), 2)
    S.put([0.66, 0, -0.2], (k) => ware(k.sub(0, 0, 0.8), 'vegetables', 0), 2)
    S.put([-0.42, 0.2, 0.32], (k) => k.ln([[-0.08, 0.1], [0, 0], [0.12, 0.07]], '#e8e2d0', 0.03))
  },

  woodpile(S, { p }, _s, style) {
    const bark = p.color ?? '#7a5636'
    const { r } = S.c
    if (style === 'block') {
      S.tube([-0.13, 0, 0], [-0.13, 0.45, 0], 0.28, 0.27, bark, { end: '#dcb884', staves: 8, onEnd: (k) => k.oval(0, 0, 0.13, 0.13, '#c89a62', 0.3) })
      for (const [u, v, w, a] of [[0.45, 0.09, 0.05, 0.3], [0.5, 0.09, -0.18, -0.2], [0.47, 0.25, -0.06, 0.1]]) S.tube([u - 0.2, v, w - a * 0.4], [u + 0.2, v, w + a * 0.4], 0.09, 0.09, bark, { end: '#dcb884' })
      S.layer = 1
      S.beam([-0.12, 0.5, 0], [0.28, 0.92, -0.08], 0.045, '#a8783e', 0.6)
      S.add([-0.13, 0.52, 0], () => slab(S, [[-0.22, 0.43], [-0.04, 0.43], [0.02, 0.6], [-0.13, 0.66], [-0.26, 0.56]], -0.03, 0.02, '#a8b0b4', undefined, 0.7))
      return
    }
    for (const u of [-1.05, 1.05]) for (const w of [-0.3, 0.3]) S.beam([u, 0, w], [u, 1.15, w], 0.09, shade(bark, 0.75))
    const rad = 0.12
    for (let row = 0; row < 5; row++) {
      S.layer = row / 10
      for (let i = 0; i < 8 - (row % 2) - (row === 4 ? 2 : 0); i++) {
        const [u, v] = [-0.87 + i * 0.247 + (row % 2) * 0.12 + (row === 4 ? 0.2 : 0), rad + row * 0.205]
        const out = (r() - 0.5) * 0.06
        S.tube([u, v, -0.33 + out], [u, v, 0.33 + out], rad, rad, shade(bark, 0.86 + r() * 0.3), { end: mix('#dcb884', '#b88a54', r()), thin: 0.6, onEnd: (k) => k.oval(0, 0, rad * 0.4, rad * 0.4, '#b8844c', 0.2) })
      }
    }
  },

  basket(S, { p }) {
    const kind = wareOf(p.style) ?? 'fruit'
    const weave = p.color ?? '#b98a4c'
    const from = Math.floor(S.c.r() * 6)
    S.turned(0, 0, [[0.24, 0], [0.33, 0.3]], weave, { top: shade(weave, 0.6), lines: [0.08, 0.15, 0.22].map((v) => [v, shade(weave, 0.7), 0.018]) })
    S.add([0, 0.15, 0], () => round(16, 1, (_i, u, w) => S.sees([u, 0, w], [u * 0.3, 0.1, w * 0.3]) && S.lineNow([[u * 0.24, 0.01, w * 0.24], [u * 0.32, 0.28, w * 0.32]], shade(weave, 0.76), 0.014)), 0.5)
    S.layer = 1
    for (const [i, [u, w, v]] of [[0, 0.14, 0.27], [-0.15, 0, 0.25], [0.15, -0.02, 0.25], [0, -0.12, 0.3]].entries()) S.put([u, v, w], (k) => ware(k.sub(0, 0, 0.9), kind, from + i))
    // A handle over it, seen from the side or from its end.
    S.rod(Array.from({ length: 9 }, (_, i): P3 => [Math.cos((i / 8) * PI) * 0.31, 0.29 + Math.sin((i / 8) * PI) * 0.3, 0]), weave, 0.035, 2)
  },

  pottery(S, { p }, _s, style) {
    const cols = p.color ? [p.color] : ['#b8683c', '#c88a54', '#8a4a30', '#5a7a92', '#d8c8a4']
    const o = Math.floor(S.c.r() * 4)
    const jar = (u: number, w: number, wide: number, h: number, i: number, turn: number): void =>
      S.part([u, 0, w], turn, (J) => {
        const col = cols[i % cols.length]
        const [a, b] = style === 'amphora' ? [0.35, 0.42] : [0.72, 0.5]
        if (style === 'amphora') for (const e of [-1, 1]) J.rod([[e * wide * 0.4, h * 0.92, 0], [e * wide * 1.05, h * 0.84, 0], [e * wide * 0.9, h * 0.62, 0]], shade(col, 0.8), 0.035, J.sees([e, 0, 0], [0, 0, 0]) ? 1 : -1)
        J.turned(0, 0, [[wide * a, 0], [wide, h * b], [wide * 0.82, h * 0.74], [wide * 0.42, h * 0.88], [wide * 0.55, h]], col, { top: shade(col, 0.45), lines: [[h * 0.6, mix(col, '#fff0d8', 0.5), 0.022]] })
        if (style !== 'amphora' && i % 2) J.rod([[wide * 0.45, h * 0.92, 0], [wide * 1.1, h * 0.86, 0], [wide * 0.95, h * 0.6, 0]], shade(col, 0.85), 0.03, J.sees([1, 0, 0], [0, 0, 0]) ? 1 : -1)
      })
    if (style === 'amphora') for (const [i, u] of [-0.45, 0, 0.45].entries()) jar(u, (i % 2) * 0.1 - 0.05, 0.19, 1.02 + (i % 2) * 0.1, i + o, i * 0.8 - 0.6)
    else for (const [i, [u, w, wide, h]] of ([[-0.12, 0.08, 0.25, 0.92], [0.42, 0.04, 0.22, 0.68], [-0.52, 0.02, 0.2, 0.55], [0.12, -0.2, 0.15, 0.36], [-0.28, -0.2, 0.12, 0.26]] as const).entries()) jar(u, w, wide, h, i + o, i * 1.3)
  },

  kegs(S, { p }, _s, style) {
    const col = p.color ?? '#9a6838'
    if (style === 'tapped') {
      for (const w of [-0.3, 0.3]) {
        S.beam([-0.4, 0, w], [0.2, 0.52, w], 0.09, WOOD)
        S.beam([0.4, 0, w], [-0.2, 0.52, w], 0.09, WOOD)
      }
      S.layer = 1
      for (const e of [-0.28, 0.28]) S.beam([e, 0.48, -0.42], [e, 0.48, 0.42], 0.08, WOOD)
      S.layer = 2
      caskAt(S, [0, 0.92, -0.5], [0, 0.92, 0.5], 0.44, col, true)
      S.put([0.05, 0, -0.62], (k) => mug(k.sub(0, 0, 1.1)), 0)
      return
    }
    for (const w of [-0.32, 0.32]) S.beam([-1.06, 0.06, w], [1.06, 0.06, w], 0.12, WOOD)
    S.layer = 1
    for (const u of [-0.7, 0, 0.7]) caskAt(S, [u, 0.47, -0.45], [u, 0.47, 0.45], 0.345, col, u === 0)
    S.layer = 2
    for (const u of [-0.35, 0.35]) caskAt(S, [u, 1.08, -0.45], [u, 1.08, 0.45], 0.345, shade(col, 1.08))
  },

  grindstone(S, { p }) {
    const stone = p.color ?? '#a8a294'
    for (const e of [-1, 1]) {
      S.beam([-0.42, 0, e * 0.2], [-0.02, 0.72, e * 0.16], 0.075, WOOD)
      S.beam([0.42, 0, e * 0.2], [0.02, 0.72, e * 0.16], 0.075, WOOD)
      S.beam([-0.34, 0.16, e * 0.2], [0.34, 0.16, e * 0.2], 0.05, shade(WOOD, 0.85))
    }
    S.box(-0.24, 0.24, 0.06, 0.24, -0.1, 0.1, '#7e5634', { top: '#5f8296', thin: 0.7 })
    // The stone turns between the two trestles.
    S.tube([0, 0.72, -0.07], [0, 0.72, 0.07], 0.42, 0.42, stone, {
      plain: true,
      end: stone,
      onEnd: (k) => {
        k.oval(0, 0, 0.33, 0.33, 'none', 0.3)
        k.oval(0, 0, 0.07, 0.07, IRON, 0.6)
      }
    })
    S.beam([0, 0.72, -0.28], [0, 0.72, 0.24], 0.06, IRON)
    S.rod([[0, 0.72, -0.28], [0.18, 0.6, -0.28], [0.18, 0.6, -0.42]], IRON, 0.045)
  },

  cauldron(S, { p }, _s, style) {
    const lit = p.lit !== false
    const pot = p.color ?? '#38343a'
    const brew = fireOf(p.style, p.color2) ?? '#b8743c'
    const v = style === 'squat' ? 0.12 : 0.42
    const top: P3 = [0, 1.92, 0]
    if (style !== 'squat')
      round(3, 0.66, (_i, u, w) => S.beam([u, 0, w], [-u * 0.06, 1.98, -w * 0.06], 0.055, '#5a4030', 0.7, S.sees([u, 0, w], [0, 1, 0]) ? 5 : 0), 0.35)
    else round(3, 0.26, (_i, u, w) => S.beam([u, 0.24, w], [u * 1.3, 0, w * 1.3], 0.07, pot, 0.6))
    round(4, 0.3, (_i, u, w) => S.tube([u * 1.3, 0.05, w * 1.3], [-u * 0.1, 0.12, -w * 0.1], 0.045, 0.04, '#5a3820', { plain: true, end: '#c89c60' }), 0.9)
    S.layer = 1
    if (lit) S.put([0, 0.05, 0], (k) => flame(k, 0, 0, 0.66, 0.46, undefined, 1.1))
    S.layer = 2
    S.turned(0, 0, [[0.08, v], [0.3, v + 0.1], [0.42, v + 0.36], [0.38, v + 0.62]], pot, {
      top: shade(pot, 1.2),
      after: (k) => {
        const flat = Math.max(0.1, Math.abs(S.c.cam.CH - S.foot[1] - v - 0.62) / S.foot[2])
        k.oval(0, v + 0.62, 0.33, 0.33 * flat, brew, 0.5)
        for (const [u, r] of [[-0.16, 0.05], [0.08, 0.06], [0.2, 0.035]] as const) k.oval(u, v + 0.63, r, r * 0.8, mix(brew, '#ffffff', 0.4), 0.3)
        if (lit && fireOf(p.style, p.color2)) light(k.c, ...k.m(0, v + 0.7), 1.8 * k.k, 0.6, brew)
      }
    })
    if (style === 'squat') return
    S.layer = 3
    S.line([top, [0, 1.36, 0]], '#26221f', 0.03)
    S.rod(Array.from({ length: 9 }, (_, i): P3 => [Math.cos((i / 8) * PI) * 0.38, v + 0.62 + Math.sin((i / 8) * PI) * 0.34, 0]), '#38343a', 0.025)
  },

  oven(S, { p }) {
    const lit = p.lit !== false
    const col = p.color ?? '#b98a6a'
    S.box(-1, 1, 0, 0.75, -0.8, 0.8, STONE, { on: stones(STONE, 0.25) })
    S.layer = 1
    S.box(0.35, 0.65, 1.3, 2.35, 0.2, 0.5, shade(col, 0.85), { on: stones(shade(col, 0.85), 0.2) })
    // A dome of brick, its mouth in front.
    S.turned(0, 0, [[0.95, 0.75], [0.92, 1.0], [0.8, 1.3], [0.55, 1.58], [0.25, 1.72], [0.06, 1.75]], col, { flat: 0.82, top: col, lines: [0.92, 1.1, 1.28, 1.45, 1.6].map((v) => [v, shade(col, 0.78), 0.016]) })
    S.layer = 2
    S.box(-0.46, 0.46, 0.75, 1.02, -0.88, -0.6, shade(col, 0.95), { thin: 0.5 })
    S.add([0, 1, -0.9], () => {
      const mouth = (r: number, h: number): Pt[] => [[r, 0.76], [r, 1], ...arc(0, 1, r, h, 0, PI, 9), [-r, 0.76]]
      slab(S, mouth(0.48, 0.4), -0.9, -0.55, shade(col, 0.95), (k, front) => {
        if (!front) return
        k.shape(mouth(0.35, 0.28), lit ? '#5a1e0c' : '#1c120c')
        if (!lit) return
        coals(k, 0, 0.84, 0.56)
        flame(k, 0, 0.84, 0.44, 0.34, undefined, 1)
      })
    }, 3)
    if (S.c.snow) S.put([0, 1.62, 0], (k) => k.snow(-0.5, 0.5, 0, 0.16), 4)
    S.box(-0.55, 0.55, 0.72, 0.79, -1, -0.8, shade(STONE, 1.12), { thin: 0.7 })
    S.put([-0.72, 0.75, -0.6], (k) => ware(k, 'bread', 0), 4)
    S.beam([0.8, 0, -0.9], [0.92, 1.55, -0.82], 0.04, '#a8783e', 0.6, 4)
    S.sheet([[0.84, 1.5, -0.83], [1.02, 1.5, -0.83], [1.02, 1.82, -0.8], [0.84, 1.82, -0.8]], '#c89c60', 0.7, { layer: 4, snow: false })
  },

  vat(S, { p }, _s, style) {
    const cols = [p.color ?? '#3a5ab0', p.color2 ?? '#c83a3a']
    if (style === 'dye') {
      const line = 0.62
      for (const u of [-1.6, 1.6]) S.beam([u, 0, line], [u, 2.3, line], 0.1, WOOD)
      S.beam([-1.68, 2.26, line], [1.68, 2.26, line], 0.07, WOOD)
      const cloth = [cols[0], cols[1], '#e0b040', mix(cols[0], cols[1], 0.5)]
      for (const [i, u] of [-1.15, -0.4, 0.35, 1.1].entries())
        S.panel(line, (k) => {
          const h = 0.3
          k.shape([[u - h, 2.26], [u + h, 2.26], [u + h, 1.1], [u + h * 0.3, 1.02], [u - h * 0.4, 1.12], [u - h, 1.04]], cloth[i], 0.8)
          for (const t of [-0.4, 0.3]) k.ln([[u + h * t, 2.2], [u + h * t * 0.8, 1.16]], shade(cloth[i], 0.76), 0.03)
        }, [u, 1.7, line])
    }
    for (const [i, u] of [-0.85, 0.85].entries()) {
      const brew = style === 'tan' ? '#6a4a2e' : cols[i]
      S.part([u, 0, 0], 0, (V) => {
        V.tube([0, 0, 0], [0, 0.75, 0], 0.62, 0.7, '#85592f', { staves: 24, hoops: [[0.18, 0.05, IRON], [0.78, 0.05, IRON]], end: '#6e4826', onEnd: (k, far) => far && k.oval(0, 0, 0.6, 0.6, brew, 0.5) })
        V.layer = 1
        V.beam([0.2, 0.7, 0.1], [0.42, 1.28, -0.1], 0.045, '#b08a54', 0.5)
        if (style !== 'tan') V.mark([-0.3, 0.7, -0.64], [-0.4, 0, -1], (k) => k.shape([[-0.12, 0.05], [0.1, 0.05], [0.08, -0.34], [0, -0.42], [-0.1, -0.3]], shade(brew, 0.9), 0.3), 2)
      })
    }
  },

  rack(S, { p }) {
    const said = (p.style ?? '').toLowerCase()
    const wood = p.color ?? '#6e4a2c'
    for (const u of [-0.8, 0.8]) {
      S.beam([u, 0, 0], [u, 1.95, 0], 0.11, wood)
      S.beam([u, 0.04, -0.26], [u, 0.04, 0.26], 0.08, wood)
      S.beam([u, 0.4, 0], [u, 0.06, -0.22], 0.05, shade(wood, 0.85))
    }
    const bar = (v: number): void => S.beam([-0.9, v + 0.045, 0], [0.9, v + 0.045, 0], 0.09, shade(wood, 1.16))
    /** Hung or leant flat along it, before the bars or behind them. */
    const flat = (draw: (k: Kit) => void, w = -0.07): void => S.panel(w, draw, [0, 1, w], 1)
    if (/net/.test(said)) {
      bar(1.8)
      const at = (u: number, v: number): Pt => [u * (0.72 - v * 0.05), 1.8 - v * (0.95 + 0.2 * Math.cos(u * 3))]
      return flat((k) => {
        for (let i = -5; i <= 5; i++) {
          k.ln([at(i / 5, 0), at(i / 5 + 0.1, 0.5), at(i / 5, 1.2)], '#a8946a', 0.018)
          k.ln([at(-i / 5, 0), at(-i / 5 - 0.12, 0.6), at(-i / 5 + 0.05, 1.2)], '#8a7850', 0.018)
        }
        for (const v of [0.25, 0.5, 0.75, 1]) k.ln([at(-1, v), at(-0.4, v + 0.08), at(0.3, v + 0.06), at(1, v)], '#a8946a', 0.018)
        for (const u of [-0.8, -0.3, 0.25, 0.75]) k.oval(...at(u, 1.2), 0.06, 0.05, '#c86a3a', 0.6)
      })
    }
    if (/hide|pelt|leather|fur/.test(said)) {
      bar(1.85)
      return flat((k) => {
        k.shape([[-0.6, 1.75], [-0.35, 1.66], [0, 1.72], [0.36, 1.66], [0.6, 1.76], [0.46, 1.2], [0.6, 0.62], [0.36, 0.7], [0.08, 0.45], [-0.1, 0.62], [-0.38, 0.55], [-0.6, 0.7], [-0.46, 1.2]], '#b8895a')
        k.shape([[-0.3, 1.5], [0.3, 1.5], [0.24, 1], [0, 0.78], [-0.26, 1]], '#cba47a', 0.3)
        for (const [a, b] of [[[-0.6, 1.75], [-0.8, 1.86]], [[0.6, 1.76], [0.8, 1.86]], [[-0.6, 0.7], [-0.8, 0.5]], [[0.6, 0.62], [0.8, 0.5]]] as [Pt, Pt][]) k.ln([a, b], ROPE, 0.025)
      }, 0)
    }
    if (/fish|herring|cod/.test(said)) {
      for (const v of [1.8, 1.05]) {
        bar(v)
        for (let i = 0; i < 6; i++)
          S.put([-0.62 + i * 0.25, v, 0], (k) => {
            k.shape([[0, -0.02], [0.07, -0.1], [-0.07, -0.1]], '#8a9aa4', 0.4)
            k.oval(0, -0.3, 0.05, 0.2, ['#9ab0bc', '#b0bcc0', '#7e98a6'][i % 3], 0.6)
          }, 1)
      }
      return
    }
    bar(0.36)
    if (/shield/.test(said)) {
      bar(1.8)
      for (const [i, [u, v]] of ([[-0.42, 1.42], [0.42, 1.42], [0, 0.98]] as Pt[]).entries()) {
        const col = CLOTHS[(i * 2 + 1) % CLOTHS.length]
        // Round shields leaning on the bars: bowls of wood, from behind only planks and a grip.
        S.tube([u, v, -0.06 - (i === 2 ? 0.08 : 0)], [u, v, -0.12 - (i === 2 ? 0.08 : 0)], 0.33, 0.35, '#8a5a30', {
          plain: true,
          end: '#8a5a30',
          onEnd: (k, front) => {
            if (!front) return k.rect(-0.03, 0.03, -0.1, 0.1, '#5a3a20', 0.5)
            k.oval(0, 0, 0.29, 0.29, col, 0.6)
            if (i % 2) k.rect(-0.05, 0.05, -0.29, 0.29, '#efe2c4', 0.3)
            else k.shape([[-0.28, 0], [0, 0.1], [0.28, 0], [0, -0.1]], '#e8b83a', 0.3)
            k.oval(0, 0, 0.08, 0.08, '#b8c0c4', 0.6)
          }
        })
      }
      return
    }
    const steel = '#c4ccd0'
    const blade = (u: number, long: number): void =>
      flat((k) => {
        k.shape([[u - 0.035, 1.36], [u + 0.035, 1.36], [u + 0.03, 1.36 - long], [u, 1.28 - long], [u - 0.03, 1.36 - long]], steel, 0.6)
        k.ln([[u, 1.34], [u, 1.4 - long]], '#8e979c', 0.012)
        k.rect(u - 0.12, u + 0.12, 1.35, 1.4, '#b88a34', 0.6)
        k.rect(u - 0.022, u + 0.022, 1.4, 1.6, '#5a2a20', 0.5)
        k.oval(u, 1.63, 0.035, 0.035, '#b88a34', 0.5)
      })
    // Leaning a little: their feet stand out in front of the bars.
    const shaft = (u: number, top: number, head: 'spear' | 'axe' | 'halberd' | 'mace'): void => {
      const n = 0.02 + (u + 0.7) * 0.01
      S.beam([u, 0.06, -0.24], [u + 0.02, top, -n], 0.035, '#8e6438', 0.5, 1)
      const at: P3 = [u, top, -n]
      if (head === 'mace') return S.put(at, (k) => k.oval(0, 0.02, 0.085, 0.1, '#8a9096', 0.7), 2)
      S.panel(-n, (k) => {
        if (head === 'spear') return k.shape([[u - 0.05, top], [u + 0.09, top], [u + 0.02, top + 0.28]], steel, 0.6)
        k.shape([[u, top - 0.28], [u + 0.2, top - 0.34], [u + 0.25, top - 0.12], [u + 0.2, top + 0.04], [u, top - 0.08]], steel, 0.6)
        if (head === 'halberd') k.shape([[u - 0.03, top], [u + 0.07, top], [u + 0.02, top + 0.24]], steel, 0.6)
      }, at, 2)
    }
    if (/spear|pike|pole/.test(said)) for (const [i, u] of [-0.6, -0.36, -0.1, 0.16, 0.42, 0.62].entries()) shaft(u, 2.02 + (i % 3) * 0.05, i === 2 ? 'halberd' : 'spear')
    else {
      shaft(-0.62, 1.95, 'spear')
      blade(-0.38, 0.92)
      shaft(-0.16, 1.8, 'axe')
      blade(0.2, 0.86)
      shaft(0.44, 1.62, 'mace')
      shaft(0.62, 1.96, 'halberd')
    }
    bar(1.18)
  },

  dummy(S, { p }) {
    const kind = /post|pell|stake/.test(p.style ?? '') ? 'post' : /target|butt|archer/.test(p.style ?? '') ? 'target' : 'straw'
    const wood = '#6e4a2a'
    const straw = p.color ?? '#cfa95a'
    const rope = '#8a6a3c'
    if (kind === 'post') {
      S.beam([-0.42, 0.05, 0], [0.42, 0.05, 0], 0.1, wood)
      S.beam([0, 0.05, -0.42], [0, 0.05, 0.42], 0.1, wood)
      S.layer = 1
      S.tube([0, 0, 0], [0, 1.75, 0], 0.14, 0.13, wood, { hoops: [0.43, 0.57, 0.71, 0.86].map((t) => [t, 0.05, rope]), staves: 7, end: '#a87c4c' })
      for (const [a, v] of [[0.3, 0.6], [2.2, 0.45], [4, 1.63], [5.2, 0.9], [1.2, 1.1]]) S.mark([Math.sin(a) * 0.14, v, -Math.cos(a) * 0.14], [Math.sin(a), 0, -Math.cos(a)], (k) => k.ln([[-0.05, 0], [0.05, 0.06]], shade(wood, 0.5), 0.025), 2)
      return
    }
    if (kind === 'target') {
      S.beam([0, 0, 0.42], [0, 1.5, 0.08], 0.07, shade(wood, 0.8))
      for (const u of [-1, 1]) S.beam([u * 0.5, 0, -0.1], [u * 0.2, 1.65, 0.08], 0.07, wood)
      // A thick round of straw, painted on one side.
      S.layer = 1
      S.tube([0, 1.02, -0.1], [0, 1.04, 0.08], 0.6, 0.6, straw, {
        plain: true,
        end: straw,
        onEnd: (k, back) => {
          if (back) return void [0.45, 0.3, 0.15].forEach((r) => k.oval(0, 0, r, r, 'none', 0.4))
          for (const [rad, col] of [[0.5, '#e8e0cc'], [0.36, '#3e5a78'], [0.23, '#a83a2c'], [0.09, '#e0b848']] as const) k.oval(0, 0, rad, rad, col, 0.5)
        }
      })
      return
    }
    S.beam([-0.4, 0.05, 0], [0.4, 0.05, 0], 0.1, wood)
    S.beam([0, 0.05, -0.36], [0, 0.05, 0.36], 0.1, wood)
    S.beam([0, 0, 0], [0, 1.5, 0], 0.11, wood)
    S.layer = 1
    S.beam([-0.6, 1.32, 0], [0.6, 1.32, 0], 0.08, wood)
    const wisps = (at: P3, out: number): void =>
      S.put(at, (k) => {
        for (let i = 0; i < 5; i++) {
          const a = out + (i / 4 - 0.5) * 1.1
          k.ln([[0, 0], [Math.cos(a) * 0.17, Math.sin(a) * 0.17]], shade(straw, 0.85 + (i % 2) * 0.2), 0.025)
        }
      })
    // Sleeves of straw on the crossbar, a stuffed body roped at the waist, and a sack for a head.
    const e = Math.sign(S.axes[0][0]) || 1
    for (const u of [-1, 1]) {
      wisps([u * 0.52, 1.32, 0], u * e > 0 ? 0 : PI)
      S.tube([u * 0.16, 1.3, 0], [u * 0.54, 1.32, 0], 0.13, 0.095, straw, { end: shade(straw, 0.8) })
    }
    S.layer = 2
    for (const u of [-0.1, 0.1]) wisps([u, 0.72, 0], -PI / 2)
    S.turned(0, 0, [[0.27, 0.68], [0.24, 1.03], [0.28, 1.3], [0.2, 1.45]], straw, { flat: 0.75, top: straw, lines: [[1.03, rope, 0.06]] })
    S.put([0, 0, 0], (k) => {
      for (const u of [-0.14, 0, 0.13]) k.ln([[u, 1.38], [u * 0.9, 1.08]], shade(straw, 0.72), 0.014)
      for (const u of [-0.12, 0.02, 0.14]) k.ln([[u, 0.98], [u * 1.1, 0.75]], shade(straw, 0.72), 0.014)
    }, 2.5)
    S.layer = 3
    const cloth = p.color2 ?? '#c4ae82'
    S.turned(0, 0, [[0.06, 1.44], [0.16, 1.58], [0.17, 1.76], [0.08, 1.92]], cloth, { top: cloth, lines: [[1.48, rope, 0.045]] })
    // Its front has a face of two stitches and a painted heart.
    S.mark([0, 1.7, -0.17], [0, 0, -1], (k) => {
      for (const u of [-0.06, 0.06]) {
        k.ln([[u - 0.02, -0.02], [u + 0.02, 0.02]], '#4a3420', 0.016)
        k.ln([[u - 0.02, 0.02], [u + 0.02, -0.02]], '#4a3420', 0.016)
      }
    }, 4)
    S.mark([0.06, 1.24, -0.21], [0, 0, -1], (k) => k.oval(0, 0, 0.06, 0.06, '#a83a2c', 0.4), 4)
  },

  anchor(S, { p }) {
    const rope = '#c0a068'
    for (const [i, r] of [0.3, 0.29, 0.27].entries()) {
      S.layer = i
      S.tube([0.6, i * 0.075, 0], [0.6, i * 0.075 + 0.1, 0], r, r, shade(rope, 0.88 + i * 0.09), { plain: true, end: shade(rope, 1.02), onEnd: (k) => k.oval(0, 0, 0.13, 0.13, '#5a4428', 0.4) })
    }
    S.layer = 4
    const col = p.color ?? '#5a5e64'
    S.panel(-0.02, (k) => anchor(k.sub(-0.08, 0.52, 1.35, 0.32), col), [-0.08, 0.5, -0.02])
    // Its stock lies across the hook.
    S.rod([[-0.18, 0.78, -0.3], [-0.18, 0.78, 0.3]], '#6a4a2c', 0.07)
    S.rod([[0.4, 0.24, 0], [0.2, 0.3, 0], [0.02, 0.95, 0], [0.12, 1.2, 0]], rope, 0.045)
  },

  lantern(S, it, s, style) {
    const { p } = it
    if (s.kind === 'room') return
    if (landOf(p.style)) return eastLamp(S, it, s, style)
    const lit = p.lit ?? S.c.time !== 'day'
    const iron = '#2a2018'
    const glass = lit ? '#ffd98a' : '#8a8a78'
    S.box(-0.13, 0.13, 0, 0.18, -0.13, 0.13, shade(iron, 1.3), { thin: 0.6 })
    S.beam([0, 0.1, 0], [0, 3.1, 0], 0.11, iron)
    S.beam([-0.3, 2.85, 0], [0.3, 2.85, 0], 0.045, iron, 0.6)
    S.layer = 1
    // Four panes that widen upward, under a small peaked roof.
    const ring = (h: number, v: number): P3[] => [[-h, v, -h], [h, v, -h], [h, v, h], [-h, v, h]]
    const [lo, hi] = [ring(0.13, 3.1), ring(0.19, 3.58)]
    const ways: P3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]
    S.add([0, 3.3, 0], () => {
      for (let i = 0; i < 4; i++) if (S.sees(ways[i], lo[i])) S.sheetNow([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], glass, 0.9, { snow: false, lit: lit ? 1.05 : 1 })
      if (!lit) return
      const q = S.here([0, 0, 0])
      light(S.c, ...q.m(0, 3.35), 2.4 * q.k, 0.95)
      light(S.c, ...q.m(0, 0), 2 * q.k, 0.6)
    })
    S.layer = 2
    S.gable(-0.24, 0.24, -0.24, 0.24, 3.57, 0.24, iron, { hip: 0.24, rows: 0 })
  },

  crystal(S, { p }, _s, style) {
    const col = p.color ?? '#56c8e0'
    const pale = mix(col, '#ffffff', 0.38)
    const on = p.lit !== false
    /** A six-sided shard from its foot toward its tip. */
    const shard = (a: P3, b: P3, r: number, up = 0.72, turn = 0): void =>
      S.add([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], () => {
        const mid: P3 = [a[0] + (b[0] - a[0]) * up, a[1] + (b[1] - a[1]) * up, a[2] + (b[2] - a[2]) * up]
        const ring = (o: P3, k: number): P3[] => Array.from({ length: 6 }, (_, i): P3 => [o[0] + Math.cos(turn + (i * PI) / 3) * r * k, o[1], o[2] + Math.sin(turn + (i * PI) / 3) * r * k])
        const [lo, hi] = [ring(a, a[1] > 0.5 && up < 0.5 ? 0.05 : 0.9), ring(mid, 1)]
        for (let i = 0; i < 6; i++) {
          const w = turn + ((i + 0.5) * PI) / 3
          const n: P3 = [Math.cos(w), 0, Math.sin(w)]
          if (!S.sees(n, hi[i])) continue
          const own = i % 2 ? col : pale
          S.sheetNow([lo[i], lo[(i + 1) % 6], hi[(i + 1) % 6], hi[i]], own, 0.45, { snow: false })
          S.sheetNow([hi[i], hi[(i + 1) % 6], b], mix(own, '#ffffff', 0.25), 0.45, { snow: false })
        }
      })
    if (style === 'lamp') {
      const post = '#2c2a34'
      S.box(-0.16, 0.16, 0, 0.14, -0.16, 0.16, '#4a4856')
      S.beam([0, 0.1, 0], [0, 2.75, 0], 0.09, post)
      S.layer = 1
      shard([0, 2.78, 0], [0, 3.42, 0], 0.11, 0.7)
      round(3, 0.2, (_i, u, w) => S.rod([[0, 2.72, 0], [u, 2.82, w], [u * 1.05, 3.08, w * 1.05]], post, 0.035, S.sees([u, 0, w], [u, 3, w]) ? 2 : 0.5))
      if (on)
        S.put([0, 0, 0], (q) => {
          light(q.c, ...q.m(0, 3.05), 2.7 * q.k, 0.95, col)
          light(q.c, ...q.m(0, 0), 2 * q.k, 0.5, col)
        })
      return
    }
    if (style === 'floating') {
      S.box(-0.42, 0.42, 0, 0.2, -0.42, 0.42, '#8a8490')
      S.layer = 1
      S.box(-0.32, 0.32, 0.2, 0.36, -0.32, 0.32, '#9a94a2', { onTop: (k) => k.oval(0, 0, 0.22, 0.22, mix(col, '#ffffff', 0.4), 0.5) })
      S.layer = 2
      S.put([0, 0.4, 0], (k) => k.dark([[-0.18, 0], [0.18, 0], [0.3, 0.8], [-0.3, 0.8]], 0.2, col))
      S.layer = 3
      shard([0, 0.98, 0], [0, 2.3, 0], 0.27, 0.4)
      for (const [u, v, w] of [[-0.44, 1.35, 0.1], [0.42, 1.75, -0.12], [0.3, 1.12, 0.3]] as P3[]) S.put([u, v, w], (k) => k.shape([[0, -0.09], [0.05, 0], [0, 0.12], [-0.05, 0]], mix(col, '#ffffff', 0.3), 0.5))
      if (on) S.put([0, 1.6, 0], (q) => light(q.c, ...q.m(0, 0), 3.4 * q.k, 0.95, col))
      return
    }
    S.turned(0, 0, [[0.54, 0], [0.42, 0.1], [0.2, 0.15]], '#7a7480', { flat: 0.7, plain: true, top: '#7a7480' })
    S.layer = 1
    shard([-0.2, 0.02, 0.06], [-0.44, 0.72, 0.12], 0.12)
    shard([0.24, 0.02, 0.04], [0.48, 0.58, 0.1], 0.11, 0.72, 0.5)
    shard([0.02, 0.02, 0.02], [0.07, 1.22, -0.02], 0.17, 0.72, 0.2)
    shard([-0.1, 0, -0.16], [-0.18, 0.52, -0.3], 0.1, 0.72, 0.8)
    shard([0.16, 0, -0.18], [0.24, 0.42, -0.28], 0.09, 0.72, 0.3)
    shard([0.05, 0, 0.24], [0, 0.6, 0.36], 0.1)
    if (on) S.put([0, 0.5, 0], (q) => light(q.c, ...q.m(0, 0), 3 * q.k, 0.9, col))
  }
}
export { ROPE, STONE, round }
