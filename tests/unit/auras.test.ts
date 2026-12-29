import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStep, StepSchema, type Step } from '../../src/main/steps'
import { playerSheetAction } from '../../src/main/sheetActions'
import { sceneAuras } from '../../src/main/tableAuras'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { AURA_PRESETS, AuraSchema, auraGeometry, auraIdFrom, pointInAura, tokenInAura } from '../../src/shared/auras'
import { PRESETS, effectSquares, resolveEffect } from '../../src/shared/effects'
import { SYSTEMS, tempCampaign, waitFor } from './helpers'

// ------------------------------------------------------------------ geometry (pure)

describe('aura shapes', () => {
  const aura = (o: Record<string, unknown>) => AuraSchema.parse({ id: 'a', name: 'A', look: 'glow', size: 10, ...o })

  it('a circle on a token is measured from the token edge; cones and lines point where they face; ids are unique and every preset is valid', () => {
    // a circle on a token is measured from the token edge
    {
      // A Medium token on J10 (centre 9.5, 9.5), 15 ft: reach 3 squares past its edge.
      const g = auraGeometry(aura({ size: 15 }), { x: 9.5, y: 9.5 }, 'medium')
      expect(g.reach).toBe(3.5)
      expect(tokenInAura(g, { cell: 'M10', size: 'medium' })).toBe(true)
      expect(tokenInAura(g, { cell: 'O10', size: 'medium' })).toBe(false)
      // A placed zone is measured from its centre.
      expect(auraGeometry(aura({ size: 20 }), { x: 5, y: 5 }, null).reach).toBe(4)
    }

    // cones and lines point where they face
    {
      const cone = auraGeometry(aura({ shape: 'cone', size: 15, facing: 0 }), { x: 0.5, y: 0.5 }, null)
      expect(pointInAura(cone, 2.5, 0.5)).toBe(true)
      expect(pointInAura(cone, -1.5, 0.5)).toBe(false)
      const line = auraGeometry(aura({ shape: 'line', size: 30, width: 5, facing: 90 }), { x: 0.5, y: 0.5 }, null)
      expect(pointInAura(line, 0.5, 5.5)).toBe(true)
      expect(pointInAura(line, 2.5, 3.5)).toBe(false)
    }

    // ids are unique and every preset is valid
    expect(auraIdFrom('Spirit Guardians', new Set(['spirit-guardians']))).toBe('spirit-guardians-2')
    for (const [id, p] of Object.entries(AURA_PRESETS)) expect(() => AuraSchema.parse({ id, ...p }), id).not.toThrow()
  })
})

describe('big spell effects', () => {
  const area = (name: string, from: { x: number; y: number }, to: { x: number; y: number }, extra: Record<string, unknown> = {}) =>
    effectSquares({ ...resolveEffect({ ...PRESETS[name], ...extra } as never, from, to) }, { cols: 30, rows: 30 }).map((c) => `${c.col},${c.row}`)

  it('a pillar covers its radius at the target, a nova rolls out around the caster', () => {
    const pillar = area('flame-strike', { x: 2.5, y: 2.5 }, { x: 10.5, y: 10.5 })
    expect(pillar).toContain('10,10')
    expect(pillar).not.toContain('2,2')
    const nova = area('thunderwave', { x: 2.5, y: 2.5 }, { x: 10.5, y: 10.5 })
    expect(nova).toContain('3,2')
    expect(nova).not.toContain('10,10')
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
let win: ReturnType<typeof fakeWindow>

const play = (step: Step): Promise<string> => {
  const s = StepSchema.parse(step)
  checkStep(table, s)
  return table.stage.single((id) => runStep(table, s, id))
}
const auras = () => sceneAuras(table.scene)
const viewAura = (id: string) => table.view().scene!.auras?.find((a) => a.id === id)

beforeEach(async () => {
  let dir: string
  ;({ dir, cleanup } = await tempCampaign())
  win = fakeWindow()
  table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 } })
  win.attach(table)
  table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 2))
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('auras on the table', () => {
  it('Spirit Guardians follows its cleric and reports who comes in', async () => {
    const r = await play({ type: 'aura', preset: 'spirit-guardians', on: 'Mira' } as Step)
    expect(r).toMatch(/Added Spirit Guardians \(id spirit-guardians, circle 15 ft\) on Mira\. Inside: .*Hero/)
    expect(win.shown[win.shown.length - 1].kind).toBe('aura')
    const a = viewAura('spirit-guardians')!
    expect(a).toMatchObject({ token: 'mira', x: 10.5, y: 9.5, look: 'spirits' })
    expect(table.log.recent(1)[0].text).toBe('Spirit Guardians surrounds Mira.')

    await play({ type: 'move', token: 'mira', to: 'K8' } as Step)
    expect(viewAura('spirit-guardians')).toMatchObject({ x: 10.5, y: 7.5 })
    // The aura is saved with the token, not a square: it moved without being touched.
    expect(auras()[0]).toMatchObject({ token: 'mira' })

    const m = await play({ type: 'move', token: 'bandit-1', to: 'I7' } as Step)
    expect(m).toMatch(/Now inside Spirit Guardians \(Mira's\): Bandit/)
  })

  it('zones move, turn and end; a bad aura is explained', async () => {
    await play({ type: 'aura', preset: 'moonbeam', at: 'E5', caster: 'Mira' } as Step)
    expect(viewAura('moonbeam')).toMatchObject({ x: 4.5, y: 4.5 })
    const mv = await play({ type: 'move_aura', id: 'Moonbeam', to: 'H6' } as Step)
    expect(mv).toMatch(/Now inside Moonbeam .*Bandit/)
    expect(viewAura('moonbeam')).toMatchObject({ x: 7.5, y: 5.5 })
    await play({ type: 'aura', preset: 'wall-of-fire', at: 'A1', toward: 'A10' } as Step)
    expect(viewAura('wall-of-fire')).toMatchObject({ shape: 'line' })
    expect(viewAura('wall-of-fire')!.facing).toBeCloseTo(Math.PI / 2)
    await play({ type: 'end_aura', id: 'moonbeam' } as Step)
    expect(auras().map((a) => a.id)).toEqual(['wall-of-fire'])
    await expect(async () => play({ type: 'aura', preset: 'nope', at: 'A1' } as Step)).rejects.toThrow(/nope/)
    await expect(async () => play({ type: 'end_aura', id: 'ghost' } as Step)).rejects.toThrow()
  })

  it('a torch lights the dark as its bearer walks, and hidden auras stay secret', async () => {
    await play({ type: 'aura', preset: 'torch', on: 'Hero' } as Step)
    expect(viewAura('torch')?.light).toBeTruthy()
    await play({ type: 'aura', preset: 'spike-growth', at: 'C3', hidden: true } as Step)
    expect(viewAura('spike-growth')).toBeUndefined()
    expect(auras().map((a) => a.id)).toContain('spike-growth')
  })

  it('Fog Cloud hides the creatures inside from the player', async () => {
    expect(table.view().scene!.tokens.map((t) => t.id)).toContain('bandit-1')
    await play({ type: 'aura', preset: 'fog-cloud', at: 'H6', size: 10 } as Step)
    const ids = table.view().scene!.tokens.map((t) => t.id)
    expect(ids).not.toContain('bandit-1')
    expect(ids).toContain('hero')
    // Walk in and he can see inside again.
    await table.playerMove('hero', ['H8'])
    expect(table.view().scene!.tokens.map((t) => t.id)).toContain('bandit-1')
  })

  it('rounds count down on the caster\'s turn and auto_end fades it', async () => {
    await play({ type: 'aura', preset: 'whirling-blades', at: 'H6', caster: 'Mira', rounds: 2, auto_end: true } as Step)
    await table.initiativeStart([
      { token: 'mira', init: 20 },
      { token: 'hero', init: 10 }
    ])
    for (let i = 0; i < 6 && auras().length; i++) await table.initiativeNext()
    expect(auras()).toHaveLength(0)
    expect(table.log.recent(10).map((l) => l.text).join('\n')).toMatch(/Whirling Blades fades/)
  })

  it('ends when its caster stops concentrating', async () => {
    expect(await playerSheetAction(table, 'hero', { type: 'cast', spell: 'hunters-mark', using: 'slots-1' })).toEqual({ ok: true })
    await play({ type: 'aura', name: "Hunter's Mark", look: 'arcane', size: 5, on: 'bandit-1', caster: 'Hero', concentration: true } as Step)
    expect(auras()[0].concentrationOn).toBe("Hunter's Mark")
    await playerSheetAction(table, 'hero', { type: 'concentration', spell: null })
    await waitFor(() => auras().length === 0)
    await waitFor(() => table.log.recent(3).some((l) => /concentration breaks/.test(l.text)))
    expect(table.events.history(5).map((e) => e.text).join('\n')).toMatch(/no longer concentrating on Hunter's Mark/)
  })
})

describe('big spells on the table', () => {
  it('chain lightning jumps through its targets; a fireball is big', async () => {
    const r = await play({ type: 'effect', preset: 'chain-lightning', from: 'Hero', to: 'bandit-1', targets: ['bandit-2'] } as Step)
    expect(r).toMatch(/Bandit/)
    expect(r).toMatch(/Bandit 2/)
    const cue = win.shown[win.shown.length - 1] as Extract<StageCue, { kind: 'effect' }>
    expect(cue.fx.points?.length).toBe(1)
    await play({ type: 'effect', preset: 'fireball', from: 'Hero', at: 'H6' } as Step)
    const fb = win.shown[win.shown.length - 1] as Extract<StageCue, { kind: 'effect' }>
    expect(fb.fx.power).toBe(1.6)
  })
})
