import { promises as fs } from 'node:fs'
import path from 'node:path'
import { listAutosaves, savesToKeep } from './autosave'
import { BackupError, DAILY_MARK, backupFileName, listDailyCopies } from './backups'
import { safeFolderName } from './campaign'
import type { BackupInfo } from '../shared/campaigns'

/**
 * Once a day the campaign's latest autosave is copied into the player's backup folder (their Google Drive), so a lost or broken
 * PC costs a day at most. Made at the first save of the day and refreshed when the campaign closes. Kept like
 * autosaves: one a day for two weeks and one a week for two months. Backups the player makes themselves are never touched.
 */
export async function dailyCopy(o: { autosaveRoot: string; campaignDir: string; backupDir: string | null; refresh?: boolean; now?: Date }): Promise<BackupInfo | null> {
  if (!o.backupDir) return null
  const [latest] = await listAutosaves(o.autosaveRoot, o.campaignDir)
  if (!latest) return null
  const folder = safeFolderName(path.basename(path.resolve(o.campaignDir))) || 'Campaign'
  try {
    await fs.mkdir(o.backupDir, { recursive: true })
  } catch {
    throw new BackupError(`The backup folder "${o.backupDir}" can't be opened. Is the drive connected?`)
  }
  const made = await listDailyCopies(o.backupDir, folder)
  if (made[0] && made[0].time >= latest.time) return null
  const day = new Date(latest.time).toDateString()
  const sameDay = made.filter((b) => new Date(b.time).toDateString() === day)
  if (sameDay.length && !o.refresh) return null

  const name = backupFileName(`${folder}${DAILY_MARK}`, new Date(latest.time))
  const file = path.join(o.backupDir, name)
  const partial = `${file}.partial`
  try {
    await fs.copyFile(latest.file, partial)
    await fs.rename(partial, file)
  } catch (err) {
    await fs.rm(partial, { force: true }).catch(() => undefined)
    throw err
  }
  // Only the app's own daily copies of this campaign are ever removed, and only once the new one is there.
  const keep = new Set(savesToKeep(await listDailyCopies(o.backupDir, folder), 1, o.now ?? new Date()).map((b) => b.file))
  for (const old of made) if (sameDay.includes(old) || !keep.has(old.file)) await fs.rm(old.file, { force: true }).catch(() => undefined)
  return { file, name, size: latest.size, time: latest.time }
}
