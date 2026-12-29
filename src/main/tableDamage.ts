import { ABILITY_NAMES, type Ability } from '../shared/statuses'
import { conditionValue, degreeOfSuccess, type Degree } from '../shared/gameSystems'
import { passes } from '../shared/houseRules'
import { damageKey } from '../shared/diceLook'
import { parseDamage, critTraits, parseDefences, settle, unclear, type DicePart } from '../shared/defences'
import type { Token } from '../shared/scene'
import type { Join } from '../shared/stage'
import { critDice, findNamedRoll, rollSpec, withMode } from '../shared/sheetRolls'
import { playerRuns } from '../shared/sheet'
import { sideOfFacts } from '../shared/spriteRules'
import { critStyle, houseRule, naturalsCount } from './houseRules'
import { defenceHints, defencesOf, keepDefences, readDefences } from './defences'
import { TableError } from './jsonStore'
import type { DamageInput } from './spellShapes'
import { plus, stageRoll, stageRolls } from './stageDice'
import { runStep } from './steps'
import type { Table } from './table'

// Damage the app works out itself: the dice, a critical, saves for half, what the target resists, and its HP. What it
// can't tell it asks the GM before anything is shown.

/** The app needs the GM's word first. The steps after it wait. */
export class HeldError extends TableError {}

export const conditionsOf = (t: Table, tok: Token): string[] => t.tokenState(tok).conditions
export const has = (list: string[], ...names: string[]): boolean => list.some((c) => names.includes(c.toLowerCase().replace(/\s+\d+$/, '')))
export const party = (t: Table, tok: Token): 'party' | 'enemy' => (sideOfFacts(t.spriteFacts(tok.id)) === 'enemy' ? 'enemy' : 'party')
export const playersOwn = (t: Table, tok: Token): boolean => {
  const sheet = t.linkedSheet(tok)
  return tok.owner === 'player' && !!sheet && playerRuns(sheet)
}

/** Their own character, whose saves they roll themselves. */
export const playersPc = (t: Table, tok: Token): boolean => tok.owner === 'player' && t.linkedSheet(tok)?.kind === 'pc'

// ---------------------------------------------------------------- what the GM must say first

/** What the app was told in this fight already: situational things are asked about once. */
const asked = new WeakMap<Table, Set<string>>()
export const newFight = (t: Table): void => void asked.delete(t)

/** Was `firstTime` called with this key in this fight? */
export const already = (t: Table, key: string): boolean => !!asked.get(t)?.has(key)

/** True the first time only. */
export function firstTime(t: Table, key: string): boolean {
  const set = asked.get(t) ?? new Set<string>()
  asked.set(t, set)
  if (set.has(key)) return false
  set.add(key)
  return true
}

/** Questions about the target's side of a sum, for these kinds of damage. `only`: the answer given is about this one. */
export function targetQuestions(t: Table, tok: Token, parts: DicePart[], a: { defences?: string; gets_past?: string[] }, only = true, tags: string[] = []): string[] {
  const out: string[] = []
  if (!t.tokenState(tok).hp?.max) out.push(`${tok.name} has no HP: set it with update_token hp, or link a sheet.`)
  if (!parts.length) return out
  const kept = defencesOf(t, tok)
  const said = a.defences !== undefined ? parseDefences(readDefences(a.defences)) : null
  const defs = said && (only || !kept) ? said : kept
  if (!defs) return [...out, `What does ${tok.name} resist${defenceHints(t.linkedSheet(tok))}? Check its stat block and give defences, "none" if nothing${only ? '' : ' (when they differ: update_token defences for each)'}; it is kept from then on.`]
  const q = unclear(parts.map((p) => p.type), defs, [...tags, ...(a.gets_past ?? [])], a.gets_past !== undefined)
  if (q) out.push(`For ${tok.name}, say ${q}${q.startsWith('what') ? ': write it in damage ("1d8+3 fire")' : ': gets_past ["silver"], or [] if nothing special'}.`)
  return out
}

/** Keep the GM's answer about what these resist. */
export async function keepAnswer(t: Table, targets: Token[], defences: string | undefined): Promise<void> {
  if (defences === undefined) return
  for (const tok of targets) if (targets.length === 1 || !defencesOf(t, t.scenes.findToken(tok.id))) await keepDefences(t, tok, defences)
}

export function ask(questions: string[]): void {
  if (questions.length) throw new HeldError(`the app needs you first. ${questions.join(' ')} Nothing of it was shown.`)
}

// ---------------------------------------------------------------- dice

/** A plain number ("28", "3+2"), or null when there are dice to throw. */
const flat = (dice: string): number | null => (/d/i.test(dice) ? null : (dice.replace(/\s/g, '').match(/[+-]?\d+/g) ?? []).reduce((n, x) => n + Number(x), 0))

/** The dice as they are thrown: a critical doubles them the way this side's rule says. */
export function critParts(t: Table, parts: DicePart[], side: 'party' | 'enemy', notes = ''): DicePart[] {
  return parts.map((p, i) => {
    if (p.persistent) return p
    const x = i === 0 && t.family() === 'pf2e' ? critTraits(notes, p.dice) : { dice: p.dice, more: undefined }
    return { ...p, dice: `${critDice(x.dice, critStyle(t, side))}${x.more ? `+${x.more}` : ''}` }
  })
}

/** What an attack is mostly about, for its d20's look: the fire of a burning sword before its steel. */
export const flavour = (parts: DicePart[]): string | undefined => (parts.find((p) => p.type && damageKey(p.type) !== 'weapon') ?? parts[0])?.type

export type Rolled = DicePart & { amount: number }

/** Roll every kind of damage in one throw. Lasting damage (persistent) is left for the GM. */
export async function rollDamage(t: Table, parts: DicePart[], reason: string, secret: boolean): Promise<{ rolled: Rolled[]; text: string }> {
  const now = parts.filter((p) => !p.persistent)
  const dice = now.filter((p) => flat(p.dice) === null)
  const got = dice.length ? await stageRolls(t, dice.map((p, i) => ({ formula: p.dice, reason: i ? `${p.type ?? 'more'} damage` : `${reason}${p.type ? ` (${p.type})` : ''}`, damage: p.type })), secret) : []
  const rolled = now.map((p) => ({ ...p, amount: Math.max(0, flat(p.dice) ?? got[dice.indexOf(p)].total) }))
  return { rolled, text: now.map((p, i) => `${flat(p.dice) === null ? got[dice.indexOf(p)].breakdown : rolled[i].amount}${p.type ? ` ${p.type}` : ''}`).join(' and ') }
}

/** Lasting damage and what else the GM still has to put on. */
export const lasting = (parts: DicePart[], name: string): string =>
  parts.filter((p) => p.persistent).map((p) => ` ${name} also takes ${p.dice} persistent ${p.type ?? ''} damage: put the condition on.`).join('')

// ---------------------------------------------------------------- landing

/** The damage lands on one creature: resistances first, then its HP. `part`: 0.5 after a save, 2 on a critical failure. */
export async function land(t: Table, target: Token, rolled: Rolled[], opts: { part?: number; tags?: string[]; join?: Join; cleave?: boolean } = {}): Promise<string> {
  const tok = t.scenes.findToken(target.id)
  const before = t.tokenState(tok).hp
  const k = opts.part ?? 1
  const s = settle(rolled.map((r) => ({ ...r, amount: Math.floor(r.amount * k) })), defencesOf(t, tok) ?? [], t.family(), opts.tags)
  const why = s.notes.length ? ` (${tok.name}: ${s.notes.join(', ')})` : ''
  if (!s.total) {
    return t.stage.step(async () => {
      const text = `${tok.name} takes no damage.`
      return t.canSee(tok) ? { result: `${text}${why}`, log: { kind: 'hp', text } } : { result: `${text}${why}`, secret: true }
    }, { join: opts.join })
  }
  const text = await t.stage.step((id) => runStep(t, { type: 'hp', token: tok.id, change: -s.total, ...(s.types.length ? { damage_type: s.types.join(' and ') } : {}) }, id), { join: opts.join })
  const left = before ? s.total - before.current - (before.temp ?? 0) : 0
  const over = opts.cleave && left > 0 && before!.current > 0 && houseRule(t, 'cleave') ? ` Cleave: ${left} damage left over.` : ''
  return `${text}${why}${over}`
}

// ---------------------------------------------------------------- saves

const PF_SAVES: Record<string, string> = { fort: 'Fortitude', con: 'Fortitude', ref: 'Reflex', dex: 'Reflex', wil: 'Will', wis: 'Will' }

/** "dex", "Dexterity save", "Reflex": the save as this game calls it. */
export function saveName(t: Table, word: string): string {
  const k = word.trim().toLowerCase().slice(0, 3)
  const name = t.family() === 'pf2e' ? PF_SAVES[k] : ABILITY_NAMES[k as Ability]
  if (!name) throw new TableError(`There is no save "${word}".`)
  return name
}

/** A creature's saving throw, rolled by the app from its sheet (or the bonus given), with what its conditions do to it. */
export async function rollSave(t: Table, tok: Token, save: string, dc: number, against: string, bonus?: number): Promise<{ ok: boolean; degree: Degree; text: string }> {
  const pf = t.family() === 'pf2e'
  const sheet = t.linkedSheet(tok)
  const sys = t.sheets.system
  if (playersPc(t, tok)) throw new TableError(`${tok.name} is ${t.playerName}'s: ask them to roll their ${save} save, then give ${pf ? 'degree' : 'saved'}.`)
  let formula: string | undefined
  if (sheet && sys) {
    try {
      formula = rollSpec(sheet, sys, findNamedRoll(sheet, sys, pf ? save : `${save} save`)).formula
    } catch {
      // Not on this sheet: the bonus below.
    }
  }
  if (!formula) {
    if (bonus === undefined) throw new TableError(`${tok.name} has no ${save} save on a sheet: give save_bonus (or roll yourself and give ${pf ? 'degree' : 'saved'}).`)
    formula = `1d20${plus(bonus)}`
  }
  const cond = conditionsOf(t, tok)
  const notes: string[] = []
  if (pf) {
    const own = save === 'Reflex' ? 'Clumsy' : save === 'Fortitude' ? 'Drained' : 'Stupefied'
    const worst = Math.max(...['Frightened', 'Sickened', own].map((c) => conditionValue(cond, c)))
    if (worst) notes.push(`conditions -${worst}`)
    formula += plus(-worst)
  } else {
    const body = save === 'Strength' || save === 'Dexterity'
    if (body && has(cond, 'paralyzed', 'petrified', 'stunned', 'unconscious')) {
      return { ok: false, degree: 'failure', text: `${tok.name}: fails the ${save} save by itself (${cond.join(', ')}).` }
    }
    if (save === 'Dexterity' && has(cond, 'restrained')) {
      formula = withMode(formula, 'disadvantage')
      notes.push('restrained')
    }
    const tired = Number(sheet?.values.exhaustion ?? 0) * 2
    if (tired) notes.push(`exhaustion -${tired}`)
    formula += plus(-tired)
  }
  const reason = `${tok.name}: ${save} save against ${against}${notes.length ? ` (${notes.join(', ')})` : ''}`
  const r = await stageRoll(t, formula, reason, tok.hidden)
  const degree = degreeOfSuccess(r.total, dc, r.nat ?? undefined)
  const ok = pf ? degree === 'success' || degree === 'critical success' : passes(r.total, dc, r.nat, naturalsCount(t))
  return { ok, degree, text: `${reason}: ${r.breakdown} vs DC ${dc}, ${pf ? `a ${degree}` : ok ? 'saved' : 'failed'}.` }
}

/** How much of the damage is left after the save. */
export function saveShare(pf: boolean, o: { saved?: boolean; degree?: Degree }, onSave: 'half' | 'none' = 'half'): number {
  const some = onSave === 'half' ? 0.5 : 0
  if (pf && o.degree) return { 'critical success': 0, success: some, failure: 1, 'critical failure': onSave === 'half' ? 2 : 1 }[o.degree]
  return o.saved ? some : 1
}

/** Features that change a save or what it leaves: asked about once. */
export function saveQuestions(t: Table, tok: Token, save: string): string[] {
  const sheet = t.linkedSheet(tok)
  const dodge = /^(Dex|Ref)/i.test(save)
  const found = (sheet?.features ?? []).filter((f) => /magic resistance|legendary resistance/i.test(f.name) || (dodge && /evasion/i.test(f.name))).map((f) => f.name)
  return sheet && found.length && firstTime(t, `save:${sheet.id}:${found.join()}`) ? [`${tok.name} has ${found.join(', ')}: if it matters, roll that save yourself and give ${t.family() === 'pf2e' ? 'degree' : 'saved'}. Else send it again as it is.`] : []
}

export const pick = <T>(v: T | (T | null)[] | undefined, i: number): T | undefined => (Array.isArray(v) ? v[i] : v) ?? undefined

/** The damage step: one roll for everyone in it, with their saves. */
export function checkDamage(t: Table, a: DamageInput): DicePart[] {
  if (!t.scene) throw new TableError('No scene is loaded.')
  const parts = parseDamage(a.damage)
  if (!parts.length) throw new TableError(`There is no damage in "${a.damage}". Write it like "8d6 fire".`)
  if (a.by) t.scenes.findToken(a.by)
  const save = a.save ? saveName(t, a.save) : null
  const q: string[] = []
  for (const [i, ref] of a.targets.entries()) {
    const tok = t.scenes.findToken(ref)
    q.push(...targetQuestions(t, tok, parts, a, a.targets.length === 1))
    const known = pick(a.saved, i) !== undefined || pick(a.degree, i) !== undefined
    if (!save || known) continue
    if (playersPc(t, tok)) q.push(`${tok.name} is ${t.playerName}'s: ask them for a ${save} save first (ask_roll), then give ${t.family() === 'pf2e' ? 'degree' : 'saved'} with their result in its place and null for the others.`)
    else if (a.save_dc === undefined) q.push('Give save_dc.')
    else q.push(...saveQuestions(t, tok, save))
  }
  ask([...new Set(q)])
  return parts
}

export async function runDamage(t: Table, a: DamageInput): Promise<string> {
  const parts = checkDamage(t, a)
  const pf = t.family() === 'pf2e'
  const save = a.save ? saveName(t, a.save) : null
  const targets = a.targets.map((r) => t.scenes.findToken(r))
  const by = a.by ? t.scenes.findToken(a.by) : undefined
  await keepAnswer(t, targets, a.defences)
  const lines: string[] = []
  const shares: number[] = []
  for (const [i, tok] of targets.entries()) {
    let o: { saved?: boolean; degree?: Degree } = { saved: pick(a.saved, i), degree: pick(a.degree, i) }
    if (save && o.saved === undefined && !o.degree) {
      const r = await rollSave(t, tok, save, a.save_dc!, a.what, a.save_bonus)
      o = { saved: r.ok, ...(pf ? { degree: r.degree } : {}) }
      lines.push(r.text)
    }
    shares.push(saveShare(pf, o, a.on_save))
  }
  const { rolled, text } = await rollDamage(t, parts, a.what, !!by?.hidden)
  lines.push(`${a.what}: ${text}.`)
  const hit = targets.map((tok, i) => ({ tok, part: shares[i] })).filter((x) => x.part > 0)
  for (const x of targets.filter((_x, i) => shares[i] === 0)) lines.push(`${x.name} takes none of it.`)
  for (const [i, x] of hit.entries()) lines.push(`${await land(t, x.tok, rolled, { part: x.part, tags: a.gets_past, join: i < hit.length - 1 ? 'blow' : undefined })}${lasting(parts, x.tok.name)}`)
  return lines.join(' ')
}
