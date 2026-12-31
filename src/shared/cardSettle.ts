import { roomNear, TOPS, alongWall, area, behindBridge, belongsOutdoors, boxOf, clash, covers, doorRect, footOf, halfView, hangs, hearthBox, inTheRow, inView, lampRect, mayBlock, midOf, onWallRect, onLane, overlap, rectAlong, rectOf, roadLine, say, shared, size, standing, standsIn, stripOf, topOf, wallClash, wallRect, wallWidth, worldOf, type Box, type Rect, type World } from './cardSpace'
import { knollHeight } from './cardFort'
import { nearCourse } from './cardWays'
import { greatOf } from './cardEast'
import { PLAIN_FRONT, isHoly } from './cardHouses'
import { cityParts } from './cardCity'
import { doorways, planStreet } from './cardStreet'
import { GOODS, goodSpots, minds, senseCost, senseText, senseless } from './cardSense'
import { WALLISH, type Course, type Depth, type Item, type Setting, type Side, type Site, type Tie } from './cardTypes'
import { atTheTop, hallwaySize } from './cardHallway'
import { TURNING, toward, turnOf } from './cardTurn'
import type { CardPart } from './places'

/**
 * Finds every thing in a scene card a spot where it can really stand, hang or float (2026-12-23). What the GM asked for is
 * a wish: each thing goes to the nearest free spot of its size, off the water, clear of walls, cliffs, houses and other
 * things, hiding as little as it can. What fits nowhere is left out. The GM is told of both.
 */

type Part = CardPart['part']

export interface Settled {
  /** For the GM to put right: things left out. */
  notes: string[]
  /** For the GM to know: things that stand somewhere other than asked. */
  moved: string[]
}

interface Placed {
  it: Item
  b: Box
  r: Rect
}

/** Everything the search needs to know of the scene so far. */
interface Work {
  set: Setting
  site: Site
  items: Item[]
  w: World
  placed: Placed[]
  /** Things on the walls, and where they show. */
  hung: { it: Item; r: Rect }[]
  /** Where a street's doors show. */
  doors: Rect[]
  r: () => number
  drop: (it: Item, why: string) => void
  moved: string[]
}

const where = (it: Item): string => `${it.side} ${it.depth}`

export function settle(set: Setting, items: Item[], site: Site, r: () => number): Settled {
  const out: Settled = { notes: [], moved: [] }
  const drop = (it: Item, why: string): void => {
    it.gone = true
    if (it.own >= 0 && !out.notes.includes(why)) out.notes.push(why)
  }
  refuse(set, items, drop)
  if (set.docks) for (const it of items) if (inTheRow(set, it) && it.side !== 'right') [it.X, it.side] = [set.half, 'right'] // the other side is water
  if (set.kind === 'open') hangOnHouses(set, items, drop)
  const flights = set.kind === 'room' ? upTheStairs(set, items) : items.filter((i) => i.built).map((i): Item => (i.door ? { ...i, on: i.X < 0 ? 'left' : 'right', span: [i.z - 1.6, i.z + 1.6] } : { ...i, on: 'back', span: [i.X - 1.4, i.X + 1.4] }))
  if (set.kind !== 'open' && !set.deck) hangOnWalls(set, items, drop, out.moved, flights)
  if (set.kind !== 'open') site.doorways = doorways(set, items)
  const work: Work = {
    set,
    site,
    items,
    w: worldOf(set, items.filter((i) => !i.gone), site),
    placed: [],
    hung: set.kind === 'open' ? [] : items.filter((i) => i.on !== 'none' && !i.gone).map((it) => ({ it, r: onWallRect(set, it) })),
    doors: set.kind === 'street' ? (site.doorways ?? []).map((d) => (d.z1 >= set.deep ? wallRect(set, 'back', [d.x0, d.x1], [0, d.h]) : wallRect(set, d.x0 < 0 ? 'left' : 'right', [d.z0, d.z1], [0, d.h]))) : [],
    r,
    drop,
    moved: out.moved
  }
  onTheHill(work)
  onTheGround(work)
  drawnUp(work)
  if (set.kind === 'room') hangLamps(work)
  candles(work)
  return out
}

/** What can't be in this place at all. */
function refuse(set: Setting, items: Item[], drop: Work['drop']): void {
  const water = items.some((i) => i.p.part === 'water')
  for (const it of items) {
    if (it.fort) continue
    const k = it.p.part
    if (k === 'overpass' && set.kind === 'open') drop(it, 'There are no houses on both sides for the overpass to join, so it is left out. Use a street.')
    else if (it.strung && (set.docks || set.deck)) drop(it, `There are no houses on both sides to hang the ${say(it)} between, so it is left out.`)
    if (set.kind === 'room') {
      if (belongsOutdoors(set, k, water)) drop(it, k === 'building' || k === 'tower' ? 'Buildings and towers are not drawn inside a room.' : `The ${say(it)} belongs outdoors, so it is left out of this room.`)
    } else if (k === 'boat' && set.kind === 'street' && !set.docks) drop(it, 'There is no water in this street for the boat, so it is left out. Use the docks layout.')
    else if (k === 'boat' && set.kind === 'open' && !water) drop(it, 'There is no water here for the boat, so it is left out. Add a water part.')
  }
}

// ---------------------------------------------------------------- walls and house fronts

/** In open land, what hangs on a wall goes on the front of the nearest house; a banner or a sign can do without one. */
function hangOnHouses(set: Setting, items: Item[], drop: Work['drop']): void {
  const houses = items.filter((i) => !i.fort && (i.p.part === 'building' || i.p.part === 'tower'))
  for (const it of items) {
    if (it.fort || !WALLISH.has(it.p.part)) continue
    const far = (h: Item): number => Math.abs(h.X - it.X) + Math.abs(h.z - it.z) + (h.side === it.side ? 0 : 20)
    const house = [...houses].sort((a, b) => far(a) - far(b))[0]
    if (house) it.host = house
    else if (it.p.part === 'banner') it.stand = true
    else if (it.p.part === 'sign') it.p = { ...it.p, part: 'signpost' }
    // A torch with no wall for it burns on a pole.
    else if (it.p.part === 'torch') it.p = { ...it.p, part: 'brazier', style: `cresset ${it.p.style ?? ''}`.slice(0, 20) }
    else drop(it, `There is no building for the ${say(it)} to be on, so it is left out. Add one on the same side.`)
  }
  // Along each front, a door in the middle and the rest to both sides of it, none over another.
  for (const h of houses) {
    const tower = h.p.part === 'tower'
    // A house of timber and plaster has windows of its own: one more would only cover them, so its own are lit instead.
    const dressed = !tower && !PLAIN_FRONT.has(h.p.style ?? '')
    const edge = tower ? 1.7 : 3.2
    const done: Item[] = []
    const last = (i: Item): number => (i.p.part === 'door' || i.p.part === 'arch' ? 0 : 1)
    for (const it of items.filter((i) => i.host === h).sort((a, b) => last(a) - last(b))) {
      if (dressed && it.p.part === 'window') {
        if (it.p.lit) h.p = { ...h.p, lit: true }
        it.gone = true
        continue
      }
      const half = wallWidth(it) / 2
      const wish = last(it) ? (done.length % 2 ? -edge / 2 : edge / 2) : 0
      const spans = Array.from({ length: 41 }, (_, i): [number, number] => [(i / 20 - 1) * (edge - half) - half, (i / 20 - 1) * (edge - half) + half])
      const free = spans.filter((s) => !done.some((d) => wallClash(set, { ...it, on: 'back' }, d, s))).sort((a, b) => Math.abs(a[0] + half - wish) - Math.abs(b[0] + half - wish))[0]
      if (!free) {
        if (it.p.part === 'window') it.gone = true
        else drop(it, `There was no room left on the front of the ${say(h)} for the ${say(it)}, so it is left out.`)
        continue
      }
      it.span = free
      done.push({ ...it, on: 'back' })
    }
  }
}

const FIRST: Partial<Record<Part, number>> = { hearth: 0, hallway: 1, arch: 1, door: 2, window: 3, shelf: 4, rack: 5, shopfront: 1 }

/**
 * Stairs in a room lead somewhere: to the hallway, door or arch the GM put at their top, or to a hallway of their own.
 * At the back of the room it is in the back wall, further forward in the wall they climb along. Says what of the walls they take.
 */
function upTheStairs(set: Setting, items: Item[]): Item[] {
  const tops = items.filter((i) => i.own >= 0 && !i.gone && atTheTop(i.p))
  const flights = items.filter((i) => i.p.part === 'stairs' && !i.gone && !i.fall).sort((a, b) => b.own - a.own)
  const taken: Item[] = []
  for (const st of flights) {
    const n = Math.max(0, tops.findIndex((t) => t.side === st.side))
    let [top] = tops.splice(n, 1)
    if (!top && /plain|bare/.test(st.p.style ?? '')) continue
    const sign = st.side === 'left' ? -1 : 1
    // Stairs with nowhere to go but the spot of others are left as they are.
    if (flights.some((o) => o !== st && o.flight && o.side === st.side)) continue
    if (!top) items.push((top = { p: { part: 'hallway', side: st.side, depth: st.depth }, own: -1, side: st.side, depth: st.depth, X: 0, z: 0, on: 'back', span: [0, 0] }))
    // Room for someone to stand upright up there.
    set.ceil = Math.max(set.ceil, set.ceiling === 'barrel' ? 4.6 : 5.15)
    const rise = Math.min(3.3, set.ceil - 2.65)
    const near = 3.3
    const back = st.side === 'centre' || st.depth === 'back' || set.deep - near < 5.3
    const land = back ? 1.25 : 1.9
    const run = Math.max(2.2, Math.min(back ? 3.6 : 3.2, set.deep - near - land))
    const z0 = back ? set.deep - land - run : Math.min(Math.max(near, st.z - run / 2), set.deep - land - run - 0.2)
    st.flight = { rise, run, land, back }
    st.turn = 0
    st.z = z0 + run / 2
    st.X = st.side === 'centre' ? Math.min(set.half * 0.3, Math.max(-set.half * 0.3, st.X)) : sign * (set.half - 0.6)
    const at = back ? (st.side === 'centre' ? st.X : sign * (set.half - 1.05)) : z0 + run + land / 2
    top.up = rise
    top.on = back ? 'back' : sign < 0 ? 'left' : 'right'
    ;[top.X, top.z] = back ? [at, set.deep] : [sign * set.half, at]
    const half = (top.p.part === 'door' ? 1.1 : hallwaySize(set, top)[0]) / 2
    top.span = [at - half, at + half]
    taken.push(top)
    if (st.side !== 'centre') taken.push({ ...st, on: sign < 0 ? 'left' : 'right', span: [z0, z0 + run + land] })
  }
  return taken
}

/** Hearths first, then doors, then the rest: each on a free stretch of its wall, or of another. */
function hangOnWalls(set: Setting, items: Item[], drop: Work['drop'], moved: string[], done: Item[]): void {
  const room = set.kind === 'room'
  const range = (on: Item['on']): [number, number] => (on === 'back' ? (room ? [-set.half + 0.25, set.half - 0.25] : [-set.half * 0.9, set.half * 0.9]) : [room ? roomNear(set) - 0.2 : 4.4, set.deep - (room ? 0.25 : 1)])
  // Doors and windows keep off the corner where two houses meet.
  const joints = set.kind === 'street' ? planStreet(set, items).sides : []
  const corners = (it: Item, on: Item['on']): number[] => (['door', 'window', 'arch'].includes(it.p.part) ? joints.filter((h) => on === (h.sign < 0 ? 'left' : 'right')).map((h) => h.z0) : [])
  const order = items.filter((i) => i.on !== 'none' && !i.gone && !i.up).sort((a, b) => Number(a.own < 0) - Number(b.own < 0) || Number(!!a.tie) - Number(!!b.tie) || (FIRST[a.p.part] ?? 6) - (FIRST[b.p.part] ?? 6))
  for (const it of order) {
    if (it.on === 'left' && set.docks) it.on = 'right'
    let wish = it.on === 'back' ? it.X : it.z
    // Tied to something on a wall: the same wall, next to it.
    const to = it.tie && done.find((d) => d.p.part === it.tie!.to)
    if (to) {
      it.on = to.on
      wish = (to.span[0] + to.span[1]) / 2
    }
    const others = (['back', 'left', 'right'] as const).filter((s) => s !== it.on && !(set.docks && s === 'left') && (room || s !== 'back'))
    // The layout's own things keep to their wall; the GM's may go to another.
    const walls = it.own < 0 && it.p.part !== 'hearth' ? [it.on] : [it.on, ...others]
    const found = walls.flatMap((on) => {
      for (const width of it.p.part === 'shelf' ? [2.6, 1.8, 1.2] : [wallWidth({ ...it, on }, set)]) {
        const at = on === it.on ? wish : on === 'back' ? 0 : (range(on)[0] + range(on)[1]) / 2
        // A fireplace stands far enough off for its fire to be in the picture.
        const seen: [number, number] = [Math.max(range(on)[0], set.half * 0.92 - width / 2), range(on)[1]]
        const u = (it.p.part === 'hearth' && on !== 'back' ? freeStretch(set, { ...it, on }, width, seen, at, done) : null) ?? freeStretch(set, { ...it, on }, width, range(on), at, done, corners(it, on)) ?? freeStretch(set, { ...it, on }, width, range(on), at, done)
        if (u !== null) return [{ on, u, width }]
      }
      return []
    })[0]
    if (!found) {
      drop(it, `There was no room left on the walls for the ${say(it)} (${where(it)}), so it is left out.`)
      continue
    }
    if (found.on !== it.on && it.own >= 0) moved.push(`The ${say(it)} (${where(it)}) is on the ${found.on} wall: no room on the ${it.on} one.`)
    it.on = found.on
    it.span = [found.u - found.width / 2, found.u + found.width / 2]
    ;[it.X, it.z] = found.on === 'back' ? [found.u, set.deep] : [(found.on === 'left' ? -1 : 1) * set.half, found.u]
    done.push(it)
  }
}

/** The middle of the free stretch of wall nearest the wish, or null. */
function freeStretch(set: Setting, it: Item, width: number, [lo, hi]: [number, number], wish: number, done: Item[], corners: number[] = []): number | null {
  let best: number | null = null
  for (let u = lo + width / 2; u <= hi - width / 2 + 0.001; u += 0.12) {
    if (best !== null && Math.abs(u - wish) >= Math.abs(best - wish)) continue
    if (done.some((d) => wallClash(set, it, d, [u - width / 2 - 0.12, u + width / 2 + 0.12]))) continue
    if (corners.some((z) => Math.abs(z - u) < width / 2 + 0.2)) continue
    // A chimney breast stands out into the room and hides the wall behind it.
    if (it.on !== 'back' && done.some((d) => d.p.part === 'hearth' && d.on === it.on && u > d.z && u < d.z + 1.35 + 0.14 * d.z)) continue
    best = u
  }
  return best
}

// ---------------------------------------------------------------- on the ground

/** Big things choose first; the GM's before the layout's own; what is tied to another after that other. */
const WEIGHT: Partial<Record<Part, number>> = { building: 50, tower: 50, windmill: 60, fence: 45, crops: 5, steps: 30, altar: 20, stairs: 25, counter: 10, tree: 2 }
/** Goods and furniture that belong against a wall. */
const BY_WALL = new Set<Part>(['barrel', 'crate', 'sacks', 'chest', 'bed', 'desk', 'rack', 'statue', 'cage', 'bench', ...cityParts((q) => q.wall)])
/** Tall things that look wrong when their foot is out of sight. */
const ROOTED = new Set<Part>(['tree', 'statue', 'well', 'signpost', 'pillar', 'haystack', 'lantern', 'dummy', ...cityParts((q) => q.rooted)])
const HOUSE = new Set<Part>(['building', 'tower'])
/** Hides next to nothing, and may be half hidden itself. */
const FLATTISH = new Set<Part>(['fence', 'crops', 'flowers', 'tall-grass', 'mushrooms', 'ferns', 'grate'])

const put = (work: Work, it: Item, X: number, z: number): void => {
  ;[it.X, it.z] = [X, z]
  const b = boxOf(work.set, it)
  const r = rectOf(work.set, it, b)
  // What stands on another thing takes no ground.
  work.placed.push({ it, b: it.host ? { ...b, x1: b.x0, z1: b.z0 } : b, r })
}

/** Things on a knoll keep to its slopes; they only step aside for one another. */
function onTheHill(work: Work): void {
  const { set, placed } = work
  for (const it of work.items) {
    if (set.kind !== 'open' || !standing(it) || !((it.e ?? 0) > 0)) continue
    const X0 = it.X
    const steps = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 8, -8, 10, -10]
    const clear = (d: number, among: Placed[]): boolean => {
      const t = { ...it, X: X0 + d }
      const b = boxOf(set, t)
      return inView(rectOf(set, t, b)) > 0.6 && !among.some((q) => clash(t, b, q.it, q.b))
    }
    let free = steps.find((d) => clear(d, placed))
    // The layout's own dressing gives way when the slope is full.
    if (free === undefined && it.own < 0) it.gone = true
    else {
      if (free === undefined) {
        // So does what it set out before the GM's things.
        free = steps.find((d) => clear(d, placed.filter((q) => q.it.own >= 0))) ?? 0
        const b = boxOf(set, { ...it, X: X0 + free })
        for (const q of [...placed]) if (q.it.own < 0 && clash(it, b, q.it, q.b)) {
          q.it.gone = true
          placed.splice(placed.indexOf(q), 1)
        }
      }
      put(work, it, X0 + free, it.z)
    }
  }
}

/** The metres of ground from near to far that a depth means. */
function band(set: Setting, d: Depth): [number, number] {
  if (set.kind === 'room') {
    const from = roomNear(set) + 0.1
    // In a big room things keep to its nearer part, where they can be made out.
    const step = ((set.deep - 0.8 - from) * (set.bay ? 0.62 : 1)) / 3
    const i = d === 'front' ? 0 : d === 'middle' ? 1 : 2
    return [from + step * i, from + step * (i + 1)]
  }
  if (set.kind === 'street') return d === 'front' ? [5, 9] : d === 'middle' ? [9.5, Math.min(16, set.deep - 2)] : [Math.min(16.5, set.deep - 3), set.deep - 2]
  if (set.view) return stripOf(set, d)
  return d === 'front' ? [5.5, 9.5] : d === 'middle' ? [10, 17] : [18, 28]
}

function onTheGround(work: Work): void {
  const { set, items, placed } = work
  // Stairs go where what they lead to is.
  // A guard house by a gate has its place there.
  for (const it of items) if ((it.built || it.thick) && !it.gone) put(work, it, it.X, it.z)
  for (const it of items) if (it.flight && !it.gone) {
    const asked = where(it)
    put(work, it, it.X, it.z)
    tell(work, it, asked)
  }
  for (const it of items) if (it.long && !it.gone) put(work, it, it.X, it.z)
  inTheGap(work)
  const list = items.filter((i) => standing(i) && !inTheRow(set, i) && !hangs(set, i) && !placed.some((q) => q.it === i))
  // A tree in a street is a small one.
  if (set.kind === 'street') for (const i of list) if (i.p.part === 'tree') i.scale = Math.min(0.62, set.half * 0.14)
  // Goods go round what people use.
  const weight = new Map(list.map((i) => [i, area(boxOf(set, i)) + (WEIGHT[i.p.part] ?? 0) - (GOODS.has(i.p.part) ? 2 : 0) - (i.planted ? 99 : 0)]))
  const order = list.sort((a, b) => Number(!!a.tie || !!a.host) - Number(!!b.tie || !!b.host) || Number(a.own < 0) - Number(b.own < 0) || weight.get(b)! - weight.get(a)!)
  // What is tied waits for the thing it is tied to, as long as that is still to come.
  const queue = [...order]
  const rest: Item[] = []
  for (let waits = 0; queue.length; ) {
    const it = queue.shift()!
    if (it.tie && waits < queue.length && queue.some((q) => q.p.part === it.tie!.to && q.p !== it.p)) {
      queue.push(it)
      waits++
      continue
    }
    waits = 0
    if (it.group) together(work, [it, ...queue.splice(0).filter((q) => q.p === it.p || void rest.push(q))])
    else place(work, it)
    queue.push(...rest.splice(0))
  }
}

/** A gate stands where the road goes through the fence, or across the road. */
function inTheGap(work: Work): void {
  const { set, items, site, w, placed } = work
  const road = roadLine(set, items, site)
  if (set.kind !== 'open' || !road || road.course) return
  for (const it of items) {
    if (it.p.part !== 'farm-gate' || it.gone || it.tie || it.group || /stile/.test(it.p.style ?? '')) continue
    const fence = items.find((i) => i.p.part === 'fence' && !i.gone && i.depth === it.depth && i.side === 'centre')
    if (fence) it.turn = fence.turn = 0
    const z = fence?.z ?? it.z
    // Where there is a cliff or a bridge it looks for a spot like everything else.
    const b = boxOf(set, it, road.at(z), z)
    if (standsIn(w, it, b, 0.4) || placed.some((q) => clash(it, b, q.it, q.b))) continue
    put(work, it, road.at(z), z)
  }
}

/** One of an orchard: in its row, or not at all where something stands, or would be lost behind it. */
function inItsRow(work: Work, it: Item): void {
  const { set, w, placed, site } = work
  const b = boxOf(set, it)
  const r = rectOf(set, it, b)
  const road = roadLine(set, work.items, site)
  const hides = placed.some((q) => !q.it.planted && !q.it.long && q.it.p.part !== 'fence' && q.b.z0 > it.z && covers(it, r, q.r) / size(q.r) > 0.45)
  if (standsIn(w, it, b, 0.4) || hides || (road && Math.abs(it.X - road.at(it.z)) < road.half + 0.5) || knollHeight(site.knoll, it.X, it.z) > 0.05 || placed.some((q) => clash(it, b, q.it, q.b))) it.gone = true
  else put(work, it, it.X, it.z)
}

function place(work: Work, it: Item): void {
  if (it.planted) return inItsRow(work, it)
  // An altar or a statue on its steps goes where they go.
  if (it.host?.gone) [it.host, it.e] = [undefined, 0]
  if (it.host) return put(work, it, it.host.X, it.host.z + 0.7)
  if (it.tie && tied(work, it, it.tie)) return
  // More of the same goods join the pile that is there.
  const pile = GOODS.has(it.p.part) ? work.placed.find((q) => q.it.p === it.p && !q.it.host) : undefined
  const wish = pile ? { X: pile.it.X, z: pile.it.z } : { X: it.X, z: it.z }
  const sense = senseless(work.set, work.site, { it, b: boxOf(work.set, it) }, work.placed).find(minds)
  const spot = searchTurned(work, it, wish)
  if (!spot) return work.drop(it, `There was no free spot for the ${say(it)} (${where(it)}), so it is left out.`)
  // The layout's own dressing is not worth squeezing in, but for what makes the place what it is.
  if (it.own < 0 && spot.cost > (['counter', 'table', 'crops'].includes(it.p.part) ? 9 : 2.8)) {
    it.gone = true
    return
  }
  // Nor in a senseless one.
  if (it.own < 0 && it.p.part !== 'counter' && senseless(work.set, work.site, { it: { ...it, X: spot.X, z: spot.z }, b: boxOf(work.set, it, spot.X, spot.z) }, work.placed).some(minds)) {
    it.gone = true
    return
  }
  if (spot.side) it.side = spot.side
  const asked = where(it)
  put(work, it, spot.X, spot.z)
  tell(work, it, asked, sense && `there it ${senseText(sense, say)}`)
}

/** Tell the GM when a thing has ended up somewhere else than asked. */
function tell(work: Work, it: Item, asked: string, why = 'no free spot where you asked'): void {
  const { set } = work
  if (it.own < 0 || it.p.part === 'fence' || it.p.part === 'crops' || it.afloat || (set.docks && it.p.part === 'boat')) return
  const [side, depth] = [sideNow(set, it), depthNow(set, it)]
  if (side !== it.side || depth !== it.depth) work.moved.push(`The ${say(it)} (${asked}) stands ${side} ${depth}: ${why}.`)
}

/** Which side and depth it has ended up at; near the edge of the one asked for still counts as that one. */
function sideNow(set: Setting, it: Item): Side {
  const across = it.X / (set.kind === 'open' ? halfView(set, it.z) : Math.min(set.half, halfView(set, it.z)))
  if (it.side === 'centre') return Math.abs(across) < 0.62 ? 'centre' : across < 0 ? 'left' : 'right'
  const s = it.side === 'left' ? -1 : 1
  return across * s > 0.18 ? it.side : across * s > -0.3 ? 'centre' : s < 0 ? 'right' : 'left'
}
function depthNow(set: Setting, it: Item): Depth {
  const slack = set.kind === 'room' ? 1.3 : 3
  const [a, b] = band(set, it.depth)
  if (it.z > a - slack && it.z < b + slack) return it.depth
  return (['front', 'middle', 'back'] as const).find((d) => it.z < band(set, d)[1]) ?? 'back'
}

interface Spot {
  X: number
  z: number
  cost: number
  /** For a bar that had to go to another side of the room. */
  side?: Side
}

/** The best free spot; where it is crowded, a thing that would fit better flat-on to us (or end-on) is turned that way. */
function searchTurned(work: Work, it: Item, wish: { X: number; z: number }): Spot | null {
  const spot = search(work, it, wish)
  const way = TURNING[it.p.part]
  if ((spot && spot.cost < 2) || !way || way === 'round' || way === 'still' || it.turn !== undefined || it.group || (way === 'long' && alongWall(work.set, it))) return spot
  let best = spot
  let turn: number | undefined
  for (const t of [0, way === 'loose' || way === 'goes' || way === 'box' ? Math.PI / 2 : 0.3]) {
    it.turn = t + 0.08 * (it.spin?.[0] ?? 0)
    const other = search(work, it, wish)
    if (other && other.cost < (best?.cost ?? Infinity) - 0.25) [best, turn] = [other, it.turn]
  }
  it.turn = turn
  return best
}

/** The best free spot near the wish: first in the part of the picture asked for, then wider and wider. */
function search(work: Work, it: Item, wish: { X: number; z: number }): Spot | null {
  const { set, r, w } = work
  const room = set.kind === 'room'
  const k = it.p.part
  const along = alongWall(set, it)
  const sign = it.side === 'left' ? -1 : 1
  const tall = set.kind === 'open' && greatOf(it.p.style) ? closest(it.p) : 0
  const [near, far] = tall > 24 ? [tall, tall + 4] : band(set, it.depth)
  const ends: [number, number] = [band(set, 'front')[0], room ? set.deep - 0.4 : band(set, 'back')[1]]
  const across: Record<number, [number, number]> = it.side === 'centre' ? { 0: [-0.42, 0.42], 1: [-0.6, 0.6], 2: [-0.6, 0.6], 3: [-1, 1] } : { 0: [0.3, 1], 1: [0.3, 1], 2: [0.1, 1], 3: [-1, 1] }
  let best: Spot | null = null
  if (it.afloat && set.kind === 'open') {
    // A boat goes to the best spot on the water, wherever that runs.
    const spots = w.waters.flatMap((q): [number, number][] => q.course?.pts ?? Array.from({ length: 60 }, () => {
      const z = Math.max(5, q.z0 + r() * (Math.min(q.z1, 30) - q.z0))
      return [halfView(set, z) * (r() * 1.7 - 0.85), z]
    }))
    for (const [X, z] of [[wish.X, wish.z], ...spots]) {
      const cost = price(work, it, X, z, wish)
      if (cost !== null && (!best || cost < best.cost)) best = { X, z, cost }
    }
    return best
  }
  for (let tier = 0; tier < 4; tier++) {
    const [z0, z1] = tier === 0 ? [near, far] : tier === 1 ? [near - (room ? 1.2 : 2.5), far + (room ? 1.4 : 4)] : ends
    for (let i = 0; i < (tier ? 160 : 90); i++) {
      const first = tier === 0 && i === 0
      const z = first ? wish.z : Math.max(room ? roomNear(set) - 0.1 : 5, z0 + r() * (z1 - z0))
      let X = wish.X
      if (along) X = sign * (set.half - (k === 'bed' ? 1.08 : k === 'bench' ? 0.35 : 0.75))
      else if (set.docks && k === 'boat') X = first ? wish.X : -set.half - 1 - r() * 9
      else if (!first && k !== 'fence') {
        const e = room ? Math.min(set.half - 0.3, halfView(set, z) * 0.86) : set.kind === 'street' ? set.half - 0.3 : halfView(set, z) * 0.88
        const [a, b] = across[tier]
        X = e * (a + r() * (b - a)) * (it.side === 'left' ? -1 : 1)
      }
      const cost = price(work, it, X, z, wish)
      if (cost !== null && (!best || cost < best.cost)) best = { X, z, cost }
    }
    if (tier < 2) for (const [X, z] of goodSpots(set, it, work.placed, Math.max(room ? roomNear(set) - 0.1 : 5, z0), z1)) {
      const cost = price(work, it, X, z, wish)
      if (cost !== null && (!best || cost < best.cost)) best = { X, z, cost }
    }
    // Good enough here; a poor spot is only taken when there is no better one further off.
    // Half behind another tree on the side asked for is better than on the wrong side.
    if (best && best.cost < (k === 'tree' ? [2.4, 3.2, 7, Infinity] : [2.4, 2.8, 3.6, Infinity])[tier]) return best
  }
  if (best || k !== 'counter' || it.side === 'centre') return best
  // The bar goes on the other side of the room, or across it.
  for (const side of [it.side === 'left' ? 'right' : 'left', 'centre'] as const)
    for (let i = 0; i < 30; i++) {
      const z = set.deep * 0.62 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / 5
      const X = side === 'centre' ? 0 : (side === 'left' ? -1 : 1) * (set.half - 0.75)
      if (z > roomNear(set) && z < set.deep - 0.5 && price(work, { ...it, side }, X, z, { X, z }) !== null) return { X, z, cost: 1, side }
    }
  return null
}

/** How near a building may stand in open land without its top leaving the picture. */
function closest(p: CardPart): number {
  const great = greatOf(p.style)
  if (great) return Math.max(13, great.high / 0.6)
  return isHoly(p) ? 21 : p.part === 'gatehouse' ? 17.5 : p.part === 'gateway' ? 11 : 0
}

/** How good a spot is (0 is just as asked), or null when it can't stand there. */
function price(work: Work, it: Item, X: number, z: number, wish: { X: number; z: number }): number | null {
  const { set, w, placed } = work
  const room = set.kind === 'room'
  const k = it.p.part
  const t = { ...it, X, z }
  const b = boxOf(set, t)
  if (standsIn(w, t, b) || placed.some((q) => clash(t, b, q.it, q.b))) return null
  if (set.kind === 'open' && z < closest(it.p)) return null
  const at = rectOf(set, t, b)
  const seen = inView(at)
  if (seen < 0.75 && k !== 'fence' && k !== 'crops' && k !== 'boat') return null
  let c = (Math.abs(X - wish.X) / halfView(set, z)) * 3 + Math.abs(z - wish.z) / (room ? 4 : 9) + (1 - seen) * 3
  // Not in front of other things, nor behind them.
  for (const q of placed) {
    const nearer = at.z < q.r.z
    const [front, back] = nearer ? [t, q.it] : [q.it, t]
    const behind = nearer ? q.r : at
    const o = back.p.part === 'tree' ? covers(front, nearer ? at : q.r, behind) : overlap(at, q.r)
    if (!o) continue
    const tree = k === 'tree' || q.it.p.part === 'tree'
    const kin = q.it.p === it.p
    c += (o / size(behind)) * (kin ? 1.2 : tree && HOUSE.has(back.p.part) ? 8 : tree ? 3.2 : 2.6) * (FLATTISH.has(front.p.part) || FLATTISH.has(back.p.part) ? 0.15 : 1)
    // What belongs to the gate at the far end is small enough as it is.
    if (back.built) c += (o / size(behind)) * (it.own < 0 ? 40 : 14)
    // As good as gone: only when there is nothing else for it.
    if (o / size(behind) > 0.6 && !FLATTISH.has(front.p.part)) c += 2.5
    if (kin) continue
    // Nothing grows out of something else: the foot of a tall thing stays in sight, and so does a house's door.
    if (ROOTED.has(back.p.part)) {
      const mid = (behind.x0 + behind.x1) / 2
      const [fw, fh] = [(behind.x1 - behind.x0) * 0.14, (behind.y1 - behind.y0) * 0.2]
      if (covers(front, nearer ? at : q.r, { ...behind, x0: mid - fw, x1: mid + fw, y0: behind.y1 - fh }) > 0.6 * fw * fh) c += 2.6
    }
    if (HOUSE.has(back.p.part) && front.p.part !== 'fence') {
      const door = doorRect(set, back)
      // A tree hides a door with its trunk, not with its crown.
      const f = nearer ? at : q.r
      const stem = front.p.part === 'tree' ? { ...f, x0: (f.x0 + f.x1) / 2 - (f.x1 - f.x0) * 0.08, x1: (f.x0 + f.x1) / 2 + (f.x1 - f.x0) * 0.08 } : f
      c += (overlap(stem, door) / size(door)) * 5
    }
  }
  c += senseCost(set, work.site, { it: t, b }, placed)
  // Nor behind a bridge.
  const br = set.kind !== 'room' && work.items.find((i) => i.p.part === 'bridge' && !i.gone && i.bridge)
  if (br) {
    const o = behindBridge(set, br, at)
    c += o * 3 + (o > 0.55 ? 2.5 : 0)
  }
  const low = b.h < 1.3 ? 0.6 : 1
  for (const q of work.hung) c += (overlap(at, q.r) / size(q.r)) * (q.it.p.part === 'hearth' ? (k === 'counter' ? 8 : 4) : q.it.p.part === 'hallway' && q.it.own >= 0 ? 5 : q.it.p.part === 'door' || q.it.p.part === 'arch' || q.it.p.part === 'hallway' ? 2.2 : 1.4) * low
  if (room) {
    for (const h of w.hearths) if (shared(b, hearthBox(set, h, 1.1)) > 0) c += GOODS.has(k) ? 5 : 1.2
    if (BY_WALL.has(k) && !alongWall(set, it)) c += Math.min(3, b.x0 + set.half, set.half - b.x1, set.deep - b.z1) * (it.side === 'centre' ? 0.25 : 0.55)
  }
  // A doorway stays clear, unless there is nowhere else or the GM blocks it on purpose.
  if (!mayBlock(it)) {
    if (work.site.doorways?.some((d) => shared(b, d) > 0)) c += 8
    // Nor does anything hide a street's door, but for those far off; in a yard they all count.
    // What runs along the street hides more than its near end does.
    const all = b.z1 - b.z0 > 2 * (b.x1 - b.x0) ? rectAlong(set, b) : at
    if (set.kind === 'street') for (const d of work.doors) if (at.z < d.z && (d.z < 14 || set.yard || (set.end === 'gate' && d.z > set.deep - 2))) c += (overlap(all, d) / size(d)) * (it.own < 0 && d.z > set.deep - 2 ? 40 : 4.5 * (b.h < 1.3 ? 0.8 : 1))
  }
  // Goods along a street stand by the houses, out of the way.
  if (set.kind === 'street' && it.side !== 'centre' && BY_WALL.has(k)) c += Math.max(0, set.half - Math.abs(X) - 1.1) * 0.8
  // A fence may cross a river, but does not run along in it.
  if (k === 'fence') {
    const bits = b.parts ?? [b]
    for (const q of w.waters) if (q.course) c += (bits.filter((o) => nearCourse(q.course!, o, q.course!.half)).length / bits.length) * 4
  }
  if (w.road && set.kind === 'open' && (w.way ? nearCourse(w.way, b) : Math.abs(X - 0.4) < 1.6 + (b.x1 - b.x0) / 2) && !['cart', 'signpost', 'fence', 'gatehouse', 'gateway'].includes(k)) c += 1.5
  // A bench is drawn up to a table, and things of a kind keep together.
  const nearest = (list: Placed[], dz = 0): number => Math.min(...list.map((q) => Math.hypot(q.it.X - X, q.it.z - dz - z)))
  const tables = k === 'bench' && !alongWall(set, it) ? placed.filter((q) => q.it.p.part === 'table') : []
  if (tables.length) c += nearest(tables, 0.85) * 0.6
  const kin = placed.filter((q) => q.it.p === it.p)
  if (kin.length && !it.group && k !== 'pillar' && k !== 'tent' && k !== 'table') c += k === 'tree' ? Math.abs(nearest(kin) - 4) * 0.08 : nearest(kin) * (room ? 0.4 : 0.25)
  return c
}

// ---------------------------------------------------------------- several together

/** Where each of n things stands from the middle of their row or ring. `rows` of them run along the view, not across it. */
function shape(it: Item, n: number, wide: number, least: number, away: boolean): [number, number][] {
  if (it.group === 'ring') {
    const R = Math.max(least, (n * wide * 1.7) / (2 * Math.PI), wide * 1.4)
    return Array.from({ length: n }, (_, i): [number, number] => [Math.cos((i / n) * 2 * Math.PI + 0.4) * R, Math.sin((i / n) * 2 * Math.PI + 0.4) * R])
  }
  const step = Math.max(wide * 1.5, n > 1 ? least / (n - 1) : 0)
  return Array.from({ length: n }, (_, i): [number, number] => (away ? [0, (i - (n - 1) / 2) * step * 1.3] : [(i - (n - 1) / 2) * step, 0]))
}

/** How one of a row is turned: all much alike; what blocks a road stands square across it. */
function inRow(first: Item, it: Item, across: boolean): number {
  const [all, own] = [first.spin?.[0] ?? 0, it.spin?.[1] ?? 0]
  return across ? own * 0.1 : all * 0.45 + own * 0.12
}

/** What things are turned toward, when it is this near (metres). */
const LOOKS: Partial<Record<Part, [to: Part[], near: number]>> = { chair: [['table', 'desk', 'workbench', 'campfire', 'stage'], 2.4], bench: [['campfire', 'stage', 'table'], 3.6], tent: [['campfire'], 7], seating: [['campfire'], 3] }

/** Chairs are drawn up to a table, tents and benches face the fire: unless the GM turned them, or there is no room to. */
function drawnUp(work: Work): void {
  const { set, w, placed } = work
  for (const q of placed) {
    const it = q.it
    const looks = LOOKS[it.p.part]
    if (!looks || it.turn !== undefined || it.host || it.fall || (set.kind === 'room' && alongWall(set, it) && it.p.part === 'bench')) continue
    const far = (o: Placed): number => Math.hypot((o.b.x0 + o.b.x1 - q.b.x0 - q.b.x1) / 2, (o.b.z0 + o.b.z1 - q.b.z0 - q.b.z1) / 2)
    const to = placed.filter((o) => looks[0].includes(o.it.p.part) && !o.it.host && far(o) < looks[1]).sort((a, b) => far(a) - far(b))[0]
    if (!to) continue
    // A bench runs along its table.
    const turn = it.p.part === 'bench' && to.it.p.part === 'table' ? turnOf(set, to.it) : toward(it.p, (to.b.x0 + to.b.x1 - q.b.x0 - q.b.x1) / 2, (to.b.z0 + to.b.z1 - q.b.z0 - q.b.z1) / 2)
    const t = { ...it, turn: turn + 0.12 * (it.spin?.[0] ?? 0) }
    const b = boxOf(set, t)
    if (standsIn(w, t, b) || placed.some((o) => o !== q && !o.it.host && clash(t, b, o.it, o.b))) continue
    it.turn = t.turn
    ;[q.b, q.r] = [b, rectOf(set, it, b)]
  }
}

/** A row, a ring or a scattering of one part, in its spot, on or across the road, or round something. */
function together(work: Work, all: Item[]): void {
  const { set, r, moved } = work
  const it = all[0]
  const n = all.length
  const asked = where(it)
  const tie = it.tie
  // On a cart or a table each finds its own place, and what has no room there stands beside it.
  if (tie?.how === 'on' && tie.to !== 'road') {
    for (const m of all) {
      if (tied(work, m, tie)) continue
      m.tie = undefined
      place(work, m)
    }
    return
  }
  const foot = boxOf(set, it, 0, 0)
  const wide = it.p.part === 'tree' ? 3 : foot.x1 - foot.x0
  const [near, far] = band(set, it.depth)
  const least = Math.max(set.kind === 'room' ? roomNear(set) - 0.1 : 5, near)
  const road = tie?.to === 'road' && (tie.how === 'on' || tie.how === 'across') ? roadLine(set, work.items, work.site) : null
  const host = tie && !road ? work.items.filter((i) => i.p.part === tie.to && i.p !== it.p && !i.gone && !i.fort).map((h) => groundOf(work, h)).find((b) => b) : null
  if (tie && !road && !host) moved.push(`There is no ${tie.to} in the picture to put the ${say(it)} ${tie.how}, so it stands ${asked}.`)
  const wish = { X: it.X, z: it.z }
  /** What standing here costs, with nothing for being off the wish. */
  const at = (m: Item, X: number, z: number): number | null => (z < least - 1.5 ? null : price(work, m, X, z, { X, z }))
  /** A spot in the part of the picture asked for, wider with every step of `t`. */
  const pick = (t: number): [number, number] => {
    if (host) {
      const [mx, mz] = [(host.x0 + host.x1) / 2, (host.z0 + host.z1) / 2]
      const [hx, hz] = [(host.x1 - host.x0) / 2, (host.z1 - host.z0) / 2]
      const a = tie!.how === 'behind' ? r() * Math.PI : tie!.how === 'in front of' ? -r() * Math.PI : tie!.how === 'beside' ? (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.8 : r() * 2 * Math.PI
      const off = wide / 2 + 0.25 + r() * (0.6 + t * 3)
      return [mx + Math.cos(a) * (hx + off), mz + Math.sin(a) * (hz + off)]
    }
    const z = Math.max(least, near + r() * (far - near) + (r() - 0.5) * t * 6)
    if (road?.course) {
      const seen = road.course.pts.filter(([X, zz]) => zz > least - 1 && zz < 22 && Math.abs(X) < halfView(set, zz) * 0.9)
      const [X, zz] = seen[Math.floor(r() * seen.length)] ?? [0, z]
      return [X, zz]
    }
    if (road) return [road.at(z) + (r() - 0.5) * 2 * Math.max(0, road.half - wide / 2), z]
    const e = set.kind === 'open' ? halfView(set, z) * 0.88 : Math.min(set.half - 0.4, halfView(set, z) * 0.86)
    return [it.side === 'centre' ? (r() - 0.5) * 2 * e * (0.4 + t * 0.5) : (it.side === 'left' ? -1 : 1) * e * (0.28 - t * 0.2 + r() * (0.72 + t * 0.2)), z]
  }
  if (it.group !== 'scattered') {
    const across = tie?.how === 'across'
    const round = tie?.how === 'around' && host
    const span = round ? Math.max(host.x1 - host.x0, host.z1 - host.z0) / 2 + wide / 2 + 0.35 : across && road ? Math.min(road.half * 2, 6) - wide * 0.6 : it.group === 'ring' ? 0.9 : 0
    // Goods in a row at one side stand along its wall, and leave the way free.
    const lined = !tie && it.side !== 'centre' && set.kind !== 'open' && !(set.docks && it.side === 'left') && GOODS.has(it.p.part) && it.group === 'row'
    for (const tight of lined ? [0.62, 0.56] : [1, 0.8, 0.68]) {
      const places = shape(it, n, wide * tight, lined ? 0 : span, lined || (!!road && !across))
      // In a ring they face its middle; in a row they all look much the same way.
      const way = TURNING[it.p.part]
      if (way && way !== 'round' && !it.p.facing) for (const [i, [dx, dz]] of places.entries()) all[i].turn = it.group === 'ring' ? toward(it.p, -dx, -dz) : inRow(it, all[i], !!across)
      let best: { spots: [number, number][]; cost: number } | null = null
      for (let i = 0; i < 160; i++) {
        let [X, z] = i ? pick(i / 160) : [wish.X, wish.z]
        // Further along the wall when the doors leave no room for it here.
        if (lined && i > 60) z = Math.max(least, near - 3 + r() * (far - near + 8))
        if (lined) X = Math.sign(it.X) * (set.half - 0.18 - wide / 2)
        // Which way the road runs just there.
        let [ax, az] = [0, 1]
        if (road?.course) {
          const { pts } = road.course
          const j = pts.reduce((a, p, m) => (Math.hypot(p[0] - X, p[1] - z) < Math.hypot(pts[a][0] - X, pts[a][1] - z) ? m : a), 0)
          const [p, q] = [pts[Math.max(0, j - 1)], pts[Math.min(pts.length - 1, j + 1)]]
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
          ;[X, z] = pts[j]
          ;[ax, az] = q[1] < p[1] ? [(p[0] - q[0]) / l, (p[1] - q[1]) / l] : [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
        } else if (road) X = road.at(z)
        if (round) [X, z] = [(host.x0 + host.x1) / 2, (host.z0 + host.z1) / 2]
        const spots = places.map(([dx, dz]): [number, number] => road?.course ? [X + dx * az + dz * ax, z - dx * ax + dz * az] : [(road && !across && it.group === 'row' ? road.at(z + dz) : X + dx) + (r() - 0.5) * wide * 0.12, z + dz + (r() - 0.5) * wide * 0.16])
        let cost = round || host ? 0 : (Math.abs(X - wish.X) / halfView(set, z)) * (road ? 0 : 2) + Math.abs(z - wish.z) / 5
        for (const [q, [x, zz]] of spots.entries()) {
          // A row of goods is no use where one of them is in the way: then a pile it is.
          const c = lined && senseless(set, work.site, { it: { ...all[q], X: x, z: zz }, b: boxOf(set, all[q], x, zz) }, work.placed).some(minds) ? null : at(all[q], x, zz)
          cost = c === null ? Infinity : cost + c / n
          if (cost === Infinity) break
        }
        if (cost < (best?.cost ?? Infinity)) best = { spots, cost }
      }
      if (!best) continue
      best.spots.forEach(([X, z], i) => put(work, all[i], X, z))
      if (!road && !host) tell(work, { ...it, X: best.spots.reduce((s, [X]) => s + X, 0) / n, z: best.spots.reduce((s, [, z]) => s + z, 0) / n }, asked)
      return
    }
    if (!it.p.facing) for (const m of all) m.turn = undefined
    if (GOODS.has(it.p.part) && !tie && it.group === 'row' && set.kind !== 'open') {
      moved.push(`There was no room for a row of ${n} (${say(it)}, ${asked}), so they stand close together.`)
      for (const m of all) {
        m.group = undefined
        place(work, m)
      }
      return
    }
    moved.push(`There was no room for a ${it.group} of ${n} (${say(it)}, ${asked}), so they stand scattered.`)
  }
  for (const m of all) {
    let best: Spot | null = null
    for (let i = 0; i < 90; i++) {
      const [X, z] = pick(i / 90)
      const c = at(m, X, z)
      // Not in a clump.
      const crowd = work.placed.filter((q) => q.it.p === it.p && Math.hypot(q.it.X - X, q.it.z - z) < wide * 2.2).length
      const cost = c === null ? null : c + crowd * 0.7 + (i / 90) * 0.5
      if (cost !== null && (!best || cost < best.cost)) best = { X, z, cost }
    }
    if (best) put(work, m, best.X, best.z)
    else work.drop(m, `There was no free spot for every ${say(it)} (${asked}): some are left out.`)
  }
}

/** The ground plants grow round: a thing's own, a pond, or the near bank of wider water. Null for what has none. */
function aroundIt(set: Setting, it: Item): Box | null {
  if (standing(it)) return boxOf(set, it)
  if (!it.body) return null
  if (it.body.kind === 'pond') return { x0: it.X - 4, x1: it.X + 4, z0: it.z - 1.9, z1: it.z + 1.9, h: 0 }
  if (it.body.course) return stretch(set, it.body.course, it.side, 1.2)
  const half = halfView(set, it.body.z0)
  return { x0: -half, x1: half, z0: it.body.z0 - 0.9, z1: it.body.z0, h: 0 }
}

/** The stretch of a river or a road that shows best on one side of the picture, and some ground on both sides of it. */
function stretch(set: Setting, { pts, half }: Course, side: Side, more: number): Box {
  const wish = { left: -0.5, centre: 0, right: 0.5 }[side]
  const off = ([X, z]: [number, number]): number => Math.abs(X / halfView(set, z) - wish) * 8 + Math.abs(z - 10)
  const [X, z] = pts.reduce((a, b) => (off(b) < off(a) ? b : a))
  const r = half + more
  return { x0: X - r, x1: X + r, z0: Math.max(4, z - r), z1: z + r, h: 0 }
}

/** Where each clump of plants grows in the part of the picture asked for: off the water and the road, and round what stands there. */
export function grow(set: Setting, items: Item[], site: Site, r: () => number): void {
  const w = worldOf(set, items, site)
  const things = items.filter((i) => standing(i) && !inTheRow(set, i) && !i.host).map((i) => boxOf(set, i))
  const road = set.kind === 'open' ? roadLine(set, items, site) : null
  for (const it of items) {
    if (!it.spots) continue
    const p = it.p
    const many = /thin|sparse|few/.test(p.style ?? '') ? 0.4 : /thick|dense|lush/.test(p.style ?? '') ? 2.1 : 1
    const kind = { flowers: 26, 'tall-grass': 34, mushrooms: 14, ferns: 15, bushes: 6 }[p.part as string] ?? 20
    const host = it.tie && items.find((i) => i.p.part === it.tie!.to && !i.gone)
    const about = host && aroundIt(set, host)
    // Beside something that isn't there: only where that would have been.
    const [side, depth] = it.tie ? [it.side, it.depth] : [p.side, p.depth]
    const n = Math.round(kind * many * (about ? 0.6 : side ? 1 : 2.2) * (depth || about ? 1 : 2))
    const [near, far] = depth || about ? band(set, it.depth) : [band(set, 'front')[0], band(set, 'back')[1]]
    const gap = { bushes: 1.5, ferns: 0.7 }[p.part as string] ?? 0.25
    for (let i = 0, tries = 0; i < Math.min(110, n) && tries < n * 12; tries++) {
      // More of them toward us, where they can be seen.
      let z = Math.max(4.9, near + r() ** 1.4 * (far - near))
      const e = set.kind === 'open' ? halfView(set, z) * 1.02 : Math.min(set.half - 0.3, halfView(set, z))
      let X = e * (side === 'left' ? -0.12 - r() * 0.88 : side === 'right' ? 0.12 + r() * 0.88 : side === 'centre' ? (r() - 0.5) * 0.9 : (r() - 0.5) * 2)
      if (about) [X, z] = [about.x0 - 1.4 + r() * (about.x1 - about.x0 + 2.8), about.z0 - 1.1 + r() * (about.z1 - about.z0 + 1.6)]
      const here = { x0: X, x1: X, z0: z, z1: z }
      if (road && onLane(road, here, 0.3 + gap / 3)) continue
      // Along a river that runs its own way, not all over the ground about it.
      if (about && host?.body?.course && !nearCourse(host.body.course, here, host.body.course.half + 1.7)) continue
      if (it.spots.some(([x, zz]) => Math.hypot(x - X, zz - z) < gap)) continue
      const b: Box = { x0: X - 0.25, x1: X + 0.25, z0: z - 0.2, z1: z + 0.2, h: 0.5 }
      const one: Item = { ...it, p: { part: 'signpost' }, spots: undefined, X, z }
      if (things.some((o) => shared(b, o) > 0) || standsIn(w, one, b)) continue
      it.spots.push([X, z])
      i++
    }
  }
}

// ---------------------------------------------------------------- one thing with another

/** Put a thing on, beside, behind or in front of the one the GM named. False when that can't be done. */
function tied(work: Work, it: Item, tie: Tie): boolean {
  const { set, moved } = work
  const hosts = work.items.filter((i) => i.p.part === tie.to && i.p !== it.p && !i.gone && !i.fort)
  const alike = (h: Item): number => (h.own < 0 ? 4 : 0) + (h.side === it.side ? 0 : 2) + (h.depth === it.depth ? 0 : 1)
  hosts.sort((a, b) => alike(a) - alike(b))
  const gate = tie.to === 'gatehouse' && set.kind === 'street' && set.end === 'gate'
  if (!hosts.length && !gate && !((tie.to === 'wall' || tie.to === 'gatehouse') && work.site.fort)) {
    moved.push(`There is no ${tie.to} in the picture to put the ${say(it)} ${tie.how}, so it stands ${where(it)}.`)
    return false
  }
  let how: Tie['how'] = tie.how === 'around' ? 'beside' : tie.how
  if (how === 'on' || how === 'across') {
    if (hosts.some((h) => putOn(work, it, h))) return true
    moved.push(TOPS[tie.to] ? `There was no room left on the ${say(hosts[0])}, so the ${say(it)} stands beside it.` : `Nothing can stand on the ${hosts[0] ? say(hosts[0]) : tie.to}, so the ${say(it)} stands beside it.`)
    how = 'beside'
  }
  for (const h of hosts.length ? hosts : [null]) {
    const at = groundOf(work, h, it)
    if (!at) continue
    const spot = nextTo(work, it, at, how, h && h.on !== 'back' ? h.on : 'none')
    if (!spot) continue
    if (it.side !== 'centre' && alongWall(set, it)) it.side = 'centre'
    put(work, it, spot.X, spot.z)
    return true
  }
  moved.push(`There was no room ${how} the ${tie.to} for the ${say(it)}, so it stands on its own.`)
  return false
}

/** The ground of whatever a thing can be next to: a thing, a fireplace or door on a wall, water, a road, a fort. */
function groundOf(work: Work, h: Item | null, it: { side: Side } = h ?? { side: 'centre' }): Box | null {
  const { set, w, site } = work
  if (!h && set.end === 'gate' && set.kind === 'street') return { x0: -1.8, x1: 1.8, z0: set.deep - 0.6, z1: set.deep, h: 0 }
  if (!h) return w.solid.length && site.fort ? w.solid[w.solid.length - 1].box : null
  const there = work.placed.find((q) => q.it === h)
  if (there) return there.b
  if (h.p.part === 'hearth' && h.on !== 'none') return hearthBox(set, h)
  if (h.on === 'back') return { x0: h.span[0], x1: h.span[1], z0: set.deep - 0.1, z1: set.deep, h: 0 }
  // A street door has its step.
  const out = set.kind === 'street' && h.p.part === 'door' ? 0.45 : 0.1
  if (h.on !== 'none') return { x0: h.X - out, x1: h.X + out, z0: h.span[0], z1: h.span[1], h: 0 }
  if (h.host) return work.placed.find((q) => q.it === h.host)?.b ?? null
  if (h.body?.course) return stretch(set, h.body.course, it.side, 1.3)
  if (h.p.part === 'water') return { x0: h.X - 1, x1: h.X + 1, z0: (h.body?.z0 ?? h.z - 2) - 1.1, z1: Math.min(40, h.body?.z1 ?? h.z + 4) + 1.4, h: 0 }
  if (h.course) return stretch(set, h.course, it.side, 0.2)
  if (h.p.part === 'road') return { x0: -1.3, x1: 2.1, z0: 7, z1: 14, h: 0 }
  if (h.p.part === 'rug' || h.p.part === 'candle') return { x0: h.X - 1, x1: h.X + 1, z0: h.z - 0.6, z1: h.z + 0.6, h: 0 }
  // By a bridge: at the foot of it, the end nearer us.
  if (h.p.part === 'bridge') {
    const e = -Math.sign(Math.sin(h.turn ?? 0) || 1) * ((h.bridge?.long ?? 8) + 0.4)
    const [X, z] = [h.X + e * Math.cos(h.turn ?? 0), h.z + e * Math.sin(h.turn ?? 0)]
    return { x0: X - 1.9, x1: X + 1.9, z0: Math.max(4, z - 1), z1: Math.max(4, z - 1) + 2, h: 0 }
  }
  return null
}

/** The best free spot next to a piece of ground. */
function nextTo(work: Work, it: Item, at: Box, how: Exclude<Tie['how'], 'on' | 'across' | 'around'>, on: Item['on'] = 'none'): Spot | null {
  const { set, r } = work
  const loose: Item = { ...it, side: alongWall(set, it) ? 'centre' : it.side }
  const me = boxOf(set, loose, 0, 0)
  const mid = (at.x0 + at.x1) / 2
  const gap = it.p.part === 'tree' ? 2.4 : 0.15
  let best: Spot | null = null
  for (let i = 0; i < 140; i++) {
    const off = gap + r() * r() * 1.8
    let [X, z] = [0, 0]
    if (how === 'beside') {
      // The side toward the middle of the picture, when both are free.
      const left = i % 2 === 0
      X = left ? at.x0 - off - me.x1 : at.x1 + off - me.x0
      z = at.z0 - me.z0 + r() * Math.max(0.4, Math.min(3, at.z1 - at.z0))
    } else if (how === 'in front of' && on !== 'none') {
      // Before a door in a side wall is toward the middle.
      X = on === 'left' ? at.x1 + off - me.x0 : at.x0 - off - me.x1
      z = at.z0 + r() * (at.z1 - at.z0) - (me.z0 + me.z1) / 2
    } else {
      X = mid + (r() - 0.5) * Math.max(1.2, Math.min(9, at.x1 - at.x0))
      z = how === 'behind' ? at.z1 + off - me.z0 : at.z0 - off - me.z1
    }
    if (z < (set.kind === 'room' ? 3.2 : 4)) continue
    const cost = price(work, loose, X, z, { X: how === 'beside' || on !== 'none' ? X : mid, z })
    const total = cost === null ? null : cost + off * 0.8 + (how === 'beside' ? Math.abs(X) * 0.02 : 0)
    if (total !== null && (!best || total < best.cost)) best = { X, z, cost: total }
  }
  // Behind a house a thing may well be hidden: the GM asked for it.
  return best && best.cost < (how === 'behind' ? 14 : 7) ? best : null
}

/** Set a thing down on another's top, beside what is already there. False when there is no room. */
function putOn(work: Work, it: Item, h: Item): boolean {
  const top = topOf(h)
  if (!top || h.host?.p.part === h.p.part) return false
  const { set } = work
  if (h.fall) return false
  const wideOf = (i: Item): number => (i.p.part === 'candle' ? 0.12 : footOf(set, i)[1] - footOf(set, i)[0])
  const wide = wideOf(it)
  const on = work.items.filter((i) => i.host === h && i !== it)
  const used = on.reduce((n, i) => n + wideOf(i) + 0.05, 0)
  // A little may stick out over the edge, no more.
  if (used + wide > top[1] * 2 + (on.length ? 0 : 0.21)) {
    // As many sacks as there is room for, when the GM didn't say how many.
    if (it.p.part !== 'sacks' || it.p.count || it.pile === 1) return false
    const whole = it.pile
    it.pile = 1
    if (putOn(work, it, h)) return true
    it.pile = whole
    return false
  }
  it.host = h
  it.e = (h.e ?? 0) + top[0]
  it.side = h.side
  // In the middle of the top, however deep both are, and along it as the thing is turned.
  const turn = turnOf(set, h)
  const at = (i: Item, u: number): [number, number] => [h.X + Math.cos(turn) * u, h.z + midOf(set, h) + Math.sin(turn) * u - (i.p.part === 'candle' ? 0 : midOf(set, i))]
  // From the left end of the top to the right; a lone thing stands in the middle.
  put(work, it, ...at(it, it.p.part === 'candle' ? top[1] * [-0.55, 0.55, 0, -0.85, 0.85, 0.28][on.length % 6] * (top[1] < 0.5 ? 0 : 1) : 0))
  // Loaded evenly, one beside the other: all of it moves up when one more comes on.
  if (it.p.part !== 'candle') {
    const load = work.placed.filter((q) => q.it.host === h && q.it.p.part !== 'candle')
    let u = -(load.reduce((n, q) => n + wideOf(q.it), 0) + 0.05 * (load.length - 1)) / 2
    for (const q of load) {
      const [a, b] = footOf(set, q.it)
      ;[q.it.X, q.it.z] = at(q.it, u - a)
      u += b - a + 0.05
      q.r = rectOf(set, q.it, boxOf(set, q.it))
    }
  }
  return true
}

// ---------------------------------------------------------------- lights

/** Lamps hang where they are in front of no window, shelf or other lamp. */
function hangLamps(work: Work): void {
  const { set, r } = work
  const lamps: Item[] = []
  for (const it of work.items) {
    if (it.gone || !hangs(set, it)) continue
    const wish = { X: it.X, z: it.z }
    let best: Spot | null = null
    for (let i = 0; i < 80; i++) {
      const z = i ? Math.min(set.deep - 0.8, Math.max(4, wish.z + (r() - 0.5) * 4)) : wish.z
      const X = i ? Math.max(-set.half + 0.6, Math.min(set.half - 0.6, wish.X + (r() - 0.5) * 5)) : wish.X
      const at = lampRect(set, X, z)
      let cost = Math.abs(X - wish.X) * 0.25 + Math.abs(z - wish.z) * 0.2
      for (const q of work.hung) if (q.it.p.part !== 'hearth') cost += (overlap(at, q.r) / size(at)) * 3
      for (const q of work.placed) cost += (overlap(at, q.r) / size(at)) * 2
      for (const l of lamps) if (Math.hypot(l.X - X, l.z - z) < 2) cost += 2
      if (!best || cost < best.cost) best = { X, z, cost }
    }
    ;[it.X, it.z] = [best!.X, best!.z]
    lamps.push(it)
  }
}

/** Candles stand on what they are said to, else on the nearest table or chest, else on an iron stand. */
function candles(work: Work): void {
  const { items } = work
  for (const it of items) {
    if (it.p.part !== 'candle' || it.gone) continue
    const by = (parts: Part[]): Item[] => items.filter((h) => parts.includes(h.p.part) && !h.gone && !h.fort).sort((a, b) => Math.hypot(a.X - it.X, a.z - it.z) - Math.hypot(b.X - it.X, b.z - it.z))
    const named = it.tie ? by([it.tie.to]) : []
    if ([...named, ...by(['table', 'counter', 'altar', 'desk']), ...by(['chest', 'barrel', 'crate'])].some((h) => putOn(work, it, h))) continue
    it.stand = true
    const near = named[0] && groundOf(work, named[0])
    const spot = near ? nextTo(work, it, near, 'beside') : search(work, it, { X: it.X, z: it.z })
    if (spot) put(work, it, spot.X, spot.z)
  }
}
