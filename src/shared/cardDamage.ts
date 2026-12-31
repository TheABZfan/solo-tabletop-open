import { K, P, clamp, fade, flat, inkW, line, mix, poly, rng, shade, tint, type Ctx, type Pt, type Wreck } from './cardDraw'
import { along, blaze, burn, embers, soot, type Char, type Lick } from './cardFire'
import { smoke } from './cardFort'
import type { Kit } from './cardKit'
import type { Ruin } from './cardScenery'
import { solid } from './cardSolid'
import { scree } from './cardCommon'
import { hashSeed, type CardArt, type CardPart, type Damage } from './places'
import { workSlope } from './cardWorks'

/**
 * Places that have burnt, are burning or lie in pieces (2026-12-26). `damage` on a whole card or on one part (or the same
 * words in a part's style) says what happened to it. A damaged building is the very building it was before: its own painter draws
 * it, tells where its windows, walls and roofs are (`wreck` on the drawing), and the harm is done to it here. What has
 * fallen in altogether is a shell (`ruinWall` in cardScenery.ts). Things that are not buildings: cardBroken.ts.
 */

// ---------------------------------------------------------------- the words

/** Words in a part's style that say it is damaged, and which way; the first that fits. */
const SAID: [RegExp, Damage][] = [
  [/\b(?:long|old|once|years?|ago)[\s-]+(?:burnt|burned|charred)(?:[\s-]+(?:down|out))?|\b(?:burnt|burned|charred)(?:[\s-]+(?:down|out))?[\s-]+(?:long[\s-]+ago|years[\s-]+ago|and overgrown|long since)/i, 'burnt-long-ago'],
  [/\b(?:burning|on[\s-]fire|ablaze|aflame|in[\s-]flames|blazing|alight)\b/i, 'burning'],
  [/\b(?:burnt|burned|charred|scorched|smou?ldering|blackened|gutted|sooty|singed)(?:[\s-]+(?:down|out))?\b/i, 'burnt'],
  [/\b(?:destroyed|demolished|collapsed|flattened|levelled|wrecked|crushed|in pieces)\b/i, 'destroyed'],
  [/\b(?:damaged|broken|smashed|battered|cracked|shattered|splintered|torn|ransacked|half[\s-]ruined)(?:[\s-]+(?:down|in|up|open))?\b/i, 'damaged'],
  [/\b(?:ruined|ruins|derelict|crumbling|decayed|rotten|rotting)\b/i, 'ruined']
]
/** Fires that are meant to burn, and what fire does nothing to. */
const NEVER = new Set<CardPart['part']>(['sun', 'moon', 'stars', 'clouds', 'hills', 'mountains', 'smoke', 'water', 'road', 'floor', 'ground', 'crowd', 'figure', 'herd', 'pet', 'cave', 'cliff', 'ditch', 'steps', 'portal', 'fire', 'rubble', 'wreckage', 'crater', 'chimney', 'battle-remains', 'broken-wall'])
const FIRES = new Set<CardPart['part']>(['campfire', 'brazier', 'torch', 'candle', 'candelabra', 'hearth', 'forge', 'kiln', 'lantern', 'oven'])

/** The part with its damage read out of its style, so that the rest of the style means what it always did. */
export function readDamage(p: CardPart): CardPart {
  if (NEVER.has(p.part)) return p.damage ? { ...p, damage: undefined } : p
  const said = p.style ? SAID.find(([re]) => re.test(p.style!)) : undefined
  const is = p.damage ?? said?.[1]
  if (!is) return p
  const fits = is === 'burning' && FIRES.has(p.part) ? undefined : is
  const style = said ? p.style!.replace(said[0], ' ').replace(/^[\s,]+|[\s,]+$/g, '').replace(/\s+/g, ' ') : p.style
  return { ...p, damage: fits, style: style || undefined }
}
/** What happened to the whole place. */
export const damageOf = (art: Pick<CardArt, 'damage' | 'ruined'>): Damage | undefined => art.damage ?? (art.ruined ? 'ruined' : undefined)
export const FIERY = new Set<Damage | undefined>(['burning', 'burnt'])

// ---------------------------------------------------------------- what becomes of a building

interface Fate {
  /** Fallen in: how much of its height still stands, from and to. */
  shell?: [number, number]
  roof: Wreck['roof']
  char?: Char
  /** How well it burns: 0 only smokes. */
  fire?: number
  /** Holes knocked through its walls. */
  breaches: number
  /** Ivy and weeds have it. */
  green?: boolean
  boards?: boolean
  smoke?: number
  heap: number
}

/** Houses in one street do not all fare alike: `roll` 0 to 1 picks how this one did. */
export function fateOf(is: Damage, roll: number): Fate {
  switch (is) {
    case 'burning':
      return roll < 0.45
        ? { roof: 'holes', char: 'singed', fire: 1, breaches: 0, smoke: 1.5, heap: 0.3 }
        : roll < 0.75
          ? { roof: 'bare', char: 'black', fire: 1.2, breaches: 0, smoke: 1.9, heap: 0.7 }
          : { roof: 'whole', fire: 0.7, breaches: 0, smoke: 1, heap: 0 }
    case 'burnt':
      return roll < 0.5
        ? { roof: 'bare', char: 'black', breaches: 0, smoke: 0.6, heap: 0.8 }
        : roll < 0.78
          ? { shell: [0.42, 0.9], roof: 'bare', char: 'black', breaches: 0, smoke: 0.45, heap: 1.3 }
          : { roof: 'holes', char: 'singed', breaches: 0, smoke: 0.4, heap: 0.4 }
    case 'burnt-long-ago':
      return roll < 0.55 ? { shell: [0.4, 0.95], roof: 'bare', char: 'faded', breaches: 0, green: true, heap: 0.8 } : { roof: 'bare', char: 'faded', breaches: 0, green: true, heap: 0.7 }
    case 'damaged':
      return roll < 0.6 ? { roof: 'holes', breaches: 2, boards: roll < 0.35, heap: 0.7 } : roll < 0.8 ? { roof: 'bare', breaches: 1, heap: 0.9 } : { roof: 'whole', breaches: 1, boards: true, heap: 0.4 }
    case 'destroyed':
      return roll < 0.5 ? { shell: [0.1, 0.42], roof: 'bare', breaches: 0, heap: 2.4 } : roll < 0.8 ? { shell: [0.16, 0.78], roof: 'bare', breaches: 0, heap: 2 } : { shell: [0.04, 0.2], roof: 'bare', breaches: 0, heap: 3 }
    default:
      return { shell: [0.38, 0.88], roof: 'bare', breaches: 0, green: true, heap: 1 }
  }
}

/** A building's fate and its own random numbers. */
export interface Ravage {
  is: Damage
  fate: Fate
  r: () => number
}
export function ravage(is: Damage | undefined, seed: number, whole = false, holy = false): Ravage | undefined {
  if (!is) return undefined
  const r = rng(seed ^ hashSeed(`harm ${is}`))
  const roll = r()
  // One building singled out by the GM shows plainly what befell it.
  const fate = fateOf(is, whole && (is === 'burning' || is === 'burnt' || is === 'damaged') ? roll * 0.74 : roll)
  // A church is still to be known for one: its walls stand, unless it is destroyed.
  if (holy && fate.shell && is !== 'destroyed') return { is, fate: { ...fate, shell: undefined, breaches: fate.char ? 0 : 3 }, r }
  return { is, fate, r }
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const mid = (pts: Pt[]): Pt => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
const spread = (pts: Pt[]): [number, number, number, number] => [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]

/**
 * One slope of a damaged roof, by its corners (eave left, eave right, ridge right, ridge left). `whole` draws it as it
 * was. Returns false when nothing of it is left but the rafters.
 */
export function wreckSlope(c: Ctx, w: Wreck, q: [Pt, Pt, Pt, Pt], col: string, z: number, whole: () => void): void {
  if (w.work) return workSlope(c, w, q, col, z, whole)
  const at = (u: number, v: number): Pt => lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v)
  const { r } = w
  const k = K(c, z)
  const wide = Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]))
  const tall = Math.max(6, Math.hypot(at(0.5, 1)[0] - at(0.5, 0)[0], at(0.5, 1)[1] - at(0.5, 0)[1]))
  const sw = inkW(c, z)
  const wood = tint(c, w.timber, z)
  const pole = (a: Pt, b: Pt, thick: number, tone = 1): void => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (l < 1) return
    const [nx, ny] = [((a[1] - b[1]) / l) * (thick / 2), ((b[0] - a[0]) / l) * (thick / 2)]
    poly(c, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], shade(wood, tone), z, { sw: sw * 0.45, wobble: 0.3 })
  }
  const thick = Math.max(1.3, 0.13 * k)
  const n = clamp(Math.round(wide / Math.max(5, 0.95 * k)), 3, 12)
  if (w.roof === 'bare') {
    // Rafters against the sky; some broken off, and a rag of the roof still on them here and there.
    // One stretch has fallen in; the rest stands.
    const [g0, g1] = [r() * n * 0.8, 1.2 + r() * n * 0.3]
    const stands = Array.from({ length: n + 1 }, (_, i) => (i > 0 && i < n && i >= g0 && i <= g0 + g1 ? 0.2 + r() * 0.45 : r() < 0.12 ? 0.55 + r() * 0.3 : 1))
    for (let i = 0; i < n; i++) if (stands[i] >= 0.5 && stands[i + 1] >= 0.5 && r() < 0.35) pole(at(i / n, 0.5), at((i + 1) / n, 0.5), thick * 0.5, 0.85)
    stands.forEach((v, i) => pole(at(i / n, -0.02), at(clamp(i / n + (v < 1 ? (r() - 0.5) * 0.04 : 0), 0, 1), v), thick))
    for (let i = 0; i < n; i++) if (stands[i] === 1 && stands[i + 1] === 1) pole(at(i / n, 1), at((i + 1) / n, 1), thick * 1.15, 0.9)
    for (let i = 0; i < n; i++) {
      if (r() > 0.3) continue
      const [u0, u1, v] = [i / n, Math.min(1, (i + 1 + r()) / n), Math.min(stands[i], stands[i + 1]) * (0.25 + r() * 0.3)]
      const m = 5
      poly(c, [at(u0, -0.01), at(u1, -0.01), ...Array.from({ length: m + 1 }, (_, j) => at(u1 + ((u0 - u1) * j) / m, v * (0.5 + r() * 0.6)))], tint(c, mix(col, w.timber, 0.35), z), z, { sw: sw * 0.6 })
    }
    w.vents.push({ a: at(0.06, 0.08), b: at(0.94, 0.08), k })
    return
  }
  whole()
  if (w.roof === 'whole') return
  // Holes: the dark under the roof, its laths across them, tiles hanging on at the edge.
  const holes = wide > tall * 2.4 ? 2 + Math.floor(r() * 2) : 1 + Math.floor(r() * 2)
  for (let h = 0; h < holes; h++) {
    const u = (h + 0.25 + r() * 0.5) / holes
    const v = 0.3 + r() * 0.45
    const [ru, rv] = [clamp((tall * (0.22 + r() * 0.2)) / wide, 0.05, 0.36 / Math.sqrt(holes)), 0.2 + r() * 0.16]
    // Steps of a tile rather than a round hole.
    const rim = Array.from({ length: 13 }, (_, i): [number, number] => {
      const a = (i / 13) * 2 * Math.PI
      const j = 0.72 + r() * 0.5
      return [clamp(u + Math.cos(a) * ru * j, 0.02, 0.98), clamp(v + Math.sin(a) * rv * j, 0.04, 0.97)]
    })
    const edge = rim.map(([a, b]) => at(a, b))
    poly(c, rim.map(([a, b]) => at(clamp(u + (a - u) * 1.14, 0, 1), clamp(v + (b - v) * 1.14, 0, 1))), shade(col, 0.72), z, { sw: sw * 0.5 })
    poly(c, edge, tint(c, c.time === 'night' ? '#0c0b10' : '#1b1512', z), z, { sw: sw * 0.7 })
    const inside = (a: number, b: number): boolean => {
      let on = false
      for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) if (rim[i][1] > b !== rim[j][1] > b && a < ((rim[j][0] - rim[i][0]) * (b - rim[i][1])) / (rim[j][1] - rim[i][1]) + rim[i][0]) on = !on
      return on
    }
    for (let i = 0; i <= n * 1.5; i++) {
      const a = i / (n * 1.5)
      const vs = Array.from({ length: 21 }, (_, j) => j / 20).filter((b) => inside(a, b))
      if (vs.length > 1 && r() < 0.85) pole(at(a, vs[0]), at(a, r() < 0.3 ? vs[Math.floor(vs.length / 2)] : vs[vs.length - 1]), thick * 0.8, 0.95)
    }
    const low = [...rim].sort((a, b) => a[1] - b[1]).slice(0, 3)
    w.vents.push({ a: at(Math.min(...low.map((p) => p[0])), v - rv * 0.55), b: at(Math.max(...low.map((p) => p[0])), v - rv * 0.55), k })
  }
}

/** Draw a building through its own painter and then do it harm. `foot` is where its rubble may lie, `top` where its smoke starts. */
export function ravaged(c: Ctx, g: Ravage, draw: (c: Ctx) => void, o: { foot: [number, number][]; stone: string; top?: [number, number, number]; inFront?: () => void; soft?: number }): void {
  const { r, fate, is } = g
  const lamps = c.lights.length
  // The smoke that rolls out behind it, low and slanting.
  if (is === 'burning' && o.top && r() < 0.8) smoke(c, o.top[0] - 1 + r() * 2, 1 + r() * 2, o.top[2] + 2, { ...smokeOf(is, 1.3, r), lean: 1.8 })
  const drawn = c.out.length
  const wreck: Wreck = { r, roof: fate.roof, timber: fate.char === 'faded' ? '#4a443e' : fate.char ? '#211a17' : '#6a4c32', openings: [], faces: [], vents: [] }
  const q: Ctx = { ...c, wreck }
  draw(q)
  // Nobody is at home: no lamp burns in it.
  c.lights.length = lamps
  const at = c.r
  c.r = r
  if (fate.char) burn(c, drawn, fate.char)
  const licks: Lick[] = []
  const boxes = wreck.openings.map((w) => spread(w.q))
  if (fate.breaches) for (const face of wreck.faces.slice(0, 3)) breach(c, r, face, boxes, fate.breaches)
  for (const w of wreck.openings) opening(c, g, w, licks)
  if (fate.fire) {
    for (const v of wreck.vents) if (r() < 0.92) licks.push(...along(c, v.a, v.b, (fate.roof === 'bare' ? 3.4 : 2.7) * v.k * fate.fire * (0.75 + r() * 0.5), 1.5 * v.k))
    blaze(c, licks, { glow: 1.05 })
  } else if (is === 'burnt') for (const v of wreck.vents.slice(0, 2)) embers(c, (v.a[0] + v.b[0]) / 2, (v.a[1] + v.b[1]) / 2, Math.abs(v.b[0] - v.a[0]) * 0.35, 0.1 * v.k, 7, 0.35)
  if (fate.green) weeds(c, wreck.faces)
  debris(c, o.foot, { col: o.stone, much: fate.heap, char: fate.char, fresh: is === 'burnt' || is === 'burning' })
  if (o.top && fate.smoke) smoke(c, ...o.top, smokeOf(is, fate.smoke, r))
  c.r = at
}
export const smokeOf = (is: Damage, size: number, r: () => number): { col: string; size: number; lean: number } =>
  is === 'burning' ? { col: mix('#2f2926', '#5a504a', r()), size: size * (0.8 + r() * 0.4), lean: 1 } : { col: mix('#77706a', '#a39c94', r()), size: size * (0.8 + r() * 0.4), lean: 1.1 }

/** A hole knocked through a wall: broken stones round it, the dark room behind, a splintered post. */
function breach(c: Ctx, r: () => number, f: Wreck['faces'][number], boxes: [number, number, number, number][], many: number): void {
  const k = K(c, f.z)
  for (let n = 0; n < many; n++) {
    for (let tries = 0; tries < 7; tries++) {
      // Close by, a big one would only be a dark blot at the edge of the picture.
      const near = f.z < 5 ? 0.6 : 1
      const [ru, rv] = [(0.55 + r() * 0.75) * near, (0.5 + r() * 0.7) * near]
      const [u, v] = [ru + 0.2 + r() * Math.max(0, f.long - 2 * ru - 0.4), n === 0 && r() < 0.6 ? rv * 0.8 : 0.9 + r() * Math.max(0.2, f.high - rv - 1.2)]
      const low = v < rv
      const N = 20
      const rim = Array.from({ length: N }, (_, i): [number, number] => {
        const a = (i / N) * 2 * Math.PI
        const j = 0.86 + r() * 0.26 + (i % 2 ? 0.07 : -0.05)
        return [clamp(u + Math.cos(a) * ru * j, 0.05, f.long - 0.05), clamp(v + Math.sin(a) * rv * j, 0, f.high - 0.12)]
      })
      const pts = rim.map(([a, b]) => f.at(a, b))
      const [x0, y0, x1, y1] = spread(pts)
      if (x1 - x0 > 130 || f.long < 2 * ru + 0.4 || boxes.some(([a, b, d, e]) => a < x1 + 2 && d > x0 - 2 && b < y1 + 2 && e > y0 - 2)) continue
      boxes.push([x0, y0, x1, y1])
      const face = tint(c, f.stone, f.z)
      // Bared stone round it where the plaster came off, in lumps of its own.
      const bared = Array.from({ length: 11 }, (_, i): Pt => {
        const a = (i / 11) * 2 * Math.PI
        const j = 1.12 + r() * 0.32
        return f.at(clamp(u + Math.cos(a) * ru * j, 0, f.long), clamp(v + Math.sin(a) * rv * j, 0, f.high))
      })
      poly(c, bared, mix(face, '#a39480', 0.5), f.z, { sw: inkW(c, f.z) * 0.35 })
      poly(c, pts, tint(c, c.time === 'night' ? '#0d0c12' : '#1c1613', f.z), f.z, { sw: inkW(c, f.z) * 0.8 })
      // The thickness of the wall along one side of it.
      flat(c, [...rim.slice(6, 15).map(([a, b]) => f.at(a, b)), ...rim.slice(6, 15).reverse().map(([a, b]) => f.at(a + ru * 0.2, b))], shade(face, 0.55))
      // Joints of the stones round it.
      for (let i = 1; i < N; i += 3) line(c, [f.at(...rim[i]), f.at(clamp(u + (rim[i][0] - u) * 1.14, 0, f.long), clamp(v + (rim[i][1] - v) * 1.14, 0, f.high))], f.z, { sw: inkW(c, f.z) * 0.45 })
      if (r() < 0.6) {
        const s = r() < 0.5 ? -1 : 1
        line(c, [f.at(u - s * ru * 0.75, v - rv * 0.4), f.at(u + s * ru * 0.5, v + rv * 0.55)], f.z, { sw: Math.max(1.4, 0.13 * k), ink: tint(c, '#5a4028', f.z) })
      }
      // Cracks run on from it.
      for (let i = 0; i < 3; i++) {
        const a = r() * 2 * Math.PI
        let p: [number, number] = [u + Math.cos(a) * ru, v + Math.sin(a) * rv]
        const run = [p]
        for (let j = 0; j < 3; j++) run.push((p = [clamp(p[0] + Math.cos(a) * 0.35 + (r() - 0.5) * 0.4, 0, f.long), clamp(p[1] + Math.sin(a) * 0.35 + (r() - 0.5) * 0.4, 0, f.high)]))
        line(c, run.map(([x, y]) => f.at(x, y)), f.z, { sw: inkW(c, f.z) * 0.55 })
      }
      if (low && c.snow) break
      break
    }
  }
}

/** A window or a door after what happened to it. */
function opening(c: Ctx, g: Ravage, { q, door, z }: Wreck['openings'][number], licks: Lick[]): void {
  const { r, is, fate } = g
  const [bl, br, tr, tl] = q
  const wide = Math.hypot(br[0] - bl[0], br[1] - bl[1])
  const high = Math.max(2, (bl[1] + br[1] - tl[1] - tr[1]) / 2)
  const at = (u: number, v: number): Pt => lerp(lerp(bl, br, u), lerp(tl, tr, u), v)
  const sw = inkW(c, z)
  const dark = mix(c.time === 'night' ? '#0c0a0e' : '#17110e', c.haze, fade(c, z) * 0.35)
  const plank = (a: Pt, b: Pt, t: number, col: string): void => line(c, [a, b], z, { sw: Math.max(1.2, t), ink: col })
  const hole = (): void => {
    const rag = (u: number, v: number): Pt => at(u + (r() - 0.5) * 0.12, v + (r() - 0.5) * 0.07)
    poly(c, [at(0, 0), at(0.5, door ? 0 : 0.02), at(1, 0), rag(1, 0.35), rag(0.98, 0.7), rag(1, 1), rag(0.6, 1.02), rag(0.3, 0.98), rag(0, 1), rag(0.02, 0.6)], dark, z, { sw: sw * 0.6 })
  }
  if (wide < 1.4) return
  if (is === 'burning') {
    if (r() > 0.45 + (fate.fire ?? 0) * 0.45) return
    soot(c, tl, tr, high * 1.5, 0.55)
    hole()
    flat(c, [at(0.05, 0.02), at(0.95, 0.02), at(0.9, 0.8), at(0.5, 0.97), at(0.1, 0.75)], '#b83c10')
    flat(c, [at(0.14, 0.02), at(0.86, 0.02), at(0.74, 0.5), at(0.5, 0.74), at(0.24, 0.52)], '#ff9a34')
    // Out of the window and up the wall.
    const n = clamp(Math.round(wide / 13), 2, 5)
    for (let i = 0; i < n; i++) {
      const [x, y] = at((i + 0.5) / n, door ? 0.02 : 0.05)
      const side = 1 - Math.abs((i + 0.5) / n - 0.5)
      licks.push([x, y, (wide / n) * 1.7, high * (door ? 0.95 : 1.4) * (0.55 + r() * 0.6) * side])
    }
    return
  }
  if (is === 'burnt' || is === 'burnt-long-ago') {
    if (is === 'burnt') soot(c, tl, tr, high * (0.9 + r() * 0.8), 0.6)
    else if (r() < 0.6) soot(c, tl, tr, high * (0.7 + r() * 0.6), 0.3)
    hole()
    if (r() < 0.45) plank(at(0.04, r() * 0.5), at(0.96, 0.5 + r() * 0.5), wide * 0.09, tint(c, fate.char === 'faded' ? '#57504a' : '#0f0b0a', z))
    if (door && r() < 0.6) poly(c, [at(0.04, 0.01), at(0.44, 0.03), at(0.4, 0.55 + r() * 0.2), at(0.2, 0.82), at(0.05, 0.6)], tint(c, fate.char === 'faded' ? '#4c4540' : '#2a201b', z), z, { sw: sw * 0.5 })
    if (is === 'burnt' && r() < 0.35) embers(c, ...at(0.5, 0.05), wide * 0.36, high * 0.05, 6, 0.4)
    return
  }
  const roll = r()
  const wood = tint(c, mix('#7a5a3a', '#9a7a52', r()), z)
  if (door) {
    if (roll > 0.75) return
    hole()
    // The door kicked in: one half of it hangs, the other lies on the step.
    if (roll < 0.55) poly(c, [at(0.02, 0.01), at(0.4, -0.02), at(0.5, 0.42), at(0.36, 0.55), at(0.42, 0.92), at(0.06, 0.97)], tint(c, '#5c3e26', z), z, { sw: sw * 0.6 })
    if (fate.boards && roll < 0.4) for (const v of [0.3, 0.55, 0.78]) plank(at(-0.12, v + (r() - 0.5) * 0.14), at(1.12, v + (r() - 0.5) * 0.14), wide * 0.13, shade(wood, 0.85 + r() * 0.3))
    return
  }
  if (roll > 0.82) return
  hole()
  if (fate.boards && roll < 0.42) {
    for (const v of [0.22, 0.5, 0.8]) if (r() < 0.85) plank(at(-0.16, v + (r() - 0.5) * 0.24), at(1.16, v + (r() - 0.5) * 0.24), high * 0.15, shade(wood, 0.85 + r() * 0.3))
    return
  }
  // What is left of the panes, and a bar of the frame.
  const glass = c.time === 'night' ? '#4a5a72' : '#a8bccc'
  for (const [u, v, a, b] of [[0, 0, 0.36, 0.3], [1, 0, 0.7, 0.42], [1, 1, 0.62, 0.72], [0, 1, 0.22, 0.6]]) if (r() < 0.65) flat(c, [at(u, v), at(a, v), at(u + (a - u) * 0.3, b)], tint(c, glass, z), ' opacity="0.8"')
  if (r() < 0.6) plank(at(0.5, 0), at(0.5 + (r() - 0.5) * 0.3, 0.5 + r() * 0.4), wide * 0.07, wood)
  if (r() < 0.35) poly(c, [at(1.02, 0.95), at(1.5, 0.72), at(1.36, -0.2), at(0.96, 0.04)], tint(c, '#5d5a48', z), z, { sw: sw * 0.5 })
}

/** Ivy, grass along the foot and a young tree or two: years have gone by. */
function weeds(c: Ctx, faces: Wreck['faces']): void {
  const leaf = c.snow ? '#7e8c7a' : '#55722e'
  for (const f of faces.slice(0, 3)) {
    const k = K(c, f.z)
    for (const side of [0, 1]) {
      if (c.r() < 0.4) continue
      const u0 = side ? f.long - 0.4 : 0.4
      const climb = Math.min(f.high, 1.5 + c.r() * 4)
      const n = Math.min(60, Math.round(climb * (k > 45 ? 13 : 7)))
      let [d, hi] = ['', '']
      for (let i = 0; i < n; i++) {
        const v = c.r() ** 0.8 * climb
        const [x, y] = f.at(clamp(u0 + (c.r() - 0.5) * (1.7 - v * 0.2), 0.05, f.long - 0.05), v)
        const s = Math.min((0.13 + c.r() * 0.1) * k, 8)
        const one = `M${(x - s).toFixed(1)},${y.toFixed(1)} Q${(x - s * 0.6).toFixed(1)},${(y - s).toFixed(1)} ${(x + s * 0.3).toFixed(1)},${(y - s * 0.7).toFixed(1)} Q${(x + s * 1.1).toFixed(1)},${(y - s * 0.1).toFixed(1)} ${(x + s * 0.3).toFixed(1)},${(y + s * 0.7).toFixed(1)} Q${(x - s * 0.8).toFixed(1)},${(y + s * 0.8).toFixed(1)} ${(x - s).toFixed(1)},${y.toFixed(1)} Z `
        if (c.r() < 0.6) d += one
        else hi += one
      }
      c.out.push(`<path d="${d}" fill="${tint(c, leaf, f.z)}" stroke="${mix('#2c2014', c.haze, 0.3)}" stroke-width="0.6"/><path d="${hi}" fill="${tint(c, shade(leaf, 1.3), f.z)}"/>`)
    }
    const blades: string[] = []
    for (let u = 0.1; u < f.long; u += 0.16 + c.r() * 0.3) {
      const [x, y] = f.at(u, 0)
      const h = (0.18 + c.r() * 0.5) * k
      blades.push(`M${x.toFixed(1)},${(y + 1).toFixed(1)} q${((c.r() - 0.5) * h * 0.3).toFixed(1)},${(-h * 0.6).toFixed(1)} ${((c.r() - 0.5) * h * 0.8).toFixed(1)},${(-h).toFixed(1)}`)
    }
    c.out.push(`<path d="${blades.join(' ')}" fill="none" stroke="${tint(c, c.snow ? '#98a08a' : '#6d8236', f.z)}" stroke-width="${Math.max(0.8, 0.045 * k).toFixed(1)}" stroke-linecap="round"/>`)
  }
}

/** What has come down lies at these spots: stones, tiles and beams, black where it burnt. `much` 1 is a barrow or two. */
export function debris(c: Ctx, spots: [number, number][], o: { col: string; much: number; char?: Char; fresh?: boolean }): void {
  if (o.much <= 0) return
  const stone = o.char === 'black' ? mix(o.col, '#2c2623', 0.55) : o.char === 'faded' ? mix(o.col, '#5a554f', 0.4) : o.col
  const wood = o.char === 'black' || o.char === 'singed' ? '#231b17' : o.char === 'faded' ? '#514a44' : '#74553a'
  for (const [X, z] of [...spots].sort((a, b) => b[1] - a[1])) {
    const k = K(c, z)
    const big = Math.sqrt(o.much)
    if (o.char) {
      const [x, y] = P(c, X, 0, z)
      c.out.push(`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(1 * big * k).toFixed(1)}" ry="${(0.2 * big * k).toFixed(1)}" fill="#120e0c" opacity="${o.char === 'faded' ? 0.2 : 0.4}"${k > 12 ? ` filter="url(#blur1${c.id})"` : ''}/>`)
    }
    const n = Math.round(clamp(3 + o.much * 3.4, 3, 12))
    const beams = c.r() < 0.45 + o.much * 0.2 ? 1 + Math.floor(c.r() * o.much) : 0
    const bar = (): void => {
      const [a, l, t] = [c.r() * Math.PI, 0.6 + c.r() * 1.1 * big, 0.1 + c.r() * 0.07]
      const lift = c.r() < 0.4 ? 0.3 + c.r() * 0.6 : 0.08
      const [p, q] = [P(c, X - (Math.cos(a) * l) / 2, 0.06, Math.max(1.4, z - Math.sin(a) * l * 0.4)), P(c, X + (Math.cos(a) * l) / 2, lift, Math.max(1.4, z + Math.sin(a) * l * 0.4))]
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const [nx, ny] = [((p[1] - q[1]) / d) * t * k * 0.5, ((q[0] - p[0]) / d) * t * k * 0.5]
      poly(c, [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx * 0.4, q[1] - ny * 0.4], [p[0] - nx, p[1] - ny]], tint(c, shade(wood, 0.85 + c.r() * 0.4), z), z, { sw: inkW(c, z) * 0.6 })
    }
    for (let i = 0; i < n; i++) {
      // Higher in the middle of the heap.
      const a = (c.r() - 0.5) * 2
      const [x, y] = P(c, X + a * 0.75 * big, (1 - Math.abs(a)) * 0.22 * (big - 0.8) * c.r() * 2, Math.max(1.3, z + (0.5 - i / n) * 0.35))
      const s = (0.11 + c.r() * 0.2) * k * (0.8 + big * 0.2)
      scree(c, x, y - s * 0.5, s, s * 0.7, tint(c, shade(stone, 0.8 + c.r() * 0.35), z), z)
      if (i === Math.floor(n * 0.6)) for (let b = 0; b < beams; b++) bar()
    }
    if (o.fresh && c.r() < 0.5) {
      const [x, y] = P(c, X, 0.08, z)
      embers(c, x, y, 0.6 * big * k, 0.1 * big * k, 6, 0.3)
    }
  }
}

/** A building that has fallen in: `walls` draws what stands, broken off as the fate says, and the rest lies round it. */
export function fallen(c: Ctx, g: Ravage, walls: (c: Ctx, look: Pick<Ruin, 'low' | 'bare'>) => void, o: { foot: [number, number][]; stone: string; top?: [number, number, number]; chimney?: [number, number, number] }): void {
  const { r, fate, is } = g
  const [from, at] = [c.out.length, c.r]
  c.r = r
  if (o.chimney && !fate.green && r() < 0.4) loneChimney(c, ...o.chimney, o.stone)
  walls(c, { low: fate.shell, bare: !fate.green })
  if (fate.char) burn(c, from, fate.char)
  debris(c, o.foot, { col: mix(o.stone, '#8a8478', 0.6), much: fate.heap, char: fate.char, fresh: is === 'burnt' })
  if (o.top && fate.smoke) smoke(c, ...o.top, smokeOf(is, fate.smoke, r))
  c.r = at
}

/** The chimney is what fire leaves standing: a hearth with its breast, and the stack above it. */
export function loneChimney(c: Ctx, X: number, z: number, high: number, col = '#96806c', o: { hearth?: boolean; soot?: boolean } = {}): void {
  const S = solid(c, X, z, (c.r() - 0.5) * 0.7)
  const stone = mix(col, '#8a7866', 0.5)
  const courses = (k: Kit, half: number, h: number): void => {
    for (let v = 0.24, i = 0; v < h; v += 0.24, i++) {
      if (k.k > 7 || i % 2) k.ln([[-half, v], [half, v]], shade(stone, 0.7), 0.018)
      if (k.k > 14) for (let u = -half + (i % 2 ? 0.2 : 0.4); u < half; u += 0.4) k.ln([[u, v - 0.24], [u, v]], shade(stone, 0.7), 0.016)
    }
  }
  const low = Math.min(2.2, high * 0.5)
  S.box(-0.95, 0.95, 0, low, -0.45, 0.45, stone, {
    on: (k, half, h, face) => {
      courses(k, half, h)
      if (face !== 'front' || o.hearth === false) return
      k.shape([[-0.55, 0], [0.55, 0], [0.55, 0.85], [0.35, 1.08], [-0.35, 1.08], [-0.55, 0.85]], '#14100e', 0.8)
      k.rect(-0.72, 0.72, 1.12, 1.26, shade(stone, 1.15), 0.6)
      k.dark([[-0.4, 1.3], [0.4, 1.3], [0.2, h], [-0.25, h]], 0.35)
    }
  })
  // The shoulders draw in to the stack.
  S.box(-0.7, 0.7, low, low + 0.35, -0.42, 0.42, shade(stone, 0.95), { on: courses, sits: true, thin: 0.6 })
  S.box(-0.42, 0.42, low + 0.35, high, -0.36, 0.36, stone, { on: courses, sits: true })
  const at = c.r() < 0.5 ? -1 : 1
  S.box(at < 0 ? -0.42 : 0.05, at < 0 ? -0.05 : 0.42, high, high + 0.3, -0.36, 0.36, stone, { sits: true, thin: 0.6 })
  S.done()
}
