import type { Combat } from '../shared/combat'
import { actionsAtTurnStart, endOfTurnTick, FAMILY_RULES } from '../shared/gameSystems'
import { isShown } from '../shared/sheet'
import type { Table } from './table'
import { sheetForEntry } from './tableCombat'

// 2e turns on the initiative tracker: 3 actions and a reaction, Slowed/Stunned/Quickened at the start
// of a turn, and the valued conditions that tick down at the end of one (Frightened), with persistent damage
// reminders. Used only when the campaign's system is a pf2e one.

type Lines = { all: string[]; visible: string[] }

/** The conditions of an entry's creature: its sheet's, else its token's. */
function conditionsOf(t: Table, c: Combat, i: number): { list: string[]; save: (next: string[]) => Promise<void>; shown: boolean } | null {
  const e = c.entries[i]
  if (!e) return null
  const sheet = sheetForEntry(t, e)
  if (sheet) {
    return {
      list: sheet.conditions,
      save: async (next) => void (await t.sheets.update(sheet.id, (s) => ({ ...s, conditions: next }))),
      shown: isShown(sheet) && !e.hidden
    }
  }
  const tok = e.tokenId ? t.scene?.tokens.find((x) => x.id === e.tokenId) : undefined
  if (!tok) return { list: [], save: async () => {}, shown: !e.hidden }
  return {
    list: tok.conditions,
    save: async (next) => void (await t.scenes.updateToken(tok.id, (x) => ({ ...x, conditions: next }))),
    shown: !e.hidden && !tok.hidden
  }
}

/** Combat starts: everyone has their reaction; the first creature starts its turn. */
export async function pf2eCombatStarted(t: Table): Promise<Lines> {
  await t.combat.update((c) => {
    const next = { ...c, entries: c.entries.map((e) => ({ ...e, reaction: true, actions: undefined })) }
    return { next, result: null }
  })
  return pf2eTurnStart(t)
}

/** A creature's turn starts: its actions (3, less Slowed and Stunned, plus Quickened) and its reaction back. */
export async function pf2eTurnStart(t: Table): Promise<Lines> {
  const c = t.combat.current
  if (!c?.active) return { all: [], visible: [] }
  const e = c.entries[c.turn]
  const cond = conditionsOf(t, c, c.turn)
  if (!e || !cond) return { all: [], visible: [] }
  const r = actionsAtTurnStart(cond.list, FAMILY_RULES.pf2e.actionsPerTurn ?? 3)
  if (r.conditions.join('|') !== cond.list.join('|')) await cond.save(r.conditions)
  await t.combat.update((cc) => {
    const next = { ...cc, entries: cc.entries.map((x) => (x.id === e.id ? { ...x, actions: r.actions, reaction: true, attacks: 0 } : x)) }
    return { next, result: null }
  })
  const line = `${e.name} has ${r.actions} action${r.actions === 1 ? '' : 's'}${r.notes.length ? ` (${r.notes.join('; ')})` : ''} and a reaction.`
  return { all: [line], visible: cond.shown ? [line] : [] }
}

/** A creature's turn ends: its end-of-turn conditions tick (Frightened −1) and persistent damage is due. */
export async function pf2eTurnEnd(t: Table, c: Combat): Promise<Lines> {
  const e = c.entries[c.turn]
  const cond = conditionsOf(t, c, c.turn)
  if (!e || !cond) return { all: [], visible: [] }
  const tick = endOfTurnTick(cond.list, t.sheets.system?.endOfTurn ?? { Frightened: -1 })
  if (tick.changes.length) await cond.save(tick.conditions)
  const lines: string[] = []
  if (tick.changes.length) lines.push(`End of ${e.name}'s turn: ${tick.changes.join(', ')}.`)
  for (const r of tick.reminders) lines.push(`${e.name}: ${r}`)
  return { all: lines, visible: cond.shown ? lines : [] }
}

/** Set an entry's actions left and/or its reaction (the player's pips, the GM's spend_actions). */
export function spendActions(c: Combat, id: string, patch: { actions?: number; reaction?: boolean }): Combat {
  return {
    ...c,
    entries: c.entries.map((x) =>
      x.id === id
        ? {
            ...x,
            ...(patch.actions !== undefined ? { actions: Math.max(0, Math.min(5, Math.round(patch.actions))) } : {}),
            ...(patch.reaction !== undefined ? { reaction: patch.reaction } : {})
          }
        : x
    )
  }
}
