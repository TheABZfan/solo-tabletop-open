/** Campaigns, templates and backups as the window sees them (Phase 7). */

export interface SystemSummary {
  id: string
  name: string
  templates: { id: string; name: string; description: string }[]
}

export interface CampaignSummary {
  dir: string
  folder: string
  name: string
  system: string
  /** ms since 1970 */
  lastPlayed: number
  /** Its campaign.json can't be read; opening it offers its newest good autosave. */
  damaged?: boolean
}

/** How the open campaign's AGENTS.md compares with the app's current GM brief. */
export type BriefStatus =
  | { state: 'current'; version?: number }
  | { state: 'outdated'; version: number; latest: number }
  /** Made before Phase 7: no markers, so the app can't tell what is its own. */
  | { state: 'old'; latest?: number }
  /** The optional modules switched on don't match the ones written into it. */
  | { state: 'modules'; version: number; want: string[]; have: string[] }
  | { state: 'missing' }

export interface BackupInfo {
  file: string
  name: string
  size: number
  /** ms since 1970 */
  time: number
  /** Made by the app by itself, once a day. */
  daily?: boolean
}

export interface AutosaveSettings {
  enabled: boolean
  /** Minutes between autosaves (only when something changed). */
  minutes: number
  /** How many autosaves of each campaign to keep. */
  keep: number
}

export type AutosaveInfo = BackupInfo

export interface AutosaveView {
  settings: AutosaveSettings
  /** This campaign's autosave folder. */
  dir: string
  list: AutosaveInfo[]
  lastError: string | null
}

export interface CampaignsView {
  campaignsDir: string
  current: string
  campaigns: CampaignSummary[]
  systems: SystemSummary[]
  brief: BriefStatus
  backupDir: string | null
  backups: BackupInfo[]
  autosave: AutosaveView
  rulesDir: string | null
  /** The player's Worlds folder and the worlds in it. */
  worldsDir: string
  worlds: string[]
  /** The world the open campaign is set in. */
  world: string | null
}

export type CampaignsResult = { ok: true; message?: string; view?: CampaignsView } | { ok: false; error: string; cancelled?: boolean }

export interface NewCampaignRequest {
  name: string
  systemId: string
  templateId: string
  characterName?: string
  /** Parent folder; the campaigns folder when left out. */
  parent?: string
  /** Set it in one of the player's worlds (a folder in the Worlds folder). */
  world?: string | null
}

/** An optional rule a campaign can switch on (campaign.json "options"; a missing key means off). */
export interface CampaignOption {
  key: string
  label: string
  help: string
}

export const CAMPAIGN_OPTIONS: CampaignOption[] = [
  {
    key: 'encumbrance',
    label: 'Track carrying weight',
    help: 'Sheets show what everyone carries against their carrying capacity (coins count too), and going over is flagged.'
  },
  {
    key: 'downtime',
    label: 'Downtime',
    help: 'Downtime projects (crafting and whatever else you plan): the GM passes time and finished work lands on your sheet. Shown on the Calendar tab.'
  }
]
