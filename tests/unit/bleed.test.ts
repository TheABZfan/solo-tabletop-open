import { describe, expect, it } from 'vitest'
import { BLEEDS, BLEED_LOOKS, bleedOf, bleedShades } from '../../src/shared/bleed'
import { creatureSvg } from '../../src/shared/creatureArt'
import { stain } from '../../src/shared/creatures/fallen'
import { applyBleeds, autoSprite, type TokenFactsIn } from '../../src/shared/spriteRules'

/** The tag a token of this name and type gets, from the sprite the app gives it. */
const tag = (name: string, kind?: string, more: Partial<TokenFactsIn> = {}): string => {
  const f: TokenFactsIn = { name, kind, owner: 'gm', ...more }
  const scene: Parameters<typeof applyBleeds>[0] = { tokens: [{ id: 'a', art: 'a' }] }
  applyBleeds(scene, { a: autoSprite(f) }, () => f)
  return scene.tokens[0].bleeds!.kind
}

describe('what creatures bleed', () => {
  it('goes by what each creature is made of, and the GM has the last word', () => {
    const want: [string, string | undefined, string][] = [
      ['Bandit 2', 'humanoid', 'blood'], ['Wolf', 'beast', 'blood'], ['Adult Red Dragon', 'dragon', 'blood'], ['Goblin', undefined, 'blood'], ['Vampire', 'undead', 'blood'],
      ['Zombie', 'undead', 'old-blood'], ['Skeleton', 'undead', 'bone'], ['Mummy', 'undead', 'dust'], ['Ghost', 'undead', 'spirit'],
      ['Vrock', 'fiend', 'ichor'], ['Erinyes', 'fiend', 'ichor'], ['Deva', 'celestial', 'gold'], ['Chuul', 'aberration', 'violet'], ['Giant Spider', 'beast', 'green'],
      ['Treant', 'plant', 'sap'], ['Ochre Jelly', 'ooze', 'slime'],
      ['Iron Golem', 'construct', 'oil'], ['Shield Guardian', 'construct', 'oil'], ['Stone Golem', 'construct', 'stone'], ['Animated Armor', 'construct', 'metal'], ['Flesh Golem', 'construct', 'old-blood'],
      ['Fire Elemental', 'elemental', 'fire'], ['Water Elemental', 'elemental', 'water'], ['Earth Elemental', 'elemental', 'stone'], ['Air Elemental', 'elemental', 'spirit'],
      // people who come from the elemental planes, or are named for monsters, are still people
      ['Merfolk Skirmisher', 'elemental', 'blood'], ['Kraken Priest', 'humanoid', 'blood']
    ]
    for (const [name, kind, is] of want) expect(tag(name, kind), name).toBe(is)
    expect(tag('Sergeant Pike', 'humanoid', { ancestry: 'Automaton' })).toBe('oil')
    // whatever a construct looks like, it has no blood in it
    for (const n of ['Brass Dragon', 'Clockwork Wolf', 'Watcher', 'Steel Angel', 'Clockwork Spider']) expect(tag(n, 'construct'), n).not.toMatch(/blood|ichor|green|violet|gold/)
    // no figure at all: its type and name
    expect(bleedOf(undefined, { type: 'object', words: 'oak door' }).kind).toBe('wood')
    expect(bleedOf(undefined, { type: 'object', words: 'marker' }).kind).toBe('none')
    expect(tag('Iron Golem', 'construct', { bleeds: 'blood' })).toBe('blood')
    // a slime spills its own colour
    expect(bleedShades({ kind: 'slime', color: '#204060' })[0]).toBe('#204060')
  })

  it('lies under the dead as its own kind, and never as red blood under a construct', () => {
    const red = BLEED_LOOKS.blood.shades[0]
    for (const kind of BLEEDS) {
      const s = stain({ kind })
      expect(s, kind).not.toMatch(/NaN|undefined/)
      expect(s === '', kind).toBe(['none', 'spirit', 'fire'].includes(kind))
      if (kind !== 'blood') expect(s, kind).not.toContain(red)
    }
    const dead = (template: string, options = {}, bleed?: { kind: 'none' }): string => creatureSvg({ template, options }, { only: 'figure', fallen: 'dead', bleed })
    expect(dead('person')).toContain(red)
    expect(dead('person', {}, { kind: 'none' })).not.toContain(red)
    expect(dead('person', { body: 'construct' })).toContain(BLEED_LOOKS.oil.shades[0])
    expect(creatureSvg({ template: 'person' }, { only: 'figure', fallen: 'down' })).not.toContain(red)
  })
})
