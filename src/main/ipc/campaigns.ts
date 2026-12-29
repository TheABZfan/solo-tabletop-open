import { app, dialog, ipcMain, shell } from 'electron'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import {
  CampaignError,
  briefStatus,
  createCampaign,
  importCampaignFolder,
  importPlainFolder,
  isCampaign,
  linkWorld,
  readCampaignWorld,
  listCampaigns,
  refreshGmInstructions,
  safeFolderName,
  systemSummaries
} from '../campaign'
import { BackupError, listBackups, restoreBackup } from '../backups'
import { autosaveFolder, cleanAutosaveSettings, listAutosaves } from '../autosave'
import { CampaignUnreadable } from '../campaignRecovery'
import { ZipError } from '../zip'
import { exists } from '../fileStore'
import { TableError } from '../jsonStore'
import { WorldLibrary } from '../world'
import type { CampaignsResult, CampaignsView, NewCampaignRequest } from '../../shared/campaigns'
import { str, type IpcContext } from './context'

export const CANCELLED = { cancelled: true as const }

async function campaignsView(ctx: IpcContext): Promise<CampaignsView> {
  const systems = ctx.systems()
  const name = ctx.table()?.view().campaignName ?? ''
  const dir = ctx.campaignDir()
  return {
    campaignsDir: ctx.campaignsDir(),
    current: dir,
    campaigns: await listCampaigns(ctx.campaignsDir()),
    systems: systemSummaries(systems),
    brief: dir ? await briefStatus(dir, systems) : { state: 'current' },
    backupDir: ctx.backupDir(),
    backups: dir ? await listBackups(ctx.backupDir(), name, path.basename(dir)) : [],
    autosave: {
      settings: cleanAutosaveSettings(ctx.settings().autosave),
      dir: dir ? autosaveFolder(ctx.autosaveRoot(), dir) : ctx.autosaveRoot(),
      list: dir ? await listAutosaves(ctx.autosaveRoot(), dir) : [],
      lastError: ctx.autosaver.lastError
    },
    rulesDir: ctx.rulesDirPath(),
    worldsDir: ctx.worldsDir(),
    worlds: await WorldLibrary.list(ctx.worldsDir()),
    world: dir ? await readCampaignWorld(dir) : null
  }
}

/** Close the open campaign and open another; the console starts again in the new folder. */
export async function switchCampaign(ctx: IpcContext, dir: string): Promise<void> {
  await ctx.openCampaign(dir)
  ctx.win()?.webContents.send('console:exit', { running: false, error: null })
}

/** Only a campaign listed in the Campaigns folder, and never the one that is open, may be deleted. */
async function deletableCampaign(ctx: IpcContext, dir: string): Promise<{ dir: string; name: string }> {
  const root = path.resolve(ctx.campaignsDir())
  const want = path.resolve(dir)
  const rel = path.relative(root, want)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) throw new CampaignError('That campaign is not in your Campaigns folder.')
  const found = (await listCampaigns(root)).find((c) => path.resolve(c.dir) === want)
  if (!found) throw new CampaignError('That campaign is not in your Campaigns folder.')
  if (ctx.table() && want === path.resolve(ctx.campaignDir())) throw new CampaignError('That campaign is open now. Open another campaign first, then delete this one.')
  return { dir: want, name: found.name }
}

/** Run a campaigns action; expected problems come back as a message. */
export async function campaignAct(ctx: IpcContext, fn: () => Promise<string | undefined | { cancelled: true }>): Promise<CampaignsResult> {
  try {
    const r = await fn()
    if (r && typeof r === 'object') return { ok: false, error: '', cancelled: true }
    return { ok: true, message: r, view: await campaignsView(ctx) }
  } catch (err) {
    // The window already shows the message about that campaign, with its autosaves.
    if (err instanceof CampaignUnreadable) return { ok: true, view: await campaignsView(ctx) }
    if (err instanceof CampaignError || err instanceof BackupError || err instanceof ZipError || err instanceof TableError) return { ok: false, error: err.message }
    console.error(err)
    return { ok: false, error: `Something went wrong: ${err instanceof Error ? err.message : String(err)}` }
  }
}

/** The Campaigns dialog: open, make, import and restore campaigns, and refresh the GM instructions. */
export function registerCampaignsIpc(ctx: IpcContext): void {
  ipcMain.handle('campaigns:view', () => campaignsView(ctx))
  ipcMain.handle('campaigns:open', (_e, dir: unknown) =>
    campaignAct(ctx, async () => {
      if (!str(dir, 1000)) throw new CampaignError('Bad request.')
      const known = (await listCampaigns(ctx.campaignsDir())).some((c) => path.resolve(c.dir) === path.resolve(dir))
      if (!known) throw new CampaignError('That campaign is not in your Campaigns folder.')
      if ((!ctx.table() || path.resolve(dir) !== path.resolve(ctx.campaignDir()))) await switchCampaign(ctx, dir)
      return undefined
    })
  )
  ipcMain.handle('campaigns:openOther', () =>
    campaignAct(ctx, async () => {
      const win = ctx.win()
      if (!win) return CANCELLED
      const r = await dialog.showOpenDialog(win, { title: 'Open a campaign folder', defaultPath: ctx.campaignsDir(), properties: ['openDirectory'] })
      if (r.canceled || !r.filePaths[0]) return CANCELLED
      const dir = r.filePaths[0]
      if (!(await isCampaign(dir))) throw new CampaignError('That folder is not a campaign (it has no campaign.json). To bring in another folder, use Import.')
      await switchCampaign(ctx, dir)
      return undefined
    })
  )
  ipcMain.handle('campaigns:chooseParent', async () => {
    const win = ctx.win()
    if (!win) return null
    const r = await dialog.showOpenDialog(win, { title: 'Where should the new campaign go?', defaultPath: ctx.campaignsDir(), properties: ['openDirectory', 'createDirectory'] })
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0]
  })
  ipcMain.handle('campaigns:create', (_e, req: unknown) =>
    campaignAct(ctx, async () => {
      const q = req as NewCampaignRequest
      if (!q || typeof q !== 'object' || !str(q.name, 80) || !str(q.systemId, 40) || !str(q.templateId, 40)) throw new CampaignError('Bad request.')
      if (q.characterName !== undefined && !str(q.characterName, 60)) throw new CampaignError('Bad request.')
      if (q.parent !== undefined && !str(q.parent, 1000)) throw new CampaignError('Bad request.')
      if (q.world !== undefined && q.world !== null && !str(q.world, 120)) throw new CampaignError('Bad request.')
      if (!q.name.trim()) throw new CampaignError('Give the campaign a name.')
      const parent = q.parent || ctx.campaignsDir()
      await fs.mkdir(parent, { recursive: true })
      const dir = path.join(parent, safeFolderName(q.name))
      if (await exists(dir)) throw new CampaignError(`There is already a folder called "${path.basename(dir)}" there. Pick another name.`)
      await createCampaign(ctx.systems(), { systemId: q.systemId, templateId: q.templateId, dir, name: q.name, characterName: q.characterName, rulesDir: ctx.rulesDirPath(), worldsDir: ctx.worldsDir(), world: q.world || null })
      await switchCampaign(ctx, dir)
      return `Made "${q.name.trim()}" in ${dir}${q.world ? `, set in ${q.world}` : ''}.`
    })
  )
  ipcMain.handle('campaigns:import', () =>
    campaignAct(ctx, async () => {
      const win = ctx.win()
      if (!win) return CANCELLED
      const r = await dialog.showOpenDialog(win, { title: 'Import a campaign folder', defaultPath: app.getPath('documents'), properties: ['openDirectory'] })
      if (r.canceled || !r.filePaths[0]) return CANCELLED
      const from = r.filePaths[0]
      await fs.mkdir(ctx.campaignsDir(), { recursive: true })
      if (await isCampaign(from)) {
        const rel = path.relative(ctx.campaignsDir(), from)
        if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
          await switchCampaign(ctx, from)
          return 'That campaign is already in your Campaigns folder, so it was opened.'
        }
        const choice = await dialog.showMessageBox(win, {
          type: 'question',
          message: 'Import this campaign',
          detail:
            'Copy it into your Campaigns folder (recommended: you play on your own copy, and the original stays as it was), or open it where it is?',
          buttons: ['Copy into Campaigns', 'Open where it is', 'Cancel'],
          defaultId: 0,
          cancelId: 2
        })
        if (choice.response === 2) return CANCELLED
        if (choice.response === 1) {
          await switchCampaign(ctx, from)
          return `Opened ${from}.`
        }
        const to = await importCampaignFolder(from, ctx.campaignsDir())
        await switchCampaign(ctx, to)
        return `Copied into ${to} and opened it.`
      }
      const choice = await dialog.showMessageBox(win, {
        type: 'question',
        message: 'This folder is not a Solo Tabletop campaign yet',
        detail:
          `Import makes a new campaign called "${path.basename(from)}" from the Blank template and copies this folder into it under "imported". ` +
          'The GM reads those files and sets up the journal, NPC cards, your sheet and the first scene from them. The original folder is not changed.',
        buttons: ['Import', 'Cancel'],
        defaultId: 0,
        cancelId: 1
      })
      if (choice.response !== 0) return CANCELLED
      const to = await importPlainFolder(from, ctx.campaignsDir(), ctx.systems(), ctx.rulesDirPath(), undefined, ctx.worldsDir())
      await switchCampaign(ctx, to)
      return `Made "${path.basename(to)}" with the old files in imported/. Ask the GM to read them and set up the campaign.`
    })
  )
  ipcMain.handle('campaigns:restore', (_e, file: unknown) =>
    campaignAct(ctx, async () => {
      const win = ctx.win()
      if (!win) return CANCELLED
      let zip: string
      if (typeof file === 'string') {
        const name = ctx.table()?.view().campaignName ?? ''
        const known = [...(await listBackups(ctx.backupDir(), name, path.basename(ctx.campaignDir()))), ...(await listAutosaves(ctx.autosaveRoot(), ctx.campaignDir()))].find((b) => b.file === file)
        if (!known) throw new CampaignError('That backup is not in your backup or autosave folder.')
        zip = known.file
      } else {
        const r = await dialog.showOpenDialog(win, {
          title: 'Restore a backup',
          defaultPath: ctx.backupDir() ?? app.getPath('documents'),
          properties: ['openFile'],
          filters: [{ name: 'Campaign backups', extensions: ['zip'] }]
        })
        if (r.canceled || !r.filePaths[0]) return CANCELLED
        zip = r.filePaths[0]
      }
      const to = await restoreBackup(zip, ctx.campaignsDir())
      await switchCampaign(ctx, to)
      return `Restored into ${to} and opened it. The campaign you had open is unchanged.`
    })
  )
  ipcMain.handle('campaigns:refreshBrief', () =>
    campaignAct(ctx, async () => {
      if (!ctx.table()) throw new CampaignError('No campaign is open.')
      const r = await refreshGmInstructions(ctx.campaignDir(), ctx.systems(), ctx.rulesDirPath(), undefined, ctx.worldsDir())
      ctx.setBrief((await briefStatus(ctx.campaignDir(), ctx.systems())).state)
      ctx.pushState()
      return r.savedAs
        ? `The GM instructions are up to date. The old file is saved as ${r.savedAs}. Restart the GM console so the GM reads them.`
        : 'The GM instructions are written. Restart the GM console so the GM reads them.'
    })
  )
  ipcMain.handle('campaigns:delete', (_e, dir: unknown) =>
    campaignAct(ctx, async () => {
      if (!str(dir, 1000)) throw new CampaignError('Bad request.')
      const target = await deletableCampaign(ctx, dir)
      try {
        // The Recycle Bin, never a hard delete: a campaign deleted by mistake can still be put back from there.
        await shell.trashItem(target.dir)
      } catch (err) {
        throw new CampaignError(
          `Windows couldn't move "${target.name}" to the Recycle Bin, so nothing was deleted. ${err instanceof Error ? err.message : String(err)}`.trim()
        )
      }
      return `Deleted "${target.name}". It is in the Recycle Bin if you change your mind. Its backups and autosaves are kept.`
    })
  )
  ipcMain.handle('campaigns:linkWorld', (_e, name: unknown) =>
    campaignAct(ctx, async () => {
      if (!ctx.table()) throw new CampaignError('No campaign is open.')
      if (name !== null && !str(name, 120)) throw new CampaignError('Bad request.')
      const r = await linkWorld(ctx.campaignDir(), ctx.worldsDir(), name || null)
      await ctx.reloadWorld()
      // The world's maps were written by the app, so the maps folder watcher skips them: read them in now.
      if (r.maps.length) await ctx.table()?.maps.load()
      ctx.pushState()
      if (!name) return 'This campaign is no longer linked to a world. Restart the GM console so the GM knows.'
      const maps = r.maps.length ? ` Added the world's map${r.maps.length === 1 ? '' : 's'}: ${r.maps.join(', ')}.` : ''
      return `This campaign is now set in ${name}.${maps} Restart the GM console so the GM starts using the lore.`
    })
  )
  ipcMain.on('campaigns:openWorldsFolder', () => {
    void fs.mkdir(ctx.worldsDir(), { recursive: true }).then(() => shell.openPath(ctx.worldsDir())).catch(() => undefined)
  })
}
