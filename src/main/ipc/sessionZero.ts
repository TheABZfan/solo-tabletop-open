import { ipcMain } from 'electron'
import { cleanAnswers } from '../../shared/sessionZero'
import { changeAnswers, keepAnswers, sendSessionZero, sessionZeroView } from '../sessionZero'
import { act, type IpcContext } from './context'

/** The session zero form: what it shows, keeping it half-filled, sending it to the GM, and changing the answers later. */
export function registerSessionZeroIpc(ctx: IpcContext): void {
  ipcMain.handle('sessionZero:get', () => {
    const t = ctx.table()
    return t ? sessionZeroView(ctx, t) : null
  })
  ipcMain.handle('sessionZero:keep', (_e, answers: unknown, closed: unknown) => act(ctx, (t) => keepAnswers(t, cleanAnswers(answers), closed === true)))
  ipcMain.handle('sessionZero:change', (_e, answers: unknown) => act(ctx, (t) => changeAnswers(t, cleanAnswers(answers))))
  ipcMain.handle('sessionZero:send', async (_e, answers: unknown, talk: unknown) => {
    let gm: Awaited<ReturnType<typeof sendSessionZero>> | null = null
    const r = await act(ctx, async (t) => {
      gm = await sendSessionZero(ctx, t, cleanAnswers(answers), talk === true)
    })
    return { ...r, gm }
  })
}
