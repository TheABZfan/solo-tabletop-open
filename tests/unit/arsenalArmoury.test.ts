import { describe, expect, it } from 'vitest'
import { creatureSvg } from '../../src/shared/creatureArt'
import { twoHanded } from '../../src/shared/creatures/gear'
import { ARSENAL_ONE_HANDED, ARSENAL_TWO_HANDED, ARSENAL_WEAPONS } from '../../src/shared/creatures/arsenal'
import { ARMOURY } from '../../src/shared/creatures/armoury'

const ok = (svg: string): void => {
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/)
  expect((svg.match(/<g[\s>]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length)
}
const person = (options: Record<string, unknown>, preset = 'steel', phase = 0.3): string => creatureSvg({ template: 'person', preset, options: options as never }, { base: true, phase })

describe('2e weapons and armour for person sprites', () => {
  it('draws every new weapon, lit and unlit, at several phases, with and without a shield (and 4 more)', () => {
    // draws every new weapon, lit and unlit, at several phases, with and without a shield
    {
      const plain = person({ weapon: 'none' })
      for (const weapon of ARSENAL_WEAPONS)
        for (const phase of [0, 0.3, 0.75]) {
          const svg = person({ weapon, lit: phase > 0.5 }, 'steel', phase)
          ok(svg)
          expect(svg).not.toBe(plain)
          ok(person({ weapon, shield: 'heater' }, 'leather', phase))
        }
    }

    // knows which weapons need both hands
    for (const w of ARSENAL_ONE_HANDED) expect(twoHanded(w)).toBe(false)
    for (const w of ARSENAL_TWO_HANDED) expect(twoHanded(w)).toBe(true)
    expect(twoHanded('javelin')).toBe(false)
    // a two-handed weapon slings the shield on the back
    expect(person({ weapon: 'bo-staff', shield: 'round' })).toBe(person({ weapon: 'bo-staff', shield: 'round', shieldOn: 'back' }))

    // draws every new armour with every pauldron choice, helms, surcoat and cloak
    for (const armour of ARMOURY) {
      for (const pauldrons of ['auto', 'layered', 'round', 'spiked', 'none']) ok(person({ armour, pauldrons }))
      for (const helm of ['cap', 'nasal', 'great', 'none']) ok(person({ armour, helm, surcoat: true, cloak: 'fur' }))
      ok(person({ armour, ancestry: 'tengu' }, 'leather'))
      expect(person({ armour })).not.toBe(person({ armour: 'mail' }))
    }

    // gives a chain shirt a coif under an open helm, and half plate a gorget
    expect(person({ armour: 'chain-shirt', helm: 'nasal' })).toContain('url(#ppml)')
    expect(person({ armour: 'half-plate' })).toContain('rx="20" ry="17.5"')

    // puts a quiver of bolts on the back with any crossbow
    expect(person({ weapon: 'hand-crossbow' })).not.toBe(person({ weapon: 'hand-crossbow', back: 'none' }))
    expect(person({ weapon: 'repeating-crossbow' })).not.toBe(person({ weapon: 'repeating-crossbow', back: 'none' }))
  })
})
