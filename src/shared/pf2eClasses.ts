import { z } from 'zod'

// 2e class, ancestry and background files (systems/pf2e-remaster/classes and origins). These are data the
// level-up wizard and the level 1 builder read; the 5e class files (classes.ts) are a different format.

export const PF2E_ATTRS = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Pf2eAttr = (typeof PF2E_ATTRS)[number]
export const PF2E_ATTR_NAMES: Record<Pf2eAttr, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }

/** Proficiencies a class raises; each is the sheet field `<key>_rank`. */
export const RANK_KEYS = ['perception', 'fort', 'ref', 'will', 'class_dc', 'spell', 'unarmored', 'light', 'medium', 'heavy', 'unarmed', 'simple', 'martial', 'advanced'] as const
export type RankKey = (typeof RANK_KEYS)[number]
export const RANK_KEY_NAMES: Record<RankKey, string> = {
  perception: 'Perception',
  fort: 'Fortitude',
  ref: 'Reflex',
  will: 'Will',
  class_dc: 'class DC',
  spell: 'spell attacks and DCs',
  unarmored: 'unarmored defense',
  light: 'light armor',
  medium: 'medium armor',
  heavy: 'heavy armor',
  unarmed: 'unarmed attacks',
  simple: 'simple weapons',
  martial: 'martial weapons',
  advanced: 'advanced weapons'
}

export const PF2E_SKILLS = [
  'acrobatics',
  'arcana',
  'athletics',
  'crafting',
  'deception',
  'diplomacy',
  'intimidation',
  'medicine',
  'nature',
  'occultism',
  'performance',
  'religion',
  'society',
  'stealth',
  'survival',
  'thievery'
] as const
export type Pf2eSkill = (typeof PF2E_SKILLS)[number]
export const SKILL_ATTR: Record<Pf2eSkill, Pf2eAttr> = {
  acrobatics: 'dex',
  arcana: 'int',
  athletics: 'str',
  crafting: 'int',
  deception: 'cha',
  diplomacy: 'cha',
  intimidation: 'cha',
  medicine: 'wis',
  nature: 'wis',
  occultism: 'int',
  performance: 'cha',
  religion: 'wis',
  society: 'int',
  stealth: 'dex',
  survival: 'wis',
  thievery: 'dex'
}
export const skillLabel = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const TRADITIONS = ['arcane', 'divine', 'occult', 'primal'] as const

const Rank = z.number().int().min(0).max(4)
export const RanksSchema = z.partialRecord(z.enum(RANK_KEYS), Rank)
export type Ranks = z.infer<typeof RanksSchema>
const Skill = z.string().min(1).max(40)
const Attr = z.enum(PF2E_ATTRS)
const Levels = z.array(z.number().int().min(1).max(20)).max(20)

const FeatureSchema = z.object({
  name: z.string().min(1).max(80),
  text: z.string().max(4000).optional(),
  ref: z.string().max(80).optional(),
  kind: z.string().max(20).optional()
})
export type Pf2eFeature = z.infer<typeof FeatureSchema>

const OptionSchema = z.object({
  name: z.string().min(1).max(80),
  text: z.string().max(4000).optional(),
  ref: z.string().max(80).optional(),
  skills: z.array(Skill).max(6).optional(),
  extraSkills: z.number().int().min(0).max(6).optional(),
  tradition: z.enum(TRADITIONS).optional(),
  /** Rank changes this option brings, by level ("1", "3", ...). */
  ranks: z.record(z.string().regex(/^\d{1,2}$/), RanksSchema).optional()
})
export type Pf2eOption = z.infer<typeof OptionSchema>

const ElementSchema = z.object({
  die: z.string().regex(/^d\d+$/),
  types: z.array(z.string().max(20)).min(1).max(4),
  range: z.number().int().min(0).max(500),
  impulse: z.string().max(1000),
  gate: z.object({ critical: z.string().max(1000), resistance: z.string().max(100), aura: z.string().max(1000), skill: z.string().max(40), skillFeat: z.string().max(80) })
})
export const KineticSchema = z.object({
  ref: z.string().max(80).optional(),
  elements: z.record(z.string(), ElementSchema),
  gate: z.object({ single: z.string().max(500), dual: z.string().max(500) }),
  thresholds: Levels,
  threshold: z.object({ expand: z.string().max(1000), fork: z.string().max(1000) }),
  blastScale: z.string().max(200).optional()
})
export type KineticData = z.infer<typeof KineticSchema>

export const Pf2eClassSchema = z.object({
  system: z.literal('pf2e'),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/).max(64),
  name: z.string().min(1).max(80),
  book: z.string().max(10).optional(),
  page: z.number().int().optional(),
  rarity: z.string().max(20).optional(),
  /** From a book written before the Remaster: works, but check the GM is happy with it. */
  preRemaster: z.boolean().optional(),
  keyAttribute: z.array(Attr).min(1).max(6),
  keyNote: z.string().max(300).optional(),
  hp: z.number().int().min(1).max(20),
  initial: z.object({
    ranks: RanksSchema,
    skills: z.array(Skill).max(10),
    /** Skills of the player's choice, before the Intelligence modifier. */
    extraSkills: z.number().int().min(0).max(12),
    skillNote: z.string().max(300).optional()
  }),
  schedule: z.object({
    classFeat: Levels,
    skillFeat: Levels,
    generalFeat: Levels,
    ancestryFeat: Levels,
    skillIncrease: Levels,
    boosts: Levels,
    extra: z
      .array(z.object({ level: z.number().int().min(1).max(20), name: z.string().max(60), kind: z.enum(['skill', 'class', 'general']), traits: z.array(z.string().max(30)).max(5).optional(), note: z.string().max(300).optional() }))
      .max(40)
      .optional()
  }),
  spellcasting: z
    .object({
      tradition: z.enum([...TRADITIONS, 'choice']),
      kind: z.enum(['prepared', 'spontaneous', 'focus']),
      attribute: Attr,
      table: z.enum(['full', 'sorcerer', 'bounded', 'animist', 'none']),
      cantrips: z.number().int().min(0).max(10),
      repertoire: z.boolean().optional(),
      spellbook: z.boolean().optional()
    })
    .optional(),
  focus: z.object({ start: z.number().int().min(0).max(3) }).optional(),
  rankNote: z.string().max(300).optional(),
  choice: z.object({ name: z.string().max(60), options: z.array(OptionSchema).min(1).max(40) }).optional(),
  extraChoices: z.array(z.object({ name: z.string().max(60), free: z.boolean().optional(), note: z.string().max(500).optional(), options: z.array(z.string().max(80)).max(30).optional() })).max(6).optional(),
  levelChoices: z
    .array(
      z.object({
        level: z.number().int().min(1).max(20),
        name: z.string().max(60),
        pickRank: z.object({ keys: z.array(z.enum(RANK_KEYS)).min(1).max(6), rank: Rank, unique: z.boolean().optional(), onlyAt: Rank.optional() })
      })
    )
    .max(10)
    .optional(),
  levels: z.array(z.object({ level: z.number().int().min(1).max(20), ranks: RanksSchema.optional(), features: z.array(FeatureSchema).max(30) })).max(20),
  kinetic: KineticSchema.optional()
})
export type Pf2eClass = z.infer<typeof Pf2eClassSchema>

const AncestrySchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  book: z.string().max(10).optional(),
  page: z.number().int().nullable().optional(),
  hp: z.number().int().min(0).max(20),
  size: z.string().max(20),
  speed: z.number().int().min(0).max(100),
  /** Fixed boosts by attribute, "free" for a free boost. */
  boosts: z.array(z.union([Attr, z.literal('free')])).max(4),
  flaws: z.array(Attr).max(3),
  languages: z.array(z.string().max(40)).max(6),
  moreLanguages: z.string().max(600).optional(),
  traits: z.array(z.string().max(30)).max(6),
  senses: z.string().max(80).optional(),
  abilities: z.array(z.object({ name: z.string().max(60), text: z.string().max(2000) })).max(6),
  heritages: z.array(z.object({ id: z.string().max(64), name: z.string().max(80), text: z.string().max(3000), ref: z.string().max(40).optional() })).max(20)
})
export type Pf2eAncestry = z.infer<typeof AncestrySchema>
const VersatileSchema = z.object({
  id: z.string().max(64),
  name: z.string().max(60),
  rarity: z.string().max(20).optional(),
  text: z.string().max(3000),
  ref: z.string().max(40).optional(),
  trait: z.string().max(30),
  /** Only these ancestries may take it (mixed ancestry heritages are human-only). */
  ancestries: z.array(z.string().max(64)).max(10).optional()
})
export type Pf2eVersatile = z.infer<typeof VersatileSchema>
export const AncestriesFileSchema = z.object({ ancestries: z.array(AncestrySchema).max(100), versatileHeritages: z.array(VersatileSchema).max(50) })

const BackgroundSchema = z.object({
  id: z.string().max(64),
  name: z.string().max(80),
  book: z.string().max(10).optional(),
  page: z.number().int().nullable().optional(),
  /** One boost must go to one of these two; the other is free. null: read the text (rare backgrounds). */
  boosts: z.array(Attr).length(2).nullable(),
  skills: z.array(z.string().max(40)).max(4),
  skillChoice: z.array(z.string().max(40)).max(8).optional(),
  lore: z.string().max(80).nullable(),
  feat: z.string().max(120).nullable(),
  text: z.string().max(4000),
  preRemaster: z.boolean().optional(),
  rarity: z.string().max(20).optional()
})
export type Pf2eBackground = z.infer<typeof BackgroundSchema>
export const BackgroundsFileSchema = z.object({ backgrounds: z.array(BackgroundSchema).max(400) })

/** What the build engine reads: class files plus ancestries and backgrounds. */
export interface Pf2eData {
  classes: Pf2eClass[]
  ancestries: Pf2eAncestry[]
  versatile: Pf2eVersatile[]
  backgrounds: Pf2eBackground[]
}

// ---------------------------------------------------------------- spell slots

/** Spell slots per rank at a level (index 0 = 1st rank). Cantrips are separate. */
export function spellSlots(table: 'full' | 'sorcerer' | 'bounded' | 'animist' | 'none', level: number): number[] {
  const top = Math.min(9, Math.ceil(level / 2))
  const out: number[] = []
  if (table === 'full' || table === 'sorcerer') {
    const [a, b] = table === 'sorcerer' ? [3, 4] : [2, 3]
    for (let r = 1; r <= top; r++) out.push(level >= 2 * r ? b : a)
    if (level >= 19) out.push(1) // the 10th-rank slot from the capstone
    return out
  }
  if (table === 'animist') {
    // Animist slots plus apparition slots ("2+1"): totals per rank.
    for (let r = 1; r <= top; r++) out.push(level >= 2 * r ? 4 : 3)
    if (level >= 19) out.push(1)
    return out
  }
  if (table === 'bounded') {
    if (level === 1) return [1]
    if (level === 2) return [2]
    if (level === 3) return [2, 1]
    if (level === 4) return [2, 2]
    // Only the two highest ranks have slots (2 each).
    for (let r = 1; r <= top; r++) out.push(r >= top - 1 ? 2 : 0)
    return out
  }
  return out
}

/** Cantrips known or prepared at a level. */
export function cantripCount(cls: Pf2eClass, level: number): number {
  const sc = cls.spellcasting
  if (!sc) return 0
  if (sc.table === 'animist') return 2 + (level >= 15 ? 4 : level >= 7 ? 3 : 2)
  return sc.cantrips
}

export const ordinal = (n: number): string => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

/** A kineticist's Elemental Blast dice at a level: one die, +1 at 5th, 9th, 13th and 17th. */
export const blastDice = (level: number): number => 1 + [5, 9, 13, 17].filter((l) => level >= l).length

/** The highest skill rank allowed at a level (master from 7th, legendary from 15th). */
export const skillCap = (level: number): number => (level >= 15 ? 4 : level >= 7 ? 3 : 2)
