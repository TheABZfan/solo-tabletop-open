import { conditionValue, degreeOfSuccess } from '../shared/gameSystems'
import { damageType, immuneTo, parseDamage, weaponTags, type DicePart } from '../shared/defences'
import { weaponEffectFor } from '../shared/effects'
import { sizeSquares, type TokenSize } from '../shared/geometry'
import { guardReactions } from '../shared/kitCard'
import type { Token } from '../shared/scene'
import { diceFrom, evalFormula, findIn, makeCalc, playerRuns, type Action, type Sheet, type Spell } from '../shared/sheet'
import { spend } from '../shared/sheetOps'
import { isRanged, withMode } from '../shared/sheetRolls'
import { findSpellEntry, moveForAction, type SpellEntry } from '../shared/spellBook'
import type { Join } from '../shared/stage'
import { defencesOf } from './defences'
import { effectStep, type EffectPlay } from './effectsRun'
import { flankingWith, withFlanking } from './flanking'
import { freeAmmo } from './houseRules'
import { TableError } from './jsonStore'
import type { AttackInput } from './spellShapes'
import { plus, stageRoll } from './stageDice'
import type { Table } from './table'
import { checkTarget, sightLine, targetNote, tokenSpot, type SightLine } from './tableCover'
import { HeldError, ask, conditionsOf, critParts, firstTime, flavour, has, keepAnswer, land, lasting, playersOwn, party, rollDamage, targetQuestions } from './tableDamage'
import { acOf, castSpell } from './tableSpells'
import { statusList } from './tableStatuses'
import { drawForAttack } from './tableHands'
import { challengeOnHit } from './eidolonChallenge'
import { faceMe, turnedNote } from './faceMe'
import { challengeOn, isChallenge } from './challenged'

// The attack step: the GM names who, whom and with what, and the app does the rest. It looks first for anything it
// can't settle and asks the GM before a die is thrown; after a hit it stops for a reaction that could turn the blow.

interface Weapon {
  name: string
  /** "+5" */
  bonus: string
  parts: DicePart[]
  ranged: boolean
  notes: string
  range: string
  action?: Action
  sheet?: Sheet
}

interface Plan {
  by: Token
  target: Token
  weapon: Weapon
  tags: string[]
}

const evalBonus = (t: Table, sheet: Sheet, a: Action): string => plus(evalFormula(a.attack!, makeCalc(sheet, t.sheets.system!)))

/** The damage an attack on a sheet always deals: its own dice and what comes on top. */
export function sheetDamage(t: Table, sheet: Sheet, a: Pick<Action, 'damage' | 'damageType' | 'extraDamage'>): DicePart[] {
  const calc = makeCalc(sheet, t.sheets.system!)
  // Braces are worked out one by one, so that the words between them keep their spaces.
  const fill = (s: string): string => s.replace(/\{[^{}]+\}/g, (m) => diceFrom(m, calc)).replace(/\+\s*-/g, '-')
  return [...(a.damage ? parseDamage(fill(a.damage), a.damageType) : []), ...(a.extraDamage ? parseDamage(fill(a.extraDamage), a.damageType) : [])]
}

function weaponOf(t: Table, by: Token, a: AttackInput): Weapon {
  const sheet = t.linkedSheet(by)
  const attacks = (sheet?.actions ?? []).filter((x) => x.attack !== undefined && x.attack !== '')
  const key = a.weapon?.trim().toLowerCase()
  const action = key ? (findIn(attacks, key) ?? attacks.find((x) => x.name.toLowerCase().startsWith(key))) : attacks.length === 1 ? attacks[0] : undefined
  if (action && sheet && t.sheets.system) {
    return {
      name: action.name,
      bonus: a.attack_bonus !== undefined ? plus(a.attack_bonus) : evalBonus(t, sheet, action),
      parts: a.damage !== undefined ? parseDamage(a.damage, action.damageType) : sheetDamage(t, sheet, action),
      ranged: a.ranged ?? isRanged(action),
      notes: action.notes ?? '',
      range: action.range ?? '',
      action,
      sheet
    }
  }
  if (a.attack_bonus === undefined || a.damage === undefined) {
    throw new TableError(
      attacks.length
        ? `${a.weapon ? `${by.name}'s sheet has no attack "${a.weapon}"` : `Say which weapon`}. It has: ${attacks.map((x) => x.name).join(', ')}. For anything else give attack_bonus and damage.`
        : `${by.name} has no attacks on a sheet: give weapon (its name), attack_bonus and damage ("1d6+2 slashing").`
    )
  }
  return { name: a.weapon ?? 'attack', bonus: plus(a.attack_bonus), parts: parseDamage(a.damage), ranged: a.ranged ?? false, notes: '', range: '', sheet }
}

// ---------------------------------------------------------------- questions for the GM

const ON_ATTACK = /\b(advantage|bonus|penalty|extra|additional|adds?|more|plus)\b[^.]{0,80}\b(attack rolls?|damage|strikes?|to hit)\b|sneak attack|pack tactics|\brag(?:e|ing)\b|smite/i
const ON_DEFENCE = /attack(?:s| rolls?)?[^.]{0,40}\b(?:against|targeting) (?:it|him|her|them|you|the)\b|disadvantage[^.]{0,40}attack|reduc\w+[^.]{0,60}damage|half (?:of )?the damage/i
const ON_BOTH = /attack|\bac\b|armou?r|damage|roll|\bhit|resist|strike|conceal|invisible|cover/i

const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/** Things on the sheets that may change this attack, each asked about once a fight. */
function situational(t: Table, p: Plan, a: AttackInput): string[] {
  const out: string[] = []
  const list = (tok: Token, re: RegExp, key: string): string[] => {
    const sheet = t.linkedSheet(tok)
    if (!sheet) return []
    return sheet.features
      .filter((f) => !['defenses', 'save-bonus'].includes(f.id) && !/react/i.test(f.kind ?? '') && re.test(`${f.name}. ${f.text ?? ''}`) && firstTime(t, `${key}:${sheet.id}:${f.id}`))
      .map((f) => (f.text ? `${f.name} ("${cut(f.text.replace(/\s+/g, ' '), 110)}")` : f.name))
  }
  const mine = list(p.by, ON_ATTACK, 'by')
  if (mine.length) out.push(`${p.by.name} has ${mine.join('; ')}.`)
  const theirs = list(p.target, ON_DEFENCE, 'to')
  if (theirs.length) out.push(`${p.target.name} has ${theirs.join('; ')}.`)
  for (const [tok, key] of [[p.by, 'by'], [p.target, 'to']] as const) {
    for (const s of runningOn(t, tok)) {
      if (ON_BOTH.test(`${s.name} ${s.effect ?? ''}`) && firstTime(t, `status:${s.id}:${key}`)) out.push(`${tok.name} is under ${s.name}${s.effect ? ` (${s.effect})` : ''}.`)
    }
    const odd = conditionsOf(t, tok).filter((c) => has([c], 'concealed', 'hidden', 'undetected', 'dazzled', 'grappled') && !(key === 'to' && has([c], 'grappled')))
    if (odd.length && firstTime(t, `odd:${tok.id}:${odd.join()}`)) out.push(`${tok.name} is ${odd.join(' and ')}: a flat check or disadvantage may be due.`)
  }
  // "plus 1d6 poison on a failed save" in the attack's notes, which nobody has put in numbers.
  const w = p.weapon
  if (w.action && !w.action.extraDamage && a.extra_damage === undefined && a.damage === undefined && /(?<!deadly |fatal )\b\d+d\d+/i.test(w.notes) && firstTime(t, `notes:${w.sheet!.id}:${w.action.id}`)) {
    out.push(`${w.name}'s notes speak of more dice: "${cut(w.notes, 200)}". If they always count, put them on the attack as extraDamage (update_sheet).`)
  }
  if (!out.length) return []
  return [`Weigh these: ${out.join(' ')} Then send it again, with mode, to_hit or extra_damage if one counts now, or just as it is.`]
}

const runningOn = (t: Table, tok: Token): { id: string; name: string; effect?: string }[] =>
  // A status that only puts a condition on is counted as that condition.
  // A challenge is counted by the attack itself.
  statusList(t).filter((s) => !s.conditions.length && !isChallenge(s) && s.targets.some((x) => x.token === tok.id || (!!x.sheet && x.sheet.toLowerCase() === tok.sheet?.toLowerCase())))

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
  if (a.hit !== false) q.push(...targetQuestions(t, target, weapon.parts, a, true, p.tags))
  if (a.hit === undefined && !how.turned) q.push(...situational(t, p, a))
  ask(q)
  return p
}

// ---------------------------------------------------------------- the roll

const DOWN = ['blinded', 'paralyzed', 'petrified', 'restrained', 'stunned', 'unconscious']

/** How far it reaches in feet: up close, and the two ranges of a shot or throw. */
function reachOf(t: Table, by: Token, w: Weapon): { near: number; far?: number; longest?: number; step?: number } {
  const s = `${w.range} ${w.notes}`
  const feet = Number(/reach (\d+)/i.exec(s)?.[1] ?? 0) || (w.ranged ? 0 : Number(/^\s*(\d+)\s*(?:ft|feet)/i.exec(w.range)?.[1] ?? 0))
  const near = feet || (t.scene!.grid.feet || 5) * (!w.action && sizeSquares(by.size as TokenSize) > 1 ? 2 : 1)
  const two = /(\d+)\s*\/\s*(\d+)/.exec(s)
  if (two) return { near, far: Number(two[1]), longest: Number(two[2]) }
  const inc = /(?:range(?: increment)?|thrown) (\d+)/i.exec(s) ?? (w.ranged ? /(\d+)\s*(?:ft|feet)/i.exec(w.range) : null)
  if (!inc) return { near }
  const n = Number(inc[1])
  return t.family() === 'pf2e' ? { near, step: n, longest: /increment|thrown/i.test(s) ? n * 6 : n } : { near, far: n, longest: n }
}

/** The target's AC against this attacker: cover, and in 2e what its conditions take off. */
export function acAgainst(t: Table, by: Token, target: Token, ranged: boolean, line: SightLine | null, base: number): { ac: number; notes: string[] } {
  const notes: string[] = []
  let ac = base
  const pf = t.family() === 'pf2e'
  const cover = !line || line.cover === 'none' || line.cover === 'total' ? 0 : pf ? (line.cover === 'three-quarters' ? 4 : line.behind.length ? 1 : 2) : line.cover === 'three-quarters' ? 5 : 2
  if (cover) {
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
    const ally = ranged ? null : flankingWith(t, by, target)
    if (ally || has(cond, 'off-guard', 'flat-footed', 'grabbed', 'restrained', 'prone', 'paralyzed', 'unconscious')) {
      ac -= 2
      notes.push(`off-guard${ally ? ` (flanked with ${ally.name})` : ''} -2`)
    }
  }
  return { ac, notes }
}

/** 2e: the multiple attack penalty for this attack, when it is the creature's own turn. */
export function attackPenalty(t: Table, by: Token, agile: boolean): { penalty: number; note: string } {
  const c = t.combat.current
  const e = t.family() === 'pf2e' && c?.active ? c.entries[c.turn] : undefined
  const n = e?.tokenId === by.id ? Math.min(2, e.attacks ?? 0) : 0
  const penalty = -n * (agile ? 4 : 5)
  return { penalty, note: n ? `${n === 1 ? 'second' : 'third'} attack ${penalty}` : '' }
}

/** 2e: this creature has made an attack on its turn. */
export async function countAttack(t: Table, by: Token): Promise<void> {
  const c = t.combat.current
  const e = t.family() === 'pf2e' && c?.active ? c.entries[c.turn] : undefined
  if (!e || e.tokenId !== by.id) return
  await t.combat.update((x) => ({ next: { ...x, entries: x.entries.map((y) => (y.id === e.id ? { ...y, attacks: (y.attacks ?? 0) + 1 } : y)) }, result: null }))
}

/** Everything about where they stand and how they are that bears on the roll. Refuses what can't be done from here. */
function circumstances(t: Table, p: Plan, a: AttackInput, line: SightLine | null, ranged: boolean, feet: number): { mode: 'normal' | 'advantage' | 'disadvantage'; mod: number; notes: string[]; critOnHit: boolean; challenge?: string; cancelled?: boolean } {
  const { by, target, weapon } = p
  const notes: string[] = []
  const pf = t.family() === 'pf2e'
  const mine = conditionsOf(t, by)
  const theirs = conditionsOf(t, target)
  let mod = 0
  const r = reachOf(t, by, weapon)
  if (pf) {
    const worst = Math.max(...['Frightened', 'Sickened', ranged ? 'Clumsy' : 'Enfeebled'].map((c) => conditionValue(mine, c)))
    if (worst) notes.push(`conditions -${worst}`)
    mod -= worst
    if (has(mine, 'prone')) {
      mod -= 2
      notes.push('prone -2')
    }
    const steps = ranged && r.step ? Math.max(0, Math.ceil(feet / r.step) - 1) : 0
    if (steps) {
      mod -= steps * 2
      notes.push(`range -${steps * 2}`)
    }
    return { mode: a.mode ?? 'normal', mod, notes, critOnHit: false }
  }
  const tired = Number(p.weapon.sheet?.values.exhaustion ?? 0) * 2
  if (tired) {
    mod -= tired
    notes.push(`exhaustion -${tired}`)
  }
  const critOnHit = feet <= 5 && has(theirs, 'paralyzed', 'unconscious')
  const challenge = challengeOn(t, by, target)
  if (a.mode) {
    // The GM's advantage is cancelled by a challenge; "normal" is a ruling and stands.
    if (challenge && a.mode === 'advantage') return { mode: 'normal', mod, notes: [...notes, `${by.name} is ${challenge}, which cancels the advantage`], critOnHit, challenge, cancelled: true }
    return { mode: a.mode, mod, notes, critOnHit, ...(challenge && a.mode === 'disadvantage' ? { challenge } : {}) }
  }
  const good: string[] = []
  const bad: string[] = []
  if (challenge) bad.push(`${by.name} is ${challenge}`)
  for (const c of ['blinded', 'frightened', 'poisoned', 'prone', 'restrained']) if (has(mine, c)) bad.push(`${by.name} is ${c}`)
  if (has(mine, 'invisible')) good.push(`${by.name} is invisible`)
  for (const c of DOWN) if (has(theirs, c)) good.push(`${target.name} is ${c}`)
  if (has(theirs, 'prone') && !has(theirs, 'unconscious')) (feet <= 5 ? good : bad).push(`${target.name} is prone`)
  if (has(theirs, 'invisible')) bad.push(`${target.name} is invisible`)
  if (line?.unseen) bad.push(`${by.name} can't see ${target.name}`)
  if (by.hidden || sightLine(t, tokenSpot(target), tokenSpot(by)).unseen) good.push(`${target.name} can't see ${by.name}`)
  if (ranged) {
    if (r.far && feet > r.far) bad.push('long range')
    const near = (t.scene?.tokens ?? []).find((x) => x.id !== by.id && party(t, x) !== party(t, by) && (t.tokenState(x).hp?.current ?? 1) > 0 && !has(conditionsOf(t, x), ...DOWN.slice(1, 3), 'stunned', 'unconscious', 'incapacitated') && !x.hidden && sightLine(t, tokenSpot(by), tokenSpot(x)).feet <= 5 && x.kind !== 'object')
    if (near) bad.push(`${near.name} is right beside ${by.name}`)
  }
  if (good.length) notes.push(`advantage: ${good.join(', ')}`)
  if (bad.length) notes.push(`disadvantage: ${bad.join(', ')}`)
  return { mode: good.length && !bad.length ? 'advantage' : bad.length && !good.length ? 'disadvantage' : 'normal', mod, notes, critOnHit, cancelled: good.length > 0 && bad.length > 0, ...(challenge ? { challenge } : {}) }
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

/** Reactions that could turn or soften a blow on this creature, by who has them. */
export function guards(t: Table, target: Token): { names: string; his: boolean } | null {
  const ready = (tok: Token): boolean => {
    const e = t.combat.current?.active ? t.combat.current.entries.find((x) => x.tokenId === tok.id) : undefined
    return e?.reaction !== false && (t.tokenState(tok).hp?.current ?? 1) > 0 && !has(conditionsOf(t, tok), 'incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious')
  }
  const bits: string[] = []
  let his = false
  const side = party(t, target)
  for (const tok of t.scene?.tokens ?? []) {
    const self = tok.id === target.id
    const sheet = t.linkedSheet(tok)
    // Beside the target itself, only their own side's guardians (their Eidolon, a companion who shields others).
    if (!sheet || !ready(tok) || (!self && (side !== 'party' || party(t, tok) !== 'party' || tok.hidden))) continue
    const names = guardReactions(sheet, !self)
    if (!names.length) continue
    bits.push(`${tok.name}: ${names.join(', ')}`)
    his ||= playersOwn(t, tok)
  }
  return bits.length ? { names: bits.join('; '), his } : null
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
  if ((t.tokenState(target).hp?.current ?? 1) <= 0 && firstTime(t, `down:${target.id}:${t.combat.current?.round ?? 0}`)) {
    throw new HeldError(`${target.name} is down already. Pick another target, or send it again if ${by.name} really strikes a fallen creature.`)
  }
  const line = checkTarget(t, by.id, target.id, a.ignore_cover)
  const feet = line?.feet ?? 5
  const reach = reachOf(t, by, w)
  // A dagger or a javelin at someone out of reach is thrown.
  const ranged = w.ranged || (feet > reach.near && !!reach.longest)
  const most = ranged ? (reach.longest ?? Infinity) : reach.near
  if (feet > most && firstTime(t, `far:${by.id}:${by.cell}:${target.id}:${target.cell}:${w.name}`)) {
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
  if (a.hit === undefined) {
    const { ac, notes: acNotes } = acAgainst(t, by, target, ranged, line, acOf(t, target, a.ac)!)
    const c = circumstances(t, p, a, line, ranged, feet)
    const map = attackPenalty(t, by, /\bagile\b/i.test(w.notes))
    const extra = a.to_hit ? a.to_hit.replace(/\s+/g, '').replace(/^(?![+-])/, '+') : ''
    const flank = ranged ? { formula: `${withMode(`1d20${w.bonus}`, c.mode)}`, note: '' } : withFlanking(t, withMode(`1d20${w.bonus}`, c.mode), by, target, c.cancelled)
    // What the player reads beside the roll: how it was thrown, never a number of their foe's.
    const shown = [c.mode === 'normal' ? '' : `with ${c.mode}`, c.challenge ?? '', map.note, flank.note].filter(Boolean).join(', ')
    const ammo = w.action?.ammo && w.sheet ? await spendAmmo(t, w.sheet, w.action.ammo) : ''
    const r = await stageRoll(t, `${flank.formula}${plus(map.penalty)}${plus(c.mod)}${extra}`, `${name}${shown ? ` (${shown})` : ''}`, secret, flavour(w.parts))
    await countAttack(t, by)
    if (pf) {
      const d = degreeOfSuccess(r.total, ac, r.nat ?? undefined)
      hit = d === 'success' || d === 'critical success'
      crit = d === 'critical success'
    } else {
      hit = r.nat === 20 || (r.nat !== 1 && r.total >= ac)
      crit = hit && (r.nat === 20 || c.critOnHit)
    }
    lines.push(`${name}: ${r.breakdown} vs AC ${ac}${acNotes.length ? ` (${acNotes.join(', ')})` : ''}, ${crit ? 'a critical hit' : hit ? 'a hit' : 'a miss'}.${[...c.notes, ...(shown ? [shown] : [])].length ? ` [${[...new Set([map.note, flank.note, ...c.notes])].filter(Boolean).join('; ')}.]` : ''}${ammo}${targetNote(line)}`)
    const g = hit && !a.no_reaction ? guards(t, target) : null
    if (g) {
      throw new HeldError(
        `${lines.join(' ')} ${stopText(t, g)} ` +
          `Then send this attack again with ${crit ? 'hit: true, crit: true' : 'hit: true'} (hit: false if it is turned aside), and the rest of the turn after it.`
      )
    }
  } else lines.push(`${name}: ${crit ? 'a critical hit' : hit ? 'a hit' : 'a miss'}.`)
  if (hit) opts.landed?.()

  // The damage is rolled first, so that its number shows as the blow lands.
  const noCrit = crit && immuneTo(defencesOf(t, target) ?? [], 'critical hits')
  const parts = hit ? (crit && !noCrit ? critParts(t, w.parts, party(t, by), w.notes) : w.parts) : []
  const dmg = parts.some((x) => !x.persistent) ? await rollDamage(t, parts, `${by.name}: ${w.name} damage${crit && !noCrit ? ', critical' : ''}`, secret) : null
  if (dmg) lines.push(`Damage: ${dmg.text}${noCrit ? ' (immune to critical hits: the ordinary dice)' : ''}.`)
  const play = playFor(t, by, w)
  const join = dmg ? 'blow' : then
  if (play.move) {
    lines.push(await castSpell(t, { spell: play.move.name, caster: by.id, target: target.id, hit, spend: false, weapon: w.name, ...(crit ? { crit: true } : {}) }, join))
  } else {
    const fx: EffectPlay = typeof play.effect === 'string' ? { preset: play.effect } : { ...(play.effect as EffectPlay) }
    await t.stage.step(() => effectStep(t, { ...fx, from: by.id, to: target.id, ignore_cover: true, ...(hit ? (crit ? { crit: true } : {}) : { miss: true }) }, { fromToken: by }), { join })
  }
  if (dmg) lines.push(await land(t, target, dmg.rolled, { tags: [...p.tags, ...(a.gets_past ?? [])], join: then, cleave: !ranged }))
  if (hit) {
    if (w.action) lines.push(await challengeOnHit(t, by, target))
    lines.push(lasting(parts, target.name).trim())
    if (w.notes) lines.push(`(Its notes: ${cut(w.notes, 300)})`)
  }
  const on = [by, target].flatMap((tok) => runningOn(t, tok).filter((s) => s.effect && ON_BOTH.test(s.effect)).map((s) => `${s.name} on ${tok.name}: ${s.effect}`))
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
  return crit ? critParts(t, parts, 'party', act?.notes) : parts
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
  const q = targetQuestions(t, tok, now, {}, true, tags)
  if (opts.crit && defs && immuneTo(defs, 'critical hits')) q.push('It is immune to critical hits.')
  if (guard) q.push(`It could react (${guard.names}): decide.`)
  if (q.length) {
    await t.events.append('sheet', `${t.playerName}'s ${what?.name ?? item} dealt ${text} damage to ${tok.name}. The app has NOT taken it off: ${q.join(' ')} Then take it off with a damage step: {type: "damage", what: "${what?.name ?? item}", damage: "${text.replace(/ and /g, ' + ')}", targets: ["${tok.id}"], ...}.`)
    return
  }
  const line = await t.stage.section(() => land(t, tok, now.map((p, i) => ({ ...p, amount: rolls[i] })), { tags, cleave: what !== undefined && 'attack' in what && !isRanged(what as Action) }), 0, { anyTab: true })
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
