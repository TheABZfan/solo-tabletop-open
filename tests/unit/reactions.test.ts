import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveEffect, type EffectParams, type Recipe, type ResolvedEffect } from '../../src/shared/effects'
import { impactMs } from '../../src/shared/effectTiming'
import { actEnd, actReach, tokenActs, type ActKind, type Actor } from '../../src/shared/reactions'
import { cueDuration, type StageCue } from '../../src/shared/stage'
import { StepSchema, checkStepFull, strikesInto, type Step } from '../../src/main/steps'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { castSpell } from '../../src/main/tableSpells'
import { playOne } from '../../src/main/mcpToolKit'
import { SYSTEMS, tempCampaign } from './helpers'

const at = (id: string, x: number, y: number, half = 0.5): Actor => ({ id, point: { x, y }, half })
const fx = (p: EffectParams & { recipe: Recipe }, from: Actor, to: Actor, extra: Partial<ResolvedEffect> = {}): ResolvedEffect => ({ ...resolveEffect(p, from.point, to.point), ...extra })
const kinds = (l: { id: string; act: ActKind }[]): string[] => l.map((a) => `${a.id} ${a.act}`)

describe('who moves', () => {
  const me = at('me', 2.5, 5.5)
  const near = at('orc', 3.5, 5.5)
  const far = at('orc', 9.5, 5.5)

  it('a swing in reach lunges and knocks the target back as it lands (and 3 more)', () => {
    // a swing in reach lunges and knocks the target back as it lands
    {
      const e = fx({ recipe: 'hit', damage: 'slashing' }, me, near)
      const acts = tokenActs(e, { by: me, target: near, hits: [near], harm: true })
      expect(kinds(acts)).toEqual(['me lunge', 'orc hit'])
      expect(acts.map((a) => a.at)).toEqual([Math.round(impactMs(e)), Math.round(impactMs(e))])
      expect(acts[1]).toMatchObject({ dx: 1, dy: 0 })
    }

    // a shot only kicks the shooter back; a miss makes the target step aside
    {
      const shot = { recipe: 'projectile' } as const
      expect(kinds(tokenActs(fx(shot, me, far), { by: me, target: far, hits: [far], harm: true }))).toEqual(['me cast', 'orc hit'])
      const missed = tokenActs(fx(shot, me, far, { miss: true }), { by: me, target: far, hits: [], harm: true })
      expect(kinds(missed)).toEqual(['me cast', 'orc dodge'])
      expect(Math.abs(missed[1].dx)).toBeLessThan(0.01)
    }

    // a blast throws everyone outward, the farthest last, and a blessing moves nobody
    {
      const left = at('left', 7.5, 5.5)
      const right = at('right', 12.5, 5.5)
      const e = fx({ recipe: 'burst', radius: 20 }, me, far)
      const acts = tokenActs(e, { by: me, hits: [left, right], harm: true }).filter((a) => a.act === 'hit')
      expect(acts.map((a) => a.dx)).toEqual([-1, 1])
      expect(acts[1].at).toBeGreaterThan(acts[0].at)
      expect(tokenActs(e, { by: me, hits: [left], harm: false })).toEqual([])
      expect(tokenActs(fx({ recipe: 'arcane', form: 'charm' } as never, me, far), { by: me, target: far, hits: [far], harm: true })).toEqual([])
    }

    // every move starts and ends in place, and a lunge is farthest out as it lands
    {
      for (const act of ['lunge', 'cast', 'hit', 'crit', 'dodge'] as const) {
        const a = { act, at: 400, far: 1 }
        expect(actReach(a, 0)).toBe(0)
        expect(actReach(a, actEnd(a))).toBe(0)
        for (let t = 0; t < 1200; t += 10) expect(Math.abs(actReach(a, t)), act).toBeLessThan(0.5)
      }
      const l = { act: 'lunge' as const, at: 400, far: 1 }
      expect(actReach(l, 400)).toBeGreaterThan(Math.max(actReach(l, 330), actReach(l, 480)))
    }
  })
})

describe('on the table', () => {
  let table: Table
  let cleanup: () => Promise<void>
  let shown: StageCue[]
  beforeEach(async () => {
    const t = await tempCampaign()
    cleanup = t.cleanup
    shown = []
    const presenter = {
      visible: () => true,
      show: (cue: StageCue) => {
        shown.push(cue)
        setTimeout(() => table.stage.ack(cue.id), 1)
      }
    }
    table = await Table.open(t.dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter, gapMs: 0 } })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })
  const effects = () => shown.filter((c) => c.kind === 'effect') as Extract<StageCue, { kind: 'effect' }>[]
  const foe = () => table.scene!.tokens.find((t) => t.owner === 'gm' && !t.hidden)!
  const add = (id: string, cell: string, hidden = false) => table.scenes.addToken({ id, name: id, cell, owner: 'gm', size: 'medium', color: '#888888', hidden, conditions: [] } as never)

  it('damage right behind a blow hands over as it lands; anything else waits for the end', () => {
    const step = (s: unknown): Step => StepSchema.parse(s)
    const hp = step({ type: 'hp', token: 'orc', change: -5 })
    const blow = step({ type: 'effect', preset: 'slash', from: 'a', to: 'orc' })
    expect(strikesInto(blow, hp)).toBe('blow')
    expect(strikesInto(hp, hp)).toBe('blow')
    expect(strikesInto(blow, step({ type: 'say', text: 'Ow.' }))).toBeUndefined()
    const e = fx({ recipe: 'hit' }, at('a', 1, 1), at('b', 2, 1))
    expect(cueDuration({ kind: 'effect', fx: e, join: 'blow' })).toBeLessThan(cueDuration({ kind: 'effect', fx: e }))
    expect(cueDuration({ kind: 'effect', fx: e, join: 'blow' })).toBeGreaterThanOrEqual(impactMs(e))
  })

  it('a hidden creature caught in a blast is never named to the window', async () => {
    const [seen, hid] = [await add('seen-one', 'H6'), await add('hid-one', 'I6', true)]
    await playOne(table, { type: 'effect', preset: 'shatter', at: 'H6', from: foe().id } as Step)
    const ids = (effects()[0].acts ?? []).map((a) => a.id)
    expect(ids).toContain(seen.id)
    expect(ids).not.toContain(hid.id)
  })

  it('a push slides the creature as the blow lands, and healing jolts nobody', async () => {
    const tok = await add('shoved', 'K10')
    const cast = async (step: unknown): Promise<string> => {
      const s = StepSchema.parse(step) as Extract<Step, { type: 'cast_spell' }>
      await checkStepFull(table, s)
      return table.stage.section(() => castSpell(table, s))
    }
    await cast({ type: 'cast_spell', spell: 'Healing Word', caster: 'Mira', target: tok.id, spend: false })
    expect(effects().every((c) => !c.acts)).toBe(true)
    shown.length = 0
    await cast({ type: 'cast_spell', spell: 'Thunderwave', caster: 'Hero', targets: [tok.id], saved: [false], spend: false })
    expect(effects().at(-1)!.join).toBe('blow')
    expect(shown.find((c) => c.kind === 'move')).toMatchObject({ thrown: true })
  })
})
