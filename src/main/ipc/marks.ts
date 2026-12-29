import { ipcMain } from 'electron'
import { playerAddMark, playerClearMarks, playerRemoveMark, playerUpdateMark, type PlayerMarkInput, type PlayerMarkPatch } from '../tableMarks'
import { act, str, type IpcContext } from './context'

/** Shapes on the battlemap: the player puts them down, moves, changes and removes them (markers only). */
export function registerMarkIpc(ctx: IpcContext): void {
  const small = (v: unknown): boolean => !!v && typeof v === 'object' && JSON.stringify(v).length < 6000
  ipcMain.handle('marks:add', async (_e, input: unknown) => {
    if (!small(input)) return { ok: false, error: 'Bad shape request.' }
    let id: string | undefined
    const r = await act(ctx, async (t) => {
      id = await playerAddMark(t, input as PlayerMarkInput)
    })
    return r.ok ? { ...r, id } : r
  })
  ipcMain.handle('marks:update', (_e, id: unknown, patch: unknown) => {
    if (!str(id, 64) || !small(patch)) return { ok: false, error: 'Bad shape request.' }
    return act(ctx, (t) => playerUpdateMark(t, id, patch as PlayerMarkPatch))
  })
  ipcMain.handle('marks:remove', (_e, id: unknown) => {
    if (!str(id, 64)) return { ok: false, error: 'Bad shape request.' }
    return act(ctx, (t) => playerRemoveMark(t, id))
  })
  ipcMain.handle('marks:clear', () => act(ctx, (t) => playerClearMarks(t)))
}
