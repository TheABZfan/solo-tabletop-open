import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createCampaign, loadSystems, type GameSystem } from '../../src/main/campaign'
import { NO_BACKUP_FOLDER, makeBackup } from '../../src/main/backups'
import { RulesLibrary } from '../../src/main/rules'
import { facetsOf, crText } from '../../src/shared/rulesFacets'
import { launchSettings, rulePath } from '../../src/main/launchConfig'
import { Table } from '../../src/main/table'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { browseLine } from '../../src/main/mcpExtraTools'
import { SYSTEMS, makeLibrary } from './helpers'

let root: string
let systems: GameSystem[]

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-rules-'))
  systems = await loadSystems(SYSTEMS)
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('rules library: browsing and pages', () => {
  it('reads facts from summaries in the index formats', () => {
    expect(facetsOf({ kind: 'spell', name: 'x', summary: 'Level 2 Evocation (Wizard). A…' })).toEqual({ level: 2, school: 'Evocation', classes: ['Wizard'] })
    expect(facetsOf({ kind: 'spell', name: 'x', summary: 'Cantrip Evocation (Sorcerer, Wizard). A…' })).toEqual({ level: 0, school: 'Evocation', classes: ['Sorcerer', 'Wizard'] })
    expect(facetsOf({ kind: 'spell', name: 'x', summary: 'L4 necromancy · action · [Dru, Sor, War, Wiz] [SRD]' })).toEqual({ level: 4, school: 'Necromancy', classes: ['Druid', 'Sorcerer', 'Warlock', 'Wizard'] })
    expect(facetsOf({ kind: 'monster', name: 'x', summary: 'Large Aberration, Lawful Evil; CR 10 (XP 5,900)' })).toEqual({ cr: 10, size: 'Large', type: 'Aberration' })
    expect(facetsOf({ kind: 'monster', name: 'x', summary: '[SRD] CR 3 · Medium Swarm Of Tiny Undead · AC 12' })).toMatchObject({ cr: 3, size: 'Medium', type: 'Undead' })
    expect(facetsOf({ kind: 'creature', name: 'x', summary: 'CR 1/4. Medium undead' })).toMatchObject({ cr: 0.25, type: 'Undead' })
    expect(facetsOf({ kind: 'magic-item', name: 'x', summary: '[SRD] Weapon (Longsword), Rare (Requires Attunement).' })).toEqual({ rarity: 'Rare', attunement: true, category: 'Weapon' })
    expect(facetsOf({ kind: 'magic-item', name: 'x', summary: 'Wondrous item (tattoo), very rare (requires attunement)' })).toEqual({ rarity: 'Very rare', attunement: true, category: 'Wondrous item' })
    expect(facetsOf({ kind: 'magic-item', name: 'x', summary: 'Wondrous Item, Uncommon. Hi' })).toMatchObject({ rarity: 'Uncommon', attunement: false })
    expect(facetsOf({ kind: 'feat', name: 'x', summary: 'Epic Boon Feat. Prereq' })).toEqual({ featCategory: 'Epic Boon' })
    expect(facetsOf({ kind: 'subclass', name: 'Path of the Berserker (Barbarian subclass)', summary: 'x' })).toEqual({ parentClass: 'Barbarian' })
    expect(crText(0.125)).toBe('1/8')
    expect(crText(3)).toBe('3')
  })

  it('filters, sorts, hides repeats and opens entries', async () => {
    const lib = (await RulesLibrary.open(await makeLibrary(root)))!
    const spells = await lib.browse({ group: 'spells' })
    // The SRD Acid Splash is covered by the PHB entry that points at it.
    expect(spells.rows.map((r) => `${r.name}/${r.book}`)).toEqual(['Absorb Elements/XGE', 'Acid Splash/PHB', 'Blight/PHB', 'Hunter Sense/SRD'])
    expect((await lib.browse({ group: 'spells', repeats: true })).total).toBe(5)
    expect((await lib.browse({ group: 'spells', className: 'Ranger' })).rows.map((r) => r.name)).toEqual(['Hunter Sense'])
    expect((await lib.browse({ group: 'spells', level: 0 })).rows.map((r) => r.name)).toEqual(['Acid Splash'])
    expect((await lib.browse({ group: 'spells', sort: 'level', desc: true })).rows.map((r) => r.level)).toEqual([4, 2, 1, 0])
    const undead = await lib.browse({ group: 'monsters', type: 'Undead', sort: 'cr' })
    expect(undead.rows.map((r) => r.name)).toEqual(['Skeleton', 'Ghoul', 'Swarm of Crawling Claws'])
    expect((await lib.browse({ group: 'monsters', crMin: 2, crMax: 9, sort: 'cr', desc: true })).rows.map((r) => r.name)).toEqual(['Young Blue Dragon', 'Swarm of Crawling Claws', 'Guard Drake'])
    expect((await lib.browse({ group: 'items', sort: 'rarity' })).rows.map((r) => r.rarity)).toEqual(['Common', 'Uncommon', 'Rare', 'Very rare'])
    expect((await lib.browse({ group: 'items', attunement: false })).rows.map((r) => r.name)).toEqual(['Bead of Nourishment'])
    expect((await lib.browse({ group: 'subclasses', className: 'Monk' })).rows.map((r) => r.name)).toEqual(['Way of Mercy'])
    expect((await lib.browse({ group: 'all', query: 'dragon' })).rows[0].name).toBe('Young Blue Dragon')
    expect((await lib.browse({ group: 'all', book: 'FTD' })).rows[0].where).toBe('FTD lines 3113-3131')
    const page2 = await lib.browse({ group: 'monsters', offset: 2, limit: 2 })
    expect(page2.rows.length).toBe(2)
    expect(page2.total).toBe(6)
    expect(spells.books).toEqual(['SRD', 'PHB', 'XGE'])
    const acid = spells.rows.find((r) => r.name === 'Acid Splash')!
    const e = await lib.entry(acid.id)
    expect(e?.text).toContain('Full SRD text of acid splash')
    expect(e?.page).toBe('PHB p.238')
    expect(await lib.entry(9999)).toBeNull()
    expect(browseLine(undead.rows[0])).toBe('- Skeleton [creature, PHB; CR 1/4, Medium, Undead] PHB p.355')
  })

  it('reads a page through the library script and checks its arguments', async () => {
    const lib = (await RulesLibrary.open(await makeLibrary(root)))!
    lib.runner = { node: process.execPath, env: { ...lib.runner.env } }
    expect(await lib.page('phb', '212-213')).toBe('PAGE page PHB 212-213 node=1')
    await expect(lib.page('XYZ', '1')).rejects.toThrow(/Unknown book/)
    await expect(lib.page('PHB', '1; rm -rf /')).rejects.toThrow(/page number/)
    await expect(lib.page('PHB', '../1')).rejects.toThrow(/page number/)
  })
})

describe('launch settings', () => {
  it('give the GM read-only access to the rules folder', () => {
    const lib = path.resolve('C:/Users/User/Documents/Solo Tabletop/Rules')
    const s = launchSettings('http://127.0.0.1:5/hooks/prompt', lib) as { permissions: Record<string, unknown> }
    const rp = rulePath(lib)
    if (process.platform === 'win32') expect(rp).toBe('//c/Users/User/Documents/Solo Tabletop/Rules')
    expect(s.permissions).toEqual({
      allow: ['mcp__tabletop__*', `Read(${rp}/**)`],
      deny: [`Edit(${rp}/**)`],
      additionalDirectories: [lib]
    })
  })
})

describe('rules and backup tools through a real client', () => {
  let dir: string
  let table: Table
  let mcp: RunningMcpServer
  let client: Client
  let backups: string | null

  beforeEach(async () => {
    dir = path.join(root, 'Campaigns', 'Tool Test')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'Tool Test' })
    table = await Table.open(dir, { systemsDir: SYSTEMS })
    const lib = await RulesLibrary.open(await makeLibrary(root))
    lib!.runner = { node: process.execPath, env: { ...lib!.runner.env } }
    backups = null
    mcp = await startMcpServer({
      table: () => table,
      rules: () => lib,
      backup: async () => {
        const b = await makeBackup(dir, 'Tool Test', backups)
        return `Backed up to ${b.file}`
      },
      onPromptHook: async () => null
    })
    client = new Client({ name: 't', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
    await table.close()
  })
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> => {
    const r = await client.callTool({ name, arguments: args })
    return { text: (r.content as { text?: string }[]).map((c) => c.text ?? '').join('\n'), isError: !!r.isError }
  }

  it('browse_rules, rules_page and backup_now', async () => {
    const b = await call('browse_rules', { group: 'monsters', type: 'undead', cr_max: 2 })
    expect(b.isError).toBe(false)
    expect(b.text).toBe('2 entries:\n- Skeleton [creature, PHB; CR 1/4, Medium, Undead] PHB p.355\n- Ghoul [monster, SRD; CR 1, Medium, Undead] srd/monsters/ghoul.md')
    const items = await call('browse_rules', { group: 'items', rarity: 'very rare' })
    expect(items.text).toContain('Absorbing Tattoo')
    const more = await call('browse_rules', { group: 'monsters', limit: 2 })
    expect(more.text).toContain('4 more: use offset 2')
    expect((await call('browse_rules', { group: 'feats', feat_category: 'origin' })).text).toBe('Nothing matches those filters.')
    expect((await call('rules_page', { book: 'PHB', pages: '100' })).text).toBe('PAGE page PHB 100 node=1')
    const badPage = await call('rules_page', { book: 'PHB', pages: 'x' })
    expect(badPage.isError).toBe(true)
    const none = await call('backup_now')
    expect(none.isError).toBe(true)
    expect(none.text).toBe(NO_BACKUP_FOLDER)
    backups = path.join(root, 'Drive')
    const ok = await call('backup_now')
    expect(ok.isError).toBe(false)
    expect((await readdir(backups)).length).toBe(1)
  })
})
