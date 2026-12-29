import type { Token } from '../shared/scene'
import type { Table } from './table'
import { castSpell } from './tableSpells'
import { statusList } from './tableStatuses'

// Bond of the Bulwark, Challenge: every weapon hit of the Eidolon challenges the creature it hits, with nothing to choose.
// The app shows it and keeps it, whoever runs the Eidolon.

export const CHALLENGE = 'Challenge'

/** Does this token's sheet belong to an Eidolon that challenges whom it hits? */
export function challenges(t: Table, by: Token): boolean {
  const sheet = t.linkedSheet(by)
  return !!sheet?.eidolon && sheet.features.some((f) => f.name === CHALLENGE)
}

/** Its hit landed: challenge the creature, unless it is challenged by this Eidolon already. Call it inside a stage section. */
export async function challengeOnHit(t: Table, by: Token, target: Token): Promise<string> {
  if (by.id === target.id || !challenges(t, by)) return ''
  if (t.tokenState(t.scenes.findToken(target.id)).hp?.current === 0) return ''
  if (statusList(t).some((s) => s.name === 'Challenged' && s.caster?.token === by.id && s.targets.some((x) => x.token === target.id))) return ''
  return castSpell(t, { spell: CHALLENGE, caster: by.id, target: target.id, spend: false })
}
