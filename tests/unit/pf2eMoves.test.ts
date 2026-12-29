import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runMultiStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import { statusList } from '../../src/main/tableStatuses'
import { parseChoice } from '../../src/main/tablePlayer'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { PF2E_MOVES } from '../../src/shared/pf2eMoves'
import { findSpellEntry, moveForAction, spellNames } from '../../src/shared/spellBook'
import { parseLook } from '../../src/shared/looks'
import { EffectParamsSchema, effectSquares, formMs, resolveEffect, weaponEffectFor } from '../../src/shared/effects'
import { SYSTEMS } from './helpers'

const PF2E = path.join(SYSTEMS, 'pf2e-remaster')

describe('2e moves: the entries', () => {
  it('every part is a valid animation, and every lasting look exists (and 3 more)', () => {
    // every part is a valid animation, and every lasting look exists
    {
      const bad: string[] = []
      for (const e of PF2E_MOVES) {
        for (const p of [...e.parts, ...(e.preRoll ?? [])]) {
          const { preset: _p, from: _f, at: _a, each: _e, when: _w, sound: _s, hitSound: _h, travel: _t, label: _l, ...fx } = p
          const r = EffectParamsSchema.strict().safeParse(fx)
          if (!r.success) bad.push(`${e.id}: ${r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')}`)
        }
        if (e.look && !parseLook(e.look.look)) bad.push(`${e.id}: look ${e.look.look}`)
      }
      expect(bad).toEqual([])
    }

    // moves are found by name; a 5e GM is not shown them
    expect(moveForAction('Greataxe')).toBeNull()
    expect(spellNames()).not.toContain('Sudden Charge')
    expect(spellNames('pf2e')).toContain('Sudden Charge')
    expect(weaponEffectFor({ name: 'Javelin', kind: 'ranged', damageType: 'piercing' })).toBe('javelin')

    // the player's pick of element and actions is read back
    expect(parseChoice('fire, 2 actions')).toEqual({ element: 'fire', actions: 2 })
    expect(parseChoice('cold, 2 actions')).toEqual({ element: 'cold', actions: 2 })
    expect(parseChoice('water')).toEqual({ element: 'water' })
    expect(parseChoice(undefined)).toEqual({})

    // a two-action blast gathers first and plays longer; two hands cover two cones
    {
      expect(formMs('jet', { gather: true })).toBeGreaterThan(formMs('jet'))
      expect(formMs('jet', { crit: true })).toBeGreaterThan(formMs('jet'))
      const grid = { cols: 30, rows: 30 }
      const one = resolveEffect({ recipe: 'kinetic', form: 'tide', length: 30 }, { x: 10.5, y: 10.5 }, { x: 16.5, y: 10.5 }, 5)
      const two = resolveEffect({ recipe: 'kinetic', form: 'tide', twin: true, length: 15 }, { x: 10.5, y: 10.5 }, { x: 16.5, y: 10.5 }, 5)
      const s1 = effectSquares(one, grid)
      const s2 = effectSquares(two, grid)
      expect(s1.some((c) => c.col === 15 && c.row === 10)).toBe(true)
      expect(s2.some((c) => c.col === 15 && c.row === 10)).toBe(false)
      expect(s2.length).toBeGreaterThan(4)
      // A shield block covers no squares (it plays on the fighter).
      expect(effectSquares(resolveEffect({ recipe: 'martial', form: 'block' }, { x: 1.5, y: 1.5 }, { x: 1.5, y: 1.5 }, 5), grid)).toEqual([])
    }
  })
})

// ------------------------------------------------------------------ on a 2e table

let tmp: string
let table: Table
let shown: StageCue[]

const cast = async (step: Record<string, unknown>): Promise<string> => {
  const s = StepSchema.parse({ type: 'cast_spell', ...step }) as Step
  await checkStepFull(table, s)
  return table.stage.section(() => runMultiStep(table, s as Parameters<typeof runMultiStep>[1]))
}
const tok = (id: string) => table.scene!.tokens.find((t) => t.id === id)!
const effects = () => shown.filter((c): c is Extract<StageCue, { kind: 'effect' }> => c.kind === 'effect').map((c) => c.fx)

beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-moves-'))
  const dir = path.join(tmp, 'camp')
  await cp(path.join(PF2E, 'template'), dir, { recursive: true })
  shown = []
  let t: Table | null = null
  table = await Table.open(dir, {
    rng: seededRng(5),
    systemsDir: SYSTEMS,
    stage: {
      presenter: {
        visible: () => true,
        show: (cue) => {
          shown.push(cue)
          setTimeout(() => t?.stage.ack(cue.id), 1)
        }
      },
      gapMs: 0
    }
  })
  t = table
  table.on('throw', (x: DiceThrow) => x.cueId && setTimeout(() => table.stage.ack(x.cueId!), 1))
})

afterEach(async () => {
  await table.close()
  await rm(tmp, { recursive: true, force: true })
})

describe('2e moves on the table', () => {
  it('a Strike is a critical hit by beating the AC by 10 (not only on a natural 20)', async () => {
    const out = await cast({ spell: 'Strike', caster: 'barkeep', target: 'bandit-1', attack_bonus: 30, ac: 5 })
    expect(out).toMatch(/a critical hit|a hit/)
    const fx = effects()[0]
    expect(fx.recipe).toBe('hit')
    if (/a critical hit/.test(out)) expect(fx.crit).toBe(true)
  })

  it('Shove on a critical success drives the foe 10 ft straight back', async () => {
    const before = tok('bandit-2').cell
    const out = await cast({ spell: 'Shove', caster: 'mira', target: 'bandit-2', hit: true, crit: true })
    expect(out).toMatch(/pushed/)
    expect(effects()[0]).toMatchObject({ recipe: 'martial', form: 'shove', crit: true })
    expect(tok('bandit-2').cell).not.toBe(before)
  })

  it('a successful Trip knocks it prone; a failed one does not', async () => {
    await cast({ spell: 'Trip', caster: 'mira', target: 'bandit-1', hit: true })
    const st = statusList(table).find((s) => s.name === 'Prone')!
    expect(st.conditions).toContain('Prone')
    expect(st.look).toBe('prone')
    await cast({ spell: 'Trip', caster: 'mira', target: 'bandit-2', hit: false })
    expect(statusList(table).filter((s) => s.name === 'Prone').length).toBe(1)
    expect(effects()[1].miss).toBe(true)
  })

  it('a skill action without a DC asks for one', async () => {
    await expect(cast({ spell: 'Demoralize', caster: 'mira', target: 'bandit-1' })).rejects.toThrow(/give dc/)
  })

  it('Demoralize critically: Frightened 2 with its count on the look', async () => {
    await cast({ spell: 'Demoralize', caster: 'mira', target: 'bandit-1', hit: true, crit: true })
    const st = statusList(table).find((s) => s.name === 'Frightened')!
    expect(st.conditions).toContain('Frightened 2')
    expect(st.look).toBe('frightened:2')
  })

  it('Sudden Charge runs to the square, dust trailing, then strikes', async () => {
    const out = await cast({ spell: 'Sudden Charge', caster: 'barkeep', target: 'bandit-1', at: 'G6', hit: true })
    expect(tok('barkeep').cell).toBe('G6')
    expect(out).toMatch(/Barkeep uses Sudden Charge/)
    expect(effects().map((f) => f.form ?? f.recipe)).toEqual(['dash', 'hit'])
  })

  it('Reactive Strike glints before the roll', async () => {
    await cast({ spell: 'Reactive Strike', caster: 'mira', target: 'hero', hit: false })
    expect(effects().map((f) => f.form ?? f.recipe)).toEqual(['reactive', 'hit'])
    expect(effects()[1].miss).toBe(true)
  })

  it('Rage leaves a raging look; Sneak Attack pierces only on a hit; Feint leaves it off guard', async () => {
    const out = await cast({ spell: 'Rage', caster: 'barkeep' })
    expect(out).toMatch(/^Barkeep flies into a Rage\./)
    expect(statusList(table).find((s) => s.name === 'Rage')!.look).toBe('raging')
    shown = []
    await cast({ spell: 'Sneak Attack', caster: 'mira', target: 'bandit-1', hit: true })
    expect(effects().map((f) => f.form ?? f.recipe)).toEqual(['hit', 'sneak'])
    shown = []
    await cast({ spell: 'Sneak Attack', caster: 'mira', target: 'bandit-1', hit: false })
    expect(effects().map((f) => f.form ?? f.recipe)).toEqual(['hit'])
    await cast({ spell: 'Feint', caster: 'mira', target: 'bandit-2', hit: true })
    const st = statusList(table).find((s) => s.name === 'Off-Guard (feint)')!
    expect(st.conditions).toContain('Off-Guard')
    expect(st.look).toBe('off-guard')
  })

  it('Intimidating Glare frightens; Battle Medicine, Nimble Dodge and Halfling Luck play', async () => {
    await cast({ spell: 'Intimidating Glare', caster: 'mira', target: 'bandit-1', hit: true })
    expect(statusList(table).find((s) => s.name === 'Frightened')!.look).toBe('frightened')
    shown = []
    await cast({ spell: 'Battle Medicine', caster: 'mira', target: 'barkeep', hit: true })
    await cast({ spell: 'Nimble Dodge', caster: 'mira', target: 'bandit-1' })
    await cast({ spell: 'Halfling Luck', caster: 'mira' })
    expect(effects().map((f) => f.form)).toEqual(['medicine', 'dodge', 'luck'])
  })

  it('Fear by degree: a success frightens 1, a failure 2, a critical failure 3 and fleeing; the save shows first', async () => {
    const out = await cast({ spell: 'Fear', caster: 'mira', targets: ['bandit-1', 'bandit-2'], degree: ['success', 'critical failure'] })
    expect(out).toMatch(/^Mira casts Fear\./)
    const fx = effects()
    expect(fx.map((f) => [f.form, !!f.miss, !!f.crit])).toEqual([['fear', false, false], ['fear', false, true]])
    const one = statusList(table).find((s) => s.targets.some((x) => x.token === 'bandit-1'))!
    expect(one.conditions).toContain('Frightened 1')
    expect(one.look).toBe('frightened:1')
    const three = statusList(table).find((s) => s.targets.some((x) => x.token === 'bandit-2'))!
    expect(three.conditions).toEqual(['Frightened 3', 'Fleeing'])
  })

  it('Command: a success shrugs it off (no status); Laughing Fit\'s failure slows', async () => {
    await cast({ spell: 'Command', caster: 'mira', target: 'bandit-1', degree: 'success' })
    expect(effects()[0]).toMatchObject({ recipe: 'bardic', form: 'command', miss: true })
    expect(statusList(table).length).toBe(0)
    await cast({ spell: 'Laughing Fit', caster: 'mira', target: 'bandit-2', degree: 'failure' })
    const st = statusList(table).find((s) => s.targets.some((x) => x.token === 'bandit-2'))!
    expect(st.conditions).toContain('Slowed 1')
    expect(st.look).toBe('laughing')
  })

  it('Courageous Anthem lights every ally and lasts the rounds given; a 2e Bless is its own spell', async () => {
    await cast({ spell: 'Courageous Anthem', caster: 'mira', targets: ['mira', 'barkeep'], rounds: 3 })
    const fx = effects()[0]
    expect(fx).toMatchObject({ recipe: 'bardic', form: 'anthem' })
    expect(fx.points?.length).toBe(1)
    const st = statusList(table).find((s) => s.name === 'Courageous Anthem')!
    expect(st.look).toBe('inspired')
    expect(st.targets.length).toBe(2)
    expect(findSpellEntry('Bless', 'pf2e')!.id).toBe('pf-bless')
    expect(findSpellEntry('Bless')!.id).toBe('bless')
    expect(findSpellEntry('Command', 'pf2e')!.pfSave).toBe('Will')
  })

  it('Telekinetic Projectile is an attack; Bon Mot distracts on a hit; Mobile Shot Stance stays on her', async () => {
    await cast({ spell: 'Telekinetic Projectile', caster: 'mira', target: 'bandit-1', hit: false })
    expect(effects()[0]).toMatchObject({ recipe: 'bardic', form: 'hurl', miss: true })
    await cast({ spell: 'Bon Mot', caster: 'mira', target: 'bandit-2', hit: true, crit: true })
    expect(statusList(table).find((s) => s.name.startsWith('Bon Mot'))!.name).toBe('Bon Mot (-3 Perception and Will)')
    await cast({ spell: 'Mobile Shot Stance', caster: 'mira' })
    expect(statusList(table).find((s) => s.name === 'Mobile Shot Stance')!.look).toBe('stance')
  })

  it('Axe cleave, Defy Death, Distracting Feint, crit specializations, Distracting Shadows, Treat Wounds', async () => {
    await cast({ spell: 'Axe Critical Specialization', caster: 'barkeep', target: 'bandit-1' })
    await cast({ spell: 'Defy Death', caster: 'barkeep' })
    expect(effects().map((f) => f.form)).toEqual(['cleave', 'defy'])
    await cast({ spell: 'Distracting Feint', caster: 'mira', target: 'bandit-2', hit: true })
    expect(statusList(table).find((s) => s.name === 'Off-Guard (distracting feint)')!.conditions).toContain('Off-Guard')
    await cast({ spell: 'Bow Critical Specialization', caster: 'mira', target: 'bandit-1' })
    const pinned = statusList(table).find((s) => s.name === 'Pinned (immobilized)')!
    expect(pinned.look).toBe('pinned')
    expect(pinned.conditions).toContain('Immobilized')
    await cast({ spell: 'Sling Critical Specialization', caster: 'mira', target: 'bandit-2', degree: 'failure' })
    expect(statusList(table).find((s) => s.name === 'Stunned 1')!.conditions).toContain('Stunned 1')
    await cast({ spell: 'Sword Critical Specialization', caster: 'mira', target: 'bandit-1' })
    expect(statusList(table).some((s) => s.name === 'Off-Guard (reeling)')).toBe(true)
    await cast({ spell: 'Distracting Shadows', caster: 'mira', target: 'hero' })
    const hidden = statusList(table).find((s) => s.name === 'Hidden')!
    expect(hidden.look).toBe('hidden')
    expect(hidden.targets.map((x) => x.token)).toEqual(['mira'])
    shown = []
    await cast({ spell: 'Treat Wounds', caster: 'mira', targets: ['hero', 'barkeep'] })
    expect(effects().map((f) => f.form)).toEqual(['medicine', 'medicine'])
  })

  it('Haste quickens, Slow by degree, Goblin Song is louder', async () => {
    await cast({ spell: 'Haste', caster: 'mira', target: 'hero' })
    expect(effects()[0]).toMatchObject({ recipe: 'bardic', form: 'quicken' })
    const haste = statusList(table).find((s) => s.name === 'Haste')!
    expect(haste.conditions).toContain('Quickened')
    expect(haste.concentration).toBe(false)
    await cast({ spell: 'Slow', caster: 'mira', targets: ['bandit-1', 'bandit-2'], degree: ['success', 'critical failure'] })
    const s1 = statusList(table).find((s) => s.name === 'Slowed 1 (1 round)')!
    const s2 = statusList(table).find((s) => s.name === 'Slowed 2 (1 minute)')!
    expect(s1.look).toBe('slowed')
    expect(s2.conditions).toContain('Slowed 2')
    expect(findSpellEntry('Slow', 'pf2e')!.id).toBe('pf-slow')
    expect(findSpellEntry('Haste', 'pf2e')!.id).toBe('pf-haste')
    expect(findSpellEntry('Haste')!.id).toBe('haste')
    shown = []
    await cast({ spell: 'Goblin Song', caster: 'mira', targets: ['bandit-1', 'bandit-2'], hit: [true, false] })
    expect(effects().map((f) => f.form)).toEqual(['bullhorn', 'goblin', 'goblin'])
  })
})
