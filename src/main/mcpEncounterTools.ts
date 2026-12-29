import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import type { RulesLibrary } from './rules'
import { averageLevel, gmDrawEncounter, gmStoryFoe, partyLevels } from './encounters'
import { gmDrawSummoner } from './summoners'
import { SUMMONER_ROLES } from '../shared/summoners'
import { gmDrawQuest, gmEnemyPlan, gmVariety } from './variety'
import { CLIMATES, DIFFICULTIES, PURPOSES, SEASONS } from '../shared/encounters'

/** The encounter draw: creatures rolled by the app from the whole bestiary, and story foes that skip it. */
export function registerEncounterTools(server: McpServer, guard: Guard, rules: () => RulesLibrary | null): void {
  server.registerTool(
    'draw_encounter',
    {
      title: 'Draw an encounter',
      description:
        'Roll who turns up, from every creature in the rules library (5e: the SRD; 2e: Monster Core 1 and 2; and any ' +
        'books the player added), sized to who is really there (present; every companion there counts, a bonded eidolon or familiar does not) with the system\'s XP budget (DMG 2024 or GM Core), kept away from what ' +
        'the party met lately, with an enemy plan for the fight. Use it for every creature encounter that is not a planned story foe: travel and road ' +
        'encounters, who lives in a room, what answers a noise, a night camp, and the help a story villain keeps (purpose guards + serves). ' +
        'The encounter check still decides WHETHER something comes; this decides WHAT. The player sees nothing until you play it. ' +
        'terrain: words like "forest", "snowy hills", "mountain pass", "road through farmland", "swamp", "coast", "ruins", "city streets", "underdark". ' +
        'season: winter changes the mix but a temperate winter is NOT arctic (true polar/glacier regions: climate "cold"). ' +
        'climate: temperate (default), cold, hot, tropical. region: a region name; a world or campaign table tagged "bestiary" for it is favoured. ' +
        'difficulty: low, moderate or high (2e: high = severe; left out: rolled). purpose: travel (default), lair, guards, hunt, ambush, or boss ' +
        '(three boss candidates the party has never met, for a boss that comes up on the spot; planned bosses are chosen, not rolled). setting: a few ' +
        'words that may nudge it ("old battlefield", "spider-haunted pass"); at most one draw in three follows them. serves: the villain or faction ' +
        'these creatures work for ("fire cult", "smuggler ring", "necromancer"): beasts, constructs, summoned things and monsters before more people. ' +
        'reroll: once, with the reason the last draw breaks the story or is a bad matchup for this party right now. The answer ends with what the party has left.',
      inputSchema: {
        terrain: z.string().min(2).max(120),
        season: z.enum(SEASONS).optional(),
        climate: z.enum(CLIMATES).optional(),
        region: z.string().max(80).optional(),
        difficulty: z.enum(DIFFICULTIES).optional(),
        purpose: z.enum(PURPOSES).optional(),
        setting: z.string().max(120).optional(),
        present: z.array(z.string().min(1)).max(12).optional().describe('Companions really with the player\'s character right now, by name ([] when alone). Needed when the party has companions'),
        party_levels: z.array(z.number().int().min(1).max(25)).max(12).optional().describe('Only if the sheets are wrong: one level per character'),
        reroll: z.string().max(300).optional().describe('Why the last draw breaks the story, or why it is a bad matchup (once per draw)'),
        serves: z.string().max(120).optional().describe('The story villain or faction these creatures serve (their help, guards, pets, summons)')
      }
    },
    guard(async (t, a) => text(await gmDrawEncounter(t, rules(), a)))
  )

  server.registerTool(
    'story_foe',
    {
      title: 'Mark a story foe',
      description:
        'A recurring enemy the story is about (an enemy company, a cult, a named villain and their kind, a planned boss): placing them never needs ' +
        'a draw and they skip the cool-down. name: the monster or token name ("river-gang deserter", "Frost Giant"). remove: true to end it.',
      inputSchema: {
        name: z.string().min(1).max(120),
        reason: z.string().max(300).optional(),
        remove: z.boolean().optional()
      }
    },
    guard(async (t, a) => text(await gmStoryFoe(t, rules(), a)))
  )

  server.registerTool(
    'enemy_plan',
    {
      title: 'Draw an enemy plan',
      description:
        'Draw the plan a group of foes brings to a fight (ambush from cover, hit and run, take a hostage, lure into a hazard, fight from height, ' +
        'in waves...), away from the plans used lately. draw_encounter already gives one; use this for planned story fights and bosses, before ' +
        'the fight, and write it in the fight\'s secret notes. foes: who it is for ("the smuggler crew and their two mastiffs"). mind: clever ' +
        '(thinks and prepares), cunning (an animal\'s or monster\'s instincts) or mindless; left out, guessed from the foes. count: how many foes.',
      inputSchema: {
        foes: z.string().min(2).max(200),
        mind: z.enum(['clever', 'cunning', 'mindless']).optional(),
        count: z.number().int().min(1).max(60).optional()
      }
    },
    guard(async (t, a) => text(await gmEnemyPlan(t, rules(), a)))
  )

  server.registerTool(
    'draw_quest',
    {
      title: 'Draw quest seeds',
      description:
        'Three seeds for the next job, hook or side quest: a kind of job (hunt, rescue, heist, escort, hold a place, lift a curse, explore...), ' +
        'a kind of opposition (with library creatures that fit the party\'s level), who asks and a twist, kept away from the last few quests. ' +
        'Use it whenever the world offers new work or a new problem. Pick one that fits the story, make it your own, then record it with ' +
        'choose: <1-3> (title: your own name for it). terrain: where it would happen, for the creature suggestions.',
      inputSchema: {
        terrain: z.string().max(120).optional(),
        choose: z.number().int().min(1).max(3).optional(),
        title: z.string().max(120).optional()
      }
    },
    guard(async (t, a) => text(await gmDrawQuest(t, rules(), a)))
  )

  server.registerTool(
    'draw_summoner',
    {
      title: 'Another Summoner',
      description:
        'Another Summoner of the world with an eidolon nobody else has (house rule "Other Summoners in the world"). They are rare: draw_encounter and draw_quest bring one ' +
        'by themselves, so draw here only when the story calls for one (why). role: traveller, patron, rival or foe. same_as: the id of a Summoner whose kind of eidolon ' +
        'this one shares on purpose (twins, an order). id with met: true once the party has met them; name and eidolon keep the names you gave. list: all so far. Secret from the player.',
      inputSchema: {
        role: z.enum(SUMMONER_ROLES).optional(),
        why: z.string().max(300).optional(),
        same_as: z.string().max(40).optional(),
        id: z.string().max(40).optional(),
        met: z.boolean().optional(),
        name: z.string().max(80).optional(),
        eidolon: z.string().max(80).optional(),
        list: z.boolean().optional()
      }
    },
    guard(async (t, a) => text(await gmDrawSummoner(t, a, averageLevel(partyLevels(t)))))
  )

  server.registerTool(
    'variety',
    {
      title: 'Variety ledger',
      description:
        'What the party has fought lately (kinds of foe, people only or not, kinds not met), the enemy plans used and the recent jobs. ' +
        'The app records each fight when initiative starts. Read it before you prepare a fight, a villain\'s forces or the next adventure.',
      inputSchema: {}
    },
    guard(async (t) => text(await gmVariety(t, rules())))
  )
}
