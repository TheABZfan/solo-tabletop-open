import { formatCell, parseCell } from './grid'
import { areaHas } from './movement'
import { SWIM_DEPTH, terrainOf } from './terrain'
import { fillColor, stuffOf } from './mapStuff'
import type { MapPoint, Shape } from './scene'

/**
 * Bridges on a battlemap. The GM says where one goes and what it is made of; this works out the rest: it finds the
 * banks, lets both ends rest on them (a bridge exactly as wide as the water looks half built, 2026-12-29), and gives
 * it its rails. What is kept on the map is ordinary ground people walk on, with a `bridge` mark that says how it is
 * painted (renderer: bridgePaint.ts), and lines for the rails.
 */
interface BridgeKind {
  name: string
  fill: string
  /** Squares wide when nothing is said. */
  width: number
  rail?: { style: 'wall' | 'railing' | 'rope' | 'chain' | 'iron-fence'; height: number; width?: number; fill?: string }
}

export const BRIDGE_STYLES = ['stone', 'grand', 'wood', 'log', 'planks', 'rope', 'iron', 'drawbridge', 'pontoon', 'rock', 'ice', 'roots', 'bone', 'light'] as const
export type BridgeStyle = (typeof BRIDGE_STYLES)[number]

export const BRIDGES: Record<BridgeStyle, BridgeKind> = {
  stone: { name: 'Stone bridge', fill: 'cobble', width: 2, rail: { style: 'wall', height: 3, width: 0.3, fill: 'stone#8d887e' } },
  grand: { name: 'Grand bridge', fill: 'limestone', width: 4, rail: { style: 'wall', height: 4, width: 0.4 } },
  wood: { name: 'Wooden bridge', fill: 'planks', width: 2, rail: { style: 'railing', height: 3 } },
  log: { name: 'Log bridge', fill: 'wood', width: 1 },
  planks: { name: 'Planks', fill: 'pale-wood', width: 1 },
  rope: { name: 'Rope bridge', fill: 'planks', width: 1, rail: { style: 'rope', height: 3 } },
  iron: { name: 'Iron bridge', fill: 'metal', width: 2, rail: { style: 'iron-fence', height: 4 } },
  drawbridge: { name: 'Drawbridge', fill: 'dark-wood', width: 2, rail: { style: 'chain', height: 2 } },
  pontoon: { name: 'Bridge of boats', fill: 'planks', width: 2 },
  rock: { name: 'Natural stone bridge', fill: 'rock#6f6a62', width: 2 },
  ice: { name: 'Ice bridge', fill: 'ice', width: 2 },
  roots: { name: 'Bridge of living roots', fill: 'wood#5b4a30', width: 1 },
  bone: { name: 'Bridge of bones', fill: 'bone', width: 1 },
  light: { name: 'Bridge of light', fill: '#8fd8ff', width: 1 }
}

/** What the map keeps on the piece of ground that is a bridge. Its corners run: start, along one side, across, and back. */
export interface BridgeMark {
  style: BridgeStyle
  /** Where the ground ends under it, as parts of its length. */
  banks: [number, number]
  /** This end hangs broken over the gap. */
  broken?: 'start' | 'end'
}

/** The bridge mark of a shape, if it has one. */
export const bridgeOf = (s: Shape): BridgeMark | undefined => (s.type === 'polygon' ? (s.bridge as BridgeMark | undefined) : undefined)

/** What the GM asks for. */
export interface BridgeAsk {
  from: MapPoint
  to: MapPoint
  width?: number
  style?: BridgeStyle
  fill?: string
  rails?: boolean
  broken?: boolean
  gap?: number
  elevation?: number
  says?: string
  note?: string
}

type P = { x: number; y: number }
type Area = Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>
const isArea = (s: Shape): s is Area => s.type === 'rect' || s.type === 'circle' || s.type === 'polygon'

const GAPS = new Set(['shallow-water', 'water', 'deep-water', 'rapids', 'thin-ice', 'acid', 'tar', 'quicksand', 'slime', 'lava', 'ditch', 'pit', 'marsh', 'stakes'])

export interface BridgeGround {
  grid: { cols: number; rows: number }
  map: Shape[]
  background?: string
  /** An upper floor: nothing drawn is open air. */
  upper?: boolean
}

/** Is there something to cross here: water, a drop, a pit, lava? */
export function mustCross(g: BridgeGround): (x: number, y: number) => boolean {
  const areas = g.map.filter((s): s is Area => isArea(s) && s.kind !== 'prop' && !bridgeOf(s)).reverse()
  const kinds = areas.map((a) => {
    if (a.kind === 'void') return true
    if (a.kind === 'wall') return false
    const t = terrainOf(a)
    return (t && GAPS.has(t)) || a.kind === 'water' || (a.elevation ?? 0) <= -SWIM_DEPTH
  })
  const under = g.upper ? !g.background : g.background === 'water' || g.background === 'lava'
  return (x, y) => {
    const i = areas.findIndex((a) => {
      try {
        return areaHas(a, x, y)
      } catch {
        return false
      }
    })
    return i < 0 ? under : kinds[i]
  }
}

/** How far a bridge rests on each bank, in squares: enough that the uneven edge of the water never shows past it. */
const REST = 0.8
const STEP = 0.1
const round = (n: number): number => Math.round(n * 100) / 100

/** Lay one bridge: its deck (two pieces when it is broken), its rails, and what the GM should know. */
export function layBridge(ask: BridgeAsk, ground: BridgeGround): { deck: Shape[]; rails: Shape[]; words: string } {
  const style = ask.style ?? 'stone'
  const kind = BRIDGES[style]
  const { cols, rows } = ground.grid
  const W = ask.width ?? kind.width
  // The middle line of the deck, and whether it runs straight along the squares.
  let a: P
  let b: P
  let square = false
  if (typeof ask.from === 'string' && typeof ask.to === 'string') {
    const [p, q] = [parseCell(ask.from), parseCell(ask.to)]
    const [dx, dy] = [Math.sign(q.col - p.col), Math.sign(q.row - p.row)]
    square = !dx || !dy
    if (square) {
      // Its width is counted east or south of the squares given, like a door's.
      if (dx) [a, b] = [{ x: p.col + (dx > 0 ? 0 : 1), y: p.row + W / 2 }, { x: q.col + (dx > 0 ? 1 : 0), y: p.row + W / 2 }]
      else [a, b] = [{ x: p.col + W / 2, y: p.row + (dy < 0 ? 1 : 0) }, { x: p.col + W / 2, y: q.row + (dy < 0 ? 0 : 1) }]
    } else {
      const len = Math.hypot(q.col - p.col, q.row - p.row)
      const [ux, uy] = [((q.col - p.col) / len) * 0.5, ((q.row - p.row) / len) * 0.5]
      a = { x: p.col + 0.5 - ux, y: p.row + 0.5 - uy }
      b = { x: q.col + 0.5 + ux, y: q.row + 0.5 + uy }
    }
  } else {
    const at = (r: MapPoint): P => {
      if (Array.isArray(r)) return { x: r[0], y: r[1] }
      const c = parseCell(r)
      return { x: c.col + 0.5, y: c.row + 0.5 }
    }
    a = at(ask.from)
    b = at(ask.to)
  }
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const [ux, uy] = [(b.x - a.x) / L, (b.y - a.y) / L]
  const [nx, ny] = [-uy, ux]
  const point = (t: number, v: number): P => ({ x: a.x + ux * t + nx * v, y: a.y + uy * t + ny * v })
  const inMap = (t: number): boolean => {
    const p = point(t, 0)
    return p.x >= -0.01 && p.y >= -0.01 && p.x <= cols + 0.01 && p.y <= rows + 0.01
  }
  const cross = mustCross(ground)
  const lanes = Math.max(3, Math.ceil(W * 2) + 1)
  const across = Array.from({ length: lanes }, (_, i) => -W / 2 + 0.05 + ((W - 0.1) * i) / (lanes - 1))
  const over = (t: number): boolean => inMap(t) && across.some((v) => { const p = point(t, v); return cross(p.x, p.y) })

  // Where the ground ends: the first and last spot of the length asked for with nothing under it, followed outwards.
  let [t0, t1] = [0, L]
  let bank0 = Infinity
  let bank1 = -Infinity
  for (let t = STEP / 2; t < L; t += STEP) if (over(t)) {
    bank0 = Math.min(bank0, t)
    bank1 = Math.max(bank1, t)
  }
  const said: string[] = []
  const where = (t: number): string => {
    const p = point(t, 0)
    // Told by the squares it was asked for: the first of its width.
    if (square) p[ux ? 'y' : 'x'] -= W / 2 - 0.5
    return formatCell({ col: Math.max(0, Math.min(cols - 1, Math.floor(p.x))), row: Math.max(0, Math.min(rows - 1, Math.floor(p.y))) })
  }
  if (bank0 <= bank1) {
    while (over(bank0 - STEP)) bank0 -= STEP
    while (over(bank1 + STEP)) bank1 += STEP
    const snap = (t: number, up: boolean): number => (square ? (up ? Math.ceil(t - 0.02) : Math.floor(t + 0.02)) : t)
    const [want0, want1] = [snap(Math.min(0, bank0 - REST), false), snap(Math.max(L, bank1 + REST), true)]
    t0 = want0
    t1 = want1
    while (!inMap(t0)) t0 += STEP
    while (!inMap(t1)) t1 -= STEP
    if (square) [t0, t1] = [Math.ceil(t0 - 0.05), Math.floor(t1 + 0.05)]
    if (t0 < -0.3 || t1 > L + 0.3) said.push(`lengthened so both ends rest on the banks: it now runs ${where(t0 + 0.4)} to ${where(t1 - 0.4)}`)
    if (bank0 - t0 < 0.3 || bank1 - t1 > -0.3) said.push('it runs off the edge of the map')
  } else {
    bank0 = 0
    bank1 = L
    said.push('there is no water or drop under it')
  }

  const long = t1 - t0
  const share = (t: number): number => round(Math.max(0, Math.min(1, (t - t0) / long)))
  const corner = (t: number, v: number): [number, number] => {
    const p = point(t, v)
    return [round(Math.max(0, Math.min(cols, p.x))), round(Math.max(0, Math.min(rows, p.y)))]
  }
  const fill = ask.fill ?? kind.fill
  const piece = (from: number, to: number, broken?: BridgeMark['broken']): Shape => ({
    type: 'polygon',
    points: [corner(from, -W / 2), corner(to, -W / 2), corner(to, W / 2), corner(from, W / 2)],
    kind: 'floor',
    fill,
    bridge: {
      style,
      banks: [round(Math.max(0, Math.min(1, (t0 + share(bank0) * long - from) / (to - from)))), round(Math.max(0, Math.min(1, (t0 + share(bank1) * long - from) / (to - from))))],
      ...(broken ? { broken } : {})
    },
    ...(ask.elevation !== undefined ? { elevation: ask.elevation } : {}),
    ...(ask.says ? { says: ask.says } : {}),
    ...(ask.note ? { note: ask.note } : {})
  })
  // Broken: the middle is gone.
  const wide = bank1 - bank0
  const gap = Math.min(ask.gap ?? Math.max(1, Math.round(wide / 3)), Math.max(0.5, long - 1))
  const [g0, g1] = [(bank0 + bank1 - gap) / 2, (bank0 + bank1 + gap) / 2].map((t) => (square ? t0 + Math.round(t - t0) : t))
  const parts: [number, number, BridgeMark['broken']?][] = ask.broken ? [[t0, g0, 'end'], [g1, t1, 'start']] : [[t0, t1]]
  const real = parts.filter(([p, q]) => q - p > 0.2)
  const rails: Shape[] = []
  const rail = kind.rail
  if (rail && ask.rails !== false)
    for (const [p, q] of real)
      for (const v of [-W / 2, W / 2]) {
        const s = stuffOf(fill)
        const c = fillColor(fill)
        const made = rail.style !== 'wall' ? undefined : s?.side === 'stone' ? fill : c ? `stone${c}` : rail.fill
        rails.push({ type: 'line', points: [corner(p, v), corner(q, v)], kind: 'wall', style: rail.style, height: rail.height, ...(rail.width ? { width: rail.width } : {}), ...(made ? { fill: made } : {}), note: `Side of the ${kind.name.toLowerCase()}` })
      }
  if (ask.broken) said.push(`broken: nothing to stand on between ${where(g0 + 0.4)} and ${where(g1 - 0.4)}`)
  return { deck: real.map(([p, q, br]) => piece(p, q, br)), rails, words: said.length ? `${kind.name} ${where(t0 + 0.4)}: ${said.join('; ')}.` : '' }
}

/** Turn every bridge in a recipe into what the map keeps: the decks over all the ground, the rails where the bridge was named. */
export function layBridges(list: (Shape | ({ type: 'bridge' } & BridgeAsk))[], ground: Omit<BridgeGround, 'map'>, under: Shape[] = []): { map: Shape[]; words: string } {
  const plain = list.filter((s): s is Shape => s.type !== 'bridge')
  if (plain.length === list.length) return { map: plain, words: '' }
  const all = [...under, ...plain]
  const decks: Shape[] = []
  const words: string[] = []
  const out: Shape[] = []
  for (const s of list) {
    if (s.type !== 'bridge') {
      out.push(s)
      continue
    }
    const laid = layBridge(s, { ...ground, map: all })
    decks.push(...laid.deck)
    out.push(...laid.rails)
    if (laid.words) words.push(laid.words)
  }
  let last = -1
  out.forEach((s, i) => {
    if (isArea(s)) last = i
  })
  out.splice(last + 1, 0, ...decks)
  return { map: out, words: words.length ? `\n${words.join('\n')}` : '' }
}
