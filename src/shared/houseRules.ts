import { z } from 'zod'
import type { Family } from './gameSystems'

/**
 * House rules a campaign switches on (Campaigns window, "House rules"). Kept in campaign.json "houseRules":
 * a missing key means off. The GM is told the ones that are on in its instructions; some the app runs itself.
 */

export type HouseRuleGroup = 'fight' | 'wounds' | 'rolls' | 'characters'

export const HOUSE_RULE_GROUPS: { key: HouseRuleGroup; label: string }[] = [
  { key: 'fight', label: 'In a fight' },
  { key: 'wounds', label: 'Wounds and rest' },
  { key: 'rolls', label: 'Rolls and inspiration' },
  { key: 'characters', label: 'Characters and magic' }
]

export interface HouseRule {
  key: string
  group: HouseRuleGroup
  label: string
  help: string
  /** Two ways to play it; the first is taken when it is switched on. Without choices the value is "on". */
  choices?: { key: string; label: string }[]
  families: readonly Family[]
  /** What the GM is told, for the choice made. */
  gm: (choice: string, family: Family) => string
}

const DND = ['dnd5e'] as const
const BOTH = ['dnd5e', 'pf2e'] as const

export const HOUSE_RULES: HouseRule[] = [
  {
    key: 'initiativeAtRoll',
    group: 'fight',
    label: 'Lower your initiative when it is rolled',
    help: 'Free. Before anyone acts, anyone may drop to any lower number and keep it for the whole fight.',
    families: DND,
    gm: () =>
      'When initiative is rolled and before anyone acts, any creature may drop to any lower number for free and keeps it for the whole fight. ' +
      'The app asks the player with a card: after `initiative_start`, lower your own creatures with `initiative_set` where it suits their plan, then stop and wait for the answer.'
  },
  {
    key: 'initiativeLater',
    group: 'fight',
    label: 'Lower your initiative later',
    help: 'On your turn, for your whole turn (your reaction stays). You act at the new number from the next round.',
    families: DND,
    gm: () =>
      'On its turn a creature may give up its whole turn (action, bonus action and movement; it keeps its reaction) to lower its initiative to any lower number. ' +
      'It acts at the new number from the next round. The player has a button for it; for your own creatures give `lower_to` to `next_turn` or `initiative_next`.'
  },
  {
    key: 'criticals',
    group: 'fight',
    label: 'Deadly criticals',
    help: 'The normal damage dice count as their highest faces, and the extra critical dice are rolled on top. 1d8+3 becomes 8+1d8+3. Smite and Sneak Attack dice too.',
    choices: [
      { key: 'everyone', label: 'Everyone' },
      { key: 'party', label: 'My party only' }
    ],
    families: BOTH,
    gm: (c, f) =>
      `On a critical hit ${c === 'party' ? 'by the player\'s party (enemies\' criticals follow the book)' : 'by anyone, enemies included'}, the hit's normal damage dice count as their highest faces and the extra critical dice are rolled on top: ` +
      (f === 'pf2e' ? '1d8+4 becomes 8+1d8+8 (the flat bonus still doubles). ' : '1d8+3 becomes 8+1d8+3. This covers every die of the hit (Smite, Sneak Attack and the like). ') +
      'The player\'s sheet does this by itself. For your rolls give the ordinary dice and `crit: "party"` or `crit: "enemy"`, and the app works out the critical.'
  },
  {
    key: 'flanking',
    group: 'fight',
    label: 'Flanking',
    help: "A creature that is itself flanked can't flank anyone.",
    choices: [
      { key: 'plus2', label: '+2 to hit' },
      { key: 'advantage', label: 'Advantage' }
    ],
    families: DND,
    gm: (c) =>
      `Two allies next to an enemy on exactly opposite sides or corners of its space flank it: their melee attacks against it get ${c === 'advantage' ? 'Advantage' : '+2 to hit'}. ` +
      'A creature that is itself flanked, or Incapacitated, can\'t flank. The app checks the map and adds it to attacks made with an attacker and a target (the roll says "flanking"): never add it a second time, and set `melee: false` on ranged attacks and ranged spells.'
  },
  {
    key: 'bonusAsAction',
    group: 'fight',
    label: 'Bonus actions as actions',
    help: 'Use your action for a second bonus action, never the same one twice.',
    families: DND,
    gm: () => 'A creature may use its action for a second bonus action, but never the same bonus action twice in one turn.'
  },
  {
    key: 'standingUp',
    group: 'fight',
    label: 'Standing up is risky',
    help: 'Getting up from prone next to an enemy lets it make an opportunity attack.',
    families: DND,
    gm: () => 'Standing up from Prone within an enemy\'s reach provokes an Opportunity Attack from it.'
  },
  {
    key: 'cleave',
    group: 'fight',
    label: 'Cleave through',
    help: 'Damage left over from a melee kill carries on into the next enemy in reach, if the attack would hit it.',
    families: DND,
    gm: () =>
      'When a melee attack drops a creature to 0 HP, the damage left over carries on into another enemy next to it and within the attacker\'s reach, if the same attack roll would hit that enemy\'s AC. It keeps going while there is damage left.'
  },
  {
    key: 'potions',
    group: 'wounds',
    label: 'Potions at full strength',
    help: 'A healing potion drunk as a full action heals the most it can. As a bonus action it is rolled as usual.',
    families: DND,
    gm: () => 'A healing potion drunk or given with a full action heals the most it can (no roll). With a bonus action it is rolled as usual.'
  },
  {
    key: 'scars',
    group: 'wounds',
    label: 'Scars of falling',
    help: 'Being brought back from 0 HP gives one level of exhaustion.',
    families: DND,
    gm: () => 'A character brought back up from 0 HP gains one level of Exhaustion.'
  },
  {
    key: 'hiddenDeathSaves',
    group: 'wounds',
    label: 'Hidden death saves',
    help: 'The GM rolls them in secret. You only learn that you wake, hold on or die.',
    families: BOTH,
    gm: (_c, f) =>
      `Roll the ${f === 'pf2e' ? 'recovery checks' : 'death saves'} of dying characters yourself, in secret (\`secret: true\`), and keep the count out of sight. The player only learns that the character wakes, holds on or dies.`
  },
  {
    key: 'resurrection',
    group: 'wounds',
    label: 'Risky resurrection',
    help: 'Raising the dead needs a roll and gets harder each time. Revivify, True Resurrection and Wish always work.',
    families: DND,
    gm: () =>
      'Raising the dead can fail: the caster rolls d20 + spellcasting ability modifier against DC 10, +2 for every earlier attempt on that person. Past DC 20, or after a failed roll, only True Resurrection or Wish brings them back. ' +
      'Revivify within its minute, True Resurrection and Wish need no roll. Note each person\'s attempts in your notes.'
  },
  {
    key: 'rests',
    group: 'wounds',
    label: 'Length of rests',
    help: 'Quick: a short rest takes 10 minutes. Slow: a short rest takes a night and a long rest a week.',
    choices: [
      { key: 'quick', label: 'Quick' },
      { key: 'slow', label: 'Slow' }
    ],
    families: DND,
    gm: (c) =>
      c === 'slow'
        ? 'A Short Rest takes a night (8 hours) and a Long Rest takes a week of quiet in a safe place. Pace fights and travel for that.'
        : 'A Short Rest takes 10 minutes. A Long Rest is as in the book.'
  },
  {
    key: 'blindSocial',
    group: 'rolls',
    label: 'Blind social rolls',
    help: 'Insight, Deception, Persuasion, Intimidation and Investigation are rolled in secret. You only hear the outcome.',
    families: BOTH,
    gm: (_c, f) =>
      `Roll the player's ${f === 'pf2e' ? 'Sense Motive, Deception, Diplomacy and Intimidation' : 'Insight, Deception, Persuasion, Intimidation and Investigation'} checks yourself, in secret, from the sheet. Never tell the number or whether it was a success: show the outcome in the story, and let a bad roll mislead without saying so.`
  },
  {
    key: 'inspirationThree',
    group: 'rolls',
    label: 'Bank up to three Inspiration',
    help: 'Instead of one.',
    families: DND,
    gm: () => 'A character can hold up to three Heroic Inspirations instead of one. The sheet counts them.'
  },
  {
    key: 'inspirationOnOne',
    group: 'rolls',
    label: 'Inspiration on a natural 1',
    help: 'A small comfort whenever a d20 comes up 1.',
    families: DND,
    gm: () =>
      'A player character whose d20 comes up a natural 1 (the die that counts) gains a Heroic Inspiration, if there is room for one. The app gives it for rolls made from the sheet; for a roll you make for the character, give it yourself.'
  },
  {
    key: 'natural20',
    group: 'rolls',
    label: 'Natural 20 and 1 always count',
    help: 'A 20 always succeeds and a 1 always fails, on checks and saves as well as attacks.',
    families: DND,
    gm: () => 'A natural 20 always succeeds and a natural 1 always fails on ability checks and saving throws too, for everyone. Never ask for a roll that a 20 shouldn\'t be able to win.'
  },
  {
    key: 'levelHp',
    group: 'characters',
    label: 'Kinder level-up hit points',
    help: 'A roll below average counts as one below average, so a d10 never gives less than 5.',
    families: DND,
    gm: () => 'When hit points are rolled for a level, a roll below average counts as one below average (d6: 3, d8: 4, d10: 5, d12: 6). The level-up window does this by itself; when you level a companion with a rolled number, raise it yourself.'
  },
  {
    key: 'shieldHand',
    group: 'characters',
    label: 'Shield hand can cast',
    help: 'A hand with a strapped-on shield counts as free for casting, but not for grabbing.',
    families: DND,
    gm: () => 'A hand with a strapped-on shield counts as free for a spell\'s Somatic and Material components, but not for grabbing or holding anything else.'
  },
  {
    key: 'twoSpells',
    group: 'characters',
    label: 'Two big spells a turn',
    help: 'Lifts the limit of one spell slot per turn.',
    families: DND,
    gm: () => 'The limit of one spell cast with a spell slot per turn is lifted, for everyone. Each spell still needs its own action, bonus action or reaction.'
  },
  {
    key: 'ammunition',
    group: 'characters',
    label: "Don't count ordinary ammunition",
    help: 'Only special arrows and bolts are tracked.',
    families: BOTH,
    gm: () => 'Ordinary arrows, bolts, bullets and the like are not counted; only magical or special ammunition is. The app no longer takes them off the sheet.'
  },
  {
    key: 'otherSummoners',
    group: 'characters',
    label: 'Other Summoners in the world',
    help: 'Now and then you may meet another Summoner, each with an eidolon nobody else has. Rare is about one in ten sessions, very rare about one in twenty.',
    choices: [
      { key: 'rare', label: 'Rare' },
      { key: 'very', label: 'Very rare' }
    ],
    families: DND,
    gm: () =>
      'Summoners exist but are rare: most people have never seen one, and meeting one is noteworthy. Never use one as background or treat an eidolon as an everyday sight; folk stare, wonder, fear or tell tall tales. ' +
      'Most are ordinary people with an odd bond, not villains or heroes. No two share an eidolon unless that is the point (twins, an order). ' +
      'The app decides when one comes: `draw_encounter` and `draw_quest` bring one by themselves. Don\'t invent your own; when the story truly calls for one, use `draw_summoner` with `why`. ' +
      'Once the party has met them, record it with `draw_summoner` `met`. Rumours of one are fine, but seldom. Never tell the player who has been drawn or how it was rolled.'
  }
]

export const OWN_RULE_MAX = 600
export const OWN_RULES_MAX = 40

export const OwnRuleSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().min(1).max(OWN_RULE_MAX),
  on: z.boolean().default(true)
})
export type OwnRule = z.infer<typeof OwnRuleSchema>

export const HouseRulesSchema = z.object({
  /** Rule key to the choice made ("on" for a rule without choices). Missing: off. */
  rules: z.record(z.string().max(40), z.string().max(40)).default({}),
  own: z.array(OwnRuleSchema).max(OWN_RULES_MAX).default([])
})
export type HouseRules = z.infer<typeof HouseRulesSchema>

/** What the window shows: the rules this game system offers, what is on, and the player's own. */
export interface HouseRulesView {
  /** Keys of the rules this campaign's game system can use. */
  offered: string[]
  rules: Record<string, string>
  own: OwnRule[]
}

/** The player changes their house rules. */
export const HouseRuleActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set'), key: z.string().max(40), choice: z.string().max(40).nullable() }),
  z.object({ type: z.literal('own-add'), text: z.string().max(5000) }),
  z.object({ type: z.literal('own-edit'), id: z.string().max(40), text: z.string().max(5000) }),
  z.object({ type: z.literal('own-on'), id: z.string().max(40), on: z.boolean() }),
  z.object({ type: z.literal('own-remove'), id: z.string().max(40) }),
  z.object({ type: z.literal('copy'), dir: z.string().min(1).max(1000) })
])
export type HouseRuleAction = z.infer<typeof HouseRuleActionSchema>

export const offeredRules = (family: Family): HouseRule[] => HOUSE_RULES.filter((r) => r.families.includes(family))

/** The choice as kept: null for off, or for a choice the rule doesn't have. */
export function validChoice(rule: HouseRule, choice: unknown): string | null {
  if (typeof choice !== 'string') return null
  if (!rule.choices) return choice === 'on' ? 'on' : null
  return rule.choices.some((c) => c.key === choice) ? choice : null
}

/** campaign.json "houseRules" as written, with anything unreadable left out. */
export function cleanHouseRules(raw: unknown): HouseRules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { rules?: unknown; own?: unknown }
  const rules: Record<string, string> = {}
  const from = (r.rules && typeof r.rules === 'object' ? r.rules : {}) as Record<string, unknown>
  for (const rule of HOUSE_RULES) {
    const c = validChoice(rule, from[rule.key])
    if (c) rules[rule.key] = c
  }
  const own = (Array.isArray(r.own) ? r.own : []).flatMap((o) => {
    const p = OwnRuleSchema.safeParse(o)
    return p.success ? [p.data] : []
  })
  return { rules, own: own.slice(0, OWN_RULES_MAX) }
}

/** The house rules that are on, one line each, as the GM reads them (own rules last). */
export function houseRuleLines(raw: unknown, family: Family, groups?: HouseRuleGroup[]): string[] {
  const h = cleanHouseRules(raw)
  const lines = offeredRules(family)
    .filter((r) => h.rules[r.key] && (!groups || groups.includes(r.group)))
    .map((r) => `- **${r.label}.** ${r.gm(h.rules[r.key], family)}`)
  if (!groups) for (const o of h.own) if (o.on) lines.push(`- (The player's own words) ${o.text.replace(/\s+/g, ' ').trim()}`)
  return lines
}

/** The labels of the fight rules that are on, for the reminder as a fight starts. */
export function fightRuleLabels(raw: unknown, family: Family): string[] {
  const h = cleanHouseRules(raw)
  return offeredRules(family)
    .filter((r) => r.group === 'fight' && h.rules[r.key])
    .map((r) => {
      const c = r.choices?.find((x) => x.key === h.rules[r.key])
      return c ? `${r.label} (${c.label})` : r.label
    })
}

/** The section of the GM's instructions; null with nothing switched on. */
export function houseRulesText(raw: unknown, family: Family): string | null {
  const lines = houseRuleLines(raw, family)
  if (!lines.length) return null
  return [
    '### House rules switched on for this campaign',
    '',
    'The player switched these on in the app. They bind everyone alike, you, the enemies and the companions, and they win over the',
    'books and over an older campaign note on the same point (extra detail in a note still holds). A common house rule that is not',
    'listed here or in the campaign notes is off. Only the player changes them, in the Campaigns window under House rules.',
    '',
    ...lines
  ].join('\n')
}

/** Ordinary ammunition by its name on a sheet: "Arrows", "20 Crossbow Bolts", but not "Arrows +1" or "Silvered Arrows". */
export function ordinaryAmmo(name: string): boolean {
  const n = name
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/^\s*\d+\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return /^(?:(?:ordinary|normal|plain|standard|regular|mundane|basic|crossbow|longbow|shortbow|hand crossbow|heavy crossbow|light crossbow|sling|firearm|blowgun|bow) )*(?:arrows?|bolts?|bullets?|needles?|darts?|quarrels?|ammunition|ammo|rounds|sling stones?|stones?)$/.test(n)
}

/** Kinder level-up hit points: a roll below average counts as one below average (d10: never under 5). */
export const kindHpRoll = (roll: number, dieSize: number): number => Math.max(roll, dieSize / 2)

/** Does a d20 total beat its DC? With "natural 20 and 1 always count", the die itself can decide. */
export function passes(total: number, dc: number, nat: number | null | undefined, naturals: boolean): boolean {
  if (naturals && nat === 20) return true
  if (naturals && nat === 1) return false
  return total >= dc
}
