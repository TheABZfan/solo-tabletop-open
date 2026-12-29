import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import { promises as fs } from 'node:fs'
import type { AppSettingsView } from '../../shared/ipc'
import { AUTOSAVE_MINUTES, autosaveFolder, cleanAutosaveSettings } from '../autosave'
import { CampaignError, setPlayerName } from '../campaign'
import { listAudioFiles } from '../audio'
import { CANCELLED, campaignAct } from './campaigns'
import type { IpcContext } from './context'

// The app around the table: settings (the audio folder), the GM console, external links,
// backups and autosave.

async function settingsView(ctx: IpcContext): Promise<AppSettingsView> {
  const dir = ctx.audioDir()
  const files = await listAudioFiles(dir).catch(() => [])
  const lib = ctx.soundLibrary()
  return {
    audioDir: dir,
    audioFiles: files.length,
    library: lib?.root ? { folder: lib.root, sounds: lib.size, on: lib.on } : null,
    originalMusic: ctx.settings().originalMusic === true,
    playerName: ctx.settings().playerName ?? '',
    rulesDir: ctx.rules() ? (process.env.TABLETOP_RULES_DIR ?? ctx.settings().rulesDir ?? ctx.defaultRulesDir()) : null
  }
}

async function chooseBackupFolder(ctx: IpcContext): Promise<boolean> {
  const win = ctx.win()
  if (!win) return false
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose where backups go (for example your Google Drive folder)',
    defaultPath: ctx.backupDir() ?? app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory']
  })
  if (r.canceled || !r.filePaths[0]) return false
  ctx.settings().backupDir = r.filePaths[0]
  await ctx.saveSettings()
  return true
}

export function registerAppIpc(ctx: IpcContext): void {
  // ---------------------------------------------------------------- settings
  ipcMain.handle('settings:get', () => settingsView(ctx))
  ipcMain.handle('settings:chooseAudioFolder', async () => {
    const win = ctx.win()
    if (!win) return settingsView(ctx)
    const r = await dialog.showOpenDialog(win, { title: 'Choose your audio folder', defaultPath: ctx.audioDir(), properties: ['openDirectory', 'createDirectory'] })
    if (!r.canceled && r.filePaths[0]) {
      ctx.settings().audioDir = r.filePaths[0]
      await ctx.saveSettings()
    }
    return settingsView(ctx)
  })
  // The player's sound effects library: on or off, and what the window plays for each name.
  ipcMain.handle('settings:useSoundLibrary', async (_e, on: unknown) => {
    ctx.settings().sfxLibraryOff = on === false ? true : undefined
    await ctx.saveSettings()
    const lib = ctx.soundLibrary()
    if (lib) lib.on = on !== false
    ctx.win()?.webContents.send('audio:library', lib?.view() ?? null)
    return settingsView(ctx)
  })
  // The player's music list: the original music beside the recorded, or not. The GM's choice is not affected.
  ipcMain.handle('settings:showOriginalMusic', async (_e, on: unknown) => {
    ctx.settings().originalMusic = on === true ? true : undefined
    await ctx.saveSettings()
    return settingsView(ctx)
  })
  // The player's name: in the GM's instructions and the log from the next time a campaign is opened.
  ipcMain.handle('settings:setPlayerName', async (_e, name: unknown) => {
    const clean = typeof name === 'string' ? name.replace(/[^\p{L}\p{M}\p{N} .'’-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40) : ''
    ctx.settings().playerName = clean || undefined
    setPlayerName(clean)
    await ctx.saveSettings()
    return settingsView(ctx)
  })
  ipcMain.handle('audio:recordedMusic', () => ctx.recordedMusic()?.sets ?? null)
  ipcMain.handle('audio:library', () => ctx.soundLibrary()?.view() ?? null)
  ipcMain.on('settings:openAudioFolder', () => {
    void fs.mkdir(ctx.audioDir(), { recursive: true }).then(() => shell.openPath(ctx.audioDir()))
  })

  // The GM has finished: flash the taskbar button, but only while the player is looking at another program.
  ipcMain.handle('app:attention', (_e, flash: unknown) => {
    if (BrowserWindow.getFocusedWindow()) return false
    const win = ctx.win()
    if (flash === true && win && !win.isDestroyed()) {
      win.flashFrame(true)
      win.once('focus', () => win.flashFrame(false))
    }
    return true
  })

  // ---------------------------------------------------------------- the GM console and links
  ipcMain.handle('console:start', (_e, cols: number, rows: number) => ctx.consoleService.start(cols, rows))
  ipcMain.handle('console:restart', (_e, cols: number, rows: number) => ctx.consoleService.restart(cols, rows))
  ipcMain.on('console:write', (_e, data: string) => {
    ctx.aiPlayer.relay.playerTyped(String(data))
    ctx.consoleService.write(String(data))
  })
  ipcMain.on('console:resize', (_e, cols: number, rows: number) => ctx.consoleService.resize(cols, rows))
  // New session: the GM hands over, then the console restarts with a fresh conversation.
  ipcMain.handle('gm:get', () => ctx.gmView())
  ipcMain.handle('gm:newSession', async () => {
    await ctx.handover.start()
    return ctx.gmView()
  })
  ipcMain.handle('gm:cancelHandover', () => {
    ctx.handover.cancel()
    return ctx.gmView()
  })
  ipcMain.handle('gm:restartAnyway', async () => {
    await ctx.handover.restartAnyway()
    return ctx.gmView()
  })
  ipcMain.on('app:openExternal', (_e, url: string) => {
    // Only links shown in the console or our own install link; never anything else.
    if (typeof url === 'string' && url.length < 2000 && /^https?:\/\/[^\s]+$/.test(url)) void shell.openExternal(url)
  })

  // ---------------------------------------------------------------- backups and autosave
  ipcMain.handle('backup:chooseFolder', () => campaignAct(ctx, async () => ((await chooseBackupFolder(ctx)) ? `Backups will go to ${ctx.backupDir()}.` : CANCELLED)))
  ipcMain.handle('backup:now', () =>
    campaignAct(ctx, async () => {
      if (!ctx.backupDir() && !(await chooseBackupFolder(ctx))) return CANCELLED
      return ctx.backupNow()
    })
  )
  ipcMain.handle('autosave:set', (_e, v: unknown) =>
    campaignAct(ctx, async () => {
      const q = v as { enabled?: unknown; minutes?: unknown }
      if (!q || typeof q !== 'object') throw new CampaignError('Bad request.')
      const settings = ctx.settings()
      const cur = cleanAutosaveSettings(settings.autosave)
      if (q.enabled !== undefined && typeof q.enabled !== 'boolean') throw new CampaignError('Bad request.')
      if (q.minutes !== undefined && !AUTOSAVE_MINUTES.includes(q.minutes as number)) throw new CampaignError('Bad request.')
      settings.autosave = { ...cur, ...(q.enabled !== undefined ? { enabled: q.enabled as boolean } : {}), ...(q.minutes !== undefined ? { minutes: q.minutes as number } : {}) }
      await ctx.saveSettings()
      ctx.autosaver.reschedule()
      return undefined
    })
  )
  ipcMain.handle('autosave:now', () =>
    campaignAct(ctx, async () => {
      const r = await ctx.autosaver.save(true)
      if (!r) throw new CampaignError(ctx.autosaver.lastError ? `Autosave failed: ${ctx.autosaver.lastError}` : 'Nothing to autosave.')
      return `Saved ${r.name}.`
    })
  )
  ipcMain.on('autosave:openFolder', () => {
    const dir = autosaveFolder(ctx.autosaveRoot(), ctx.campaignDir())
    void fs.mkdir(dir, { recursive: true }).then(() => shell.openPath(dir))
  })
  ipcMain.on('backup:openFolder', () => {
    const dir = ctx.backupDir()
    if (dir) void fs.mkdir(dir, { recursive: true }).then(() => shell.openPath(dir))
  })
}
