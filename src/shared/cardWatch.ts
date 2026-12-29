import { light, shade, type Pt } from './cardDraw'
import { hull } from './cardGround'
import { sunSide } from './cardRich'
import { arc, planks } from './cardCityDraw'
import { landOf } from './cardEast'
import { eastGate } from './cardEastYard'
import { boards, dusky, type Build } from './cardFurniture'
import { archway, ladder } from './cardGreat'
import { type Kit } from './cardKit'
import type { P3, Solid } from './cardSolid'
import type { Item, Setting } from './cardTypes'
import { lamp } from './cardWares'
import { stones } from './cardYard'
import type { CardPart } from './places'

/**
 * The watch and its gate (2026-12-25), from any side: a guard house on its own, a guard room or a round turret built
 * against a gatehouse, a guard room on top of one, and the gatehouse itself. `cardGate.ts` says which goes where.
 */

const PI = Math.PI
const STONE = '#a49a88'
const IRON = '#2a2624'
const OAK = '#5a3a22'
type Side = 'front' | 'back' | 'left' | 'right'

/** What a guard house or a gatehouse is built of. */
interface Look {
  wall: string
  roof: string
  shield: string
  lit: boolean
}
const lookOf = (S: Solid, p: CardPart, s?: Setting, wall?: string): Look => ({
  wall: p.color ?? wall ?? (s?.look.houses === 'brick' ? '#a4553c' : STONE),
  roof: p.color2 ?? s?.look.roofs[0] ?? '#6e5640',
  shield: p.color2 ?? '#a83428',
  lit: p.lit ?? dusky(S)
})

// ---------------------------------------------------------------- what is on their walls

/** Larger blocks up both edges of a wall. */
const quoins = (k: Kit, half: number, high: number, col: string): void => {
  for (const u of [-half, half - 0.24]) for (let v = 0; v < high - 0.1; v += 0.44) k.rect(u, u + 0.24, v, Math.min(high, v + 0.22), shade(col, 1.14), 0.5)
}
/** A small window with bars. */
function barred(k: Kit, u: number, { wall, lit }: Look, v = 1.12): void {
  k.rect(u - 0.35, u + 0.35, v - 0.07, v + 0.66, shade(wall, 0.72), 0.6)
  k.rect(u - 0.27, u + 0.27, v, v + 0.58, lit ? '#ffcf6a' : '#2c3444', 0.6)
  for (const x of [-0.14, 0, 0.14]) k.ln([[u + x, v], [u + x, v + 0.58]], IRON, 0.03)
  if (lit) light(k.c, ...k.m(u, v + 0.28), 1.9 * k.k, 0.55)
}
/** A stout door under a round head, with the watch's shield over it. */
function door(k: Kit, u: number, { wall, shield }: Look, over = 2.08): void {
  k.shape(archway(u, 0.45, 0, 1.75, 0.32), shade(wall, 0.72))
  k.shape(archway(u, 0.35, 0, 1.72, 0.24), OAK)
  planks(k, u - 0.35, u + 0.35, 0, 1.8, OAK, 0.175)
  for (const v of [0.42, 1.4]) k.ln([[u - 0.33, v], [u + 0.23, v]], IRON, 0.05)
  k.shape([[u - 0.2, over + 0.42], [u + 0.2, over + 0.42], [u + 0.19, over + 0.18], [u, over], [u - 0.19, over + 0.18]], shield, 0.7)
  k.ln([[u, over + 0.38], [u, over + 0.06]], '#e0b448', 0.05)
}
const slit = (k: Kit, u: number, v: number, col: string): void => {
  k.rect(u - 0.13, u + 0.13, v - 0.08, v + 0.86, shade(col, 0.8), 0.5)
  k.rect(u - 0.05, u + 0.05, v, v + 0.78, '#1e1610', 0.3)
}
/** A lamp on an iron arm, standing out from a wall that looks along `n`. */
function wallLamp(S: Solid, [u, v, w]: P3, [nu, nw]: [number, number], lit: boolean): void {
  if (!S.sees([nu, 0, nw], [u, v, w])) return
  const [a, b] = [u + nu * 0.22, w + nw * 0.22]
  S.rod([[u, v, w], [a, v, b], [a, v - 0.14, b]], IRON, 0.03)
  S.put([a, v - 0.44, b], (k) => lamp(k.sub(0, 0, 1.1), lit))
}
/** Spears leaning by the door. */
function spears(S: Solid, at: number, w: number): void {
  for (const [i, u] of [at, at + 0.16, at + 0.38].entries()) {
    S.beam([u + 0.16 - i * 0.2, 0, w - 0.3], [u - 0.1, 2.3 + i * 0.05, w - 0.03], 0.035, '#7a5632', 0.5)
    S.put([u - 0.1, 2.3 + i * 0.05, w - 0.03], (k) => k.shape([[-0.04, -0.02], [0.04, -0.02], [0, 0.22]], '#c8d0d4', 0.5))
  }
}

// ---------------------------------------------------------------- guard houses

/** A painted box just big enough for one. */
function sentryBox(S: Solid, p: CardPart): void {
  const [a, b] = [p.color ?? '#a83428', p.color2 ?? '#ece2c8']
  const w = 0.55
  S.box(-w, w, 0, 2.15, -0.5, 0.5, a, {
    on: (k, half, _h, side) => {
      for (let i = 1; i < 7; i += 2) k.shape(([[-half, i * 0.307], [0, i * 0.307 + 0.16], [half, i * 0.307], [half, i * 0.307 + 0.307], [0, i * 0.307 + 0.467], [-half, i * 0.307 + 0.307]] as Pt[]).map(([u, v]): Pt => [u, Math.min(2.15, v)]), b, 0.5)
      if (side === 'front') k.shape(archway(0, 0.32, 0, 1.7, 0.24), '#241812')
      else if (side !== 'back') k.oval(0, 1.55, 0.12, 0.12, '#241812', 0.7)
    }
  })
  S.layer = 1
  S.gable(-0.7, 0.7, -0.65, 0.65, 2.12, 0.6, '#4a4a56', { hip: 0.7, rows: 3 })
  return S.put([0, 2.74, 0], (k) => k.oval(0, 0, 0.07, 0.07, '#d8b04a', 0.6), 2)
}

/** A platform on tall legs, with a rail, a roof and a ladder. */
function lookout(S: Solid, p: CardPart, { lit, roof }: Look): void {
  const wood = p.color ?? '#6e4a2c'
  const [y0, y1, h] = [3.7, 5.35, 1.05]
  for (const u of [-1, 1]) for (const w of [-1, 1]) S.beam([u * h * 1.15, 0, w * h * 1.12], [u * h, y0, w * h], 0.17, shade(wood, 0.95))
  for (const w of [-1.1, 1.1]) {
    S.beam([-1.12, 0.5, w], [1.06, 2.5, w * 0.97], 0.1, shade(wood, 0.88))
    S.beam([1.12, 0.5, w], [-1.06, 2.5, w * 0.97], 0.1, shade(wood, 0.88))
    S.beam([w, 0.5, -1.12], [w * 0.97, 2.5, 1.06], 0.1, shade(wood, 0.8))
    S.beam([-1.12, 2.55, w * 0.96], [1.12, 2.55, w * 0.96], 0.12, wood)
    S.beam([w * 0.96, 2.55, -1.12], [w * 0.96, 2.55, 1.12], 0.12, wood)
  }
  ladder(S, 0, [0, -1.45], [y0, -1.12], '#8e6640')
  S.layer = 1
  S.box(-1.3, 1.3, y0, y0 + 0.14, -1.3, 1.3, shade(wood, 1.1))
  S.layer = 2
  for (const u of [-h, h]) for (const w of [-h, h]) S.beam([u, y0 + 0.1, w], [u, y1, w], 0.15, wood)
  if (lit) S.put([0, y0 + 1.2, 0], (k) => lamp(k.sub(0, 0, 1.5), true))
  S.box(-1.22, 1.22, y0 + 0.14, y0 + 0.9, -1.22, 1.22, shade(wood, 0.98), { on: boards(wood, 0.28), top: shade(wood, 1.12) })
  S.layer = 3
    return S.gable(-1.6, 1.6, -1.55, 1.55, y1, 1.05, roof, { hip: 1.6, rows: 4 })
}

/** A squat stone house on its own under a hipped roof. */
function guardPost(S: Solid, look: Look): void {
  const [w, d] = [1.55, 1.25]
  S.box(-w, w, 0, 2.55, -d, d, look.wall, {
    on: (k, half, high, side) => {
      stones(look.wall)(k, half, high)
      quoins(k, half, high, look.wall)
      if (side === 'back') return
      if (side !== 'front') return barred(k, 0, look)
      door(k, -0.57, look)
      barred(k, 0.77, look)
    }
  })
  S.layer = 1
  wallLamp(S, [0.14, 2.1, -d], [0, -1], look.lit)
  if (S.sees([0, 0, -1], [0, 1, -d])) spears(S, 1.24, -d)
  S.layer = 2
  S.gable(-w - 0.28, w + 0.28, -d - 0.3, d + 0.3, 2.55, 1.35, look.roof, { hip: 0.85, rows: 5 })
}

/** Half as wide and half as deep as a guard room, and how high it is before and behind. */
export const ROOM = { w: 1.4, d: 1.05, low: 2.35, high: 3.75 }

/**
 * A guard room built against something: its back is to that wall, and its one roof slopes down from there. `way` is the
 * side its door is on: its long front, or an end when it stands along the way in.
 */
function guardRoom(S: Solid, look: Look, way: 'front' | 'left' | 'right' = 'front'): void {
  const { w, d, low, high } = ROOM
  const { wall, roof, lit } = look
  const sides: [Side, P3, P3, P3, Pt[], number][] = [
    ['back', [0, 0, 1], [0, 0, d], [-1, 0, 0], [[-w, 0], [w, 0], [w, high], [-w, high]], w],
    ['left', [-1, 0, 0], [-w, 0, 0], [0, 0, -1], [[-d, 0], [d, 0], [d, low], [-d, high]], d],
    ['right', [1, 0, 0], [w, 0, 0], [0, 0, 1], [[-d, 0], [d, 0], [d, high], [-d, low]], d],
    ['front', [0, 0, -1], [0, 0, -d], [1, 0, 0], [[-w, 0], [w, 0], [w, low], [-w, low]], w]
  ]
  S.add([0, 1.2, 0], () => {
    for (const [name, n, foot, along, pts, half] of sides) {
      if (!S.sees(n, foot)) continue
      const k = S.face(foot, along, [0, 1, 0], n)
      k.shape(pts, wall)
      if (name === 'back') stones(wall)(k, half, high)
      else stones(wall)(k, half, low)
      // Its ends go on up under the slope.
      if (name === 'left' || name === 'right') {
        const e = name === 'left' ? -1 : 1
        for (let v = low; v < high - 0.1; v += 0.28) k.ln([[e * d, v], [e * (-d + (2 * d * (v - low)) / (high - low)), v]], shade(wall, 0.72), 0.014)
      }
      quoins(k, half, low, wall)
      if (name === 'back') continue
      if (name === way) {
        door(k, name === 'front' ? -0.52 : 0, look, 1.98 + (name === 'front' ? 0 : 0.12))
        if (name === 'front') barred(k, 0.68, look)
      } else if (name === 'front') for (const u of [-0.68, 0.68]) barred(k, u, look)
      else barred(k, 0, look)
    }
  })
  const [o, f] = [0.2, 0.36]
  const drop = ((high - low) / (2 * d)) * f
  const at = (u: number, t: number, up = 0.06): P3 => [u, low - drop + (high - low + drop) * t + up, -d - f + (2 * d + f) * t]
  const [a, b, c2, d2] = [at(-w - o, 0), at(w + o, 0), at(w + o, 1), at(-w - o, 1)]
  // From behind only its edges show, past the walls.
  const over = S.sees([0, 2 * d, -(high - low)], a)
  S.layer = over ? 2 : -1
  S.add([0, 3, 0], () => {
    S.sheetNow([a, b, c2, d2], over ? roof : shade(roof, 0.5), 0.8, { snow: over })
    if (over && !S.c.snow)
      for (let r = 0; r < 6; r++) {
        if (r) S.lineNow([at(-w - o, r / 6, 0.07), at(w + o, r / 6, 0.07)], shade(roof, 0.62), 0.02)
        for (let i = 0; i < 14; i++) {
          const u = -w - o + ((i + (r % 2 ? 0.5 : 0.1)) / 14) * 2 * (w + o)
          S.lineNow([at(u, r / 6, 0.07), at(u, (r + 0.92) / 6, 0.07)], shade(roof, 0.72), 0.012)
        }
      }
    S.beamNow(at(-w - o, 0, -0.02), at(w + o, 0, -0.02), 0.1, OAK, 0.6)
  })
  // Its chimney comes up through the roof at the back, by the wall it leans on.
  S.layer = over ? 3 : -2
  const e = way === 'right' ? -1 : 1
  S.box(e * w * 0.62 - 0.22, e * w * 0.62 + 0.22, high - 0.5, high + 0.75, d - 0.44, d - 0.06, shade(wall, 0.94), { on: stones(shade(wall, 0.94)), thin: 0.7, sits: true })
  S.layer = 3
  if (way === 'front') {
    wallLamp(S, [0.08, 2, -d], [0, -1], lit)
    if (S.sees([0, 0, -1], [0, 1, -d])) spears(S, 1.12, -d)
  } else wallLamp(S, [(way === 'left' ? -1 : 1) * w, 2.05, 0.62], [way === 'left' ? -1 : 1, 0], lit)
}

/** A round turret with a pointed roof, half in the wall behind it. `tall` is where its roof begins. */
function guardTurret(S: Solid, look: Look, tall = 5.2, open = true): void {
  const { wall, roof, lit } = look
  const r = 1.2
  S.tube([0, 0, 0], [0, tall, 0], r, r, wall, { hoops: [[0.02, 0.24, shade(wall, 0.86)], [0.56, 0.16, shade(wall, 1.1)], [0.97, 0.22, shade(wall, 1.1)]] })
  S.layer = 1
  // Its blocks, all round.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * PI
    S.mark([Math.sin(a) * r, 0, -Math.cos(a) * r], [Math.sin(a), 0, -Math.cos(a)], (k) => {
      for (let v = 0.34, row = 0; v < tall - 0.3; v += 0.34, row++) {
        k.ln([[-0.24, v], [0.24, v]], shade(wall, 0.76), 0.014)
        if ((row + i) % 2) k.ln([[0, v - 0.34], [0, v]], shade(wall, 0.78), 0.012)
      }
    })
  }
  S.layer = 2
  if (open) S.mark([0, 0, -r], [0, 0, -1], (k) => door(k, 0, look))
  for (const [a, v] of [[-0.95, 1.5], [0.95, 1.5], [0, 3.35], [-1.6, 3.5], [1.6, 3.5]]) S.mark([Math.sin(a) * r, 0, -Math.cos(a) * r], [Math.sin(a), 0, -Math.cos(a)], (k) => (v > 3 && lit ? barred(k, 0, look, v) : slit(k, 0, v, wall)))
  if (open) wallLamp(S, [0.66, 2.1, -1], [0.55, -0.83], lit)
  // From below its roof is behind the wall that carries it, and the shade under its eaves shows.
  const below = S.sees([0, -1, 0], [0, tall, 0])
  S.layer = below ? -1 : 3
  S.add([0, tall + 1, 0], () => {
    const [eave, foot, tip] = [r + 0.32, tall - 0.12, tall + 2.5]
    const ring = (t: number): P3[] => Array.from({ length: 32 }, (_, i): P3 => [Math.sin((i / 32) * 2 * PI) * eave * (1 - t), foot + (tip - foot) * t, -Math.cos((i / 32) * 2 * PI) * eave * (1 - t)])
    const own = S.c.snow ? '#e9edf5' : roof
    const k = S.here([0, 0, 0])
    const flat = (pts: P3[]): Pt[] => {
      const [[x0, y0]] = [k.m(0, 0)]
      return pts.map((p) => S.at(p)).map(([x, y]): Pt => [(x - x0) / k.k, (y0 - y) / k.k])
    }
    k.shape(hull(flat([...ring(0), [0, tip, 0]])), own)
    // Dark on the side away from the sun.
    const s = -sunSide(S.c)
    const across = flat(ring(0))
    const edge = across.reduce((m, q) => (q[0] * s > m[0] * s ? q : m))
    const [top] = flat([[0, tip, 0]])
    k.dark([edge, top, [edge[0] * 0.3 + top[0] * 0.7, edge[1]]], 0.16)
    if (!S.c.snow)
      for (const t of [0.16, 0.34, 0.52, 0.7]) {
        const pts = ring(t)
        const seen = pts.map((p) => S.sees([p[0], (eave * eave) / (tip - foot), p[2]], p))
        const from = seen.findIndex((x, i) => x && !seen[(i + 31) % 32])
        const n = seen.filter(Boolean).length
        if (from >= 0) S.lineNow(Array.from({ length: n }, (_, i) => pts[(from + i) % 32]), shade(roof, 0.66), 0.022)
      }
    if (below) S.sheetNow(ring(0), shade(roof, 0.42), 0.6, { snow: false })
    S.here([0, tip, 0]).oval(0, 0.04, 0.07, 0.09, '#d8b04a', 0.6)
  })
}

/** The room of the watch on top of a gate: it juts out a little on corbels, with a row of windows and a tiled roof. */
function overGate(S: Solid, look: Look, half: number, w0: number, w1: number, v0: number, timber: boolean): void {
  const { wall, roof, lit } = look
  const [out, tall] = [0.34, 2.35]
  const own = timber ? '#d9c6a2' : shade(wall, 1.06)
  const wood = '#5a3c24'
  const [U, W0, W1] = [half + out, w0 - out, w1 + out]
  const base = S.layer
  // Where it juts out we see under it.
  if (S.sees([0, -1, 0], [0, v0, w0])) {
    const strips: [P3, P3[]][] = [
      [[0, 0, -1], [[-U, v0, W0], [U, v0, W0], [U, v0, w0], [-U, v0, w0]]],
      [[0, 0, 1], [[-U, v0, W1], [U, v0, W1], [U, v0, w1], [-U, v0, w1]]],
      [[-1, 0, 0], [[-U, v0, W0], [-U, v0, W1], [-half, v0, W1], [-half, v0, W0]]],
      [[1, 0, 0], [[U, v0, W0], [U, v0, W1], [half, v0, W1], [half, v0, W0]]]
    ]
    for (const [n, pts] of strips) if (S.sees(n, pts[0])) S.sheet(pts, shade(timber ? wood : wall, 0.62), 0.6, { snow: false })
  }
  for (const side of [-1, 1] as const) {
    const w = side < 0 ? w0 : w1
    if (!S.sees([0, 0, side], [0, v0, w])) continue
    for (let i = 0; i <= Math.round(half * 1.7); i++) {
      const u = -half + 0.12 + ((2 * half - 0.24) * i) / Math.round(half * 1.7)
      S.box(u - 0.11, u + 0.11, v0 - 0.42, v0, Math.min(w, w + side * out), Math.max(w, w + side * out), timber ? wood : shade(wall, 0.86), { thin: 0.6 })
    }
  }
  S.layer = base + 1
  S.box(-U, U, v0, v0 + tall, W0, W1, own, {
    sits: true,
    on: (k, h, high, side) => {
      if (!timber) {
        stones(own)(k, h, high)
        quoins(k, h, high, own)
      }
      const n = Math.max(1, Math.round(h * 0.72))
      const step = (2 * h) / n
      for (let i = 0; i < n; i++) {
        const u = -h + step * (i + 0.5)
        k.rect(u - 0.36, u + 0.36, 0.78, 1.72, timber ? wood : shade(own, 0.72), 0.6)
        k.rect(u - 0.27, u + 0.27, 0.87, 1.64, lit ? '#ffcf6a' : '#2c3444', 0.6)
        k.ln([[u, 0.87], [u, 1.64]], IRON, 0.035)
        k.ln([[u - 0.27, 1.26], [u + 0.27, 1.26]], IRON, 0.035)
        // Shutters, folded back.
        for (const e of [-1, 1]) if (step > 1.7) k.rect(u + e * 0.52 - 0.14, u + e * 0.52 + 0.14, 0.8, 1.7, shade(look.shield, 0.9), 0.6)
        if (lit) light(k.c, ...k.m(u, 1.25), 1.7 * k.k, 0.45)
      }
      if (!timber) return
      for (let i = 0; i <= n; i++) {
        const u = Math.max(-h + 0.09, Math.min(h - 0.09, -h + step * i))
        k.beam([u, 0], [u, high], 0.17, wood, 0.6)
        if (i < n && side !== 'back') for (const e of [0, 1]) k.beam([-h + step * (i + e) + (e ? -0.12 : 0.12), 0.72], [-h + step * (i + e) + (e ? -0.62 : 0.62), 0.12], 0.1, wood, 0.5)
      }
      for (const v of [0.08, 0.74, high - 0.09]) k.beam([-h, v], [h, v], 0.16, wood, 0.6)
    }
  })
  S.layer = base + 2
  S.gable(-U - 0.3, U + 0.3, W0 - 0.34, W1 + 0.34, v0 + tall, 2.1, roof, { hip: Math.min(U * 0.55, 2), rows: 6 })
  // Under the roof's own ridge, so that the further one is behind it.
  S.layer = base + 1.9
  for (const e of [-1, 1]) {
    const u = e * (U + 0.3 - Math.min(U * 0.55, 2))
    S.put([u, v0 + tall + 2.1, (W0 + W1) / 2], (k) => k.oval(0, 0.05, 0.08, 0.13, '#d8b04a', 0.6))
  }
}

// ---------------------------------------------------------------- the gatehouse

/** What stands against a gatehouse, and which side of the gate. */
export interface Guard {
  at: -1 | 1
  kind: 'room' | 'turret' | 'box'
  p: CardPart
}
/** The gatehouse on its own: half as wide, half as deep, and how high its wall and its arch are. */
export const GATE = { half: 2.9, deep: 1.9, high: 6.3, arch: 1.55 }

/** One of the watch's houses where it belongs, seen as it is turned. */
export function guard(S: Solid, g: Guard, wall: string, way: 'front' | 'left' | 'right' = 'front'): void {
  if (g.kind === 'box') return sentryBox(S, g.p)
  const look = lookOf(S, g.p, undefined, wall)
  return g.kind === 'room' ? guardRoom(S, look, way) : guardTurret(S, look, 6.1, false)
}
/** The room on top, for a gate this wide and deep. */
export const roomOnTop = (S: Solid, p: CardPart, wall: string, half: number, w0: number, w1: number, v0: number): void => overGate(S, lookOf(S, p, undefined, wall), half, w0, w1, v0, !/stone|brick|block/.test(p.style ?? ''))

/** A gate through a tower of its own, open right through, with the guard rooms that belong to it. */
export function gatehouse(S: Solid, p: CardPart, o: { guards?: Guard[]; top?: CardPart; wall?: string } = {}): void {
  const { half, deep, arch } = GATE
  const wall = p.color ?? o.wall ?? STONE
  const lit = p.lit ?? dusky(S)
  const land = landOf(p.style)
  if (land) eastGate(S, land, { half, deep, lit, wall: p.color, roof: p.color2 })
  else plainGate(S, p, wall, lit, o.top)
  for (const g of o.guards ?? []) {
    const spot: [P3, number, P3] =
      g.kind === 'room' ? [[g.at * (half + ROOM.d), 0, -deep + ROOM.w], g.at * (PI / 2), [g.at, 0, 0]] : g.kind === 'box' ? [[g.at * (arch + 0.85), 0, -deep - 0.65], 0, [0, 0, -1]] : [[g.at * half, 0, -deep], 0, [g.at, 0, -0.7]]
    const front = g.kind === 'turret' ? S.sees([g.at, 0, 0], [g.at * half, 1, 0]) || S.sees([0, 0, -1], [0, 1, -deep]) : S.sees(spot[2], [g.kind === 'room' ? g.at * half : 0, 1, g.kind === 'room' ? 0 : -deep])
    S.layer = front ? 9 : -1
    S.part(spot[0], spot[1], (G) => guard(G, g, wall, g.at < 0 ? 'right' : 'left'))
  }
}
function plainGate(S: Solid, p: CardPart, wall: string, lit: boolean, top?: CardPart): void {
  const { half, deep, high, arch } = GATE
  S.box(-half, half, 0, high, -deep, deep, wall, {
    on: (k, h, v1, side) => {
      stones(wall, 0.42)(k, h, v1)
      quoins(k, h, v1, wall)
      if (side === 'left' || side === 'right') return slit(k, 0, 3.4, wall)
      k.shape(archway(0, arch + 0.28, 0, 2.6, arch + 0.28), shade(wall, 1.12))
      k.shape(archway(0, arch, 0, 2.6, arch), '#1e1610')
      // The bars of the portcullis, drawn up.
      for (let u = -arch + 0.3; u < arch; u += 0.4) {
        const top = 2.6 + Math.sqrt(arch * arch - u * u)
        k.ln([[u, top], [u, 2.95]], '#6a6a70', 0.07)
      }
      k.ln([[-arch * 0.94, 3.2], [arch * 0.94, 3.2]], '#6a6a70', 0.07)
      for (const u of [-2.3, 2.3]) slit(k, u, 4.1, wall)
      const crest = p.color2 ?? '#a83428'
      k.shape([[-0.42, 5.75], [0.42, 5.75], [0.4, 5.2], [0, 4.78], [-0.4, 5.2]], crest, 0.7)
      k.ln([[0, 5.68], [0, 4.92]], '#e0b448', 0.09)
      if (lit) for (const u of [-2.25, 2.25]) light(k.c, ...k.m(u, 2.4), 2.6 * k.k, 0.6)
    }
  })
  S.layer = 1
  for (const e of [-1, 1]) for (const w of [-1, 1]) wallLamp(S, [e * 2.25, 2.7, w * deep], [0, w], lit)
  if (top) {
    S.layer = 2
    overGate(S, lookOf(S, top, undefined, wall), half, -deep, deep, high, !/stone|brick|block/.test(top.style ?? ''))
  } else {
    // Battlements: those on the sides toward us; the rest are hidden behind them.
    S.layer = 2
    const tooth = (u: number, w: number): void => S.box(u - 0.4, u + 0.4, high, high + 0.75, w - 0.4, w + 0.4, wall, { thin: 0.7 })
    const [nu, nw] = [4, 3]
    const us = Array.from({ length: nu }, (_, i) => -half + 0.4 + ((2 * half - 0.8) * i) / (nu - 1))
    const ws = Array.from({ length: nw }, (_, i) => -deep + 0.4 + ((2 * deep - 0.8) * i) / (nw - 1))
    const seen = new Set<string>()
    const put = (u: number, w: number): void => {
      if (!seen.has(`${u} ${w}`)) tooth(u, w)
      seen.add(`${u} ${w}`)
    }
    for (const w of [-1, 1]) if (S.sees([0, 0, w], [0, high, w * deep])) for (const u of us) put(u, w < 0 ? ws[0] : ws[nw - 1])
    for (const e of [-1, 1]) if (S.sees([e, 0, 0], [e * half, high, 0])) for (const w of ws) put(e < 0 ? us[0] : us[nu - 1], w)
  }
}

export const WATCH_BUILDS: Partial<Record<Item['p']['part'], Build>> = {
  'guard-house'(S, it, s, style) {
    const { p } = it
    const look = lookOf(S, p, s)
    if (style === 'box') return sentryBox(S, p)
    if (style === 'lookout') return lookout(S, p, { ...look, roof: s.look.roofs[0] ?? '#6e5640' })
    if (style === 'room') return guardRoom(S, look, it.door)
    if (style === 'turret') return guardTurret(S, look)
    guardPost(S, look)
  },
  gatehouse: (S, it, s, style) => gatehouse(S, it.p, { guards: it.guards, top: it.top ?? (style === 'guarded' ? { part: 'guard-house', style: it.p.style, color2: it.p.color2 ?? s.look.roofs[0] } : undefined) })
}
