import { promises as fs } from 'node:fs'
import path from 'node:path'
import { listAutosaves } from './autosave'
import { listBackups } from './backups'
import { ZIP_LIMITS, checkZip, readZipEntry } from './zip'
import { CampaignSchema, SceneSchema } from '../shared/scene'
import type { BackupInfo } from '../shared/campaigns'

/** A campaign can't be opened: damaged (its campaign.json can't be read) or missing (the folder has gone). */
export class CampaignUnreadable extends Error {
  constructor(
    readonly dir: string,
    readonly kind: 'damaged' | 'missing',
    reason: string
  ) {
    super(reason)
  }
}

/** Every autosave and backup of the campaign in this folder, newest first. */
export async function campaignCopies(dir: string, autosaveRoot: string, backupDir: string | null): Promise<BackupInfo[]> {
  // The campaign's own name may be unreadable; its folder is named after it.
  const folder = path.basename(path.resolve(dir))
  const all = [...(await listAutosaves(autosaveRoot, dir)), ...(await listBackups(backupDir, folder, folder))]
  return all.sort((a, b) => b.time - a.time)
}

/** Whether an autosave or backup opens: the whole zip is sound and its campaign can be read (and its current scene too). */
export async function copyOpens(file: string): Promise<{ name: string; scene: boolean } | null> {
  try {
    if ((await fs.stat(file)).size > ZIP_LIMITS.bytes) return null
    const buf = await fs.readFile(file)
    await checkZip(buf)
    const read = async (name: string): Promise<unknown> => JSON.parse(((await readZipEntry(buf, name)) ?? Buffer.alloc(0)).toString('utf8').replace(/^\uFEFF/, ''))
    const campaign = CampaignSchema.parse(await read('campaign.json'))
    const scene = await read(`scenes/${campaign.currentScene}.json`).then((s) => SceneSchema.safeParse(s).success, () => false)
    return { name: campaign.name, scene }
  } catch {
    return null
  }
}

/** The newest copy that opens properly (or else the newest that opens without its current scene), and the campaign's name in it. */
export async function newestGoodCopy(copies: BackupInfo[]): Promise<{ copy: BackupInfo; name: string } | null> {
  let second: { copy: BackupInfo; name: string } | null = null
  for (const copy of copies) {
    const ok = await copyOpens(copy.file)
    if (ok?.scene) return { copy, name: ok.name }
    if (ok) second ??= { copy, name: ok.name }
  }
  return second
}
