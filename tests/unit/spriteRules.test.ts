import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Table } from '../../src/main/table'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { addSquad, setLivery } from '../../src/main/companies'
import { applyAutoSprites, applyFacing, autoRecipe, groupName, rankNumber, recipeKey, type TokenFactsIn } from '../../src/shared/spriteRules'
import { ANIMAL_KINDS, ANIMAL_OPTIONS, ANIMAL_PRESETS, drawAnimal } from '../../src/shared/creatures/animals'
import { animalSize, suggestAnimal } from '../../src/shared/creatures/animalNames'
import { creatureSvg, resolveCreature } from '../../src/shared/creatureArt'
import { CompaniesFileSchema, companySprite, findMember } from '../../src/shared/companies'
import type { ArtRecipe, CreatureArt } from '../../src/shared/tokenArt'
import { SYSTEMS, tempCampaign } from './helpers'
import { FOLK_CLOTHES, FOLK_LOOK_IDS, FOLK_RACES, checkFolk, folkRecipe } from '../../src/shared/folk'
import { VEHICLE_KINDS, VEHICLE_PRESETS, suggestVehicle } from '../../src/shared/creatures/vehicles'
import { facingToward } from '../../src/shared/geometry'
import { HORSE_COATS, HORSE_MARKINGS, RIDER_RE, checkMount, mountedSize } from '../../src/shared/mounts'

function wellFormed(svg: string): void {
  expect(svg).not.toMatch(/NaN|undefined|Infinity|\[object/)
  expect(svg.startsWith('<svg')).toBe(true)
  expect(svg.endsWith('</svg>')).toBe(true)
}

describe('animals', () => {
  it('draws every kind in every preset and option (and 3 more)', () => {
    // draws every kind in every preset and option
    for (const kind of ANIMAL_KINDS) {
      for (const preset of Object.keys(ANIMAL_PRESETS)) wellFormed(creatureSvg({ template: 'animal', preset, options: { kind } }, { phase: 0.25, base: true }))
      for (const [key, def] of Object.entries(ANIMAL_OPTIONS)) {
        const values = 'values' in def && Array.isArray(def.values) ? def.values : [true, false]
        for (const v of values) wellFormed(creatureSvg({ template: 'animal', options: { kind, [key]: v } }, { phase: 0.5 }))
      }
    }

    // starts each kind in its own coat when no preset is given (a bear is brown, a horse bay)
    expect(resolveCreature({ template: 'animal', options: { kind: 'bear' } }).o.preset).toBe('brown')
    expect(resolveCreature({ template: 'animal', options: { kind: 'horse' } }).o.preset).toBe('bay')
    expect(resolveCreature({ template: 'animal', preset: 'white', options: { kind: 'bear' } }).o.preset).toBe('white')

    // every outline it uses by reference is defined, and the shadow is only the silhouette
    {
      for (const kind of ANIMAL_KINDS) {
        const svg = creatureSvg({ template: 'animal', options: { kind } }, { phase: 0.4, base: true })
        const ids = new Set([...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]))
        for (const m of svg.matchAll(/(?:href="#|url\(#)([^")]+)/g)) expect(ids.has(m[1]), `${kind}: #${m[1]}`).toBe(true)
        const shadow = svg.match(/<g filter="url\(#cs-shadow\)"[^>]*>([\s\S]*?)<\/g>/)
        expect(shadow).toBeTruthy()
      }
      const d = drawAnimal(ANIMAL_PRESETS.brown, { kind: 'bear' }, 0)
      expect(d.shadow).toBeTruthy()
      expect(d.shadow!.length).toBeLessThan(d.body.length / 2)
    }

    // knows animals by whole words only
    expect(suggestAnimal('Dire Wolves')?.options).toMatchObject({ kind: 'wolf', dire: true })
    expect(suggestAnimal('Brown Bear')?.options).toMatchObject({ kind: 'bear' })
    expect(suggestAnimal('Warhorse')?.options).toMatchObject({ kind: 'horse' })
    for (const [name, kind] of [['Giant Ostrich', 'ostrich'], ['Axe Beak', 'ostrich'], ['Grey Heron', 'heron'], ['Flamingo', 'heron'], ['Penguin 3', 'penguin'], ['Giraffe', 'giraffe'], ['Giant Panda', 'panda'], ['Manta Ray', 'ray'], ['Moth', 'moth']])
      expect(suggestAnimal(name)?.options?.kind, name).toBe(kind)
    // Surnames and first names stay people.
    for (const n of ['Marta Crane', 'Ichabod Crane', 'Ray', 'Cricket', 'Parrot the Pirate', 'Adrian Mole']) expect(suggestAnimal(n), n).toBeNull()
    for (const n of ['Bugbear', 'Wolfgang', 'Lionel', 'Hogarth', 'Crowley']) expect(suggestAnimal(n), n).toBeNull()

    // the common ones about a farm, a house and a wood each have their own drawing
    const of = (name: string, look?: string, type?: string) => autoRecipe({ name, look, type })
    const KINDS: [string, string][] = [
      ['Dog', 'dog'], ['Sheepdog', 'sheepdog'], ['Puppy', 'terrier'], ['Cat', 'house-cat'], ['Barn Cats', 'house-cat'], ['Lion', 'cat'], ['Dairy Cow', 'cow'], ['Oxen', 'cow'], ['Mule', 'donkey'], ['Goose', 'goose'], ['Geese', 'goose'], ['Duck', 'duck'],
      ['Speckled Hen 2', 'hen'], ['Chicken', 'hen'], ['Cockerel', 'rooster'], ['Sheep', 'sheep'], ['Ram', 'sheep'], ['Goat', 'goat'], ['Pig', 'pig'], ['Wild Boar', 'boar'], ['Old Fox', 'fox'], ['Rabbit', 'rabbit'], ['Stag', 'deer'], ['White Swan', 'swan'], ['Seagull', 'pigeon']
    ]
    for (const [name, kind] of KINDS) expect(of(name), name).toMatchObject({ template: 'animal', options: { kind } })
    // people who share a word with an animal, or work with one, stay people
    for (const n of ['Marta Fox', 'Goodwife Lamb', 'Robin', 'Wren', 'Goose Girl', 'Pig Farmer', 'Duck Hunter', 'Dog Catcher']) expect(of(n).template, n).toBe('person')
    expect(of('Robin', undefined, 'beast').options).toMatchObject({ kind: 'songbird' })
    // the name's and the description's colours; a pet is what its description opens with
    expect(of('Black Hen').preset).toBe('black-hen')
    expect(of('Pack Mule').options).toMatchObject({ pack: true })
    expect(of('Biscuit', 'a scruffy black dog with one ear')).toMatchObject({ template: 'animal', preset: 'black', options: { kind: 'dog' } })
    for (const l of ['a farmer with a brown dog', 'a goat herder in rags', 'a bear of a man', 'a woman in a wolf pelt']) expect(of('Biscuit', l).template, l).toBe('person')
    // a herd is mixed, and each of it always wears the same coat
    expect(new Set([1, 2, 3, 4].map((n) => recipeKey(of(`Cow ${n}`)))).size).toBe(4)
    expect(of('Cow 3')).toEqual(of('Cow 3'))
    expect(new Set([1, 2, 3].map((n) => of(`White Goose ${n}`).preset))).toEqual(new Set(['farm-white']))
    // a hen isn't as big as a cow
    expect(['Hen', 'Cow', 'Goat', 'Giant Goat'].map((n) => animalSize(n, of(n)))).toEqual(['tiny', 'large', undefined, undefined])
  })
})

describe('sprite rules (pure)', () => {
  it('reads rank numbers and group names (and 3 more)', () => {
    // reads rank numbers and group names
    expect(rankNumber('Bandit 3')).toBe(3)
    expect(rankNumber('Bandit (12)')).toBe(12)
    expect(rankNumber('Goblin #2')).toBe(2)
    expect(rankNumber('Corporal Dugga')).toBeUndefined()
    expect(groupName('Bandit (3)')).toBe('Bandit')
    expect(groupName('Goblin #2')).toBe('Goblin')

    // picks a recipe by name, then type, then people rules
    expect(autoRecipe({ name: 'Wolf 2' })).toMatchObject({ template: 'animal', baseShape: 'square' })
    expect(autoRecipe({ name: 'Hill Giant' })).toMatchObject({ template: 'giant', baseShape: 'square' })
    for (const name of ['Suit of Armour 2', 'Animated Armor', 'Helmed Horror']) expect(autoRecipe({ name, type: 'construct', attacks: ['Greatsword'] })).toMatchObject({ template: 'person', options: { body: 'empty', weapon: 'greatsword' }, baseShape: 'square' })
    expect(autoRecipe({ name: 'Bandit Captain' })).toMatchObject({ template: 'person', baseShape: 'disc', reason: 'person by role' })
    expect(autoRecipe({ name: 'Rolf' })).toMatchObject({ template: 'person', baseShape: 'disc' })
    expect(autoRecipe({ name: 'Bugbear', type: 'humanoid' })).toMatchObject({ template: 'person' })
    expect(autoRecipe({ name: 'Ghoul' })).toMatchObject({ template: 'corpse', options: { kind: 'ghoul' }, baseShape: 'disc' })
    expect(autoRecipe({ name: 'Zombie', look: 'a dead guard in rusty mail with a spear' })).toMatchObject({ template: 'person', options: { armour: 'mail', weapon: 'spear' } })
    expect(autoRecipe({ name: 'Fire Elemental' })).toMatchObject({ template: 'elemental', options: { kind: 'fire' }, baseShape: 'square' })
    expect(autoRecipe({ name: 'Green Slime' })).toMatchObject({ template: 'ooze', options: { kind: 'ooze' } })
    // a strange thing gets one of its family's pictures, always the same one
    expect(autoRecipe({ name: 'Thing in the Well', type: 'aberration' })).toEqual(autoRecipe({ name: 'Thing in the Well', type: 'aberration' }))
    expect(autoRecipe({ name: 'Thing in the Well', type: 'aberration' }).reason).toMatch(/^aberration/)
    expect(autoRecipe({ name: 'Stone Golem' }).baseShape).toBe('square')
    // women lose the beard
    expect(autoRecipe({ name: 'Hilde', look: 'dwarf woman, smith' }).options?.beard).toBe('none')

    // gives each monster its own shape, and keeps people named after beasts as people
    {
      const of = (name: string, type?: string): string => {
        const r = autoRecipe({ name, type })
        return `${r.template}${r.options?.kind ? ` ${String(r.options.kind)}` : ''}`
      }
      const shapes: [string, string][] = [
        ['Griffon', 'legendary-beast griffon'], ['Gryphon 2', 'legendary-beast griffon'], ['Chimera', 'legendary-beast chimera'], ['Reef Shark', 'sea-beast shark'], ['Giant Scorpion', 'sea-beast scorpion'],
        ['Dragon Turtle', 'sea-beast dragon-turtle'], ['Giant Seahorse', 'sea-beast sea-horse'], ['Plesiosaurus', 'sea-beast sea-reptile'], ['Pteranodon', 'dinosaur pteranodon'], ['Velociraptor Pack', 'dinosaur raptor'],
        ['Tyrannosaurus Rex', 'dinosaur tyrant'], ['Mammoth', 'great-beast mammoth'], ['Giant Ape', 'great-beast ape'], ['Werewolf', 'werebeast wolf'], ['Wererat 3', 'werebeast rat'], ['Sea Hag', 'wildfolk hag'], ['Harpy', 'wildfolk harpy'],
        ['Treant', 'treant'], ['Badger', 'animal badger'], ['Giant Toad', 'animal frog'], ['Dire Wolf', 'animal wolf'],
        ['Gelatinous Cube', 'gelatinous-cube'], ['Black Pudding', 'ooze ooze'], ['Gibbering Mouther', 'ooze mouths'], ['Twig Blight 2', 'plant-monster blight'], ['Shambling Mound', 'plant-monster mound'],
        ['Giant Wasp', 'insect wasp'], ['Stirge', 'insect fly'], ['Swarm of Ravens', 'swarm birds'], ['Rat Swarm', 'swarm rats'], ['Iron Golem', 'construct iron'], ['Gargoyle 3', 'construct gargoyle'], ['Mimic', 'construct chest'],
        ['Aboleth', 'horror fish-mind'], ['Bulette', 'magic-beast burrower'], ['Dimetrodon', 'dinosaur sailback'], ['Giant Snail', 'oddity snail'], ['Leucrotta', 'oddity mocker'], ['Ki-rin', 'oddity sky-beast'], ['Phoenix', 'magic-beast firebird'], ['Ice Linnorm', 'dragon'], ['Marsh Giant', 'giant'],
        ['Redcap', 'person'], ['Drider', 'person'], ['Ettercap', 'person']
      ]
      for (const [name, want] of shapes) expect(of(name), name).toBe(want)
      for (const [name, type] of [['Shark Hunter'], ['Griffon Knight', 'humanoid'], ['Mammoth Handler'], ['Basilisk Cultist', 'humanoid']]) expect(of(name, type), name).toBe('person')
      // a crowd of zombies isn't in uniform
      expect(new Set([1, 2, 3, 4, 5].map((n) => recipeKey(autoRecipe({ name: `Zombie ${n}` })))).size).toBe(4)
    }

    // gives the members of a group their own kit, the same for the same number, and lets the words win
    {
      const o = (name: string, look?: string) => autoRecipe({ name, look }).options!
      const six = [1, 2, 3, 4, 5, 6]
      const weapons = (name: string, look?: string) => new Set(six.map((n) => o(`${name} ${n}`, look).weapon))
      for (const g of ['Bandit', 'Guard', 'Goblin', 'Orc', 'Skeleton', 'Cultist']) {
        // six looks, then they come round again, so a crowd needs few pictures
        expect(new Set([...six, 7, 8, 9].map((n) => recipeKey(autoRecipe({ name: `${g} ${n}` })))).size, g).toBe(6)
        expect(recipeKey(autoRecipe({ name: `${g} 9` })), g).toBe(recipeKey(autoRecipe({ name: `${g} (3)` })))
        expect(weapons(g).size, g).toBeGreaterThan(3)
      }
      // named for a weapon, or described with one: they all carry it, with a free hand for the shield they're given
      expect([...weapons('Imperial Spearman')]).toEqual(['spear'])
      expect([...weapons('Crossbowman')]).toEqual(['crossbow'])
      expect([...weapons('Guard', 'in mail, with a longsword')]).toEqual(['longsword'])
      const shielded = six.map((n) => o(`Guard ${n}`, 'in a red coat, with a round shield'))
      expect(shielded.every((x) => x.shield === 'round' && x.armour === 'coat' && !['halberd', 'crossbow'].includes(String(x.weapon)))).toBe(true)
      expect(new Set(shielded.map((x) => x.helm)).size).toBeGreaterThan(3)
      // their kin stays theirs: green bald goblins, dwarves' beards, no beards on elves
      expect(six.every((n) => o(`Goblin Archer ${n}`).hair === 'bald')).toBe(true)
      expect(six.every((n) => o(`Dwarf Guard ${n}`).beard === 'full' && o(`Elf Guard ${n}`).beard === 'none')).toBe(true)
    }
  })
})

describe('applyAutoSprites', () => {
  type T = { id: string; name: string; art?: string; spell?: unknown; rank?: number }
  const facts =
    (tokens: T[], over: Record<string, Partial<TokenFactsIn>>) =>
    (id: string): TokenFactsIn => ({ name: tokens.find((t) => t.id === id)!.name, owner: 'gm', ...over[id] })

  it('dresses every token but the ones that keep their picture; shares one picture between same-look tokens and colours the rim by side', () => {
    // dresses every token but the ones that keep their picture
    {
      const art: Record<string, ArtRecipe> = {
        disc: { kind: 'svg', glyph: 'skull', side: 'enemy' } as ArtRecipe,
        mine: { kind: 'creature', template: 'owlbear' } as ArtRecipe
      }
      const scene: { tokens: T[] } = {
        tokens: [
          { id: 'b1', name: 'Bandit 1' },
          { id: 'b2', name: 'Bandit 5' },
          { id: 'boss', name: 'Grell', art: 'disc' },
          { id: 'pc', name: 'Corin', art: 'disc' },
          { id: 'look', name: 'Basia', art: 'disc' },
          { id: 'crate', name: 'Crate' },
          { id: 'hand', name: 'Mage Hand', spell: { kind: 'hand' } },
          { id: 'owl', name: 'Owlbear', art: 'mine' },
          { id: 'pike', name: 'Imperial Pikeman 2' }
        ]
      }
      const gm = { id: 'sprite-pike', art: { kind: 'creature', template: 'person', side: 'enemy', options: { weapon: 'spear' } } as ArtRecipe }
      applyAutoSprites(
        scene,
        art,
        facts(scene.tokens, { pc: { owner: 'player', keepPicture: true }, look: { sheetLook: true }, crate: { kind: 'object' } }),
        (n) => (groupName(n) === 'Imperial Pikeman' ? gm : undefined)
      )
      const by = Object.fromEntries(scene.tokens.map((t) => [t.id, t]))
      // rank-and-file: automatic sprites, numbered
      expect(by.b1.art).toMatch(/^auto-/)
      expect(by.b1.rank).toBe(1)
      expect(by.b2.rank).toBe(5)
      expect((art[by.b1.art!] as CreatureArt).side).toBe('enemy')
      // a named NPC's old disc becomes a sprite, keeping its symbol as a badge
      expect(art[by.boss.art!]).toMatchObject({ kind: 'creature', badge: 'skull', side: 'enemy' })
      // kept as they are
      expect(by.pc.art).toBe('disc')
      expect(by.look.art).toBe('disc')
      expect(by.crate.art).toBeUndefined()
      expect(by.hand.art).toBeUndefined()
      expect(by.owl.art).toBe('mine')
      // the GM's sprite for a name
      expect(by.pike.art).toBe('sprite-pike')
      expect(by.pike.rank).toBe(2)
      expect(art['sprite-pike']).toBe(gm.art)
    }

    // shares one picture between same-look tokens and colours the rim by side
    {
      const art: Record<string, ArtRecipe> = {}
      const scene: { tokens: T[] } = { tokens: [{ id: 'a', name: 'Bandit 1' }, { id: 'b', name: 'Bandit 7' }, { id: 'c', name: 'Bandit 2' }, { id: 'f', name: 'Bandit 9' }] }
      applyAutoSprites(scene, art, facts(scene.tokens, { f: { side: 'ally' } }))
      const [a, b, c, f] = scene.tokens
      expect(a.art).toBe(b.art) // 1 and 7 share a look (six to a group)
      expect(a.art).not.toBe(c.art)
      expect((art[f.art!] as CreatureArt).side).toBe('ally')
    }
  })

  it('gives everyone a body: the words, then the kin, then a mix; an older sprite of a woman gets a woman’s', () => {
    const build = (name: string, look?: string, party?: boolean): unknown => autoRecipe({ name, look, party }).options?.build
    expect(build('Guard 3', 'a fat man in mail')).toBe('obese')
    expect(build('Bugbear 2')).toBe('huge')
    expect(new Set([1, 2, 3, 4, 5, 6].map((i) => build(`Guard ${i}`))).size).toBeGreaterThan(2)
    expect(build('Torvin', 'a fighter in plate', true)).toBe('average')
    expect(autoRecipe({ name: 'Guard 2', look: 'a woman in mail' }).options?.figure).toBe('woman')

    const mine = { kind: 'creature', template: 'person', options: { armour: 'plate' } } as unknown as ArtRecipe
    const art: Record<string, ArtRecipe> = { a: mine, b: mine }
    const scene: { tokens: T[] } = { tokens: [{ id: 'a', name: 'Ada', art: 'a' }, { id: 'b', name: 'Bo', art: 'b' }] }
    applyAutoSprites(scene, art, facts(scene.tokens, { a: { description: 'a tall woman in plate', sheetLook: true }, b: { description: 'a tall man in plate' } }))
    expect((art.a as CreatureArt).options).toEqual({ armour: 'plate', figure: 'woman' })
    expect(art.b).toBe(mine)
    expect(mine).not.toHaveProperty('options.figure')
  })
})

describe('company troops and livery', () => {
  const file = () =>
    CompaniesFileSchema.parse({
      schemaVersion: 1,
      companies: [
        {
          id: 'blacks',
          name: 'The Thornwick Blacks',
          look: { shape: 'circle', color: '#141210', borderColor: '#d9a93a', glyphColor: '#e8c25a' },
          squads: [{ id: 'dugga', name: "Dugga's foot", glyph: 'spears', members: [{ name: 'Dugga' }] }]
        }
      ]
    })

  it('puts numbered troops in their squad and dresses them in the livery', () => {
    let f = addSquad(file(), { name: 'Pikes', glyph: 'tower', troops: ['Blacks Pikeman'] }).next
    f = setLivery(f, { livery: { armour: '#202020', cloak: '#c8a030' } }).next
    const m = findMember(f, 'Blacks Pikeman 4')!
    expect(m.squad.id).toBe('pikes')
    const own: CreatureArt = { kind: 'creature', template: 'person', side: 'enemy', baseShape: 'disc' } as CreatureArt
    expect(companySprite(m, own)).toMatchObject({ baseColor: '#141210', borderColor: '#d9a93a', badge: 'tower', colors: { armour: '#202020', cloak: '#c8a030' } })
    expect(() => setLivery(f, { livery: { armour: 'black' } })).toThrow(/rrggbb/)
  })
})

describe('the GM tools', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    await writeFile(path.join(dir, 'companies.json'), JSON.stringify({ schemaVersion: 1, companies: [] }))
    table = await Table.open(dir, { systemsDir: SYSTEMS })
    mcp = await startMcpServer({ table: () => table, renderArt: async () => PNG, onActivity: () => undefined, onPromptHook: async () => null })
    client = new Client({ name: 't', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
    await table.close()
    await cleanup()
  })
  const call = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> => {
    const r = await client.callTool({ name, arguments: args })
    const c = r.content as { type: string; text?: string }[]
    return { text: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError }
  }

  it('add_token takes side and kind; objects get no sprite', async () => {
    const a = await call('add_token', { name: 'Stray Dog', cell: 'C3', side: 'neutral', kind: 'beast' })
    expect(a.isError).toBe(false)
    expect(a.text).toMatch(/automatic sprite: an animal \(dog\)/)
    const v = table.view()
    const dog = v.scene!.tokens.find((t) => t.name === 'Stray Dog')!
    expect(v.art[dog.art!]).toMatchObject({ template: 'animal', side: 'neutral' })
    await call('add_token', { name: 'Barrel', cell: 'D3', kind: 'object' })
    expect(table.view().scene!.tokens.find((t) => t.name === 'Barrel')?.art).toBeUndefined()
    const u = await call('update_token', { token: dog.id, side: 'enemy' })
    expect(u.isError).toBe(false)
    const v2 = table.view()
    expect(v2.art[v2.scene!.tokens.find((t) => t.name === 'Stray Dog')!.art!]).toMatchObject({ side: 'enemy' })
  })

  it('make_creature_sprite with for_names dresses every token of that name', async () => {
    await call('add_token', { name: 'Imperial Pikeman 1', cell: 'C4' })
    await call('add_token', { name: 'Imperial Pikeman 2', cell: 'C5' })
    const r = await call('make_creature_sprite', { id: 'pikeman', template: 'person', options: { weapon: 'spear' }, for_names: ['Imperial Pikeman'] })
    expect(r.isError, r.text).toBe(false)
    const v = table.view()
    const arts = v.scene!.tokens.filter((t) => t.name.startsWith('Imperial Pikeman')).map((t) => [t.art, t.rank])
    expect(arts).toHaveLength(2)
    for (const [a] of arts) expect(a).toMatch(/pikeman/)
    expect(arts.map(([, n]) => n).sort()).toEqual([1, 2])
  })
})

describe('facing', () => {
  it('measures the way in degrees clockwise from north; turns those that never turned toward the nearest foe, and keeps a saved facing', () => {
    // measures the way in degrees clockwise from north
    expect(facingToward({ x: 0, y: 0 }, { x: 0, y: -1 })).toBe(0)
    expect(facingToward({ x: 0, y: 0 }, { x: 1, y: 0 })).toBe(90)
    expect(facingToward({ x: 0, y: 0 }, { x: 0, y: 1 })).toBe(180)
    expect(facingToward({ x: 0, y: 0 }, { x: -1, y: -1 })).toBe(315)

    // turns those that never turned toward the nearest foe, and keeps a saved facing
    {
      const scene = {
        tokens: [
          { id: 'hero', cell: 'B5', size: 'medium' },
          { id: 'orc', cell: 'B2', size: 'medium' },
          { id: 'ally', cell: 'E5', size: 'medium', facing: 90 },
          { id: 'crate', cell: 'B6', size: 'medium' }
        ] as { id: string; cell: string; size: string; facing?: number }[]
      }
      const sides: Record<string, 'party' | 'enemy' | 'ally' | undefined> = { hero: 'party', orc: 'enemy', ally: 'ally', crate: undefined }
      applyFacing(scene, (id) => sides[id])
      const by = Object.fromEntries(scene.tokens.map((t) => [t.id, t.facing]))
      expect(by.hero).toBe(0) // the orc is north
      expect(by.orc).toBe(180) // the hero is south (nearer than the ally)
      expect(by.ally).toBe(90)
      expect(by.crate).toBeUndefined()
    }
  })
})

describe('mounts (pure)', () => {
  it('draws a rider on every coat, marking and barding; checks coats and markings, and sizes the rider', () => {
    // draws a rider on every coat, marking and barding
    for (const coat of HORSE_COATS)
      for (const markings of HORSE_MARKINGS)
        wellFormed(creatureSvg({ template: 'person', mount: { coat, markings } }, { phase: 0.3, base: true }))
    for (const barding of ['none', 'caparison', 'plate'] as const)
      for (const kind of ['horse', 'pony', 'warhorse'] as const) wellFormed(creatureSvg({ template: 'person', preset: 'steel', mount: { kind, barding } }, { base: true }))
    // a rider of another template rides too
    wellFormed(creatureSvg({ template: 'custom', mount: { coat: 'dun' } }, { base: true }))

    // checks coats and markings, and sizes the rider
    expect(checkMount({ coat: 'palomino', markings: 'blaze' })).toBeNull()
    expect(checkMount({ coat: 'tartan' })).toMatch(/No horse coat "tartan"/)
    expect(checkMount({ markings: 'polka' })).toMatch(/No markings "polka"/)
    expect(mountedSize('medium', 'horse')).toBe('large')
    expect(mountedSize('small', 'pony')).toBe('medium')
    expect(mountedSize('huge', 'horse')).toBe('huge')
    expect(RIDER_RE.test('Blacks Rider 2')).toBe(true)
    expect(RIDER_RE.test('Riderwood')).toBe(false)
  })
})

describe('facing and mounts on the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { systemsDir: SYSTEMS })
    mcp = await startMcpServer({ table: () => table, renderArt: async () => PNG, onActivity: () => undefined, onPromptHook: async () => null })
    client = new Client({ name: 't', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
    await table.close()
    await cleanup()
  })
  const call = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> => {
    const r = await client.callTool({ name, arguments: args })
    const c = r.content as { type: string; text?: string }[]
    return { text: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError }
  }
  const tok = (id: string) => table.scenes.current!.tokens.find((t) => t.id === id)!
  const seen = (id: string) => table.view().scene!.tokens.find((t) => t.id === id)!

  it('every token faces somewhere; a move turns it the way it went and keeps it', async () => {
    expect(seen('hero').facing).toBeTypeOf('number')
    await table.scenes.moveToken('hero', ['J11', 'J12'])
    expect(tok('hero').facing).toBe(180)
    expect(seen('hero').facing).toBe(180)
    await table.scenes.moveToken('hero', ['K12'])
    expect(tok('hero').facing).toBe(90)
  })

  it('an attack turns the attacker toward its target', async () => {
    await call('update_token', { token: 'mira', face: 'south' })
    expect(tok('mira').facing).toBe(180)
    const r = await call('play_effect', { preset: 'arrow', from: 'mira', to: 'bandit-1' })
    expect(r.isError, r.text).toBe(false)
    const m = tok('mira')
    expect(m.facing).not.toBe(180)
    expect(m.facing! > 270 || m.facing! < 30).toBe(true) // bandit-1 is up and to the left
  })

  it('update_token turns a token by direction, degrees, toward a token, or back to auto', async () => {
    await call('update_token', { token: 'hero', face: 'nw' })
    expect(tok('hero').facing).toBe(315)
    await call('update_token', { token: 'hero', face: '100' })
    expect(tok('hero').facing).toBe(100)
    await call('update_token', { token: 'hero', face: 'bandit-2' })
    expect(tok('hero').facing).toBe(facingToward({ x: 9.5, y: 10.5 }, { x: 11.5, y: 6.5 }))
    await call('update_token', { token: 'hero', face: 'auto' })
    expect(tok('hero').facing).toBeUndefined()
    expect((await call('update_token', { token: 'hero', face: 'up-ish' })).isError).toBe(true)
  })

  it('mounts a token on a horse and gets it off again', async () => {
    const r = await call('update_token', { token: 'bandit-1', mount: { coat: 'chestnut', markings: 'blaze' } })
    expect(r.isError, r.text).toBe(false)
    expect(tok('bandit-1')).toMatchObject({ size: 'large', sizeOnFoot: 'medium', mount: { kind: 'horse', coat: 'chestnut', markings: 'blaze' } })
    const v = table.view()
    const b = v.scene!.tokens.find((t) => t.id === 'bandit-1')!
    expect(b.art).toMatch(/~ride-/)
    expect(v.art[b.art!]).toMatchObject({ kind: 'creature', mount: { coat: 'chestnut', markings: 'blaze' } })
    expect((await call('update_token', { token: 'bandit-1', mount: { coat: 'tartan' } })).text).toMatch(/No horse coat/)
    await call('update_token', { token: 'bandit-1', mount: 'none' })
    expect(tok('bandit-1').size).toBe('medium')
    expect(tok('bandit-1').mount).toBeUndefined()
    expect(table.view().scene!.tokens.find((t) => t.id === 'bandit-1')!.art).not.toMatch(/~ride-/)
  })

  it('add_token sizes a wagon and gives it a vehicle sprite; make_creature_sprite starts from a commoner', async () => {
    const r = await call('add_token', { name: 'Covered Wagon', cell: 'A10' })
    expect(r.isError, r.text).toBe(false)
    const w = tok('covered-wagon')
    expect(w).toMatchObject({ size: 'huge', kind: 'vehicle' })
    const v = table.view()
    const wv = v.scene!.tokens.find((t) => t.id === 'covered-wagon')!
    expect(v.art[wv.art!]).toMatchObject({ template: 'vehicle', side: 'neutral', options: { kind: 'covered-wagon' } })
    const f = await call('make_creature_sprite', { id: 'alewife', folk: { look: 'innkeeper', race: 'halfling', sex: 'woman', clothes: 'madder' }, options: { weapon: 'lantern' } })
    expect(f.isError, f.text).toBe(false)
    expect(table.art.get('alewife')?.art).toMatchObject({ template: 'person', preset: 'madder', options: { armour: 'dress', apron: true, weapon: 'lantern' } })
    expect((await call('make_creature_sprite', { folk: { look: 'astronaut' } })).text).toMatch(/No folk look/)
  })

  it('a token named as a rider rides by itself', async () => {
    await call('add_token', { name: 'Blacks Rider 1', cell: 'A1' })
    const v = table.view()
    const t = v.scene!.tokens.find((x) => x.name === 'Blacks Rider 1')!
    expect(t.size).toBe('large')
    expect(v.art[t.art!]).toMatchObject({ mount: { kind: 'horse' } })
  })
})

describe('common folk', () => {
  it('draws every look, kin and sex in every clothes colour (and 2 more)', () => {
    // draws every look, kin and sex in every clothes colour
    for (const look of FOLK_LOOK_IDS)
      for (const race of FOLK_RACES)
        for (const sex of ['man', 'woman'] as const) wellFormed(creatureSvg(folkRecipe({ look, race, sex }), { phase: 0.4, base: true }))
    for (const clothes of FOLK_CLOTHES) wellFormed(creatureSvg(folkRecipe({ look: 'townsfolk', clothes }), { base: true }))

    // dresses men and women differently and keeps kin features
    expect(folkRecipe({ look: 'farmer', sex: 'woman' }).options).toMatchObject({ armour: 'dress', helm: 'kerchief', beard: 'none' })
    expect(folkRecipe({ look: 'farmer', sex: 'man' }).options).toMatchObject({ armour: 'clothes', helm: 'straw-hat', weapon: 'pitchfork' })
    expect(folkRecipe({ look: 'smith', race: 'dwarf', sex: 'man' }).options).toMatchObject({ beard: 'full', build: 'built', apron: true })
    expect(folkRecipe({ look: 'townsfolk', race: 'tiefling' }).options.horns).toBe('curled')
    expect(folkRecipe({ look: 'townsfolk', race: 'dragonborn' }).options.head).toBe('dragon')
    expect(folkRecipe({ look: 'merchant', clothes: 'woad' }).preset).toBe('woad')
    expect(checkFolk({ look: 'astronaut' })).toMatch(/No folk look/)
    expect(checkFolk({ race: 'robot' })).toMatch(/No kin/)

    // the automatic sprites use them for townsfolk
    expect(autoRecipe({ name: 'Farmer 2' })).toMatchObject({ template: 'person', reason: 'folk (farmer)', options: { beard: 'none' } })
    expect(['dress', 'sundress']).toContain(autoRecipe({ name: 'Farmer 2' }).options?.armour)
    expect(['clothes', 'vest', 'smock', 'shirt', 'coat']).toContain(autoRecipe({ name: 'Farmer 1' }).options?.armour)
    expect(['pitchfork', 'hoe', 'rake', 'scythe', 'shovel', 'thresher', 'sack']).toContain(autoRecipe({ name: 'Farmer 1' }).options?.weapon)
    expect(autoRecipe({ name: 'Dwarf Smith' }).options).toMatchObject({ beard: 'full', apron: true })
    expect(['dress', 'sundress']).toContain(autoRecipe({ name: 'Milkmaid' }).options?.armour)
    expect(autoRecipe({ name: 'Rolf' }).reason).toBe('folk')
    expect(autoRecipe({ name: 'Orc 2' }).reason).not.toMatch(/folk/)
    expect(autoRecipe({ name: 'Town Guard' }).reason).toBe('person by role')
  })
})

describe('vehicles', () => {
  it('draws every kind with every team and cargo; knows vehicles by name', () => {
    // draws every kind with every team and cargo
    for (const kind of VEHICLE_KINDS)
      for (const team of ['none', 'one', 'two', 'four'])
        for (const cargo of ['none', 'hay', 'mixed'])
          wellFormed(creatureSvg({ template: 'vehicle', options: { kind, team, cargo, driver: true, lanterns: true } }, { phase: 0.1, base: true }))
    for (const preset of Object.keys(VEHICLE_PRESETS)) wellFormed(creatureSvg({ template: 'vehicle', preset, options: { kind: 'carriage', team: 'two', animal: 'ox' } }, { base: true }))

    // knows vehicles by name
    expect(suggestVehicle('Covered Wagon 2')?.options).toMatchObject({ kind: 'covered-wagon' })
    expect(suggestVehicle('Hay Cart')?.options).toMatchObject({ kind: 'cart', cargo: 'hay' })
    expect(suggestVehicle("Duke's Coach")).toMatchObject({ preset: 'noble', options: { kind: 'carriage' } })
    expect(suggestVehicle('Cartographer')).toBeNull()
    for (const [name, kind] of [['War Chariot', 'chariot'], ['Sleigh', 'sleigh'], ['Siege Tower 2', 'siege-tower']]) expect(suggestVehicle(name)?.options?.kind, name).toBe(kind)
    expect(autoRecipe({ name: 'Merchant Wagon' })).toMatchObject({ template: 'vehicle', baseShape: 'square' })
  })
})

describe('centaurs never ride', () => {
  it('a centaur named as a rider keeps its own horse body, not a second horse', async () => {
    const { applyMounts } = await import('../../src/shared/mounts')
    const art: Record<string, any> = { c: { kind: 'creature', template: 'person', side: 'enemy', options: { ancestry: 'centaur' } }, p: { kind: 'creature', template: 'person', side: 'enemy' } }
    const scene = { tokens: [{ id: 'a', art: 'c', size: 'large' }, { id: 'b', art: 'p', size: 'medium' }] }
    applyMounts(scene, art, () => ({ kind: 'horse' }))
    expect(scene.tokens[0].art).toBe('c')
    expect(scene.tokens[1].art).not.toBe('p')
  })
})
