import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { spellNames } from '../shared/spellBook'
import { playOne, text, type Guard } from './mcpToolKit'
import { CastSpellShape, SpellActionShape, TeleportShape, type CastSpellInput, type SpellActionInput, type TeleportInput } from './spellShapes'
import { castSpell, checkCast, checkSpellAction, spellAction } from './tableSpells'

/** Spells on the battlemap: cast_spell, teleport, spell_action. */
export function registerSpellTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'cast_spell',
    {
      title: 'Cast a spell on the battlemap',
      description:
        'Everything a spell shows on the battlemap, played step by step in the right order: the slot is spent; an attack ' +
        'spell ROLLS ITS ATTACK FIRST (against the token\'s ac or the sheet\'s AC; give ac otherwise) and only then plays ' +
        'its animation as a hit or a miss (never animate an attack before its roll); a spell with a save plays, then ' +
        'rolls each target\'s save when you give save_dc (the player\'s own saves: ask them, then give saved); then ' +
        'teleports (the token vanishes and appears, it never slides), pulls, the lasting look on the tokens (a status ' +
        'that ends with the spell), auras (Wall of Fire, Tiny Hut, Spirit Guardians) and creations (Arcane ' +
        'Hand, Mage Hand, Arcane Eye: a token that stays until the spell ends). With `damage` the app settles HP too. Without it HP stays as it is: roll ' +
        'damage and apply hp steps after it. again: a later use without a new slot (a glyph going ' +
        `off). Spells it knows: EVERY 5e cantrip and spell in the rules library (the SRD 5.2, up to 9th level), plus ${spellNames('dnd5e', { core: true }).join(', ')}. In 5e it also plays every showy class feature by name (Rage, Action Surge, Sneak Attack, Turn Undead, Wild Shape with beast, Metamagic...: gm_guide class-features). ` +
        `In a 2e campaign it also ` +
        `plays martial and skill actions (the attack or check is rolled first; critical hits by degree of ` +
        `success; pushes and charges handled): ${spellNames('pf2e').join(', ')}; plus EVERY spell of the 2e rules library's core books (cantrips, focus spells, compositions, all ranks; by its Remaster or old name). Inside play_sequence use a ` +
        'cast_spell step.',
      inputSchema: CastSpellShape
    },
    guard(async (t, a: CastSpellInput) => {
      checkCast(t, a)
      return text(await t.stage.section(() => castSpell(t, a)))
    })
  )

  server.registerTool(
    'teleport',
    {
      title: 'Teleport a token',
      description:
        'A creature vanishes and appears on another square at once (never a slide): style ghost (a renamed Misty Step: ' +
        'turns ghostly and blinks across), door (Dimension Door), smoke (Cape of the Mountebank), mist (plain Misty Step), ' +
        'flash. with: a willing creature within 5 ft comes along. Refused when the square is taken or out of range (feet). ' +
        'cast_spell does this by itself for teleport spells. Plays as a step (teleport step in play_sequence).',
      inputSchema: TeleportShape
    },
    guard(async (t, a: TeleportInput) => text(await playOne(t, { type: 'teleport', ...a })))
  )

  server.registerTool(
    'spell_action',
    {
      title: "Use a spell's creation",
      description:
        "What a lasting spell's creation does, animated: Arcane Hand (or its renamed form) move, fist (Clenched Fist: the attack " +
        'is rolled first, then the hit or miss shows), shove (Forceful Hand: the Strength save is rolled, then the push), ' +
        'grasp (Grasping Hand: Dexterity save, then Grappled and held), crush (squeeze the held creature), interpose ' +
        '(Interposing Hand), release; Mage Hand and Arcane Eye move; pop_image: a Mirror Image duplicate is struck and ' +
        'vanishes. HP changes are still your hp steps. Inside play_sequence use a spell_action step.',
      inputSchema: SpellActionShape
    },
    guard(async (t, a: SpellActionInput) => {
      checkSpellAction(t, a)
      return text(await t.stage.section(() => spellAction(t, a)))
    })
  )
}

