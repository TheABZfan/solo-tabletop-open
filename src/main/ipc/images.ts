import { ipcMain, shell } from 'electron'
import { promises as fs } from 'node:fs'
import type { AddImageResult } from '../../shared/images'
import { dropPortraits, playerPortrait } from '../images'
import { TableError } from '../jsonStore'
import { act, str, type IpcContext } from './context'

/** The Images window and the portraits on sheets. */
export function registerImagesIpc(ctx: IpcContext): void {
  ipcMain.handle('images:get', () => ctx.table()?.images.view() ?? { images: [] })
  ipcMain.handle('images:add', async (_e, name: unknown, bytes: unknown): Promise<AddImageResult> => {
    const t = ctx.table()
    if (!t) return { ok: false, error: 'No campaign is open.' }
    if (!str(name, 400) || !(bytes instanceof Uint8Array)) return { ok: false, error: 'Bad request.' }
    try {
      return { ok: true, path: await t.images.add(name, bytes) }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      console.error(err)
      return { ok: false, error: "The picture couldn't be saved." }
    }
  })
  ipcMain.handle('images:remove', (_e, rel: unknown) => {
    if (!str(rel, 300)) return { ok: false, error: 'Bad request.' }
    return act(ctx, async (t) => {
      const file = t.images.file(rel)
      if (!file) throw new TableError('That picture is no longer in the Images folder.')
      await shell.trashItem(file).catch(() => {
        throw new TableError("Windows couldn't move it to the Recycle Bin. Open the folder and delete it there.")
      })
      await dropPortraits(t, rel)
      await t.images.refresh()
    })
  })
  ipcMain.on('images:openFolder', () => {
    const dir = ctx.table()?.images.dir
    if (dir) void fs.mkdir(dir, { recursive: true }).then(() => shell.openPath(dir)).catch((err) => console.error('[images]', err))
  })
  ipcMain.handle('images:portrait', (_e, sheetId: unknown, rel: unknown) => {
    if (!str(sheetId, 80) || !(rel === null || str(rel, 300))) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => playerPortrait(t, sheetId, rel))
  })
}
