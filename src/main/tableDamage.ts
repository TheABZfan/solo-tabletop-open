import { ABILITY_NAMES, type Ability } from '../shared/statuses'
import { conditionValue, degreeOfSuccess, type Degree } from '../shared/gameSystems'
import { passes } from '../shared/houseRules'
import { damageKey } from '../shared/diceLook'
import { parseDamage, critTraits, parseDefences, settle, unclear, type Defence, type DicePart } from '../shared/defences'
import type { Token } from '../shared/scene'
import type { Join } from '../shared/stage'
import { critDice, findNamedRoll, rollSpec, withMode } from '../shared/sheetRolls'
import { playerRuns } from '../shared/sheet'
import { sideOfFacts } from '../shared/spriteRules'
import { critStyle, houseRule, naturalsCount } from './houseRules'
import { rageShields, rerollsOnes, saveSkill, softens, statusOn } from './attackSkills'
import { defenceHints, defencesOf, keepDefences, readDefences } from './defences'
import { TableError } from './jsonStore'
import type { DamageInput } from './spellShapes'
import { luckyRoll, plus, stageRolls } from './stageDice'
import { runStep } from './steps'
import type { Table } from './table'
import { statusList } from './tableStatuses'
import { sightLine, tokenSpot, type Spot } from './tableCover'

// Damage the app works out itself: the dice, a critical, saves for half, what the target resists, and its HP. What it
// can't tell it asks the GM before anything is shown.

/** The app needs the GM's word first. The steps after it wait. */
export class HeldError extends TableError {}

/** Its conditions; whoever is at 0 HP lies unconscious, also when nobody has written it down. */
export const conditionsOf = (t: Table, tok: Token): string[] => {
  const { conditions, hp } = t.tokenState(tok)
  return hp && hp.max > 0 && hp.current <= 0 && !has(conditions, 'unconscious') ? [...conditions, 'Unconscious'] : conditions
}

const BOON = { attack: /(?:^|[.;,] )([+-]\d+(?:d\d+)?) to attack rolls(?: and saving throws)?(?=$|[.;,])/i, save: /(?:^|[.;,] )([+-]\d+(?:d\d+)?) to (?:attack rolls and )?(?:saving throws|saves)(?=$|[.;,])/i }

/** What running spells add to every attack or save of this creature (Bless +1d4, Bane -1d4), each spell once. */
export function boons(t: Table, tok: Token, what: 'attack' | 'save'): { name: string; dice: string }[] {
  const out = new Map<string, string>()
  for (const s of statusList(t)) {
    const dice = BOON[what].exec(s.effect ?? '')?.[1]
    if (dice && s.targets.some((x) => x.token === tok.id || (!!x.sheet && x.sheet.toLowerCase() === tok.sheet?.toLowerCase()))) out.set(s.name, dice)
  }
  return [...out].map(([name, dice]) => ({ name, dice }))
}

/** Is this spell counted by the app itself, so the GM needn't weigh it? */
export const isBoon = (effect: string | undefined): boolean => BOON.attack.test(effect ?? '')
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
export const newFight = (t: Table): void => {
  asked.delete(t)
  pastSaid.delete(t)
}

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

/** What strikes: whose, and which weapon or spell. */
export interface Striker {
  by: Token
  name: string
}
/** What the GM said a weapon gets past, for the rest of the fight. */
const pastSaid = new WeakMap<Table, Map<string, string[]>>()
/** A spell on the wielder that may change what the weapon is (Magic Weapon): then the old answer is about something else. */
const ON_WEAPON = /\b(?:weapons?|magical|silver\w*|cold iron|adamantine|blades?|holy|ghost touch)\b/i

/** The question an answer belongs to: this weapon as it is now, this damage, against these exceptions. */
function pastKey(t: Table, who: Striker, parts: DicePart[], defs: Defence[]): string | null {
  const but = defs.filter((d) => d.except).map((d) => `${d.kind} ${d.type} but ${d.except}`).sort()
  if (!but.length) return null
  const on = statusList(t).filter((s) => ON_WEAPON.test(`${s.name} ${s.effect ?? ''}`) && s.targets.some((x) => x.token === who.by.id || (!!x.sheet && x.sheet.toLowerCase() === who.by.sheet?.toLowerCase()))).map((s) => s.id)
  return JSON.stringify([who.by.id, who.name.trim().toLowerCase(), [...new Set(parts.map((p) => p.type ?? ''))].sort(), but, on.sort()])
}

/** What this weapon gets past: as the GM says now (kept for the fight), or as they said before. Undefined: they never did. */
export function getsPast(t: Table, tok: Token, parts: DicePart[], who: Striker | undefined, said: string[] | undefined, defs = defencesOf(t, tok) ?? []): string[] | undefined {
  const key = who ? pastKey(t, who, parts, defs) : null
  if (!key) return said
  const kept = pastSaid.get(t) ?? new Map<string, string[]>()
  pastSaid.set(t, kept)
  if (said) kept.set(key, said)
  return said ?? kept.get(key)
}

/** Questions about the target's side of a sum, for these kinds of damage. `only`: the answer given is about this one. */
export function targetQuestions(t: Table, tok: Token, parts: DicePart[], a: { defences?: string; gets_past?: string[] }, only = true, tags: string[] = [], who?: Striker): string[] {
  const out: string[] = []
  if (!t.tokenState(tok).hp?.max) out.push(`${tok.name} has no HP: set it with update_token hp, or link a sheet.`)
  if (!parts.length) return out
  const kept = defencesOf(t, tok)
  const said = a.defences !== undefined ? parseDefences(readDefences(a.defences)) : null
  const defs = said && (only || !kept) ? said : kept
  if (!defs) return [...out, `What does ${tok.name} resist${defenceHints(t.linkedSheet(tok))}? Check its stat block and give defences, "none" if nothing${only ? '' : ' (when they differ: update_token defences for each)'}; it is kept from then on.`]
  const past = getsPast(t, tok, parts, who, a.gets_past, defs)
  const q = unclear(parts.map((p) => p.type), defs, [...tags, ...(past ?? [])], past !== undefined)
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

/**
 * The dice as they are thrown: a critical doubles them the way this side's rule says. `hero`: a weapon of the party's,
 * whose deadly dice grow with it. `whole`: the target is immune to critical hits, so nothing doubles; what the weapon
 * does on one (deadly, fatal) still counts.
 */
export function critParts(t: Table, parts: DicePart[], side: 'party' | 'enemy', notes = '', o: { hero?: boolean; whole?: boolean } = {}): DicePart[] {
  const pf = t.family() === 'pf2e'
  const twice = (dice: string, how = critStyle(t, side)): string => {
    if (o.whole) return dice
    const n = flat(dice)
    return n === null ? critDice(dice, how) : pf ? `${n * 2}` : dice
  }
  return parts.map((p, i) => {
    // 2e doubles lasting damage as well.
    if (p.persistent) return pf ? { ...p, dice: twice(p.dice, { doubleAll: true }) } : p
    const x = i === 0 && pf ? critTraits(notes, p.dice, o.hero) : { dice: p.dice, more: undefined }
    return { ...p, dice: `${twice(x.dice)}${x.more ? `+${x.more}` : ''}` }
  })
}

/** What an attack is mostly about, for its d20's look: the fire of a burning sword before its steel. */
export const flavour = (parts: DicePart[]): string | undefined => (parts.find((p) => p.type && damageKey(p.type) !== 'weapon') ?? parts[0])?.type

export type Rolled = DicePart & { amount: number }

/** Roll every kind of damage in one throw. Lasting damage (persistent) is left for the GM. `twice`: the weapon's own dice are thrown twice and the better throw counts (Savage Attacker). */
export async function rollDamage(t: Table, parts: DicePart[], reason: string, secret: boolean, twice = false): Promise<{ rolled: Rolled[]; text: string }> {
  const now = parts.filter((p) => !p.persistent)
  const dice = now.filter((p) => flat(p.dice) === null)
  const throws = dice.map((p, i) => ({ formula: p.dice, reason: i ? (p.from ?? `${p.type ?? 'more'} damage`) : `${reason}${p.type ? ` (${p.type})` : ''}`, damage: p.type }))
  const got = dice.length ? await stageRolls(t, twice ? [...throws, { ...throws[0], reason: 'Savage Attacker: the better one counts' }] : throws, secret) : []
  if (twice && got.length > dice.length && got[dice.length].total > got[0].total) got[0] = got[dice.length]
  const rolled = now.map((p) => ({ ...p, amount: Math.max(0, flat(p.dice) ?? got[dice.indexOf(p)].total) }))
  return { rolled, text: now.map((p, i) => `${flat(p.dice) === null ? got[dice.indexOf(p)].breakdown : rolled[i].amount}${p.type ? ` ${p.type}` : ''}${p.from ? ` (${p.from})` : ''}`).join(' and ') }
}

/** Lasting damage and what else the GM still has to put on. */
export const lasting = (parts: DicePart[], name: string, part = 1): string =>
  parts
    .filter((p) => p.persistent && part > 0)
    .map((p) => ` ${name} also takes ${part > 1 ? critDice(p.dice, { doubleAll: true }) : p.dice} persistent ${p.type ?? ''} damage${part < 1 ? ', halved each time (its save)' : ''}: put the condition on.`)
    .join('')

// ---------------------------------------------------------------- landing

/**
 * The damage lands on one creature: resistances first, then its HP. `part`: 0.5 after a save, 2 on a critical failure.
 * `attack`: it comes from an attack that hit. `pierce`: resistances the attacker ignores.
 */
export async function land(t: Table, target: Token, rolled: Rolled[], opts: { part?: number; tags?: string[]; join?: Join; cleave?: boolean; attack?: boolean; pierce?: string[] } = {}): Promise<string> {
  const tok = t.scenes.findToken(target.id)
  const before = t.tokenState(tok).hp
  const k = opts.part ?? 1
  // 5e: a petrified creature resists all damage.
  const stone = t.family() !== 'pf2e' && has(conditionsOf(t, tok), 'petrified') ? parseDefences('resist all; immune poison') : []
  const defs = [...(defencesOf(t, tok) ?? []), ...stone, ...(rageShields(t, tok) ? ['bludgeoning', 'piercing', 'slashing'].map((type) => ({ kind: 'resist' as const, type })) : [])]
  const s = settle(rolled.map((r) => ({ ...r, amount: Math.floor(r.amount * k) })), defs, t.family(), opts.tags, { pierce: opts.pierce, less: opts.attack ? softens(t, tok) : null })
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

/** What cover from where the danger comes adds to a Dexterity save (2e: Reflex; a creature in the way is only lesser cover there, and adds nothing). */
export function coverOnSave(t: Table, origin: Spot, tok: Token, save: string): number {
  if (!/^(Dex|Ref)/.test(save) || origin.token?.id === tok.id) return 0
  const line = sightLine(t, origin, tokenSpot(tok))
  if (line.cover !== 'half' && line.cover !== 'three-quarters') return 0
  if (t.family() === 'pf2e') return line.cover === 'three-quarters' ? 4 : line.behind.length ? 0 : 2
  return line.cover === 'three-quarters' ? 5 : 2
}

/**
 * A creature's saving throw, rolled by the app from its sheet (or the bonus given), with what its conditions do to it.
 * `origin`: where the danger comes from, for cover. `magic`: it is a spell.
 */
export async function rollSave(t: Table, tok: Token, save: string, dc: number, against: string, bonus?: number, o: { origin?: Spot; magic?: boolean } = {}): Promise<{ ok: boolean; degree: Degree; text: string }> {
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
  const skill = saveSkill(t, tok, save, !!o.magic)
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
    const worse = [...(save === 'Dexterity' && has(cond, 'restrained') ? ['restrained'] : [])]
    const better = [...skill.edge, ...(save === 'Dexterity' && (has(cond, 'dodging') || statusOn(t, tok, /^(?:dodge|dodging|patient defense)\b/i)) ? ['dodging'] : [])]
    if (worse.length !== better.length && (!worse.length || !better.length)) formula = withMode(formula, worse.length ? 'disadvantage' : 'advantage')
    notes.push(...worse, ...better)
    const tired = Number(sheet?.values.exhaustion ?? 0) * 2
    if (tired) notes.push(`exhaustion -${tired}`)
    formula += plus(-tired)
  }
  const cover = o.origin ? coverOnSave(t, o.origin, tok, save) : 0
  if (cover) {
    formula += plus(cover)
    notes.push(`cover +${cover}`)
  }
  for (const b of boons(t, tok, 'save')) {
    formula += b.dice
    notes.push(`${b.name} ${b.dice}`)
  }
  const reason = `${tok.name}: ${save} save against ${against}${notes.length ? ` (${notes.join(', ')})` : ''}`
  const r = await luckyRoll(t, formula, reason, tok.hidden, undefined, rerollsOnes(t, sheet))
  const rolled = degreeOfSuccess(r.total, dc, r.nat ?? undefined)
  const lifted = skill.better !== '' && rolled === 'success'
  const degree = lifted ? 'critical success' : rolled
  const ok = pf ? degree === 'success' || degree === 'critical success' : passes(r.total, dc, r.nat, naturalsCount(t))
  return { ok, degree, text: `${reason}: ${r.breakdown} vs DC ${dc}, ${pf ? `a ${degree}${lifted ? ` (${skill.better})` : ''}` : ok ? 'saved' : 'failed'}.` }
}

/** How much of the damage is left after the save. `evasion`: 5e's, nothing on a success and half on a failure. */
export function saveShare(pf: boolean, o: { saved?: boolean; degree?: Degree }, onSave: 'half' | 'none' = 'half', evasion = false): number {
  const some = onSave === 'half' ? 0.5 : 0
  if (evasion && !pf && some && o.saved !== undefined) return o.saved ? 0 : 0.5
  if (pf && o.degree) return { 'critical success': 0, success: some, failure: 1, 'critical failure': onSave === 'half' ? 2 : 1 }[o.degree]
  return o.saved ? some : 1
}

/** Can the app roll this save, or must the GM give the bonus? Asked before anything is spent or shown. */
export function saveBonusQuestion(t: Table, tok: Token, save: string, bonus?: number): string[] {
  if (bonus !== undefined || playersPc(t, tok)) return []
  const sheet = t.linkedSheet(tok)
  try {
    if (sheet && t.sheets.system) {
      findNamedRoll(sheet, t.sheets.system, t.family() === 'pf2e' ? save : `${save} save`)
      return []
    }
  } catch {
    // Not on this sheet.
  }
  return [`${tok.name} has no ${save} save on a sheet: give save_bonus.`]
}

/** Features that change a save and that the app can't settle: asked about once. `magic`: against a spell, where Magic Resistance counts by itself. */
export function saveQuestions(t: Table, tok: Token, magic = false): string[] {
  const sheet = t.linkedSheet(tok)
  const found = (sheet?.features ?? []).filter((f) => /legendary resistance/i.test(f.name) || (/magic resistance/i.test(f.name) && !(magic && t.family() !== 'pf2e'))).map((f) => f.name)
  return sheet && found.length && firstTime(t, `save:${sheet.id}:${found.join()}`) ? [`${tok.name} has ${found.join(', ')}: if it matters, roll that save yourself and give ${t.family() === 'pf2e' ? 'degree' : 'saved'}. Else send it again as it is.`] : []
}

export const pick = <T>(v: T | (T | null)[] | undefined, i: number): T | undefined => (Array.isArray(v) ? v[i] : v) ?? undefined

const strikerOf = (t: Table, a: DamageInput): Striker | undefined => (a.by ? { by: t.scenes.findToken(a.by), name: a.what } : undefined)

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
    q.push(...targetQuestions(t, tok, parts, a, a.targets.length === 1, [], strikerOf(t, a)))
    const known = pick(a.saved, i) !== undefined || pick(a.degree, i) !== undefined
    if (!save || known) continue
    if (playersPc(t, tok)) q.push(`${tok.name} is ${t.playerName}'s: ask them for a ${save} save first (ask_roll), then give ${t.family() === 'pf2e' ? 'degree' : 'saved'} with their result in its place and null for the others.`)
    else if (a.save_dc === undefined) q.push('Give save_dc.')
    else q.push(...saveBonusQuestion(t, tok, save, a.save_bonus), ...saveQuestions(t, tok))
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
    shares.push(saveShare(pf, o, a.on_save, !!save && saveSkill(t, tok, save, false).evasion))
  }
  const { rolled, text } = await rollDamage(t, parts, a.what, !!by?.hidden)
  lines.push(`${a.what}: ${text}.`)
  const hit = targets.map((tok, i) => ({ tok, part: shares[i] })).filter((x) => x.part > 0)
  for (const x of targets.filter((_x, i) => shares[i] === 0)) lines.push(`${x.name} takes none of it.`)
  for (const [i, x] of hit.entries()) lines.push(`${await land(t, x.tok, rolled, { part: x.part, tags: getsPast(t, x.tok, parts, strikerOf(t, a), a.gets_past), join: i < hit.length - 1 ? 'blow' : undefined })}${lasting(parts, x.tok.name, x.part)}`)
  return lines.join(' ')
}
