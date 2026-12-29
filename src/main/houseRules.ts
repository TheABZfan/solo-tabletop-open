import { randomBytes } from 'node:crypto'
import { readHouseRules } from './campaign'
import { TableError } from './jsonStore'
import type { Table } from './table'
import {
  HOUSE_RULES,
  OWN_RULES_MAX,
  OWN_RULE_MAX,
  cleanHouseRules,
  offeredRules,
  ordinaryAmmo,
  validChoice,
  type HouseRuleAction,
  type HouseRules,
  type HouseRulesView
} from '../shared/houseRules'
import type { CritStyle } from '../shared/sheetRolls'
import type { Sheet } from '../shared/sheet'

/** The house rules of the open campaign (campaign.json "houseRules"), and what the app itself does with them. */

/** The choice made for a rule ("on" when it has none), or null while it is off or this game doesn't have it. */
export function houseRule(t: Table, key: string): string | null {
  const rule = offeredRules(t.family()).find((r) => r.key === key)
  return rule ? validChoice(rule, t.campaign.current?.houseRules?.rules[key]) : null
}

export function houseRulesView(t: Table): HouseRulesView {
  const h = cleanHouseRules(t.campaign.current?.houseRules)
  const offered = offeredRules(t.family()).map((r) => r.key)
  return { offered, rules: Object.fromEntries(Object.entries(h.rules).filter(([k]) => offered.includes(k))), own: h.own }
}

const words = (s: string): string => s.replace(/\s+/g, ' ').trim()

function ownText(raw: string): string {
  const s = words(raw)
  if (!s) throw new TableError('Write the rule first.')
  if (s.length > OWN_RULE_MAX) throw new TableError(`That rule is too long: ${s.length} letters, and ${OWN_RULE_MAX} fit.`)
  return s
}

function changed(t: Table, h: HouseRules, a: Exclude<HouseRuleAction, { type: 'copy' }>): HouseRules {
  if (a.type === 'set') {
    const rule = HOUSE_RULES.find((r) => r.key === a.key)
    if (!rule) throw new TableError(`There is no house rule "${a.key}".`)
    if (!rule.families.includes(t.family())) throw new TableError(`"${rule.label}" doesn't fit this campaign's game.`)
    const { [a.key]: _was, ...rest } = h.rules
    if (a.choice === null) return { ...h, rules: rest }
    const choice = validChoice(rule, a.choice)
    if (!choice) throw new TableError(`"${rule.label}" has no choice "${a.choice}".`)
    return { ...h, rules: { ...rest, [a.key]: choice } }
  }
  if (a.type === 'own-add') {
    if (h.own.length >= OWN_RULES_MAX) throw new TableError(`There are ${OWN_RULES_MAX} rules of your own already. Remove one first.`)
    return { ...h, own: [...h.own, { id: randomBytes(5).toString('hex'), text: ownText(a.text), on: true }] }
  }
  if (!h.own.some((o) => o.id === a.id)) throw new TableError('That rule is gone.')
  if (a.type === 'own-remove') return { ...h, own: h.own.filter((o) => o.id !== a.id) }
  return { ...h, own: h.own.map((o) => (o.id !== a.id ? o : a.type === 'own-on' ? { ...o, on: a.on } : { ...o, text: ownText(a.text) })) }
}

/** The player changes their house rules. The GM instructions follow by themselves (index.ts watches campaign.json). */
export async function changeHouseRules(t: Table, a: HouseRuleAction): Promise<void> {
  // Copying takes the other campaign's switches, and adds its own rules that aren't here yet.
  const from = a.type === 'copy' ? cleanHouseRules(await readHouseRules(a.dir)) : null
  await t.campaign.update((c) => {
    const h = cleanHouseRules(c.houseRules)
    let next: HouseRules
    if (from) {
      const fits = new Set(offeredRules(t.family()).map((r) => r.key))
      const have = new Set(h.own.map((o) => words(o.text).toLowerCase()))
      const more = from.own.filter((o) => !have.has(words(o.text).toLowerCase())).map((o) => ({ ...o, id: randomBytes(5).toString('hex') }))
      next = { rules: Object.fromEntries(Object.entries(from.rules).filter(([k]) => fits.has(k))), own: [...h.own, ...more].slice(0, OWN_RULES_MAX) }
    } else next = changed(t, h, a as Exclude<HouseRuleAction, { type: 'copy' }>)
    return { next: { ...c, houseRules: next }, result: null }
  })
  // Without its rules the offer to drop, and the fight's first moment, mean nothing.
  if (!houseRule(t, 'initiativeAtRoll') && t.combat.current?.fresh) await t.combat.update(({ fresh: _f, offer: _o, ...c }) => ({ next: c, result: null }))
  t.emit('change')
  t.emit('sheets')
}

/** How a critical hit's damage is worked out for this side. */
export function critStyle(t: Table, side: 'party' | 'enemy'): CritStyle {
  const deadly = houseRule(t, 'criticals')
  return { deadly: deadly === 'everyone' || (deadly === 'party' && side === 'party'), doubleAll: t.family() === 'pf2e' }
}

/** Natural 20 and 1 decide checks and saves too. */
export const naturalsCount = (t: Table): boolean => houseRule(t, 'natural20') !== null

/** Ordinary ammunition isn't counted: this shot takes nothing off the sheet. */
export function freeAmmo(t: Table, resourceName: string): boolean {
  return houseRule(t, 'ammunition') !== null && ordinaryAmmo(resourceName)
}

export const INSPIRATION = 'heroic_inspiration'
/** The most Inspiration a sheet holds; null: the app doesn't mind. */
export const inspirationCap = (t: Table): number | null => (houseRule(t, 'inspirationThree') ? 3 : null)

/** A natural 1 on a player character's d20: it gets Inspiration when the rule is on and there is room. Returns the line for the log. */
export async function inspirationOnOne(t: Table, sheet: Sheet, nat: number | null): Promise<string | null> {
  if (nat !== 1 || sheet.kind !== 'pc' || !houseRule(t, 'inspirationOnOne')) return null
  const max = inspirationCap(t) ?? 1
  let now = 0
  const ch = await t.sheets.update(sheet.id, (s) => {
    const had = Math.max(0, Math.floor(Number(s.values[INSPIRATION] ?? 0)) || 0)
    now = Math.max(had, Math.min(max, had + 1))
    s.values = { ...s.values, [INSPIRATION]: now }
    return s
  })
  if (!ch.patches.length) return null
  const line = `${sheet.name} gains Heroic Inspiration for a natural 1 (house rule)${max > 1 ? `: ${now} of ${max}` : ''}.`
  await t.events.append('sheet', line)
  await t.logLine('app', 'sheet', line)
  return line
}
