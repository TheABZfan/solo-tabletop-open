import { describe, expect, it } from 'vitest'
import { creatureSvg } from '../../src/shared/creatureArt'
import { WEAR, WEAR_HATS, WRAPS } from '../../src/shared/creatures/seasonwear'
import { FOLK_LOOK_IDS, FOLK_SEASONS, checkFolk, folkRecipe, likelyWoman, seasonOfWords } from '../../src/shared/folk'
import { autoRecipe, autoSprite, recipeKey } from '../../src/shared/spriteRules'

const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length
function wellFormed(svg: string): void {
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/)
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg.endsWith('</svg>')).toBe(true)
  expect(count(svg, /<g[\s>]/g)).toBe(count(svg, /<\/g>/g))
}
const person = (options: Record<string, string | number | boolean>, colors?: Record<string, string>): string =>
  creatureSvg({ template: 'person', preset: 'linen', options, ...(colors ? { colors } : {}) }, { phase: 0.3, base: true })

describe('everyday things folk carry', () => {
  it('lights a lantern on a pole', () => {
    expect(person({ weapon: 'pole-lantern' })).toContain('#ffd36a')
  })
})

describe('clothes for every season', () => {
  it('draws every garment with every hat, wrap and cloak; takes any colour for clothes, shirt, hat and wrap', () => {
    // draws every garment with every hat, wrap and cloak
    for (const armour of WEAR)
      for (const helm of [...WEAR_HATS, 'hood', 'none'])
        for (const wrap of WRAPS) wellFormed(person({ armour, helm, wrap, cloak: wrap === 'none' ? 'hooded' : 'short' }))

    // takes any colour for clothes, shirt, hat and wrap
    {
      const svg = person({ armour: 'vest', helm: 'wool-cap', wrap: 'scarf' }, { armour: '#e070b0', shirt: '#f0f0ff', hat: '#30c0c0', wrap: '#123456' })
      for (const c of ['#e070b0', '#f0f0ff', '#30c0c0', '#123456']) expect(svg).toContain(c)
    }
  })
})

describe('dressing townsfolk', () => {
  it('dresses every look in every season (and 5 more)', () => {
    // dresses every look in every season
    for (const look of FOLK_LOOK_IDS)
      for (const season of FOLK_SEASONS)
        for (const n of [1, 2, 3]) wellFormed(creatureSvg(folkRecipe({ look, season, n }), { base: true }))

    // gives each named townsperson their own clothes
    {
      const names = ['Old Cobb', 'Martha', 'Tobias Venn', 'Goody Pell', 'Aldric', 'Hilde', 'Bram', 'Rosalind', 'Wat', 'Edda']
      const keys = new Set(names.map((name) => recipeKey(autoRecipe({ name }))))
      expect(keys.size).toBe(names.length)
      // and always the same ones
      expect(recipeKey(autoRecipe({ name: 'Old Cobb' }))).toBe(recipeKey(autoRecipe({ name: 'Old Cobb' })))
    }

    // tells women by their names when nothing else does
    expect(likelyWoman('Martha')).toBe(true)
    expect(likelyWoman('Goody Pell')).toBe(true)
    expect(likelyWoman('Old Mother Hubb')).toBe(true)
    expect(likelyWoman('Master Tobin')).toBe(false)
    expect(likelyWoman('Old Cobb')).toBeUndefined()
    expect(autoRecipe({ name: 'Martha' }).options?.beard).toBe('none')

    // dresses for the season on the calendar
    {
      const names = ['Old Cobb', 'Martha', 'Tobias Venn', 'Goody Pell', 'Aldric', 'Hilde', 'Bram', 'Rosalind', 'Villager 1', 'Villager 2', 'Villager 3', 'Villager 4']
      const winter = names.map((name) => autoRecipe({ name, season: 'winter' }).options ?? {})
      const summer = names.map((name) => autoRecipe({ name, season: 'summer' }).options ?? {})
      // winter: warm coats, fur hats and hoods, scarves and shawls, no sun hats or shirtsleeves
      expect(winter.some((o) => o.armour === 'winter-coat')).toBe(true)
      expect(winter.some((o) => ['fur-hat', 'fur-hood', 'wool-cap', 'hood'].includes(String(o.helm)))).toBe(true)
      expect(winter.every((o) => !['sun-hat', 'straw-hat'].includes(String(o.helm)) && o.armour !== 'shirt' && o.armour !== 'sundress')).toBe(true)
      // summer: no cloaks, no winter things
      expect(summer.every((o) => o.cloak === 'none' && o.armour !== 'winter-coat' && !['fur-hat', 'fur-hood'].includes(String(o.helm)))).toBe(true)
      expect(summer.some((o) => o.armour === 'shirt' || o.armour === 'sundress')).toBe(true)
    }

    // reads the season from the calendar’s names and the card’s words
    expect(seasonOfWords('Deepwinter')).toBe('winter')
    expect(seasonOfWords('Highsummer')).toBe('summer')
    expect(seasonOfWords('Harvestide')).toBe('autumn')
    expect(seasonOfWords('Spring')).toBe('spring')
    expect(seasonOfWords('The Rains')).toBeUndefined()
    // a card that says "wrapped in furs" dresses for winter whatever the calendar says
    expect(autoRecipe({ name: 'Wat', look: 'an old man wrapped in furs', season: 'summer' }).options?.armour).not.toBe('shirt')
    expect(autoSprite({ name: 'Wat', owner: 'gm', season: 'winter' }).template).toBe('person')

    // takes any clothes colour from the GM
    expect(folkRecipe({ look: 'townsfolk', clothes: '#E070B0' }).colors.armour).toBe('#e070b0')
    expect(folkRecipe({ look: 'townsfolk', clothes: 'pink', accent: 'navy' }).colors.cloak).toBe('#26304e')
    expect(folkRecipe({ look: 'townsfolk', clothes: 'teal' }).preset).toBe('teal')
    expect(checkFolk({ clothes: 'sparkly' })).toMatch(/No clothes colour/)
    expect(checkFolk({ season: 'monsoon' })).toMatch(/season is/)
    expect(checkFolk({ clothes: '#123abc', accent: 'gold', season: 'winter' })).toBeNull()
  })
})
