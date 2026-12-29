/**
 * More open country, beside wilds.ts: farmland, hills, a canyon, a river, jungle, the Underdark, the sea floor, a volcano
 * and islands in the sky. Laid out as seen from the way in (Frame): u runs across, v away from it. Returns the background.
 */
import { BRIDGES, layBridge, type BridgeStyle } from '../bridges'
import { formatCell } from '../grid'
import type { ObjectName } from '../mapObjects'
import type { Shape } from '../scene'
import type { Room } from './cells'
import type { Out } from './outdoor'
import { blob, distToPath, meander, pointInPoly, round2, type P } from './outline'
import type { Frame } from './plans'
import { ground, stand, whole } from './town'

/** The part of an outline that lies on the map. */
export function clip(out: Out, poly: P[]): P[] {
  let pts = poly
  for (const [k, lim, more] of [[0, 0, 1], [0, out.cols, -1], [1, 0, 1], [1, out.rows, -1]] as const) {
    const inside = (p: P): boolean => (p[k] - lim) * more >= 0
    const next: P[] = []
    pts.forEach((p, i) => {
      const q = pts[(i + pts.length - 1) % pts.length]
      if (inside(p) !== inside(q)) {
        const t = (lim - q[k]) / (p[k] - q[k])
        next.push([q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t])
      }
      if (inside(p)) next.push(p)
    })
    pts = next
  }
  return pts.map(round2)
}
/** The parts of a line that `has` keeps, cut finely. */
export function keepLine(pts: P[], has: (p: P) => boolean, step = 0.2): P[][] {
  const out: P[][] = []
  let run: P[] = []
  const end = (): void => {
    if (run.length > 1) out.push(run)
    run = []
  }
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      const p: P = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      if (!has(p)) end()
      // Only the corners, and where it is cut.
      else if (k === n || k === 0 || !run.length) run.push(p)
      else if (!has([a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n])) run.push(p)
    }
  }
  end()
  return out.map((l) => l.map(round2))
}
/** A band along a path, off the edges of the map where the path goes off them. */
export function ribbon(out: Out, path: P[], width: number): P[] {
  const left: P[] = []
  const right: P[] = []
  path.forEach((p, i) => {
    const [a, b] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const w = (width / 2) * out.rng.range(0.85, 1.15)
    const [dx, dy] = [((b[0] - a[0]) / l) * w, ((b[1] - a[1]) / l) * w]
    left.push([p[0] - dy, p[1] + dx])
    right.push([p[0] + dy, p[1] - dx])
  })
  return clip(out, [...left, ...right.reverse()])
}
/** How far a course runs on past the edge of the map. */
const PAST = 5

export const amount = (out: Out): number => (out.o.dressing === 'full' ? 1 : out.o.dressing === 'light' ? 0.5 : 0)
export type Has = (x: number, y: number) => boolean

/** One area of ground, and whether a square lies in it. */
export function land(out: Out, points: P[], fill: string | undefined, note: string, more: Partial<Shape> = {}): Has {
  out.map.push({ type: 'polygon', points: points.map(round2), kind: 'floor', ...(fill ? { fill } : {}), note, ...more } as Shape)
  return (x, y) => pointInPoly(x + 0.5, y + 0.5, points)
}
/** Nothing else is put on these squares. */
export function taken(out: Out, has: Has): void {
  for (let y = 0; y < out.rows; y++) for (let x = 0; x < out.cols; x++) if (has(x, y)) out.g.used.add(out.g.idx(x, y))
}
const clear = (out: Out, has: Has): void => {
  for (let y = 0; y < out.rows; y++) for (let x = 0; x < out.cols; x++) if (has(x, y)) out.g.keepClear.add(out.g.idx(x, y))
}
export const glow = (out: Out, x: number, y: number, color: string, bright = 5, dim = 15): void => void out.map.push({ type: 'light', cell: formatCell({ col: Math.max(0, Math.min(out.cols - 1, Math.floor(x))), row: Math.max(0, Math.min(out.rows - 1, Math.floor(y))) }), bright, dim, color })

const cliffs = (out: Out, pts: P[], height: number, fill?: string): void => {
  for (const part of keepLine(pts, (p) => p[0] >= 0 && p[1] >= 0 && p[0] <= out.cols && p[1] <= out.rows)) out.map.push({ type: 'line', points: part, kind: 'wall', style: 'cliff', width: 0.55, height, ...(fill ? { fill } : {}), note: `A cliff, ${height} ft` })
}
/** Several of a thing near one spot. */
export function group(out: Out, room: Room, what: ObjectName, n: number, spread = 2, color?: string): number {
  const x = out.rng.int(1, out.cols - 2)
  const y = out.rng.int(1, out.rows - 2)
  return out.scatter(what, n, { ...room, x0: Math.max(0, x - spread), y0: Math.max(0, y - spread), x1: Math.min(out.cols - 1, x + spread), y1: Math.min(out.rows - 1, y + spread) }, color)
}
/** A bridge of some style from one point to another over what is there; its squares are kept clear. */
export function span(out: Out, a: P, b: P, width: number, style: BridgeStyle, more: { elevation?: number; broken?: boolean } = {}): string {
  const laid = layBridge({ from: round2(a), to: round2(b), width, style, note: BRIDGES[style].name, ...more }, { grid: { cols: out.cols, rows: out.rows }, map: out.map, background: 'grass' })
  out.map.push(...laid.deck, ...laid.rails)
  clear(out, (x, y) => distToPath(x + 0.5, y + 0.5, [a, b]) <= width / 2 + 0.6)
  return style === 'planks' ? 'planks laid across' : `a ${BRIDGES[style].name.toLowerCase()}`.replace(/^a ([aeiou])/, 'an $1')
}
const line = (F: Frame, out: Out, u0: number, u1: number, sway = 1.2): P[] => [F.corner(u0, -PAST) as P, ...meander(F.corner(u0, 0) as P, F.corner(u1, F.d) as P, out.rng, 2.5, sway), F.corner(u1, F.d + PAST) as P]
const across = (F: Frame, out: Out, v0: number, v1: number, sway = 1): P[] => [F.corner(-PAST, v0) as P, ...meander(F.corner(0, v0) as P, F.corner(F.w, v1) as P, out.rng, 2.5, sway), F.corner(F.w + PAST, v1) as P]
/** Everything not in an area yet. */
function rest(out: Out, name: string): Room {
  const others = [...out.rooms]
  return out.area(name, (x, y) => !others.some((r) => r.has?.(x, y) || (!r.has && out.g.get(x, y) === r.n)))
}

export function fields(out: Out): string {
  const { rng } = out
  const F = whole(out)
  const full = amount(out)
  const lane = Math.floor(F.w / 2) + rng.int(-2, 1)
  ground(out, F, lane, 0, lane + 1, F.d - 1, 'road', 'A farm lane')
  out.keep(F, lane, 0, lane + 1, F.d - 1)
  const laneRoom = out.area('the farm lane', (x, y) => out.inFrame(F, x, y, lane, 0, lane + 1, F.d - 1))
  laneRoom.contents.push('low walls and fences either side')
  type Crop = 'wheat' | 'grass' | 'ploughed' | 'hay' | 'herbs' | 'vines' | 'barn'
  const kinds = rng.shuffle<Crop>(['wheat', 'ploughed', 'hay', 'herbs', 'vines', 'grass'])
  const rowsOf = Math.max(2, Math.round(F.d / 10))
  let k = 0
  let barn = false
  for (const side of [0, 1])
    for (let r = 0; r < rowsOf; r++) {
      const u0 = side ? lane + 3 : 1
      const u1 = side ? F.w - 2 : lane - 2
      const v0 = Math.round((F.d * r) / rowsOf) + 1
      const v1 = Math.round((F.d * (r + 1)) / rowsOf) - 2
      if (u1 - u0 < 4 || v1 - v0 < 3) continue
      const b = F.rect(u0, v0, u1, v1)
      const inside: Has = (x, y) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1
      // The barn stands in the second field, its door to the lane.
      if (!barn && k === 1 && u1 - u0 >= 6 && v1 - v0 >= 5) {
        const w = Math.min(u1 - u0 + 1, 9)
        const at = side ? u0 : u1 - w + 1
        const made = out.house(F.rect(at, v0, at + w - 1, Math.min(v1, v0 + 6)), 'stable', F.side(side ? 'left' : 'right'), 'the barn')
        barn = made.length > 0
        if (barn) {
          k++
          if (full) for (const what of ['trough', 'hay-bale', 'wagon', 'woodpile'] as const) out.scatter(what, 1, { n: -9, name: '', ...b, contents: [], has: (x, y) => inside(x, y) && out.g.get(x, y) < 0 })
          continue
        }
      }
      const crop = kinds[k++ % kinds.length]
      const say = { wheat: 'a field of ripe wheat', grass: 'rough pasture', ploughed: 'a ploughed field', hay: 'a hay meadow', herbs: 'a vegetable garden', vines: 'a vineyard', barn: '' }[crop]
      const room = out.area(say.replace(/^an? /, 'the '), inside, b)
      const floor = (fill: string | undefined, note: string, more: Partial<Shape> = {}): void => ground(out, F, u0, v0, u1, v1, fill as string, note, 'floor', more)
      if (crop === 'wheat') floor(undefined, 'Standing wheat, chest high', { kind: 'difficult', terrain: 'crops' } as Partial<Shape>)
      else if (crop === 'grass') floor(undefined, 'Tall grass', { kind: 'difficult', terrain: 'tall-grass' } as Partial<Shape>)
      else if (crop === 'hay') floor('meadow', 'A hay meadow')
      else floor('earth', say)
      if (full) {
        if (crop === 'wheat' && out.scatter('scarecrow', 1, room)) room.contents.push('a scarecrow')
        if (crop === 'hay') out.scatter('hay-bale', rng.int(3, 6), room), out.scatter('haystack', rng.int(1, 2), room), room.contents.push('hay for the taking')
        if (crop === 'ploughed') out.scatter('wheelbarrow', 1, room), out.scatter('stone', rng.int(1, 3), room)
        if (crop === 'grass') out.scatter('trough', 1, room), out.scatter('flowers', 2, room)
        // Beds and vines stand in rows, with a way between.
        if (crop === 'herbs') for (let v = v0 + 1; v < v1; v += 2) for (let u = u0 + 1; u + 1 < u1; u += 3) stand(out, F, 'planter', u, v)
        if (crop === 'vines')
          for (let v = v0 + 1; v < v1; v += 2) {
            const [p, q] = [F.corner(u0 + 1, v + 0.5), F.corner(u1, v + 0.5)] as P[]
            out.map.push({ type: 'line', points: [p, q], kind: 'wall', style: 'hedge', width: 0.35, height: 4, note: 'A row of vines' })
          }
      }
      // Its boundary, with a gate onto the lane.
      const wall = rng.chance(0.6)
      const g = v0 + Math.floor((v1 - v0) / 2)
      const near = side ? u0 : u1 + 1
      const far = side ? u1 + 1 : u0
      const pts = [[near, g], [near, v0], [far, v0], [far, v1 + 1], [near, v1 + 1], [near, g + 2]].map(([u, v]) => F.corner(u, v) as P)
      out.map.push({ type: 'line', points: pts, kind: wall ? 'wall' : 'prop', style: wall ? 'drystone' : 'fence', width: wall ? 0.35 : 0.15, height: 3, note: wall ? 'A drystone wall' : 'A field fence' })
    }
  const verge = rest(out, 'the verges')
  out.trees(Math.round((out.cols * out.rows) / 110), (x, y) => verge.has!(x, y))
  if (full) {
    out.scatter('beehive', rng.int(0, 3), verge)
    out.scatter('signpost', 1, verge)
    out.scatter('bush', rng.int(3, 7), verge)
  }
  return 'grass'
}

export function hills(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const path = line(F, out, F.w * rng.range(0.4, 0.6), F.w * rng.range(0.4, 0.6), 1.6)
  const tops: Has[] = []
  const at: P[] = []
  for (let k = 0; k < 60 && tops.length < Math.max(2, Math.round((cols * rows) / 170)); k++) {
    const c: P = [rng.range(4, cols - 4), rng.range(3.5, rows - 3.5)]
    if (distToPath(c[0], c[1], path) < 5 || at.some((p) => Math.hypot(p[0] - c[0], p[1] - c[1]) < 9)) continue
    at.push(c)
    const [rx, ry] = [rng.range(3.8, 5.5), rng.range(3, 4.4)]
    const foot = blob(c[0], c[1], rx, ry, rng, cols, rows, 18)
    tops.push(land(out, foot, 'grass#5f8a3c', 'A hill, 10 ft up', { elevation: 10 } as Partial<Shape>))
    // One side is steep rock, the others can be walked up.
    const from = rng.int(0, 17)
    const n = rng.int(6, 9)
    cliffs(out, Array.from({ length: n }, (_, i) => foot[(from + i) % 18]), 10)
    if (rng.chance(0.6)) {
      const crown = blob(c[0], c[1], rx * 0.55, ry * 0.55, rng, cols, rows, 14)
      land(out, crown, 'grass#7a9a4a', 'The top of the hill, 20 ft up', { elevation: 20 } as Partial<Shape>)
      cliffs(out, Array.from({ length: 6 }, (_, i) => crown[(from + i) % 14]), 10)
    }
  }
  land(out, ribbon(out, path, 1.8), 'dirt', 'A path between the hills')
  out.clearAlong(path, 2.2)
  out.area('the path', (x, y) => distToPath(x + 0.5, y + 0.5, path) <= 1.2).contents.push('winding between the hills')
  const high = out.area('the hills', (x, y) => tops.some((t) => t(x, y)))
  high.contents.push('10 to 20 ft up', 'steep rock on one side, grass slopes on the others')
  const low = rest(out, 'the low ground')
  if (full) {
    if (rng.chance(0.6)) {
      const c = at[0] ?? [cols / 2, rows / 2]
      let n = 0
      for (let k = 0; k < 7; k++) n += out.scatter('standing-stone', 1, { ...high, x0: Math.max(0, Math.floor(c[0] + Math.cos(k) * 2.4)), x1: Math.min(cols - 1, Math.floor(c[0] + Math.cos(k) * 2.4)), y0: Math.max(0, Math.floor(c[1] + Math.sin(k) * 2)), y1: Math.min(rows - 1, Math.floor(c[1] + Math.sin(k) * 2)) })
      if (n) high.contents.push('a ring of old stones')
    }
    out.scatter('boulder', rng.int(3, 6), low)
    out.scatter('rocks', rng.int(2, 4), low)
    out.scatter('bush', Math.round((cols * rows) / 60), low)
    out.scatter('flowers', rng.int(3, 6), low)
    out.trees(Math.round((cols * rows) / 90), (x, y) => low.has!(x, y), ['tree', 'birch', 'pine'])
  }
  return 'grass'
}

export function canyon(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const way = line(F, out, F.w * rng.range(0.42, 0.58), F.w * rng.range(0.35, 0.65), 1.3)
  const half = Math.max(3, F.w * 0.17)
  const local = way.map((p) => ({ p, w: half * rng.range(0.7, 1.25) }))
  const sideOf = (s: number, more: number): P[] =>
    local.map(({ p, w }, i) => {
      const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [p[0] - ((b[1] - a[1]) / l) * s * (w + more), p[1] + ((b[0] - a[0]) / l) * s * (w + more)]
    })
  const rims: Has[] = []
  const ledges: Has[] = []
  // Which side of the way its left is, on the map.
  const probe = sideOf(1, 0)[0]
  const left = Math.hypot(probe[0] - F.corner(0, 0)[0], probe[1] - F.corner(0, 0)[1]) < Math.hypot(probe[0] - F.corner(F.w, 0)[0], probe[1] - F.corner(F.w, 0)[1])
  for (const s of [1, -1]) {
    const edge = (s === 1) === left ? -9 : F.w + 9
    const close = (pts: P[]): P[] => clip(out, [...pts, F.corner(edge, F.d + 9) as P, F.corner(edge, -9) as P])
    const step = s === (rng.chance(0.5) ? 1 : -1)
    const foot = sideOf(s, 0)
    const back = step ? sideOf(s, Math.max(2.5, F.w * 0.1)) : foot
    if (step) {
      ledges.push(land(out, close(foot), 'red-rock', 'A ledge, 15 ft up', { elevation: 15 } as Partial<Shape>))
      // Fallen rock leads up to it.
      const n = Math.floor(foot.length / 2)
      cliffs(out, foot.slice(0, n), 15, 'red-rock')
      cliffs(out, foot.slice(n + 1), 15, 'red-rock')
      const [p, q] = [foot[n - 1], foot[Math.min(foot.length - 1, n)]]
      const mid: P = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      land(out, blob(mid[0], mid[1], 1.9, 1.9, rng, cols, rows, 10), undefined, 'A slope of loose rubble, the way up', { kind: 'difficult', terrain: 'scree' } as Partial<Shape>)
    }
    rims.push(land(out, close(back), 'rock#8f5138', 'The rim of the canyon, 60 ft up', { elevation: 60 } as Partial<Shape>))
    cliffs(out, back, 60, 'red-rock')
  }
  const onRim: Has = (x, y) => rims.some((r) => r(x, y))
  const onLedge: Has = (x, y) => !onRim(x, y) && ledges.some((r) => r(x, y))
  const bed = out.area('the canyon floor', (x, y) => !onRim(x, y) && !onLedge(x, y))
  bed.contents.push('sheer walls 60 ft high')
  if (rng.chance(0.55)) {
    const creek = ribbon(out, way, 1.6)
    out.map.push({ type: 'polygon', points: creek, kind: 'water', terrain: 'shallow-water', depth: 1, note: 'A shallow creek' })
    bed.contents.push('a shallow creek')
  }
  if (ledges.length) out.area('the ledge', onLedge).contents.push('15 ft up, reached over fallen rock')
  out.area('the rim', onRim).contents.push('60 ft above the floor')
  if (full) {
    for (let k = 0; k < 3; k++) group(out, bed, 'boulder', rng.int(1, 3))
    out.scatter('rocks', rng.int(3, 6), bed)
    out.scatter('fallen-tree', rng.int(0, 1), bed)
    out.scatter('bush', rng.int(3, 6), bed)
    out.scatter('rock-spire', rng.int(1, 2), bed)
    out.scatter('cactus', rng.int(3, 8))
    if (rng.chance(0.4) && out.scatter('ribcage', 1, bed)) bed.contents.push('old bones of something huge')
  }
  return 'sand#c08a5a'
}

export function river(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const mid = F.d * rng.range(0.45, 0.55)
  const wide = Math.max(6, Math.min(12, F.d * 0.4))
  const course = across(F, out, mid, mid + rng.range(-2, 2), 1.4)
  land(out, ribbon(out, course, wide + 1.6), 'sand', 'The stony bank')
  const wet = ribbon(out, course, wide)
  land(out, wet, 'water', 'The river, deep and fast', { kind: 'water', depth: 8 } as Partial<Shape>)
  const n = course.length
  const ford = Math.floor(n * rng.range(0.55, 0.75))
  const fast = Math.max(1, Math.floor(n * rng.range(0.2, 0.35)))
  // Two bends of it: rapids upstream, a ford further down.
  const bend = (i: number, more: number): P[] => ribbon(out, course.slice(Math.max(0, i - 1), Math.min(n, i + 2)), wide - more)
  land(out, bend(fast, 0.6), undefined, 'Rapids between rocks', { kind: 'water', terrain: 'rapids', depth: 5 } as Partial<Shape>)
  land(out, bend(ford, 0.1), undefined, 'The ford, knee deep', { kind: 'water', terrain: 'shallow-water', depth: 2 } as Partial<Shape>)
  const inRiver: Has = (x, y) => pointInPoly(x + 0.5, y + 0.5, wet)
  const isles: Has[] = []
  for (let k = 0; k < 40 && isles.length < 2; k++) {
    const i = rng.int(1, n - 2)
    if (Math.abs(i - ford) < 2 || Math.abs(i - fast) < 2) continue
    isles.push(land(out, blob(course[i][0], course[i][1], rng.range(1.6, 2.6), rng.range(1.3, 1.9), rng, cols, rows, 12), 'grass', 'An islet'))
  }
  const onIsle: Has = (x, y) => isles.some((h) => h(x, y))
  const fordAt = course[ford]
  const fordRoom = out.area('the ford', (x, y) => inRiver(x, y) && Math.hypot(x + 0.5 - fordAt[0], y + 0.5 - fordAt[1]) < wide / 2)
  fordRoom.contents.push('knee-deep water, slow going')
  const water = out.area('the river', (x, y) => inRiver(x, y) && !onIsle(x, y) && !fordRoom.has!(x, y))
  water.contents.push('deep and fast, white water upstream')
  if (isles.length) out.area(isles.length > 1 ? 'the islets' : 'the islet', onIsle).contents.push('dry ground in midstream')
  const near = out.area('the near bank', (x, y) => !inRiver(x, y) && out.inFrame(F, x, y, 0, 0, F.w - 1, Math.floor(mid)))
  const far = rest(out, 'the far bank')
  if (full) {
    out.scatter('rocks', 4, { ...water, x0: Math.max(0, Math.floor(course[fast][0] - 4)), x1: Math.min(cols - 1, Math.floor(course[fast][0] + 4)), y0: Math.max(0, Math.floor(course[fast][1] - 4)), y1: Math.min(rows - 1, Math.floor(course[fast][1] + 4)) })
    out.scatter('lily-pads', rng.int(1, 3), water)
    for (const bank of [near, far]) {
      out.scatter('reeds', Math.round((cols + rows) / 7), { ...bank, has: (x, y) => bank.has!(x, y) && distToPath(x + 0.5, y + 0.5, course) < wide / 2 + 2.2 })
      out.scatter('bush', rng.int(3, 6), bank)
      out.scatter('boulder', rng.int(1, 3), bank)
      out.scatter('log', rng.int(0, 2), bank)
      out.scatter('ferns', rng.int(1, 3), bank)
    }
    if (out.scatter('raft', 1, near)) near.contents.push('a raft of logs')
  }
  taken(out, water.has!)
  out.trees(Math.round((cols * rows) / 45), (x, y) => (near.has!(x, y) || far.has!(x, y) || onIsle(x, y)) && !fordRoom.has!(x, y), ['tree', 'willow', 'birch', 'pine'])
  return 'grass'
}

export function jungle(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const n = cols * rows
  const trail = line(F, out, F.w * rng.range(0.35, 0.65), F.w * rng.range(0.35, 0.65), 1.8)
  for (let k = 0; k < Math.round(n / 85); k++) {
    const c: P = [rng.range(2, cols - 2), rng.range(2, rows - 2)]
    if (distToPath(c[0], c[1], trail) < 2.8) continue
    land(out, blob(c[0], c[1], rng.range(1.6, 3), rng.range(1.4, 2.4), rng, cols, rows, 12), undefined, 'Tangled vines', { kind: 'difficult', terrain: rng.chance(0.7) ? 'vines' : 'roots' } as Partial<Shape>)
  }
  // Something old, half swallowed by the green.
  const w = rng.int(7, 9)
  const h = rng.int(6, 7)
  const old: { x0: number; y0: number } | null = (() => {
    for (let t = 0; t < 80; t++) {
      const x0 = rng.int(2, cols - w - 2)
      const y0 = rng.int(2, rows - h - 2)
      if (distToPath(x0 + w / 2, y0 + h / 2, trail) > Math.max(w, h) / 2 + 1.5) return { x0, y0 }
    }
    return null
  })()
  land(out, ribbon(out, trail, 1.6), 'dirt', 'A game trail')
  out.clearAlong(trail, 2)
  out.area('the trail', (x, y) => distToPath(x + 0.5, y + 0.5, trail) <= 1.1).contents.push('barely wide enough for two')
  if (old) {
    const { x0, y0 } = old
    out.map.push({ type: 'rect', from: formatCell({ col: x0, row: y0 }), to: formatCell({ col: x0 + w - 1, row: y0 + h - 1 }), kind: 'floor', fill: 'mossy-stone', note: 'An old temple floor' })
    const wall = (pts: P[], broken = false): void => void out.map.push({ type: 'line', points: pts, kind: 'wall', style: broken ? 'ruined' : 'wall', fill: 'mossy-stone', width: 0.4, ...(broken ? { height: 4 } : {}), note: 'An overgrown wall' })
    wall([[x0, y0 + h - 2], [x0, y0], [x0 + w - 3, y0]])
    wall([[x0 + w, y0 + 2], [x0 + w, y0 + h]], true)
    wall([[x0 + w, y0 + h], [x0 + 3, y0 + h]])
    const ruin = out.area('the overgrown temple', (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h)
    if (full) {
      out.scatter('altar', 1, ruin, undefined)
      out.scatter('idol', 1, ruin)
      out.scatter('statue', rng.int(1, 2), ruin)
      out.scatter('broken-pillar', rng.int(1, 3), ruin)
      out.scatter('ferns', rng.int(2, 4), ruin)
    }
    ruin.contents.push('an altar nobody has tended for a long time')
  }
  const pool = blob(rng.range(5, cols - 5), rng.range(4, rows - 4), 2.8, 2.1, rng, cols, rows, 14)
  const wood = rest(out, 'the jungle')
  if (!old || !pool.some(([x, y]) => x > old.x0 - 1 && x < old.x0 + w + 1 && y > old.y0 - 1 && y < old.y0 + h + 1))
    if (pool.every((p) => distToPath(p[0], p[1], trail) > 1.4)) {
      land(out, pool, 'water#3f7a6a', 'A warm pool, waist deep', { kind: 'water', depth: 4 } as Partial<Shape>)
      if (full) out.scatter('lily-pads', 3, { ...wood, has: (x, y) => pointInPoly(x + 0.5, y + 0.5, pool) })
      taken(out, (x, y) => pointInPoly(x + 0.5, y + 0.5, pool))
      wood.contents.push('a warm pool')
    }
  out.trees(Math.round((n / 15) * (0.6 + full * 0.4)), (x, y) => wood.has!(x, y), ['palm', 'palm', 'tree', 'willow'])
  if (full) {
    for (let k = 0; k < Math.round(n / 110); k++) group(out, wood, 'bamboo', rng.int(2, 5), 1)
    out.scatter('ferns', Math.round(n / 28), wood)
    out.scatter('flowers', rng.int(3, 7), wood)
    out.scatter('fallen-tree', rng.int(1, 2), wood)
    out.scatter('mushrooms', rng.int(1, 3), wood)
  }
  wood.contents.push('palms, bamboo and ferns, thick enough to hide in')
  return 'moss'
}

/** Masses of rock at the sides of a great cavern. */
function walls(out: Out, fill: string, keep: P[][], n: number): Has {
  const { rng, cols, rows } = out
  const rock: Has[] = []
  for (let k = 0; k < n * 4 && rock.length < n; k++) {
    const t = rng.next()
    const c: P = rng.chance(0.5) ? [t * cols, rng.chance(0.5) ? 0 : rows] : [rng.chance(0.5) ? 0 : cols, t * rows]
    const [rx, ry] = [rng.range(2.5, 5.5), rng.range(2, 4.5)]
    if (keep.some((p) => distToPath(c[0], c[1], p) < Math.max(rx, ry) + 2)) continue
    rock.push(land(out, blob(c[0], c[1], rx, ry, rng, cols, rows, 16), fill, 'Solid rock', { kind: 'wall' } as Partial<Shape>))
  }
  const has: Has = (x, y) => rock.some((r) => r(x, y))
  taken(out, has)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (has(x, y)) out.g.blocked.add(out.g.idx(x, y))
  return has
}

export function underdark(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const n = cols * rows
  const path = line(F, out, F.w * rng.range(0.35, 0.65), F.w * rng.range(0.35, 0.65), 1.5)
  const rv = F.d * rng.range(0.48, 0.6)
  const rift = across(F, out, rv + rng.range(-2, 2), rv + rng.range(-2, 2), 1.6)
  const wide = Math.max(3, F.d * 0.17)
  const rock = walls(out, 'rock#3a3442', [path, rift], Math.round(n / 90) + 3)
  const patches: Has[] = []
  for (let k = 0; k < Math.round(n / 130) + 1; k++) {
    const c: P = [rng.range(3, cols - 3), rng.range(3, rows - 3)]
    if (distToPath(c[0], c[1], rift) < wide) continue
    patches.push(land(out, blob(c[0], c[1], rng.range(2, 3.6), rng.range(1.6, 2.8), rng, cols, rows, 14), undefined, 'A bed of fungus', { kind: 'difficult', terrain: 'fungus' } as Partial<Shape>))
    if (out.o.lights !== 'none') glow(out, c[0], c[1], rng.pick(['#6fd8c8', '#b58cff']), 5, 15)
  }
  const lakeAt: P = [rng.range(5, cols - 5), F.corner(0, F.d * 0.85)[1]]
  const lake = blob(lakeAt[0], Math.max(3, Math.min(rows - 3, lakeAt[1])), 4.2, 2.4, rng, cols, rows, 16)
  const dry = lake.some((p) => distToPath(p[0], p[1], rift) < wide / 2 + 1 || distToPath(p[0], p[1], path) < 1.5)
  if (!dry) land(out, lake, 'water#1d3b4f', 'A black lake, deep and still', { kind: 'water', depth: 12 } as Partial<Shape>)
  const inLake: Has = (x, y) => !dry && pointInPoly(x + 0.5, y + 0.5, lake)
  const gap = ribbon(out, rift, wide)
  land(out, gap, undefined, 'The rift, 200 ft deep', { kind: 'void', terrain: 'chasm' } as Partial<Shape>)
  const inRift: Has = (x, y) => pointInPoly(x + 0.5, y + 0.5, gap)
  taken(out, inRift)
  taken(out, inLake)
  // Where the way crosses it, and a worse way over further along.
  const names: string[] = []
  const cross = (at: P, style: BridgeStyle, width: number): void => {
    const i = rift.reduce((b, p, k) => (Math.hypot(p[0] - at[0], p[1] - at[1]) < Math.hypot(rift[b][0] - at[0], rift[b][1] - at[1]) ? k : b), 0)
    const [p, q] = [rift[Math.max(0, i - 1)], rift[Math.min(rift.length - 1, i + 1)]]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [nx, ny] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]
    names.push(span(out, [at[0] - nx * (wide / 2), at[1] - ny * (wide / 2)], [at[0] + nx * (wide / 2), at[1] + ny * (wide / 2)], width, style))
  }
  const meet = rift.reduce((b, p) => (distToPath(p[0], p[1], path) < distToPath(b[0], b[1], path) ? p : b))
  cross(meet, rng.pick(['rock', 'rock', 'stone', 'roots']), 2)
  const other = rng.shuffle([...rift]).find((p) => Math.hypot(p[0] - meet[0], p[1] - meet[1]) > 7 && p[0] > 2 && p[1] > 2 && p[0] < cols - 2 && p[1] < rows - 2 && !rock(p[0], p[1]))
  if (other) cross(other, rng.pick(['rope', 'bone', 'planks']), 1)
  const riftRoom = out.area('the rift', inRift)
  riftRoom.contents.push('a drop into the dark', ...names)
  if (!dry) out.area('the black lake', inLake).contents.push('deep, still water')
  const nearer: Has = (x, y) => distToPath(x + 0.5, y + 0.5, [F.corner(0, 0) as P, F.corner(F.w, 0) as P]) < rv
  const near = out.area('the near side', (x, y) => !inRift(x, y) && !inLake(x, y) && !rock(x, y) && nearer(x, y))
  const far = out.area('the far side', (x, y) => !inRift(x, y) && !inLake(x, y) && !rock(x, y) && !nearer(x, y))
  if (full)
    for (const side of [near, far]) {
      const caps = out.scatter('giant-mushroom', rng.int(2, 4), side, rng.pick(['#5a7ab8', '#8a5ab0', '#4f9a8a']))
      if (caps) side.contents.push('mushrooms as tall as trees')
      out.scatter('mushrooms', rng.int(2, 4), side)
      out.scatter('stalagmite', rng.int(3, 6), side)
      out.scatter('rocks', rng.int(1, 3), side)
      const before = out.map.length
      if (out.scatter('crystals', rng.int(1, 3), side)) side.contents.push('glowing crystals')
      if (out.o.lights !== 'none') for (const s of out.map.slice(before)) if (s.type === 'object') out.map.push({ type: 'light', cell: s.cell, bright: 5, dim: 10, color: '#7fd4ff' })
      if (rng.chance(0.4) && out.scatter('cocoon', rng.int(1, 2), side)) side.contents.push('webbed cocoons')
    }
  return 'rock#55505e'
}

export function seabed(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const n = cols * rows
  const v = F.d * rng.range(0.6, 0.72)
  const trench = across(F, out, v, v + rng.range(-3, 3), 1.8)
  for (let k = 0; k < Math.round(n / 75); k++) {
    const c: P = [rng.range(2, cols - 2), rng.range(2, rows - 2)]
    land(out, blob(c[0], c[1], rng.range(1.8, 3.6), rng.range(1.4, 2.6), rng, cols, rows, 14), undefined, 'A coral reef', { kind: 'difficult', terrain: 'coral' } as Partial<Shape>)
  }
  const cut = ribbon(out, trench, Math.max(3, F.d * 0.16))
  land(out, cut, '#0b2b40', 'The trench: it goes down 100 ft more', { kind: 'void', says: 'it goes down into the dark' } as Partial<Shape>)
  const inCut: Has = (x, y) => pointInPoly(x + 0.5, y + 0.5, cut)
  taken(out, inCut)
  out.area('the trench', inCut).contents.push('open water going down into the dark')
  const bed = rest(out, 'the sea floor')
  bed.contents.push('coral, weed and rock spires to swim between')
  if (full) {
    if (out.scatter('wreck', rng.int(1, 2), bed)) bed.contents.push('the ribs of a wreck')
    out.scatter('anchor', 1, bed)
    out.scatter('rock-spire', rng.int(3, 6), bed)
    out.scatter('rocks', rng.int(3, 6), bed)
    out.scatter('coral-head', Math.round(n / 60), bed)
    out.scatter('giant-clam', rng.int(1, 3), bed)
    for (let k = 0; k < Math.round(n / 80); k++) group(out, bed, 'seaweed', rng.int(3, 6))
    if (rng.chance(0.4)) out.scatter('ribcage', 1, bed)
    if (rng.chance(0.4) && out.scatter('chest', 1, bed)) bed.contents.push('a chest, half buried')
  }
  return 'sand#4d8496'
}

export function volcano(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const n = cols * rows
  const path = line(F, out, F.w * rng.range(0.4, 0.6), F.w * rng.range(0.4, 0.6), 1.4)
  for (let k = 0; k < Math.round(n / 95); k++) {
    const c: P = [rng.range(2, cols - 2), rng.range(2, rows - 2)]
    land(out, blob(c[0], c[1], rng.range(2, 3.8), rng.range(1.5, 2.8), rng, cols, rows, 14), undefined, 'Deep ash', { kind: 'difficult', terrain: 'ash' } as Partial<Shape>)
  }
  const flows: { course: P[]; w: number }[] = [{ course: across(F, out, F.d * rng.range(0.35, 0.65), F.d * rng.range(0.35, 0.65), 1.6), w: rng.range(2.6, 3.6) }]
  if (F.d >= 20) flows.push({ course: meander(flows[0].course[Math.floor(flows[0].course.length * 0.25)], F.corner(F.w * 0.05, F.d + 4) as P, rng, 2.5, 1.4), w: 2.2 })
  for (const f of flows) land(out, ribbon(out, f.course, f.w + 1.6), undefined, 'Glowing embers at the edge of the flow', { kind: 'hazard', terrain: 'embers' } as Partial<Shape>)
  const lava = flows.map((f) => {
    const p = ribbon(out, f.course, f.w)
    f.course.forEach((q, i) => { if (i % 2 === 0 && q[0] > 0 && q[1] > 0 && q[0] < cols && q[1] < rows) glow(out, q[0], q[1], '#ff6a22', 10, 20) })
    return land(out, p, 'lava', 'Flowing lava (fire damage)', { kind: 'hazard' } as Partial<Shape>)
  })
  const inLava: Has = (x, y) => lava.some((h) => h(x, y))
  const main = flows[0]
  const at = main.course.reduce((b, p) => (distToPath(p[0], p[1], path) < distToPath(b[0], b[1], path) ? p : b))
  const [p, q] = [F.corner(0, 0), F.corner(0, 1)] as P[]
  const dir: P = [q[0] - p[0], q[1] - p[1]]
  const over = span(out, [at[0] - dir[0] * main.w * 0.6, at[1] - dir[1] * main.w * 0.6], [at[0] + dir[0] * main.w * 0.6, at[1] + dir[1] * main.w * 0.6], 2, rng.pick(['rock', 'rock', 'stone']))
  taken(out, inLava)
  out.area('the lava', inLava).contents.push('a slow river of fire', over)
  const slope = rest(out, 'the slope')
  slope.contents.push('black rock, ash and steaming cracks')
  if (full) {
    out.scatter('vent', rng.int(3, 6), slope)
    out.scatter('rock-spire', rng.int(2, 4), slope)
    out.scatter('rocks', rng.int(4, 7), slope)
    out.scatter('boulder', rng.int(2, 5), slope)
    out.scatter('dead-tree', rng.int(2, 5), slope)
    out.scatter('bones', rng.int(0, 2), slope)
  }
  return 'rock#3b3836'
}

export function skyIslands(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  ground(out, F, 0, 0, F.w - 1, F.d - 1, '#86b3d6', 'Open sky: a long way down', 'void')
  for (let k = 0; k < Math.round((cols * rows) / 70); k++) land(out, blob(rng.range(0, cols), rng.range(0, rows), rng.range(2.4, 5), rng.range(1.2, 2.2), rng, cols, rows, 16), '#86b3d6', 'Cloud: you fall through it', { kind: 'void', terrain: 'clouds' } as Partial<Shape>)
  // A string of islands from the way in to the far edge, and some to the sides.
  const steps = Math.max(3, Math.round(F.d / 8))
  const isles: { c: P; r: number; has: Has; pts: P[] }[] = []
  const add = (u: number, v: number, r: number): void => {
    const c = F.corner(u, v) as P
    const pts = blob(c[0], c[1], r, r * rng.range(0.78, 1), rng, cols, rows, 16)
    const has = land(out, pts, rng.pick(['grass', 'grass', 'meadow', 'moss']), 'A floating island', {})
    isles.push({ c, r, has, pts })
  }
  for (let k = 0; k < steps; k++) add(F.w * (0.5 + (k % 2 ? 0.14 : -0.14) * (k === 0 ? 0 : 1)) + rng.range(-1, 1), k === 0 ? 2.5 : (F.d * (k + 0.5)) / steps, k === 0 ? 3.6 : rng.range(3, 4.2))
  const way = isles.length
  for (const s of [0.13, 0.87]) for (let t = 0; t < 12 && isles.length < way + (s < 0.5 ? 1 : 2); t++) {
    const v = F.d * rng.range(0.2, 0.85)
    const c = F.corner(F.w * s, v)
    if (isles.every((i) => Math.hypot(i.c[0] - c[0], i.c[1] - c[1]) > i.r + 4)) add(F.w * s, v, rng.range(2.2, 3.2))
  }
  // Each is joined to one before it: the string in order, the others to the nearest.
  const spans: { a: P; b: P; w: number }[] = []
  const styles = rng.shuffle<BridgeStyle>(['rope', 'light', 'roots', 'rock', 'wood', 'planks'])
  for (let k = 1; k < isles.length; k++) {
    const b = isles[k]
    const a = k < way ? isles[k - 1] : isles.slice(0, way).reduce((m, i) => (Math.hypot(i.c[0] - b.c[0], i.c[1] - b.c[1]) < Math.hypot(m.c[0] - b.c[0], m.c[1] - b.c[1]) ? i : m))
    const l = Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1]) || 1
    const on = (from: P, to: P, has: Has): P => {
      let t = 0
      while (t < l && has(from[0] + ((to[0] - from[0]) * t) / l - 0.5, from[1] + ((to[1] - from[1]) * t) / l - 0.5)) t += 0.2
      return [from[0] + ((to[0] - from[0]) * t) / l, from[1] + ((to[1] - from[1]) * t) / l]
    }
    const [p, q] = [on(a.c, b.c, a.has), on(b.c, a.c, b.has)]
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= 0.8) continue
    span(out, p, q, k < way ? 2 : 1, styles[k % styles.length])
    spans.push({ a: p, b: q, w: k < way ? 2 : 1 })
  }
  // The edge of each, open where a bridge comes onto it.
  for (const i of isles)
    for (const part of keepLine([...i.pts, i.pts[0]], (p) => !spans.some((b) => distToPath(p[0], p[1], [b.a, b.b]) < b.w / 2 + 0.35) && !isles.some((j) => j !== i && pointInPoly(p[0], p[1], j.pts))))
      out.map.push({ type: 'line', points: part, kind: 'prop', style: 'cliff', width: 0.4, note: 'The edge: open sky below' })
  taken(out, (x, y) => !isles.some((i) => i.has(x, y)))
  isles.forEach((i, k) => {
    const room = out.area(k === 0 ? 'the first island' : k === way - 1 ? 'the far island' : k < way ? 'a floating island' : 'an outlying island', i.has)
    if (k) room.contents.push('reached over a bridge')
    if (!full) return
    out.trees(rng.int(1, 3), (x, y) => i.has(x, y) && Math.hypot(x + 0.5 - i.c[0], y + 0.5 - i.c[1]) < i.r - 1, ['tree', 'birch', 'blossom-tree'])
    out.scatter(rng.pick<ObjectName>(['rocks', 'boulder', 'broken-pillar', 'crystals']), rng.int(1, 2), room)
    out.scatter('flowers', 1, room)
    if (k === way - 1 && out.scatter(rng.pick<ObjectName>(['shrine', 'obelisk', 'portal']), 1, room)) room.contents.push('something old at its middle')
  })
  return '#86b3d6'
}
