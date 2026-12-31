import { conditionValue, degreeOfSuccess } from '../shared/gameSystems'
import { damageType, immuneTo, parseDamage, weaponTags, type DicePart } from '../shared/defences'
import { weaponEffectFor } from '../shared/effects'
import { sizeSquares, type TokenSize } from '../shared/geometry'
import { guardReactions } from '../shared/kitCard'
import type { Token } from '../shared/scene'
import type { Status } from '../shared/statuses'
import { hasTrait, knownWeapon, weaponText } from '../shared/weaponTraits'
import { diceFrom, evalFormula, findIn, makeCalc, playerRuns, type Action, type Sheet, type Spell } from '../shared/sheet'
import { spend } from '../shared/sheetOps'
import { findNamedRoll, isRanged, rollSpec, withMode } from '../shared/sheetRolls'
import { findSpellEntry, moveForAction, type SpellEntry } from '../shared/spellBook'
import type { Join } from '../shared/stage'
import {
  counted, countedStatus, critExtras, critFrom, floors, grazes, ignoresResistance, incrementOf, leaning, masteryOn, offGuardTo, penaltyStep, rangePenalty, rememberStrike, rerollsOnes, ridesAlong,
  savage, sensesPast, sneaks, strikeMods, statusOn } from './attackSkills'
import { MELEE_SPELL, knows, pastCover, shootsFar, shootsUpClose, shotKind, type Shot } from './coverSkills'
import { defencesOf } from './defences'
import { effectStep, type EffectPlay } from './effectsRun'
import { flankingWith, withFlanking } from './flanking'
import { freeAmmo } from './houseRules'
import { TableError } from './jsonStore'
import type { AttackInput } from './spellShapes'
import { luckyRoll, plus, stageRoll } from './stageDice'
import type { Table } from './table'
import { checkTarget, sightLine, targetNote, tokenSpot, type SightLine, inReach } from './tableCover'
import { HeldError, ask, boons, isBoon, conditionsOf, critParts, firstTime, flavour, getsPast, has, keepAnswer, land, lasting, playersOwn, party, rollDamage, saveName, targetQuestions } from './tableDamage'
import { acOf, cantAct, castSpell } from './tableSpells'
import { addStatus, endStatusFull, statusList } from './tableStatuses'
import { drawForAttack } from './tableHands'
import { playerTokenFor } from './tablePlayer'
import { challengeOnHit } from './eidolonChallenge'
import { faceMe, turnedNote } from './faceMe'
import { guardianNote, onTheWay, strikeLanded, strikeTaken } from './opportunity'
import { challengeOn, isChallenge } from './challenged'

// The attack step: the GM names who, whom and with what, and the app does the rest. It looks first for anything it
// can't settle and asks the GM before a die is thrown; after a hit it stops for a reaction that could turn the blow.

interface Weapon {
  name: string
  /** "+5" */
  bonus: string
  parts: DicePart[]
  ranged: boolean
  /** Made to throw, and as good in the hand. */
  swings?: boolean
  notes: string
  range: string
  action?: Action
  sheet?: Sheet
  /** A spell attack: it has no long range. */
  spell?: boolean
}

interface Plan {
  by: Token
  target: Token
  weapon: Weapon
  tags: string[]
}

const THROWN = /\bthrown\b|\bmelee or ranged\b/i

const evalBonus = (t: Table, sheet: Sheet, a: Action): string => plus(evalFormula(a.attack!, makeCalc(sheet, t.sheets.system!)))

/** The damage an attack on a sheet always deals: its own dice and what comes on top. */
export function sheetDamage(t: Table, sheet: Sheet, a: Pick<Action, 'damage' | 'damageType' | 'extraDamage'>): DicePart[] {
  const calc = makeCalc(sheet, t.sheets.system!)
  // Braces are worked out one by one, so that the words between them keep their spaces.
  const fill = (s: string): string => s.replace(/\{[^{}]+\}/g, (m) => diceFrom(m, calc)).replace(/\+\s*-/g, '-')
  return [...(a.damage ? parseDamage(fill(a.damage), a.damageType) : []), ...(a.extraDamage ? parseDamage(fill(a.extraDamage), a.damageType) : [])]
}

/** What an attack on a sheet is made with. `ranged`: the GM said so. */
export function bearingOf(sheet: Sheet, action: Action, ranged?: boolean): Bearing {
  const known = knownWeapon(action.name)
  return {
    name: action.name,
    ranged: ranged ?? (isRanged(action) || !!known?.shoots),
    // A javelin or a dagger, whose range makes it look like a bow: it strikes up close too.
    swings: ranged === undefined && !known?.shoots && ((!!known && (!action.ammo || /thrown/.test(known.props))) || THROWN.test(`${action.name} ${action.range ?? ''} ${action.notes ?? ''}`)),
    notes: action.notes ?? '',
    range: action.range ?? '',
    action,
    sheet
  }
}

/** Is it shot or thrown at this distance, or swung? */
export function goesFar(t: Table, by: Token, w: Bearing, feet: number): { ranged: boolean; near: number } {
  const reach = reachOf(t, by, w)
  // A dagger or a javelin at someone out of reach is thrown.
  return { ranged: (w.ranged && !(w.swings && feet <= reach.near)) || (feet > reach.near && !!reach.longest), near: reach.near }
}

function weaponOf(t: Table, by: Token, a: AttackInput): Weapon {
  const sheet = t.linkedSheet(by)
  const attacks = (sheet?.actions ?? []).filter((x) => x.attack !== undefined && x.attack !== '')
  const key = a.weapon?.trim().toLowerCase()
  const action = key ? (findIn(attacks, key) ?? attacks.find((x) => x.name.toLowerCase().startsWith(key))) : attacks.length === 1 ? attacks[0] : undefined
  if (action && sheet && t.sheets.system) {
    return {
      ...bearingOf(sheet, action, a.ranged),
      bonus: a.attack_bonus !== undefined ? plus(a.attack_bonus) : evalBonus(t, sheet, action),
      parts: a.damage !== undefined ? parseDamage(a.damage, action.damageType) : sheetDamage(t, sheet, action),
      notes: action.notes ?? '',
      range: action.range ?? ''
    }
  }
  if (a.attack_bonus === undefined || a.damage === undefined) {
    throw new TableError(
      attacks.length
        ? `${a.weapon ? `${by.name}'s sheet has no attack "${a.weapon}"` : `Say which weapon`}. It has: ${attacks.map((x) => x.name).join(', ')}. For anything else give attack_bonus and damage.`
        : `${by.name} has no attacks on a sheet: give weapon (its name), attack_bonus and damage ("1d6+2 slashing").`
    )
  }
  return { name: a.weapon ?? 'attack', bonus: plus(a.attack_bonus), parts: parseDamage(a.damage), ranged: a.ranged ?? !!knownWeapon(a.weapon ?? '')?.shoots, notes: '', range: '', sheet }
}

// ---------------------------------------------------------------- questions for the GM

const ON_ATTACK = /\b(advantage|bonus|penalty|extra|additional|adds?|more|plus)\b[^.]{0,80}\b(attack rolls?|damage|strikes?|to hit)\b|sneak attack|pack tactics|\brag(?:e|ing)\b|smite/i
const ON_DEFENCE = /attack(?:s| rolls?)?[^.]{0,40}\b(?:against|targeting) (?:it|him|her|them|you|the)\b|disadvantage[^.]{0,40}attack|reduc\w+[^.]{0,60}damage|half (?:of )?the damage/i
const ON_BOTH = /attack|\bac\b|armou?r|damage|roll|\bhit|resist|strike|conceal|invisible|cover/i

/** A status text without what never bears on the attack at hand. */
const bearing = (s: string): string => s.replace(/\bopportunity attacks?\b/gi, '')

const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** Things on the sheets that may change this attack, each asked about once a fight. */
function situational(t: Table, p: Plan, a: AttackInput): string[] {
  const out: string[] = []
  const list = (tok: Token, re: RegExp, key: string): string[] => {
    const sheet = t.linkedSheet(tok)
    if (!sheet) return []
    return sheet.features
      .filter((f) => !['defenses', 'save-bonus'].includes(f.id) && !/react/i.test(f.kind ?? '') && !counted(t, f, tok) && re.test(`${f.name}. ${f.text ?? ''}`) && firstTime(t, `${key}:${sheet.id}:${f.id}`))
      .map((f) => (f.text ? `${f.name} ("${cut(f.text.replace(/\s+/g, ' '), 110)}")` : f.name))
  }
  const mine = list(p.by, ON_ATTACK, 'by')
  if (mine.length) out.push(`${p.by.name} has ${mine.join('; ')}.`)
  const theirs = list(p.target, ON_DEFENCE, 'to')
  if (theirs.length) out.push(`${p.target.name} has ${theirs.join('; ')}.`)
  for (const [tok, key] of [[p.by, 'by'], [p.target, 'to']] as const) {
    for (const s of runningOn(t, tok)) {
      if (ON_BOTH.test(bearing(`${s.name} ${s.effect ?? ''}`)) && firstTime(t, `status:${s.id}:${key}`)) out.push(`${tok.name} is under ${s.name}${s.effect ? ` (${s.effect})` : ''}.`)
    }
    const odd = conditionsOf(t, tok).filter((c) => has([c], 'concealed', 'hidden', 'undetected', 'dazzled', 'grappled') && !(key === 'to' && has([c], 'grappled')))
    if (odd.length && firstTime(t, `odd:${tok.id}:${odd.join()}`)) out.push(`${tok.name} is ${odd.join(' and ')}: a flat check or disadvantage may be due.`)
  }
  // "plus 1d6 poison on a failed save" in the attack's notes, which nobody has put in numbers.
  const w = p.weapon
  if (w.action && !w.action.extraDamage && a.extra_damage === undefined && a.damage === undefined && /(?<!deadly |fatal )\b\d+d\d+/i.test(w.notes) && !diceCounted(t, w) && firstTime(t, `notes:${w.sheet!.id}:${w.action.id}`)) {
    out.push(`${w.name}'s notes speak of more dice: "${cut(w.notes, 200)}". If they always count, put them on the attack as extraDamage (update_sheet).`)
  }
  if (!out.length) return []
  return [`Weigh these: ${out.join(' ')} Then send it again, with mode, to_hit or extra_damage if one counts now, or just as it is.`]
}

/** Dice its notes speak of that a feature brings anyway ("Sneak attack 2d6"). */
const diceCounted = (t: Table, w: Weapon): boolean => (w.notes.match(/\b\d*d\d+\b[^.;]*|[^.;]*\b\d*d\d+\b/gi) ?? []).every((s) => (/sneak attack/i.test(s) && !!w.sheet && sneaks(w.sheet, t.family() === 'pf2e')) || (t.family() !== 'pf2e' && /versatile/i.test(s)))

const runningOn = (t: Table, tok: Token): { id: string; name: string; effect?: string }[] =>
  // A status that only puts a condition on is counted as that condition.
  // A challenge is counted by the attack itself.
  statusList(t).filter((s) => !s.conditions.length && !isChallenge(s) && !countedStatus(s) && !isBoon(s.effect) && s.targets.some((x) => x.token === tok.id || (!!x.sheet && x.sheet.toLowerCase() === tok.sheet?.toLowerCase())))

/** Check an attack before anything plays. */
export function checkAttack(t: Table, a: AttackInput, how: AttackOpts = {}): Plan {
  if (!t.scene) throw new TableError('No scene is loaded.')
  const by = t.scenes.findToken(a.attacker)
  const target = t.scenes.findToken(a.target)
  if (by.id === target.id) throw new TableError(`${by.name} can't attack itself.`)
  if (playersOwn(t, by) && t.linkedSheet(by)?.kind === 'pc' && a.hit === undefined) throw new TableError(`${by.name} is ${t.playerName}'s: they roll their own attacks and damage, from the map or their sheet.`)
  if (a.to_hit && !/^\s*[+-]?\s*(\d*d)?\d+(\s*[+-]\s*(\d*d)?\d+)*\s*$/i.test(a.to_hit)) throw new TableError(`to_hit "${a.to_hit}": write it like "+1d4" or "-2".`)
  const weapon = weaponOf(t, by, a)
  if (a.extra_damage) weapon.parts.push(...parseDamage(a.extra_damage, weapon.parts[0]?.type))
  const p: Plan = { by, target, weapon, tags: weaponTags(`${weapon.name} ${weapon.notes}`) }
  // A strike the app makes by itself (Face Me) asks nothing.
  if (how.quick) return p
  const q: string[] = []
  if (a.hit === undefined && acOf(t, target, a.ac) === undefined) q.push(`What is ${target.name}'s AC? Set it with update_token ac.`)
  if (a.hit !== false) q.push(...targetQuestions(t, target, weapon.parts, a, true, p.tags, { by, name: weapon.name }))
  if (a.hit === undefined && !how.turned) q.push(...situational(t, p, a))
  ask(q)
  return p
}

// ---------------------------------------------------------------- the roll

const DOWN = ['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious']

/** How far it reaches in feet: up close, and the two ranges of a shot or throw. */
export function reachOf(t: Table, by: Token, w: Bearing): { near: number; far?: number; longest?: number; step?: number } {
  const pf = t.family() === 'pf2e'
  const known = pf ? undefined : knownWeapon(w.name)
  const s = `${w.range || known?.range || ''} ${weaponText({ name: w.name, notes: w.notes })}`
  const feet = Number(/reach (\d+)/i.exec(s)?.[1] ?? 0) || (w.ranged ? 0 : Number(/^\s*(\d+)\s*(?:ft|feet)/i.exec(w.range)?.[1] ?? 0)) || (hasTrait(w, 'reach', !pf) ? 10 : 0)
  // Lunging Stance: a Reactive Strike goes a square further. On its own turn it takes a Lunge.
  const lunge = pf && t.combat.current?.active && t.combat.current.entries[t.combat.current.turn]?.tokenId !== by.id && statusOn(t, by, /^lunging stance\b/i) ? 5 : 0
  const near = lunge + (feet || (t.scene!.grid.feet || 5) * (!w.action && sizeSquares(by.size as TokenSize) > 1 ? 2 : 1))
  const two = /(\d+)\s*\/\s*(\d+)/.exec(s)
  if (two) return { near, far: Number(two[1]), longest: Number(two[2]) }
  const inc = /(?:range(?: increment)?|thrown) (\d+)/i.exec(s) ?? (w.ranged ? /(\d+)\s*(?:ft|feet)/i.exec(w.range) : null)
  if (!inc) return { near }
  const n = Number(inc[1])
  if (!pf) {
    const sniper = shotKind(w.sheet, w.action) === 'spell' && knows(w.sheet, /\bspell sniper\b/i) ? 60 : 0
    return { near, far: n + sniper, longest: n + sniper }
  }
  const step = incrementOf(w.sheet, n, /thrown/i.test(s))
  return { near, step, longest: /increment|thrown/i.test(s) ? step * 6 : n }
}

const shotOf = (w: Bearing, ranged: boolean): Shot => ({ kind: shotKind(w.sheet, w.action), ranged, name: w.name, notes: `${w.range} ${w.notes}` })

/** The target's AC against this attacker: cover (unless `past` names what ignores it), and in 2e what its conditions take off. */
export function acAgainst(t: Table, by: Token, target: Token, ranged: boolean, line: SightLine | null, base: number, past: string | null = null, reach = 5): { ac: number; notes: string[]; offGuard: boolean } {
  const notes: string[] = []
  let ac = base
  let offGuard = false
  const pf = t.family() === 'pf2e'
  const cover = !line || line.cover === 'none' || line.cover === 'total' ? 0 : pf ? (line.cover === 'three-quarters' ? 4 : line.behind.length ? 1 : 2) : line.cover === 'three-quarters' ? 5 : 2
  if (cover && past) notes.push(`${past} ignores the cover`)
  else if (cover) {
    ac += cover
    notes.push(`cover +${cover}`)
  }
  if (pf) {
    const cond = conditionsOf(t, target)
    const worst = Math.max(...['Frightened', 'Sickened', 'Clumsy'].map((c) => conditionValue(cond, c)), has(cond, 'unconscious') ? 4 : 0, has(cond, 'fatigued') ? 1 : 0)
    if (worst) {
      ac -= worst
      notes.push(`its conditions -${worst}`)
    }
    const ally = ranged ? null : flankingWith(t, by, target, reach)
    const why = ally ? `flanked with ${ally.name}` : offGuardTo(t, by, target)
    if (why || has(cond, 'off-guard', 'flat-footed', 'grabbed', 'restrained', 'prone', 'paralyzed', 'unconscious', 'blinded', 'confused')) {
      ac -= 2
      offGuard = true
      notes.push(`off-guard${why ? ` (${why})` : ''} -2`)
    }
  }
  return { ac, notes, offGuard }
}

/** 2e: striking at what it can't see takes a DC 11 flat check first. Null when none is due ("normal" is the GM's word that it does see). */
export async function flatCheck(t: Table, by: Token, target: Token, line: SightLine | null, mode?: AttackInput['mode']): Promise<{ ok: boolean; text: string } | null> {
  if (t.family() !== 'pf2e' || !line?.unseen || mode === 'normal') return null
  const r = await stageRoll(t, '1d20', `${by.name}: flat check to find ${target.name} (DC 11)`, by.hidden || target.hidden)
  return { ok: r.total >= 11, text: `Flat check to find ${target.name}: ${r.total} vs DC 11, ${r.total >= 11 ? 'found' : 'the attack goes wide'}.` }
}

/** 2e: the multiple attack penalty for this attack, when it is the creature's own turn. */
export function attackPenalty(t: Table, by: Token, agile: boolean, target?: Token): { penalty: number; note: string } {
  const c = t.combat.current
  const e = t.family() === 'pf2e' && c?.active ? c.entries[c.turn] : undefined
  const n = e?.tokenId === by.id ? Math.min(2, e.attacks ?? 0) : 0
  const { step, why } = penaltyStep(t, by, target, agile)
  const penalty = -n * step
  return { penalty, note: n ? `${n === 1 ? 'second' : 'third'} attack ${penalty}${why ? `, ${why}` : ''}` : '' }
}

/** 2e: this creature has made an attack on its turn. */
export async function countAttack(t: Table, by: Token): Promise<void> {
  const c = t.combat.current
  const e = t.family() === 'pf2e' && c?.active ? c.entries[c.turn] : undefined
  if (!e || e.tokenId !== by.id) return
  await t.combat.update((x) => ({ next: { ...x, entries: x.entries.map((y) => (y.id === e.id ? { ...y, attacks: (y.attacks ?? 0) + 1 } : y)) }, result: null }))
}

/** 5e: any hit from within 5 feet on a creature that can't move is a critical one. */
export const critUpClose = (t: Table, target: Token, feet: number): boolean => t.family() !== 'pf2e' && feet <= 5 && has(conditionsOf(t, target), 'paralyzed', 'unconscious')

export interface Circumstances {
  mode: 'normal' | 'advantage' | 'disadvantage'
  mod: number
  notes: string[]
  critOnHit: boolean
  challenge?: string
  cancelled?: boolean
  /** Statuses this roll uses up. */
  spent: Status[]
}

/** What an attack is made with, as far as the roll goes. */
export type Bearing = Omit<Weapon, 'bonus' | 'parts'> & { kind?: Shot['kind'] }

/** 5e: the foes within 5 ft of a shooter that spoil its aim: up, able to act, and seeing it (not through a wall). */
export function closeFoes(t: Table, by: Token): Token[] {
  const unseen = by.hidden || has(conditionsOf(t, by), 'invisible')
  return (t.scene?.tokens ?? []).filter((x) => {
    if (x.id === by.id || x.hidden || x.kind === 'object' || party(t, x) === party(t, by) || !alert(t, x) || has(conditionsOf(t, x), 'blinded')) return false
    const line = sightLine(t, tokenSpot(x), tokenSpot(by))
    return line.feet <= 5 && line.cover !== 'total' && !line.unseen && (!unseen || sensesPast(t, x, line.feet, 'invisible'))
  })
}

/** Everything about where they stand and how they are that bears on the roll. Refuses what can't be done from here. */
export function circumstances(t: Table, p: { by: Token; target: Token; weapon: Bearing }, a: Pick<AttackInput, 'mode'>, line: SightLine | null, ranged: boolean, feet: number): Circumstances {
  const { by, target, weapon } = p
  const notes: string[] = []
  const pf = t.family() === 'pf2e'
  const mine = conditionsOf(t, by)
  const theirs = conditionsOf(t, target)
  let mod = 0
  const r = reachOf(t, by, weapon)
  const kind = weapon.kind ?? shotKind(weapon.sheet, weapon.action)
  if (pf) {
    const m = strikeMods(t, by, target, weapon.sheet, { ...weapon, attack: weapon.action?.attack }, kind, ranged, feet)
    const far = ranged && r.step ? rangePenalty(t, by, target, weapon.sheet, Math.max(0, Math.ceil(feet / r.step) - 1), THROWN.test(`${weapon.name} ${weapon.range} ${weapon.notes}`)) : 0
    const guarded = onTheWay(t, by, target)?.guarded ? 4 : 0
    return { mode: a.mode ?? 'normal', mod: m.mod + far - guarded, notes: [...m.notes, ...(far ? [`range ${far}`] : []), ...(guarded ? [`${target.name}'s Guarded Movement -${guarded}`] : [])], critOnHit: false, spent: [] }
  }
  const tired = Number(p.weapon.sheet?.values.exhaustion ?? 0) * 2
  if (tired) {
    mod -= tired
    notes.push(`exhaustion -${tired}`)
  }
  const critOnHit = critUpClose(t, target, feet)
  const challenge = challengeOn(t, by, target)
  const lean = leaning(t, by, target, weapon.sheet, weapon, kind, ranged)
  const { spent } = lean
  if (a.mode) {
    // The GM's advantage is cancelled by a challenge; "normal" is a ruling and stands.
    if (challenge && a.mode === 'advantage') return { mode: 'normal', mod, notes: [...notes, `${by.name} is ${challenge}, which cancels the advantage`], critOnHit, spent, challenge, cancelled: true }
    return { mode: a.mode, mod, notes, critOnHit, spent, ...(challenge && a.mode === 'disadvantage' ? { challenge } : {}) }
  }
  const good: string[] = [...lean.good]
  const bad: string[] = [...lean.bad]
  if (challenge) bad.push(`${by.name} is ${challenge}`)
  const nimble = onTheWay(t, by, target)?.nimble
  if (nimble) bad.push(`${target.name} has ${nimble}`)
  for (const c of ['blinded', 'frightened', 'poisoned', 'prone', 'restrained']) if (has(mine, c) && !(c === 'blinded' && sensesPast(t, by, feet, 'fog'))) bad.push(`${by.name} is ${c}`)
  if (has(mine, 'invisible') && !sensesPast(t, target, feet, 'invisible')) good.push(`${by.name} is invisible`)
  for (const c of DOWN) if (has(theirs, c)) good.push(`${target.name} is ${c}`)
  if (has(theirs, 'prone') && !has(theirs, 'unconscious')) (feet <= 5 ? good : bad).push(`${target.name} is prone`)
  if (has(theirs, 'invisible') && !sensesPast(t, by, feet, 'invisible')) bad.push(`${target.name} is invisible`)
  if (line?.unseen) bad.push(`${by.name} can't see ${target.name}`)
  if (by.hidden || sightLine(t, tokenSpot(target), tokenSpot(by)).unseen) good.push(`${target.name} can't see ${by.name}`)
  if (ranged) {
    const shot: Shot = { ...shotOf(weapon, ranged), kind }
    if (r.far && feet > r.far && !shootsFar(t, weapon.sheet, shot)) bad.push('long range')
    const near = shootsUpClose(t, weapon.sheet, shot) ? undefined : closeFoes(t, by)[0]
    if (near) bad.push(`${near.name} is right beside ${by.name}`)
  }
  if (good.length) notes.push(`advantage: ${good.join(', ')}`)
  if (bad.length) notes.push(`disadvantage: ${bad.join(', ')}`)
  return { mode: good.length && !bad.length ? 'advantage' : bad.length && !good.length ? 'disadvantage' : 'normal', mod, notes, critOnHit, spent, cancelled: good.length > 0 && bad.length > 0, ...(challenge ? { challenge } : {}) }
}

/** Take the shot's ammunition off the sheet. */
async function spendAmmo(t: Table, sheet: Sheet, ref: string): Promise<string> {
  const ammo = findIn(sheet.resources, ref)
  if (!ammo || freeAmmo(t, ammo.name)) return ''
  const ch = await t.sheets.update(sheet.id, (s) => spend(s, ammo.id, 1).sheet)
  const left = findIn(ch.after.resources, ammo.id)
  return left ? ` (${left.name}: ${left.current}/${left.max} left)` : ''
}

// ---------------------------------------------------------------- reactions

/** 5e keeps no reaction on the tracker: whoever turned a blow aside has none until its own turn. */
const reacted = new WeakMap<Table, Set<string>>()
/** Reactions beyond the one everybody has (Tactical Reflexes, a hydra's heads): how many are spent since its own turn. */
const spares = new WeakMap<Table, Map<string, number>>()
export const sparesSpent = (t: Table, tokenId: string): number => spares.get(t)?.get(tokenId) ?? 0
export const spendSpare = (t: Table, tokenId: string): void => void spares.set(t, (spares.get(t) ?? new Map<string, number>()).set(tokenId, sparesSpent(t, tokenId) + 1))
export const reactionBack = (t: Table, tokenId: string | undefined): void => {
  for (const m of [reacted.get(t), spares.get(t)]) tokenId ? m?.delete(tokenId) : m?.clear()
}

/** This creature has used its reaction (5e: until its own turn). */
export const usedReaction = (t: Table, tokenId: string): void => void reacted.set(t, (reacted.get(t) ?? new Set()).add(tokenId))
/** Is it in a state to react at all? */
export const alert = (t: Table, tok: Token): boolean =>
  (t.tokenState(tok).hp?.current ?? 1) > 0 && !has(conditionsOf(t, tok), 'incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious')
/** Has it a reaction left, and is it in a state to use it? */
export const canReact = (t: Table, tok: Token): boolean => {
  const e = t.combat.current?.active ? t.combat.current.entries.find((x) => x.tokenId === tok.id) : undefined
  return e?.reaction !== false && !(e && reacted.get(t)?.has(tok.id)) && alert(t, tok)
}

/** Reactions that could turn or soften a blow on this creature, by who has them. */
export function guards(t: Table, target: Token): { names: string; his: boolean; who: string[] } | null {
  const bits: string[] = []
  const who: string[] = []
  let his = false
  const side = party(t, target)
  for (const tok of t.scene?.tokens ?? []) {
    const self = tok.id === target.id
    const sheet = t.linkedSheet(tok)
    // Beside the target itself, only their own side's guardians (their Eidolon, a companion who shields others).
    if (!sheet || !canReact(t, tok) || (!self && (side !== 'party' || party(t, tok) !== 'party' || tok.hidden))) continue
    const names = guardReactions(sheet, !self)
    if (!names.length) continue
    bits.push(`${tok.name}: ${names.join(', ')}`)
    who.push(tok.id)
    his ||= playersOwn(t, tok)
  }
  return bits.length ? { names: bits.join('; '), his, who } : null
}

/** What the GM is told when a hit waits for a reaction. */
export const stopText = (t: Table, g: { names: string; his: boolean }): string =>
  `Only the roll was shown. Before the damage: a reaction could help (${g.names}). ${g.his ? `Tell ${t.playerName} the blow is coming and ask what they do, then end your turn.` : 'It is yours to run: decide.'}`

// ---------------------------------------------------------------- the blow

/** The animation of an attack from a sheet: its own, the blow of its damage type, or the special move behind it. */
function playFor(t: Table, by: Token, w: Weapon): { effect: string | Record<string, unknown>; move?: SpellEntry } {
  const act = w.action
  const like = { name: w.name, kind: w.ranged ? 'ranged' : 'melee', damageType: w.parts[0]?.type, ammo: act?.ammo }
  const feat = act && !act.effect && t.family() !== 'pf2e' ? findSpellEntry(act.name, 'dnd5e') : null
  const move = act && t.family() === 'pf2e' ? moveForAction(act.name) : feat?.feature && feat.attack ? feat : null
  const own = act?.effect ?? (/\b(bite|jaws|fangs?|maw|beak|mandibles)\b/i.test(w.name) ? 'bite' : weaponEffectFor(like))
  return { effect: (own as string | Record<string, unknown> | undefined) ?? (w.ranged ? 'arrow' : 'bludgeon'), ...(move ? { move } : {}) }
}

/** How an attack was thrown: what rides on the hit depends on it. */
interface Throw {
  mode: 'normal' | 'advantage' | 'disadvantage'
  offGuard: boolean
  nat: number | null
}
/** The throw that waits for a reaction, until the GM says how it ended. */
const thrown = new WeakMap<Table, Throw & { key: string }>()
const throwKey = (by: Token, target: Token, w: Weapon): string => `${by.id}:${target.id}:${w.name.toLowerCase()}`
const modeOf = (formula: string): Throw['mode'] => (/^\s*2d20kh1/i.test(formula) ? 'advantage' : /^\s*2d20kl1/i.test(formula) ? 'disadvantage' : 'normal')

const MASTERY: Record<string, string> = {
  cleave: 'Cleave: once a turn, a second creature within 5 ft of it and in reach may be attacked too, without the modifier in the damage',
  nick: 'Nick: the extra attack of a light weapon costs no Bonus Action',
  push: 'Push: it may be moved 10 ft straight away, if Large or smaller',
  slow: 'Slow: its Speed drops by 10 ft until the attacker\'s next turn',
  topple: 'Topple: it makes a Constitution save or falls prone'
}

/** What the weapon's mastery does on a hit: Vex and Sap go on by themselves in a fight, the rest is told to the GM. */
async function mastered(t: Table, by: Token, target: Token, w: Weapon): Promise<string> {
  const m = masteryOn(t, w.sheet, w)
  if (!m || (t.tokenState(target).hp?.current ?? 1) <= 0) return ''
  if ((m === 'vex' || m === 'sap') && t.combat.current?.active) {
    const add = m === 'vex'
      ? { name: 'Vexed', look: 'marked:#e8ecf2', until: 'end_of_caster_turn' as const, effect: `Advantage on ${by.name}'s next attack roll against it.` }
      : { name: 'Sapped', look: 'staggered', until: 'start_of_caster_turn' as const, effect: 'Disadvantage on its next attack roll.' }
    return addStatus(t, { ...add, caster: by.id, targets: [target.id] })
  }
  return MASTERY[m] ? `(Weapon mastery, yours to settle. ${MASTERY[m]}.)` : ''
}

interface AttackOpts {
  /** The app makes this attack by itself and asks nothing. */
  quick?: boolean
  /** This attack was turned on somebody else halfway: no more things to weigh. */
  turned?: boolean
  /** Told when it hits. */
  landed?: () => void
}

/** Play an attack step. `then`: a step that follows its damage at once. */
export async function runAttack(t: Table, a: AttackInput, then?: Join, opts: AttackOpts = {}): Promise<string> {
  // A thrown weapon is in hand until the throw is over, also when it stops halfway for a reaction.
  const hands: { done?: () => void } = {}
  try {
    return await attackWith(t, a, hands, then, opts)
  } finally {
    hands.done?.()
  }
}

async function attackWith(t: Table, a: AttackInput, hands: { done?: () => void }, then: Join | undefined, opts: AttackOpts): Promise<string> {
  const p = checkAttack(t, a, opts)
  const { by, weapon: w } = p
  await keepAnswer(t, [p.target], a.defences)
  const target = t.scenes.findToken(p.target.id)
  const pf = t.family() === 'pf2e'
  const secret = by.hidden
  if (a.hit === undefined && !opts.quick) cantAct(t, by)
  if ((t.tokenState(target).hp?.current ?? 1) <= 0 && firstTime(t, `down:${target.id}:${t.combat.current?.round ?? 0}`)) {
    throw new HeldError(`${target.name} is down already. Pick another target, or send it again if ${by.name} really strikes a fallen creature.`)
  }
  const line = checkTarget(t, by.id, target.id, a.ignore_cover)
  const feet = line?.feet ?? 5
  const reach = reachOf(t, by, w)
  const { ranged } = goesFar(t, by, w, feet)
  const most = ranged ? (reach.longest ?? Infinity) : reach.near
  if (feet > most && !(!ranged && inReach(t, by, target, most)) && firstTime(t, `far:${by.id}:${by.cell}:${target.id}:${target.cell}:${w.name}`)) {
    throw new HeldError(`${target.name} is ${feet} ft away and ${w.name} ${ranged ? 'shoots' : 'reaches'} ${most} ft. Move ${by.name} first, or send it again as it is if it really gets there.`)
  }
  const lines: string[] = []
  // A challenged creature that goes for somebody else is struck first, and a hit turns its attack on the Eidolon.
  const faced = a.hit === undefined && !opts.quick ? await faceMe(t, by, target, most) : null
  if (faced?.to) {
    try {
      // What the GM gave was about the first target.
      return `${faced.text} ${await attackWith(t, { ...a, target: faced.to.id, ac: undefined, mode: undefined, defences: undefined }, hands, then, { ...opts, turned: true })}`
    } catch (err) {
      if (err instanceof HeldError) throw new HeldError(`${faced.text} ${err.message} ${turnedNote(faced.to)}`)
      throw err
    }
  }
  if (faced) lines.push(faced.text)
  const drawn = await drawForAttack(t, by, w, ranged)
  hands.done = drawn.done
  if (drawn.note) lines.push(drawn.note)
  let hit = a.hit ?? false
  let crit = hit && !!a.crit
  const name = `${by.name}: ${w.name} at ${target.name}`
  const shot = shotOf(w, ranged)
  const c = circumstances(t, p, a, line, ranged, feet)
  let how: Throw
  if (a.hit === undefined) {
    const past = pastCover(t, w.sheet, shot, line)
    const { ac, notes: acNotes, offGuard } = acAgainst(t, by, target, ranged, line, acOf(t, target, a.ac)!, past, reach.near)
    const map = attackPenalty(t, by, hasTrait(w, 'agile'), target)
    const given = a.to_hit ? a.to_hit.replace(/\s+/g, '').replace(/^(?![+-])/, '+') : ''
    // Bless and its like count by themselves; the GM who still adds the same die gets it once.
    const blessed = boons(t, by, 'attack').filter((b) => !given.includes(b.dice))
    const extra = `${given}${blessed.map((b) => b.dice).join('')}`
    c.notes.push(...blessed.map((b) => `${b.name} ${b.dice}`))
    const flank = ranged ? { formula: `${withMode(`1d20${w.bonus}`, c.mode)}`, note: '' } : withFlanking(t, withMode(`1d20${w.bonus}`, c.mode), by, target, c.cancelled)
    // What the player reads beside the roll: how it was thrown, never a number of their foe's.
    const shown = [c.mode === 'normal' ? '' : `with ${c.mode}`, c.challenge ?? '', map.note, flank.note].filter(Boolean).join(', ')
    const ammo = w.action?.ammo && w.sheet && !(w.swings && !ranged) ? await spendAmmo(t, w.sheet, w.action.ammo) : ''
    const flat = await flatCheck(t, by, target, line, a.mode)
    if (flat) lines.push(flat.text)
    const r = await luckyRoll(t, `${flank.formula}${plus(map.penalty)}${plus(c.mod)}${extra}`, `${name}${shown ? ` (${shown})` : ''}`, secret, flavour(w.parts), rerollsOnes(t, w.sheet))
    await countAttack(t, by)
    await strikeTaken(t, by, target)
    if (pf) {
      const d = degreeOfSuccess(r.total, ac, r.nat ?? undefined)
      hit = flat?.ok !== false && (d === 'success' || d === 'critical success')
      crit = hit && d === 'critical success'
    } else {
      hit = r.nat === 20 || (r.nat !== 1 && r.total >= ac)
      crit = hit && ((r.nat ?? 0) >= critFrom(t, w.sheet, shot, target) || c.critOnHit)
    }
    how = { mode: modeOf(flank.formula), offGuard, nat: r.nat }
    rememberStrike(t, by, target, w.name, hit)
    lines.push(`${name}: ${r.breakdown} vs AC ${ac}${acNotes.length ? ` (${acNotes.join(', ')})` : ''}, ${crit ? 'a critical hit' : hit ? 'a hit' : 'a miss'}.${[...c.notes, ...(shown ? [shown] : [])].length ? ` [${[...new Set([map.note, flank.note, ...c.notes])].filter(Boolean).join('; ')}.]` : ''}${ammo}${targetNote(line, past)}`)
    for (const s of c.spent) if (s.targets.length === 1) lines.push(await endStatusFull(t, s.id, ' (used)'))
    const g = hit && !a.no_reaction ? guards(t, target) : null
    if (g) {
      thrown.set(t, { ...how, key: throwKey(by, target, w) })
      throw new HeldError(
        `${lines.join(' ')} ${stopText(t, g)} ` +
          `Then send this attack again with ${crit ? 'hit: true, crit: true' : 'hit: true'} (hit: false if it is turned aside), and the rest of the turn after it.`
      )
    }
  } else {
    // Turned aside by the one who could: that was its reaction.
    const g = !hit && !pf && t.combat.current?.active ? guards(t, target) : null
    if (g?.who.length === 1) usedReaction(t, g.who[0])
    lines.push(`${name}: ${crit ? 'a critical hit' : hit ? 'a hit' : 'a miss'}.`)
    await strikeTaken(t, by, target, true)
    // The roll this answer is about, if the app made it.
    const was = thrown.get(t)
    thrown.delete(t)
    if (was?.key === throwKey(by, target, w)) how = was
    else {
      how = { mode: c.mode, offGuard: pf && acAgainst(t, by, target, ranged, line, 10, null, reach.near).offGuard, nat: null }
      rememberStrike(t, by, target, w.name, hit)
    }
  }
  if (hit) {
    opts.landed?.()
    lines.push(...[strikeLanded(t, by, target), guardianNote(t, by, target)].filter(Boolean))
  }

  // The damage is rolled first, so that its number shows as the blow lands.
  const noCrit = crit && immuneTo(defencesOf(t, target) ?? [], 'critical hits')
  // The GM's own damage counts as it was given: nothing is added to what they worked out.
  const whole = a.damage !== undefined && !!w.action
  const more = hit && !whole ? ridesAlong(t, { by, target, sheet: w.sheet, weapon: w, kind: shot.kind, ranged, ...how, said: a.extra_damage }, w.parts) : { parts: [], plus: 0, names: [] }
  const base = [...w.parts.map((x, i) => (i || !more.plus ? x : { ...x, dice: `${x.dice}${plus(more.plus)}` })), ...more.parts]
  const heavy = hit ? (crit && (!noCrit || pf) ? critParts(t, base, party(t, by), w.notes, { hero: !!w.sheet && w.sheet.kind !== 'npc', whole: noCrit }) : base) : []
  const { parts, names } = floors(t, w.sheet, w, shot.kind, ranged, crit && !noCrit && !whole ? [...heavy, ...critExtras(t, w.sheet, shot.kind, ranged, w.parts)] : heavy)
  // A graze still hurts after a miss.
  const graze = hit || whole || shot.kind !== 'weapon' || ranged ? null : grazes(t, w.sheet, w)
  if (graze) parts.push({ dice: `${graze}`, ...(w.parts[0]?.type ? { type: w.parts[0].type } : {}), from: 'Graze' })
  const dmg = parts.some((x) => !x.persistent) ? await rollDamage(t, parts, `${by.name}: ${w.name} damage${crit && !noCrit ? ', critical' : ''}`, secret, hit && !whole && savage(t, by, w.sheet, shot.kind)) : null
  // 2e: a Strike that hits deals at least 1.
  if (pf && hit && dmg?.rolled.length && dmg.rolled.every((x) => !x.amount)) dmg.rolled[0].amount = 1
  const counts = [...more.names, ...names]
  if (dmg) lines.push(`Damage: ${dmg.text}${noCrit ? ' (immune to critical hits: the ordinary dice)' : ''}.${counts.length ? ` [Counted: ${counts.join('; ')}.]` : ''}`)
  const play = playFor(t, by, w)
  const join = dmg ? 'blow' : then
  if (play.move) {
    lines.push(await castSpell(t, { spell: play.move.name, caster: by.id, target: target.id, hit, spend: false, weapon: w.name, ...(crit ? { crit: true } : {}) }, join))
  } else {
    const fx: EffectPlay = typeof play.effect === 'string' ? { preset: play.effect } : { ...(play.effect as EffectPlay) }
    await t.stage.step(() => effectStep(t, { ...fx, from: by.id, to: target.id, ignore_cover: true, ...(hit ? (crit ? { crit: true } : {}) : { miss: true }) }, { fromToken: by }), { join })
  }
  if (dmg) lines.push(await land(t, target, dmg.rolled, { tags: [...p.tags, ...(getsPast(t, target, w.parts, { by, name: w.name }, a.gets_past) ?? [])], join: then, cleave: hit && !ranged, attack: hit, pierce: ignoresResistance(t, w.sheet, shot.kind) }))
  if (hit) {
    lines.push(await mastered(t, by, target, w))
    if (w.action) lines.push(await challengeOnHit(t, by, target))
    lines.push(lasting(parts, target.name).trim())
    if (w.notes) lines.push(`(Its notes: ${cut(w.notes, 300)})`)
  }
  const on = [by, target].flatMap((tok) => runningOn(t, tok).filter((s) => s.effect && ON_BOTH.test(bearing(s.effect))).map((s) => `${s.name} on ${tok.name}: ${s.effect}`))
  if (on.length) lines.push(`(Not counted by the app: ${on.join('; ')}.)`)
  return lines.filter(Boolean).join(' ')
}

// ---------------------------------------------------------------- the player's own damage

interface Landed {
  item: string
  target: string
  crit: boolean
  at: number
}
/** The last hit of each sheet the player runs, until they roll its damage. */
const landed = new WeakMap<Table, Map<string, Landed>>()

/** Is the player's throwing weapon in their hand for this blow, not thrown? */
export function swung(t: Table, sheet: Sheet, what: { id: string }, by: Token | undefined, target: Token | undefined): boolean {
  const w = playerBearing(sheet, what.id)
  return !!w?.swings && !!by && !!target && !goesFar(t, by, w, sightLine(t, tokenSpot(by), tokenSpot(target)).feet).ranged
}

/** Athletics moves (Trip, Shove, Grapple) count as attacks. */
export const isWrestling = (act: Pick<Action, 'name' | 'notes'> | undefined): boolean => /\bathletics\b|\battack trait\b/i.test(act?.notes ?? '')

/** What the player's aimed roll is made with. */
export function playerBearing(sheet: Sheet, item: string): Bearing | undefined {
  const act = findIn(sheet.actions, item)
  if (act) return bearingOf(sheet, act)
  const sp = findIn(sheet.spells, item)
  return sp && { name: sp.name, ranged: !/^touch/i.test(sp.range ?? ''), notes: '', range: '', kind: 'spell', sheet }
}

/**
 * What the app adds to an attack the player aims: in 2e the multiple attack penalty, the weapon's traits, the range
 * and their conditions; in 5e their exhaustion. Advantage stays their own choice.
 */
/** 2e: a skill used on a creature (Demoralize, Bon Mot, Trip) is written "vs the target's Will DC": the save it is against. */
export const skillAgainst = (t: Table, act: Pick<Action, 'notes'> | undefined): string | null => {
  const m = t.family() === 'pf2e' ? /\bvs\.? [^.;]{0,30}?\b(will|fortitude|reflex) dc\b/i.exec(act?.notes ?? '') : null
  return m ? saveName(t, m[1]) : null
}

/** That DC on a creature with a sheet: 10, its save, and what its conditions take off. */
export function saveDcOf(t: Table, tok: Token, save: string): number | undefined {
  const sheet = t.linkedSheet(tok)
  const sys = t.sheets.system
  if (!sheet || !sys) return undefined
  try {
    const bonus = rollSpec(sheet, sys, findNamedRoll(sheet, sys, save)).formula.replace(/^1?d20/i, '')
    const cond = conditionsOf(t, tok)
    const own = save === 'Reflex' ? 'Clumsy' : save === 'Fortitude' ? 'Drained' : 'Stupefied'
    return 10 + Number(bonus || 0) - Math.max(...['Frightened', 'Sickened', own].map((c) => conditionValue(cond, c)))
  } catch {
    return undefined
  }
}

export function playerMods(t: Table, sheet: Sheet, item: string, by: Token | undefined, target: Token | undefined): { mod: string; notes: string[] } {
  const w = playerBearing(sheet, item)
  if (!w || !by || !target || by.id === target.id) return { mod: '', notes: [] }
  const line = sightLine(t, tokenSpot(by), tokenSpot(target))
  const skill = skillAgainst(t, w.action)
  if (skill) {
    // Not a Strike: only fear and sickness count, and the penalty for the wrestling moves.
    const map = isWrestling(w.action) ? attackPenalty(t, by, false) : { penalty: 0, note: '' }
    const worst = Math.max(...['Frightened', 'Sickened'].map((c) => conditionValue(conditionsOf(t, by), c)))
    return { mod: `${plus(map.penalty)}${plus(-worst)}`, notes: [map.note, worst ? `conditions -${worst}` : ''].filter(Boolean) }
  }
  const map = attackPenalty(t, by, hasTrait(w, 'agile'), target)
  if (t.family() !== 'pf2e') {
    const tired = Number(sheet.values.exhaustion ?? 0) * 2
    return { mod: plus(-tired), notes: tired ? [`exhaustion -${tired}`] : [] }
  }
  const c = circumstances(t, { by, target, weapon: w }, {}, line, goesFar(t, by, w, line.feet).ranged, line.feet)
  return { mod: `${plus(map.penalty)}${plus(c.mod)}`, notes: [map.note, ...c.notes].filter(Boolean) }
}

/**
 * 5e: the player's ranged attack with a foe right beside them has disadvantage, whomever they shoot at; it cancels an advantage.
 * Only a foe they can see counts, so that the roll never gives away one they can't. `cancelled`: the two have met already.
 */
export function withCloseFoe(t: Table, formula: string, sheet: Sheet, item: string, by: Token | undefined, target: Token | undefined, cancelled = false): { formula: string; note: string; cancelled: boolean } {
  const none = { formula, note: '', cancelled }
  const f = formula.replace(/\s+/g, '')
  const w = playerBearing(sheet, item)
  if (cancelled || t.family() === 'pf2e' || !w || !by || !/^1?d20\b|^2d20k[hl]1\b/i.test(f)) return none
  const kind = w.kind ?? shotKind(sheet, w.action)
  if (kind === 'spell' && MELEE_SPELL.test(w.name)) return none
  // Without a target on the map nobody knows whether a dagger was thrown: it counts as swung.
  const ranged = target ? goesFar(t, by, w, sightLine(t, tokenSpot(by), tokenSpot(target)).feet).ranged : w.ranged && !w.swings
  if (!ranged || shootsUpClose(t, sheet, { ...shotOf(w, ranged), kind })) return none
  const near = closeFoes(t, by).find((x) => t.canSee(x))
  if (!near) return none
  const why = `${near.name} is right beside ${by.name}`
  if (/^2d20kh1/i.test(f)) return { formula: f.replace(/^2d20kh1/i, '1d20'), note: `${why}, which cancels the advantage`, cancelled: true }
  return { formula: /^2d20kl1/i.test(f) ? formula : withMode(f, 'disadvantage'), note: `${why}, with disadvantage`, cancelled: false }
}

export function rememberHit(t: Table, sheetId: string, hit: Omit<Landed, 'at'> | null): void {
  const m = landed.get(t) ?? new Map<string, Landed>()
  landed.set(t, m)
  if (hit) m.set(sheetId.toLowerCase(), { ...hit, at: Date.now() })
  else m.delete(sheetId.toLowerCase())
}

const SPELL_TYPES: [RegExp, string][] = [
  [/fire bolt|produce flame|scorching ray|flame|burning|fireball|sear/i, 'fire'],
  [/frost|ice knife|chill metal/i, 'cold'],
  [/eldritch blast|spiritual weapon|magic missile|force|disintegrate/i, 'force'],
  [/shocking grasp|witch bolt|lightning/i, 'lightning'],
  [/guiding bolt|starry wisp|sacred/i, 'radiant'],
  [/chill touch|inflict wounds|vampiric touch/i, 'necrotic'],
  [/poison spray|ray of sickness/i, 'poison'],
  [/acid/i, 'acid'],
  [/thorn whip/i, 'piercing']
]

/** What kind of damage a spell on a sheet does, as far as the sheet or its name tells. */
function spellType(sp: Spell): string | undefined {
  const said = damageType(sp.damageType) ?? (sp.traits ?? []).map((x) => damageType(x)).find(Boolean) ?? damageType(/\b([a-z]+) damage/i.exec(sp.notes ?? '')?.[1])
  return said ?? SPELL_TYPES.find(([re]) => re.test(sp.name))?.[1]
}

/** The player's damage roll for a sheet's attack or spell, kind by kind. */
export function playerParts(t: Table, sheet: Sheet, what: { kind: string; id: string }, crit: boolean): DicePart[] {
  const act = what.kind === 'damage' ? findIn(sheet.actions, what.id) : undefined
  const sp = what.kind === 'spellDamage' ? findIn(sheet.spells, what.id) : undefined
  const parts = act ? sheetDamage(t, sheet, act) : sp ? sheetDamage(t, sheet, { damage: sp.damage, damageType: spellType(sp) }) : []
  const w = playerBearing(sheet, what.id)
  if (!w) return crit ? critParts(t, parts, 'party', act?.notes) : parts
  const kind = w.kind ?? shotKind(sheet, act)
  const big = crit ? [...critParts(t, parts, 'party', act?.notes, { hero: true }), ...critExtras(t, sheet, kind, w.ranged && !w.swings, parts)] : parts
  return floors(t, sheet, w, kind, w.ranged && !w.swings, big).parts
}

/** The player missed with a weapon that grazes: the scratch comes off its target. */
export async function playerGraze(t: Table, sheet: Sheet, act: Action, tok: Token): Promise<void> {
  const amount = grazes(t, sheet, { name: act.name, range: act.range, notes: act.notes, action: act })
  if (!amount) return
  const type = damageType(act.damageType) ?? parseDamage(act.damage ?? '', act.damageType)[0]?.type
  const parts: DicePart[] = [{ dice: `${amount}`, ...(type ? { type } : {}) }]
  const tags = weaponTags(`${act.name} ${act.notes ?? ''}`)
  const from = playerTokenFor(t, sheet.id)
  const who = from && { by: from, name: act.name }
  if (targetQuestions(t, tok, parts, {}, true, tags, who).length) {
    await t.events.append('sheet', `${act.name} grazes ${tok.name} on the miss: ${amount} ${type ?? ''} damage. The app has NOT taken it off: use a damage step.`)
    return
  }
  const line = await t.stage.section(() => land(t, tok, parts.map((p) => ({ ...p, amount })), { tags: [...tags, ...(getsPast(t, tok, parts, who, undefined) ?? [])], pierce: ignoresResistance(t, sheet, 'weapon') }), 0, { anyTab: true })
  await t.events.append('sheet', `${act.name} grazes ${tok.name} on the miss: ${amount} ${type ?? ''} damage, taken off already: ${line}`)
}

/**
 * the player rolled damage: when it belongs to the hit they just made, it comes off the target. What the app can't settle
 * goes to the GM as before. `rolls`: one total for each part that isn't lasting damage.
 */
export async function playerDamageRolled(t: Table, sheetId: string, item: string, parts: DicePart[], rolls: number[], opts: { crit: boolean; waitMs?: number }): Promise<void> {
  // They may press Damage while the attack's dice still roll: the hit is known once both have landed.
  if (opts.waitMs) await new Promise((r) => setTimeout(r, Math.min(8000, opts.waitMs ?? 0)))
  const last = landed.get(t)?.get(sheetId.toLowerCase())
  if (!last || last.item.toLowerCase() !== item.toLowerCase() || Date.now() - last.at > 15 * 60_000) return
  rememberHit(t, sheetId, null)
  const sheet = t.sheets.find(sheetId)
  const tok = t.scene?.tokens.find((x) => x.id === last.target)
  if (!sheet || !playerRuns(sheet) || !tok) return
  const now = parts.filter((p) => !p.persistent)
  const what = findIn(sheet.actions, item) ?? findIn(sheet.spells, item)
  const text = now.map((p, i) => `${rolls[i]}${p.type ? ` ${p.type}` : ''}`).join(' and ')
  const tags = weaponTags(`${what?.name ?? ''} ${what?.notes ?? ''}`)
  const defs = defencesOf(t, tok)
  const guard = guards(t, tok)
  const from = playerTokenFor(t, sheet.id)
  const who = from && what ? { by: from, name: what.name } : undefined
  const q = targetQuestions(t, tok, now, {}, true, tags, who)
  if (opts.crit && defs && immuneTo(defs, 'critical hits')) q.push('It is immune to critical hits.')
  if (guard) q.push(`It could react (${guard.names}): decide.`)
  if (q.length) {
    await t.events.append('sheet', `${t.playerName}'s ${what?.name ?? item} dealt ${text} damage to ${tok.name}. The app has NOT taken it off: ${q.join(' ')} Then take it off with a damage step: {type: "damage", what: "${what?.name ?? item}", damage: "${text.replace(/ and /g, ' + ')}", targets: ["${tok.id}"]${from ? `, by: "${from.id}"` : ''}, ...}.`)
    return
  }
  const line = await t.stage.section(() => land(t, tok, now.map((p, i) => ({ ...p, amount: rolls[i] })), { tags: [...tags, ...(getsPast(t, tok, now, who, undefined) ?? [])], attack: true, pierce: ignoresResistance(t, sheet, playerBearing(sheet, item)?.kind ?? 'weapon'), cleave: what !== undefined && 'attack' in what && !isRanged(what as Action) }), 0, { anyTab: true })
  await t.events.append('sheet', `${t.playerName}'s ${what?.name ?? item} dealt ${text} damage, taken off already: ${line}${lasting(parts, tok.name)} (Damage from features they add on top is still yours: an hp step.)`)
}

/** What the app still has to be told about the fighters, so that it need not stop the first blow for it. */
export function fightGaps(t: Table): string {
  const c = t.combat.current
  if (!c?.active) return ''
  const gaps = c.entries.flatMap((e) => {
    const tok = t.scene?.tokens.find((x) => x.id === e.tokenId)
    if (!tok) return []
    const miss = [acOf(t, tok) === undefined ? 'AC' : '', t.tokenState(tok).hp?.max ? '' : 'HP', defencesOf(t, tok) ? '' : 'defences'].filter(Boolean)
    return miss.length ? [`${tok.name} (${miss.join(', ')})`] : []
  })
  return gaps.length ? `\n\nSo the app can settle attacks, still missing: ${gaps.join('; ')}. Give them now: update_token ac, hp, defences (or update_sheet set defences); "none" when it resists nothing.` : ''
}
