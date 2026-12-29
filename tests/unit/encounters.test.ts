import { describe, expect, it } from 'vitest'
import {
  bossCandidates,
  buildPool,
  COOL_DOWN,
  crCap,
  drawEncounter,
  emptyHistory,
  familyOf,
  familyWeight,
  goTogether,
  maxGroup,
  parseTerrain,
  recordEncounter,
  ringOf,
  seedHistory,
  seeded,
  xpBudget,
  type BestiaryData,
  type Creature,
  type IndexEntry
} from '../../src/shared/encounters'

const DATA: BestiaryData = {
  habitats: { 'Guard Drake': ['Any'], 'Forest Ogre': ['Forest', 'Hill'] },
  tropical: ['Jungle Ape'],
  hot: [],
  cold: ['Snow Wolf'],
  exclude: ['Lord Notabeast'],
  families: { 'snow wolf': 'wolf', 'dire wolf': 'wolf', 'abominable yeti': 'yeti' },
  familyPrefixes: ['goblin', 'gnoll']
}

const mm = (name: string, cr: string, rest: string, habitat: string): IndexEntry => ({
  name,
  kind: 'monster',
  book: 'MM',
  pdfPage: 10,
  pdfPages: '10-10',
  summary: `CR ${cr} · ${rest} · AC 13 · HP 20 · Habitat: ${habitat}`
})

/** A small made-up library: enough kinds for every ring, shape and climate rule. */
const ENTRIES: IndexEntry[] = [
  mm('Wolf', '1/4', 'Medium Beast', 'Forest, Grassland, Hill'),
  mm('Dire Wolf', '1', 'Large Beast', 'Forest, Hill'),
  mm('Snow Wolf', '1', 'Medium Beast', 'Arctic'),
  mm('Yeti', '3', 'Large Monstrosity', 'Arctic, Mountain'),
  mm('Abominable Yeti', '9', 'Huge Monstrosity', 'Arctic'),
  mm('Brown Bear', '1', 'Large Beast', 'Forest, Hill'),
  mm('Boar', '1/4', 'Medium Beast', 'Forest, Grassland'),
  mm('Owlbear', '3', 'Large Monstrosity', 'Forest'),
  mm('Dryad', '1', 'Medium Fey', 'Forest'),
  mm('Goblin Warrior', '1/4', 'Small Fey (Goblinoid)', 'Forest, Hill, Underdark'),
  mm('Goblin Boss', '1', 'Small Fey (Goblinoid)', 'Forest, Hill, Underdark'),
  mm('Gnoll Warrior', '1/2', 'Medium Fiend', 'Grassland, Forest'),
  mm('Bandit', '1/8', 'Medium Humanoid', 'Any'),
  mm('Bandit Captain', '2', 'Medium Humanoid', 'Any'),
  mm('Ghoul', '1', 'Medium Undead', 'Any'),
  mm('Swamp Hag', '2', 'Medium Fey', 'Swamp'),
  mm('Giant Crocodile', '5', 'Huge Beast', 'Swamp'),
  mm('Jungle Ape', '2', 'Large Beast', 'Forest'),
  mm('Shark', '2', 'Large Beast', 'Underwater'),
  mm('Lord Notabeast', '5', 'Medium Humanoid', 'Any'),
  mm('Housecat', '0', 'Tiny Beast', 'Urban'),
  { name: 'Guard Drake', kind: 'monster', book: 'VGM', pdfPage: 159, pdfPages: '159-159', summary: 'CR 2 (450 XP) · Medium dragon, unaligned · AC 14' },
  { name: 'Forest Ogre', kind: 'monster', book: 'MFF', pdfPage: 40, pdfPages: '40-40', summary: 'CR 3 (700 XP) · Large giant · AC 12' },
  { name: 'Owl Familiar', kind: 'creature', book: 'PHB', pdfPage: 353, summary: 'CR 0. Tiny beast.' },
  { name: 'Wolf', kind: 'monster', book: 'SRD', path: 'srd/monsters/wolf.md', summary: '[SRD] Medium Beast; CR 1/4 (XP 50)' }
]

const POOL = buildPool(ENTRIES, DATA)
const by = (n: string): Creature => POOL.find((c) => c.name === n)!

describe('XP budget and caps', () => {
  it('follows the DMG 2024 per-character budget; keeps single creatures near the party level', () => {
    // follows the DMG 2024 per-character budget
    expect(xpBudget([5, 5, 5, 5], 'moderate')).toBe(3000)
    expect(xpBudget([1], 'low')).toBe(50)
    expect(xpBudget([20], 'high')).toBe(22000)
    expect(xpBudget([3, 4], 'high')).toBe(400 + 500)

    // keeps single creatures near the party level
    expect(crCap([5, 5, 5, 5], 'low')).toBe(6)
    expect(crCap([5, 5, 5, 5], 'high')).toBe(8)
  })
})

describe('terrain words', () => {
  it('reads habitats, roads and ruins', () => {
    expect(parseTerrain('snowy hills').home).toEqual(['Hill'])
    expect(parseTerrain('pine forest, near the mountains').home.sort()).toEqual(['Forest', 'Mountain'])
    expect(parseTerrain('old ruins')).toMatchObject({ dungeon: true, home: [] })
    expect(parseTerrain('road').home.length).toBeGreaterThan(0)
    expect(() => parseTerrain('somewhere nice')).toThrow(/Unknown terrain/)
  })
})

describe('the pool', () => {
  it('keeps one copy per name (Monster Manual first) and drops summons, CR 0 and excluded names (and 2 more)', () => {
    // keeps one copy per name (Monster Manual first) and drops summons, CR 0 and excluded names
    expect(POOL.filter((c) => c.name === 'Wolf')).toHaveLength(1)
    expect(by('Wolf').book).toBe('MM')
    expect(POOL.find((c) => c.name === 'Housecat')).toBeUndefined()
    expect(POOL.find((c) => c.name === 'Owl Familiar')).toBeUndefined()
    expect(POOL.find((c) => c.name === 'Lord Notabeast')).toBeUndefined()

    // takes habitats from the summary, else the data file, and climate from the lists
    expect(by('Owlbear').habitats).toEqual(['Forest'])
    expect(by('Forest Ogre').habitats).toEqual(['Forest', 'Hill'])
    expect(by('Guard Drake').habitats).toEqual(['Any'])
    expect(by('Snow Wolf').climate).toBe('cold')
    expect(by('Yeti').climate).toBeUndefined()
    expect(by('Abominable Yeti').climate).toBe('cold')
    expect(by('Jungle Ape').climate).toBe('tropical')
    expect(by('Bandit').people).toBe(true)

    // groups families
    expect(familyOf('Dire Wolf', DATA)).toBe('wolf')
    expect(familyOf('Abominable Yeti', DATA)).toBe('yeti')
    expect(familyOf('Goblin Boss', DATA)).toBe('goblin')
    expect(familyOf('Adult White Dragon', DATA)).toBe('white dragon')
    expect(familyOf('White Dragon Wyrmling', DATA)).toBe('white dragon')
    expect(familyOf('Swarm of Wolves', DATA)).toBe('wolf')
    expect(familyOf('Giant Boar', DATA)).toBe('boar')
  })
})

describe('rings and groups', () => {
  const forest = parseTerrain('forest')
  it('puts creatures in rings and keeps sea creatures in the sea; keeps group sizes sensible; only mixes kinds that go together', () => {
    // puts creatures in rings and keeps sea creatures in the sea
    expect(ringOf(by('Owlbear'), forest)).toBe('home')
    expect(ringOf(by('Bandit'), forest)).toBe('neighbours')
    expect(ringOf(by('Ghoul'), forest)).toBe('neighbours')
    expect(ringOf(by('Shark'), forest)).toBeNull()
    expect(ringOf(by('Shark'), parseTerrain('coast'))).toBe('neighbours')

    // keeps group sizes sensible
    expect(maxGroup(by('Bandit Captain'), 8)).toBe(1)
    expect(maxGroup(by('Goblin Boss'), 8)).toBe(1)
    expect(maxGroup(by('Swamp Hag'), 8)).toBe(3)
    expect(maxGroup(by('Owlbear'), 8)).toBeLessThanOrEqual(3)
    expect(maxGroup(by('Wolf'), 8)).toBe(8)

    // only mixes kinds that go together
    expect(goTogether(by('Wolf'), by('Dire Wolf'))).toBe(true)
    expect(goTogether(by('Goblin Boss'), by('Wolf'))).toBe(true)
    expect(goTogether(by('Bandit'), by('Bandit Captain'))).toBe(true)
    expect(goTogether(by('Owlbear'), by('Dryad'))).toBe(false)
    expect(goTogether(by('Shark'), by('Bandit Captain'))).toBe(false)
  })
})

describe('the draw', () => {
  const levels = [4, 4, 4, 4]
  it('fits the budget and never comes back empty (and 4 more)', () => {
    // fits the budget and never comes back empty
    {
      const rng = seeded(3)
      for (let i = 0; i < 100; i++) {
        const h = emptyHistory()
        const e = drawEncounter(POOL, h, { terrain: parseTerrain('forest'), levels }, rng)
        expect(e).not.toBeNull()
        expect(e!.xp).toBeLessThanOrEqual(Math.ceil(e!.budget * 1.15))
        for (const g of e!.groups) expect(g.count).toBeLessThanOrEqual(maxGroup(g.creature, 8))
      }
    }

    // keeps a family out for 5 encounters after it is met
    {
      const rng = seeded(7)
      const h = emptyHistory()
      for (let i = 0; i < 60; i++) {
        const e = drawEncounter(POOL, h, { terrain: parseTerrain('forest, hills'), levels }, rng)!
        for (const g of e.groups) {
          const since = h.encounters.map((x) => x.families.includes(g.creature.family)).lastIndexOf(true)
          if (since >= 0) expect(h.encounters.length - since).toBeGreaterThan(COOL_DOWN)
        }
        recordEncounter(h, e, 'forest', String(i), '')
      }
    }

    // a temperate winter is not arctic: no tropical creatures and cold ones stay rare
    {
      const rng = seeded(11)
      let cold = 0
      let total = 0
      for (let i = 0; i < 300; i++) {
        const e = drawEncounter(POOL, emptyHistory(), { terrain: parseTerrain('forest, hills'), levels, season: 'winter' }, rng)!
        for (const g of e.groups) {
          total++
          expect(g.creature.climate).not.toBe('tropical')
          if (g.creature.climate === 'cold') cold++
        }
      }
      expect(cold / total).toBeLessThan(0.1)
    }

    // real arctic draws do use the cold creatures
    {
      const rng = seeded(5)
      const names = new Set<string>()
      for (let i = 0; i < 100; i++) for (const g of drawEncounter(POOL, emptyHistory(), { terrain: parseTerrain('arctic'), levels, climate: 'cold' }, rng)!.groups) names.add(g.creature.name)
      expect([...names].some((n) => /snow wolf|yeti/i.test(n))).toBe(true)
    }

    // offers three unmet boss candidates
    {
      const h = emptyHistory()
      h.encounters.push({ at: '', source: 'draw', families: ['owlbear'], types: ['Monstrosity'], names: ['Owlbear'] })
      const c = bossCandidates(POOL, h, { terrain: parseTerrain('forest, hills, swamp'), levels }, seeded(2))
      expect(c.length).toBeGreaterThan(0)
      expect(new Set(c.map((x) => x.family)).size).toBe(c.length)
      expect(c.find((x) => x.family === 'owlbear')).toBeUndefined()
    }
  })
})

describe('history from the table log', () => {
  it('counts recent fights and cools families met on many days', () => {
    const lines = []
    for (let d = 1; d <= 6; d++) {
      const day = `2026-11-0${d}`
      lines.push({ time: `${day}T10:00:00Z`, kind: 'hp', text: 'Dire Wolf 2 takes 7 damage' })
      if (d === 6) lines.push({ time: `${day}T11:00:00Z`, kind: 'move', text: 'Owlbear moves 30 ft' })
      lines.push({ time: `${day}T12:00:00Z`, kind: 'move', text: 'Bandit moves' })
      lines.push({ time: `${day}T12:00:00Z`, kind: 'chat', text: 'We talk about yetis' })
    }
    const h = seedHistory(lines, POOL, DATA, '2026-12-01T00:00:00Z')
    expect(h.encounters).toHaveLength(6)
    expect(h.cooled.wolf).toBeGreaterThan(h.encounters.length)
    expect(familyWeight(h, 'wolf')).toBe(0)
    expect(familyWeight(h, 'owlbear')).toBe(0)
    expect(familyWeight(h, 'yeti')).toBeGreaterThan(1)
    expect(h.encounters.some((e) => e.families.includes('bandit'))).toBe(false)
  })
})
