import { describe, expect, it } from 'vitest'
import { creatureSvg, resolveCreature } from '../../src/shared/creatureArt'
import { PEOPLE_OPTIONS } from '../../src/shared/creatures/people'
import { autoRecipe } from '../../src/shared/spriteRules'
import { readLook } from '../../src/shared/spriteWords'

const person = (options: Record<string, unknown>, colors: Record<string, string> = {}, fallen?: 'dead'): string => creatureSvg({ template: 'person', preset: 'steel', options: options as never, colors }, { phase: 0.3, ...(fallen ? { fallen } : {}) })
const HATS = PEOPLE_OPTIONS.helm.values.filter((h) => h !== 'none')

describe('hats and helmets', () => {
  it('every one of them takes any colour, and a feather of any colour, standing or fallen', () => {
    for (const helm of HATS) {
      const plain = person({ helm })
      expect(person({ helm }, { hat: '#30c0c0' }), helm).not.toBe(plain)
      const feathered = person({ helm, feather: 'single' }, { feather: '#e070b0' })
      expect(feathered, helm).toContain('#e070b0')
      expect(person({ helm, feather: 'ostrich' }, { feather: '#e070b0' }, 'dead'), helm).toContain('#e070b0')
    }
    for (const feather of PEOPLE_OPTIONS.feather.values.slice(1)) expect(person({ feather }, { feather: '#e070b0' })).toMatch(/#e070b0/)
  })

  it('straw, gold and steel keep their own colour until one is chosen', () => {
    expect(person({ helm: 'straw-hat' }, { cloak: '#30c0c0' })).toContain('#d8bc6a')
    expect(person({ helm: 'straw-hat' }, { hat: '#30c0c0' })).not.toContain('#d8bc6a')
    // painting a helmet leaves the armour steel
    expect(person({ helm: 'open', armour: 'plate' }, { hat: '#30c0c0' })).toContain('#8a9098')
  })

  it('reads hats, feathers and crests with their colours from the words', () => {
    expect(readLook('a man in a blue hat with a long white feather')).toMatchObject({ options: { helm: 'hat', feather: 'long' }, colors: { hat: '#2f5f9e', feather: '#f2efe6' } })
    expect(readLook('a green beret, a red feather in the band')).toMatchObject({ options: { helm: 'beret', feather: 'single' }, colors: { feather: '#a8322b' } })
    expect(readLook('mail and a black-plumed helm')).toMatchObject({ options: { helm: 'open', crest: 'plume' }, colors: { plume: '#1a1714' } })
    // feathers that are not on the head are nobody's hat
    expect(readLook('a tengu with black feathers and a dagger').options.feather).toBeUndefined()
    expect(readLook('a soldier under the king’s banner').options.weapon).toBeUndefined()
  })
})

describe('a legion in the old Roman manner', () => {
  const auto = (name: string, look?: string) => autoRecipe({ name, type: 'humanoid', look }).options
  it('dresses each rank in its own kit, and takes plain words to mean the legion’s kind', () => {
    expect(auto('Legionary 1')).toMatchObject({ armour: 'segmented', helm: 'legion-helm', weapon: 'gladius', shield: 'scutum' })
    expect(auto('Centurion Vara')).toMatchObject({ crest: 'crosswise', offhand: 'vine-staff' })
    expect(auto('Tribune Sela')).toMatchObject({ armour: 'cuirass-field', cloak: 'none' })
    expect(auto('Aquilifer')).toMatchObject({ helm: 'beast-pelt', weapon: 'eagle-standard' })
    expect(auto('Senator Pell')).toMatchObject({ armour: 'toga', weapon: 'none' })
    expect(auto('Legionary 2', 'a legionary with sword, shield and helmet')).toMatchObject({ helm: 'legion-helm', weapon: 'gladius', shield: 'scutum' })
    expect(auto('Legionary 2', 'a legionary with a battered round shield and an axe')).toMatchObject({ weapon: 'battleaxe', shield: 'round' })
  })
  it('reads the kind of lorica, and leaves its cloak off unless one is given', () => {
    const worn = (look: string) => readLook(look).options.armour
    expect(worn('in a lorica musculata')).toBe('muscle-cuirass')
    expect(worn('wearing a bronze cuirass embossed with an eagle')).toBe('cuirass-eagle')
    expect(worn('a leather cuirass')).toBe('cuirass-leather')
    expect(worn('lorica segmentata with scale shoulders')).toBe('segmented-scaled')
    expect(worn('a parade lorica')).toBe('segmented-parade')
    const cloak = (options: Record<string, string>) => resolveCreature({ template: 'person', options }).o.cloak
    expect(cloak({ armour: 'cuirass-lion' })).toBe('none')
    expect(cloak({ armour: 'cuirass-lion', cloak: 'plain' })).toBe('plain')
    expect(cloak({ armour: 'mail' })).toBe('plain')
  })
})
