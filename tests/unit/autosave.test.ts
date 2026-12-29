import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readdir, utimes, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  AUTOSAVE_DEFAULTS,
  Autosaver,
  autosaveFolder,
  autosaveNow,
  campaignFingerprint,
  cleanAutosaveSettings,
  listAutosaves
} from '../../src/main/autosave'
import { restoreBackup } from '../../src/main/backups'
import { createCampaign, loadSystems, type GameSystem } from '../../src/main/campaign'
import { walkFolder } from '../../src/main/zip'
import { SYSTEMS } from './helpers'

let root: string
let campaign: string
let saves: string
let systems: GameSystem[]

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-autosave-'))
  systems = await loadSystems(SYSTEMS)
  campaign = path.join(root, 'Campaigns', 'The Long Road')
  saves = path.join(root, 'Autosaves')
  await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'starter', dir: campaign, name: 'The Long Road', rulesDir: null })
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

const at = (min: number): Date => new Date(2026, 11, 1, 20, min, 0)

describe('autosave settings', () => {
  it('fills in defaults and refuses odd values', () => {
    expect(cleanAutosaveSettings(undefined)).toEqual(AUTOSAVE_DEFAULTS)
    expect(cleanAutosaveSettings({ enabled: false, minutes: 30 })).toEqual({ enabled: false, minutes: 30, keep: 20 })
    expect(cleanAutosaveSettings({ enabled: 'yes', minutes: 7, keep: -1 })).toEqual(AUTOSAVE_DEFAULTS)
  })
})

describe('autosave', () => {
  it('saves only when something changed, into the campaign folder name under the autosave folder', async () => {
    const first = await autosaveNow(saves, campaign, 20, { when: at(0) })
    expect(first?.name).toBe('The Long Road-autosave-2026-12-01_20-00-00.zip')
    expect(path.dirname(first!.file)).toBe(autosaveFolder(saves, campaign))
    expect(await autosaveNow(saves, campaign, 20, { when: at(1) })).toBeNull()
    await writeFile(path.join(campaign, 'journal', 'new-page.md'), '# New\n')
    const second = await autosaveNow(saves, campaign, 20, { when: at(2) })
    expect(second).not.toBeNull()
    // A changed file (same size, new time) counts too.
    const p = path.join(campaign, 'journal', 'new-page.md')
    await utimes(p, new Date(), new Date(Date.now() + 5000))
    expect(await autosaveNow(saves, campaign, 20, { when: at(3) })).not.toBeNull()
    // force saves even without changes
    expect(await autosaveNow(saves, campaign, 20, { when: at(4), force: true })).not.toBeNull()
    expect((await listAutosaves(saves, campaign)).map((a) => a.name.slice(-12))).toEqual(['20-04-00.zip', '20-03-00.zip', '20-02-00.zip', '20-00-00.zip'])
  })

  it('keeps only the newest autosaves and never touches other files', async () => {
    const dir = autosaveFolder(saves, campaign)
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'my notes.txt'), 'keep me')
    await writeFile(path.join(dir, 'The Long Road-2026-11-01_10-00-00.zip'), 'a manual backup')
    for (let i = 0; i < 5; i++) await autosaveNow(saves, campaign, 3, { when: at(i), force: true })
    const names = (await readdir(dir)).sort()
    expect(names.filter((n) => n.includes('-autosave-'))).toEqual([
      'The Long Road-autosave-2026-12-01_20-02-00.zip',
      'The Long Road-autosave-2026-12-01_20-03-00.zip',
      'The Long Road-autosave-2026-12-01_20-04-00.zip'
    ])
    expect(names).toContain('my notes.txt')
    expect(names).toContain('The Long Road-2026-11-01_10-00-00.zip')
  })

  it('restores an autosave as a copy named after the campaign', async () => {
    await writeFile(path.join(campaign, 'journal', 'marker.md'), '# Marker\n')
    const a = await autosaveNow(saves, campaign, 20, { when: at(5) })
    const to = await restoreBackup(a!.file, path.join(root, 'Campaigns'), new Date(2026, 11, 2, 9, 15))
    expect(path.basename(to)).toBe('The Long Road (restored 2026-12-02 09-15)')
    expect(await readFile(path.join(to, 'journal', 'marker.md'), 'utf8')).toContain('Marker')
  })

  it('refuses an autosave folder inside the campaign', async () => {
    await expect(autosaveNow(path.join(campaign, 'saves'), campaign, 20)).rejects.toThrow(/inside the campaign/)
  })

  it('the fingerprint ignores half-written temp files', async () => {
    const before = await campaignFingerprint(campaign)
    await writeFile(path.join(campaign, 'campaign.json.0123456789ab.tmp'), 'x')
    expect(await campaignFingerprint(campaign)).toBe(before)
  })

  it('a file vanishing while the folder is read is left out, not an error', async () => {
    // Simulate with a skip hook that deletes the next file just before it is read.
    const victim = path.join(campaign, 'journal', 'gone.md')
    await writeFile(victim, 'x')
    const walk = await walkFolder(campaign, {
      skip: (rel) => {
        if (rel === 'journal/gone.md' && existsSync(victim)) require('node:fs').rmSync(victim)
        return false
      }
    })
    expect(walk.files.some((f) => f.name === 'journal/gone.md')).toBe(false)
  })

  it('the Autosaver saves on stop only when on, and one save at a time', async () => {
    let s = { enabled: false, minutes: 10, keep: 20 }
    const saved: string[] = []
    const a = new Autosaver({ root: () => saves, settings: () => s, onSaved: (i) => saved.push(i.name) })
    a.start(campaign)
    await a.stop()
    expect(saved).toEqual([])
    s = { ...s, enabled: true }
    a.start(campaign)
    const [x, y] = await Promise.all([a.save(), a.save()])
    expect(x).toBe(y)
    expect(saved).toHaveLength(1)
    await writeFile(path.join(campaign, 'journal', 'later.md'), '# Later\n')
    await a.stop()
    expect(saved).toHaveLength(2)
    expect(await a.save()).toBeNull()
  })
})
