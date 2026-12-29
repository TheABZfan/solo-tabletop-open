import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Stage, type Presenter } from '../../src/main/stage'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { StepSchema, checkStep, runStep, stepOnMap, type Step } from '../../src/main/steps'
import { cueDuration, cueMs, readingMs, type StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { tempCampaign, waitFor } from './helpers'

/** A fake window: records cues and answers each one after `delay` ms (or never, if manual). */
function fakeWindow(opts: { delay?: number; manual?: boolean; visible?: () => boolean } = {}) {
  const shown: StageCue[] = []
  const events: string[] = []
  let stage: Stage | null = null
  const presenter: Presenter = {
    visible: opts.visible ?? (() => true),
    show: (cue) => {
      shown.push(cue)
      events.push(`start:${cue.kind}`)
      if (!opts.manual) {
        setTimeout(() => {
          events.push(`end:${cue.kind}`)
          stage?.ack(cue.id)
        }, opts.delay ?? 20)
      }
    }
  }
  return { shown, events, presenter, attach: (s: Stage) => (stage = s) }
}

describe('stage queue', () => {
  it('plays steps strictly one after another, each waiting for the window', async () => {
    const w = fakeWindow({ delay: 30 })
    const logged: string[] = []
    const stage = new Stage(async (_k, t) => void logged.push(t), { presenter: w.presenter, gapMs: 5 })
    w.attach(stage)
    const order: string[] = []
    const step = (n: number) => () =>
      stage.step(async () => {
        order.push(`apply${n}`)
        w.events.push(`apply${n}`)
        return { result: n, log: { kind: 'say', text: `line ${n}` }, cue: { kind: 'say', text: `line ${n}` } }
      })
    // Two callers at once: the second section waits for the whole first one.
    const a = stage.section(async () => {
      await step(1)()
      await step(2)()
    })
    const b = stage.single(async () => {
      w.events.push('apply3')
      return { result: 3, log: { kind: 'say', text: 'line 3' }, cue: { kind: 'say', text: 'line 3' } }
    })
    await Promise.all([a, b])
    expect(w.events).toEqual(['apply1', 'start:say', 'end:say', 'apply2', 'start:say', 'end:say', 'apply3', 'start:say', 'end:say'])
    expect(logged).toEqual(['line 1', 'line 2', 'line 3'])
    expect(stage.busy).toBe(false)
  })

  it('gives up on a window that never answers, so the GM is never stuck', async () => {
    const w = fakeWindow({ manual: true })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0, timeoutFactor: 0.01 })
    const t0 = Date.now()
    await stage.single(async () => ({ result: 1, cue: { kind: 'turn', name: 'X', round: 1 } }))
    expect(Date.now() - t0).toBeLessThan(4000)
    expect(w.shown).toHaveLength(1)
  })

  it('pause holds the next step, resume continues', async () => {
    const w = fakeWindow({ delay: 10 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    const applied: number[] = []
    const run = stage.section(async () => {
      for (const n of [1, 2]) {
        await stage.step(async () => {
          applied.push(n)
          if (n === 1) stage.control({ type: 'pause' })
          return { result: n, log: { kind: 'say', text: String(n) }, cue: { kind: 'say', text: String(n) } }
        })
      }
    })
    await new Promise((r) => setTimeout(r, 150))
    expect(applied).toEqual([1])
    expect(stage.state()).toMatchObject({ busy: true, paused: true })
    stage.control({ type: 'resume' })
    await run
    expect(applied).toEqual([1, 2])
  })

  it('skip finishes the rest at once, without waiting for the window', async () => {
    const w = fakeWindow({ manual: true })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 1000 })
    const run = stage.section(async () => {
      for (let n = 0; n < 5; n++) {
        await stage.step(async () => ({ result: n, log: { kind: 'say', text: String(n) }, cue: { kind: 'say', text: String(n) } }))
      }
    })
    await waitFor(() => w.shown.length === 1)
    stage.control({ type: 'skip' })
    await run
    expect(w.shown).toHaveLength(1)
    expect(stage.state()).toMatchObject({ busy: false, skipping: false })
  })

  it('a step joined to the next has no pause after it', async () => {
    const w = fakeWindow({ delay: 1 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 60_000 })
    w.attach(stage)
    const run = stage.section(async () => {
      for (const join of ['fade', undefined, undefined] as const) await stage.step(async () => ({ result: 1, cue: { kind: 'turn', name: 'X', round: 1 } }), { join })
    })
    await waitFor(() => w.shown.length === 2)
    stage.control({ type: 'skip' })
    await run
    expect(w.shown).toHaveLength(2)
  })

  it('secret steps take no time and say nothing', async () => {
    const w = fakeWindow({ manual: true })
    const logged: string[] = []
    const stage = new Stage(async (_k, t) => void logged.push(t), { presenter: w.presenter, gapMs: 5000 })
    let sawBusy = false
    stage.on('change', () => (sawBusy ||= stage.busy))
    const t0 = Date.now()
    await stage.single(async () => ({ result: 1, secret: true, log: { kind: 'move', text: 'hidden' }, cue: { kind: 'say', text: 'x' } }))
    expect(Date.now() - t0).toBeLessThan(200)
    expect(w.shown).toHaveLength(0)
    expect(logged).toHaveLength(0)
    expect(sawBusy).toBe(false)
  })

  it('does not wait when the window is minimised', async () => {
    const w = fakeWindow({ manual: true, visible: () => false })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 5000 })
    const t0 = Date.now()
    await stage.single(async () => ({ result: 1, log: { kind: 'say', text: 'a' }, cue: { kind: 'say', text: 'a' } }))
    expect(Date.now() - t0).toBeLessThan(200)
    expect(w.shown).toHaveLength(0)
  })

  it('slow and fast change the pause between steps', async () => {
    const timeFor = async (speed: 'slow' | 'fast'): Promise<number> => {
      const w = fakeWindow({ delay: 0 })
      const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 100 })
      w.attach(stage)
      stage.control({ type: 'speed', speed })
      const t0 = Date.now()
      await stage.single(async () => ({ result: 1, log: { kind: 'say', text: 'a' }, cue: { kind: 'say', text: 'a' } }))
      return Date.now() - t0
    }
    expect(await timeFor('slow')).toBeGreaterThan(await timeFor('fast'))
  })

  it('narration is timed by reading speed, with no cap for long paragraphs', () => {
    const para = Array.from({ length: 70 }, () => 'word').join(' ')
    expect(readingMs(para, 'slow')).toBe(1200 + 28000)
    expect(readingMs(para, 'normal')).toBe(1200 + 20000)
    expect(readingMs(para, 'fast')).toBe(1200 + 14000)
    expect(readingMs('Hi.', 'slow')).toBeLessThan(2000)
    expect(cueMs({ kind: 'say', text: para }, 'slow')).toBeGreaterThan(9000)
    // Other steps still use the pace factor.
    expect(cueMs({ kind: 'hp', tokenId: 'x', change: -1 }, 'fast')).toBeLessThan(cueMs({ kind: 'hp', tokenId: 'x', change: -1 }, 'slow'))
  })

  it('on the "click" pace a narration line waits for the player, then the sequence goes on', async () => {
    const w = fakeWindow({ manual: true })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0, timeoutFactor: 0.001 })
    w.attach(stage)
    stage.control({ type: 'speed', speed: 'click' })
    let finished = false
    const run = stage
      .single(async () => ({ result: 1, log: { kind: 'say', text: 'a' }, cue: { kind: 'say', text: 'a' } }))
      .then(() => (finished = true))
    await new Promise((r) => setTimeout(r, 150))
    // A normal cue would have timed out by now; the narration line is still waiting.
    expect(finished).toBe(false)
    stage.ack(w.shown[0].id)
    await run
    expect(finished).toBe(true)
  })

  it('skip releases a narration line waiting for Continue', async () => {
    const w = fakeWindow({ manual: true })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    stage.control({ type: 'speed', speed: 'click' })
    const run = stage.single(async () => ({ result: 1, log: { kind: 'say', text: 'a' }, cue: { kind: 'say', text: 'a' } }))
    await waitFor(() => w.shown.length === 1)
    stage.control({ type: 'skip' })
    await run
    expect(stage.state()).toMatchObject({ busy: false, speed: 'click' })
  })
})

describe('holding the GM turn while the player is away from the Table tab', () => {
  const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

  it('a battlemap step waits, before it happens, until the player is back, then plays with its cue', async () => {
    const w = fakeWindow({ delay: 5 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    const changes: boolean[] = []
    stage.on('change', () => changes.push(stage.state().held))
    stage.setAway(true)
    let applied = false
    const run = stage.single(async () => {
      applied = true
      return { result: 'moved', log: { kind: 'move', text: 'Bandit moves' }, cue: { kind: 'turn', name: 'Bandit', round: 1 } }
    })
    await waitFor(() => stage.held)
    await sleep(60)
    // Nothing has happened yet: the file isn't changed and the window has been sent nothing.
    expect(applied).toBe(false)
    expect(w.shown).toHaveLength(0)
    expect(stage.state()).toMatchObject({ held: true, busy: true })
    stage.setAway(false)
    expect(await run).toBe('moved')
    expect(applied).toBe(true)
    expect(w.shown.map((c) => c.kind)).toEqual(['turn'])
    expect(stage.state()).toMatchObject({ held: false, busy: false })
    expect(changes).toContain(true)
  })

  it('narration and other steps that show on any tab play while the player is away', async () => {
    const w = fakeWindow({ delay: 5 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    stage.setAway(true)
    const said = await stage.single(async () => ({ result: 'said', log: { kind: 'say', text: 'Hello' }, cue: { kind: 'say', text: 'Hello' } }), { map: false })
    expect(said).toBe('said')
    expect(w.shown.map((c) => c.kind)).toEqual(['say'])
    // A section of the player's own (his spell from the sheet) never waits either.
    expect(await stage.section(() => stage.step(async () => ({ result: 'cast', cue: { kind: 'turn', name: 'X', round: 1 } })), 0, { anyTab: true })).toBe('cast')
    expect(stage.held).toBe(false)
  })

  it('a sequence plays up to the first battlemap step, holds there, and resumes with the rest', async () => {
    const w = fakeWindow({ delay: 5 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    const run = stage.section(async () => {
      await stage.step(async () => ({ result: 1, cue: { kind: 'say', text: 'The bandit snarls.' } }), { map: false })
      // The player clicks over to his sheet.
      stage.setAway(true)
      await stage.step(async () => ({ result: 2, cue: { kind: 'turn', name: 'Bandit', round: 1 } }))
      await stage.step(async () => ({ result: 3, cue: { kind: 'say', text: 'It swings.' } }), { map: false })
    }, 3)
    await waitFor(() => stage.held)
    expect(w.shown.map((c) => c.kind)).toEqual(['say'])
    expect(stage.state().done).toBe(1)
    stage.setAway(false)
    await run
    expect(w.shown.map((c) => c.kind)).toEqual(['say', 'turn', 'say'])
  })

  it('waits as long as it takes (no timeout), even with a short cue timeout', async () => {
    const w = fakeWindow({ delay: 5 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0, timeoutFactor: 0.001 })
    w.attach(stage)
    stage.setAway(true)
    let done = false
    const run = stage.single(async () => ({ result: 1, cue: { kind: 'turn', name: 'X', round: 1 } })).then(() => (done = true))
    await sleep(300)
    expect(done).toBe(false)
    stage.setAway(false)
    await run
    expect(done).toBe(true)
  })

  it('Skip still ends the wait: the step happens at once without a cue', async () => {
    const w = fakeWindow({ delay: 5 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    stage.setAway(true)
    const applied: number[] = []
    const run = stage.section(async () => {
      for (const n of [1, 2]) await stage.step(async () => (applied.push(n), { result: n, cue: { kind: 'turn', name: 'X', round: n } }))
    }, 2)
    await waitFor(() => stage.held)
    expect(stage.state().busy).toBe(true)
    stage.control({ type: 'skip' })
    await run
    expect(applied).toEqual([1, 2])
    expect(w.shown).toHaveLength(0)
    expect(stage.state()).toMatchObject({ held: false, busy: false, skipping: false })
  })

  it('a pause made while held is still honoured when the player comes back', async () => {
    const w = fakeWindow({ delay: 5 })
    const stage = new Stage(async () => undefined, { presenter: w.presenter, gapMs: 0 })
    w.attach(stage)
    stage.setAway(true)
    let applied = false
    const run = stage.single(async () => ((applied = true), { result: 1, cue: { kind: 'turn', name: 'X', round: 1 } }))
    await waitFor(() => stage.held)
    stage.control({ type: 'pause' })
    stage.setAway(false)
    await sleep(50)
    expect(applied).toBe(false)
    stage.control({ type: 'resume' })
    await run
    expect(applied).toBe(true)
  })
})

// ---------------------------------------------------------------- steps on a real table

let dir: string
let cleanup: () => Promise<void>
let table: Table
let win: ReturnType<typeof fakeWindow>

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  win = fakeWindow({ delay: 5 })
  table = await Table.open(dir, { rng: seededRng(3), stage: { presenter: win.presenter, gapMs: 0 } })
  win.attach(table.stage)
  // The "window" also answers dice throws once they have landed.
  table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 5))
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

const tableLog = async (): Promise<string[]> =>
  (await readFile(path.join(dir, 'logs', 'table-log.jsonl'), 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l).text)

async function play(steps: Step[]): Promise<string[]> {
  const out: string[] = []
  for (const s of steps) checkStep(table, StepSchema.parse(s))
  await table.stage.section(async () => {
    for (const s of steps) out.push(await table.stage.step((id) => runStep(table, s, id)))
  })
  return out
}

describe('steps', () => {
  it('knows which steps wait for the player to be on the Table tab (and 2 more)', () => {
    // knows which steps wait for the player to be on the Table tab
    {
      const on = (st: unknown): boolean => stepOnMap(StepSchema.parse(st))
      expect(on({ type: 'move', token: 'hero', to: 'B2' })).toBe(true)
      expect(on({ type: 'effect', preset: 'fire-bolt', from: 'hero', to: 'B2' })).toBe(true)
      expect(on({ type: 'next_turn' })).toBe(true)
      expect(on({ type: 'hp', token: 'hero', change: -3 })).toBe(true)
      expect(on({ type: 'say', text: 'Hi' })).toBe(false)
      expect(on({ type: 'roll', formula: '1d20' })).toBe(false)
      expect(on({ type: 'sound', sound: 'door-open' })).toBe(false)
      expect(on({ type: 'hp', sheet: 'mira', change: -3 })).toBe(false)
    }

    // a move lasts as long as the walk, however few waypoints it has
    {
      const short = cueDuration({ kind: 'move', tokenId: 'a', path: ['A1', 'B1'] })
      const long = cueDuration({ kind: 'move', tokenId: 'a', path: ['A1', 'A21'] })
      expect(short).toBe(300 + 220)
      expect(long).toBe(300 + 20 * 200)
      expect(cueDuration({ kind: 'moves', moves: [{ tokenId: 'a', path: ['A1', 'B1'] }, { tokenId: 'b', path: ['A1', 'A21'] }] })).toBe(long)
    }

    // a bad step is refused before anything plays
    expect(() => checkStep(table, { type: 'move', token: 'nobody', to: 'A1' })).toThrow(/no token called "nobody"/)
    expect(() => checkStep(table, { type: 'move', token: 'Bandit', to: 'ZZ99' })).toThrow()
    expect(() => checkStep(table, { type: 'roll', formula: '2q7' })).toThrow()
    expect(() => checkStep(table, { type: 'hp', token: 'Barkeep', change: -3 })).toThrow(/no HP/)
    expect(() => checkStep(table, { type: 'next_turn' })).toThrow(/No combat/)
  })

  it('every step type plays, logs a line and returns a result', async () => {
    await table.initiativeStart([{ token: 'hero', init: 15 }, { token: 'Bandit', init: 12 }])
    const r = await play([
      { type: 'say', text: 'The bandit lunges.' },
      { type: 'move', token: 'Bandit', to: 'I9' },
      { type: 'roll', formula: '1d20+3', reason: 'Bandit attacks Hero' },
      { type: 'hp', token: 'Hero', change: -6, damage_type: 'slashing' },
      { type: 'condition', token: 'Hero', add: ['Prone'] },
      { type: 'path', points: ['I9', 'I12'], label: 'Retreat' },
      { type: 'reveal', token: 'captain' },
      { type: 'hide', token: 'captain' },
      { type: 'say', text: 'Get down!', speaker: 'Mira' },
      { type: 'next_turn' }
    ])
    expect(r[1]).toBe('Moved Bandit from H6 to I9 (15 ft).')
    expect(r[2]).toMatch(/^Rolled \(Bandit attacks Hero\): 1d20 \[\d+\] \+ 3 = \d+$/)
    const log = await tableLog()
    expect(log).toEqual([
      'The bandit lunges.',
      'Bandit moves H6 → I9 (15 ft).',
      expect.stringMatching(/^Bandit attacks Hero: 1d20 \[\d+\] \+ 3 = \d+$/),
      'Hero takes 6 slashing damage (22/28 HP).',
      'Hero is now Prone.',
      'Retreat: I9 → I12 (15 ft).',
      'Bandit Captain appears at Q5.',
      'Bandit Captain disappears from view.',
      'Mira: "Get down!"',
      "Bandit's turn."
    ])
    expect(win.shown.map((c) => c.kind)).toEqual(['say', 'move', 'hp', 'condition', 'path', 'reveal', 'hide', 'say', 'turn'])
    expect(win.shown[1]).toMatchObject({ kind: 'move', tokenId: 'bandit-1', path: ['H6', 'H7', 'I8', 'I9'] })
  })

  it('move_together walks several tokens in one step: one cue, one log line in the order given', async () => {
    const r = await play([
      {
        type: 'move_together',
        moves: [
          { token: 'Bandit', to: 'I9' },
          { token: 'Bandit 2', to: 'M9', via: ['M7'] }
        ]
      }
    ])
    expect(r[0]).toBe('Moved Bandit from H6 to I9 (15 ft). Moved Bandit 2 from L6 to M9 via M7 (15 ft).')
    expect(await tableLog()).toEqual(['Bandit moves H6 → I9 (15 ft). Bandit 2 moves L6 → M7 → M9 (15 ft).'])
    expect(win.shown.map((c) => c.kind)).toEqual(['moves'])
    expect(win.shown[0]).toMatchObject({
      kind: 'moves',
      moves: [
        { tokenId: 'bandit-1', path: ['H6', 'H7', 'I8', 'I9'] },
        { tokenId: 'bandit-2', path: ['L6', 'M7', 'M8', 'M9'] }
      ]
    })
    expect(table.scene?.tokens.find((t) => t.id === 'bandit-1')?.cell).toBe('I9')
    expect(table.scene?.tokens.find((t) => t.id === 'bandit-2')?.cell).toBe('M9')
  })

  it('the file changes when the step plays, not before', async () => {
    const scene = (): Promise<{ tokens: { id: string; cell: string }[] }> =>
      readFile(path.join(dir, 'scenes', 'tavern.json'), 'utf8').then((t) => JSON.parse(t))
    const cellsWhenShown: string[] = []
    win.presenter.show = (cue) => {
      void scene().then((s) => {
        cellsWhenShown.push(s.tokens.find((t) => t.id === 'bandit-2')!.cell)
        table.stage.ack(cue.id)
      })
    }
    await play([
      { type: 'move', token: 'Bandit', to: 'H8' },
      { type: 'move', token: 'Bandit 2', to: 'L8' }
    ])
    // When the first move was on screen, the second token had not moved yet.
    expect(cellsWhenShown).toEqual(['L6', 'L8'])
  })

  it('hidden tokens and secret rolls are not logged or shown', async () => {
    const r = await play([
      { type: 'move', token: 'captain', to: 'Q7' },
      { type: 'roll', formula: '1d20+5', reason: 'Captain stealth', secret: true },
      { type: 'hp', token: 'ogre', change: -3 }
    ])
    expect(r[0]).toContain('hidden from the player')
    expect(r[1]).toMatch(/^Secret roll/)
    expect(win.shown).toHaveLength(0)
    await expect(readFile(path.join(dir, 'logs', 'table-log.jsonl'), 'utf8')).rejects.toThrow()
  })

  it("hides HP numbers the player isn't allowed to see", async () => {
    const r = await play([{ type: 'hp', token: 'Bandit', change: -7, damage_type: 'piercing' }])
    expect(await tableLog()).toEqual(['Bandit takes 7 piercing damage (bloodied).'])
    expect(r[0]).toContain('4/11')
  })

  it("locks the player's tokens while the GM's steps play", async () => {
    const manual = fakeWindow({ manual: true })
    table.stage.setPresenter(manual.presenter)
    const run = table.stage.single((id) => runStep(table, { type: 'say', text: 'Wait for it.' }, id))
    await waitFor(() => table.stage.busy)
    await expect(table.playerMove('hero', ['J11'])).rejects.toThrow(/GM's turn/)
    table.stage.ack(manual.shown[0].id)
    await run
    await table.playerMove('hero', ['J11'])
    expect(table.scene?.tokens.find((t) => t.id === 'hero')?.cell).toBe('J11')
  })

  it("The player's moves and rolls go in the table log and the session log", async () => {
    await table.playerMove('hero', ['J12'])
    await table.roll([{ formula: '1d20', reason: 'Perception' }], 'player')
    const log = await tableLog()
    expect(log[0]).toBe('Hero moves J10 → J12 (10 ft).')
    expect(log[1]).toMatch(/^The player rolls Perception: 1d20 \[\d+\] = \d+$/)
    const session = table.notes.tabs().find((t) => t.sessionLog)!
    expect(session.group).toBe('Session logs')
    expect(session.body).toContain('Hero moves J10 → J12 (10 ft).')
  })
})

describe('walls and doors stop moves (2026-12-11)', () => {
  // The tavern: a building B2–S12 (its rim is the wall), open front door on J12's south side, a kitchen
  // O3–R7 behind a locked door on O5's west side; outside to the east a well and mud.
  it("the GM's move goes round the walls and out by the open door, never through them", async () => {
    const [r] = await play([{ type: 'move', token: 'Bandit', to: 'U14' }])
    const bandit = table.scene!.tokens.find((t) => t.id === 'bandit-1')!
    expect(bandit.cell).toBe('U14')
    expect(r).toMatch(/went round them/)
    const cue = win.shown[0] as { path: string[] }
    // Out through the doorway: J12 then J13.
    expect(cue.path).toContain('J12')
    expect(cue.path).toContain('J13')
    // Never on the wall's rim (row 2 or 12, column B or S) except the doorway.
    const rim = cue.path.filter((p) => p !== 'J12' && /^(?:[B-S](?:2|12)|[BS](?:[2-9]|1[0-2]))$/.test(p))
    expect(rim).toEqual([])
  })

  it('a locked door is refused, named, and nothing moves or plays', async () => {
    await expect(play([{ type: 'move', token: 'Bandit', to: 'Q4' }])).rejects.toThrow(/locked door at O5 \(w\)/)
    expect(table.scene!.tokens.find((t) => t.id === 'bandit-1')!.cell).toBe('H6')
  })

  it('through_walls lets a ghost pass', async () => {
    await play([{ type: 'move', token: 'Bandit', to: 'Q4', through_walls: true }])
    expect(table.scene!.tokens.find((t) => t.id === 'bandit-1')!.cell).toBe('Q4')
  })

  it('a creature may not end on another one', async () => {
    await expect(play([{ type: 'move', token: 'Bandit', to: 'J10' }])).rejects.toThrow(/Hero is there/)
  })

  it('a group walks out single file: the ones behind wait their turn at the doorway', async () => {
    await play([
      {
        type: 'move_together',
        moves: [
          { token: 'Hero', to: 'J15' },
          { token: 'Mira', to: 'K15' }
        ]
      }
    ])
    const cue = win.shown[0] as { moves: { tokenId: string; path: string[]; wait?: number }[] }
    expect(cue.moves[0].wait ?? 0).toBe(0)
    expect(cue.moves[1].wait).toBeGreaterThan(0)
    expect(cue.moves[1].path).toContain('J12')
  })

  it("The player's own drags follow the same rule", async () => {
    // Straight east from J10 to U10 would cross the east wall: it goes out by the front door instead.
    await table.playerMove('hero', ['U10'])
    expect(table.scene!.tokens.find((t) => t.id === 'hero')!.cell).toBe('U10')
    expect((await tableLog()).at(-1)).toMatch(/^Hero moves J10 → J13 → .* → U10/)
    await expect(table.playerMove('hero', ['Q4'])).rejects.toThrow(/locked door/)
  })
})

