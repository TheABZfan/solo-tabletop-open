/**
 * 5e 2024 numbers that grow with the character rather than with one class: cantrip damage dice
 * (levels 5, 11, 17) and counters whose uses equal the Proficiency Bonus (Breath Weapon, Luck Points…).
 * The level-up wizard keeps them up to date and the sheet check reports them. No Node, no DOM.
 */

/** Damage dice of a cantrip at a character level: 1, then 2 at 5, 3 at 11, 4 at 17. */
export function cantripDice(level: number): number {
  return level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1
}

/**
 * Cantrips whose damage doesn't grow by adding dice of the same kind to the first roll
 * (more beams, a bigger die, extra damage on a later hit), so their dice are left alone.
 */
export const CANTRIPS_NOT_SCALED_BY_DICE = new Set(
  ['eldritch blast', 'shillelagh', 'magic stone', 'true strike', 'produce flame'].map((x) => x.toLowerCase())
)

/** Counters whose uses equal the Proficiency Bonus (species traits and feats). */
const PB_COUNTERS = [
  /^breath weapon\b/i,
  /^luck points?\b/i,
  /^lucky\b/i,
  /^stonecunning\b/i,
  /^adrenaline rush\b/i,
  /^giant ancestry\b/i,
  /^(cloud's jaunt|fire's burn|frost's chill|hill's tumble|stone's endurance|storm's thunder)\b/i
]

export const usesFollowProficiency = (name: string): boolean => PB_COUNTERS.some((re) => re.test(name.trim()))

const LEADING_DICE = /^\s*(\d+)d(\d+)/

/** The dice count a cantrip's damage starts with, when it is written out ("1d8+3" → 1; "{cantrip_dice}d8" → null). */
export function leadingDice(damage: string | undefined): number | null {
  if (!damage) return null
  const m = LEADING_DICE.exec(damage)
  return m ? Number(m[1]) : null
}

/** Make a cantrip's written-out damage follow the character's level: "1d8" → "{cantrip_dice}d8". */
export function cantripTemplate(damage: string): string {
  return damage.replace(LEADING_DICE, (_m, _n: string, die: string) => `{cantrip_dice}d${die}`)
}

export const scalesByDice = (name: string): boolean => !CANTRIPS_NOT_SCALED_BY_DICE.has(name.trim().toLowerCase())
