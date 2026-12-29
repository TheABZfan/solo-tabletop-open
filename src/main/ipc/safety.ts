import { ipcMain } from 'electron'
import { copyOpens } from '../campaignRecovery'
import { restoreBackup } from '../backups'
import { CampaignError } from '../campaign'
import type { SafetyView, WarningId } from '../../shared/safety'
import { campaignAct, switchCampaign } from './campaigns'
import type { IpcContext } from './context'

export interface SafetyControl {
  view(): SafetyView
  /** Put the message about a campaign away (only while another one is open). */
  dismissTrouble(): void
  dismissWarning(id: WarningId): void
}

/** The messages about a campaign that couldn't be opened, damaged settings and saves that failed. */
export function registerSafetyIpc(ctx: IpcContext, safety: SafetyControl): void {
  ipcMain.handle('safety:get', () => safety.view())
  ipcMain.on('safety:dismiss', (_e, id: unknown) => {
    if (id === 'trouble') safety.dismissTrouble()
    else if (id === 'settings' || id === 'save' || id === 'autosave' || id === 'daily') safety.dismissWarning(id)
  })
  // Open an autosave or backup of the campaign that couldn't be opened, as a new copy; the damaged one stays as it is.
  ipcMain.handle('safety:recover', (_e, file: unknown) =>
    campaignAct(ctx, async () => {
      const copy = safety.view().trouble?.copies.find((c) => c.file === file)
      if (!copy) throw new CampaignError('That autosave is not in the list any more.')
      if (!(await copyOpens(copy.file))) throw new CampaignError("That autosave is damaged too, so it wasn't opened. Try an older one.")
      const to = await restoreBackup(copy.file, ctx.campaignsDir())
      await switchCampaign(ctx, to)
      return undefined
    })
  )
  // Try the same campaign again (a drive that is back, a file that was put right).
  ipcMain.handle('safety:retry', () =>
    campaignAct(ctx, async () => {
      const t = safety.view().trouble
      if (t?.dir) await switchCampaign(ctx, t.dir)
      return undefined
    })
  )
}
