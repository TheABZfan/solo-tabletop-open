import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runMultiStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import { statusList } from '../../src/main/tableStatuses'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { findSpellEntry, PF2E_SPELLS } from '../../src/shared/spellBook'
import { PF2E_MOVES } from '../../src/shared/pf2eMoves'
import { PF2E_ACTIONS } from '../../src/shared/pf2eActions'
import { parseLook } from '../../src/shared/looks'
import { EffectParamsSchema, PRESETS } from '../../src/shared/effects'
import { AURA_PRESETS } from '../../src/shared/auras'
import { SYSTEMS } from './helpers'

// The spells of Player Core and Player Core 2: about 600 entries, each its own animation, save and conditions;
// and the common class and skill actions.

const ALL = [...PF2E_SPELLS, ...PF2E_ACTIONS]

describe('2e spells and class actions, as data', () => {
  it('has every spell once, found by its name and by its old one; every part passes the effect settings check, and every preset, look and zone exists', () => {
    // has every spell once, found by its name and by its old one
    {
      expect(PF2E_SPELLS.length).toBeGreaterThanOrEqual(580)
      const moves = new Set(PF2E_MOVES.map((m) => m.id))
      const seen = new Set<string>()
      const names = new Map<string, string>()
      for (const e of ALL) {
        expect(seen.has(e.id), e.id).toBe(false)
        seen.add(e.id)
        expect(moves.has(e.id), `${e.id} is a move already`).toBe(false)
        expect(findSpellEntry(e.name, 'pf2e')?.id, e.name).toBe(e.id)
        for (const a of e.aliases ?? []) {
          expect(names.has(a), `${a}: ${names.get(a)} and ${e.name}`).toBe(false)
          names.set(a, e.name)
          expect(findSpellEntry(a, 'pf2e')?.id, a).toBe(e.id)
        }
      }
      expect(findSpellEntry('Magic Missile', 'pf2e')?.name).toBe('Force Barrage')
      // 5e keeps its own.
      expect(findSpellEntry('Magic Missile')?.name).toBe('Magic Missile')
      expect(findSpellEntry('Fireball')?.system).not.toBe('pf2e')
    }

    // every part passes the effect settings check, and every preset, look and zone exists
    {
      const bad: string[] = []
      for (const e of ALL) {
        if (!e.parts.length && !e.teleport && !e.aura) bad.push(`${e.id}: nothing to show`)
        for (const p of [...e.parts, ...(e.again ?? [])]) {
          const { preset, from: _f, at: _a, each: _e, when: _w, sound: _s, hitSound: _h, travel: _t, label: _l, ...fx } = p
          const r = EffectParamsSchema.strict().safeParse(fx)
          if (!r.success) bad.push(`${e.id}: ${r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')}`)
          if (preset && preset !== 'weapon' && !PRESETS[preset]) bad.push(`${e.id}: no effect preset ${preset}`)
          if (!preset && !p.recipe) bad.push(`${e.id}: a part with neither recipe nor preset`)
        }
        if (e.look && !parseLook(e.look.look)) bad.push(`${e.id}: unknown look ${e.look.look}`)
        if (e.aura && !AURA_PRESETS[e.aura.preset]) bad.push(`${e.id}: no zone preset ${e.aura.preset}`)
      }
      expect(bad).toEqual([])
    }
  })
})

describe('2e spells, cast on the table', () => {
  let tmp: string
  let table: Table
  let shown: StageCue[]

  const cast = async (step: Record<string, unknown>): Promise<string> => {
    const s = StepSchema.parse({ type: 'cast_spell', caster: 'mira', spend: false, ...step }) as Step
    await checkStepFull(table, s)
    return table.stage.section(() => runMultiStep(table, s as Parameters<typeof runMultiStep>[1]))
  }

  const open = async (): Promise<void> => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-spells-'))
    const dir = path.join(tmp, 'camp')
    await cp(path.join(SYSTEMS, 'pf2e-remaster', 'template'), dir, { recursive: true })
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
  }

  const close = async (): Promise<void> => {
    await table.close()
    await rm(tmp, { recursive: true, force: true })
  }

  beforeEach(open)
  afterEach(close)

  /** Swaps the table for a new one, so zones and statuses from many spells don't pile up. */
  const freshTable = async (): Promise<void> => {
    await close()
    await open()
  }

  it('each plays at every degree of its save, and again when it has one', async () => {
    const bad: string[] = []
    for (const [i, e] of ALL.entries()) {
      if (i && i % 40 === 0) await freshTable()
      const base: Record<string, unknown> = { spell: e.name }
      if (e.aim !== 'self') base.target = 'bandit-1'
      if (e.teleport) {
        delete base.target
        base.at = 'K12'
      } else if (e.aim === 'point' || e.aura?.on === 'point') base.at = 'H7'
      if (e.attack) base.hit = true
      const runs = e.pfSave ? ['success', 'failure', 'critical failure'].map((d) => ({ targets: ['bandit-1'], degree: [d] })) : [{}]
      for (const r of [...runs, ...(e.again ? [{ again: true }] : [])]) {
        shown = []
        try {
          await cast({ ...base, ...r })
          if (!shown.some((c) => c.kind === 'effect' || c.kind === 'teleport')) bad.push(`${e.name} ${JSON.stringify(r)}: no animation`)
        } catch (err) {
          bad.push(`${e.name} ${JSON.stringify(r)}: ${(err as Error).message}`)
        }
      }
    }
    expect(bad).toEqual([])
  }, 120_000)

  it("a degree leaves its own conditions, and a zone has 2e's note, not 5e's", async () => {
    await cast({ spell: 'Stupefy', targets: ['bandit-1', 'bandit-2'], degree: ['success', 'critical failure'] })
    const conds = statusList(table).map((s) => s.conditions).flat()
    expect(conds).toContain('Stupefied 1')
    expect(conds).toContain('Stupefied 3')
    await cast({ spell: 'Slither', at: 'H7', targets: ['bandit-1'], degree: ['failure'] })
    const zone = table.scene!.auras!.find((a) => a.name === 'Slither')!
    expect(zone.note).toMatch(/Escape against the spell DC/)
    expect(statusList(table).some((s) => (s.conditions ?? []).includes('Grabbed'))).toBe(true)
  })
})
