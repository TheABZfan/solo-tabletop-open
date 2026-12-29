import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import {
  POWERS_FILE,
  WorldHints,
  gmMarkNews,
  gmPowerSeen,
  gmQueueNews,
  gmWorldPowers,
  gmWorldTurn,
  gmWritePower,
  peekPowers,
  powerFactCards,
  readPowers
} from '../../src/main/powers'
import { FactHints, SpeechCheck } from '../../src/main/continuity'
import {
  PowersFileSchema,
  advanceWorld,
  currentSessionFrom,
  emptyPowers,
  paceStatus,
  placesNamedIn,
  powerCards,
  summaryLines,
  turnPeriods,
  type PowersFile
} from '../../src/shared/powers'
import { SYSTEMS, tempCampaign } from './helpers'

const dragon = {
  id: 'grandmother',
  name: 'The Grandmother of the Pass',
  aliases: ['Grandmother'],
  kind: 'bigger-fish' as const,
  scale: 'CR 24 ancient white dragon',
  summary: 'Watching the south from the high pass; lets the passes slip.',
  public: 'Herders leave a cow at the cairn each spring.',
  wants: 'To know who is tearing at the prayers again.',
  notices: 'Only if someone kills one of her young, or comes to the cairn.',
  places: ['Norrspine', 'Stark pass'],
  clock: { goal: 'drive her grandchildren out of the old lairs', size: 6, filled: 2, onFill: 'three young dragons come down into the valleys' }
}

function file(over: Partial<PowersFile> = {}): PowersFile {
  return PowersFileSchema.parse({ powers: [dragon, { ...dragon, id: 'company', name: 'The Grey Company', aliases: [], kind: 'rival', pace: 'fast', places: [], clock: { goal: 'win the League contract', size: 4, filled: 3, onFill: 'they take the coast road' } }], ...over })
}

describe('the world turn (pure)', () => {
  it('counts one roll per week since the last turn, at least one, at most six; fills clocks by pace and flags a full one; leaves dormant powers alone', () => {
    // counts one roll per week since the last turn, at least one, at most six
    expect(turnPeriods(null, 100)).toEqual({ periods: 1, longGap: false })
    expect(turnPeriods(100, 103)).toEqual({ periods: 1, longGap: false })
    expect(turnPeriods(100, 121)).toEqual({ periods: 3, longGap: false })
    expect(turnPeriods(100, 200)).toEqual({ periods: 6, longGap: true })

    // fills clocks by pace and flags a full one
    {
      const rolls = [4, 1, 3]
      const { next, result } = advanceWorld(file({ lastTurnDay: 86 }), 100, 12, () => rolls.shift() ?? 1)
      // Two weeks: the dragon (steady, 4+) rolls 4 and 1 → +1; the company (fast, 3+) rolls 3 → +1 and fills.
      expect(next.powers[0].clock?.filled).toBe(3)
      expect(next.powers[1].clock?.filled).toBe(4)
      expect(result.full).toEqual(['company'])
      expect(result.lines[1]).toMatch(/FULL: they take the coast road/)
      expect(next.lastTurnDay).toBe(100)
      expect(next.lastTurnSession).toBe(12)
      expect(next.turns).toHaveLength(1)
    }

    // leaves dormant powers alone
    {
      const f = file()
      f.powers[1].status = 'dormant'
      const { next, result } = advanceWorld(f, 10, null, () => 6)
      expect(next.powers[1].clock?.filled).toBe(3)
      expect(result.lines).toHaveLength(1)
    }
  })
})

describe('summary, cards, places and pace', () => {
  it('summarises in a line per active power (and 3 more)', () => {
    // summarises in a line per active power
    {
      const lines = summaryLines(file())
      expect(lines[0]).toBe('- The Grandmother of the Pass [grandmother] (bigger fish, CR 24 ancient white dragon): Watching the south from the high pass; lets the passes slip. Clock: drive her grandchildren out of the old lairs 2/6.')
    }

    // turns powers into Fixed-facts cards the hints and line check can use
    {
      const cards = powerCards(file())
      expect(cards[0].id).toBe('power-grandmother')
      expect(cards[0].body).toMatch(/^## Fixed facts\n- SECRET ROSTER/)
      const hints = new FactHints()
      const out = hints.forPrompt(cards, 'We ride for the cairn. Is the Grandmother still up there?', 's1')
      expect(out).toMatch(/The Grandmother of the Pass \(card power-grandmother\)/)
      expect(out).toMatch(/Would notice the party: Only if someone kills one of her young/)
      // Only the whole name or an alias: "the company" at home is not the Grey Company.
      expect(new FactHints().forPrompt(cards, 'Company drill at dawn. The Pass is closed.', 's2')).toBeNull()
      expect(new FactHints().forPrompt(cards, 'They say the Grey Company took the contract.', 's3')).toMatch(/The Grey Company \(card power-company\)/)
    }

    // finds places where a power is active
    expect(placesNamedIn(file(), 'We take the Stark pass at dawn.').map((h) => h.power.id)).toEqual(['grandmother'])
    expect(placesNamedIn(file(), 'the stark pass')).toEqual([])

    // knows the session from the digests and when the pace is overdue
    {
      expect(currentSessionFrom(['story-so-far', 'digest-s84', 'digest-s120', 'digest-s99'])).toBe(121)
      expect(currentSessionFrom(['quests'])).toBeNull()
      const f = file({ lastSignSession: 118 })
      f.powers[0].lastSeenSession = 117
      expect(paceStatus(f, 121)).toEqual({ sinceSign: 3, sinceOnscreen: 4, signOverdue: true, onscreenOverdue: true })
      expect(paceStatus({ ...f, lastSignSession: 121 }, 121).signOverdue).toBe(false)
    }
  })
})

describe('WorldHints', () => {
  it('gives the roster once at the start, then only what is new; says once when there is no roster', () => {
    // gives the roster once at the start, then only what is new
    {
      const h = new WorldHints()
      const f = file({ lastTurnDay: 90, lastTurnSession: 11, news: [{ id: 'skull', text: 'A dragon skull on twelve wagons passed Millfeld.', power: 'company', arrivesDay: 99, where: 'Millfeld' }] as never })
      const first = h.forPrompt(f, { sessionId: 'a', text: 'hello', today: 100, session: 12 })!
      expect(first).toMatch(/^Living world \(secret roster; never shown to the player\):/)
      expect(first).toMatch(/Turn the world before play: world_turn/)
      expect(first).toMatch(/News due now[\s\S]*\[skull\]/)
      // The next prompt: nothing new.
      expect(h.forPrompt(f, { sessionId: 'a', text: 'I nod.', today: 100, session: 12 })).toBeNull()
      // A place is named.
      expect(h.forPrompt(f, { sessionId: 'a', text: 'We head up the Stark pass.', today: 100, session: 12 })).toMatch(/^Stark pass: The Grandmother of the Pass is active there/)
      // Days pass.
      expect(h.forPrompt(f, { sessionId: 'a', text: 'We wait a fortnight.', today: 114, session: 12 })).toMatch(/24 days since the world last turned/)
    }

    // says once when there is no roster
    {
      const h = new WorldHints()
      expect(h.forPrompt(null, { sessionId: 'a', text: '', today: 1, session: null })).toMatch(/no roster/)
      expect(h.forPrompt(null, { sessionId: 'a', text: '', today: 1, session: null })).toBeNull()
    }
  })
})

describe('the tools on a campaign', () => {
  let table: Table
  let cleanup: () => Promise<void>

  beforeEach(async () => {
    const c = await tempCampaign()
    cleanup = c.cleanup
    table = await Table.open(c.dir, { systemsDir: SYSTEMS })
    await table.campaign.update((cur) => ({ next: { ...cur, day: 100 }, result: null }))
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('builds a roster, turns the world, queues and marks news', async () => {
    expect(await gmWorldPowers(table, {})).toMatch(/no living-world roster yet/)
    const added = await gmWritePower(table, { id: 'grandmother', name: dragon.name, kind: 'bigger-fish', scale: dragon.scale, summary: dragon.summary, clock: { goal: 'watch the south', size: 6 } })
    expect(added).toMatch(/^Added The Grandmother of the Pass \[grandmother\]\./)
    expect(added).toMatch(/Write `notices`/)
    expect(await gmWritePower(table, { id: 'grandmother', notices: dragon.notices, add_deed: 'Turned back a legion in the Year of Wings.' })).toMatch(/^Updated/)
    await expect(gmWritePower(table, { id: 'nobody', summary: 'x' })).rejects.toThrow(/needs name, kind, scale and summary/)

    const turn = await gmWorldTurn(table, {})
    expect(turn).toMatch(/^The world turns \(1 week, to day 100; secret/)
    await expect(gmWorldTurn(table, {})).rejects.toThrow(/already turned today/)

    const q = await gmQueueNews(table, { text: 'Herders say the cairn cow was left untouched.', power: 'grandmother', in_days: 3, where: 'Stark' })
    expect(q).toMatch(/Queued \[herders-say-the-cairn-cow\]: reaches the party on day 103 at Stark/)
    await expect(gmQueueNews(table, { text: 'x y', power: 'ghost' })).rejects.toThrow(/No power "ghost"/)
    expect(await gmMarkNews(table, { id: 'herders-say-the-cairn-cow', status: 'told' })).toMatch(/^Marked told/)
    expect(await gmPowerSeen(table, { id: 'grandmother', what: 'Flew over the column at dusk; the horses bolted.' })).toMatch(/^Noted/)

    const saved = JSON.parse(await readFile(path.join(table.dir, POWERS_FILE), 'utf8')) as PowersFile
    expect(saved.powers[0].deeds).toEqual(['Turned back a legion in the Year of Wings.', 'Flew over the column at dusk; the horses bolted.'])
    expect(saved.lastSignDay).toBe(100)
    expect(saved.news[0].status).toBe('told')
    expect(await gmWorldPowers(table, { id: 'grandmother' })).toMatch(/Would notice the party: Only if someone kills/)
    expect((await powerFactCards(table.dir))[0].id).toBe('power-grandmother')
  })

  it('a new clock goal starts empty, and a broken file is reported, not hidden', async () => {
    await gmWritePower(table, { id: 'gg', name: 'Gg', kind: 'threat', scale: 'CR 20', summary: 'ss', clock: { goal: 'aa', size: 4, filled: 3 } })
    await gmWritePower(table, { id: 'gg', clock: { goal: 'bb' } })
    expect((await readPowers(table.dir))!.powers[0].clock).toMatchObject({ goal: 'bb', size: 4, filled: 0 })
    const { writeFile } = await import('node:fs/promises')
    await writeFile(path.join(table.dir, POWERS_FILE), '{ nope')
    await expect(readPowers(table.dir)).rejects.toThrow(/not valid JSON/)
    expect(await peekPowers(table.dir)).toBeNull()
  })

  it('the line check holds a line that names a power the GM has not checked', async () => {
    await gmWritePower(table, { id: 'grandmother', name: dragon.name, aliases: ['Grandmother'], kind: 'bigger-fish', scale: dragon.scale, summary: dragon.summary, notices: dragon.notices })
    const hints = new FactHints()
    const check = new SpeechCheck(hints)
    const held = await check.check([{ text: 'The herder spits. "The Grandmother keeps the pass, same as always."' }], {
      cards: [...table.notes.cards(), ...(await powerFactCards(table.dir))],
      avoid: [],
      recall: async () => ''
    })
    expect(held).toMatch(/The Grandmother of the Pass \(card power-grandmother\), Fixed facts:/)
  })
})

describe('the empty roster', () => {
  it('parses an empty file', () => {
    expect(emptyPowers()).toMatchObject({ version: 1, powers: [], news: [], lastTurnDay: null })
  })
})
