import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStep, StepSchema, type Step } from '../../src/main/steps'
import { playerSheetAction } from '../../src/main/sheetActions'
import { statusList } from '../../src/main/tableStatuses'
import { sceneAuras } from '../../src/main/tableAuras'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import {
  STATUS_PRESETS,
  StatusSchema,
  concentrationDc,
  endsWithFight,
  freeTarget,
  turnBoundary,
  whoKey,
  type Status,
  type Who
} from '../../src/shared/statuses'
import { SYSTEMS, tempCampaign, waitFor } from './helpers'

// ------------------------------------------------------------------ the engine (pure)

const who = (name: string): Who => ({ token: name.toLowerCase(), name })
const st = (o: Partial<Status> & { id: string }): Status => StatusSchema.parse({ name: o.id, ...o })
const ctx = (now: string, fight: string[] = ['mage', 'goblin', 'hero'], newRound = false) => ({
  who: who(now),
  newRound,
  inFight: (w: Who) => fight.includes(w.name.toLowerCase()),
  isNow: (w: Who) => w.name.toLowerCase() === now.toLowerCase()
})

describe('status bookkeeping', () => {
  it("rounds count down at the start of the caster's turn and run out (and 3 more)", () => {
    // rounds count down at the start of the caster's turn and run out
    {
      let list = [st({ id: 'bless', caster: who('Mage'), targets: [{ ...who('Hero'), added: [] }], rounds: 2 })]
      let r = turnBoundary(list, 'start', ctx('Goblin'))
      expect(r.list[0].rounds).toBe(2)
      r = turnBoundary(r.list, 'start', ctx('Mage'))
      expect(r.list[0].rounds).toBe(1)
      expect(r.actions).toEqual([])
      r = turnBoundary(r.list, 'start', ctx('Mage'))
      expect(r.actions).toEqual([{ kind: 'expired', id: 'bless' }])
      // A caster outside the fight: each new round counts instead.
      list = [st({ id: 'x', caster: who('Ghost'), rounds: 3 })]
      expect(turnBoundary(list, 'start', ctx('Goblin', undefined, true)).list[0].rounds).toBe(2)
      expect(turnBoundary(list, 'start', ctx('Goblin', undefined, false)).list[0].rounds).toBe(3)
    }

    // saves come at the right end of the target's turn; short endings wait their turn
    {
      const hold = st({ id: 'hold', caster: who('Mage'), targets: [{ ...who('Goblin'), added: ['Paralyzed'] }], conditions: ['Paralyzed'], save: { ability: 'wis', dc: 13, when: 'end', ends: 'target' } })
      expect(turnBoundary([hold], 'start', ctx('Goblin')).actions).toEqual([])
      expect(turnBoundary([hold], 'end', ctx('Goblin')).actions).toEqual([{ kind: 'save', id: 'hold', target: 't:goblin' }])
      // "Until the end of your next turn", cast on your own turn: this turn's end passes first.
      const dodge = st({ id: 'dodge', caster: who('Hero'), targets: [{ ...who('Hero'), added: [] }], until: 'end_of_caster_turn', skip: 1 })
      let r = turnBoundary([dodge], 'end', ctx('Hero'))
      expect(r.actions).toEqual([])
      r = turnBoundary(r.list, 'end', ctx('Hero'))
      expect(r.actions[0]).toMatchObject({ kind: 'end', id: 'dodge' })
      const stun = st({ id: 'stun', caster: who('Hero'), targets: [{ ...who('Goblin'), added: ['Stunned'] }], until: 'start_of_caster_turn' })
      expect(turnBoundary([stun], 'start', ctx('Hero')).actions[0]).toMatchObject({ kind: 'end', id: 'stun' })
    }

    // a condition two statuses give stays until both are gone
    {
      const a = st({ id: 'a', targets: [{ ...who('Goblin'), added: ['Frightened'] }], conditions: ['Frightened'] })
      const b = st({ id: 'b', targets: [{ ...who('Goblin'), added: [] }], conditions: ['Frightened'] })
      const r1 = freeTarget([a, b], 'a', 't:goblin')
      expect(r1.remove).toEqual([])
      expect(r1.list.find((x) => x.id === 'b')!.targets[0].added).toEqual(['Frightened'])
      const r2 = freeTarget(r1.list, 'b', 't:goblin')
      expect(r2.remove).toEqual(['Frightened'])
      expect(whoKey(who('Goblin'))).toBe('t:goblin')
    }

    // concentration DCs, fight-length statuses and presets
    expect(concentrationDc(-7)).toBe(10)
    expect(concentrationDc(-44)).toBe(22)
    expect(concentrationDc(-200)).toBe(30)
    expect(endsWithFight([st({ id: 'b', rounds: 10 }), st({ id: 'm', rounds: 4800 }), st({ id: 's', until: 'end_of_target_turn' })]).map((x) => x.id)).toEqual(['b', 's'])
    for (const [id, p] of Object.entries(STATUS_PRESETS)) expect(() => StatusSchema.parse({ id, ...p, save: p.save ? { dc: 10, ...p.save } : undefined }), id).not.toThrow()
  })
})

// ------------------------------------------------------------------ on the table

function fakeWindow() {
  const shown: StageCue[] = []
  let table: Table | null = null
  const presenter: Presenter = {
    visible: () => true,
    show: (cue) => {
      shown.push(cue)
      setTimeout(() => table?.stage.ack(cue.id), 2)
    }
  }
  return { shown, presenter, attach: (t: Table) => (table = t) }
}

let cleanup: () => Promise<void>
let table: Table

const play = (step: Step): Promise<string> => {
  const s = StepSchema.parse(step)
  checkStep(table, s)
  return table.stage.single((id) => runStep(table, s, id))
}
const conds = (id: string) => table.scene!.tokens.find((t) => t.id === id)!.conditions
const statuses = () => statusList(table).map((s) => s.id)
const fight = () =>
  table.initiativeStart([
    { token: 'mira', init: 20 },
    { token: 'bandit-1', init: 15 },
    { token: 'hero', init: 10 }
  ])

beforeEach(async () => {
  let dir: string
  ;({ dir, cleanup } = await tempCampaign())
  const win = fakeWindow()
  table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 } })
  win.attach(table)
  table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 2))
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('statuses on the table', () => {
  it('Hold Person paralyses, the app rolls the save each turn, and a success frees the target', async () => {
    await fight()
    const r = await play({ type: 'status', preset: 'hold-person', caster: 'Mira', targets: [{ target: 'Bandit', save_bonus: 0 }], save: { ability: 'wis', dc: 40 } } as Step)
    expect(r).toMatch(/Added Hold Person \(id hold-person\) on Bandit: Paralyzed/)
    expect(conds('bandit-1')).toContain('Paralyzed')
    expect(table.sheets.find('mira')!.concentration).toBe('Hold Person')
    // Mira's turn ends, then the Bandit's: its save (DC 40) fails.
    await play({ type: 'next_turn' } as Step)
    const end = await play({ type: 'next_turn' } as Step)
    expect(end).toMatch(/Bandit rolled \d+ on the Wisdom save against Hold Person \(DC 40\): failed/)
    expect(conds('bandit-1')).toContain('Paralyzed')
    expect(table.log.recent(20).some((l) => /Bandit: Wisdom save against Hold Person/.test(l.text))).toBe(true)
    // An easy save next time: it shakes it off, and Mira stops concentrating.
    const { updateStatus } = await import('../../src/main/tableStatuses')
    await table.stage.single(async () => ({ result: await updateStatus(table, { id: 'hold-person', save_dc: 1 }), secret: true }))
    await play({ type: 'next_turn' } as Step) // the Hero's turn ends, Mira's starts (a round counts down)
    await play({ type: 'next_turn' } as Step) // Mira's ends, the Bandit's starts
    const free = await play({ type: 'next_turn' } as Step) // the Bandit's ends: its save
    expect(free).toMatch(/success/)
    expect(conds('bandit-1')).not.toContain('Paralyzed')
    expect(statuses()).not.toContain('hold-person')
    expect(table.sheets.find('mira')!.concentration ?? null).toBeNull()
  })

  it('Bless counts down on the caster\'s turn and ends by itself', async () => {
    await fight()
    await play({ type: 'status', preset: 'bless', caster: 'Mira', targets: ['Hero', 'Mira'], rounds: 1 } as Step)
    expect(table.view().combat.entries.find((e) => e.name === 'Hero')!.statuses![0]).toMatchObject({ name: 'Bless', rounds: 1 })
    expect(table.view().combat.entries.find((e) => e.name === 'Mira')!.statuses!.some((c) => c.concentration)).toBe(true)
    for (let i = 0; i < 3; i++) await play({ type: 'next_turn' } as Step)
    expect(statuses()).toEqual([])
    expect(table.log.recent(20).map((l) => l.text)).toContain('Bless ends.')
  })

  it('damage makes a concentrating creature save; 0 HP breaks it and ends its aura', async () => {
    await fight()
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, hp: { current: 100, max: 100 } }))
    await play({ type: 'status', preset: 'spirit-guardians', caster: 'Bandit', con_save: -5 } as Step)
    expect(sceneAuras(table.scene).map((a) => a.id)).toContain('spirit-guardians')
    // 50 damage: DC 25, and the most it can roll is 15.
    const hit = await play({ type: 'hp', token: 'Bandit', change: -50 } as Step)
    expect(hit).toMatch(/Bandit rolled -?\d+ for concentration \(DC 25\): failed/)
    expect(statuses()).toEqual([])
    expect(sceneAuras(table.scene)).toHaveLength(0)

    await play({ type: 'status', preset: 'bless', caster: 'Mira', targets: ['Hero'] } as Step)
    const down = await play({ type: 'hp', token: 'Mira', change: -40 } as Step)
    expect(down).toMatch(/drops to 0 HP and loses concentration on Bless/)
    expect(statuses()).toEqual([])
  })

  it('Incapacitated breaks concentration; two sources of Frightened both have to end', async () => {
    await play({ type: 'status', name: 'Hex', caster: 'Bandit', targets: ['Hero'], concentration: true } as Step)
    await play({ type: 'status', name: 'Roar', targets: ['Bandit 2'], conditions: ['Frightened'] } as Step)
    await play({ type: 'status', name: 'Howl', targets: ['Bandit 2'], conditions: ['Frightened'] } as Step)
    const r = await play({ type: 'condition', token: 'Bandit', add: ['Stunned'] } as Step)
    expect(r).toMatch(/loses concentration on Hex/)
    expect(statuses()).not.toContain('hex')
    await play({ type: 'end_status', id: 'roar' } as Step)
    expect(conds('bandit-2')).toContain('Frightened')
    await play({ type: 'end_status', id: 'Howl' } as Step)
    expect(conds('bandit-2')).not.toContain('Frightened')
  })

  it('a condition with a duration becomes a status; ending the fight ends the short ones', async () => {
    await fight()
    await play({ type: 'condition', token: 'Bandit 2', add: ['Poisoned'], rounds: 3, source: 'Mira' } as Step)
    expect(statusList(table).find((s) => s.name === 'Poisoned')).toMatchObject({ rounds: 3, conditions: ['Poisoned'] })
    await play({ type: 'status', preset: 'mage-armor', targets: ['Hero'] } as Step)
    await table.initiativeEnd()
    const { statusesAfterFight } = await import('../../src/main/tableStatuses')
    const lines = await table.stage.single(async () => ({ result: (await statusesAfterFight(table)).join(' '), secret: true }))
    expect(lines).toMatch(/Poisoned ended \(the fight is over\)/)
    expect(lines).toMatch(/Still running: Mage Armor/)
    expect(conds('bandit-2')).not.toContain('Poisoned')
  })

  it('The player rolls his own repeating save from his sheet', async () => {
    await table.initiativeStart([
      { token: 'hero', init: 20 },
      { token: 'bandit-1', init: 10 }
    ])
    await play({ type: 'status', name: 'Frightened', caster: 'Bandit', targets: ['Hero'], conditions: ['Frightened'], save: { ability: 'wis', dc: 1 } } as Step)
    expect(table.sheets.find('hero')!.conditions).toContain('Frightened')
    const r = await play({ type: 'next_turn' } as Step)
    expect(r).toMatch(/the player has a button/)
    expect(table.sheetsView().sheets.find((s) => s.id === 'hero')!.statusSave).toMatchObject({ ability: 'wis', dc: 1, name: 'Frightened' })
    expect(await playerSheetAction(table, 'hero', { type: 'statusSave' })).toEqual({ ok: true })
    await waitFor(() => !table.sheets.find('hero')!.conditions.includes('Frightened'))
    expect(table.sheetsView().sheets.find((s) => s.id === 'hero')!.statusSave).toBeUndefined()
    await waitFor(() => /success/.test(table.events.history(5).map((e) => e.text).join('\n')))
  })

  it('The player ends his own concentration spell, not the GM\'s; refuses a save the app can\'t roll', async () => {
    await play({ type: 'status', preset: 'bless', caster: 'Hero', targets: ['Mira'] } as Step)
    await play({ type: 'status', preset: 'bane', caster: 'Mira', targets: ['Bandit'] } as Step)
    await expect(table.playerEndStatus('bane')).rejects.toThrow(/isn't yours/)
    await table.playerEndStatus('bless')
    expect(statuses()).toEqual(['bane'])
    expect(() => checkStep(table, StepSchema.parse({ type: 'status', preset: 'hold-person', caster: 'Mira', targets: ['Bandit 2'], save: { ability: 'wis', dc: 12 } }))).toThrow(/save_bonus/)
  })
})
