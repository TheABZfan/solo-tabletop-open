import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile, cp } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  CampaignError,
  briefStatus,
  composeBrief,
  createCampaign,
  importCampaignFolder,
  importPlainFolder,
  listCampaigns,
  loadSystems,
  refreshGmInstructions,
  safeFolderName,
  splitClaudeMd,
  uniqueFolder,
  type GameSystem
} from '../../src/main/campaign'
import { Table } from '../../src/main/table'
import { SYSTEMS, makeLibrary } from './helpers'

let root: string
let systems: GameSystem[]

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-campaigns-'))
  systems = await loadSystems(SYSTEMS)
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('game systems and templates', () => {
  it('finds 5e (2024 rules) with a starter and a blank template', () => {
    const dnd = systems.find((s) => s.id === 'dnd5e-2024')!
    expect(dnd.name).toBe('5e (2024 rules)')
    expect(dnd.templates.map((t) => t.id)).toEqual(['starter', 'blank'])
    expect(dnd.briefVersion).toBeGreaterThanOrEqual(7)
  })

  it('composes AGENTS.md from the GM brief, the library notes and the template notes', async () => {
    const lib = await makeLibrary(root)
    const dir = path.join(root, 'Campaigns', 'Sunken Crown')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'starter', dir, name: 'The Sunken Crown', rulesDir: lib })
    const md = await readFile(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(md).toMatch(/^<!-- solo-tabletop:gm-brief begin system=dnd5e-2024 version=\d+/)
    expect(md).toContain('# You are the Game Master')
    expect(md).toContain(`The player's rules library for this game is at \`${path.resolve(lib)}\``)
    expect(md).not.toContain('{{RULES_DIR}}')
    expect(md).toContain('### Rules library notes')
    expect(md).toContain('- Library notes line two.')
    expect(md).not.toContain('paste into a campaign')
    expect(md).toContain('`browse_rules`')
    expect(md).toContain('`backup_now`')
    // Campaign notes come after the end marker.
    const split = splitClaudeMd(md)!
    expect(split.rest.startsWith('## Campaign notes')).toBe(true)
    expect(split.rest).toContain('Starter adventure')
    expect(split.rest).toContain('The demo scene `tavern`')
    const c = JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8'))
    expect(c).toMatchObject({ name: 'The Sunken Crown', system: 'dnd5e-2024', template: 'starter', currentScene: 'tavern' })
    expect(await briefStatus(dir, systems)).toEqual({ state: 'current', version: systems[0].briefVersion })
  })

  it('makes a playable blank campaign and names the character', async () => {
    const dir = path.join(root, 'Blank')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'Fresh Start', characterName: 'Corin Hartwell', rulesDir: null })
    const md = await readFile(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(md).toContain('session zero')
    expect(md).not.toContain('### Rules library notes')
    const sheet = JSON.parse(await readFile(path.join(dir, 'sheets', 'pc.json'), 'utf8'))
    expect(sheet.name).toBe('Corin Hartwell')
    const scene = JSON.parse(await readFile(path.join(dir, 'scenes', 'start.json'), 'utf8'))
    expect(scene.tokens[0]).toMatchObject({ id: 'pc', name: 'Corin Hartwell', sheet: 'pc', owner: 'player' })
    // The table opens it with no problems.
    const t = await Table.open(dir, { systemsDir: SYSTEMS })
    try {
      expect(t.problems()).toEqual([])
      expect(t.view().campaignName).toBe('Fresh Start')
      expect(t.view().scene?.tokens.map((x) => x.name)).toEqual(['Corin Hartwell'])
      expect(t.sheetsView().sheets.map((s) => s.name)).toEqual(['Corin Hartwell'])
    } finally {
      await t.close()
    }
  })

  it('refuses a non-empty folder, an unknown template and an empty name', async () => {
    const dir = path.join(root, 'Busy')
    await mkdir(dir)
    await writeFile(path.join(dir, 'x.txt'), 'x')
    await expect(createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'A' })).rejects.toThrow(/not empty/)
    await expect(createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'nope', dir: path.join(root, 'n'), name: 'A' })).rejects.toThrow(CampaignError)
    await expect(createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: path.join(root, 'm'), name: '  ' })).rejects.toThrow(/name/)
  })

  it('makes safe, unique folder names', async () => {
    expect(safeFolderName('Curse of: the "Wolf"?')).toBe('Curse of the Wolf')
    expect(safeFolderName('Dungeons & Dragons.')).toBe('Dungeons & Dragons')
    expect(safeFolderName('CON')).toBe('Campaign')
    expect(safeFolderName('   ')).toBe('Campaign')
    await mkdir(path.join(root, 'Tale'))
    expect(path.basename(await uniqueFolder(root, 'Tale'))).toBe('Tale 2')
  })

  it('lists campaigns, most recently played first', async () => {
    const parent = path.join(root, 'Campaigns')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: path.join(parent, 'One'), name: 'One' })
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: path.join(parent, 'Two'), name: 'Second' })
    await mkdir(path.join(parent, 'Not a campaign'))
    await mkdir(path.join(parent, 'One', 'logs'), { recursive: true })
    await new Promise((r) => setTimeout(r, 30))
    await writeFile(path.join(parent, 'One', 'logs', 'table-log.jsonl'), '{}\n')
    const list = await listCampaigns(parent)
    expect(list.map((c) => c.name)).toEqual(['One', 'Second'])
    expect(list[0].system).toBe('dnd5e-2024')
  })
})

describe('refreshing GM instructions', () => {
  it('rewrites the app part and keeps the campaign notes', async () => {
    const lib = await makeLibrary(root)
    const dir = path.join(root, 'C')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'C', rulesDir: null })
    const file = path.join(dir, 'AGENTS.md')
    let md = await readFile(file, 'utf8')
    md = md.replace(/version=\d+/, 'version=3').replace('# You are the Game Master', '# You are the Game Master\n\nOLD BRIEF LINE') + '\nThe GM wrote this: the duke is a vampire.\n'
    await writeFile(file, md)
    expect(await briefStatus(dir, systems)).toEqual({ state: 'outdated', version: 3, latest: systems[0].briefVersion })
    const when = new Date(2026, 10, 30, 9, 5, 7)
    const r = await refreshGmInstructions(dir, systems, lib, when)
    expect(r.savedAs).toBe('gm-secrets/old-instructions/AGENTS-2026-11-30_09-05-07.md')
    const now = await readFile(file, 'utf8')
    expect(now).not.toContain('OLD BRIEF LINE')
    expect(now).toContain('### Rules library notes')
    expect(now).toContain('The GM wrote this: the duke is a vampire.')
    expect(now).toContain('session zero')
    expect(now.match(/## Campaign notes/g)?.length).toBe(1)
    expect(await readFile(path.join(dir, r.savedAs!), 'utf8')).toBe(md)
    expect((await briefStatus(dir, systems)).state).toBe('current')
  })

  it('handles an old CLAUDE.md without markers by saving it and pointing the GM at it', async () => {
    const dir = path.join(root, 'Old')
    await cp(path.join(SYSTEMS, 'dnd5e-2024', 'template'), dir, { recursive: true })
    const old = '# You are the Game Master\n\nOld Phase 2 tools. The tavern has a hidden ogre.\n'
    await writeFile(path.join(dir, 'CLAUDE.md'), old)
    expect((await briefStatus(dir, systems)).state).toBe('old')
    const r = await refreshGmInstructions(dir, systems, null, new Date(2026, 0, 2, 3, 4, 5))
    const now = await readFile(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(now).toContain(r.savedAs!)
    expect(now).toContain('## Campaign notes')
    expect(now).not.toContain('hidden ogre')
    expect(await readFile(path.join(dir, r.savedAs!), 'utf8')).toBe(old)
    expect((await briefStatus(dir, systems)).state).toBe('current')
    // A second refresh the same second (an option switched on and off again) keeps both copies.
    const again = await refreshGmInstructions(dir, systems, null, new Date(2026, 0, 2, 3, 4, 5))
    expect(again.savedAs).toBe(r.savedAs!.replace(/\.md$/, '-2.md'))
    expect(await readFile(path.join(dir, r.savedAs!), 'utf8')).toBe(old)
  })

  it('reports a missing AGENTS.md, and composes without a library', async () => {
    const dir = path.join(root, 'M')
    await cp(path.join(SYSTEMS, 'dnd5e-2024', 'template-blank'), dir, { recursive: true })
    expect(await briefStatus(dir, systems)).toEqual({ state: 'missing' })
    const brief = await composeBrief(systems[0], null)
    expect(brief).toContain('no rules library was found')
  })
})

describe('importing', () => {
  it('copies a Solo Tabletop campaign into the campaigns folder', async () => {
    const src = path.join(root, 'Drive', 'Old Game')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: src, name: 'Old Game' })
    await writeFile(path.join(src, '.mcp.json'), '{}')
    const campaigns = path.join(root, 'Campaigns')
    await mkdir(campaigns)
    const to = await importCampaignFolder(src, campaigns)
    expect(to).toBe(path.join(campaigns, 'Old Game'))
    expect(existsSync(path.join(to, 'campaign.json'))).toBe(true)
    expect(existsSync(path.join(to, '.mcp.json'))).toBe(false)
    expect(path.basename(await importCampaignFolder(src, campaigns))).toBe('Old Game 2')
    await expect(importCampaignFolder(root, campaigns)).rejects.toThrow()
  })

  it('turns any other folder into a blank campaign with the files in imported/', async () => {
    const src = path.join(root, 'Corin Hartwell')
    await mkdir(path.join(src, 'notes'), { recursive: true })
    await writeFile(path.join(src, 'CLAUDE.md'), '# GM notes\n\nCorin is a paladin. The road so far: Thornwick.\n')
    await writeFile(path.join(src, 'notes', 'AGENTS.md'), 'nested')
    await writeFile(path.join(src, 'notes', 'npcs.md'), 'Old NPCs')
    const campaigns = path.join(root, 'Campaigns')
    const to = await importPlainFolder(src, campaigns, systems, null, new Date('2026-11-30T12:00:00Z'))
    expect(path.basename(to)).toBe('Corin Hartwell')
    const c = JSON.parse(await readFile(path.join(to, 'campaign.json'), 'utf8'))
    expect(c).toMatchObject({ name: 'Corin Hartwell', template: 'import' })
    expect(await readFile(path.join(to, 'imported', 'notes', 'npcs.md'), 'utf8')).toBe('Old NPCs')
    // Claude Code must not load the old instructions as its own.
    expect(existsSync(path.join(to, 'imported', 'CLAUDE.md'))).toBe(false)
    expect(existsSync(path.join(to, 'imported', 'CLAUDE (old).md'))).toBe(true)
    expect(existsSync(path.join(to, 'imported', 'notes', 'AGENTS (old).md'))).toBe(true)
    const md = await readFile(path.join(to, 'AGENTS.md'), 'utf8')
    const notes = splitClaudeMd(md)!.rest
    expect(notes).toContain('imported on 2026-11-30')
    expect(notes).toContain('Corin is a paladin. The road so far: Thornwick.')
    expect(notes).not.toContain('session zero')
    // The original is untouched.
    expect(existsSync(path.join(src, 'CLAUDE.md'))).toBe(true)
    const t = await Table.open(to, { systemsDir: SYSTEMS })
    await t.close()
  })

  it('refuses to import a folder that holds the campaigns folder', async () => {
    const campaigns = path.join(root, 'Campaigns')
    await mkdir(campaigns)
    await expect(importPlainFolder(root, campaigns, systems, null)).rejects.toThrow(/holds your Campaigns folder/)
  })
})
