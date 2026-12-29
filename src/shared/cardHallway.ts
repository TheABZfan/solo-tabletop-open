import { K, P, f, flat, inkW, light, line, mix, poly, raw, shade, tint, type Ctx, type Pt } from './cardDraw'
import { FLAMES, flame, kit, kitAt, type Kit } from './cardKit'
import { tieOf, type Item, type Setting } from './cardTypes'
import type { CardPart } from './places'

/**
 * Hallways (2026-12-24): an opening in a room's wall with the passage behind it really there, seen as far as the opening
 * lets you. It goes straight on, turns left or right, splits or crosses another, ends in a door or a window, climbs, and
 * can have doors along it. At the top of stairs it opens over their landing. `cardSettle.ts` finds it its place.
 */

export interface HallwayPlan {
  way: 'straight' | 'left' | 'right' | 'split' | 'cross'
  /** what the far wall has */
  end?: 'door' | 'window' | 'stairs'
  /** doors along its sides */
  doors: boolean
  /** iron bars across the opening */
  bars: boolean
  dark: boolean
  /** a rounded opening, a square one, or whatever suits the wall */
  arched?: boolean
}

/** Read a hallway's style in the GM's own words: "left", "doors left", "dark split", "door". */
export function hallwayPlan(p: CardPart): HallwayPlan {
  const s = (p.style ?? '').toLowerCase()
  const way = /cross|4.?way/.test(s) ? 'cross' : /split|fork|both|\bt\b|junction/.test(s) || (/left/.test(s) && /right/.test(s)) ? 'split' : /left/.test(s) ? 'left' : /right/.test(s) ? 'right' : 'straight'
  const end = /\bdoor\b/.test(s) ? 'door' : /window/.test(s) ? 'window' : /stair|steps|climb/.test(s) && !/upstairs/.test(s) ? 'stairs' : undefined
  return {
    way,
    ...(end ? { end } : {}),
    doors: /doors|rooms/.test(s),
    bars: /bar|gate|grille|grate|cell/.test(s),
    dark: p.lit === false || (!p.lit && (p.part === 'arch' || /dark|unlit|gloom/.test(s))),
    ...(/arch|round/.test(s) || p.part === 'arch' ? { arched: true } : /square|plain/.test(s) ? { arched: false } : {})
  }
}

/** What can be at the top of stairs. */
const RISES = new Set<CardPart['part']>(['hallway', 'door', 'arch'])
/** Is this one meant for the top of the stairs? */
export function atTheTop(p: CardPart): boolean {
  if (!RISES.has(p.part)) return false
  const tie = tieOf(p)
  return (!!tie && tie !== 'unclear' && tie.to === 'stairs' && tie.how === 'on') || /upstairs/i.test(p.style ?? '')
}

/** How wide and how high the opening is. */
export function hallwaySize(set: Setting, it: Pick<Item, 'p' | 'on' | 'up'>): [width: number, height: number] {
  if (it.up) return [1.85, 2.35]
  if (it.p.part === 'hallway' && set.wallStyle === 'rock' && it.on !== 'left' && it.on !== 'right') return [3, 3]
  return it.p.part === 'arch' ? [2.4, Math.min(3.2, set.ceil - 0.2)] : [2.1, Math.min(2.5, set.ceil - 0.3)]
}

/** A spot in the passage: so far to the right as one walks in, and so deep. */
type Spot = [r: number, d: number]

export function drawHallway(c: Ctx, it: Item, s: Setting, col: { wall: string; floor: string; wood: string }): void {
  const plan = hallwayPlan(it.p)
  const [a, b] = it.span
  const [mid, w] = [(a + b) / 2, (b - a) / 2]
  const h = hallwaySize(s, it)[1]
  const back = it.on === 'back'
  const sign = it.on === 'left' ? -1 : 1
  const rock = s.wallStyle === 'rock'
  const wooden = s.wallStyle === 'planks' || s.wallStyle === 'plaster'
  const rounded = plan.arched ?? !wooden
  // It leads away from us rather than square to the wall, so that we see down it from wherever its opening is; where it
  // turns it stands a little more to the other side, which shows more of the way it goes.
  const turn = plan.way === 'left' ? -1 : plan.way === 'right' ? 1 : 0
  const lean = (back ? (0.85 * mid) / s.deep : Math.min(1.1, (0.72 * mid) / s.half)) - turn * (back ? 0.22 : 0.1 * sign)
  const at = (r: number, v: number, d: number): Pt => (back ? P(c, mid + r + d * lean, v, s.deep - 0.02 + d) : P(c, sign * (s.half - 0.02 + d), v, mid - sign * r + d * lean))
  const far = (d: number): number => (back ? s.deep + d : mid + d * Math.max(0, lean))
  /** A colour inside it: no haze, only the dark further in. */
  const z = back ? s.deep : mid
  const tone = (col: string, k = 1): string => tint(c, shade(col, k), z)

  // The opening, all we see the passage through.
  const spring = rounded ? h - Math.min(0.9, w * 0.8) : h
  const jag = (): number => (rock ? 0.9 + c.r() * 0.2 : 1)
  const outline = (out: number, n = 12): [number, number][] =>
    rounded
      ? [[-w - out, 0], ...Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = Math.PI - (i / n) * Math.PI; const j = jag(); return [Math.cos(t) * (w + out) * j, spring + Math.sin(t) * (h - spring + out) * j] }), [w + out, 0]]
      : [[-w - out, 0], [-w - out, h + out], [w + out, h + out], [w + out, 0]]
  const hole = outline(0).map(([r, v]) => at(r, v, 0))
  const inHole = ([x, y]: Pt): boolean => hole.reduce((inside, [x0, y0], i) => { const [x1, y1] = hole[(i + 1) % hole.length]; return y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0 ? !inside : inside }, false)

  const forks = plan.way === 'split'
  const turns = turn !== 0 || forks
  const L = turns ? (plan.doors ? 3 : back ? 1.3 : 1) : plan.end ? 3.6 : plan.way === 'cross' ? 6 : 8
  const wallCol = rock ? shade(col.wall, 0.9) : col.wall
  /** How light it is so far in. */
  const glow = (d: number): number => (plan.dark ? Math.max(0.07, 0.6 - d * 0.16) : Math.max(0.4, 0.95 - d * 0.075))
  const area = (q: Pt[]): number => q.reduce((t, [x, y], i) => { const [x1, y1] = q[(i + 1) % q.length]; return t + x * y1 - x1 * y }, 0)
  /** Paint a surface when it faces us; false when we see it from behind. */
  const face = (q: Pt[], fill: string, d: number, ink = 0.5): boolean => {
    if (area(q) >= 0) return false
    poly(c, q, tone(fill, glow(d)), far(d), { sw: inkW(c, far(d)) * ink, wobble: 0.4 })
    return true
  }
  const mark = (pts: Pt[], d: number, o = 0.5, thick = 0.55, on = wallCol): void => line(c, pts, far(d), { sw: inkW(c, far(d)) * thick, ink: mix(tone(on, glow(d)), '#2c2014', o) })
  const doorOn = (m: Kit['m'], d: number, hinge = 1): void => {
    const q = kitAt(c, z, K(c, far(d)), m, glow(d), true)
    const leaf = it.p.color ?? '#7a4e2c'
    q.rect(-0.56, 0.56, 0, 2.05, wooden ? shade(col.wood, 0.8) : '#5c554a', 0.7)
    q.rect(-0.45, 0.45, 0, 1.94, leaf, 0.7)
    for (const u of [-0.15, 0.15]) q.ln([[u, 0.03], [u, 1.9]], shade(leaf, 0.6), 0.025)
    for (const v of [0.4, 1.5]) q.ln([[-0.42, v], [0.42, v]], '#2a2420', 0.06)
    q.oval(0.32 * hinge, 0.98, 0.05, 0.05, '#c9a24a', 0.4)
  }
  /** A way off to the side: a framed opening with light (or none) behind it. */
  const gapOn = (m: Kit['m'], d: number): void => {
    const q = kitAt(c, z, K(c, far(d)), m, glow(d), true)
    q.rect(-0.85, 0.85, 0, 2.25, wooden ? shade(col.wood, 0.75) : shade(wallCol, 1.12), 0.8)
    kitAt(c, z, K(c, far(d)), m, 1, true).rect(-0.7, 0.7, 0, 2.12, plan.dark ? '#100c0a' : mix(shade(wallCol, 0.62), '#c07a34', 0.4), 0.6)
    kitAt(c, z, K(c, far(d)), m, 1, true).rect(-0.7, 0.7, 1.95, 2.12, plan.dark ? '#100c0a' : shade(wallCol, 0.45), 0.3)
    q.rect(-0.7, 0.7, 0, 0.2, col.floor, 0.4)
  }
  /** The wall from a to b, left to right as one sees it from inside, with the marks of its make; says whether it shows. */
  const wall = (p: Spot, q: Spot, light = 1): Kit['m'] | null => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1])
    const on = (u: number): Spot => [p[0] + ((q[0] - p[0]) * u) / long, p[1] + ((q[1] - p[1]) * u) / long]
    const m: Kit['m'] = (u, v) => { const [r, d] = on(u); return at(r, v, d) }
    const n = Math.max(1, Math.round(Math.abs(q[1] - p[1]) / 1.2))
    let seen = false
    for (let i = 0; i < n; i++) {
      const [u0, u1] = [(i * long) / n, ((i + 1) * long) / n]
      seen = face([m(u0, 0), m(u1, 0), m(u1, h), m(u0, h)], shade(wallCol, light), on((u0 + u1) / 2)[1], 0) || seen
    }
    if (!seen) return null
    const d = (u: number): number => on(u)[1]
    if (s.wallStyle === 'stone') for (let v = 0.5, i = 0; v < h; v += 0.5, i++) {
      mark([m(0, v), m(long, v)], d(long / 2), 0.35)
      for (let u = 0.5 + (i % 2) * 0.5; u < long - 0.1; u += 1) mark([m(u, v - 0.5), m(u, v)], d(u), 0.3)
    }
    if (s.wallStyle === 'planks') for (let u = 0.35; u < long - 0.05; u += 0.35) mark([m(u, 0), m(u, h)], d(u), 0.3)
    if (s.wallStyle === 'plaster') {
      face([m(0, 0), m(long, 0), m(long, 0.85), m(0, 0.85)], mix(col.wood, wallCol, 0.25), d(long / 2), 0.4)
      for (let u = 1.7; u < long - 0.2; u += 1.7) face([m(u - 0.08, 0), m(u + 0.08, 0), m(u + 0.08, h), m(u - 0.08, h)], col.wood, d(u), 0.4)
    }
    if (rock) for (let i = 0; i < long * 3; i++) {
      const [u, v] = [c.r() * long, c.r() * h]
      flat(c, [m(u, v), m(u + 0.3 + c.r() * 0.3, v + 0.1), m(u + 0.1, v + 0.3 + c.r() * 0.4)], c.r() < 0.6 ? '#000' : '#fff2dc', ` opacity="${(0.06 + c.r() * 0.1).toFixed(2)}"`)
    }
    for (const u of [0, long]) mark([m(u, 0), m(u, h)], d(u), 0.85, 0.9)
    return (u, v) => m(long / 2 + u, v)
  }
  /** Floor and ceiling between two lines across it. */
  const level = (p0: Spot, p1: Spot, q0: Spot, q1: Spot): void => {
    const d = (p0[1] + p1[1] + q0[1] + q1[1]) / 4
    const [a0, a1, b1, b0] = [p0, p1, q1, q0]
    if (face([a0, a1, b1, b0].map(([r, e]) => at(r, 0, e)), col.floor, d, 0.2))
      for (let i = 1; i < 6; i++) mark([at(a0[0] + ((a1[0] - a0[0]) * i) / 6, 0, a0[1] + ((a1[1] - a0[1]) * i) / 6), at(b0[0] + ((b1[0] - b0[0]) * i) / 6, 0, b0[1] + ((b1[1] - b0[1]) * i) / 6)], d, 0.45, 0.5, col.floor)
    if (it.p.color2) {
      const between = (p: Spot, q: Spot, t: number): Pt => at(p[0] + (q[0] - p[0]) * t, 0.01, p[1] + (q[1] - p[1]) * t)
      face([between(a0, a1, 0.22), between(a0, a1, 0.78), between(b0, b1, 0.78), between(b0, b1, 0.22)], it.p.color2, d, 0.3)
    }
    if (!face([b0, b1, a1, a0].map(([r, e]) => at(r, h, e)), wooden ? shade(col.wood, 0.8) : shade(wallCol, 0.8), d, 0.2) || !wooden) return
    poly(c, [at(a0[0], h - 0.14, a0[1] + 0.1), at(a1[0], h - 0.14, a1[1] + 0.1), at(a1[0], h, a1[1] + 0.1), at(a0[0], h, a0[1] + 0.1)], tone(col.wood, glow(d) * 0.9), far(d), { sw: 0.6 })
  }

  const id = `hall${c.id}${it.on[0]}${Math.round(a * 10) + 200}${it.up ? 'u' : ''}`
  raw(c, `<clipPath id="${id}"><path d="M${hole.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z"/></clipPath><g clip-path="url(#${id})">`)
  flat(c, hole, tone(wallCol, glow(8)))
  /** Where each torch can hang: spots on a wall, the best first, and which way the wall is. */
  const spots: [r: number, d: number, side: number][][] = []
  if (turns) {
    // It bends off at a slant, so that its outer wall leads the eye round the corner.
    const T = 6.5
    for (const e of forks ? [-1, 1] : [turn]) {
      const [inner, outer]: [Spot, Spot] = [[e * w, L], forks ? [0, L + w * 0.9] : [-e * w, L + 0.4]]
      const off = ([r, d]: Spot, t: number): Spot => [r + e * t * 0.62, d + t]
      const n = 4
      for (let i = n - 1; i >= 0; i--) {
        const [t0, t1] = [(i * T) / n, ((i + 1) * T) / n]
        const [i0, i1, o0, o1] = [off(inner, t0), off(inner, t1), off(outer, t0), off(outer, t1)]
        if (e < 0) level(i0, o0, i1, o1)
        else level(o0, i0, o1, i1)
      }
      const [ie, oe] = [off(inner, T), off(outer, T)]
      if (e < 0) wall(ie, oe)
      else wall(oe, ie)
      if (e < 0) wall(inner, ie, 0.86)
      else wall(ie, inner, 0.86)
      const m = e < 0 ? wall(oe, outer) : wall(outer, oe)
      const near = Math.hypot(T, T * 0.62) / 2
      if (m && (plan.end === 'door' || plan.doors)) doorOn((u, v) => m(-e * (near - (forks ? 0.95 : 1.5)) + u, v), L + 1.4, -e)
      if (forks) level([Math.min(0, e * w), L], [Math.max(0, e * w), L], [0, L + w * 0.9], [e * 0.01, L + w * 0.9])
      else level([-w, e < 0 ? L : L], [w, L], e < 0 ? [-w, L] : outer, e < 0 ? outer : [w, L])
      spots.push([0.6, 1, 1.5, 2.1, 2.8].map((t): [number, number, number] => { const [r, d] = off(outer, t); return [r + (forks ? 0 : e * 0.08), d - 0.1, 0] }))
    }
  } else {
    const m = wall([-w, L], [w, L], plan.end || plan.way === 'cross' ? 1 : 0.9)
    if (m && plan.end === 'door') doorOn(m, L)
    if (m && plan.end === 'window') {
      const q = kitAt(c, z, K(c, far(L)), m, 1, true)
      q.rect(-0.5, 0.5, 0.95, 2.05, shade(col.wood, 0.8), 0.7)
      q.rect(-0.42, 0.42, 1.03, 1.97, c.time === 'night' ? '#26305a' : c.time === 'day' ? '#cfe2ee' : '#c98f86', 0.5)
      q.ln([[0, 1.03], [0, 1.97]], '#2a2018', 0.05)
      q.ln([[-0.42, 1.5], [0.42, 1.5]], '#2a2018', 0.05)
      if (c.time !== 'night') light(c, ...at(0, 1.5, L), 1.6 * K(c, far(L)), 0.5, '#e8f0ff')
    }
  }
  const parts = Math.max(1, Math.round(L / 1.6))
  for (let i = parts - 1; i >= 0; i--) {
    const [p, q] = [(i * L) / parts, ((i + 1) * L) / parts]
    level([-w, p], [w, p], [-w, q], [w, q])
  }
  // Its own steps, up into the ceiling at its far end.
  if (!turns && plan.end === 'stairs')
    for (let i = 13; i >= 0; i--) {
      const [y, d] = [i * 0.18, L - 2 + i * 0.26]
      face([at(-w, y + 0.18, d), at(w, y + 0.18, d), at(w, y + 0.18, d + 0.26), at(-w, y + 0.18, d + 0.26)], wooden ? shade(col.wood, 1.22) : shade(wallCol, 1.1), d - 1)
      face([at(-w, 0, d), at(w, 0, d), at(w, y + 0.18, d), at(-w, y + 0.18, d)], wooden ? shade(col.wood, 1.15 - i * 0.02) : shade(wallCol, 0.85), d - 1)
    }
  for (const e of [-1, 1]) {
    const m = e < 0 ? wall([-w, 0], [-w, L], 0.86) : wall([w, L], [w, 0], 0.86)
    if (!m) continue
    /** Something on this wall, so deep in. */
    const by = (d: number): Kit['m'] => (u, v) => m(-e * (d - L / 2) + u, v)
    if (plan.doors) for (let d = 1.6; d < L - 0.6; d += 2.2) doorOn(by(d), d, e)
    if (plan.way === 'cross') gapOn(by(2.6), 2.6)
    if (turns) continue
    const first = plan.doors ? 2.7 : plan.way === 'cross' ? 1.1 : 1.8
    if (e > 0) spots.push([[w, first, 1], [-w, first, -1], [w, first + 1.6, 1], [-w, first + 1.6, -1]])
    else if (!plan.end && plan.way !== 'cross') spots.push([[-w, first + 2.2, -1]])
  }
  if (plan.dark) {
    const [x, y] = at(0, h * 0.5, 4)
    raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w * 1.3 * K(c, s.deep))}" ry="${f(h * 0.7 * K(c, s.deep))}" fill="url(#under${c.id})" opacity="0.8"/>`)
  } else {
    // A torch or two on the walls, and light from further on.
    const glows = (r: number, v: number, d: number, size: number, o = 0.4): void => {
      const [x, y] = at(r, v, d)
      raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(size * K(c, far(d)))}" ry="${f(size * K(c, far(d)))}" fill="url(#glow${c.id})" opacity="${o}"/>`)
    }
    if (!turns && !plan.end) glows(0, h * 0.5, L, 1.1)
    const col = FLAMES[(it.p.style ?? '').split(' ').find((x) => FLAMES[x]) ?? '']
    for (const some of spots) {
      const v = 1.5
      const spot = some.find(([r, d, e]) => [-0.12, 0.12].every((u) => inHole(at(r - e * 0.14 + u, v + 0.2, d))))
      if (!spot) continue
      const [r1, d, e] = [spot[0] - spot[2] * 0.14, spot[1], spot[2]]
      glows(r1, v + 0.25, d, 0.75, 0.5)
      const [X, zz] = back ? [mid + r1 + d * lean, s.deep + d] : [sign * (s.half + d), mid - sign * r1 + d * lean]
      const q = kit(c, X, v, zz)
      if (e) q.beam([e * 0.13, -0.05], [0, 0], 0.05, '#26211f', 0.5)
      q.rect(-0.045, 0.045, -0.12, 0.06, '#3a2a22', 0.5)
      flame(q, 0, 0.06, 0.15, 0.28, col, 0.5)
    }
  }
  raw(c, '</g>')

  // Bars across it, then what frames the opening.
  if (plan.bars) {
    const iron = tint(c, '#2a2725', z)
    for (let r = -w + 0.18; r < w - 0.05; r += 0.24) {
      const top = rounded ? spring + (h - spring) * Math.sqrt(Math.max(0, 1 - (r / w) ** 2)) : h
      line(c, [at(r, 0, 0), at(r, top, 0)], z, { sw: Math.max(1, 0.045 * K(c, z)), ink: iron })
    }
    for (const v of [0.5, 1.6]) line(c, [at(-w, v, 0), at(w, v, 0)], z, { sw: Math.max(1.2, 0.06 * K(c, z)), ink: iron })
  }
  if (rock) {
    poly(c, hole, 'none', z, { sw: inkW(c, z) * 1.5 })
    return
  }
  const rim = tint(c, wooden ? col.wood : mix(col.wall, '#8a8274', 0.5), z)
  if (rounded) {
    const [inner, outer] = [outline(0), outline(0.24)]
    poly(c, [...outer, ...[...inner].reverse()].map(([r, v]) => at(r, v, -0.02)), rim, z)
    for (let i = 1; i < inner.length - 1; i++) line(c, [at(...inner[i], -0.02), at(...outer[i], -0.02)], z, { sw: inkW(c, z) * 0.6 })
    for (let v = 0.45; v < spring - 0.1; v += 0.45) for (const e of [-1, 1]) line(c, [at(e * w, v, -0.02), at(e * (w + 0.24), v, -0.02)], z, { sw: inkW(c, z) * 0.6 })
    return
  }
  for (const e of [-1, 1]) poly(c, [at(e * w, 0, -0.02), at(e * (w + 0.17), 0, -0.02), at(e * (w + 0.17), h, -0.02), at(e * w, h, -0.02)], rim, z)
  poly(c, [at(-w - 0.28, h, -0.03), at(w + 0.28, h, -0.03), at(w + 0.28, h + 0.2, -0.03), at(-w - 0.28, h + 0.2, -0.03)], shade(rim, 1.08), z)
}
