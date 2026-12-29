import { z } from 'zod'

/**
 * Statuses: lasting spells and conditions on creatures in a fight (Hold Person, Bless, Frightened
 * with a save at the end of each turn). The app keeps the bookkeeping: durations, repeating saves,
 * concentration, and which conditions each status put on whom. It never decides what a spell does;
 * the GM still applies damage and rulings.
 *
 * This file is the pure part (no files, no dice), so it can be tested directly.
 */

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

/** Short endings: the status (or a target's part in it) ends at this point of the caster's or target's turn. */
export const UNTIL = ['start_of_caster_turn', 'end_of_caster_turn', 'start_of_target_turn', 'end_of_target_turn'] as const
export type Until = (typeof UNTIL)[number]

/** Conditions that end concentration (they all include Incapacitated). */
export const BREAKS_CONCENTRATION = ['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious']

export function breaksConcentration(conditions: string[]): string | null {
  return conditions.find((c) => BREAKS_CONCENTRATION.includes(c.toLowerCase())) ?? null
}

/** Concentration save DC after damage: half the damage, at least 10, at most 30. */
export function concentrationDc(damage: number): number {
  return Math.min(30, Math.max(10, Math.floor(Math.abs(damage) / 2)))
}

/** A creature: a token on the map and/or a sheet. `name` is for messages when the token is gone. */
export const WhoSchema = z.object({
  token: z.string().max(80).optional(),
  sheet: z.string().max(64).optional(),
  name: z.string().min(1).max(80)
})
export type Who = z.infer<typeof WhoSchema>

export const TargetSchema = WhoSchema.extend({
  /** Save bonus for a creature without a sheet (for the repeating save). */
  saveBonus: z.number().int().min(-20).max(40).optional(),
  /** Conditions this status put on the target (it had none of these before), removed when it ends. */
  added: z.array(z.string().min(1).max(30)).default([])
})
export type Target = z.infer<typeof TargetSchema>

export const SaveSchema = z.object({
  ability: z.enum(ABILITIES),
  dc: z.number().int().min(1).max(40),
  /** At the start or end of each of the target's turns (default end). */
  when: z.enum(['start', 'end']).default('end'),
  /** A success frees that target (default), or ends the whole status. */
  ends: z.enum(['target', 'status']).default('target'),
  mode: z.enum(['normal', 'advantage', 'disadvantage']).optional()
})
export type StatusSave = z.infer<typeof SaveSchema>

export const ReminderSchema = z.object({
  when: z.enum(['start', 'end']).default('start'),
  text: z.string().min(1).max(300)
})

export const StatusSchema = z.object({
  id: z.string().min(1).max(64),
  /** "Hold Person", "Frightened". Shown on the chips. */
  name: z.string().min(1).max(60),
  caster: WhoSchema.optional(),
  targets: z.array(TargetSchema).default([]),
  /** Conditions it puts on every target. */
  conditions: z.array(z.string().min(1).max(30)).default([]),
  concentration: z.boolean().default(false),
  /** The spell the caster's sheet concentrates on (to notice when it stops). */
  concentrationOn: z.string().max(80).optional(),
  /** The caster's Constitution save bonus, when it has no sheet. */
  conSave: z.number().int().min(-20).max(40).optional(),
  /** Rounds left, counted down at the start of the caster's turn (each new round without a caster in the fight). */
  rounds: z.number().int().min(0).max(100000).optional(),
  until: z.enum(UNTIL).optional(),
  /** Turn boundaries of the `until` kind to let pass first ("until the end of your NEXT turn" cast on your turn). */
  skip: z.number().int().min(0).max(10).default(0),
  save: SaveSchema.optional(),
  reminder: ReminderSchema.optional(),
  /** An aura on the map that belongs to it (ends with it). */
  aura: z.string().max(64).optional(),
  /** Only the GM knows about it. */
  hidden: z.boolean().optional(),
  /** GM notes, never shown to the player. */
  note: z.string().max(400).optional(),
  /** What it does, in a few words, for the player's tooltip (e.g. "+1d4 to attacks and saves"). */
  effect: z.string().max(160).optional(),
  /** A lasting look on every target's token (looks.ts), e.g. "haste" or "mirror:3". */
  look: z.string().max(40).optional(),
  /** A token this spell made (Arcane Hand, Mage Hand): it goes when the status ends. */
  creation: z.string().max(80).optional()
})
export type Status = z.infer<typeof StatusSchema>

export const StatusFileSchema = z.object({
  schemaVersion: z.literal(1),
  statuses: z.array(StatusSchema).default([])
})
export type StatusFile = z.infer<typeof StatusFileSchema>
export const EMPTY_STATUSES: StatusFile = { schemaVersion: 1, statuses: [] }

/** A stable key for a creature: its token, else its sheet, else its name. */
export function whoKey(w: Who): string {
  if (w.token) return `t:${w.token.toLowerCase()}`
  if (w.sheet) return `s:${w.sheet.toLowerCase()}`
  return `n:${w.name.toLowerCase()}`
}

/** Do two creature refs mean the same creature? (Same token, same sheet, or, failing both, the same name.) */
export function sameWho(a: Who, b: Who): boolean {
  if (a.token && b.token) return a.token.toLowerCase() === b.token.toLowerCase()
  if (a.sheet && b.sheet) return a.sheet.toLowerCase() === b.sheet.toLowerCase()
  return a.name.toLowerCase() === b.name.toLowerCase()
}

/** Ready-made statuses for common spells and effects (SRD 5.2 names and numbers). Any field the GM gives overrides it. */
export interface StatusPreset {
  name: string
  conditions?: string[]
  concentration?: boolean
  rounds?: number
  until?: Until
  save?: Partial<StatusSave> & { ability: Ability }
  effect?: string
  /** An aura preset to put on the caster with it. */
  aura?: string
  /** A lasting look on the targets' tokens. */
  look?: string
}

export const STATUS_PRESETS: Record<string, StatusPreset> = {
  bless: { name: 'Bless', concentration: true, rounds: 10, effect: '+1d4 to attack rolls and saving throws', look: 'bless' },
  bane: { name: 'Bane', concentration: true, rounds: 10, effect: '-1d4 to attack rolls and saving throws' },
  'hold-person': { name: 'Hold Person', conditions: ['Paralyzed'], concentration: true, rounds: 10, save: { ability: 'wis' }, look: 'held' },
  'hold-monster': { name: 'Hold Monster', conditions: ['Paralyzed'], concentration: true, rounds: 10, save: { ability: 'wis' }, look: 'held' },
  hex: { name: 'Hex', concentration: true, rounds: 600, effect: 'extra 1d6 necrotic from the caster; disadvantage on one ability' },
  'hunters-mark': { name: "Hunter's Mark", concentration: true, rounds: 600, effect: "extra 1d6 force from the caster's attacks" },
  'faerie-fire': { name: 'Faerie Fire', concentration: true, rounds: 10, effect: 'outlined in light: attacks against it have advantage, no Invisible' },
  haste: { name: 'Haste', concentration: true, rounds: 10, effect: '+2 AC, double speed, an extra action', look: 'haste' },
  slow: { name: 'Slow', concentration: true, rounds: 10, save: { ability: 'wis' }, effect: '-2 AC and Dex saves, half speed, no reactions' },
  'shield-of-faith': { name: 'Shield of Faith', concentration: true, rounds: 100, effect: '+2 AC' },
  heroism: { name: 'Heroism', concentration: true, rounds: 10, effect: 'immune to Frightened; temp HP each turn' },
  'hideous-laughter': { name: 'Hideous Laughter', conditions: ['Prone', 'Incapacitated'], concentration: true, rounds: 10, save: { ability: 'wis' } },
  command: { name: 'Command', until: 'end_of_target_turn', effect: 'follows a one-word command on its next turn', look: 'commanded' },
  'blindness-deafness': { name: 'Blindness/Deafness', conditions: ['Blinded'], rounds: 10, save: { ability: 'con' } },
  fear: { name: 'Fear', conditions: ['Frightened'], concentration: true, rounds: 10, save: { ability: 'wis' }, effect: 'must Dash away; saves only out of sight of the caster' },
  banishment: { name: 'Banishment', conditions: ['Incapacitated'], concentration: true, rounds: 10, effect: 'banished to a harmless demiplane' },
  sleep: { name: 'Sleep', conditions: ['Incapacitated'], concentration: true, rounds: 10, save: { ability: 'wis' }, effect: 'a second failed save: Unconscious' },
  invisibility: { name: 'Invisibility', conditions: ['Invisible'], concentration: true, rounds: 600, effect: 'ends when it attacks, deals damage or casts' },
  'greater-invisibility': { name: 'Greater Invisibility', conditions: ['Invisible'], concentration: true, rounds: 10 },
  entangle: { name: 'Entangle', conditions: ['Restrained'], concentration: true, rounds: 10, effect: 'an action and a Strength (Athletics) check to break free' },
  'charm-person': { name: 'Charm Person', conditions: ['Charmed'], rounds: 600 },
  'mage-armor': { name: 'Mage Armor', rounds: 4800, effect: 'base AC 13 + Dex', look: 'mage-armor' },
  'stunning-strike': { name: 'Stunning Strike', conditions: ['Stunned'], until: 'start_of_caster_turn' },
  'frightful-presence': { name: 'Frightful Presence', conditions: ['Frightened'], rounds: 10, save: { ability: 'wis' } },
  'spirit-guardians': { name: 'Spirit Guardians', concentration: true, rounds: 100, aura: 'spirit-guardians' },
  'protection-from-evil-and-good': { name: 'Protection from Evil and Good', concentration: true, rounds: 100, effect: 'aberrations, celestials, elementals, fey, fiends and undead have disadvantage to attack it', look: 'warded' },
  // Anyone or anything set ablaze (alchemist's fire, a burning wagon, a fire elemental's touch): flames on the token until it is put out.
  'on-fire': { name: 'On fire', effect: '1d4 fire damage at the start of each of its turns; an action to put it out (drop Prone and roll), or douse it', look: 'burning' }
}

/** Is this status over within a minute (it ends when the fight ends)? */
export function lastsTheFight(s: Status): boolean {
  if (s.until) return true
  return s.rounds !== undefined && s.rounds <= 10
}

// ---------------------------------------------------------------- turn bookkeeping

/** One thing that happens at a turn boundary, in order. The table does it (and shows it). */
export type TurnAction =
  | { kind: 'end'; id: string; why: string }
  | { kind: 'free'; id: string; target: string; why: string }
  | { kind: 'save'; id: string; target: string }
  | { kind: 'remind'; id: string; target: string; text: string }
  | { kind: 'expired'; id: string }

export interface TurnContext {
  /** Whose turn starts or ends. */
  who: Who
  /** The turn that starts is the first of a new round. */
  newRound?: boolean
  /** Is this creature in the initiative order? (A caster who isn't counts rounds by new rounds.) */
  inFight: (w: Who) => boolean
  /** Is this creature the one whose turn it is? */
  isNow: (w: Who) => boolean
}

/**
 * What happens to the statuses when a creature's turn starts or ends. Returns the updated list
 * (rounds counted down, skips used) and the actions for the table, in the order they play.
 * Statuses that run out with no target left, saves and reminders are left to the actions.
 */
export function turnBoundary(list: Status[], phase: 'start' | 'end', ctx: TurnContext): { list: Status[]; actions: TurnAction[] } {
  const actions: TurnAction[] = []
  const next: Status[] = []
  for (const s0 of list) {
    const s = { ...s0 }
    const casterNow = !!s.caster && ctx.isNow(s.caster)
    // Short endings tied to the caster's turn.
    const casterUntil = phase === 'start' ? 'start_of_caster_turn' : 'end_of_caster_turn'
    if (s.until === casterUntil && casterNow) {
      if (s.skip > 0) s.skip -= 1
      else {
        actions.push({ kind: 'end', id: s.id, why: phase === 'start' ? `the start of ${s.caster!.name}'s turn` : `the end of ${s.caster!.name}'s turn` })
        next.push(s)
        continue
      }
    }
    // Durations count down at the start of the caster's turn (or each new round).
    if (phase === 'start' && s.rounds !== undefined && s.rounds > 0) {
      const counts = s.caster && ctx.inFight(s.caster) ? casterNow : !!ctx.newRound
      if (counts) {
        s.rounds -= 1
        if (s.rounds === 0) {
          actions.push({ kind: 'expired', id: s.id })
          next.push(s)
          continue
        }
      }
    }
    // The target whose turn it is.
    const tgt = s.targets.find((x) => ctx.isNow(x))
    if (tgt) {
      const key = whoKey(tgt)
      const targetUntil = phase === 'start' ? 'start_of_target_turn' : 'end_of_target_turn'
      if (s.until === targetUntil) {
        if (s.skip > 0) s.skip -= 1
        else {
          actions.push({ kind: 'free', id: s.id, target: key, why: `the ${phase} of ${tgt.name}'s turn` })
          next.push(s)
          continue
        }
      }
      if (s.save && s.save.when === phase) actions.push({ kind: 'save', id: s.id, target: key })
      if (s.reminder && s.reminder.when === phase) actions.push({ kind: 'remind', id: s.id, target: key, text: s.reminder.text })
    }
    next.push(s)
  }
  return { list: next, actions }
}

/**
 * Take a target out of a status. Returns the new list and the conditions to remove from the
 * creature: the ones this status put there that no other status on it still gives. A condition
 * another status also gives is handed over to that status, so it comes off when that one ends.
 */
export function freeTarget(list: Status[], id: string, key: string): { list: Status[]; remove: string[]; target: Target | null; empty: boolean } {
  const s = list.find((x) => x.id === id)
  const tgt = s?.targets.find((x) => whoKey(x) === key) ?? null
  if (!s || !tgt) return { list, remove: [], target: null, empty: !s?.targets.length }
  const remove: string[] = []
  let out = list.map((x) => (x.id === id ? { ...x, targets: x.targets.filter((t) => whoKey(t) !== key) } : x))
  for (const c of tgt.added) {
    const lc = c.toLowerCase()
    const heir = out.find((o) => o.id !== id && o.conditions.some((k) => k.toLowerCase() === lc) && o.targets.some((t) => whoKey(t) === key))
    if (!heir) {
      remove.push(c)
      continue
    }
    out = out.map((o) =>
      o.id === heir.id ? { ...o, targets: o.targets.map((t) => (whoKey(t) === key && !t.added.some((a) => a.toLowerCase() === lc) ? { ...t, added: [...t.added, c] } : t)) } : o
    )
  }
  const empty = !out.find((x) => x.id === id)!.targets.length
  return { list: out, remove, target: tgt, empty }
}

/** End a whole status: every target freed. Returns what to remove from each creature. */
export function endStatus(list: Status[], id: string): { list: Status[]; removed: { target: Target; remove: string[] }[]; status: Status | null } {
  const s = list.find((x) => x.id === id)
  if (!s) return { list, removed: [], status: null }
  let cur = list
  const removed: { target: Target; remove: string[] }[] = []
  for (const t of s.targets) {
    const r = freeTarget(cur, id, whoKey(t))
    cur = r.list
    if (r.target) removed.push({ target: r.target, remove: r.remove })
  }
  return { list: cur.filter((x) => x.id !== id), removed, status: s }
}

/** The concentration status a creature keeps up, if any. */
export function concentratingOn(list: Status[], caster: Who): Status | undefined {
  return list.find((s) => s.concentration && s.caster && sameWho(s.caster, caster))
}

/** Which statuses end when the fight ends (a minute or less left, or a turn-based ending). */
export function endsWithFight(list: Status[]): Status[] {
  return list.filter(lastsTheFight)
}

/** A short id from a name: "Hold Person" -> "hold-person" (then -2, -3...). */
export function statusIdFrom(name: string, taken: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'status'
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  return id
}

/** How it ends, in words (tooltips and the GM's list). */
export function endingText(s: Status): string {
  const bits: string[] = []
  if (s.save) {
    const ab = ABILITY_NAMES[s.save.ability]
    bits.push(`${ab} save DC ${s.save.dc} at the ${s.save.when} of each of its turns${s.save.ends === 'status' ? ' ends it' : ''}`)
  }
  if (s.until) {
    const [edge, , who] = s.until.split('_') as [string, string, string]
    bits.push(`until the ${edge} of ${who === 'caster' ? `${s.caster?.name ?? 'the caster'}'s` : 'its'} ${s.skip ? 'next ' : ''}turn`)
  }
  if (s.rounds !== undefined) bits.push(`${s.rounds} round${s.rounds === 1 ? '' : 's'} left`)
  if (s.concentration) bits.push(`while ${s.caster?.name ?? 'the caster'} concentrates`)
  return bits.join('; ')
}

/** A chip in the initiative tracker. */
export interface StatusChip {
  id: string
  name: string
  /** Conditions it gives this creature. */
  conditions: string[]
  rounds?: number
  /** This chip is the caster's concentration (◈). */
  concentration?: boolean
  /** Hover text. */
  tip: string
  /** The player cast it, so they may end it. */
  mine?: boolean
}
