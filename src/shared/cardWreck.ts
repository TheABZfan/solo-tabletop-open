import { P, K, clamp, f, flat, inkC, line, mix, poly, raw, shade, tint, CARD_W, type Ctx, type Pt } from './cardDraw'
import { charOf } from './cardBroken'
import { scree } from './cardCommon'
import { smokeOf } from './cardDamage'
import { along, blaze, burn, embers, soot, type Lick } from './cardFire'
import { smoke } from './cardFort'
import { onWallRect } from './cardSpace'
import type { Item, Setting } from './cardTypes'
import { hashSeed, type CardPart, type Damage } from './places'

/**
 * What a whole place looks like after fire or war, apart from the things in it (2026-12-26): signs and banners on its
 * walls, the lines strung over its streets, soot and splinters on the ground, a room with a hole in its ceiling, a wood
 * in flames. Buildings: cardDamage.ts; things: cardBroken.ts.
 */

type Part = CardPart['part']
const FLAMMABLE = new Set<Part>(['banner', 'awning', 'sign', 'shelf', 'door', 'shopfront', 'bunting', 'washing-line'])

/** Everything drawn since `from` with ragged bites out of its lower part, within a box on the picture. */
function tear(c: Ctx, from: number, [x0, y0, x1, y1]: readonly number[], much: number): void {
  const body = c.out.splice(from).join('')
  const { r } = c
  const n = Math.max(3, Math.min(12, Math.round((x1 - x0) / Math.max(5, (y1 - y0) * 0.16))))
  const [w, h] = [(x1 - x0) / n, y1 - y0]
  // Rags hang from its upper part, each torn off at its own height.
  const edge = Array.from({ length: n * 2 + 1 }, (_, i): Pt => [x0 + (i * w) / 2, y1 + 2 - h * (i % 2 ? r() * 0.12 : much * (0.25 + r() * 0.75))])
  const holes = Array.from({ length: 1 + Math.round(much * 3) }, () => {
    const [x, y, s] = [x0 + (x1 - x0) * (0.15 + r() * 0.7), y0 + h * (0.2 + r() * 0.35), Math.min(x1 - x0, h) * (0.05 + r() * 0.08)]
    return `M${Array.from({ length: 8 }, (_, i) => `${f(x + Math.cos(i * 0.785) * s * (0.6 + r() * 0.8))},${f(y + Math.sin(i * 0.785) * s * (0.6 + r() * 0.9))}`).join(' L')} Z`
  })
  const id = `rag${c.id}${hashSeed(`${f(x0)},${f(y0)},${f(edge[0][1])}`).toString(36)}`
  const box = `x="${f(x0 - 60)}" y="${f(y0 - 200)}" width="${f(x1 - x0 + 120)}" height="${f(h + 400)}"`
  raw(c, `<mask id="${id}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/><path d="M${f(x0 - 60)},${f(edge[0][1])} L${edge.map((p) => p.map(f).join(',')).join(' L')} L${f(x1 + 60)},${f(edge[n * 2][1])} L${f(x1 + 60)},${f(y1 + 200)} L${f(x0 - 60)},${f(y1 + 200)} Z ${holes.join(' ')}" fill="#000"/></mask><g mask="url(#${id})">${body}</g>`)
}

/** A thing on a wall the way it is after what happened to it. `room` when that wall is indoors. */
export function harmedOnWall(c: Ctx, s: Setting, it: Item, draw: () => void): void {
  const is = it.harm!
  const { part } = it.p
  const { r } = c
  const room = s.kind === 'room'
  const cloth = part === 'banner' || part === 'awning'
  // Of what is quite destroyed often nothing is left on the wall.
  if (is === 'destroyed' && (cloth || part === 'sign' || part === 'shelf' || part === 'torch') && r() < 0.5) return
  const from = c.out.length
  draw()
  const { x0, y0, x1, y1 } = onWallRect(s, it)
  const box = [x0, y0, x1, y1]
  const [w, h] = [x1 - x0, y1 - y0]
  if (w < 2 || h < 2) return
  if (is !== 'burning') {
    if (cloth) tear(c, from, box, is === 'damaged' ? 0.45 : 0.7)
    else if (part === 'sign' && r() < 0.8) {
      // It hangs by one of its two chains.
      const left = r() < 0.5
      const body = c.out.splice(from).join('')
      raw(c, `<g transform="rotate(${f((left ? 1 : -1) * (11 + r() * 16))} ${f(left ? x0 : x1)} ${f(y0)})">${body}</g>`)
    } else if (part === 'shelf' && r() < 0.7) {
      const body = c.out.splice(from).join('')
      const left = r() < 0.5
      raw(c, `<g transform="rotate(${f((left ? 1 : -1) * (3 + r() * 5))} ${f(left ? x0 : x1)} ${f((y0 + y1) / 2)})">${body}</g>`)
    } else if (part === 'window') {
      // Broken panes: what is behind them shows, and the shards that still hold.
      const back = room ? (c.time === 'night' ? '#161c38' : mix(c.sky.low, '#ffffff', 0.15)) : '#14100e'
      for (let i = 0; i < 2 + r() * 2; i++) {
        const [x, y, q] = [x0 + w * (0.28 + r() * 0.44), y0 + h * (0.25 + r() * 0.5), Math.min(w, h) * (0.16 + r() * 0.14)]
        const rim = Array.from({ length: 12 }, (_, j): Pt => [clamp(x + Math.cos(j * 0.5236) * q * (j % 2 ? 0.5 : 1.1 + r() * 0.5), x0 + w * 0.1, x1 - w * 0.1), clamp(y + Math.sin(j * 0.5236) * q * (j % 2 ? 0.55 : 1.2 + r() * 0.6), y0 + h * 0.08, y1 - h * 0.1)])
        poly(c, rim, back, 8, { sw: 0.5 })
      }
    } else if (part === 'door' || part === 'shopfront') {
      const [x, y] = [x0 + w * (0.3 + r() * 0.3), y0 + h * (0.35 + r() * 0.3)]
      const [a, b] = [w * 0.16, h * 0.14]
      poly(c, [[x - a, y - b * 0.7], [x - a * 0.3, y - b], [x + a * 0.2, y - b * 0.75], [x + a, y - b], [x + a * 0.8, y + b * 0.8], [x + a * 0.1, y + b * 0.6], [x - a * 0.4, y + b], [x - a, y + b * 0.7]], '#17120f', 6, { sw: 0.6 })
    }
  }
  const char = charOf(is)
  if (char) burn(c, from, char)
  // A window of a house on fire has the flames of the house.
  if (is === 'burning' && FLAMMABLE.has(part)) {
    const n = Math.max(1, Math.min(5, Math.round(w / Math.max(6, h * 0.35))))
    const high = clamp(h * 0.55, 6, 90)
    blaze(c, Array.from({ length: n }, (_, i): Lick => [x0 + (w * (i + 0.5)) / n, y0 + h * (cloth ? 0.75 + r() * 0.2 : 0.3 + r() * 0.5), high * (0.45 + r() * 0.2), high * (0.7 + r() * 0.5)]), { glow: 0.8 })
  }
}

/** Bunting, washing and whatever else hangs over a street. */
export function harmedLine(c: Ctx, s: Setting, it: Item, draw: () => void): void {
  const is = it.harm!
  if (is === 'destroyed' && it.p.part !== 'overpass') return
  const from = c.out.length
  draw()
  const char = charOf(is)
  if (is !== 'burning' && it.p.part !== 'overpass') {
    // It is torn through: only its two ends still hang.
    const [x0, x1] = s.kind === 'open' ? [P(c, it.X - 2.5, 0, it.z)[0], P(c, it.X + 2.5, 0, it.z)[0]] : [P(c, -s.half, 0, it.z)[0], P(c, s.half, 0, it.z)[0]]
    const [a, b] = [x0 + (x1 - x0) * (0.3 + c.r() * 0.15), x0 + (x1 - x0) * (0.55 + c.r() * 0.15)]
    const body = c.out.splice(from).join('')
    const id = `gap${c.id}${hashSeed(`${f(a)},${f(b)}`).toString(36)}`
    const ground = P(c, 0, 0, it.z)[1]
    raw(c, `<clipPath id="${id}l"><rect x="${f(x0 - 40)}" y="-50" width="${f(a - x0 + 40)}" height="500"/></clipPath><clipPath id="${id}r"><rect x="${f(b)}" y="-50" width="${f(x1 - b + 40)}" height="500"/></clipPath>`)
    for (const [side, px, deg] of [['l', x0, 24], ['r', x1, -24]] as const) raw(c, `<g transform="rotate(${deg} ${f(px)} ${f(P(c, 0, s.kind === 'open' ? 2.5 : 5, it.z)[1])})"><g clip-path="url(#${id}${side})">${body}</g></g>`)
    if (ground < 0) return
  }
  if (char) burn(c, from, char)
  if (is === 'burning') {
    const y = s.kind === 'open' ? 1.9 : 3.9
    blaze(c, along(c, P(c, s.kind === 'open' ? it.X - 1.2 : -s.half * 0.4, y, it.z), P(c, s.kind === 'open' ? it.X + 1.2 : s.half * 0.4, y, it.z), 1.2 * K(c, it.z), 0.8 * K(c, it.z)), { glow: 0.8 })
  }
}

// ---------------------------------------------------------------- the ground

/** Soot, ash, embers, stones and splinters on the ground of the whole place. */
export function litter(c: Ctx, set: Setting, floor: string): void {
  const is = set.damage
  if (!is) return
  const { r } = c
  const [z0, z1] = [1.9, set.kind === 'open' ? 26 : set.deep - 0.5]
  const at = (): [number, number] => {
    // As many near as far on the picture.
    const z = 1 / (1 / z1 + r() * (1 / z0 - 1 / z1))
    const half = set.kind === 'open' ? (CARD_W / 2 / c.cam.F) * z * 1.05 : set.half - 0.3
    const lo = set.docks ? -1.2 : -half
    if (set.deck) return [(r() * 2 - 1) * (half - 0.4) * Math.min(1, (set.deep - z) / 7) ** 0.7, z]
    return [lo + r() * (half - lo), z]
  }
  const old = is === 'burnt-long-ago'
  const burnt = is === 'burning' || is === 'burnt' || old
  if (burnt) {
    // Scorched ground: soft dark patches, and pale ash in them.
    let d = ''
    let ash = ''
    for (let i = 0; i < 15; i++) {
      const [X, z] = at()
      const [x, y] = P(c, X, 0, z)
      const [w, h] = [(0.8 + r() * 2.1) * K(c, z), (0.8 + r() * 1.2) * K(c, z) * clamp(1.15 / z + 0.06, 0.1, 0.5)]
      const blot = (q: number): string => `M${Array.from({ length: 13 }, (_, j) => `${f(x + Math.cos(j * 0.4833) * w * q * (0.75 + r() * 0.5))},${f(y + Math.sin(j * 0.4833) * h * q * (0.75 + r() * 0.5))}`).join(' L')} Z `
      d += blot(1)
      if (i % 2) ash += blot(0.45)
    }
    raw(c, `<g filter="url(#blur6${c.id})"><path d="${d}" fill="#14100e" opacity="${old ? 0.3 : 0.52}"/><path d="${ash}" fill="${old ? '#8d8a80' : '#8a857e'}" opacity="${old ? 0.3 : 0.4}"/></g>`)
  }
  const n = is === 'burning' ? 26 : is === 'damaged' ? 26 : is === 'destroyed' ? 60 : 38
  const stone = mix(set.kind === 'open' ? '#8e887c' : set.look.fronts[0], floor, 0.35)
  const wood = is === 'burnt' || is === 'burning' ? '#29201b' : old ? '#5c554e' : is === 'ruined' ? '#6e6456' : '#7a5a3a'
  const spots = Array.from({ length: n }, at).sort((a, b) => b[1] - a[1])
  for (const [X, z] of spots) {
    const k = K(c, z)
    const [x, y] = P(c, X, 0, z)
    const kind = r()
    if (kind < 0.45) {
      const s = (0.05 + r() * 0.12) * k
      if (s > 0.7) scree(c, x, y - s * 0.4, s, s * 0.7, tint(c, shade(stone, 0.8 + r() * 0.35), z), z)
    } else if (kind < 0.85) {
      const [t, l] = [r() * 3.14, 0.12 + r() * 0.4]
      const [a, b] = [P(c, X - Math.cos(t) * l, 0.03, z - Math.sin(t) * l), P(c, X + Math.cos(t) * l, 0.04, z + Math.sin(t) * l)]
      line(c, [a, b], z, { sw: Math.max(1.4, 0.1 * k) + 1.4, ink: inkC(c, z) })
      line(c, [a, b], z, { sw: Math.max(1, 0.1 * k), ink: tint(c, shade(wood, 0.85 + r() * 0.35), z) })
    } else if (is === 'burning' || is === 'burnt') embers(c, x, y, 0.35 * k, 0.07 * k, 5, 0)
    else if (is === 'ruined' || old) {
      if (c.snow || set.kind === 'room') continue
      const h = (0.12 + r() * 0.24) * k
      const d = [-1, -0.4, 0.2, 0.9].map((s) => `M${f(x + s * 0.04 * k)},${f(y)} Q${f(x + s * 0.06 * k)},${f(y - h * 0.6)} ${f(x + s * 0.14 * k)},${f(y - h * (1 - Math.abs(s) * 0.3))}`).join(' ')
      raw(c, `<path d="${d}" fill="none" stroke="${tint(c, r() < 0.5 ? '#63803a' : '#7f944a', z)}" stroke-width="${f(Math.max(0.7, 0.026 * k))}" stroke-linecap="round"/>`)
    }
  }
}

/** The far wood when the whole place burns or has burnt: `from` is where its trees start in the picture. */
export function burntWood(c: Ctx, set: Setting, from: number): void {
  const is = set.damage
  const char = is && is !== 'ruined' ? charOf(is) : undefined
  if (!char) return
  burn(c, from, char)
  if (is !== 'burning') return
  const y = P(c, 0, 1.5, 32)[1]
  raw(c, `<rect x="0" y="${f(y - 95)}" width="${CARD_W}" height="120" fill="url(#burnt${c.id})"/>`)
  const { r } = c
  for (let g = 0; g < 7; g++) {
    const x = (g + 0.2 + r() * 0.6) * (CARD_W / 7)
    const wide = 24 + r() * 50
    blaze(c, along(c, [x - wide, y - r() * 12], [x + wide, y - r() * 12], 13 + r() * 22, 13), { glow: g % 3 ? 0 : 0.7 })
  }
  for (const X of [-16, 3, 19]) smoke(c, X + r() * 5, 6, 34, smokeOf('burning', 1.8, r))
}
/** The glow of a fire behind the trees. */
export const burntDefs = (id: string): string => `<linearGradient id="burnt${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a28" stop-opacity="0"/><stop offset="0.75" stop-color="#ff8a34" stop-opacity="0.55"/><stop offset="1" stop-color="#ff8a34" stop-opacity="0"/></linearGradient>`

/** The mast of a ship that has been through it: its sail in rags or in flames, or the mast itself gone by the board. */
export function wreckedMast(c: Ctx, s: Setting, z: number, draw: () => void): void {
  const is = s.damage!
  const { r } = c
  const from = c.out.length
  draw()
  const [a, b] = [P(c, -5.4, 9.5, z), P(c, 5.4, 3.2, z)]
  const wood = is === 'burnt' ? '#29201b' : '#6e4c30'
  if (is === 'destroyed') {
    // Broken off, with its yard and what is left of its sail over the side.
    c.out.length = from
    const pole = (p: Pt, q: Pt, t: number): void => poly(c, [[p[0] - t, p[1]], [p[0] + t, p[1]], [q[0] + t * 0.8, q[1] + t * 0.5], [q[0] - t * 0.8, q[1] - t * 0.5]], tint(c, wood, z), z)
    const t = 0.18 * K(c, z)
    pole(P(c, 0, 0, z), P(c, 0.1, 2.3, z), t)
    const foot = P(c, 0.1, 2.2, z)
    const sail = [P(c, 1.4, 1.9, z), P(c, 4.4, 0.9, z - 0.5), P(c, 5.6, -0.6, z - 1), P(c, 4.6, -1.6, z - 1.5), P(c, 4.1, -0.5, z - 1.5), P(c, 3.4, -0.2, z - 2), P(c, 2.9, 0.06, z - 2.4), P(c, 2.2, 0.4, z - 2), P(c, 1.7, 0.06, z - 2.2), P(c, 1, 0.5, z - 1)]
    poly(c, sail, tint(c, '#dccfae', z), z)
    for (const i of [2, 4, 6]) line(c, [sail[0], sail[i + 1]], z, { sw: 0.8, ink: '#8d8063' })
    poly(c, [[foot[0] - t * 0.3, foot[1] - t], [foot[0], foot[1] + t], ...[P(c, 6.4, -0.3, z - 0.8)].flatMap((q): Pt[] => [[q[0], q[1] + t * 0.8], [q[0], q[1] - t * 0.8]])], tint(c, wood, z), z)
    for (const d of [-1, 0, 1]) line(c, [[foot[0] + d * t * 0.6, foot[1]], [foot[0] + d * t * 0.9, foot[1] - t * (1.6 + r())]], z, { sw: 2, ink: tint(c, '#c9a878', z) })
    return
  }
  if (is !== 'burning') tear(c, from, [a[0], a[1], b[0], b[1]], is === 'damaged' ? 0.6 : 0.95)
  if (is !== 'burning') {
    // The mast itself still stands through the rags.
    const m = [P(c, -0.18, 0, z), P(c, 0.18, 0, z), P(c, 0.18, 9, z), P(c, -0.18, 9, z)]
    poly(c, m, tint(c, wood, z), z)
  }
  const char = charOf(is)
  if (char) burn(c, from, char)
  if (is === 'burning') {
    const k = K(c, z)
    blaze(c, [...along(c, P(c, -4.6, 7, z), P(c, 4.6, 7, z), 3 * k, 1.8 * k), ...along(c, P(c, -4, 4, z), P(c, 4, 4, z), 2.4 * k, 1.5 * k)], { glow: 1 })
    smoke(c, 0, 8.5, z + 0.3, smokeOf(is, 1.4, r))
  }
}

// ---------------------------------------------------------------- rooms

/** A room after it: soot on its walls, plaster fallen, a hole in the ceiling with the sky in it, flames up its walls. */
export function wreckedRoom(c: Ctx, s: Setting, wallCol: string, woodCol: string, lamps: number[] = []): void {
  const is = s.damage
  if (!is) {
    if (s.roof) hole(c, s, 'ruined', woodCol, s.ceiling === 'vault' || s.ceiling === 'barrel', lamps)
    return
  }
  const { r } = c
  const [H, D, C] = [s.half, s.deep, s.ceil]
  const burnt = is === 'burning' || is === 'burnt' || is === 'burnt-long-ago'
  const back = (X: number, y: number): Pt => P(c, X, y, D - 0.02)
  // Where the plaster or the boards have come off the walls.
  const bare = s.wallStyle === 'stone' ? shade(wallCol, 0.7) : s.wallStyle === 'planks' ? '#1c1512' : shade(mix(wallCol, '#8a6a4a', 0.6), 0.75)
  const patch = (at: (u: number, v: number) => Pt, z: number, u: number, v: number, q: number): void => {
    const n = 11
    const pts = Array.from({ length: n }, (_, i): Pt => at(u + Math.cos((i / n) * 6.283) * q * (0.7 + r() * 0.6), clamp(v + Math.sin((i / n) * 6.283) * q * (0.6 + r() * 0.7), 0.05, C - 0.05)))
    poly(c, pts, tint(c, bare, z), z, { sw: 0.6 })
    if (s.wallStyle === 'plaster') for (let i = 0; i < 3; i++) line(c, [at(u - q * 0.5, v - q * 0.35 + i * q * 0.35), at(u + q * (0.35 + r() * 0.2), v - q * 0.35 + i * q * 0.35)], z, { sw: 0.8, ink: shade(bare, 0.65) })
  }
  const many = is === 'damaged' || is === 'burning' ? 3 : 6
  for (let i = 0; i < many; i++) {
    const side = i % 3
    const [v, q] = [C * (0.3 + r() * 0.5), 0.25 + r() * 0.45]
    if (side === 0) patch(back, D, (r() * 2 - 1) * (H - 0.8), v, q)
    else {
      const X = side === 1 ? -H : H
      patch((u, y) => P(c, X, y, u), 6, 3.4 + r() * (D - 4.5), v, q)
    }
  }
  if (burnt) {
    // Soot climbs the walls and lies under the ceiling.
    const o = is === 'burnt-long-ago' ? 0.4 : is === 'burnt' ? 0.75 : 0.5
    const from = c.out.length
    for (let i = 0; i < 4; i++) {
      const X = -H + ((i + 0.2 + r() * 0.6) / 4) * 2 * H
      const w = 0.6 + r() * 0.8
      soot(c, back(X - w, 0.1), back(X + w, 0.1), C * (0.7 + r() * 0.35) * K(c, D), o)
    }
    for (const X of [-H, H]) for (let i = 0; i < 2; i++) {
      const z = 3.2 + ((i + r()) / 2) * (D - 4)
      soot(c, P(c, X, 0.1, z), P(c, X, 0.1, z + 1.1), C * 0.8 * K(c, z), o * 0.9)
    }
    const soft = c.out.splice(from).join('')
    raw(c, `<g filter="url(#blur6${c.id})">${soft}</g>`)
    const top = P(c, 0, C, D)[1]
    const all = is === 'burnt' ? 0.42 : is === 'burnt-long-ago' ? 0.24 : 0.12
    raw(c, `<rect x="0" y="0" width="${CARD_W}" height="400" fill="#17100c" opacity="${all}"/>`)
    raw(c, `<rect x="0" y="${f(top - 6)}" width="${CARD_W}" height="${f(P(c, 0, C * 0.55, D)[1] - top)}" fill="url(#down${c.id})" opacity="${f(o * 1.3)}"/><rect x="0" y="0" width="${CARD_W}" height="${f(Math.max(0, top - 5))}" fill="#0e0a08" opacity="${f(o * 0.8)}"/>`)
  }
  // Damp and moss have had years here.
  if (is === 'ruined') raw(c, `<rect x="0" y="0" width="${CARD_W}" height="400" fill="#2c3622" opacity="0.24"/>`)
  // A hole in the ceiling: not in a vault of stone unless it is a ruin, and not while it only burns.
  const vault = s.ceiling === 'vault' || s.ceiling === 'barrel'
  const chance = is === 'burning' ? 0.25 : is === 'damaged' ? 0.5 : 1
  if (s.roof) hole(c, s, is, woodCol, vault, lamps)
  else if (r() < chance && !(vault && (is === 'damaged' || is === 'burning'))) hole(c, s, is, woodCol, vault, lamps)
  if (is === 'burning') {
    const high = Math.min(2.4, C * 0.6)
    for (const [X0, X1] of [[-H * 0.95, -H * (0.35 + r() * 0.25)], [H * (0.3 + r() * 0.3), H * 0.95]]) blaze(c, along(c, back(X0, 0.02), back(X1, 0.02), high * K(c, D), high * 0.6 * K(c, D)), { glow: 1.1 })
    const X = r() < 0.5 ? -H : H
    const z = Math.min(D - 1.5, 5)
    blaze(c, along(c, P(c, X * 0.985, 0.02, z + 2), P(c, X * 0.985, 0.02, z), 1.9 * K(c, z + 1), 1.1 * K(c, z + 1)), { glow: 1 })
  }
}

/** The sky through a broken ceiling, the ends of its joists, and the light that falls in. */
function hole(c: Ctx, s: Setting, is: Damage, woodCol: string, vault: boolean, lamps: number[]): void {
  const { r } = c
  const [H, D, C] = [s.half, s.deep, s.ceil]
  const wood = is === 'burnt' || is === 'burning' ? '#1d1613' : is === 'burnt-long-ago' ? '#4a433d' : shade(woodCol, 0.9)
  const w = H * (s.roof === 'gone' ? 0.94 : s.roof === 'half' ? 0.5 : is === 'damaged' ? 0.26 : 0.42)
  // Where no lamp hangs.
  const free = (X: number): number => Math.min(9, ...lamps.map((l) => Math.abs(l - X)))
  const Xm = s.roof === 'gone' ? 0 : s.roof === 'half' ? (s.look.mirror ? -1 : 1) * H * 0.47 : Array.from({ length: 6 }, () => (r() * 2 - 1) * H * 0.42).reduce((a, b) => (free(b) > Math.max(free(a), 0) && free(a) < w + 0.3 ? b : a))
  const y = vault ? C + 1.1 : C
  // Only the far half of a ceiling is in the picture.
  const seen = Math.max(1.6, ((C - c.cam.CH) * c.cam.F) / (c.cam.HZ + 4))
  const [z0, z1] = [Math.max(1.5, seen * 0.9), D - 0.7]
  if (z1 - z0 < 0.8) return
  const n = 9
  const edge = (z: number, way: number): Pt[] => Array.from({ length: n + 1 }, (_, i): Pt => P(c, Xm + way * (-w + (2 * w * i) / n), y, z + (i % 2 ? 0.3 : -0.25) * r()))
  const rim = [...edge(z1, 1), ...edge(z0, -1)]
  const night = c.time === 'night'
  const sky = night ? '#1a2246' : c.time === 'dusk' ? '#c88a6a' : c.time === 'dawn' ? '#d8b0a0' : mix(c.sky.mid, '#ffffff', 0.25)
  poly(c, rim, sky, 5, { sw: 1.6 })
  const id = `sky${c.id}`
  raw(c, `<clipPath id="${id}"><path d="M${rim.map((p) => p.map(f).join(',')).join(' L')} Z"/></clipPath>`)
  const low = Math.max(...rim.map((p) => p[1]))
  if (night) for (let i = 0; i < 16; i++) raw(c, `<circle clip-path="url(#${id})" cx="${f(rim[0][0] + r() * (rim[n][0] - rim[0][0]))}" cy="${f(r() * low)}" r="${f(0.6 + r() * 0.9)}" fill="#fff" opacity="0.8"/>`)
  else for (let i = 0; i < 3; i++) raw(c, `<ellipse clip-path="url(#${id})" cx="${f(rim[0][0] + r() * (rim[n][0] - rim[0][0]))}" cy="${f(low * r())}" rx="${f(40 + r() * 50)}" ry="${f(6 + r() * 7)}" fill="#fff" opacity="0.4"/>`)
  // Joists that end in the air, and one that has come down on one side.
  for (let i = 0; i < 6; i++) {
    const z = z0 + ((i + 0.5) / 6) * (z1 - z0)
    for (const way of [-1, 1]) {
      const l = w * (0.12 + r() * 0.55)
      const a = P(c, Xm + way * (w + 0.1), y, z)
      const b = P(c, Xm + way * (w - l), y - r() * 0.25, z + (r() - 0.5) * 0.2)
      const t = Math.max(2, 0.13 * K(c, z))
      poly(c, [[a[0], a[1] - t / 2], [b[0], b[1] - t * 0.2], [b[0] + way * t * 0.6, b[1] + t * 0.1], [b[0] + way * t * 0.2, b[1] + t * 0.7], [a[0], a[1] + t / 2]], tint(c, wood, z), z, { sw: 0.8 })
    }
  }
  const way = Xm > 0 ? -1 : 1
  const z = z0 + (z1 - z0) * 0.7
  const [a, b] = [P(c, Xm + way * w * 0.9, y - 0.05, z), P(c, Xm - way * w * (0.3 + r() * 0.4), 0.1, z - 0.6)]
  const t = 0.12 * K(c, z)
  poly(c, [[a[0] - t, a[1]], [a[0] + t, a[1]], [b[0] + t, b[1]], [b[0] - t, b[1]]], tint(c, wood, z), z, { sw: 1 })
  if (night || is === 'burning') return
  const foot = [P(c, Xm - w * 0.5, 0, z1 - 0.6), P(c, Xm + w * 1.1, 0, z1 - 0.6), P(c, Xm + w * 1.3, 0, z0 + 0.8), P(c, Xm - w * 0.4, 0, z0 + 0.8)]
  flat(c, foot, '#fff2cc', ' opacity="0.16"')
  flat(c, [rim[0], rim[n], foot[1], foot[2], foot[3], foot[0]], '#fff2cc', ' opacity="0.08"')
}

// ---------------------------------------------------------------- what the app adds by itself

/** Who and what is no longer there once a place is wrecked, of the things the app puts in by itself. */
export const leavesWith = (part: Part, is: Damage | undefined): boolean => !!is && ((part === 'crowd' || part === 'herd' || part === 'pet') ? is !== 'damaged' : ['lantern', 'candle', 'bunting'].includes(part) && is !== 'damaged' && is !== 'burning')
/** Grass where fire has gone over it. */
export const scorched = (is: Damage | undefined, col: string): string => (is === 'burnt' ? mix(col, '#3a332b', 0.62) : is === 'burning' ? mix(col, '#4a3a28', 0.3) : is === 'burnt-long-ago' ? mix(col, '#8a8468', 0.35) : col)

const HOUSES = new Set(['street', 'market', 'docks', 'gate', 'courtyard', 'farmyard', 'village-green', 'water-mill'])
/** Heaps and beams in a place that is wrecked as a whole, where the GM has put none. */
export function wreckParts(damage: Damage | undefined, layout: string, room: boolean, seed: number): CardPart[] {
  if (!damage || !(room || HOUSES.has(layout))) return []
  const [a, b] = seed % 2 ? (['left', 'right'] as const) : (['right', 'left'] as const)
  const small = room ? 'small' : undefined
  const old = { ...(damage === 'burnt-long-ago' ? { style: 'old' } : {}) }
  switch (damage) {
    case 'burning':
      return [{ part: 'wreckage', side: a, depth: 'middle' }, { part: 'fire', side: b, depth: 'middle', style: 'small' }]
    case 'burnt':
    case 'burnt-long-ago':
      return [{ part: 'wreckage', side: a, depth: 'middle', ...old }, { part: 'rubble', side: b, depth: room ? 'middle' : 'front', style: small ?? 'small' }]
    case 'destroyed':
      return [{ part: 'rubble', side: a, depth: 'middle' }, { part: 'wreckage', side: b, depth: 'middle', style: 'fresh' }, { part: 'rubble', side: b, depth: 'back', style: 'timber' }]
    case 'damaged':
      return [{ part: 'rubble', side: a, depth: 'middle', style: 'small' }]
    case 'ruined':
      return [{ part: 'rubble', side: a, depth: 'middle', style: small }]
  }
}
