import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { playOne, text, type Guard } from './mcpToolKit'
import { GiveShape, IdentifyShape, LootInputShape, UpdateLootShape, describeLoot, gmGive, updateLoot } from './tableLoot'
import { STASH_ID } from '../shared/loot'
import { DrawShape, drawMagicItems, type DrawArgs } from './magicItemDraw'

const ITEM_HELP =
  'items: [{name, qty?, weight? (lb for one; left out = looked up in the SRD equipment tables), value? ("50 gp"), notes?, ' +
  'ammo? (a sheet resource these add to, e.g. "Arrows"), hidden? (found later: reveal with update_loot reveal_items), ' +
  'secret? (UNIDENTIFIED: name/notes are what the player sees, e.g. "Faintly glowing silver ring"; secret {name, notes?, value?, ' +
  'rules?, attunement?} is what it really is. The player never sees the secret until you use identify_item)}]. coins: {"gp": 34, "sp": 120}.'

/** Loot piles, the party stash, handing things over and identifying magic items. */
export function registerLootTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'place_loot',
    {
      title: 'Put loot down',
      description:
        'Treasure goes into a loot pile, not straight onto a sheet: on a scene card (card: its id; a Loot box appears on ' +
        'the card) or on the battlemap as a sack token (cell, and scene if not the current one). The player drags things to their ' +
        'sheet, a companion or the party stash, and splits the coins; you hear every move. Giving an existing pile id adds ' +
        `to it. ${ITEM_HELP} Plays as a step (a loot step inside play_sequence), so put it after the chest opens.`,
      inputSchema: LootInputShape
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'loot', ...a } as never)))
  )

  server.registerTool(
    'draw_magic_items',
    {
      title: 'Roll magic items',
      description:
        'EVERY magic item in loot or a shop comes from here: the app rolls them from every magic item in the rules library, ' +
        'weighted toward what the party can use (about 2 in 3 for loot, 1 in 2 for shops) and never repeating anything the ' +
        'party has owned or been offered. Rarity follows the party level (loot) or the settlement size (shop). Use what comes ' +
        'up; dress it for the place, never swap it. reroll: once per item, with a reason. story: register a story item ' +
        '(quest item, foreshadowed, earned on purpose) instead of rolling. The player never sees the rolls. Coins, gems, art and ' +
        'mundane gear do not need this.',
      inputSchema: DrawShape
    },
    guard(async (t, a: DrawArgs) => text(await drawMagicItems(t, (await t.magicItems().catch(() => null)) ?? [], a)))
  )

  server.registerTool(
    'get_loot',
    {
      title: 'List loot piles',
      description: `Every loot pile (with hidden items and the truth about unidentified ones) and the party stash (id ${STASH_ID}). When carrying weight is on for this campaign, also who carries what against their capacity.`,
      inputSchema: {}
    },
    guard(async (t) => text(describeLoot(t).join('\n')))
  )

  server.registerTool(
    'update_loot',
    {
      title: 'Change a loot pile',
      description: `Rename, move, hide or reveal a pile (or some hidden items in it), replace its items or coins, or remove it. The stash is "${STASH_ID}". ${ITEM_HELP}`,
      inputSchema: UpdateLootShape
    },
    guard(async (t, a: z.infer<z.ZodObject<typeof UpdateLootShape>>) => text(await updateLoot(t, a)))
  )

  server.registerTool(
    'give_item',
    {
      title: 'Hand something over',
      description:
        'Move items or coins between sheets, loot piles and the party stash: a companion hands the player something they asked ' +
        'for, a companion pockets a share, a pickpocket lifts a purse, the GM takes back a cursed blade. The player can give to ' +
        'companions themselves but never take from them: when they press "Ask for it", you decide in character and use this. ' +
        'Stacks join, ammunition goes onto its counter, unidentified items stay unidentified.',
      inputSchema: GiveShape
    },
    guard(async (t, a: z.infer<z.ZodObject<typeof GiveShape>>) => text(await gmGive(t, a)))
  )

  server.registerTool(
    'identify_item',
    {
      title: 'Identify a magic item',
      description:
        'Reveal what an unidentified item really is (from its secret): after a short rest studying it, the Identify spell, ' +
        'attuning, or a sage. Give name and/or notes instead to reveal only part ("Ring of ... (needs attunement)"); the ' +
        'secret stays. Plays as a step (an identify step inside play_sequence); the sheet highlights the item.',
      inputSchema: IdentifyShape
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'identify', ...a } as never)))
  )
}
