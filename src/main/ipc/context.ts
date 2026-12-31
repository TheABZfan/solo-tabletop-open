import type { SoundLibrary } from '../soundLibrary'
import type { RecordedMusic } from '../recordedMusic'
import type { BrowserWindow } from 'electron'
import type { ActionResult, TableState } from '../../shared/ipc'
import type { AutosaveSettings, BriefStatus } from '../../shared/campaigns'
import type { GameSystem } from '../campaign'
import type { Autosaver } from '../autosave'
import type { ConsoleService } from '../consoleService'
import type { AiPlayerService } from '../aiPlayerService'
import type { HandoverController } from '../gmSession'
import type { GmSessionView } from '../../shared/gmSession'
import type { RulesLibrary } from '../rules'
import type { WorldLibrary } from '../world'
import type { Table } from '../table'
import type { PopoutWindows } from '../popouts'
import { TableError, type JsonStore } from '../jsonStore'
import type { Thrower } from '../dicePhysics'
import type { diceFileSchema } from '../../shared/diceLook'
import { DiceError } from '../../shared/dice'

/** The app's own settings file (userData/settings.json). */
export interface AppSettings {
  /** What the player wants to be called (Settings, The table). */
  playerName?: string
  campaignDir?: string
  claudePath?: string
  /** Where Codex is, when it isn't on PATH or in a usual place. */
  codexPath?: string
  /** The player's rules library (default Documents\Solo Tabletop\Rules). */
  rulesDir?: string
  /** The player's own audio files (default Documents\Solo Tabletop\Audio). */
  audioDir?: string
  /** Where new campaigns go (default Documents\Solo Tabletop\Campaigns). */
  campaignsDir?: string
  /** Where backups go. The player picks it; there is no default. */
  backupDir?: string
  /** Autosave (Phase 8): on, every 10 minutes, newest 20 kept, unless the player changes it. */
  autosave?: AutosaveSettings
  /** The window's size and place when it was last closed. */
  window?: { x: number; y: number; width: number; height: number; maximized?: boolean }
  /** Where autosaves go (default Documents\Solo Tabletop\Autosaves, see bulkFolder.ts). */
  autosaveDir?: string
  /** The player's sound effects pack (default: found in Documents\Solo Tabletop). */
  sfxLibraryDir?: string
  /** The player switched the sound effects library off (the app's own sounds play instead). */
  sfxLibraryOff?: boolean
  /** Show the original (made by the app) music in the player's music list too. */
  originalMusic?: boolean
  /** The player's worlds: one folder of lore and maps each (default Documents\Solo Tabletop\Worlds). */
  worldsDir?: string
  /** Tabs popped out into windows of their own, and where each window was (see shared/popouts.ts). */
  popouts?: unknown
  /** What the session zero form fills in from last time. */
  sessionZero?: import('../../shared/sessionZero').Remembered
}

/** What the IPC handlers need from the app (index.ts owns the state; these read it live). */
export interface IpcContext {
  table(): Table | null
  win(): BrowserWindow | null
  /** Tabs popped out of the main window into windows of their own. */
  popouts: PopoutWindows
  rules(): RulesLibrary | null
  /** The world linked to the open campaign, if any. */
  world(): WorldLibrary | null
  worldsDir(): string
  /** Open the campaign's world again (after linking another one). */
  reloadWorld(): Promise<void>
  systems(): GameSystem[]
  settings(): AppSettings
  /** Write the settings file. */
  saveSettings(): Promise<void>
  /** The player's dice looks, for every campaign (userData/dice.json). */
  dice(): JsonStore<typeof diceFileSchema>
  /** Throws dice off the main thread. */
  thrower: Thrower
  campaignDir(): string
  campaignsDir(): string
  backupDir(): string | null
  rulesDirPath(): string | null
  defaultRulesDir(): string
  audioDir(): string
  soundLibrary(): SoundLibrary | null
  recordedMusic(): RecordedMusic | null
  reloadSoundLibrary(): Promise<void>
  autosaveRoot(): string
  autosaver: Autosaver
  consoleService: ConsoleService
  /** The AI player: its console, who plays whom, and the Step relay. */
  aiPlayer: AiPlayerService
  /** The New session hand-over and the GM memory gauge. */
  handover: HandoverController
  gmView(): GmSessionView
  currentState(): TableState
  pushState(): void
  /** Bring the open campaign's GM instructions up to date, after any change already on its way. */
  keepBriefCurrent(): Promise<void>
  /** The player has said something in the GM conversation that is open now (or it was reopened from before). */
  gmHasTalked(): boolean
  setBrief(state: BriefStatus['state']): void
  rendererReady(): boolean
  setRendererReady(ready: boolean): void
  windowVisible(): boolean
  openCampaign(dir: string): Promise<void>
  /** Zip the open campaign into the backup folder (one at a time). */
  backupNow(): Promise<string>
  /** The campaign's GM or AI player agent changed: write the console settings for it. */
  agentsChanged(): Promise<void>
}

export const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max

/** Run one of the player's actions; expected problems come back as a message, not a crash. */
export async function act(ctx: IpcContext, fn: (t: Table) => Promise<unknown>): Promise<ActionResult> {
  const table = ctx.table()
  if (!table) return { ok: false, error: 'No campaign is open.' }
  try {
    await fn(table)
    return { ok: true }
  } catch (err) {
    if (err instanceof TableError || err instanceof DiceError) return { ok: false, error: err.message }
    console.error(err)
    return { ok: false, error: 'Something went wrong; see the log.' }
  }
}
