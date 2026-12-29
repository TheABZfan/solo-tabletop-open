import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir, symlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { createCampaign, loadSystems, type GameSystem } from '../../src/main/campaign'
import { BackupError, NO_BACKUP_FOLDER, backupFileName, listBackups, makeBackup, restoreBackup } from '../../src/main/backups'
import { readZipDirectory, safeEntryName, unzipTo, walkFolder, writeZip, ZipError } from '../../src/main/zip'
import { SYSTEMS } from './helpers'

let root: string
let systems: GameSystem[]

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-backups-'))
  systems = await loadSystems(SYSTEMS)
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('zip files', () => {
  it('round-trips files, unicode names and empty folders', async () => {
    const src = path.join(root, 'src')
    await mkdir(path.join(src, 'journal'), { recursive: true })
    await mkdir(path.join(src, 'empty'), { recursive: true })
    await writeFile(path.join(src, 'journal', 'Café & Crêpes.md'), 'Ünïcødé ✓\n'.repeat(500))
    await writeFile(path.join(src, 'zero.txt'), '')
    await writeFile(path.join(src, 'leftover.json.0123456789ab.tmp'), 'temp')
    const walk = await walkFolder(src)
    expect(walk.files.map((f) => f.name).sort()).toEqual(['empty/', 'journal/Café & Crêpes.md', 'zero.txt'])
    const zip = path.join(root, 'out.zip')
    await writeZip(zip, walk.files)
    expect(existsSync(`${zip}.partial`)).toBe(false)
    const entries = readZipDirectory(await readFile(zip))
    expect(entries.find((e) => e.name.startsWith('journal'))?.method).toBe(8)
    const out = path.join(root, 'out')
    expect(await unzipTo(zip, out)).toBe(2)
    expect(await readFile(path.join(out, 'journal', 'Café & Crêpes.md'), 'utf8')).toBe('Ünïcødé ✓\n'.repeat(500))
    expect(await readFile(path.join(out, 'zero.txt'), 'utf8')).toBe('')
    expect(existsSync(path.join(out, 'empty'))).toBe(true)
    // Never into an existing folder.
    await expect(unzipTo(zip, out)).rejects.toThrow(/already exists/)
  })

  it('refuses unsafe names before writing anything, and damaged data', async () => {
    for (const bad of ['../evil.txt', 'a/../../b', '/abs', 'C:/x', 'a\\b', 'con?.txt', 'dot.']) expect(safeEntryName(bad)).toBe(false)
    expect(safeEntryName('journal/quests.md')).toBe(true)
    const src = path.join(root, 's')
    await mkdir(src)
    await writeFile(path.join(src, 'ok.txt'), 'hello')
    const zip = path.join(root, 'evil.zip')
    await writeZip(zip, [
      { name: 'ok.txt', source: path.join(src, 'ok.txt') },
      { name: '../evil.txt', source: path.join(src, 'ok.txt') }
    ])
    await expect(unzipTo(zip, path.join(root, 'e'))).rejects.toThrow(/unsafe/)
    expect(existsSync(path.join(root, 'e'))).toBe(false)
    expect(existsSync(path.join(root, 'evil.txt'))).toBe(false)
    // Flip a byte of the packed data: the CRC check catches it and nothing is left behind.
    const good = path.join(root, 'good.zip')
    await writeFile(path.join(src, 'big.txt'), 'abc'.repeat(2000))
    await writeZip(good, [{ name: 'big.txt', source: path.join(src, 'big.txt') }])
    const buf = await readFile(good)
    buf[40] ^= 0xff
    await writeFile(good, buf)
    await expect(unzipTo(good, path.join(root, 'g'))).rejects.toThrow(ZipError)
    expect(existsSync(path.join(root, 'g'))).toBe(false)
    await writeFile(path.join(root, 'notzip.zip'), 'nope')
    await expect(unzipTo(path.join(root, 'notzip.zip'), path.join(root, 'n'))).rejects.toThrow(/not a zip/)
  })

  it('is readable by other zip tools (stored data matches zlib)', async () => {
    const src = path.join(root, 'z')
    await mkdir(src)
    await writeFile(path.join(src, 'a.txt'), 'the quick brown fox '.repeat(50))
    const zip = path.join(root, 'z.zip')
    await writeZip(zip, [{ name: 'a.txt', source: path.join(src, 'a.txt') }])
    const buf = await readFile(zip)
    const [e] = readZipDirectory(buf)
    const start = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28)
    expect(zlib.inflateRawSync(buf.subarray(start, start + e.packedSize)).toString()).toBe('the quick brown fox '.repeat(50))
    expect(buf.readUInt16LE(6) & 0x0800).toBe(0x0800)
  })

  it('leaves out links (junctions) instead of following them', async () => {
    const src = path.join(root, 'linked')
    const outside = path.join(root, 'outside')
    await mkdir(src)
    await mkdir(outside)
    await writeFile(path.join(outside, 'secret.txt'), 'x')
    await writeFile(path.join(src, 'a.txt'), 'a')
    await symlink(outside, path.join(src, 'link'), 'junction')
    const walk = await walkFolder(src)
    expect(walk.files.map((f) => f.name)).toEqual(['a.txt'])
    expect(walk.skipped).toEqual(['link'])
  })
})

describe('backups', () => {
  it('backs up into the chosen folder with a timestamped name, lists and restores as a copy', async () => {
    const campaigns = path.join(root, 'Campaigns')
    const dir = path.join(campaigns, 'Sunken Crown')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'starter', dir, name: 'The Sunken Crown' })
    await mkdir(path.join(dir, 'gm-secrets'), { recursive: true })
    await writeFile(path.join(dir, 'gm-secrets', 'plot.md'), 'The duke did it.')
    const drive = path.join(root, 'Google Drive', 'Backups')
    const when = new Date(2026, 10, 30, 21, 4, 9)
    expect(backupFileName('The Sunken Crown', when)).toBe('The Sunken Crown-2026-11-30_21-04-09.zip')
    const b = await makeBackup(dir, 'The Sunken Crown', drive, when)
    expect(b.name).toBe('The Sunken Crown-2026-11-30_21-04-09.zip')
    expect(b.files).toBeGreaterThan(20)
    const b2 = await makeBackup(dir, 'The Sunken Crown', drive, when)
    expect(b2.name).toBe('The Sunken Crown-2026-11-30_21-04-09-2.zip')
    await makeBackup(dir, 'The Sunken Crown', drive, new Date(2026, 10, 30, 22, 0, 0))
    await writeFile(path.join(drive, 'Other campaign-2026-11-30_21-04-09.zip'), 'x')
    await writeFile(path.join(drive, 'notes.txt'), 'x')
    const list = await listBackups(drive, 'The Sunken Crown')
    expect(list.map((x) => x.name)).toEqual([
      'The Sunken Crown-2026-11-30_22-00-00.zip',
      'The Sunken Crown-2026-11-30_21-04-09-2.zip',
      'The Sunken Crown-2026-11-30_21-04-09.zip'
    ])
    const restored = await restoreBackup(b.file, campaigns, new Date(2026, 11, 1, 8, 30))
    expect(path.basename(restored)).toBe('The Sunken Crown (restored 2026-12-01 08-30)')
    expect(await readFile(path.join(restored, 'gm-secrets', 'plot.md'), 'utf8')).toBe('The duke did it.')
    expect(await readFile(path.join(restored, 'AGENTS.md'), 'utf8')).toBe(await readFile(path.join(dir, 'AGENTS.md'), 'utf8'))
    const again = await restoreBackup(b.file, campaigns, new Date(2026, 11, 1, 8, 30))
    expect(path.basename(again)).toBe('The Sunken Crown (restored 2026-12-01 08-30) 2')
    // The working campaign was never touched.
    expect(await readFile(path.join(dir, 'gm-secrets', 'plot.md'), 'utf8')).toBe('The duke did it.')
  })

  it('needs a backup folder, refuses one inside the campaign, and refuses zips without a campaign', async () => {
    const dir = path.join(root, 'C')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'C' })
    await expect(makeBackup(dir, 'C', null)).rejects.toThrow(NO_BACKUP_FOLDER)
    await expect(makeBackup(dir, 'C', path.join(dir, 'backups'))).rejects.toThrow(BackupError)
    const src = path.join(root, 'junk')
    await mkdir(src)
    await writeFile(path.join(src, 'a.txt'), 'a')
    const zip = path.join(root, 'junk.zip')
    await writeZip(zip, (await walkFolder(src)).files)
    await expect(restoreBackup(zip, path.join(root, 'Campaigns'))).rejects.toThrow(/doesn't hold a campaign/)
    expect(await readdir(path.join(root, 'Campaigns'))).toEqual([])
  })

  it('restores a zip whose campaign sits in one top folder', async () => {
    const dir = path.join(root, 'Wrapped', 'My Campaign')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'W' })
    const zip = path.join(root, 'wrapped.zip')
    await writeZip(zip, (await walkFolder(path.join(root, 'Wrapped'))).files)
    const out = await restoreBackup(zip, path.join(root, 'Campaigns'))
    expect(existsSync(path.join(out, 'campaign.json'))).toBe(true)
  })
})
