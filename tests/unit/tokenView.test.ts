import { describe, expect, it } from 'vitest'
import { TokenSchema, healthLost, hpMode, injuryStage, tokenView } from '../../src/shared/scene'

const tok = (more: Record<string, unknown>) => TokenSchema.parse({ id: 'x', name: 'X', owner: 'gm', cell: 'A1', ...more })

describe('what the player sees of a token', () => {
  it('works out injury stages from HP (and 4 more)', () => {
    // works out injury stages from HP
    expect(injuryStage({ current: 20, max: 20 })).toBeUndefined()
    expect(injuryStage({ current: 19, max: 20 })).toBe('hurt')
    expect(injuryStage({ current: 11, max: 20 })).toBe('hurt')
    expect(injuryStage({ current: 10, max: 20 })).toBe('bloodied')
    expect(injuryStage({ current: 6, max: 20 })).toBe('bloodied')
    expect(injuryStage({ current: 5, max: 20 })).toBe('badly')
    expect(injuryStage({ current: 1, max: 20 })).toBe('badly')
    expect(injuryStage({ current: 0, max: 20 })).toBe('down')

    // shows injury marks but not HP on enemies by default
    {
      const v = tokenView(tok({ hp: { current: 4, max: 11 } }))
      expect(v.hp).toBeUndefined()
      expect(v.injury).toBe('bloodied')
      expect(hpMode(tok({}))).toBe('bloodied')
      // Unhurt: no mark.
      expect(tokenView(tok({ hp: { current: 11, max: 11 } })).injury).toBeUndefined()
      // The GM can still hide everything.
      const hidden = tokenView(tok({ hp: { current: 4, max: 11 }, showHp: 'none' }))
      expect(hidden.injury).toBeUndefined()
      expect(hidden.hp).toBeUndefined()
    }

    // darkens the rim by exact HP on his side, and only by stage on enemies
    {
      expect(healthLost(tokenView(tok({ owner: 'player', hp: { current: 9, max: 30 } })))).toBeCloseTo(0.7)
      const enemy = (current: number): number => healthLost(tokenView(tok({ hp: { current, max: 100 } })))
      expect(enemy(100)).toBe(0)
      expect(enemy(49)).toBe(enemy(26))
      expect(enemy(25)).toBeGreaterThan(enemy(26))
      expect(healthLost(tokenView(tok({ hp: { current: 4, max: 11 }, showHp: 'none' })))).toBe(0)
    }

    // shows HP bars on the player's tokens and on companions, with their marks
    {
      const pc = tokenView(tok({ owner: 'player', hp: { current: 0, max: 30 } }))
      expect(pc.hp).toEqual({ current: 0, max: 30 })
      expect(pc.injury).toBe('down')
      const linked = { hp: { current: 7, max: 22 }, conditions: ['Poisoned'], kind: 'companion' }
      const mira = tokenView(tok({ sheet: 'mira' }), linked)
      expect(mira.companion).toBe(true)
      expect(mira.hp).toEqual({ current: 7, max: 22 })
      expect(mira.injury).toBe('bloodied')
      expect(mira.conditions).toEqual(['Poisoned'])
      // A GM token linked to an NPC sheet is not a companion: marks only.
      const npc = tokenView(tok({ sheet: 'cap' }), { ...linked, kind: 'npc' })
      expect(npc.hp).toBeUndefined()
      expect(npc.injury).toBe('bloodied')
    }

    // passes the description on
    expect(tokenView(tok({ description: 'A hulking ogre.' })).description).toBe('A hulking ogre.')
    expect(tokenView(tok({})).description).toBeUndefined()
  })
})
