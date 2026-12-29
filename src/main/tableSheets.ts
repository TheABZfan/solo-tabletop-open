import type { Token } from '../shared/scene'
import { applyPatches, describePatches } from '../shared/sheetOps'
import { isShown, type Sheet, type SheetResult } from '../shared/sheet'
import type { SheetChange } from './sheets'
import { UNDO_DEPTH, type UndoEntry } from './sheetActions'
import { restoreStock } from './places'
import { undoLoot } from './tableLoot'
import type { Table } from './table'

// Sheets on the Table: tokens linked to sheets, the player's Undo, and the GM's sheet summary.

/** The sheet a token is linked to, if any. */
export function linkedSheet(t: Table, tok: Token): Sheet | undefined {
  return tok.sheet ? t.sheets.find(tok.sheet) : undefined
}

/** HP and conditions a linked token shows (from its sheet). */
export function linkedState(t: Table, sheetId: string): { hp: { current: number; max: number; temp?: number }; conditions: string[]; kind: string; look?: string } | undefined {
  const s = t.sheets.find(sheetId)
  if (!s) return undefined
  const look = sheetLook(t, s)
  return { hp: { current: s.hp.current, max: s.hp.max, ...(s.hp.temp ? { temp: s.hp.temp } : {}) }, conditions: s.conditions, kind: s.kind, ...(look ? { look } : {}) }
}

/** The token picture the player chose on a pc or companion sheet, when it still exists. */
export function sheetLook(t: Table, s: Sheet): string | undefined {
  if (!s.tokenLook || (s.kind !== 'pc' && s.kind !== 'companion')) return undefined
  return t.art.get(s.tokenLook)?.id
}

/** A token's HP and conditions, from its sheet when it has one. */
export function tokenState(t: Table, tok: Token): { hp?: { current: number; max: number; temp?: number }; conditions: string[] } {
  const l = tok.sheet ? t.linkedState(tok.sheet) : undefined
  return l ?? { hp: tok.hp, conditions: tok.conditions }
}

/** Short list of sheets for the GM's table description. */
export function describeSheets(t: Table): string[] {
  const out: string[] = []
  for (const s of t.sheets.list()) {
    const res = s.resources.map((r) => `${r.name} ${r.current}/${r.max}`).join(', ')
    out.push(
      `- ${s.name} (sheet ${s.id}, ${s.kind}${isShown(s) ? '' : ', HIDDEN from the player'}): HP ${s.hp.current}/${s.hp.max}${s.hp.temp ? ` +${s.hp.temp} temp` : ''}` +
        `${s.conditions.length ? `; ${s.conditions.join(', ')}` : ''}${s.concentration ? `; concentrating on ${s.concentration}` : ''}${res ? `; ${res}` : ''}`
    )
  }
  return out
}

/** The player's recent sheet changes, for the Undo button. */
export class SheetUndo {
  private stack: UndoEntry[] = []

  /** What the player's last sheet change was. */
  label(): string | null {
    return this.stack[this.stack.length - 1]?.label ?? null
  }

  /**
   * After one of the player's sheet changes: remember it for Undo, tell the GM, and (for things that
   * happen at the table, like spending or HP) write a line in the table log.
   */
  async done(t: Table, ch: SheetChange, eventText: string, undoLabel: string, logText: string | null, restore?: UndoEntry['restore'], more?: UndoEntry['more']): Promise<void> {
    if (ch.patches.length || more?.length) {
      this.stack = [...this.stack, { sheetId: ch.after.id, patches: ch.patches, label: undoLabel, ...(restore ? { restore } : {}), ...(more?.length ? { more } : {}) }].slice(-UNDO_DEPTH)
      t.emit('sheets')
    }
    await t.events.append('sheet', eventText)
    if (logText) await t.logLine('player', 'sheet', logText)
  }

  /** Remember a change that may touch several sheets and loot piles (loot moves). */
  push(t: Table, entry: UndoEntry): void {
    this.stack = [...this.stack, entry].slice(-UNDO_DEPTH)
    t.emit('sheets')
  }

  async undo(t: Table): Promise<SheetResult> {
    const last = this.stack.pop()
    if (!last) return { ok: false, error: 'Nothing to undo.' }
    if (last.more || last.piles) return undoLoot(t, last)
    const sheet = t.sheets.find(last.sheetId)
    if (!sheet) {
      t.emit('sheets')
      return { ok: false, error: 'That sheet is gone, so it can’t be undone.' }
    }
    const ch = await t.sheets.update(sheet.id, (s) => applyPatches(s, last.patches, 'before'))
    if (last.restore) await restoreStock(t, last.restore)
    t.emit('sheets')
    const lines = describePatches(ch.patches, t.sheets.system)
    await t.events.append('sheet', `${t.playerName} pressed Undo on ${sheet.name}'s sheet (undid: ${last.label})${lines.length ? `: ${lines.join('; ')}` : ''}.`)
    await t.logLine('player', 'sheet', `${sheet.name}: undid ${last.label}.`)
    return { ok: true }
  }
}
