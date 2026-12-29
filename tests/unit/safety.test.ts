import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { autosaveNow, savesToKeep } from '../../src/main/autosave'
import { campaignCopies, newestGoodCopy } from '../../src/main/campaignRecovery'
import { dailyCopy } from '../../src/main/dailyCopy'
import { SettingsFile } from '../../src/main/settingsFile'
import { atomicWriteText, watchSaves } from '../../src/main/fileStore'
import { createCampaign, loadSystems } from '../../src/main/campaign'
import { SYSTEMS } from './helpers'

let root = ''
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'safety-'))
})
afterEach(async () => {
  watchSaves(null)
  await fs.rm(root, { recursive: true, force: true })
})

const at = (day: number, hour: number, min = 0): Date => new Date(2026, 11, day, hour, min)

describe('autosave history', () => {
  it('keeps the newest 20, the last of each day for two weeks and the last of each week for two months', () => {
    const now = new Date(2026, 11, 22, 23, 0)
    // An autosave every 30 minutes from 18:00 to 22:30, every evening for 100 days.
    const all: { time: number }[] = []
    for (let d = 0; d < 100; d++) for (let i = 0; i < 10; i++) all.push({ time: new Date(2026, 11, 22 - d, 22, 30 - 30 * i).getTime() })
    const kept = savesToKeep(all, 20, now)
    expect(kept.slice(0, 20)).toEqual(all.slice(0, 20))
    const older = kept.slice(20).map((s) => new Date(s.time))
    // Always the evening's last one: 12 more days, then Sundays (the weeks before the first of those days).
    expect(older.every((d) => d.getHours() === 22 && d.getMinutes() === 30)).toBe(true)
    expect(older.slice(0, 12).map((d) => d.getDate())).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9])
    expect(older.slice(12).map((d) => `${d.getMonth() + 1}/${d.getDate()}`)).toEqual(['12/6', '11/29', '11/22', '11/15', '11/8', '11/1', '10/25'])
    // Pruning again and again as time passes settles on the same set.
    expect(savesToKeep(kept, 20, now)).toEqual(kept)
  })
})

describe('campaign copies', () => {
  let dir = ''
  let saves = ''
  let backups = ''
  beforeEach(async () => {
    dir = path.join(root, 'Campaigns', 'The Long Road')
    saves = path.join(root, 'Autosaves')
    backups = path.join(root, 'Backups')
    await createCampaign(await loadSystems(SYSTEMS), { systemId: 'dnd5e-2024', templateId: 'starter', dir, name: 'The Long Road', rulesDir: null })
  })

  it('offers the newest autosave that opens, past a cut-off zip and one saved after the damage', async () => {
    const good = await autosaveNow(saves, dir, 20, { when: at(20, 21) })
    const cut = await autosaveNow(saves, dir, 20, { when: at(20, 22), force: true })
    await fs.truncate(cut!.file, 2000)
    await fs.writeFile(path.join(dir, 'campaign.json'), '')
    await autosaveNow(saves, dir, 20, { when: at(20, 23) })
    const copies = await campaignCopies(dir, saves, backups)
    expect(copies).toHaveLength(3)
    expect(await newestGoodCopy(copies)).toMatchObject({ name: 'The Long Road', copy: { file: good!.file } })
  })

  it('copies the latest autosave to the backup folder once a day, refreshed on closing, and leaves other backups alone', async () => {
    const day = (when: Date, refresh = false): Promise<unknown> => dailyCopy({ autosaveRoot: saves, campaignDir: dir, backupDir: backups, refresh, now: when })
    const names = async (): Promise<string[]> => (await fs.readdir(backups)).sort()
    await fs.mkdir(backups)
    await fs.writeFile(path.join(backups, 'The Long Road-2026-01-01_10-00-00.zip'), 'made by the player')
    for (const [d, h] of [[1, 20], [1, 21], [2, 20]] as const) {
      await autosaveNow(saves, dir, 20, { when: at(d, h), force: true })
      await day(at(d, h))
    }
    await autosaveNow(saves, dir, 20, { when: at(2, 23), force: true })
    await day(at(2, 23), true)
    expect(await names()).toEqual(['The Long Road-2026-01-01_10-00-00.zip', 'The Long Road-daily-2026-12-01_20-00-00.zip', 'The Long Road-daily-2026-12-02_23-00-00.zip'])
    await fs.rm(backups, { recursive: true })
    await fs.writeFile(backups, 'not a folder')
    await autosaveNow(saves, dir, 20, { when: at(3, 20), force: true })
    await expect(day(at(3, 20))).rejects.toThrow("can't be opened")
  })
})

describe('settings', () => {
  it('uses the last good copy when the settings are damaged, and says so', async () => {
    const file = path.join(root, 'settings.json')
    const s = new SettingsFile<{ backupDir?: string }>(file)
    expect(await s.read()).toEqual({ settings: {}, from: 'ok' })
    await s.save({ backupDir: 'G:\\Backups' })
    await fs.writeFile(file, '')
    expect(await s.read()).toEqual({ settings: { backupDir: 'G:\\Backups' }, from: 'copy' })
    await fs.rm(path.join(root, 'settings.last-good.json'))
    expect((await s.read()).from).toBe('lost')
  })
})

describe('saving', () => {
  it('reports a save that failed, and the one that puts it right', async () => {
    const heard: boolean[] = []
    watchSaves((_f, err) => heard.push(!err))
    const folder = path.join(root, 'logs')
    await fs.writeFile(folder, 'in the way')
    await expect(atomicWriteText(path.join(folder, 'a.json'), '{}')).rejects.toThrow()
    await fs.rm(folder)
    await atomicWriteText(path.join(folder, 'a.json'), '{}')
    expect(heard).toEqual([false, true])
  })
})
