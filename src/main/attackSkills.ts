import { diceCount, hasTrait, masteryWith, traitNumber, weaponText, withFloor, type WeaponWords } from '../shared/weaponTraits'
import { conditionValue } from '../shared/gameSystems'
import { damageType, type DicePart } from '../shared/defences'
import { evalFormula, makeCalc, type Action, type Feature, type Sheet } from '../shared/sheet'
import type { Token } from '../shared/scene'
import type { Status, Who } from '../shared/statuses'
import { knows, plainName, type Shot } from './coverSkills'
import { conditionsOf, has, party } from './tableDamage'
import { feetBetween, sightLine, tokenSpot } from './tableCover'
import { statusList } from './tableStatuses'
import type { Table } from './table'

// What feats, class features and weapon traits do to an attack and its damage, read from the sheet. Only what always
// holds or what the map and the running statuses show: a thing somebody chooses to use stays the GM's or the player's to say.

// ---------------------------------------------------------------- finding things on a sheet

const sentences = (f: Feature): string[] => (f.text ?? '').split(/[.;\n]+/)
const words = (f: Feature): string => `${plainName(f.name)}. ${f.text ?? ''}`
/** It lasts one blow, must be paid for, or holds only for some targets. */
const SOMETIMES = /\b(?:bonus action|reaction|until|next|once|spend|expend|charges?|against|while|during|cursed|if)\b/i

const isWho = (w: Who | undefined, tok: Token): boolean => !!w && (w.token === tok.id || (!!w.sheet && w.sheet.toLowerCase() === tok.sheet?.toLowerCase()))
/** A running status of this name on a creature (put there by `by`). */
export const statusOn = (t: Table, tok: Token, name: RegExp, by?: Token): Status | undefined =>
  statusList(t).find((s) => name.test(s.name) && s.targets.some((x) => isWho(x, tok)) && (!by || isWho(s.caster, by)))

const raging = (t: Table, tok: Token): boolean =>
  statusList(t).some((s) => (/^(?:rage|raging)\b/i.test(s.name) || !!s.look?.startsWith('raging')) && s.targets.some((x) => isWho(x, tok))) || conditionsOf(t, tok).some((c) => /^raging$/i.test(c))
const levelOf = (sheet: Sheet | undefined): number | null => {
  const n = Number(sheet?.values.level)
  return Number.isFinite(n) && sheet?.values.level !== undefined ? n : null
}
/** Its level in one class (the whole level when the sheet doesn't tell classes apart). */
const classLevel = (sheet: Sheet, cls: string): number => sheet.classes?.find((c) => new RegExp(cls, 'i').test(JSON.stringify(c)))?.level ?? levelOf(sheet) ?? 1

// ---------------------------------------------------------------- the roll

/** The lowest number on the d20 that is a critical hit when it hits (Improved Critical: 19). */
export function critFrom(t: Table, sheet: Sheet | undefined, shot: Shot, target?: Token): number {
  if (!sheet || t.family() === 'pf2e') return 20
  let from = 20
  const read = (s: string): number => {
    if (!/\bcrit/i.test(s)) return 20
    const m = /\b(1[5-9])\s*(?:[–—-]|or|to)\s*(?:a )?20\b/i.exec(s)
    return m ? Number(m[1]) : 20
  }
  for (const s of (shot.notes ?? '').split(/[.;]+/)) if (!SOMETIMES.test(s)) from = Math.min(from, read(s))
  if (shot.kind === 'weapon') {
    if (knows(sheet, /^improved critical\b/i)) from = Math.min(from, 19)
    if (knows(sheet, /^superior critical\b/i)) from = Math.min(from, 18)
  }
  for (const f of sheet.features) {
    for (const s of sentences(f)) {
      // A Summoner's line on the Eidolon's attacks is about the Eidolon only.
      if (SOMETIMES.test(s) || (!sheet.eidolon && /\b(?:eidolon|companion|familiar|mount|steed)\b/i.test(s))) continue
      if (shot.kind === 'weapon' || /\bspell/i.test(s)) from = Math.min(from, read(s))
    }
  }
  // The Eidolon's Rending Fangs with Lethal Precision: wider against a foe at half its hit points or fewer.
  if (sheet.eidolon && target && shot.kind === 'weapon' && knows(sheet, /^rending fangs/i) && knows(sheet, /^lethal precision/i)) {
    const hp = t.tokenState(target).hp
    if (hp?.max && hp.current <= hp.max / 2) from = Math.min(from, 18)
  }
  return from
}

/** Halflings (5e): a 1 on the d20 is rolled again. */
export const rerollsOnes = (t: Table, sheet: Sheet | undefined): boolean =>
  t.family() !== 'pf2e' && !!sheet?.features.some((f) => /\bhalfling luck\b|^luck$/i.test(plainName(f.name)) || /\b1 on (?:the|a) d20\b[^.]{0,120}\breroll|\breroll[^.]{0,60}\b1s? on (?:the|a) d20\b/i.test(f.text ?? ''))

/** Can somebody still fight beside this one? */
const fit = (t: Table, tok: Token): boolean => (t.tokenState(tok).hp?.current ?? 1) > 0 && !has(conditionsOf(t, tok), 'incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious')

/** A friend of the attacker within 5 ft of the target, able to fight. */
export const friendBeside = (t: Table, by: Token, target: Token): Token | undefined =>
  t.scene?.tokens.find((x) => x.id !== by.id && x.id !== target.id && x.kind !== 'object' && party(t, x) === party(t, by) && party(t, x) !== party(t, target) && fit(t, x) && feetBetween(t, x, target) <= 5)

export interface Leaning {
  good: string[]
  bad: string[]
  /** Statuses that are used up by this attack (Vexed, Sapped). */
  spent: Status[]
}

/** 5e: what its features, its weapon and what was done to the target lend this roll, for and against. */
export function leaning(t: Table, by: Token, target: Token, sheet: Sheet | undefined, w: WeaponWords, kind: Shot['kind'], ranged: boolean): Leaning {
  const out: Leaning = { good: [], bad: [], spent: [] }
  if (t.family() === 'pf2e') return out
  if (knows(sheet, /\bpack tactics\b/i)) {
    const ally = friendBeside(t, by, target)
    if (ally) out.good.push(`Pack Tactics with ${ally.name}`)
  }
  const vexed = statusOn(t, target, /^vexed\b/i, by)
  if (vexed) {
    out.good.push(`${target.name} is vexed`)
    out.spent.push(vexed)
  }
  const sapped = statusOn(t, by, /^sapped\b/i)
  if (sapped) {
    out.bad.push(`${by.name} is sapped`)
    out.spent.push(sapped)
  }
  if (has(conditionsOf(t, target), 'dodging') || statusOn(t, target, /^(?:dodge|dodging|patient defense)\b/i)) if (fit(t, target)) out.bad.push(`${target.name} dodges`)
  if (kind === 'weapon' && sheet && sheet.kind !== 'npc' && hasTrait(w, 'heavy', true)) {
    const need = ranged ? 'dex' : 'str'
    const score = Number(sheet.values[need])
    if (score > 0 && score < 13) out.bad.push(`${w.name} is too heavy for ${need === 'dex' ? 'Dexterity' : 'Strength'} ${score}`)
  }
  return out
}

/** Does something but plain sight show it to this creature, at this distance? `dark`: only darkness is in the way. */
export function sensesPast(t: Table, viewer: Token | null | undefined, feet: number, what: 'dark' | 'fog' | 'invisible'): boolean {
  const sheet = viewer ? t.linkedSheet(viewer) : undefined
  if (!sheet || t.family() === 'pf2e') return false
  const text = [String(sheet.values.senses ?? ''), ...sheet.features.map((f) => `${plainName(f.name)}. ${f.text ?? ''}`)]
  const reach = (re: RegExp): number => Math.max(0, ...text.map((s) => Number(re.exec(s)?.[1] ?? 0)))
  const blind = Math.max(reach(/\bblindsight\b[^.\d]{0,40}(\d+)/i), knows(sheet, /\bblind fighting\b|^skulker\b/i) ? 10 : 0)
  if (blind >= feet) return true
  if (what !== 'fog' && reach(/\btruesight\b[^.\d]{0,40}(\d+)/i) >= feet) return true
  if (what === 'dark') return !!knows(sheet, /\bdevil['’]s sight\b/i) && feet <= 120
  return what === 'invisible' && !!statusOn(t, viewer!, /^see invisib/i)
}

// ---------------------------------------------------------------- 2e's roll

/** The hunted prey of a ranger. */
export const isPrey = (t: Table, by: Token, target: Token): boolean => !!statusOn(t, target, /\bprey\b/i, by)

/** The ranger's edge it chose. A feature that only lists all three says nothing. */
const hasEdge = (sheet: Sheet | undefined, edge: 'flurry' | 'precision'): boolean =>
  !!sheet?.features.some((f) => {
    if (new RegExp(`^${edge}(?: edge)?$`, 'i').test(plainName(f.name))) return true
    return /hunter['’]s edge/i.test(f.name) && new RegExp(`\\b${edge}\\b`, 'i').test(words(f)) && !new RegExp(`\\b(?:outwit|${edge === 'flurry' ? 'precision' : 'flurry'})\\b`, 'i').test(words(f))
  })

/** The multiple attack penalty for the n-th attack after the first: -5 a step, less with a light hand. */
export function penaltyStep(t: Table, by: Token, target: Token | undefined, agile: boolean): { step: number; why: string } {
  const sheet = t.linkedSheet(by)
  if (target && hasEdge(sheet, 'flurry') && isPrey(t, by, target)) return { step: agile ? 2 : 3, why: 'Flurry' }
  if (agile && knows(sheet, /^agile grace\b/i)) return { step: 3, why: 'Agile Grace' }
  return { step: agile ? 4 : 5, why: '' }
}

/** An attack made this turn, for sweep, backswing and forceful. */
interface Strike {
  target: string
  weapon: string
  hit: boolean
}
interface TurnLog {
  key: string
  strikes: Strike[]
  used: Set<string>
}
const turns = new WeakMap<Table, TurnLog>()

/** What was done this turn. Outside a fight every attack stands alone. */
function thisTurn(t: Table): TurnLog {
  const c = t.combat.current
  const e = c?.active ? c.entries[c.turn] : undefined
  const key = c && e ? `${c.round}:${e.id}` : ''
  const now = turns.get(t)
  if (key && now?.key === key) return now
  const fresh = { key, strikes: [], used: new Set<string>() }
  turns.set(t, fresh)
  return fresh
}
export const newTurns = (t: Table): void => void turns.delete(t)

const onOwnTurn = (t: Table, by: Token): boolean => {
  const c = t.combat.current
  return !!c?.active && c.entries[c.turn]?.tokenId === by.id
}

export function rememberStrike(t: Table, by: Token, target: Token, weapon: string, hit: boolean): void {
  thisTurn(t).strikes.push({ target: target.id, weapon: `${by.id}:${weapon.toLowerCase()}`, hit })
}
/** The attacks it has made on this creature this turn, by the weapon's name (lower case). */
export const struckWith = (t: Table, by: Token, target: Token): string[] =>
  thisTurn(t).strikes.filter((s) => s.target === target.id && s.weapon.startsWith(`${by.id}:`)).map((s) => s.weapon.slice(by.id.length + 1))
const strikesWith = (t: Table, by: Token, weapon: string): Strike[] => (onOwnTurn(t, by) ? thisTurn(t).strikes.filter((s) => s.weapon === `${by.id}:${weapon.toLowerCase()}`) : [])

/** 2e: what the weapon's traits and the attacker's own state do to the roll. */
export function strikeMods(t: Table, by: Token, target: Token, sheet: Sheet | undefined, w: WeaponWords & { attack?: string | number }, kind: Shot['kind'], ranged: boolean, feet: number): { mod: number; notes: string[] } {
  const notes: string[] = []
  let mod = 0
  const add = (n: number, why: string): void => {
    mod += n
    notes.push(`${why} ${n > 0 ? '+' : ''}${n}`)
  }
  const mine = conditionsOf(t, by)
  const formula = String(w.attack ?? '')
  const byDex = /\bdex/i.test(formula) || (!/\bstr/i.test(formula) && (ranged || (hasTrait(w, 'finesse') && Number(sheet?.values.dex ?? 0) > Number(sheet?.values.str ?? 0))))
  const own = kind === 'spell' ? 'Stupefied' : /class_dc/i.test(formula) ? 'Drained' : byDex ? 'Clumsy' : 'Enfeebled'
  const worst = Math.max(...['Frightened', 'Sickened', own].map((c) => conditionValue(mine, c)))
  if (worst) add(-worst, 'conditions')
  if (has(mine, 'prone')) add(-2, 'prone')
  const volley = ranged ? traitNumber(w, 'volley') : null
  if (volley && feet <= volley) add(-2, `volley (within ${volley} ft)`)
  // Both are circumstance bonuses, so only one of them counts.
  const before = strikesWith(t, by, w.name)
  const sweep = hasTrait(w, 'sweep') && before.some((s) => s.target !== target.id)
  const swing = hasTrait(w, 'backswing') && before.length > 0 && !before[before.length - 1].hit
  if (sweep || swing) add(1, sweep ? 'sweep' : 'backswing')
  return { mod, notes }
}

/** 2e: how far a range increment goes for this shooter (Strong Arm, Far Shot). */
export const incrementOf = (sheet: Sheet | undefined, n: number, thrown: boolean): number => (n + (thrown && knows(sheet, /^strong arm\b/i) ? 10 : 0)) * (knows(sheet, /^far shot\b/i) ? 2 : 1)

/** 2e: what shooting this many range increments past the first costs. A ranger's prey is free of the second. */
export function rangePenalty(t: Table, by: Token, target: Token, sheet: Sheet | undefined, past: number, thrown: boolean): number {
  const n = Math.max(0, past - (sheet && isPrey(t, by, target) ? 1 : 0))
  return n ? -n * (thrown && knows(sheet, /^far throw\b/i) ? 1 : 2) : 0
}

/** 2e: is the target off-guard to this attacker through what either of them can do? */
export function offGuardTo(t: Table, by: Token, target: Token): string {
  const mine = t.linkedSheet(by)
  if (has(conditionsOf(t, target), 'frightened') && knows(mine, /^dread striker\b/i)) return 'Dread Striker'
  const unseen = by.hidden || has(conditionsOf(t, by), 'hidden', 'undetected', 'unnoticed', 'invisible') || !!sightLine(t, tokenSpot(target), tokenSpot(by)).unseen
  if (unseen && !deniesAdvantage(t, by, target) && !knows(t.linkedSheet(target), /^blind-fight\b/i)) return `it can't see ${by.name}`
  return ''
}

/** 2e: Deny Advantage, for attackers of its own level or lower (or of a level nobody has said). */
export function deniesAdvantage(t: Table, by: Token, target: Token): boolean {
  const sheet = t.linkedSheet(target)
  if (!knows(sheet, /^deny advantage\b/i)) return false
  const [his, foe] = [levelOf(sheet), levelOf(t.linkedSheet(by))]
  return his === null || foe === null || foe <= his
}
export const seesAllAround = (t: Table, target: Token): boolean => {
  const s = t.linkedSheet(target)
  return !!s && (/all-around vision/i.test(String(s.values.senses ?? '')) || !!knows(s, /all-around vision/i))
}

// ---------------------------------------------------------------- the damage

/** What an attack was like when it was rolled, for what rides on the hit. */
export interface Blow {
  by: Token
  target: Token
  sheet?: Sheet
  weapon: WeaponWords & { action?: Action }
  kind: Shot['kind']
  ranged: boolean
  mode: 'normal' | 'advantage' | 'disadvantage'
  offGuard: boolean
  nat?: number | null
  /** The GM's own words on top: what they already hold isn't added twice. */
  said?: string
}

const finesse = (b: Blow, dnd: boolean): boolean => hasTrait(b.weapon, 'finesse', dnd) || (!dnd && hasTrait(b.weapon, 'agile'))

/** "Sneak Attack", also under another name ("As Sneak Attack, 5d6"): how many d6. */
function sneakDice(sheet: Sheet, pf: boolean): number {
  const all = sheet.features.filter((x) => /^sneak attack\b/i.test(plainName(x.name)) || /^\s*as sneak attack\b/i.test(x.text ?? ''))
  if (!all.length) return 0
  const lv = levelOf(sheet) === null && !sheet.classes?.length ? 0 : classLevel(sheet, 'rogue')
  // A name says it for good; a book's text may only say how it starts.
  const named = Math.max(...all.map((f) => Number(/(\d+)d6/i.exec(f.name)?.[1] ?? 0)))
  const told = Math.max(...all.map((f) => Number(/(\d+)d6/i.exec(f.text ?? '')?.[1] ?? 0)))
  const grown = !pf && all.some((f) => /^sneak attack/i.test(f.name) && /\b(?:table|increases?|level)\b/i.test(f.text ?? '')) ? Math.ceil(lv / 2) : 0
  return named || Math.max(told, grown) || (pf ? (lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : lv ? 1 : 0) : Math.ceil(lv / 2))
}

/** Colossus Slayer, once it is the one chosen: the book's own text offers two. */
const isColossus = (f: Feature): boolean =>
  /^colossus slayer\b/i.test(plainName(f.name)) || (/^hunter['’]s prey\b/i.test(f.name) && /colossus slayer/i.test(`${f.name} ${f.text ?? ''}`) && !/\bone of the following\b|\bof your choice\b/i.test(f.text ?? ''))

/** Has it a Sneak Attack the app counts? */
export const sneaks = (sheet: Sheet, pf: boolean): boolean => sneakDice(sheet, pf) > 0

/** Savage Attacker: once a turn its weapon's dice are thrown twice. */
export function savage(t: Table, by: Token, sheet: Sheet | undefined, kind: Shot['kind']): boolean {
  if (t.family() === 'pf2e' || kind !== 'weapon' || !knows(sheet, /^savage attacker\b/i)) return false
  const { used } = thisTurn(t)
  if (used.has(`${by.id}:savage`)) return false
  used.add(`${by.id}:savage`)
  return true
}

/** Did the GM give these dice already, whole or less what was traded for an effect (Cunning Strike)? */
const givenSneak = (said: string | undefined, n: number): boolean =>
  !!said && (/precision|sneak/i.test(said) || [...said.matchAll(/(\d*)d6/gi)].some((m) => Number(m[1] || 1) <= n && Number(m[1] || 1) >= Math.max(1, Math.min(n, 2))))

/** Dice and numbers its features and traits add to this hit, with what they are called. */
export function ridesAlong(t: Table, b: Blow, parts: DicePart[]): { parts: DicePart[]; plus: number; names: string[] } {
  const out: { parts: DicePart[]; plus: number; names: string[] } = { parts: [], plus: 0, names: [] }
  const { by, target, sheet, weapon: w } = b
  const pf = t.family() === 'pf2e'
  const own = parts[0]?.type
  const log = thisTurn(t)
  const add = (name: string, dice: string, type: string | undefined, more: Partial<DicePart> = {}): void => {
    out.parts.push({ dice, ...(type ? { type } : {}), ...more, from: name })
    out.names.push(`${name} ${dice}${type && type !== own ? ` ${type}` : ''}`)
  }
  const flat = (name: string, n: number): void => {
    out.plus += n
    out.names.push(`${name} ${n > 0 ? '+' : ''}${n}`)
  }
  const saidType = (type: string): boolean => new RegExp(`\\b${type}\\b`, 'i').test(b.said ?? '')
  const once = (what: string): boolean => {
    const key = `${by.id}:${what}`
    if (log.used.has(key)) return false
    log.used.add(key)
    return true
  }
  // A mark somebody keeps on the target: "extra 1d6 force from the caster's attacks".
  for (const s of statusList(t)) {
    if (!isWho(s.caster, by) || !s.targets.some((x) => isWho(x, target))) continue
    const m = /\bextra (\d*d\d+) ([a-z]+)\b[^;]{0,20}\bfrom the caster/i.exec(s.effect ?? '')
    const type = m && damageType(m[2])
    if (type && !saidType(type)) add(s.name, m[1], type)
  }
  const weapon = b.kind === 'weapon'
  const weak = pf && weapon ? conditionValue(conditionsOf(t, by), 'Enfeebled') : 0
  const muscle = `${w.action?.damage ?? ''}`
  if (weak && (/\bstr/i.test(muscle) || (!/\b(?:dex|con|int|wis|cha)/i.test(muscle) && !b.ranged))) flat('enfeebled', -weak)
  if (!weapon || !sheet) return out
  const sneak = sneakDice(sheet, pf)
  const sly = finesse(b, !pf) || b.ranged
  if (pf) {
    const strikes = strikesWith(t, by, w.name)
    const n = diceCount(parts[0]?.dice ?? '')
    // The blow itself is among them already.
    if (hasTrait(w, 'forceful') && strikes.length > 1) flat('forceful', strikes.length > 2 ? 2 * n : n)
    if (sly && sneak && !givenSneak(b.said, sneak)) {
      const less = knows(sheet, /^sly striker\b/i) ? (sneak >= 3 && (levelOf(sheet) ?? 0) >= 14 ? 2 : 1) : 0
      if (b.offGuard || knows(sheet, /^impossible striker\b/i)) add('Sneak Attack', `${sneak}d6`, own, { precision: true })
      else if (less) add('Sly Striker', `${less}d6`, own, { precision: true })
    }
    if (b.offGuard && hasTrait(w, 'backstabber')) add('backstabber', /\+3\b/.test(w.name) ? '2' : '1', own, { precision: true })
    if (hasEdge(sheet, 'precision') && isPrey(t, by, target) && !/precision/i.test(b.said ?? '') && !log.used.has(`${by.id}:edge:${t.combat.current?.round ?? 0}`)) {
      log.used.add(`${by.id}:edge:${t.combat.current?.round ?? 0}`)
      const lv = levelOf(sheet) ?? 1
      add('Precision edge', `${lv >= 19 ? 3 : lv >= 11 ? 2 : 1}d8`, own, { precision: true })
    }
    if (!b.ranged && raging(t, by)) {
      const rage = sheet.features.find((f) => /\brag(?:e|ing)\b/i.test(words(f)))
      const more = Number(/\+(\d+) (?:additional )?(?:to )?(?:the )?damage/i.exec(rage?.text ?? '')?.[1] ?? 2)
      flat('Rage', hasTrait(w, 'agile') ? Math.floor(more / 2) : more)
    }
    return out
  }
  if (sneak && sly && !givenSneak(b.said, sneak) && b.mode !== 'disadvantage' && (b.mode === 'advantage' || friendBeside(t, by, target)) && once('sneak')) add('Sneak Attack', `${sneak}d6`, own)
  const prey = sheet.features.find(isColossus)
  const hp = t.tokenState(target).hp
  if (prey && hp && hp.current < hp.max && !/\bd8\b|1d8/i.test(b.said ?? '') && once('colossus')) add('Colossus Slayer', '1d8', own)
  if (!b.ranged && knows(sheet, /^(?:radiant strikes|improved divine smite)\b/i) && !parts.some((p) => p.type === 'radiant') && !saidType('radiant')) add('Radiant Strikes', '1d8', 'radiant')
  if (!b.ranged && raging(t, by) && !/dex_mod/i.test(w.action?.damage ?? '')) {
    const rage = knows(sheet, /^rage\b/i)
    const lv = classLevel(sheet, 'barbarian')
    flat('Rage', Number(/\+(\d+) (?:to )?damage/i.exec(rage?.text ?? '')?.[1] ?? (lv >= 16 ? 4 : lv >= 9 ? 3 : 2)))
  }
  if (b.nat === 20) {
    const boon = knows(sheet, /irresistible offen[cs]e/i)
    if (boon) flat('Overwhelming Strike', Math.max(Number(sheet.values.str) || 0, Number(sheet.values.dex) || 0))
  }
  return out
}

/** Dice a critical hit adds on top of the doubled ones (they are not doubled themselves). */
export function critExtras(t: Table, sheet: Sheet | undefined, kind: Shot['kind'], ranged: boolean, parts: DicePart[]): DicePart[] {
  if (!sheet || t.family() === 'pf2e') return []
  const out: DicePart[] = []
  const die = (dice: string | undefined): string | null => /d(\d+)/i.exec(dice ?? '')?.[1] ?? null
  const pierce = parts.find((p) => p.type === 'piercing' && die(p.dice))
  if (pierce && knows(sheet, /^piercer\b/i)) out.push({ dice: `1d${die(pierce.dice)}`, type: 'piercing', from: 'Piercer' })
  const first = parts[0]
  if (kind === 'weapon' && die(first?.dice)) {
    const more = (from: string, n = 1): void => void out.push({ dice: `${n}d${die(first.dice)}`, ...(first.type ? { type: first.type } : {}), from })
    if (!ranged && knows(sheet, /^savage attacks\b/i)) more('Savage Attacks')
    if (!ranged && knows(sheet, /^brutal critical\b/i)) {
      const lv = classLevel(sheet, 'barbarian')
      more('Brutal Critical', lv >= 17 ? 3 : lv >= 13 ? 2 : 1)
    }
    if (knows(sheet, /^devastating critical\b/i)) {
      const log = thisTurn(t)
      if (!log.used.has(`${sheet.id}:devastating`)) {
        log.used.add(`${sheet.id}:devastating`)
        more('Devastating Critical')
      }
    }
  }
  return out
}

const ADEPT = ['acid', 'cold', 'fire', 'lightning', 'thunder']
/** The kinds an Elemental Adept chose, as far as the sheet says so. */
function adept(sheet: Sheet): string[] {
  const found = sheet.features.filter((f) => /\belemental adept\b/i.test(plainName(f.name)))
  return [...new Set(found.flatMap((f) => {
    const types = (s: string): string[] => ADEPT.filter((x) => new RegExp(`\\b${x}\\b`, 'i').test(s))
    const byName = types(f.name)
    const byText = types(f.text ?? '')
    // The book's own words list all five: then nobody has said which.
    return byName.length ? byName : byText.length < 5 ? byText : []
  }))]
}

/** Dice that never count as low as they fall: Great Weapon Fighting, Elemental Adept. */
export function floors(t: Table, sheet: Sheet | undefined, w: WeaponWords, kind: Shot['kind'], ranged: boolean, parts: DicePart[]): { parts: DicePart[]; names: string[] } {
  if (!sheet || t.family() === 'pf2e') return { parts, names: [] }
  const names: string[] = []
  let out = parts
  if (kind === 'weapon' && !ranged && knows(sheet, /\bgreat weapon fighting\b/i) && (hasTrait(w, 'two-hand', true) || hasTrait(w, 'two hand') || /\btwo[- ]hand(?:s|ed)?\b/i.test(weaponText(w).replace(/versatile[^.;]*/gi, '')))) {
    out = out.map((p) => ({ ...p, dice: withFloor(p.dice, 3) }))
    names.push('Great Weapon Fighting')
  }
  const types = kind === 'spell' ? adept(sheet) : []
  if (types.length && out.some((p) => p.type && types.includes(p.type))) {
    out = out.map((p) => (p.type && types.includes(p.type) ? { ...p, dice: withFloor(p.dice, 2) } : p))
    names.push('Elemental Adept')
  }
  return { parts: out, names }
}

/** Kinds of damage whose resistance this creature's blows or spells ignore. */
export function ignoresResistance(t: Table, sheet: Sheet | undefined, kind: Shot['kind']): string[] {
  if (!sheet || t.family() === 'pf2e') return []
  const out = new Set<string>(kind === 'spell' ? adept(sheet) : [])
  if (knows(sheet, /^poisoner\b/i)) out.add('poison')
  if (knows(sheet, /irresistible offen[cs]e/i)) for (const x of ['bludgeoning', 'piercing', 'slashing']) out.add(x)
  return [...out]
}

/** How much one feature takes off every ordinary blow (0: it is something else). */
function softBy(t: Table, sheet: Sheet, f: Feature): number {
  if (/react/i.test(f.kind ?? '')) return 0
  const said = /bludgeoning, piercing,? (?:and|or) slashing[^.]{0,60}\breduced by (\d+)/i.exec(f.text ?? '')
  if (said && !/\breaction\b|\bwhile raging\b/i.test(f.text ?? '')) return Number(said[1])
  return /\bheavy armou?r master\b/i.test(plainName(f.name)) ? proficiency(t, sheet) : 0
}

/** What the target takes off each blow by itself (Heavy Armor Master), when an attack hits it. */
export function softens(t: Table, target: Token): { amount: number; name: string } | null {
  const sheet = t.linkedSheet(target)
  if (!sheet || t.family() === 'pf2e') return null
  let best: { amount: number; name: string } | null = null
  for (const f of sheet.features) {
    const amount = softBy(t, sheet, f)
    if (!amount) continue
    if (!best || amount > best.amount) best = { amount, name: plainName(f.name).replace(/\s*\(.*$/, '') }
  }
  return best
}

const proficiency = (t: Table, sheet: Sheet): number => {
  try {
    return evalFormula('prof', makeCalc(sheet, t.sheets.system!))
  } catch {
    return Math.floor(((levelOf(sheet) ?? 1) - 1) / 4) + 2
  }
}

/** 5e: rage takes half of every ordinary blow. */
export const rageShields = (t: Table, tok: Token): boolean => t.family() !== 'pf2e' && raging(t, tok) && !has(conditionsOf(t, tok), 'incapacitated', 'unconscious', 'paralyzed', 'stunned', 'petrified')

/** The damage a graze still does after a miss: the modifier the attack used. Null: this weapon has no Graze for this user. */
export function grazes(t: Table, sheet: Sheet | undefined, w: WeaponWords & { action?: Action }): number | null {
  if (!sheet || t.family() === 'pf2e' || masteryOn(t, sheet, w) !== 'graze') return null
  const said = /\bmiss\b[^.;]{0,30}?\b(\d+) (?:slashing|piercing|bludgeoning)/i.exec(w.notes ?? '')
  if (said) return Number(said[1])
  const calc = makeCalc(sheet, t.sheets.system!)
  const ability = /\b(str|dex|con|int|wis|cha)_mod\b/i.exec(String(w.action?.attack ?? ''))?.[1] ?? 'str'
  return Math.max(0, evalFormula(`${ability.toLowerCase()}_mod`, calc))
}

/** The mastery this creature has with this weapon, or null. */
export function masteryOn(t: Table, sheet: Sheet | undefined, w: WeaponWords): string | null {
  if (!sheet || t.family() === 'pf2e') return null
  const f = sheet.features.find((x) => /^weapon mastery\b/i.test(plainName(x.name)))
  return masteryWith(w, f ? (f.text ?? '') : undefined)
}

// ---------------------------------------------------------------- saves

const SAVE_OK = /\broll(?:s|ed)? a success (?:at|on) an? (fortitude|reflex|will) sav\w+(?: throw)?,? [^.]{0,60}\bcritical success\b/i

export interface SaveSkill {
  /** Rolls with advantage. */
  edge: string[]
  /** 5e's Evasion: nothing on a success, half on a failure. */
  evasion: boolean
  /** 2e: a success counts as a critical success. */
  better: string
}

/** What a creature's features do for a save. `magic`: it is against a spell. */
export function saveSkill(t: Table, tok: Token, save: string, magic: boolean): SaveSkill {
  const sheet = t.linkedSheet(tok)
  const none: SaveSkill = { edge: [], evasion: false, better: '' }
  if (!sheet) return none
  if (t.family() === 'pf2e') {
    const f = sheet.features.find((x) => (x.text ?? '').split(/\.\s+/).some((s) => SAVE_OK.exec(s)?.[1].toLowerCase() === save.toLowerCase() && !/\bagainst (?!the\b)|\beffects?\b|\bspells?\b/i.test(s)))
    return f ? { ...none, better: plainName(f.name) } : none
  }
  const able = fit(t, tok)
  const edge: string[] = []
  if (save === 'Dexterity' && able && knows(sheet, /^danger sense\b/i)) edge.push('Danger Sense')
  if (magic && knows(sheet, /^magic resistance\b/i)) edge.push('Magic Resistance')
  return { edge, evasion: save === 'Dexterity' && able && !!knows(sheet, /^evasion\b/i), better: '' }
}

// ---------------------------------------------------------------- what the GM need not be asked

/** Features the app counts by itself now. Everything else that may matter is still asked about once a fight. */
const COUNTED: Record<'dnd5e' | 'pf2e', RegExp> = {
  dnd5e: /^(?:pack tactics|sharpshooter|spell sniper|crossbow expert|improved critical|superior critical|great weapon fighting|elemental adept|poisoner|piercer|savage attack(?:s|er)|brutal critical|devastating critical|rending fangs|lethal precision|heavy armou?r master|weapon mastery|sneak attack|radiant strikes|improved divine smite|blind fighting|halfling luck|luck$|danger sense|evasion|boon of irresistible)/i,
  pf2e: /^(?:sneak attack|sly striker|impossible striker|deny advantage|dread striker|gang up|agile grace|far shot|far throw|strong arm|attack potency|devastating attacks|weapon (?:expertise|specialization|tricks)|sweep|all-around vision|blind-fight)/i
}
export function counted(t: Table, f: Feature, tok: Token): boolean {
  const pf = t.family() === 'pf2e'
  // Rage counts once its status is on; until then the GM may still have to put it there.
  if (/^rage$/i.test(plainName(f.name)) || (pf && /\brage\b/i.test(f.text ?? '') && /\bdamage\b/i.test(f.text ?? ''))) return raging(t, tok)
  const sheet = t.linkedSheet(tok)
  return (
    COUNTED[t.family()].test(plainName(f.name)) ||
    /^\s*as sneak attack\b/i.test(f.text ?? '') ||
    (!pf && (isColossus(f) || (!!sheet && softBy(t, sheet, f) > 0)))
  )
}
export const countedStatus = (s: Pick<Status, 'name' | 'effect'>): boolean =>
  /^(?:vexed|sapped|rage|raging|dodge|dodging|patient defense)\b|\bprey\b/i.test(s.name) || /\bextra \d*d\d+ [a-z]+\b[^;]{0,20}\bfrom the caster/i.test(s.effect ?? '')
