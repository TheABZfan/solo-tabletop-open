import { app, BrowserWindow, dialog, ipcMain, nativeImage, net, protocol, screen } from 'electron'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import type { TableState } from '../shared/ipc'
import { EMPTY_COMBAT, combatView } from '../shared/combat'
import { HOOK_PATH, PRETOOL_PATH, STOP_PATH, startMcpServer, type RunningMcpServer } from './mcpServer'
import { campaignIsolation, consoleEnv, writeCampaignMcpJson, writeLaunchSettings } from './launchConfig'
import { ConsoleService } from './consoleService'
import { AiPlayerService } from './aiPlayerService'
import { registerPlayerTools } from './mcpPlayerTools'
import { registerAiPlayerIpc } from './ipc/aiPlayer'
import { partyFor, readSetup } from './aiPlayer'
import { HandoverController, MemoryTracker, SessionNotes, statusCommand, writeStatusScript } from './gmSession'
import type { GmSessionView } from '../shared/gmSession'
import { HOOK_CONTEXT_LIMIT } from './eventLog'
import { resolveClaude } from './claudeBinary'
import { CODEX_GM_PROFILE, codexArgs, codexUsage, hookCommand, stopTranscript, writeCodexProfile, writeHookScript } from './agents'
import { agentFor, rememberAgent, sameAgentAsLast } from './agentChoice'
import { lastGm, rememberGm, type LastGm } from './lastGm'
import { registerAgentsIpc } from './ipc/agents'
import { denyAnswer, guardTool, preToolInput, type Guard } from './agentGuard'
import type { AgentId } from '../shared/agents'
import { claudeVersion, ensureInstructionsLoad, moveToAgentsMd, readGmFile } from './gmFile'
import { freshNote } from './tableCombat'
import { briefStatus, campaignSystemOf, composeBrief, ensureCampaign, isCampaign, loadSystems, refreshGmInstructions, setBundledRules, setPlayerName, systemRulesDir, readHouseRules, readCampaignOptions, readSessionZero, readCampaignWorld, type GameSystem } from './campaign'
import { UpdateService, takeResume, writeResume } from './updates'
import type { UpdateView } from '../shared/updates'
import { BUILD } from './buildInfo'
import { BriefNotices, appMadePart, briefChangeNote } from './briefNotices'
import { activeModules } from '../shared/downtime'
import { BackupError, makeBackup } from './backups'
import { CampaignUnreadable, campaignCopies, newestGoodCopy } from './campaignRecovery'
import { dailyCopy } from './dailyCopy'
import { bulkDir } from './bulkFolder'
import { SettingsFile } from './settingsFile'
import type { CampaignTrouble, SafetyView, SafetyWarning, WarningId } from '../shared/safety'
import { Autosaver, cleanAutosaveSettings } from './autosave'
import type { BriefStatus } from '../shared/campaigns'
import { atomicWriteJson, friendlyReason, watchSaves } from './fileStore'
import { Table } from './table'
import { workerThrower } from './diceThreads'
import type { NotesChange } from './notes'
import type { JournalTab } from '../shared/notes'
import { STAGE_IDLE } from '../shared/stage'
import { ASSET_SCHEME, assetFile, mapImageFile } from './assets'
import { WorldLibrary } from './world'
import { LoreHints } from './mcpWorldTools'
import { WorldHints, campaignDay, campaignSession, peekPowers, powerFactCards } from './powers'
import { CalendarHints, calendarFor } from './calendar'
import { heroCheckForPrompt } from './heroPoints'
import { proseService } from './freshProse'
import { GmRelationHints, TONE_GM_FOOTER } from './relationsBrief'
import { FactHints, SpeechCheck, avoidWords, digestWrittenSince, DIGEST_MISSING, formatHits, needsDigest, recallSearch } from './continuity'
import { LIBRARY_HOST, SoundLibrary, findLibraryRoot } from './soundLibrary'
import { musicForPrompt } from './autoMusic'
import { RECORDED_HOST, RecordedMusic } from './recordedMusic'
import { RulesLibrary } from './rules'
import { AUDIO_SCHEME, audioFileForUrl } from './audio'
import { createReadStream, existsSync } from 'node:fs'
import { Readable } from 'node:stream'
import type { AppSettings, IpcContext } from './ipc/context'
import { registerAppIpc } from './ipc/app'
import { registerDiceIpc } from './ipc/dice'
import { diceStore, loadDice } from './diceLooks'
import { registerCampaignsIpc } from './ipc/campaigns'
import { registerAskIpc } from './ipc/ask'
import { albumPages } from './album'
import { notesForWindow } from './npcFaces'
import { handoutsView } from './handouts'
import { ensureImageFolders } from './images'
import { registerImagesIpc } from './ipc/images'
import { rollAskNote } from './rollAsk'
import { registerNotesIpc } from './ipc/notes'
import { registerPlacesIpc } from './ipc/places'
import { registerRenderIpc, windowRenderers } from './ipc/render'
import { registerSessionZeroIpc } from './ipc/sessionZero'
import { sessionZeroOf } from './sessionZero'
import { registerSafetyIpc } from './ipc/safety'
import { registerRulesIpc } from './ipc/rules'
import { registerSheetsIpc } from './ipc/sheets'
import { registerLootIpc } from './ipc/loot'
import { registerTableIpc } from './ipc/table'
import { registerMarkIpc } from './ipc/marks'
import { registerWorldIpc } from './ipc/world'
import { registerRandomTablesIpc } from './ipc/randomTables'
import { attachDowntime, registerDowntimeIpc } from './ipc/downtime'
import { attachCalendar, registerCalendarIpc } from './ipc/calendar'
import { registerNarratorIpc } from './ipc/narrator'
import { registerProseIpc } from './ipc/prose'
import { registerCompaniesIpc } from './ipc/companies'
import { registerPopoutsIpc } from './ipc/popouts'
import { PopoutWindows } from './popouts'
import { ReloadGuard, crashLogDir, logLine, startBeats, startCrashLog, watchWindow } from './crashLog'

// Images in journal pages and NPC cards load through this scheme, from the campaign folder only.
protocol.registerSchemesAsPrivileged([
  { scheme: ASSET_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: false } },
  // The player's own audio files: streamed (with ranges) to <audio> elements.
  { scheme: AUDIO_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }
])

app.setName('Solo Tabletop Open')
if (process.env.TABLETOP_TEST_USER_DATA) app.setPath('userData', process.env.TABLETOP_TEST_USER_DATA)
// Start menu and taskbar group the window under the installed app's id.
app.setAppUserModelId('io.github.solotabletopopen')

// One copy of the app at a time (two would fight over the campaign files). A second launch brings this window forward.
const singleInstance = !!process.env.TABLETOP_TEST_USER_DATA || app.requestSingleInstanceLock()
if (!singleInstance) app.quit()
// The crash log (logs/crash.log in the app's data folder): only the copy that owns the window writes it.
if (singleInstance) startCrashLog()
const reloadGuard = new ReloadGuard()
app.on('second-instance', () => {
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
})

const launchSettingsFile = (): string => path.join(app.getPath('userData'), 'run', 'claude-settings.json')
const installedSystemsDir = (): string => (app.isPackaged ? path.join(process.resourcesPath, 'systems') : path.join(app.getAppPath(), 'systems'))
/** A live update's systems folder (GM instructions, rules text, classes, tables swapped in without a restart). */
let liveSystems: string | null = null
const systemsDir = (): string => liveSystems ?? installedSystemsDir()
/**
 * Where staged updates wait (bulkFolder.ts) for the installed app. Development runs and the tests have
 * none unless TABLETOP_UPDATES_DIR names one, so they never touch the player's.
 */
const updatesDir = (): string | null =>
  process.env.TABLETOP_UPDATES_DIR ?? (process.env.TABLETOP_TEST_USER_DATA || !app.isPackaged ? null : bulkDir('Updates', app.getPath('documents')))
let updates: UpdateService | null = null
/** Restart now was pressed: install, then the installer starts the app again. */
let restartAfterQuit = false
/** Go back was pressed: install the version used before this one instead of a waiting update. */
let goBackOnQuit = false
/** Windows is shutting down or logging off: never start an installer it would cut off. */
let sessionEnding = false
/** The first GM console start after Restart now carries on the conversation it had (claude --continue). */
let resumeConsole = false
/** The open campaign's last GM conversation, until the console has started once. */
let reopenGm: LastGm | null = null
/** When the console last started on a reopened conversation (ms), or 0. */
let reopenedAt = 0
/** A reopened conversation whose console stops this soon could not be reopened. */
const REOPEN_FAILED_MS = 10_000
/** The agent the running GM console was started on (its Stop hook feeds the memory gauge when that is Codex). */
let gmAgentRunning: AgentId = 'claude'
/** When the GM console last started (it read its instructions then). */
let consoleStartedAt: number | null = null
const briefNotices = new BriefNotices()
/** The player's own rules library, if they made one. */
const ownRulesDir = (): string => path.join(app.getPath('documents'), 'Solo Tabletop', 'Rules')
/** The free rules that come with the app. */
const bundledRulesDir = (): string => (app.isPackaged ? path.join(process.resourcesPath, 'rules') : path.join(app.getAppPath(), 'rules'))
const defaultRulesDir = (): string => (existsSync(path.join(ownRulesDir(), 'index', 'entries.jsonl')) ? ownRulesDir() : bundledRulesDir())
const defaultWorldsDir = (): string => path.join(app.getPath('documents'), 'Solo Tabletop', 'Worlds')
const worldsDir = (): string => process.env.TABLETOP_WORLDS_DIR ?? settings.worldsDir ?? defaultWorldsDir()
const defaultAudioDir = (): string => path.join(app.getPath('documents'), 'Solo Tabletop', 'Audio')
const audioDir = (): string => process.env.TABLETOP_AUDIO_DIR ?? settings.audioDir ?? defaultAudioDir()
/** The player's sound effects pack: found in the Solo Tabletop folder (or where they point it). */
let soundLibrary: SoundLibrary | null = null
async function loadSoundLibrary(): Promise<void> {
  // The end-to-end tests only get a library when they name one.
  const look = process.env.TABLETOP_TEST_USER_DATA ? null : path.join(app.getPath('documents'), 'Solo Tabletop')
  const root = process.env.TABLETOP_SFX_DIR ?? settings.sfxLibraryDir ?? (look ? await findLibraryRoot(look) : null)
  soundLibrary = await SoundLibrary.open(root ?? null, !settings.sfxLibraryOff).catch(() => null)
}
/** The music played by recorded instruments: Documents\Solo Tabletop\Music (bulkFolder.ts). The tests only get it when they name a folder. */
let recordedMusic: RecordedMusic | null = null
async function loadRecordedMusic(): Promise<void> {
  recordedMusic = await RecordedMusic.open(process.env.TABLETOP_MUSIC_DIR ?? (process.env.TABLETOP_TEST_USER_DATA ? null : bulkDir('Music', app.getPath('documents'))))
}
const defaultCampaignDir = (): string => path.join(campaignsDir(), 'The Drowned Lantern')
const autosaveRoot = (): string =>
  process.env.TABLETOP_AUTOSAVE_DIR ??
  settings.autosaveDir ??
  // Tests keep their autosaves next to their own app data, never in the player's Documents.
  (process.env.TABLETOP_TEST_USER_DATA ? path.join(process.env.TABLETOP_TEST_USER_DATA, 'Autosaves') : bulkDir('Autosaves', app.getPath('documents')))
const autosaver = new Autosaver({
  root: autosaveRoot,
  settings: () => cleanAutosaveSettings(settings.autosave),
  onSaved: () => void copyDaily(),
  onProblem: (error) =>
    setWarning('autosave', error ? { title: "The last autosave didn't work", text: `${sentence(error)} Your campaign itself is saved as you play; the app tries again at the next autosave.` } : null)
})

/** A reason as a sentence of its own. */
const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1) + (/[.?!]$/.test(s) ? '' : '.')

// ---------- Trouble with a campaign, the settings or saving: shown over the table until it is dealt with ----------
let trouble: CampaignTrouble | null = null
const warnings = new Map<WarningId, SafetyWarning>()
const safetyView = (): SafetyView => ({ trouble, warnings: [...warnings.values()] })
const pushSafety = (): void => win?.webContents.send('safety:state', safetyView())
function setWarning(id: WarningId, w: { title: string; text: string } | null): void {
  if (!w && !warnings.has(id)) return
  if (w) warnings.set(id, { id, ...w })
  else warnings.delete(id)
  pushSafety()
}
function setTrouble(t: CampaignTrouble | null): void {
  if (!t && !trouble) return
  trouble = t
  pushSafety()
}
/** Files whose last save failed: the warning goes once each of them has been saved again. */
const unsaved = new Set<string>()
watchSaves((file, err) => {
  if (!err) {
    if (unsaved.delete(file) && !unsaved.size) setWarning('save', null)
    return
  }
  unsaved.add(file)
  console.error('A save failed:', err)
  setWarning('save', { title: "The app couldn't save", text: `${sentence(friendlyReason(err))} Your last change may be lost. Put this right before you play on.` })
})

/** The day's copy of the campaign's latest autosave in the player's backup folder (refresh: the campaign is closing). */
async function copyDaily(refresh = false, dir = campaignDir): Promise<void> {
  if (!dir || !cleanAutosaveSettings(settings.autosave).enabled) return
  try {
    await dailyCopy({ autosaveRoot: autosaveRoot(), campaignDir: dir, backupDir: backupDir(), refresh })
    setWarning('daily', null)
  } catch (err) {
    console.error('The daily copy failed:', err)
    setWarning('daily', { title: "Today's copy to your backup folder didn't work", text: `${sentence(friendlyReason(err))} The app tries again at the next autosave.` })
  }
}

const settingsFile = new SettingsFile<AppSettings>(path.join(app.getPath('userData'), 'settings.json'))
const saveSettings = (): Promise<void> => settingsFile.save(settings)
const dice = diceStore(app.getPath('userData'))

let win: BrowserWindow | null = null
let mcp: RunningMcpServer | null = null
let table: Table | null = null
let settings: AppSettings = {}
let campaignDir = ''
let mcpConnected = false
let rules: RulesLibrary | null = null
/** The 5e library (the Rules folder itself); other systems' libraries sit in folders inside it. */
let baseRules: RulesLibrary | null = null
const systemLibraries = new Map<string, Promise<RulesLibrary | null>>()

/** The rules library for a campaign's game system (Rules\\pf2e for 2e), opened once. */
async function rulesFor(dir: string): Promise<RulesLibrary | null> {
  const sys = await campaignSystemOf(dir, systems).catch(() => null)
  if (!sys?.rulesFolder) return baseRules
  const root = baseRules?.root ?? (process.env.TABLETOP_RULES_DIR ?? settings.rulesDir ?? defaultRulesDir())
  const lib = systemRulesDir(sys, root)
  let p = systemLibraries.get(sys.rulesFolder)
  if (!p) {
    p = RulesLibrary.open(lib, sys.family).catch(() => null)
    systemLibraries.set(sys.rulesFolder, p)
  }
  return p
}
/** The world the open campaign is set in (its lore and pictures), if it is linked to one. */
let world: WorldLibrary | null = null
/** Dice physics runs in a worker thread (the same physics and crypto randomness, off the main process). */
const diceThrower = workerThrower()
const loreHints = new LoreHints()
const factHints = new FactHints()
const speechCheck = new SpeechCheck(factHints)
// Where the party stands with the people in play (the record and the bonds), with the GM's prompts and on its lines.
const gmRelations = new GmRelationHints()
const worldHints = new WorldHints()
const calendarHints = new CalendarHints()
let systems: GameSystem[] = []
let brief: BriefStatus['state'] = 'current'
/** The window has loaded and answers stage cues. */
let rendererReady = false

function currentState(): TableState {
  const v = table?.view()
  return {
    campaignName: v?.campaignName ?? '',
    campaignDir,
    scene: v?.scene ?? null,
    sceneError: v?.sceneError ?? null,
    mcpConnected,
    combat: v?.combat ?? combatView(EMPTY_COMBAT),
    rolls: v?.rolls ?? [],
    paths: v?.paths ?? [],
    rules: v?.rules ?? { diagonals: '5' },
    stage: v?.stage ?? STAGE_IDLE,
    log: v?.log ?? [],
    art: v?.art ?? {},
    audio: v?.audio ?? { ambience: null, music: null },
    places: v?.places ?? { view: { kind: 'battlemap' }, card: null, region: null, maps: [], calendar: { day: 1 }, currency: [] },
    loot: v?.loot ?? { piles: [], stash: { id: 'party-stash', name: 'Party stash', items: [], coins: {}, weight: 0 }, encumbrance: false, currency: [] },
    oracleWait: v?.oracleWait ?? null,
    rollAsk: v?.rollAsk ?? null,
    sessionZero: table ? (sessionZeroOf(table)?.state ?? null) : null,
    brief
  }
}

/** The windows that show the table's state: the main window and any tabs popped out into windows of their own. */
function stateWindows(): BrowserWindow[] {
  const all = win && !win.isDestroyed() ? [win, ...popouts.windows()] : popouts.windows()
  return all
}
/** Send a change to every window that shows it (the main window and pop-outs alike). */
function broadcast(channel: string, ...args: unknown[]): void {
  for (const w of stateWindows()) w.webContents.send(channel, ...args)
}

let sheetsTimer: NodeJS.Timeout | null = null
function pushSheets(): void {
  if (sheetsTimer) return
  sheetsTimer = setTimeout(() => {
    sheetsTimer = null
    if (table) broadcast('sheets:state', table.sheetsView())
  }, 20)
}

let notesTimer: NodeJS.Timeout | null = null
/** Waiting to be sent: every tab and card again (anything structural), or else just these tabs whose text changed. */
let notesFull = false
const notesTabs = new Map<string, JournalTab>()
/**
 * Send the journal and cards to the window. A session-log line (one per table log line) changes only one tab's text:
 * then only that tab is sent ('notes:tab'), not every tab and card (several MB in a long campaign).
 */
function pushNotes(change?: NotesChange): void {
  if (change?.tab) notesTabs.set(change.tab.id, change.tab)
  else notesFull = true
  if (notesTimer) return
  notesTimer = setTimeout(() => {
    notesTimer = null
    const full = notesFull
    const tabs = [...notesTabs.values()]
    notesFull = false
    notesTabs.clear()
    if (!table) return
    if (full) broadcast('notes:state', notesForWindow(table))
    else for (const tab of tabs) broadcast('notes:tab', tab)
  }, 30)
}

/** The window can show cues only while it is on screen. */
function windowVisible(): boolean {
  return !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized()
}

let pushTimer: NodeJS.Timeout | null = null
function pushState(): void {
  // Coalesce bursts of changes into one update.
  if (pushTimer) return
  pushTimer = setTimeout(() => {
    pushTimer = null
    broadcast('table:state', currentState())
  }, 10)
}

const consoleService = new ConsoleService((initialPrompt) => {
  const testArgs = process.env.TABLETOP_TEST_CLAUDE_ARGS
  const agent = agentFor(table, 'gm')
  // The first start after opening a campaign carries on with its last GM (it reads the current instructions as it
  // starts). After Restart now with no conversation on record, the newest one in the folder goes on. A campaign that
  // has switched agents since starts fresh from the files and the hand-over notes.
  const last = !initialPrompt && reopenGm?.agent === agent ? reopenGm : null
  const resume = last?.sessionId ?? (resumeConsole && !initialPrompt && !testArgs && sameAgentAsLast(table, 'gm', agent))
  reopenGm = null
  resumeConsole = false
  reopenedAt = last ? Date.now() : 0
  if (last) sessionNotes.carryOn(last.sessionId, last.startedAt)
  if (table) void rememberAgent(table, 'gm', agent).catch(() => undefined)
  gmAgentRunning = agent
  const env = consoleEnv(process.env, mcp!.url, mcp!.token)
  if (agent === 'codex' && !testArgs) {
    return { cwd: campaignDir, env, agent, args: codexArgs({ profile: CODEX_GM_PROFILE, resume, prompt: initialPrompt }), binary: settings.codexPath }
  }
  const base = testArgs ? (JSON.parse(testArgs) as string[]) : ['--settings', launchSettingsFile()]
  if (resume) base.push(...(resume === true ? ['--continue'] : ['--resume', resume]))
  return {
    cwd: campaignDir,
    env,
    // A positional prompt starts the interactive session with that message.
    args: initialPrompt ? [...base, initialPrompt] : base,
    binary: process.env.TABLETOP_TEST_CLAUDE_BIN ?? settings.claudePath
  }
})
consoleService.on('data', (d: string) => win?.webContents.send('console:data', d))

// ---------- The AI player: a second console that plays some of the party, and the Step relay ----------
const aiPlayer = new AiPlayerService({
  userData: () => app.getPath('userData'),
  systemsDir: () => systemsDir(),
  table: () => table,
  campaignDir: () => campaignDir,
  systemName: () => systems.find((s) => s.id === table?.campaign.current?.system)?.name ?? 'a tabletop roleplaying game',
  // The Player reads nothing of the campaign, the worlds, the rules library (monster statistics) or any copy of them.
  fenced: () => [campaignsDir(), campaignDir, worldsDir(), baseRules?.root ?? null, rulesDirPath(), ...copiesOfCampaigns()],
  mcp: () => mcp,
  gmConsole: consoleService,
  claudeBinary: () => process.env.TABLETOP_TEST_CLAUDE_BIN ?? settings.claudePath,
  codexBinary: () => settings.codexPath,
  agent: () => agentFor(table, 'player'),
  hookScript: () => (process.env.TABLETOP_TEST_USER_DATA ? null : hookScript),
  agentVersion: () => agentVersion(),
  send: (channel, payload) => win?.webContents.send(channel, payload),
  testArgs: () => (process.env.TABLETOP_TEST_CLAUDE_ARGS ? (JSON.parse(process.env.TABLETOP_TEST_CLAUDE_ARGS) as string[]) : null),
  typeDelayMs: process.env.TABLETOP_TEST_USER_DATA ? 50 : undefined
})
consoleService.on('exit', (info) => {
  win?.webContents.send('console:exit', info)
  // The last GM could not be reopened after all: a fresh one starts instead.
  if (reopenedAt && Date.now() - reopenedAt < REOPEN_FAILED_MS) void consoleService.start()
})

// ---------- The GM's conversation: notes for fresh ones, the memory gauge, New session ----------
const sessionNotes = new SessionNotes()
const memory = new MemoryTracker((id) => {
  sessionNotes.markCompacted(id)
  factHints.forget(id)
  gmRelations.forget(id)
  worldHints.forget(id)
  calendarHints.forget(id)
})
const testMs = (name: string): number | undefined => (process.env[name] ? Number(process.env[name]) : undefined)
const handover = new HandoverController({
  running: () => consoleService.state.running,
  write: (d) => consoleService.write(d),
  restart: async (prompt) => {
    await consoleService.restart(undefined, undefined, prompt)
  },
  log: (text) => void table?.logLine('app', 'note', text).catch(() => undefined),
  finishDelayMs: testMs('TABLETOP_TEST_HANDOVER_DELAY_MS'),
  forceAfterMs: testMs('TABLETOP_TEST_HANDOVER_FORCE_MS')
})
const gmView = (): GmSessionView => ({ handover: handover.view(), memory: memory.memory })
const pushGm = (): void => win?.webContents.send('gm:state', gmView())
handover.on('change', pushGm)
consoleService.on('started', (info) => {
  consoleStartedAt = Date.now()
  // The gauge starts again (a reopened conversation reports its use with its next reply).
  memory.reset()
  handover.reset()
  win?.webContents.send('console:started', info)
  pushGm()
})

let stopDowntime: (() => Promise<void>) | null = null
let stopCalendar: (() => Promise<void>) | null = null

/** Read a campaign and start watching its files; throws CampaignUnreadable when it can't be opened. */
async function openTable(dir: string): Promise<Table> {
  if (!(await isCampaign(dir))) throw new CampaignUnreadable(dir, 'missing', `There is no campaign.json in ${dir}.`)
  const next = await Table.open(dir, { thrower: diceThrower, playerName: settings.playerName, systemsDir: systemsDir(), audioDir, soundLibrary: () => soundLibrary, recordedMusic: () => recordedMusic, worldRoot: () => world?.root ?? null, campaignsDir, itemWeights: () => rules?.itemWeights() ?? Promise.resolve(null), itemPrices: () => rules?.itemPrices() ?? Promise.resolve(null), magicItems: () => rules?.magicItems() ?? Promise.resolve(null) })
  await next.watch()
  return next
}

/** The last autosave of the campaign being closed, and the day's copy of it in the backup folder. */
async function closeAutosave(): Promise<void> {
  const dir = campaignDir
  await autosaver.stop()
  if (dir) await copyDaily(true, dir)
}

/**
 * Close the open campaign (if any) and open this one. A campaign that can't be opened leaves everything as it was: the
 * window says so and offers its newest good autosave (setTrouble), and CampaignUnreadable is thrown.
 */
async function openCampaign(dir: string): Promise<void> {
  let next: Table
  try {
    next = await openTable(dir)
  } catch (err) {
    console.error(err)
    const e = err instanceof CampaignUnreadable ? err : new CampaignUnreadable(dir, 'damaged', friendlyReason(err))
    const copies = await campaignCopies(dir, autosaveRoot(), backupDir())
    const good = await newestGoodCopy(copies)
    setTrouble({
      kind: e.kind,
      dir,
      name: good?.name ?? path.basename(dir),
      reason: e.message,
      copies,
      best: good?.copy ?? null,
      open: table?.view().campaignName ?? null
    })
    throw e
  }
  // The consoles belong to the campaign being closed.
  if (table) {
    consoleService.stop()
    aiPlayer.stop()
  }
  // Autosave the campaign being closed (if it changed) before switching.
  await closeAutosave()
  const nextWorld = await WorldLibrary.open(worldsDir(), await readCampaignWorld(dir)).catch(() => null)
  rules = await rulesFor(dir)
  const old = table
  table = next
  world = nextWorld
  await stopDowntime?.()
  await stopCalendar?.()
  await old?.close()
  // The optional Downtime module: followed only while switched on.
  stopDowntime = attachDowntime(next, (v) => broadcast('downtime:state', v))
  // The calendar (every campaign).
  stopCalendar = attachCalendar(next, (v) => broadcast('calendar:state', v))
  // Switching an optional module on or off makes the GM instructions out of step until they are updated.
  next.campaign.on('change', () => {
    if (table === next) void keepBriefCurrent(dir)
  })
  next.on('change', pushState)
  next.on('notes', pushNotes)
  next.on('sheets', pushSheets)
  next.notes.on('reveal', (ids: string[]) => broadcast('notes:reveal', ids))
  next.on('throw', (t) => win?.webContents.send('dice:throw', t))
  next.on('handouts', () => broadcast('handouts:state', handoutsView(next)))
  next.on('images', () => broadcast('images:state', next.images.view()))
  next.on('album', () => broadcast('album:state', albumPages(next)))
  // A sprite the GM has just made may be somebody's face on the NPCs page.
  next.art.on('change', pushNotes)
  next.on('attack', (o) => broadcast('table:attack', o))
  next.on('riders', (offer) => broadcast('table:riders', offer))
  next.on('maps-unlocked', (ids: string[]) => broadcast('maps:unlocked', ids))
  // The player may be on another tab than the Table while the campaign switches.
  if (old) next.stage.setAway(old.stage.isAway)
  next.stage.setPresenter({
    visible: () => windowVisible() && rendererReady,
    show: (cue) => win?.webContents.send('stage:cue', cue)
  })
  await writeCampaignMcpJson(dir)
  settings.campaignDir = dir
  campaignDir = dir
  reopenGm = await lastGm(app.getPath('userData'), dir, agentFor(next, 'gm')).catch(() => null)
  mcpConnected = false
  await keepBriefCurrent(dir)
  // If this fails the window warns (watchSaves); the campaign still opens.
  await saveSettings().catch(() => undefined)
  await writeGmSettings()
  setTrouble(null)
  autosaver.start(dir)
  void copyDaily()
  pushState()
  pushNotes()
  broadcast('handouts:state', handoutsView(next))
  broadcast('album:state', albumPages(next))
  broadcast('images:state', next.images.view())
  pushSheets()
}

/** The installed Claude Code's version, asked once per run (null: unknown, so the pointer file is kept). */
let agentVersionAsked: Promise<[number, number, number] | null> | null = null
function agentVersion(): Promise<[number, number, number] | null> {
  // The same claude the console starts (PATH, or where the installer puts it).
  const bin = resolveClaude(process.env.TABLETOP_TEST_CLAUDE_BIN ?? settings.claudePath)
  agentVersionAsked ??= bin ? claudeVersion(bin) : Promise.resolve(null)
  return agentVersionAsked
}

/**
 * Keep the campaign's GM instructions in step with the app: when an update (or an optional module switched on or off)
 * left them out of date, they are rewritten at once (the old file is kept in gm-secrets/old-instructions/), and a GM
 * conversation already running is told the changed lines with its next message, so no console restart is needed.
 * Instructions from before the markers ("old") are left for the player to update by hand, as before; a campaign with no
 * instructions at all gets them.
 */

let briefChain: Promise<void> = Promise.resolve()
function keepBriefCurrent(dir: string, opts: { compareText?: boolean } = {}): Promise<void> {
  const run = async (): Promise<void> => {
    // A campaign from before AGENTS.md is moved over as it opens, word for word.
    await moveToAgentsMd(dir)
    await ensureInstructionsLoad(dir, await agentVersion())
    const status = await briefStatus(dir, systems)
    let state = status.state
    // A live update can change the brief's words without raising its version: compare the text itself then.
    const textChanged = async (): Promise<boolean> => {
      const sys = await campaignSystemOf(dir, systems)
      const want = await composeBrief(sys, rulesDirPath(), worldsDir(), activeModules(await readCampaignOptions(dir)), await readHouseRules(dir), await readSessionZero(dir))
      return appMadePart(want) !== appMadePart(await readGmFile(dir))
    }
    const stale = status.state === 'outdated' || status.state === 'modules' || status.state === 'missing'
    if (stale || (opts.compareText && status.state === 'current' && (await textChanged().catch(() => false)))) {
      const before = await readGmFile(dir).catch(() => '')
      await refreshGmInstructions(dir, systems, rulesDirPath(), undefined, worldsDir())
      const after = await readGmFile(dir).catch(() => '')
      const fresh = await briefStatus(dir, systems)
      state = fresh.state
      const to = fresh.state === 'current' ? fresh.version : undefined
      const note = briefChangeNote(before, after, status.state === 'outdated' || status.state === 'modules' ? status.version : undefined, to)
      if (note && dir === campaignDir && consoleService.state.running) briefNotices.add(note)
    }
    if (dir === campaignDir) {
      brief = state
      pushState()
    }
  }
  briefChain = briefChain.then(run).catch((err) => console.error(err))
  return briefChain
}

/** A live update arrived: its systems folder (GM instructions, rules text, classes, tables) is used from now on. */
async function applyLiveUpdate(dir: string): Promise<void> {
  liveSystems = dir
  systems = await loadSystems(dir)
  await table?.setSystemsDir(dir)
  if (campaignDir) await keepBriefCurrent(campaignDir, { compareText: true })
}

/** A waiting update (Restart now, or install on close) and Go back to the last version. */
function registerUpdateIpc(): void {
  ipcMain.handle('update:get', () => updates?.view() ?? null)
  ipcMain.handle('update:installOnClose', (_e, on: unknown) => {
    updates?.setInstallOnClose(on !== false)
    return updates?.view() ?? null
  })
  // Go back to the version used before this one: closes (saving as always), installs it and opens this campaign again.
  ipcMain.handle('update:goBack', async () => {
    const v = updates?.view()
    if (!updates || !v?.other) return { ok: false, error: 'There is no other version kept on this PC.' }
    goBackOnQuit = true
    return restartToInstall(updates, v)
  })
  ipcMain.handle('update:restartNow', async () => {
    const v = updates?.view()
    if (!updates || !v?.ready) return { ok: false, error: 'There is no update waiting.' }
    return restartToInstall(updates, v)
  })
}

/** Close (saving as always), install, and open again on this campaign with the same GM conversation. */
async function restartToInstall(service: UpdateService, v: UpdateView): Promise<{ ok: boolean; error?: string }> {
  if (v.dev) return { ok: false, error: 'This copy of the app runs from the code folder, so it does not install updates.' }
  if (consoleService.state.running && campaignDir) await writeResume(app.getPath('userData'), { campaignDir, at: new Date().toISOString() }).catch(() => undefined)
  restartAfterQuit = true
  service.setInstallOnClose(true)
  service.markRestarting()
  // Let the window show "Restarting…" before it closes.
  setTimeout(() => app.quit(), 300)
  return { ok: true }
}

/** PNG of the map pane as the player sees it (null when the window is minimised or hidden). */
async function captureMap(): Promise<Buffer | null> {
  return (await captureScreen()).png
}

/** What the player's screen shows in the left pane, and a note on what that is (another tab, minimised...). */
async function captureScreen(): Promise<{ png: Buffer | null; note: string }> {
  if (!win || win.isDestroyed()) return { png: null, note: 'The app window is not open.' }
  if (win.isMinimized() || !win.isVisible()) return { png: null, note: 'No screenshot: the app window is minimised, so the player is not looking at it right now.' }
  const info = (await win.webContents.executeJavaScript(
    `(() => { const r = document.querySelector('.map-pane')?.getBoundingClientRect(); const tab = document.querySelector('.view-tabs [aria-selected="true"]')?.textContent?.trim() ?? ''; const kind = document.querySelector('[data-testid="table-label"]')?.getAttribute('data-kind') ?? ''; return { rect: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null, tab, kind } })()`
  )) as { rect: { x: number; y: number; width: number; height: number } | null; tab: string; kind: string }
  const rect = info.rect && info.rect.width > 10 && info.rect.height > 10 ? info.rect : null
  const img = await win.webContents.capturePage(
    rect ? { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } : undefined
  )
  if (img.isEmpty()) return { png: null, note: 'No screenshot: the window could not be captured.' }
  const size = img.getSize()
  // Keep it a sensible size for the model.
  const scaled = size.width > 1400 ? img.resize({ width: 1400 }) : img
  const onTable = /^table\b/i.test(info.tab)
  const showing = info.kind === 'card' ? 'a scene card' : info.kind === 'region' ? 'a region map' : 'the battlemap'
  const note = onTable
    ? `The player is on the Table tab, which shows ${showing}.`
    : `The player is on the ${info.tab || 'another'} tab, not the Table, so this is that tab. Use look for the battlemap, a card or a map.`
  return { png: scaled.toPNG(), note }
}

/** The last window size and place, if it still fits on a screen. */
function savedBounds(): { x?: number; y?: number; width: number; height: number } {
  const w = settings.window
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  if (!w || !ok(w.x) || !ok(w.y) || !ok(w.width) || !ok(w.height) || w.width < 900 || w.height < 600) return { width: 1600, height: 950 }
  const visible = screen.getAllDisplays().some((d) => {
    const a = d.workArea
    return w.x + 100 < a.x + a.width && w.x + w.width - 100 > a.x && w.y >= a.y - 10 && w.y + 50 < a.y + a.height
  })
  return visible ? { x: w.x, y: w.y, width: w.width, height: w.height } : { width: w.width, height: w.height }
}

/**
 * Test runs (TABLETOP_TEST_USER_DATA): open on a monitor other than the primary one when there is one, so the
 * tests don't cover the game the player is playing. TABLETOP_TEST_DISPLAY=primary keeps them on the primary monitor.
 */
function testBounds(): { x?: number; y?: number; width: number; height: number } | null {
  if (!process.env.TABLETOP_TEST_USER_DATA) return null
  const size = { width: 1600, height: 950 }
  if (process.env.TABLETOP_TEST_DISPLAY === 'primary') return size
  const primary = screen.getPrimaryDisplay()
  const other = screen.getAllDisplays().find((d) => d.id !== primary.id)
  if (!other) return size
  const a = other.workArea
  const width = Math.max(900, Math.min(size.width, a.width - 20))
  const height = Math.max(600, Math.min(size.height, a.height - 20))
  return { x: Math.round(a.x + (a.width - width) / 2), y: Math.round(a.y + (a.height - height) / 2), width, height }
}

/** What every app window shares: the look, the icon and the page's safety settings. */
function windowOptions(): Electron.BrowserWindowConstructorOptions {
  return {
    backgroundColor: '#17110b',
    // The installed app takes its icon from the .exe; in development use the same picture.
    ...(app.isPackaged ? {} : { icon: path.join(app.getAppPath(), 'build', 'icon.png') }),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      // The table plays ambience and music without waiting for a click.
      autoplayPolicy: 'no-user-gesture-required'
    }
  }
}

/** Load the app's page: the whole table, or (popout) just that tab, in a window of its own. */
function loadPage(w: BrowserWindow, popout?: string): void {
  const dev = process.env.ELECTRON_RENDERER_URL
  if (dev) void w.loadURL(popout ? `${dev}${dev.includes('?') ? '&' : '?'}popout=${encodeURIComponent(popout)}` : dev)
  else void w.loadFile(path.join(__dirname, '../renderer/index.html'), popout ? { query: { popout } } : undefined)
}

/** Tabs popped out of the main window, on other monitors. */
const popouts = new PopoutWindows({
  main: () => win,
  read: () => settings.popouts,
  write: (s) => (settings.popouts = s),
  save: () => saveSettings(),
  windowOptions,
  load: (w, view) => loadPage(w, view),
  quiet: !!process.env.TABLETOP_TEST_USER_DATA
})

function createWindow(): void {
  const forTests = testBounds()
  win = new BrowserWindow({
    ...windowOptions(),
    ...(forTests ?? savedBounds()),
    minWidth: 900,
    minHeight: 600,
    title: 'Solo Tabletop',
    show: false
  })
  win.once('ready-to-show', () => {
    // Test windows appear without taking the keyboard focus from whatever the player is doing.
    if (forTests) win?.showInactive()
    else {
      if (settings.window?.maximized) win?.maximize()
      win?.show()
    }
    // The tabs that were popped out last time open again where they were.
    popouts.restore()
  })
  win.on('close', () => {
    // Pop-outs close with the main window, and open again next time.
    popouts.closeAll()
    if (!win || process.env.TABLETOP_TEST_USER_DATA) return
    const b = win.getNormalBounds()
    settings.window = { x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() }
    void saveSettings().catch(() => undefined)
  })
  // Windows is shutting down or logging off: a waiting update must not start an installer it would cut off.
  win.on('session-end', () => {
    sessionEnding = true
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  watchWindow(win.webContents, 'table')
  // If the page dies (out of memory, a crash), reload it and say so, instead of leaving a blank window.
  win.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit') return
    const w = win
    if (!w || w.isDestroyed()) return
    if (!reloadGuard.allow()) {
      logLine('the table window keeps stopping; not reloading it again')
      void dialog.showMessageBox(w, {
        type: 'error',
        title: 'Solo Tabletop',
        message: 'The table window keeps stopping.',
        detail: `Your campaign files are safe. Please close and reopen the app. Details are in ${path.join(crashLogDir(), 'crash.log')}.`
      })
      return
    }
    logLine('reloading the table window')
    setTimeout(() => {
      if (w.isDestroyed()) return
      w.webContents.once('did-finish-load', () => {
        if (w.isDestroyed() || process.env.TABLETOP_TEST_USER_DATA) return
        void dialog.showMessageBox(w, {
          type: 'warning',
          title: 'Solo Tabletop',
          message: 'The table window stopped and was reopened.',
          detail: `Nothing was lost: your campaign files are saved as you play. (Reason: ${d.reason}.) Details are in ${path.join(crashLogDir(), 'crash.log')}.`
        })
      })
      w.webContents.reload()
    }, 500)
  })
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  win.on('closed', () => {
    win = null
    rendererReady = false
  })
  win.webContents.on('did-start-loading', () => {
    rendererReady = false
    // A reloaded window starts on the Table tab (and says so when it isn't).
    table?.stage.setAway(false)
  })
  loadPage(win)
}

/** What the IPC handlers (src/main/ipc/) read and change. */
const ipc: IpcContext = {
  table: () => table,
  win: () => win,
  popouts,
  rules: () => rules,
  world: () => world,
  worldsDir: () => worldsDir(),
  reloadWorld: () => reloadWorld(),
  systems: () => systems,
  settings: () => settings,
  saveSettings: () => saveSettings(),
  dice: () => dice,
  thrower: diceThrower,
  campaignDir: () => campaignDir,
  campaignsDir: () => campaignsDir(),
  backupDir: () => backupDir(),
  rulesDirPath: () => rulesDirPath(),
  defaultRulesDir: () => defaultRulesDir(),
  audioDir: () => audioDir(),
  soundLibrary: () => soundLibrary,
  recordedMusic: () => recordedMusic,
  reloadSoundLibrary: () => loadSoundLibrary(),
  autosaveRoot: () => autosaveRoot(),
  autosaver,
  consoleService,
  aiPlayer,
  handover,
  gmView,
  currentState: () => currentState(),
  pushState: () => pushState(),
  keepBriefCurrent: () => keepBriefCurrent(campaignDir),
  gmHasTalked: () => consoleService.state.running && (reopenedAt > 0 || (sessionNotes.startedAt() ?? 0) >= (consoleStartedAt ?? Infinity)),
  setBrief: (state) => (brief = state),
  rendererReady: () => rendererReady,
  setRendererReady: (ready) => (rendererReady = ready),
  windowVisible: () => windowVisible(),
  openCampaign: (dir) => openCampaign(dir),
  backupNow: () => backupNow(),
  agentsChanged: async () => {
    await writeGmSettings()
    await aiPlayer.push()
  }
}
const { renderArt, probeDurations, renderSvg, renderPaper, filmMove, snapshotMap } = windowRenderers(ipc)

function registerIpc(): void {
  registerRenderIpc()
  registerAppIpc(ipc)
  registerDiceIpc(ipc)
  registerTableIpc(ipc)
  registerMarkIpc(ipc)
  registerPlacesIpc(ipc)
  registerNotesIpc(ipc)
  registerAskIpc(ipc)
  registerSheetsIpc(ipc)
  registerImagesIpc(ipc)
  registerLootIpc(ipc)
  registerAgentsIpc(ipc)
  registerRulesIpc(ipc)
  registerWorldIpc(ipc)
  registerRandomTablesIpc(ipc)
  registerCampaignsIpc(ipc)
  registerSessionZeroIpc(ipc)
  registerDowntimeIpc(ipc)
  registerCalendarIpc(ipc)
  registerNarratorIpc(ipc)
  registerProseIpc(ipc)
  registerCompaniesIpc(ipc)
  registerPopoutsIpc(ipc)
  registerAiPlayerIpc(ipc)
  registerUpdateIpc()
  registerSafetyIpc(ipc, { view: safetyView, dismissTrouble: () => table && setTrouble(null), dismissWarning: (id) => setWarning(id, null) })
}


async function main(): Promise<void> {
  await app.whenReady()
  startBeats()
  await loadDice(dice)
  const read = await settingsFile.read()
  settings = read.settings
  if (read.from === 'copy') setWarning('settings', { title: "The app's settings were damaged", text: 'The last good copy is in use, so your folders and choices are as they were.' })
  updates = new UpdateService({ dir: updatesDir(), build: BUILD, canInstall: app.isPackaged && !process.env.TABLETOP_TEST_USER_DATA })
  liveSystems = await updates.init().catch((err) => {
    console.error(err)
    return null
  })
  updates.on('state', (v) => broadcast('update:state', v))
  updates.on('live', (dir: string) => void applyLiveUpdate(dir).catch((err) => console.error(err)))
  // Opened by Restart now: the GM console carries on its conversation.
  if (await takeResume(app.getPath('userData')).catch(() => null)) resumeConsole = true
  systems = await loadSystems(systemsDir())
  setBundledRules(bundledRulesDir())
  setPlayerName(settings.playerName)
  baseRules = await RulesLibrary.open(process.env.TABLETOP_RULES_DIR ?? settings.rulesDir ?? defaultRulesDir()).catch(() => null)
  rules = baseRules
  mcp = await startMcpServer({
    table: () => table,
    rules: () => rules,
    capture: captureMap,
    screen: captureScreen,
    snapshotMap,
    renderArt,
    probeDurations,
    renderSvg,
    renderPaper,
    filmMove,
    backup: backupNow,
    campaignsDir: () => campaignsDir(),
    finishHandover: async (summary, force) => {
      // A conversation that played something must leave a session digest behind before it hands over.
      if (!force && table) {
        const since = sessionNotes.startedAt() ?? 0
        if (needsDigest(table.log.recent(), since) && !(await digestWrittenSince(table.dir, since))) return DIGEST_MISSING
      }
      const answer = handover.finish()
      if (handover.view().phase === 'restarting') sessionNotes.setSummary(summary)
      return answer
    },
    registerPlayer: (server) =>
      registerPlayerTools(server, {
        table: () => table,
        party: async (t) => partyFor(t, await readSetup(t.dir)),
        world: () => world,
        hidden: (t) => aiPlayer.hidden(t)
      }),
    onPreTool: (who, body) => {
      const call = preToolInput(body)
      if (!call) return null
      // With no campaign open there is nothing a console may reach.
      const guard: Guard = who === 'player' ? { own: [], fenced: [], roots: [], secrets: [], player: true } : (gmGuard ?? { own: [], fenced: [], roots: [campaignsDir(), worldsDir()], secrets: [] })
      const reason = guardTool(call.toolName, call.input, guard)
      return reason ? denyAnswer(reason) : null
    },
    onStop: (who, body) => {
      aiPlayer.onStop(who, body)
      if (who === 'gm' && gmAgentRunning === 'codex') void codexGauge(body)
    },
    aiPlayerChanged: () => void aiPlayer.push(),
    onStatus: (input) => {
      if (memory.update(input as Parameters<MemoryTracker['update']>[0])) pushGm()
    },
    onActivity: () => {
      if (!mcpConnected) {
        mcpConnected = true
        pushState()
      }
    },
    world: () => world,
    speechCheck: async (t, lines) => {
      if ((await readCampaignOptions(t.dir).catch(() => ({}) as Record<string, unknown>)).lineCheck === false) return null
      const avoid = avoidWords(t.notes.tabs().find((x) => x.id === 'continuity')?.body ?? '')
      const words = world?.read('Words to avoid', { secret: true })
      if (words) avoid.push(...avoidWords(`## Words to avoid\n${words.text}`))
      return speechCheck.check(lines, {
        // The living world's powers are checked like people with cards (their secret roster entry).
        cards: [...t.notes.cards(), ...(await powerFactCards(t.dir))],
        avoid,
        // The player's own character is in every line; it's no help in a search.
        ignore: t.sheets.list().filter((x) => x.kind === 'pc').map((x) => x.name),
        recall: async (q) => formatHits(await recallSearch(t.dir, q, { limit: 4 })),
        tone: (line) => gmRelations.toneForLine(t, line),
        toneFooter: TONE_GM_FOOTER
      })
    },
    // Fresh prose: after lines are shown, a short note on what the GM overuses (the player's tired list).
    proseNudge: (t, lines) => proseService.nudge(t, lines),
    mapPicture,
    shrinkPicture,
    onPromptHook: async (input) => {
      if (!table) return null
      // A fresh (or just compacted) conversation is told to catch up first.
      const note = sessionNotes.forPrompt(input.sessionId, input.prompt)
      void rememberGm(app.getPath('userData'), campaignDir, {
        agent: gmAgentRunning,
        sessionId: input.sessionId,
        transcript: input.transcript ?? '',
        startedAt: sessionNotes.startedAt() ?? Date.now()
      }).catch((err) => console.error('[gm] conversation not remembered', err))
      // GM instructions rewritten under a running conversation (an update, a module switched): the changed lines.
      const changed = briefNotices.forPrompt(input.sessionId, consoleStartedAt)
      speechCheck.newPrompt()
      // Fixed facts for people named in the player's message or in what the table just showed.
      const seenText = [input.prompt, ...table.log.recent(12).map((l) => l.text)].join('\n')
      const facts = factHints.forPrompt([...table.notes.cards(), ...(await powerFactCards(table.dir))], seenText, input.sessionId)
      // The record and the party's bonds for the people in play.
      const standing = await gmRelations.forPrompt(table, seenText, input.sessionId).catch((err) => {
        console.error('[relations] hint failed', err)
        return null
      })
      // The living world: the roster at the start, then news falling due, turns, places and pace (never the whole file).
      const living = worldHints.forPrompt(await peekPowers(table.dir), {
        sessionId: input.sessionId,
        text: seenText,
        today: campaignDay(table),
        session: campaignSession(table)
      })
      // The calendar: everything due at the start, then what is due whenever the day has moved on.
      const due = calendarHints.forPrompt(table, await calendarFor(table), input.sessionId)
      // Hero Points (2e): after a fight, a new scene or 45 minutes of play, the GM must award one or say why not.
      const hero = heroCheckForPrompt(table)
      // A message the app typed for the AI player: the GM is told who is speaking and how to treat it.
      const fromPlayer = await aiPlayer.relay.gmPrompt(input.prompt, input.sessionId).catch(() => null)
      // Music that has not changed for a while: does it still fit?
      const music = musicForPrompt(table)
      const events = await table.events.takeForGm(HOOK_CONTEXT_LIMIT - (note?.length ?? 0) - (changed?.length ?? 0) - (facts?.length ?? 0) - (standing?.length ?? 0) - (living?.length ?? 0) - (due?.length ?? 0) - (hero?.length ?? 0) - (fromPlayer?.length ?? 0) - (music?.length ?? 0) - 6)
      const asked = rollAskNote(table)
      // Initiative was just rolled and the player has not chosen yet (house rule).
      const lower = table.combat.current?.offer?.length ? freshNote(table) : null
      const problems = table.problems().map((p) => `WARNING from the table: ${p}`)
      let lore: string | null = null
      if (world && input.prompt) {
        await world.refresh().catch(() => undefined)
        lore = loreHints.forPrompt(world, input.prompt, input.sessionId)
      }
      const parts = [note, changed, fromPlayer, facts, standing, living, due, hero, asked, lower, events, music, ...problems, lore].filter(Boolean)
      return parts.length ? parts.join('\n') : null
    }
  })
  const statusScript = await writeStatusScript(path.dirname(launchSettingsFile())).catch(() => null)
  gmStatusLine = statusScript ? statusCommand(process.execPath, statusScript) : null
  hookScript = await writeHookScript(path.dirname(launchSettingsFile())).catch(() => null)
  await writeGmSettings()
  if (process.env.TABLETOP_TEST_MCP_INFO_FILE) {
    await atomicWriteJson(process.env.TABLETOP_TEST_MCP_INFO_FILE, { url: mcp.url, token: mcp.token, hookUrl: mcp.hookUrl })
  }
  registerIpc()
  protocol.handle(ASSET_SCHEME, async (req) => {
    const file = assetFile(campaignDir, req.url, world?.root ?? null)
    if (!file) return new Response('Not found', { status: 404 })
    try {
      const r = await net.fetch(pathToFileURL(file).toString())
      return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream', 'cache-control': 'no-cache' } })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
  protocol.handle(AUDIO_SCHEME, async (req) => {
    const lib = libraryFileForUrl(req.url)
    if (lib !== undefined) return lib ? serveAudio(lib, req.headers.get('range')) : new Response('Not found', { status: 404 })
    const file = audioFileForUrl(audioDir(), req.url)
    if (!file) return new Response('Not found', { status: 404 })
    return serveAudio(file, req.headers.get('range'))
  })
  await fs.mkdir(audioDir(), { recursive: true }).catch(() => undefined)
  await loadSoundLibrary()
  await loadRecordedMusic()
  if (read.from === 'lost') {
    // Which campaign was open is not known: the player picks it, and nothing is opened or made for them.
    setTrouble({ kind: 'settings', dir: '', name: '', reason: 'settings.json could not be read, and there is no good copy of it.', copies: [], best: null, open: null })
  } else {
    // Only a first start (or a test) makes a campaign; one that was open before and has gone is reported instead.
    if (!settings.campaignDir || process.env.TABLETOP_TEST_CAMPAIGN_DIR) {
      await ensureCampaign(process.env.TABLETOP_TEST_CAMPAIGN_DIR ?? defaultCampaignDir(), systems, rulesDirPath(), 'The Drowned Lantern', worldsDir())
    }
    await openCampaign(process.env.TABLETOP_TEST_CAMPAIGN_DIR ?? settings.campaignDir ?? defaultCampaignDir()).catch((err) => {
      if (!(err instanceof CampaignUnreadable)) throw err
    })
  }
  createWindow()
  void ensureImageFolders(campaignsDir()).catch((err) => console.error('[images]', err))
  updates?.startPolling()
}

// ---------- Campaign, backup and rules folders ----------

const campaignsDir = (): string => process.env.TABLETOP_CAMPAIGNS_DIR ?? settings.campaignsDir ?? path.join(app.getPath('documents'), 'Solo Tabletop', 'Campaigns')
const backupDir = (): string | null => settings.backupDir ?? null
const rulesDirPath = (): string | null => baseRules?.root ?? null

/** Open the campaign's world again (after the player links another one). */
async function reloadWorld(): Promise<void> {
  world = await WorldLibrary.open(worldsDir(), await readCampaignWorld(campaignDir)).catch(() => null)
  await writeGmSettings()
}

/** The GM memory gauge command, written once the status script exists. */
let gmStatusLine: string | null = null
/** The script Codex's hooks run (Codex hooks are commands only). */
let hookScript: string | null = null
/** The open campaign's fences, for a GM on Codex (src/main/agentGuard.ts). */
let gmGuard: Guard | null = null

/** Codex's memory gauge: after each GM reply, the context use from the conversation's transcript. */
async function codexGauge(body: string): Promise<void> {
  const at = stopTranscript(body)
  if (!at) return
  // The count may be written just after the hook runs: read again a moment later.
  for (const wait of [0, 1500]) {
    if (wait) await new Promise((r) => setTimeout(r, wait))
    const input = await codexUsage(at.transcriptPath, at.sessionId)
    if (input && memory.update(input)) pushGm()
  }
}
/** Folders that hold copies of campaigns (imports, autosaves, backups). */
const copiesOfCampaigns = (): string[] =>
  process.env.TABLETOP_TEST_USER_DATA
    ? [autosaveRoot()]
    : [path.join(app.getPath('documents'), 'Solo Tabletop', 'Imports'), autosaveRoot(), ...(backupDir() ? [backupDir() as string] : [])]

/**
 * The GM console's settings for the open campaign: its own world and the rules readable, every other
 * campaign, every other world and every copy of a campaign denied. Written whenever the campaign or its
 * world changes, before the console starts, so names and stories can't leak from one campaign to another.
 */
async function writeGmSettings(): Promise<void> {
  if (!mcp) return
  const worldDir = world?.root ?? null
  const isolation = campaignDir
    ? await campaignIsolation({ campaignDir, campaignsDir: campaignsDir(), worldsDir: worldsDir(), worldDir, extra: copiesOfCampaigns() })
    : null
  await writeLaunchSettings(launchSettingsFile(), mcp.hookUrl, rulesDirPath(), worldDir, gmStatusLine, isolation, mcp.stopUrl)
  // The same fences for a GM on Codex, checked by the app before each of its own tools.
  gmGuard = campaignDir
    ? {
        own: [campaignDir, worldDir, rulesDirPath()].filter((d): d is string => !!d),
        fenced: isolation?.deny ?? [],
        roots: [campaignsDir(), worldsDir()],
        secrets: isolation?.secrets ?? []
      }
    : null
  // A campaign whose GM runs on Codex: its profile, with the same fences and hooks (written only then, so the player's
  // Codex folder gets nothing while they play on Claude Code).
  if (agentFor(table, 'gm') === 'codex' && hookScript && !process.env.TABLETOP_TEST_USER_DATA) {
    await writeCodexProfile({
      name: CODEX_GM_PROFILE,
      mcpUrl: mcp.url,
      prompt: hookCommand(process.execPath, hookScript, HOOK_PATH, true),
      stop: hookCommand(process.execPath, hookScript, STOP_PATH, false),
      preTool: hookCommand(process.execPath, hookScript, PRETOOL_PATH, true)
    }).catch((err) => console.error('[gm] could not write the Codex profile', err))
  }
}

/** One of the player's PNG or JPG pictures, at a size that suits the GM (null when it can't be read). */
async function shrinkPicture(file: string): Promise<{ data: Buffer; mimeType: string } | null> {
  const img = nativeImage.createFromPath(file)
  if (img.isEmpty()) return null
  const { width, height } = img.getSize()
  const k = Math.min(1, 1200 / Math.max(width, height))
  const small = k < 1 ? img.resize({ width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)), quality: 'good' }) : img
  // A PNG keeps its see-through parts, unless that makes it heavy.
  const png = /\.png$/i.test(file) ? small.toPNG() : null
  return png && png.length < 1_500_000 ? { data: png, mimeType: 'image/png' } : { data: small.toJPEG(85), mimeType: 'image/jpeg' }
}

/** A region map picture, shrunk, as a data: URL (for the GM's map previews). */
async function mapPicture(ref: string): Promise<string | null> {
  const file = mapImageFile(campaignDir, world?.root ?? null, ref)
  if (!file) return null
  const img = nativeImage.createFromPath(file)
  if (img.isEmpty()) return null
  const { width } = img.getSize()
  return (width > 1600 ? img.resize({ width: 1600, quality: 'good' }) : img).toJPEG(80).toString('base64').replace(/^/, 'data:image/jpeg;base64,')
}



let backingUp: Promise<string> | null = null
/** Zip the open campaign into the backup folder (one at a time). */
function backupNow(): Promise<string> {
  if (backingUp) return backingUp
  const run = async (): Promise<string> => {
    if (!table) throw new BackupError('No campaign is open.')
    const r = await makeBackup(campaignDir, table.view().campaignName, backupDir())
    const mb = r.size / 1024 / 1024
    return `Backed up ${r.files} files to ${r.file} (${mb < 0.1 ? '<0.1' : mb.toFixed(1)} MB).${r.skipped.length ? ` Left out ${r.skipped.length} link(s): ${r.skipped.slice(0, 5).join(', ')}.` : ''}`
  }
  backingUp = run().finally(() => (backingUp = null))
  return backingUp
}


const AUDIO_TYPES: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.webm': 'audio/webm'
}

/** A tabletop-audio://lib/ or //music/ URL: the library's file (null if bad), or undefined for other URLs. */
function libraryFileForUrl(url: string): string | null | undefined {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return undefined
  }
  const from = u.hostname === LIBRARY_HOST ? soundLibrary : u.hostname === RECORDED_HOST ? recordedMusic : undefined
  if (from === undefined) return undefined
  if (u.search || u.username || u.password || !from) return null
  try {
    return from.fileFor(decodeURIComponent(u.pathname.replace(/^\/+/, '')))
  } catch {
    return null
  }
}

/** Serve an audio file, with byte ranges so the player can seek and loop. */
async function serveAudio(file: string, range: string | null): Promise<Response> {
  let size: number
  try {
    size = (await fs.stat(file)).size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = {
    'content-type': AUDIO_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'accept-ranges': 'bytes',
    'access-control-allow-origin': '*',
    'cache-control': 'no-cache'
  }
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null
  if (m && size > 0) {
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2] || 0))
    let end = m[1] && m[2] ? Number(m[2]) : size - 1
    if (start >= size) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` } })
    end = Math.min(end, size - 1)
    start = Math.max(0, start)
    const body = Readable.toWeb(createReadStream(file, { start, end })) as unknown as ReadableStream
    return new Response(body, { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } })
  }
  const body = Readable.toWeb(createReadStream(file)) as unknown as ReadableStream
  return new Response(body, { status: 200, headers: { ...headers, 'content-length': String(size) } })
}

app.on('window-all-closed', () => app.quit())

// On the way out: one last autosave (if anything changed), then close the campaign, console and table server.
let quitting: 'no' | 'saving' | 'done' = 'no'
app.on('before-quit', (e) => {
  if (quitting === 'done' || !singleInstance) return
  e.preventDefault()
  if (quitting === 'saving') return
  quitting = 'saving'
  const limit = new Promise((r) => setTimeout(r, 20_000))
  // Pop-outs first, so their places are on disk before the app goes (they open there again next time).
  const popoutsSaved = Promise.race([popouts.closeAll(), new Promise((r) => setTimeout(r, 3000))])
  void Promise.race([Promise.all([closeAutosave(), popoutsSaved]), limit])
    .catch((err) => console.error(err))
    .then(async () => {
      consoleService.stop()
      aiPlayer.dispose()
      await Promise.race([Promise.all([table?.close(), mcp?.close()]), new Promise((r) => setTimeout(r, 3000))]).catch(() => undefined)
    })
    .finally(() => {
      quitting = 'done'
      // A waiting update installs now, after this process has gone (Restart now: and the app opens again).
      if (sessionEnding) return app.quit()
      if (goBackOnQuit) updates?.launchInstaller(true, 'other')
      else if (updates?.wantsInstallOnQuit()) updates.launchInstaller(restartAfterQuit)
      app.quit()
    })
})

if (singleInstance) void main().catch((err) => {
  dialog.showErrorBox('Solo Tabletop could not start', String(err?.stack ?? err))
  app.exit(1)
})
