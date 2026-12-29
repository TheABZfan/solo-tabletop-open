import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, isMultiStep, runMultiStep, StepSchema, type Step } from '../../src/main/steps'
import { statusList } from '../../src/main/tableStatuses'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { tempCampaign, SYSTEMS } from './helpers'

// ------------------------------------------------------------------ on the table

let cleanup: () => Promise<void>
let table: Table
let shown: StageCue[]

const play = async (step: Step): Promise<string> => {
  const s = StepSchema.parse(step)
  await checkStepFull(table, s)
  if (isMultiStep(s)) return table.stage.section(() => runMultiStep(table, s))
  return table.stage.single((id) => runStep(table, s, id))
}
const tok = (id: string) => table.scene!.tokens.find((t) => t.id === id)

beforeEach(async () => {
  let dir: string
  ;({ dir, cleanup } = await tempCampaign())
  shown = []
  let t: Table | null = null
  const presenter: Presenter = {
    visible: () => true,
    show: (cue) => {
      shown.push(cue)
      setTimeout(() => t?.stage.ack(cue.id), 2)
    }
  }
  table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS, stage: { presenter, gapMs: 0 } })
  t = table
  table.on('throw', (x: DiceThrow) => x.cueId && setTimeout(() => table.stage.ack(x.cueId!), 2))
})

afterEach(async () => {
  await table.close()
  await cleanup()
})


describe('on fire', () => {
  it('the on-fire status sets a token ablaze until it is put out', async () => {
    await play({ type: 'status', preset: 'on-fire', targets: ['bandit-1'] } as Step)
    expect(table.view().scene!.tokens.find((t) => t.id === 'bandit-1')!.looks).toContain('burning')
    const st = statusList(table).find((s) => s.look === 'burning')!
    expect(st.name).toBe('On fire')
    await play({ type: 'end_status', id: st.id } as Step)
    expect(table.view().scene!.tokens.find((t) => t.id === 'bandit-1')!.looks ?? []).not.toContain('burning')
  })
})

describe('novas from cast_spell', () => {
  it('a nova on the caster blasts out of the caster (Expeditious Retreat), and one at the target out of the target (Death Ward holding)', async () => {
    await play({ type: 'cast_spell', spell: 'Expeditious Retreat', caster: 'Mira', spend: false } as Step)
    shown = []
    await play({ type: 'cast_spell', spell: 'Death Ward', caster: 'Mira', target: 'Hero', again: true, spend: false } as Step)
    const fx = shown.find((c) => c.kind === 'effect') as Extract<StageCue, { kind: 'effect' }>
    expect(fx.fx.recipe).toBe('nova')
    const hero = tok('hero')!
    expect(Math.abs(fx.fx.from.x - (hero.cell.charCodeAt(0) - 64 - 0.5))).toBeLessThan(1)
  })
})

describe('the new spells (Fire Shield, Odette\'s 4th to 7th, the paladin\'s 4th)', () => {
  it('Fire Shield takes an element: the chill shield is blue-white, flames and lasting look alike', async () => {
    const out = await play({ type: 'cast_spell', spell: 'Fire Shield', caster: 'Mira', element: 'cold', spend: false } as Step)
    expect(out).toContain('GM:')
    const fx = shown.filter((c) => c.kind === 'effect') as Extract<StageCue, { kind: 'effect' }>[]
    expect(fx.length).toBeGreaterThan(0)
    for (const c of fx) expect(c.fx.color.toLowerCase()).toBe('#8fd8ff')
    expect(table.view().scene!.tokens.find((t) => t.id === 'mira')!.looks).toContain('fire-shield:#8fd8ff')
  })

  it('Banishment: a made save leaves the creature; a failed one takes it off the map until cast again', async () => {
    // Banishment: a successful save leaves it where it is
    await play({ type: 'cast_spell', spell: 'Banishment', caster: 'Mira', target: 'bandit-1', save_dc: 1, save_bonus: 5, spend: false } as Step)
    expect(tok('bandit-1')!.hidden).toBeFalsy()

    // Banishment: a failed save takes the creature off the map; cast again and it returns
    await play({ type: 'cast_spell', spell: 'Banishment', caster: 'Mira', target: 'bandit-1', save_dc: 40, save_bonus: 0, spend: false } as Step)
    expect(tok('bandit-1')!.hidden).toBe(true)
    expect(shown.some((c) => c.kind === 'hide')).toBe(true)
    await play({ type: 'cast_spell', spell: 'Banishment', caster: 'Mira', target: 'bandit-1', again: true, spend: false } as Step)
    expect(tok('bandit-1')!.hidden).toBe(false)
  })

  it('Delayed Blast Fireball leaves a bead; going off plays the blast on it and the bead goes', async () => {
    await play({ type: 'cast_spell', spell: 'Delayed Blast Fireball', caster: 'Mira', at: 'O10', spend: false } as Step)
    const bead = table.view().scene!.auras?.find((a) => a.name === 'Delayed Blast Fireball')
    expect(bead).toBeTruthy()
    shown = []
    await play({ type: 'cast_spell', spell: 'Delayed Blast Fireball', caster: 'Mira', again: true, spend: false } as Step)
    const fx = shown.find((c) => c.kind === 'effect') as Extract<StageCue, { kind: 'effect' }>
    expect(fx.fx.recipe).toBe('burst')
    expect(Math.abs(fx.fx.to.x - bead!.x)).toBeLessThan(1)
    expect(Math.abs(fx.fx.to.y - bead!.y)).toBeLessThan(1)
    expect(table.view().scene!.auras?.some((a) => a.name === 'Delayed Blast Fireball') ?? false).toBe(false)
  })

  it('Death Ward and the auras go on', async () => {
    await play({ type: 'cast_spell', spell: 'Death Ward', caster: 'Mira', target: 'Hero', spend: false } as Step)
    expect(table.view().scene!.tokens.find((t) => t.id === 'hero')!.looks).toContain('death-ward')
    await play({ type: 'cast_spell', spell: 'Magic Circle', caster: 'Mira', spend: false } as Step)
    await play({ type: 'cast_spell', spell: 'Wall of Force', caster: 'Mira', at: 'O10', toward: 'O14', spend: false } as Step)
    const names = (table.view().scene!.auras ?? []).map((a) => a.name)
    expect(names).toContain('Magic Circle')
    expect(names).toContain('Wall of Force')
  })
})
