/** Ships: a waist between raised decks, with rails, steps, masts and a hold below; two of them alongside for a boarding fight on a large map. */
import { formatCell } from '../grid'
import type { Shape } from '../scene'
import type { Room } from './cells'
import type { Out } from './outdoor'
import { pointInPoly, type P } from './outline'
import type { Frame, Rel } from './plans'
import { ground, stand, whole } from './town'
import type { Box } from './building'

interface Hull {
  /** The first square across, and along the ship from one end. */
  u: number
  v: number
  beam: number
  long: number
  /** Which way the bow points, as seen from the way in. */
  bow: 'front' | 'back'
}

/** The bow points down or to the right where it can: the raised decks aft then show their fronts and shade the waist. */
export const bowOf = (F: Frame): Hull['bow'] => (['s', 'e'].includes(F.side('back')) ? 'back' : 'front')

/** Feet above the waist. */
const QUARTER = 8
const POOP = 14
const FORE = 6

/** One ship. Returns the square amidships by the gangway, and the box her hold fills. */
export function hull(out: Out, F: Frame, h: Hull, name: string, o: { plank?: 'left' | 'right'; plain?: boolean } = {}): { step: { x: number; y: number }; hold: Box } {
  const { rng, g } = out
  const { u, v, beam, long } = h
  // Along the ship from the stern: 0 at the transom, `long` at the bow.
  const at = (n: number): number => (h.bow === 'back' ? v + n : v + long - n)
  const cellV = (n: number): number => (h.bow === 'back' ? v + n : v + long - 1 - n)
  const aft: Rel = h.bow === 'back' ? 'front' : 'back'
  const taper = Math.min(beam * 1.1, long * 0.32)
  // Full amidships, a little narrower at the stern, drawing in to the stem in a curve.
  const tuck = Math.min(4, long * 0.25)
  const inset = (n: number): number => (n < tuck ? 0.6 * Math.pow(1 - n / tuck, 2) : n <= long - taper ? 0 : (beam / 2) * Math.pow((n - long + taper) / taper, 2.1))
  /** One side of her from `n0` to `n1`. */
  const side = (s: 0 | 1, n0 = 0, n1 = long): P[] => {
    const ns = [n0]
    for (const k of [0.25, 0.5, 0.75, 1]) if (tuck * k > n0 + 0.05 && tuck * k < n1 - 0.05) ns.push(tuck * k)
    for (let i = 0; i <= 10; i++) {
      const n = long - taper + (taper * i) / 10
      if (n > n0 + 0.05 && n < n1 - 0.05) ns.push(n)
    }
    ns.push(n1)
    return ns.map((n) => [s ? u + beam - inset(n) : u + inset(n), at(n)] as P)
  }
  const points = (pts: P[]): [number, number][] => pts.map(([a, b]) => F.corner(a, b)).map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100])
  const between = (n0: number, n1: number): P[] => [...side(0, n0, n1), ...side(1, n0, n1).reverse()]
  const planks = (n0: number, n1: number, note: string, elevation?: number): void => {
    out.map.push({ type: 'polygon', points: points(between(n0, n1)), kind: 'floor', fill: 'planks', ...(elevation ? { elevation } : {}), note })
  }

  // The raised decks: the quarterdeck aft with a poop on a big ship, the forecastle at the bow, and the waist between.
  const poop = long >= 22 ? Math.round(long * 0.13) : 0
  const quarter = Math.max(3, Math.round(long * 0.3))
  const fore = Math.max(2, Math.round(long * 0.19))
  const head = long - fore
  planks(0, long, `${name}: the deck`)
  planks(0, quarter, `${name}: the quarterdeck, ${QUARTER} ft above the waist`, QUARTER)
  if (poop) planks(0, poop, `${name}: the poop, ${POOP} ft above the waist`, POOP)
  planks(head, long, `${name}: the forecastle, ${FORE} ft above the waist`, FORE)

  const outline = between(0, long).map(([a, b]) => F.corner(a, b))
  const aboard = new Map<number, number>()
  for (let y = 0; y < out.rows; y++) for (let x = 0; x < out.cols; x++) if (pointInPoly(x + 0.5, y + 0.5, outline)) {
    const c = F.local(x, y)
    aboard.set(g.idx(x, y), h.bow === 'back' ? c.v - v : v + long - 1 - c.v)
    g.used.delete(g.idx(x, y))
  }

  const line = (pts: P[], note: string, width = 0.2): void => {
    out.map.push({ type: 'line', points: points(pts), kind: 'wall', style: 'railing', width, height: 3, note })
  }
  // The bulwark, with a gap for the gangway amidships.
  const gap = Math.floor(long * 0.5)
  const rail = (s: 0 | 1, open: boolean): void => {
    if (!open) return line(side(s), 'The rail', 0.34)
    line(side(s, 0, gap), 'The rail', 0.34)
    line(side(s, gap + 2, long), 'The rail', 0.34)
  }
  rail(0, o.plank === 'left')
  rail(1, o.plank === 'right')
  line([[u + inset(0), at(0)], [u + beam - inset(0), at(0)]], 'The rail at the stern', 0.34)
  // A rail along the edge of each raised deck, open where the steps come up.
  const cu = u + Math.floor(beam / 2)
  const steps = (n: number, cols: number[], toStern: boolean): void => {
    let from = u + inset(n)
    for (const c of [...cols].sort((a, b) => a - b)) {
      if (c - from > 0.2) line([[from, at(n)], [c, at(n)]], 'The rail of the raised deck')
      from = c + 1
      stand(out, F, 'stairs-up', c, Math.min(cellV(toStern ? n : n - 1), cellV(toStern ? n + 1 : n - 2)), { back: toStern ? aft : aft === 'back' ? 'front' : 'back', color: '#8a5c34' })
    }
    const end = u + beam - inset(n)
    if (end - from > 0.2) line([[from, at(n)], [end, at(n)]], 'The rail of the raised deck')
  }
  steps(quarter, beam >= 5 ? [u, u + beam - 1] : [cu], true)
  steps(head, beam >= 9 ? [cu - 2, cu + 2] : [cu], false)
  if (poop) steps(poop, [cu], true)

  const part = (called: string, n0: number, n1: number): Room => out.area(`${name}: ${called}`, (x, y) => {
    const n = aboard.get(g.idx(x, y))
    return n !== undefined && n >= n0 && n < n1 && g.get(x, y) < 0
  })
  const waist = part('the main deck', quarter, head)
  const high = part('the quarterdeck', poop, quarter)
  high.contents.push(`${QUARTER} ft above the main deck`, 'steps down to it on both sides')
  if (poop) part('the poop', 0, poop).contents.push(`${POOP} ft above the main deck`)
  const bows = part('the forecastle', head, long)
  bows.contents.push(`${FORE} ft above the main deck`)

  // The way below: a small hatch at the foot of the quarterdeck.
  stand(out, F, 'hatch', cu, cellV(quarter))
  // The rigging hangs over everything else on deck.
  const aloft: Shape[] = []
  if (out.o.dressing !== 'none') {
    const mid = Math.max(quarter + 2, Math.min(head - 3, Math.round(long * 0.46)))
    // Each mast with the length of its yard; the mizzen stands on the poop, the foremast on the forecastle.
    const masts: [number, number][] = long >= 20 ? [[Math.max(0, poop - 2), beam - 2], [mid, beam + 2], [head + 1, beam]] : long >= 13 ? [[mid, beam + 2], [head + 1, beam]] : [[mid, beam]]
    for (const [n, yard] of masts) aloft.push(...mast(out, F, cu, cellV(n), Math.max(3, yard | 1)))
    stand(out, F, 'ship-wheel', cu, cellV(quarter - 1), { back: aft })
    waist.contents.push(`${masts.length} mast${masts.length > 1 ? 's' : ''}`, 'a small hatch going below')
    high.contents.push("the ship's wheel")
    // The cargo hatch, under its grating.
    const hv = Math.min(cellV(mid + 1), cellV(mid + 2))
    if (beam >= 7 && mid + 2 < head - 1 && !g.used.has(out.idx(F, cu, hv))) {
      const b = F.rect(cu - 1, hv, cu + 1, hv + 1)
      const across = F.front === 's' || F.front === 'n'
      out.map.push({ type: 'object', cell: formatCell({ col: b.x0, row: b.y0 }), what: 'hatch', w: across ? 3 : 2, h: across ? 2 : 3 })
      for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) g.used.add(g.idx(x, y))
      waist.contents.push('a cargo hatch under a grating')
    }
    out.scatter('rope-coil', 2, waist)
    if (out.o.dressing === 'full') {
      if (!o.plain && beam >= 7) stand(out, F, 'rowboat', u + 1, Math.min(cellV(mid - 1), cellV(mid + 1)), { near: 1 })
      out.scatter('barrel', rng.int(2, 4), waist)
      out.scatter('crate', rng.int(1, 3), waist)
      out.scatter('rope-coil', 1, bows)
    }
    out.map.push(...aloft)
  }
  if (o.plank) {
    // A plank over to the quay or the other ship.
    const pu = o.plank === 'left' ? u - 2 : u + beam
    ground(out, F, pu, Math.min(cellV(gap), cellV(gap + 1)), pu + 1, Math.min(cellV(gap), cellV(gap + 1)), 'planks', 'A gangplank')
  }
  if (out.o.night && out.o.lights !== 'none') {
    for (const n of [0, quarter + 1, head + 1]) {
      const c = F.cell(cu, cellV(n))
      out.map.push({ type: 'light', cell: formatCell({ col: c.x, row: c.y }), bright: 15, dim: 15, color: '#ffc46b' })
    }
  }
  const step = F.cell(o.plank === 'right' ? u + beam - 1 : u, cellV(gap))
  // The hold: the full beam, short of the bow's curve.
  const n0 = Math.min(cellV(0), cellV(Math.floor(long - taper * 0.8) - 1))
  const hold = F.rect(u, n0, u + beam - 1, n0 + Math.floor(long - taper * 0.8) - 1)
  return { step, hold }
}

/** A mast with its yard across the ship. Only the mast's foot is solid. */
function mast(out: Out, F: Frame, u: number, v: number, yard: number): Shape[] {
  const c = F.cell(u, v)
  const i = out.g.idx(c.x, c.y)
  if (!out.g.inside(c.x, c.y) || out.g.used.has(i)) return []
  const across = F.front === 's' || F.front === 'n'
  const max = across ? Math.min(c.x, out.cols - 1 - c.x) : Math.min(c.y, out.rows - 1 - c.y)
  const half = Math.min(max, (yard - 1) / 2)
  out.g.used.add(i)
  out.g.blocked.add(i)
  return [{ type: 'object', cell: formatCell({ col: across ? c.x - half : c.x, row: across ? c.y : c.y - half }), what: 'mast', w: half * 2 + 1, h: 1, ...(across ? {} : { rotate: 90 }) }]
}

/** Out at sea. */
export function atSea(out: Out): { background: string; start: { x: number; y: number }; hold: Box } {
  const F0 = whole(out)
  // The ship lies along the longer side of the map, whichever way the party comes.
  const F = F0.d >= F0.w ? F0 : out.turned()
  const long = Math.min(30, Math.round(F.d * 0.84))
  const v = Math.floor((F.d - long) / 2)
  const bow = bowOf(F)
  const pair = out.cols * out.rows >= 1200 && F.w >= 24
  const beam = Math.min(pair ? 9 : 11, Math.max(5, Math.round(F.w * (pair ? 0.3 : 0.4))) | 1)
  if (!pair) {
    const h = hull(out, F, { u: Math.floor((F.w - beam) / 2), v, beam, long, bow }, 'the ship')
    sea(out)
    return { background: 'water', start: h.step, hold: h.hold }
  }
  const beam2 = Math.max(5, beam - 2)
  const total = beam + beam2 + 2
  const u = Math.floor((F.w - total) / 2)
  const a = hull(out, F, { u, v, beam, long, bow }, 'the ship', { plank: 'right' })
  const long2 = Math.round(long * 0.8)
  // The other lies so that the gaps in the rails meet.
  const [half, half2] = [Math.floor(long * 0.5), Math.floor(long2 * 0.5)]
  const v2 = bow === 'back' ? v + half - half2 : v + long - half - long2 + half2
  hull(out, F, { u: u + beam + 2, v: v2, beam: beam2, long: long2, bow }, 'the other ship', { plank: 'left' })
  sea(out)
  return { background: 'water', start: a.step, hold: a.hold }
}

function sea(out: Out): void {
  const decks = out.rooms.map((r) => r.has).filter(Boolean) as ((x: number, y: number) => boolean)[]
  out.area('the sea', (x, y) => out.g.get(x, y) < 0 && !decks.some((d) => d(x, y))).contents.push('deep water')
}
