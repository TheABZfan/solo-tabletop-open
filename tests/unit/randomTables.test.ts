import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {
  findRow,
  inSeason,
  inlineDice,
  isSecretTablePath,
  isTablesPath,
  oracleAnswer,
  parseRange,
  parseTablesFile,
  splitGmNotes,
  tableLinks,
  tableText,
  tableView,
  YES_ON,
  LIKELIHOODS
} from '../../src/shared/randomTables'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playerAskOracle, playerRollTable, playerThrower, rollOnTable } from '../../src/main/randomTables'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { WorldLibrary } from '../../src/main/world'
import { SYSTEMS, tempCampaign } from './helpers'

const parse = (md: string) => parseTablesFile(md, { file: 'test.md', source: 'campaign' })

describe('reading tables', () => {
  it('reads a table with its heading, die, reveal, tags, note and GM notes (and 4 more)', () => {
    // reads a table with its heading, die, reveal, tags, note and GM notes
    {
      const [t] = parse(
        [
          '# Marrowen',
          '',
          '## Weather: Marrowen highlands',
          'die: d20',
          'reveal: full',
          'tags: weather, lamellar',
          'Roll each morning.',
          '',
          '| d20 | Weather |',
          '|-----|---------|',
          '| 1-6 | Clear and cool. |',
          '| 7–19 | Rain. (GM: the river floods tonight) |',
          '| 20 | Storm. Roll on [[Storm troubles]]. |'
        ].join('\n')
      )
      expect(t).toMatchObject({ id: 'weather-marrowen-highlands', title: 'Weather: Marrowen highlands', group: 'Marrowen', die: '1d20', reveal: 'full', tags: ['weather', 'lamellar'], note: 'Roll each morning.' })
      expect(t.rows).toEqual([
        { lo: 1, hi: 6, text: 'Clear and cool.', gm: undefined },
        { lo: 7, hi: 19, text: 'Rain.', gm: 'the river floods tonight' },
        { lo: 20, hi: 20, text: 'Storm. Roll on [[Storm troubles]].', gm: undefined }
      ])
      expect(t.problems).toEqual([])
    }

    // takes the die from the header, or guesses it from the rows, and reads d100 ranges
    {
      const [a, b, c] = parse(
        ['## A', '| 2d6 | x |', '|---|---|', '| 2-6 | low |', '| 7 | mid |', '| 8-12 | high |', '', '## B', '| Roll | x |', '|-|-|', '| 1-3 | a |', '| 4-6 | b |', '', '## C', '| d% | x |', '|--|--|', '| 01-50 | a |', '| 51-00 | b |'].join('\n')
      )
      expect(a.die).toBe('2d6')
      expect(a.problems).toEqual([])
      expect(b.die).toBe('d6'.replace('d6', '1d6'))
      expect(c.die).toBe('d%')
      expect(c.rows.map((r) => [r.lo, r.hi])).toEqual([
        [1, 50],
        [51, 100]
      ])
      expect(parseRange('00', 100)).toEqual({ lo: 100, hi: 100 })
      expect(parseRange('18+', 20)).toEqual({ lo: 18, hi: 20 })
      expect(parseRange('Clear', 20)).toBeNull()
    }

    // reports gaps, overlaps, bad rows and a missing die
    {
      const [t] = parse(['## Bad', 'die: d8', '| d8 | x |', '|-|-|', '| 1-3 | a |', '| 3-5 | b |', '| seven | c |'].join('\n'))
      expect(t.problems.join(' | ')).toMatch(/3-5 overlaps/)
      expect(t.problems.join(' | ')).toMatch(/nothing on 6-8/)
      expect(t.problems.join(' | ')).toMatch(/"seven" is not a roll/)
      const [u] = parse(['## Odd', '| Roll | x |', '|-|-|', '| 1-7 | a |'].join('\n'))
      expect(u.problems.join(' ')).toMatch(/say which die/)
    }

    // finds rows, clamps past the ends, and spots dice and links in results
    {
      const [t] = parse(['## T', '| d6 | x |', '|-|-|', '| 1-2 | a |', '| 3-6 | b |'].join('\n'))
      expect(findRow(t, 2)!.text).toBe('a')
      expect(findRow(t, 9)!.text).toBe('b')
      expect(findRow(t, -1)!.text).toBe('a')
      expect(inlineDice('2d4 wolves and 1d6+2 bandits; roll a d20')).toEqual(['2d4', '1d6+2'])
      expect(tableLinks('Roll on [[Storm troubles]] and [[Beasts|x]].')).toEqual(['Storm troubles', 'Beasts'])
      expect(splitGmNotes('A rumour (GM: false) here')).toEqual({ text: 'A rumour here', gm: 'false' })
    }

    // knows table and secret paths
    expect(isTablesPath('Tables/Weather.md')).toBe(true)
    expect(isTablesPath('GM only/Tables/Secrets.md')).toBe(true)
    expect(isTablesPath('Greenmoor.md')).toBe(false)
    expect(isTablesPath('Tables.md')).toBe(false)
    expect(isSecretTablePath('GM only/Tables/Secrets.md')).toBe(true)
    expect(isSecretTablePath('Tables/GM only - plots.md')).toBe(true)
    expect(isSecretTablePath('Tables/Weather.md')).toBe(false)
  })
})

const SEASONS = ['## Coast weather', 'die: d100', '| Weather | Spring | Summer | Autumn | Winter |', '|-|-|-|-|-|', '| Clear. | 01-20 | 01-60 | 01-15 | 01-10 |', '| Rain. (GM: a leak) | 21-00 | 61-00 | 16-99 | 11-70 |', '| Snow. | — | — | 00 | 71-00 |']

describe('a table with a roll column per season', () => {
  it('reads each season, picks one by name, and reports the season a gap is in', () => {
    const [t] = parse(SEASONS.join('\n'))
    expect(t.problems).toEqual([])
    expect(t.die).toBe('d%')
    const winter = inSeason(t, 'Deepwinter')!
    expect(winter.title).toBe('Coast weather (winter)')
    expect([findRow(winter, 10), findRow(winter, 11), findRow(winter, 71)].map((r) => r!.text)).toEqual(['Clear.', 'Rain.', 'Snow.'])
    expect(findRow(inSeason(t, 'summer')!, 100)!.text).toBe('Rain.')
    expect(inSeason(t, undefined)).toBeNull()
    expect(tableText(t)).toContain('21-100 / 61-100 / 16-99 / 11-70: Rain. (GM: a leak)')
    const v = tableView(t, 'winter')
    expect(v.seasons).toMatchObject({ now: 'Winter', names: ['Spring', 'Summer', 'Autumn', 'Winter'] })
    expect(v.seasons!.rows[2]).toEqual({ text: 'Snow.', rolls: [null, null, { lo: 100, hi: 100 }, { lo: 71, hi: 100 }] })
    expect(JSON.stringify(v)).not.toContain('a leak')
    expect(parse(SEASONS.slice(0, -1).join('\n'))[0].problems.join(' ')).toMatch(/Autumn: nothing on 100.*Winter: nothing on 71-100/)
  })
})

describe('the oracle', () => {
  it('splits every likelihood into its bands at the edges; adds a twist on doubles', () => {
    // splits every likelihood into its bands at the edges
    {
      const at = (r: number, l: (typeof LIKELIHOODS)[number]) => oracleAnswer(r, l).answer
      expect(at(1, 'even')).toBe('Yes, and…')
      expect(at(10, 'even')).toBe('Yes, and…')
      expect(at(12, 'even')).toBe('Yes')
      expect(at(45, 'even')).toBe('Yes')
      expect(at(46, 'even')).toBe('Yes, but…')
      expect(at(50, 'even')).toBe('Yes, but…')
      expect(at(51, 'even')).toBe('No, but…')
      expect(at(55, 'even')).toBe('No, but…')
      expect(at(56, 'even')).toBe('No')
      expect(at(90, 'even')).toBe('No')
      expect(at(91, 'even')).toBe('No, and…')
      expect(at(100, 'even')).toBe('No, and…')
      expect(at(18, 'certain')).toBe('Yes, and…')
      expect(at(90, 'certain')).toBe('Yes, but…')
      expect(at(99, 'certain')).toBe('No, and…')
      expect(at(2, 'impossible')).toBe('Yes, and…')
      expect(at(11, 'impossible')).toBe('No, but…')
      // Every roll gives an answer, and yes matches the threshold.
      for (const l of LIKELIHOODS) for (let r = 1; r <= 100; r++) expect(oracleAnswer(r, l).yes).toBe(r <= YES_ON[l])
    }

    // adds a twist on doubles
    expect([11, 22, 33, 44, 55, 66, 77, 88, 99, 100].every((r) => oracleAnswer(r, 'even').twist)).toBe(true)
    expect([1, 10, 12, 50, 90].some((r) => oracleAnswer(r, 'even').twist)).toBe(false)
  })
})

describe('the shipped tables', () => {
  it('all read cleanly and cover every roll', async () => {
    const dir = path.join(SYSTEMS, 'dnd5e-2024', 'tables')
    const files = (await readdir(dir)).filter((f) => f.endsWith('.md'))
    expect(files.length).toBeGreaterThanOrEqual(3)
    const ids = new Set<string>()
    for (const f of files) {
      const ts = parseTablesFile(await readFile(path.join(dir, f), 'utf8'), { file: f, source: 'app' })
      expect(ts.length, f).toBeGreaterThan(0)
      for (const t of ts) {
        expect(t.problems, `${f}: ${t.title}`).toEqual([])
        expect(ids.has(t.id), `duplicate id ${t.id}`).toBe(false)
        ids.add(t.id)
      }
    }
    // Every [[link]] points at a table that exists.
    for (const f of files) {
      for (const t of parseTablesFile(await readFile(path.join(dir, f), 'utf8'), { file: f, source: 'app' })) {
        for (const r of t.rows) for (const l of tableLinks(r.text)) expect(ids.has(l.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')), `${t.title} → ${l}`).toBe(true)
      }
    }
    expect(ids.has('oracle-twists')).toBe(true)
  })
})

describe('rolling at the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let world: string
  let table: Table

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    world = await mkdtemp(path.join(os.tmpdir(), 'tabletop-world-'))
    await mkdir(path.join(world, 'Tables'), { recursive: true })
    await mkdir(path.join(world, 'GM only', 'Tables'), { recursive: true })
    await writeFile(
      path.join(world, 'Tables', 'Roads.md'),
      [
        '# Roads of Testland',
        '## Road encounters',
        'reveal: roll',
        '| d4 | What |',
        '|-|-|',
        '| 1-4 | 2d4 bandits. Roll on [[Bandit mood]]. (GM: they are deserters) |',
        '## Bandit mood',
        '| d4 | Mood |',
        '|-|-|',
        '| 1-4 | Hungry and nervous. |',
        '## Oracle twists',
        '| d4 | Twist |',
        '|-|-|',
        '| 1-4 | A world twist. |'
      ].join('\n')
    )
    await writeFile(path.join(world, 'Tables', 'Weather.md'), ['## Test weather', '| d4 | Sky |', '|-|-|', '| 1-4 | Grey drizzle. (GM: rumour true) |'].join('\n'))
    await writeFile(path.join(world, 'GM only', 'Tables', 'Plots.md'), ['## Secret plots', '| d4 | Plot |', '|-|-|', '| 1-4 | The baron is a dragon. |'].join('\n'))
    await writeFile(path.join(world, 'Lore.md'), '# Lore\n\n## Testland\nA place.\n')
    table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS, worldRoot: () => world })
  })

  afterEach(async () => {
    await table.close()
    await cleanup()
    await rm(world, { recursive: true, force: true })
  })

  it('finds tables from the campaign, the world and the app, campaign first, secret ones only for the GM', async () => {
    await mkdir(path.join(dir, 'tables'), { recursive: true })
    await writeFile(path.join(dir, 'tables', 'mine.md'), ['## Test weather', '| d4 | Sky |', '|-|-|', '| 1-4 | Campaign sky. |'].join('\n'))
    await table.randomTables.refresh(true)
    const all = table.randomTables.all()
    expect(all.some((t) => t.source === 'app')).toBe(true)
    expect(table.randomTables.find('Test weather').source).toBe('campaign')
    expect(table.randomTables.find('world:test-weather').source).toBe('world')
    expect(table.randomTables.find('secret plots').secret).toBe(true)
    expect(table.randomTables.find('secret plots').reveal).toBe('secret')
    expect(() => table.randomTables.find('secret plots', { publicOnly: true })).toThrow(/no random table/)
    expect(table.randomTables.all(true).some((t) => t.secret)).toBe(false)
    expect(() => table.randomTables.find('wheather')).toThrow(/no random table/)
  })

  it('keeps Tables folders out of the lore', async () => {
    const w = await WorldLibrary.open(path.dirname(world), path.basename(world))
    expect(w).not.toBeNull()
    expect(w!.overview(3)).toContain('Lore')
    expect(w!.overview(3)).not.toContain('Road encounters')
  })

  it('lets the player roll a public table and ask the oracle; the GM hears about it', async () => {
    const text = await playerRollTable(table, 'world:test-weather')
    expect(text).toBe('Grey drizzle.')
    const st = table.view()
    const last = st.rolls[st.rolls.length - 1]
    expect(last).toMatchObject({ who: 'player', result: 'Grey drizzle.', tag: 'table' })
    await expect(playerRollTable(table, 'secret plots')).rejects.toThrow(/no random table/)

    const answer = await playerAskOracle(table, 'Is the inn busy?', 'likely')
    expect(answer).toMatch(/^(Yes|No)/)
    const o = table.view().rolls.filter((r) => r.tag === 'oracle')
    expect(o).toHaveLength(1)
    expect(o[0].reason).toBe('Oracle: Is the inn busy? (Likely)')
    const ev = (await table.events.takeForGm()) ?? ''
    expect(ev).toMatch(/rolled on the table "Test weather": \d → Grey drizzle\./)
    expect(ev).toContain('(GM notes on that row: rumour true)')
    expect(ev).toContain('asked the oracle: "Is the inn busy?" (Likely)')
    expect(ev).toContain('binding')
    expect(JSON.stringify(table.view())).not.toContain('rumour true')
  })

  it("rolls the season on the calendar, for the player and the GM", async () => {
    await writeFile(path.join(world, 'Tables', 'Coast.md'), ['## Coast weather', '| Weather | Summer | Winter |', '|-|-|-|', '| Hot. | 01-00 | — |', '| Snow. | — | 01-00 |'].join('\n'))
    await table.randomTables.refresh(true)
    await expect(playerRollTable(table, 'coast weather')).rejects.toThrow(/changes with the season \(Summer, Winter\)/)
    table.wearSeason = () => 'winter'
    expect(await playerRollTable(table, 'coast weather')).toBe('Snow.')
    expect(await table.events.takeForGm()).toContain('"Coast weather (winter)"')
    expect((await rollOnTable(table.randomTables, table.randomTables.find('coast weather'), playerThrower(table), { season: 'summer' })).text).toBe('Hot.')
  })

  it('waits for the GM to judge the odds', async () => {
    await playerAskOracle(table, 'Does the bridge hold?', 'gm')
    expect(table.view().oracleWait).toBe('Does the bridge hold?')
    expect(await table.events.takeForGm()).toContain('call ask_oracle {question, likelihood, for_player: true}')
  })

  describe('GM tools', () => {
    let mcp: RunningMcpServer
    let client: Client
    const call = async (name: string, args: Record<string, unknown> = {}) => {
      const r = await client.callTool({ name, arguments: args })
      return { text: (r.content as { text: string }[]).map((c) => c.text).join('\n'), isError: !!r.isError }
    }
    beforeEach(async () => {
      mcp = await startMcpServer({ table: () => table, onActivity: () => undefined, onPromptHook: async () => null })
      client = new Client({ name: 'test', version: '0' })
      await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    })
    afterEach(async () => {
      await client.close()
      await mcp.close()
    })

    it('lists and shows tables, with problems and GM notes for the GM only', async () => {
      const l = await call('list_tables', { filter: 'road' })
      expect(l.text).toContain('road-encounters')
      expect(l.text).toContain('reveal roll')
      const s = await call('show_table', { table: 'road encounters' })
      expect(s.text).toContain('(GM: they are deserters)')
      expect((await call('list_tables')).text).toContain('GM ONLY')
    })

    it('rolls an encounter: the dice and table name are shown, the result stays with the GM', async () => {
      const r = await call('roll_table', { table: 'Road encounters' })
      expect(r.isError).toBe(false)
      expect(r.text).toMatch(/Road encounters \(1d4\): \d → \[1-4\] \d+ \(2d4\) bandits\. Roll on Bandit mood\. Bandit mood: Hungry and nervous\./)
      expect(r.text).toContain('GM notes: they are deserters')
      expect(r.text).toContain('The player saw the dice and the table name only')
      const st = table.view()
      // Only the first throw is public; the 2d4 and the linked table were thrown in secret.
      expect(st.rolls).toHaveLength(1)
      expect(st.rolls[0]).toMatchObject({ reason: 'Road encounters', result: 'the GM keeps the result' })
      const json = JSON.stringify(st)
      expect(json).not.toContain('bandits')
      expect(json).not.toContain('deserters')
      expect(st.log.map((x) => x.text).join('\n')).toContain('Road encounters: rolled')
      const secretLog = await readFile(path.join(dir, 'gm-secrets', 'tables.jsonl'), 'utf8')
      expect(secretLog).toContain('bandits')
    })

    it('rolls in full when asked, and in play_sequence between other steps', async () => {
      const r = await call('play_sequence', {
        steps: [
          { type: 'say', text: 'The road bends.' },
          { type: 'random_table', table: 'Road encounters', reveal: 'full' },
          { type: 'oracle', question: 'Are they asleep?', likelihood: 'unlikely' }
        ]
      })
      expect(r.isError).toBe(false)
      expect(r.text).toMatch(/2\. Road encounters/)
      expect(r.text).toMatch(/3\. Oracle: "Are they asleep\?" at Unlikely: (Yes|No)/)
      const st = table.view()
      expect(st.rolls.length).toBeGreaterThanOrEqual(4)
      expect(st.rolls.find((x) => x.reason === 'Road encounters')!.result).toMatch(/bandits/)
      expect(JSON.stringify(st)).not.toContain('deserters')
      const bad = await call('play_sequence', { steps: [{ type: 'random_table', table: 'nope' }] })
      expect(bad.isError).toBe(true)
      expect(bad.text).toContain('Nothing was played')
    })

    it('writes campaign tables and answers a waiting question', async () => {
      const w = await call('write_table', { file: 'millbrook rumours', markdown: '## Millbrook rumours\n| d4 | Rumour |\n|-|-|\n| 1-2 | The mill is haunted. (GM: false) |\n| 3 | Wolves. |' })
      expect(w.text).toContain('tables/millbrook rumours.md')
      expect(w.text).toContain('nothing on 4')
      expect((await call('show_table', { table: 'millbrook-rumours' })).text).toContain('The mill is haunted.')
      expect((await call('ask_oracle', { question: 'Is it raining?', likelihood: 'even', for_player: true })).text).toContain('no oracle question waiting')
      await playerAskOracle(table, 'Does the bridge hold?', 'gm')
      const a = await call('ask_oracle', { question: 'Does the bridge hold?', likelihood: 'likely', for_player: true })
      expect(a.text).toContain("the player's question")
      expect(table.view().oracleWait).toBeNull()
    })
  })
})
