/**
 * Built-up places: a city street, a market square, docks and a castle yard. Houses stand shoulder to shoulder along
 * the street with their doors onto it, and every one can be entered. Laid out as seen from the way in (see Frame).
 */
import { formatCell } from '../grid'
import type { ObjectName } from '../mapObjects'
import type { Shape } from '../scene'
import type { Room } from './cells'
import type { Out } from './outdoor'
import { Frame, type BuildingKind } from './plans'
import { bowOf, hull } from './ship'

const LAMP = { bright: 15, dim: 15, color: '#ffc46b' }
const CLOTH = ['#7a2a2a', '#2a4a7a', '#7a6a2a', '#2f6a3a', '#6a3a6a', '#a05a2a']

type Rel = 'left' | 'right' | 'front' | 'back'

export const whole = (out: Out): Frame => new Frame({ x0: 0, y0: 0, x1: out.cols - 1, y1: out.rows - 1 }, out.o.entrance)

/** Squares of ground, by corners as seen from the way in. */
export function ground(out: Out, F: Frame, u0: number, v0: number, u1: number, v1: number, fill: string, note?: string, kind: Shape['kind'] = 'floor', more: Partial<Shape> = {}): void {
  if (u1 < u0 || v1 < v0) return
  const b = F.rect(Math.max(0, u0), Math.max(0, v0), Math.min(F.w - 1, u1), Math.min(F.d - 1, v1))
  out.map.push({ type: 'rect', from: formatCell({ col: b.x0, row: b.y0 }), to: formatCell({ col: b.x1, row: b.y1 }), kind, fill, ...(note ? { note } : {}), ...more } as Shape)
}

/** One thing on one square (or the free square nearest it); a street lamp also shines after dark. */
export function stand(out: Out, F: Frame, what: ObjectName, u: number, v: number, o: { back?: Rel; color?: string; near?: number; lamp?: boolean } = {}): boolean {
  const room = { u0: 0, v0: 0, u1: F.w - 1, v1: F.d - 1, purpose: { name: '', items: [] } }
  const anywhere: Room = { n: -99, name: '', x0: 0, y0: 0, x1: out.cols - 1, y1: out.rows - 1, contents: [], has: (x, y) => out.g.get(x, y) < 0 }
  for (let k = 0; k <= (o.near ?? 0); k++) {
    const [du, dv] = k === 0 ? [0, 0] : [out.rng.int(-k, k), out.rng.int(-k, k)]
    const sh = out.fixture(F, room, anywhere, { what, u: u + du, v: v + dv, back: o.back, color: o.color })
    if (!sh || sh.type !== 'object') continue
    out.map.push(sh)
    if (what === 'lamp-post' && out.o.night && out.o.lights !== 'none') out.map.push({ type: 'light', cell: sh.cell, ...LAMP })
    return true
  }
  return false
}

interface Row {
  /** Which way the doors look, as seen from the way in. */
  face: Rel
  /** The strip the houses fill: along the street from `a` to `b`, and `p0`..`p1` deep. */
  a: number
  b: number
  p0: number
  p1: number
}

const LABEL: Record<BuildingKind, string> = {
  inn: 'an inn',
  house: 'a house',
  temple: 'a chapel',
  keep: 'the keep',
  shop: 'a shop',
  manor: 'a fine house',
  smithy: 'a smithy',
  warehouse: 'a warehouse',
  barracks: 'the barracks',
  stable: 'a stable',
  tower: 'a tower',
  prison: 'the prison',
  library: 'a library',
  mill: 'a mill',
  bathhouse: 'a bathhouse',
  theatre: 'a theatre',
  guildhall: 'a guildhall',
  cabin: 'the cabin',
  hold: 'the hold'
}

/** Fill a strip with houses side by side, now and then with an alley between (`through`: one at least). Returns how many stand. */
export function row(out: Out, F: Frame, r: Row, kinds: BuildingKind[], o: { min?: number; max?: number; alleys?: number; stretch?: [number, number]; through?: boolean } = {}): number {
  const { rng } = out
  const min = o.min ?? 4
  const max = o.max ?? 8
  let made = 0
  let at = r.a
  const spans: [number, number][] = []
  let through = !o.through
  while (r.b - at + 1 >= min) {
    let n = Math.min(rng.int(min, max), r.b - at + 1)
    const left = r.b - at + 1 - n
    if (left > 0 && left < min) n = left + n <= max + 1 ? n + left : n - (min - left) >= min ? n - (min - left) : n
    spans.push([at, at + n - 1])
    at += n
    if (r.b - at + 1 >= min + 2 && (rng.chance(o.alleys ?? 0.3) || !through)) {
      at += rng.chance(0.4) ? 2 : 1
      through = true
    }
  }
  // No room for an alley between them: the last one stands a square short of the end.
  if (!through && spans.length) spans[spans.length - 1][1]--
  spans.forEach(([a0, b0], i) => {
    const a = i === 0 && o.stretch ? o.stretch[0] : a0
    const b = i === spans.length - 1 && o.stretch ? o.stretch[1] : b0
    const flat = r.face === 'left' || r.face === 'right'
    const box = flat ? F.rect(r.p0, a, r.p1, b) : F.rect(a, r.p0, b, r.p1)
    const kind = kinds[made % kinds.length]
    if (out.house(box, kind, F.side(r.face), LABEL[kind]).length) made++
  })
  return made
}

export function street(out: Out): string {
  const { rng, o } = out
  const F = whole(out)
  const full = o.dressing === 'full'
  const width = F.w >= 26 ? 6 : F.w >= 18 ? 5 : 4
  const mid = Math.floor((F.w - width) / 2) + (F.w >= 20 ? rng.int(-2, 2) : 0)
  const a = mid
  const b = mid + width - 1
  const crossW = 3
  const cross = F.d >= 18 ? rng.int(Math.floor(F.d * 0.4), Math.floor(F.d * 0.6)) : -9
  ground(out, F, a, 0, b, F.d - 1, 'cobble', 'The street')
  ground(out, F, a, 0, a, F.d - 1, 'flagstone')
  ground(out, F, b, 0, b, F.d - 1, 'flagstone')
  if (cross > 0) ground(out, F, 0, cross, F.w - 1, cross + crossW - 1, 'cobble', 'A side street')
  const along = out.area('the street', (x, y) => out.inFrame(F, x, y, a, 0, b, F.d - 1))
  along.contents.push('worn cobbles between the houses')
  if (cross > 0) out.area('the side street', (x, y) => out.inFrame(F, x, y, 0, cross, F.w - 1, cross + crossW - 1) && !along.has!(x, y))
  const kinds = rng.shuffle<BuildingKind>(['shop', 'house', 'house', 'shop', 'house', 'smithy', 'house'])
  // The biggest of them is the inn on the corner.
  let first = true
  for (const side of ['left', 'right'] as const) {
    const room = side === 'left' ? a : F.w - 1 - b
    // Yards behind, when there is the ground for them.
    const deep = room >= 11 ? rng.int(7, 8) : room >= 9 ? room - 3 : room
    const [p0, p1] = side === 'left' ? [a - deep, a - 1] : [b + 1, b + deep]
    const stretches: [number, number][] = cross > 0 ? [[0, cross - 1], [cross + crossW, F.d - 1]] : [[0, F.d - 1]]
    for (const [v0, v1] of stretches) {
      if (deep < 4) continue
      row(out, F, { face: side === 'left' ? 'right' : 'left', a: v0, b: v1, p0, p1 }, first && deep >= 7 ? ['inn', ...kinds] : kinds, { min: 4, max: first ? 9 : 7, through: cross < 0 && deep < room })
      first = false
      kinds.push(kinds.shift()!)
    }
  }
  if (o.dressing !== 'none') {
    for (let v = 2; v < F.d - 1; v += 6) {
      stand(out, F, 'lamp-post', (v / 2) % 2 ? a : b, v, { near: 1 })
    }
    stand(out, F, 'grate', a + Math.floor(width / 2), Math.floor(F.d * 0.3))
    if (full) {
      for (let k = 0; k < Math.round(F.d / 4); k++) stand(out, F, rng.pick<ObjectName>(['barrel', 'crate', 'crate', 'barrel', 'bench']), rng.chance(0.5) ? a : b, rng.int(1, F.d - 2), { near: 2, back: 'left' })
      if (stand(out, F, 'cart', a + 1, rng.int(2, F.d - 4), { near: 3 })) along.contents.push('a cart')
      for (let k = 0; k < rng.int(1, 2); k++) stand(out, F, 'stall', rng.chance(0.5) ? a + 1 : b - 1, rng.int(3, F.d - 4), { near: 3, back: 'left', color: rng.pick(CLOTH) })
    }
    const yards = out.area('the back yards', (x, y) => out.g.get(x, y) < 0 && !along.has!(x, y) && !(cross > 0 && out.inFrame(F, x, y, 0, cross, F.w - 1, cross + crossW - 1)))
    if (yards.x1 <= yards.x0) out.rooms.pop()
    else {
      yards.contents.push('washing lines, woodpiles and rubbish')
      out.scatter('woodpile', rng.int(1, 3), yards)
      if (full) {
        out.scatter('crate', rng.int(2, 4), yards)
        out.scatter('barrel', rng.int(1, 4), yards)
        out.scatter('bush', rng.int(2, 5), yards)
      }
      out.trees(rng.int(1, 4), (x, y) => yards.has!(x, y), ['tree'])
    }
  }
  return 'dirt'
}

export function market(out: Out): string {
  const { rng, o } = out
  const F = whole(out)
  const full = o.dressing === 'full'
  const ru = Math.max(4, Math.min(8, Math.round(F.w * 0.2)))
  const rv = Math.max(4, Math.min(8, Math.round(F.d * 0.22)))
  const [u0, v0, u1, v1] = [ru, rv, F.w - 1 - ru, F.d - 1 - rv]
  const way = 3
  const cu = Math.floor((F.w - way) / 2)
  const cv = Math.floor((F.d - way) / 2)
  ground(out, F, u0, v0, u1, v1, 'flagstone', 'The market square')
  ground(out, F, cu, 0, cu + way - 1, v0 - 1, 'cobble', 'A street into the square')
  ground(out, F, cu, v1 + 1, cu + way - 1, F.d - 1, 'cobble', 'A street into the square')
  const side = rng.pick(['left', 'right', 'both'] as const)
  const openLeft = side !== 'right'
  const openRight = side !== 'left'
  if (openLeft) ground(out, F, 0, cv, u0 - 1, cv + way - 1, 'cobble')
  if (openRight) ground(out, F, u1 + 1, cv, F.w - 1, cv + way - 1, 'cobble')
  const square = out.area('the market square', (x, y) => out.inFrame(F, x, y, u0, v0, u1, v1))
  out.area('the streets', (x, y) => out.g.get(x, y) < 0 && !square.has!(x, y))
  const kinds = rng.shuffle<BuildingKind>(['shop', 'shop', 'house', 'inn', 'shop', 'temple', 'house', 'smithy'])
  const turn = (): BuildingKind[] => {
    for (let k = 0; k < 3; k++) kinds.push(kinds.shift()!)
    return [...kinds]
  }
  // Houses all round, looking onto the square; the corner ones run back to the map's edge.
  row(out, F, { face: 'back', a: u0, b: cu - 1, p0: 0, p1: v0 - 1 }, turn(), { min: 5, alleys: 0, stretch: [0, cu - 1] })
  row(out, F, { face: 'back', a: cu + way, b: u1, p0: 0, p1: v0 - 1 }, turn(), { min: 5, alleys: 0, stretch: [cu + way, F.w - 1] })
  row(out, F, { face: 'front', a: u0, b: cu - 1, p0: v1 + 1, p1: F.d - 1 }, turn(), { min: 5, alleys: 0, stretch: [0, cu - 1] })
  row(out, F, { face: 'front', a: cu + way, b: u1, p0: v1 + 1, p1: F.d - 1 }, turn(), { min: 5, alleys: 0, stretch: [cu + way, F.w - 1] })
  for (const [open, face, p0, p1] of [
    [openLeft, 'right', 0, u0 - 1],
    [openRight, 'left', u1 + 1, F.w - 1]
  ] as const) {
    if (open) {
      row(out, F, { face, a: v0, b: cv - 1, p0, p1 }, turn(), { min: 4, alleys: 0.2 })
      row(out, F, { face, a: cv + way, b: v1, p0, p1 }, turn(), { min: 4, alleys: 0.2 })
    } else row(out, F, { face, a: v0, b: v1, p0, p1 }, turn(), { min: 4, alleys: 0.3 })
  }
  if (o.dressing === 'none') return 'dirt'
  // The middle of the square, then rows of stalls round it with room to walk.
  const mu = Math.floor((u0 + u1) / 2)
  const mv = Math.floor((v0 + v1) / 2)
  const middle = o.features?.find((f) => f.what === 'fountain' || f.what === 'well' || f.what === 'statue')?.what ?? rng.pick<ObjectName>(['fountain', 'well', 'statue'])
  stand(out, F, middle, mu, mv, { near: 1 })
  square.contents.push(middle === 'fountain' ? 'a fountain' : middle === 'well' ? 'the town well' : 'a statue')
  let stalls = 0
  for (let v = v0 + 1; v <= v1 - 1; v += 3)
    for (let u = u0 + 1; u <= u1 - 2; u += 4) {
      if (Math.abs(u + 0.5 - mu) < 2.5 && Math.abs(v - mv) < 2.5) continue
      if (u + 1 >= cu && u <= cu + way - 1 && (v < v0 + 2 || v > v1 - 2)) continue
      if (!full && rng.chance(0.4)) continue
      if (rng.chance(0.78) && stand(out, F, 'stall', u + rng.int(0, 1), v, { back: 'back', color: rng.pick(CLOTH) })) {
        stalls++
        if (full && rng.chance(0.5)) stand(out, F, rng.pick<ObjectName>(['crate', 'barrel']), u + 3, v)
      }
    }
  square.contents.push(`${stalls} market stalls`)
  for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) stand(out, F, 'lamp-post', u, v, { near: 1 })
  if (full) {
    stand(out, F, 'cart', u0 + rng.int(0, 2), v1 - 2, { near: 3 })
    stand(out, F, 'bench', mu - 2, mv + 2, { near: 2, back: 'front' })
    out.scatter('barrel', rng.int(1, 3), square)
    out.scatter('crate', rng.int(2, 4), square)
  }
  return 'dirt'
}

export function docks(out: Out): string {
  const { rng, o } = out
  const F = whole(out)
  const full = o.dressing === 'full'
  // The water is on one side as you come in; the quay runs away in front of you.
  const wet: 'left' | 'right' = rng.chance(0.5) ? 'left' : 'right'
  const water = Math.round(F.w * 0.42)
  const quay = F.w >= 20 ? 5 : 4
  const at = (n: number): number => (wet === 'left' ? n : F.w - 1 - n)
  const span = (n0: number, n1: number): [number, number] => [Math.min(at(n0), at(n1)), Math.max(at(n0), at(n1))]
  const [w0, w1] = span(0, water - 1)
  const [q0, q1] = span(water, water + quay - 1)
  ground(out, F, w0, 0, w1, F.d - 1, 'water', 'The harbour (deep water)', 'water')
  ground(out, F, q0, 0, q1, F.d - 1, 'cobble', 'The quay')
  const edge = wet === 'left' ? water : F.w - water
  const quayRoom = out.area('the quay', (x, y) => out.inFrame(F, x, y, q0, 0, q1, F.d - 1))
  // Piers on piles.
  const piers: [number, number][] = []
  for (let v = rng.int(3, 5); v < F.d - 3; v += rng.int(8, 10)) piers.push([v, water - rng.int(2, Math.max(2, Math.floor(water * 0.45)))])
  for (const [v, long] of piers) {
    const [p0, p1] = span(water - long, water - 1)
    ground(out, F, p0, v, p1, v + 1, 'planks', 'A pier')
    // Boats tied up beside it.
    if (o.dressing !== 'none') {
      const n = Math.max(1, Math.floor(long / 4))
      for (let k = 0; k < n; k++) if (rng.chance(0.75)) stand(out, F, 'rowboat', wet === 'left' ? water - 3 - k * 4 : F.w - water + k * 4, v + (rng.chance(0.5) ? 2 : -1), { back: 'left' })
      stand(out, F, 'post', at(water - long), v)
      if (full) stand(out, F, rng.pick<ObjectName>(['barrel', 'crate', 'rope-coil']), at(water - rng.int(2, Math.max(2, long - 1))), v + rng.int(0, 1))
    }
  }
  const pierRoom = out.area('the piers', (x, y) =>
    piers.some(([v, long]) => {
      const [p0, p1] = span(water - long, water - 1)
      return out.inFrame(F, x, y, p0, v, p1, v + 1)
    })
  )
  pierRoom.contents.push('planks slick with weed')
  // A ship lies alongside, when the water is wide enough for her.
  if (water >= 11 && F.d >= 20) {
    const beam = 5
    const long = Math.min(18, F.d - 4)
    const v0 = Math.floor((F.d - long) / 2)
    // Far enough out to clear the piers' ends.
    const reach = Math.max(...piers.map((p) => p[1]))
    if (water - reach >= beam + 1) {
      const u0 = wet === 'left' ? water - reach - beam : F.w - water + reach
      hull(out, F, { u: u0, v: v0, beam, long, bow: bowOf(F) }, 'a moored ship', { plank: wet === 'left' ? 'right' : 'left', plain: true })
    }
  }
  out.area('the water', (x, y) => out.inFrame(F, x, y, w0, 0, w1, F.d - 1) && !pierRoom.has!(x, y)).contents.push('cold and deep')
  for (let v = 0; v < F.d; v++) for (let u = w0; u <= w1; u++) out.g.used.add(out.idx(F, u, v))
  // Warehouses, an inn and a chandler's face the water.
  const deep = F.w - water - quay
  const [h0, h1] = span(water + quay, F.w - 1)
  if (deep >= 4) row(out, F, { face: wet, a: 0, b: F.d - 1, p0: h0, p1: h1 }, rng.shuffle<BuildingKind>(['warehouse', 'inn', 'warehouse', 'shop']), { min: 5, max: 10, alleys: 0.6 })
  if (o.dressing !== 'none') {
    for (let v = 1; v < F.d; v += 4) stand(out, F, 'post', wet === 'left' ? edge : edge - 1, v)
    if (stand(out, F, 'crane', at(water), Math.floor(F.d / 2), { near: 3, back: wet })) quayRoom.contents.push('a loading crane')
    for (let v = 3; v < F.d; v += 7) stand(out, F, 'lamp-post', at(water + quay - 1), v, { near: 1 })
    const n = full ? Math.round(F.d / 2.5) : 3
    for (let k = 0; k < n; k++) stand(out, F, rng.pick<ObjectName>(['crate', 'crate', 'barrel', 'barrel', 'rope-coil']), at(water + rng.int(1, quay - 1)), rng.int(0, F.d - 1), { near: 2 })
    if (full && stand(out, F, 'cart', at(water + 2), rng.int(2, F.d - 4), { near: 3 })) quayRoom.contents.push('a handcart')
    quayRoom.contents.push('stacked crates and barrels')
  }
  return 'dirt'
}

export function courtyard(out: Out): string {
  const { rng, o } = out
  const F = whole(out)
  const full = o.dressing === 'full'
  const thick = 2
  const out0 = 2
  const mid = Math.floor(F.w / 2) - 1
  const yard = [thick, out0 + thick, F.w - 1 - thick, F.d - 1 - thick] as const
  // Two gates close the way through the wall; the walk on top runs all the way round.
  ground(out, F, mid - 1, 0, mid + 2, out0 - 1, 'road', 'The road to the gate')
  ground(out, F, yard[0], yard[1], yard[2], yard[3], 'dirt', 'The yard')
  const walk = { elevation: 15 }
  ground(out, F, 0, out0, mid - 1, out0 + thick - 1, 'flagstone', 'The wall-walk, 15 ft up', 'floor', walk)
  ground(out, F, mid + 2, out0, F.w - 1, out0 + thick - 1, 'flagstone', 'The wall-walk, 15 ft up', 'floor', walk)
  ground(out, F, 0, out0 + thick, thick - 1, F.d - 1, 'flagstone', 'The wall-walk, 15 ft up', 'floor', walk)
  ground(out, F, F.w - thick, out0 + thick, F.w - 1, F.d - 1, 'flagstone', 'The wall-walk, 15 ft up', 'floor', walk)
  ground(out, F, thick, F.d - thick, F.w - 1 - thick, F.d - 1, 'flagstone', 'The wall-walk, 15 ft up', 'floor', walk)
  ground(out, F, mid, out0, mid + 1, out0 + thick - 1, 'cobble', 'The gate passage')
  const wall = (pts: [number, number][], height: number, width: number, note: string): void => {
    out.map.push({ type: 'line', points: pts.map(([u, v]) => F.corner(u, v)), kind: 'wall', style: 'wall', width, height, note })
  }
  const inner = 0.3
  const [y0, y1, y2, y3] = yard
  wall([[mid, out0], [0, out0]], 20, 0.5, 'The curtain wall')
  wall([[mid + 2, out0], [F.w, out0]], 20, 0.5, 'The curtain wall')
  wall([[mid, out0], [mid, y1]], 15, 0.5, 'The gatehouse')
  wall([[mid + 2, out0], [mid + 2, y1]], 15, 0.5, 'The gatehouse')
  // The inner edge of the walk, with a flight of steps up at two places.
  const stepL = rng.int(y1 + 2, y3 - 3)
  const stepR = rng.int(y1 + 2, y3 - 3)
  wall([[mid, y1], [y0, y1], [y0, stepL]], 3, inner, 'The edge of the wall-walk')
  wall([[y0, stepL + 2], [y0, y3 + 1], [y2 + 1, y3 + 1], [y2 + 1, stepR + 2]], 3, inner, 'The edge of the wall-walk')
  wall([[y2 + 1, stepR], [y2 + 1, y1], [mid + 2, y1]], 3, inner, 'The edge of the wall-walk')
  for (const [u, v] of [[y0, stepL], [y2 - 1, stepR]] as const) {
    ground(out, F, u, v, u + 1, v + 1, 'flagstone', 'Stone steps up to the wall-walk', 'difficult')
    out.keep(F, u, v, u + 1, v + 1)
  }
  const gate = F.cell(mid, out0)
  const gate2 = F.cell(mid + 1, out0)
  for (const c of [gate, gate2]) out.g.addOpening({ ...c, side: F.side('front'), kind: 'door', priv: false })
  // The portcullis at the inner end of the gatehouse, drawn up.
  const [in1, in2] = [F.cell(mid, y1 - 1), F.cell(mid + 1, y1 - 1)]
  out.map.push({ type: 'door', cell: formatCell({ col: Math.min(in1.x, in2.x), row: Math.min(in1.y, in2.y) }), side: F.side('back'), style: 'portcullis', open: true })
  out.keep(F, mid - 1, 0, mid + 2, y1 + 2)
  const outside = out.area('outside the gate', (x, y) => out.inFrame(F, x, y, 0, 0, F.w - 1, out0 - 1))
  outside.contents.push('the road up to the walls')
  const yardRoom = out.area('the yard', (x, y) => out.inFrame(F, x, y, ...yard) && out.g.get(x, y) < 0)
  const walkRoom = out.area('the wall-walk', (x, y) => !out.inFrame(F, x, y, ...yard) && !out.inFrame(F, x, y, 0, 0, F.w - 1, out0 - 1) && !out.inFrame(F, x, y, mid, out0, mid + 1, y1))
  walkRoom.contents.push('15 ft up, open to the yard, two flights of steps')
  for (let v = out0; v < F.d; v++) for (let u = 0; u < F.w; u++) if (u < thick || u >= F.w - thick || v < y1 || v > y3) out.g.used.add(out.idx(F, u, v))
  // Buildings lean on the walls, their doors to the yard. The keep or hall stands at the back when there is room.
  const inW = y2 - y0 + 1
  const inD = y3 - y1 + 1
  const deep = Math.min(6, Math.max(4, Math.floor(inW * 0.24)))
  const backD = inD >= 17 ? 9 : inD >= 12 ? 6 : 0
  if (backD) {
    const w = Math.min(inW - 4, backD >= 9 ? 16 : 13)
    const u = y0 + Math.floor((inW - w) / 2)
    out.house(F.rect(u, y3 - backD + 1, u + w - 1, y3), backD >= 9 ? 'keep' : 'barracks', F.side('front'), backD >= 9 ? 'the keep' : 'the barracks')
  }
  // The smaller ones first; a big yard needs more of them.
  const sideKinds = [...rng.shuffle<BuildingKind>(['stable', 'smithy', 'house', 'temple']), ...rng.shuffle<BuildingKind>(['stable', 'house', 'warehouse', 'house'])]
  const lastV = backD ? y3 - backD - 1 : y3
  for (const side of ['left', 'right'] as const) {
    const [p0, p1] = side === 'left' ? [y0, y0 + deep - 1] : [y2 - deep + 1, y2]
    const step = side === 'left' ? stepL : stepR
    // Either side of the steps.
    for (const [a, b] of [[y1 + 1, step - 1], [step + 2, lastV]] as const) {
      for (let at = a; b - at + 1 >= 4; ) {
        const len = Math.min(b - at + 1, rng.int(5, 8))
        const kind = sideKinds.shift()
        if (!kind) break
        out.house(F.rect(p0, at, p1, at + len - 1), kind, F.side(side === 'left' ? 'right' : 'left'), kind === 'house' ? 'the storehouse' : kind === 'temple' ? 'the chapel' : LABEL[kind].replace(/^an? /, 'the '))
        at += len + rng.int(1, 4)
      }
    }
  }
  if (o.dressing !== 'none') {
    const cu = Math.floor(F.w / 2)
    const wellAt = o.features?.find((f) => f.what === 'well')?.side
    if (stand(out, F, 'well', wellAt && wellAt !== 'centre' ? cu + (wellAt === 'left' ? -1 : 1) * Math.round(F.w * 0.17) : cu + rng.int(-3, 3), Math.floor((y1 + lastV) / 2), { near: 3 })) yardRoom.contents.push('a well')
    for (let k = 0; k < (full ? 3 : 1); k++) stand(out, F, 'dummy', cu - 4 + k * 2, y1 + 3, { near: 1 })
    if (full) {
      stand(out, F, 'weapon-rack', cu + 3, y1 + 2, { near: 2, back: 'front' })
      stand(out, F, 'cart', cu + rng.int(-5, 4), y1 + rng.int(2, 6), { near: 3 })
      out.scatter('haystack', rng.int(1, 2), yardRoom)
      out.scatter('barrel', rng.int(2, 4), yardRoom)
      out.scatter('crate', rng.int(2, 4), yardRoom)
      out.scatter('woodpile', 1, yardRoom)
      yardRoom.contents.push('training dummies, carts and stores')
    }
  }
  if (o.night && o.lights !== 'none')
    for (const [u, v] of [[mid - 1, y1], [mid + 2, y1], [y0, y3], [y2, y3]] as const) {
      const c = F.cell(u, v)
      out.map.push({ type: 'light', cell: formatCell({ col: c.x, row: c.y }), bright: 20, dim: 20, color: '#ff9a3c' })
    }
  return 'grass'
}
