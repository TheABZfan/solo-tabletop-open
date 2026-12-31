import { z } from 'zod'
import { TELEPORT_STYLES } from '../shared/spellBook'
import { INFUSION_SHAPES } from '../shared/effects'
import { DEFENCES_HOW, DEFENCES_MAX } from '../shared/defences'

// What the GM gives cast_spell, teleport and spell_action (and their play_sequence steps).
// Kept apart from tableSpells so steps.ts can use the shapes without an import cycle at load time.

const Ref = z.string().min(1).max(80)
const CellRef = z.string().min(2).max(8).describe('A square, e.g. "F7"')

const Yes = z.union([z.boolean(), z.array(z.boolean().nullable()).max(20)])
const Degrees = z.enum(['critical failure', 'failure', 'success', 'critical success'])
const DefencesOf = z.string().max(DEFENCES_MAX).optional().describe(`The answer when the app asks what the target resists; it is kept: ${DEFENCES_HOW}`)
const GetsPast = z.array(z.string().max(30)).max(8).optional().describe('What it is, for defences with an exception: ["silver"], ["magical"], [] for nothing special. Kept for this weapon until the fight ends; give it again if that changes')

export const AttackShape = {
  attacker: Ref,
  target: Ref,
  weapon: z.string().max(80).optional().describe("The attack on the attacker's sheet (default: its only one); without a sheet, its name"),
  attack_bonus: z.number().int().min(-10).max(50).optional().describe('Without a sheet'),
  damage: z.string().max(200).optional().describe('Without a sheet, or instead of what it says: "2d6+4 slashing + 1d6 fire"'),
  ranged: z.boolean().optional().describe('Only when the sheet does not make it clear'),
  mode: z.enum(['normal', 'advantage', 'disadvantage']).optional().describe('Leave out: the app works it out from conditions, sight, range. Given, yours counts'),
  to_hit: z.string().max(40).optional().describe('On top of this roll: "+1d4" (Bless). Not cover, flanking or the multiple attack penalty'),
  extra_damage: z.string().max(200).optional().describe('On top if it hits: "2d8 radiant" (a smite)'),
  ac: z.number().int().min(0).max(60).optional().describe('Only for this attack; else set it on the token'),
  defences: DefencesOf,
  gets_past: GetsPast,
  ignore_cover: z.boolean().optional(),
  no_reaction: z.boolean().optional().describe("Don't stop on a hit for the target's reactions (used, or it won't)"),
  hit: z.boolean().optional().describe('After a stop: how it ends. No new roll'),
  crit: z.boolean().optional().describe('With hit')
}
const AttackInputSchema = z.object(AttackShape)
export type AttackInput = z.infer<typeof AttackInputSchema>

export const DamageShape = {
  what: z.string().min(1).max(80).describe('"Fire Breath", "Falling rocks"'),
  damage: z.string().min(1).max(200).describe('One roll for everyone: "8d6 fire", or a number already rolled: "28 fire"'),
  targets: z.array(Ref).min(1).max(20),
  by: Ref.optional().describe('Who causes it'),
  save: z.string().max(20).optional().describe('"dex", "Reflex"'),
  save_dc: z.number().int().min(1).max(60).optional().describe('The app rolls the saves'),
  save_bonus: z.number().int().min(-20).max(60).optional().describe('For targets without a sheet'),
  saved: Yes.optional().describe("Saves already rolled, one per target; null: the app rolls. Ask the player for their own first"),
  degree: z.union([Degrees, z.array(Degrees.nullable()).max(20)]).optional().describe('2e: the same, as degrees'),
  on_save: z.enum(['half', 'none']).optional().describe('Default half'),
  defences: DefencesOf,
  gets_past: GetsPast
}
const DamageInputSchema = z.object(DamageShape)
export type DamageInput = z.infer<typeof DamageInputSchema>

export const TeleportShape = {
  token: Ref.describe('Who teleports (token name or id)'),
  to: CellRef.describe('Where it appears (its top-left square for big creatures)'),
  style: z
    .enum(TELEPORT_STYLES)
    .optional()
    .describe('ghost (turns ghostly and blinks across), door (a rift of violet light: Dimension Door), smoke (puffs of smoke: Cape of the Mountebank), mist (silver mist: Misty Step), flash (a crack of light). Default mist'),
  with: Ref.optional().describe('A willing creature within 5 ft that comes along (Dimension Door)'),
  with_to: CellRef.optional().describe('Where that creature appears (default: the free square beside the caster nearest its old place)'),
  feet: z.number().int().min(5).max(10000).optional().describe('The spell\'s range in feet: a farther square is refused'),
  label: z.string().max(160).optional().describe('The log line (default made from the names)')
}
export const TeleportSchema = z.object(TeleportShape)
export type TeleportInput = z.infer<typeof TeleportSchema>

export const CastSpellShape = {
  spell: z.string().min(1).max(80).describe("The spell's name (Fire Bolt, Misty Step, Arcane Hand, or a caster's own name for one...)"),
  caster: Ref.describe('Who casts it (token name or id)'),
  target: Ref.optional().describe('The creature it is aimed at (or a square for area spells)'),
  targets: z
    .array(Ref)
    .max(20)
    .optional()
    .describe('Several: Bless, Prayer of Healing; one entry per dart (Magic Missile) or ray (Scorching Ray); Chain Lightning\'s leaps'),
  at: Ref.optional().describe('A square: where an area spell goes, where a creation appears, where a teleport lands'),
  toward: Ref.optional().describe('Cones and lines: the square or token it points at; Wall of Fire: which way the wall runs'),
  with: Ref.optional().describe('Dimension Door: a willing creature within 5 ft that comes along'),
  hit: Yes
    .optional()
    .describe('Attack spells: whether it hit, when you already rolled (one per ray). Leave out and the app rolls the attack first'),
  ac: z.number().int().min(0).max(40).optional().describe("The target's AC when its token and sheet don't have one"),
  attack_bonus: z.number().int().min(-10).max(30).optional().describe('Spell or weapon attack bonus for a caster without a sheet'),
  weapon: z.string().max(80).optional().describe("True Strike: the weapon on the caster's sheet (default its first weapon attack)"),
  mode: z.enum(['normal', 'advantage', 'disadvantage']).optional().describe('The attack roll'),
  save_dc: z.number().int().min(1).max(40).optional().describe('Spells with a save: the DC. The app rolls each target\'s save after the spell goes off'),
  save_bonus: z.number().int().min(-20).max(40).optional().describe('The target\'s save bonus when it has no sheet'),
  saved: Yes.optional().describe('Spells with a save: the outcome, when it was already rolled (one per target; null: the app rolls that one)'),
  damage: z
    .string()
    .max(200)
    .optional()
    .describe('Its ordinary damage, upcast worked in: "8d6 fire", "1d10+4 force" (each dart or ray). The app then rolls it, halves it on a save, minds criticals and resistances, and takes off the HP: no roll or hp steps after it'),
  no_reaction: z.boolean().optional().describe("With damage: don't stop on a hit for a reaction that could turn it"),
  on_save: z.enum(['half', 'none']).optional().describe('With damage: what a save leaves (default half; none for most cantrips)'),
  defences: DefencesOf,
  gets_past: GetsPast,
  slot_level: z.number().int().min(1).max(9).optional().describe('Upcast: more darts and rays'),
  spend: z.boolean().optional().describe("Spend the slot and set concentration on the caster's sheet (default true when the sheet has the spell)"),
  using: z.string().max(80).optional().describe('What to spend, as in spend: "free", "none" or a slot resource id'),
  element: z
    .enum(['fire', 'cold', 'lightning', 'thunder', 'acid', 'poison', 'water'])
    .optional()
    .describe('Protection from Energy, Chromatic Orb (poison: Chromatic Orb only)'),
  crit: z
    .union([z.boolean(), z.array(z.boolean()).max(20)])
    .optional()
    .describe('With hit: it was a critical hit (2e: a critical success). The app works this out itself when it rolls'),
  actions: z.number().int().min(1).max(3).optional().describe('2e: actions spent.'),
  infusion: z
    .enum(INFUSION_SHAPES)
    .optional()
    .describe('Weapon Infusion: the weapon shape (melee blade, maul, whip; ranged bow, sling, javelin). On "Weapon Infusion" it stays on the kineticist until the next Elemental Blast, which takes that shape by itself; on an Elemental Blast it shapes just that blast'),
  dc: z.number().int().min(1).max(60).optional().describe('2e Trip, Shove, Grapple, Demoralize: the target\'s DC the skill check is rolled against'),
  degree: z
    .union([Degrees, z.array(Degrees.nullable()).max(20)])
    .optional()
    .describe('2e saves: each target\'s degree of success when you already rolled (instead of saved)'),
  feet: z.number().int().min(5).max(60).optional().describe('2e pushes: how far, instead of the move\'s own (a water junction in water: 10); Burning Jet: how far it may rush (60 from 6th level)'),
  rounds: z.number().int().min(1).max(600).optional().describe('How many rounds its lasting look stays, instead of the spell\'s own (Courageous Anthem after Lingering Composition: 3 or 4)'),
  ring: z.boolean().optional().describe('Wall of Fire: a ring 20 ft across instead of a straight wall'),
  beast: z.string().min(1).max(60).optional().describe('Wild Shape: the beast form, e.g. Wolf, Brown Bear, Giant Eagle. The token wears its sprite and size until end_status "Wild Shape (<beast>)"'),
  summon: Ref.optional().describe("Find Familiar: the familiar's token (it appears on the circle)"),
  again: z
    .boolean()
    .optional()
    .describe('A later use, not a new casting: a Glyph of Warding going off')
}
export const CastSpellSchema = z.object(CastSpellShape)
export type CastSpellInput = z.infer<typeof CastSpellSchema>

export const SpellActionShape = {
  token: Ref.describe("The spell's creation (Arcane Hand, Mage Hand, Arcane Eye) or, for pop_image, the caster with Mirror Image"),
  action: z
    .enum(['move', 'fist', 'shove', 'grasp', 'crush', 'interpose', 'release', 'pop_image'])
    .describe(
      'move (to); fist: Clenched Fist, an attack (rolled first); shove: Forceful Hand, a Strength save or pushed; grasp: Grasping Hand, a Dexterity save or Grappled; ' +
        'crush: squeeze what it holds; interpose: Interposing Hand, a raised palm between the caster and target; release: let go; pop_image: a Mirror Image duplicate is destroyed'
    ),
  to: CellRef.optional().describe('Move it here first (up to 60 ft for Arcane Hand); with a held creature, it comes along'),
  target: Ref.optional().describe('The creature it acts on'),
  hit: z.boolean().optional().describe('fist: whether it hit, when you already rolled'),
  ac: z.number().int().min(0).max(40).optional(),
  attack_bonus: z.number().int().min(-10).max(30).optional(),
  mode: z.enum(['normal', 'advantage', 'disadvantage']).optional(),
  save_dc: z.number().int().min(1).max(40).optional().describe('shove, grasp: the DC (the app rolls the save)'),
  save_bonus: z.number().int().min(-20).max(40).optional(),
  saved: z.boolean().optional().describe('shove, grasp: the outcome, when you already rolled'),
  feet: z.number().int().min(5).max(120).optional().describe('shove: how far (default 5 + 5 x the caster\'s spellcasting modifier, else 20)')
}
export const SpellActionSchema = z.object(SpellActionShape)
export type SpellActionInput = z.infer<typeof SpellActionSchema>
