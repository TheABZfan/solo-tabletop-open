import { randomBytes } from 'node:crypto'
import type { RollAskAction, RollAskView, RollHeld, RollMode } from '../shared/rollAsk'
import type { RollRecord } from '../shared/ipc'
import type { Sheet, SystemSheet } from '../shared/sheet'
import { checkNames, findNamedRoll, rollSpec, withMode } from '../shared/sheetRolls'
import { TableError } from './jsonStore'
import { inspirationOnOne } from './houseRules'
import type { Table } from './table'
import { naturalD20 } from './tableDice'

// The GM asks the player for a roll: a card on the table with the bonus worked out, answered with the physics dice.

export interface RollAsk {
  id: string
  sheetId: string
  names: string[]
  why: string
  mode: RollMode
  /** Rolled, and waiting for the player to keep it or spend a reroll. */
  held?: RollHeld & { mode: RollMode; dice: number[] }
  /** The dice are in the air: a second click does nothing. */
  busy?: boolean
}

/** What each game spends on a reroll, and where the sheet counts it. */
const REROLL = {
  dnd5e: { key: 'heroic_inspiration', name: 'Heroic Inspiration' },
  pf2e: { key: 'hero_points', name: 'Hero Point' }
} as const

const rerollOf = (t: Table): (typeof REROLL)[keyof typeof REROLL] => (t.family() === 'pf2e' ? REROLL.pf2e : REROLL.dnd5e)

const pointsOf = (s: Sheet, key: string): number => Math.max(0, Math.floor(Number(s.values[key] ?? 0)) || 0)

function sheetAndSystem(t: Table, id: string): { sheet: Sheet; sys: SystemSheet } {
  const sheet = t.sheets.require(id)
  if (!t.sheets.system) throw new TableError('This campaign has no character sheet system.')
  return { sheet, sys: t.sheets.system }
}

/** A check by its name on the sheet. Attacks, damage and hit dice have buttons of their own. */
function check(sheet: Sheet, sys: SystemSheet, name: string): { label: string; formula: string } {
  const what = findNamedRoll(sheet, sys, name)
  if (what.kind !== 'item') throw new TableError(`"${name}" is not a skill, check or save. Attacks, damage, concentration and hit dice have their own buttons on the player's screen.`)
  const spec = rollSpec(sheet, sys, what)
  return { label: spec.label, formula: spec.formula }
}

/** Put the card on the player's table (a new one replaces the last). */
export function askRoll(t: Table, a: { check: string[]; why: string; mode?: RollMode }): RollAsk {
  const sheet = t.sheets.list().find((s) => s.kind === 'pc')
  if (!sheet) throw new TableError("There is no player character sheet (kind pc) yet, so there is nothing to work their bonus out from.")
  const { sys } = sheetAndSystem(t, sheet.id)
  const names = [...new Set(a.check.map((c) => check(sheet, sys, c).label))]
  const ask: RollAsk = { id: randomBytes(6).toString('hex'), sheetId: sheet.id, names, why: a.why.trim(), mode: a.mode ?? 'normal' }
  t.rollAsk = ask
  t.emit('change')
  return ask
}

export function clearRollAsk(t: Table): boolean {
  if (!t.rollAsk) return false
  t.rollAsk = null
  t.emit('change')
  return true
}

/** What they could offer instead: skills first, then plain ability checks. Saves and initiative are never a choice. */
function otherSkills(names: string[]): string[] {
  const fit = names.filter((n) => !/\bsave$|^(initiative|fortitude|reflex|will)$/i.test(n))
  return [...fit.filter((n) => !/ check$/i.test(n)), ...fit.filter((n) => / check$/i.test(n))]
}

export function rollAskView(t: Table): RollAskView | null {
  const ask = t.rollAsk
  if (!ask) return null
  try {
    const { sheet, sys } = sheetAndSystem(t, ask.sheetId)
    const re = rerollOf(t)
    return {
      id: ask.id,
      sheet: sheet.name,
      why: ask.why,
      mode: ask.mode,
      choices: ask.names.map((n) => {
        const c = check(sheet, sys, n)
        return { name: c.label, formula: withMode(c.formula, ask.mode) }
      }),
      others: otherSkills(checkNames(sheet, sys)).filter((n) => !ask.names.includes(n)),
      reroll: pointsOf(sheet, re.key) > 0 ? re.name : null,
      ...(ask.held ? { held: { name: ask.held.name, total: ask.held.total, breakdown: ask.held.breakdown } } : {})
    }
  } catch {
    // The sheet is gone or broken: nothing to roll with.
    return null
  }
}

const d20s = (r: RollRecord): number[] => r.terms.flatMap((x) => x.dice.filter((d) => d.sides === 20).map((d) => d.value))

/** What the player's answer says to the GM, and how long the dice take to land first. */
export interface RollAnswer {
  say?: string
  /** The table events already carry it. */
  known?: boolean
  waitMs?: number
}

async function finish(t: Table, ask: RollAsk, r: { name: string; total: number; nat: number | null; note?: string }): Promise<RollAnswer> {
  t.rollAsk = null
  const nat = r.nat === 20 || r.nat === 1 ? `, natural ${r.nat}` : ''
  const won = await inspirationOnOne(t, t.sheets.require(ask.sheetId), r.nat)
  await t.events.append('roll', `That answers the roll you asked for (${ask.why}): ${r.name} ${r.total}${nat}${r.note ?? ''}.${won ? ` ${won}` : ''} Carry on from it.`)
  t.emit('change')
  return { say: `${r.name}: ${r.total}${nat ? ` (natural ${r.nat})` : ''}.`, known: true, waitMs: t.lastThrowMs + 250 }
}

/** The new d20 with the one it replaces: with advantage or disadvantage the other die still counts. */
export function rerolled(mode: RollMode, dice: number[], fresh: number): number {
  if (mode === 'normal' || dice.length < 2) return fresh
  // The die worth rolling again is the low one, whichever way the pair is read.
  const high = Math.max(...dice)
  return mode === 'advantage' ? Math.max(high, fresh) : Math.min(high, fresh)
}

/** The player answers the card. */
export async function answerRollAsk(t: Table, id: string, a: RollAskAction): Promise<RollAnswer> {
  const ask = t.rollAsk
  if (!ask || ask.id !== id) throw new TableError('That roll is no longer being asked for.')
  if (ask.busy) throw new TableError('The dice are already rolling.')
  ask.busy = true
  try {
    return await answer(t, ask, a)
  } finally {
    ask.busy = false
  }
}

async function answer(t: Table, ask: RollAsk, a: RollAskAction): Promise<RollAnswer> {
  const { sheet, sys } = sheetAndSystem(t, ask.sheetId)
  const re = rerollOf(t)
  if (a.type === 'later') {
    t.rollAsk = null
    await t.events.append('roll', `${t.playerName} put away the ${ask.names.join(' or ')} roll you asked for without rolling. Go by what they write next; don't roll it for them.`)
    t.emit('change')
    return {}
  }
  if (a.type === 'suggest') {
    if (ask.held) throw new TableError('The dice are already down.')
    const other = check(sheet, sys, a.name).label
    t.rollAsk = null
    t.emit('change')
    return { say: `Could I roll ${other} instead of ${ask.names.join(' or ')}?` }
  }
  if (a.type === 'keep' || a.type === 'reroll') {
    const held = ask.held
    if (!held) throw new TableError('Nothing has been rolled yet.')
    const kept = held.mode === 'disadvantage' ? Math.min(...held.dice) : Math.max(...held.dice)
    if (a.type === 'keep') return { ...(await finish(t, ask, { name: held.name, total: held.total, nat: kept })), waitMs: 0 }
    if (pointsOf(sheet, re.key) < 1) throw new TableError(`${sheet.name} has no ${re.name} left.`)
    const [r] = await t.roll([{ formula: '1d20', reason: `${sheet.name}: ${held.name}, the d20 again (${re.name})` }], 'player')
    const ch = await t.sheets.update(sheet.id, (s) => ({ ...s, values: { ...s.values, [re.key]: Math.max(0, pointsOf(s, re.key) - 1) } }))
    const line = `${sheet.name} spends ${re.name === 'Hero Point' ? 'a Hero Point' : re.name} to roll again.`
    await t.sheetDone(ch, `${t.playerName}: ${line}`, line.replace(/\.$/, ''), null)
    const die = rerolled(held.mode, held.dice, r.total)
    const total = held.total - kept + die
    return finish(t, ask, { name: held.name, total, nat: die, note: ` (rolled again with ${re.name}; it was ${held.total})` })
  }
  if (ask.held) throw new TableError('The dice are already down.')
  if (!ask.names.includes(a.name)) throw new TableError(`The GM didn't ask for ${a.name}.`)
  const mode = a.mode ?? ask.mode
  const c = check(sheet, sys, a.name)
  const how = mode === 'normal' ? '' : ` with ${mode}`
  const [r] = await t.roll([{ formula: withMode(c.formula, mode), reason: `${sheet.name}: ${c.label}${how}` }], 'player')
  const dice = d20s(r)
  // With a reroll in hand they see the result first and decide.
  if (dice.length && pointsOf(sheet, re.key) > 0 && naturalD20(r) !== 20) {
    ask.held = { name: c.label, total: r.total, breakdown: r.breakdown, mode, dice }
    t.emit('change')
    return {}
  }
  return finish(t, ask, { name: c.label, total: r.total, nat: naturalD20(r) })
}

/** For the GM's prompt: the card is still up and they wrote something else. */
export function rollAskNote(t: Table): string | null {
  const ask = t.rollAsk
  return ask ? `The roll card you put up (${ask.names.join(' or ')}: ${ask.why}) is still on the player's screen, not rolled. If it no longer fits, take it down with ask_roll {cancel: true}.` : null
}
