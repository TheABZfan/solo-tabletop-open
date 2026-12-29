import { describe, expect, it } from 'vitest'
import { creatureSvg } from '../../src/shared/creatureArt'
import { ANCESTRIES, ANCESTRY_IDS, ancestryOf, partsOf } from '../../src/shared/creatures/ancestries'
import { PEOPLE_OPTIONS } from '../../src/shared/creatures/people'
import { checkFolk, folkRecipe } from '../../src/shared/folk'
import { autoRecipe, autoSprite } from '../../src/shared/spriteRules'

const clean = (svg: string): void => {
  expect(svg).toMatch(/^<svg/)
  expect(svg).not.toMatch(/NaN|undefined|Infinity/)
}

describe('ancestry sprites', () => {
  it('draws every ancestry, bare-headed, helmed, hooded and hatted, through the idle loop (and 2 more)', () => {
    // draws every ancestry, bare-headed, helmed, hooded and hatted, through the idle loop
    for (const id of ANCESTRY_IDS)
      for (const helm of ['none', 'open', 'great', 'hood', 'hat', 'kerchief', 'coif'])
        for (const phase of [0, 0.4, 0.8]) clean(creatureSvg({ template: 'person', options: { ancestry: id, helm, weapon: 'spear' }, side: 'party' }, { base: true, phase }))
    // Several tails at once.
    for (const tail of PEOPLE_OPTIONS.tail.values) clean(creatureSvg({ template: 'person', options: { tail, tails: 4 } }, { phase: 0.3 }))

    // an ancestry changes the drawing; the GM can still take a part off
    {
      const plain = creatureSvg({ template: 'person' })
      const tengu = creatureSvg({ template: 'person', options: { ancestry: 'tengu' } })
      expect(tengu).not.toBe(plain)
      expect(partsOf({ ancestry: 'catfolk' }).tail).toBe('cat')
      expect(partsOf({ ancestry: 'catfolk', tail: 'none' }).tail).toBe('none')
      expect(partsOf({ ancestry: 'centaur' }).lower).toBe('horse')
      expect(partsOf({ ancestry: 'kitsune', tails: 3 }).tails).toBe(3)
      expect(partsOf({ head: 'bird' }).head).toBe('bird')
      // a centaur is drawn on a horse's body (wider than a person)
      expect(creatureSvg({ template: 'person', options: { ancestry: 'centaur' } }).length).toBeGreaterThan(plain.length)
    }

    // every ancestry has colours, a label and a matching word
    for (const id of ANCESTRY_IDS) {
      const a = ANCESTRIES[id]
      expect(a.skins.length).toBeGreaterThan(0)
      expect(a.hairs.length).toBeGreaterThan(0)
      expect(a.label.length).toBeGreaterThan(3)
      for (const v of a.skins.concat(a.hairs, a.coats ?? [])) expect(v).toMatch(/^#[0-9a-f]{6}$/)
      expect(ancestryOf(id)).toBe(id)
    }
    expect(ancestryOf('Skyborn Tengu')).toBe('tengu')
    expect(ancestryOf('Amurrun')).toBe('catfolk')
    expect(ancestryOf('Ysoki')).toBe('ratfolk')
    expect(ancestryOf('Iruxi')).toBe('lizardfolk')
    expect(ancestryOf('Grippli')).toBe('tripkee')
    expect(ancestryOf('Hobgoblin')).toBeUndefined()
    expect(ancestryOf('Goblin Warrior')).toBe('goblin')
    expect(ancestryOf('Human')).toBeUndefined()
  })
})

describe('automatic sprites by ancestry', () => {
  it('names an ancestry: a person of that kind, dressed by role (and 4 more)', () => {
    // names an ancestry: a person of that kind, dressed by role
    {
      const t = autoRecipe({ name: 'Tengu Scout 1' })
      expect(t.template).toBe('person')
      expect(t.options?.ancestry).toBe('tengu')
      expect(t.options?.weapon).toBe('bow')
      expect(t.baseShape).toBe('disc')
      // not a dragon: the ancestry in the name wins over monster words
      expect(autoRecipe({ name: 'Kobold Dragon Mage' }).options?.ancestry).toBe('kobold')
      expect(autoRecipe({ name: 'Gnoll Hunter' }).options?.ancestry).toBe('kholo')
      expect(autoRecipe({ name: 'Minotaur' }).options?.build).toBe('huge')
      expect(autoRecipe({ name: 'Sprite' }).options?.ancestry).toBe('sprite')
      expect(autoRecipe({ name: 'Automaton Sentinel' }).options?.ancestry).toBe('automaton')
      const c = autoRecipe({ name: 'Centaur Outrider' })
      expect(c.options?.ancestry).toBe('centaur')
      expect(c.options?.cloak).toBe('none')
    }

    // takes the everyday look of common folk ("Catfolk Merchant")
    {
      const r = autoRecipe({ name: 'Catfolk Merchant' })
      expect(r.options?.ancestry).toBe('catfolk')
      expect(['book', 'purse', 'letter']).toContain(r.options?.weapon)
    }

    // reads the ancestry from an NPC card or a linked sheet
    {
      expect(autoRecipe({ name: 'Kaito', look: 'tengu fence, sly' }).options?.ancestry).toBe('tengu')
      expect(autoRecipe({ name: 'Vess', ancestry: 'Ratfolk Deep Rat' }).options?.ancestry).toBe('ratfolk')
      const s = autoSprite({ name: 'Brin', owner: 'gm', ancestry: 'Leshy Gourd Leshy' })
      expect(s.template).toBe('person')
      expect(s.options?.ancestry).toBe('leshy')
    }

    // varies colours by rank number, stably
    {
      const a = autoRecipe({ name: 'Kobold 1' })
      const b = autoRecipe({ name: 'Kobold 2' })
      expect(a.colors?.skin).not.toBe(b.colors?.skin)
      expect(autoRecipe({ name: 'Kobold 2' }).colors).toEqual(b.colors)
    }

    // leaves animals, monsters and other people alone
    {
      expect(autoRecipe({ name: 'Giant Rat' }).template).toBe('animal')
      expect(autoRecipe({ name: 'Giant Spider' }).template).toBe('giant-spider')
      expect(autoRecipe({ name: 'Hobgoblin Soldier' }).options?.ancestry).toBeUndefined()
      expect(autoRecipe({ name: 'Bandit 3' }).options?.ancestry).toBeUndefined()
      expect(autoRecipe({ name: 'Farmer' }).options?.ancestry).toBeUndefined()
      // skeletons keep their kit and get a skull
      const sk = autoRecipe({ name: 'Skeleton 1' })
      expect(sk.options?.ancestry).toBe('skeleton')
      expect(sk.options?.shield).toBe('round')
    }
  })
})

describe('folk with an ancestry', () => {
  it('checks and applies folk.ancestry', () => {
    expect(checkFolk({ ancestry: 'tengu' })).toBeNull()
    expect(checkFolk({ ancestry: 'wolfman' })).toMatch(/No ancestry/)
    const r = folkRecipe({ look: 'innkeeper', ancestry: 'ratfolk', n: 2 })
    expect(r.options.ancestry).toBe('ratfolk')
    expect(r.options.apron).toBe(true)
    expect(r.colors.skin).toBe(ANCESTRIES.ratfolk.skins[1])
  })
})
