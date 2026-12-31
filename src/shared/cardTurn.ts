import { rng } from './cardDraw'
import type { Fall } from './cardSolid'
import type { Item, Setting } from './cardTypes'
import { hashSeed, type CardPart } from './places'

/**
 * Which way every thing in a scene card is turned (2026-12-24). A thing's own turn comes from where it stands (its back to
 * the wall, its counter to the street), with a little of its own so that no two are quite alike; the GM can say which way
 * it faces instead. 0 faces us, a quarter turn to the plus shows its front to the right.
 */

type Part = CardPart['part']
const PI = Math.PI
const Q = PI / 2
const deg = (d: number): number => (d / 180) * PI

/**
 * What a thing is, when it comes to turning: `round` looks much the same from all sides, `loose` lies as it was left,
 * `box` stands square to a wall when it is near one, `front` has a front to look at, `show` is only of use when we see
 * its front, `home` is a house or a tower with its door on one side,
 * `line` runs across the ground (a fence, a ditch, the rows of a field, a cliff), `goes` has a way it travels, `long` runs along a wall or a street, `still` always faces us.
 */
type Way = 'home' | 'line' | 'round' | 'loose' | 'box' | 'front' | 'show' | 'goes' | 'long' | 'still'
export const TURNING: Partial<Record<Part, Way>> = {
  barrel: 'round', well: 'loose', fountain: 'round', haystack: 'round', campfire: 'round', brazier: 'round', candelabra: 'round', crystal: 'round', cauldron: 'round', basket: 'round', dovecote: 'round', sundial: 'round', bollard: 'loose', lantern: 'loose', pillar: 'loose',
  materials: 'loose', sacks: 'loose', rocks: 'loose', rubbish: 'loose', pottery: 'loose', anvil: 'loose', grindstone: 'loose', seating: 'loose', chair: 'loose', anchor: 'loose', pet: 'loose', grate: 'loose',
  crate: 'box', chest: 'box', table: 'box', desk: 'front', cage: 'box', planter: 'box', rug: 'box', pillory: 'front', gallows: 'front', scaffold: 'front', barricade: 'front', bell: 'front', portal: 'show', windmill: 'front', tent: 'front',
  counter: 'long', bench: 'long', bed: 'long', stall: 'long', workbench: 'long', trough: 'long', 'hitching-post': 'long', woodpile: 'long', kegs: 'long', beehive: 'long', rack: 'long', vat: 'long', loom: 'long',
  'armour-stand': 'front', curio: 'front', dummy: 'front', pump: 'front', statue: 'front', 'guard-house': 'front', gatehouse: 'home', 'notice-board': 'show', signpost: 'show', shrine: 'show', stage: 'show', throne: 'show', lectern: 'front', altar: 'show', grave: 'show', banner: 'show', forge: 'show', oven: 'show', kiln: 'show',
  cart: 'goes', carriage: 'goes', barrow: 'goes', boat: 'goes', crane: 'goes',
  building: 'home', tower: 'home',
  gateway: 'show', pavilion: 'show', guardian: 'show', incense: 'round',
  rubble: 'loose', wreckage: 'loose', 'battle-remains': 'loose', 'broken-wall': 'show', fire: 'round', crater: 'round', chimney: 'loose',
  fence: 'line', ditch: 'line', crops: 'line', cliff: 'line', cave: 'line',
  stairs: 'still', steps: 'still',
  barn: 'home', watermill: 'home', coop: 'front', pigsty: 'front', pen: 'box', 'farm-gate': 'front', 'wine-press': 'show', ladder: 'loose', scarecrow: 'show', plough: 'goes', churn: 'front', 'drying-rack': 'long',
  sheaves: 'long', pergola: 'long', milestone: 'show', log: 'loose', 'hay-rack': 'long'
}

/** Its front is at its right end, not on the side toward us: what travels, and beasts. */
const sideways = (p: CardPart): boolean => ['cart', 'carriage', 'barrow', 'boat', 'crane', 'pet', 'plough'].includes(p.part) || (p.part === 'statue' && /rider|horse|mounted|lion|beast|griffin|gryphon|dragon|wyrm/i.test(p.style ?? ''))

/** A thing's own numbers from -1 to 1, always the same for the same card. */
export function giveSpins(items: Item[], seed: number): void {
  const seen = new Map<string, number>()
  for (const it of items) {
    const name = `${it.p.part} (${it.side} ${it.depth})`
    const n = seen.get(name) ?? 0
    seen.set(name, n + 1)
    const r = rng(seed ^ hashSeed(`turn ${name}#${n}`))
    it.spin = [r() * 2 - 1, r() * 2 - 1]
    const said = facing(it.p)
    if (said !== null) it.turn = said + deg(5) * it.spin[0]
    const fall = fallOf(it.p) ?? tipped(it, r)
    if (fall) it.fall = fall
  }
}

/** The GM's words for the way a thing faces, or null. */
export function facing(p: CardPart): number | null {
  const s = (p.facing ?? '').toLowerCase()
  if (!s) return null
  const side = /left/.test(s) ? -1 : /right/.test(s) ? 1 : 0
  const back = /away|back|behind|from us|rear/.test(s)
  const half = /half|slight|bit|angle|three|quarter|diagonal|part/.test(s)
  const at = side ? (back ? side * deg(135) : half ? side * deg(42) : side * Q) : back ? PI : half ? deg(40) : /us|front|view|toward|camera|forward|side/.test(s) ? 0 : null
  if (at === null) return null
  // "Side" with no left or right: seen from the side.
  return (/side/.test(s) && !side ? Q : at) - (sideways(p) ? Q : 0)
}

const FALLS: Partial<Record<Part, [half: number, deep: number]>> = { barrel: [0.38, 0.38], crate: [0.42, 0.42], table: [1.1, 0.5], bench: [1, 0.2], chair: [0.26, 0.26], cart: [1.5, 0.8], barrow: [0.6, 0.4], statue: [0.6, 0.55], basket: [0.33, 0.33], brazier: [0.35, 0.35], candelabra: [0.3, 0.2], signpost: [0.1, 0.1], cauldron: [0.42, 0.42], cage: [0.7, 0.35], stall: [1.5, 0.7], lectern: [0.25, 0.25], 'armour-stand': [0.3, 0.2], dummy: [0.4, 0.36], pottery: [0.25, 0.25], desk: [0.75, 0.4], pillar: [0.45, 0.45], carriage: [1.8, 0.82], 'notice-board': [0.95, 0.1] }
/** Long things fall over their long side, tall ones to the left or the right. */
const ALONG = new Set<Part>(['table', 'bench', 'cart', 'stall', 'desk', 'carriage', 'barrow'])

/** Knocked over, when the GM says so. */
function fallOf(p: CardPart): Fall | null {
  const size = FALLS[p.part]
  if (!size || !/overturn|toppl|tipped|knocked|on its side|fallen|lying|upended|turned over/i.test(`${p.style ?? ''} ${p.facing ?? ''}`)) return null
  return ALONG.has(p.part) ? { to: 'back', lift: size[1] } : { to: 'right', lift: size[0] }
}

/** In a wrecked place some things lie where they were thrown. */
function tipped(it: Item, r: () => number): Fall | null {
  if (!it.harm || it.harm === 'burning' || it.p.facing || it.p.at || it.on !== 'none' || it.p.part === 'pillar') return null
  return (it.harm === 'destroyed' ? ['brazier', 'candelabra', 'cage', 'cauldron'].includes(it.p.part) : r() < (it.harm === 'damaged' ? 0.34 : 0.2)) ? fallOf({ ...it.p, style: 'fallen' }) : null
}

/** Tipped over away from us, whichever way it is turned, so that its wheels or its legs show. */
export const fallAt = (it: Item, turn: number): Fall | undefined => (it.fall?.to === 'back' && Math.cos(turn) < 0 ? { ...it.fall, to: 'front' } : it.fall)

/** Beside a wall, a row of houses or the middle of the road: -1 at the left, 1 at the right, 0 in the middle. */
function edge(set: Setting, it: Item, X: number): -1 | 0 | 1 {
  if (set.kind === 'open' || (set.docks && X < 0.5)) return 0
  const far = set.half - Math.abs(X)
  return it.side !== 'centre' && Math.abs(X) > 0.5 && far < (set.kind === 'room' ? 1.7 : set.yard ? 2 : 3) ? (X < 0 ? -1 : 1) : 0
}

/** How a thing is turned, standing at X, z. */
export function turnOf(set: Setting, it: Item, X = it.X, z = it.z): number {
  const way = TURNING[it.p.part]
  if (it.turn !== undefined) return it.turn
  if (!way || !it.spin) return 0
  const [a, b] = it.spin
  // On the wall of a room.
  if (it.on !== 'none' && !it.stand) return it.on === 'left' ? Q : it.on === 'right' ? -Q : 0
  // On a table or a cart it stands much as that does.
  if (it.host && it.host !== it) {
    const h = turnOf(set, it.host)
    if (it.host.p.part === 'steps') return 0
    return way === 'round' ? a * PI : h + (it.p.part === 'sacks' && b > 0 ? PI : 0) + a * deg(9)
  }
  const end = edge(set, it, X)
  // Its back to the houses or the wall: what stands at the left looks to the right.
  const wall = -end * Q
  const room = set.kind === 'room'
  // By the wall or the houses at the far end it stands square to them.
  const far = set.kind !== 'open' && !set.docks && set.deep - z < (room ? 2.2 : 3)
  switch (way) {
    case 'still':
      // Steps go up to the houses beside them.
      if (it.p.part === 'steps') return room ? 0 : wall
      // Stairs climb away from us along a wall; in the middle of the floor they are seen from the side.
      return it.p.part === 'stairs' && it.side === 'centre' && Math.abs(a) > 0.3 ? Math.sign(a) * Q : 0
    case 'home': {
      // In a street's row, or in a castle, it stands as they do.
      if (set.kind !== 'open' || it.fort) return 0
      const across = Math.max(-1, Math.min(1, X / (((500 / set.cam.F) * z) || 1)))
      const holy = it.p.style === 'abbey' ? 0.4 : it.p.style === 'church' ? 0.7 : 1
      // Its door more toward the middle than away from it, and some of a side in view.
      return holy * (-across * deg(16) + askew(Math.abs(across) > 0.25 && b > -0.5 ? -Math.sign(across) * Math.abs(a) : a, 9, 42))
    }
    case 'line': {
      if (set.kind !== 'open') return 0
      const k = it.p.part
      // A cliff across the view is never quite square to us; one down a side runs as it always did.
      if (k === 'cliff' || k === 'cave') return k === 'cliff' && it.side !== 'centre' ? 0 : askew(a, 2, 8)
      // The rows of a field run across, at a slant or away from us.
      if (k === 'crops') return b > 0.3 ? askew(a, 60, 88) : askew(a, 6, 48)
      // At a side a fence often runs away from us, as along a lane.
      if (k === 'fence' && it.side !== 'centre' && b > -0.1) return (it.side === 'left' ? 1 : -1) * deg(74 + 12 * a)
      return askew(a, 4, k === 'ditch' ? 14 : 19)
    }
    case 'round':
      return a * PI
    case 'loose':
      if (room && (it.p.part === 'lantern' || it.p.part === 'pillar')) return 0
      // Never quite end-on or flat-on.
      if (it.p.part === 'pet' || it.p.part === 'anchor' || it.p.part === 'anvil' || it.p.part === 'grindstone') return (b > 0 ? PI : 0) + a * deg(it.p.part === 'pet' ? 62 : 48)
      if (it.p.part === 'chair') return end ? wall + a * deg(35) : a * deg(130)
      return a * (it.p.part === 'seating' ? deg(38) : PI)
    case 'box':
      return end || far ? wall + a * deg(it.p.part === 'crate' ? 20 : 6) : it.p.part === 'table' && room ? a * deg(24) : it.p.part === 'rug' ? a * deg(16) : Math.sign(a) * deg(12 + 30 * Math.abs(a))
    case 'long':
      if (end) return wall + (room || it.p.part === 'stall' ? 0 : a * deg(7))
      return a * deg(it.p.part === 'counter' && room ? 0 : room || far ? 12 : 38)
    case 'front':
    case 'show': {
      const most = way === 'show' ? 0.6 : 1
      if (end) return -end * (room ? deg(way === 'show' ? 58 : 72) : deg(way === 'show' ? 48 : 64)) + a * deg(12)
      if (far) return a * deg(14)
      // A little toward the middle of the picture, where the eye is.
      const across = Math.max(-1, Math.min(1, X / (((500 / set.cam.F) * z) || 1)))
      if (it.p.part === 'altar' || it.p.part === 'throne') return room ? 0 : -across * deg(20)
      if (it.p.part === 'statue' && sideways(it.p)) return (across > 0.1 || (across > -0.1 && b > 0) ? PI : 0) + a * deg(40)
      return -across * deg(24) + most * askew(a, room ? 6 : 12, room ? 30 : it.p.part === 'banner' ? 40 : 46)
    }
    case 'goes':
      return travels(set, it, X, end, a, b)
  }
}

/** Turned to one side or the other by a good bit, never quite flat-on: from `least` to `most` degrees. */
const askew = (a: number, least: number, most: number): number => (a < 0 ? -1 : 1) * deg(least + (most - least) * Math.abs(a))

/** Carts, boats and whatever else goes somewhere: along a street, any way at all in the open. */
function travels(set: Setting, it: Item, X: number, end: -1 | 0 | 1, a: number, b: number): number {
  const k = it.p.part
  // A crane swings its load over the water, or toward the middle.
  if (k === 'crane') return (set.docks || X > 0.5 ? PI : 0) + a * deg(set.docks ? 14 : 28)
  if (k === 'boat' && set.docks) return (b > 0 ? Q : -Q) + a * deg(24)
  // Its shafts toward the middle of the picture, away from us or toward us.
  const inward = X > 0 ? PI : 0
  if (set.kind === 'street') {
    if (end || Math.abs(X) > 0.5) {
      const off = b < -0.35 ? deg(14) * a : b < 0.35 ? deg(48) + deg(12) * a : -deg(50) - deg(12) * a
      return X > 0 ? PI - off : off
    }
    return (b > 0 ? 1 : -1) * deg(50) + a * deg(20)
  }
  if (set.kind === 'room') return end ? (b > 0 ? 1 : -1) * Q + a * deg(10) : inward + a * deg(35)
  return (b > 0.55 ? PI - inward : inward) + askew(a, 16, k === 'boat' ? 48 : 58)
}

/** Turned so that its front is toward a point: seats round a fire, tents about a camp. */
export const toward = (p: CardPart, dx: number, dz: number): number => Math.atan2(dx, -dz) - (sideways(p) ? Q : 0)

/** The ground [left, right, near, far] and the height of a thing once it is turned (and fallen over), round where it stands. */
export function turnedFoot([a, b, n, d, h]: readonly [number, number, number, number, number], turn: number, fall?: Fall): [number, number, number, number, number] {
  if (fall) {
    if (fall.to === 'back') [n, d, h] = [0, h, d - n]
    else if (fall.to === 'front') [n, d, h] = [-h, 0, d - n]
    else [a, b, h] = [0, h, b - a]
  }
  if (!turn) return [a, b, n, d, h]
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  const at = [[a, n], [b, n], [b, d], [a, d]].map(([u, w]) => [u * cs - w * sn, u * sn + w * cs])
  const [xs, zs] = [at.map((q) => q[0]), at.map((q) => q[1])]
  // The corners of what stands askew take hardly any room.
  const k = 1 - 0.1 * Math.abs(Math.sin(2 * turn))
  const [mx, mz] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
  const [hx, hz] = [((Math.max(...xs) - Math.min(...xs)) / 2) * k, ((Math.max(...zs) - Math.min(...zs)) / 2) * k]
  return [mx - hx, mx + hx, mz - hz, mz + hz, h]
}
