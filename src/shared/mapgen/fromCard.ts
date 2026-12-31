/**
 * "Fight here": a battlemap of the place on a scene card. The card's kind of place picks the style; what its picture
 * shows (hearth, bar, stairs, well) stands on the same side and as near or far; the hour and any snow carry over.
 */
import { placeScene } from '../cardArt'
import { CITY } from '../cardCity'
import { stoneSize } from '../cardTypes'
import type { ObjectName } from '../mapObjects'
import type { CardArt, SceneCard } from '../places'
import type { GenerateOptions } from './index'
import type { BuildingKind, Feature } from './plans'
import type { OutdoorStyle } from './outdoor'

/** What a part of a picture is on a map. Things that hang on walls or stand far off have no square of their own. */
const AS: Partial<Record<string, ObjectName>> = {
  counter: 'counter',
  shelf: 'shelf',
  barrel: 'barrel',
  crate: 'crate',
  sacks: 'crate',
  table: 'table',
  hearth: 'hearth',
  forge: 'hearth',
  stall: 'stall',
  fountain: 'fountain',
  boat: 'rowboat',
  tent: 'tent',
  campfire: 'campfire',
  rocks: 'boulder',
  statue: 'statue',
  altar: 'altar',
  rug: 'rug',
  cart: 'cart',
  rack: 'weapon-rack',
  bench: 'bench',
  well: 'well',
  grave: 'grave',
  bed: 'bed',
  chest: 'chest',
  desk: 'desk',
  throne: 'throne',
  anvil: 'anvil',
  cage: 'cage',
  stairs: 'stairs-up',
  haystack: 'haystack',
  signpost: 'signpost',
  pillar: 'pillar',
  stone: 'boulder',
  bushes: 'bush',
  mushrooms: 'mushrooms',
  dummy: 'dummy',
  ...Object.fromEntries(Object.entries(CITY).flatMap(([part, { map }]) => (map ? [[part, map]] : [])))
}

type Place = { style: OutdoorStyle | 'building' | 'dungeon' | 'cave' | 'crypt' | 'mine'; building?: BuildingKind }

const LAYOUT: Record<NonNullable<CardArt['layout']>, Place | null> = {
  street: { style: 'street' },
  market: { style: 'market' },
  'tavern-inside': { style: 'building', building: 'inn' },
  'shop-inside': { style: 'building', building: 'shop' },
  'temple-inside': { style: 'building', building: 'temple' },
  hall: { style: 'building', building: 'keep' },
  docks: { style: 'docks' },
  'forest-clearing': { style: 'forest' },
  camp: { style: 'camp' },
  'cave-mouth': { style: 'mountain' },
  gate: { style: 'gate' },
  courtyard: { style: 'courtyard' },
  'house-inside': { style: 'building', building: 'house' },
  cellar: { style: 'dungeon' },
  'cave-inside': { style: 'cave' },
  bridge: { style: 'bridge' },
  pass: { style: 'mountain' },
  shore: { style: 'shore' },
  marsh: { style: 'swamp' },
  fields: { style: 'fields' },
  deck: { style: 'ship' },
  graveyard: { style: 'graveyard' },
  vineyard: { style: 'fields' },
  orchard: { style: 'forest' },
  'hop-garden': { style: 'fields' },
  'flower-fields': { style: 'fields' },
  farmyard: { style: 'fields' },
  pasture: { style: 'fields' },
  'water-mill': { style: 'village' },
  'village-green': { style: 'village' },
  landmark: null,
  blank: null
}

/** Words in the card's name that say it better than the layout: first match wins. Under a roof, or in the open. */
const MINE = /\b(?:(?:the|an?|old|iron|gold|silver|coal|salt|copper|tin|gem|mithral|dwarven|abandoned|flooded) mines?|mine ?shaft|mine ?head|mine ?works)\b/i
const INSIDE: [RegExp, Place][] = [
  [/\b(smithy|smith'?s|forge|foundry|armou?rer)/i, { style: 'building', building: 'smithy' }],
  [/\b(warehouse|storehouse|granary|boathouse)/i, { style: 'building', building: 'warehouse' }],
  [/\b(barracks?|guard ?house|garrison|watch ?house)\b/i, { style: 'building', building: 'barracks' }],
  [/\b(stables?|barn|byre|cow ?shed)\b/i, { style: 'building', building: 'stable' }],
  [/\b(sewers?|drains?)\b/i, { style: 'sewer' }],
  [/\b(crypts?|catacombs?|tombs?|barrow|ossuary)\b/i, { style: 'crypt' }],
  [/\b(prison|jail|gaol|dungeon cells?|cell ?block|lock-?up|oubliette)\b/i, { style: 'building', building: 'prison' }],
  [/\b(librar(?:y|ies)|archives?|scriptorium|reading room)\b/i, { style: 'building', building: 'library' }],
  [/\b(windmill|water ?mill|mill)\b/i, { style: 'building', building: 'mill' }],
  [/\b(bath ?house|baths|sauna)\b/i, { style: 'building', building: 'bathhouse' }],
  [/\b(theatre|theater|playhouse|opera)\b/i, { style: 'building', building: 'theatre' }],
  [/\b(guild ?hall|guild ?house|guild)\b/i, { style: 'building', building: 'guildhall' }],
  [MINE, { style: 'mine' }],
  [/\b(tower|lighthouse|belfry|spire)\b/i, { style: 'building', building: 'tower' }],
  [/\b(manor|mansion|villa|town ?house|estate)\b/i, { style: 'building', building: 'manor' }]
]
const OUTSIDE: [RegExp, Place][] = [
  [/\b(sewers?|drains?)\b/i, { style: 'sewer' }],
  [/\b(underdark|deep roads?|sunless)\b/i, { style: 'underdark' }],
  [MINE, { style: 'mine' }],
  [/\b(underwater|sea ?bed|sea ?floor|coral reef|reef|sunken|drowned)\b/i, { style: 'seabed' }],
  [/\b(airship|skyship|sky ?barge)\b/i, { style: 'airship' }],
  [/\b(sky ?islands?|floating islands?|astral|cloud(?:s|land)?)\b/i, { style: 'sky-islands' }],
  [/\b(colosseum|coliseum|arena|amphitheatre|fighting pit)\b/i, { style: 'arena' }],
  [/\b(battlefield|siege|trenches|front line)\b/i, { style: 'battlefield' }],
  [/\b(?:(?:city|town|north|south|east|west|main|castle)[ -])?(gate ?house|barbican|gates?)\b(?! (?:street|lane|road|row))/i, { style: 'gate' }],
  [/\b(courtyard|bailey|castle yard|training yard|parade ground)\b/i, { style: 'courtyard' }],
  [/\b(graveyard|cemetery|churchyard|burial ground)\b/i, { style: 'graveyard' }],
  [/\b(docks?|quays?|wharf|wharves|harbou?r|pier)\b/i, { style: 'docks' }],
  [/\b(deck|aboard|galleon|cog|caravel)\b/i, { style: 'ship' }],
  [/\b(market|bazaar|town square)\b/i, { style: 'market' }],
  [/\b(volcano|volcanic|caldera|lava)\b/i, { style: 'volcano' }],
  [/\b(jungle|rainforest)\b/i, { style: 'jungle' }],
  [/\b(canyon|gorge|ravine|gulch)\b/i, { style: 'canyon' }],
  [/\b(desert|dunes?|oasis)\b/i, { style: 'desert' }],
  [/\b(beach|shore|cove|strand)\b/i, { style: 'shore' }],
  [/\b(tundra|snowfield|ice ?field|glacier|frozen waste)/i, { style: 'snowfield' }],
  [/\b(farm|farmland|fields?|vineyard|pasture|orchard|mill)\b/i, { style: 'fields' }],
  [/\b(bridge|ford)\b/i, { style: 'bridge' }],
  [/\b(village|hamlet|farmstead)\b/i, { style: 'village' }],
  [/\b(swamp|marsh|bog|fen|mire)\b/i, { style: 'swamp' }],
  [/\b(forest|woods?|grove|glade)\b/i, { style: 'forest' }],
  [/\b(pass|cliffs?|mountain|crag|ledge)\b/i, { style: 'mountain' }],
  [/\b(hills?|downs|moors?|highlands?)\b/i, { style: 'hills' }],
  [/\b(river|riverbank|rapids|stream)\b/i, { style: 'river' }],
  [/\b(camp|campsite)\b/i, { style: 'camp' }],
  [/\b(street|alley|lane|row|city|town|district|quarter)\b/i, { style: 'street' }]
]
/** Pictures whose kind of place says enough by itself; the rest may be told apart by the name. */
const LOOSE_OUT = new Set(['blank', 'fields', 'gate', 'cave-mouth'])

const EASTERN = new Set<string>(['chinese', 'japanese'])
const SMALL = new Set(['shop-inside', 'house-inside', 'cellar'])

/** What the generator needs to make the place on this card. `art` is the picture as it looks now. */
export function mapFromCard(card: Pick<SceneCard, 'name' | 'subtitle'>, art: CardArt, id: string): Pick<GenerateOptions, 'style' | 'building' | 'size' | 'features' | 'time' | 'snow' | 'seed' | 'entrance' | 'condition' | 'region'> {
  const layout = art.layout ?? 'blank'
  const words = `${card.name}. ${card.subtitle ?? ''}`
  const { kind, size: room } = placeScene(art, id).set
  const by = (list: [RegExp, Place][]): Place | undefined => list.find(([re]) => re.test(words))?.[1]
  const place = (kind === 'room' ? (layout === 'tavern-inside' || layout === 'temple-inside' ? undefined : by(INSIDE)) : LOOSE_OUT.has(layout) ? (by(OUTSIDE) ?? (layout === 'blank' ? by(INSIDE) : undefined)) : undefined) ?? LAYOUT[layout] ?? { style: 'road' }
  // The same things on the same sides, each kind of thing on a side once, with how many there are.
  const features: Feature[] = []
  for (const it of placeScene(art, id).items) {
    const what = AS[it.p.part]
    // A stone you can step over is nothing on a map.
    if (!what || (it.p.part === 'stone' && stoneSize(it.p)[1] < 1)) continue
    const same = features.find((f) => f.what === what && f.side === it.side && f.depth === it.depth)
    if (same) same.count = Math.min(6, (same.count ?? 1) + 1)
    else features.push({ what, side: it.side, depth: it.depth, ...(it.p.color && (what === 'rug' || what === 'stall' || what === 'tent') ? { color: it.p.color } : {}) })
  }
  const time = art.time === 'night' ? 'night' : art.time === 'dusk' || art.time === 'dawn' ? 'dusk' : 'day'
  return {
    ...place,
    // As big as the room in the picture.
    ...(room === 'large' || room === 'huge' ? { size: 'large' as const } : room === 'tiny' || room === 'small' || (SMALL.has(layout) && !room) ? { size: 'small' as const } : {}),
    // The party comes in where the picture is seen from, so left and right on the map are left and right on the card.
    entrance: 's',
    time,
    // A burning or a ruined card is a burning or a ruined map.
    ...(art.damage === 'burning' ? { condition: 'burning' as const } : art.damage && art.damage !== 'damaged' ? { condition: 'ruined' as const } : {}),
    ...(art.houses && EASTERN.has(art.houses) ? { region: 'eastern' as const } : {}),
    ...(art.weather === 'snow' ? { snow: true } : {}),
    ...(features.length ? { features: features.slice(0, 24) } : {}),
    // The same card gives the same map.
    seed: `card ${id}`
  }
}
