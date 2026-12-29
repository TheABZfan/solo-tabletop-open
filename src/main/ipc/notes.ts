import { ipcMain } from 'electron'
import type { NotesResult } from '../../shared/notes'
import { notesForWindow } from '../npcFaces'
import type { NpcNoteEdit } from '../notes'
import type { Table } from '../table'
import { TableError } from '../jsonStore'
import { str, type IpcContext } from './context'

/** The journal and NPC cards: the player's edits. */
export function registerNotesIpc(ctx: IpcContext): void {
  ipcMain.handle('notes:get', () => {
    const t = ctx.table()
    return t ? notesForWindow(t) : { journal: [], npcs: [], problems: [] }
  })
  const noteAct = async (fn: (t: Table) => Promise<{ result: NotesResult; event?: Parameters<Table['noteEvent']>[0] }>): Promise<NotesResult> => {
    const table = ctx.table()
    if (!table) return { ok: false, error: 'No campaign is open.' }
    const t = table
    try {
      const r = await fn(t)
      await t.noteEvent(r.event)
      return r.result
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  }
  ipcMain.handle('notes:saveTab', (_e, id: unknown, body: unknown, base: unknown) => {
    if (!str(id, 100) || !str(body, 500000) || !(base === null || str(base, 40))) return { ok: false, error: 'Bad request.' }
    return noteAct((t) => t.notes.playerSaveTab(id, body, base as string | null))
  })
  ipcMain.handle('notes:toggleTask', (_e, id: unknown, line: unknown, checked: unknown, base: unknown) => {
    if (!str(id, 100) || !Number.isInteger(line) || typeof checked !== 'boolean' || !str(base, 40)) return { ok: false, error: 'Bad request.' }
    return noteAct((t) => t.notes.playerToggleTask(id, line as number, checked, base))
  })
  ipcMain.handle('notes:newTab', (_e, title: unknown) => {
    if (!str(title, 200)) return { ok: false, error: 'Bad request.' }
    return noteAct((t) => t.notes.playerNewTab(title))
  })
  ipcMain.handle('notes:npcNote', (_e, id: unknown, edit: unknown) => {
    const e = edit as NpcNoteEdit
    if (!str(id, 100) || !e || typeof e !== 'object') return { ok: false, error: 'Bad request.' }
    const okText = (v: unknown): boolean => str(v, 400)
    const okIndex = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000
    const valid =
      (e.action === 'add' && okText(e.text)) ||
      (e.action === 'edit' && okIndex(e.index) && okText(e.text) && (e.was === undefined || okText(e.was))) ||
      (e.action === 'delete' && okIndex(e.index) && (e.was === undefined || okText(e.was)))
    if (!valid) return { ok: false, error: 'Bad request.' }
    return noteAct((t) => t.notes.playerNpcNote(id, e))
  })
}
