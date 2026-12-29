/**
 * Great works beside town.ts: a city gate with its moat and walls, an arena, a battlefield before a wall, a ship of the air.
 * Laid out as seen from the way in (Frame): u runs across, v away from it. Each returns the background.
 */
import { formatCell } from '../grid'
import type { ObjectName } from '../mapObjects'
import type { Shape } from '../scene'
import type { Box } from './building'
import { amount, clip, group, land, ribbon, span, taken, type Has } from './lands'
import type { Out } from './outdoor'
import { blob, distToPath, meander, pointInPoly, type P } from './outline'
import type { Frame } from './plans'
import { atSea } from './ship'
import { ground, row, stand, whole } from './town'

const wall = (out: Out, F: Frame, pts: [number, number][], height: number, note: string, more: Partial<Shape> & { width?: number; style?: string } = {}): void =>
  void out.map.push({ type: 'line', points: pts.map(([u, v]) => F.corner(u, v)), kind: 'wall', style: 'wall', width: 0.5, height, note, ...more } as Shape)
/** A gate or portcullis two squares wide on the front edge of row `v`. */
const gateway = (out: Out, F: Frame, u: number, v: number, style: 'gate' | 'portcullis', open: boolean): void => {
  const [a, b] = [F.cell(u, v), F.cell(u + 1, v)]
  out.map.push({ type: 'door', cell: formatCell({ col: Math.min(a.x, b.x), row: Math.min(a.y, b.y) }), side: F.side('front'), span: 2, style, open })
}
const lamp = (out: Out, F: Frame, u: number, v: number): void => {
  const c = F.cell(u, v)
  if (out.o.lights !== 'none') out.map.push({ type: 'light', cell: formatCell({ col: c.x, row: c.y }), bright: 20, dim: 20, color: '#ff9a3c' })
}
const block = (out: Out, F: Frame, u0: number, v0: number, u1: number, v1: number): void => {
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) if (u >= 0 && v >= 0 && u < F.w && v < F.d) out.g.used.add(out.idx(F, u, v))
}

export function gate(out: Out): string {
  const { rng } = out
  const F = whole(out)
  const full = amount(out)
  const mid = Math.floor(F.w / 2) - 1
  const moat = Math.max(3, Math.round(F.d * 0.16))
  const m0 = Math.max(4, Math.round(F.d * 0.24))
  const w0 = m0 + moat + 1
  const thick = 3
  const w1 = w0 + thick - 1
  ground(out, F, mid, 0, mid + 1, F.d - 1, 'road', 'The road through the gate')
  ground(out, F, 0, w1 + 1, F.w - 1, F.d - 1, 'cobble', 'The first square inside the walls')
  ground(out, F, 0, m0, F.w - 1, m0 + moat - 1, 'water#4a6a5a', 'The moat, 8 ft deep', 'water', { depth: 8 } as Partial<Shape>)
  block(out, F, 0, m0, F.w - 1, m0 + moat - 1)
  span(out, F.corner(mid + 1, m0) as P, F.corner(mid + 1, m0 + moat) as P, 2, 'drawbridge')
  out.keep(F, mid - 1, 0, mid + 2, F.d - 1)
  // The wall on both sides of the passage, its walk 20 ft up, and a tower either side of the gate.
  const up = { elevation: 20 } as Partial<Shape>
  for (const [a, b] of [[0, mid - 1], [mid + 2, F.w - 1]] as const) ground(out, F, a, w0, b, w1, 'flagstone', 'The wall-walk, 20 ft up', 'floor', up)
  ground(out, F, mid, w0, mid + 1, w1, 'cobble', 'The gate passage')
  wall(out, F, [[0, w0], [mid, w0], [mid, w1 + 1]], 26, 'The city wall', { style: 'battlement' })
  wall(out, F, [[F.w, w0], [mid + 2, w0], [mid + 2, w1 + 1]], 26, 'The city wall', { style: 'battlement' })
  const stepL = Math.max(1, Math.round(F.w * 0.14))
  const stepR = F.w - stepL - 2
  const inner: [number, number][][] = [[[0, w1 + 1], [stepL, w1 + 1]], [[stepL + 2, w1 + 1], [mid, w1 + 1]], [[mid + 2, w1 + 1], [stepR, w1 + 1]], [[stepR + 2, w1 + 1], [F.w, w1 + 1]]]
  for (const pts of inner) if (pts[1][0] > pts[0][0]) wall(out, F, pts, 3, 'The edge of the wall-walk', { width: 0.3 })
  for (const u of [stepL, stepR]) {
    ground(out, F, u, w1 + 1, u + 1, w1 + 3, 'flagstone', 'Stone steps up to the wall-walk', 'difficult', { elevation: 10 } as Partial<Shape>)
    out.keep(F, u, w1 + 1, u + 1, w1 + 4)
  }
  for (const u0 of [mid - 5, mid + 3]) {
    if (u0 < 0 || u0 + 3 >= F.w) continue
    ground(out, F, u0, w0 - 1, u0 + 3, w1, 'flagstone', 'The top of a gate tower, 35 ft up', 'floor', { elevation: 35 } as Partial<Shape>)
    wall(out, F, [[u0, w0 - 1], [u0 + 4, w0 - 1], [u0 + 4, w1 + 1], [u0, w1 + 1], [u0, w0 - 1]], 38, 'A gate tower', { style: 'battlement' })
  }
  gateway(out, F, mid, w0, 'gate', true)
  gateway(out, F, mid, w1 + 1, 'portcullis', true)
  const road = out.area('outside the walls', (x, y) => out.inFrame(F, x, y, 0, 0, F.w - 1, m0 - 1))
  road.contents.push('the road up to the drawbridge')
  out.area('the moat', (x, y) => out.inFrame(F, x, y, 0, m0, F.w - 1, m0 + moat - 1) && !out.inFrame(F, x, y, mid, m0, mid + 1, m0 + moat - 1)).contents.push('foul water 8 ft deep, one drawbridge over it')
  const passage = out.area('the gate passage', (x, y) => out.inFrame(F, x, y, mid, w0, mid + 1, w1))
  passage.contents.push('great doors outside, a portcullis inside, murder holes above')
  const walk = out.area('the wall-walk', (x, y) => out.inFrame(F, x, y, 0, w0 - 1, F.w - 1, w1) && !passage.has!(x, y))
  walk.contents.push('20 ft up, two flights of steps inside', 'two towers 35 ft high')
  block(out, F, 0, w0 - 1, F.w - 1, w1)
  // The town behind: houses along the back and both sides of the square.
  const kinds = rng.shuffle<'inn' | 'shop' | 'house' | 'stable' | 'smithy' | 'barracks'>(['inn', 'shop', 'house', 'stable', 'house', 'smithy'])
  const b0 = w1 + 6
  if (F.d - b0 >= 5) for (const [a, b, face] of [[0, mid - 3, 'right'], [mid + 4, F.w - 1, 'left']] as const) row(out, F, { face, a: b0, b: F.d - 1, p0: face === 'right' ? Math.max(a, b - 8) : a, p1: face === 'right' ? b : Math.min(b, a + 8) }, kinds, { min: 5, max: 8 })
  const square = out.area('the square inside', (x, y) => out.inFrame(F, x, y, 0, w1 + 1, F.w - 1, F.d - 1) && out.g.get(x, y) < 0)
  if (full) {
    stand(out, F, 'cart', mid - 2, 2, { near: 2 })
    for (const u of [mid - 2, mid + 3]) stand(out, F, 'brazier', u, w1 + 2, { near: 1 }), lamp(out, F, u, w1 + 2)
    for (const u of [mid - 1, mid + 2]) stand(out, F, 'banner', u, w1 + 1, { near: 1 })
    out.scatter('barricade', rng.int(0, 2), road)
    out.scatter('bush', rng.int(3, 6), road)
    out.scatter('signpost', 1, road)
    out.scatter('weapon-rack', 1, square)
    out.scatter('barrel', rng.int(2, 4), square)
    out.scatter('crate', rng.int(2, 4), square)
    out.scatter('wagon', 1, square)
    if (out.scatter('stall', rng.int(1, 3), square)) square.contents.push('stalls and a wagon waiting to be searched')
  }
  return 'grass'
}

export function arena(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const mid = Math.floor(F.w / 2) - 1
  const rim = Math.max(4, Math.round(Math.min(F.w, F.d) * 0.2))
  // The ring: a box with its corners cut, so its gates stand on straight walls.
  const ring = (k: number): [number, number][] => {
    const [a, b, c, d] = [k, k, F.w - k, F.d - k]
    const cut = Math.max(2, Math.round((Math.min(F.w, F.d) - 2 * k) * 0.28))
    return [[a + cut, b], [c - cut, b], [c, b + cut], [c, d - cut], [c - cut, d], [a + cut, d], [a, d - cut], [a, b + cut]]
  }
  const poly = (k: number): P[] => ring(k).map(([u, v]) => F.corner(u, v) as P)
  const step = Math.max(1, Math.floor((rim - 1) / 3))
  ground(out, F, 0, 0, F.w - 1, F.d - 1, 'limestone#8d8068', 'The top tier of seats, 25 ft up', 'floor', { elevation: 25 } as Partial<Shape>)
  land(out, poly(rim - step * 2), 'limestone#968970', 'The middle tier, 20 ft up', { elevation: 20 } as Partial<Shape>)
  land(out, poly(rim - step), 'limestone#a0937a', 'The lowest tier, 15 ft up', { elevation: 15 } as Partial<Shape>)
  const sandAt = poly(rim)
  const sand: Has = land(out, sandAt, 'sand', 'The sand', { elevation: 0 } as Partial<Shape>)
  // Rows of seats, left open where the stairs run up.
  for (let k = 0.5; k < rim - 0.6; k++) {
    const pts = ring(k)
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (l < 3) return
      const at = (t: number): P => F.corner(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t) as P
      const g = 1.4 / l
      for (const [s, e] of [[0.5 / l, 0.5 - g], [0.5 + g, 1 - 0.5 / l]]) out.map.push({ type: 'line', points: [at(s), at(e)], kind: 'prop', fill: '#5a4f3c', width: 0.5, note: 'Stone seats' })
    })
  }
  // The two gates, and the way in through the seats.
  const passage = (v0: number, v1: number, note: string): void => {
    ground(out, F, mid, v0, mid + 1, v1, 'flagstone', note, 'floor', { elevation: 0 } as Partial<Shape>)
    for (const u of [mid, mid + 2]) wall(out, F, [[u, v0], [u, v1 + 1]], 15, 'The passage under the seats', { width: 0.35 })
  }
  passage(0, rim - 1, 'The fighters\' passage')
  passage(F.d - rim, F.d - 1, 'The beasts\' passage')
  gateway(out, F, mid, rim, 'portcullis', true)
  gateway(out, F, mid, F.d - rim, 'portcullis', false)
  const pts = ring(rim)
  // The wall round the sand, open at the two gates.
  wall(out, F, [[mid, rim], pts[0], pts[7], pts[6], pts[5], [mid, F.d - rim]], 15, 'The wall round the sand', { width: 0.45 })
  wall(out, F, [[mid + 2, rim], pts[1], pts[2], pts[3], pts[4], [mid + 2, F.d - rim]], 15, 'The wall round the sand', { width: 0.45 })
  out.keep(F, mid, 0, mid + 1, rim + 2)
  out.keep(F, mid, F.d - rim - 2, mid + 1, F.d - 1)
  out.area("the fighters' gate", (x, y) => out.inFrame(F, x, y, mid, 0, mid + 1, rim - 1)).contents.push('a portcullis drawn up')
  const floor = out.area('the sand', sand)
  floor.contents.push('15 ft walls all round')
  out.area("the beasts' gate", (x, y) => out.inFrame(F, x, y, mid, F.d - rim, mid + 1, F.d - 1)).contents.push('shut with a portcullis; what comes out of it is up to you')
  const others = [...out.rooms]
  const seats = out.area('the seats', (x, y) => !others.some((r) => r.has?.(x, y)))
  seats.contents.push('three tiers, 15 to 25 ft up')
  taken(out, seats.has!)
  if (full) {
    // Something for a fight to move round.
    const set = rng.pick(['pillars', 'pits', 'walls'] as const)
    const c = [F.w / 2, F.d / 2]
    if (set === 'pillars') for (const [a, b] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) stand(out, F, 'pillar', Math.floor(c[0] + a * F.w), Math.floor(c[1] + b * F.d), { near: 1 })
    const well: Has = (x, y) => [[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => pointInPoly(x + 0.5 + a, y + 0.5 + b, poly(rim + 2)) && pointInPoly(x + 0.5 - a, y + 0.5 - b, poly(rim + 2)))
    if (set === 'pits' && out.scatter('spike-pit', 2, { ...floor, has: well })) floor.contents.push('two open pits with spikes')
    if (set === 'walls') for (const s of [-1, 1]) out.map.push({ type: 'line', points: [F.corner(Math.round(c[0] + s * F.w * 0.16), Math.round(c[1] - 2)), F.corner(Math.round(c[0] + s * F.w * 0.16), Math.round(c[1] + 2))], kind: 'wall', style: 'drystone', height: 4, width: 0.4, note: 'A low wall for cover' })
    out.scatter('weapon-rack', rng.int(1, 2), floor)
    out.scatter('blood', rng.int(2, 4), floor)
    out.scatter('spikes', rng.int(0, 2), floor)
    out.scatter('bones', rng.int(0, 2), floor)
  }
  if (out.o.night) for (const [a, b] of [[0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]]) lamp(out, F, Math.floor(F.w * a), Math.floor(F.d * b))
  return 'cobble'
}

export function battlefield(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const n = cols * rows
  const line = (v: number, sway: number): P[] => [F.corner(-5, v) as P, ...meander(F.corner(0, v) as P, F.corner(F.w, v + rng.range(-1.5, 1.5)) as P, rng, 2.5, sway), F.corner(F.w + 5, v) as P]
  for (let k = 0; k < Math.round(n / 110); k++) land(out, blob(rng.range(2, cols - 2), rng.range(2, rows - 2), rng.range(1.8, 3.6), rng.range(1.4, 2.6), rng, cols, rows, 14), 'mud', 'Churned mud', { kind: 'difficult', terrain: 'mud' } as Partial<Shape>)
  // The defenders' ditch and stakes across the far half, with two ways through.
  const front = line(F.d * 0.6, 0.9)
  const gaps = [F.w * rng.range(0.2, 0.32), F.w * rng.range(0.66, 0.8)].map((u) => F.corner(u, F.d * 0.6) as P)
  const open: Has = (x, y) => gaps.some((g) => Math.hypot(x - g[0], y - g[1]) < 2.2)
  const parts: P[][] = [[]]
  for (const p of front.flatMap((p, i) => (i ? [0.25, 0.5, 0.75, 1].map((t): P => [front[i - 1][0] + (p[0] - front[i - 1][0]) * t, front[i - 1][1] + (p[1] - front[i - 1][1]) * t]) : [p]))) {
    if (open(p[0], p[1])) parts.push([])
    else parts[parts.length - 1].push(p)
  }
  const ditch: Has[] = []
  for (const p of parts) if (p.length > 2) ditch.push(land(out, ribbon(out, p, 2), undefined, 'A ditch, 5 ft deep', { kind: 'difficult', terrain: 'ditch', elevation: -5, depth: 5 } as Partial<Shape>))
  const inDitch: Has = (x, y) => ditch.some((d) => d(x, y))
  taken(out, inDitch)
  const far: Has = (x, y) => F.local(x, y).v > F.d * 0.6
  // Craters.
  for (let k = 0; k < Math.round(n / 160); k++) {
    const c: P = [rng.range(3, cols - 3), rng.range(3, rows - 3)]
    if (distToPath(c[0], c[1], front) < 3.5) continue
    const pit = clip(out, blob(c[0], c[1], rng.range(1.2, 2), rng.range(1.1, 1.7), rng, cols, rows, 12))
    land(out, pit, 'earth', 'A crater, 4 ft deep', { kind: 'difficult', terrain: 'pit', elevation: -4, depth: 4 } as Partial<Shape>)
    out.markUsedIn(pit)
  }
  const near = out.area("the attackers' side", (x, y) => !far(x, y) && !inDitch(x, y))
  out.area('the ditch', inDitch).contents.push('5 ft deep, two ways through')
  const held = out.area("the defenders' side", (x, y) => far(x, y) && !inDitch(x, y))
  if (full) {
    for (let u = 1; u < F.w - 1; u += 2) {
      const at = F.local(...((): [number, number] => { const c = F.cell(u, 0); return [c.x, c.y] })()).u
      const p = front.reduce((b, q) => (Math.abs(F.local(Math.floor(q[0]), Math.floor(q[1])).u - at) < Math.abs(F.local(Math.floor(b[0]), Math.floor(b[1])).u - at) ? q : b))
      const v = F.local(Math.floor(p[0]), Math.floor(p[1])).v
      const c = F.cell(u, v + 2)
      if (!open(c.x, c.y)) stand(out, F, rng.pick<ObjectName>(['spikes', 'spikes', 'barricade', 'sandbags']), u, v + 2, { back: 'front' })
    }
    const put = (room: typeof near, what: ObjectName, k: number): number => out.scatter(what, k, room)
    if (put(near, 'siege-tower', 1)) near.contents.push('a siege tower stuck in the mud')
    put(near, 'mantlet', rng.int(2, 4))
    put(near, 'catapult', 1)
    put(near, 'siege-ladder', rng.int(1, 2))
    put(near, 'cart', rng.int(0, 1))
    if (put(held, 'ballista', rng.int(1, 2))) held.contents.push('ballistas behind the stakes')
    put(held, 'tent', rng.int(1, 3))
    put(held, 'banner', rng.int(1, 2))
    put(held, 'weapon-rack', 1)
    put(held, 'campfire', 1)
    for (const [what, share] of [['corpse', 60], ['blood', 70], ['scorch', 130], ['fire', 260], ['broken-pillar', 900], ['stump', 160], ['dead-tree', 200], ['rubble', 200], ['crows', 200]] as const) out.scatter(what, Math.max(1, Math.round(n / share)))
    group(out, near, 'corpse', rng.int(2, 4))
    near.contents.push('the dead of the last assault')
    // Fires give their own light after dark.
    if (out.o.lights !== 'none') for (const s of [...out.map]) if (s.type === 'object' && (s.what === 'fire' || s.what === 'campfire')) out.map.push({ type: 'light', cell: s.cell, bright: 15, dim: 15, color: '#ff8a3c' })
  }
  return 'dirt'
}

export function airship(out: Out): { background: string; start: { x: number; y: number }; hold: Box } {
  const { rng, cols, rows } = out
  ground(out, whole(out), 0, 0, 999, 999, '#86b3d6', 'Open sky: a long way down', 'void')
  for (let k = 0; k < Math.round((cols * rows) / 60); k++) land(out, blob(rng.range(0, cols), rng.range(0, rows), rng.range(2.4, 5.5), rng.range(1.2, 2.4), rng, cols, rows, 16), '#86b3d6', 'Cloud: you fall through it', { kind: 'void', terrain: 'clouds' } as Partial<Shape>)
  const at = atSea(out)
  for (const r of out.rooms) {
    r.name = r.name.replace('the ship', 'the airship').replace('the other ship', 'the other airship').replace('the sea', 'open sky')
    r.contents = r.contents.map((c) => (c === 'deep water' ? 'nothing under it but air' : c))
  }
  const sky = out.rooms.find((r) => r.name === 'open sky')
  if (sky) taken(out, sky.has!)
  return { ...at, background: '#86b3d6' }
}
