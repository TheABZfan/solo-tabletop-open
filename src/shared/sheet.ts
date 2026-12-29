/**
 * Character and creature sheets: the file format (sheets/<id>.json), the per-system layout
 * (systems/<id>/sheet.schema.json) and the numbers worked out from a sheet. No Node, no DOM.
 */
import { CATEGORY_IDS, type InventoryCategory } from './itemCategory'
import { z } from 'zod'
import { EidolonRecordSchema } from './eidolonRules'
import { EffectParamsSchema } from './effects'
import { LoadoutSchema, type LoadoutView } from './loadouts'
import { DEFENCES_MAX } from './defences'
import { CalcError, evalNode, parseCalc, substitute } from './calc'
import type { ArtRecipe, SvgArt } from './tokenArt'

// ---------------------------------------------------------------- the system's sheet schema

const Key = z.string().regex(/^[a-z_][a-z0-9_]*$/, 'Use lower-case letters, digits and _')

export const FieldDefSchema = z.object({
  label: z.string().min(1),
  /**
   * number, text, bool, prof (0 none, 1 proficient, 2 expertise), pips (0..max), choice (one of options),
   * counter (a whole number 0 or more with − and + buttons, e.g. Heroic Inspiration that can stack),
   * rank (PF2e proficiency: 0 untrained, 1 trained, 2 expert, 3 master, 4 legendary).
   */
  type: z.enum(['number', 'text', 'bool', 'prof', 'pips', 'choice', 'counter', 'rank']),
  default: z.union([z.number(), z.string(), z.boolean()]).optional(),
  max: z.number().int().positive().optional(),
  options: z.array(z.string()).optional(),
  short: z.string().optional()
})

export const LayoutItemSchema = z.object({
  /** A field or computed value. */
  key: Key,
  label: z.string().optional(),
  short: z.string().optional(),
  /** Dice to roll when clicked; {expr} is worked out from the sheet, e.g. "1d20+{dex_mod}". */
  roll: z.string().optional(),
  /** The proficiency field shown next to it (skills, saves). */
  prof: Key.optional(),
  /** A second number (an ability's modifier, or its save). */
  sub: Key.optional(),
  subLabel: z.string().optional(),
  subRoll: z.string().optional(),
  subProf: Key.optional(),
  third: Key.optional(),
  thirdLabel: z.string().optional(),
  thirdRoll: z.string().optional(),
  thirdProf: Key.optional()
})

export const SECTION_KINDS = ['abilities', 'fields', 'skills', 'pips', 'resources', 'actions', 'spells', 'inventory', 'features', 'notes', 'aspects', 'equipment'] as const

export const SectionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(SECTION_KINDS),
  items: z.array(LayoutItemSchema).optional(),
  /** resources: which kinds to show (default: all). */
  resourceKinds: z.array(z.string()).optional(),
  /** skills: show only the ones with proficiency or an override (stat blocks). */
  onlyProficient: z.boolean().optional(),
  /** features: show only features whose kind is listed. */
  featureKinds: z.array(z.string()).optional()
})

export const LayoutSchema = z.object({
  label: z.string().min(1),
  /** Small boxes beside HP at the top of the sheet (AC, initiative, speed...). */
  header: z.array(LayoutItemSchema).default([]),
  tabs: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), sections: z.array(SectionSchema) })).min(1)
})

export const RestDefSchema = z.object({
  label: z.string().min(1),
  /** Resources with these reset rules come back to full. */
  resets: z.array(z.string()).default([]),
  /** Spend hit dice to heal (short rest). */
  hitDice: z.boolean().optional(),
  hpToMax: z.boolean().optional(),
  clearTemp: z.boolean().optional(),
  /** How many spent hit dice come back. */
  hitDiceBack: z.enum(['all', 'half']).optional(),
  /** Values worked out again, e.g. { "exhaustion": "max(0, exhaustion - 1)" }. */
  values: z.record(z.string(), z.string()).default({}),
  /** HP regained, as a formula (PF2e 8-hour rest: "max(1, con) * level"); never above max HP. */
  hpGain: z.string().optional(),
  /** Resources with these reset rules regain this many uses (PF2e Refocus: { "refocus": 1 }), not all of them. */
  partial: z.record(z.string(), z.number().int().positive()).optional(),
  /** Conditions that change (PF2e: { "Drained": -1, "Doomed": -1, "Fatigued": -1 }); a condition at 0 is gone. */
  conditions: z.record(z.string(), z.number().int()).optional()
})

export const SystemSheetSchema = z.object({
  schemaVersion: z.literal(1),
  system: z.string().min(1),
  /** Which rules the table follows (turn economy, degrees of success): dnd5e or pf2e. */
  family: z.enum(['dnd5e', 'pf2e']).default('dnd5e'),
  /** Conditions that carry a number (PF2e Frightened 2): stored as "Frightened 2" in the condition list. */
  valuedConditions: z.array(z.string()).default([]),
  /** Valued conditions that change at the end of their owner's turn (PF2e: { "Frightened": -1 }). */
  endOfTurn: z.record(z.string(), z.number().int()).default({}),
  fields: z.record(Key, FieldDefSchema),
  computed: z.record(Key, z.object({ label: z.string().optional(), formula: z.string().min(1) })),
  conditions: z.array(z.string()).default([]),
  layouts: z.record(z.string(), LayoutSchema),
  defaultLayout: z.object({ pc: z.string(), companion: z.string(), npc: z.string() }),
  rests: z.record(z.string(), RestDefSchema),
  /** Added to each hit die rolled on a short rest. */
  hitDieBonus: z.string().default('0'),
  concentration: z
    .object({
      /** The save to roll, as a dice template. */
      roll: z.string(),
      label: z.string(),
      /** The DC, worked out from `damage`. */
      dc: z.string()
    })
    .optional(),
  /** Spell attack bonus and save DC keys, for spells' roll buttons. */
  spellAttack: Key.optional(),
  spellDc: Key.optional(),
  /** Coins, smallest first: the sheet field that holds each, and its worth in the smallest coin. */
  currency: z.array(z.object({ key: Key, value: z.number().int().positive(), label: z.string().optional() })).optional(),
  /**
   * Carrying weight (used only when a campaign turns "Track carrying weight" on). capacity is a formula
   * ("str * 15"); the size field picks a factor from sizeFactors (lower-case value, default 1).
   */
  carrying: z
    .object({
      capacity: z.string().min(1),
      sizeField: Key.optional(),
      sizeFactors: z.record(z.string(), z.number().positive()).optional(),
      coinsPerPound: z.number().positive().optional(),
      overText: z.string().max(200).optional()
    })
    .optional(),
  /** Travel pace in miles per day. */
  travel: z.object({ slow: z.number().positive(), normal: z.number().positive(), fast: z.number().positive() }).optional(),
  attribution: z.string().optional()
})
export type SystemSheet = z.infer<typeof SystemSheetSchema>
export type LayoutItem = z.infer<typeof LayoutItemSchema>
export type Section = z.infer<typeof SectionSchema>
export type Layout = z.infer<typeof LayoutSchema>
export type RestDef = z.infer<typeof RestDefSchema>

// ---------------------------------------------------------------- a sheet file

const Id = z.string().max(64).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Use letters, digits, - and _').optional()

export const RESOURCE_KINDS = ['slot', 'pact', 'ammo', 'charge', 'hitdie', 'feature', 'focus', 'other'] as const
/**
 * When a resource comes back to full: rests, dawn, the start of its owner's turn, the start of a combat, or never;
 * refocus is PF2e's 10-minute Refocus (one Focus Point back).
 */
export const RESETS = ['short', 'long', 'dawn', 'turn', 'combat', 'refocus', 'none'] as const

/** Uses back on a Short Rest: a number, or half the maximum rounded up (Bond Dice). */
export const ShortRegainSchema = z.union([z.number().int().min(1).max(20), z.literal('half')])
/** How many uses a Short Rest gives back. */
export const shortRegainOf = (r: { shortRegain?: number | 'half'; max: number }): number => (r.shortRegain === 'half' ? Math.ceil(r.max / 2) : (r.shortRegain ?? 0))

/** Written by the Eidolon's rules (form, aspects, bond): worked out again on every change, so it isn't edited by hand. */
const Auto = z.literal(true).optional()

export const ResourceSchema = z.object({
  id: Id,
  name: z.string().min(1).max(60),
  current: z.number().int().min(0),
  max: z.number().int().min(0),
  reset: z.enum(RESETS).default('long'),
  kind: z.enum(RESOURCE_KINDS).default('other'),
  /** Spell level, for slot and pact (PF2e spell ranks go to 10). */
  level: z.number().int().min(1).max(10).optional(),
  /** Hit die size, e.g. "d10". */
  die: z.string().regex(/^d\d{1,3}$/).optional(),
  /** The maximum follows the sheet: a formula ("prof", "max(1, cha_mod)") worked out again on every change. */
  maxFrom: z.string().min(1).max(200).optional(),
  /** Uses back on a Short Rest when it otherwise comes back on a Long Rest (Wild Shape, Channel Divinity: 1). */
  shortRegain: ShortRegainSchema.optional(),
  notes: z.string().max(500).optional(),
  auto: Auto
})

export const ActionSchema = z.object({
  id: Id,
  name: z.string().min(1).max(60),
  /** melee, ranged, spell or other (just a label). */
  kind: z.string().max(20).optional(),
  /** Attack bonus as a formula or a number: "dex_mod + prof + 2" or "4". */
  attack: z.union([z.string().max(200), z.number()]).optional(),
  /** Damage dice, with {expr} worked out from the sheet: "1d8+{dex_mod}". */
  damage: z.string().max(200).optional(),
  damageType: z.string().max(30).optional(),
  /** Damage it always deals on top, with its types: "1d6 fire + 1d4 persistent bleed". */
  extraDamage: z.string().max(200).optional(),
  range: z.string().max(40).optional(),
  /** Resource spent by each attack roll (ammunition). */
  ammo: z.string().max(64).optional(),
  /** Resource spent when used (a feature with uses). */
  uses: z.string().max(64).optional(),
  /** Animation when used from the sheet: a preset name ("arrow") or a recipe. The player clicks the target. */
  effect: z.union([z.string().max(60), EffectParamsSchema.extend({ preset: z.string().max(60).optional() })]).optional(),
  notes: z.string().max(1000).optional(),
  auto: Auto
})

export const SpellSchema = z.object({
  id: Id,
  name: z.string().min(1).max(80),
  /** Spell level (PF2e: rank, 0 for cantrips, up to 10). */
  level: z.number().int().min(0).max(10),
  school: z.string().max(30).optional(),
  /** PF2e: actions to cast ("1", "2", "3", "reaction", "free", "1 to 3", "10 minutes"). */
  actions: z.string().max(30).optional(),
  /** PF2e: traits ("fire", "concentrate", "manipulate"). */
  traits: z.array(z.string().min(1).max(30)).max(20).optional(),
  castingTime: z.string().max(60).optional(),
  range: z.string().max(60).optional(),
  components: z.string().max(120).optional(),
  duration: z.string().max(80).optional(),
  concentration: z.boolean().default(false),
  ritual: z.boolean().default(false),
  prepared: z.boolean().default(true),
  /** Resource for free casts (e.g. Favored Enemy). */
  uses: z.string().max(64).optional(),
  /** The spell makes an attack roll. */
  attack: z.boolean().optional(),
  /** Saving throw it asks for, e.g. "Dex". */
  save: z.string().max(20).optional(),
  damage: z.string().max(200).optional(),
  damageType: z.string().max(30).optional(),
  /** Animation when cast from the sheet: a preset name ("bolt-fire") or a recipe. The player clicks the target. */
  effect: z.union([z.string().max(60), EffectParamsSchema.extend({ preset: z.string().max(60).optional() })]).optional(),
  notes: z.string().max(2000).optional()
})

export const FeatureSchema = z.object({
  id: Id,
  name: z.string().min(1).max(80),
  /** Where it comes from: "Ranger 1", "Species", "Feat". */
  source: z.string().max(60).optional(),
  /** trait, action, bonus, reaction (stat blocks group by this). */
  kind: z.string().max(20).optional(),
  text: z.string().max(4000).optional(),
  uses: z.string().max(64).optional(),
  auto: Auto
})

export const ItemSchema = z.object({
  id: Id,
  name: z.string().min(1).max(80),
  qty: z.number().int().min(0).default(1),
  weight: z.number().min(0).optional(),
  equipped: z.boolean().optional(),
  attuned: z.boolean().optional(),
  /** Resource holding its charges. */
  charges: z.string().max(64).optional(),
  notes: z.string().max(1000).optional(),
  /** What it's worth ("50 gp"), if known. */
  value: z.string().max(40).optional(),
  /** Inventory heading (weapons, armour, ammunition, consumables, magic, tools, gear, clothing, valuables, documents, misc); guessed from the name when unset. */
  category: z.enum(CATEGORY_IDS as [InventoryCategory, ...InventoryCategory[]]).optional(),
  /** Unidentified: `name` and `notes` are what the player sees; its real identity stays here (never sent to the window). */
  secret: z
    .object({
      name: z.string().min(1).max(80),
      notes: z.string().max(1000).optional(),
      value: z.string().max(40).optional(),
      /** Rules library entry for the real item. */
      rules: z.string().max(120).optional(),
      /** It needs attunement. */
      attunement: z.boolean().optional()
    })
    .optional()
})

/**
 * How a class adds to the multiclass spell slot table: full (all levels), half (round down),
 * half-up (round up: 2024 Paladin, Ranger, Artificer), third (round down), pact (Warlock: separate pact slots), none.
 */
export const PROGRESSIONS = ['full', 'half', 'half-up', 'third', 'pact', 'none'] as const
export type Progression = (typeof PROGRESSIONS)[number]

/** A class on a sheet. */
export const SheetClassSchema = z.object({
  /** Class file id ("fighter"). */
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  level: z.number().int().min(1).max(20),
  subclass: z.string().max(64).optional(),
  subclassName: z.string().max(80).optional()
})
export type SheetClass = z.infer<typeof SheetClassSchema>

/** House rules for one character, which the wizard respects. */
export const TweaksSchema = z.object({
  /** Use another slot table for a class's spellcasting (by class id): a half-caster of your own uses "half-up". */
  slotTable: z.record(z.string(), z.enum(PROGRESSIONS)).optional(),
  /** Extra HP at each level (Tough: 2). */
  hpPerLevel: z.number().int().min(0).max(20).optional(),
  /** Counters, features and spell slots the wizard must never change (names; "slots" for all spell slots). */
  keep: z.array(z.string().min(1).max(80)).max(100).optional(),
  /** The highest an ability score can go (default 20). */
  abilityMax: z.number().int().min(10).max(30).optional(),
  note: z.string().max(2000).optional()
})
export type Tweaks = z.infer<typeof TweaksSchema>

export const SHEET_KINDS = ['pc', 'companion', 'npc'] as const
export type SheetKind = (typeof SHEET_KINDS)[number]

export const SheetSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  /** pc: the player's character (they edit it). companion: travels with them, run by the GM (they can read it). npc: anyone else. */
  kind: z.enum(SHEET_KINDS).default('pc'),
  /** Layout name from the system schema; default depends on kind. */
  layout: z.string().optional(),
  /** The player can see it. Default: yes for pc and companion, no for npc. */
  shown: z.boolean().optional(),
  subtitle: z.string().max(120).optional(),
  portrait: z.string().max(300).optional(),
  /**
   * The token picture the player chose for this character (pc and companion sheets): an id in tokens/.
   * Every token linked to the sheet shows it, on every map, whatever picture the token itself names.
   */
  tokenLook: z.string().max(64).optional(),
  /** What is in hand (loadouts.ts): the id of a loadout; unset: what the character's own sprite holds. */
  loadout: z.string().max(64).optional(),
  /** Loadouts the player made or corrected; the rest follow from the attacks and the inventory. */
  loadouts: z.array(LoadoutSchema).max(60).optional(),
  values: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}),
  /** Numbers typed over a calculated value. */
  overrides: z.record(z.string(), z.number()).default({}),
  hp: z.object({ current: z.number().int().min(0), max: z.number().int().min(0), temp: z.number().int().min(0).default(0) }),
  conditions: z.array(z.string().min(1).max(30)).default([]),
  /** The spell or effect being concentrated on. */
  concentration: z.string().max(80).nullable().optional(),
  resources: z.array(ResourceSchema).default([]),
  actions: z.array(ActionSchema).default([]),
  spells: z.array(SpellSchema).default([]),
  features: z.array(FeatureSchema).default([]),
  inventory: z.array(ItemSchema).default([]),
  notes: z.string().max(100000).default(''),
  /** The character's classes (written by the level-up wizard; old sheets have only the subtitle). */
  classes: z.array(SheetClassSchema).max(13).optional(),
  /** House rules the level-up wizard respects. */
  tweaks: TweaksSchema.optional(),
  /** 2e: the build the level-up wizard keeps (class, options, picks per level); checked by pf2eBuild.ts. */
  pf2e: z.record(z.string(), z.unknown()).optional(),
  /** An Eidolon: whose it is, its form and aspects. Its numbers follow from these (eidolon.ts). */
  eidolon: EidolonRecordSchema.optional(),
  /** Never shown in the window. */
  gmNotes: z.string().max(100000).optional(),
  /** How this character fights, in a line or two (the GM's; shown on its kit card each turn, never to the player). */
  tactics: z.string().max(1000).optional(),
  /** Resistances, immunities, vulnerabilities and weaknesses in one line (defences.ts), or "none"; unset: nobody has said. */
  defences: z.string().max(DEFENCES_MAX).optional()
})
export type SheetInput = z.input<typeof SheetSchema>
type Parsed = z.infer<typeof SheetSchema>
export type Resource = Parsed['resources'][number] & { id: string }
export type Action = Parsed['actions'][number] & { id: string }
export type Spell = Parsed['spells'][number] & { id: string }
export type Feature = Parsed['features'][number] & { id: string }
export type Item = Parsed['inventory'][number] & { id: string }
export type Sheet = Omit<Parsed, 'resources' | 'actions' | 'spells' | 'features' | 'inventory'> & {
  resources: Resource[]
  actions: Action[]
  spells: Spell[]
  features: Feature[]
  inventory: Item[]
}

export const LISTS = ['resources', 'actions', 'spells', 'features', 'inventory'] as const
export type ListName = (typeof LISTS)[number]

export function slugId(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'item'
  )
}

/** Give every list item an id (from its name) so it can be found again. */
export function withIds(s: Parsed): Sheet {
  const fix = <T extends { id?: string; name: string }>(list: T[]): (T & { id: string })[] => {
    const seen = new Set<string>()
    return list.map((x) => {
      let id = x.id ?? slugId(x.name)
      const base = id
      for (let n = 2; seen.has(id.toLowerCase()); n++) id = `${base}-${n}`
      seen.add(id.toLowerCase())
      return { ...x, id }
    })
  }
  return {
    ...s,
    resources: fix(s.resources),
    actions: fix(s.actions),
    spells: fix(s.spells),
    features: fix(s.features),
    inventory: fix(s.inventory)
  }
}

/** Sheets the player runs themselves: their character's, and their character's Eidolon's. */
export function playerRuns(s: Pick<Sheet, 'kind' | 'eidolon'>): boolean {
  return s.kind === 'pc' || (s.kind === 'companion' && !!s.eidolon)
}

export function isShown(s: Pick<Sheet, 'shown' | 'kind'>): boolean {
  return s.shown ?? s.kind !== 'npc'
}

export function layoutOf(s: Pick<Sheet, 'layout' | 'kind' | 'eidolon'>, sys: SystemSheet): string {
  const want = s.layout ?? (s.eidolon && sys.layouts.eidolon ? 'eidolon' : sys.defaultLayout[s.kind])
  return sys.layouts[want] ? want : sys.defaultLayout[s.kind]
}

/** Find an item in a list by id or name (case-insensitive). */
export function findIn<T extends { id: string; name: string }>(list: T[], ref: string): T | undefined {
  const k = ref.trim().toLowerCase()
  return list.find((x) => x.id.toLowerCase() === k) ?? list.find((x) => x.name.toLowerCase() === k)
}

// ---------------------------------------------------------------- the numbers

export interface Calc {
  /** Every number: fields, calculated values and overrides. */
  num(name: string): number
  /** Text value of a field. */
  text(name: string): string
  overridden(name: string): boolean
  /** Problems met while working things out (bad formulas, loops). */
  problems: string[]
}

export function makeCalc(sheet: Pick<Sheet, 'values' | 'overrides'>, sys: SystemSheet): Calc {
  const cache = new Map<string, number>()
  const busy = new Set<string>()
  const problems: string[] = []
  const text = (name: string): string => {
    const v = sheet.values[name] ?? sys.fields[name]?.default
    return v === undefined ? '' : String(v)
  }
  const raw = (name: string): number => {
    const v = sheet.values[name] ?? sys.fields[name]?.default
    if (typeof v === 'number') return v
    if (typeof v === 'boolean') return v ? 1 : 0
    if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v)
    return 0
  }
  const num = (name: string): number => {
    if (Object.prototype.hasOwnProperty.call(sheet.overrides, name)) return sheet.overrides[name]
    const c = sys.computed[name]
    if (!c) return raw(name)
    const hit = cache.get(name)
    if (hit !== undefined) return hit
    if (busy.has(name)) {
      problems.push(`The formula for ${name} uses itself.`)
      return 0
    }
    busy.add(name)
    let v = 0
    try {
      v = evalNode(parseCalc(substitute(c.formula, text)), num)
    } catch (err) {
      problems.push(`${name}: ${(err as Error).message}`)
    }
    busy.delete(name)
    if (!Number.isFinite(v)) v = 0
    cache.set(name, v)
    return v
  }
  return { num, text, overridden: (n) => Object.prototype.hasOwnProperty.call(sheet.overrides, n), problems }
}

/** Work out a formula against a sheet ("dex_mod + prof + 2", or a plain number). */
export function evalFormula(f: string | number, calc: Calc): number {
  if (typeof f === 'number') return f
  return Math.round(evalNode(parseCalc(substitute(f, calc.text)), calc.num))
}

/** Turn a dice template into dice notation: "1d8+{dex_mod}" → "1d8+3", "1d20+{x}" with x=-1 → "1d20-1". */
export function diceFrom(template: string, calc: Calc): string {
  const out = template.replace(/\{([^{}]{1,200})\}/g, (_m, expr: string) => {
    const v = evalFormula(expr, calc)
    return String(v)
  })
  return out
    .replace(/\s+/g, '')
    .replace(/\+-/g, '-')
    .replace(/-\+/g, '-')
    .replace(/--/g, '+')
    .replace(/\+\+/g, '+')
    .replace(/[+-]0(?![0-9d])/g, '')
}

/**
 * Numbers inside text that follow the sheet: "Investigation DC {spell_dc}" shows "Investigation DC 15".
 * Anything in braces that isn't a formula the sheet can work out is left as written.
 */
export function fillText(src: string, num: (name: string) => number): string {
  if (!src.includes('{')) return src
  return src.replace(/\{([^{}]{1,120})\}/g, (m, expr: string) => {
    try {
      const v = Math.round(evalNode(parseCalc(expr.trim()), num))
      return Number.isFinite(v) ? String(v) : m
    } catch {
      return m
    }
  })
}

/** fillText against a SheetView's worked-out numbers (the window). */
export function fillFromView(src: string | undefined, calc: Record<string, number>): string {
  return src ? fillText(src, (n) => calc[n] ?? 0) : ''
}

/**
 * Counters whose maximum follows the sheet (maxFrom): work it out again. A higher maximum adds the
 * difference to what's left; a lower one cuts what's left down to it.
 */
export function followFormulas(s: Sheet, sys: SystemSheet | null): Sheet {
  if (!sys || !s.resources.some((r) => r.maxFrom)) return s
  const calc = makeCalc(s, sys)
  for (const r of s.resources) {
    if (!r.maxFrom) continue
    let max: number
    try {
      max = Math.max(0, evalFormula(r.maxFrom, calc))
    } catch {
      continue
    }
    if (max === r.max) continue
    if (max > r.max) r.current += max - r.max
    r.max = max
    r.current = Math.min(r.current, max)
  }
  return s
}

export function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`
}

/** Labels for values, for messages: "Strength", "Stealth bonus". */
export function labelFor(key: string, sys: SystemSheet): string {
  return sys.fields[key]?.label ?? sys.computed[key]?.label ?? key
}

// ---------------------------------------------------------------- what the window gets

/** An inventory item as the window gets it: an unidentified item's real identity is left out. */
export type ItemView = Omit<Item, 'secret'> & { unidentified?: true }

export interface SheetView extends Omit<Sheet, 'gmNotes' | 'inventory' | 'loadouts'> {
  inventory: ItemView[]
  /** Carried weight against capacity (only when the campaign tracks it). */
  carrying?: { carried: number; capacity: number; over: boolean; overText: string }
  shown: true
  /** The player may change it (their own PC, or their Eidolon). */
  editable: boolean
  layoutName: string
  /** Every number the layout shows, worked out. */
  calc: Record<string, number>
  overridden: string[]
  /** Attack bonus per action id. */
  attackBonus: Record<string, number>
  /** Concentration save waiting to be rolled after damage. */
  concentrationCheck?: number
  /** A Summoner with no Eidolon sheet yet: offer to set one up. */
  wantsEidolon?: boolean
  /** The token picture chosen for this character (the recipe, for the preview on the sheet). */
  tokenArt?: ArtRecipe
  /** Each weapon this character can take in hand, with the sprite holding it. */
  loadouts?: (LoadoutView & { art: ArtRecipe })[]
  /** While the token look is a sprite: the plain disc look kept from before (look-<id>), to switch back to. */
  discLook?: SvgArt
  /** A repeating save their character owes (Hold Person at the end of their turn). */
  statusSave?: { ability: string; dc: number; name: string; mode?: 'normal' | 'advantage' | 'disadvantage' }
}

export interface SheetsState {
  sheets: SheetView[]
  system: SystemSheet | null
  problems: string[]
  /** What Undo would undo, if anything. */
  undo: string | null
}

export function sheetView(s: Sheet, sys: SystemSheet, opts: { concentrationCheck?: number; statusSave?: SheetView['statusSave'] } = {}): SheetView {
  const calc = makeCalc(s, sys)
  const nums: Record<string, number> = {}
  for (const k of [...Object.keys(sys.fields), ...Object.keys(sys.computed)]) nums[k] = calc.num(k)
  const attackBonus: Record<string, number> = {}
  for (const a of s.actions) {
    if (a.attack === undefined || a.attack === '') continue
    try {
      attackBonus[a.id] = evalFormula(a.attack, calc)
    } catch {
      // shown as "?" in the window
    }
  }
  // What an enemy shrugs off is for the player to find out.
  const { gmNotes: _g, defences, loadouts: _l, ...rest } = s
  return {
    ...rest,
    ...(defences && s.kind !== 'npc' ? { defences } : {}),
    inventory: s.inventory.map(itemView),
    shown: true,
    editable: playerRuns(s),
    layoutName: layoutOf(s, sys),
    calc: nums,
    overridden: Object.keys(s.overrides),
    attackBonus,
    ...(opts.concentrationCheck ? { concentrationCheck: opts.concentrationCheck } : {}),
    ...(opts.statusSave ? { statusSave: { ability: opts.statusSave.ability, dc: opts.statusSave.dc, name: opts.statusSave.name, ...(opts.statusSave.mode ? { mode: opts.statusSave.mode } : {}) } } : {})
  }
}

/** An item without its secret (an unidentified item only shows what it looks like). */
export function itemView(it: Item): ItemView {
  if (!it.secret) return it
  const { secret: _s, ...rest } = it
  return { ...rest, unidentified: true }
}

/** What the player can do on a sheet. Every action is checked again in the main process. */
export type SheetAction =
  | { type: 'set'; key: string; value: number | string | boolean | null }
  | { type: 'override'; key: string; value: number | null }
  | { type: 'hp'; change: number }
  | { type: 'resource'; id: string; delta?: number; current?: number; max?: number }
  /** value: for a condition with a value (PF2e Frightened 2); 0 or on: false removes it. */
  | { type: 'condition'; name: string; on: boolean; value?: number }
  | { type: 'concentration'; spell: string | null }
  | { type: 'cast'; spell: string; using: string | null; dropConcentration?: boolean }
  | { type: 'roll'; what: SheetRoll; mode?: 'normal' | 'advantage' | 'disadvantage'; crit?: boolean }
  /** recall: a fallen Eidolon comes back with half its hit points on a Short Rest (default yes). */
  | { type: 'rest'; rest: string; hitDice?: Record<string, number>; recall?: boolean }
  | { type: 'list'; list: ListName; op: 'add' | 'update' | 'remove'; id?: string; item?: Record<string, unknown> }
  | { type: 'dismissConcentration' }
  | { type: 'statusSave' }
  | { type: 'dismissStatusSave' }
  | { type: 'undo' }

export type SheetRoll =
  | { kind: 'item'; key: string; part?: 'main' | 'sub' | 'third' }
  | { kind: 'attack'; id: string }
  | { kind: 'damage'; id: string }
  | { kind: 'spellAttack'; id: string }
  | { kind: 'spellDamage'; id: string }
  | { kind: 'concentration' }
  | { kind: 'hitDie'; id: string }

export interface SheetResult {
  ok: boolean
  error?: string
  /** For rest previews: what would change. */
  lines?: string[]
}

export function calcError(err: unknown): string | null {
  return err instanceof CalcError ? err.message : null
}
