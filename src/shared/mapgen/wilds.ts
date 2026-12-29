/** Open country: a bridge over a river, a graveyard, a beach, snowfields, desert, a mountain ledge road; and the sewers. */
import { BRIDGES, layBridge, type BridgeStyle } from '../bridges'
import { formatCell } from '../grid'
import type { ObjectName } from '../mapObjects'
import { CORRIDOR, SOLID, type Room } from './cells'
import type { Out } from './outdoor'
import { blob, distToPath, meander, pointInPoly, round2, strip, type P } from './outline'
import { ground, stand, whole } from './town'

const amount = (out: Out): number => (out.o.dressing === 'full' ? 1 : out.o.dressing === 'light' ? 0.5 : 0)

export function bridge(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const style = rng.pick<BridgeStyle>(['stone', 'stone', 'stone', 'grand', 'grand', 'wood', 'wood', 'wood', 'iron', 'rock'])
  const fill = style === 'stone' || style === 'grand' ? rng.pick([undefined, undefined, 'sandstone', 'red-sandstone', 'granite', 'mossy-stone', 'slate']) : undefined
  const wide = F.w >= 18 ? 4 : 3
  const river = Math.max(5, Math.min(10, Math.round(F.d * 0.34)))
  const v0 = Math.floor((F.d - river) / 2)
  const u0 = Math.floor((F.w - wide) / 2) + rng.int(-1, 1)
  const mid = v0 + river / 2
  const course = meander(F.corner(0, mid) as P, F.corner(F.w, mid) as P, rng, 2, 0.7)
  const water = strip(course, river, rng, cols, rows)
  // Wet shallows at the edges, deep in the middle.
  out.poly(strip(course, river + 1.4, rng, cols, rows), 'floor', 'mud', 'The muddy bank')
  out.poly(water, 'water', 'water', 'The river (deep, fast)')
  ground(out, F, u0, 0, u0 + wide - 1, F.d - 1, 'road', 'The road')
  const b0 = v0 - 2
  const b1 = v0 + river + 1
  const about = BRIDGES[style].name.toLowerCase()
  const laid = layBridge({ from: F.corner(u0 + wide / 2, b0), to: F.corner(u0 + wide / 2, b1 + 1), width: wide, style, fill, note: `${BRIDGES[style].name}, 10 ft above the water` }, { grid: { cols, rows }, map: out.map, background: 'grass' })
  out.map.push(...laid.deck, ...laid.rails)
  out.keep(F, u0, 0, u0 + wide - 1, F.d - 1)
  const onBridge = out.area('the bridge', (x, y) => out.inFrame(F, x, y, u0, b0, u0 + wide - 1, b1))
  onBridge.contents.push(`${/^[aeiou]/.test(about) ? 'an' : 'a'} ${about}${BRIDGES[style].rail ? ' with low sides' : ''}`, '10 ft above the water')
  const wet = (x: number, y: number): boolean => distToPath(x + 0.5, y + 0.5, course) <= river / 2 + 0.2 && !onBridge.has!(x, y)
  const inRiver = out.area('the river', wet)
  inRiver.contents.push('deep and fast')
  const near = out.area('the near bank', (x, y) => !wet(x, y) && !onBridge.has!(x, y) && out.inFrame(F, x, y, 0, 0, F.w - 1, Math.floor(mid)))
  const far = out.area('the far bank', (x, y) => !wet(x, y) && !onBridge.has!(x, y) && !near.has!(x, y))
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (wet(x, y)) out.g.used.add(out.g.idx(x, y))
  // A toll house by the far end.
  if (F.d >= 20 && F.w >= 18 && rng.chance(0.7)) {
    const left = rng.chance(0.5)
    const u = left ? u0 - 6 : u0 + wide + 1
    if (u >= 0 && u + 4 < F.w) {
      const made = out.house(F.rect(u, b1 + 2, u + 4, Math.min(F.d - 1, b1 + 5)), 'house', F.side(left ? 'right' : 'left'), 'the toll house')
      if (made.length) far.contents.push('a toll house by the road')
    }
  }
  if (full) {
    for (const bank of [near, far]) {
      out.trees(Math.round((cols * rows) / 90), (x, y) => bank.has!(x, y))
      out.scatter('bush', rng.int(2, 4), bank)
      out.scatter('boulder', rng.int(1, 3), bank)
      out.scatter('flowers', rng.int(0, 2), bank)
    }
    // Reeds at the water's edge.
    for (let k = 0; k < Math.round(F.w * 0.6); k++) stand(out, F, 'reeds', rng.int(0, F.w - 1), rng.chance(0.5) ? v0 - 1 : v0 + river, { near: 1 })
    if (stand(out, F, 'signpost', u0 - 1, Math.max(0, b0 - 1), { near: 2 })) near.contents.push('a signpost')
  }
  return 'grass'
}

export function graveyard(out: Out): string {
  const { rng, cols, rows, o } = out
  const F = whole(out)
  const full = amount(out)
  const m = F.w >= 24 ? 2 : 1
  const [u0, v0, u1, v1] = [m, m + 1, F.w - 1 - m, F.d - 1 - m]
  const cu = Math.floor(F.w / 2) - 1
  // The churchyard wall, low enough to see over, with a gate.
  const wall = (pts: [number, number][]): void => void out.map.push({ type: 'line', points: pts.map(([a, b]) => F.corner(a, b)), kind: 'wall', style: 'wall', width: 0.3, height: 4, note: 'The graveyard wall, 4 ft high' })
  wall([[cu, v0], [u0, v0], [u0, v1 + 1], [u1 + 1, v1 + 1], [u1 + 1, v0], [cu + 2, v0]])
  // A chapel or a tomb at the far end, a path to its door.
  const cw = Math.min(9, Math.max(5, Math.floor(F.w * 0.3)))
  const cd = Math.min(8, Math.max(4, Math.floor(F.d * 0.3)))
  const chapelU = cu + 1 - Math.floor(cw / 2)
  const tomb = rng.chance(0.4)
  ground(out, F, cu, 0, cu + 1, v1 - cd, 'gravel', 'The path')
  out.keep(F, cu, 0, cu + 1, v1 - cd)
  out.house(F.rect(chapelU, v1 - cd + 1, chapelU + cw - 1, v1), 'temple', F.side('front'), tomb ? 'the family tomb' : 'the chapel')
  const path = out.area('the path', (x, y) => out.inFrame(F, x, y, cu, 0, cu + 1, v1 - cd))
  path.contents.push('gravel, from the gate')
  const yard = out.area('the graves', (x, y) => out.g.get(x, y) < 0 && out.inFrame(F, x, y, u0, v0, u1, v1) && !path.has!(x, y))
  let graves = 0
  let open = 0
  if (o.dressing !== 'none')
    for (let v = v0 + 1; v + 1 <= v1; v += 3)
      for (let u = u0 + 1; u <= u1 - 1; u += 2) {
        if (u >= cu - 1 && u <= cu + 2) continue
        if (v > v1 - cd - 2 && u >= chapelU - 1 && u <= chapelU + cw) continue
        const roll = rng.next()
        if (roll < 0.16) continue
        if (roll > 0.95 && open < 2) {
          // One dug and waiting.
          const b = F.rect(u, v, u, v + 1)
          if (out.free(b)) {
            ground(out, F, u, v, u, v + 1, 'earth', 'An open grave (a pit 6 ft deep)', 'hazard')
            for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) out.g.used.add(out.g.idx(x, y))
            open++
          }
          continue
        }
        if (stand(out, F, 'grave', u, v, { back: 'back' })) graves++
      }
  yard.contents.push(`${graves} graves${open ? `, ${open} of them open` : ''}`)
  if (full) {
    if (stand(out, F, 'statue', cu - 2, v0 + 2, { near: 2 })) yard.contents.push('a weathered statue')
    out.trees(Math.round((cols * rows) / 110), (x, y) => yard.has!(x, y), ['dead-tree', 'pine', 'dead-tree'])
    out.scatter('bush', rng.int(2, 5), yard)
    out.scatter('stone', rng.int(2, 4), yard)
    if (rng.chance(0.4)) out.scatter('standing-stone', 1, yard)
    stand(out, F, 'lamp-post', cu - 1, v0, { near: 1 })
    stand(out, F, 'bench', cu + 2, v0 + 3, { near: 2, back: 'right' })
  }
  out.area('outside the wall', (x, y) => out.g.get(x, y) < 0 && !path.has!(x, y) && !yard.has!(x, y))
  return 'grass'
}

export function shore(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const wet = rng.chance(0.5)
  const at = (n: number): number => (wet ? n : F.w - n)
  const line = (n: number, bend: number): P[] => meander(F.corner(at(n), 0) as P, F.corner(at(n), F.d) as P, rng, 3, bend)
  const area = (edge: P[]): P[] => [...edge, F.corner(at(0), F.d) as P, F.corner(at(0), 0) as P]
  const turf = line(F.w * 0.72, 1)
  const surf = line(F.w * 0.4, 1.2)
  const deep = line(F.w * 0.26, 1)
  out.poly(area(turf), 'floor', 'sand', 'The beach')
  out.poly(area(surf), 'water', 'water', 'Shallows, knee deep')
  out.poly(area(deep), 'water', 'water', 'The sea (deep water)')
  const sea = area(surf)
  const beachP = area(turf)
  const inSea = (x: number, y: number): boolean => pointInPoly(x + 0.5, y + 0.5, sea)
  const beach = out.area('the beach', (x, y) => pointInPoly(x + 0.5, y + 0.5, beachP) && !inSea(x, y))
  const water = out.area('the sea', inSea)
  water.contents.push('shallows, then deep water')
  const land = out.area('the dunes and turf', (x, y) => !beach.has!(x, y) && !water.has!(x, y))
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (inSea(x, y)) out.g.used.add(out.g.idx(x, y))
  if (full) {
    if (out.scatter('fishing-net', rng.int(0, 2), beach)) beach.contents.push('nets spread to dry')
    if (rng.chance(0.4) && out.scatter('wreck', 1, beach)) beach.contents.push('the ribs of an old wreck')
    if (rng.chance(0.5)) out.scatter('anchor', 1, beach)
    if (out.scatter('rowboat', 1, beach)) beach.contents.push('a rowing boat drawn up on the sand')
    out.scatter('log', rng.int(1, 3), beach)
    out.scatter('boulder', rng.int(2, 4), beach)
    out.scatter('rocks', rng.int(1, 3), beach)
    out.scatter('stone', rng.int(3, 6), beach)
    out.scatter('rope-coil', rng.int(0, 1), beach)
    out.scatter('boulder', rng.int(1, 3), land)
    out.scatter('bush', Math.round((cols * rows) / 60), land)
    out.trees(Math.round((cols * rows) / 130), (x, y) => land.has!(x, y), ['pine', 'tree'])
  }
  return 'grass'
}

export function snowfield(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const n = cols * rows
  const track = meander(F.corner(F.w * rng.range(0.35, 0.65), 0) as P, F.corner(F.w * rng.range(0.3, 0.7), F.d) as P, rng, 2.5, 1.2)
  const drifts: P[][] = []
  for (let k = 0; k < Math.round(n / 110) + 1; k++) {
    const c: P = [rng.range(3, cols - 3), rng.range(3, rows - 3)]
    if (distToPath(c[0], c[1], track) < 3.5) continue
    const p = blob(c[0], c[1], rng.range(2, 4.5), rng.range(1.4, 2.6), rng, cols, rows, 16)
    out.poly(p, 'difficult', '#dfe8f0', 'A deep snowdrift')
    drifts.push(p)
  }
  let pond: P[] | null = null
  for (let t = 0; t < 20 && !pond; t++) {
    const c: P = [rng.range(5, cols - 5), rng.range(4, rows - 4)]
    if (distToPath(c[0], c[1], track) < 5) continue
    pond = blob(c[0], c[1], rng.range(3, 5), rng.range(2.4, 3.6), rng, cols, rows, 18)
    out.poly(pond, 'difficult', 'ice', 'A frozen pond (slippery ice)')
  }
  out.poly(strip(track, 1.6, rng, cols, rows), 'floor', '#c4ccd4', 'A trodden track')
  out.clearAlong(track, 2)
  const trail = out.area('the track', (x, y) => distToPath(x + 0.5, y + 0.5, track) <= 1.1)
  trail.contents.push('a line of old footprints')
  if (pond) {
    const p = pond
    out.area('the frozen pond', (x, y) => pointInPoly(x + 0.5, y + 0.5, p)).contents.push('slippery ice')
    out.markUsedIn(p)
  }
  if (drifts.length) out.area('the drifts', (x, y) => drifts.some((d) => pointInPoly(x + 0.5, y + 0.5, d))).contents.push('deep snow, slow going')
  const others = [...out.rooms]
  const open = out.area('the open snow', (x, y) => !others.some((r) => r.has?.(x, y)))
  if (full) {
    // Outcrops and stands of pine give the only cover.
    for (let k = 0; k < Math.round(n / 160) + 1; k++) clump(out, open, 'boulder', rng.int(2, 4))
    for (let k = 0; k < Math.round(n / 220) + 1; k++) {
      const c: P = [rng.range(2, cols - 2), rng.range(2, rows - 2)]
      out.trees(rng.int(2, 5), (x, y) => Math.hypot(x - c[0], y - c[1]) < 4 && open.has!(x, y), ['pine', 'pine', 'dead-tree'])
    }
    out.scatter('log', rng.int(1, 2), open)
    out.scatter('stump', rng.int(0, 2), open)
    if (rng.chance(0.35) && out.scatter('bones', 1, open)) open.contents.push('frozen bones')
    open.contents.push('rocks and a few pines for cover')
  }
  return 'snow'
}

export function desert(out: Out): string {
  const { rng, cols, rows } = out
  const full = amount(out)
  const n = cols * rows
  const lie = rng.range(-0.5, 0.5)
  const dunes: P[][] = []
  for (let k = 0; k < Math.round(n / 90) + 2; k++) {
    // Long crescents, all lying the way the wind blows.
    const cx = rng.range(1, cols - 1)
    const cy = rng.range(1, rows - 1)
    const p = blob(cx, cy, rng.range(3.5, 7), rng.range(0.9, 1.7), rng, cols, rows, 18).map(([x, y]) => [Math.max(0, Math.min(cols, x)), Math.max(0, Math.min(rows, y + (x - cx) * lie))] as P)
    out.poly(p, 'difficult', '#c9a86a', 'Soft dune sand')
    dunes.push(p)
  }
  let oasis: P[] | null = null
  if (rng.chance(0.45)) {
    const c: P = [rng.range(cols * 0.25, cols * 0.75), rng.range(rows * 0.25, rows * 0.75)]
    out.poly(blob(c[0], c[1], 6, 4.6, rng, cols, rows, 18), 'floor', 'grass', 'Green ground round the water')
    oasis = blob(c[0], c[1], 3.4, 2.4, rng, cols, rows, 16)
    out.poly(oasis, 'water', 'water', 'The pool, knee deep')
    const o = oasis
    out.markUsedIn(o)
    out.area('the oasis', (x, y) => Math.hypot((x + 0.5 - c[0]) / 6, (y + 0.5 - c[1]) / 4.6) < 1).contents.push('a shallow pool and shade')
    if (full) {
      out.trees(5, (x, y) => Math.hypot((x - c[0]) / 6, (y - c[1]) / 4.6) < 1.05 && !pointInPoly(x + 0.5, y + 0.5, o), ['palm'])
      out.scatter('reeds', 4, out.rooms[out.rooms.length - 1])
    }
  } else {
    // The corner of something old, half under the sand.
    const w = rng.int(6, Math.min(9, cols - 6))
    const h = rng.int(5, Math.min(7, rows - 5))
    const x0 = rng.int(2, cols - w - 2)
    const y0 = rng.int(2, rows - h - 2)
    out.map.push({ type: 'rect', from: formatCell({ col: x0, row: y0 }), to: formatCell({ col: x0 + w - 1, row: y0 + h - 1 }), kind: 'floor', fill: 'flagstone', note: 'An old paved floor' })
    const wall = (pts: P[]): void => void out.map.push({ type: 'line', points: pts.map(round2), kind: 'wall', style: 'wall', fill: 'brick', width: 0.35, note: 'A broken wall' })
    const g = rng.int(1, 3)
    wall([[x0, y0 + h - g], [x0, y0], [x0 + w - g - 1, y0]])
    wall([[x0 + w, y0 + 2], [x0 + w, y0 + h], [x0 + g + 2, y0 + h]])
    const ruin = out.area('the buried ruin', (x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h)
    ruin.contents.push('broken walls to shelter behind')
    if (full) {
      out.scatter('pillar', rng.int(2, 3), ruin)
      out.scatter('rubble', rng.int(2, 4), ruin)
      out.scatter('statue', rng.int(0, 1), ruin)
    }
  }
  const others = [...out.rooms]
  const open = out.area('the open sand', (x, y) => !others.some((r) => r.has?.(x, y)))
  if (full) {
    for (let k = 0; k < Math.round(n / 170) + 1; k++) clump(out, open, 'boulder', rng.int(2, 5))
    out.scatter('cactus', Math.round(n / 70), open)
    out.scatter('stone', rng.int(3, 7), open)
    out.scatter('bones', rng.int(1, 2), open)
    out.scatter('rocks', rng.int(1, 3), open)
    if (rng.chance(0.4)) out.scatter('rock-spire', rng.int(1, 2), open)
    if (rng.chance(0.35) && out.scatter('ribcage', 1, open)) open.contents.push('the ribs of a huge beast')
    if (rng.chance(0.4) && out.scatter('cart', 1, open)) open.contents.push('a wrecked cart')
    open.contents.push('rocks and cactus')
  }
  return 'sand'
}

/** A few of the same thing close together. */
function clump(out: Out, room: Room, what: ObjectName, n: number): void {
  const x = out.rng.int(1, out.cols - 3)
  const y = out.rng.int(1, out.rows - 3)
  out.scatter(what, n, { ...room, x0: Math.max(0, x - 1), y0: Math.max(0, y - 1), x1: Math.min(out.cols - 1, x + 2), y1: Math.min(out.rows - 1, y + 2) })
}

/** A road cut into a mountainside: ledges climbing on one side, a sheer drop on the other. */
export function mountain(out: Out): string {
  const { rng, cols, rows } = out
  const F = whole(out)
  const full = amount(out)
  const wide = F.w >= 20 ? rng.range(4.5, 6) : 4
  const up = rng.chance(0.5) ? 1 : -1
  // The road leans towards the drop, leaving the ledges room.
  const base = F.w * (up > 0 ? 0.36 : 0.64)
  const pts: [number, number][] = []
  const steps = 14
  const swing = F.w * 0.07
  const phase = rng.range(0, 6)
  const bends = rng.range(0.7, 1.3)
  for (let i = 0; i <= steps; i++) pts.push([base + Math.sin((i / steps) * Math.PI * 2 * bends + phase) * swing + rng.range(-0.25, 0.25), (i / steps) * F.d])
  const off = (n: number, wobble: number): [number, number][] => pts.map(([u, v]) => [Math.max(0, Math.min(F.w, u + up * n + rng.range(-wobble, wobble))), v])
  const world = (l: [number, number][]): P[] => l.map(([u, v]) => round2(F.corner(Math.max(0, Math.min(F.w, u)), v) as P))
  const lip = off(-wide / 2 - 0.8, 0.35)
  const foot = off(wide / 2, 0.3)
  const second = off(wide / 2 + Math.max(4, F.w * 0.2), 0.7)
  const third = off(wide / 2 + Math.max(8, F.w * 0.4), 0.8)
  const highEdge = up > 0 ? F.w : 0
  const lowEdge = up > 0 ? 0 : F.w
  const between = (a: [number, number][], b: [number, number][]): P[] => [...world(a), ...world([...b].reverse())]
  const flat = (n: number): [number, number][] => [[n, 0], [n, F.d]]
  // From the abyss to the peak.
  out.poly(between(lip, foot), 'floor', 'road', 'The road')
  out.poly(between(lip, flat(lowEdge)), 'void', '#0d1218', 'A sheer drop of 100 ft')
  const ledges: { a: [number, number][]; b: [number, number][]; feet: number; fill: string; name: string }[] = [
    { a: foot, b: second, feet: 10, fill: 'gravel', name: 'the lower ledge' },
    { a: second, b: third, feet: 25, fill: '#6b665e', name: 'the upper ledge' }
  ]
  for (const l of ledges) out.map.push({ type: 'polygon', points: between(l.a, l.b), kind: 'floor', fill: l.fill, elevation: l.feet, note: `${l.name[0].toUpperCase()}${l.name.slice(1)}, ${l.feet} ft above the road` })
  out.map.push({ type: 'polygon', points: between(third, flat(highEdge)), kind: 'floor', fill: 'snow', elevation: 45, note: 'The high shelf, 45 ft above the road' })
  // Cliff faces, each with a way up over fallen rock.
  const cliff = (line: [number, number][], feet: number, ramps: number): number[] => {
    const cuts: number[] = []
    for (let k = 0; k < ramps; k++) cuts.push(Math.min(line.length - 3, 2 + Math.floor(((k + rng.range(0.2, 0.8)) / ramps) * (line.length - 4))))
    let part: [number, number][] = []
    line.forEach((p, i) => {
      part.push(p)
      if (cuts.includes(i)) {
        if (part.length > 1) out.map.push({ type: 'line', points: world(part), kind: 'wall', style: 'cliff', width: 0.6, height: feet, note: `A cliff, ${feet} ft` })
        part = []
      }
    })
    if (part.length > 1) out.map.push({ type: 'line', points: world(part), kind: 'wall', style: 'cliff', width: 0.6, height: feet, note: `A cliff, ${feet} ft` })
    for (const i of cuts) {
      const [u, v] = line[i]
      const [u2, v2] = line[i + 1]
      const run = up * 1.8
      out.map.push({ type: 'polygon', points: world([[u - run, v], [u + run, v], [u2 + run, v2], [u2 - run, v2]]), kind: 'difficult', terrain: 'scree', note: 'A slope of loose rubble, the way up' })
      const c = F.cell(Math.max(0, Math.min(F.w - 1, Math.floor((u + u2) / 2))), Math.max(0, Math.min(F.d - 1, Math.floor((v + v2) / 2))))
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (out.g.inside(c.x + dx, c.y + dy)) out.g.keepClear.add(out.g.idx(c.x + dx, c.y + dy))
    }
    return cuts
  }
  cliff(foot, 10, F.d >= 20 ? 2 : 1)
  cliff(second, 15, 1)
  cliff(third, 20, 1)
  // The lip of the drop: seen over, not walked over by mistake.
  out.map.push({ type: 'line', points: world(lip), kind: 'prop', style: 'cliff', width: 0.5, note: 'The edge of the drop' })
  const poly = (a: [number, number][], b: [number, number][]) => {
    const p = between(a, b)
    return (x: number, y: number): boolean => pointInPoly(x + 0.5, y + 0.5, p)
  }
  const road = out.area('the mountain road', poly(lip, foot))
  road.contents.push('a rough road cut into the mountainside', 'a sheer drop along one side')
  const drop = out.area('the drop', poly(flat(lowEdge) as [number, number][], lip))
  drop.contents.push('100 ft down')
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (drop.has!(x, y)) out.g.used.add(out.g.idx(x, y))
  const low = out.area('the lower ledge', poly(foot, second))
  low.contents.push('10 ft above the road')
  const high = out.area('the upper ledge', poly(second, third))
  high.contents.push('25 ft above the road')
  const top = out.area('the high shelf', poly(third, flat(highEdge) as [number, number][]))
  top.contents.push('45 ft above the road')
  if (top.x1 <= top.x0) out.rooms.pop()
  if (full) {
    out.scatter('boulder', rng.int(2, 4), road)
    out.scatter('rubble', rng.int(2, 4), road)
    out.scatter('stone', rng.int(3, 6), road)
    out.scatter('boulder', rng.int(1, 3), low)
    out.scatter('rocks', rng.int(1, 3), low)
    out.trees(rng.int(2, 5), (x, y) => low.has!(x, y) || high.has!(x, y), ['pine', 'dead-tree'])
    out.scatter('boulder', rng.int(1, 4), high)
    out.scatter('bush', rng.int(1, 4), low)
    road.contents.push('scree and boulders')
  }
  return 'rock'
}

/** Brick tunnels with a channel down the middle, a walk either side, and what the city has forgotten beside them. */
export function sewer(out: Out): { background: string; start: { x: number; y: number } } {
  const { rng, g, o } = out
  const F = whole(out)
  g.region.fill(SOLID)
  const full = amount(out)
  const wide = F.w >= 18 ? 5 : 4
  const chan = wide - 2
  let u0 = Math.floor((F.w - wide) / 2) + rng.int(-2, 2)
  // Under a drain in the street: the ladder comes down onto the walk beside the channel.
  const up = o.anchor ? F.local(o.anchor.x, o.anchor.y) : null
  if (up) {
    u0 = up.u + wide <= F.w ? up.u : up.u - wide + 1
    g.used.add(g.idx(o.anchor!.x, o.anchor!.y))
  }
  const crossings = F.d >= 26 ? 2 : 1
  const cuts: { v: number; side: 'left' | 'right' | 'both' }[] = []
  for (let k = 0; k < crossings; k++) cuts.push({ v: Math.floor((F.d * (k + 1)) / (crossings + 1)) - Math.floor(wide / 2) + rng.int(-1, 1), side: k === 0 ? 'both' : rng.pick(['left', 'right'] as const) })
  if (up) for (const c of cuts) if (up.v >= c.v - 1 && up.v <= c.v + wide) c.v = up.v + 2 + wide < F.d ? up.v + 2 : up.v - wide - 1
  const carve = (a: number, b: number, c: number, d: number): void => {
    const q = F.rect(a, b, c, d)
    g.fillRect(q.x0, q.y0, q.x1, q.y1, CORRIDOR)
  }
  carve(u0, 0, u0 + wide - 1, F.d - 1)
  for (const c of cuts) carve(c.side === 'right' ? u0 : 0, c.v, c.side === 'left' ? u0 + wide - 1 : F.w - 1, c.v + wide - 1)
  const wetRects: [number, number, number, number][] = [[u0 + 1, 0, u0 + chan, F.d - 1], ...cuts.map((c): [number, number, number, number] => [c.side === 'right' ? u0 + 1 : 0, c.v + 1, c.side === 'left' ? u0 + chan : F.w - 1, c.v + chan])]
  // The ends run on under the city.
  for (let y = 0; y < out.rows; y++)
    for (let x = 0; x < out.cols; x++) {
      if (!g.isFloor(x, y)) continue
      if (y === 0) g.openEdge(x, y, 'n')
      if (y === out.rows - 1) g.openEdge(x, y, 's')
      if (x === 0) g.openEdge(x, y, 'w')
      if (x === out.cols - 1) g.openEdge(x, y, 'e')
    }
  // Rooms in the corners between the tunnels.
  const names: { name: string; items: [ObjectName, number][]; fill?: string }[] = rng.shuffle([
    { name: 'an old cistern', items: [['pillar', 4], ['rubble', 1]], fill: 'cobble' },
    { name: "a smugglers' store", items: [['crate', 4], ['barrel', 3], ['table', 1], ['chest', 1]] },
    { name: 'a rat nest', items: [['bones', 3], ['rubble', 2], ['cobwebs', 2]] },
    { name: "a beggars' camp", items: [['bed', 2], ['campfire', 1], ['crate', 2]] },
    { name: 'a forgotten shrine', items: [['altar', 1], ['statue', 1], ['bones', 1]] },
    { name: "the sewer-men's room", items: [['table', 1], ['chair', 2], ['shelf', 1], ['barrel', 1]] }
  ])
  let k = 0
  const bands: [number, number][] = []
  let from = 1
  for (const c of cuts) {
    bands.push([from, c.v - 2])
    from = c.v + wide + 1
  }
  bands.push([from, F.d - 2])
  for (const [a, b] of bands)
    for (const side of ['left', 'right'] as const) {
      const space = side === 'left' ? u0 - 2 : F.w - u0 - wide - 2
      const deep = b - a + 1
      if (space < 3 || deep < 3 || k >= names.length || (k > 1 && rng.chance(0.2))) continue
      const w = Math.min(space, rng.int(4, 7))
      const d = Math.min(deep, rng.int(4, 7))
      const v = a + rng.int(0, deep - d)
      // One square of brick between it and the tunnel, with a short way through.
      const near = side === 'left' ? u0 - 2 : u0 + wide + 1
      const [r0, r1] = side === 'left' ? [near - w + 1, near] : [near, near + w - 1]
      const what = names[k++]
      const q = F.rect(r0, v, r1, v + d - 1)
      const n = out.rooms.length + 1
      g.fillRect(q.x0, q.y0, q.x1, q.y1, n)
      const room: Room = { n, name: what.name, ...q, contents: [], ...(what.fill ? { fill: what.fill } : {}) }
      out.rooms.push(room)
      const dv = v + rng.int(0, d - 1)
      const pass = F.cell(side === 'left' ? u0 - 1 : u0 + wide, dv)
      g.set(pass.x, pass.y, CORRIDOR)
      g.keepClear.add(g.idx(pass.x, pass.y))
      g.addOpening({ ...F.cell(near, dv), side: F.side(side === 'left' ? 'right' : 'left'), kind: rng.chance(0.6) ? 'door' : 'arch', priv: rng.chance(0.4) })
      if (o.dressing !== 'none') for (const [it, count] of what.items) for (let j = 0; j < Math.max(1, Math.round(count * (full || 0.5))); j++) out.scatter(it, 1, room)
      room.contents.push(...what.items.slice(0, 2).map(([it]) => it.replace(/-/g, ' ')))
    }
  // Planks over the channel, a ladder up to the street, drains above.
  const boards: [number, number][] = []
  for (let v = rng.int(2, 4); v < F.d - 2; v += rng.int(7, 9)) if (!cuts.some((c) => v >= c.v - 1 && v <= c.v + wide)) boards.push([u0, v])
  const tunnel = out.area('the main tunnel', (x, y) => g.get(x, y) < 0 && out.inFrame(F, x, y, u0, 0, u0 + wide - 1, F.d - 1))
  tunnel.contents.push('a channel of foul water with a narrow walk each side')
  if (cuts.length) out.area('the side tunnels', (x, y) => g.get(x, y) < 0 && !tunnel.has!(x, y))
  for (const [a, b, c, d] of wetRects) ground(out, F, a, b, c, d, '#39422c', 'Foul water, waist deep (slow going)', 'water')
  for (const [u, v] of boards) ground(out, F, u, v, u + wide - 1, v, 'planks', 'Planks over the channel')
  const start = up ? o.anchor! : F.cell(u0, 1)
  if (o.dressing !== 'none') {
    stand(out, F, 'ladder', u0 + wide - 1, Math.max(1, F.d - 3))
    for (let j = 0; j < rng.int(2, 4); j++) stand(out, F, rng.pick<ObjectName>(['rubble', 'bones', 'barrel', 'cobwebs']), rng.chance(0.5) ? u0 : u0 + wide - 1, rng.int(3, F.d - 3))
  }
  // Grey light through the drains.
  if (o.lights !== 'none')
    for (let v = rng.int(3, 5); v < F.d; v += o.lights === 'many' ? 6 : 10) {
      const c = F.cell(u0 + Math.floor(wide / 2), v)
      out.map.push({ type: 'light', cell: formatCell({ col: c.x, row: c.y }), bright: 5, dim: 15, color: o.night ? '#7f93b8' : '#c8d2dc', note: 'Light through a drain in the street above' })
    }
  return { background: 'rock', start }
}
