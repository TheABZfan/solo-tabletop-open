import type { CardHouses, CardPart } from './places'

/**
 * How people build in the lands of the east (2026-12-27): the words for Chinese, Japanese and Indian buildings, and the ground
 * each great one takes. Houses are drawn by cardEastHomes.ts, great buildings by cardEastGreat.ts, the marvels among them by
 * cardEastFable.ts, gateways and garden things by cardEastYard.ts; all are put together from the roofs and walls of cardEastDraw.ts.
 */

export const EAST = ['chinese', 'japanese', 'indian'] as const
export type EastKind = (typeof EAST)[number]
export const isEast = (k?: string): k is EastKind => (EAST as readonly string[]).includes(k ?? '')

interface Grand {
  /** Half its width, how deep it is and how high, in metres. */
  half: number
  deep: number
  high: number
  words: RegExp
}
/** The great buildings of each land. The first whose words fit is meant, so the special ones stand before the plain. */
const GRAND: Record<EastKind, [name: string, Grand][]> = {
  chinese: [
    ['dragon temple', { half: 6.4, deep: 9, high: 12.5, words: /dragon/ }],
    ['lantern tower', { half: 3.8, deep: 7.6, high: 16, words: /lantern/ }],
    ['pagoda', { half: 3.7, deep: 7.4, high: 16.5, words: /pagoda|stupa/ }],
    ['palace', { half: 9, deep: 10, high: 13, words: /palace|imperial|royal|throne|castle|court\b|yamen/ }],
    ['teahouse', { half: 4.8, deep: 7, high: 9, words: /tea|\binn\b|tavern|restaurant|theatre|guild/ }],
    ['temple', { half: 6.4, deep: 9, high: 11, words: /temple|monaster|shrine|church|abbey|chapel|\bhall\b/ }]
  ],
  japanese: [
    ['spirit tree', { half: 5.6, deep: 8.5, high: 15, words: /spirit|sacred tree|tree shrine|kodama/ }],
    ['turtle shrine', { half: 6.2, deep: 9.5, high: 11.5, words: /turtle|tortoise/ }],
    ['castle', { half: 6.6, deep: 11, high: 17, words: /castle|keep|fortress|palace|tenshu/ }],
    ['pagoda', { half: 3.7, deep: 7.4, high: 17, words: /pagoda|stupa/ }],
    ['bathhouse', { half: 5.8, deep: 8, high: 12, words: /bath|onsen|\binn\b|ryokan|tea|tavern|theatre|geisha/ }],
    ['shrine', { half: 4.4, deep: 8, high: 7.5, words: /shrine|shinto|jinja|chapel/ }],
    ['temple', { half: 6.6, deep: 9.5, high: 10.5, words: /temple|monaster|church|abbey|\bhall\b|dojo/ }]
  ],
  indian: [
    ['lotus palace', { half: 7, deep: 12, high: 13, words: /lotus/ }],
    ['elephant temple', { half: 6.4, deep: 9, high: 13.5, words: /elephant/ }],
    ['serpent temple', { half: 6, deep: 9, high: 14.5, words: /serpent|naga|snake|cobra/ }],
    ['stupa', { half: 6.5, deep: 13, high: 11.5, words: /stupa|pagoda/ }],
    ['gopuram', { half: 4.8, deep: 6, high: 16.5, words: /gopura|gate/ }],
    ['mausoleum', { half: 8.6, deep: 13, high: 16, words: /mausoleum|tomb|\btaj|mosque|dome/ }],
    ['palace', { half: 9, deep: 9, high: 12.5, words: /palace|castle|fort|royal|court\b|mahal/ }],
    ['temple', { half: 4.8, deep: 12, high: 15, words: /temple|mandir|shikhar|shrine|church|abbey|monaster|chapel|\bhall\b/ }]
  ]
}
const NAMED = new Map<string, Grand & { kind: EastKind; name: string }>(EAST.flatMap((k) => GRAND[k].map(([name, g]) => [`${k} ${name}`, { ...g, kind: k, name }] as const)))

export interface Great extends Grand {
  kind: EastKind
  name: string
  /** It hangs in the air on a rock of its own: how high its ground is. */
  floats: number
}
const known = new Map<string, Great | undefined>()
/** The great building a style names, as `eastern` writes it; undefined for a house or any other land's. */
export function greatOf(style = ''): Great | undefined {
  if (!known.has(style)) {
    const g = NAMED.get(style.replace('floating ', ''))
    // The tallest hang a little lower, or their tops would leave the picture.
    const floats = g && style.startsWith('floating ') ? Math.max(3.8, Math.min(5.2, 20.8 - g.high)) : 0
    known.set(style, g && { ...g, floats, high: g.high + floats })
  }
  return known.get(style)
}
/** The room the great buildings take: half the width, and the depth. */
export const greatRoom = (style?: string): [half: number, deep: number] | undefined => {
  const g = greatOf(style)
  return g && [g.half, g.deep]
}

const LAND: [EastKind, RegExp][] = [['chinese', /chin(?:a|ese)|\bhan\b|huizhou|hutong/], ['japanese', /japan/], ['indian', /\bindian?\b|hindu|mughal|rajput/]]
/** Words that belong to one land by themselves. */
const TELLS: [EastKind, RegExp][] = [
  ['japanese', /spirit tree|turtle shrine|torii|ryokan|onsen|tenshu|shinto|jinja|dojo|machiya|minka|chochin|toro\b/],
  ['indian', /gopura|mandir|shikhar|stupa|haveli|\btaj|mahal|naga\b|lotus palace|lotus temple|elephant temple|serpent temple|chhatri|torana|\bdiya/],
  ['chinese', /pagoda|paifang|pailou|moon gate|dragon temple|lantern tower|cloud palace|siheyuan/]
]
/** The land the words name, or none. */
export const landOf = (words = ''): EastKind | undefined => {
  const s = words.toLowerCase()
  return (LAND.find(([, re]) => re.test(s)) ?? TELLS.find(([, re]) => re.test(s)))?.[0]
}

/** Things that each land makes in its own way (cardEastYard.ts), and bridges, which are red where they are painted. */
const THINGS = new Set<CardPart['part']>(['lantern', 'stall', 'well', 'shrine', 'bell', 'pillar', 'gatehouse', 'gateway', 'pavilion', 'guardian', 'bridge'])
const GATEWAYS = /paifang|pailou|torii|torana|moon/
const BEASTS: Record<EastKind, string> = { chinese: 'lion', japanese: 'fox', indian: 'elephant' }
/** A thing with its land's word before its style ("japanese well"); what is made elsewhere stays as it was. */
function thing(p: CardPart, houses?: CardHouses): CardPart {
  const s = (p.style ?? '').toLowerCase()
  // "Fine china" on a stall is what it sells.
  const said = /\bchina\b/.test(s) ? undefined : landOf(s)
  const land = said ?? (isEast(houses) ? houses : undefined)
  if (!land) return p
  // Wooden bridges are painted red; in Japan one is of wood unless the GM says stone.
  if (p.part === 'bridge') {
    const wood = /timber|wood|plank/.test(s) || (land === 'japanese' && !/stone|rope|hanging|log/.test(s))
    return wood && land !== 'indian' ? { ...p, style: /timber|wood|plank/.test(s) ? s : `timber ${s}`.trim(), color: p.color ?? '#b23a2c' } : p
  }
  if (p.part === 'gateway' && GATEWAYS.test(s)) return p
  if (p.part === 'guardian') return /lion|fox|elephant|serpent|naga|snake|cobra|dragon|tortoise|turtle/.test(s) ? p : { ...p, style: BEASTS[land] }
  return { ...p, style: s.includes(land) ? s : `${land} ${s}`.trim() }
}

/**
 * A building of the east under the name its painter knows ("japanese castle", "floating chinese temple"), whatever words the GM
 * used; in such a land "temple" is enough. Everything else is as it was.
 */
export function eastern(p: CardPart, houses?: CardHouses): CardPart {
  if (THINGS.has(p.part)) return thing(p, houses)
  if ((p.part !== 'building' && p.part !== 'tower') || !p.style) return p
  const s = p.style.toLowerCase()
  const home = isEast(houses) ? houses : undefined
  // A pagoda in Japan is a Japanese one, though the word by itself means China.
  const ours = home && !LAND.some(([, re]) => re.test(s)) && GRAND[home].some(([, q]) => q.words.test(s))
  const said = ours ? undefined : landOf(s)
  const land = said ?? home
  if (!land) return p
  const floats = /float|flying|\bsky\b|cloud|hover/.test(s)
  const g = p.part === 'building' ? GRAND[land].find(([, q]) => q.words.test(s)) : undefined
  if (g) return { ...p, style: `${floats ? 'floating ' : ''}${land} ${g[0]}` }
  return said ? { ...p, style: said } : p
}

/** The trees a layout puts round itself in each land, in place of our round ones. */
const TREES: Record<EastKind, string[]> = { chinese: ['bamboo', 'willow', 'ginkgo'], japanese: ['maple', 'green cherry', 'bamboo'], indian: ['banyan', 'palm', 'mango'] }
/** The layout's own things as they are in this land; `n` is its place in the list. */
export function atHome(p: CardPart, n: number, houses?: CardHouses): CardPart {
  if (!isEast(houses)) return p
  return p.part === 'tree' ? (p.style && p.style !== 'round' ? p : { ...p, style: TREES[houses][n % 3] }) : eastern(p, houses)
}
