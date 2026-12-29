/**
 * Grows a town from its recipe: the water, a wall with gates, streets from the market to the gates and the roads
 * beyond, the great buildings, then blocks cut into plots and houses, and the fields outside. The same recipe always
 * grows the same town. Everything is on a sheet 1000 wide; draw.ts paints it.
 */
import { hashSeed } from '../places'
import { along, area, band, centre, cutOut, cutUp, firstHit, grown, inside, joined, outer, smooth, snugBox, toLine, within, type P } from './geo'
import { SITE_NAME, sideIn, slug, type Town, type TownSide, type TownSiteKind } from './words'

export interface Gate {
  id: string
  name: string
  at: P
  /** The way out of it, in radians. */
  out: number
}
export interface Site {
  what: TownSiteKind
  id: string
  name: string
  at: P
  shape: P[]
  /** Which way it faces, in radians. */
  turn: number
  /** Half its width and depth. */
  half: [number, number]
}
export interface House {
  shape: P[]
  /** The box it stands in, long side first. */
  box: [P, P, P, P]
  roof: number
}
export interface TownPlan {
  w: number
  h: number
  /** How big a house is drawn; everything else follows it. */
  k: number
  town: Town
  outline: P[]
  walls: P[][]
  towers: P[]
  gates: Gate[]
  sea: P[] | null
  river: { line: P[]; width: number } | null
  streets: { line: P[]; width: number; name?: string }[]
  roads: P[][]
  bridges: { line: P[]; width: number }[]
  piers: { from: P; to: P }[]
  blocks: P[][]
  houses: House[]
  trees: { x: number; y: number; r: number; c: number }[]
  fields: { shape: P[]; tone: number; turn: number }[]
  /** Open ground: where to draw a tuft, a dune or a rise. */
  rough: P[]
  sites: Site[]
  districts: { name: string; at: P }[]
}

type Rand = () => number
function dice(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const between = (r: Rand, a: number, b: number): number => a + r() * (b - a)
const turnOf: Record<TownSide, number | null> = { n: -Math.PI / 2, ne: -Math.PI / 4, e: 0, se: Math.PI / 4, s: Math.PI / 2, sw: (Math.PI * 3) / 4, w: Math.PI, nw: (-Math.PI * 3) / 4, centre: null }
/** How far apart two directions are. */
const apart = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const EIGHT = ['East', 'South-East', 'South', 'South-West', 'West', 'North-West', 'North', 'North-East']
const compass = (a: number): string => EIGHT[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]
const box = (at: P, half: [number, number], turn: number): P[] => {
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  return outer(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P[]).map(([a, b]) => [at[0] + a * half[0] * c - b * half[1] * s, at[1] + a * half[0] * s + b * half[1] * c]))
}
const ring = (at: P, rx: number, ry: number, n: number, r: Rand | null, wobble = 0): P[] =>
  outer(Array.from({ length: n }, (_, i) => {
    const a = ((i + (r ? between(r, -0.16, 0.16) : 0)) / n) * Math.PI * 2 + 0.2
    const f = r ? 1 + between(r, -wobble, wobble) : 1
    return [at[0] + Math.cos(a) * rx * f, at[1] + Math.sin(a) * ry * f] as P
  }))

/** Half-sizes of the great buildings and grounds, in houses. */
const FOOT: Record<TownSiteKind, [number, number]> = {
  market: [4.4, 3],
  castle: [5.6, 4.7],
  palace: [5.2, 3.8],
  temple: [4.8, 3.6],
  guildhall: [2.7, 1.9],
  barracks: [3.6, 2.7],
  academy: [3.4, 2.7],
  tower: [1.8, 1.8],
  arena: [4.4, 3.5],
  green: [4.4, 3],
  graveyard: [3.6, 2.6],
  docks: [0, 0],
  mill: [1.3, 1.3]
}

const kept = new Map<string, TownPlan>()
/** The town for a recipe, on a sheet of this shape. Remembered: growing one takes a moment. */
export function growTown(town: Town, id: string, across: number, down: number): TownPlan {
  const key = JSON.stringify([town, town.seed ?? id, Math.round((down / across) * 1000)])
  const old = kept.get(key)
  if (old) return old
  const plan = grow(town, town.seed ?? hashSeed(id), 1000, (1000 * down) / across)
  kept.set(key, plan)
  if (kept.size > 6) kept.delete(kept.keys().next().value!)
  return plan
}

function grow(town: Town, seed: number, w: number, h: number): TownPlan {
  // Every part of the town has dice of its own, so that changing one leaves the others as they were.
  const of = (salt: number): Rand => dice(Math.imul(seed ^ (salt * 0x9e3779b1), 0x85ebca6b))
  const village = town.size === 'village'
  const city = town.size === 'city'
  const k = (village ? 13 : city ? 7.4 : 9.6) * Math.min(1, h / 560)
  const sheet: P[] = outer([[0, 0], [w, 0], [w, h], [0, h]])

  // --- the lie of the land
  const r0 = of(1)
  const seaTurn = town.coast ? turnOf[town.coast]! : null
  const mid: P = [w * between(r0, 0.48, 0.52), h * between(r0, 0.5, 0.53)]
  if (seaTurn !== null) {
    mid[0] += Math.cos(seaTurn) * w * 0.1
    mid[1] += Math.sin(seaTurn) * h * 0.1
  }
  const [rx, ry] = village ? [w * 0.24, h * 0.27] : city ? [w * 0.375, h * 0.39] : [w * 0.31, h * 0.335]
  const round = ring(mid, rx, ry, village ? 9 : city ? 13 : 11, of(2), 0.085)
  let sea: P[] | null = null
  if (seaTurn !== null) {
    const r = of(3)
    const flat = Math.abs(Math.cos(seaTurn)) > 0.5
    const reach = flat ? rx * 0.62 : ry * 0.62
    const line: P[] = []
    const n = 7
    for (let i = -1; i <= n + 1; i++) {
      const t = i / n
      // A bay: the shore bends in towards the harbour.
      const bend = Math.cos((t - 0.5) * Math.PI * 1.3) * -k * 1.8 + between(r, -k * 0.8, k * 0.8)
      const d = reach - bend * 0.8
      line.push(flat ? [mid[0] + Math.cos(seaTurn) * d, h * t] : [w * t, mid[1] + Math.sin(seaTurn) * d])
    }
    const shore = smooth(line, false)
    const far: P[] = flat ? [[seaTurn === 0 ? w + 40 : -40, h * 1.3], [seaTurn === 0 ? w + 40 : -40, -h * 0.3]] : [[w * 1.3, seaTurn > 0 ? h + 40 : -40], [-w * 0.3, seaTurn > 0 ? h + 40 : -40]]
    sea = outer([...shore, ...far])
  }
  let river: TownPlan['river'] = null
  if (town.river) {
    const r = of(4)
    const width = k * (village ? 2.2 : city ? 6 : 4.6)
    // Across the map beside the middle of the town, or down through it to the sea.
    const level = seaTurn !== null ? !(Math.abs(Math.cos(seaTurn)) < 0.5) : r() < 0.72
    const off = (r() < 0.6 ? 1 : -1) * between(r, 0.36, 0.52)
    const pts: P[] = []
    const n = 6
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const wave = between(r, -1, 1) * k * 2.8
      pts.push(level ? [-30 + (w + 60) * t, mid[1] + off * ry + wave] : [mid[0] + off * rx + wave, -30 + (h + 60) * t])
    }
    let line = smooth(pts, false, 10)
    if (sea) {
      const s = sea
      const wet = line.map((p) => inside(p[0], p[1], s))
      // It stops a little way out into the sea.
      line = line.filter((_, i) => !wet[i] || !wet[Math.max(0, i - 3)] || !wet[Math.min(line.length - 1, i + 3)])
    }
    river = { line, width }
  }
  const riverBed: P[][] = river ? band(river.line, river.width) : []
  const water: P[][] = [...riverBed, ...(sea ? [sea] : [])]
  const dry = (p: P, by = 0): boolean => (!river || toLine(p[0], p[1], river.line) > river.width / 2 + by) && (!sea || (!inside(p[0], p[1], sea) && toLine(p[0], p[1], sea, true) > by))
  const outline = sea ? (cutOut([round], [sea]).sort((a, b) => area(b[0]) - area(a[0]))[0]?.[0] ?? round) : round

  // --- the market, the gates and the streets between them
  const r1 = of(5)
  let heart: P = [mid[0], mid[1]]
  for (let t = 0; t < 120; t++) {
    const p: P = [mid[0] + between(r1, -0.1, 0.1) * rx * (1 + t / 20), mid[1] + between(r1, -0.1, 0.1) * ry * (1 + t / 20)]
    if (inside(p[0], p[1], outline) && dry(p, k * 5.8)) {
      heart = p
      break
    }
  }
  const castleSite = town.sites.find((s) => s.what === 'castle' || s.what === 'palace')
  const riverWay = river ? river.line.reduce((b, p) => (Math.hypot(p[0] - heart[0], p[1] - heart[1]) < Math.hypot(b[0] - heart[0], b[1] - heart[1]) ? p : b)) : null
  const riverTurn = riverWay ? Math.atan2(riverWay[1] - heart[1], riverWay[0] - heart[0]) : null
  let castleTurn: number | null = null
  if (castleSite) {
    castleTurn = castleSite.side ? turnOf[castleSite.side] : null
    if (castleTurn === null) {
      const at = between(r1, 0, 8)
      const free = Array.from({ length: 8 }, (_, i) => ((i + at) * Math.PI) / 4 + Math.PI / 8).filter((a) => (seaTurn === null || apart(a, seaTurn) > 1.3) && (riverTurn === null || apart(a, riverTurn) > 1.2))
      castleTurn = free[0] ?? -Math.PI / 4
    }
  }
  const wantGates = village ? (sea || river ? 5 : 3) : city ? 6 : 4
  const turns: number[] = []
  const firstTurn = between(r1, -0.3, 0.3) - Math.PI / 2
  for (let i = 0; i < wantGates; i++) {
    let a = firstTurn + (i / wantGates) * Math.PI * 2 + between(r1, -0.22, 0.22)
    if (castleTurn !== null && !castleSite?.side?.includes('centre') && apart(a, castleTurn) < 0.42) a = castleTurn + (Math.sin(a - castleTurn) >= 0 ? 0.5 : -0.5)
    if (seaTurn !== null && apart(a, seaTurn) < (city ? 0.75 : 0.95)) continue
    if (turns.some((b) => apart(a, b) < 0.5)) continue
    turns.push(a)
  }
  if (!turns.length) turns.push((seaTurn ?? 0) + Math.PI)
  const nameOf = new Set<string>()
  const gates: Gate[] = []
  const streets: TownPlan['streets'] = []
  const roads: P[][] = []
  const wide = k * (village ? 0.95 : 1.35)
  const lane = k * (village ? 0.6 : 0.72)
  for (const a of turns) {
    const at = firstHit(heart, a, outline)
    // A gate never stands in the river.
    if (!dry(at, k * 2.5)) continue
    const m: P = [(heart[0] + at[0]) / 2 + between(r1, -2.6, 2.6) * k, (heart[1] + at[1]) / 2 + between(r1, -2.6, 2.6) * k]
    const line = smooth([heart, m, at], false, 10)
    streets.push({ line, width: wide })
    const out = Math.atan2(at[1] - m[1], at[0] - m[0])
    let word = compass(out)
    if (nameOf.has(word)) word = compass(a)
    for (let i = 0; nameOf.has(word); i++) word = ['Old', 'New', 'Little', 'Far'][i] ?? `Gate ${i}`
    nameOf.add(word)
    // An open town has only the road there, no gate.
    const way = `${word} ${town.walls ? 'Gate' : 'Road'}`
    gates.push({ id: slug(way), name: way, at, out })
    // The road turns away from water it would otherwise run along; one straight crossing is a bridge.
    const edge: P[] = [[-40, -40], [w + 40, -40], [w + 40, h + 40], [-40, h + 40]]
    let end = at
    let least = Infinity
    for (const turn of [between(r1, -0.3, 0.3), 0.55, -0.55, 0.9, -0.9]) {
      const e = firstHit(at, out + turn, edge)
      const wetness = along([at, e], k).filter((p) => !dry(p, k)).length
      if (wetness < least) [end, least] = [e, wetness]
      if (!wetness) break
    }
    const bend: P = [(at[0] + end[0]) / 2 + between(r1, -2.4, 2.4) * k, (at[1] + end[1]) / 2 + between(r1, -2.4, 2.4) * k]
    roads.push(smooth([at, bend, end], false, 10))
  }
  // Lanes round the market, so that streets meet.
  const loops = village ? [] : city ? [0.36, 0.68] : [0.56]
  for (const f of loops) {
    const loop = outline.map((p): P => [heart[0] + (p[0] - heart[0]) * f, heart[1] + (p[1] - heart[1]) * f])
    // Broken where the water is.
    const pts = along(loop, k, true)
    let run: P[] = []
    const parts: P[][] = []
    for (const p of [...pts, pts[0]]) {
      if (dry(p, k * 1.2)) run.push(p)
      else {
        if (run.length > 4) parts.push(run)
        run = []
      }
    }
    if (run.length > 4) parts.push(run)
    for (const line of parts) streets.push({ line, width: lane * 1.15 })
  }
  // A few more ways in a city, from the first loop out to the wall.
  if (city)
    for (let i = 0; i < gates.length; i++) {
      const [a, b] = [turns[i], turns[(i + 1) % gates.length]]
      if (a === undefined || b === undefined) continue
      const gap = Math.atan2(Math.sin(b - a), Math.cos(b - a))
      const m = a + (gap <= 0.4 ? gap + Math.PI * 2 : gap) / 2
      if (gap < 0.7) continue
      const to = firstHit(heart, m, outline)
      const from: P = [heart[0] + (to[0] - heart[0]) * 0.36, heart[1] + (to[1] - heart[1]) * 0.36]
      if (along([from, to], k).every((p) => dry(p, k * 1.5))) streets.push({ line: [from, to], width: lane * 1.15 })
    }
  if (river) {
    const riverLine = river.line
    // A quay along each bank.
    for (const s of [1, -1]) {
      const bank = riverLine.map((p, i): P => {
        const q = riverLine[Math.min(riverLine.length - 1, i + 1)]
        const o = riverLine[Math.max(0, i - 1)]
        const len = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1
        const d = (river!.width / 2 + lane * 0.6) * s
        return [p[0] - ((q[1] - o[1]) / len) * d, p[1] + ((q[0] - o[0]) / len) * d]
      })
      const inTown = bank.filter((p) => inside(p[0], p[1], outline) && (!sea || !inside(p[0], p[1], sea)))
      if (inTown.length > 3 && !village) streets.push({ line: inTown, width: lane })
    }
  }
  const bridges: TownPlan['bridges'] = []
  if (river)
    for (const s of [...streets.filter((x) => x.width === wide), ...roads.map((line) => ({ line, width: wide * 0.8 }))]) {
      const wet = along(s.line, 1.5).filter((p) => toLine(p[0], p[1], river!.line) <= river!.width / 2 + k * 0.35 && (!sea || !inside(p[0], p[1], sea)))
      if (wet.length < 3) continue
      const [a, b] = [wet[0], wet[wet.length - 1]]
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < river.width * 4 && !bridges.some((x) => Math.hypot(x.line[0][0] - a[0], x.line[0][1] - a[1]) < k * 5)) bridges.push({ line: [a, b], width: wide * 1.5 })
    }

  // --- the great buildings and open grounds
  const r2 = of(6)
  const sites: Site[] = []
  const ids = new Set<string>(gates.map((g) => g.id))
  const add = (s: Town['sites'][number], at: P, turn: number, half: [number, number], shape: P[]): void => {
    const name = s.name ?? SITE_NAME[s.what]
    let id = s.id ?? slug(name)
    for (let i = 2; ids.has(id); i++) id = `${s.id ?? slug(name)}-${i}`
    ids.add(id)
    sites.push({ what: s.what, id, name, at, shape, turn, half })
  }
  const main = streets.filter((s) => s.width === wide)
  const piers: TownPlan['piers'] = []
  const order: TownSiteKind[] = ['market', 'castle', 'palace', 'temple', 'arena', 'barracks', 'academy', 'graveyard', 'green', 'guildhall', 'tower', 'docks', 'mill']
  for (const s of [...town.sites].sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what))) {
    const f = FOOT[s.what]
    const half: [number, number] = [f[0] * k * (city && s.what !== 'market' ? 1.15 : 1), f[1] * k * (city && s.what !== 'market' ? 1.15 : 1)]
    if (s.what === 'docks') {
      const spot = harbour(s.side)
      if (spot) add(s, spot, 0, [k * 2, k * 2], [])
      continue
    }
    if (s.what === 'market' && !sites.length && (!s.side || s.side === 'centre')) {
      const turn = main[0] ? Math.atan2(main[0].line[4][1] - heart[1], main[0].line[4][0] - heart[0]) : 0
      const t = ((turn + Math.PI / 4) % (Math.PI / 2)) - Math.PI / 4
      add(s, heart, t, half, box(heart, half, t))
      continue
    }
    // Try spots, and keep the one with the least in its way.
    const want = s.side ? turnOf[s.side] : s.what === 'castle' || s.what === 'palace' ? castleTurn : null
    let best: { at: P; turn: number; bad: number } | null = null
    for (let t = 0; t < 90; t++) {
      const a = want !== null ? want + between(r2, -0.34, 0.34) * (t > 45 && !s.side ? 5 : 1) : between(r2, 0, Math.PI * 2)
      const edge = firstHit(heart, a, outline)
      const far = s.what === 'mill' ? between(r2, 1.25, 1.5) : s.what === 'castle' ? between(r2, 0.86, 1) : s.side === 'centre' ? between(r2, 0.2, 0.45) : s.what === 'graveyard' && !town.walls ? between(r2, 0.75, 0.95) : between(r2, 0.3, 0.78)
      const at: P = [heart[0] + (edge[0] - heart[0]) * far, heart[1] + (edge[1] - heart[1]) * far]
      const reach = Math.max(half[0], half[1])
      const near = main.reduce((b, l) => (toLine(at[0], at[1], l.line) < toLine(at[0], at[1], b.line) ? l : b), main[0])
      const i = near ? near.line.reduce((b, p, j) => (Math.hypot(p[0] - at[0], p[1] - at[1]) < Math.hypot(near.line[b][0] - at[0], near.line[b][1] - at[1]) ? j : b), 0) : 0
      const p0 = near?.line[Math.max(0, i - 1)] ?? heart
      const p1 = near?.line[Math.min(near.line.length - 1, i + 1)] ?? edge
      let turn = Math.atan2(p1[1] - p0[1], p1[0] - p0[0])
      turn = ((((turn + Math.PI / 4) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)) - Math.PI / 4
      if (s.what === 'castle' || s.what === 'mill') turn = 0
      let bad = 0
      const toStreet = near ? toLine(at[0], at[1], near.line) : 0
      const cross = Math.max(0, Math.min(half[0], half[1]) + wide * 0.4 - toStreet)
      bad += cross * 3
      // By a main street, but not on it.
      if (s.what !== 'mill' && s.what !== 'castle') bad += Math.max(0, toStreet - reach * 1.7) * 0.5
      if (!dry(at, reach + k * 0.6)) bad += 1 + [at, ...along(s.what === 'castle' ? ring(at, half[0], half[1], 7, null) : box(at, half, turn), k, true)].filter((p) => !dry(p, k * 0.5)).length * 60
      for (const o of sites) bad += Math.max(0, reach + Math.max(o.half[0], o.half[1]) + k * 1.2 - Math.hypot(at[0] - o.at[0], at[1] - o.at[1])) * 6
      for (const g of gates) bad += Math.max(0, reach + k * 2.2 - Math.hypot(at[0] - g.at[0], at[1] - g.at[1])) * 4
      if (s.what !== 'castle' && s.what !== 'mill') bad += box(at, half, turn).filter((p) => !inside(p[0], p[1], outline)).length * 20
      if (s.what === 'mill' && roads.some((l) => toLine(at[0], at[1], l) < k * 2.2)) bad += 50
      if (at[0] < reach + 30 || at[1] < reach + 30 || at[0] > w - reach - 30 || at[1] > h - reach - 30) bad += 150
      if (!best || bad < best.bad) best = { at, turn, bad }
    }
    if (!best) continue
    const shape = s.what === 'castle' ? ring(best.at, half[0], half[1], 7, null) : s.what === 'green' || s.what === 'arena' ? smooth(ring(best.at, half[0], half[1], 8, s.what === 'green' ? r2 : null, 0.1), true, 5) : box(best.at, half, best.turn)
    add(s, best.at, best.turn, half, outer(shape))
  }
  /** Piers out into the deepest water by the town; returns the spot on the shore between them. */
  function harbour(side?: TownSide): P | null {
    const r = of(7)
    const shore = sea ? along(sea, k * 0.8, true) : river ? along(river.line, k * 0.8) : []
    const want = side ? turnOf[side] : null
    const spots = shore.filter((p) => inside(heart[0] + (p[0] - heart[0]) * 0.96, heart[1] + (p[1] - heart[1]) * 0.96, round) && p[0] > 30 && p[0] < w - 30 && p[1] > 30 && p[1] < h - 30)
    if (!spots.length) return null
    const score = (p: P): number => Math.hypot(p[0] - heart[0], p[1] - heart[1]) + (want !== null ? apart(Math.atan2(p[1] - heart[1], p[0] - heart[0]), want) * 200 : 0) + bridges.reduce((s, b) => s + Math.max(0, k * 6 - toLine(p[0], p[1], b.line)) * 8, 0)
    const c = spots.reduce((b, p) => (score(p) < score(b) ? p : b))
    const at = spots.indexOf(c)
    const n = village ? 2 : sea ? (city ? 6 : 4) : 3
    for (let i = 0; i < n; i++) {
      const p = spots[at + Math.round((i - (n - 1) / 2) * (sea ? 4.2 : 3.4))]
      if (!p) continue
      if (sea) {
        const long = k * between(r, 3.4, 6)
        const a = seaTurn!
        piers.push({ from: [p[0] - Math.cos(a) * k * 0.6, p[1] - Math.sin(a) * k * 0.6], to: [p[0] + Math.cos(a) * long, p[1] + Math.sin(a) * long] })
      } else {
        const j = river!.line.reduce((b, q, m) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(river!.line[b][0] - p[0], river!.line[b][1] - p[1]) ? m : b), 0)
        const q = river!.line[Math.min(river!.line.length - 1, j + 1)]
        const o = river!.line[Math.max(0, j - 1)]
        const len = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1
        const nrm: P = [-(q[1] - o[1]) / len, (q[0] - o[0]) / len]
        const s = nrm[0] * (heart[0] - p[0]) + nrm[1] * (heart[1] - p[1]) >= 0 ? 1 : -1
        const e = river!.width / 2
        piers.push({ from: [p[0] + nrm[0] * s * (e + k * 0.4), p[1] + nrm[1] * s * (e + k * 0.4)], to: [p[0] + nrm[0] * s * e * 0.35, p[1] + nrm[1] * s * e * 0.35] })
      }
    }
    if (!piers.length) return c
    return piers.reduce((s, p): P => [s[0] + p.from[0] / piers.length, s[1] + p.from[1] / piers.length], [0, 0] as P)
  }

  // --- blocks, plots and houses
  const r3 = of(8)
  const grounds = sites.filter((s) => s.shape.length && s.what !== 'mill')
  const kept0: P[][] = [
    ...streets.flatMap((s) => band(s.line, s.width)),
    ...(river ? band(river.line, river.width + k * 0.9) : []),
    ...grounds.flatMap((s) => grown([s.shape], s.what === 'castle' ? k * 1.35 : s.what === 'market' ? 0 : k * 0.35).map((q) => q[0]))
  ]
  const blocked = joined(kept0).flat()
  // Open towns spill out along the roads; a wall holds the houses in.
  const inner = town.walls ? grown([outline], -k * 1.15).map((q) => q[0]) : [outline]
  const land = cutOut(inner, [...blocked, ...(sea ? grown([sea], k * 0.9).map((q) => q[0]) : [])])
  const want = k * k * (village ? 46 : city ? 34 : 34)
  const blocks = land
    .flatMap((q) => cutUp(q, want, lane, r3))
    .map((q) => q[0])
    .filter((q) => area(q) > k * k * 2.2)
  const houses: House[] = []
  const trees: TownPlan['trees'] = []
  const tree = (x: number, y: number, s: number): void => void trees.push({ x, y, r: s, c: Math.floor(r3() * 3) })
  const size = Math.max(rx, ry)
  const depth = k * 1.45
  for (const b of blocks) {
    const c = centre(b)
    const far = Math.hypot((c[0] - heart[0]) / rx, (c[1] - heart[1]) / ry)
    const plot = k * k * (village ? 2.1 : far < 0.42 ? 1.35 : far < 0.75 ? 1.7 : 2.2)
    // Houses thin out towards the edge, faster where no wall holds them in.
    const empty = village ? 0.3 + far * 0.35 : town.walls ? (far < 0.6 ? 0.02 : far < 0.85 ? 0.1 : 0.24) : far < 0.45 ? 0.04 : Math.min(0.75, (far - 0.35) * 0.95)
    const yard = grown([b], -depth)
    for (const lot of cutUp([b], plot, 0, r3).map((q) => q[0])) {
      let front = 0
      for (let i = 0, j = lot.length - 1; i < lot.length; j = i++) {
        const m: P = [(lot[i][0] + lot[j][0]) / 2, (lot[i][1] + lot[j][1]) / 2]
        if (toLine(m[0], m[1], b, true) < 0.4) front += Math.hypot(lot[i][0] - lot[j][0], lot[i][1] - lot[j][1])
      }
      if (front < k * 0.45) continue
      const at = centre(lot)
      if (r3() < empty) {
        if (r3() < 0.7) tree(at[0], at[1], k * between(r3, 0.3, 0.46))
        continue
      }
      const body = grown([lot], -k * 0.055, 'sharp')[0]?.[0]
      if (!body) continue
      const street = yard.length ? cutOut([body], yard.map((q) => q[0])).sort((x, y) => area(y[0]) - area(x[0]))[0]?.[0] : body
      if (!street || area(street) < k * k * 0.28) continue
      houses.push({ shape: street, box: snugBox(street), roof: Math.floor(r3() * 6) })
    }
    // Trees and gardens behind the houses.
    for (const q of grown([b], -depth - k * 0.4)) {
      const m = centre(q[0])
      const n = Math.min(village ? 7 : 4, Math.round(area(q[0]) / (k * k * 2.4)))
      for (let i = 0; i < n; i++) {
        const p: P = [m[0] + between(r3, -1.3, 1.3) * k, m[1] + between(r3, -1.1, 1.1) * k]
        if (inside(p[0], p[1], q[0])) tree(p[0], p[1], k * between(r3, 0.26, 0.42))
      }
    }
  }
  // A few houses along each road outside.
  const r4 = of(9)
  for (const road of roads) {
    const pts = along(road, k * 1.45)
    const n = village ? 4 : Math.round(between(r4, 4, city ? 12 : 9))
    for (let i = town.walls ? 3 : 1; i < Math.min(pts.length - 1, n); i++)
      for (const s of [1, -1]) {
        if (r4() < 0.3 + i * 0.05) continue
        const a = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0])
        const at: P = [pts[i][0] - Math.sin(a) * s * k * 1.25, pts[i][1] + Math.cos(a) * s * k * 1.25]
        if (inside(at[0], at[1], outline) || !dry(at, k * 1.2) || at[0] < 26 || at[1] < 26 || at[0] > w - 26 || at[1] > h - 26) continue
        if (roads.some((l) => toLine(at[0], at[1], l) < k * 0.95) || sites.some((o) => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < Math.max(...o.half) + k * 1.3)) continue
        const shape = box(at, [k * between(r4, 0.5, 0.68), k * between(r4, 0.36, 0.48)], a)
        houses.push({ shape, box: snugBox(shape), roof: Math.floor(r4() * 6) })
      }
  }

  // --- the wall
  const walls: P[][] = []
  const towers: P[] = []
  if (town.walls) {
    const castle = sites.find((s) => s.what === 'castle')
    const open = (p: P): boolean => (sea !== null && (inside(p[0], p[1], sea) || toLine(p[0], p[1], sea, true) < k * 0.5)) || (river !== null && toLine(p[0], p[1], river.line) < river.width / 2) || (castle !== undefined && inside(p[0], p[1], castle.shape))
    // Walk the wall, corners kept, and break it at the water and the castle.
    const pts: P[] = []
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]
      pts.push(...along([p, q], 2).slice(0, -1), ...(Math.hypot(q[0] - p[0], q[1] - p[1]) < 2 ? [p] : []))
    })
    const start = Math.max(0, pts.findIndex(open))
    let run: P[] = []
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[(i + start) % pts.length]
      if (open(p) || (i === pts.length && start >= 0)) {
        if (i === pts.length && !open(p)) run.push(p)
        if (run.length > 6) walls.push(run)
        run = []
      } else run.push(p)
    }
    for (const line of walls) {
      const ends = along(line, k * 5.2)
      for (const p of [...ends, line[line.length - 1]]) if (!towers.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < k * 2.4) && !gates.some((g) => Math.hypot(p[0] - g.at[0], p[1] - g.at[1]) < k * 2.6)) towers.push(p)
    }
  }

  // --- the country round about
  const r5 = of(10)
  const unit = Math.max(w, h) / 1000
  const margin = 26 * unit
  const country = outer([[margin, margin], [w - margin, margin], [w - margin, h - margin], [margin, h - margin]])
  const away = joined([
    ...grown([outline], k * (town.walls ? 3 : 1.4)).map((q) => q[0]),
    ...(river ? band(river.line, river.width + k * 1.6) : []),
    ...(sea ? grown([sea], k * 1.6).map((q) => q[0]) : []),
    ...roads.flatMap((l) => band(l, k * 2.1)),
    ...sites.filter((s) => s.what === 'mill' || s.what === 'castle').flatMap((s) => grown([s.shape], k * 1.6).map((q) => q[0])),
    // The title, the compass and the scale.
    outer([[0, 0], [Math.min(w * 0.62, 470 * unit), 0], [Math.min(w * 0.62, 470 * unit), 66 * unit], [0, 66 * unit]]),
    outer([[w - 112 * unit, h - 128 * unit], [w, h - 128 * unit], [w, h], [w - 112 * unit, h]]),
    outer([[0, h - 56 * unit], [250 * unit, h - 56 * unit], [250 * unit, h], [0, h]])
  ]).flat()
  const fields: TownPlan['fields'] = []
  const rough: P[] = []
  const tilled = { fields: 0.62, forest: 0.24, hills: 0.36, moor: 0.26, desert: 0.1, snow: 0.4 }[town.country]
  const wooded = { fields: 0.2, forest: 0.72, hills: 0.26, moor: 0.12, desert: 0.03, snow: 0.3 }[town.country]
  // House by house the outlying ones keep their ground.
  const outlying = houses.filter((q) => !inside(q.box[0][0], q.box[0][1], outline)).map((q) => centre(q.shape))
  for (const c of cutOut([country], away).flatMap((q) => cutUp(q, 4600 * (village ? 1.5 : 1), 0, r5))) {
    const p = c[0]
    if (area(p) < 500 || c.length > 1) continue
    const m = centre(p)
    const roll = r5()
    // Fields lie near the town; the far ground is left to itself.
    const distance = Math.hypot((m[0] - mid[0]) / rx, (m[1] - mid[1]) / ry)
    if (roll < tilled * (distance > 2.1 ? 0.6 : 1)) {
      const shape = grown([p], -4)[0]?.[0]
      if (shape && !outlying.some((q) => inside(q[0], q[1], shape))) fields.push({ shape, tone: Math.floor(r5() * 5), turn: between(r5, 0, 180) })
    } else if (roll < tilled + wooded) {
      const n = Math.round(area(p) / 62)
      const [x0, x1] = [Math.min(...p.map((q) => q[0])), Math.max(...p.map((q) => q[0]))]
      const [y0, y1] = [Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))]
      const got: P[] = []
      for (let i = 0; i < n; i++) {
        const q: P = [between(r5, x0, x1), between(r5, y0, y1)]
        if (within(q[0], q[1], c) && toLine(q[0], q[1], p, true) > 1 && !outlying.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < k * 1.1)) got.push(q)
      }
      for (const q of got.sort((a, b) => a[1] - b[1])) trees.push({ x: q[0], y: q[1], r: between(r5, 3.1, 4.7), c: Math.floor(r5() * 3) })
    } else {
      const n = Math.max(1, Math.round(area(p) / 1500))
      for (let i = 0; i < n * 3 && i < 24; i++) {
        const q: P = [m[0] + between(r5, -34, 34), m[1] + between(r5, -30, 30)]
        if (within(q[0], q[1], c) && toLine(q[0], q[1], p, true) > 9 && !rough.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < 24)) rough.push(q)
      }
    }
  }

  // --- names
  town.streets.forEach((name, i) => {
    const s = main[i]
    if (s) s.name = name
  })
  return {
    w,
    h,
    k,
    town,
    outline,
    walls,
    towers,
    gates,
    sea,
    river,
    streets,
    roads,
    bridges,
    piers,
    blocks,
    houses,
    trees,
    fields,
    rough,
    sites,
    districts: quarters(town, { heart, outline, sites, river: river?.line ?? null, seaTurn, dry: (p) => dry(p, k * 2), size })
  }
}

/** Where each district lies: by the side it is given, or by what its name says; the rest take what room is left. */
function quarters(town: Town, o: { heart: P; outline: P[]; sites: Site[]; river: P[] | null; seaTurn: number | null; dry: (p: P) => boolean; size: number }): TownPlan['districts'] {
  const out: TownPlan['districts'] = []
  const by = (what: TownSiteKind[]): number | null => {
    const s = o.sites.find((x) => what.includes(x.what))
    return s ? Math.atan2(s.at[1] - o.heart[1], s.at[0] - o.heart[0]) : null
  }
  const taken: number[] = []
  const place = (name: string, turn: number, far = 0.62): void => {
    let at: P = o.heart
    for (const f of [far, far + 0.12, far - 0.14, far + 0.22]) {
      const e = firstHit(o.heart, turn, o.outline)
      at = [o.heart[0] + (e[0] - o.heart[0]) * f, o.heart[1] + (e[1] - o.heart[1]) * f]
      if (o.dry(at)) break
    }
    taken.push(turn)
    out.push({ name, at })
  }
  const later: string[] = []
  for (const d of town.districts) {
    const word = d.name.toLowerCase()
    const side = d.side ?? sideIn(word)
    const near = o.river && !side ? o.river.reduce((b, p) => (Math.hypot(p[0] - o.heart[0], p[1] - o.heart[1]) < Math.hypot(b[0] - o.heart[0], b[1] - o.heart[1]) ? p : b)) : null
    const turn = side
      ? turnOf[side]
      : /river|bank|water|bridge/.test(word) && near
        ? Math.atan2(near[1] - o.heart[1], near[0] - o.heart[0])
        : /dock|quay|harbou?r|sea|fish|sail/.test(word) && (o.seaTurn !== null || by(['docks']) !== null)
          ? (by(['docks']) ?? o.seaTurn)
          : /castle|high|upper|noble|king|crown|hill/.test(word)
            ? by(['castle', 'palace'])
            : /temple|holy|priest|abbey/.test(word)
              ? by(['temple'])
              : undefined
    if (turn === undefined || (turn === null && side !== 'centre') || (turn !== null && taken.some((t) => apart(t, turn) < 0.3))) later.push(d.name)
    else if (turn === null) place(d.name, 0.6, 0.3)
    else place(d.name, turn)
  }
  for (const name of later) {
    let best = 0
    let room = -1
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const e = firstHit(o.heart, a, o.outline)
      const free = Math.min(Math.PI, ...taken.map((t) => apart(t, a))) * (Math.hypot(e[0] - o.heart[0], e[1] - o.heart[1]) / o.size + 0.3) - o.sites.reduce((s, x) => s + (Math.hypot(o.heart[0] + (e[0] - o.heart[0]) * 0.62 - x.at[0], o.heart[1] + (e[1] - o.heart[1]) * 0.62 - x.at[1]) < Math.max(...x.half) + 12 ? 0.4 : 0), 0)
      if (free > room) {
        room = free
        best = a
      }
    }
    place(name, best)
  }
  return out
}

/** A house near a spot in the town that nothing else has taken: where to put the mark of a shop or a hideout. */
export function houseNear(plan: TownPlan, at: P, taken: P[]): P | null {
  let best: P | null = null
  let score = Infinity
  for (const q of plan.houses) {
    const c = centre(q.shape)
    if (taken.some((t) => Math.hypot(t[0] - c[0], t[1] - c[1]) < plan.k * 3.2)) continue
    const d = Math.hypot(c[0] - at[0], c[1] - at[1])
    if (d < score && d > plan.k * 1.2) {
      score = d
      best = c
    }
  }
  return best
}

/** Part way out from the market to one side of the town ("north", "south-east", "centre"). */
export function sideSpot(plan: TownPlan, words: string): P | null {
  const side = sideIn(words)
  if (!side) return null
  const from = plan.streets[0]?.line[0] ?? centre(plan.outline)
  const turn = turnOf[side]
  if (turn === null) return from
  const e = firstHit(from, turn, plan.outline)
  return [from[0] + (e[0] - from[0]) * 0.65, from[1] + (e[1] - from[1]) * 0.65]
}
