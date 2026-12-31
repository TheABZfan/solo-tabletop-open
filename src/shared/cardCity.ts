import type { ObjectName } from './mapObjects'
import type { CardPart } from './places'

/**
 * The common things of a fantasy medieval city (2026-12-23): every part's styles, the ground each takes and how it
 * behaves. The other files read this table (sizes and tops in cardSpace.ts, finding a spot in cardSettle.ts, the map in
 * mapgen/fromCard.ts); cardBuilds.ts lists what draws them. A new thing is a line here, a name in CARD_PARTS and a builder.
 */

type Part = CardPart['part']
/** The ground it takes in metres, [left, right, near, far] from where it stands, and its height. */
export type Foot = [left: number, right: number, near: number, far: number, height: number]

export interface CityPart {
  /** The first is what you get when the GM names none; the words are other ways to say it. */
  styles: [name: string, foot: Foot, words?: RegExp][]
  /** Drawn `count` times. */
  many?: boolean
  /** Things can stand on it: how high its top is, and how far it reaches to each side. */
  top?: [height: number, reach: number]
  /** Belongs by a wall or the houses, out of the way. */
  wall?: boolean
  /** Looks wrong when its foot is hidden. */
  rooted?: boolean
  /** Never in a room. */
  outside?: boolean
  /** Casts no long shadow of its own. */
  low?: boolean
  /** What the GM is told it is, when that differs from its name. */
  name?: string
  /** What it is on a battlemap. */
  map?: ObjectName
}

export const CITY: Partial<Record<Part, CityPart>> = {
  // Fire and light
  brazier: {
    styles: [
      ['basket', [-0.35, 0.35, -0.3, 0.3, 1.5]],
      ['bowl', [-0.5, 0.5, -0.4, 0.4, 1.7], /stone|pedestal|marble/],
      ['tripod', [-0.42, 0.42, -0.35, 0.35, 1.8], /bronze|brass|temple/],
      ['cresset', [-0.3, 0.3, -0.25, 0.25, 3.2], /pole|tall|post|high/],
      ['hanging', [-0.65, 0.65, -0.3, 0.3, 2.3], /chain|hung/],
      ['dragon', [-0.5, 0.5, -0.4, 0.4, 2], /serpent|beast|claw/]
    ],
    many: true,
    rooted: true,
    map: 'brazier'
  },
  candelabra: { styles: [['iron', [-0.4, 0.4, -0.2, 0.2, 1.85]], ['gold', [-0.4, 0.4, -0.2, 0.2, 1.85], /brass|silver|fine/]], many: true, map: 'brazier' },
  crystal: {
    styles: [
      ['cluster', [-0.6, 0.6, -0.35, 0.35, 1.3]],
      ['floating', [-0.5, 0.5, -0.35, 0.35, 2.5], /float|hover|air/],
      ['lamp', [-0.25, 0.25, -0.2, 0.2, 3.5], /post|street|pole/]
    ],
    many: true,
    map: 'crystals'
  },
  portal: { styles: [['stone', [-1.4, 1.4, -0.4, 0.4, 3.3]]], rooted: true },
  // The watch
  'guard-house': {
    styles: [
      ['post', [-1.75, 1.75, 0, 2.6, 4]],
      ['room', [-1.4, 1.4, 0, 2.1, 4], /lean|against|attached|built/],
      ['turret', [-1.25, 1.25, 0, 2.5, 8], /round|spire/],
      ['box', [-0.62, 0.62, 0, 1.1, 2.8], /sentry|booth|striped/],
      ['lookout', [-1.35, 1.35, 0, 2.3, 6.4], /tower|platform|watch/]
    ],
    many: true,
    rooted: true,
    outside: true,
    name: 'guard house'
  },
  gatehouse: { styles: [['plain', [-2.9, 2.9, 0, 3.8, 7.1]], ['guarded', [-2.9, 2.9, 0, 3.8, 10.8], /guard|room|chamber|timber|roof|top/]], rooted: true, outside: true },
  // The lands of the east (cardEastYard.ts)
  gateway: {
    styles: [
      ['paifang', [-3.7, 3.7, -0.75, 0.75, 6.2], /^(?!.*moon).*(?:chin|pailou|memorial)/],
      ['torii', [-2.35, 2.35, -0.3, 0.3, 4.8], /japan|shinto|shrine/],
      ['torana', [-2.2, 2.2, -0.4, 0.4, 5.4], /indian|hindu|stupa|carved/],
      ['moon gate', [-3.2, 3.2, -0.4, 0.4, 3.5], /moon|round|circ|garden/]
    ],
    rooted: true,
    outside: true
  },
  pavilion: {
    styles: [
      ['chinese', [-2.3, 2.3, -2.3, 2.3, 5.6]],
      ['japanese', [-2, 2, -2, 2, 4.2], /thatch|tea/],
      ['indian', [-2, 2, -2, 2, 5.4], /dome|chhatri|marble/]
    ],
    rooted: true,
    outside: true
  },
  guardian: {
    styles: [
      ['lion', [-0.5, 0.5, -0.65, 0.65, 2.2], /dog|shishi/],
      ['fox', [-0.5, 0.5, -0.65, 0.65, 2.2], /kitsune/],
      ['elephant', [-0.65, 0.65, -0.95, 0.95, 2.3]],
      ['serpent', [-0.6, 0.6, -0.65, 0.65, 2.8], /naga|snake|cobra/],
      ['dragon', [-0.5, 0.5, -0.65, 0.65, 2.4]],
      ['tortoise', [-0.62, 0.62, -0.95, 0.95, 2.6], /turtle/]
    ],
    many: true,
    rooted: true,
    name: 'guardian statue',
    map: 'statue'
  },
  incense: { styles: [['open', [-0.75, 0.75, -0.6, 0.6, 1.6]], ['roofed', [-0.75, 0.75, -0.6, 0.6, 2.4], /roof|cover|great|big|large/]], name: 'incense burner', map: 'brazier' },
  barricade: { styles: [['spikes', [-1.5, 1.5, -0.5, 0.5, 1.3]], ['planks', [-1.5, 1.5, -0.35, 0.45, 1.3], /plank|wood|board|furniture/]], many: true },
  'armour-stand': { styles: [['plate', [-0.45, 0.45, -0.3, 0.3, 1.9]], ['mail', [-0.45, 0.45, -0.3, 0.3, 1.9], /chain|leather/]], many: true, wall: true, name: 'armour stand', map: 'dummy' },
  pillory: { styles: [['pillory', [-0.95, 0.95, -0.7, 0.7, 2.3]], ['stocks', [-1, 1, -0.3, 0.4, 0.95], /stock|leg|foot/]], rooted: true, outside: true },
  // Somewhere to sit
  seating: {
    styles: [
      ['round', [-1.4, 1.4, -0.85, 0.85, 1.1]],
      ['long', [-1.45, 1.45, -0.95, 0.95, 1], /trestle|bench|feast/],
      ['barrel', [-1, 1, -0.6, 0.6, 1.1], /cask|keg/],
      ['game', [-1.05, 1.05, -0.45, 0.45, 1.1], /chess|dice|card|board/]
    ],
    many: true,
    top: [0.8, 0.5],
    name: 'table with chairs',
    map: 'round-table'
  },
  chair: {
    styles: [['wooden', [-0.3, 0.3, -0.28, 0.28, 1.05]], ['stool', [-0.24, 0.24, -0.2, 0.2, 0.5]], ['armchair', [-0.48, 0.48, -0.4, 0.4, 1.2], /arm|soft|easy|cushion|upholster/]],
    many: true,
    map: 'chair'
  },
  // The street
  'notice-board': { styles: [['roofed', [-1, 1, -0.2, 0.25, 2.5]], ['post', [-0.45, 0.45, -0.2, 0.2, 2.1], /small|single/]], rooted: true, name: 'notice board', map: 'signpost' },
  trough: { styles: [['stone', [-1, 1, -0.32, 0.32, 0.6]], ['wood', [-1, 1, -0.32, 0.32, 0.6]]], outside: true, low: true, map: 'crate' },
  'hitching-post': { styles: [['rail', [-1.15, 1.15, -0.15, 0.15, 1.1]], ['ring', [-0.2, 0.2, -0.2, 0.2, 1.3], /iron|stone|horse/]], many: true, outside: true, low: true, name: 'hitching post', map: 'post' },
  planter: {
    styles: [
      ['tub', [-0.42, 0.42, -0.35, 0.35, 1.05]],
      ['box', [-0.8, 0.8, -0.28, 0.28, 0.85], /long|trough|bed/],
      ['urn', [-0.42, 0.42, -0.35, 0.35, 1.5], /stone|vase/],
      ['tree', [-0.55, 0.55, -0.45, 0.45, 2.3], /topiar|clipped|laurel|bay/],
      ['herbs', [-0.8, 0.8, -0.28, 0.28, 0.75], /herb|vegetable/]
    ],
    many: true,
    wall: true,
    map: 'flowers'
  },
  pump: { styles: [['iron', [-0.6, 0.75, -0.35, 0.35, 1.6]]], rooted: true, outside: true, map: 'well' },
  shrine: { styles: [['niche', [-0.65, 0.65, -0.15, 0.7, 2.4]], ['tree-post', [-0.35, 0.35, -0.2, 0.3, 2.2], /post|way|wood|small/]], rooted: true, wall: true, map: 'altar' },
  sundial: { styles: [['stone', [-0.42, 0.42, -0.35, 0.35, 1.25]]], map: 'pillar' },
  bell: { styles: [['frame', [-0.85, 0.85, -0.35, 0.35, 2.6]]], rooted: true },
  dovecote: { styles: [['post', [-0.6, 0.6, -0.4, 0.4, 3.5]]], rooted: true, outside: true, map: 'post' },
  beehive: { styles: [['skeps', [-0.95, 0.95, -0.3, 0.3, 1.15]]], outside: true, map: 'crate' },
  bollard: { styles: [['stone', [-0.2, 0.2, -0.2, 0.2, 0.9]], ['iron', [-0.16, 0.16, -0.16, 0.16, 0.95]]], many: true, outside: true, low: true, map: 'post' },
  grate: { styles: [['iron', [-0.5, 0.5, -0.4, 0.4, 0.1]]], low: true, map: 'grate' },
  rubbish: { styles: [['heap', [-0.9, 0.9, -0.45, 0.45, 0.75]]], many: true, wall: true, low: true, map: 'rubble' },
  woodpile: { styles: [['logs', [-1.1, 1.1, -0.1, 0.65, 1.15]], ['block', [-0.75, 0.75, -0.35, 0.35, 0.95], /chop|axe|stump/]], many: true, wall: true, map: 'woodpile' },
  pet: {
    styles: [
      ['cat', [-0.32, 0.32, -0.14, 0.14, 0.5]],
      ['dog', [-0.45, 0.45, -0.16, 0.16, 0.8], /hound|puppy/],
      ['hens', [-0.85, 1, -0.5, 0.65, 0.5], /\bhen|chick|cock|rooster|poultry|fowl/],
      ['geese', [-0.9, 1.05, -0.55, 0.7, 0.75], /goose|swan/],
      ['ducks', [-0.85, 1, -0.5, 0.65, 0.45], /duck/]
    ],
    many: true,
    low: true
  },
  // Trades
  barrow: { styles: [['wheelbarrow', [-0.95, 0.98, -0.35, 0.35, 0.9]], ['handcart', [-1.15, 1.75, -0.35, 0.75, 1.35], /hand|push|cart|two/]], many: true, map: 'cart' },
  basket: { styles: [['fruit', [-0.36, 0.36, -0.28, 0.28, 0.6]]], many: true, low: true, map: 'crate' },
  pottery: { styles: [['jars', [-0.75, 0.75, -0.3, 0.3, 1]], ['amphora', [-0.7, 0.7, -0.25, 0.25, 1.15], /amphor|greek|tall/]], many: true, wall: true, low: true, map: 'barrel' },
  kegs: { styles: [['stacked', [-1.1, 1.1, -0.1, 0.95, 1.65]], ['tapped', [-0.75, 0.75, -0.1, 0.95, 1.4], /tap|one|single|ale/]], wall: true, map: 'barrel' },
  workbench: {
    styles: [
      ['carpenter', [-1.1, 1.1, -0.35, 0.35, 1.3], /wood|joiner|carpent/],
      ['tailor', [-1.1, 1.1, -0.35, 0.35, 1.3], /cloth|sew|weav/],
      ['alchemist', [-1.1, 1.1, -0.35, 0.35, 1.5], /alchem|potion|apothec|wizard/],
      ['merchant', [-1.1, 1.1, -0.35, 0.35, 1.4], /money|bank|count|scale/],
      ['butcher', [-1.1, 1.1, -0.35, 0.35, 1.2], /meat|cook|kitchen/],
      ['potter', [-1.1, 1.1, -0.35, 0.35, 1.3], /\bpot/]
    ],
    wall: true,
    top: [0.86, 0.9],
    map: 'table'
  },
  grindstone: { styles: [['wheel', [-0.7, 0.7, -0.3, 0.3, 1.2]]], map: 'anvil' },
  loom: { styles: [['upright', [-0.9, 0.9, -0.35, 0.45, 2]]], wall: true, map: 'shelf' },
  cauldron: { styles: [['tripod', [-0.75, 0.75, -0.55, 0.55, 1.95]], ['squat', [-0.55, 0.55, -0.45, 0.45, 1.05], /floor|witch|standing|feet/]], map: 'campfire' },
  oven: { styles: [['bread', [-1.05, 1.05, 0, 1.6, 2.4]]], rooted: true, map: 'hearth' },
  vat: { styles: [['dye', [-1.7, 1.7, -0.55, 0.55, 2.4]], ['tan', [-1.7, 1.7, -0.55, 0.55, 1], /hide|leather|plain/]], map: 'barrel' },
  scaffold: { styles: [['wood', [-1.9, 1.9, 0, 1.2, 5.6]]], outside: true },
  crane: { styles: [['wood', [-1.3, 2.9, -0.6, 0.8, 5.8]]], rooted: true, outside: true, map: 'crane' },
  anchor: { styles: [['iron', [-0.75, 0.95, -0.25, 0.3, 1.35]]], map: 'rope-coil' },
  stage: { styles: [['platform', [-2.3, 2.3, 0, 2.2, 4]], ['puppet', [-0.85, 0.85, 0, 0.9, 2.9], /booth|puppet|small/]], rooted: true, outside: true },
  carriage: {
    styles: [
      ['coach', [-2, 2.9, -0.1, 1.6, 2.7]],
      ['wagon', [-2, 3, -0.1, 1.7, 3], /cover|canvas|caravan|merchant/],
      ['vardo', [-2, 3, -0.1, 1.7, 3.2], /travel|home|painted|folk/],
      ['sedan', [-1.5, 1.5, 0, 0.9, 2.1], /chair|litter|palanquin/]
    ],
    outside: true,
    rooted: true,
    map: 'cart'
  },
  lectern: { styles: [['wood', [-0.38, 0.38, -0.3, 0.3, 1.45]]], map: 'desk' },
  curio: {
    styles: [
      ['globe', [-0.45, 0.45, -0.3, 0.3, 1.4]],
      ['telescope', [-0.7, 0.75, -0.3, 0.3, 1.8], /tele|star|spy/],
      ['harp', [-0.45, 0.5, -0.25, 0.25, 1.6], /music|instrument/],
      ['mirror', [-0.45, 0.45, -0.2, 0.2, 1.9]],
      ['orrery', [-0.75, 0.75, -0.3, 0.3, 1.7], /planet|astro|clockwork/]
    ],
    map: 'post'
  },
  // The country (cardCountry.ts)
  barn: {
    styles: [
      ['barn', [-4.2, 4.2, 0, 6.4, 6.3], /byre|stable|tithe|great/],
      ['shed', [-2.8, 2.8, 0, 3.2, 3.4], /lean|open|cart|tool/],
      ['granary', [-1.9, 1.9, 0, 3.9, 4.3], /corn|grain|store/],
      ['hut', [-1.95, 1.95, 0, 3.9, 3.4], /stone|dry|round|beehive/],
      ['shepherd', [-1.7, 2.2, 0, 1.9, 3.2], /wheel|wagon/]
    ],
    rooted: true,
    outside: true
  },
  watermill: { styles: [['mill', [-2.8, 4.6, 0, 6, 6.6]]], rooted: true, outside: true, name: 'water mill' },
  coop: { styles: [['hens', [-1, 1.5, -1.5, 0.75, 1.95]]], rooted: true, outside: true, name: 'hen house' },
  pigsty: { styles: [['sty', [-1.9, 1.9, -1.75, 1.9, 2.05]]], rooted: true, outside: true },
  pen: { styles: [['hurdles', [-2.05, 2.05, -1.6, 1.6, 1.15]], ['stone', [-2.2, 2.2, -1.75, 1.75, 1.1], /wall/]], rooted: true, outside: true },
  'farm-gate': { styles: [['bars', [-2.75, 2.75, -0.15, 0.15, 1.5]], ['open', [-2.75, 2.75, -0.2, 0.9, 1.5]], ['stile', [-1.75, 1.75, -0.6, 0.55, 1.5], /step/]], outside: true, name: 'farm gate' },
  'wine-press': {
    styles: [
      ['screw', [-1.05, 1.05, -1.1, 0.72, 2.4]],
      ['treading', [-1.2, 1.95, -1.75, 1.2, 1.1], /tread|tub|vat|foot|feet/],
      ['cider', [-1.4, 2.1, -1.4, 1.4, 1.6], /apple|mill|stone|olive|oil/]
    ],
    rooted: true,
    name: 'wine press',
    map: 'barrel'
  },
  ladder: { styles: [['picking', [-0.4, 1.05, -0.65, 1.1, 2.8]]], outside: true },
  scarecrow: { styles: [['coat', [-0.95, 0.95, -0.2, 0.2, 2.3]]], rooted: true, outside: true, map: 'dummy' },
  plough: { styles: [['plough', [-1.55, 1.6, -0.35, 0.35, 1.05]], ['harrow', [-0.9, 0.9, -0.75, 0.75, 0.4], /rake|teeth/]], outside: true, low: true, map: 'cart' },
  churn: { styles: [['butter', [-0.3, 0.75, -0.3, 0.3, 1.4]], ['pails', [-0.72, 0.75, -0.4, 0.3, 0.6], /pail|bucket|milk|yoke/]], wall: true, map: 'barrel' },
  'drying-rack': {
    styles: [['hay', [-1, 1, -0.95, 0.95, 2.2]], ['herbs', [-1.2, 1.2, -0.45, 0.45, 2]], ['flax', [-1.2, 1.2, -0.45, 0.45, 2], /corn|linen/], ['tobacco', [-1.2, 1.2, -0.45, 0.45, 2], /leaf|leaves|pipe/]],
    many: true,
    name: 'drying rack'
  },
  sheaves: { styles: [['stook', [-0.95, 0.95, -0.55, 0.55, 1.2]]], many: true, outside: true, map: 'haystack' },
  pergola: { styles: [['vine', [-2, 2, -1.5, 1.5, 2.8]], ['roses', [-2, 2, -1.5, 1.5, 2.8], /rose|flower/], ['wisteria', [-2, 2, -1.5, 1.5, 2.8], /purple|lilac/]], rooted: true, outside: true },
  milestone: { styles: [['stone', [-0.3, 0.3, -0.15, 0.15, 1.05]], ['cross', [-0.75, 0.75, -0.75, 0.75, 2.4], /wayside|holy/], ['cairn', [-0.65, 0.65, -0.55, 0.55, 1.1], /heap|pile/]], outside: true, map: 'pillar' },
  log: { styles: [['fallen', [-1.5, 1.4, -0.6, 0.4, 0.95]], ['stump', [-0.5, 0.5, -0.45, 0.45, 0.6], /tree|cut/]], many: true, outside: true, low: true, map: 'log' },
  'hay-rack': { styles: [['rack', [-1.1, 1.1, -0.5, 0.5, 1.5]]], outside: true, name: 'hay rack', map: 'crate' },
  // Where fire or war has been
  fire: { styles: [['middling', [-1, 1, -0.45, 0.45, 1.7]], ['small', [-0.6, 0.6, -0.3, 0.3, 0.8], /low|little|patch/], ['great', [-2.3, 2.3, -0.7, 0.7, 3.2], /wall|line|big|huge|blaze|large/]], many: true, low: true, map: 'campfire' },
  rubble: { styles: [['heap', [-1.45, 1.45, -0.8, 0.8, 1]], ['small', [-0.95, 0.95, -0.55, 0.55, 0.65], /little|low/], ['great', [-2, 2, -1.1, 1.1, 1.35], /big|large|huge|hill|mound/]], many: true, map: 'rubble' },
  wreckage: { styles: [['beams', [-1.6, 1.6, -0.8, 0.8, 1.2]], ['roof', [-1.8, 1.8, -0.95, 0.95, 1.35], /rafter|frame/]], many: true, map: 'rubble' },
  chimney: { styles: [['tall', [-1, 1, -0.6, 0.6, 5.4]], ['broken', [-1, 1, -0.6, 0.6, 2.8], /short|low|stump/]], rooted: true, outside: true, name: 'lone chimney', map: 'pillar' },
  'broken-wall': {
    styles: [['window', [-2.1, 2.1, -0.5, 0.45, 3.8]], ['door', [-2.1, 2.1, -0.5, 0.45, 3.8], /arch/], ['corner', [-2, 1.5, -0.5, 2.8, 3.8]], ['low', [-2.1, 2.1, -0.5, 0.45, 1.7]]],
    rooted: true,
    outside: true,
    name: 'broken wall',
    map: 'rubble'
  },
  crater: { styles: [['middling', [-1.9, 1.9, -1.5, 1.5, 0.2]], ['small', [-1, 1, -0.8, 0.8, 0.2], /little/], ['great', [-2.9, 2.9, -2.3, 2.3, 0.2], /big|huge|large/]], outside: true, low: true, map: 'rubble' },
  'battle-remains': { styles: [['weapons', [-1.6, 1.6, -0.85, 0.85, 2.1]], ['arrows', [-1.5, 1.5, -0.8, 0.8, 0.7], /arrow/]], many: true, outside: true, low: true, name: 'remains of a battle', map: 'rubble' },
  // A building site
  materials: {
    styles: [
      ['mixed', [-1.9, 1.8, -0.8, 0.95, 1.1]],
      ['stone', [-0.95, 0.95, -0.4, 0.4, 1.1], /block|marble/],
      ['brick', [-0.95, 0.95, -0.4, 0.4, 0.95]],
      ['timber', [-1.45, 1.45, -0.6, 0.6, 0.7], /plank|beam|wood|board|lumber/],
      ['tiles', [-0.75, 0.8, -0.35, 0.35, 0.75], /slate|shingle/],
      ['sand', [-1.1, 1.1, -0.5, 0.5, 0.75], /gravel|earth/],
      ['mortar', [-0.7, 1.15, -0.45, 0.45, 0.6], /lime|plaster|cement/],
      ['poles', [-1.55, 1.7, -0.45, 0.5, 0.4], /scaffold/]
    ],
    many: true,
    low: true,
    name: 'building materials',
    map: 'crate'
  }
}

/** Strung or built across a street from house to house, over people's heads: they take no ground. */
export const STRUNG = new Set<Part>(['bunting', 'washing-line', 'overpass'])
/** On the wall of a house or a room. */
export const ON_WALLS: Partial<Record<Part, { width: number; street: [number, number]; room: [number, number]; name?: string }>> = {
  torch: { width: 0.5, street: [1.7, 2.75], room: [1.55, 2.6] },
  shopfront: { width: 2.6, street: [0, 2.75], room: [0.5, 2.6], name: 'shop front' }
}

/** Which of its styles the GM's words mean, and the ground it takes. */
export function cityStyle(p: CardPart): { style: string; foot: Foot } | null {
  const q = CITY[p.part]
  if (!q) return null
  const said = (p.style ?? '').toLowerCase()
  const [style, foot] = (said && (q.styles.find(([n]) => n === said) ?? q.styles.find(([, , re]) => re?.test(said)) ?? q.styles.find(([n]) => said.includes(n)))) || q.styles[0]
  return { style, foot }
}

const parts = Object.entries(CITY) as [Part, CityPart][]
export const cityParts = (is: (q: CityPart) => unknown): Part[] => parts.filter(([, q]) => is(q)).map(([k]) => k)
