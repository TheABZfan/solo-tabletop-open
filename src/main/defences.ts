import { DEFENCES_HOW, cleanDefences, parseDefences, type Defence } from '../shared/defences'
import type { Token } from '../shared/scene'
import { groupName } from '../shared/spriteRules'
import type { Sheet } from '../shared/sheet'
import { TableError } from './jsonStore'
import type { Table } from './table'

// Who resists what: read from a creature's sheet or token, and kept there once the GM has said it.

/** The line as it is kept, or an error that says how to write it. */
export function readDefences(text: string): string {
  const line = cleanDefences(text)
  if (!line) throw new TableError(`defences: nothing in "${text}" can be read. Write ${DEFENCES_HOW}.`)
  return line
}

/** The line on a sheet. Older 2e creatures have only the stat block's own words, as a feature. */
function sheetLine(sheet: Sheet): string | null {
  if (sheet.defences !== undefined) return cleanDefences(sheet.defences)
  const block = sheet.features.find((f) => f.id === 'defenses')?.text
  if (block !== undefined) return cleanDefences(block) ?? 'none'
  return /made by npc_from_library/.test(sheet.gmNotes ?? '') ? 'none' : null
}

/** What this creature resists, or null while nobody has said. */
export function defencesOf(t: Table, tok: Token): Defence[] | null {
  const sheet = t.linkedSheet(tok)
  const line = sheet ? sheetLine(sheet) : tok.defences !== undefined ? cleanDefences(tok.defences) : tok.spell ? 'none' : null
  return line === null ? null : parseDefences(line)
}

/** "Bandit 3" → "bandit": the rank and file share a stat block. */
const kin = (name: string): string => groupName(name).toLowerCase()

/** Keep the GM's answer on the creature, and on its namesakes that have none yet. */
export async function keepDefences(t: Table, tok: Token, text: string): Promise<void> {
  const defences = readDefences(text)
  const sheet = t.linkedSheet(tok)
  if (sheet) {
    await t.sheets.update(sheet.id, (s) => ({ ...s, defences }))
    return
  }
  const same = (t.scene?.tokens ?? []).filter((x) => x.id === tok.id || (!x.sheet && x.defences === undefined && kin(x.name) === kin(tok.name)))
  for (const x of same) await t.scenes.updateToken(x.id, (n) => ({ ...n, defences }))
}

/** Lines on the sheet that sound like a defence, to remind the GM of. */
export function defenceHints(sheet: Sheet | undefined): string {
  const found = (sheet?.features ?? [])
    .filter((f) => /resistan|immun|vulnerab|weakness/i.test(`${f.name} ${f.text ?? ''}`))
    .slice(0, 5)
    .map((f) => f.name)
  return found.length ? ` (its sheet mentions some under ${found.join(', ')})` : ''
}
