import { bareTree, scree } from './cardCommon'
import { FIERY, debris, loneChimney, smokeOf } from './cardDamage'
import { CLOTHS, K, P, clamp, f, flat, inkW, line, mix, poly, raw, shade, tint, type Ctx, type Pt } from './cardDraw'
import { along, blaze, burn, embers, groundFire, type Char, type Lick } from './cardFire'
import { smoke } from './cardFort'
import type { Build } from './cardFurniture'
import { crack, splinters, type Harm } from './cardHarm'
import { fireOf } from './cardYard'
import { ruinWall } from './cardScenery'
import { NEAR_BUILDS, stallDye } from './cardGreat'
import { solid, under, type P3, type Solid } from './cardSolid'
import { footOf, midOf } from './cardSpace'
import { planted } from './cardTrees'
import { turnOf, turnedFoot } from './cardTurn'
import { harmedLine } from './cardWreck'
import { deck, kindOf, sizeOf } from './cardWays'
import { treeStyle, type Item, type Setting } from './cardTypes'
import { hashSeed, type CardPart, type Damage } from './places'

/**
 * Damaged versions of every common thing (2026-12-26), and what lies about where fire or war has been: heaps of rubble and
 * wreckage, open fires, lone chimneys, pieces of wall, craters, the leavings of a battle. A thing drawn by its own builder is
 * broken piece by piece (cardHarm.ts); a tall one may be broken off short; one that is destroyed is a heap with enough
 * of it left to say what it was. Buildings: cardDamage.ts.
 */

type Part = CardPart['part']
type Stuff = 'wood' | 'stone' | 'cloth' | 'straw' | 'iron'
const STUFF: Partial<Record<Part, Stuff>> = {}
for (const [stuff, parts] of [
  ['stone', ['well', 'fountain', 'statue', 'pillar', 'altar', 'grave', 'milestone', 'sundial', 'shrine', 'bollard', 'pottery', 'oven', 'kiln', 'gatehouse', 'stone', 'rocks', 'portal', 'throne', 'forge', 'steps', 'hearth', 'crystal', 'overpass', 'gateway', 'pavilion', 'guardian']],
  ['cloth', ['tent', 'banner', 'awning', 'sacks', 'rug', 'bunting', 'washing-line']],
  ['straw', ['haystack', 'sheaves', 'beehive', 'crops', 'scarecrow']],
  ['iron', ['brazier', 'anvil', 'anchor', 'candelabra', 'cage', 'cauldron', 'bell', 'armour-stand', 'grate', 'incense']]
] as [Stuff, Part[]][]) for (const k of parts) STUFF[k] = stuff
export const stuffOf = (p: Part): Stuff => STUFF[p] ?? 'wood'

const MUCH: Record<Damage, number> = { burning: 0.16, burnt: 0.42, 'burnt-long-ago': 0.55, damaged: 0.5, destroyed: 0.9, ruined: 0.5 }
export const charOf = (is: Damage | undefined): Char | undefined => (is === 'burning' ? 'singed' : is === 'burnt' ? 'black' : is === 'burnt-long-ago' ? 'faded' : is === 'ruined' ? 'aged' : undefined)

const NEARS_IN = new Set(Object.keys(NEAR_BUILDS) as Part[])

/** A hut of dry stones is a barn of its own sort. */
const isHut = (it: Item): boolean => it.p.part === 'barn' && /^hut$|stone/i.test(it.p.style ?? '')

/** How a thing in the round is broken, or nothing when it is whole. */
export function harmFor(it: Item, r: () => number): Harm | undefined {
  if (!it.harm || NOT.has(it.p.part)) return undefined
  const is = it.harm
  const roll = r()
  return {
    r,
    much: MUCH[is],
    stone: ['stone', 'iron'].includes(stuffOf(it.p.part)) || isHut(it),
    soft: stuffOf(it.p.part) === 'straw',
    roof: is === 'burning' ? 'holes' : is === 'damaged' ? (roll < 0.75 ? 'holes' : 'bare') : roll < 0.4 ? 'holes' : 'bare',
    wood: FIERY.has(is) ? '#231b17' : is === 'burnt-long-ago' ? '#514a44' : '#7a5a3a',
    dark: '#17120f',
    burnt: is !== 'damaged' && is !== 'ruined',
    empty: is !== 'burning'
  }
}
/** These have looks of their own when harmed, or none. */
const NOT = new Set<Part>(['building', 'tower', 'fire', 'rubble', 'wreckage', 'chimney', 'broken-wall', 'crater', 'battle-remains', 'pet', 'wall', 'bridge'])

/** Tall things that break off short: between which parts of their height, how often, and what is left lying. */
const SNAPS: Partial<Record<Part, [low: number, high: number, chance: number]>> = {
  statue: [0.5, 0.8, 0.85], pillar: [0.3, 0.72, 0.85], lantern: [0.35, 0.6, 0.55], signpost: [0.4, 0.62, 0.5], grave: [0.5, 0.8, 0.6], gatehouse: [0.7, 0.88, 0.95], milestone: [0.5, 0.75, 0.6], dovecote: [0.4, 0.55, 0.5], scarecrow: [0.5, 0.7, 0.5], bollard: [0.5, 0.75, 0.6],
  shrine: [0.6, 0.8, 0.5], banner: [0.45, 0.7, 0.4], haystack: [0.45, 0.7, 0.7], kiln: [0.55, 0.8, 0.5], portal: [0.45, 0.65, 0.5], oven: [0.6, 0.85, 0.5]
}
/** Broken down so far that it throws no shadow of its old shape. */
export const isLow = (it: Item): boolean => (it.harm === 'destroyed' && !STAYS.has(it.p.part)) || (it.p.part === 'tree' && !!it.harm && !['burning', 'ruined'].includes(it.harm))
/** As big as houses. */
const BIG = new Set<Part>(['windmill', 'barn', 'watermill', 'guard-house', 'gatehouse'])
/** What is quite destroyed is no more than a heap; these keep their shape even so. */
const STAYS = new Set<Part>(['anvil', 'anchor', 'grate', 'rug', 'stone', 'rocks', 'rubbish', 'statue', 'pillar', 'fountain', 'well', 'steps', 'stairs', 'bridge', 'fence', 'crops', 'pen', 'flowers', 'tall-grass', 'mushrooms', 'ferns', 'bushes', 'tree', 'candle', 'brazier', 'cage', 'cauldron', 'hearth'])

/** Everything drawn since `from` loses what is above a ragged line at height `v` over (X, z). */
export function breakOff(c: Ctx, from: number, X: number, z: number, wide: number, v: number, jag: number, r: () => number, steps = false): Pt[] {
  const body = c.out.splice(from).join('')
  const n = steps ? 17 : 9
  // Splintered wood is jagged; walls break off in steps, a stone at a time.
  const lift = Array.from({ length: 9 }, (_, i) => (steps ? (r() * 2 - 1) * (i % 3 ? 1 : 0.4) : (i % 2 ? 1 : -1) * (0.3 + r() * 0.7)))
  const edge = Array.from({ length: n + 1 }, (_, i): Pt => P(c, X - wide + (2 * wide * (steps ? Math.ceil(i / 2) : i)) / (steps ? 9 : n), v + (lift[steps ? Math.floor(i / 2) : i] ?? 0) * jag, z))
  const id = `cut${c.id}${hashSeed(edge.map((p) => p.map(f).join()).join()).toString(36)}`
  const [x0, x1] = [edge[0][0] - 400, edge[n][0] + 400]
  raw(c, `<mask id="${id}" maskUnits="userSpaceOnUse" x="${f(x0)}" y="-300" width="${f(x1 - x0)}" height="1000"><rect x="${f(x0)}" y="-300" width="${f(x1 - x0)}" height="1000" fill="#fff"/><path d="M${f(x0)},-300 L${f(x0)},${f(edge[0][1])} L${edge.map((p) => p.map(f).join(',')).join(' L')} L${f(x1)},${f(edge[n][1])} L${f(x1)},-300 Z" fill="#000"/></mask><g mask="url(#${id})">${body}</g>`)
  return edge
}

/** What stands on legs or posts may have lost one: it leans, and its low end goes no further than the ground. */
const LEGGED = new Set<Part>(['table', 'chair', 'bench', 'bed', 'desk', 'stall', 'workbench', 'shelf', 'rack', 'notice-board', 'lectern', 'stage', 'gallows', 'pillory', 'signpost', 'lantern', 'crane', 'scarecrow', 'dummy', 'loom', 'hay-rack', 'drying-rack', 'grave', 'milestone', 'hitching-post', 'shrine', 'beehive', 'dovecote', 'armour-stand', 'pergola', 'pump', 'tent', 'cart', 'crate', 'barrel', 'pillar', 'statue'])
function lean(c: Ctx, from: number, X: number, z: number, wide: number, front: number, deg: number): void {
  const body = c.out.splice(from).join('')
  const way = Math.sign(deg)
  const [px, py] = P(c, X - way * wide * 0.9, 0, z)
  const y = P(c, X, 0, Math.max(1, z + front))[1]
  const id = `low${c.id}${hashSeed(`${f(px)},${f(y)},${f(deg * 10)}`).toString(36)}`
  // Seen from above, what is further back meets the ground further up: the line runs through both feet.
  raw(c, `<clipPath id="${id}"><rect x="${f(px - 600)}" y="-400" width="1200" height="${f(y + 400 + 1)}"/></clipPath><g clip-path="url(#${id})"><g transform="rotate(${deg.toFixed(1)} ${f(px)} ${f(py)})">${body}</g></g>`)
}

/** Draw a thing the way it is after what happened to it. `near` is the half of it that comes after its load. */
export function drawHarmed(c: Ctx, set: Setting, it: Item, draw: () => void, near = false): void {
  const is = it.harm!
  const { part } = it.p
  if (part === 'bridge') {
    const [from, char] = [c.out.length, charOf(is)]
    draw()
    if (char) burn(c, from, char)
    return
  }
  if (NOT.has(part)) return draw()
  if (it.strung) return harmedLine(c, set, it, draw)
  const [X, z] = [it.X, it.z + midOf(set, it)]
  const [a, b, n, d, h] = turnedFoot(sized(set, it), turnOf(set, it), it.fall)
  const wide = Math.min(4, (b - a) / 2)
  const r = c.r
  const char = charOf(is)
  const from = c.out.length
  const heap = is === 'destroyed' && !STAYS.has(part)
  if ((it.afloat || (set.docks && part === 'boat' && it.X < -set.half)) && is !== 'burning') {
    // On the water it lists, and one that is destroyed has all but gone down.
    draw()
    if (is === 'destroyed' || is === 'ruined') sink(c, from, X, z, is === 'destroyed' ? 19 + r() * 9 : 7, is === 'destroyed' ? 0.55 : 0.12, r() < 0.5 ? -1 : 1)
    if (char) burn(c, from, char)
    return
  }
  if (heap) {
    if (near) return
    if (BIG.has(part) || (part !== 'boat' && h > 3.6 && wide > 1.5)) return greatHeap(c, set, it, wide, h)
    const [ha, hb, hn, hd] = sized(set, it)
    under(c, X, z, turnOf(set, it), [ha, hb, hn, hd])
    const S = solid(c, X, z, turnOf(set, it))
    remains(S, r, it, sized(set, it), char)
    S.done()
    return
  }
  const lamps = c.lights.length
  if (part === 'tree') {
    harmedTree(c, it, draw)
    return
  }
  draw()
  if (is !== 'burning' && it.p.lit !== true) c.lights.length = lamps
  const snap = SNAPS[part]
  if (!near && snap && is !== 'burning' && !it.fall && !(set.kind === 'room' && (part === 'pillar' || part === 'lantern')) && r() < snap[2] * (is === 'destroyed' ? 1.3 : 1)) {
    const v = h * (snap[0] + r() * (snap[1] - snap[0])) * (is === 'destroyed' ? 0.7 : 1)
    const stone = stuffOf(part) === 'stone'
    breakOff(c, from, X, z, wide + 0.4, v, h > 4 && part !== 'pillar' ? h * 0.07 : stone ? Math.min(0.14, h * 0.05) : 0.1, r, part === 'gatehouse' || part === 'kiln' || part === 'oven' || part === 'portal')
    if (char) burn(c, from, char)
    // What broke off lies beside it.
    const way = X > 0.5 ? -1 : 1
    const fallen = c.out.length
    const S = solid(c, X + way * (wide * 0.7 + 0.55), z - 0.35 - r() * 0.3, (r() - 0.5) * 0.9)
    if (part === 'statue') fallenHead(S, r, it.p.color ?? '#a8a294')
    else if (part === 'haystack') straw(S, r, 0.9, 0.6, 0.35)
    else if (part === 'pillar' && set.kind === 'open' && it.p.style !== 'column') for (const [u, t] of [[-0.35, 0.3], [0.5, -0.5]]) S.part([u, 0, 0], t, (Q) => Q.box(-0.36, 0.36, 0, 0.42 + r() * 0.1, -0.24, 0.24, it.p.color ?? '#8f8a80'))
    else if (part === 'grave') S.box(-0.3, 0.32, 0.01, 0.13, -0.26, 0.24, it.p.color ?? '#a8a294')
    else if (stone && part !== 'pillar' && part !== 'bollard') for (const [u, t] of [[-0.2, 0.5], [0.35, -0.3]]) S.part([u * Math.max(1, wide), 0, 0], t, (Q) => Q.box(-0.24, 0.24, 0, 0.24 + r() * 0.12, -0.17, 0.17, shade(it.p.color ?? '#a8a294', 0.95 + r() * 0.1)))
    else if (stone) drums(S, r, it.p.color ?? '#a8a294', Math.min(0.42, Math.max(0.14, wide * 0.55)), part === 'pillar' ? 2 : 1)
    else S.beam([-0.6 * Math.min(1, h / 2.5) - 0.2, 0.09, 0], [0.6 * Math.min(1.4, h / 2.5) + 0.1, 0.14, 0.2], 0.12, it.p.color ?? '#4a3626')
    S.done()
    if (char) burn(c, fallen, char)
  } else {
    // The two halves of a thing with something in it lean alike or not at all.
    const deg = !it.fall && !NEARS_IN.has(part) && LEGGED.has(part) && is !== 'burning' && r() < 0.6 ? (r() < 0.5 ? -1 : 1) * Math.min(3 + r() * 5, 7 / Math.max(0.6, wide)) * (stuffOf(part) === 'stone' ? 0.6 : wide < 0.5 ? 1.5 : 1) : 0
    if (deg) lean(c, from, X, z, wide, n, deg)
    if (char) burn(c, from, char)
  }
  if (near) return
  const small = Math.min(1.3, wide)
  if (is === 'ruined') tufts(c, r, X, z + n, small)
  if (is === 'damaged' || is === 'destroyed' || is === 'ruined') bits(c, r, X, z + n - 0.15, small, stuffOf(part), it.p.color, is === 'destroyed' ? 9 : 4)
  else if (is !== 'burning' && stuffOf(part) !== 'stone') {
    const [x, y] = P(c, X, 0.02, z + n)
    raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(small * 1.1 * K(c, z))}" ry="${f(small * 0.16 * K(c, z))}" fill="#120e0c" opacity="${is === 'burnt' ? 0.4 : 0.18}"/>`)
    if (is === 'burnt' && r() < 0.6) embers(c, ...P(c, X, h * 0.2, z + n), small * 0.7 * K(c, z), Math.min(0.4, h * 0.2) * K(c, z), 7, 0.3)
  }
  if (is === 'burnt' && set.kind !== 'room' && h > 0.9 && r() < 0.35) smoke(c, X, h * 0.6, z + (d - n) / 4, smokeOf(is, 0.28, r))
}
/** Its ground and height, before it is turned. */
const sized = (set: Setting, it: Item): [number, number, number, number, number] => {
  const [a, b, n, d, h] = footOf(set, it)
  return [a, b, (n - d) / 2, (d - n) / 2, h]
}

/** A bridge burns all along its way, one of stone only where carts and barrels were left on it. */
function bridgeFire(c: Ctx, set: Setting, it: Item): void {
  const stone = kindOf(it) === 'stone'
  const top = deck(it)
  const { long } = sizeOf(it)
  const S = solid(c, it.X, it.z, turnOf(set, it))
  for (const [i, t] of (stone ? [-0.45, 0.3] : [-0.8, -0.45, -0.12, 0.2, 0.52, 0.82]).entries()) {
    const u = (t + (c.r() - 0.5) * 0.14) * long
    const [k, high] = [S.k([u, 1, 0]), 0.9 + c.r() * 1.3]
    blaze(c, along(c, S.at([u - 0.8, top(u - 0.8), 0]), S.at([u + 0.8, top(u + 0.8), 0]), high * k, high * 0.55 * k), { glow: 0.9 })
    const [X, , z] = S.world([u, 0, 0])
    if (i % 2) smoke(c, X, top(u) + 1.4, z, smokeOf('burning', 0.8, c.r))
  }
}

/** The flames on a thing that burns, over all the rest of it. */
export function flamesOn(c: Ctx, set: Setting, it: Item): void {
  if (it.harm === 'burning' && it.p.part === 'bridge') return bridgeFire(c, set, it)
  if (it.harm !== 'burning' || NOT.has(it.p.part) || it.strung || it.p.part === 'tree' || stuffOf(it.p.part) === 'iron') return
  const [X, z] = [it.X, it.z + midOf(set, it)]
  const [a, b, n, , h0] = turnedFoot(sized(set, it), turnOf(set, it), it.fall)
  const stone = stuffOf(it.p.part) === 'stone'
  if (stone) return
  const h = it.p.part === 'boat' ? 1 : Math.min(h0, BIG.has(it.p.part) ? 8 : 4.5)
  const k = K(c, z)
  const col = fireOf(it.p.style, undefined)
  const [w, up] = [(b - a) * 0.42, it.e ?? 0]
  const high = clamp(Math.min(h * 0.75 + 0.45, w * 2.2 + 0.35), 0.5, 2.6)
  // Little fires all over it, a few great ones above, each from its own spot.
  const n2 = Math.round(clamp(3 + w * 3.2 + h * 1.2, 4, h > 5 ? 17 : 11))
  const licks: Lick[] = Array.from({ length: n2 }, (_, i): Lick => {
    const t = ((i + 0.5 + (c.r() - 0.5) * 0.7) / n2) * 2 - 1
    const tall = i % 3 !== 2
    const v = tall ? h * (0.42 + c.r() * 0.3) : h * c.r() * 0.3
    const size = high * (tall ? 0.55 + c.r() * 0.55 : 0.3 + c.r() * 0.25) * (1 - t * t * 0.35)
    const [x, y] = P(c, X + t * w * (tall ? 0.95 : 1.1), up + v, z + (tall ? 0 : n * 0.8))
    return [x, y, size * (0.5 + c.r() * 0.16) * k, size * k]
  })
  blaze(c, licks.sort((p, q) => p[1] - q[1]), { col, glow: 1 })
  if (set.kind !== 'room' && h > 0.8 && c.r() < 0.5) smoke(c, X, up + h * 0.6 + high * 0.8, z, smokeOf('burning', clamp(w * 0.6, 0.3, 0.9), c.r))
}

// ---------------------------------------------------------------- trees

function harmedTree(c: Ctx, it: Item, draw: () => void): void {
  const { r } = c
  const is = it.harm!
  const [X, z, k] = [it.X, it.z, K(c, it.z)]
  const size = it.scale ?? 1
  if (is === 'ruined' && r() < 0.45) return draw()
  if (is === 'burning') {
    const from = c.out.length
    draw()
    burn(c, from, 'singed')
    // The fire has its crown: great tongues from a curve through its middle to over its top, small ones on the boughs below.
    const own = planted(it.p)?.q
    const { height: H, kind } = it.grown ?? { height: 7 * size, kind: 'round' }
    const pine = kind === 'pine'
    const reach = own ? own.reach * size : H * (pine ? 0.24 : 0.3)
    const at = (u: number, v: number, high: number, slim: number): Lick => {
      const [x, y] = P(c, X + u * reach, v * H, z)
      return [x, y, high * H * slim * (0.85 + r() * 0.3) * k, high * H * k]
    }
    const n = pine ? 5 : 7
    const tall = Array.from({ length: n }, (_, i): Lick => {
      const u = ((i + 0.5 + (r() - 0.5) * 0.6) / n) * 2 - 1
      // Round heads burn all over; a pine burns to a point.
      return pine ? at(u * 0.72, 0.36 + r() * 0.08, (0.62 - Math.abs(u) * 0.42) * (0.8 + r() * 0.3), 0.36) : at(u * 0.9, 0.5 + u * u * 0.1 + r() * 0.05, (0.46 - u * u * 0.22) * (0.65 + r() * 0.5), 0.42)
    })
    const small = Array.from({ length: 5 }, (_, i): Lick => at((((i + 0.5) / 5) * 2 - 1 + (r() - 0.5) * 0.25) * (pine ? 0.95 : 0.8), (pine ? 0.2 : 0.4) + r() * 0.08, 0.07 + r() * 0.11, 0.55))
    const licks = [...tall, ...small]
    blaze(c, licks.sort((p, q) => p[1] - q[1]))
    smoke(c, X, H * 0.8, z, smokeOf(is, 0.9, r))
    return
  }
  const burnt = is === 'burnt' || is === 'burnt-long-ago'
  if (is === 'ruined') return void bareTree(c, X, z, (planted(it.p)?.q.high ?? 5.6 + r() * 2) * size, '#7d7468', undefined)
  const bark = is === 'burnt' ? '#1f1916' : is === 'burnt-long-ago' ? '#57504a' : (it.p.color2 ?? '#5a3f28')
  if (burnt && r() < 0.75) {
    const H = Math.min(planted(it.p)?.q.high ?? 9, 5.4 + r() * 2.4) * size
    bareTree(c, X, z, H, bark, undefined)
    if (is === 'burnt') {
      const [x, y] = P(c, X, 0.9, z)
      embers(c, x, y, 0.13 * k, 0.8 * k, 8, 0.3)
      raw(c, `<ellipse cx="${f(x)}" cy="${f(P(c, X, 0, z)[1])}" rx="${f(1.5 * k)}" ry="${f(0.26 * k)}" fill="#120e0c" opacity="0.4"/>`)
    }
    return
  }
  // Snapped: a splintered stump, and the rest of it lying there.
  const S = solid(c, X, z, r() < 0.5 ? 0.3 : -0.35)
  const way = X > 0 ? -1 : 1
  const [th, v] = [0.27 * size, (0.7 + r() * 1.3) * size]
  const harm: Harm = { r, much: 0.4, stone: false, roof: 'whole', wood: bark, dark: '#17120f', burnt, empty: true }
  S.layer = 1
  const pine = treeStyle(it.p).kind === 'pine' || (!treeStyle(it.p).kind && r() < 0.5)
  const leaf = it.p.color ?? (pine ? '#3e5e3a' : '#5e7e38')
  const long = (4.6 + r() * 1.6) * size
  S.add([way * 1.9, 0.3, 0.2], () => {
    const tip: P3 = [way * long, 0.45, 0.35]
    const on = (t: number): P3 => [way * (0.25 + (long - 0.25) * t), v * 0.8 + (0.45 - v * 0.8) * t, 0.05 + 0.3 * t]
    // The far half of its crown, the trunk, then the near half.
    const crown = (near: boolean): void => {
      if (burnt) return
      for (let i = 0; i < 15; i++) {
        const t = 0.36 + (i / 14) * 0.66
        const [u, , w] = on(Math.min(1, t))
        const s = (pine ? 1.15 * (1.12 - t) + 0.2 : 0.95 - Math.abs(t - 0.7) * 1.1) * size
        const [x, y] = S.at([u + (r() - 0.5) * 0.35, near ? s * 0.28 : s * (0.75 + r() * 0.3), w])
        const q = s * S.k([u, 0, w])
        const n = 9
        const rim = Array.from({ length: n * 2 }, (_, j): Pt => {
          const a = (j / (n * 2)) * 6.283
          const m = (j % 2 ? 0.72 : 1) * (0.85 + r() * 0.3)
          return [x + Math.cos(a) * q * 0.72 * m, y + Math.sin(a) * q * (near ? 0.46 : 0.55) * m]
        })
        poly(c, rim, tint(c, shade(leaf, (near ? 1.02 : 0.8) + r() * 0.16), z), z, { sw: 0.6 })
      }
    }
    crown(false)
    S.tubeNow([way * 0.25, v * 0.8, 0.05], tip, th * 0.92, th * 0.3, bark, { staves: 6 })
    for (let i = 0; i < 9; i++) {
      const p = on(0.34 + i * 0.075)
      S.beamNow(p, [p[0] + way * (0.5 + r() * 0.8) * size, Math.max(0.05, p[1] + [1.1, 0.4, -0.2][i % 3] * (0.7 + r() * 0.5) * size), p[2] + ((i % 3) - 1) * 0.5], 0.1, bark, 0.6)
    }
    crown(true)
  })
  S.layer = 0
  S.post(0, 0, 0, v, th, bark, { staves: 6 })
  S.add([0, v, -0.01], () => {
    for (let i = 0; i < 5; i++) splinters(S, harm, [(i / 4 - 0.5) * th * 1.5, v - 0.05, -0.02], [(i / 4 - 0.5) * th * 1.5, v + 1, 0], 0.17, bark)
  }, 2)
  S.done()
}

// ---------------------------------------------------------------- heaps

/** A stone with a lit top and a dark side. */
const lump = (S: Solid, r: () => number, p: P3, s: number, col: string): void =>
  S.put(p, (k) => {
    const [w, h] = [s * (0.85 + r() * 0.4), s * (0.6 + r() * 0.3)]
    const top = (r() - 0.5) * w * 0.5
    k.shape([[-w, 0], [-w * 0.92, h * 0.55], [top - w * 0.35, h], [top + w * 0.4, h * 0.95], [w * 0.95, h * 0.45], [w * 0.85, 0]], col, 0.7)
    k.dark([[w * 0.2, h * 0.5], [top + w * 0.4, h * 0.95], [w * 0.95, h * 0.45], [w * 0.85, 0], [w * 0.3, 0]], 0.2)
  })
/** A cut block, lying any way. */
const block = (S: Solid, r: () => number, [u, v, w]: P3, s: number, col: string): void => S.part([u, v, w], r() * 3, (Q) => Q.boxNow(-s, s, 0, s * 0.8, -s * 0.6, s * 0.6, col, { thin: 0.6 }))

interface Mix {
  stone?: number
  brick?: number
  beams?: number
  planks?: number
  tiles?: number
  col?: string
  wood?: string
}
/** A heap `hu` by `hw` metres to each side and `high` in its middle, of whatever it is a mix of. */
export function pile(S: Solid, r: () => number, hu: number, hw: number, high: number, m: Mix): void {
  const top = (u: number, w: number): number => high * Math.max(0, 1 - (u / hu) ** 2 - (w / hw) ** 2)
  const spot = (): [number, number] => {
    const [t, q] = [r() * 6.283, Math.sqrt(r())]
    return [Math.cos(t) * q * hu, Math.sin(t) * q * hw]
  }
  const area = Math.min(9, hu * hw * 4)
  const { col = '#a09684', wood = '#74553a' } = m
  // The body of the heap, so that nothing in it hangs in the air.
  if (high > 0.25 && (m.stone || m.brick)) {
    S.layer = 0
    S.put([0, 0, 0], (k) => {
      const n = 16
      k.shape([...Array.from({ length: n + 1 }, (_, i): Pt => [(i / (n / 2) - 1) * hu * 0.92, top((i / (n / 2) - 1) * hu * 0.92, 0) * (0.8 + r() * 0.2)]), [hu * 0.6, -hw * 0.12], [-hu * 0.6, -hw * 0.12]], shade(mix(col, '#5a5046', 0.45), 0.78), 0.8)
    })
  }
  S.layer = 1
  const rows: [number | undefined, (u: number, w: number, v: number) => void][] = [
    [m.stone, (u, w, v) => (r() < 0.7 ? lump(S, r, [u, v * 0.86, w], 0.12 + r() * 0.17, shade(col, 0.82 + r() * 0.34)) : block(S, r, [u, v * 0.8, w], 0.13 + r() * 0.1, shade(col, 0.9 + r() * 0.2)))],
    [m.brick, (u, w, v) => block(S, r, [u, v * 0.86, w], 0.11 + r() * 0.05, shade(m.col ?? '#9c5746', 0.8 + r() * 0.35))],
    [m.tiles, (u, w, v) => S.part([u, v + 0.03, w], r() * 3, (Q) => Q.sheetNow([[-0.15, 0, -0.1], [0.15, 0.03, -0.1], [0.15, 0.07, 0.1], [-0.15, 0.02, 0.1]], shade('#a5523a', 0.8 + r() * 0.35), 0.5))],
    [m.planks, (u, w, v) => {
      const [t, l] = [r() * 3.14, 0.25 + r() * Math.min(0.55, hu * 0.7)]
      S.beam([u - Math.cos(t) * l, Math.max(0.05, v + (r() - 0.6) * 0.3), w - Math.sin(t) * l * 0.7], [u + Math.cos(t) * l, Math.max(0.05, v + r() * 0.35), w + Math.sin(t) * l * 0.7], 0.1 + r() * 0.06, shade(wood, 0.8 + r() * 0.45), 0.6)
    }],
    [m.beams, (u, w, v) => {
      const [t, l] = [(r() - 0.5) * 2.2 + (r() < 0.5 ? 3.14 : 0), 0.6 + r() * Math.min(1.3, hu)]
      const a: P3 = [u * 0.6 - Math.cos(t) * l * 0.5, 0.06, w * 0.5 - Math.sin(t) * l * 0.4]
      const b: P3 = [u * 0.6 + Math.cos(t) * l * 0.8, v + 0.25 + r() * 0.7 * Math.min(1.2, high + 0.3), w * 0.5 + Math.sin(t) * l * 0.5]
      S.beam(a, b, 0.15 + r() * 0.08, shade(wood, 0.8 + r() * 0.35), 0.7)
      splintersAt(S, r, b, a, 0.15, wood)
    }]
  ]
  for (const [much, one] of rows) {
    if (!much) continue
    const n = Math.round(Math.min(26, much * area * 2.6 + 2))
    for (let i = 0; i < n; i++) {
      const [u, w] = spot()
      one(u, w, top(u, w))
    }
  }
}
const splintersAt = (S: Solid, r: () => number, m: P3, from: P3, thick: number, col: string): void =>
  S.add(m, () => splinters(S, { r, much: 0.5, stone: false, roof: 'whole', wood: col, dark: '#17120f', burnt: true, empty: true }, m, [2 * m[0] - from[0], 2 * m[1] - from[1], 2 * m[2] - from[2]], thick, col))

/** Grass that has grown up round something nobody has moved in years. */
function tufts(c: Ctx, r: () => number, X: number, z: number, half: number): void {
  if (c.snow) return
  for (let i = 0; i < 4 + half * 3; i++) {
    const [x, y] = P(c, X + (r() * 2 - 1) * (half + 0.15), 0, Math.max(1.4, z - 0.08 - r() * 0.15))
    const k = K(c, z)
    const h = (0.14 + r() * 0.26) * k
    const d = [-1, -0.45, 0.1, 0.55, 1].map((s) => `M${f(x + s * 0.05 * k)},${f(y)} Q${f(x + s * 0.07 * k)},${f(y - h * 0.6)} ${f(x + s * (0.12 + r() * 0.08) * k)},${f(y - h * (1 - Math.abs(s) * 0.3))}`).join(' ')
    raw(c, `<path d="${d}" fill="none" stroke="${tint(c, i % 2 ? '#5f7a34' : '#7c9244', z)}" stroke-width="${f(Math.max(0.7, 0.028 * k))}" stroke-linecap="round"/>`)
  }
}

/** A boat that is going down: over on one side, and `deep` metres of it under water. */
function sink(c: Ctx, from: number, X: number, z: number, deg: number, deep: number, way: number): void {
  const body = c.out.splice(from).join('')
  const [x, y] = P(c, X, 0, z)
  const k = K(c, z)
  const id = `sea${c.id}${hashSeed(`${f(x)},${f(y)}`).toString(36)}`
  raw(c, `<clipPath id="${id}"><rect x="${f(x - 700)}" y="-400" width="1400" height="${f(y + 400 + 0.05 * k)}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(0 ${f(deep * k)}) rotate(${f(way * deg)} ${f(x)} ${f(y)})">${body}</g></g>`)
  for (const q of [1, 1.5]) raw(c, `<path d="M${f(x - 2.1 * q * k)},${f(y + 0.08 * q * k)} q${f(1.05 * q * k)},${f(0.12 * k)} ${f(2.1 * q * k)},0 t${f(2.1 * q * k)},0" fill="none" stroke="#dce8ee" stroke-width="${f(Math.max(0.7, 0.05 * k))}" opacity="0.55"/>`)
}

/** What is left of a barn, a mill or a gatehouse: one of its corners, and all the rest on the ground. */
function greatHeap(c: Ctx, set: Setting, it: Item, wide: number, h: number): void {
  const { r } = c
  const hut = isHut(it)
  const timber = (it.p.part === 'barn' && !hut) || it.p.part === 'scaffold' || it.p.part === 'crane' || it.p.part === 'pergola'
  const [X, z] = [it.X, it.z + midOf(set, it)]
  const wall = it.p.color ?? (timber ? '#8a6238' : it.p.part === 'gatehouse' || hut ? '#a59e90' : '#c4b698')
  const S = solid(c, X, z, 0)
  under(c, X, z, 0, [-wide, wide, -1.4, 1.4])
  S.layer = -1
  if (timber) {
    // Posts that still stand, a beam between two of them.
    const posts = [-0.9, -0.35, 0.3, 0.85].map((t): P3 => [t * wide, Math.min(h * 0.7, 3.4) * (0.45 + r() * 0.55), 1.1])
    for (const p of posts) S.beam([p[0], 0, p[2]], [p[0] + (r() - 0.5) * 0.4, p[1], p[2]], 0.26, shade(wall, 0.72))
    S.beam([posts[0][0], posts[0][1] * 0.9, 1.05], [posts[1][0], posts[1][1] * 0.9, 1.05], 0.22, shade(wall, 0.8))
  } else {
    const long = wide * 1.5
    S.add([0, 1, 1.2], () => ruinWall(c, { at: (u, v, b) => S.at([u - wide * 0.85, v, 1.2 + (b ? 0.5 : 0)]), long, high: Math.min(h * 0.6, 4.4), z: z + 1.2, wall, stone: true, low: [0.2, 1] }))
  }
  S.layer = 0
  pile(S, r, wide * 0.95, 1.5, clamp(h * 0.24, 0.8, 1.7), timber ? { planks: 1.3, beams: 0.8, wood: wall } : { stone: 1.4, beams: 0.35, tiles: 0.3, col: wall })
  S.done()
  if (it.p.part === 'windmill') {
    // Two of its sails, come down with it.
    const T = solid(c, X, z - 1.7, 0)
    for (const [u, v, long, up] of [[-0.6, 0.1, 5, 2.3], [2.2, 0.1, -3.6, 0.5]]) {
      const at = (t: number, q: number): P3 => [u + long * t, v + up * t + q * 0.75, 0.5 * t - q * 0.4]
      T.beam(at(0, 0), at(1, 0), 0.17, '#6a4426')
      T.sheet([at(0.12, 0.05), at(0.55, 0.05), at(0.46, 0.5), at(0.52, 0.75), at(0.3, 1), at(0.12, 1)], '#d9ccab', 0.7)
      for (const q of [0.5, 1]) T.line([at(0.1, q), at(0.95, q)], '#6e5234', 0.05)
      for (let i = 1; i < 10; i++) if (i % 4) T.line([at(i / 10, 0), at(i / 10, 1)], '#6e5234', 0.05)
    }
    T.done()
  }
  debris(c, [-0.8, -0.2, 0.3, 0.85].map((t): [number, number] => [X + t * wide, z - 1.5 - r() * 0.4]), { col: timber ? '#8e887c' : wall, much: 1.2 })
}

/** A few splinters, stones or rags lying before something broken. */
function bits(c: Ctx, r: () => number, X: number, z: number, half: number, stuff: Stuff, col: string | undefined, n: number): void {
  const S = solid(c, X, Math.max(1.5, z), 0)
  for (let i = 0; i < n; i++) {
    const [u, w] = [(r() * 2 - 1) * (half + 0.3), -r() * 0.4]
    if (stuff === 'stone') lump(S, r, [u, 0, w], 0.06 + r() * 0.1, shade(col ?? '#a09684', 0.85 + r() * 0.3))
    else if (stuff === 'cloth') S.sheet([[u - 0.18, 0.02, w], [u + 0.16, 0.05, w - 0.05], [u + 0.22, 0.02, w + 0.16], [u - 0.1, 0.09, w + 0.14]], shade(col ?? '#c8b48c', 0.8 + r() * 0.3), 0.5)
    else if (stuff === 'straw') S.line([[u - 0.16, 0.02, w], [u, 0.06, w], [u + 0.17, 0.02, w + 0.08]], shade('#cfae5c', 0.85 + r() * 0.3), 0.025)
    else if (stuff === 'wood') {
      const t = r() * 3
      S.beam([u - Math.cos(t) * 0.18, 0.03, w - Math.sin(t) * 0.12], [u + Math.cos(t) * 0.2, 0.05, w + Math.sin(t) * 0.12], 0.05 + r() * 0.05, shade(col ?? '#8a6238', 0.85 + r() * 0.4), 0.5)
    }
  }
  S.done()
}

/** Straw thrown about: a low heap and the stalks that stick out of it. */
function straw(S: Solid, r: () => number, hu: number, hw: number, high: number): void {
  const col = '#c9a955'
  S.add([0, 0, 0.1], () => {
    const n = 16
    S.sheetNow([...Array.from({ length: n + 1 }, (_, i): P3 => [(i / n) * 2 * hu - hu, high * (1 - (i / (n / 2) - 1) ** 2) * (0.75 + r() * 0.35) + 0.02, 0]), [hu * 0.7, 0, -hw * 0.6], [-hu * 0.7, 0, -hw * 0.6]], col, 0.7)
  })
  for (let i = 0; i < 90; i++) {
    const [t, q] = [r() * 6.283, Math.sqrt(r())]
    const [u, w] = [Math.cos(t) * q * hu * 1.2, Math.sin(t) * q * hw - 0.05]
    const v = high * Math.max(0, 1 - q * q)
    const l = 0.1 + r() * 0.16
    S.line([[u - l, v * 0.85 + 0.01, w], [u, v + 0.05 + r() * 0.05, w], [u + l, v * 0.8 + 0.01, w - 0.06]], shade(col, 0.7 + r() * 0.55), 0.028)
  }
}
/** Two pieces of a round shaft, lying where they rolled. */
function drums(S: Solid, r: () => number, col: string, rad: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [u, w, t] = [i * (rad * 2.4 + 0.3), (r() - 0.5) * 0.5, (r() - 0.5) * 1.2]
    const l = rad * (0.9 + r() * 0.7)
    S.tube([u - Math.cos(t) * l, rad * 0.95, w - Math.sin(t) * l], [u + Math.cos(t) * l, rad * 0.95, w + Math.sin(t) * l], rad, rad * 0.97, shade(col, 0.95 + r() * 0.1), { staves: 8, end: shade(col, 1.1) })
  }
}
/** The head of a statue, and an arm. */
function fallenHead(S: Solid, r: () => number, col: string): void {
  S.put([0, 0.02, 0], (k) => {
    const q = k.sub(0, 0.2, 1, 0.9 + r() * 0.7)
    q.oval(0, 0, 0.2, 0.25, col, 0.8)
    q.shape([[-0.17, 0.1], [-0.08, 0.27], [0.1, 0.26], [0.19, 0.08], [0.21, -0.12], [0.13, 0.02], [0.02, 0.13], [-0.1, 0.12]], shade(col, 0.8), 0.6)
    q.dark([[-0.1, 0.02], [-0.03, 0.03], [-0.03, -0.01], [-0.1, -0.01]], 0.5)
    q.dark([[0.05, 0.03], [0.12, 0.02], [0.12, -0.02], [0.05, -0.01]], 0.5)
    q.ln([[0.01, 0], [0.03, -0.09], [-0.01, -0.09]], shade(col, 0.6), 0.02)
    q.ln([[-0.05, -0.15], [0.07, -0.15]], shade(col, 0.55), 0.02)
  })
  S.beam([0.42, 0.09, 0.1], [0.78, 0.1, 0.02], 0.13, col)
  S.beam([0.78, 0.1, 0.02], [0.98, 0.24, -0.1], 0.1, col)
}

/** A thing smashed to pieces: a heap of what it was made of, and the parts by which it is still to be known. */
function remains(S: Solid, r: () => number, it: Item, [a, b, n, d, h]: [number, number, number, number, number], char?: Char): void {
  const { p } = it
  const [hu, hw] = [clamp((b - a) / 2, 0.35, 3.4), clamp((d - n) / 2, 0.28, 1.6)]
  const k = p.part
  const stuff = stuffOf(k)
  const col = p.color ?? (stuff === 'stone' ? '#a59e90' : '#8a6238')
  const high = clamp(h * 0.24, 0.12, 0.75)
  if (k === 'boat') {
    // The ribs of a hull, like a great beast's.
    S.beam([-1.8, 0.1, 0], [1.9, 0.12, 0], 0.18, shade(col, 0.7))
    for (let i = -4; i <= 4; i++)
      for (const w of [-1, 1]) {
        const [u, q] = [i * 0.42, (1 - (i / 5.4) ** 2) * 0.72]
        const up = r() < 0.35 ? 0.4 : 1
        S.rod([[u, 0.12, 0], [u, 0.25, w * q * 0.7], [u + 0.03, 0.3 + 0.55 * up, w * q]], shade(col, 0.75 + r() * 0.2), 0.09)
      }
    for (const [u, w] of [[-0.7, -0.62], [0.8, 0.6]]) S.beam([u - 0.7, 0.55, w], [u + 0.7, 0.6, w * 1.05], 0.16, col)
    return pile(S, r, 1.3, 0.5, 0.15, { planks: 0.7, wood: col })
  }
  if (stuff === 'cloth' || k === 'stall' || k === 'awning') {
    const cloth = k === 'tent' ? (p.color ?? '#c8a878') : k === 'stall' ? stallDye(it) : (p.color2 ?? p.color ?? CLOTHS[Math.floor(r() * CLOTHS.length)])
    if (k === 'stall' || k === 'tent') pile(S, r, hu * 0.9, hw * 0.8, 0.2, { planks: 0.5, wood: '#7a5632' })
    // It has come down over its own poles.
    S.layer = 2
    const m = 9
    const back = Array.from({ length: m + 1 }, (_, i): P3 => [(i / m - 0.5) * hu * 1.7, 0.1 + high * Math.sin((i / m) * 3.14) * (0.7 + r() * 0.7), hw * 0.4])
    const near = Array.from({ length: m + 1 }, (_, i): P3 => [(0.5 - i / m) * hu * 1.9, 0.02 + r() * 0.05, -hw * (0.6 + r() * 0.3)])
    S.sheet([...back, ...near], cloth, 0.8)
    for (let i = 2; i < m; i += 2) S.line([back[i], [back[i][0] + 0.05, back[i][1] * 0.5, 0], near[m - i]], shade(cloth, 0.7), 0.03)
    S.layer = 3
    S.beam([-hu * 0.3, high * 0.4, 0], [-hu * 0.45, high + 0.6, 0.1], 0.08, '#7a5632')
    return
  }
  if (stuff === 'straw') return straw(S, r, hu * 1.15, hw * 1.1, Math.max(0.3, high))
  if (stuff === 'stone') {
    // Its greatest pieces lie on top.
    pile(S, r, hu, hw, clamp(h * 0.42, 0.25, 0.9), { stone: 1.4, col })
    S.layer = 2
    for (const [u, t] of [[-0.35, 0.4], [0.3, -0.5]]) S.part([hu * u, clamp(h * 0.2, 0.08, 0.5), -hw * 0.3], t, (Q) => Q.box(-Math.min(0.5, hu * 0.35), Math.min(0.5, hu * 0.35), 0, Math.min(0.32, h * 0.3), -0.18, 0.18, shade(col, 1.05)))
    return
  }
  pile(S, r, hu * 0.92, hw * 0.92, high, { planks: k === 'crate' || k === 'chest' || h > 1.4 ? 1.7 : 1.2, wood: col, ...(h > 2 ? { beams: 0.25 } : {}) })
  S.layer = 2
  if (['cart', 'carriage', 'barrow', 'hay-rack', 'plough'].includes(k)) {
    const R = k === 'cart' ? 0.45 : k === 'carriage' ? 0.55 : 0.32
    S.wheel([hu * 0.55, 0.08, -hw * 0.75], R, shade(col, 0.95), [0.1, 1, 0.15])
    S.wheel([-hu * 0.5, R * 0.86, hw * 0.1], R, shade(col, 0.9), [0.35, 0.5, -1])
  }
  if (['barrel', 'kegs', 'vat', 'churn'].includes(k)) for (const i of [0, 1]) S.rod(Array.from({ length: 19 }, (_, j): P3 => [(i - 0.4) * 0.6 + Math.cos((j / 18) * 6.283) * 0.34, 0.05 + i * 0.12 + Math.max(0, Math.sin((j / 18) * 6.283)) * 0.16 * i, -0.15 - i * 0.12 + Math.sin((j / 18) * 6.283) * 0.3]), '#4a4440', 0.035)
  if (['crate', 'chest', 'shelf', 'desk', 'counter', 'workbench', 'coop'].includes(k)) S.part([hu * 0.1, high * 0.5, 0], 0.5 + r(), (Q) => {
    for (const w of [-0.3, 0.3]) Q.beam([-0.35, 0, w], [0.35, 0.05, w], 0.08, shade(col, 1.12))
    Q.sheet([[-0.35, 0.02, -0.3], [0.1, 0.05, -0.3], [0.2, 0.05, 0.05], [-0.05, 0.03, 0.3], [-0.35, 0.02, 0.3]], shade(col, 0.95), 0.7)
  })
  if (['table', 'desk', 'workbench', 'counter', 'stage', 'loom', 'trough'].includes(k)) {
    // Half its top, propped on what is left, with two legs in the air.
    const [u, w] = [hu * 0.55, hw * 0.75]
    const at = (a: number, b: number): P3 => [-hu * 0.75 + a * u * 1.7, 0.08 + a * Math.min(0.75, h * 0.8), b * w]
    S.sheet([at(0, -1), at(0.8, -1), at(1, -0.6), at(0.86, -0.2), at(1.02, 0.2), at(0.9, 1), at(0, 1)], shade(col, 1.08), 0.9)
    for (const b of [-0.35, 0.3]) S.line([at(0.02, b), at(0.88, b)], shade(col, 0.6), 0.02)
    S.beam(at(0.12, -0.8), [at(0.12, 0)[0] - 0.2, 0.75, -w * 0.8], 0.1, col)
    S.beam([hu * 0.5, 0.05, -hw * 0.5], [hu * 0.75, Math.min(0.75, h * 0.8), -hw * 0.3], 0.1, shade(col, 0.92))
    if (k === 'desk' && char === undefined) for (let i = 0; i < 6; i++) {
      const [x, y] = [(r() * 2 - 1) * hu * 1.1, -hw - r() * 0.4]
      S.sheet([[x, 0.02, y], [x + 0.2, 0.03, y + 0.05], [x + 0.17, 0.02, y + 0.22], [x - 0.04, 0.03, y + 0.17]], '#efe4c8', 0.4)
    }
  }
  if (k === 'bed') {
    // The mattress, split, and the board from its head.
    S.sheet([[-hu * 0.6, 0.12, -hw * 0.6], [hu * 0.5, 0.2, -hw * 0.75], [hu * 0.7, 0.42, hw * 0.3], [-hu * 0.4, 0.5, hw * 0.5]], '#d9cdb0', 0.8)
    S.sheet([[-hu * 0.1, 0.2, -hw * 0.8], [hu * 0.55, 0.22, -hw * 0.85], [hu * 0.78, 0.46, hw * 0.3], [hu * 0.2, 0.52, hw * 0.35]], p.color ?? '#8a3a30', 0.8)
    for (let i = 0; i < 9; i++) S.line([[-hu * 0.55 + r() * 0.2, 0.14, -hw * 0.6], [-hu * 0.7 - r() * 0.2, 0.03, -hw * (0.8 + r() * 0.4)]], '#cfae5c', 0.025)
    S.sheet([[-hu * 0.9, 0.02, hw * 0.4], [-hu * 0.55, 0.02, -hw * 0.3], [-hu * 0.75, 0.95, -hw * 0.1], [-hu * 1.1, 0.95, hw * 0.55]], col, 0.9)
  }
  if (['chair', 'seating', 'throne'].includes(k)) {
    // The back of a chair, still in one piece.
    for (const w of [-0.18, 0.2]) S.beam([-hu * 0.7, 0.06, w], [hu * 0.55, 0.5, w], 0.06, shade(col, 1.05))
    for (const t of [0.35, 0.62, 0.9]) S.beam([hu * (1.25 * t - 0.7), 0.06 + 0.44 * t, -0.18], [hu * (1.25 * t - 0.7), 0.06 + 0.44 * t, 0.2], 0.07, shade(col, 0.95))
  }
  if (k === 'bench') for (const [u, t] of [[-0.45, 0.25], [0.5, -0.2]]) S.beam([hu * u, high * 0.5, 0], [hu * u + t, high * 0.5 + Math.min(0.7, h * 0.7), 0.1], 0.09, shade(col, 0.95))
  if (char === undefined && ['cart', 'crate', 'barrow', 'barrel', 'stall'].includes(k)) for (let i = 0; i < 5; i++) S.put([(r() * 2 - 1) * hu, 0.03, -hw - r() * 0.25], (q) => q.oval(0, 0.06, 0.07, 0.065, ['#b8402e', '#c8902a', '#7a8a3a'][i % 3], 0.5))
}

// ---------------------------------------------------------------- what lies about where fire or war has been

const said = (s: string, re: RegExp): boolean => re.test(s.toLowerCase())
export const BROKEN_BUILDS: Partial<Record<Part, Build>> = {
  fire(S, { p, X, z, e }) {
    const { c } = S
    const style = p.style ?? ''
    const [wide, high] = said(style, /wall|line|great|big|huge|blaze|large/) ? [2.4, 2.8] : said(style, /small|low|little|patch/) ? [0.55, 0.6] : [1.1, 1.5]
    const out = p.lit === false
    S.add([0, 0, 0], () => {
      const [x, y] = P(c, X, e ?? 0, z)
      const k = K(c, z)
      raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(wide * 1.25 * k)}" ry="${f(wide * 0.22 * k)}" fill="#120e0c" opacity="0.45"/>`)
      for (let i = 0; i < 5; i++) S.beamNow([(c.r() - 0.5) * wide * 1.6, 0.04, (c.r() - 0.5) * 0.5], [(c.r() - 0.5) * wide * 1.6, 0.08 + c.r() * 0.2, (c.r() - 0.5) * 0.5], 0.1, '#241c18', 0.6)
      embers(c, x, y - 0.05 * k, wide * k, 0.12 * k, 12, 0)
      if (out) return
      const col = fireOf(style, p.color)
      if (wide > 1) groundFire(c, X, z + 0.35, wide * 1.7, high, { col, glow: 0, Y: 0.05 })
      groundFire(c, X, z, wide * 1.9, high * 0.72, { col, glow: 1.2, Y: 0.02 })
    })
    if (!out && wide > 1) S.add([0, 3, 0.4], () => smoke(c, X, high * 1.1, z + 0.4, smokeOf('burning', wide * 0.35, c.r)), 5)
  },
  rubble(S, { p }, s) {
    const { r } = S.c
    const style = p.style ?? ''
    const big = said(style, /great|big|large|huge|hill|mound/) ? 1.35 : said(style, /small|little|low/) ? 0.65 : 1
    const col = p.color
    const m: Mix = said(style, /brick/) ? { brick: 1.3, stone: 0.3, planks: 0.2, col: col ?? '#9c5746' } : said(style, /timber|wood|beam|plank/) ? { beams: 0.7, planks: 0.8, stone: 0.3, col } : said(style, /tile|roof/) ? { tiles: 1.6, beams: 0.35, stone: 0.3, col } : { stone: 1.25, beams: 0.18, tiles: 0.15, col }
    if (s.damage === 'burnt' || s.damage === 'burning' || said(style, /burnt|char|ash/)) m.wood = '#40352e'
    else if (s.damage === 'burnt-long-ago' || s.damage === 'ruined') m.wood = '#6a625a'
    pile(S, r, 1.45 * big, 0.8 * big, 0.95 * big, m)
  },
  wreckage(S, { p }, s) {
    const { r } = S.c
    const style = p.style ?? ''
    const wood = p.color ?? (said(style, /fresh|broken|smashed|unburnt/) || s.damage === 'destroyed' || s.damage === 'damaged' ? '#74553a' : said(style, /old|grey|weather/) || s.damage === 'burnt-long-ago' || s.damage === 'ruined' ? '#6a625a' : '#40352e')
    if (said(style, /roof|rafter|frame/)) {
      // A piece of a roof, come down whole.
      for (const w of [-0.9, 0.9]) S.beam([-1.7, 0.08, w], [1.5, 0.12, w], 0.16, wood)
      for (let i = 0; i < 5; i++) {
        const u = -1.5 + i * 0.72
        const top: P3 = [u + 0.25, 1.25 - i * 0.14, 0]
        if (i !== 3) S.beam([u, 0.1, -0.9], top, 0.13, wood)
        S.beam([u, 0.1, 0.9], top, 0.13, shade(wood, 0.9))
        if (i < 2) S.beam(top, [top[0] + 0.72, top[1] - 0.14, 0], 0.14, wood)
      }
      return pile(S, r, 1.5, 0.7, 0.25, { tiles: 0.9, planks: 0.4, wood })
    }
    pile(S, r, 1.5, 0.75, 0.55, { beams: 0.85, planks: 0.6, wood })
  },
  chimney(S, { p, X, z }) {
    const { c } = S
    const tall = said(p.style ?? '', /broken|short|low|stump/) ? 2.6 : 5.2
    S.add([0, 1, 0], () => {
      const [from, col] = [c.out.length, p.color ?? '#96806c']
      loneChimney(c, X, z, tall, col)
      if (!said(p.style ?? '', /clean|old|cold/)) burn(c, from, 'singed')
      debris(c, [[X - 1.1, z - 0.7], [X + 1, z - 0.8]], { col, much: 1.4, char: 'black' })
    })
  },
  'broken-wall'(S, { p }, s) {
    const { c } = S
    const style = p.style ?? ''
    const [long, high] = [said(style, /corner/) ? 2.8 : 4.2, said(style, /low/) ? 1.6 : 3.7]
    const wall = p.color ?? (said(style, /brick/) ? '#a5604c' : said(style, /stone|castle|tower/) ? '#a59e90' : s.look.fronts[0])
    const look = { high, wall, stone: said(style, /stone|castle|tower/), brick: said(style, /brick/), bare: !said(style, /ivy|old|overgrown/), low: [0.25, 0.95] as [number, number] }
    const face = (o: P3, along: P3, back: P3): void => {
      const m: P3 = [o[0] + (along[0] * long) / 2, 1, o[2] + (along[2] * long) / 2]
      S.add(m, () => ruinWall(c, { ...look, long, z: S.world(m)[2], at: (u, v, b) => S.at([o[0] + along[0] * u + (b ? back[0] : 0), v, o[2] + along[2] * u + (b ? back[2] : 0)]), ...(said(style, /door|arch/) ? { door: long / 2 } : {}) }))
    }
    if (said(style, /corner/)) face([0.9, 0, 0.3], [0.05, 0, 1], [0.4, 0, 0])
    face([-long / 2 + (said(style, /corner/) ? -0.5 : 0), 0, 0], [1, 0, 0], [0, 0, 0.45])
    S.add([0, 0, -0.9], () => debris(c, [-0.7, 0.2, 0.9].map((u): [number, number] => {
      const [x, , zz] = S.world([u * long * 0.45, 0, -0.6 - Math.abs(u) * 0.2])
      return [x, zz]
    }), { col: mix(wall, '#8a8478', 0.6), much: 1.3 }))
  },
  crater(S, { p, X, z }) {
    const { c } = S
    const { r } = c
    const R = said(p.style ?? '', /small|little/) ? 0.9 : said(p.style ?? '', /big|great|huge|large/) ? 2.6 : 1.7
    S.add([0, 0, 0], () => {
      const ring = (q: number, y: number, n = 26): Pt[] => Array.from({ length: n }, (_, i) => {
        const [a, j] = [(i / n) * 6.283, 0.92 + r() * 0.16]
        return P(c, X + Math.cos(a) * R * q * j, y, Math.max(1.2, z + Math.sin(a) * R * q * j * 0.8))
      })
      const earth = p.color ?? '#6e573f'
      flat(c, ring(1.5, 0), '#120e0c', ' opacity="0.28"')
      poly(c, ring(1.14, 0.04), tint(c, earth, z), z, { sw: 0.8 })
      const rim = ring(0.92, 0.12)
      poly(c, rim, tint(c, shade(earth, 0.5), z), z)
      flat(c, rim.map(([x, y], i): Pt => [x, i < 13 ? y : y + (P(c, X, 0, z - R * 0.4)[1] - P(c, X, 0, z)[1]) * 0.9]), tint(c, shade(earth, 0.3), z))
      for (let i = 0; i < 9; i++) {
        const a = r() * 6.283
        const q = 1.25 + r() * 0.6
        const [x, y] = P(c, X + Math.cos(a) * R * q, 0, Math.max(1.3, z + Math.sin(a) * R * q * 0.75))
        const s = (0.07 + r() * 0.13) * K(c, z)
        scree(c, x, y - s * 0.4, s, s * 0.7, tint(c, shade(earth, 0.8 + r() * 0.3), z), z)
        line(c, [P(c, X + Math.cos(a) * R * 1.1, 0.02, z + Math.sin(a) * R * 0.85), P(c, X + Math.cos(a + 0.1) * R * 1.7, 0.02, Math.max(1.3, z + Math.sin(a + 0.1) * R * 1.35))], z, { sw: inkW(c, z) * 0.5, ink: tint(c, shade(earth, 0.5), z) })
      }
      if (p.lit !== false) embers(c, ...P(c, X, 0.05, z - R * 0.1), R * 0.5 * K(c, z), R * 0.12 * K(c, z), 9, 0.4)
    })
  },
  'battle-remains'(S, { p }) {
    const { r } = S.c
    const style = p.style ?? ''
    const cloth = p.color ?? '#8a2a22'
    const wood = '#7a5a38'
    const spot = (): [number, number] => [(r() * 2 - 1) * 1.5, (r() * 2 - 1) * 0.75]
    // Arrows stuck in the ground, all from much the same side.
    const lean = (r() - 0.5) * 0.8
    for (let i = 0; i < (said(style, /arrow/) ? 16 : 7); i++) {
      const [u, w] = spot()
      const tip: P3 = [u + lean * 0.5 + (r() - 0.5) * 0.12, 0.52 + r() * 0.12, w - 0.15]
      S.beam([u, 0, w], tip, 0.022, wood, 0.4)
      S.sheet([tip, [tip[0] + 0.05, tip[1] - 0.02, tip[2]], [tip[0] - lean * 0.12 + 0.03, tip[1] - 0.17, tip[2]], [tip[0] - lean * 0.12 - 0.05, tip[1] - 0.16, tip[2]]], '#e8e0d0', 0.4)
    }
    if (said(style, /^arrows?$/)) return
    for (let i = 0; i < 3; i++) {
      // Shields: one flat, one leaning on another.
      const [u, w] = [(i - 1) * 1 + (r() - 0.5) * 0.4, -0.2 + (r() - 0.5) * 0.7]
      const col = i === 1 ? '#4a5a6a' : cloth
      S.tube([u, 0.03, w], [u + (r() - 0.5) * 0.12, 0.1, w - 0.04], 0.36, 0.33, col, { end: col, onEnd: (k) => {
        k.oval(0, 0, 0.32, 0.32, 'none', 0.5)
        k.oval(0, 0, 0.09, 0.09, '#8a8580', 0.6)
        if (i !== 1) crack(k, { r, much: 1, stone: true, roof: 'whole', wood, dark: '#17120f', burnt: false, empty: true }, [0.05, 0.33], [-0.1, -0.3])
      } })
    }
    for (let i = 0; i < 4; i++) {
      const [u, w] = spot()
      const t = r() * 3
      const [a, b]: [P3, P3] = [[u - Math.cos(t) * 0.7, 0.04, w - Math.sin(t) * 0.45], [u + Math.cos(t) * 0.7, 0.06, w + Math.sin(t) * 0.45]]
      S.beam(a, b, 0.045, wood, 0.5)
      if (i < 3) S.sheet([b, [b[0] + 0.05, b[1], b[2] + 0.06], [b[0] + Math.cos(t) * 0.26, 0.06, b[2] + Math.sin(t) * 0.18], [b[0] + 0.04, b[1], b[2] - 0.06]], '#a8acb0', 0.5)
    }
    // A sword left standing, and a standard that nobody took up again.
    if (!said(style, /no flag|weapon/)) {
      const [u, q] = [0.75 * (r() < 0.5 ? -1 : 1), 2.1]
      const tip: P3 = [u + 0.4, q, 0.3]
      S.beam([u, 0, 0.2], tip, 0.06, wood)
      const m = 5
      const lower = Array.from({ length: m * 2 + 1 }, (_, i): P3 => [u + 0.3 + (i / (m * 2)) * 0.95, q - 0.95 - (i % 2 ? 0.02 : 0.2 + r() * 0.2), 0.28])
      S.sheet([tip, [u + 1.32, q - 0.12, 0.3], ...lower.reverse()], cloth, 0.7)
    }
    S.beam([-0.35, 0, -0.35], [-0.28, 0.78, -0.3], 0.05, '#b4b8bc')
    S.beam([-0.44, 0.76, -0.31], [-0.14, 0.8, -0.29], 0.05, '#8a6a34')
    S.beam([-0.28, 0.78, -0.3], [-0.26, 0.96, -0.29], 0.04, '#4a3020')
    // A helmet.
    S.put([0.25, 0, -0.5], (k) => {
      k.shape([[-0.17, 0.02], [-0.16, 0.16], [-0.08, 0.25], [0.05, 0.26], [0.14, 0.17], [0.17, 0.03]], '#9a9ea4', 0.7)
      k.ln([[-0.17, 0.07], [0.16, 0.08]], '#5a5e64', 0.03)
    })
  }
}
