import { describe, expect, it } from 'vitest'
import { CREATURES, CREATURE_IDS, CREATURE_FRAMES, checkOption, creatureSvg, figureScale, softBase, matchCreature, resolveCreature } from '../../src/shared/creatureArt'
import { ArtError, ArtRecipeSchema, artSvg, baseRim, checkArt, CreatureArtSchema, SIDE_COLORS } from '../../src/shared/tokenArt'

const count = (s: string, re: RegExp): number => (s.match(re) ?? []).length

/** Cheap well-formedness checks: no NaN or undefined leaked in, every group closed, no attribute twice (the browser refuses the whole picture). */
function wellFormed(svg: string): void {
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/)
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg.endsWith('</svg>')).toBe(true)
  expect(count(svg, /<g[\s>]/g)).toBe(count(svg, /<\/g>/g))
  expect(svg.match(/<[^>]*?\s([\w:-]+)="[^">]*"(?=[^>]*\s\1=")[^>]*>/)?.[0]).toBeUndefined()
}

describe('creature sprites', () => {
  it('draws every template in every preset, through its whole idle loop', () => {
    for (const id of CREATURE_IDS) {
      const t = CREATURES[id]
      for (const preset of Object.keys(t.presets)) {
        for (let i = 0; i < CREATURE_FRAMES; i += 3) wellFormed(creatureSvg({ template: id, preset }, { phase: i / CREATURE_FRAMES, base: true }))
      }
      // every preset fills every colour slot
      for (const [name, colours] of Object.entries(t.presets)) expect(Object.keys(colours).sort(), `${id} ${name}`).toEqual(Object.keys(t.slots).sort())
    }
  })

  it('keeps the folds of a cloak on the cloth', () => {
    const nums = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
    for (const cloak of ['plain', 'fur', 'torn', 'hooded']) for (const build of ['slim', 'broad']) for (const phase of [0, 0.3, 0.7]) {
      const svg = creatureSvg({ template: 'person', options: { cloak, build } }, { only: 'figure', phase })
      const [, cloth, folds] = svg.match(/<path d="([^"]*)" fill="url\(#[\w-]*k\)"[^>]*\/><path d="([^"]*)"/)!
      const hem = cloth.split(/[QLZ]/).slice(2, -2).map(nums).map((p) => p.slice(-2)).sort((a, b) => a[0] - b[0])
      const ends = folds.split('M').slice(1).map((d) => nums(d).slice(-2))
      expect(ends).toHaveLength(3)
      for (const [x, y] of ends) {
        const i = hem.findIndex((p) => p[0] >= x)
        const [a, b] = [hem[i - 1], hem[i]]
        expect(y, `${cloak} ${build} ${phase}`).toBeLessThan(a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]) - 2)
      }
    }
  })

  it('has ten bodies, and sprites saved before them still draw', () => {
    const svg = (options: Record<string, string>): string => creatureSvg({ template: 'person', options: { armour: 'clothes', weapon: 'none', cloak: 'none', ...options } }, { only: 'figure' })
    const ten = ['man', 'woman'].flatMap((figure) => ['skinny', 'average', 'built', 'stout', 'obese'].map((build) => svg({ figure, build })))
    expect(new Set(ten).size).toBe(10)
    expect(svg({ build: 'slim' })).toBe(svg({ build: 'skinny' }))
    expect(svg({ build: 'normal' })).toBe(svg({}))
    // a dress with nothing said is on a woman; a minotaur keeps its own build
    expect(svg({ armour: 'dress' })).toBe(svg({ armour: 'dress', figure: 'woman' }))
    expect(svg({ ancestry: 'minotaur' })).toBe(svg({ ancestry: 'minotaur', build: 'huge' }))
  })

  it('draws every option value (and 5 more)', () => {
    // draws every option value
    for (const id of CREATURE_IDS) {
      const t = CREATURES[id]
      for (const [k, d] of Object.entries(t.options)) {
        const values: (string | number | boolean)[] = typeof d.default === 'boolean' ? [true, false] : typeof d.default === 'number' ? [d.min!, d.max!] : [...(d.values ?? [])]
        for (const v of values) {
          expect(checkOption(t, k, v)).toBeNull()
          wellFormed(creatureSvg({ template: id, options: { [k]: v } }, { phase: 0.3 }))
        }
      }
    }

    // draws every shield face in a hand (an empty base came from a doubled attribute)
    for (const shieldFace of CREATURES.person.options.shieldFace.values ?? []) wellFormed(creatureSvg({ template: 'person', options: { shield: 'round', shieldFace } }))

    // comes apart for the map: the figure, its shadow, and a base in its side’s muted colour
    {
      const r = { template: 'person', side: 'party' }
      const figure = creatureSvg(r, { only: 'figure' })
      expect(figure).toContain('cs-edge')
      expect(figure).not.toContain('cs-shadow')
      const shadow = creatureSvg(r, { only: 'shadow' })
      expect(shadow).toContain('cs-shadow')
      expect(shadow).not.toContain('cs-edge')
      expect(creatureSvg(r, { base: true })).toContain(`fill="${softBase(SIDE_COLORS.party)}"`)
      // People are enlarged, small folk stay smaller than they are, riders and monsters keep their size.
      expect(figureScale(r)).toBeGreaterThan(figureScale(r, 'small'))
      expect(figureScale({ ...r, mount: {} })).toBe(1)
      expect(figureScale({ template: 'dragon' })).toBe(1)
    }

    // builds odd creatures from parts
    {
      const builds = [
        { body: 'serpent', head: 'eye', legs: 0, wings: 'feathered', tentacles: 5, pattern: 'cracks', glow: true },
        { body: 'insect', head: 'insect', legs: 8, wings: 'insect', tail: 'stinger', horns: 'antlers', eyes: 8 },
        { body: 'upright', head: 'hooded', legs: 2, arms: 'staff', tail: 'tentacle', spikes: true },
        { body: 'blob', head: 'none', legs: 0, tentacles: 10, pattern: 'spots' },
        { body: 'long', head: 'bird', legs: 6, wings: 'bat', tail: 'fan', horns: 'crown', eyes: 1 }
      ]
      for (const options of builds) {
        const r = CreatureArtSchema.parse({ kind: 'creature', template: 'custom', preset: 'shadow', options })
        expect(() => checkArt(r)).not.toThrow()
        wellFormed(artSvg(r))
      }
    }

    // refuses unknown presets, colours and options, and bad values, with the reason
    {
      const bad = (x: object): string => {
        const r = ArtRecipeSchema.parse({ kind: 'creature', template: 'dragon', ...x })
        try {
          checkArt(r)
        } catch (e) {
          expect(e).toBeInstanceOf(ArtError)
          return (e as Error).message
        }
        return ''
      }
      expect(bad({ preset: 'plaid' })).toMatch(/no preset "plaid".*red/)
      expect(bad({ colors: { teeth: '#ffffff' } })).toMatch(/no colour "teeth".*body/)
      expect(bad({ options: { heads: 3 } })).toMatch(/no option "heads"/)
      expect(bad({ options: { horns: 'antlers' } })).toMatch(/horns is one of/)
      expect(bad({ options: { frill: 'yes' } })).toMatch(/on\/off/)
      const hydra = ArtRecipeSchema.parse({ kind: 'creature', template: 'hydra', options: { heads: 12 } })
      expect(() => checkArt(hydra)).toThrow(/2 to 9/)
      expect(ArtRecipeSchema.safeParse({ kind: 'creature', template: 'beholder' }).success).toBe(false)
      expect(ArtRecipeSchema.safeParse({ kind: 'creature', template: 'dragon', colors: { body: 'not a colour' } }).success).toBe(false)
    }

    // takes colours in layers: template preset, then the GM’s own (named colours too)
    {
      const { c, o } = resolveCreature({ template: 'dragon', preset: 'blue', colors: { eye: '#ff0000' }, options: { frill: true } })
      expect(c.body).toBe(CREATURES.dragon.presets.blue.body)
      expect(c.eye).toBe('#ff0000')
      expect(o.frill).toBe(true)
      expect(o.horns).toBe('swept')
      const svg = artSvg(CreatureArtSchema.parse({ kind: 'creature', template: 'dragon', colors: { body: 'crimson' } }))
      expect(svg).toContain('#7d1f2a')
    }
  })

  it('stands on a square base rimmed in its side colour; matches monsters to sprites, with presets and options from the name', () => {
    // stands on a square base rimmed in its side colour
    {
      const r = CreatureArtSchema.parse({ kind: 'creature', template: 'yeti', side: 'ally' })
      expect(baseRim(r)).toBe(SIDE_COLORS.ally)
      expect(artSvg(r)).toContain(`stroke="${SIDE_COLORS.ally}"`)
      expect(baseRim(CreatureArtSchema.parse({ kind: 'creature', template: 'yeti', borderColor: 'gold' }))).toBe('#c9a23a')
      expect(baseRim(ArtRecipeSchema.parse({ kind: 'pixel', palette: { a: '#ff0000' }, grid: ['aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa'], base: true, side: 'neutral' }))).toBe(SIDE_COLORS.neutral)
      expect(baseRim(ArtRecipeSchema.parse({ kind: 'svg' }))).toBeNull()
      // without a base (as on the map, where the window draws the base itself)
      expect(creatureSvg({ template: 'yeti' }, { base: false })).not.toContain('fill-opacity="0.82"')
    }

    // matches monsters to sprites, with presets and options from the name
    expect(matchCreature('Adult Red Dragon')).toEqual({ template: 'dragon', preset: 'red' })
    expect(matchCreature('Ancient Gold Dragon')).toMatchObject({ template: 'dragon', preset: 'gold', options: { frill: true, horns: 'crown' } })
    expect(matchCreature('Dracolich')).toMatchObject({ template: 'dragon', preset: 'bone' })
    expect(matchCreature('Giant Spider')?.template).toBe('giant-spider')
    expect(matchCreature('Phase Spider')).toMatchObject({ template: 'giant-spider', preset: 'phase' })
    expect(matchCreature('Fire Giant')).toMatchObject({ template: 'giant', preset: 'fire' })
    expect(matchCreature('Ogre')).toMatchObject({ template: 'giant', preset: 'ogre' })
    expect(matchCreature('Ettin')).toMatchObject({ template: 'giant', options: { heads: 'two' } })
    expect(matchCreature('Cyclops')).toMatchObject({ template: 'giant', options: { eye: true } })
    expect(matchCreature('Mummy Lord')).toMatchObject({ template: 'mummy', options: { lord: true } })
    expect(matchCreature('Eye Tyrant')?.template).toBe('eye-tyrant')
    expect(matchCreature('Tentacled Psion')?.template).toBe('tentacled-psion')
    expect(matchCreature('Remorhaz')?.template).toBe('frost-burrower')
    expect(matchCreature('Purple Worm')?.template).toBe('great-worm')
    expect(matchCreature('Wyvern')?.template).toBe('wyvern')
    expect(matchCreature('Kraken')?.template).toBe('tentacle-horror')
    expect(matchCreature('Tarrasque')?.template).toBe('tarrasque')
    expect(matchCreature('Death Knight')?.template).toBe('death-knight')
    expect(matchCreature('Lich')?.template).toBe('lich')
    expect(matchCreature('Owlbear')?.template).toBe('owlbear')
    expect(matchCreature('Hydra')?.template).toBe('hydra')
    expect(matchCreature('Troll')?.template).toBe('troll')
    expect(matchCreature('Yeti')?.template).toBe('yeti')
    expect(matchCreature('Gelatinous Cube')?.template).toBe('gelatinous-cube')
    // not these
    expect(matchCreature('Goblin Warrior')).toBeNull()
    expect(matchCreature('Pseudodragon')).toMatchObject({ template: 'dragon', options: { tail: 'stinger' } })
    expect(matchCreature('Dragonborn Knight')).toBeNull()
    expect(matchCreature('Giant Rat')?.template).toBe('animal')
    expect(matchCreature('Bugbear')).toBeNull()
    expect(matchCreature('Wolfgang the Miller')).toBeNull()
    expect(matchCreature('Troll Bridge Keeper')?.template).toBe('troll')
  })
})
