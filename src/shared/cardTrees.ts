import type { CardPart } from './places'

/**
 * The trees people plant (2026-12-25): each kind's size and colours, and what a season does to it. Drawn by cardOrchard.ts;
 * how much room one takes is read here too. The GM's words pick both: "apple blossom", "olive", "autumn cherry".
 */

export type Season = 'fruit' | 'green' | 'blossom' | 'autumn' | 'bare'
/** How the crown is built: a round head, an upright one, a narrow column, hanging branches, fronds on a tall stem, or a clump of canes. */
export type Habit = 'round' | 'upright' | 'column' | 'weeping' | 'palm' | 'cane'

export interface Species {
  words: RegExp
  habit: Habit
  /** Height, and how far its branches reach to each side, in metres. */
  high: number
  reach: number
  leaf: string
  bark: string
  /** What hangs in it, and how big (metres). */
  fruit?: [col: string, size: number]
  blossom?: string
  /** Its autumn colours; without them it keeps its leaves all year. */
  autumn?: string[]
  /** Grows in dry, pale earth. */
  dry?: boolean
  /** A thick, twisted trunk. */
  gnarled?: boolean
  /** What it looks like when no season is named; in fruit without this. */
  usual?: Season
  /** Metres from one to the next in an orchard. */
  apart: number
}

export const SPECIES = {
  apple: { words: /apple|orchard/, habit: 'round', high: 4.6, reach: 2, leaf: '#6c8c3c', bark: '#6a5442', fruit: ['#c8382c', 0.085], blossom: '#f7e3e8', autumn: ['#c89a3a', '#b8762e', '#a8a044'], apart: 5 },
  pear: { words: /pear|quince/, habit: 'upright', high: 5.8, reach: 1.5, leaf: '#5e8038', bark: '#5e4c3e', fruit: ['#c8c04a', 0.09], blossom: '#f8f6ee', autumn: ['#d08a30', '#b8542c', '#c8a040'], apart: 4.4 },
  cherry: { words: /cherry|cherries|sakura/, habit: 'round', high: 5.6, reach: 2.5, leaf: '#5a7a3a', bark: '#6e4438', fruit: ['#a01c2c', 0.055], blossom: '#f4c4d2', autumn: ['#d8622c', '#c8402c', '#e0933a'], apart: 5.8 },
  plum: { words: /plum|damson|sloe/, habit: 'round', high: 4.4, reach: 1.9, leaf: '#62803e', bark: '#54443c', fruit: ['#5a3a78', 0.075], blossom: '#fbf7f2', autumn: ['#d8b23e', '#c8962e', '#a86a30'], apart: 4.8 },
  peach: { words: /peach|apricot|nectarine/, habit: 'round', high: 4.2, reach: 1.9, leaf: '#74923e', bark: '#6e4e3c', fruit: ['#eb9a56', 0.085], blossom: '#efa6bc', autumn: ['#d8a83a', '#c8842e'], apart: 4.8 },
  almond: { words: /almond|hazel|pistachio/, habit: 'round', high: 4.4, reach: 1.9, leaf: '#8a9a5a', bark: '#4e403a', fruit: ['#a89a62', 0.06], blossom: '#f6d5de', autumn: ['#c8a848', '#b08a3a'], dry: true, apart: 4.8 },
  olive: { words: /olive/, habit: 'round', high: 4.6, reach: 2.2, leaf: '#8a9a72', bark: '#7e7466', fruit: ['#3e3a40', 0.04], dry: true, gnarled: true, apart: 5.6 },
  orange: { words: /orange|citrus|tangerine|mandarin/, habit: 'round', high: 3.9, reach: 1.65, leaf: '#3e6a34', bark: '#6a5644', fruit: ['#f08a24', 0.095], blossom: '#fbfaf0', dry: true, apart: 4.4 },
  lemon: { words: /lemon|lime\b|citron/, habit: 'round', high: 3.7, reach: 1.55, leaf: '#4e7a38', bark: '#6a5a48', fruit: ['#f2d23a', 0.085], blossom: '#fbfaf0', dry: true, apart: 4.4 },
  pomegranate: { words: /pomegranate|\bfig/, habit: 'round', high: 3.8, reach: 1.9, leaf: '#56803c', bark: '#8a7c6a', fruit: ['#8a3044', 0.1], blossom: '#e8603a', autumn: ['#d8b03a', '#c89a34'], dry: true, gnarled: true, apart: 4.8 },
  walnut: { words: /walnut|chestnut|\bnut|beech|\belm/, habit: 'round', high: 8.6, reach: 3.7, leaf: '#66803a', bark: '#6e6256', fruit: ['#8aa04a', 0.075], blossom: '#f2ecd8', autumn: ['#c88a2e', '#a8682c', '#d0a43c'], apart: 8.4 },
  mulberry: { words: /mulberr/, habit: 'round', high: 5.2, reach: 2.5, leaf: '#6e9040', bark: '#7a5c40', fruit: ['#4a1e38', 0.06], autumn: ['#e0c040', '#d0ac3a'], gnarled: true, apart: 5.8 },
  cypress: { words: /cypress/, habit: 'column', high: 10.5, reach: 0.95, leaf: '#3a5638', bark: '#6a5444', dry: true, apart: 3 },
  poplar: { words: /poplar|lombardy|aspen/, habit: 'column', high: 12.5, reach: 1.35, leaf: '#7a9440', bark: '#7a7060', autumn: ['#e0b63a', '#d0a030'], apart: 3.6 },
  willow: { words: /willow|osier/, habit: 'weeping', high: 7.2, reach: 3.4, leaf: '#8ca04e', bark: '#6e6250', autumn: ['#d0b848', '#c0a43e'], gnarled: true, apart: 7.4 },
  palm: { words: /palm|date\b/, habit: 'palm', high: 8.4, reach: 2.6, leaf: '#6e8c40', bark: '#8a6c4a', fruit: ['#a8622a', 0.06], dry: true, apart: 5 },
  birch: { words: /birch|alder/, habit: 'upright', high: 8.6, reach: 1.9, leaf: '#8aa04a', bark: '#ddd8cc', autumn: ['#e4bc40', '#d8a634'], apart: 4 },
  // Of the east
  maple: { words: /maple|momiji/, habit: 'round', high: 6, reach: 2.8, leaf: '#6f8f3e', bark: '#5e4a40', autumn: ['#c23a28', '#d2562c', '#a82c26'], usual: 'autumn', apart: 6 },
  ginkgo: { words: /gin[gk]+o/, habit: 'upright', high: 10, reach: 2.6, leaf: '#8aa648', bark: '#6e6254', autumn: ['#ecc832', '#e2b828'], apart: 5.6 },
  wisteria: { words: /wisteria/, habit: 'weeping', high: 5.4, reach: 3.2, leaf: '#a98fd0', bark: '#5e4c42', autumn: ['#c8b04a'], gnarled: true, apart: 7 },
  bamboo: { words: /bamboo/, habit: 'cane', high: 9, reach: 1.7, leaf: '#7f9e42', bark: '#8aa24a', apart: 3 },
  banyan: { words: /banyan|bodhi|peepal|neem|mango/, habit: 'round', high: 9.5, reach: 5, leaf: '#4f7436', bark: '#7c6a56', gnarled: true, apart: 11 }
} as const satisfies Record<string, Species>
export type Kind = keyof typeof SPECIES

const SEASONS: [Season, RegExp][] = [
  ['bare', /bare|winter|dead|leafless|dormant/],
  ['blossom', /blossom|bloom|flower|spring/],
  ['autumn', /autumn|\bfall\b|golden|turning|russet/],
  ['fruit', /fruit|ripe|laden|harvest|heavy with/],
  ['green', /green|summer|young|leaf/]
]
export const seasonOf = (words = ''): Season | undefined => SEASONS.find(([, re]) => re.test(words.toLowerCase()))?.[0]
export const kindOf = (words = ''): Kind | undefined => (Object.entries(SPECIES) as [Kind, Species][]).find(([, s]) => s.words.test(words.toLowerCase()))?.[0]

/** Which planted tree a part is, and in what season; null for the wild ones (round, pine, bare). */
export function planted(p: CardPart): Planted | null {
  if (p.part !== 'tree' && p.part !== 'orchard') return null
  const key = `${p.part} ${p.style ?? ''}`
  let is = known.get(key)
  if (is === undefined) known.set(key, (is = read(p)))
  return is
}
interface Planted {
  kind: Kind
  q: Species
  season: Season
}
/** Asked for every tree at every spot it tries; the words mean the same each time. */
const known = new Map<string, Planted | null>()
function read(p: CardPart): Planted | null {
  const kind = kindOf(p.style) ?? (p.part === 'orchard' ? 'apple' : undefined)
  if (!kind) return null
  const q: Species = SPECIES[kind]
  const said = seasonOf(p.style) ?? q.usual ?? 'fruit'
  // What keeps its leaves is never bare or brown.
  const season = (said === 'bare' && (!q.autumn || q.habit === 'palm')) || (said === 'autumn' && !q.autumn) || (said === 'blossom' && !q.blossom) ? 'fruit' : said
  return { kind, q, season }
}
