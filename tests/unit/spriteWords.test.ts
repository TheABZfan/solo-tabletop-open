import { describe, expect, it } from 'vitest'
import { describePerson, heldFromAttacks, lookMismatches, readLook } from '../../src/shared/spriteWords'
import { autoRecipe } from '../../src/shared/spriteRules'
import { creatureSvg } from '../../src/shared/creatureArt'

const auto = (name: string, look: string, extra: Record<string, unknown> = {}) => autoRecipe({ name, type: 'humanoid', look, ...extra })

describe('reading a description', () => {
  it('reads what is in the hands, longest names first (and 5 more)', () => {
    // reads what is in the hands, longest names first
    expect(readLook('A woman in an oilskin hood, winding a heavy crossbow.').options.weapon).toBe('crossbow')
    expect(readLook('A big bald man with a longbow and a hanger').options).toMatchObject({ weapon: 'longbow' })
    expect(readLook('two short swords, a sack over one shoulder').options).toMatchObject({ weapon: 'shortsword', offhand: 'shortsword' })
    expect(readLook('a long iron-shod boat-hook').options.weapon).toBe('boat-hook')
    expect(readLook('a guard leaning on his partisan').options.weapon).toBe('partisan')
    expect(readLook('an iron bale-hook in one fist').options.weapon).toBe('cargo-hook')
    expect(readLook('a drill-cane under his arm').options.weapon).toBe('walking-stick')

    // puts what is in the hand before what is stowed, and weapons before goods
    expect(readLook('a gutting knife in his belt and a salt shovel in his hands').options.weapon).toBe('shovel')
    expect(readLook('crouched behind the barrels with a crossbow across his knees').options.weapon).toBe('crossbow')

    // does not take other words for weapons
    expect(readLook('hauling at the anchor cable over the bow').options.weapon).toBeUndefined()
    expect(readLook('a sword-weight on the left hip').options.weapon).toBe('longsword')
    expect(readLook('bowing low, hooked nose').options.weapon).toBeUndefined()

    // reads armour (worn under a coat still counts), clothes, head, hair, build and sex
    {
      expect(readLook('good old plate under a grey coat').options.armour).toBe('plate')
      expect(readLook('mail, shield, spear').options).toMatchObject({ armour: 'mail', shield: 'round', weapon: 'spear' })
      expect(readLook('a gaunt sexton in a patched black habit').options).toMatchObject({ armour: 'robe', build: 'skinny' })
      const w = readLook('A big bargeman in a tarred oilskin with the hood thrown back, bald head shining')
      expect(w.options).toMatchObject({ armour: 'coat', build: 'built', hair: 'bald' })
      expect(w.options.helm).not.toBe('hood')
      expect(readLook('compact and wind-burned in a knitted cap').options.helm).toBe('wool-cap')
      expect(readLook('a rangy woman in a leather apron').options).toMatchObject({ apron: true, build: 'skinny' })
      expect(readLook('a rangy woman in a leather apron').options.armour).toBeUndefined()
      expect(readLook('a rangy woman in a leather apron').sex).toBe('woman')
      expect(readLook('a lanky man; she nods').sex).toBe('man')
      // each of the builds, and adjectives that are about something else
      expect(['a very fat merchant', 'a plump cook', 'a burly smith', 'a hulking brute'].map((w) => readLook(w).options.build)).toEqual(['obese', 'stout', 'built', 'huge'])
      expect(readLook('a man with a fat purse, stout boots and a thin smile').options.build).toBeUndefined()
      expect(readLook('a bare-chested wrestler').options.bare).toBe('chest')
      expect(readLook('a lady in a sleeveless blue dress').options).toMatchObject({ armour: 'dress', bare: 'sleeveless' })
    }

    // reads colours for the right part
    expect(readLook('A grey-coated soldier').colors.armour).toBe('#7d7b75')
    expect(readLook('A broad woman in grey').colors.armour).toBe('#7d7b75')
    expect(readLook('a long grey braid').colors.hair).toBeDefined()
    expect(readLook('in a red cloak').colors.cloak).toBe('#a8322b')

    // lists what no sprite part can show
    expect(readLook('silver candlesticks stuffed in his belt, an eyepatch').notDrawn).toEqual(expect.arrayContaining(['candlesticks', 'eyepatch']))
  })

  it('reads weapons from sheet attack names', () => {
    expect(heldFromAttacks(['Bale-hook', 'Fist'])).toEqual(['cargo-hook'])
    expect(heldFromAttacks(['Elemental Blast', 'Claw'])).toEqual([])
  })
})

describe('auto sprites follow the description', () => {
  it('arms and armours people the words arm (no felt-hat townsman) (and 5 more)', () => {
    // arms and armours people the words arm (no felt-hat townsman)
    {
      const r = auto('Rolf', 'Rolf: ex-Blackwater foot in captured half plate, a greatsword.')
      expect(r.options).toMatchObject({ armour: 'half-plate', weapon: 'greatsword' })
      expect(r.options?.helm).not.toBe('hat')
      expect(r.reason).toContain('description')
    }

    // keeps a crossbow a crossbow even for a bowman by role
    expect(auto('Skiff Crossbowman 1', 'A hunched figure with a heavy crossbow braced on the gunwale.').options?.weapon).toBe('crossbow')

    // drops the role shield when the words name another weapon
    {
      const r = auto('Saltback 3', 'A grey-coated soldier with a salt-white rag and a short axe.')
      expect(r.options).toMatchObject({ weapon: 'handaxe', shield: 'none' })
      expect(r.colors?.armour).toBe('#7d7b75')
    }

    // matches role words only as whole words
    // "watching" is no town watch, "shed-watchman" is a watchman (folk), not a soldier with a spear
    expect(auto('Elder', 'An ancient grey-scaled lizardfolk on a reed litter, watching with half-shut eyes.').options?.weapon).not.toBe('spear')
    expect(auto("Old Hobb, Quell's shed-watchman", 'A bent old raker in a smock.').options?.armour).not.toBe('mail')

    // uses the sheet attacks when the words name no weapon
    expect(auto('Wenzel Gaunt', 'A big bargeman, he gives the orders.', { attacks: ['Bale-hook', 'Fist'] }).options?.weapon).toBe('cargo-hook')

    // gives a woman no beard and keeps a beast-headed ancestry its own colours
    {
      expect(auto('Dugga', 'an orc woman of middle years, a long grey braid, her own mail and a greatsword').options?.beard).toBe('none')
      const k = auto('Kaa-Veck', 'A long-beaked, black-feathered tengu in a salt-paled sea-coat, a cutlass at her hip.')
      expect(k.options).toMatchObject({ ancestry: 'tengu', weapon: 'scimitar', armour: 'coat' })
    }
  })

  it('draws the new hooks', () => {
    for (const weapon of ['boat-hook', 'cargo-hook']) {
      const svg = creatureSvg({ template: 'person', options: { weapon } })
      expect(svg.length).toBeGreaterThan(500)
    }
  })
})

describe('saying what a sprite shows', () => {
  it('describes a person in plain words; flags plain contradictions only', () => {
    // describes a person in plain words
    {
      const d = describePerson({ armour: 'coat', helm: 'hood', weapon: 'crossbow', build: 'slim' }, { armour: '#7d7b75' })
      expect(d).toContain('grey coat')
      expect(d).toContain('hood')
      expect(d).toContain('crossbow')
    }

    // flags plain contradictions only
    {
      const said = readLook('A woman in an oilskin hood winding a heavy crossbow.')
      expect(lookMismatches({ weapon: 'bow', helm: 'hood', armour: 'coat' }, said)).toEqual([expect.stringContaining('crossbow')])
      expect(lookMismatches({ weapon: 'crossbow', helm: 'hood', armour: 'coat' }, said)).toEqual([])
      expect(lookMismatches({ weapon: 'crossbow', helm: 'none', armour: 'coat', beard: 'full' }, said).join(' ')).toMatch(/hood.*beard|beard.*hood/s)
      expect(lookMismatches({ build: 'obese', figure: 'man' }, readLook('a gaunt woman'))).toHaveLength(2)
      expect(lookMismatches({ build: 'stout' }, readLook('a burly man'))).toEqual([])
      // swords look alike on a token
      expect(lookMismatches({ weapon: 'longsword' }, readLook('a cutlass'))).toEqual([])
    }
  })
})
