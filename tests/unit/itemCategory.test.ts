import { describe, expect, it } from 'vitest'
import { categoryOf, guessCategory } from '../../src/shared/itemCategory'
import { describePatches, diffSheets, listOp } from '../../src/shared/sheetOps'
import { SheetSchema, withIds } from '../../src/shared/sheet'

describe('inventory categories', () => {
  it('guesses from item names as the campaigns write them (and 3 more)', () => {
    // guesses from item names as the campaigns write them
    {
      const cases: [string, string][] = [
        ['Rimebrand (greatsword, rare; attuned)', 'weapons'],
        ['Answer (+1 hammer)', 'weapons'],
        ['Light crossbow +1', 'weapons'],
        ['Shield +2 (the forge\'s)', 'armour'],
        ['Studded leather armor', 'armour'],
        ['White-scale coat of plates (Armour of Resistance, cold)', 'armour'],
        ['Sling bullets', 'ammunition'],
        ['Blowgun darts', 'ammunition'],
        ['Potion of Greater Healing', 'consumables'],
        ['Minor healing potion', 'consumables'],
        ['Holy water (flask)', 'consumables'],
        ['Rations (days)', 'consumables'],
        ['Ring of Protection', 'magic'],
        ['Cloak of the Manta Ray (Corin\'s, lent)', 'magic'],
        ['Wand of Magic Missiles', 'magic'],
        ["Thieves' toolkit", 'tools'],
        ["Healer's kit", 'tools'],
        ['Lute, battered but loved', 'tools'],
        ['Rope (50 feet, hemp)', 'gear'],
        ['Ball Bearings (bag of iron shot)', 'gear'],
        ['Owlbear cloak', 'clothing'],
        ['Old coins, acid-pitted (Imperial gold and League silver)', 'valuables'],
        ['Diamond (50 crowns), for Chromatic Orb', 'valuables'],
        ["Ilse Varrow's sealed letter", 'documents'],
        ['The Tollhouse keys', 'documents'],
        ['Clockwork mouse', 'misc']
      ]
      for (const [name, cat] of cases) expect([name, guessCategory(name)]).toEqual([name, cat])
    }

    // a name the rules don't know is a weapon when the sheet attacks with it
    expect(guessCategory('Mam', ['Mam (halberd)'])).toBe('weapons')
    expect(guessCategory('Mam')).toBe('misc')

    // an item's own category wins over the guess
    expect(categoryOf({ name: 'Potion of Healing', category: 'magic' })).toBe('magic')
    expect(categoryOf({ name: 'Potion of Healing', category: 'nonsense' })).toBe('consumables')

    // The player files an item under a category, the log says so, and null puts it back on the guess
    {
      const sheet = withIds(SheetSchema.parse({ schemaVersion: 1, id: 'hero', name: 'Hero', hp: { current: 5, max: 5 }, inventory: [{ id: 'rope', name: 'Rope' }] }))
      const filed = listOp(sheet, 'inventory', 'update', 'rope', { category: 'tools' })
      expect(filed.inventory[0].category).toBe('tools')
      expect(describePatches(diffSheets(sheet, filed), null)).toEqual(['filed Rope under Tools and instruments'])
      const back = listOp(filed, 'inventory', 'update', 'rope', { category: null })
      expect(back.inventory[0].category).toBeUndefined()
      expect(() => listOp(sheet, 'inventory', 'update', 'rope', { category: 'junk' })).toThrow(/category/)
    }
  })
})
