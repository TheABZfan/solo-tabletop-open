import type { Combat, InitiativeEntry } from '../shared/combat'
import { kitCard, reactionLine } from '../shared/kitCard'
import type { Table } from './table'
import { sheetForEntry } from './tableCombat'
import { statusesFor } from './tableStatuses'

// The kit card at the start of every turn of a creature the GM runs (companions, NPCs, monsters), so the GM
// weighs its whole sheet before acting, and the reactions its other creatures still have ready.

/** Which sheets already had their full card this round (identical creatures sharing one sheet get a short line). */
const shownThisRound = new WeakMap<Table, { round: number; ids: Set<string> }>()

/** The GM runs this entry: a GM token, or a sheet that is not the player's own. */
export function gmRuns(t: Table, e: InitiativeEntry): boolean {
  const tok = e.tokenId ? t.scene?.tokens.find((x) => x.id === e.tokenId) : undefined
  if (tok) return tok.owner !== 'player'
  const sheet = sheetForEntry(t, e)
  return sheet ? sheet.kind !== 'pc' : true
}

/** The kit card for the creature whose turn it is (empty for the player's own turn). */
export function kitForEntry(t: Table, c: Combat, e: InitiativeEntry, opts: { full?: boolean } = {}): string {
  if (!gmRuns(t, e)) return ''
  const sheet = sheetForEntry(t, e)
  if (!sheet) {
    const tok = e.tokenId ? t.scene?.tokens.find((x) => x.id === e.tokenId) : undefined
    const notes = tok?.notes ? `\nToken notes: ${tok.notes.replace(/\s+/g, ' ').slice(0, 600)}` : ''
    return (
      `KIT — ${e.name}: no sheet, so its abilities are not in front of you. Before acting, check its full stat block ` +
      `(lookup_rules kind monster, or your notes) and weigh every action, spell, reaction and trait it has. For a boss, a ` +
      `named foe or anything fighting more than a round, make it an npc sheet and link the token (update_token sheet).${notes}`
    )
  }
  const statuses = statusesFor(t, e).replace(/^ \[|\]$/g, '')
  const seen = shownThisRound.get(t)
  const round = seen && seen.round === c.round ? seen : { round: c.round, ids: new Set<string>() }
  shownThisRound.set(t, round)
  if (!opts.full && round.ids.has(sheet.id)) {
    return `KIT — ${e.name}: same sheet as an earlier creature this round (${sheet.name}, sheet ${sheet.id}); HP ${sheet.hp.current}/${sheet.hp.max}${statuses ? `; ${statuses}` : ''}. Weigh its whole kit again for where it stands.`
  }
  round.ids.add(sheet.id)
  return kitCard(sheet, t.sheets.system, {
    actionsLeft: e.actions,
    reactionReady: e.reaction,
    statuses: statuses || undefined
  })
}

/** The reactions the GM's other creatures still have ready this turn. */
export function reactionsReady(t: Table, c: Combat): string {
  const now = c.entries[c.turn]
  const pf2e = t.family() === 'pf2e'
  const bits: string[] = []
  const done = new Set<string>()
  for (const e of c.entries) {
    if (e.id === now?.id || !gmRuns(t, e)) continue
    if (pf2e && e.reaction === false) continue
    const sheet = sheetForEntry(t, e)
    if (!sheet || done.has(sheet.id)) continue
    done.add(sheet.id)
    if (sheet.hp.max > 0 && sheet.hp.current <= 0) continue
    const line = reactionLine(sheet)
    if (line) bits.push(`${e.name}: ${line}`)
  }
  if (!bits.length) return ''
  return `Reactions your creatures have ready this turn${pf2e ? '' : ' (besides opportunity attacks; skip any already used this round)'}: ${bits.join('; ')}.`
}

/** What the GM is told at the start of a turn, after the sight report. */
export function turnKitReport(t: Table, c: Combat): string {
  const now = c.entries[c.turn]
  if (!now) return ''
  return [kitForEntry(t, c, now), reactionsReady(t, c)].filter(Boolean).join('\n')
}
