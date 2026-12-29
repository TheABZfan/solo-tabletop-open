import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import { HISTORY_FILE, drawMagicItems, noteMagicItems, readHistory } from '../../src/main/magicItemDraw'
import {
  buildPool,
  drawItems,
  familyOf,
  fitOf,
  matchItem,
  nicePrice,
  profileOf,
  RARITY_VALUE,
  type IndexEntry,
  type MemberProfile
} from '../../src/shared/magicItems'
import { SYSTEMS, tempCampaign } from './helpers'

const mi = (name: string, book: string, summary: string, extra: Partial<IndexEntry> = {}): IndexEntry => ({ name, kind: 'magic-item', book, summary, pdfPage: 200, ...extra })

const ENTRIES: IndexEntry[] = [
  mi('Sentinel Shield', 'DMG', '[SRD] Armor (Shield), Uncommon. While holding this Shield, you have Advantage on Initiative rolls…', { srd: 'srd/magic-items/sentinel-shield.md' }),
  mi('Sentinel Shield', 'SRD', 'Armor (Shield), Uncommon. While holding this Shield…', { path: 'srd/magic-items/sentinel-shield.md' }),
  mi('Wand of Magic Missile', 'DMG', '[SRD] Wand, Uncommon. This wand has 7 charges…'),
  mi('Potion of Fire Resistance', 'DMG', 'Uncommon. Resistance to Fire damage for 1 hour.'),
  mi('Potion of Cold Resistance', 'DMG', 'Uncommon. Resistance to Cold damage for 1 hour.'),
  mi('Potion of Healing', 'DMG', '[SRD] Potion, Common. You regain 2d4 + 2 Hit Points…'),
  mi('Potion of Greater Healing', 'DMG', '[SRD] Potion, Uncommon. You regain 4d4 + 4 Hit Points…'),
  mi('Cloak of Elvenkind', 'DMG', '[SRD] Wondrous Item, Uncommon (Requires Attunement). While you wear this cloak…'),
  mi('Boots of Elvenkind', 'DMG', '[SRD] Wondrous Item, Uncommon. While you wear these boots, your steps make no sound…'),
  mi('Bag of Holding', 'DMG', '[SRD] Wondrous Item, Uncommon. This bag has an interior space…'),
  mi('Gloves of Thievery', 'DMG', 'Uncommon. Invisible while worn; +5 to Dexterity (Sleight of Hand) checks.'),
  mi('Orb of Sorcery', 'ARC', 'Wondrous, uncommon (attunement by Sorcerer). Regain 2 Sorcery Points once per dawn.', { locator: 'line' }),
  mi('Robe of the Archmagi', 'DMG', '[SRD] Wondrous Item, Legendary (Requires Attunement by a Sorcerer, Warlock, or Wizard). This elegant garment…'),
  mi('Wand of the War Mage, +1, +2, or +3', 'DMG', '[SRD] Wand, Rarity Varies (Requires Attunement by a Spellcaster). +1 uncommon, +2 rare, +3 very rare.'),
  mi('Weapon, +1, +2, or +3', 'DMG', '[SRD] Weapon (Any Simple or Martial), Rarity Varies. +1 uncommon, +2 rare, +3 very rare.'),
  mi('Weapon of Warning', 'DMG', '[SRD] Weapon (Any Simple or Martial), Uncommon (Requires Attunement). This magic weapon warns you of danger.'),
  mi('Flame Tongue', 'DMG', '[SRD] Weapon (Any Melee Weapon), Rare (Requires Attunement). You can take a Bonus Action…'),
  mi('Oathbow', 'DMG', '[SRD] Weapon (Longbow or Shortbow), Very Rare (Requires Attunement). When you nock an arrow…'),
  mi('Dwarven Plate', 'DMG', '[SRD] Armor (Plate Armor), Very Rare. While wearing this armor, you gain a +2 bonus to AC.'),
  mi('Elven Chain', 'DMG', '[SRD] Armor (Chain Shirt), Rare. You gain a +1 bonus to AC while you wear this armor.'),
  mi('Dwarven Thrower', 'SRD', 'Weapon (Warhammer), Very Rare (Requires Attunement by a Dwarf or a Creature Attuned to a Belt of Dwarvenkind). +3…', { path: 'srd/x.md' }),
  mi('Ring of Protection', 'DMG', '[SRD] Ring, Rare (Requires Attunement). You gain a +1 bonus to AC and saving throws.'),
  mi('Ring of Swimming', 'DMG', '[SRD] Ring, Uncommon. You have a Swim Speed of 40 feet.'),
  mi('Driftglobe', 'DMG', '[SRD] Wondrous Item, Uncommon. This small sphere of thick glass…'),
  mi('Sword of Kas', 'DMG', 'Artifact (requires attunement). Vecna\'s lieutenant\'s sword.'),
  mi('Blackrazor', 'DMG', 'Weapon (Greatsword), Legendary (Requires Attunement). A sentient blade that hungers for souls.'),
  mi('Mithral Armor', 'DMG', '[SRD] Armor (Any Medium or Heavy, Except Hide Armor), Uncommon. Mithral is a light, flexible metal.'),
  mi('Ammunition, +1, +2, or +3', 'DMG', '[SRD] Weapon (Any Ammunition), Rarity Varies. +1 uncommon, +2 rare, +3 very rare.'),
  { name: 'Fireball', kind: 'spell', book: 'SRD', summary: 'Level 3 Evocation' }
]

const POOL = buildPool(ENTRIES)
const byName = (n: string) => POOL.find((p) => p.name === n)!

const member = (p: Partial<MemberProfile> & { name: string }): MemberProfile => ({
  id: p.name.toLowerCase(),
  classes: [],
  level: 5,
  caster: false,
  weapons: [],
  armor: [],
  shield: false,
  species: [],
  attuned: 0,
  carries: [],
  ...p
})

const PARTY: MemberProfile[] = [
  member({ name: 'Corin', classes: ['fighter'], weapons: ['longsword'], armor: ['heavy'], shield: true, caster: true }),
  member({ name: 'Basia', classes: ['rogue'], weapons: ['shortbow', 'dagger'], armor: ['light'] }),
  member({ name: 'Odette', classes: ['wizard'], weapons: ['quarterstaff'], caster: true })
]

describe('the magic item pool', () => {
  it('has each item once, book copies over SRD copies, and no artifacts or spells (and 3 more)', () => {
    // has each item once, book copies over SRD copies, and no artifacts or spells
    expect(POOL.filter((p) => p.name === 'Sentinel Shield')).toHaveLength(1)
    expect(byName('Sentinel Shield').book).toBe('DMG')
    expect(POOL.find((p) => p.name === 'Sword of Kas')).toBeUndefined()
    expect(POOL.find((p) => p.name === 'Fireball')).toBeUndefined()

    // reads rarity, type, attunement and limits from the summaries
    expect(byName('Elven Chain').rarities).toEqual(['rare'])
    expect(byName('Gloves of Thievery').rarities).toEqual(['uncommon'])
    expect(byName('Potion of Healing').rarities).toEqual(['common'])
    expect(byName('Weapon, +1, +2, or +3').rarities).toEqual(['uncommon', 'rare', 'very rare'])
    expect(byName('Sentinel Shield').category).toBe('shield')
    expect(byName('Potion of Fire Resistance').category).toBe('potion')
    expect(byName('Gloves of Thievery').category).toBe('wondrous')
    expect(byName('Oathbow').category).toBe('weapon')
    expect(byName('Ammunition, +1, +2, or +3').category).toBe('ammunition')
    expect(byName('Orb of Sorcery').attuneBy).toEqual(['sorcerer'])
    expect(byName('Robe of the Archmagi').attuneBy).toEqual(['sorcerer', 'warlock', 'wizard'])
    expect(byName('Wand of the War Mage, +1, +2, or +3').attuneBy).toEqual(['spellcaster'])
    expect(byName('Dwarven Thrower').speciesOnly).toEqual(['dwarf'])
    expect(byName('Potion of Healing').consumable).toBe(true)
    expect(byName('Blackrazor').sentient).toBe(true)
    expect(byName('Bag of Holding').attunement).toBe(false)

    // counts variants as one family
    expect(familyOf('Potion of Fire Resistance')).toBe(familyOf('Potion of Cold Resistance'))
    expect(familyOf('Weapon, +1, +2, or +3')).toBe(familyOf('+2 Weapon'))
    expect(familyOf('Weapon of Warning')).not.toBe(familyOf('Weapon, +1, +2, or +3'))
    expect(familyOf('Potion of Healing')).not.toBe(familyOf('Potion of Greater Healing'))

    // matches names the GM writes to pool items
    expect(matchItem(POOL, 'sentinel shield')?.name).toBe('Sentinel Shield')
    expect(matchItem(POOL, 'Wand of Magic Missile (7 charges)')?.name).toBe('Wand of Magic Missile')
    expect(matchItem(POOL, 'Rope')).toBeUndefined()
  })
})

describe('party fit', () => {
  it('reads a sheet: classes, level, weapons, armour, attunement; names who an item suits, and spots items nobody can use', () => {
    // reads a sheet: classes, level, weapons, armour, attunement
    {
      const p = profileOf({
        id: 'corin',
        name: 'Corin',
        kind: 'pc',
        subtitle: 'Level 9 Human Fighter (Champion)',
        values: { level: 9, training: 'All armor, Shields; Simple and Martial weapons' },
        actions: [{ name: 'Longsword' }, { name: 'Heavy Crossbow' }],
        inventory: [{ name: 'Plate Armor' }, { name: 'Shield' }, { name: 'Rimebrand', attuned: true }],
        spells: [{ name: 'Shield' }]
      })
      expect(p.classes).toEqual(['fighter'])
      expect(p.level).toBe(9)
      expect(p.weapons).toEqual(expect.arrayContaining(['longsword', 'crossbow']))
      expect(p.armor).toContain('heavy')
      expect(p.shield).toBe(true)
      expect(p.caster).toBe(true)
      expect(p.attuned).toBe(1)
    }

    // names who an item suits, and spots items nobody can use
    expect(fitOf(byName('Orb of Sorcery'), PARTY).unusable).toBe(true)
    expect(fitOf(byName('Robe of the Archmagi'), PARTY).suits).toEqual(['Odette (Wizard)'])
    expect(fitOf(byName('Oathbow'), PARTY).suits).toEqual(['Basia (bows)'])
    expect(fitOf(byName('Dwarven Plate'), PARTY).suits).toEqual(['Corin (heavy armour)'])
    expect(fitOf(byName('Elven Chain'), [PARTY[1], PARTY[2]]).offType).toBe(true)
    expect(fitOf(byName('Sentinel Shield'), PARTY).suits).toEqual(['Corin (shield)'])
    expect(fitOf(byName('Dwarven Thrower'), PARTY).unusable).toBe(true)
    expect(fitOf(byName('Wand of Magic Missile'), PARTY).suits).toEqual(['Corin (caster)', 'Odette (caster)'])
  })
})

describe('the draw', () => {
  it('never offers what the party already had, and never one family twice in a draw (and 5 more)', () => {
    // never offers what the party already had, and never one family twice in a draw
    {
      const history = ['Sentinel Shield', 'Wand of Magic Missile', 'Potion of Fire Resistance'].map((n) => ({ family: byName(n).family, key: byName(n).key }))
      for (let s = 1; s <= 200; s++) {
        const got = drawItems(POOL, PARTY, 5, history, { for: 'loot', count: 4, rarity: 'uncommon' }, seededRng(s))
        const names = got.map((g) => g.item.name)
        expect(names).not.toContain('Sentinel Shield')
        expect(names).not.toContain('Wand of Magic Missile')
        expect(names).not.toContain('Potion of Cold Resistance')
        expect(new Set(got.map((g) => g.item.family)).size).toBe(got.length)
        expect(names).not.toContain('Orb of Sorcery')
      }
    }

    // lets a consumable come back, but not within the last 20 items
    {
      const heal = byName('Potion of Healing')
      const recent = [{ family: heal.family, key: heal.key }]
      const old = [recent[0], ...Array.from({ length: 25 }, (_, i) => ({ family: `x${i}`, key: `x${i}` }))]
      let recentSeen = 0
      let oldSeen = 0
      for (let s = 1; s <= 300; s++) {
        if (drawItems(POOL, PARTY, 3, recent, { for: 'loot', count: 1, rarity: 'common' }, seededRng(s)).some((g) => g.item === heal)) recentSeen++
        if (drawItems(POOL, PARTY, 3, old, { for: 'loot', count: 1, rarity: 'common' }, seededRng(s)).some((g) => g.item === heal)) oldSeen++
      }
      expect(recentSeen).toBe(0)
      expect(oldSeen).toBeGreaterThan(0)
    }

    // rolls rarity from the party level
    {
      const rar = new Set<string>()
      for (let s = 1; s <= 300; s++) for (const g of drawItems(POOL, PARTY, 3, [], { for: 'loot', count: 1 }, seededRng(s))) rar.add(g.rarity)
      expect([...rar].sort()).toEqual(['common', 'rare', 'uncommon'])
      const high = new Set<string>()
      for (let s = 1; s <= 300; s++) for (const g of drawItems(POOL, PARTY, 18, [], { for: 'loot', count: 1 }, seededRng(s))) high.add(g.rarity)
      expect(high.has('common')).toBe(false)
      expect(high.has('uncommon')).toBe(false)
    }

    // fits someone about 2 times in 3 for loot
    {
      let fit = 0
      let n = 0
      for (let s = 1; s <= 600; s++) {
        for (const g of drawItems(POOL, PARTY, 5, [], { for: 'loot', count: 1, rarity: 'uncommon' }, seededRng(s))) {
          n++
          if (g.suits.length) fit++
        }
      }
      // Open rolls can fit by chance too, so the share is at least 2/3.
      expect(fit / n).toBeGreaterThan(0.66)
      expect(fit / n).toBeLessThan(0.95)
    }

    // uses the setting words for at most one item in three
    for (let s = 1; s <= 100; s++) {
      const got = drawItems(POOL, PARTY, 5, [], { for: 'loot', count: 3, rarity: 'uncommon', setting: 'fire temple' }, seededRng(s))
      expect(got.filter((g) => g.themed).length).toBeLessThanOrEqual(1)
    }

    // keeps sentient legendary items for when legendary is asked for
    for (let s = 1; s <= 100; s++) expect(drawItems(POOL, PARTY, 20, [], { for: 'loot', count: 3 }, seededRng(s)).map((g) => g.item.name)).not.toContain('Blackrazor')
  })

  it('prices shop items from the rarity, consumables at half, within a quarter either way', () => {
    expect(nicePrice(437)).toBe(440)
    expect(nicePrice(4371)).toBe(4400)
    for (let s = 1; s <= 100; s++) {
      for (const g of drawItems(POOL, PARTY, 5, [], { for: 'shop', count: 3, settlement: 'city' }, seededRng(s))) {
        const base = RARITY_VALUE[g.rarity] * (g.item.consumable ? 0.5 : 1)
        expect(g.price).toBeGreaterThanOrEqual(Math.floor(base * 0.74))
        expect(g.price).toBeLessThanOrEqual(Math.ceil(base * 1.26))
      }
    }
  })
})

describe('draws in a campaign', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  const play = async (step: Record<string, unknown>): Promise<string> => {
    const s = StepSchema.parse(step) as Step
    await checkStepFull(table, s)
    return table.stage.single((id) => runStep(table, s, id))
  }
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    // The player's character already carries a Sentinel Shield.
    const file = path.join(dir, 'sheets', 'hero.json')
    const hero = JSON.parse(await readFile(file, 'utf8'))
    hero.inventory.push({ id: 'sentinel-shield', name: 'Sentinel Shield', qty: 1 })
    await writeFile(file, JSON.stringify(hero, null, 2))
    table = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS, stage: { gapMs: 0 }, magicItems: async () => POOL })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('fills the history from the campaign on first use, then never offers those again', async () => {
    const text = await drawMagicItems(table, POOL, { for: 'loot', count: 3, rarity: 'uncommon' }, seededRng(9))
    expect(text).toMatch(/Rolled 3 magic items/)
    expect(text).toContain('already in the campaign')
    const h = await readHistory(table)
    expect(h.seeded).toBe(true)
    const owned = h.entries.filter((e) => e.how === 'owned').map((e) => e.name)
    // Sheets, the template's strongbox (its unidentified ring) and the shop card.
    expect(owned).toEqual(expect.arrayContaining(['Sentinel Shield', 'Ring of Protection', 'Potion of Healing']))
    expect(h.entries.filter((e) => e.how === 'drawn')).toHaveLength(3)
    expect(text).not.toContain('Sentinel Shield')
    // Rolled once, gone for good: the next draws never repeat them.
    const first = h.entries.filter((e) => e.how === 'drawn').map((e) => e.name)
    const again = await drawMagicItems(table, POOL, { for: 'loot', count: 3, rarity: 'uncommon' }, seededRng(9))
    for (const n of first) expect(again).not.toContain(`. ${n} —`)
  })

  it('marks rolled loot as placed and reminds the GM about hand-picked items', async () => {
    const text = await drawMagicItems(table, POOL, { for: 'loot', count: 1, rarity: 'rare' }, seededRng(4))
    const rolled = /1\. (.+?) —/.exec(text)![1]
    let r = await play({ type: 'loot', name: 'Chest', cell: 'C3', items: [{ name: rolled }, { name: 'Rope' }] })
    expect(r).not.toContain('Reminder')
    r = await play({ type: 'loot', name: 'Sack', cell: 'C4', items: [{ name: 'Wand of Magic Missile' }] })
    expect(r).toContain('Reminder: Wand of Magic Missile was not rolled')
    const h = await readHistory(table)
    expect(h.entries.find((e) => e.name === rolled)?.how).toBe('loot')
    expect(h.entries.find((e) => e.name === 'Wand of Magic Missile')?.how).toBe('hand-picked')
  })

  it('checks unidentified items by what they really are', async () => {
    const r = await play({ type: 'loot', name: 'Sack', cell: 'C4', items: [{ name: 'Dull grey cloak', secret: { name: 'Cloak of Elvenkind' } }] })
    expect(r).toContain('Reminder: Cloak of Elvenkind was not rolled')
  })

  it('takes story items and one reroll per item', async () => {
    let r = await drawMagicItems(table, POOL, { for: 'loot', story: { name: 'Bag of Holding', reason: 'Promised by the guild in session 3' } })
    expect(r).toContain('Story item registered: Bag of Holding')
    r = await play({ type: 'loot', name: 'Guild gift', cell: 'C5', items: [{ name: 'Bag of Holding' }] })
    expect(r).not.toContain('Reminder')
    const text = await drawMagicItems(table, POOL, { for: 'loot', count: 1, rarity: 'uncommon' }, seededRng(2))
    const rolled = /1\. (.+?) —/.exec(text)![1]
    r = await drawMagicItems(table, POOL, { for: 'loot', reroll: { name: rolled, reason: 'Too close to the last hoard' } }, seededRng(5))
    expect(r).toContain(`Rerolled ${rolled}`)
    const swapped = /1\. (.+?) —/.exec(r)![1]
    expect(swapped).not.toBe(rolled)
    await expect(drawMagicItems(table, POOL, { for: 'loot', reroll: { name: rolled, reason: 'again' } })).rejects.toThrow(/already rerolled/)
    await expect(drawMagicItems(table, POOL, { for: 'loot', reroll: { name: swapped, reason: 'again' } })).rejects.toThrow(/already a reroll/)
  })

  it('rolls shop stock by settlement size, with prices, and notes hand-picked wares once', async () => {
    const text = await drawMagicItems(table, POOL, { for: 'shop', settlement: 'city', count: 3 }, seededRng(7))
    expect(text).toMatch(/shop in a city/)
    expect(text.match(/Price: [\d,]+ gp/g)).toHaveLength(3)
    expect(await drawMagicItems(table, POOL, { for: 'shop', settlement: 'village' }, () => 0)).toContain('no magic items for sale')
    let note = await noteMagicItems(table, POOL, ['Ring of Swimming', 'Torch'], 'shop')
    expect(note).toContain('Ring of Swimming was not rolled')
    // The same card saved again with its old stock: no new reminder.
    note = await noteMagicItems(table, POOL, ['Ring of Swimming'], 'shop')
    expect(note).toBe('')
    expect(JSON.parse(await readFile(path.join(dir, HISTORY_FILE), 'utf8')).schemaVersion).toBe(1)
  })
})
