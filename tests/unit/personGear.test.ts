import { describe, expect, it } from 'vitest'
import { readLook } from '../../src/shared/spriteWords'
import { creatureSvg } from '../../src/shared/creatureArt'
import { PEOPLE_OPTIONS } from '../../src/shared/creatures/people'
import { BACK_GEAR, CRESTS, OFFHAND, PAULDRONS, SHIELDS, SHIELD_FACES, SHIELD_SIZES, twoHanded } from '../../src/shared/creatures/gear'

const ok = (svg: string): void => {
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/)
  expect((svg.match(/<g[\s>]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length)
}
const person = (options: Record<string, unknown>, preset = 'steel'): string => creatureSvg({ template: 'person', preset, options: options as never }, { base: true, phase: 0.3 })

describe('person equipment', () => {
  it('keeps the old option values valid (and 5 more)', () => {
    // keeps the old option values valid
    for (const v of ['none', 'heater', 'round', 'buckler', 'floating']) expect(PEOPLE_OPTIONS.shield.values).toContain(v)
    for (const v of ['greatsword', 'longsword', 'shortsword', 'warhammer', 'morningstar', 'mace', 'handaxe', 'greataxe', 'glaive', 'halberd', 'spear', 'staff', 'bow', 'crossbow', 'dagger', 'pitchfork', 'basket', 'sack', 'lantern', 'broom', 'book', 'none'])
      expect(PEOPLE_OPTIONS.weapon.values).toContain(v)
    for (const v of ['none', 'hand', 'sun', 'horn', 'star']) expect(PEOPLE_OPTIONS.shieldMark.values).toContain(v)
    for (const v of ['none', 'hand', 'sun', 'horn', 'star', 'kettle']) expect(PEOPLE_OPTIONS.mark.values).toContain(v)

    // draws every shield in every size and face, on the arm and on the back
    for (const shield of SHIELDS)
      for (const shieldSize of SHIELD_SIZES)
        for (const shieldFace of SHIELD_FACES) {
          ok(person({ shield, shieldSize, shieldFace, shieldMark: 'wolf' }))
          ok(person({ shield, shieldSize, shieldFace, shieldOn: 'back', weapon: 'greatsword' }))
        }

    // draws off-hand weapons, back gear, crests and pauldrons
    for (const offhand of OFFHAND) ok(person({ offhand, weapon: 'shortsword' }))
    for (const back of BACK_GEAR) ok(person({ back, weapon: 'bow' }))
    for (const crest of CRESTS) ok(person({ crest, helm: 'visor-up' }))
    for (const pauldrons of PAULDRONS) for (const armour of ['plate', 'mail', 'leather', 'studded', 'hide', 'padded', 'coat', 'robe', 'clothes']) ok(person({ pauldrons, armour }))

    // slings the shield on the back when both hands hold the weapon
    expect(twoHanded('greatsword')).toBe(true)
    expect(twoHanded('spear')).toBe(false)
    expect(twoHanded('longsword')).toBe(false)
    // a shield on the arm leaves no hand for an off-hand weapon
    expect(person({ shield: 'heater', offhand: 'dagger' })).toBe(person({ shield: 'heater' }))

    // holds a two-handed weapon in one hand when asked, freeing the left for a shield or a second weapon
    {
      const back = person({ weapon: 'greatsword', shield: 'heater', shieldOn: 'back' })
      expect(person({ weapon: 'greatsword', shield: 'heater' })).toBe(back)
      const armed = person({ weapon: 'greatsword', shield: 'heater', oneHanded: true })
      ok(armed)
      expect(armed).not.toBe(back)
      ok(person({ weapon: 'maul', offhand: 'dagger', oneHanded: true }))
      expect(person({ weapon: 'maul', offhand: 'dagger', oneHanded: true })).not.toBe(person({ weapon: 'maul', oneHanded: true }))
      // a bow still needs both hands
      expect(person({ weapon: 'longbow', shield: 'round', oneHanded: true })).toBe(person({ weapon: 'longbow', shield: 'round' }))
      expect(readLook('a greatsword in one hand and a kite shield').options).toMatchObject({ weapon: 'greatsword', oneHanded: true, shield: 'kite' })
    }

    // draws mail with a coif under open helms, and a surcoat over any armour
    for (const helm of ['coif', 'cap', 'kettle', 'nasal', 'open', 'great', 'none'])
      for (const surcoat of [false, true]) ok(person({ armour: 'mail', helm, surcoat, cloak: 'none', mark: 'star' }))
    for (const armour of ['plate', 'leather', 'robe']) ok(person({ armour, surcoat: true }))
    expect(person({ armour: 'mail', helm: 'nasal' })).toContain('url(#ppml)')
  })
})
