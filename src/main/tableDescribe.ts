import { formatCell } from '../shared/grid'
import { floorCell, floorOf, onFloor } from '../shared/floors'
import { standingHeight } from '../shared/cover'
import { elevationLabel, hpMode } from '../shared/scene'
import type { GmPath, RollRecord } from '../shared/ipc'
import { describePlaces } from './places'
import { describeLoot } from './tableLoot'
import { campaignOption } from './campaignOptions'
import { describeMapExtras } from './tableLevels'
import { describeMarks } from './tableMarks'
import { inHands } from './tableHands'
import type { Table } from './table'
import { roomAboard, ridersOf, vehicleKind } from '../shared/vehicleRides'

/** A text description of the table for the GM (includes hidden things, flagged). */
export function describeTable(t: Table, recentRolls: RollRecord[], gmPaths: GmPath[]): string {
  const lines: string[] = []
  const s = t.scene
  const c = t.campaign.current
  lines.push(`Campaign: ${c?.name ?? '?'}. Diagonal rule: ${t.rule === '5' ? 'every diagonal 5 ft' : '5-10-5'}.`)
  if (s) {
    lines.push(
      `Scene "${s.name}" (id ${s.id}): ${s.grid.cols} × ${s.grid.rows} squares of ${s.grid.feet} ft, A1 to ${formatCell({
        col: s.grid.cols - 1,
        row: s.grid.rows - 1
      })}. Map recipe: ${s.map.length} shapes.`
    )
    lines.push('Tokens:')
    for (const tok of s.tokens) {
      const bits = [`${tok.owner === 'player' ? 'player' : 'GM'}-owned`, tok.size]
      const st = t.tokenState(tok)
      if (tok.sheet) bits.push(`linked to sheet ${tok.sheet}${t.linkedSheet(tok) ? '' : ' (MISSING)'}`)
      if (st.hp) bits.push(`HP ${st.hp.current}/${st.hp.max}${st.hp.temp ? ` (+${st.hp.temp} temp)` : ''}`)
      const shown = hpMode(tok, t.linkedSheet(tok)?.kind === 'companion')
      bits.push(`HP shown to player: ${shown === 'bloodied' ? 'injury marks only' : shown}`)
      if (tok.description) bits.push(`description (shown when clicked): ${tok.description}`)
      if (st.conditions.length) bits.push(`conditions: ${st.conditions.join(', ')}`)
      if (tok.hidden) bits.push('HIDDEN from the player')
      else if (t.fogOn) bits.push(t.isViewer(tok) ? 'gives the party sight' : t.canSee(tok) ? "in the player's sight" : "OUT of the player's sight")
      if (tok.art) bits.push(`picture ${tok.art}${t.art.get(tok.art) ? '' : ' (MISSING)'}`)
      const holds = tok.inHand || t.linkedSheet(tok) ? inHands(t, tok) : ''
      if (holds) bits.push(`holds ${holds}`)
      if (tok.vision?.darkvision) bits.push(`darkvision ${tok.vision.darkvision} ft`)
      if (tok.light) bits.push(`carries a light (${tok.light.bright}/${tok.light.dim} ft)`)
      const up = standingHeight(onFloor(s, floorOf(tok)), tok)
      if (up) bits.push(elevationLabel(up))
      const vk = vehicleKind(tok)
      if (vk) {
        const aboard = ridersOf(s.tokens, tok.id)
        bits.push(`${vk === 'boat' ? 'boat' : 'vehicle'} (room for ${roomAboard(tok)} Medium); aboard: ${aboard.length ? aboard.map((r) => r.name).join(', ') : 'nobody'}`)
      }
      if (tok.aboard) bits.push(`aboard ${s.tokens.find((v) => v.id === tok.aboard)?.name ?? tok.aboard} (moves with it)`)
      lines.push(`- ${tok.name} (id ${tok.id}) at ${floorCell(tok.cell, tok.floor)}; ${bits.join('; ')}${tok.notes ? `. Notes: ${tok.notes}` : ''}`)
    }
    if (!s.tokens.length) lines.push('- none')
    lines.push(...describeMapExtras(s))
    lines.push(...describeMarks(s, t.playerName))
    lines.push(t.describeFog())
  } else {
    lines.push('No scene is loaded.')
  }
  const combat = t.combat.current
  if (combat?.active && combat.entries.length) {
    lines.push(`Initiative (round ${combat.round}):`)
    combat.entries.forEach((e, i) =>
      lines.push(`${i === combat.turn ? '> ' : '  '}${e.init} ${e.name}${e.hidden ? ' (hidden from the player)' : ''}`)
    )
  } else {
    lines.push('No combat is running.')
  }
  lines.push(t.audio.describe())
  lines.push(...describePlaces(t))
  const sheetLines = t.describeSheets()
  if (sheetLines.length) lines.push('Sheets (get_sheet for the full sheet):', ...sheetLines)
  const loot = describeLoot(t)
  lines.push(`Loot (place_loot, give_item; carrying weight is ${campaignOption(t, 'encumbrance') ? 'ON' : 'off'} in this campaign):`, ...loot)
  const rolls = recentRolls.slice(-5)
  if (rolls.length) {
    lines.push('Recent public rolls:')
    for (const r of rolls) lines.push(`- ${r.who === 'player' ? t.playerName : 'GM'}${r.reason ? ` (${r.reason})` : ''}: ${r.breakdown}`)
  }
  if (gmPaths.length) lines.push(`Paths you are showing: ${gmPaths.map((p) => `${p.points.join('→')} (${p.total} ft)`).join('; ')}`)
  const pending = t.events.undelivered().length
  if (pending) lines.push(`${pending} player event(s) not yet delivered to you; call get_events.`)
  for (const p of t.problems()) lines.push(`WARNING: ${p}`)
  return lines.join('\n')
}
