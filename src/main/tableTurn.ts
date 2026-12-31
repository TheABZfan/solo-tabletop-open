import type { TurnMoveView } from '../shared/combat'
import { floorOf, onFloor } from '../shared/floors'
import { walkFeet } from '../shared/movement'
import type { Scene, Token } from '../shared/scene'
import { TableError } from './jsonStore'
import type { MoveResult } from './sceneStore'
import type { Table } from './table'
import { firstTime } from './tableDamage'

// How far the creature whose turn it is can still go: the blue squares on the player's map.

/** What was walked this turn: `key` names the turn, so the count starts again with the next one. */
export interface TurnMove {
  key: string
  feet: number
  dash: boolean
}

/** Conditions that stop a creature walking, in either system. */
const STUCK = /^(grappled|grabbed|restrained|immobilized|paralyzed|petrified|unconscious)\b/i

/** Its own turn, and a condition holds it where it is: asked about once a round, since something else may carry it. */
export function heldInPlace(t: Table, tok: Token): string | null {
  const c = t.combat.current
  const e = c?.active ? c.entries[c.turn] : undefined
  const why = e?.tokenId === tok.id ? t.tokenState(tok).conditions.find((x) => STUCK.test(x)) : undefined
  return why && firstTime(t, `stuck:${tok.id}:${c!.round}`) ? `${tok.name} is ${why.toLowerCase()}: its speed is 0. It must get free first; send the move again if something else moves it.` : null
}

/** The walking speed in feet, from "30 ft.", "25 feet, fly 60 feet" or a plain number. */
export function walkingSpeed(speed: unknown): number | null {
  if (typeof speed === 'number') return Number.isFinite(speed) && speed >= 0 ? speed : null
  if (typeof speed !== 'string') return null
  const n = /\d+/.exec(speed)
  return n ? Number(n[0]) : null
}

function current(t: Table): { key: string; token: Token } | null {
  const c = t.combat.current
  const e = c?.active ? c.entries[c.turn] : undefined
  if (!c || !e || e.hidden) return null
  const token = t.scene?.tokens.find((x) => x.id === e.tokenId) ?? t.scene?.tokens.find((x) => x.name.toLowerCase() === e.name.toLowerCase())
  return token && !token.hidden ? { key: `${c.round}:${e.id}`, token } : null
}

function moved(t: Table, key: string): TurnMove {
  if (t.turnMove?.key !== key) t.turnMove = { key, feet: 0, dash: false }
  return t.turnMove
}

/** The player moved a token: count the feet when it is that token's turn. */
export function countMove(t: Table, before: Scene | null | undefined, r: MoveResult): void {
  const now = current(t)
  if (!now || !before || now.token.id !== r.token.id) return
  moved(t, now.key).feet += walkFeet(onFloor(before, floorOf(r.token)), r.token, r.path, t.rule)
}

/** For the window: the feet left this turn. Only for the player's tokens and companions (a foe's speed is the GM's to know). */
export function turnMoveView(t: Table): TurnMoveView | null {
  const now = current(t)
  if (!now) return null
  const sheet = t.linkedSheet(now.token)
  if (now.token.owner !== 'player' && sheet?.kind !== 'pc' && sheet?.kind !== 'companion') return null
  const base = walkingSpeed(sheet?.overrides?.speed ?? sheet?.values?.speed)
  if (base === null) return null
  const stuck = [...(sheet?.conditions ?? []), ...now.token.conditions].some((c) => STUCK.test(c))
  const m = t.turnMove?.key === now.key ? t.turnMove : null
  const stride = t.family() === 'pf2e'
  const speed = stuck ? 0 : base * (m?.dash && !stride ? 2 : 1)
  return { tokenId: now.token.id, speed, left: stride ? speed : Math.max(0, speed - (m?.feet ?? 0)), dash: !!m?.dash && !stride, stride }
}

/** The player takes a Dash (as much movement again), takes it back, or starts the count again after a slip of the mouse. */
export async function playerTurnMove(t: Table, what: 'dash' | 'undash' | 'reset'): Promise<void> {
  const now = current(t)
  if (!now || !turnMoveView(t)) throw new TableError("It isn't your turn.")
  const m = moved(t, now.key)
  if (what === 'reset') m.feet = 0
  else if (m.dash !== (what === 'dash')) {
    m.dash = what === 'dash'
    await t.events.append('move', what === 'dash' ? `${t.playerName}: ${now.token.name} takes the Dash action.` : `${t.playerName}: ${now.token.name} doesn't Dash after all.`)
    if (m.dash) await t.logLine('player', 'move', `${now.token.name} dashes.`)
  }
  t.emit('change')
}
