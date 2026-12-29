import { ipcMain } from 'electron'
import { LIKELIHOODS, tableInfo, tableView, type Likelihood } from '../../shared/randomTables'
import { playerAskOracle, playerRollTable } from '../randomTables'
import { act, str, type IpcContext } from './context'

/** Random tables and the oracle for the player: only the public tables, never GM notes. */
export function registerRandomTablesIpc(ctx: IpcContext): void {
  ipcMain.handle('tables:list', async () => {
    const t = ctx.table()
    if (!t) return []
    await t.randomTables.refresh().catch(() => undefined)
    return t.randomTables.all(true).map(tableInfo)
  })
  ipcMain.handle('tables:show', async (_e, ref: unknown) => {
    const t = ctx.table()
    if (!t || !str(ref, 140)) return null
    await t.randomTables.refresh().catch(() => undefined)
    try {
      return tableView(t.randomTables.find(ref, { publicOnly: true }), t.wearSeason())
    } catch {
      return null
    }
  })
  ipcMain.handle('tables:roll', async (_e, ref: unknown) => {
    if (!str(ref, 140)) return { ok: false, error: 'Bad table request.' }
    let text: string | undefined
    const r = await act(ctx, async (t) => {
      text = await playerRollTable(t, ref)
    })
    return { ...r, text }
  })
  ipcMain.handle('oracle:ask', async (_e, question: unknown, likelihood: unknown) => {
    if (!str(question, 200) || !(likelihood === 'gm' || (LIKELIHOODS as readonly string[]).includes(likelihood as string))) {
      return { ok: false, error: 'Bad oracle request.' }
    }
    let text: string | undefined
    const r = await act(ctx, async (t) => {
      text = await playerAskOracle(t, question, likelihood as Likelihood | 'gm')
    })
    return { ...r, text }
  })
}
