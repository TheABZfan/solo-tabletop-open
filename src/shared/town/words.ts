/** A town described in a few words ("walled river town, castle in the north, temple, market") and what that means. */
import { z } from 'zod'

export const TOWN_SIZES = ['village', 'town', 'city'] as const
export const TOWN_SIDES = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw', 'centre'] as const
export type TownSide = (typeof TOWN_SIDES)[number]
export const TOWN_SITES = ['market', 'castle', 'palace', 'temple', 'guildhall', 'barracks', 'academy', 'tower', 'arena', 'green', 'graveyard', 'docks', 'mill'] as const
export type TownSiteKind = (typeof TOWN_SITES)[number]
export const TOWN_COUNTRY = ['fields', 'forest', 'hills', 'moor', 'desert', 'snow'] as const

const Id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,60}$/)
export const TownSiteSchema = z.object({
  what: z.enum(TOWN_SITES),
  /** What it is called; else "Castle", "Temple"... */
  name: z.string().min(1).max(60).optional(),
  side: z.enum(TOWN_SIDES).optional(),
  id: Id.optional()
})
export const TownSchema = z.object({
  /** The words it came from. */
  about: z.string().max(600).optional(),
  size: z.enum(TOWN_SIZES).default('town'),
  walls: z.boolean().default(false),
  river: z.boolean().default(false),
  riverName: z.string().max(60).optional(),
  /** The side the sea is on. */
  coast: z.enum(['n', 'e', 's', 'w']).optional(),
  country: z.enum(TOWN_COUNTRY).default('fields'),
  sites: z.array(TownSiteSchema).max(20).default([]),
  districts: z.array(z.object({ name: z.string().min(1).max(40), side: z.enum(TOWN_SIDES).optional() })).max(12).default([]),
  /** Names for the main streets, widest first. */
  streets: z.array(z.string().min(1).max(40)).max(8).default([]),
  seed: z.number().int().min(0).max(1e9).optional()
})
export type Town = z.infer<typeof TownSchema>
export type TownSite = z.infer<typeof TownSiteSchema>

/** What the GM may send: the words alone, or the words with anything spelled out. */
export const TownInputSchema = z.union([
  z.string().min(1).max(600),
  z.object({
    about: z.string().max(600).optional(),
    size: z.enum(TOWN_SIZES).optional(),
    walls: z.boolean().optional(),
    river: z.boolean().optional(),
    riverName: z.string().max(60).optional(),
    coast: z.enum(['n', 'e', 's', 'w']).nullable().optional(),
    country: z.enum(TOWN_COUNTRY).optional(),
    sites: z.array(TownSiteSchema).max(20).optional(),
    districts: z.array(z.union([z.string().min(1).max(40), z.object({ name: z.string().min(1).max(40), side: z.enum(TOWN_SIDES).optional() })])).max(12).optional(),
    streets: z.array(z.string().min(1).max(40)).max(8).optional(),
    seed: z.number().int().min(0).max(1e9).optional()
  })
])
export type TownInput = z.infer<typeof TownInputSchema>

export const SITE_NAME: Record<TownSiteKind, string> = {
  market: 'Market Square',
  castle: 'Castle',
  palace: 'Palace',
  temple: 'Temple',
  guildhall: 'Guildhall',
  barracks: 'Barracks',
  academy: 'Academy',
  tower: 'Tower',
  arena: 'Arena',
  green: 'The Green',
  graveyard: 'Graveyard',
  docks: 'Docks',
  mill: 'Mill'
}

const SAID: [TownSiteKind, RegExp][] = [
  ['market', /market(?:\s*(?:square|place))?|bazaar/],
  ['castle', /castle|keep|citadel|fortress|fort\b/],
  ['palace', /palace|manor/],
  ['temple', /temple|cathedral|church|abbey|chapel|minster|shrine|monastery/],
  ['guildhall', /guild\s*hall|town\s*hall|council\s*hall|moot\s*hall|courthouse/],
  ['barracks', /barracks|garrison|watch\s*house/],
  ['academy', /academy|college|university|library|school/],
  ['tower', /(?:wizard'?s?|mage'?s?|clock|bell|old|watch)\s*tower|lighthouse|towers?\b/],
  ['arena', /arena|colosseum|amphitheat(?:re|er)|fighting pit/],
  ['green', /green\b|parks?\b|gardens?\b/],
  ['graveyard', /graveyard|cemetery|burial ground/],
  ['docks', /docks?\b|quays?\b|wharf|wharves|harbou?r\b|piers?\b/],
  ['mill', /(?:wind|water)?mill\b/]
]
/** Words that name the site well enough to be written on the map as they are. */
const NAMED = /cathedral|abbey|church|chapel|minster|monastery|shrine|citadel|keep|fortress|manor|town hall|courthouse|garrison|college|university|library|lighthouse|(?:wizard'?s?|mage'?s?|clock|bell|old|watch) ?tower|colosseum|amphitheat(?:re|er)|park|gardens|cemetery|harbou?r|quays?|wharf|wharves|windmill|watermill|bazaar/

const SIDE_WORDS: [TownSide, RegExp][] = [
  ['ne', /north[- ]?east/],
  ['nw', /north[- ]?west/],
  ['se', /south[- ]?east/],
  ['sw', /south[- ]?west/],
  ['n', /north/],
  ['s', /south/],
  ['e', /east/],
  ['w', /west/],
  ['centre', /cent(?:re|er)|middle/]
]
export const sideIn = (words: string): TownSide | undefined => SIDE_WORDS.find(([, re]) => re.test(words.toLowerCase()))?.[0]
/** An id out of a name. */
export const slug = (s: string): string => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'place'
const cap = (s: string): string => s.replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())

/** Work out the whole recipe. What is spelled out wins over the words; a town with nothing said still has a market. */
export function readTown(input: TownInput, before?: Town): Town {
  const given = typeof input === 'string' ? { about: input } : input
  if (before && given.about === undefined) {
    const { districts, coast, ...rest } = given as Exclude<TownInput, string>
    return TownSchema.parse({ ...before, ...defined(rest), ...(coast === null ? { coast: undefined } : coast ? { coast } : {}), ...(districts ? { districts: named(districts) } : {}) })
  }
  const about = given.about ?? ''
  const t = ` ${about.toLowerCase()} `
  const not = (re: string): boolean => new RegExp(`\\b(?:no|without|not|un)[ -]?(?:a |an |any )?(?:${re})`).test(t)
  const size = /\bcity\b|metropolis|capital/.test(t) ? 'city' : /village|hamlet|thorpe/.test(t) ? 'village' : 'town'
  const walls = /\bwall(?:s|ed)?\b|fortified|ramparts/.test(t) && !not('wall')
  const river = /\briver\b|\bford\b|\bbridges?\b|riverside/.test(t) && !not('river')
  const sea = /\bcoast|\bsea\b|seaside|seaport|\bport\b|harbou?r|\bbay\b|ocean/.test(t) && !not('sea|coast')
  const seaSide = /(north|east|south|west)(?:ern)?(?:[- ]facing)? (?:coast|shore|sea)|(?:sea|coast|harbou?r|bay)\s+(?:to|on|in|at|lies)?\s*(?:the\s+)?(north|east|south|west)/.exec(t)
  const coast = sea ? (((seaSide?.[1] ?? seaSide?.[2] ?? 'south')[0]) as 'n' | 'e' | 's' | 'w') : undefined
  const country = /desert|dunes?/.test(t) ? 'desert' : /\bsnow|frozen|arctic|tundra/.test(t) ? 'snow' : /forest|wood(?:s|land)|woods/.test(t) ? 'forest' : /\bhills?|hilly|mountain/.test(t) ? 'hills' : /\bmoor|heath/.test(t) ? 'moor' : 'fields'
  const sites: TownSite[] = []
  // Each stretch between commas, semicolons, stops and "and" says one thing and maybe where it is.
  for (const bit of t.split(/[,;.]|\band\b|\bwith\b/)) {
    for (const [what, re] of SAID) {
      const m = re.exec(bit)
      if (!m || /\b(?:no|without)\b/.test(bit) || sites.some((s) => s.what === what && what !== 'temple')) continue
      if (what === 'tower' && sites.some((s) => s.what === 'castle' && bit.includes('castle'))) continue
      const own = NAMED.exec(m[0].trim())
      const side = sideIn(bit)
      // "two temples" are two of them; a town has one market and one castle however it is put.
      const many = ['temple', 'tower', 'green', 'graveyard'].includes(what) ? (/\b(two|2|three|3)\b/.exec(bit)?.[1] ?? '1') : '1'
      for (let i = 0; i < (({ two: 2, '2': 2, three: 3, '3': 3 } as Record<string, number>)[many] ?? 1); i++) sites.push({ what, ...(own ? { name: cap(own[0]) } : {}), ...(side ? { side } : {}) })
    }
  }
  if (!sites.some((s) => s.what === 'market') && size !== 'village') sites.unshift({ what: 'market' })
  if (size === 'village' && !sites.some((s) => s.what === 'green' || s.what === 'market')) sites.unshift({ what: 'green' })
  if ((coast || river) && size === 'city' && !sites.some((s) => s.what === 'docks')) sites.push({ what: 'docks' })
  if (coast && !sites.some((s) => s.what === 'docks')) sites.push({ what: 'docks', ...(size === 'village' ? { name: 'Quay' } : { name: 'Harbour' }) })
  const { districts, coast: seaGiven, ...rest } = given as Exclude<TownInput, string>
  return TownSchema.parse({
    ...(about ? { about } : {}),
    size,
    walls,
    river,
    country,
    sites,
    ...defined(rest),
    ...(seaGiven ? { coast: seaGiven } : coast && seaGiven === undefined ? { coast } : {}),
    districts: named(districts ?? [])
  })
}

const defined = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
const named = (list: (string | { name: string; side?: TownSide })[]): { name: string; side?: TownSide }[] => list.map((d) => (typeof d === 'string' ? { name: d } : d))

/** Miles across and down when the GM doesn't say. */
export const TOWN_MILES: Record<(typeof TOWN_SIZES)[number], [number, number]> = { village: [0.5, 0.34], town: [0.95, 0.64], city: [1.9, 1.28] }
