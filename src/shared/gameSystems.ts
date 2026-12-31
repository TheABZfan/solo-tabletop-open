/**
 * What differs between the game systems the app plays (5e (2024 rules) and 2e fantasy (ORC)), as plain rules
 * the main process and the window both use. A system's sheet schema names its family; everything not listed here
 * is the same table for both. No Node, no DOM.
 */

export const FAMILIES = ['dnd5e', 'pf2e'] as const
export type Family = (typeof FAMILIES)[number]

export interface FamilyRules {
  /** Actions each creature gets at the start of its turn (null: the tracker shows no action pips). */
  actionsPerTurn: number | null
  /** The tracker shows one reaction per round. */
  reaction: boolean
  /** Checks against a DC have four degrees of success (critical success, success, failure, critical failure). */
  degrees: boolean
  /** The diagonal rule a new campaign starts with. */
  diagonals: '5' | '5-10-5'
  /** Campaign options (campaign.json "options") this family can switch on. 2e has none yet: Bulk isn't pounds. */
  options: string[]
}

export const FAMILY_RULES: Record<Family, FamilyRules> = {
  dnd5e: { actionsPerTurn: null, reaction: false, degrees: false, diagonals: '5', options: ['encumbrance', 'downtime'] },
  pf2e: { actionsPerTurn: 3, reaction: true, degrees: true, diagonals: '5-10-5', options: [] }
}

export function familyOf(value: unknown): Family {
  return value === 'pf2e' ? 'pf2e' : 'dnd5e'
}

/**
 * GM tools that only make sense for 5e: the 5e magic item draw (5e rarities), the 5e
 * class files and level-up, and the optional Downtime module. In a 2e campaign
 * they aren't registered at all (2e has its own pf2e_class / pf2e_level_up / pf2e_build_character).
 */
export const DND_ONLY_TOOLS = [
  'draw_magic_items',
  'get_class',
  'level_up',
  'write_class',
  'downtime_project'
] as const

export function toolAllowed(family: Family, tool: string): boolean {
  return family !== 'pf2e' || !(DND_ONLY_TOOLS as readonly string[]).includes(tool)
}

// ---------------------------------------------------------------- degrees of success (PF2e)

export const DEGREES = ['critical failure', 'failure', 'success', 'critical success'] as const
export type Degree = (typeof DEGREES)[number]

/**
 * PF2e degree of success: success at the DC or more, critical success at DC + 10 or more, critical failure at
 * DC − 10 or less, else failure; then a natural 20 steps it one better and a natural 1 one worse.
 */
export function degreeOfSuccess(total: number, dc: number, natural?: number): Degree {
  let d = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1
  if (natural === 20) d = Math.min(3, d + 1)
  else if (natural === 1) d = Math.max(0, d - 1)
  return DEGREES[d]
}

// ---------------------------------------------------------------- conditions with values (PF2e)

/** "Frightened 2" → { name: "Frightened", value: 2 }; "Prone" → { name: "Prone" }. */
export function parseCondition(c: string): { name: string; value?: number } {
  const m = /^(.*?)\s+(\d{1,2})$/.exec(c.trim())
  return m ? { name: m[1], value: Number(m[2]) } : { name: c.trim() }
}

export function formatCondition(name: string, value?: number): string {
  return value === undefined ? name : `${name} ${value}`
}

/** The value of a condition in a list (0 when absent; 1 for a valued condition written without a number). */
export function conditionValue(list: string[], name: string): number {
  const k = name.toLowerCase()
  for (const c of list) {
    const p = parseCondition(c)
    if (p.name.toLowerCase() === k) return p.value ?? 1
  }
  return 0
}

/** Set a condition's value in a list: 0 removes it. Other conditions keep their order. */
export function setConditionValue(list: string[], name: string, value: number): string[] {
  const k = name.toLowerCase()
  const i = list.findIndex((c) => parseCondition(c).name.toLowerCase() === k)
  const v = Math.max(0, Math.round(value))
  const out = list.slice()
  if (v === 0) {
    if (i >= 0) out.splice(i, 1)
    return out
  }
  const label = i >= 0 ? parseCondition(list[i]).name : name
  if (i >= 0) out[i] = formatCondition(label, v)
  else out.push(formatCondition(label, v))
  return out
}

/**
 * Add and remove conditions. One with a value is one condition whatever its number: adding keeps the higher value
 * (Frightened 2 over Frightened 1), and taking away what a spell put on also takes what is left of it.
 */
export function mergeConditions(list: string[], add: string[], rm: string[]): { now: string[]; added: string[]; removed: string[] } {
  const same = (a: string, b: string): boolean => {
    const [x, y] = [parseCondition(a), parseCondition(b)]
    return a.toLowerCase() === b.toLowerCase() || ((x.value !== undefined || y.value !== undefined) && x.name.toLowerCase() === y.name.toLowerCase())
  }
  const worth = (c: string): number => parseCondition(c).value ?? 1
  const removed: string[] = []
  // "Frightened" takes any value off, "Frightened 2" a 2 or what it has gone down to.
  let now = list.filter((c) => {
    const gone = rm.some((r) => same(c, r) && (parseCondition(r).value === undefined || worth(c) <= worth(r)))
    if (gone) removed.push(c)
    return !gone
  })
  const added: string[] = []
  for (const c of add) {
    const i = now.findIndex((x) => same(x, c))
    if (i >= 0 && worth(now[i]) >= worth(c)) continue
    now = i >= 0 ? now.map((x, n) => (n === i ? c : x)) : [...now, c]
    added.push(c)
  }
  return { now, added, removed }
}

/** Does the list hold this condition (any value)? */
export function hasCondition(list: string[], name: string): boolean {
  return conditionValue(list, name) > 0
}

export interface TurnTick {
  /** The new list. */
  conditions: string[]
  /** What changed, for the log ("Frightened 2 → 1"). */
  changes: string[]
  /** Reminders that need a roll or a choice (persistent damage). */
  reminders: string[]
}

/**
 * The end of a PF2e creature's turn: each condition in `endOfTurn` changes by its amount (Frightened −1), and
 * persistent damage asks for its damage and a DC 15 flat check to end it.
 */
export function endOfTurnTick(list: string[], endOfTurn: Record<string, number>): TurnTick {
  let conditions = list.slice()
  const changes: string[] = []
  for (const [name, delta] of Object.entries(endOfTurn)) {
    const v = conditionValue(conditions, name)
    if (!v) continue
    const nv = Math.max(0, v + delta)
    conditions = setConditionValue(conditions, name, nv)
    changes.push(nv ? `${name} ${v} → ${nv}` : `${name} ${v} ends`)
  }
  const reminders = list
    .filter((c) => /^persistent\b/i.test(c))
    .map((c) => `${c}: take the damage, then a DC 15 flat check (help or a good reason can make it DC 10); on 15+ it ends.`)
  return { conditions, changes, reminders }
}

/**
 * Actions at the start of a PF2e turn: 3, less Slowed, less Stunned (Stunned then drops by the actions it took;
 * Stunned with no value would be a duration, which the GM tracks).
 */
export function actionsAtTurnStart(list: string[], base = 3): { actions: number; conditions: string[]; notes: string[] } {
  let actions = base
  let conditions = list.slice()
  const notes: string[] = []
  const slowed = conditionValue(conditions, 'Slowed')
  if (slowed) {
    actions -= slowed
    notes.push(`Slowed ${slowed}: ${slowed} action${slowed === 1 ? '' : 's'} fewer`)
  }
  const stunned = conditionValue(conditions, 'Stunned')
  if (stunned) {
    const lost = Math.min(Math.max(0, actions), stunned)
    actions -= lost
    conditions = setConditionValue(conditions, 'Stunned', stunned - lost)
    notes.push(`Stunned ${stunned}: loses ${lost} action${lost === 1 ? '' : 's'}${stunned - lost ? `, Stunned ${stunned - lost} left` : ', no longer stunned'}`)
  }
  if (hasCondition(conditions, 'Quickened')) {
    actions += 1
    notes.push('Quickened: 1 extra action')
  }
  return { actions: Math.max(0, actions), conditions, notes }
}

/** PF2e proficiency bonus for a rank (0 untrained … 4 legendary) at a level. */
export function rankBonus(rank: number, level: number): number {
  return rank > 0 ? rank * 2 + level : 0
}

export const RANK_NAMES = ['Untrained', 'Trained', 'Expert', 'Master', 'Legendary'] as const
export const RANK_LETTERS = ['U', 'T', 'E', 'M', 'L'] as const
