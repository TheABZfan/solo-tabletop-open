import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { kitCard, reactionLine } from '../../src/shared/kitCard'
import { SheetSchema, SystemSheetSchema, withIds, type Sheet, type SheetInput, type SystemSheet } from '../../src/shared/sheet'
import { SYSTEMS } from './helpers'

const loadSys = async (id: string): Promise<SystemSheet> =>
  SystemSheetSchema.parse(JSON.parse(await readFile(path.join(SYSTEMS, id, 'sheet.schema.json'), 'utf8')))
const sheet = (s: Partial<SheetInput> & { name: string }): Sheet =>
  withIds(SheetSchema.parse({ schemaVersion: 1, id: s.name.toLowerCase(), kind: 'companion', hp: { current: 20, max: 20 }, ...s }))

describe('kit card', () => {
  it('lists what a caster can still cast, its reactions, resources, items and tactics; shows features with no uses left and 2e actions', async () => {
    // lists what a caster can still cast, its reactions, resources, items and tactics
    {
      const sys = await loadSys('dnd5e-2024')
      const basia = sheet({
        name: 'Basia',
        values: { level: 5, int: 18, dex: 14, ac: 12, speed: '30 ft.' },
        concentration: 'Haste',
        resources: [
          { id: 'slot-1', name: 'Level 1 slots', kind: 'slot', level: 1, current: 2, max: 4, reset: 'long' },
          { id: 'slot-3', name: 'Level 3 slots', kind: 'slot', level: 3, current: 0, max: 2, reset: 'long' },
          { id: 'arcane-recovery', name: 'Arcane Recovery', kind: 'feature', current: 1, max: 1, reset: 'long' },
          { id: 'wand-charges', name: 'Wand charges', kind: 'charge', current: 3, max: 7, reset: 'dawn' }
        ],
        spells: [
          { name: 'Fire Bolt', level: 0, attack: true, damage: '2d10', range: '120 ft.' },
          { name: 'Shield', level: 1, castingTime: '1 reaction' },
          { name: 'Magic Missile', level: 1, damage: '3d4+3' },
          { name: 'Fireball', level: 3, save: 'Dex', damage: '8d6' },
          { name: 'Counterspell', level: 3, castingTime: 'Reaction' },
          { name: 'Haste', level: 3, concentration: true },
          { name: 'Sleep', level: 1, prepared: false }
        ],
        features: [
          { name: 'Portent', kind: 'trait', text: 'Replace a roll you can see with a foretelling roll.' },
          { name: 'Misty Step trick', kind: 'bonus', text: 'Teleport 30 ft.' }
        ],
        inventory: [
          { name: 'Potion of Healing', qty: 2 },
          { name: 'Wand of Magic Missiles', qty: 1, charges: 'wand-charges' },
          { name: 'Rope', qty: 1 }
        ],
        tactics: 'Stays behind the front line; saves Counterspell for enemy casters.'
      })
      const card = kitCard(basia, sys)
      expect(card).toMatch(/^KIT — Basia \(companion, sheet basia\): HP 20\/20; AC 12; speed 30 ft\.; no conditions\./)
      expect(card).toContain('Slots: Level 1 slots 2/4, Level 3 slots 0/2. Concentrating on Haste: a new concentration spell ends it.')
      expect(card).toContain('- Cantrips: Fire Bolt [attack, 2d10, 120 ft.]')
      expect(card).toContain('- Level 1: Shield [reaction]; Magic Missile [3d4+3]')
      // Level 3 slots are spent: those spells are listed as blocked, not as options.
      expect(card).toContain('- No slot or use left for: Fireball, Counterspell, Haste')
      expect(card).toContain('- (1 known but not prepared)')
      expect(card).toContain('Bonus actions: Misty Step trick: Teleport 30 ft.')
      expect(card).toContain('Traits and passives: Portent')
      expect(card).toContain('Resources: Arcane Recovery 1/1 (back on long), Wand charges 3/7 (back on dawn).')
      expect(card).toContain('Items to use: Potion of Healing x2; Wand of Magic Missiles (Wand charges 3/7).')
      expect(card).not.toContain('Rope')
      expect(card).toContain('Tactics: Stays behind the front line; saves Counterspell for enemy casters.')
      // Off her turn: Shield can still be cast, Counterspell can't (no level 3 slot).
      expect(reactionLine(basia)).toBe('Shield (spell)')
    }

    // shows features with no uses left and 2e actions
    {
      const sys = await loadSys('pf2e-remaster')
      const nolan = sheet({
        name: 'Nolan',
        values: { level: 2 },
        resources: [{ id: 'focus', name: 'Focus Points', kind: 'focus', current: 0, max: 1, reset: 'refocus' }],
        features: [
          { name: 'Reactive Strike', kind: 'reaction', text: 'Strike a creature leaving your reach.' },
          { name: 'Lay on Hands', kind: 'action', uses: 'focus', text: 'Heal an ally.' }
        ],
        spells: [{ name: 'Lay On Hands', level: 1, actions: '1', uses: 'focus' }]
      })
      const card = kitCard(nolan, sys, { actionsLeft: 2, reactionReady: false })
      expect(card).toContain('Turn: 2 actions; reaction used.')
      expect(card).toContain('Actions and activities: Lay on Hands (NONE LEFT: Focus Points 0/1)')
      expect(card).toContain('Reactions: Reactive Strike')
      expect(card).toContain('- No slot or use left for: Lay On Hands')
      expect(card).toContain('Tactics: none written yet')
    }
  })
})
