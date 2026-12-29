import type { Token } from '../shared/scene'
import type { Who } from '../shared/statuses'
import { withMode } from '../shared/sheetRolls'
import type { Table } from './table'
import { statusList } from './tableStatuses'

// Under a Challenge: Disadvantage on attack rolls against anyone but the challenger.

const is = (w: Who, tok: Token): boolean => w.token === tok.id || (!!w.sheet && w.sheet.toLowerCase() === tok.sheet?.toLowerCase())

/** Is this status a challenge? The attack counts it by itself. */
export const isChallenge = (s: { look?: string }): boolean => !!s.look?.startsWith('challenged')

/** The challenge that hampers this attack, in words ("challenged by Stone"), or ''. A challenger the player can't see is not named. */
export function challengeOn(t: Table, by: Token | null | undefined, target: Token | null | undefined): string {
  if (!by || !target) return ''
  const s = statusList(t).find((x) => isChallenge(x) && !!x.caster && !is(x.caster, target) && !is(x.caster, by) && x.targets.some((w) => is(w, by)))
  if (!s) return ''
  const who = t.scene?.tokens.find((x) => is(s.caster!, x))
  return who && t.canSee(who) ? `challenged by ${who.name}` : 'challenged'
}

/**
 * An attack roll with the challenge worked in. Any advantage and any disadvantage cancel out, whatever else comes on
 * top (`cancelled`, for flanking).
 */
export function withChallenge(t: Table, formula: string, by: Token | null | undefined, target: Token | null | undefined): { formula: string; note: string; cancelled: boolean } {
  const f = formula.replace(/\s+/g, '')
  const why = /^1?d20\b|^2d20k[hl]1\b/i.test(f) ? challengeOn(t, by, target) : ''
  if (!why) return { formula, note: '', cancelled: false }
  if (/^2d20kh1/i.test(f)) return { formula: f.replace(/^2d20kh1/i, '1d20'), note: `${why}, which cancels the advantage`, cancelled: true }
  return { formula: /^2d20kl1/i.test(f) ? formula : withMode(f, 'disadvantage'), note: `${why}, with disadvantage`, cancelled: false }
}
