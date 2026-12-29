import { ipcMain } from 'electron'
import { act, str, type IpcContext } from './context'
import { proseService } from '../freshProse'
import type { ProseView } from '../../shared/freshProse'

/** Fresh prose: the player's tired list (add from the narration, remove, limits) and the scan's suggestions. */
export function registerProseIpc(ctx: IpcContext): void {
  const view = async (): Promise<ProseView> => {
    const t = ctx.table()
    return t ? proseService.view(t) : { entries: [], suggestions: [], off: false }
  }
  proseService.on('change', () => {
    void view().then((v) => ctx.win()?.webContents.send('prose:changed', v))
  })
  const withView = async (r: { ok: boolean; error?: string }): Promise<{ ok: boolean; error?: string; view: ProseView }> => ({ ...r, view: await view() })
  const bad = async (): Promise<{ ok: boolean; error?: string; view: ProseView }> => withView({ ok: false, error: 'Bad request.' })

  ipcMain.handle('prose:view', () => view())
  ipcMain.handle('prose:add', async (_e, phrase: unknown, max: unknown) => {
    if (!str(phrase, 200) || !(max === undefined || max === null || (typeof max === 'number' && Number.isFinite(max)))) return bad()
    return withView(await act(ctx, (t) => proseService.add(t, phrase, { ...(typeof max === 'number' ? { max } : {}) })))
  })
  ipcMain.handle('prose:remove', async (_e, phrase: unknown) => {
    if (!str(phrase, 200)) return bad()
    return withView(await act(ctx, (t) => proseService.remove(t, phrase)))
  })
  ipcMain.handle('prose:setMax', async (_e, phrase: unknown, max: unknown) => {
    if (!str(phrase, 200) || typeof max !== 'number' || !Number.isFinite(max)) return bad()
    return withView(await act(ctx, (t) => proseService.setMax(t, phrase, max)))
  })
  ipcMain.handle('prose:accept', async (_e, phrase: unknown) => {
    if (!str(phrase, 200)) return bad()
    return withView(await act(ctx, (t) => proseService.accept(t, phrase)))
  })
  ipcMain.handle('prose:dismiss', async (_e, phrase: unknown) => {
    if (!str(phrase, 200)) return bad()
    return withView(await act(ctx, (t) => proseService.dismiss(t, phrase)))
  })
  ipcMain.handle('prose:scan', async () => withView(await act(ctx, (t) => proseService.scan(t))))
}
