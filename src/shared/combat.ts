import { z } from 'zod'
import type { StatusChip } from './statuses'

export const InitiativeEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** The token this entry belongs to, if any. */
  tokenId: z.string().optional(),
  init: z.number(),
  /** Hidden entries are not shown to the player until revealed. */
  hidden: z.boolean().default(false),
  /** 2e: actions left this turn (0–4) and whether the reaction is still there. */
  actions: z.number().int().min(0).max(5).optional(),
  reaction: z.boolean().optional(),
  /** 2e: attacks made this turn, for the multiple attack penalty. */
  attacks: z.number().int().min(0).optional(),
  /** House rule: it gave up this turn to act at this lower number from the next round. */
  lowerTo: z.number().optional(),
  /** It has had its turn in this round already (it gave it up, and moved down the order). */
  skipRound: z.number().int().optional()
})

export const CombatSchema = z.object({
  schemaVersion: z.literal(1),
  active: z.boolean().default(false),
  round: z.number().int().min(1).default(1),
  /** Index into entries of whose turn it is. */
  turn: z.number().int().min(0).default(0),
  entries: z.array(InitiativeEntrySchema).default([]),
  /** House rule: initiative was just rolled and nobody has acted, so anyone may still drop for free. */
  fresh: z.boolean().optional(),
  /** Entries of the player's that they have not kept or lowered yet. */
  offer: z.array(z.string()).optional()
})

export type InitiativeEntry = z.infer<typeof InitiativeEntrySchema>
export type Combat = z.infer<typeof CombatSchema>

export const EMPTY_COMBAT: Combat = { schemaVersion: 1, active: false, round: 1, turn: 0, entries: [] }

/** Highest first; ties keep their current order. */
export function sortEntries(entries: InitiativeEntry[]): InitiativeEntry[] {
  return entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e.init - a.e.init || a.i - b.i)
    .map((x) => x.e)
}

/**
 * Advance to the next turn, wrapping to a new round. A creature that gave up its turn to lower its initiative moves
 * down the order here, and is passed over when its new place comes up in the same round.
 */
export function nextTurn(c0: Combat): Combat {
  const { fresh: _f, offer: _o, ...c } = c0
  if (!c.entries.length) return c
  let entries = c.entries
  let i = c.turn + 1
  const now = entries[c.turn]
  if (now?.lowerTo !== undefined) {
    const { lowerTo, ...e } = now
    entries = lowered(entries, now, { ...e, init: lowerTo, skipRound: c.round })
    i = c.turn
  }
  let round = c.round
  for (let n = 0; n <= entries.length; n++) {
    if (i >= entries.length) {
      i = 0
      round++
    }
    if (entries[i].skipRound !== round) break
    i++
  }
  return { ...c, entries, turn: i, round }
}

/** The order with one entry moved to its new number, ahead of those who already have that number. */
export function lowered(entries: InitiativeEntry[], old: InitiativeEntry, now: InitiativeEntry): InitiativeEntry[] {
  return sortEntries([now, ...entries.filter((e) => e !== old)])
}

/** How far the creature whose turn it is can still go (the player's own tokens and companions only). */
export interface TurnMoveView {
  tokenId: string
  /** Feet it can walk this turn (2e: with one Stride), Dash included. */
  speed: number
  /** Feet left of that. */
  left: number
  /** Took a Dash this turn. */
  dash: boolean
  /** 2e: the feet are for one action, and are not counted down. */
  stride: boolean
}

export interface CombatView {
  move?: TurnMoveView
  active: boolean
  round: number
  /** Id of the entry whose turn it is, if the player can see it. */
  currentId: string | null
  /** House rule: ids of the player's entries that may still drop for free. */
  offer?: string[]
  entries: { id: string; name: string; tokenId?: string; init: number; statuses?: StatusChip[]; actions?: number; reaction?: boolean }[]
}

/** Is this entry one the player plays? Their own tokens, and companions they have taken over in "Who plays" (not their if someone else plays it). */
export function isPlayersEntry(
  e: { name: string; tokenId?: string },
  tokens: readonly { id: string; owner?: string; sheet?: string }[],
  party: readonly { sheet: string; name: string; who: string }[]
): boolean {
  const tok = e.tokenId ? tokens.find((x) => x.id === e.tokenId) : undefined
  const member = party.find((m) => (tok?.sheet ? m.sheet.toLowerCase() === tok.sheet.toLowerCase() : m.name.toLowerCase() === e.name.toLowerCase()))
  return member ? member.who === 'player' : tok?.owner === 'player'
}

export function combatView(c: Combat): CombatView {
  const current = c.entries[c.turn]
  return {
    active: c.active,
    round: c.round,
    currentId: current && !current.hidden ? current.id : null,
    ...(c.offer?.length ? { offer: c.offer.filter((id) => c.entries.some((e) => e.id === id && !e.hidden)) } : {}),
    entries: c.entries
      .filter((e) => !e.hidden)
      .map(({ id, name, tokenId, init, actions, reaction }) => ({ id, name, tokenId, init, ...(actions !== undefined ? { actions } : {}), ...(reaction !== undefined ? { reaction } : {}) }))
  }
}
