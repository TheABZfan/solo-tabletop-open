import { describe, expect, it } from 'vitest'
import { CREATURE_LOOKS, DAMAGE_LOOKS, DICE_PRESETS, damageInWords, diceFileSchema, dieLookFor, drain, emptyBox, lookFromText, outlineFor, pour, preset, readable, wetness } from '../../src/shared/diceLook'
import type { DiceThrow } from '../../src/shared/ipc'
import { seededRng } from '../../src/main/dicePhysics'
import { rollDamage } from '../../src/main/tableDamage'
import { Table } from '../../src/main/table'
import { SYSTEMS, tempCampaign } from './helpers'

describe('which look a die gets', () => {
  it('goes by damage, then who rolls, then the size of die, then the usual one', () => {
    const usual = preset('brass')
    const box = { ...emptyBox(), all: preset('ink'), gm: preset('oxblood'), die: { d6: preset('oak'), d100: preset('gold') } }
    const mine = (c: Parameters<typeof dieLookFor>[2], on = true): unknown => dieLookFor(box, 'player', c, usual, on)
    const gms = (c: Parameters<typeof dieLookFor>[2]): unknown => dieLookFor(box, 'gm', c, usual)
    expect(dieLookFor(emptyBox(), 'player', { kind: 'd6' }, usual)).toBe(usual)
    expect(mine({ kind: 'd8' })).toBe(box.all)
    expect(mine({ kind: 'd6' })).toBe(box.die.d6)
    expect(mine({ kind: 'd10', variant: 'tens' })).toBe(box.die.d100)
    // 2e's words mean the same looks.
    expect(mine({ kind: 'd6', damage: 'electricity' })).toBe(DAMAGE_LOOKS.lightning.look)
    expect(mine({ kind: 'd6', damage: 'slashing' })).toBe(DAMAGE_LOOKS.weapon.look)
    expect(mine({ kind: 'd6', damage: 'fire' }, false)).toBe(box.die.d6)
    // The attack's own d20 stays his unless he ticks the box.
    expect(mine({ kind: 'd20', damage: 'fire' })).toBe(box.all)
    expect(dieLookFor({ ...box, d20Damage: true }, 'player', { kind: 'd20', damage: 'fire' }, usual)).toBe(DAMAGE_LOOKS.fire.look)
    // null: like all the others.
    expect(dieLookFor({ ...box, damage: { fire: null } }, 'player', { kind: 'd8', damage: 'fire' }, usual)).toBe(box.all)
    expect(gms({ kind: 'd6', creature: 'undead' })).toBe(CREATURE_LOOKS.undead.look)
    expect(gms({ kind: 'd6', creature: 'undead', look: usual })).toBe(usual)
    expect(gms({ kind: 'd6', creature: 'undead', look: usual, damage: 'cold' })).toBe(DAMAGE_LOOKS.cold.look)
    expect(gms({ kind: 'd6', creature: 'humanoid' })).toBe(box.gm)
  })

  it("gives a companion's rolls the companion's own dice, but for the damage", () => {
    const usual = preset('brass')
    const box = { ...emptyBox(), all: preset('ink'), gm: preset('oxblood') }
    const own = { mira: { all: preset('oak'), die: { d20: preset('gold') } }, bo: { die: { d20: preset('ruby') } } }
    const look = (who: 'player' | 'gm', c: Parameters<typeof dieLookFor>[2]): unknown => dieLookFor(box, who, c, usual, true, own)
    expect(look('gm', { kind: 'd20', companion: 'mira' })).toBe(own.mira.die.d20)
    expect(look('player', { kind: 'd6', companion: 'mira' })).toBe(own.mira.all)
    expect(look('gm', { kind: 'd6', companion: 'mira', damage: 'fire' })).toBe(DAMAGE_LOOKS.fire.look)
    expect(look('gm', { kind: 'd6', companion: 'bo' })).toBe(box.gm)
    expect(look('player', { kind: 'd20', companion: 'somebody' })).toBe(box.all)
  })

  it('finds the damage in the words of a roll', () => {
    expect(['fire', 'Torvin: Longsword damage (slashing)', '2 cold damage', 'Nolan: Electric damage'].map(damageInWords)).toEqual(['fire', 'slashing', 'cold', 'electricity'])
    expect([undefined, 'Stealth', 'Fire Bolt', 'Fall damage'].map(damageInWords)).toEqual([undefined, undefined, undefined, undefined])
  })

  it('has numbers that can be read on every ready-made die, and reads looks from text and odd files', () => {
    for (const { look, name } of [...DICE_PRESETS, ...Object.values(DAMAGE_LOOKS), ...Object.values(CREATURE_LOOKS)]) expect(readable(look), name).toBe(true)
    const bad = { ...preset('ink'), ink: preset('ink').body }
    expect(readable(bad)).toBe(false)
    expect(readable({ ...bad, outline: outlineFor(bad.ink) })).toBe(true)
    expect(lookFromText(JSON.stringify(preset('dragon')))).toEqual(preset('dragon'))
    expect(lookFromText('{"material":"cheese"}')).toBeNull()
    expect(lookFromText('hello')).toBeNull()
    const odd = diceFileSchema.parse({ box: { all: { ...preset('oak'), pattern: 'no such thing', scale: 99, picture: 'https://example.com/x.png' } } })
    expect(odd.box.all).toMatchObject({ material: 'wood', pattern: 'plain', scale: 1 })
    expect(odd.box.all?.picture).toBeUndefined()
  })
})

describe('liquid in a die', () => {
  it('is poured in and taken out again, and travels with the look', () => {
    const wet = pour(preset('ink'))
    expect(wet.second).toBe(preset('ink').body)
    expect(readable(wet)).toBe(true)
    expect(pour(wet)).toBe(wet)
    expect(drain(wet)).toMatchObject({ core: undefined, body: preset('ink').body })
    expect(lookFromText(JSON.stringify(preset('moonwell')))).toEqual(preset('moonwell'))
    // An odd file: the numbers it can't use fall back, and a liquid it can't read at all is left out.
    const odd = (core: unknown): unknown => lookFromText(JSON.stringify({ ...preset('moonwell'), core }))?.core
    expect(odd({ fill: 9, thick: 0.9 })).toMatchObject({ fill: 1, thick: 0.9, deep: '#101010' })
    expect(odd('water')).toBeUndefined()
  })

  it('sloshes when it is thin and has room, and not in a silent or solid die', () => {
    expect(wetness(preset('quicksilver'))).toBeGreaterThan(wetness(preset('wyrm')))
    expect(wetness({ ...preset('quicksilver'), sound: 'silent' })).toBe(0)
    expect(wetness(preset('gold'))).toBe(0)
  })
})

describe('what a throw says of its dice', () => {
  it('names damage, creature kinds and NPC sets, and never what the player cannot know', async () => {
    const { dir, cleanup } = await tempCampaign()
    const t = await Table.open(dir, { rng: seededRng(4), systemsDir: SYSTEMS })
    const thrown: DiceThrow[] = []
    t.on('throw', (x: DiceThrow) => thrown.push(x))
    const dice = async (reason: string, formula = '1d20', by?: string): Promise<DiceThrow['dice']> => {
      await t.roll([{ formula, reason, by }], 'gm')
      return thrown.at(-1)!.dice
    }
    try {
      const base = { owner: 'gm', color: '#884444', size: 'medium', conditions: [] } as const
      const add = (tok: object): Promise<unknown> => t.scenes.addToken({ ...base, ...tok } as never)
      await add({ id: 'bones', name: 'Skeleton 1', cell: 'B2', kind: 'undead' })
      await add({ id: 'wyrm', name: 'Old Red Dragon', cell: 'C2' })
      await add({ id: 'lurker', name: 'Lurker', cell: 'D2', kind: 'aberration', hidden: true })
      // A vampire in a villager's picture: only his own words may give him away.
      await add({ id: 'aldo', name: 'Aldo', cell: 'E2', kind: 'undead', keepPicture: true, description: 'A pale man in a good coat.' })
      await add({ id: 'berta', name: 'Berta', cell: 'F2', kind: 'undead', keepPicture: true, description: 'A vampire with blood on her chin.' })

      expect(await dice('Skeleton 1: shortsword at Hero')).toEqual([{ kind: 'd20', creature: 'undead' }])
      expect((await dice('Old Red Dragon: bite damage (piercing)', '1d10'))[0]).toEqual({ kind: 'd10', damage: 'piercing', creature: 'dragon' })
      expect((await dice('Initiative (Skeleton 1)', '1d20', 'Skeleton 1'))[0].creature).toBe('undead')
      expect((await dice('Berta: claws'))[0].creature).toBe('undead')
      for (const r of ['Lurker: tentacle', 'Aldo: knife', 'Skeleton 12: a stranger', 'Perception']) expect((await dice(r))[0], r).toEqual({ kind: 'd20' })
      // The player's own rolls are never dressed as a creature's.
      await t.roll([{ formula: '1d6', reason: 'Skeleton 1: poison damage' }], 'player')
      expect(thrown.at(-1)!.dice).toEqual([{ kind: 'd6', damage: 'poison' }])
      // A burning sword: steel and fire in one throw.
      await rollDamage(t, [{ dice: '1d8', type: 'slashing' }, { dice: '2d6', type: 'fire' }], 'Aldo: Flametongue damage', false)
      expect(thrown.at(-1)!.dice.map((d) => d.damage)).toEqual(['slashing', 'fire', 'fire'])

      // A companion, by the name on the sheet or on a token of it, whoever rolls; a hidden sheet's owner stays unnamed.
      const sheet = (id: string, name: string, more = {}): Promise<unknown> => t.sheets.create({ ...t.sheets.require('mira'), id, name, ...more })
      await sheet('bo', 'Bo Underhill')
      await sheet('shade', 'Shade', { shown: false })
      await add({ id: 'botok', name: 'Bo', cell: 'G2', sheet: 'bo' })
      await add({ id: 'bear', name: "Mira's Bear", cell: 'H2', kind: 'beast' })
      expect((await dice('Mira: longbow at Skeleton 1'))[0].companion).toBe('mira')
      expect((await dice('Initiative (Bo)', '1d20', 'Bo'))[0].companion).toBe('bo')
      expect((await dice("Mira's Bear: claws"))[0]).toEqual({ kind: 'd20', creature: 'beast' })
      expect((await dice('Shade: knife'))[0].companion).toBeUndefined()
      await t.roll([{ formula: '1d20', reason: 'Mira, Stealth' }], 'player')
      expect(thrown.at(-1)!.dice).toEqual([{ kind: 'd20', companion: 'mira' }])

      await t.diceLooks.setNpc('Aldo', preset('gold'))
      expect((await dice('Aldo: knife'))[0].look).toEqual(preset('gold'))
      const n = thrown.length
      await t.roll([{ formula: '1d20', reason: 'Aldo: Deception' }], 'gm', true)
      expect(thrown).toHaveLength(n)
      expect(await t.diceLooks.setNpc('aldo', null)).toBe(true)
      expect((await dice('Aldo: knife'))[0].look).toBeUndefined()
    } finally {
      await t.close()
      await cleanup()
    }
  })
})
