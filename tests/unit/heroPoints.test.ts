import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cp, mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { HERO_CHECK_EVERY_MS, HeroChecks, heroCheckForPrompt, heroPointsOf, playerSheet } from '../../src/main/heroPoints'
import { SYSTEMS, tempCampaign } from './helpers'

const PF2E = path.join(SYSTEMS, 'pf2e-remaster')
const MIN = 60_000

describe('hero point checks (the clock and the triggers)', () => {
  const calm = { inCombat: false, sceneKey: 'tavern' }

  it('asks once a fight ends, and not again after the answer (and 3 more)', () => {
    // asks once a fight ends, and not again after the answer
    {
      const c = new HeroChecks()
      c.observe(calm, 0)
      c.observe({ ...calm, inCombat: true }, MIN)
      expect(c.reasons()).toEqual([])
      c.observe(calm, 2 * MIN)
      expect(c.reasons()).toEqual(['fight'])
      c.observe(calm, 3 * MIN)
      expect(c.reasons()).toEqual(['fight']) // keeps asking until answered
      c.checked(calm)
      c.observe(calm, 4 * MIN)
      expect(c.reasons()).toEqual([])
    }

    // asks when the scene changes outside a fight, but not when a fight opens its map
    {
      const c = new HeroChecks()
      c.observe(calm, 0)
      c.observe({ inCombat: true, sceneKey: 'battlemap' }, MIN)
      expect(c.reasons()).toEqual([])
      c.observe({ inCombat: false, sceneKey: 'docks' }, 2 * MIN)
      expect(c.reasons().sort()).toEqual(['fight', 'scene'])
    }

    // asks after about 45 minutes of play; long breaks do not count
    {
      const c = new HeroChecks()
      c.observe(calm, 0)
      c.observe(calm, 5 * 60 * MIN) // a five-hour break counts as ten minutes
      expect(c.reasons()).toEqual([])
      let now = 5 * 60 * MIN
      for (let i = 0; i < 7; i++) c.observe(calm, (now += 5 * MIN))
      expect(c.reasons()).toEqual(['time'])
      c.checked(calm)
      c.observe(calm, now + 5 * MIN)
      expect(c.reasons()).toEqual([])
      expect(HERO_CHECK_EVERY_MS).toBe(45 * MIN)
    }

    // a fight ended by the GM is not counted twice
    {
      const c = new HeroChecks()
      c.observe({ ...calm, inCombat: true }, 0)
      c.mark('fight')
      c.checked(calm)
      c.observe(calm, MIN)
      expect(c.reasons()).toEqual([])
    }
  })
})

describe('the hero_point tool and the prompt check (2e)', () => {
  let tmp: string
  let table: Table
  let mcp: RunningMcpServer
  let client: Client | null = null

  async function call(name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> {
    if (!client) {
      client = new Client({ name: 'test', version: '0' })
      await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    }
    const r = await client.callTool({ name, arguments: args })
    const content = r.content as { type: string; text?: string }[]
    return { text: content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), isError: !!r.isError }
  }

  beforeEach(async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'hero-points-'))
    const dir = path.join(tmp, 'camp')
    await cp(path.join(PF2E, 'template'), dir, { recursive: true })
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS })
    mcp = await startMcpServer({ table: () => table })
  })

  afterEach(async () => {
    await client?.close()
    client = null
    await mcp.close()
    await table.close()
    await rm(tmp, { recursive: true, force: true })
  })

  it('initiative_end asks for a check; award adds one, shows the reason, and answers it', async () => {
    const hero = playerSheet(table)!
    expect(heroPointsOf(hero)).toBe(1)
    await call('initiative_start', { entries: [{ name: hero.name, initiative: 12 }] }).catch(() => undefined)
    const end = await call('initiative_end')
    expect(end.text).toContain('HERO POINT CHECK')
    expect(heroCheckForPrompt(table)).toContain('a fight just ended')

    const r = await call('hero_point', { action: 'award', reason: 'held the bridge alone' })
    expect(r.isError).toBe(false)
    expect(r.text).toContain('2 of 3')
    const file = JSON.parse(await readFile(path.join(table.dir, 'sheets', `${hero.id}.json`), 'utf8')) as { values: Record<string, number> }
    expect(file.values.hero_points).toBe(2)
    expect(table.log.recent(5).map((l) => l.text).join('\n')).toContain('earns a Hero Point (2 of 3): held the bridge alone')
    expect(heroCheckForPrompt(table)).toBeNull()
  })

  it('never goes past 3, and skip answers the check without showing anything', async () => {
    const hero = playerSheet(table)!
    for (let i = 0; i < 3; i++) await call('hero_point', { action: 'award', reason: 'clever play' })
    expect(heroPointsOf(playerSheet(table)!)).toBe(3)
    expect((await call('hero_point', { action: 'award', reason: 'more' })).text).toContain('already has 3')
    const before = table.log.recent(50).length
    await call('initiative_end')
    const skip = await call('hero_point', { action: 'skip', reason: 'a trivial scuffle he walked away from' })
    expect(skip.text).toContain('Skipped')
    expect(table.log.recent(50).some((l) => l.text.includes('scuffle'))).toBe(false)
    expect(table.log.recent(50).length).toBeGreaterThanOrEqual(before)
    expect(heroCheckForPrompt(table)).toBeNull()
    expect(hero.kind).toBe('pc')
  })
})

describe('5e campaigns have no Hero Points', () => {
  it('neither asks nor awards', async () => {
    const { dir, cleanup } = await tempCampaign()
    const table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS })
    try {
      expect(heroCheckForPrompt(table)).toBeNull()
    } finally {
      await table.close()
      await cleanup()
    }
  })
})
