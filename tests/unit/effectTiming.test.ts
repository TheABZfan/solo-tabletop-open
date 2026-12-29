import { describe, expect, it } from 'vitest'
import type { Graphics } from 'pixi.js'
import { FORM_IMPACT, HIT_IMPACT, hitSoundMs, impactMs, releaseMs, soundMs } from '../../src/shared/effectTiming'
import { ARCANE_FORMS, BARDIC_FORMS, FEATURE_FORMS, KINETIC_FORMS, MARTIAL_FORMS, effectDuration, resolveEffect, tailMs, type AnyRecipe, type EffectParams, type Recipe, type ResolvedEffect } from '../../src/shared/effects'
import { cueDuration } from '../../src/shared/stage'
import { arcaneFx } from '../../src/renderer/src/arcaneFx'
import { bardicFx } from '../../src/renderer/src/bardicFx'
import { featureFx } from '../../src/renderer/src/featureFx'
import { kineticFx } from '../../src/renderer/src/kineticFx'
import { martialFx } from '../../src/renderer/src/martialFx'
import { weaponHit, type HitCtx } from '../../src/renderer/src/weaponHits'

const A = { x: 2.5, y: 5.5 }
const B = { x: 6.5, y: 5.5 }
const fx = (p: EffectParams & { recipe: Recipe }): ResolvedEffect => resolveEffect(p, A, B)

/** Graphics that draw nothing, however they are chained. */
const paper: Graphics = new Proxy({} as Graphics, { get: (_t, _k, self) => () => self })
type Draw = (e: ResolvedEffect, from: { x: number; y: number }, to: { x: number; y: number }) => (c: HitCtx) => void
const DRAW: Partial<Record<AnyRecipe, Draw>> = { kinetic: kineticFx, martial: martialFx, bardic: bardicFx, feature: featureFx, arcane: arcaneFx, hit: weaponHit }

/** The moments (0 to 1) at which a drawing shakes or flashes. */
function beats(e: ResolvedEffect): number[] {
  const at = (p: { x: number; y: number }) => ({ x: p.x * 70, y: p.y * 70 })
  const step = DRAW[e.recipe]!(e, at(e.from), at(e.to))
  const out: number[] = []
  const hit = (): void => void out.push(el / e.duration)
  let el = 0
  for (; el <= e.duration; el += 10) step({ glow: paper, ground: paper, floor: paper, floorGlow: paper, paint: paper as unknown as HitCtx['paint'], el, mainMs: e.duration, dt: 10, factor: 1, shake: hit, flash: hit })
  return out
}

describe('when a blow lands', () => {
  // These two swell and wash without a jolt.
  const smooth = ['splash', 'wave']
  const forms = { kinetic: KINETIC_FORMS, martial: MARTIAL_FORMS, bardic: BARDIC_FORMS, feature: FEATURE_FORMS, arcane: ARCANE_FORMS }
  it('the moment in the table is one the drawing makes, for every form; a weapon hit, critical or not, lands when its picture does', () => {
    // the moment in the table is one the drawing makes, for every form
    for (const [recipe, list] of Object.entries(forms))
      for (const form of list.filter((f) => FORM_IMPACT[f] && !smooth.includes(f))) {
        const seen = beats(fx({ recipe: recipe as Recipe, form, radius: 10, length: 15 } as never))
        expect.soft(Math.min(...seen.map((k) => Math.abs(k - FORM_IMPACT[form]))), form).toBeLessThan(0.04)
      }

    // a weapon hit, critical or not, lands when its picture does
    for (const damage of Object.keys(HIT_IMPACT))
      for (const crit of [false, true]) {
        const e = fx({ recipe: 'hit', damage, crit } as never)
        const seen = beats(e)
        if (seen.length) expect.soft(Math.abs(seen[0] - impactMs(e) / e.duration), `${damage}, critical: ${crit}`).toBeLessThan(0.05)
      }
  })
})

describe('when a sound plays', () => {
  it('a blast sounds as it goes off, and magic gathering sounds from the start; a shot sounds as it leaves, and again as it lands', () => {
    // a blast sounds as it goes off, and magic gathering sounds from the start
    {
      const ball = { ...fx({ recipe: 'burst', radius: 20 } as never), travel: true }
      expect(soundMs(ball, 'fireball')).toBe(impactMs(ball))
      expect(impactMs(ball)).toBeGreaterThan(300)
      expect(soundMs(ball, 'magic-cast')).toBe(0)
    }

    // a shot sounds as it leaves, and again as it lands
    {
      const bolt = fx({ recipe: 'projectile', power: 'big' } as never)
      expect(soundMs(bolt, 'spell-whoosh')).toBe(releaseMs(bolt))
      expect(hitSoundMs(bolt)).toBe(impactMs(bolt))
      expect(hitSoundMs(bolt)).toBeGreaterThan(soundMs(bolt, 'spell-whoosh'))
    }
  })
})

describe('parts of one spell', () => {
  it('the next part starts while this one fades, after its blow has landed', () => {
    for (const recipe of ['projectile', 'burst', 'beam', 'cone', 'pillar'] as const) {
      const e = fx({ recipe, radius: 10, length: 30 } as never)
      const joined = cueDuration({ kind: 'effect', fx: e, join: 'fade' })
      expect(joined).toBe(effectDuration(e) - tailMs(e))
      expect(joined, recipe).toBeGreaterThanOrEqual(impactMs(e))
    }
  })
})
