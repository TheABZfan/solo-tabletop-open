import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { playerTurnMove } from '../../src/main/tableTurn'
import { EventLog } from '../../src/main/eventLog'
import { seededRng } from '../../src/main/dicePhysics'
import type { DiceThrow } from '../../src/shared/ipc'
import { tempCampaign } from './helpers'

let dir: string
let cleanup: () => Promise<void>
let table: Table

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir, { rng: seededRng(42) })
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

const cellOf = (id: string): string | undefined => table.scene?.tokens.find((t) => t.id === id)?.cell
const lines = async (file: string): Promise<unknown[]> =>
  (await readFile(path.join(dir, file), 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))

describe('permissions', () => {
  it('The player can move his own token, and the move is logged with its distance', async () => {
    await table.playerMove('hero', ['M10'])
    expect(cellOf('hero')).toBe('M10')
    expect(table.events.undelivered().map((e) => e.text)).toEqual(['The player moved Hero from J10 to M10 (15 ft).'])
  })

  it("The player can't move GM tokens or hidden tokens, whatever the window sends", async () => {
    await expect(table.playerMove('bandit-1', ['H7'])).rejects.toThrow(/isn't yours/)
    await expect(table.playerMove('Mira', ['K11'])).rejects.toThrow(/isn't yours/)
    await expect(table.playerMove('ogre', ['T5'])).rejects.toThrow(/isn't yours/)
    expect(cellOf('bandit-1')).toBe('H6')
    expect(table.events.undelivered()).toEqual([])
  })

  it('logs path moves with the full distance', async () => {
    await table.playerMove('hero', ['J8', 'M8', 'M5'])
    expect(table.events.undelivered()[0].text).toBe('The player moved Hero 40 ft along a path from J10 to M5 (via J8, M8).')
  })
})

describe("The player's turn", () => {
  it('counts the feet he walks, doubles them with a Dash, and starts again next turn', async () => {
    const left = (): number | undefined => table.view().combat.move?.left
    await table.initiativeStart([{ token: 'hero', init: 15 }, { token: 'bandit-1', init: 10 }])
    expect(left()).toBe(30)
    await table.playerMove('hero', ['M10'])
    expect(left()).toBe(15)
    await playerTurnMove(table, 'dash')
    expect(left()).toBe(45)
    await table.playerInitiative({ type: 'next' })
    // A foe's speed is the GM's to know.
    expect(table.view().combat.move).toBeUndefined()
    await table.playerInitiative({ type: 'next' })
    expect(left()).toBe(30)
  })
})

describe('what the window gets', () => {
  it('never includes hidden tokens or GM notes; shows HP only as the GM allows', () => {
    // never includes hidden tokens or GM notes
    {
      const v = table.view()
      const ids = v.scene!.tokens.map((t) => t.id)
      expect(ids).toContain('hero')
      expect(ids).not.toContain('captain')
      expect(ids).not.toContain('ogre')
      const text = JSON.stringify(v)
      expect(text).not.toContain('Waiting in the kitchen')
      expect(text).not.toContain('Half-elf scout')
      expect(text).not.toContain('locked')
      expect(text).not.toContain('Kitchen hearth')
    }

    // shows HP only as the GM allows
    {
      const tok = (id: string) => table.view().scene!.tokens.find((t) => t.id === id)!
      expect(tok('hero').hp).toEqual({ current: 28, max: 28 })
      expect(tok('mira').hp).toEqual({ current: 16, max: 16 })
      expect(tok('bandit-1').hp).toBeUndefined()
      expect(tok('bandit-1').bloodied).toBe(false)
    }
  })
})

describe('dice', () => {
  it("logs the player's rolls publicly, tells the GM, and emits a throw to animate", async () => {
    const throws: DiceThrow[] = []
    table.on('throw', (t) => throws.push(t))
    const [r] = await table.roll([{ formula: '1d20+5', reason: 'Stealth' }], 'player')
    expect(r.total).toBe(r.terms[0].dice[0].value + 5)
    expect(throws).toHaveLength(1)
    expect(throws[0].rollIds).toEqual([r.id])
    expect(throws[0].values).toEqual([r.terms[0].dice[0].value])
    expect(throws[0].segments[0].frames.length).toBeGreaterThan(5)
    const logged = (await lines('logs/dice.jsonl')) as { id: string; total: number }[]
    expect(logged.at(-1)).toMatchObject({ id: r.id, total: r.total })
    expect(table.events.undelivered()[0].text).toBe(`The player rolled 1d20+5 for Stealth: ${r.breakdown}.`)
    expect(table.view().rolls.map((x) => x.id)).toContain(r.id)
  })

  it('keeps secret GM rolls out of the window and the public log', async () => {
    const throws: DiceThrow[] = []
    table.on('throw', (t) => throws.push(t))
    const [r] = await table.roll([{ formula: '1d20+3', reason: 'Captain stealth' }], 'gm', true)
    expect(throws).toEqual([])
    expect(table.view().rolls.map((x) => x.id)).not.toContain(r.id)
    const secret = (await lines('gm-secrets/dice.jsonl')) as { id: string }[]
    expect(secret.map((x) => x.id)).toEqual([r.id])
    expect(table.events.undelivered()).toEqual([])
  })

  it("The player's rolls are never secret", async () => {
    const [r] = await table.roll([{ formula: 'd6' }], 'player', true)
    expect(r.secret).toBe(false)
  })
})

describe('initiative', () => {
  it('starts, sorts, rolls for missing values, and keeps hidden entries hidden', async () => {
    const throws: DiceThrow[] = []
    table.on('throw', (t) => throws.push(t))
    await table.initiativeStart([
      { token: 'hero', init: 15 },
      { token: 'bandit-1', bonus: 1 },
      { token: 'captain', bonus: 3 },
      { name: 'Mira', init: 20 }
    ])
    const c = table.combat.current!
    expect(c.active).toBe(true)
    expect(c.entries.map((e) => e.init)).toEqual([...c.entries.map((e) => e.init)].sort((a, b) => b - a))
    expect(c.entries.find((e) => e.name === 'Bandit Captain')?.hidden).toBe(true)
    // One public throw for the visible bandit; the captain's roll was secret.
    expect(throws).toHaveLength(1)
    expect(throws[0].dice).toHaveLength(1)
    const v = table.view().combat
    expect(v.entries.map((e) => e.name)).not.toContain('Bandit Captain')
    expect(v.entries).toHaveLength(3)
  })

  it('next turn wraps and counts rounds', async () => {
    await table.initiativeStart([
      { name: 'A', init: 3 },
      { name: 'B', init: 2 }
    ])
    await table.initiativeNext()
    expect(table.combat.current!.turn).toBe(1)
    await table.initiativeNext()
    expect(table.combat.current!).toMatchObject({ turn: 0, round: 2 })
    // Reinforcements join: the round and the turn go on, and nobody gets a second place.
    await table.initiativeNext()
    await table.initiativeStart([{ token: 'bandit-1', init: 9 }, { token: 'bandit-1', init: 5 }], true)
    const c = table.combat.current!
    expect([c.round, c.entries[c.turn].name, c.entries.map((e) => e.name)]).toEqual([2, 'B', ['Bandit', 'A', 'B']])
    // The last in the order leaves on its own turn: a new round begins.
    await table.initiativeSet('B', { remove: true })
    expect(table.combat.current!).toMatchObject({ turn: 0, round: 3 })
  })

  it("logs the player's Next turn and actions, and he can't see or change hidden entries", async () => {
    await table.initiativeStart([
      { name: 'Hero', init: 12 },
      { name: 'Shadow', init: 18, hidden: true },
      { name: 'Goblin', init: 10 }
    ])
    const view = table.view().combat
    expect(view.currentId).toBeNull() // the hidden Shadow is acting
    const hero = view.entries.find((e) => e.name === 'Hero')!
    await table.playerInitiative({ type: 'actions', id: hero.id, actions: 2 })
    await table.playerInitiative({ type: 'next' })
    expect(table.view().combat.currentId).toBe(hero.id)
    const shadow = table.combat.current!.entries.find((e) => e.name === 'Shadow')!
    await expect(table.playerInitiative({ type: 'actions', id: shadow.id, actions: 1 })).rejects.toThrow(/not in the initiative/)
    const evs = table.events.undelivered().map((e) => e.text)
    expect(evs[0]).toBe('The player marked Hero: 2 actions left.')
    // The GM also hears about whoever is next.
    expect(evs[1]).toMatch(/^The player pressed Next turn, ending Shadow's turn\. Now it's Hero's turn\./)
    expect(evs).toHaveLength(2)
  })
})

describe('scenes', () => {
  it('creates, lists and switches scenes', async () => {
    await table.createScene({
      schemaVersion: 1,
      id: 'cellar',
      name: 'Cellar',
      grid: { cols: 10, rows: 8, feet: 5 },
      map: [{ type: 'rect', from: 'B2', to: 'I7', kind: 'floor', fill: 'flagstone' }],
      tokens: []
    })
    expect(table.scene?.id).toBe('cellar')
    const campaign = JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8'))
    expect(campaign.currentScene).toBe('cellar')
    expect((await table.listScenes()).map((s) => s.id)).toEqual(['cellar', 'tavern', 'test', 'under-cellar'])
    await table.setScene('tavern')
    expect(table.scene?.id).toBe('tavern')
    await expect(table.setScene('nowhere')).rejects.toThrow(/no scene "nowhere".*cellar, tavern, test/)
  })

  it('refuses a bad recipe with the shape and field named', async () => {
    await expect(
      table.createScene({
        schemaVersion: 1,
        id: 'bad',
        name: 'Bad',
        grid: { cols: 5, rows: 5, feet: 5 },
        map: [{ type: 'rect', from: 'A1', to: 'F9' }],
        tokens: []
      })
    ).rejects.toThrow(/map shape #1 \(rect\).*off the map/)
  })

  it('describes the table for the GM, hidden things flagged', () => {
    const d = table.describe()
    expect(d).toContain('Bandit Captain (id captain) at Q5')
    expect(d).toContain('HIDDEN from the player')
    expect(d).toContain('Ogre (id ogre) at T2; GM-owned; large')
  })

  it('measures GM paths with the diagonal rule', async () => {
    expect(table.showPath(['A1', 'D4']).total).toBe(15)
    await table.setDiagonals('5-10-5')
    expect(table.showPath(['A1', 'D4']).total).toBe(20)
    expect(table.view().paths).toHaveLength(2)
  })
})

describe('event log', () => {
  it('delivers each event once, and remembers across restarts', async () => {
    const log = new EventLog(dir)
    await log.load()
    await log.append('move', 'one')
    await log.append('roll', 'two')
    const text = await log.takeForGm()
    expect(text).toContain('- one\n- two')
    expect(await log.takeForGm()).toBeNull()
    await log.append('move', 'three')
    const again = new EventLog(dir)
    await again.load()
    expect(again.undelivered().map((e) => e.text)).toEqual(['three'])
    expect(again.history(10).map((e) => e.seq)).toEqual([1, 2, 3])
  })

  it('trims old events to fit the limit and points to get_events', async () => {
    const log = new EventLog(dir)
    await log.load()
    for (let i = 0; i < 300; i++) await log.append('move', `The player moved Hero to square number ${i} (5 ft).`)
    const text = (await log.takeForGm())!
    expect(text.length).toBeLessThanOrEqual(9000)
    expect(text).toContain('number 299')
    expect(text).not.toContain('number 0 ')
    expect(text).toMatch(/older events not shown; call get_events with last=300/)
  })
})
