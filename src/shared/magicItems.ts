/**
 * Magic item draws: the app rolls magic items for loot and shops from every magic item in
 * the player's rules library, weighted toward what the party can use and away from anything the
 * party has already owned or been offered. The GM gets only what was rolled.
 *
 * Pure logic here (pool, party profile, weights, the draw, prices); files and tools live in
 * src/main/magicItemDraw.ts.
 */

export const ITEM_RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary'] as const
export type ItemRarity = (typeof ITEM_RARITIES)[number]

export const ITEM_CATEGORIES = ['weapon', 'armor', 'shield', 'ammunition', 'potion', 'scroll', 'ring', 'rod', 'staff', 'wand', 'wondrous'] as const
export type ItemCategory = (typeof ITEM_CATEGORIES)[number]

/** Kinds the GM can ask for (groups of categories). */
export const ITEM_KINDS: Record<string, readonly ItemCategory[]> = {
  arms: ['weapon', 'armor', 'shield', 'ammunition'],
  arcana: ['wand', 'staff', 'rod', 'scroll'],
  gear: ['wondrous', 'ring'],
  potions: ['potion'],
  weapon: ['weapon', 'ammunition'],
  armor: ['armor', 'shield'],
  potion: ['potion'],
  scroll: ['scroll'],
  ring: ['ring'],
  rod: ['rod'],
  staff: ['staff'],
  wand: ['wand'],
  wondrous: ['wondrous']
}

/** One rules-index entry (only the fields the pool needs). */
export interface IndexEntry {
  name: string
  kind: string
  book: string
  summary?: string
  pdfPage?: number
  pdfPages?: string
  path?: string | null
  srd?: string | null
  locator?: string
}

export interface MagicItem {
  name: string
  /** Normalised name (for matching). */
  key: string
  /** Items that count as the same thing for "never again" (every Potion of X Resistance, every +N weapon). */
  family: string
  book: string
  /** Rarities it can be rolled at (several when the rarity varies, like +1/+2/+3 weapons). */
  rarities: ItemRarity[]
  category: ItemCategory
  attunement: boolean
  /** Classes (lower case) or "spellcaster" that the attunement is limited to. */
  attuneBy: string[]
  /** Species (lower case) the attunement is limited to. */
  speciesOnly: string[]
  consumable: boolean
  sentient: boolean
  summary: string
  /** Where to read the full text. */
  where: string
}

export const CLASS_NAMES = ['artificer', 'barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard', 'summoner'] as const
const CASTER_CLASSES = new Set(['artificer', 'bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard', 'summoner'])
const SPECIES = ['dwarf', 'elf', 'halfling', 'gnome', 'orc', 'dragonborn', 'tiefling', 'goliath', 'aasimar', 'giant'] as const

export function normItem(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Family of an item: parentheses, +N and damage types dropped, so variants count as one. */
export function familyOf(name: string): string {
  let n = normItem(name.replace(/\([^)]*\)/g, ' '))
  // "Weapon, +1, +2, or +3" and "+2 Shield" are one family each.
  if (/\+\d/.test(n)) n = n.replace(/\+\d/g, ' ').replace(/\bor\b/g, ' ')
  n = n.replace(/\b(acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder)\b/g, ' ')
  n = n.replace(/\b(hill|frost|stone|cloud|storm) giant\b/g, 'giant')
  return n.replace(/\s+/g, ' ').trim()
}

const RARITY_RE = /\b(very rare|uncommon|common|rare|legendary|artifact)\b/gi

function raritiesOf(s: string): { list: ItemRarity[]; artifact: boolean; varies: boolean } {
  const head = s.slice(0, 160)
  const varies = /rarity varies|\bvaries\b/i.test(head)
  const found = [...(varies ? s : head).matchAll(RARITY_RE)].map((m) => m[1].toLowerCase())
  const artifact = !varies && found[0] === 'artifact'
  const list = [...new Set(found.filter((r): r is ItemRarity => (ITEM_RARITIES as readonly string[]).includes(r)))]
  return { list: varies ? list : list.slice(0, 1), artifact, varies }
}

const WEAPON_WORDS =
  /\b(sword|longsword|shortsword|greatsword|scimitar|rapier|dagger|axe|battleaxe|greataxe|handaxe|mace|hammer|warhammer|maul|flail|morningstar|spear|trident|javelin|glaive|halberd|pike|lance|whip|sickle|club|greatclub|quarterstaff|bow|longbow|shortbow|crossbow|sling|blade|scythe|war pick|dart|weapon)\b/i
const ARMOR_WORDS = /\b(armor|armour|plate|mail|breastplate|chain|scale|leather|hide|half plate|splint)\b/i
const AMMO_WORDS = /\b(ammunition|arrow|arrows|bolt|bolts|bullet|bullets|needle)\b/i

function categoryOf(name: string, summary: string): ItemCategory {
  const s = summary.replace(/^\[SRD\]\s*/, '')
  const m = /^(Wondrous item|Wondrous|Weapon|Armor|Potion|Ring|Rod|Scroll|Staff|Wand|Ammunition|Shield)\b/i.exec(s)
  if (m) {
    const c = m[1].toLowerCase()
    if (c.startsWith('wondrous')) return 'wondrous'
    if (c === 'weapon' && AMMO_WORDS.test(s.slice(0, 40)) && !WEAPON_WORDS.test(s.slice(6, 40).replace(/weapon/i, ''))) return 'ammunition'
    if (c === 'armor' && /\bshield\b/i.test(s.slice(0, 40))) return 'shield'
    return c as ItemCategory
  }
  const n = name.toLowerCase()
  if (/\b(potion|philter|elixir|oil of|draught)\b/.test(n)) return 'potion'
  if (/\bscroll\b/.test(n)) return 'scroll'
  if (/^ring\b|\bring of\b|\bring$/.test(n)) return 'ring'
  if (/^wand\b|\bwand of\b/.test(n)) return 'wand'
  if (/^rod\b|\brod of\b/.test(n)) return 'rod'
  if (/^staff\b|\bstaff of\b/.test(n)) return 'staff'
  if (/\bshield\b/.test(n)) return 'shield'
  if (AMMO_WORDS.test(n) && !/\bquiver\b/.test(n)) return 'ammunition'
  if (WEAPON_WORDS.test(n)) return 'weapon'
  if (ARMOR_WORDS.test(n) && !/\b(robe|cloak|bracers)\b/.test(n)) return 'armor'
  return 'wondrous'
}

function attunementOf(summary: string): { attunement: boolean; by: string[]; species: string[] } {
  const s = summary.slice(0, 220)
  if (!/attun/i.test(s) || /no attunement/i.test(s)) return { attunement: false, by: [], species: [] }
  const m = /attun\w*\s*(?:by|\()\s*([^).;]+)/i.exec(s)
  const by: string[] = []
  const species: string[] = []
  if (m) {
    const words = m[1].toLowerCase()
    for (const c of CLASS_NAMES) if (new RegExp(`\\b${c}s?\\b`).test(words)) by.push(c)
    if (/spellcaster|spell caster/.test(words)) by.push('spellcaster')
    for (const sp of SPECIES) if (new RegExp(`\\b${sp}(s|ves)?\\b`).test(words)) species.push(sp)
  }
  return { attunement: true, by, species }
}

function whereOf(e: IndexEntry): string {
  if (e.path) return e.path
  const p = String(e.pdfPages ?? e.pdfPage ?? '?').replace(/^(\d+)-\1$/, '$1')
  return `${e.book} ${e.locator === 'line' ? 'lines ' : 'p.'}${p}${e.srd ? ` (SRD text: ${e.srd})` : ''}`
}

/** Every magic item in the index, once each (a book entry wins over the SRD copy of it). Artifacts are left out. */
export function buildPool(entries: IndexEntry[]): MagicItem[] {
  const byKey = new Map<string, { item: MagicItem; srd: boolean }>()
  for (const e of entries) {
    if (e.kind !== 'magic-item') continue
    const summary = (e.summary ?? '').trim()
    const r = raritiesOf(summary)
    if (r.artifact || !r.list.length) continue
    const key = normItem(e.name)
    if (!key) continue
    const att = attunementOf(summary)
    const category = categoryOf(e.name, summary)
    const item: MagicItem = {
      name: e.name,
      key,
      family: familyOf(e.name),
      book: e.book,
      rarities: r.list,
      category,
      attunement: att.attunement,
      attuneBy: att.by,
      speciesOnly: att.species,
      consumable:
        category === 'potion' ||
        category === 'scroll' ||
        category === 'ammunition' ||
        (category === 'wondrous' &&
          (/\b(dust|oil|elixir|philter|bead|beans?|ointment|salve|incense|feather token|candle)\b/i.test(e.name) ||
            /\b(single use|one use|is destroyed|turns to dust|consumed)\b/i.test(summary))),
      sentient: /\bsentient\b/i.test(summary),
      summary: summary.replace(/^\[SRD\]\s*/, '').slice(0, 300),
      where: whereOf(e)
    }
    const prev = byKey.get(key)
    const srd = e.book === 'SRD'
    if (!prev || (prev.srd && !srd)) byKey.set(key, { item, srd })
  }
  return [...byKey.values()].map((x) => x.item).sort((a, b) => a.key.localeCompare(b.key))
}

// ---------------------------------------------------------------- the party

export interface MemberProfile {
  id: string
  name: string
  classes: string[]
  level: number
  caster: boolean
  /** Weapon words they fight with ("longsword", "bow", ...). */
  weapons: string[]
  /** Armour weights they wear or train in. */
  armor: ('light' | 'medium' | 'heavy')[]
  shield: boolean
  species: string[]
  attuned: number
  /** Normalised names of what they carry. */
  carries: string[]
}

/** What the draw needs from a sheet. */
export interface SheetLike {
  id: string
  name: string
  kind?: string
  subtitle?: string
  values?: Record<string, unknown>
  classes?: { id: string; name: string; level: number }[]
  spells?: unknown[]
  actions?: { name: string; kind?: string }[]
  inventory?: { name: string; attuned?: boolean; equipped?: boolean; secret?: { name: string } }[]
}

const WEAPON_KEYS = [
  'longsword', 'shortsword', 'greatsword', 'scimitar', 'rapier', 'dagger', 'battleaxe', 'greataxe', 'handaxe', 'mace', 'warhammer', 'maul', 'flail',
  'morningstar', 'spear', 'trident', 'javelin', 'glaive', 'halberd', 'pike', 'lance', 'whip', 'sickle', 'club', 'greatclub', 'quarterstaff',
  'longbow', 'shortbow', 'crossbow', 'sling', 'dart', 'war pick', 'scythe'
] as const

const SWORDS = ['longsword', 'shortsword', 'greatsword', 'scimitar', 'rapier']
const AXES = ['battleaxe', 'greataxe', 'handaxe']
const BOWS = ['longbow', 'shortbow']

function weaponWords(text: string): string[] {
  const t = text.toLowerCase()
  const out = new Set<string>()
  for (const w of WEAPON_KEYS) if (new RegExp(`\\b${w}s?\\b`).test(t)) out.add(w)
  if (/\bgreat ?sword\b/.test(t)) out.add('greatsword')
  if (/\bhand crossbow|heavy crossbow|light crossbow\b/.test(t)) out.add('crossbow')
  return [...out]
}

export function profileOf(s: SheetLike): MemberProfile {
  const sub = (s.subtitle ?? '').toLowerCase()
  let classes = (s.classes ?? []).map((c) => c.id.toLowerCase().replace(/[^a-z]/g, '')).filter((c) => (CLASS_NAMES as readonly string[]).includes(c))
  if (!classes.length) classes = CLASS_NAMES.filter((c) => new RegExp(`\\b${c}\\b`).test(sub))
  const lvFromClasses = (s.classes ?? []).reduce((n, c) => n + c.level, 0)
  const lvValue = Number(s.values?.level)
  const lvSub = Number(/\blevel (\d+)/.exec(sub)?.[1])
  const level = Math.max(1, Math.min(20, lvFromClasses || (Number.isFinite(lvValue) && lvValue > 0 ? lvValue : 0) || (Number.isFinite(lvSub) ? lvSub : 0) || 1))
  const inv = s.inventory ?? []
  const carried = inv.map((i) => i.name).join(' | ')
  const acts = (s.actions ?? []).map((a) => a.name).join(' | ')
  const training = String(s.values?.training ?? '').toLowerCase()
  const armor = new Set<'light' | 'medium' | 'heavy'>()
  const invLower = carried.toLowerCase()
  if (/\b(plate|splint|chain mail|ring mail)\b/.test(invLower) || /heavy armor/.test(training)) armor.add('heavy')
  if (/\b(half plate|breastplate|scale mail|chain shirt|hide)\b/.test(invLower) || /medium armor/.test(training)) armor.add('medium')
  if (/\b(leather|padded)\b/.test(invLower) || /light armor/.test(training)) armor.add('light')
  if (!armor.size) {
    if (classes.some((c) => ['fighter', 'paladin'].includes(c))) armor.add('heavy')
    if (classes.some((c) => ['barbarian', 'ranger', 'cleric', 'druid', 'artificer'].includes(c))) armor.add('medium')
    if (classes.some((c) => ['rogue', 'bard', 'warlock'].includes(c))) armor.add('light')
  }
  const shield = /\bshield\b/.test(invLower) || (/\bshields?\b/.test(training) && classes.some((c) => ['fighter', 'paladin', 'cleric'].includes(c)))
  const caster = (s.spells?.length ?? 0) > 0 || classes.some((c) => CASTER_CLASSES.has(c)) || /eldritch knight|arcane trickster/.test(sub)
  return {
    id: s.id,
    name: s.name,
    classes,
    level,
    caster,
    weapons: weaponWords(`${acts} | ${carried}`),
    armor: [...armor],
    shield,
    species: SPECIES.filter((sp) => new RegExp(`\\b${sp}\\b|\\b${sp.replace(/f$/, 'v')}es\\b`).test(sub)),
    attuned: inv.filter((i) => i.attuned).length,
    carries: inv.map((i) => normItem(i.secret?.name ?? i.name))
  }
}

/** The party for a draw: the player's character and the companions. */
export function partyOf(sheets: SheetLike[]): MemberProfile[] {
  return sheets.filter((s) => s.kind === 'pc' || s.kind === 'companion').map(profileOf)
}

export function partyLevel(party: MemberProfile[], pcId?: string): number {
  const pc = party.find((m) => m.id === pcId) ?? party[0]
  return pc ? pc.level : 1
}

// ---------------------------------------------------------------- fit

export interface Fit {
  /** Who it suits, with why: "Berno (Paladin)". */
  suits: string[]
  /** Nobody can attune to it (class or species limit). */
  unusable: boolean
  /** A weapon or armour nobody in the party uses. */
  offType: boolean
}

function itemWeapons(it: MagicItem): string[] | 'any' | 'swords' | 'axes' | 'bows' | 'ranged' | 'melee' {
  const head = `${it.name} ${it.summary.slice(0, 80)}`.toLowerCase()
  const paren = /weapon \(([^)]*)\)/i.exec(it.summary)?.[1]?.toLowerCase() ?? ''
  const src = paren || head
  if (/any sword|any slashing sword|sword that/.test(src)) return 'swords'
  if (/any axe/.test(src)) return 'axes'
  if (/any bow|longbow or shortbow/.test(src)) return 'bows'
  if (/any ranged|ammunition/.test(src) || it.category === 'ammunition') return 'ranged'
  if (/any melee/.test(src)) return 'melee'
  if (/\bany\b/.test(src) || /^\+?\d? ?weapon\b/i.test(it.name) || /weapon, \+\d/i.test(it.name)) return 'any'
  const named = weaponWords(paren || it.name)
  if (named.length) return named
  if (/\bsword\b|\bblade\b/.test(it.name.toLowerCase())) return 'swords'
  if (/\baxe\b/.test(it.name.toLowerCase())) return 'axes'
  if (/\bbow\b/.test(it.name.toLowerCase())) return 'bows'
  return 'any'
}

function usesWeapon(m: MemberProfile, w: ReturnType<typeof itemWeapons>): boolean {
  if (!m.weapons.length) return false
  if (w === 'any') return true
  if (w === 'swords') return m.weapons.some((x) => SWORDS.includes(x))
  if (w === 'axes') return m.weapons.some((x) => AXES.includes(x))
  if (w === 'bows') return m.weapons.some((x) => BOWS.includes(x))
  if (w === 'ranged') return m.weapons.some((x) => [...BOWS, 'crossbow', 'sling', 'dart'].includes(x))
  if (w === 'melee') return m.weapons.some((x) => ![...BOWS, 'crossbow', 'sling', 'dart'].includes(x))
  return w.some((x) => m.weapons.includes(x))
}

function armorNeeds(it: MagicItem): ('light' | 'medium' | 'heavy')[] {
  const s = `${it.name} ${/armor \(([^)]*)\)/i.exec(it.summary)?.[1] ?? ''}`.toLowerCase()
  if (/any medium or heavy/.test(s)) return ['medium', 'heavy']
  if (/\bany\b|armor of|\+\d armor/.test(s) && !/plate|mail|leather|hide|breastplate/.test(s)) return ['light', 'medium', 'heavy']
  const out: ('light' | 'medium' | 'heavy')[] = []
  if (/\b(plate|splint|chain mail|ring mail)\b/.test(s) && !/half plate|breastplate/.test(s)) out.push('heavy')
  if (/\b(half plate|breastplate|scale mail|chain shirt|hide)\b/.test(s)) out.push('medium')
  if (/\b(leather|padded|studded)\b/.test(s)) out.push('light')
  if (/\bmail\b/.test(s) && !out.length) out.push('medium', 'heavy')
  return out.length ? out : ['light', 'medium', 'heavy']
}

const titleCase = (s: string): string => s.replace(/\b[a-z]/g, (c) => c.toUpperCase())

export function fitOf(it: MagicItem, party: MemberProfile[]): Fit {
  const suits: string[] = []
  let unusable = false
  let offType = false
  const eligible = party.filter((m) => {
    if (it.speciesOnly.length && !it.speciesOnly.some((sp) => m.species.includes(sp))) return false
    if (!it.attuneBy.length) return true
    return it.attuneBy.some((c) => (c === 'spellcaster' ? m.caster : m.classes.includes(c)))
  })
  if ((it.attuneBy.length || it.speciesOnly.length) && !eligible.length) unusable = true
  const why = (m: MemberProfile, what: string): string => `${m.name} (${what})`
  if (!unusable) {
    if (it.category === 'weapon' || it.category === 'ammunition') {
      const w = itemWeapons(it)
      for (const m of eligible) if (usesWeapon(m, w)) suits.push(why(m, Array.isArray(w) ? w.join('/') : `${w === 'any' ? 'weapon' : w}`))
      if (!suits.length) offType = true
    } else if (it.category === 'armor') {
      const need = armorNeeds(it)
      for (const m of eligible) if (m.armor.some((a) => need.includes(a))) suits.push(why(m, `${need.filter((a) => m.armor.includes(a))[0]} armour`))
      if (!suits.length) offType = true
    } else if (it.category === 'shield') {
      for (const m of eligible) if (m.shield) suits.push(why(m, 'shield'))
      if (!suits.length) offType = true
    } else if (it.attuneBy.length) {
      for (const m of eligible) {
        const c = it.attuneBy.find((x) => (x === 'spellcaster' ? m.caster : m.classes.includes(x)))
        if (c) suits.push(why(m, c === 'spellcaster' ? 'caster' : titleCase(c)))
      }
    } else if (
      it.category === 'wand' ||
      it.category === 'scroll' ||
      (['staff', 'rod'].includes(it.category) && /\bspells?\b|\bcast\b|spell attack|save dc|focus/i.test(it.summary)) ||
      /spell attack|spell save dc|spellcasting focus|spell slot/i.test(it.summary)
    ) {
      for (const m of eligible) if (m.caster) suits.push(why(m, 'caster'))
    }
  }
  return { suits, unusable, offType }
}

// ---------------------------------------------------------------- the draw

export type Rng = () => number

export const LEVEL_RARITY: { upTo: number; weights: Partial<Record<ItemRarity, number>> }[] = [
  { upTo: 4, weights: { common: 45, uncommon: 45, rare: 10 } },
  { upTo: 10, weights: { common: 15, uncommon: 45, rare: 35, 'very rare': 5 } },
  { upTo: 16, weights: { uncommon: 20, rare: 45, 'very rare': 30, legendary: 5 } },
  { upTo: 20, weights: { rare: 25, 'very rare': 50, legendary: 25 } }
]

export const SETTLEMENTS = {
  village: { min: 0, max: 2, weights: { common: 90, uncommon: 10 } },
  town: { min: 2, max: 4, weights: { common: 50, uncommon: 45, rare: 5 } },
  city: { min: 4, max: 8, weights: { common: 25, uncommon: 45, rare: 27, 'very rare': 3 } },
  'great city': { min: 6, max: 10, weights: { common: 15, uncommon: 35, rare: 35, 'very rare': 15 } }
} as const satisfies Record<string, { min: number; max: number; weights: Partial<Record<ItemRarity, number>> }>
export type Settlement = keyof typeof SETTLEMENTS

/** DMG 2024 values by rarity (consumables cost half). */
export const RARITY_VALUE: Record<ItemRarity, number> = { common: 100, uncommon: 400, rare: 4000, 'very rare': 40000, legendary: 200000 }

/** What the history says about earlier items. */
export interface HistoryLike {
  family: string
  key: string
  category?: string
  consumable?: boolean
}

export interface DrawRequest {
  for: 'loot' | 'shop'
  count: number
  /** Fixed rarity for every item. */
  rarity?: ItemRarity
  /** Category group (ITEM_KINDS key). */
  kind?: string
  /** Setting words: a nudge, at most one item in three. */
  setting?: string
  /** Legendary sentient items only when asked for legendary. */
  settlement?: Settlement
  /** Share of items that must fit someone (default 2/3 for loot, 1/2 for shops). */
  fitShare?: number
}

export interface DrawnItem {
  item: MagicItem
  rarity: ItemRarity
  suits: string[]
  /** Shop price in gp. */
  price?: number
  /** It came from the setting words. */
  themed: boolean
}

function pickWeighted<T>(list: { v: T; w: number }[], rng: Rng): T | undefined {
  const total = list.reduce((n, x) => n + Math.max(0, x.w), 0)
  if (total <= 0) return undefined
  let r = rng() * total
  for (const x of list) {
    r -= Math.max(0, x.w)
    if (r < 0) return x.v
  }
  return list[list.length - 1]?.v
}

export function rarityWeights(level: number): Partial<Record<ItemRarity, number>> {
  return (LEVEL_RARITY.find((r) => level <= r.upTo) ?? LEVEL_RARITY[LEVEL_RARITY.length - 1]).weights
}

/** Round a price to something a merchant would say (two significant figures). */
export function nicePrice(gp: number): number {
  if (gp < 10) return Math.max(1, Math.round(gp))
  const p = Math.pow(10, Math.floor(Math.log10(gp)) - 1)
  return Math.round(gp / p) * p
}

export function priceOf(it: MagicItem, rarity: ItemRarity, rng: Rng): number {
  const base = RARITY_VALUE[rarity] * (it.consumable ? 0.5 : 1)
  return nicePrice(base * (0.75 + rng() * 0.5))
}

const settingWords = (s: string): string[] =>
  normItem(s)
    .split(' ')
    .filter((w) => w.length > 3 && !['with', 'from', 'that', 'this', 'into', 'over', 'under', 'the', 'and'].includes(w))

/**
 * Roll magic items. `history` is everything the party has owned or been offered (newest last).
 * Never repeats a family from history unless it is a consumable that has not shown up in the
 * last 20; never two of one family, and no two of one category unless there is no other choice.
 */
export function drawItems(pool: MagicItem[], party: MemberProfile[], level: number, history: HistoryLike[], req: DrawRequest, rng: Rng): DrawnItem[] {
  const shop = req.for === 'shop'
  const fitShare = req.fitShare ?? (shop ? 0.5 : 2 / 3)
  const seenFamilies = new Set(history.map((h) => h.family))
  const recentFamilies = new Set(history.slice(-20).map((h) => h.family))
  const recentCats = new Map<string, number>()
  for (const h of history.slice(-30)) if (h.category) recentCats.set(h.category, (recentCats.get(h.category) ?? 0) + 1)
  const cats = req.kind ? ITEM_KINDS[req.kind.toLowerCase()] : undefined
  const words = req.setting ? settingWords(req.setting) : []
  const rarityW = req.rarity ? { [req.rarity]: 1 } : shop ? SETTLEMENTS[req.settlement ?? 'town'].weights : rarityWeights(level)
  const fits = new Map<string, Fit>()
  const fitFor = (it: MagicItem): Fit => {
    let f = fits.get(it.key)
    if (!f) fits.set(it.key, (f = fitOf(it, party)))
    return f
  }
  const out: DrawnItem[] = []
  const usedFamilies = new Set<string>()
  const usedCats = new Map<string, number>()
  let themedLeft = words.length ? Math.max(1, Math.floor(req.count / 3)) : 0
  const count = Math.max(0, Math.min(12, req.count))
  for (let slot = 0; slot < count; slot++) {
    const rarityList = Object.entries(rarityW).map(([v, w]) => ({ v: v as ItemRarity, w: w as number }))
    let rarity = pickWeighted(rarityList, rng)
    if (!rarity) break
    const wantFit = party.length > 0 && rng() < fitShare
    const wantTheme = themedLeft > 0 && rng() < 1 / 3 + (slot === count - 1 && themedLeft === Math.max(1, Math.floor(count / 3)) && count >= 3 ? 0.2 : 0)
    const baseFor = (r: ItemRarity): MagicItem[] => pool.filter((it) => {
      if (!it.rarities.includes(r)) return false
      if (cats && !cats.includes(it.category)) return false
      if (it.sentient && !(req.rarity === 'legendary')) return false
      if (usedFamilies.has(it.family)) return false
      // Potions, scrolls and the like can come back (not ammunition: there is plenty of it to vary).
      if (seenFamilies.has(it.family) && (!it.consumable || it.category === 'ammunition' || recentFamilies.has(it.family))) return false
      return !fitFor(it).unusable
    })
    let base = baseFor(rarity)
    // Nothing left at the rolled rarity: roll again among the rarities that still have items (unless the GM fixed one).
    if (!base.length && !req.rarity) {
      const left = rarityList.filter((x) => x.v !== rarity && baseFor(x.v).length > 0)
      const other = pickWeighted(left, rng)
      if (other) {
        rarity = other
        base = baseFor(other)
      }
    }
    const tries: MagicItem[][] = []
    const themed = wantTheme ? base.filter((it) => words.some((w) => normItem(`${it.name} ${it.summary}`).includes(w))) : []
    const fitting = (list: MagicItem[]) => list.filter((it) => fitFor(it).suits.length > 0)
    if (themed.length) tries.push(wantFit && fitting(themed).length ? fitting(themed) : themed)
    if (wantFit) tries.push(fitting(base))
    tries.push(base)
    let chosen: MagicItem | undefined
    let fromTheme = false
    for (const [i, list] of tries.entries()) {
      if (!list.length) continue
      const allCats = new Set(list.map((x) => x.category))
      chosen = pickWeighted(
        list.map((it) => {
          let w = 1
          const f = fitFor(it)
          if (f.offType) w *= 0.15
          if (seenFamilies.has(it.family)) w *= 0.25
          if (f.suits.length && it.attunement && party.every((m) => !f.suits.some((s) => s.startsWith(`${m.name} `)) || m.attuned >= 3)) w *= 0.6
          w /= 1 + 0.15 * (recentCats.get(it.category) ?? 0)
          // No two of one category in a draw while other categories are left.
          if ((usedCats.get(it.category) ?? 0) > 0 && [...allCats].some((c) => !usedCats.has(c))) w *= 0.02
          return { v: it, w }
        }),
        rng
      )
      if (chosen) {
        fromTheme = themed.length > 0 && i === 0
        break
      }
    }
    if (!chosen) continue
    if (fromTheme) themedLeft--
    usedFamilies.add(chosen.family)
    usedCats.set(chosen.category, (usedCats.get(chosen.category) ?? 0) + 1)
    out.push({ item: chosen, rarity, suits: fitFor(chosen).suits, themed: fromTheme, ...(shop ? { price: priceOf(chosen, rarity, rng) } : {}) })
  }
  return out
}

/** How many magic items a shop in this settlement has (random within its range). */
export function shopCount(settlement: Settlement, rng: Rng): number {
  const s = SETTLEMENTS[settlement]
  return s.min + Math.floor(rng() * (s.max - s.min + 1))
}

/** Find the pool item a name means (exact, then without +N/parentheses, then by family). */
export function matchItem(pool: MagicItem[], name: string): MagicItem | undefined {
  const k = normItem(name)
  if (!k) return undefined
  const exact = pool.find((it) => it.key === k)
  if (exact) return exact
  const bare = normItem(name.replace(/\([^)]*\)/g, ' ')).replace(/(^|\s)\+\d(\s|$)/g, ' ').trim()
  const b = pool.find((it) => it.key === bare || normItem(it.name.replace(/\([^)]*\)/g, ' ')) === bare)
  if (b) return b
  // "Shield, Sentinel" / "Sentinel's Shield" style.
  const words = bare.split(' ').filter((w) => w.length > 2).sort().join(' ')
  return pool.find((it) => it.key.split(' ').filter((w) => w.length > 2).sort().join(' ') === words)
}
