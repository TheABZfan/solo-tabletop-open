import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, isMultiStep, runMultiStep, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { findSpellEntry, RULES_SPELLS, SPELLS } from '../../src/shared/spellBook'
import { parseLook } from '../../src/shared/looks'
import { EffectParamsSchema, PRESETS } from '../../src/shared/effects'
import { AURA_PRESETS } from '../../src/shared/auras'
import { STATUS_PRESETS } from '../../src/shared/statuses'
import { tempCampaign, SYSTEMS } from './helpers'

// Every other spell in the rules library, cantrips to 9th level: about 280 entries, each its own animation.

describe('the rules-library spells, as data', () => {
  it("has every spell once, with no clash with the party's own entries (and 1 more)", () => {
    // has every spell once, with no clash with the party's own entries
    {
      expect(RULES_SPELLS.length).toBeGreaterThanOrEqual(280)
      const ids = new Set<string>()
      for (const s of SPELLS) {
        expect(ids.has(s.id), s.id).toBe(false)
        ids.add(s.id)
      }
      for (const s of RULES_SPELLS) {
        // The name finds this entry, not an older one of the same name.
        expect(findSpellEntry(s.name)?.id, s.name).toBe(s.id)
      }
      expect(findSpellEntry("Private Sanctum")?.id).toBe('private-sanctum')
    }

    // every part passes the effect settings check, and every preset, look, status and zone exists
    {
      const bad: string[] = []
      for (const e of SPELLS) {
        if (!e.parts.length && !e.teleport && !e.creation) bad.push(`${e.id}: nothing to show`)
        for (const p of [...e.parts, ...(e.again ?? [])]) {
          const { preset, from: _f, at: _a, each: _e, when: _w, sound: _s, hitSound: _h, travel: _t, label: _l, ...fx } = p
          const r = EffectParamsSchema.strict().safeParse(fx)
          if (!r.success) bad.push(`${e.id}: ${r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')}`)
          if (preset && !PRESETS[preset]) bad.push(`${e.id}: no effect preset ${preset}`)
          if (!preset && !p.recipe) bad.push(`${e.id}: a part with neither recipe nor preset`)
        }
        if (e.look) {
          if (!parseLook(e.look.look)) bad.push(`${e.id}: unknown look ${e.look.look}`)
          if (e.look.status && !STATUS_PRESETS[e.look.status]) bad.push(`${e.id}: no status preset ${e.look.status}`)
        }
        if (e.aura && !AURA_PRESETS[e.aura.preset]) bad.push(`${e.id}: no zone preset ${e.aura.preset}`)
      }
      expect(bad).toEqual([])
    }
  })
})

describe('the rules-library spells, cast on the table', () => {
  let cleanup: () => Promise<void>
  let table: Table
  let shown: StageCue[]

  const play = async (step: Step): Promise<string> => {
    const s = StepSchema.parse(step)
    await checkStepFull(table, s)
    if (isMultiStep(s)) return table.stage.section(() => runMultiStep(table, s))
    return table.stage.single((id) => runStep(table, s, id))
  }

  const open = async (): Promise<void> => {
    let dir: string
    ;({ dir, cleanup } = await tempCampaign())
    shown = []
    let t: Table | null = null
    const presenter: Presenter = {
      visible: () => true,
      show: (cue) => {
        shown.push(cue)
        setTimeout(() => t?.stage.ack(cue.id), 1)
      }
    }
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter, gapMs: 0 } })
    t = table
    table.on('throw', (x: DiceThrow) => x.cueId && setTimeout(() => table.stage.ack(x.cueId!), 1))
  }

  const close = async (): Promise<void> => {
    await table.close()
    await cleanup()
  }

  beforeEach(open)
  afterEach(close)

  /** Swaps the table for a new one, so zones and statuses from many spells don't pile up. */
  const freshTable = async (): Promise<void> => {
    await close()
    await open()
  }

  const castOnce = async (name: string, extra: Record<string, unknown>): Promise<string> => {
    const e = findSpellEntry(name)!
    const step: Record<string, unknown> = { type: 'cast_spell', spell: name, caster: 'Mira', spend: false, ...extra }
    if (e.aim !== 'self') step.target = 'bandit-1'
    if (e.teleport) {
      delete step.target
      step.at = 'K12'
    } else if (e.aim === 'point' || e.creation || e.aura?.on === 'point') step.at = 'H7'
    if (e.attack) step.hit = true
    return play(step as Step)
  }

  it('each plays (failed save, made save, no save) and again when it has one', async () => {
    const bad: string[] = []
    for (const [i, { name }] of RULES_SPELLS.entries()) {
      if (i && i % 40 === 0) await freshTable()
      const e = findSpellEntry(name)!
      const runs: Record<string, unknown>[] = e.save ? [{ saved: false }, { saved: true }, {}] : [{}]
      for (const r of runs) {
        shown = []
        try {
          await castOnce(name, r)
          if (!shown.some((c) => c.kind === 'effect' || c.kind === 'teleport')) bad.push(`${name} ${JSON.stringify(r)}: no animation`)
        } catch (err) {
          bad.push(`${name} ${JSON.stringify(r)}: ${(err as Error).message}`)
        }
      }
      if (e.again) {
        try {
          await castOnce(name, { again: true })
        } catch (err) {
          bad.push(`${name} again: ${(err as Error).message}`)
        }
      }
    }
    expect(bad).toEqual([])
  }, 120_000)
})
