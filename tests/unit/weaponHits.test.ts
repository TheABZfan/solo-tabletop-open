import { describe, expect, it } from 'vitest'
import { EffectParamsSchema, PRESETS, effectDuration, effectSquares, hitMs, resolveEffect, weaponEffectFor } from '../../src/shared/effects'

describe('weapon hits (recipe hit)', () => {
  const from = { x: 1.5, y: 1.5 }
  const to = { x: 2.5, y: 1.5 }

  it('slash, pierce and bludgeon are hits of their damage type (and 4 more)', () => {
    // slash, pierce and bludgeon are hits of their damage type
    expect(PRESETS.slash).toMatchObject({ recipe: 'hit', damage: 'slashing' })
    expect(PRESETS.pierce).toMatchObject({ recipe: 'hit', damage: 'piercing' })
    expect(PRESETS.bludgeon).toMatchObject({ recipe: 'hit', damage: 'bludgeoning' })

    // a crit plays longer and is kept only on a hit
    {
      const hit = resolveEffect({ ...PRESETS.bludgeon }, from, to)
      const crit = resolveEffect({ ...PRESETS.bludgeon, crit: true }, from, to)
      const missed = resolveEffect({ ...PRESETS.bludgeon, crit: true, miss: true }, from, to)
      expect(hit.damage).toBe('bludgeoning')
      expect(hit.crit).toBeUndefined()
      expect(crit.crit).toBe(true)
      expect(effectDuration(crit)).toBeGreaterThan(effectDuration(hit))
      expect(missed.crit).toBeUndefined()
      expect(missed.duration).toBe(hitMs('bludgeoning', false))
    }

    // a hit defaults to slashing and covers only the target square (none on a miss)
    {
      const e = resolveEffect({ recipe: 'hit' }, from, to)
      expect(e.damage).toBe('slashing')
      expect(effectSquares(e, { cols: 10, rows: 10 })).toEqual([{ col: 2, row: 1 }])
      expect(effectSquares({ ...e, miss: true }, { cols: 10, rows: 10 })).toEqual([])
    }

    // the GM can pass damage and crit
    expect(EffectParamsSchema.parse({ recipe: 'hit', damage: 'piercing', crit: true })).toMatchObject({ damage: 'piercing', crit: true })
    expect(() => EffectParamsSchema.parse({ recipe: 'hit', damage: 'fire' })).toThrow()

    // sheet weapons without an effect pick one by weapon and damage type
    expect(weaponEffectFor({ name: 'Longsword', kind: 'melee', damageType: 'slashing' })).toBe('slash')
    expect(weaponEffectFor({ name: 'Rapier', damageType: 'Piercing' })).toBe('pierce')
    expect(weaponEffectFor({ name: 'Warhammer', damageType: 'bludgeoning' })).toBe('bludgeon')
    expect(weaponEffectFor({ name: 'Javelin', kind: 'ranged', damageType: 'piercing' })).toBe('javelin')
    expect(weaponEffectFor({ name: 'Javelin', kind: 'melee', damageType: 'piercing' })).toBe('pierce')
    expect(weaponEffectFor({ name: 'Longbow', kind: 'ranged', damageType: 'piercing', ammo: 'arrows' })).toBe('arrow')
    expect(weaponEffectFor({ name: 'Light Crossbow', damageType: 'piercing' })).toBe('bolt')
    expect(weaponEffectFor({ name: 'Sling', damageType: 'bludgeoning' })).toBe('stone')
    expect(weaponEffectFor({ name: 'Fire Breath', damageType: 'fire' })).toBeUndefined()
  })
})
