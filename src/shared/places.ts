import { slug, TownSchema, type Town } from './town/words'
import { z } from 'zod'

/**
 * Places outside the battlemap: scene cards (shops, taverns, streets) and region or city
 * maps for travel. Both are recipes the app draws; the files are the source of truth.
 */

export const PLACE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

export const TIMES = ['dawn', 'day', 'dusk', 'night'] as const
export type TimeOfDay = (typeof TIMES)[number]

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like "#7a4a2a".')
const Pct = z.number().min(-20).max(120)

// ---------------------------------------------------------------- scene card art

export const CARD_LAYOUTS = [
  'street',
  'market',
  'tavern-inside',
  'shop-inside',
  'temple-inside',
  'hall',
  'docks',
  'forest-clearing',
  'camp',
  'cave-mouth',
  'gate',
  'courtyard',
  'house-inside',
  'cellar',
  'cave-inside',
  'bridge',
  'pass',
  'shore',
  'marsh',
  'fields',
  'deck',
  'graveyard',
  // The country (2026-12-25)
  'vineyard',
  'orchard',
  'hop-garden',
  'flower-fields',
  'farmyard',
  'pasture',
  'water-mill',
  'village-green',
  // A famous place of the campaign's own world, for the worlds that have them drawn (2026-12-27)
  'landmark',
  'blank'
] as const

export type CardLayout = (typeof CARD_LAYOUTS)[number]

/** Layouts under a roof (or the earth): the weather stays outside. */
export const INDOOR_LAYOUTS: readonly string[] = ['tavern-inside', 'shop-inside', 'temple-inside', 'hall', 'house-inside', 'cellar', 'cave-inside']

export const CARD_PARTS = [
  'hills',
  'mountains',
  'building',
  'tower',
  'tree',
  'counter',
  'shelf',
  'barrel',
  'crate',
  'table',
  'hearth',
  'lantern',
  'banner',
  'sign',
  'window',
  'door',
  'arch',
  'pillar',
  'candle',
  'stall',
  'fountain',
  'boat',
  'water',
  'road',
  'fence',
  'tent',
  'campfire',
  'rocks',
  'cave',
  'statue',
  'altar',
  'figure',
  'moon',
  'sun',
  'stars',
  'clouds',
  'smoke',
  'rug',
  'cart',
  'wall',
  'floor',
  'awning',
  'rack',
  'bench',
  'well',
  'sacks',
  'steps',
  'crowd',
  'knoll',
  'kiln',
  'ditch',
  'cliff',
  'bridge',
  'grave',
  'crops',
  'bed',
  'chest',
  'desk',
  'throne',
  'anvil',
  'forge',
  'cage',
  'stairs',
  'gallows',
  'haystack',
  'signpost',
  'windmill',
  'herd',
  'ground',
  'stone',
  'flowers',
  'tall-grass',
  'mushrooms',
  'ferns',
  'bushes',
  'dummy',
  // The things of a city (cardCity.ts)
  'brazier',
  'torch',
  'candelabra',
  'crystal',
  'portal',
  'guard-house',
  'gatehouse',
  'gateway',
  'pavilion',
  'guardian',
  'incense',
  'barricade',
  'armour-stand',
  'pillory',
  'seating',
  'chair',
  'shopfront',
  'notice-board',
  'trough',
  'hitching-post',
  'planter',
  'pump',
  'shrine',
  'sundial',
  'bell',
  'dovecote',
  'beehive',
  'bollard',
  'grate',
  'rubbish',
  'woodpile',
  'pet',
  'barrow',
  'basket',
  'pottery',
  'kegs',
  'workbench',
  'grindstone',
  'loom',
  'cauldron',
  'oven',
  'vat',
  'scaffold',
  'crane',
  'anchor',
  'stage',
  'carriage',
  'lectern',
  'curio',
  'bunting',
  'washing-line',
  'overpass',
  'hallway',
  // The things of the country (cardCountry.ts)
  'orchard',
  'barn',
  'watermill',
  'coop',
  'pigsty',
  'pen',
  'farm-gate',
  'wine-press',
  'ladder',
  'scarecrow',
  'plough',
  'churn',
  'drying-rack',
  'sheaves',
  'pergola',
  'milestone',
  'log',
  'hay-rack',
  // What fire and war leave (cardBroken.ts)
  'fire',
  'rubble',
  'wreckage',
  'chimney',
  'broken-wall',
  'crater',
  'battle-remains',
  // What builders need (cardWorks.ts)
  'materials'
] as const

/** How several of one part stand together. */
export const CARD_ARRANGE = ['row', 'ring', 'scattered'] as const
export const CARD_SHADOWS = ['away', 'toward', 'none'] as const

export const CARD_SIDES = ['left', 'centre', 'right'] as const
export const CARD_DEPTHS = ['front', 'middle', 'back'] as const
export const CARD_WEATHER = ['clear', 'heat', 'wind', 'cloudy', 'overcast', 'light rain', 'rain', 'heavy rain', 'storm', 'fog', 'snow'] as const
/** How clean the air is and how dark the nights: from far from any lamp to the smoke of great fires. */
export const CARD_AIR = ['wild', 'country', 'town', 'city', 'smoky', 'dusty'] as const
export type CardAir = (typeof CARD_AIR)[number]
/** What happened to a place or a thing: on fire, burnt just now, burnt years ago, knocked about, smashed to pieces, or fallen into ruin with age. */
export const CARD_DAMAGE = ['burning', 'burnt', 'burnt-long-ago', 'damaged', 'destroyed', 'ruined'] as const
export type Damage = (typeof CARD_DAMAGE)[number]
/** How far builders have come with a place or a house, from the first trench to the last tile; mending an old one; or given up years ago. */
export const CARD_WORKS = ['foundations', 'half-built', 'roofing', 'nearly-done', 'repairs', 'abandoned'] as const
export type Works = (typeof CARD_WORKS)[number]
export const CARD_SIZES = ['tiny', 'small', 'medium', 'large', 'huge'] as const
export type CardSize = (typeof CARD_SIZES)[number]
export const SIZE_WAY = /^\s*(?:tiny|small|medium|large|huge|\d{1,3}(?:\s*(?:x|×|by)\s*\d{1,3}){1,2}\s*(?:ft|feet|foot|')?)\s*$/i
/** What is missing of a room's roof: a hole, one half of it, or all. */
export const CARD_ROOFS = ['hole', 'half', 'gone'] as const
export type CardRoof = (typeof CARD_ROOFS)[number]
export const CARD_CROWDS = ['none', 'thin', 'busy', 'packed'] as const
/** How well off a place is, and what sort of place: they pick its walls, furniture, lamps and what hangs about. */
export const CARD_WEALTH = ['poor', 'plain', 'rich'] as const
export type CardWealth = (typeof CARD_WEALTH)[number]
export const CARD_FLAVOURS = ['harbour', 'country', 'city', 'military', 'scholarly', 'holy', 'hunting', 'arcane', 'shady'] as const
export type CardFlavour = (typeof CARD_FLAVOURS)[number]

/** How the houses are built: a way for each part of the world. */
export const CARD_HOUSES = ['timber', 'brick', 'townhouse', 'patterned', 'stone', 'chinese', 'japanese', 'indian'] as const
export type CardHouses = (typeof CARD_HOUSES)[number]

/**
 * One thing in the picture, placed by words: `side` (left, centre, right) and `depth` (front, middle, back). The app
 * works out where it stands and how big it is (every part has its real size), and puts doors, windows, signs and
 * shelves on the nearest wall or house. Old recipes gave a box in percent instead (x the centre, y the bottom); those
 * numbers are still read, as a side and a depth.
 */
export const CardPartSchema = z.object({
  part: z.enum(CARD_PARTS),
  side: z.enum(CARD_SIDES).optional(),
  depth: z.enum(CARD_DEPTHS).optional(),
  /** Tied to another part of the same picture: "on cart", "beside building", "behind tent", "across road", "around campfire". */
  at: z.string().max(40).optional(),
  x: Pct.optional(),
  y: Pct.optional(),
  w: z.number().min(1).max(120).optional(),
  h: z.number().min(1).max(120).optional(),
  color: Color.optional(),
  color2: Color.optional(),
  /** building/tower roof, tree kind, shelf goods, what a ground patch is, a stone's size, how thick plants grow... */
  style: z.string().max(32).optional(),
  arrange: z.enum(CARD_ARRANGE).optional(),
  /** A ground patch ends in a neat line, or fades out. */
  edge: z.enum(['sharp', 'soft']).optional(),
  /** Which way its front is turned: us, away, left, right, half left, half right (it finds a fitting turn by itself). */
  facing: z.string().max(20).optional(),
  count: z.number().int().min(1).max(40).optional(),
  text: z.string().max(40).optional(),
  lit: z.boolean().optional(),
  flip: z.boolean().optional(),
  /** What happened to this one thing; the whole card has its own. */
  damage: z.enum(CARD_DAMAGE).optional(),
  /** This one building is going up or being mended; the whole card has its own. */
  works: z.enum(CARD_WORKS).optional()
})
export type CardPart = z.infer<typeof CardPartSchema>

export const CardArtSchema = z.object({
  layout: z.enum(CARD_LAYOUTS).optional().describe('A base picture; parts are drawn on top'),
  place: z.string().max(40).optional().describe('For landmark: which of this world\'s famous places'),
  time: z.enum(TIMES).optional(),
  weather: z.enum(CARD_WEATHER).optional(),
  air: z.enum(CARD_AIR).optional().describe('How clean the air is: how many stars, how much haze, the glow of lamps on the sky'),
  /** The campaign's day, for the kind of sky and the moon. The app sets it. */
  day: z.number().int().optional(),
  /** How the moon stands on that day by the campaign's calendar: 0 new, 0.5 full. The app sets it. */
  moon: z.number().min(0).max(1).optional(),
  /** Keep the time and weather above whatever the campaign's clock says (a lasting night, a vision, a memory). */
  hold: z.boolean().optional(),
  /** One of CARD_SIZES, or its width, length and height in feet. Read by `readSize` (cardSize.ts). */
  size: z
    .string()
    .max(30)
    .regex(SIZE_WAY, 'Say tiny, small, medium, large or huge, or give feet: "40 x 80 ft" (width x length) or "40 x 80 x 30 ft" (and height).')
    .optional()
    .describe('How big a room is: tiny, small, medium, large, huge, or feet as "40 x 80 ft" (width x length, x height)'),
  roof: z.enum(CARD_ROOFS).optional().describe('A room with a hole in its roof, half of it gone, or open to the sky'),
  wealth: z.enum(CARD_WEALTH).optional(),
  flavour: z.enum(CARD_FLAVOURS).optional(),
  houses: z.enum(CARD_HOUSES).optional().describe('How houses are built here; keep it the same across a region'),
  /** A vague, faceless crowd filling the place; individual people are never drawn. */
  crowd: z.enum(CARD_CROWDS).optional(),
  /** The whole place lies in ruins: broken walls and towers, roofless houses, rubble. */
  ruined: z.boolean().optional(),
  /** What happened to the whole place: every house, tree and thing in it shows it, each in its own way. */
  damage: z.enum(CARD_DAMAGE).optional(),
  /** Builders are at work on the place: every building shows it, not all as far along. With `damage`: being rebuilt. */
  works: z.enum(CARD_WORKS).optional(),
  /** Which way shadows fall from the sun or moon; anything but "away" is a clue that something is wrong. */
  shadows: z.enum(CARD_SHADOWS).optional(),
  palette: z
    .object({ sky: Color.optional(), ground: Color.optional(), wall: Color.optional(), wood: Color.optional(), accent: Color.optional() })
    .optional(),
  parts: z.array(CardPartSchema).max(80).optional(),
  /** Where the ground meets the sky or the back wall, in % from the top. Worked out from the parts when left out. */
  horizon: Pct.optional(),
  seed: z.number().int().min(0).max(1e9).optional()
})
export type CardArt = z.infer<typeof CardArtSchema>

// ---------------------------------------------------------------- the clock and the sky over a card

export const WEATHER = ['clear', 'cloudy', 'fog', 'light rain', 'heavy rain', 'storm', 'snow', 'blizzard', 'wind', 'sandstorm', 'heat'] as const
export type Weather = (typeof WEATHER)[number]
export type CardWeather = (typeof CARD_WEATHER)[number]

/** The weather on a day of the campaign (it says nothing about any other day). */
export const DayWeatherSchema = z.object({ day: z.number().int().min(1), is: z.enum(WEATHER) })

export const CardClockSchema = z.object({ day: z.number().int().min(1), time: z.enum(TIMES).optional(), weather: z.enum(WEATHER).optional() })
/** The day, the time of day and today's weather, as far as they are known. */
export type CardClock = z.infer<typeof CardClockSchema>

/** A picture's weather as a day's weather: every other word is the same for both. */
export const pictured = (w: Weather): CardWeather => (w === 'blizzard' ? 'snow' : w === 'sandstorm' ? 'wind' : w)
export const weatherOf = (s: CardWeather): Weather => (s === 'overcast' ? 'cloudy' : s === 'rain' ? 'light rain' : s)

export function clockOf(c: { day?: number; time?: TimeOfDay; weather?: { day: number; is: Weather } } | undefined | null): CardClock {
  const day = c?.day ?? 1
  return { day, ...(c?.time ? { time: c.time } : {}), ...(c?.weather?.day === day ? { weather: c.weather.is } : {}) }
}

/**
 * The picture as it looks now: its time and weather follow the campaign's clock once that has moved on since the
 * picture was written. The recipe on disk stays as the GM wrote it.
 */
export function artNow(card: Pick<SceneCard, 'art' | 'drawnAt'>, now: CardClock & { moon?: number }): CardArt {
  const art = card.art ?? { layout: 'blank' }
  if (art.hold) return art
  const then = card.drawnAt
  const sameDay = then?.day === now.day
  const time = now.time && !(art.time && sameDay && then?.time === now.time) ? now.time : art.time
  // The recipe's own word stays when it says the same (rain on a day of light rain).
  const weather = now.weather && !(art.weather && (weatherOf(art.weather) === now.weather || (sameDay && then?.weather === now.weather))) ? pictured(now.weather) : art.weather
  return { ...art, day: now.day, moon: now.moon, ...(time ? { time } : {}), ...(weather ? { weather } : {}) }
}

// ---------------------------------------------------------------- scene cards

export const WareSchema = z.object({
  id: z.string().regex(PLACE_ID_RE).optional(),
  name: z.string().min(1).max(80),
  price: z.string().min(1).max(40).describe('e.g. "1 gp", "5 sp", "2 gp 5 sp"'),
  stock: z.number().int().min(0).max(100000).nullable().optional().describe('How many are left; leave out for plenty'),
  /** Units per purchase: "Arrows (20)" sells 20 arrows for the price. */
  bundle: z.number().int().min(1).max(1000).optional(),
  description: z.string().max(300).optional(),
  weight: z.number().min(0).max(10000).optional().describe('lb per purchase'),
  rules: z.string().max(120).optional().describe('Rules library entry to show'),
  /** A resource on the sheet to add to instead of the inventory (e.g. "Arrows"). */
  ammo: z.string().max(80).optional(),
  hidden: z.boolean().optional()
})
export type Ware = z.infer<typeof WareSchema>

/** What a shop pays for things the player sells. Without it, every sale is a talk with the shopkeeper. */
export const BuysSchema = z.object({
  rate: z.number().min(0.01).max(2).describe('Share of the price new: 0.5 = half'),
  wants: z.array(z.string().min(2).max(40)).max(12).optional().describe('Only these: inventory headings (weapons, armour, gear, clothing, valuables...) or words in the name; leave out for anything'),
  note: z.string().max(200).optional().describe('One line the player sees: "Hollin pays about half, and never touches church silver."')
})

/** One thing on the player's sheet at a shop's counter. Prices in the smallest coin. */
export interface SellOffer {
  id: string
  name: string
  qty: number
  notes?: string
  equipped?: boolean
  /** What the shop gives for one; null: ask. */
  each: number | null
  /** What one costs new. */
  cost?: number
  /** Not something this shop buys. */
  refused?: boolean
}

export const SceneCardSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(80),
  subtitle: z.string().max(120).optional(),
  mood: z.string().max(1200).optional(),
  art: CardArtSchema.optional(),
  npcs: z.array(z.string().max(64)).max(16).optional().describe('NPC card ids (only revealed cards are shown)'),
  things: z.array(z.string().min(1).max(160)).max(16).optional(),
  ambience: z.string().max(400).nullable().optional(),
  music: z.string().max(400).nullable().optional(),
  shop: z
    .object({
      name: z.string().max(80).optional(),
      note: z.string().max(300).optional(),
      wares: z.array(WareSchema).max(80),
      buys: BuysSchema.optional()
    })
    .optional(),
  gmNotes: z.string().max(20000).optional(),
  /** The campaign's clock when the picture was last written: until it moves on, the picture's own time and weather count. */
  drawnAt: CardClockSchema.optional()
})
export type SceneCard = z.infer<typeof SceneCardSchema>

export interface WareView {
  id: string
  name: string
  price: string
  /** In the smallest coin. */
  cost: number
  stock: number | null
  bundle: number
  description?: string
  weight?: number
  rules?: string
}

export interface CardNpcView {
  id: string
  name: string
  attitude?: string
  portrait?: string
}

export interface SceneCardView {
  id: string
  name: string
  subtitle?: string
  mood?: string
  art: CardArt
  npcs: CardNpcView[]
  things: string[]
  shop?: { name?: string; note?: string; wares: WareView[]; buys?: { rate: number; note?: string } }
}

// ---------------------------------------------------------------- region and city maps

const Pt = z.tuple([z.number().min(-1000).max(100000), z.number().min(-1000).max(100000)])
const Pts = (min: number) => z.array(Pt).min(min).max(400)

export const FEATURE_KINDS = [
  'land',
  'sea',
  'lake',
  'river',
  'road',
  'track',
  'forest',
  'hills',
  'mountains',
  'marsh',
  'farmland',
  'desert',
  'wall',
  'district',
  'street',
  'block',
  'park',
  'label'
] as const
export type FeatureKind = (typeof FEATURE_KINDS)[number]

/** Lines (river, road, track, wall, street) need 2 points; areas need 3; a label needs one point and text. */
export const FeatureSchema = z.object({
  kind: z.enum(FEATURE_KINDS),
  points: Pts(1),
  name: z.string().max(60).optional().describe('Written along or inside it'),
  text: z.string().max(60).optional().describe('label: the words'),
  width: z.number().min(0.01).max(50).optional().describe('Lines: width in miles (streets: a few hundredths)'),
  size: z.number().min(0.2).max(4).optional().describe('label: text size (1 = normal)'),
  hidden: z.boolean().optional()
})
export type Feature = z.infer<typeof FeatureSchema>

export const MARKS = [
  'city',
  'town',
  'village',
  'keep',
  'castle',
  'tower',
  'ruin',
  'temple',
  'camp',
  'cave',
  'port',
  'bridge',
  'inn',
  'shrine',
  'landmark',
  'gate',
  'market',
  'house'
] as const

/** One of the player's own notes about a place on a map. */
export const PlaceNoteSchema = z.object({ text: z.string().min(1).max(300), day: z.number().int().min(1).optional() })
export type PlaceNote = z.infer<typeof PlaceNoteSchema>

export const MapPlaceSchema = z.object({
  id: z.string().regex(PLACE_ID_RE),
  name: z.string().min(1).max(60),
  x: z.number().min(-1000).max(100000),
  y: z.number().min(-1000).max(100000),
  mark: z.enum(MARKS).optional(),
  note: z.string().max(300).optional().describe('One line about it, for the player to read'),
  about: z.string().max(3000).optional().describe('What the player knows about it, for them to read when they open the place: a few short paragraphs'),
  card: z.string().max(64).optional().describe('A scene card for this place'),
  scene: z.string().max(64).optional().describe('A battlemap scene for this place'),
  lore: z.string().max(200).optional().describe("A section of the world's lore about this place (read_lore id)"),
  drawn: z.boolean().optional().describe('Picture maps: the place is already drawn on the picture, so only a click spot is added'),
  hidden: z.boolean().optional(),
  notes: z.array(PlaceNoteSchema).max(50).optional().describe("The player's own notes; the app keeps them")
})
export type MapPlace = z.infer<typeof MapPlaceSchema>

export const PACES = ['slow', 'normal', 'fast'] as const
export type Pace = (typeof PACES)[number]

export const TravelEntrySchema = z.object({
  day: z.number().int().min(1),
  days: z.number().min(0),
  from: z.string().max(80),
  to: z.string().max(80),
  miles: z.number().min(0),
  pace: z.enum(PACES).optional(),
  weather: z.enum(WEATHER).optional(),
  time: z.enum(TIMES).optional(),
  note: z.string().max(300).optional()
})
export type TravelEntry = z.infer<typeof TravelEntrySchema>

export const PinSchema = z.object({ x: z.number(), y: z.number(), text: z.string().min(1).max(200), by: z.enum(['gm', 'player']) })
export type Pin = z.infer<typeof PinSchema>

export const RegionMapSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(80),
  kind: z.enum(['region', 'city']).default('region'),
  width: z.number().min(0.1).max(5000).describe('Miles across'),
  height: z.number().min(0.1).max(5000).describe('Miles down'),
  /** Unlocked for the Maps tab. */
  revealed: z.boolean().optional(),
  features: z.array(FeatureSchema).max(400).default([]),
  places: z.array(MapPlaceSchema).max(200).default([]),
  /** A town grown from a few words: the app draws its streets, houses and walls (see town/grow.ts). */
  town: TownSchema.optional(),
  party: z.object({ x: z.number(), y: z.number() }).nullable().optional(),
  log: z.array(TravelEntrySchema).max(2000).default([]),
  pins: z.array(PinSchema).max(200).default([]),
  ambience: z.string().max(400).nullable().optional(),
  music: z.string().max(400).nullable().optional(),
  seed: z.number().int().min(0).max(1e9).optional(),
  /** A picture the map is drawn on: "world:<file in the world folder>" or a picture in the campaign folder. */
  image: z.string().max(300).optional(),
  gmNotes: z.string().max(20000).optional()
})
export type RegionMap = z.infer<typeof RegionMapSchema>

/** Where the window loads a map picture from (the campaign folder, or the linked world's folder). */
export function mapImageUrl(ref: string): string {
  const world = /^world:(.+)$/i.exec(ref)
  const rel = (world ? world[1] : ref).replace(/\\/g, '/').replace(/^\/+/, '')
  return `tabletop-asset://${world ? 'world' : 'campaign'}/${rel.split('/').map(encodeURIComponent).join('/')}`
}

/** A place as the window sees it. */
export type MapPlaceView = Omit<MapPlace, 'hidden'> & { visited?: true }

/** What opens when the player clicks a place: what they know of it, and what they saw when they were there. */
export interface PlacePage {
  /** The party is there now. */
  here: boolean
  visited: boolean
  /** The campaign day they were last there, when it is known. */
  last?: number
  /** The scene as they last saw it. */
  scene?: { id: string; art: CardArt }
  people: CardNpcView[]
}

export type PlaceNoteEdit = { action: 'add'; text: string } | { action: 'delete'; index: number; was: string }

export interface RegionMapView {
  id: string
  name: string
  kind: 'region' | 'city'
  width: number
  height: number
  seed: number
  features: Feature[]
  places: MapPlaceView[]
  party: { x: number; y: number } | null
  log: TravelEntry[]
  pins: (Pin & { index: number })[]
  image?: string
  /** What the town is grown from. */
  town?: Town
}

/** What the table shows: the battlemap, a scene card or a region map. */
export const ViewRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('battlemap') }),
  z.object({ kind: z.literal('card'), id: z.string().regex(PLACE_ID_RE) }),
  z.object({ kind: z.literal('region'), id: z.string().regex(PLACE_ID_RE) })
])
export type ViewRef = z.infer<typeof ViewRefSchema>

// ---------------------------------------------------------------- checks the schema can't do

export function checkMap(m: RegionMap): void {
  m.features.forEach((f, i) => {
    const lines = ['river', 'road', 'track', 'wall', 'street']
    const need = f.kind === 'label' ? 1 : lines.includes(f.kind) ? 2 : 3
    if (f.points.length < need) throw new Error(`feature #${i + 1} (${f.kind}) needs at least ${need} point${need === 1 ? '' : 's'}.`)
    if (f.kind === 'label' && !f.text && !f.name) throw new Error(`feature #${i + 1} (label) needs text.`)
  })
  const ids = new Set<string>()
  m.places.forEach((p) => {
    if (ids.has(p.id)) throw new Error(`Two places have the id "${p.id}".`)
    ids.add(p.id)
  })
}

// ---------------------------------------------------------------- views (what the window may see)

export function cardView(id: string, c: SceneCard, currency: Coin[], npc: (id: string) => CardNpcView | null, art: CardArt = c.art ?? { layout: 'blank' }): SceneCardView {
  return {
    id,
    name: c.name,
    ...(c.subtitle ? { subtitle: c.subtitle } : {}),
    ...(c.mood ? { mood: c.mood } : {}),
    art,
    npcs: (c.npcs ?? []).map(npc).filter((n): n is CardNpcView => !!n),
    things: c.things ?? [],
    ...(c.shop
      ? {
          shop: {
            ...(c.shop.name ? { name: c.shop.name } : {}),
            ...(c.shop.note ? { note: c.shop.note } : {}),
            ...(c.shop.buys ? { buys: { rate: c.shop.buys.rate, ...(c.shop.buys.note ? { note: c.shop.buys.note } : {}) } } : {}),
            wares: c.shop.wares
              .map((w, i) => ({ w, i }))
              .filter(({ w }) => !w.hidden)
              .map(({ w, i }) => {
                let cost = 0
                try {
                  cost = parsePrice(w.price, currency)
                } catch {
                  cost = 0
                }
                return {
                  id: wareId(w, i),
                  name: w.name,
                  price: w.price,
                  cost,
                  stock: w.stock ?? null,
                  bundle: w.bundle ?? 1,
                  ...(w.description ? { description: w.description } : {}),
                  ...(w.weight !== undefined ? { weight: w.weight } : {}),
                  ...(w.rules ? { rules: w.rules } : {})
                }
              })
          }
        }
      : {})
  }
}

export function wareId(w: Ware, index: number): string {
  return w.id ?? (w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `ware-${index + 1}`)
}

export function mapView(id: string, m: RegionMap, been: (p: MapPlace) => boolean = () => false): RegionMapView {
  return {
    id,
    name: m.name,
    kind: m.kind,
    width: m.width,
    height: m.height,
    seed: m.seed ?? hashSeed(id),
    features: m.features.filter((f) => !f.hidden).map(({ hidden: _h, ...f }) => f),
    places: m.places.filter((p) => !p.hidden).map(({ hidden: _h, ...p }) => (been({ ...p }) ? { ...p, visited: true as const } : p)),
    party: m.party ?? null,
    log: m.log,
    pins: m.pins.map((p, index) => ({ ...p, index })),
    ...(m.image ? { image: m.image } : {}),
    ...(m.town ? { town: townShown(m.town, m.places) } : {})
  }
}

/** The recipe without the GM's words, and without the names of what is still hidden. */
function townShown(town: Town, places: MapPlace[]): Town {
  const { about: _about, ...rest } = town
  const secret = new Set(places.filter((p) => p.hidden).flatMap((p) => [p.id, p.name.toLowerCase()]))
  return {
    ...rest,
    sites: town.sites.map((s) => (s.name && [s.id ?? slug(s.name), slug(s.name), s.name.toLowerCase()].some((x) => secret.has(x)) ? { what: s.what, ...(s.side ? { side: s.side } : {}) } : s)),
    districts: town.districts.filter((d) => !secret.has(d.name.toLowerCase()) && !secret.has(slug(d.name)))
  }
}

export function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// ---------------------------------------------------------------- coins

export interface Coin {
  key: string
  value: number
  label?: string
}

export const DEFAULT_CURRENCY: Coin[] = [
  { key: 'cp', value: 1 },
  { key: 'sp', value: 10 },
  { key: 'ep', value: 50 },
  { key: 'gp', value: 100 },
  { key: 'pp', value: 1000 }
]

export class CoinError extends Error {}

/** "2 gp 5 sp" → 250 (in the smallest coin). */
export function parsePrice(price: string, currency: Coin[] = DEFAULT_CURRENCY): number {
  const s = price.trim().toLowerCase().replace(/,/g, '')
  if (/^(free|0)$/.test(s)) return 0
  const re = /(\d+(?:\.\d+)?)\s*([a-z]+)/g
  let total = 0
  let m: RegExpExecArray | null
  let used = ''
  while ((m = re.exec(s))) {
    const coin = currency.find((c) => (c.label ?? c.key).toLowerCase() === m![2] || c.key.toLowerCase() === m![2])
    if (!coin) throw new CoinError(`"${price}": unknown coin "${m[2]}". Coins: ${currency.map((c) => c.label ?? c.key).join(', ')}.`)
    total += Number(m[1]) * coin.value
    used += m[0]
  }
  if (!used) throw new CoinError(`"${price}" is not a price. Write it like "1 gp", "5 sp" or "2 gp 5 sp".`)
  return Math.round(total)
}

/** 250 → "2 gp 5 sp" (largest coins first, electrum left out). */
export function formatCoins(amount: number, currency: Coin[] = DEFAULT_CURRENCY): string {
  const coins = [...currency].filter((c) => c.key !== 'ep').sort((a, b) => b.value - a.value)
  let left = Math.max(0, Math.round(amount))
  const parts: string[] = []
  for (const c of coins) {
    if (c.key === 'pp') continue
    const n = Math.floor(left / c.value)
    if (n) parts.push(`${n} ${c.label ?? c.key}`)
    left -= n * c.value
  }
  return parts.join(' ') || `0 ${coins[coins.length - 1]?.label ?? 'cp'}`
}

export type Purse = Record<string, number>

export function purseValue(purse: Purse, currency: Coin[] = DEFAULT_CURRENCY): number {
  return currency.reduce((n, c) => n + Math.max(0, Math.floor(purse[c.key] ?? 0)) * c.value, 0)
}

export function describePurse(purse: Purse, currency: Coin[] = DEFAULT_CURRENCY): string {
  const parts = [...currency]
    .sort((a, b) => b.value - a.value)
    .filter((c) => (purse[c.key] ?? 0) > 0)
    .map((c) => `${purse[c.key]} ${c.label ?? c.key}`)
  return parts.join(' ') || 'no coins'
}

/**
 * Pay `cost` like a sensible shopper: exact coins where possible (largest first, electrum
 * only if there's no other way), otherwise break the smallest coin that covers the rest and
 * take the change in the coins below it. Returns the new purse.
 */
export function pay(purse: Purse, cost: number, currency: Coin[] = DEFAULT_CURRENCY): Purse {
  const coins = [...currency].sort((a, b) => b.value - a.value)
  const have = (k: string): number => Math.max(0, Math.floor(purse[k] ?? 0))
  if (purseValue(purse, currency) < cost) {
    throw new CoinError(`Not enough coin: you have ${describePurse(purse, currency)}, and it costs ${formatCoins(cost, currency)}.`)
  }
  const out: Purse = { ...purse }
  for (const c of coins) out[c.key] = have(c.key)
  let left = cost
  // 1. Exact coins, largest first, keeping electrum for last.
  const order = [...coins.filter((c) => c.key !== 'ep'), ...coins.filter((c) => c.key === 'ep')]
  for (const c of order) {
    const n = Math.min(out[c.key], Math.floor(left / c.value))
    out[c.key] -= n
    left -= n * c.value
  }
  if (left === 0) return out
  // 2. Break the smallest coin that covers the rest (or several of the largest).
  const asc = [...coins].reverse()
  const breaker = asc.find((c) => c.value >= left && out[c.key] > 0)
  if (breaker) {
    out[breaker.key] -= 1
    let change = breaker.value - left
    for (const c of coins.filter((x) => x.value < breaker.value && x.key !== 'ep')) {
      const n = Math.floor(change / c.value)
      out[c.key] += n
      change -= n * c.value
    }
    return out
  }
  // 3. Only small coins left in odd amounts: pay with the smallest coins we still have.
  for (const c of asc) {
    while (left > 0 && out[c.key] > 0) {
      out[c.key] -= 1
      left -= c.value
    }
  }
  if (left < 0) {
    let change = -left
    for (const c of coins.filter((x) => x.key !== 'ep')) {
      const n = Math.floor(change / c.value)
      out[c.key] += n
      change -= n * c.value
    }
  }
  return out
}

// ---------------------------------------------------------------- travel

export const DEFAULT_PACE: Record<Pace, number> = { slow: 18, normal: 24, fast: 30 }

export function routeMiles(points: { x: number; y: number }[]): number {
  let d = 0
  for (let i = 1; i < points.length; i++) d += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
  return Math.round(d * 10) / 10
}

/** Days of travel, in half days (at least half a day for any distance). */
export function travelDays(miles: number, pace: Pace, perDay: Record<Pace, number> = DEFAULT_PACE): number {
  if (miles <= 0) return 0
  return Math.max(0.5, Math.ceil((miles / perDay[pace]) * 2) / 2)
}

export function daysText(d: number): string {
  if (d === 0.5) return 'half a day'
  if (d === 1) return '1 day'
  return `${d % 1 ? d.toFixed(1) : d} days`
}
