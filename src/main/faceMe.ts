import type { Token } from '../shared/scene'
import { isRanged } from '../shared/sheetRolls'
import { isChallenge } from './challenged'
import { defencesOf } from './defences'
import type { Table } from './table'
import { runAttack } from './tableAttack'
import { sightLine, tokenSpot } from './tableCover'
import { HeldError, already, conditionsOf, firstTime, has } from './tableDamage'
import { heldAttacks } from './tableHands'
import { acOf, castSpell } from './tableSpells'
import { statusList } from './tableStatuses'

// Bond of the Bulwark, Face Me (level 7): a challenged creature within the Eidolon's reach attacks somebody else. The
// Eidolon strikes it first, without its Reaction, and a hit turns that attack on the Eidolon. Once a round for each
// creature. The app plays it before the attack is rolled, whoever runs the Eidolon.

export const FACE_ME = 'Face Me'

const same = (t: Table, w: { token?: string; sheet?: string }, tok: Token): boolean => w.token === tok.id || (!!w.sheet && w.sheet.toLowerCase() === tok.sheet?.toLowerCase())
const standing = (t: Table, tok: Token): boolean => (t.tokenState(tok).hp?.current ?? 1) > 0

/** The melee attack it makes: the weapon in hand, else its own claws or fists. */
function strikeOf(t: Table, tok: Token): { name: string; reach: number } | undefined {
  const melee = (t.linkedSheet(tok)?.actions ?? []).filter((a) => a.attack !== undefined && a.attack !== '' && a.damage && !isRanged(a))
  const held = heldAttacks(t, tok)
  const a = melee.find((x) => held.includes(x.id)) ?? melee.find((x) => x.id === 'e-natural') ?? melee[0]
  if (!a) return undefined
  const s = `${a.range ?? ''} ${a.notes ?? ''}`
  return { name: a.name, reach: Number(/reach (\d+)/i.exec(s)?.[1] ?? /^\s*(\d+)\s*(?:ft|feet)/i.exec(a.range ?? '')?.[1] ?? 5) }
}

/** Once a round for each creature; outside a fight there are no rounds to count. */
const keyOf = (t: Table, eidolon: Token, by: Token): string => `face-me:${eidolon.id}:${by.id}:${t.combat.current?.active ? t.combat.current.round : Date.now()}`

/** The Eidolon that may strike `by` now, because it attacks `target`. */
export function facing(t: Table, by: Token, target: Token): { eidolon: Token; weapon: string } | null {
  if (!standing(t, by)) return null
  for (const s of statusList(t)) {
    if (!isChallenge(s) || !s.caster || same(t, s.caster, target) || same(t, s.caster, by) || !s.targets.some((x) => same(t, x, by))) continue
    const eidolon = t.scene?.tokens.find((x) => same(t, s.caster!, x))
    if (!eidolon || !t.linkedSheet(eidolon)?.features.some((f) => f.name === FACE_ME)) continue
    if (already(t, keyOf(t, eidolon, by)) || !standing(t, eidolon) || has(conditionsOf(t, eidolon), 'incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious')) continue
    const strike = strikeOf(t, eidolon)
    if (!strike || sightLine(t, tokenSpot(eidolon), tokenSpot(by)).feet > strike.reach) continue
    return { eidolon, weapon: strike.name }
  }
  return null
}

/**
 * Before `by` rolls an attack on `target`: the Eidolon's strike. `range`: how far that attack goes, in feet.
 * `to`: whom the attack goes at now, when the strike turned it. Throws when the strike fells the attacker.
 */
export async function faceMe(t: Table, by: Token, target: Token, range: number): Promise<{ text: string; to?: Token } | null> {
  const f = facing(t, by, target)
  if (!f) return null
  const { eidolon } = f
  // Never stop the attack for a question the strike raises: the GM plays the strike then.
  if (acOf(t, by) === undefined || !t.tokenState(by).hp?.max || !defencesOf(t, by)) {
    if (!firstTime(t, `face-me-unknown:${by.id}`)) return null
    throw new HeldError(`${by.name} is challenged by ${eidolon.name}, who strikes it before it attacks anyone else (${FACE_ME}). Set ${by.name}'s ac, hp and defences ("none" if nothing) with update_token, then send this again: the app plays the strike.`)
  }
  firstTime(t, keyOf(t, eidolon, by))
  let hit = false
  const text = await runAttack(t, { attacker: eidolon.id, target: by.id, weapon: f.weapon, no_reaction: true, ignore_cover: true }, undefined, { quick: true, landed: () => (hit = true) })
  const lines = [`(${FACE_ME}: ${by.name} is challenged by ${eidolon.name} and goes for ${target.name}, so ${eidolon.name} strikes first.) ${text}`]
  const now = t.scenes.findToken(by.id)
  if (!standing(t, now)) throw new HeldError(`${lines[0]} ${by.name} falls before its attack, which doesn't happen. Nothing more of its turn does either.`)
  if (!hit) return { text: lines[0] }
  if (sightLine(t, tokenSpot(now), tokenSpot(eidolon)).feet > range) return { text: `${lines[0]} ${eidolon.name} is out of that attack's range, so it still goes at ${target.name}.` }
  lines.push(await castSpell(t, { spell: FACE_ME, caster: eidolon.id, target: by.id, spend: false }))
  lines.push(`The attack goes at ${eidolon.name} instead of ${target.name}.`)
  return { text: lines.join(' '), to: t.scenes.findToken(eidolon.id) }
}

/** What to add when the turned attack stops for the GM: it must come back aimed at the Eidolon. */
export const turnedNote = (to: Token): string => `(This attack was turned on ${to.name}: send it again with target "${to.id}".)`
