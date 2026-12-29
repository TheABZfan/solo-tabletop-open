import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign } from './helpers'
import { briefStatus, composeBrief, createCampaign, loadSystems, refreshGmInstructions, type GameSystem } from '../../src/main/campaign'
import { closeDowntime, downtimeFor } from '../../src/main/downtime'
import { closeCalendar } from '../../src/main/calendar'
import { downtimeView, passTime, projectAction } from '../../src/main/downtimeRun'
import { playerDowntime } from '../../src/main/downtimePlayer'
import { advanceClock, dateInfo, presetNumbers, PresetsFileSchema } from '../../src/shared/downtime'

const MODULE_TOOLS = ['downtime_project']

let dir: string
let cleanup: () => Promise<void>
let table: Table
let mcp: RunningMcpServer
let systems: GameSystem[]

async function setOptions(options: Record<string, boolean> | null): Promise<void> {
  const file = path.join(dir, 'campaign.json')
  const c = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
  if (options === null) delete c.options
  else c.options = options
  await writeFile(file, JSON.stringify(c, null, 2))
  await table.campaign.load()
}

async function listTools(): Promise<{ name: string; description?: string; inputSchema: unknown }[]> {
  const c = new Client({ name: 'test', version: '0' })
  await c.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  const { tools } = await c.listTools()
  await c.close()
  return tools as { name: string; description?: string; inputSchema: unknown }[]
}

async function hero(): Promise<{ gp: number; inventory: { name: string; qty: number }[]; features: { name: string }[] }> {
  const s = JSON.parse(await readFile(path.join(dir, 'sheets', 'hero.json'), 'utf8'))
  return { gp: s.values.gp, inventory: s.inventory, features: s.features }
}

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  systems = await loadSystems(SYSTEMS)
  table = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS })
  mcp = await startMcpServer({ table: () => table })
})

afterEach(async () => {
  await mcp.close()
  await closeDowntime(table)
  await closeCalendar(table)
  await table.close()
  await cleanup()
})

describe('module switches', () => {
  it('leaves the tool list exactly as it was while the module is off', async () => {
    const before = JSON.stringify(await listTools())
    await setOptions({})
    expect(JSON.stringify(await listTools())).toBe(before)
    await setOptions({ downtime: false, encumbrance: true })
    expect(JSON.stringify(await listTools())).toBe(before)
    const names = (await listTools()).map((t) => t.name)
    for (const m of MODULE_TOOLS) expect(names).not.toContain(m)
    expect(before).not.toMatch(/downtime/i)
  })

  it('adds the downtime tool after the core ones', async () => {
    const core = await listTools()
    await setOptions({ downtime: true })
    const dt = await listTools()
    expect(JSON.stringify(dt.slice(0, core.length))).toBe(JSON.stringify(core))
    expect(dt.slice(core.length).map((t) => t.name)).toEqual(MODULE_TOOLS)
    await setOptions({ downtime: false })
    expect(JSON.stringify(await listTools())).toBe(JSON.stringify(core))
  })

  it('adds module texts to AGENTS.md only when switched on, and flags a mismatch', async () => {
    const sys = systems.find((s) => s.id === 'dnd5e-2024')!
    const core = await composeBrief(sys, null, null)
    expect(await composeBrief(sys, null, null, [])).toBe(core)
    expect(core).not.toMatch(/modules=|Optional rules: Downtime/)
    const both = await composeBrief(sys, null, null, ['downtime'])
    expect(both).toMatch(/version=\d+ modules=downtime /)
    expect(both).toContain('## Optional rules: Downtime')
    // The core brief itself is unchanged: the modules only add sections before the end marker.
    expect(both.replace(/ modules=\S+/, '').startsWith(core.slice(0, core.indexOf('<!-- solo-tabletop:gm-brief end')))).toBe(true)

    const root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-mod-'))
    try {
      const cdir = path.join(root, 'Camp')
      await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: cdir, name: 'Camp', rulesDir: null })
      expect(await readFile(path.join(cdir, 'AGENTS.md'), 'utf8')).not.toContain('Optional rules')
      expect((await briefStatus(cdir, systems)).state).toBe('current')
      const file = path.join(cdir, 'campaign.json')
      const c = JSON.parse(await readFile(file, 'utf8'))
      await writeFile(file, JSON.stringify({ ...c, options: { downtime: true } }))
      expect(await briefStatus(cdir, systems)).toMatchObject({ state: 'modules', want: ['downtime'], have: [] })
      await refreshGmInstructions(cdir, systems, null)
      const on = await readFile(path.join(cdir, 'AGENTS.md'), 'utf8')
      expect(on).toContain('## Optional rules: Downtime')
      expect((await briefStatus(cdir, systems)).state).toBe('current')
      await writeFile(file, JSON.stringify({ ...c, options: { downtime: false } }))
      expect((await briefStatus(cdir, systems)).state).toBe('modules')
      await refreshGmInstructions(cdir, systems, null)
      const off = await readFile(path.join(cdir, 'AGENTS.md'), 'utf8')
      expect(off).not.toContain('Optional rules')
      expect(off).not.toContain('modules=')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('refuses the module tools and the player\'s actions while off', async () => {
    const dt = await downtimeFor(table)
    await expect(playerDowntime(table, dt, { type: 'ask', days: 5, text: '' })).rejects.toThrow(/switched off/)
  })
})

describe('calendar', () => {
  it('works out weeks, seasons and years', () => {
    expect(dateInfo(1)).toMatchObject({ week: 1, weekday: 1, season: 0, dayOfSeason: 1, year: 1 })
    expect(dateInfo(91)).toMatchObject({ season: 1, dayOfSeason: 1, week: 13 })
    expect(dateInfo(361)).toMatchObject({ season: 0, year: 2 })
    const named = dateInfo(45, { seasonNames: ['Thaw', 'High Sun', 'Harvest', 'Frost'], monthNames: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'], startYear: 412, yearSuffix: 'AV' })
    expect(named.label).toBe('Day 45 · Week 7 · 15 B · Thaw · Year 412 AV')
    expect(advanceClock({ day: 3, time: 'dusk' }, { hours: 16 })).toEqual({ day: 4, time: 'day', daysPassed: 1 })
    expect(advanceClock({ day: 3 }, { days: 2, time: 'night' })).toEqual({ day: 5, time: 'night', daysPassed: 2 })
  })

  it('reads its presets from the system', async () => {
    const presets = PresetsFileSchema.parse(JSON.parse(await readFile(path.join(SYSTEMS, 'dnd5e-2024', 'downtime.json'), 'utf8')))
    const gear = presets.presets.find((p) => p.id === 'craft-gear')!
    expect(presetNumbers(gear, '50')).toEqual({ days: 5, cost: 25 })
    expect(presetNumbers(gear, 1500)).toEqual({ days: 150, cost: 750 })
    expect(presetNumbers(presets.presets.find((p) => p.id === 'scribe-scroll')!, '3')).toMatchObject({ days: 5, cost: 150 })
    expect(presetNumbers(presets.presets.find((p) => p.id === 'craft-magic')!, 'rare')).toMatchObject({ days: 50, cost: 2000 })
    expect(() => presetNumbers(gear)).toThrow(/price/)
  })
})

describe('downtime projects', () => {
  beforeEach(async () => {
    await setOptions({ downtime: true })
  })

  it('moves projects on as days pass, paying each day, and puts the item on the sheet', async () => {
    const dt = await downtimeFor(table)
    const startGp = (await hero()).gp
    await projectAction(table, dt, { action: 'start', preset: 'craft-gear', input: '30', title: 'Forge a longsword', result: { name: 'Longsword' } })
    let p = dt.projects.current!.projects[0]
    expect(p).toMatchObject({ daysNeeded: 3, cost: 15, who: 'hero', status: 'active', rules: expect.stringContaining('SRD') })
    const r1 = await passTime(table, dt, { days: 2, reason: 'at the smithy' })
    expect(r1).toMatch(/2 days pass \(at the smithy\)/)
    p = dt.projects.current!.projects[0]
    expect(p).toMatchObject({ daysDone: 2, spent: 10 })
    expect((await hero()).gp).toBe(startGp - 10)
    expect(table.campaign.current!.day).toBe(3)
    const r2 = await passTime(table, dt, { days: 4 })
    expect(r2).toMatch(/finishes "Forge a longsword"/)
    p = dt.projects.current!.projects[0]
    expect(p).toMatchObject({ status: 'done', daysDone: 3, spent: 15, finishedDay: 4 })
    const h = await hero()
    expect(h.gp).toBe(startGp - 15)
    expect(h.inventory.find((i) => i.name === 'Longsword')?.qty).toBe(1)
    const log = await readFile(path.join(dir, 'logs', 'table-log.jsonl'), 'utf8')
    expect(log).toContain('finishes \\"Forge a longsword\\"')
    expect(log).toContain('Longsword added to the inventory')
  })

  it('pauses a project when the coin runs out, and gives proficiencies as features', async () => {
    const dt = await downtimeFor(table)
    await projectAction(table, dt, { action: 'start', title: 'Expensive lessons', days: 4, cost: 400, result: { type: 'proficiency', name: "Smith's Tools" } })
    await passTime(table, dt, { days: 4 })
    const p = dt.projects.current!.projects[0]
    expect(p.status).toBe('paused')
    expect(p.pausedReason).toMatch(/run out of coin/)
    await projectAction(table, dt, { action: 'update', id: p.id, cost: 0 })
    await projectAction(table, dt, { action: 'resume', id: p.id })
    await passTime(table, dt, { days: 10 })
    expect((await hero()).features.map((f) => f.name)).toContain("Proficiency: Smith's Tools")
  })

  it("lets the player start, pause and cancel their own projects, and only ask for time", async () => {
    const dt = await downtimeFor(table)
    const day = table.campaign.current!.day ?? 1
    await playerDowntime(table, dt, { type: 'ask', days: 10, text: 'brew potions' })
    expect(table.campaign.current!.day ?? 1).toBe(day)
    await playerDowntime(table, dt, { type: 'start', preset: 'brew-healing' })
    const p = dt.projects.current!.projects[0]
    expect(p).toMatchObject({ who: 'hero', by: 'player', daysNeeded: 1, cost: 25, result: { type: 'item', name: 'Potion of Healing' } })
    await playerDowntime(table, dt, { type: 'pause', id: p.id })
    expect(dt.projects.current!.projects[0].status).toBe('paused')
    await playerDowntime(table, dt, { type: 'cancel', id: p.id })
    expect(dt.projects.current!.projects[0].status).toBe('cancelled')
    await projectAction(table, dt, { action: 'start', who: 'mira', title: "Mira's study", days: 3 })
    await expect(playerDowntime(table, dt, { type: 'pause', id: 'mira-s-study' })).rejects.toThrow(/your own/)
    const events = await readFile(path.join(dir, 'logs', 'events.jsonl'), 'utf8')
    expect(events).toContain('wants to spend 10 days on downtime: brew potions')
    expect(events).toContain('started a downtime project')
    const v = downtimeView(table, dt)
    expect(v.projects.find((x) => x.id === p.id)?.mine).toBe(true)
    expect(v.projects.find((x) => x.who === 'mira')?.mine).toBe(false)
  })
})
