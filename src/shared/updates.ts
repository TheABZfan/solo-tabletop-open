/**
 * App updates without a full restart.
 *
 * A new version can be staged into the Updates folder (bulkFolder.ts):
 * - an installer (update.json + the setup .exe) when the app's code changed. The app shows "Update ready"; it installs
 *   quietly when the player closes the app, or at once with "Restart now", which reopens the same campaign and lets the GM
 *   carry on the same conversation.
 *   The version it replaces is kept (kept.json + its setup .exe), so the player can go back to it with one click.
 * - a live pack (live/<id>/pack.json + systems/) when only the GM instructions, rules text, class files or tables
 *   changed. The app swaps it in while the player plays: no restart at all.
 */

/** What the app was built from (set at build time; "dev" in development and tests). */
export interface BuildInfo {
  id: string
  commit: string | null
  builtAt: string | null
}

/** Updates\update.json, written last by the staging script. */
export interface StagedInstall {
  build: string
  commit: string | null
  builtAt: string
  /** One line per change, newest first. */
  summary: string[]
  /** The setup file's name in the Updates folder. */
  installer: string
}

/** Updates\live\<id>\pack.json: the app's systems folder, for one installed build. */
export interface LivePack {
  id: string
  /** The installed build this pack belongs to; a pack for another build is ignored (a later install already has it). */
  baseBuild: string
  commit: string | null
  builtAt: string
  summary: string[]
}

/** Updates\installed.json, written by the app at every start: what the staging script compares against. */
export interface InstalledInfo {
  build: string
  commit: string | null
  /** The live pack in use, if any. */
  live: string | null
  liveCommit: string | null
  startedAt: string
}

/** One entry of Updates\kept.json: a version whose installer is kept, so the player can go back to it. */
export interface KeptVersion extends StagedInstall {
  /** When this version was last started. */
  lastUsed: string
}

export interface UpdateView {
  /** This running build's id. */
  current: string
  /** What this version brought (null when its installer wasn't kept, as in development). */
  running: { builtAt: string; summary: string[] } | null
  /** The version used before this one, whose installer is kept: "Go back to the last version". */
  other: { build: string; builtAt: string; newer: boolean } | null
  /** An installer is waiting. */
  ready: { build: string; builtAt: string; summary: string[] } | null
  /** It installs when the app closes (the player can turn that off for this run). */
  installOnClose: boolean
  /** The last live pack swapped in during this run (null until one is). */
  lastLive: { id: string; at: string; summary: string[] } | null
  /** Restart now was pressed: the app is closing to install. */
  restarting: boolean
  /** The app is not an installed copy (development): updates are shown but never installed. */
  dev: boolean
  error: string | null
}
