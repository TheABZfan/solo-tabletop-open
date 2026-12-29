/**
 * The Eidolon's rules as data (the `eidolon` block of a class file, and a campaign's own additions to it),
 * and what a sheet remembers about its Eidolon. A new playtest, aspect or form is a change to the data, not to
 * the code. Only schemas here: the numbers are worked out in eidolon.ts. No Node, no DOM.
 */
import { z } from 'zod'

const Id = z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-]*$/, 'Use lower-case letters, digits and -')
const Ab = z.enum(['str', 'dex', 'con', 'int', 'wis', 'cha'])
const Name = z.string().min(1).max(80)
const Text = z.string().max(4000)
const Feet = z.number().int().min(0).max(1000)
const Score = z.number().int().min(1).max(30)
const Level = z.number().int().min(1).max(20)
/** Values that change with the Summoner's level: [[1, "1d8"], [10, "1d10"]]. */
const Steps = <T extends z.ZodTypeAny>(v: T) => z.array(z.tuple([Level, v])).min(1).max(20)

export const EIDOLON_SIZES = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'] as const

/** Uses that come back on a rest: a number, or a formula with the Eidolon's numbers ("prof"). */
const UsesSchema = z.object({ max: z.union([z.number().int().min(1).max(99), z.string().min(1).max(100)]), reset: z.enum(['short', 'long']) })

/** What an aspect (one rank of it) changes on the sheet. Anything not here is told by the aspect's text. */
export const AspectEffectsSchema = z.object({
  /** The skill picked with it is proficient; or gets Expertise. */
  skill: z.boolean().optional(),
  expertise: z.boolean().optional(),
  /** Skills it always gives. */
  skills: z.array(z.string().max(40)).max(18).optional(),
  /** The saving throw picked with it is proficient. */
  save: z.boolean().optional(),
  walk: Feet.optional(),
  climb: z.union([z.literal('walk'), Feet]).optional(),
  swim: z.union([z.literal('walk'), Feet]).optional(),
  burrow: z.union([z.literal('walk'), Feet]).optional(),
  fly: Feet.optional(),
  /** Added to the Fly Speed instead when the form flies already. */
  flyBonusIfFlying: Feet.optional(),
  reach: Feet.optional(),
  /** A size it can take when summoned. */
  size: z.enum(EIDOLON_SIZES).optional(),
  reachIfHuge: Feet.optional(),
  darkvision: Feet.optional(),
  /** Another sense, in words: "Blindsight 15 ft.". */
  sense: z.string().max(80).optional(),
  /** Advantage on Perception (+5 passive); and any other passive Perception bonus. */
  passiveAdvantage: z.boolean().optional(),
  passive: z.number().int().optional(),
  ac: z.number().int().optional(),
  /** How many ranks count while it wields a Shield. */
  ranksWithShield: z.number().int().min(0).optional(),
  hp: z.number().int().optional(),
  hpPerLevel: z.number().int().optional(),
  /** Its attacks deal the damage type picked with it; or a choice of the three physical types. */
  damageType: z.boolean().optional(),
  physicalChoice: z.boolean().optional(),
  /** A second Light weapon. */
  offhand: z.boolean().optional(),
  /** An entry among its attacks. */
  action: z.object({ name: Name, range: z.string().max(40).optional(), damage: Steps(z.string().max(60)).optional(), save: z.string().max(40).optional() }).optional()
})
export type AspectEffects = z.infer<typeof AspectEffectsSchema>

export const AspectSchema = z.object({
  id: Id,
  name: Name,
  /** The table it stands in ("Utility", "Senses", "Bestial only"). */
  group: Name,
  points: z.number().int().min(0).max(20),
  /** The Summoner level it needs. */
  level: Level.default(1),
  text: Text,
  /** Utility points can pay for it. */
  utility: z.boolean().optional(),
  /** Only for this form. */
  form: Id.optional(),
  /** How many times it can be taken. */
  ranks: z.number().int().min(1).max(10).optional(),
  requires: z.array(Id).max(10).optional(),
  excludes: z.array(Id).max(10).optional(),
  uses: UsesSchema.optional(),
  /** Something picked with each rank. */
  choose: z.object({ label: Name, kind: z.enum(['skill', 'proficient-skill', 'save', 'list', 'text']), from: z.array(z.string().max(60)).max(100).optional() }).optional(),
  effects: AspectEffectsSchema.optional()
})
export type Aspect = z.infer<typeof AspectSchema>

export const FormSchema = z.object({
  id: Id,
  name: Name,
  str: Score,
  dex: Score,
  con: Score,
  speed: z.object({ walk: Feet, climb: Feet.optional(), swim: Feet.optional(), fly: Feet.optional(), burrow: Feet.optional() }),
  hover: z.boolean().optional(),
  saves: z.array(Ab).max(6),
  /** Its skill; left out: any one skill. */
  skill: z.string().max(40).optional(),
  damageType: z.string().min(1).max(30),
  /** What its natural attack is called ("Claws"). */
  attack: Name.optional(),
  /** Extra reach, and extra (or fewer) hit points per Summoner level. */
  reach: Feet.optional(),
  hpPerLevel: z.number().int().optional(),
  /** It fights with weapons and a Shield. */
  armed: z.boolean().optional(),
  traits: z.array(z.object({ name: Name, text: Text })).max(20).default([])
})
export type EidolonForm = z.infer<typeof FormSchema>

const BondUsesSchema = UsesSchema.extend({ name: Name, level: Level, /** The bond feature it belongs to, when named differently. */ feature: Name.optional() })

/** What a bond (a subclass, by its id) changes on the Eidolon. Its features' text comes from the subclass file. */
export const EidolonBondSchema = z.object({
  hpPerLevel: z.number().int().optional(),
  saves: z.array(Ab).max(6).optional(),
  /** The smallest size it can be. */
  size: z.enum(EIDOLON_SIZES).optional(),
  /** Aspects it makes pointless or gives for nothing: their points are refunded. showGiven: the Eidolon has them. */
  given: z.array(Id).max(10).optional(),
  showGiven: z.boolean().optional(),
  /** While ridden it makes only one attack. */
  riddenAttacks: z.boolean().optional(),
  /** Reactions and traits shown on the Eidolon, in place of the subclass features named in `replace`. */
  traits: z.array(z.object({ name: Name, kind: z.string().max(20).optional(), text: Text, byLevel: Steps(z.record(z.string(), z.string().max(200))).optional() })).max(20).optional(),
  replace: z.array(Name).max(20).optional(),
  uses: z.array(BondUsesSchema).max(20).optional()
})
export type EidolonBond = z.infer<typeof EidolonBondSchema>

export const EidolonWeaponSchema = z.object({
  name: Name,
  dice: z.string().max(20),
  type: z.string().max(30),
  range: z.string().max(40),
  props: z.string().max(100).optional(),
  mastery: z.string().max(20).optional()
})
export type EidolonWeapon = z.infer<typeof EidolonWeaponSchema>

export const EidolonRulesSchema = z.object({
  hpBase: z.number().int(),
  hpPerLevel: z.number().int(),
  acBase: z.number().int(),
  shieldAc: z.number().int().default(2),
  int: Score,
  wis: Score,
  cha: Score,
  darkvision: Feet,
  dice: Steps(z.string().max(20)),
  attacksTwiceAt: Level.optional(),
  largeAt: Level.optional(),
  allSavesAt: Level.optional(),
  /** Columns of the class table with the aspect points. */
  pointsColumn: z.string().max(60),
  utilityColumn: z.string().max(60).optional(),
  traits: z.array(z.object({ name: Name, text: Text })).max(20).default([]),
  forms: z.array(FormSchema).min(1).max(60),
  aspects: z.array(AspectSchema).max(1000),
  bonds: z.record(z.string(), EidolonBondSchema).default({}),
  weapons: z.array(EidolonWeaponSchema).max(200).default([])
})
export type EidolonRules = z.infer<typeof EidolonRulesSchema>

/**
 * A campaign's (or world's) own changes to a class's Eidolon rules, in a file of its own in classes/: new forms and
 * aspects, or only the parts of an existing one that differ (matched by id), and ids to take out. The class file
 * itself stays as it is, so a new playtest can replace it and the campaign keeps its additions.
 */
export const EidolonPackSchema = z.object({
  schemaVersion: z.literal(1),
  id: Id,
  name: Name,
  kind: z.literal('eidolon'),
  /** The class whose Eidolon it changes ("summoner"). */
  parent: Id,
  /** Changes to an entry name only what changes, so nothing here may fill in a default (level 1, no traits). */
  forms: z.array(FormSchema.partial().extend({ id: Id, traits: FormSchema.shape.traits.unwrap().optional() })).max(60).optional(),
  aspects: z.array(AspectSchema.partial().extend({ id: Id, level: Level.optional() })).max(500).optional(),
  weapons: z.array(EidolonWeaponSchema.partial().required({ name: true })).max(100).optional(),
  bonds: z.record(z.string(), EidolonBondSchema).optional(),
  remove: z.array(Id).max(500).optional()
})
export type EidolonPack = z.infer<typeof EidolonPackSchema>

/** The rules with a campaign's pack laid over them. Entries that end up incomplete are left out and reported. */
export function mergePack(rules: EidolonRules, pack: EidolonPack): { rules: EidolonRules; problems: string[] } {
  const problems: string[] = []
  const gone = new Set(pack.remove ?? [])
  const lay = <T extends Record<string, unknown>>(base: T[], over: Record<string, unknown>[] | undefined, key: string, schema: z.ZodType<T>): T[] => {
    const out = base.filter((x) => !gone.has(String(x[key])))
    for (const o of over ?? []) {
      const at = out.findIndex((x) => x[key] === o[key])
      const given = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
      const r = schema.safeParse(at >= 0 ? { ...out[at], ...given } : given)
      if (!r.success) problems.push(`${pack.name}: "${String(o.name ?? o[key])}" is not complete: ${r.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
      else if (at >= 0) out[at] = r.data
      else out.push(r.data)
    }
    return out
  }
  return {
    rules: {
      ...rules,
      forms: lay(rules.forms, pack.forms, 'id', FormSchema as z.ZodType<EidolonForm>),
      aspects: lay(rules.aspects, pack.aspects, 'id', AspectSchema as z.ZodType<Aspect>),
      weapons: lay(rules.weapons, pack.weapons, 'name', EidolonWeaponSchema),
      bonds: { ...rules.bonds, ...pack.bonds }
    },
    problems
  }
}

// ---------------------------------------------------------------- what the sheet keeps

export const TakenAspectSchema = z.object({
  id: Id,
  rank: z.number().int().min(1).max(10).default(1),
  /** What was picked with it, one per rank. */
  choices: z.array(z.string().max(120)).max(10).optional()
})
export type TakenAspect = z.infer<typeof TakenAspectSchema>

export const EidolonRecordSchema = z.object({
  /** The Summoner's sheet: its level, Charisma and bond are read from there. */
  master: z.string().max(64).optional(),
  /** Without a Summoner sheet (a stranger's Eidolon the GM runs): the numbers to use. */
  summoner: z.object({ level: Level, cha: Score, bond: Id.optional() }).optional(),
  /** The class file with the rules. */
  classId: Id.default('summoner'),
  form: Id,
  /** Its skill, for a form with "any one skill". */
  skill: z.string().max(40).optional(),
  aspects: z.array(TakenAspectSchema).max(100).default([]),
  /** Extra points the GM gave. */
  bonus: z.object({ regular: z.number().int().min(0).max(50).default(0), utility: z.number().int().min(0).max(50).default(0) }).optional(),
  size: z.enum(EIDOLON_SIZES).optional(),
  /** What its natural attack is called. */
  attackName: Name.optional(),
  weapon: Name.optional(),
  shield: z.boolean().optional(),
  /** Its aspects can be moved around (after a Long Rest, until confirmed or until a fight starts). */
  unlocked: z.boolean().optional(),
  /** Uses spent of aspects it no longer has: changing aspects never gives uses back. */
  spent: z.record(z.string(), z.object({ used: z.number().int().min(1), reset: z.enum(['short', 'long']) })).optional(),
  /** Numbers typed over the ones the rules give ("ac", "speed", "hp.max"). */
  typed: z.record(z.string(), z.union([z.number(), z.string()])).optional()
})
export type EidolonRecord = z.infer<typeof EidolonRecordSchema>
