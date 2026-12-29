import { ipcMain } from 'electron'
import { EMPTY_COMPANIES, describeCompanies, type CompaniesFile } from '../../shared/companies'
import { act, type IpcContext } from './context'

/** Company colours: the player reads and saves the company looks and squad lists of the open campaign. */
export function registerCompaniesIpc(ctx: IpcContext): void {
  ipcMain.handle('companies:get', (): CompaniesFile => ctx.table()?.companies.current ?? EMPTY_COMPANIES)
  ipcMain.handle('companies:save', (_e, file: unknown) => {
    if (!file || typeof file !== 'object' || JSON.stringify(file).length > 60_000) return { ok: false, error: 'Bad request.' }
    return act(ctx, async (t) => {
      await t.companies.update(() => ({ next: t.companies.parse(file), result: null }))
      await t.events.append(
        'token',
        `${t.playerName} changed the company colours. Tokens named on a squad list wear them on every map by themselves. Now:\n${describeCompanies(t.companies.current!)}`
      )
      await t.logLine('player', 'token', 'Company colours changed.')
    })
  })
}
