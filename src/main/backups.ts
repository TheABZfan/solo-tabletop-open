import { promises as fs } from 'node:fs'
import path from 'node:path'
import { exists, readText } from './fileStore'
import { walkFolder, writeZip, unzipTo, ZipError } from './zip'
import { safeFolderName, stamp, uniqueFolder } from './campaign'
import type { BackupInfo } from '../shared/campaigns'

/**
 * One-click timestamped backups into a folder the player chose (Phase 7). The app never deletes a backup the player made; it only
 * tidies up its own daily copies (see dailyCopy.ts).
 */

export class BackupError extends Error {}

export const NO_BACKUP_FOLDER =
  "The player hasn't chosen a backup folder yet, so no backup was made. They can pick one with Back up, under More in the top bar."

export function backupFileName(campaignName: string, when = new Date()): string {
  return `${safeFolderName(campaignName)}-${stamp(when)}.zip`
}

/** In the names of the copies the app makes by itself once a day. */
export const DAILY_MARK = '-daily'

const BACKUP_RE = /^(.*)-(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})(?:-(\d+))?\.zip$/

/** Zip the whole campaign folder into the backup folder. */
export async function makeBackup(campaignDir: string, campaignName: string, backupDir: string | null | undefined, when = new Date()): Promise<BackupInfo & { files: number; skipped: string[] }> {
  if (!backupDir) throw new BackupError(NO_BACKUP_FOLDER)
  const rel = path.relative(path.resolve(campaignDir), path.resolve(backupDir))
  if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) throw new BackupError("The backup folder can't be inside the campaign folder.")
  try {
    await fs.mkdir(backupDir, { recursive: true })
  } catch {
    throw new BackupError(`The backup folder "${backupDir}" can't be opened. Is the drive connected?`)
  }
  const first = backupFileName(campaignName, when)
  let name = first
  // Two backups in the same second get a suffix rather than overwriting.
  for (let i = 2; await exists(path.join(backupDir, name)); i++) name = first.replace(/\.zip$/, `-${i}.zip`)
  const walk = await walkFolder(campaignDir).catch((e) => {
    throw e instanceof ZipError ? new BackupError(e.message) : e
  })
  const file = path.join(backupDir, name)
  const r = await writeZip(file, walk.files)
  return { file, name, size: r.bytes, time: when.getTime(), files: walk.files.filter((f) => f.source).length, skipped: walk.skipped }
}

/** This campaign's backups in the backup folder, newest first; with its folder's name, the app's daily copies too. */
export async function listBackups(backupDir: string | null | undefined, campaignName: string, folder?: string): Promise<BackupInfo[]> {
  return listZips(backupDir, [safeFolderName(campaignName), ...(folder ? [`${safeFolderName(folder)}${DAILY_MARK}`] : [])])
}

/** The copies the app made by itself, newest first. */
export async function listDailyCopies(backupDir: string, folder: string): Promise<BackupInfo[]> {
  return listZips(backupDir, [`${safeFolderName(folder)}${DAILY_MARK}`])
}

async function listZips(backupDir: string | null | undefined, prefixes: string[]): Promise<BackupInfo[]> {
  if (!backupDir) return []
  const out: BackupInfo[] = []
  let names: string[] = []
  try {
    names = await fs.readdir(backupDir)
  } catch {
    return out
  }
  for (const n of names) {
    const m = BACKUP_RE.exec(n)
    if (!m || !prefixes.includes(m[1])) continue
    try {
      const st = await fs.stat(path.join(backupDir, n))
      if (!st.isFile()) continue
      const time = new Date(+m[2], +m[3] - 1, +m[4], +m[5], +m[6], +m[7]).getTime()
      out.push({ file: path.join(backupDir, n), name: n, size: st.size, time: time + Number(m[8] ?? 1) - 1, ...(m[1].endsWith(DAILY_MARK) ? { daily: true } : {}) })
    } catch {
      // gone
    }
  }
  return out.sort((a, b) => b.time - a.time)
}

/**
 * Unpack a backup into a new folder in the campaigns folder, never over an existing one.
 * A zip whose campaign sits in one top folder is unpacked from that folder.
 */
export async function restoreBackup(zipFile: string, campaignsDir: string, when = new Date()): Promise<string> {
  const base = path.basename(zipFile).replace(/\.zip$/i, '')
  const m = BACKUP_RE.exec(path.basename(zipFile))
  const name = m ? m[1].replace(/-(autosave|daily)$/, '') : base
  const p = (n: number): string => String(n).padStart(2, '0')
  const label = `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())} ${p(when.getHours())}-${p(when.getMinutes())}`
  await fs.mkdir(campaignsDir, { recursive: true })
  const target = await uniqueFolder(campaignsDir, `${name} (restored ${label})`)
  try {
    await unzipTo(zipFile, target)
  } catch (e) {
    throw e instanceof ZipError ? new BackupError(e.message) : e
  }
  if (await exists(path.join(target, 'campaign.json'))) return target
  const entries = await fs.readdir(target, { withFileTypes: true })
  if (entries.length === 1 && entries[0].isDirectory() && (await exists(path.join(target, entries[0].name, 'campaign.json')))) {
    const tmp = `${target}~unpack`
    await fs.rename(path.join(target, entries[0].name), tmp)
    await fs.rm(target, { recursive: true, force: true })
    await fs.rename(tmp, target)
    return target
  }
  await fs.rm(target, { recursive: true, force: true })
  throw new BackupError("That zip doesn't hold a campaign (there is no campaign.json in it).")
}

/** The name in a campaign folder's campaign.json. */
export async function campaignNameOf(dir: string): Promise<string> {
  try {
    const c = JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { name?: string }
    return typeof c.name === 'string' && c.name ? c.name : path.basename(dir)
  } catch {
    return path.basename(dir)
  }
}
