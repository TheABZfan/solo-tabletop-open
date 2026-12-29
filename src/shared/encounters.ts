/**
 * The encounter draw: who turns up, rolled by the app from every monster in the player's rules library,
 * sized to the real party with the DMG 2024 XP budget, and kept away from what the party met lately.
 * Pure logic (no files): src/main/encounters.ts loads the library, the bestiary data and the history.
 */
import { crValue, facetsOf, pf2eLevel } from './rulesFacets'
import type { VarietyLedger } from './variety'

// ------------------------------------------------------------------------------------------ tables

/** XP for each challenge rating (DMG 2024 / MM 2024). */
export const CR_XP: Record<string, number> = {
  '0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900,
  '8': 3900, '9': 5000, '10': 5900, '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000, '16': 15000,
  '17': 18000, '18': 20000, '19': 22000, '20': 25000, '21': 33000, '22': 41000, '23': 50000, '24': 62000, '25': 75000,
  '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000
}

export const DIFFICULTIES = ['low', 'moderate', 'high'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

/** DMG 2024 "XP Budget per Character" (Low / Moderate / High), levels 1–20. */
export const XP_BUDGET: [number, number, number][] = [
  [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100],
  [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100],
  [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800],
  [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000]
]

export function xpBudget(levels: number[], difficulty: Difficulty): number {
  const col = DIFFICULTIES.indexOf(difficulty)
  return levels.reduce((n, l) => n + XP_BUDGET[Math.min(20, Math.max(1, Math.round(l))) - 1][col], 0)
}

// ------------------------------------------------------------------------------------------ 2e (GM Core)

export type EncounterSystem = 'dnd5e' | 'pf2e'

/** GM Core budgets for four characters (low, moderate, severe) and the change per character more or fewer. */
const PF2E_BUDGET: Record<Difficulty, [number, number]> = { low: [60, 20], moderate: [80, 20], high: [120, 30] }
/** GM Core creature XP by level against the party: -4 is 10 ... +4 is 160. */
const PF2E_XP: Record<number, number> = { [-4]: 10, [-3]: 15, [-2]: 20, [-1]: 30, 0: 40, 1: 60, 2: 80, 3: 120, 4: 160 }

/** 2e: the party level the GM Core budget is set by (the rounded average). */
export function pf2ePartyLevel(levels: number[]): number {
  return Math.round(levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length))
}

export function pf2eBudget(levels: number[], difficulty: Difficulty): number {
  const [base, per] = PF2E_BUDGET[difficulty]
  return Math.max(per, base + (levels.length - 4) * per)
}

/** A creature's XP for this party (0: more than 4 levels below or above, outside GM Core's table). */
export function pf2eXp(level: number, partyLevel: number): number {
  return PF2E_XP[level - partyLevel] ?? 0
}

/** The difficulty word each system uses (2e calls the top one severe). */
export function difficultyWord(d: Difficulty, system: EncounterSystem = 'dnd5e'): string {
  return system === 'pf2e' && d === 'high' ? 'severe' : d
}

function budgetFor(o: { levels: number[]; system?: EncounterSystem }, d: Difficulty): number {
  return o.system === 'pf2e' ? pf2eBudget(o.levels, d) : xpBudget(o.levels, d)
}

export function crToXp(cr: number): number {
  const key = cr > 0 && cr < 1 ? `1/${Math.round(1 / cr)}` : String(cr)
  return CR_XP[key] ?? 0
}

export const crLabel = (cr: number): string => (cr > 0 && cr < 1 ? `1/${Math.round(1 / cr)}` : String(cr))

// ------------------------------------------------------------------------------------------ terrain

export const HABITATS = ['Arctic', 'Coastal', 'Desert', 'Forest', 'Grassland', 'Hill', 'Mountain', 'Swamp', 'Underdark', 'Underwater', 'Urban', 'Planar'] as const
export type Habitat = (typeof HABITATS)[number]
export const CLIMATES = ['temperate', 'cold', 'hot', 'tropical'] as const
export type Climate = (typeof CLIMATES)[number]
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
export type Season = (typeof SEASONS)[number]
export const PURPOSES = ['travel', 'lair', 'guards', 'hunt', 'ambush', 'boss'] as const
export type Purpose = (typeof PURPOSES)[number]

/** What the GM may type for a terrain, and what it means. */
const TERRAIN_WORDS: [RegExp, string][] = [
  [/arctic|tundra|glacier|polar|ice ?field|snowfield|frozen waste/, 'Arctic'],
  [/coast|shore|beach|cliff|harbou?r|sea\b|seaside|port\b/, 'Coastal'],
  [/desert|dune|waste|badland|arid/, 'Desert'],
  [/jungle|rain ?forest/, 'jungle'],
  [/forest|wood|grove|thicket/, 'Forest'],
  [/grass|plain|prairie|steppe|meadow|farm|field|moor|heath/, 'Grassland'],
  [/hill|downs|foothill/, 'Hill'],
  [/mountain|peak|pass\b|alp|crag|highland/, 'Mountain'],
  [/swamp|marsh|bog|fen|mire|bayou/, 'Swamp'],
  [/underdark|deep ?road|cavern/, 'Underdark'],
  [/cave|underground|mine\b/, 'Underdark'],
  [/underwater|ocean|deep water|lake bed|sea ?floor/, 'Underwater'],
  [/city|town|village|street|urban|sewer|market|slum|dock/, 'Urban'],
  [/plane|planar|astral|feywild|shadowfell|abyss|hell|ethereal/, 'Planar'],
  [/ruin|dungeon|crypt|tomb|barrow|catacomb|vault|keep|castle|tower/, 'dungeon'],
  [/road|highway|track|trail/, 'road']
]

export interface Terrain {
  /** Habitats that count as home. */
  home: Habitat[]
  /** Ruins, crypts, dungeons. */
  dungeon: boolean
  /** On a road: travellers are common. */
  road: boolean
  /** The words as the GM gave them, for the answer. */
  label: string
  jungle: boolean
}

export function parseTerrain(words: string): Terrain {
  const s = words.toLowerCase()
  const home = new Set<Habitat>()
  let dungeon = false
  let road = false
  let jungle = false
  for (const part of s.split(/,|;|\/|\band\b|\bwith\b|\bnear\b|\bin\b/)) {
    const p = part.trim()
    if (!p) continue
    for (const [re, what] of TERRAIN_WORDS) {
      if (!re.test(p)) continue
      if (what === 'dungeon') dungeon = true
      else if (what === 'road') road = true
      else if (what === 'jungle') {
        jungle = true
        home.add('Forest')
      } else home.add(what as Habitat)
      break
    }
  }
  if (!home.size && !dungeon && road) ['Grassland', 'Forest', 'Hill'].forEach((h) => home.add(h as Habitat))
  if (!home.size && !dungeon && !road) throw new Error(`Unknown terrain "${words}". Use words like forest, hills, mountain, plains, swamp, coast, desert, arctic, underdark, city, road, ruins or dungeon.`)
  return { home: [...home], dungeon, road, label: words.trim(), jungle }
}

/** Habitats next door: snowy hills also pull from mountains and forest. */
export const NEIGHBOURS: Record<Habitat, Habitat[]> = {
  Arctic: ['Mountain', 'Hill', 'Coastal'],
  Mountain: ['Hill', 'Arctic', 'Forest'],
  Hill: ['Mountain', 'Grassland', 'Forest'],
  Forest: ['Hill', 'Grassland', 'Swamp'],
  Grassland: ['Hill', 'Forest', 'Desert'],
  Desert: ['Grassland', 'Mountain'],
  Swamp: ['Forest', 'Coastal'],
  Coastal: ['Underwater', 'Grassland', 'Swamp'],
  Underwater: ['Coastal'],
  Underdark: ['Mountain'],
  Urban: ['Grassland'],
  Planar: []
}

// ------------------------------------------------------------------------------------------ the pool

export interface BestiaryData {
  habitats: Record<string, string[]>
  tropical: string[]
  hot: string[]
  cold: string[]
  exclude: string[]
  families: Record<string, string>
  familyPrefixes: string[]
}

export interface Creature {
  name: string
  /** 2e: uncommon and rare creatures turn up less often. */
  rarity?: 'common' | 'uncommon' | 'rare'
  book: string
  cr: number
  xp: number
  size: string
  type: string
  habitats: string[]
  climate?: 'tropical' | 'hot' | 'cold'
  family: string
  /** Humanoid stat blocks that turn up anywhere: bandits, soldiers, cultists, mages… */
  people: boolean
  /** Where to read it: SRD file or book page. */
  where: string
  summary: string
}

/** 2e: a creature's type in the words the draw uses (its traits decide; the first match wins). */
const PF2E_TYPES: [string, string][] = [
  ['undead', 'Undead'], ['construct', 'Construct'], ['fiend', 'Fiend'], ['celestial', 'Celestial'], ['monitor', 'Monitor'],
  ['dragon', 'Dragon'], ['giant', 'Giant'], ['elemental', 'Elemental'], ['aberration', 'Aberration'], ['fey', 'Fey'],
  ['ooze', 'Ooze'], ['plant', 'Plant'], ['fungus', 'Plant'], ['humanoid', 'Humanoid'], ['animal', 'Beast'], ['beast', 'Monstrosity'],
  ['spirit', 'Spirit'], ['astral', 'Monitor'], ['shadow', 'Spirit']
]

export function pf2eType(traits: string[]): string {
  const ts = new Set(traits.map((t) => t.toLowerCase()))
  return PF2E_TYPES.find(([t]) => ts.has(t))?.[1] ?? 'Monstrosity'
}

const cap1 = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

/**
 * Every 2e creature that can turn up at random (Monster Core 1 and 2; no legacy, mythic or
 * unique ones). cr holds the creature's level and xp is 0 until pf2eForParty prices it for the party.
 */
export function buildPf2ePool(entries: (IndexEntry & { level?: unknown; traits?: unknown; rarity?: unknown; legacy?: unknown })[], data: BestiaryData): Creature[] {
  const exclude = new Set(data.exclude.map(lower))
  const habitatData = new Map(Object.entries(data.habitats).map(([k, v]) => [lower(k), v]))
  const tropical = new Set(data.tropical.map(lower))
  const hot = new Set(data.hot.map(lower))
  const cold = new Set(data.cold.map(lower))
  const seen = new Set<string>()
  const out: Creature[] = []
  for (const e of entries) {
    if (e.kind !== 'creature' || e.legacy || e.book === 'PC' || e.book === 'CRB') continue
    const k = lower(e.name)
    if (exclude.has(k) || seen.has(k)) continue
    const traits = Array.isArray(e.traits) ? e.traits.map(String) : []
    const rarity = String(e.rarity ?? 'common').toLowerCase()
    if (rarity === 'unique' || traits.some((t) => /^mythic$/i.test(t))) continue
    const level = pf2eLevel(e.level)
    if (level === undefined) continue
    seen.add(k)
    const habitats = habitatData.get(k) ?? ['Any']
    const type = pf2eType(traits)
    const size = cap1(traits.find((t) => /^(tiny|small|medium|large|huge|gargantuan)$/i.test(t)) ?? 'medium')
    const climate: Creature['climate'] = tropical.has(k) ? 'tropical' : hot.has(k) ? 'hot' : cold.has(k) ? 'cold' : undefined
    const people = type === 'Humanoid' && (habitats.includes('Any') || habitats.includes('Urban'))
    out.push({
      name: e.name,
      book: e.book,
      cr: level,
      xp: 0,
      size,
      type,
      habitats,
      climate,
      family: familyOf(e.name, data),
      people,
      rarity: rarity === 'rare' ? 'rare' : rarity === 'uncommon' ? 'uncommon' : 'common',
      where: e.path ? `${e.path} (lookup_rules)` : whereOf(e),
      summary: (e.summary ?? '').replace(/^Creature\s+[–-]?\d+;\s*/, '')
    })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** The 2e pool priced for this party: each creature's XP by its level against the party's. */
export function pf2eForParty(pool: Creature[], levels: number[]): Creature[] {
  const pl = pf2ePartyLevel(levels)
  return pool.map((c) => ({ ...c, xp: pf2eXp(c.cr, pl) })).filter((c) => c.xp > 0)
}

/** Codes of books whose creature entries are summons, companions and class options, never wandering monsters. */
const NOT_WANDERING_BOOKS = new Set(['PHB', 'FOA', 'ARC', 'SUM', 'HOF'])
const BOOK_PREFERENCE: Record<string, number> = { MM: 0, SRD: 1 }

export interface IndexEntry {
  name: string
  kind: string
  book: string
  summary?: string
  path?: string | null
  srd?: string | null
  pdfPage?: number
  pdfPages?: string
  locator?: string
}

const lower = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim()

function singular(w: string): string {
  if (/wolves$/.test(w)) return w.replace(/wolves$/, 'wolf')
  if (/ies$/.test(w)) return w.replace(/ies$/, 'y')
  if (/(ss|us)$/.test(w)) return w
  if (/(ches|shes|xes)$/.test(w)) return w.replace(/es$/, '')
  return w.replace(/s$/, '')
}

/** A creature's family: wolf, dire wolf and winter wolf are all "wolf"; every white dragon is "white dragon". */
export function familyOf(name: string, data: Pick<BestiaryData, 'families' | 'familyPrefixes'>): string {
  const n = lower(name)
  if (data.families[n]) return data.families[n]
  const bare = n.replace(/\s*\(.*?\)\s*/g, ' ').trim()
  if (data.families[bare]) return data.families[bare]
  let m = /^(?:young|adult|ancient|elder)\s+(.+?)\s+dragon$/.exec(bare) ?? /^(.+?)\s+dragon\s+wyrmling$/.exec(bare) ?? /^(.+?)\s+wyrmling$/.exec(bare)
  if (m) return `${m[1]} dragon`
  m = /^swarm of (.+)$/.exec(bare)
  if (m) return familyOf(singular(m[1]), data)
  const prefixes = [...data.familyPrefixes].sort((a, b) => b.length - a.length)
  for (const p of prefixes) if (bare === p || bare.startsWith(`${p} `)) return p
  m = /^giant (.+)$/.exec(bare)
  if (m) return familyOf(m[1], data)
  return bare
}

function whereOf(e: IndexEntry): string {
  if (e.path) return e.path
  const p = String(e.pdfPages ?? e.pdfPage ?? '?').replace(/^(\d+)\s*-\s*\1$/, '$1')
  return `${e.book} p.${p}${e.srd ? ` (SRD text: ${e.srd})` : ''}`
}

function habitatsOf(summary: string): string[] | null {
  const m = /Habitat:\s*([^;·]+)/.exec(summary)
  if (!m) return null
  const out = m[1]
    .split(/,\s*/)
    .map((h) => h.replace(/\(.*$/, '').trim())
    .map((h) => (h === 'Any' ? 'Any' : (HABITATS as readonly string[]).find((x) => x.toLowerCase() === h.toLowerCase()) ?? ''))
    .filter(Boolean)
  return out.length ? out : null
}

/** Every monster in the library that can turn up at random: one per name (a full monster book first, then the SRD), with CR, habitats and family. */
export function buildPool(entries: IndexEntry[], data: BestiaryData): Creature[] {
  const byName = new Map<string, IndexEntry[]>()
  for (const e of entries) {
    if (e.kind !== 'monster') continue
    if (NOT_WANDERING_BOOKS.has(e.book)) continue
    if (/companion|scales with|ranger level|warlock level|artificer level/i.test(`${e.name} ${e.summary ?? ''}`)) continue
    const k = lower(e.name)
    byName.set(k, [...(byName.get(k) ?? []), e])
  }
  const exclude = new Set(data.exclude.map(lower))
  const habitatData = new Map(Object.entries(data.habitats).map(([k, v]) => [lower(k), v]))
  const tropical = new Set(data.tropical.map(lower))
  const hot = new Set(data.hot.map(lower))
  const cold = new Set(data.cold.map(lower))
  const out: Creature[] = []
  for (const [k, list] of byName) {
    if (exclude.has(k)) continue
    const sorted = [...list].sort((a, b) => (BOOK_PREFERENCE[a.book] ?? 2) - (BOOK_PREFERENCE[b.book] ?? 2))
    const e = sorted[0]
    const facets = sorted.map((x) => facetsOf(x))
    const cr = facets.find((f) => f.cr !== undefined)?.cr
    if (cr === undefined || cr <= 0) continue
    const xp = crToXp(cr)
    if (!xp) continue
    const summary = (e.summary ?? '').replace(/^\[SRD\]\s*/, '')
    const habitats = sorted.map((x) => habitatsOf(x.summary ?? '')).find(Boolean) ?? habitatData.get(k) ?? ['Any']
    const type = facets.find((f) => f.type)?.type ?? 'Monstrosity'
    const size = facets.find((f) => f.size)?.size ?? 'Medium'
    let climate: Creature['climate'] = tropical.has(k) ? 'tropical' : hot.has(k) ? 'hot' : cold.has(k) ? 'cold' : undefined
    if (!climate && habitats.length === 1 && habitats[0] === 'Arctic') climate = 'cold'
    if (!climate && habitats.length === 1 && habitats[0] === 'Desert') climate = 'hot'
    const people = type === 'Humanoid' && (habitats.includes('Any') || habitats.includes('Urban'))
    out.push({ name: e.name, book: e.book, cr, xp, size, type, habitats, climate, family: familyOf(e.name, data), people, where: whereOf(e), summary })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

// ------------------------------------------------------------------------------------------ history

export interface EncounterRecord {
  at: string
  source: 'draw' | 'hand' | 'seed'
  families: string[]
  types: string[]
  names: string[]
  terrain?: string
}

export interface DrawRecord {
  id: string
  at: string
  families: string[]
  names: string[]
  rerolled: boolean
}

export interface StoryFoe {
  name: string
  family: string
  reason: string
  at: string
}

/** The draw's history plus the variety ledger (fights, enemy plans, quests): one file per campaign. */
export interface EncounterHistory extends VarietyLedger {
  v: 1
  /** When the history was first filled from the table log. */
  seeded?: string
  encounters: EncounterRecord[]
  /** family → the encounter count it stays out of the draw until (long cool-downs). */
  cooled: Record<string, number>
  storyFoes: StoryFoe[]
  draws: DrawRecord[]
}

export const emptyHistory = (): EncounterHistory => ({ v: 1, encounters: [], cooled: {}, storyFoes: [], draws: [], fights: [], plans: [], quests: [] })

/** The player's choice: a family you have fought stays out of the draw for the next 5 encounters. */
export const COOL_DOWN = 5
/** Then it comes back slowly, at half weight, for this many more. */
export const WARM_UP = 5
/** A family fought on 3 or more of the last 20 session days starts on this long cool-down. */
export const OVERUSED_COOL_DOWN = 15
export const OVERUSED_DAYS = 3
export const OVERUSED_WINDOW = 20

/** How many encounters ago a family was last met (0 = the latest), or null if never. */
export function encountersSince(h: EncounterHistory, family: string): number | null {
  for (let i = h.encounters.length - 1; i >= 0; i--) if (h.encounters[i].families.includes(family)) return h.encounters.length - 1 - i
  return null
}

export function familyWeight(h: EncounterHistory, family: string): number {
  if ((h.cooled[family] ?? 0) > h.encounters.length) return 0
  const since = encountersSince(h, family)
  if (since === null) return 1.3
  if (since < COOL_DOWN) return 0
  if (since < COOL_DOWN + WARM_UP) return 0.5
  return 1
}

function typeBalance(h: EncounterHistory, type: string): number {
  const recent = h.encounters.slice(-4)
  const n = recent.filter((e) => e.types.includes(type)).length
  return 1 / (1 + 0.5 * n)
}

/**
 * Fill a new history from the table log: families met on the last session days count as recent encounters,
 * and families met on 3+ of the last 20 days start on a long cool-down. People (bandits, guards…) are left out.
 */
export function seedHistory(lines: { time?: string; kind?: string; text?: string }[], pool: Creature[], data: Pick<BestiaryData, 'families' | 'familyPrefixes'>, now: string): EncounterHistory {
  const h = emptyHistory()
  h.seeded = now
  const names = new Map<string, string>()
  for (const c of pool) if (!c.people) names.set(lower(c.name), c.family)
  for (const [alias, fam] of Object.entries(data.families)) names.set(alias, fam)
  const typeOf = new Map(pool.map((c) => [c.family, c.type]))
  const kinds = new Set(['move', 'roll', 'hp', 'condition', 'initiative', 'turn', 'path', 'reveal', 'hide', 'token', 'effect'])
  const days = new Map<string, Set<string>>()
  for (const l of lines) {
    if (!l.text || !l.time || (l.kind && !kinds.has(l.kind))) continue
    const words = l.text.toLowerCase().match(/[a-z][a-z'-]*/g) ?? []
    const found = new Set<string>()
    for (let i = 0; i < words.length; i++) {
      for (const n of [3, 2, 1]) {
        if (i + n > words.length) continue
        const w = words.slice(i, i + n).join(' ')
        const fam = names.get(w) ?? (n === 1 ? undefined : names.get(singular(w)))
        if (fam) {
          found.add(fam)
          break
        }
      }
    }
    if (!found.size) continue
    const day = l.time.slice(0, 10)
    const set = days.get(day) ?? new Set<string>()
    found.forEach((f) => set.add(f))
    days.set(day, set)
  }
  const order = [...days.keys()].sort()
  const window = order.slice(-OVERUSED_WINDOW)
  for (const day of order.slice(-COOL_DOWN - WARM_UP)) {
    const fams = [...(days.get(day) ?? [])]
    h.encounters.push({ at: `${day}T12:00:00.000Z`, source: 'seed', families: fams, types: [...new Set(fams.map((f) => typeOf.get(f) ?? ''))].filter(Boolean), names: fams })
  }
  const count = new Map<string, number>()
  for (const day of window) for (const f of days.get(day) ?? []) count.set(f, (count.get(f) ?? 0) + 1)
  for (const [f, n] of count) if (n >= OVERUSED_DAYS) h.cooled[f] = h.encounters.length + OVERUSED_COOL_DOWN
  return h
}

// ------------------------------------------------------------------------------------------ the draw

export type Rng = () => number

export interface DrawOptions {
  /** Which rules price the encounter (default 5e 2024). 2e pools must be priced with pf2eForParty first. */
  system?: EncounterSystem
  terrain: Terrain
  levels: number[]
  difficulty?: Difficulty
  climate?: Climate
  season?: Season
  purpose?: Purpose
  setting?: string
  /** Creature names from the region's own list (a world or campaign bestiary table). */
  region?: string[]
  /** Guards or help for a story villain ("fire cult", "smuggler ring"): followers lean away from plain people. */
  serves?: string
}

export interface Group {
  creature: Creature
  count: number
}

export interface Encounter {
  difficulty: Difficulty
  budget: number
  xp: number
  shape: 'solo' | 'pair' | 'pack' | 'leader' | 'mixed'
  ring: 'home' | 'neighbours' | 'strange'
  groups: Group[]
  activity: string
  /** For the strange ring: why it might be here. */
  why?: string
  fromSetting: boolean
  fromRegion: boolean
}

function pickWeighted<T>(items: T[], weight: (t: T) => number, rng: Rng): T | null {
  let total = 0
  const ws = items.map((x) => {
    const w = Math.max(0, weight(x))
    total += w
    return w
  })
  if (total <= 0) return null
  let r = rng() * total
  for (let i = 0; i < items.length; i++) {
    r -= ws[i]
    if (r < 0) return items[i]
  }
  return items[items.length - 1]
}

const COLD_BLOODED = /spider|wasp|centipede|scorpion|beetle|insect|snake|lizard|frog|toad|crocodile|stirge|ankheg|grub|serpent/i
const STRANGE_TYPES = new Set(['Undead', 'Construct', 'Fey', 'Fiend', 'Aberration', 'Celestial', 'Elemental', 'Monitor', 'Spirit'])
const FOLK_FAMILIES = new Set(['goblin', 'hobgoblin', 'bugbear', 'kobold', 'gnoll', 'orc', 'lizardfolk', 'troglodyte', 'dragonborn'])

const STRANGE_WHY: Record<string, string> = {
  Undead: 'restless dead: an old battlefield, a barrow, an unburied crime or a necromancer nearby',
  Construct: "left on guard by someone long gone, or a maker's creation loose from its post",
  Fey: 'a thin place to the fey realm, a broken bargain or a fey errand',
  Fiend: 'summoned, bargained for, or slipped through a rift; someone is behind it',
  Aberration: 'something from far below or beyond: a crack to the Underdark, a dreamer, a mad cult',
  Celestial: "on a god's errand, testing or warning the party (rarely hostile)",
  Elemental: 'a planar seep, a storm, a broken binding, or a wizard\'s servant gone free',
  Monitor: 'sent from beyond on a cosmic errand: a soul out of place, a broken law of nature, a balance to restore',
  Spirit: 'a grudge, a broken shrine or an unfinished duty holds it here'
}

function climateFactor(c: Creature, climate: Climate, season: Season | undefined, terrain: Terrain): number {
  const cl = terrain.jungle ? 'tropical' : climate
  let f = 1
  if (c.climate === 'tropical') f = cl === 'tropical' ? 1 : cl === 'hot' ? 0.4 : 0
  else if (c.climate === 'hot') f = cl === 'hot' ? 1 : cl === 'tropical' ? 0.6 : cl === 'temperate' ? 0.15 : 0
  else if (c.climate === 'cold') f = cl === 'cold' ? 1 : cl === 'temperate' ? (season === 'winter' ? 0.4 : 0.15) : 0
  if (season === 'winter' && cl !== 'tropical' && cl !== 'hot' && COLD_BLOODED.test(c.name)) f *= 0.25
  if (cl === 'cold' && COLD_BLOODED.test(c.name)) f *= 0.1
  return f
}

/** Lives in the water: sharks, squid, sea serpents (never on dry land). */
export function isAquatic(c: Creature): boolean {
  return c.habitats.includes('Underwater') && c.habitats.every((h) => h === 'Underwater' || h === 'Coastal')
}

/** Which ring a creature is in for this terrain (null: it does not belong here at all). */
export function ringOf(c: Creature, t: Terrain): Encounter['ring'] | null {
  const homes = new Set<string>(t.home)
  if (isAquatic(c) && !homes.has('Underwater') && !homes.has('Coastal')) return null
  if (c.habitats.some((h) => homes.has(h))) return 'home'
  if (t.dungeon && (c.habitats.includes('Underdark') || ['Undead', 'Construct', 'Ooze', 'Aberration'].includes(c.type))) return 'home'
  if (t.road && c.people) return 'home'
  if (homes.has('Urban') && c.people) return 'home'
  if (c.habitats.includes('Any') || c.people) return 'neighbours'
  const near = new Set<string>(t.home.flatMap((h) => NEIGHBOURS[h]))
  if (t.dungeon) near.add('Mountain')
  if (c.habitats.some((h) => near.has(h))) return 'neighbours'
  if (STRANGE_TYPES.has(c.type) || c.habitats.includes('Planar')) return 'strange'
  return null
}

const CASTER = /cult|priest|mage|warlock|necromancer|conjurer|fanatic|acolyte|summoner|witch|sorcerer|druid|diviner|evoker|abjurer|transmuter|enchanter|illusionist|blood|speaker|chosen|blessed/i

/** Can these two turn up together (a leader's followers, or two kinds in one group)? */
export function goTogether(a: Creature, b: Creature): boolean {
  if (a.family === b.family) return true
  if (isAquatic(a) !== isAquatic(b)) return false
  const shared = a.habitats.includes('Any') || b.habitats.includes('Any') || a.habitats.some((h) => b.habitats.includes(h))
  if (!shared) return false
  const folk = (c: Creature): boolean => c.type === 'Humanoid' || FOLK_FAMILIES.has(c.family)
  const caster = (c: Creature): boolean => c.people && CASTER.test(c.name)
  const pair = (x: (c: Creature) => boolean, y: (c: Creature) => boolean): boolean => (x(a) && y(b)) || (x(b) && y(a))
  const ty = (t: string) => (c: Creature): boolean => c.type === t
  const beastly = (c: Creature): boolean => c.type === 'Beast' && c.size !== 'Tiny'
  if (pair(folk, beastly) || pair((c) => FOLK_FAMILIES.has(c.family), ty('Giant'))) return true
  if (folk(a) && folk(b)) return a.people && b.people
  if (pair(ty('Giant'), beastly) || pair(ty('Giant'), ty('Giant'))) return true
  if (pair(ty('Undead'), ty('Undead')) || pair(ty('Undead'), caster)) return true
  if (pair(ty('Fiend'), ty('Fiend')) || pair(ty('Fiend'), caster)) return true
  if (pair(ty('Dragon'), (c) => /kobold|draconi|dragon|cult/i.test(c.name)) || pair(ty('Dragon'), caster)) return true
  if (pair(ty('Fey'), ty('Fey')) || pair(ty('Fey'), beastly) || pair(ty('Fey'), ty('Plant'))) return true
  if (pair(ty('Plant'), ty('Plant')) || pair(ty('Elemental'), ty('Elemental'))) return true
  if (pair(ty('Construct'), caster) || pair(ty('Construct'), ty('Construct'))) return true
  if (pair(ty('Aberration'), ty('Aberration'))) return true
  return false
}

const LEADER = /sovereign|\bking\b|queen|chief|captain|\blord\b|boss|warlord|matriarch|patriarch|war ?leader|high priest|mastermind|baron|overlord|tyrant/i
const RANK_AND_FILE = /bandit|guard|warrior|tough|cultist|pirate|berserker|scout|soldier|thug|acolyte|tribal|infantry|archer|gladiator|commoner|militia|knight|veteran|sentry|hunter|raider|fanatic/i

/** How many of one creature can sensibly turn up together. */
export function maxGroup(c: Creature, cap: number): number {
  if (/\bhag\b/.test(c.family)) return Math.min(cap, 3)
  if (/legendary/i.test(c.summary) || c.size === 'Gargantuan') return 1
  if (LEADER.test(c.name)) return 1
  if (/swarm/i.test(c.name)) return Math.min(cap, 3)
  if (/wisp|specter|spectre|ghost|wraith|banshee|poltergeist|\bshadow\b/i.test(c.name)) return Math.min(cap, 3)
  if ((c.people || FOLK_FAMILIES.has(c.family)) && CASTER.test(c.name)) return Math.min(cap, 2)
  if (c.people && !RANK_AND_FILE.test(c.name)) return Math.min(cap, 2)
  if (c.people && c.cr >= 3) return Math.min(cap, 3)
  const groupy = c.people || c.type === 'Humanoid' || FOLK_FAMILIES.has(c.family) || c.type === 'Undead' || c.type === 'Beast' || /swarm/i.test(c.name) || ((c.type === 'Fiend' || c.type === 'Fey') && c.cr <= 4)
  const bySize = c.size === 'Huge' ? 3 : c.size === 'Large' ? (groupy ? 6 : 3) : cap
  return Math.max(1, Math.min(cap, groupy ? bySize : Math.min(bySize, c.type === 'Dragon' ? 2 : 3)))
}

const INTELLIGENT = new Set(['Humanoid', 'Giant', 'Fiend', 'Fey', 'Dragon', 'Aberration', 'Celestial', 'Monitor'])

function activityFor(purpose: Purpose, lead: Creature, rng: Rng): string {
  const clever = INTELLIGENT.has(lead.type) || FOLK_FAMILIES.has(lead.family)
  const table: [string, number][] = [
    ['hunting or patrolling, and they have not seen the party yet', 3],
    ['feeding or resting; the party may spot them first', 2],
    ['asleep or in camp', 1],
    ['passing through, heading somewhere else', 2],
    ['fleeing from something worse that is still out there', 1],
    ['already fighting someone or something else', 1],
    ['guarding a place, a cache or a captive', 1],
    ['wounded, trapped or starving, and dangerous for it', 1]
  ]
  if (clever) table.push(['willing to talk, trade or bargain before any fight', 2], ['lying in wait for travellers', 1])
  if (purpose === 'ambush') return clever ? 'lying in wait, with a plan' : 'lying in wait, hungry'
  if (purpose === 'guards') return 'on watch, guarding this place'
  if (purpose === 'hunt') return 'hunting, and on the party\'s trail'
  if (purpose === 'lair') {
    const lair: [string, number][] = [['at home: resting, feeding or tending young', 3], ['asleep', 1], ['alert: they heard the party coming', 2]]
    if (clever) lair.push(['busy with their own business (a ritual, a quarrel, counting loot)', 2])
    return pickWeighted(lair, (x) => x[1], rng)?.[0] ?? lair[0][0]
  }
  return pickWeighted(table, (x) => x[1], rng)?.[0] ?? table[0][0]
}

function wordsMatch(setting: string, c: Creature): boolean {
  const words = setting.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []
  const stop = new Set(['the', 'and', 'old', 'with', 'for', 'from', 'near', 'haunted', 'abandoned', 'ruined', 'great', 'dark', 'deep', 'high', 'low'])
  const hay = `${c.name} ${c.type} ${c.family} ${c.summary}`.toLowerCase()
  return words.filter((w) => !stop.has(w)).some((w) => hay.includes(w.replace(/s$/, '')))
}

export function partyCap(levels: number[]): number {
  return Math.min(12, Math.max(4, levels.length * 2))
}

/** The highest CR (2e: level) a single creature may have for this party (higher only for set pieces). */
export function crCap(levels: number[], difficulty: Difficulty, system: EncounterSystem = 'dnd5e'): number {
  if (system === 'pf2e') return pf2ePartyLevel(levels) + (difficulty === 'high' ? 3 : difficulty === 'moderate' ? 2 : 1)
  const avg = levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length)
  return Math.max(1, Math.round(avg) + (difficulty === 'high' ? 3 : difficulty === 'moderate' ? 2 : 1))
}

/** Roll one encounter. Returns null only when nothing in the whole pool fits (an empty library). */
export function drawEncounter(pool: Creature[], h: EncounterHistory, o: DrawOptions, rng: Rng): Encounter | null {
  const difficulty: Difficulty = o.difficulty ?? (pickWeighted<[Difficulty, number]>([['low', 3], ['moderate', 5], ['high', 2]], (x) => x[1], rng)?.[0] ?? 'moderate')
  const budget = budgetFor(o, difficulty)
  const purpose = o.purpose ?? 'travel'
  const climate = o.climate ?? 'temperate'
  const cap = partyCap(o.levels)
  const maxCr = crCap(o.levels, difficulty, o.system)
  const region = new Set((o.region ?? []).map(lower))
  const ringOfC = new Map(pool.map((c) => [c, ringOf(c, o.terrain)]))
  const familySize = new Map<string, number>()
  for (const c of pool) familySize.set(c.family, (familySize.get(c.family) ?? 0) + 1)
  const base = (c: Creature): number => {
    if (c.cr > maxCr) return 0
    if (!ringOfC.get(c)) return 0
    let w = climateFactor(c, climate, o.season, o.terrain) * familyWeight(h, c.family) * typeBalance(h, c.type)
    if (c.type === 'Celestial') w *= 0.3
    if (c.type === 'Dragon' && !/wyrmling/i.test(c.name)) w *= 0.3
    if (/legendary/i.test(c.summary)) w *= 0.4
    w /= Math.sqrt(familySize.get(c.family) ?? 1)
    if (purpose === 'guards' && !(c.people || c.type === 'Construct' || c.type === 'Beast' || FOLK_FAMILIES.has(c.family) || INTELLIGENT.has(c.type))) w *= 0.3
    if (purpose === 'hunt' && !['Beast', 'Monstrosity', 'Undead', 'Dragon', 'Fiend'].includes(c.type)) w *= 0.3
    if (purpose === 'lair' && c.people) w *= 0.3
    // A villain's help: beasts, constructs, summoned things and monsters before more of the same people.
    if (o.serves && c.people) w *= 0.25
    if (o.serves && wordsMatch(o.serves, c)) w *= 6
    if (c.rarity === 'uncommon') w *= 0.6
    if (c.rarity === 'rare') w *= 0.3
    return w
  }
  const weightOf = new Map(pool.map((c) => [c, base(c)]))
  // Strange things: each kind (undead, fiends, fey…) about as likely as the others, however many stat blocks it has.
  const strangeTypes = new Map<string, number>()
  for (const c of pool) if (ringOfC.get(c) === 'strange' && (weightOf.get(c) ?? 0) > 0) strangeTypes.set(c.type, (strangeTypes.get(c.type) ?? 0) + 1)
  for (const c of pool) if (ringOfC.get(c) === 'strange') weightOf.set(c, (weightOf.get(c) ?? 0) * (10 / (strangeTypes.get(c.type) ?? 10)))

  // The ring: home 60%, neighbours and wanderers 30%, strange 10% (a lair is mostly home).
  const ringWeights: [Encounter['ring'], number][] = purpose === 'lair' ? [['home', 80], ['neighbours', 15], ['strange', 5]] : [['home', 60], ['neighbours', 30], ['strange', 10]]
  const rings = (() => {
    const first = pickWeighted(ringWeights, (x) => x[1], rng)?.[0] ?? 'home'
    return [first, ...(['home', 'neighbours', 'strange'] as const).filter((r) => r !== first)]
  })()

  // Shapes and the XP band the lead creature must fall in.
  type Shape = Encounter['shape']
  const shapeWeights: [Shape, number][] = [['solo', 25], ['pair', 15], ['pack', 25], ['leader', 20], ['mixed', 15]]
  if (purpose === 'guards') shapeWeights.forEach((s) => (s[1] *= s[0] === 'leader' || s[0] === 'mixed' || s[0] === 'pack' ? 2 : 0.5))
  if (purpose === 'lair') shapeWeights.forEach((s) => (s[1] *= s[0] === 'solo' || s[0] === 'leader' ? 1.6 : 1))
  const band = (s: Shape): [number, number] => {
    switch (s) {
      case 'solo':
        return [0.5 * budget, 1.05 * budget]
      case 'pair':
        return [0.28 * budget, 0.52 * budget]
      case 'pack':
        return [(0.6 * budget) / cap, budget / 3]
      case 'leader':
        return [0.25 * budget, 0.55 * budget]
      case 'mixed':
        return [0.3 * budget, 0.6 * budget]
    }
  }

  const setting = o.setting && rng() < 1 / 3 ? o.setting : undefined
  const useRegion = region.size > 0 && rng() < 0.4

  const shapes = (() => {
    const out: Shape[] = []
    const left = [...shapeWeights]
    while (left.length) {
      const s = pickWeighted(left, (x) => x[1], rng)
      if (!s) break
      out.push(s[0])
      left.splice(left.indexOf(s), 1)
    }
    return out
  })()

  const tryBuild = (ring: Encounter['ring'], shape: Shape, filter?: (c: Creature) => boolean): Encounter | null => {
    const [lo, hi] = band(shape)
    const need = shape === 'pair' ? 2 : shape === 'pack' ? 3 : 1
    const cands = pool.filter((c) => ringOfC.get(c) === ring && (weightOf.get(c) ?? 0) > 0 && c.xp >= lo && c.xp <= hi && maxGroup(c, cap) >= need && (!filter || filter(c)))
    const lead = pickWeighted(cands, (c) => weightOf.get(c) ?? 0, rng)
    if (!lead) return null
    const groups: Group[] = []
    if (shape === 'solo') groups.push({ creature: lead, count: 1 })
    else if (shape === 'pair') groups.push({ creature: lead, count: 2 })
    else if (shape === 'pack') groups.push({ creature: lead, count: Math.max(3, Math.min(maxGroup(lead, cap), Math.floor(budget / lead.xp))) })
    else {
      const leadCount = shape === 'mixed' && maxGroup(lead, cap) >= 2 && lead.xp * 2 <= 0.6 * budget && rng() < 0.4 ? 2 : 1
      groups.push({ creature: lead, count: leadCount })
      const rest = budget - lead.xp * leadCount
      const maxXp = shape === 'leader' ? lead.xp / 2 : rest / 2
      const minXp = rest / (cap - leadCount)
      const okSecond = (c: Creature): boolean =>
        c !== lead && c.xp <= maxXp && c.xp >= minXp && c.cr <= maxCr && (weightOf.get(c) ?? 0) > 0 && goTogether(lead, c) && (shape === 'mixed' ? c.family !== lead.family : true)
      let seconds = pool.filter(okSecond)
      if (shape === 'leader') {
        // A leader brings its own kind; failing that, beasts or lesser creatures of its own type.
        const kin = seconds.filter((c) => c.family === lead.family)
        const handler = lead.type === 'Humanoid' || lead.type === 'Giant' || FOLK_FAMILIES.has(lead.family)
        seconds = kin.length ? kin : seconds.filter((c) => (handler && c.type === 'Beast') || (c.type === lead.type && !c.people && !handler))
      }
      const second = pickWeighted(seconds, (c) => (ringOfC.get(c) ? 1 : 0.5) * (weightOf.get(c) ?? 0), rng)
      if (!second) return null
      const n = Math.min(cap - leadCount, maxGroup(second, cap), Math.floor(rest / second.xp))
      if (n < (shape === 'leader' ? 2 : 1)) return null
      groups.push({ creature: second, count: n })
    }
    const xp = groups.reduce((n, g) => n + g.creature.xp * g.count, 0)
    if (xp < 0.5 * budget || xp > 1.15 * budget) return null
    return {
      difficulty,
      budget,
      xp,
      shape,
      ring,
      groups,
      activity: activityFor(purpose, lead, rng),
      why: ring === 'strange' ? STRANGE_WHY[lead.type] ?? 'out of place here: give it a reason (a rift, a curse, a summoner, a lost traveller)' : undefined,
      fromSetting: false,
      fromRegion: false
    }
  }

  if (useRegion) {
    for (const shape of shapes) {
      for (const ring of rings) {
        const e = tryBuild(ring, shape, (c) => region.has(lower(c.name)) || region.has(c.family))
        if (e) return { ...e, fromRegion: true }
      }
    }
  }
  if (setting) {
    for (const shape of shapes) {
      for (const ring of rings) {
        const e = tryBuild(ring, shape, (c) => wordsMatch(setting, c))
        if (e) return { ...e, fromSetting: true }
      }
    }
  }
  for (const ring of rings) {
    for (const shape of shapes) {
      const e = tryBuild(ring, shape)
      if (e) return e
    }
  }
  return null
}

/** Three boss candidates the party has never met, in the right CR band, for a boss that comes up on the spot. */
export function bossCandidates(pool: Creature[], h: EncounterHistory, o: DrawOptions, rng: Rng, n = 3): Creature[] {
  const difficulty: Difficulty = o.difficulty === 'low' || o.difficulty === 'moderate' ? 'high' : o.difficulty ?? 'high'
  const budget = budgetFor(o, difficulty)
  const avg = o.levels.reduce((a, b) => a + b, 0) / Math.max(1, o.levels.length)
  const pf = o.system === 'pf2e'
  // 2e bosses are usually 2 to 4 levels above the party.
  const maxCr = pf ? pf2ePartyLevel(o.levels) + 4 : Math.round(avg) + 5
  const minCr = pf ? pf2ePartyLevel(o.levels) + 1 : -Infinity
  const climate = o.climate ?? 'temperate'
  const cands = pool.filter((c) => {
    if (c.xp < 0.5 * budget || c.xp > (pf ? 1.35 : 1.25) * budget || c.cr > maxCr || c.cr < minCr) return false
    if (c.people && c.cr < avg) return false
    return ringOf(c, o.terrain) !== null
  })
  const weight = (c: Creature): number => {
    const ring = ringOf(c, o.terrain)
    const met = encountersSince(h, c.family) !== null
    return climateFactor(c, climate, o.season, o.terrain) * (ring === 'home' ? 1 : ring === 'neighbours' ? 0.6 : 0.3) * (met ? 0.15 : 1) * (c.rarity === 'rare' ? 0.5 : 1) * (INTELLIGENT.has(c.type) ? 1.4 : 1) * (c.type === 'Celestial' ? 0.2 : 1) * ((h.cooled[c.family] ?? 0) > h.encounters.length ? 0 : 1)
  }
  const out: Creature[] = []
  let left = cands
  while (out.length < n) {
    const c = pickWeighted(left, weight, rng)
    if (!c) break
    out.push(c)
    left = left.filter((x) => x.family !== c.family)
  }
  return out
}

/** Record a drawn encounter in the history. */
export function recordEncounter(h: EncounterHistory, e: Encounter, terrain: string, id: string, at: string): void {
  const families = [...new Set(e.groups.map((g) => g.creature.family))]
  const names = e.groups.map((g) => g.creature.name)
  h.encounters.push({ at, source: 'draw', families, types: [...new Set(e.groups.map((g) => g.creature.type))], names, terrain })
  h.draws.push({ id, at, families, names, rerolled: false })
  h.draws = h.draws.slice(-10)
}

/** A seeded random number generator for tests. */
export function seeded(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export { crValue }
