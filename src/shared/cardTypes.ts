import type { CardRoof, CardSize } from './places'
import { CARD_PARTS, type CardPart, type Damage, type Works } from './places'
import type { Camera } from './cardDraw'
import type { CardLook } from './cardLook'
import type { Fort, Knoll } from './cardFort'
import type { Fall } from './cardSolid'
import type { Box } from './cardSpace'
import { planted } from './cardTrees'
import type { Landmark } from './landmarks/kit'
import type { Guard } from './cardWatch'
import type { Way } from './cardRoads'

/** What a scene card's picture is made of, shared by the files that lay it out and draw it. */

export type Side = 'left' | 'centre' | 'right'
export type Depth = 'front' | 'middle' | 'back'
export type Kind = 'street' | 'room' | 'open'

export interface Setting {
  kind: Kind
  cam: Camera
  /** street: half the road width; room: half the room width. */
  half: number
  /** street: where the far row of houses stands; room: the back wall; open: the far treeline. */
  deep: number
  /** room ceiling height */
  ceil: number
  /** a room of a size of its own (cardSize.ts): where it begins, where the first things stand, metres from pier to pier */
  size?: CardSize
  open?: number
  near?: number
  bay?: number
  /** how much of a room's roof is gone */
  roof?: CardRoof
  end: 'row' | 'gate' | 'water'
  /** the gatehouse at the end of a street: the GM's own words for it, and the guard room on top of it */
  gate?: { p?: CardPart; top?: CardPart }
  wallStyle: 'plaster' | 'stone' | 'planks' | 'rock'
  floorStyle: 'planks' | 'flags' | 'cobbles' | 'grass'
  ceiling: 'beams' | 'vault' | 'barrel' | 'rock'
  /** a ship's deck seen from the stern */
  deck?: boolean
  /** ground colour for open land of this kind */
  ground?: string
  /** darker inside (cellars, caves) */
  gloom?: number
  /** the whole place lies in ruins */
  ruined?: boolean
  /** what happened to the whole place */
  damage?: Damage
  /** builders are at work on the whole place */
  works?: Works
  backdrop: 'hills' | 'forest' | 'mountains'
  /** a famous place drawn by hand, with a strip of ground in front (cardLandmark.ts) */
  view?: Landmark
  docks: boolean
  market: boolean
  /** a courtyard: one building across its far end, long low wings or a wall at its sides */
  yard?: boolean
  /** drinks are served here */
  tavern?: boolean
  /** How rich the place is, what sort, and its own arrangement (see cardLook.ts). */
  look: CardLook
}

export interface Item {
  p: CardPart
  /** index among the GM's parts, or -1 for the layout's own */
  own: number
  side: Side
  depth: Depth
  /** where it is */
  X: number
  z: number
  /** For wall things: which surface. */
  on: 'left' | 'right' | 'back' | 'none'
  /** For things along a wall: z range; along the back: X range. */
  span: [number, number]
  /** height of the ground it stands on (a knoll) */
  e?: number
  /** drawn as part of the fort, not on its own */
  fort?: boolean
  /** broken down: no roof, ragged walls */
  ruined?: boolean
  /** what happened to it (cardDamage.ts) */
  harm?: Damage
  /** how far builders have come with it (cardWorks.ts) */
  work?: Works
  /** water: its shape */
  body?: Body
  /** a boat on open water */
  afloat?: boolean
  /** left out: there is no place for it here */
  gone?: boolean
  /** drawn smaller or larger than life (a street tree) */
  scale?: number
  /** a pillar of a big room: how thick, and it stands just where it is */
  thick?: number
  /** what it stands on or hangs on */
  host?: Item
  /** the thing it is tied to, by its own words (`at`) */
  tie?: Tie
  /** a candle with nothing to stand it on has an iron stand; a banner with no house to hang on, a pole */
  stand?: boolean
  /** strung across a street or a room, over everyone's heads */
  strung?: boolean
  /** the GM's smoke that goes with it, and where its chimney turned out to be */
  smoke?: CardPart
  flue?: [number, number, number]
  /** one of several that stand together as a row, a ring or scattered */
  group?: NonNullable<CardPart['arrange']>
  /** one of an orchard: it keeps to its row, and is left out where something else stands */
  planted?: boolean
  /** a field in rows from front to back: it leaves room for whatever stands in it */
  long?: boolean
  /** plants that cover their part of the ground: where each clump grows */
  spots?: [number, number][]
  /** a road: how much it winds */
  bend?: number
  /** a road that goes over a bridge: the way it runs */
  course?: Course
  /** a road in open land, once everything has its place: all of its way, and the hills it runs over (cardRoads.ts) */
  way?: Way
  /** a bridge: half its length, half the water under it, and whether it is a low one */
  bridge?: { long: number; water: number; low: boolean }
  /** sacks: how many in the pile (three when nothing is said) */
  pile?: 1 | 2 | 3
  /** a tree once it is drawn: how tall it came out, and of what kind */
  grown?: { height: number; kind: string }
  /** two numbers of its own from -1 to 1, that decide how it is turned (see cardTurn.ts) */
  spin?: [number, number]
  /** turned just so (radians: 0 faces us, a quarter turn to the plus shows its front to the right) */
  turn?: number
  /** knocked over */
  fall?: Fall
  /** on a wall at the top of stairs: how high its floor is */
  up?: number
  /** stairs that lead to something: how high and how long they climb, and how deep the landing is; it is on the back wall or beside them */
  flight?: { rise: number; run: number; land: number; back: boolean }
  /** a guard house that has its place at the gate (cardGate.ts), and which side of it its door is on */
  built?: Guard['kind']
  door?: 'left' | 'right'
  /** a gatehouse: what stands against it, and the guard room on top */
  guards?: Guard[]
  top?: CardPart
}

export type FortPlan = Omit<Fort, 'sunRight' | 'snow' | 'roofCols'>
export interface Site {
  knoll?: Knoll
  fort?: FortPlan
  /** the ground in front of every door */
  doorways?: Box[]
}

/** The middle line of a river or a road that runs its own way through the scene ([X, z], a step apart), and half its width. */
export interface Course {
  pts: [number, number][]
  half: number
}

/** A body of water in open land: a river across the view, a lake to a far shore, the sea to the horizon, marsh pools or a pond. */
export interface Body {
  kind: 'river' | 'lake' | 'sea' | 'marsh' | 'pond'
  z0: number
  z1: number
  ph: number
  /** river: the way it runs */
  course?: Course
  /** marsh: its pools */
  pools?: { X: number; z: number; r: number }[]
}
/** Things that hang on a wall or a house front. */
export const WALLISH = new Set<CardPart['part']>(['door', 'window', 'arch', 'sign', 'banner', 'awning', 'shelf', 'torch', 'shopfront', 'hallway'])

/** One thing tied to another in the GM's words: `at: "on cart"`, `"beside building"`. */
export interface Tie {
  how: 'on' | 'beside' | 'behind' | 'in front of' | 'across' | 'around'
  to: CardPart['part']
}
const HOW: [RegExp, Tie['how']][] = [
  [/^(?:on top of|on|atop|in)\s+/i, 'on'],
  [/^(?:beside|next to|by|near|against)\s+/i, 'beside'],
  [/^behind\s+/i, 'behind'],
  [/^across\s+/i, 'across'],
  [/^(?:around|round)\s+/i, 'around'],
  [/^(?:in front of|before)\s+/i, 'in front of']
]
const CALLED: Record<string, CardPart['part']> = { corridor: 'hallway', passage: 'hallway', passageway: 'hallway', staircase: 'stairs', stairway: 'stairs', house: 'building', cottage: 'building', fireplace: 'hearth', bar: 'counter', wagon: 'cart', 'practice dummy': 'dummy', 'training dummy': 'dummy', 'guard house': 'guard-house', 'gate house': 'gatehouse', gate: 'gatehouse', 'city gate': 'gatehouse', 'town gate': 'gatehouse', guardhouse: 'guard-house', 'sentry box': 'guard-house', 'notice board': 'notice-board', 'table with chairs': 'seating', 'table and chairs': 'seating', coach: 'carriage', wheelbarrow: 'barrow', handcart: 'barrow', shop: 'shopfront', cat: 'pet', dog: 'pet', stocks: 'pillory', river: 'water', lake: 'water', sea: 'water', fire: 'campfire', path: 'road', track: 'road', lane: 'road', street: 'road' }

/** Read a part's `at`; "unclear" when the words say nothing we know. */
export function tieOf(p: CardPart): Tie | 'unclear' | null {
  if (!p.at) return null
  const words = p.at.trim()
  if (/^(?:upstairs|(?:(?:at |on )?(?:the )?(?:top|head) of|up|above|over|atop) (?:the )?stair(?:s|case|way))$/i.test(words)) return { how: 'on', to: 'stairs' }
  // "in front of" before "in".
  const [re, how] = HOW.find(([r, h]) => h === 'in front of' && r.test(words)) ?? HOW.find(([r]) => r.test(words)) ?? []
  if (!re || !how) return 'unclear'
  const name = words.replace(re, '').replace(/^(?:the|an?)\s+/i, '').trim().toLowerCase()
  const to = CALLED[name] ?? [name, name.replace(/e?s$/, ''), name.replace(/s$/, '')].find((n) => (CARD_PARTS as readonly string[]).includes(n))
  return to ? { how, to: to as CardPart['part'] } : 'unclear'
}

/** Plants that cover the ground they are asked for on. With a count or an arrangement they are single plants instead. */
export const PLANTS = new Set<CardPart['part']>(['flowers', 'tall-grass', 'mushrooms', 'ferns', 'bushes'])

/** A tree's kind and what lies on it, from the GM's words: "bare", "frosted pine", "snowy round". */
export function treeStyle(p: CardPart): { kind?: 'pine' | 'bare' | 'round'; dress?: 'frost' | 'snow' } {
  const s = (p.style ?? '').toLowerCase()
  const dress = /frost|rime|\bic[ye]/.test(s) ? 'frost' : /snow/.test(s) ? 'snow' : undefined
  if (planted(p)) return { kind: planted(p)!.season === 'bare' ? 'bare' : 'round', ...(dress ? { dress } : {}) }
  const kind = /pine|fir\b|spruce/.test(s) ? 'pine' : /bare|dead/.test(s) ? 'bare' : /round/.test(s) || (s && !dress) ? 'round' : undefined
  return { ...(kind ? { kind } : {}), ...(dress ? { dress } : {}) }
}

/** A stone's width and height in metres, from its size in words: the size of a loaf, knee-high (the default) or a boulder. */
export function stoneSize(p: CardPart): [width: number, height: number] {
  const s = (p.style ?? '').toLowerCase()
  return /loaf|small|little|fist/.test(s) ? [0.5, 0.26] : /boulder|big|large|huge/.test(s) ? [2, 1.5] : [0.8, 0.52]
}
