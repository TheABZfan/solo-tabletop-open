/**
 * Changes to a sheet, as plain functions: spending, casting, HP, rests, edits, and the
 * difference between two versions (for messages and for Undo). Rules are never enforced:
 * these only keep the numbers tidy (nothing below 0) and describe what happened.
 */
import { categoryLabel } from './itemCategory'
import { DEFENCES_HOW, cleanDefences } from './defences'
import { RANK_NAMES, conditionValue, setConditionValue } from './gameSystems'
import { z } from 'zod'
import { EIDOLON_VALUES } from './eidolon'
import type { EidolonRecord } from './eidolonRules'
import {
  ActionSchema,
  FeatureSchema,
  ItemSchema,
  LISTS,
  ResourceSchema,
  SheetClassSchema,
  SpellSchema,
  TweaksSchema,
  evalFormula,
  findIn,
  labelFor,
  makeCalc,
  shortRegainOf,
  slugId,
  type ListName,
  type Resource,
  type Sheet,
  type Spell,
  type SystemSheet
} from './sheet'

export class SheetError extends Error {}

const clone = <T>(x: T): T => structuredClone(x)

// ---------------------------------------------------------------- HP

export interface HpOutcome {
  sheet: Sheet
  /** DC of the concentration save this damage calls for, if concentrating. */
  concentrationDc?: number
  text: string
}

export function applyHp(sheet: Sheet, change: number, sys: SystemSheet | null, damageType?: string): HpOutcome {
  const s = clone(sheet)
  let { current, temp } = s.hp
  if (change < 0) {
    const soak = Math.min(temp, -change)
    temp -= soak
    current = Math.max(0, current + change + soak)
  } else {
    current = Math.min(s.hp.max, current + change)
  }
  // Back on its feet: old death saves are wiped.
  if (change > 0 && s.hp.current === 0 && current > 0) for (const k of ['death_success', 'death_fail']) if (s.values[k]) s.values[k] = 0
  s.hp = { ...s.hp, current, temp }
  const amount = Math.abs(change)
  const hpNow = `${current}/${s.hp.max} HP${temp ? `, ${temp} temp` : ''}`
  const text =
    change < 0 ? `${s.name} takes ${amount}${damageType ? ` ${damageType}` : ''} damage (${hpNow}).` : `${s.name} regains ${amount} HP (${hpNow}).`
  let concentrationDc: number | undefined
  if (change < 0 && s.concentration && sys?.concentration) {
    try {
      const calc = makeCalc({ values: { ...s.values, damage: amount }, overrides: {} }, { ...sys, computed: {} })
      concentrationDc = evalFormula(sys.concentration.dc, calc)
    } catch {
      concentrationDc = 10
    }
  }
  return { sheet: s, concentrationDc, text }
}

// ---------------------------------------------------------------- resources

export function findResource(sheet: Sheet, ref: string): Resource {
  const r = findIn(sheet.resources, ref)
  if (!r) {
    throw new SheetError(
      `${sheet.name} has no resource "${ref}". Resources: ${sheet.resources.map((x) => `${x.name} (id ${x.id})`).join(', ') || 'none'}.`
    )
  }
  return r
}

export function slotFor(sheet: Sheet, level: number): Resource | undefined {
  return (
    sheet.resources.find((r) => r.kind === 'slot' && r.level === level) ?? sheet.resources.find((r) => r.kind === 'pact' && r.level === level)
  )
}

/** How a resource reads in a message: "a level 1 spell slot", "1 Arrows". */
export function resourcePhrase(r: Resource, n: number): string {
  if (r.kind === 'slot') return n === 1 ? `a level ${r.level} spell slot` : `${n} level ${r.level} spell slots`
  if (r.kind === 'pact') return n === 1 ? `a level ${r.level} pact slot` : `${n} level ${r.level} pact slots`
  if (r.kind === 'hitdie') return `${n} hit ${n === 1 ? 'die' : 'dice'}${r.die ? ` (${r.die})` : ''}`
  return `${n} × ${r.name}`
}

export interface SpendOutcome {
  sheet: Sheet
  resource: Resource
  text: string
}

/** Spend (positive) or restore (negative) a resource. Never refused: it just stops at 0 and at the maximum. */
export function spend(sheet: Sheet, ref: string, amount = 1): SpendOutcome {
  const s = clone(sheet)
  const r = findResource(s, ref)
  const before = r.current
  if (amount >= 0) r.current = Math.max(0, r.current - amount)
  else r.current = Math.min(r.max, r.current - amount)
  const left = `${r.current}/${r.max} left`
  let text: string
  if (amount >= 0) {
    text = `${s.name} spends ${resourcePhrase(r, amount)} (${left}${before < amount ? '; there were not enough' : ''}).`
  } else {
    text = `${s.name} regains ${resourcePhrase(r, -amount)} (${r.current}/${r.max}).`
  }
  return { sheet: s, resource: r, text }
}

export function setResource(sheet: Sheet, ref: string, patch: { current?: number; max?: number }): SpendOutcome {
  const s = clone(sheet)
  const r = findResource(s, ref)
  if (patch.max !== undefined) r.max = Math.max(0, Math.round(patch.max))
  if (patch.current !== undefined) r.current = Math.max(0, Math.round(patch.current))
  return { sheet: s, resource: r, text: `${s.name}'s ${r.name} set to ${r.current}/${r.max}.` }
}

// ---------------------------------------------------------------- spells

export function findSpell(sheet: Sheet, ref: string): Spell {
  const sp = findIn(sheet.spells, ref)
  if (!sp) throw new SheetError(`${sheet.name} has no spell "${ref}". Spells: ${sheet.spells.map((x) => x.name).join(', ') || 'none'}.`)
  return sp
}

/** The ways a spell can be cast now: free uses, then slots of its level or higher. */
export function castOptions(sheet: Sheet, spell: Spell): { id: string | null; label: string; left: number }[] {
  const out: { id: string | null; label: string; left: number }[] = []
  if (spell.uses) {
    const r = findIn(sheet.resources, spell.uses)
    if (r) out.push({ id: 'free', label: `${r.name} (free)`, left: r.current })
  }
  if (spell.level === 0) {
    out.push({ id: null, label: 'Cantrip', left: Infinity })
    return out
  }
  const slots = sheet.resources
    .filter((r) => (r.kind === 'slot' || r.kind === 'pact') && (r.level ?? 0) >= spell.level)
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || (a.kind === 'pact' ? 1 : -1))
  for (const r of slots) out.push({ id: r.id, label: `Level ${r.level} ${r.kind === 'pact' ? 'pact slot' : 'slot'}`, left: r.current })
  out.push({ id: null, label: spell.ritual ? 'As a ritual (no slot)' : 'Without a slot', left: Infinity })
  return out
}

export interface CastOutcome {
  sheet: Sheet
  text: string
  spent?: Resource
  dropped?: string
}

/**
 * Cast a spell: spend what it uses (a slot id, "free" for its free uses, or null for nothing)
 * and start concentrating if it needs it. With no `using`, the lowest free option is picked.
 */
export function cast(sheet: Sheet, spellRef: string, using?: string | null): CastOutcome {
  const sp = findSpell(sheet, spellRef)
  let s = clone(sheet)
  let spent: Resource | undefined
  let how = ''
  let choice = using
  if (choice === undefined) {
    const opts = castOptions(sheet, sp).filter((o) => o.left > 0)
    choice = opts[0]?.id ?? null
  }
  if (choice === 'free') {
    if (!sp.uses) throw new SheetError(`${sp.name} has no free uses on ${sheet.name}'s sheet.`)
    const r = spend(s, sp.uses, 1)
    s = r.sheet
    spent = r.resource
    how = ` using ${r.resource.name} (${r.resource.current}/${r.resource.max} left)`
  } else if (choice) {
    const res = findResource(s, choice)
    const r = spend(s, res.id, 1)
    s = r.sheet
    spent = r.resource
    how = ` with ${resourcePhrase(r.resource, 1)} (${r.resource.current}/${r.resource.max} left)`
  }
  let dropped: string | undefined
  if (sp.concentration) {
    if (s.concentration && s.concentration.toLowerCase() !== sp.name.toLowerCase()) dropped = s.concentration
    s.concentration = sp.name
  }
  const text = `${s.name} casts ${sp.name}${how}${sp.concentration ? ' and is concentrating on it' : ''}${dropped ? ` (stops concentrating on ${dropped})` : ''}.`
  return { sheet: s, text, spent, dropped }
}

// ---------------------------------------------------------------- rests

export interface RestOutcome {
  sheet: Sheet
  lines: string[]
  text: string
}

/**
 * Apply a rest from the system's rules. `healed` is HP from hit dice already rolled, and
 * `spentDice` how many of each hit-die resource were spent for it.
 */
export function rest(
  sheet: Sheet,
  sys: SystemSheet,
  key: string,
  opts: { healed?: number; spentDice?: Record<string, number> } = {}
): RestOutcome {
  const def = sys.rests[key]
  if (!def) throw new SheetError(`There is no rest "${key}". Rests: ${Object.keys(sys.rests).join(', ')}.`)
  const s = clone(sheet)
  const lines: string[] = []
  for (const [id, n] of Object.entries(opts.spentDice ?? {})) {
    if (n <= 0) continue
    const r = findResource(s, id)
    r.current = Math.max(0, r.current - n)
    lines.push(`Spent ${resourcePhrase(r, n)} (${r.current}/${r.max} left)`)
  }
  if (opts.healed && opts.healed > 0) {
    const before = s.hp.current
    s.hp.current = Math.min(s.hp.max, s.hp.current + opts.healed)
    lines.push(`Healed ${s.hp.current - before} (${s.hp.current}/${s.hp.max} HP)`)
  }
  if (def.hpToMax && s.hp.current < s.hp.max) {
    lines.push(`HP back to full (${s.hp.max})`)
    s.hp.current = s.hp.max
  }
  if (def.hpGain && s.hp.current < s.hp.max) {
    let gain = 0
    try {
      gain = Math.max(0, evalFormula(def.hpGain, makeCalc(sheet, sys)))
    } catch {
      gain = 0
    }
    const before = s.hp.current
    s.hp.current = Math.min(s.hp.max, s.hp.current + gain)
    if (s.hp.current > before) lines.push(`Regains ${s.hp.current - before} HP (${s.hp.current}/${s.hp.max})`)
  }
  if (def.clearTemp && s.hp.temp > 0) {
    lines.push(`Temporary HP ends (was ${s.hp.temp})`)
    s.hp.temp = 0
  }
  for (const r of s.resources) {
    if (r.kind === 'hitdie' && def.hitDiceBack) {
      const back = def.hitDiceBack === 'all' ? r.max - r.current : Math.min(r.max - r.current, Math.max(1, Math.floor(r.max / 2)))
      if (back > 0) {
        r.current += back
        lines.push(`${back} hit ${back === 1 ? 'die' : 'dice'} back (${r.current}/${r.max})`)
      }
      continue
    }
    const label = r.kind === 'slot' ? `${sys.family === 'pf2e' ? 'Rank' : 'Level'} ${r.level} spell slots` : r.kind === 'pact' ? `Level ${r.level} pact slots` : r.name
    if (def.resets.includes(r.reset) && r.current < r.max) {
      lines.push(`${label} back to ${r.max}`)
      r.current = r.max
    } else if (def.partial?.[r.reset] && r.current < r.max) {
      const back = Math.min(r.max - r.current, def.partial[r.reset])
      r.current += back
      lines.push(`${label}: ${back} back (${r.current}/${r.max})`)
    } else if (r.shortRegain && def.resets.includes('short') && r.current < r.max) {
      // One use back on a Short Rest, all on a Long Rest (Wild Shape, Channel Divinity).
      const back = Math.min(r.max - r.current, shortRegainOf(r))
      r.current += back
      lines.push(`${label}: ${back} back (${r.current}/${r.max})`)
    }
  }
  // Spent uses of aspects it no longer has recover like the rest.
  if (s.eidolon?.spent) {
    const left = Object.entries(s.eidolon.spent).filter(([, u]) => !def.resets.includes(u.reset))
    const { spent: _s, ...rec } = s.eidolon
    s.eidolon = left.length ? { ...rec, spent: Object.fromEntries(left) } : rec
  }
  for (const [name, delta] of Object.entries(def.conditions ?? {})) {
    const v = conditionValue(s.conditions, name)
    if (!v) continue
    const nv = Math.max(0, v + delta)
    s.conditions = setConditionValue(s.conditions, name, nv)
    lines.push(nv ? `${name} ${v} → ${nv}` : `${name} ends`)
  }
  const calc = makeCalc(sheet, sys)
  for (const [k, f] of Object.entries(def.values)) {
    let v: number
    try {
      v = evalFormula(f, calc)
    } catch {
      continue
    }
    const before = calc.num(k)
    if (v !== before) {
      s.values = { ...s.values, [k]: v }
      lines.push(`${labelFor(k, sys)} ${before} → ${v}`)
    }
  }
  const text = `${s.name} finishes a ${def.label.toLowerCase()}${lines.length ? `: ${lines.join('; ')}` : ' (nothing to restore)'}.`
  return { sheet: s, lines, text }
}

// ---------------------------------------------------------------- edits

const TOP_TEXT = ['name', 'subtitle', 'notes', 'portrait'] as const

/**
 * A number the Eidolon's rules decide, typed over by hand (null: back to the rules' number). It is kept in the
 * Eidolon's record, so it survives the next time the numbers are worked out.
 */
function typeOver(s: Sheet, key: string, value: unknown, bad: (why: string) => never): Sheet {
  const k = key === 'hp.max' ? key : key.slice(7)
  if (k === 'level') bad("an Eidolon's level is its Summoner's.")
  if (k === 'summoner_mod' || k === 'spell_ability') bad("it follows the Summoner's Charisma.")
  const { [k]: _old, ...typed } = s.eidolon!.typed ?? {}
  if (value !== null) {
    const text = ['speed', 'senses', 'size'].includes(k)
    if (text ? typeof value !== 'string' : typeof value !== 'number' || !Number.isFinite(value)) bad(text ? 'give text.' : 'give a number, or null to go back to the calculated one.')
    typed[k] = typeof value === 'number' ? Math.max(0, Math.round(value)) : (value as string)
  }
  const { typed: _t, ...rest } = s.eidolon!
  s.eidolon = Object.keys(typed).length ? { ...rest, typed } : rest
  return s
}

/** Set one value by key: "values.str", "hp.max", "notes", "concentration", "conditions". */
export function setKey(sheet: Sheet, sys: SystemSheet | null, key: string, value: unknown): Sheet {
  const s = clone(sheet)
  const bad = (why: string): never => {
    throw new SheetError(`${key}: ${why}`)
  }
  if ((TOP_TEXT as readonly string[]).includes(key)) {
    if (typeof value !== 'string') bad('give text.')
    if (key === 'name' && !(value as string).trim()) bad('a sheet needs a name.')
    ;(s as Record<string, unknown>)[key] = value
    return s
  }
  if (key === 'tactics') {
    // How it fights: the GM's own note, shown on its kit card (null clears it).
    if (value !== null && typeof value !== 'string') bad('give a line or two of text, or null to clear it.')
    if (value === null || !(value as string).trim()) delete s.tactics
    else s.tactics = (value as string).trim().slice(0, 1000)
    return s
  }
  if (key === 'defences') {
    if (value !== null && typeof value !== 'string') bad(`give one line, ${DEFENCES_HOW}.`)
    if (value === null) {
      delete s.defences
      return s
    }
    const line = cleanDefences(value as string)
    if (!line) bad(`nothing in "${value as string}" can be read. Write ${DEFENCES_HOW}.`)
    s.defences = line!
    return s
  }
  if (key === 'concentration') {
    if (value !== null && typeof value !== 'string') bad('give the spell name, or null to stop.')
    s.concentration = (value as string | null) || null
    return s
  }
  if (key === 'conditions') {
    if (!Array.isArray(value) || !value.every((c) => typeof c === 'string' && c.trim())) bad('give a list of condition names.')
    s.conditions = [...new Set((value as string[]).map((c) => c.trim().slice(0, 30)))]
    return s
  }
  if (key === 'tweaks' || key === 'classes') {
    // Levelling-up house rules, and the classes the Level up wizard keeps (the GM's to set).
    if (value === null) {
      delete (s as Record<string, unknown>)[key]
      return s
    }
    const r = key === 'tweaks' ? TweaksSchema.safeParse(value) : z.array(SheetClassSchema).max(13).safeParse(value)
    if (!r.success) bad(r.error.issues.slice(0, 4).map((i) => `${i.path.join('.') || key}: ${i.message}`).join('; '))
    ;(s as Record<string, unknown>)[key] = r.data
    return s
  }
  if (s.eidolon && (key === 'hp.max' || (key.startsWith('values.') && EIDOLON_VALUES.includes(key.slice(7))))) return typeOver(s, key, value, bad)
  if (key.startsWith('hp.')) {
    const part = key.slice(3)
    if (!['current', 'max', 'temp'].includes(part)) bad('use hp.current, hp.max or hp.temp.')
    if (typeof value !== 'number' || !Number.isFinite(value)) bad('give a number.')
    ;(s.hp as Record<string, number>)[part] = Math.max(0, Math.round(value as number))
    return s
  }
  if (key.startsWith('values.')) {
    const k = key.slice(7)
    if (!/^[a-z_][a-z0-9_]*$/.test(k)) bad('not a value name.')
    const def = sys?.fields[k]
    if (sys?.computed[k]) bad(`${labelFor(k, sys)} is worked out from the sheet; set overrides.${k} instead.`)
    if (value === null) {
      const { [k]: _gone, ...rest } = s.values
      s.values = rest
      return s
    }
    if (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean') bad('give a number, text or true/false.')
    if (def) {
      // An old yes/no value for a counter (e.g. Heroic Inspiration) counts as 1 or 0.
      if (def.type === 'counter' && typeof value === 'boolean') value = value ? 1 : 0
      if ((def.type === 'number' || def.type === 'pips' || def.type === 'prof' || def.type === 'counter' || def.type === 'rank') && typeof value !== 'number') bad('give a number.')
      if (def.type === 'rank' && typeof value === 'number') value = Math.max(0, Math.min(4, Math.round(value)))
      if (def.type === 'counter' && typeof value === 'number') value = Math.max(0, Math.round(value))
      if (def.type === 'bool' && typeof value !== 'boolean') bad('give true or false.')
      if (def.type === 'text' && typeof value !== 'string') bad('give text.')
      if (def.type === 'choice' && def.options && !def.options.includes(String(value))) bad(`choose one of ${def.options.join(', ')}.`)
      if (def.type === 'pips' && typeof value === 'number') value = Math.max(0, Math.min(def.max ?? 9, Math.round(value)))
      if (def.type === 'prof' && typeof value === 'number') value = [0, 0.5, 1, 2].includes(value) ? value : Math.max(0, Math.min(2, Math.round(value)))
    }
    s.values = { ...s.values, [k]: value as number | string | boolean }
    return s
  }
  if (key.startsWith('overrides.')) {
    const k = key.slice(10)
    if (!/^[a-z_][a-z0-9_]*$/.test(k)) bad('not a value name.')
    if (value === null) {
      const { [k]: _gone, ...rest } = s.overrides
      s.overrides = rest
      return s
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) bad('give a number, or null to go back to the calculated one.')
    s.overrides = { ...s.overrides, [k]: Math.round(value as number) }
    return s
  }
  if (key === 'shown' || key === 'kind' || key === 'layout') {
    ;(s as Record<string, unknown>)[key] = value
    return s
  }
  return bad('unknown key. Use name, subtitle, notes, concentration, conditions, hp.current/max/temp, values.<name> or overrides.<name>.')
}

const ITEM_SCHEMAS = {
  resources: ResourceSchema,
  actions: ActionSchema,
  spells: SpellSchema,
  features: FeatureSchema,
  inventory: ItemSchema
} as const

/** Add, change or remove one list item. Items are matched by id or name. */
export function listOp(sheet: Sheet, list: ListName, op: 'add' | 'update' | 'remove', ref: string | undefined, item: Record<string, unknown> = {}): Sheet {
  if (!(LISTS as readonly string[]).includes(list)) throw new SheetError(`There is no list "${list}". Lists: ${LISTS.join(', ')}.`)
  const s = clone(sheet)
  const arr = s[list] as { id: string; name: string }[]
  const schema = ITEM_SCHEMAS[list]
  const label = list === 'inventory' ? 'inventory' : list
  if (op === 'add') {
    const parsed = schema.safeParse(item)
    if (!parsed.success) throw new SheetError(`That ${label} entry has problems: ${parsed.error.issues.map((i) => `${i.path.join('.') || 'entry'}: ${i.message}`).join('; ')}`)
    const it = parsed.data as { id?: string; name: string; auto?: boolean }
    delete it.auto
    let id = it.id ?? slugId(it.name)
    const base = id
    for (let n = 2; arr.some((x) => x.id.toLowerCase() === id.toLowerCase()); n++) id = `${base}-${n}`
    arr.push({ ...it, id })
    return s
  }
  if (!ref) throw new SheetError(`Say which ${label} entry (id or name).`)
  const cur = findIn(arr, ref)
  if (!cur) throw new SheetError(`${sheet.name} has no ${label} entry "${ref}". There: ${arr.map((x) => x.name).join(', ') || 'none'}.`)
  const i = arr.indexOf(cur)
  // Entries the Eidolon's rules write: only the animation and the uses left are free to change.
  if ((cur as { auto?: boolean }).auto && (op === 'remove' || Object.keys(item).some((k) => !['id', 'effect', 'current'].includes(k) && JSON.stringify(item[k]) !== JSON.stringify((cur as Record<string, unknown>)[k]))))
    throw new SheetError(`${cur.name} comes from ${sheet.name}'s form, aspects or bond, so it follows those. Change the aspects or the weapon, or add an entry of your own.`)
  if (op === 'remove') {
    arr.splice(i, 1)
    return s
  }
  const merged = { ...cur, ...item, id: cur.id }
  for (const [k, v] of Object.entries(merged)) if (v === null) delete (merged as Record<string, unknown>)[k]
  const parsed = schema.safeParse(merged)
  if (!parsed.success) throw new SheetError(`That change has problems: ${parsed.error.issues.map((x) => `${x.path.join('.') || 'entry'}: ${x.message}`).join('; ')}`)
  arr[i] = { ...(parsed.data as { name: string }), id: cur.id }
  return s
}

// ---------------------------------------------------------------- differences and Undo

export interface Patch {
  path: string
  before: unknown
  after: unknown
  /** Position in its list, for list items. */
  index?: number
}

function leaves(s: Sheet): Map<string, { v: unknown; i?: number }> {
  const m = new Map<string, { v: unknown; i?: number }>()
  for (const k of ['name', 'subtitle', 'portrait', 'tokenLook', 'loadout', 'loadouts', 'kind', 'layout', 'shown', 'notes', 'gmNotes', 'tactics', 'defences', 'concentration', 'classes', 'tweaks', 'eidolon'] as const) {
    if (s[k] !== undefined && s[k] !== null) m.set(k, { v: s[k] })
  }
  m.set('conditions', { v: s.conditions })
  m.set('hp.current', { v: s.hp.current })
  m.set('hp.max', { v: s.hp.max })
  m.set('hp.temp', { v: s.hp.temp })
  for (const [k, v] of Object.entries(s.values)) m.set(`values.${k}`, { v })
  for (const [k, v] of Object.entries(s.overrides)) m.set(`overrides.${k}`, { v })
  for (const l of LISTS) (s[l] as { id: string }[]).forEach((x, i) => m.set(`${l}#${x.id}`, { v: x, i }))
  return m
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export function diffSheets(before: Sheet, after: Sheet): Patch[] {
  const a = leaves(before)
  const b = leaves(after)
  const out: Patch[] = []
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(k)
    const y = b.get(k)
    if (same(x?.v, y?.v)) continue
    out.push({ path: k, before: x?.v, after: y?.v, index: x?.i ?? y?.i })
  }
  return out
}

/** Put the `side` values of these patches into a sheet (Undo uses "before"). */
export function applyPatches(sheet: Sheet, patches: Patch[], side: 'before' | 'after'): Sheet {
  const s = clone(sheet) as Sheet & Record<string, unknown>
  for (const p of patches) {
    const v = clone(p[side])
    const hash = p.path.indexOf('#')
    if (hash > 0) {
      const list = p.path.slice(0, hash) as ListName
      const id = p.path.slice(hash + 1)
      const arr = s[list] as { id: string }[]
      const at = arr.findIndex((x) => x.id === id)
      if (v === undefined) {
        if (at >= 0) arr.splice(at, 1)
      } else if (at >= 0) arr[at] = v as { id: string }
      else arr.splice(Math.min(p.index ?? arr.length, arr.length), 0, v as { id: string })
      continue
    }
    const dot = p.path.indexOf('.')
    if (dot > 0) {
      const top = p.path.slice(0, dot) as 'hp' | 'values' | 'overrides'
      const k = p.path.slice(dot + 1)
      const obj = { ...(s[top] as Record<string, unknown>) }
      if (v === undefined) delete obj[k]
      else obj[k] = v
      ;(s as Record<string, unknown>)[top] = obj
      continue
    }
    if (v === undefined) delete s[p.path]
    else s[p.path] = v
  }
  return s
}

function itemLabel(list: ListName, x: Record<string, unknown> | undefined): string {
  if (!x) return '?'
  const name = String(x.name ?? '?')
  if (list === 'inventory' && typeof x.qty === 'number' && x.qty !== 1) return `${name} ×${x.qty}`
  return name
}

const LIST_WORD: Record<ListName, string> = {
  resources: 'resources',
  actions: 'attacks',
  spells: 'spells',
  features: 'features',
  inventory: 'inventory'
}

const spaced = (id: string): string => id.replace(/-/g, ' ')

/** Changes to an Eidolon's set-up in words (its numbers are listed by themselves). */
function describeEidolon(b: EidolonRecord | undefined, a: EidolonRecord | undefined): string[] {
  if (!a || !b) return [a ? 'set up as an Eidolon' : 'no longer an Eidolon']
  const out: string[] = []
  const show = (t: EidolonRecord['aspects'][number]): string => `${spaced(t.id)}${t.rank > 1 ? ` ×${t.rank}` : ''}${t.choices?.some(Boolean) ? ` (${t.choices.filter(Boolean).join(', ').replace(/_/g, ' ')})` : ''}`
  const was = b.aspects.map(show)
  const now = a.aspects.map(show)
  const add = now.filter((x) => !was.includes(x))
  const gone = was.filter((x) => !now.includes(x))
  if (add.length) out.push(`aspects added: ${add.join(', ')}`)
  if (gone.length) out.push(`aspects removed: ${gone.join(', ')}`)
  if (a.form !== b.form) out.push(`form ${spaced(b.form)} → ${spaced(a.form)}`)
  if (a.weapon !== b.weapon) out.push(`weapon ${b.weapon ?? 'none'} → ${a.weapon ?? 'none'}`)
  if (!!a.shield !== !!b.shield) out.push(a.shield ? 'takes up a Shield' : 'puts its Shield away')
  if (a.unlocked && !b.unlocked) out.push('its aspects can be changed')
  return out
}

/** The changes in words, for the GM's event list and the table log. */
export function describePatches(patches: Patch[], sys: SystemSheet | null, opts: { includeGmNotes?: boolean } = {}): string[] {
  const out: string[] = []
  for (const p of patches) {
    const hash = p.path.indexOf('#')
    if (hash > 0) {
      const list = p.path.slice(0, hash) as ListName
      const b = p.before as Record<string, unknown> | undefined
      const a = p.after as Record<string, unknown> | undefined
      // What the Eidolon's rules write follows its aspects, which are told in their own words.
      if ((a ?? b)?.auto && (list !== 'resources' || !a || !b)) continue
      if (!b) out.push(`added ${itemLabel(list, a)} to ${LIST_WORD[list]}`)
      else if (!a) out.push(`removed ${itemLabel(list, b)} from ${LIST_WORD[list]}`)
      else if (list === 'resources' && (b.current !== a.current || b.max !== a.max) && b.name === a.name) {
        out.push(`${a.name} ${b.current}/${b.max} → ${a.current}/${a.max}`)
      } else if (list === 'inventory' && b.qty !== a.qty && b.name === a.name) {
        out.push(`${a.name} ×${b.qty} → ×${a.qty}`)
      } else if (list === 'spells' && b.prepared !== a.prepared && b.name === a.name) {
        out.push(`${a.prepared ? 'prepared' : 'unprepared'} ${a.name}`)
      } else if (list === 'inventory' && b.equipped !== a.equipped && b.name === a.name) {
        out.push(`${a.equipped ? 'equipped' : 'unequipped'} ${a.name}`)
      } else if (list === 'inventory' && b.category !== a.category && b.name === a.name) {
        out.push(a.category ? `filed ${a.name} under ${categoryLabel(String(a.category))}` : `put ${a.name} back under its usual heading`)
      } else out.push(`changed ${itemLabel(list, a)} in ${LIST_WORD[list]}`)
      continue
    }
    if (p.path === 'gmNotes') {
      if (opts.includeGmNotes) out.push('changed the GM notes')
      continue
    }
    if (p.path === 'tactics' || p.path === 'defences') {
      if (opts.includeGmNotes) out.push(p.path === 'tactics' ? 'changed the tactics note' : `defences: ${(p.after as string | undefined) ?? 'not known'}`)
      continue
    }
    if (p.path === 'conditions') {
      const b = (p.before as string[]) ?? []
      const a = (p.after as string[]) ?? []
      const add = a.filter((c) => !b.includes(c))
      const rm = b.filter((c) => !a.includes(c))
      if (add.length) out.push(`now ${add.join(', ')}`)
      if (rm.length) out.push(`no longer ${rm.join(', ')}`)
      continue
    }
    if (p.path === 'concentration') {
      out.push(p.after ? `concentrating on ${p.after}` : `stopped concentrating${p.before ? ` on ${p.before}` : ''}`)
      continue
    }
    if (p.path === 'loadout') {
      out.push(p.after ? `now in hand: ${spaced(String(p.after))}` : 'holds the usual weapon')
      continue
    }
    if (p.path === 'loadouts') {
      out.push('changed the weapon pictures')
      continue
    }
    if (p.path === 'notes') {
      out.push('edited the notes')
      continue
    }
    if (p.path === 'classes') {
      const fmt = (v: unknown): string =>
        Array.isArray(v) && v.length ? (v as { name: string; level: number; subclassName?: string }[]).map((c) => `${c.name}${c.subclassName ? ` (${c.subclassName})` : ''} ${c.level}`).join(' / ') : '(not set)'
      out.push(`classes ${fmt(p.before)} → ${fmt(p.after)}`)
      continue
    }
    if (p.path === 'tweaks') {
      out.push('changed the house rules for levelling up')
      continue
    }
    if (p.path === 'eidolon') {
      out.push(...describeEidolon(p.before as EidolonRecord | undefined, p.after as EidolonRecord | undefined))
      continue
    }
    if (p.path === 'shown') {
      out.push(p.after === false ? 'hidden from the player' : 'shown to the player')
      continue
    }
    if (p.path.startsWith('hp.')) {
      const w = { 'hp.current': 'HP', 'hp.max': 'max HP', 'hp.temp': 'temp HP' }[p.path]
      out.push(`${w} ${p.before ?? 0} → ${p.after ?? 0}`)
      continue
    }
    if (p.path.startsWith('values.')) {
      const k = p.path.slice(7)
      const label = sys ? labelFor(k, sys) : k
      const fmt = (v: unknown): string => (v === undefined ? '(blank)' : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v))
      const def = sys?.fields[k]
      if (def?.type === 'rank') {
        const word = (v: unknown): string => (RANK_NAMES[Number(v ?? 0)] ?? String(v)).toLowerCase()
        out.push(`${label.replace(/ (proficiency|rank)$/, '')}: ${word(p.before)} → ${word(p.after)}`)
      } else if (def?.type === 'prof') {
        const word = (v: unknown): string => (v === 2 ? 'expertise' : v === 1 ? 'proficient' : v === 0.5 ? 'half proficient' : 'not proficient')
        out.push(`${label.replace(/ proficiency$/, '')}: ${word(p.before)} → ${word(p.after)}`)
      } else out.push(`${label} ${fmt(p.before)} → ${fmt(p.after)}`)
      continue
    }
    if (p.path.startsWith('overrides.')) {
      const k = p.path.slice(10)
      const label = sys ? labelFor(k, sys) : k
      out.push(p.after === undefined ? `${label} back to the calculated value` : `${label} set by hand to ${p.after}`)
      continue
    }
    out.push(`${p.path} ${String(p.before ?? '(none)')} → ${String(p.after ?? '(none)')}`)
  }
  return out
}

/** Keys the window should highlight for these changes. */
export function highlightKeys(patches: Patch[]): string[] {
  const keys = new Set<string>()
  for (const p of patches) {
    const hash = p.path.indexOf('#')
    if (hash > 0) keys.add(`${p.path.slice(0, hash)}:${p.path.slice(hash + 1)}`)
    else if (p.path.startsWith('hp.')) keys.add('hp')
    else if (p.path.startsWith('values.') || p.path.startsWith('overrides.')) keys.add(`value:${p.path.slice(p.path.indexOf('.') + 1)}`)
    else keys.add(p.path)
  }
  return [...keys]
}
