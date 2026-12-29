/** Facts read from a rules index entry's summary, for filtering and sorting the rules browser (Phase 7). */

export interface RulesFacets {
  level?: number
  school?: string
  classes?: string[]
  cr?: number
  size?: string
  type?: string
  rarity?: string
  category?: string
  attunement?: boolean
  featCategory?: string
  parentClass?: string
  /** 2e: the entry's traits, magic traditions, action cost, and whether it is a legacy (pre-Remaster) rule. */
  traits?: string[]
  traditions?: string[]
  actions?: string
  legacy?: boolean
}

/** Browse groups: what the kind picker offers, and which index kinds each covers. */
export const RULES_GROUPS: { id: string; label: string; kinds: string[] | null }[] = [
  { id: 'spells', label: 'Spells', kinds: ['spell'] },
  { id: 'monsters', label: 'Monsters', kinds: ['monster', 'creature'] },
  { id: 'items', label: 'Magic items', kinds: ['magic-item'] },
  { id: 'feats', label: 'Feats', kinds: ['feat'] },
  { id: 'subclasses', label: 'Subclasses', kinds: ['subclass'] },
  { id: 'classes', label: 'Classes and options', kinds: ['class', 'class-feature-option'] },
  { id: 'origins', label: 'Species and backgrounds', kinds: ['species', 'background'] },
  { id: 'conditions', label: 'Conditions', kinds: ['condition'] },
  { id: 'equipment', label: 'Equipment', kinds: ['equipment'] },
  { id: 'tables', label: 'Tables', kinds: ['table'] },
  { id: 'rules', label: 'Rules and chapters', kinds: ['rule', 'section', 'chapter', 'other', 'monster-group'] },
  { id: 'all', label: 'Everything', kinds: null }
]

/** 2e browse groups (the library's kinds are its own). */
export const PF2E_GROUPS: { id: string; label: string; kinds: string[] | null }[] = [
  { id: 'spells', label: 'Spells', kinds: ['spell', 'focus-spell', 'ritual'] },
  { id: 'monsters', label: 'Creatures and hazards', kinds: ['creature', 'hazard'] },
  { id: 'items', label: 'Items and equipment', kinds: ['item', 'equipment'] },
  { id: 'feats', label: 'Feats', kinds: ['feat'] },
  { id: 'classes', label: 'Classes and archetypes', kinds: ['class', 'archetype'] },
  { id: 'origins', label: 'Ancestries, heritages, backgrounds', kinds: ['ancestry', 'heritage', 'background'] },
  { id: 'deities', label: 'Deities', kinds: ['deity'] },
  { id: 'conditions', label: 'Conditions', kinds: ['condition'] },
  { id: 'rules', label: 'Rules and chapters', kinds: ['rule', 'skill', 'spell-rules', 'subsystem', 'creature-rules'] },
  { id: 'all', label: 'Everything', kinds: null }
]

export type RulesFamily = 'dnd5e' | 'pf2e'

export function groupsFor(family: RulesFamily): { id: string; label: string; kinds: string[] | null }[] {
  return family === 'pf2e' ? PF2E_GROUPS : RULES_GROUPS
}

export const TRADITIONS = ['Arcane', 'Divine', 'Occult', 'Primal']
export const PF2E_RARITIES = ['Common', 'Uncommon', 'Rare', 'Unique']
export const PF2E_FEAT_TYPES = ['Ancestry', 'Class', 'Skill', 'General', 'Archetype', 'Mythic']
export const PF2E_CLASSES = [
  'Alchemist', 'Animist', 'Barbarian', 'Bard', 'Champion', 'Cleric', 'Commander', 'Druid', 'Exemplar', 'Fighter', 'Guardian',
  'Gunslinger', 'Inventor', 'Investigator', 'Kineticist', 'Magus', 'Monk', 'Oracle', 'Psychic', 'Ranger', 'Rogue', 'Sorcerer',
  'Summoner', 'Swashbuckler', 'Thaumaturge', 'Witch', 'Wizard'
]

/** A feat's type from the library's featType list (its traits): skill, general, archetype, mythic, a class, or an ancestry. */
function pf2eFeatType(list: unknown): { type?: string; cls?: string } {
  const t = (Array.isArray(list) ? list : typeof list === 'string' ? [list] : []).filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase())
  if (!t.length) return {}
  const cls = PF2E_CLASSES.find((c) => t.includes(c.toLowerCase()))
  if (t.includes('skill')) return { type: 'Skill' }
  if (t.includes('general')) return { type: 'General' }
  if (t.includes('archetype') || t.includes('dedication')) return { type: 'Archetype' }
  if (t.includes('mythic')) return { type: 'Mythic' }
  if (cls) return { type: 'Class', cls }
  return { type: 'Ancestry' }
}

/** "8+" reads as 8, "–1" (an en dash) as -1; anything else is no level. */
export function pf2eLevel(v: unknown): number | undefined {
  if (typeof v === 'number') return v
  if (typeof v !== 'string') return undefined
  const m = /^([-–−]?)(\d{1,2})\+?$/.exec(v.trim())
  return m ? (m[1] ? -1 : 1) * Number(m[2]) : undefined
}

/** Facts a 2e library entry already carries as fields (no need to read its summary). */
export function pf2eFacetsOf(e: { kind: string; level?: unknown; rarity?: unknown; traits?: unknown; traditions?: unknown; actions?: unknown; legacy?: unknown; featType?: unknown }): RulesFacets {
  const f: RulesFacets = {}
  const lv = pf2eLevel(e.level)
  if (lv !== undefined) f.level = lv
  if (typeof e.rarity === 'string' && e.rarity) f.rarity = cap(e.rarity)
  const traits = Array.isArray(e.traits) ? e.traits.filter((t): t is string => typeof t === 'string') : []
  if (traits.length) {
    f.traits = traits.map(cap)
    const size = traits.find((t) => SIZES.some((s) => s.toLowerCase() === t.toLowerCase()))
    if (size) f.size = cap(size)
  }
  if (Array.isArray(e.traditions)) {
    const tr = e.traditions.flatMap((t) => (typeof t === 'string' ? t.split(/\s+/) : [])).map(cap).filter((t) => TRADITIONS.includes(t))
    if (tr.length) f.traditions = [...new Set(tr)]
  }
  if (typeof e.actions === 'string' && e.actions) f.actions = e.actions
  if (e.legacy === true) f.legacy = true
  if (e.kind === 'feat') {
    const ft = pf2eFeatType(e.featType)
    if (ft.type) f.featCategory = ft.type
    if (ft.cls) f.parentClass = ft.cls
  }
  return f
}

export const CLASS_NAMES = ['Artificer', 'Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard', 'Summoner']
const CLASS_ABBR: Record<string, string> = Object.fromEntries(CLASS_NAMES.map((c) => [c.slice(0, 3).toLowerCase(), c]))

export const SCHOOLS = ['Abjuration', 'Conjuration', 'Divination', 'Enchantment', 'Evocation', 'Illusion', 'Necromancy', 'Transmutation']
export const SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']
export const CREATURE_TYPE_NAMES = ['Aberration', 'Beast', 'Celestial', 'Construct', 'Dragon', 'Elemental', 'Fey', 'Fiend', 'Giant', 'Humanoid', 'Monstrosity', 'Ooze', 'Plant', 'Undead']
export const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary', 'Artifact', 'Varies']
export const ITEM_CATEGORIES = ['Armor', 'Potion', 'Ring', 'Rod', 'Scroll', 'Staff', 'Wand', 'Weapon', 'Wondrous item', 'Ammunition', 'Shield']
export const FEAT_CATEGORIES = ['Origin', 'General', 'Fighting Style', 'Epic Boon']

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

export function crValue(s: string): number {
  if (s.includes('/')) {
    const [a, b] = s.split('/').map(Number)
    return b ? a / b : 0
  }
  return Number(s)
}

export function crText(n: number | undefined): string {
  if (n === undefined) return ''
  if (n > 0 && n < 1) return `1/${Math.round(1 / n)}`
  return String(n)
}

export function facetsOf(e: { kind: string; name: string; summary?: string; level?: unknown; traits?: unknown }, family: RulesFamily = 'dnd5e'): RulesFacets {
  if (family === 'pf2e') return pf2eFacetsOf(e)
  const s = (e.summary ?? '').replace(/^\[SRD\]\s*/, '')
  const f: RulesFacets = {}
  switch (e.kind) {
    case 'spell': {
      const srd = /^(?:Level (\d)|(Cantrip)) (\w+)(?: \(([^)]*)\))?/i.exec(s)
      const book = /^(?:L(\d)|(cantrip))\b\s+(\w+)/i.exec(s)
      const m = srd ?? book
      if (m) {
        f.level = m[2] ? 0 : Number(m[1])
        const school = cap(m[3])
        if (SCHOOLS.includes(school)) f.school = school
        if (srd?.[4]) f.classes = srd[4].split(/,\s*/).map((c) => cap(c.trim())).filter((c) => CLASS_NAMES.includes(c))
      }
      if (!f.classes) {
        const list = /\[((?:[A-Z][a-z]{2}(?:, )?)+)\]/.exec(s)
        if (list) f.classes = list[1].split(/,\s*/).map((a) => CLASS_ABBR[a.toLowerCase()]).filter(Boolean)
      }
      break
    }
    case 'monster':
    case 'creature': {
      const cr = /\bCR (\d+\/\d+|\d+)/.exec(s)
      if (cr) f.cr = crValue(cr[1])
      const size = new RegExp(`\\b(${SIZES.join('|')})\\b`, 'i').exec(s)
      if (size) {
        f.size = cap(size[1])
        const after = s.slice(size.index + size[0].length, size.index + size[0].length + 40)
        const type = new RegExp(`\\b(${CREATURE_TYPE_NAMES.join('|')})s?\\b`, 'i').exec(after)
        if (type) f.type = cap(type[1])
      }
      break
    }
    case 'magic-item': {
      const r = /\b(very rare|uncommon|common|rare|legendary|artifact|rarity varies|varies)\b/i.exec(s)
      if (r) f.rarity = /varies/i.test(r[1]) ? 'Varies' : cap(r[1])
      f.attunement = /requires attunement/i.test(s)
      const c = /^(Wondrous item|Weapon|Armor|Potion|Ring|Rod|Scroll|Staff|Wand|Ammunition|Shield)\b/i.exec(s)
      if (c) f.category = /^wondrous/i.test(c[1]) ? 'Wondrous item' : cap(c[1])
      break
    }
    case 'feat': {
      const c = /^(Origin|General|Fighting Style|Epic Boon) Feat/i.exec(s)
      if (c) f.featCategory = FEAT_CATEGORIES.find((x) => x.toLowerCase() === c[1].toLowerCase())
      break
    }
    case 'subclass': {
      const c = /\((\w+) subclass\)/i.exec(e.name) ?? /^(\w+) subclass/i.exec(s)
      if (c && CLASS_NAMES.includes(cap(c[1]))) f.parentClass = cap(c[1])
      break
    }
  }
  return f
}

export interface RulesBrowseQuery {
  group?: string
  query?: string
  book?: string
  level?: number
  school?: string
  className?: string
  crMin?: number
  crMax?: number
  size?: string
  type?: string
  rarity?: string
  category?: string
  attunement?: boolean
  featCategory?: string
  /** 2e filters: level range (creatures, items), one trait, one tradition, and legacy (Core Rulebook) entries. */
  levelMin?: number
  levelMax?: number
  trait?: string
  tradition?: string
  legacy?: boolean
  /** Show book entries that only repeat an SRD entry, and the SRD entries a book entry already covers. */
  repeats?: boolean
  sort?: 'name' | 'book' | 'level' | 'school' | 'cr' | 'size' | 'type' | 'rarity' | 'category' | 'kind' | 'class'
  desc?: boolean
  offset?: number
  limit?: number
}

export interface RulesRow extends RulesFacets {
  id: number
  name: string
  kind: string
  book: string
  where: string
  summary: string
}

export interface RulesBrowseResult {
  total: number
  rows: RulesRow[]
  books: string[]
}

/** What the Rules tab needs to know about the open campaign's library. */
export interface RulesInfo {
  family: RulesFamily
  groups: { id: string; label: string }[]
}

export const RARITY_ORDER: Record<string, number> = Object.fromEntries(RARITIES.map((r, i) => [r, i]))
export const SIZE_ORDER: Record<string, number> = Object.fromEntries(SIZES.map((r, i) => [r, i]))
