/**
 * Class files: a class or subclass written as data (its level table, features, counters,
 * spellcasting and the choices made at each level). The level-up wizard knows no class by
 * itself: it only follows these files, so a new book or a homebrew class needs a new file,
 * never new code. No Node, no DOM.
 */
import { z } from 'zod'
import { EidolonRulesSchema } from './eidolonRules'
import { PROGRESSIONS, RESETS, RESOURCE_KINDS, ShortRegainSchema, type Progression, type Sheet, type SheetClass, type Tweaks } from './sheet'

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Ability = (typeof ABILITIES)[number]
export const ABILITY_NAMES: Record<Ability, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma'
}

export const SKILLS = [
  'acrobatics',
  'animal_handling',
  'arcana',
  'athletics',
  'deception',
  'history',
  'insight',
  'intimidation',
  'investigation',
  'medicine',
  'nature',
  'perception',
  'performance',
  'persuasion',
  'religion',
  'sleight_of_hand',
  'stealth',
  'survival'
] as const
export const skillName = (k: string): string =>
  k
    .split('_')
    .map((w) => (w === 'of' ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
/** "Sleight of Hand" → "sleight_of_hand" (null if it is not a skill). */
export function skillKey(name: string): string | null {
  const k = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z ]/g, '')
    .replace(/\s+/g, '_')
  return (SKILLS as readonly string[]).includes(k) ? k : null
}

export { PROGRESSIONS, type Progression } from './sheet'

/** Kinds of choice a level can ask for. */
export const CHOICE_KINDS = [
  /** Pick the subclass. */
  'subclass',
  /** Ability Score Improvement: +2 / +1 +1, or a feat. */
  'asi',
  /** Pick a feat (category in `featCategory`). */
  'feat',
  /** Skill proficiency (from `from`, or any). */
  'skill',
  /** Expertise in skills you are proficient in. */
  'expertise',
  /** A class option from the rules index (`tag`: Invocation, Metamagic...), or from `from`. */
  'option',
  /** New cantrips from the class's spell list. */
  'cantrip',
  /** New spells from the class's spell list. */
  'spell',
  /** Something to write in your own words (a weapon for Weapon Mastery, a language...). */
  'text'
] as const
export type ChoiceKind = (typeof CHOICE_KINDS)[number]

const Text = z.string().max(20000)
const Id = z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-]*$/, 'Use lower-case letters, digits and -')
const PerLevel = z.array(z.union([z.number(), z.string(), z.null()])).length(20)

export const ClassChoiceSchema = z.object({
  kind: z.enum(CHOICE_KINDS),
  /** What the wizard asks: "Choose a Fighting Style feat". */
  label: z.string().min(1).max(200),
  count: z.number().int().min(1).max(20).default(1),
  /** The names to pick from (skills, options...). Empty: the wizard finds them (rules index, spell list...). */
  from: z.array(z.string().min(1).max(100)).max(200).optional(),
  /** Option tag in the rules index ("Invocation", "Metamagic"...). */
  tag: z.string().max(40).optional(),
  /** Feat category for feat choices ("Fighting Style", "Epic Boon", "General", "Origin"). */
  featCategory: z.string().max(40).optional(),
  /** Spell choices: the highest spell level allowed (default: the highest the class can cast). */
  maxSpellLevel: z.number().int().min(0).max(9).optional(),
  /** Spell choices: another class's list ("Wizard" for a borrowed list). */
  list: z.string().max(40).optional(),
  /** Can be left empty (e.g. "swap one spell if you like"). */
  optional: z.boolean().optional(),
  note: z.string().max(1000).optional()
})
export type ClassChoice = z.infer<typeof ClassChoiceSchema>

export const LevelFeatureSchema = z.object({
  name: z.string().min(1).max(100),
  /** The feature's text (full SRD text, or a short summary in our own words with `page`). */
  text: Text.optional(),
  /** Where to read it in the book: "PHB p.131". */
  page: z.string().max(60).optional(),
  choices: z.array(ClassChoiceSchema).max(10).optional(),
  /** Only a note in the table (e.g. "Subclass feature"): nothing is added to the sheet. */
  marker: z.boolean().optional()
})
export type LevelFeature = z.infer<typeof LevelFeatureSchema>

export const ClassResourceSchema = z.object({
  /** The counter's name on the sheet ("Second Wind", "Rage", "Sorcery Points"). */
  name: z.string().min(1).max(60),
  reset: z.enum(RESETS).default('long'),
  kind: z.enum(RESOURCE_KINDS).default('feature'),
  /**
   * The maximum: 20 values by class level (null or 0: not yet), a column name of the class table,
   * or a formula with {class_level} and the sheet's numbers ("max(1, cha_mod)", "5 * {class_level}").
   */
  max: z.union([PerLevel, z.string().min(1).max(200)]),
  /** The class level it starts at (default 1). */
  from: z.number().int().min(1).max(20).optional(),
  die: z.string().regex(/^d\d{1,3}$/).optional(),
  /** A different reset from some class level on (Bardic Inspiration: short rests from level 5). */
  resetAt: z.array(z.object({ from: z.number().int().min(1).max(20), reset: z.enum(RESETS) })).max(5).optional(),
  /** Uses back on a Short Rest when it otherwise resets on a Long Rest (Wild Shape, Channel Divinity: 1). */
  shortRegain: ShortRegainSchema.optional(),
  notes: z.string().max(500).optional()
})
export type ClassResource = z.infer<typeof ClassResourceSchema>

export const SpellcastingSchema = z.object({
  ability: z.enum(ABILITIES),
  progression: z.enum(PROGRESSIONS),
  /** Whose spell list ("Wizard"); default: the class's own name. */
  list: z.string().max(40).optional(),
  /** Column of the class table with the number of cantrips. */
  cantrips: z.string().max(60).optional(),
  /** Column with the number of prepared (or known) spells. */
  prepared: z.string().max(60).optional(),
  /** The class level spellcasting starts at (a subclass's, usually 3). */
  from: z.number().int().min(1).max(20).optional(),
  note: z.string().max(1000).optional()
})
export type Spellcasting = z.infer<typeof SpellcastingSchema>

export const ClassFileSchema = z.object({
  schemaVersion: z.literal(1),
  id: Id,
  name: z.string().min(1).max(80),
  kind: z.enum(['class', 'subclass']),
  /** A subclass's class id ("fighter"). */
  parent: Id.optional(),
  /** Where it comes from: "SRD 5.2", "PHB 2024", "Homebrew". */
  source: z.string().min(1).max(80),
  /** Full text may be shown (SRD and homebrew); otherwise features carry own-words summaries and a page. */
  fullText: z.boolean().optional(),
  summary: z.string().max(4000).optional(),
  hitDie: z.string().regex(/^d\d{1,3}$/).optional(),
  /** The primary abilities (multiclassing needs 13 in them). */
  primary: z.array(z.enum(ABILITIES)).max(6).optional(),
  /** "all": 13 in every primary ability; "any": in one of them (Fighter: Str or Dex). */
  primaryMode: z.enum(['all', 'any']).optional(),
  saves: z.array(z.enum(ABILITIES)).max(6).optional(),
  skills: z.object({ choose: z.number().int().min(0).max(18), from: z.array(z.string()).max(18) }).optional(),
  training: z.string().max(1000).optional(),
  /** What a multiclass character gains on taking level 1 of this class. */
  multiclass: z
    .object({
      training: z.string().max(1000).optional(),
      skills: z.object({ choose: z.number().int().min(0).max(18), from: z.array(z.string()).max(18) }).optional(),
      note: z.string().max(1000).optional()
    })
    .optional(),
  /** The class level its subclass is chosen at. */
  subclassLevel: z.number().int().min(1).max(20).optional(),
  spellcasting: SpellcastingSchema.optional(),
  /**
   * The class's own spell list by spell level ("0" cantrips to "9"), for lists the rules index doesn't tag
   * (homebrew such as the Summoner). The wizard then offers exactly these spells.
   */
  spellList: z.record(z.string().regex(/^[0-9]$/), z.array(z.string().min(1).max(100)).max(200)).optional(),
  /** Extra columns of the class table, 20 values each ("Second Wind": [2,2,2,3,...]). */
  columns: z.record(z.string(), PerLevel).optional(),
  resources: z.array(ClassResourceSchema).max(30).optional(),
  /** Features gained at each class level ("1" to "20"). */
  levels: z.record(z.string().regex(/^(?:[1-9]|1\d|20)$/), z.array(LevelFeatureSchema).max(30)).default({}),
  /** Options picked by `option` choices, by tag ("Invocation": the class's own list, with text). */
  options: z
    .record(z.string(), z.array(z.object({ name: z.string().min(1).max(100), text: Text.optional(), page: z.string().max(60).optional(), level: z.number().int().min(1).max(20).optional() })).max(200))
    .optional(),
  /** The class's Eidolon: its forms, aspects and bonds (the Summoner's). */
  eidolon: EidolonRulesSchema.optional(),
  /** Things the wizard should tell the player (house rules, unfinished summaries). */
  notes: z.string().max(2000).optional()
})
export type ClassFileInput = z.input<typeof ClassFileSchema>
export type ClassFile = z.infer<typeof ClassFileSchema>

export { SheetClassSchema, TweaksSchema, type SheetClass, type Tweaks } from './sheet'

// ---------------------------------------------------------------- the class table

/** A column's value at a class level, as a number (— and null count as 0; "+3", "1d6" → their number). */
export function columnNumber(v: number | string | null | undefined): number {
  if (typeof v === 'number') return v
  if (v === null || v === undefined) return 0
  const m = /^[+]?\s*(\d+)/.exec(String(v).trim())
  return m ? Number(m[1]) : 0
}

export function columnAt(c: ClassFile, column: string, level: number): number | string | null {
  const col = c.columns?.[column] ?? Object.entries(c.columns ?? {}).find(([k]) => k.toLowerCase() === column.toLowerCase())?.[1]
  if (!col || level < 1) return null
  return col[Math.min(20, level) - 1] ?? null
}

/** Full caster spell slots by caster level (the multiclass table), index 0 = caster level 1. */
export const FULL_SLOTS: number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1]
]

/** Warlock pact slots by Warlock level: [number, slot level]. */
export const PACT_SLOTS: [number, number][] = [
  [1, 1],
  [2, 1],
  [2, 2],
  [2, 2],
  [2, 3],
  [2, 3],
  [2, 4],
  [2, 4],
  [2, 5],
  [2, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [4, 5],
  [4, 5],
  [4, 5],
  [4, 5]
]

/** What one class adds to the caster level. */
export function casterLevels(level: number, p: Progression): number {
  switch (p) {
    case 'full':
      return level
    case 'half':
      return Math.floor(level / 2)
    case 'half-up':
      return Math.ceil(level / 2)
    case 'third':
      return Math.floor(level / 3)
    default:
      return 0
  }
}

export interface ClassAtLevel {
  cls: ClassFile
  sub?: ClassFile
  level: number
}

/** The spellcasting a class (or its subclass) gives, and the progression it uses (after the character's tweaks). */
export function castingOf(c: ClassAtLevel, tweaks?: Tweaks): { sc: Spellcasting; progression: Progression; owner: ClassFile } | null {
  const own = c.cls.spellcasting
  const subSc = c.sub?.spellcasting
  const sc = own ?? subSc
  if (!sc) return null
  const owner = own ? c.cls : (c.sub as ClassFile)
  if (sc.from && c.level < sc.from) return null
  const progression = tweaks?.slotTable?.[c.cls.id] ?? sc.progression
  return { sc, progression, owner }
}

/**
 * Spell slots for a set of classes: the multiclass rule (one class alone uses its own table,
 * which for the standard progressions is the same thing, except a lone half or third caster
 * rounds up), plus pact slots kept apart.
 */
export function slotsFor(classes: ClassAtLevel[], tweaks?: Tweaks): { slots: number[]; pact: { count: number; level: number } | null } {
  let caster = 0
  const casters = classes.map((c) => ({ c, cast: castingOf(c, tweaks) })).filter((x) => x.cast && x.cast.progression !== 'pact' && x.cast.progression !== 'none')
  if (casters.length === 1) {
    const { c, cast } = casters[0]
    const p = cast!.progression
    // A single half or third caster: its own table starts at its first casting level.
    caster = p === 'full' ? c.level : p === 'third' ? Math.ceil(c.level / 3) : Math.ceil(c.level / 2)
    if (p === 'half' && c.level < 2) caster = 0
    if (p === 'third' && c.level < 3) caster = 0
  } else {
    for (const { c, cast } of casters) caster += casterLevels(c.level, cast!.progression)
  }
  const slots = caster > 0 ? [...FULL_SLOTS[Math.min(20, caster) - 1]] : []
  let pactCount = 0
  let pactLevel = 0
  for (const c of classes) {
    const cast = castingOf(c, tweaks)
    if (cast?.progression === 'pact') {
      const [count, level] = PACT_SLOTS[Math.min(20, c.level) - 1]
      pactCount += count
      pactLevel = Math.max(pactLevel, level)
    }
  }
  return { slots, pact: pactCount ? { count: pactCount, level: pactLevel } : null }
}

/** The highest spell level a class can prepare at this class level (alone, as the multiclass rules say). */
export function maxSpellLevel(c: ClassAtLevel, tweaks?: Tweaks): number {
  const cast = castingOf(c, tweaks)
  if (!cast) return 0
  if (cast.progression === 'pact') return PACT_SLOTS[Math.min(20, c.level) - 1][1]
  const { slots } = slotsFor([c], tweaks)
  return slots.length
}

/** Hit points for a level after the first, taken as the fixed amount (half the die + 1). */
export function fixedHp(die: string): number {
  const n = Number(die.slice(1))
  return Math.floor(n / 2) + 1
}

// ---------------------------------------------------------------- reading an old sheet

/**
 * Guess the classes of a sheet that has none written down, from its subtitle:
 * "Level 12 Human Fighter (Champion), Farmer", "Fighter 5 / Wizard 3", "Level 3 Human Ranger (Hunter)".
 */
export function guessClasses(sheet: Pick<Sheet, 'subtitle' | 'values'>, known: ClassFile[]): SheetClass[] {
  const sub = sheet.subtitle ?? ''
  const classes = known.filter((c) => c.kind === 'class')
  const subclasses = known.filter((c) => c.kind === 'subclass')
  const total = typeof sheet.values.level === 'number' ? sheet.values.level : Number(/Level\s+(\d+)/i.exec(sub)?.[1] ?? 1)
  const found: { cls: ClassFile; at: number; level?: number }[] = []
  for (const c of classes) {
    const names = [c.name, c.name.replace(/^The\s+/i, '')]
    for (const n of names) {
      const re = new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b(?:\\s+(\\d{1,2}))?`, 'i')
      const m = re.exec(sub)
      if (m && !found.some((f) => f.cls.id === c.id)) found.push({ cls: c, at: m.index, level: m[1] ? Number(m[1]) : undefined })
    }
  }
  found.sort((a, b) => a.at - b.at)
  const out: SheetClass[] = found.map((f, i) => {
    const level = f.level ?? (found.length === 1 ? total : i === 0 ? Math.max(1, total - found.slice(1).reduce((n, x) => n + (x.level ?? 1), 0)) : 1)
    const sc: SheetClass = { id: f.cls.id, name: f.cls.name, level: Math.min(20, Math.max(1, level)) }
    const subMatch = subclasses
      .filter((s) => s.parent === f.cls.id)
      .find((s) => sub.toLowerCase().includes(s.name.toLowerCase()) || sub.toLowerCase().includes(s.name.replace(/\s*\(.*\)$/, '').toLowerCase()))
    if (subMatch) {
      sc.subclass = subMatch.id
      sc.subclassName = subMatch.name
    }
    return sc
  })
  return out
}

export function classesSummary(classes: SheetClass[]): string {
  return classes.map((c) => `${c.name} ${c.level}${c.subclassName ? ` (${c.subclassName})` : ''}`).join(' / ')
}

/**
 * Which abilities a feat's text says it raises by 1 ("Increase your Strength or Dexterity score
 * by 1", or "one ability score of your choice"). Undefined when the text doesn't say.
 */
export function featAbilities(text: string | undefined): Ability[] | undefined {
  if (!text) return undefined
  const m = /Ability Score Increase[^.]*?\.?([^\n]*)/i.exec(text) ?? /Increase (?:your |one )[^.\n]*?by 1/i.exec(text)
  if (!m) return undefined
  const s = m[0]
  if (/one ability score of your choice|any ability/i.test(s)) return [...ABILITIES]
  const found = ABILITIES.filter((a) => new RegExp(`\\b${ABILITY_NAMES[a]}\\b`, 'i').test(s))
  return found.length ? found : undefined
}
