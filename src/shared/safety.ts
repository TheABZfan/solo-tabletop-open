import type { BackupInfo } from './campaigns'

/** What the window is told when a campaign, the settings or a save has a problem. */

/** A campaign that couldn't be opened. Nothing is deleted and no other campaign is opened in its place. */
export interface CampaignTrouble {
  /** damaged: its campaign.json can't be read. missing: the folder has gone. settings: the app forgot which campaign was open. */
  kind: 'damaged' | 'missing' | 'settings'
  dir: string
  name: string
  /** The technical reason, for a small line. */
  reason: string
  /** Its autosaves and backups, newest first. */
  copies: BackupInfo[]
  /** The newest of them that opens properly (null: none does). */
  best: BackupInfo | null
  /** The campaign still open behind the message, if any. */
  open: string | null
}

export type WarningId = 'settings' | 'save' | 'autosave' | 'daily'
export interface SafetyWarning {
  id: WarningId
  title: string
  text: string
}

export interface SafetyView {
  trouble: CampaignTrouble | null
  warnings: SafetyWarning[]
}
