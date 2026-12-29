import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import { gmAskOracle, gmRollTable, listTablesText, writeCampaignTable } from './randomTables'
import { LIKELIHOODS, tableText, type Likelihood } from '../shared/randomTables'

/** Random tables (weather, encounters, rumours…) and the yes/no oracle. */
export function registerRandomTableTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'list_tables',
    {
      title: 'List random tables',
      description:
        "Every random table you can roll on: the campaign's own (tables/), the world's (its Tables folder; GM ONLY ones " +
        "are secret) and the app's generic ones. filter: words to narrow it (e.g. \"weather\", \"forest\", \"rumour\", \"lamellar\").",
      inputSchema: { filter: z.string().max(80).optional() }
    },
    guard(async (t, a) => {
      await t.randomTables.refresh()
      const probs = t.randomTables.problems()
      return text(listTablesText(t.randomTables, a.filter) + (probs.length ? `\n\nProblems in table files:\n${probs.slice(0, 20).join('\n')}` : ''))
    })
  )

  server.registerTool(
    'show_table',
    {
      title: 'Read a random table',
      description: 'The whole table with its rows and GM notes (the player never sees GM notes). table: an id or title from list_tables.',
      inputSchema: { table: z.string().min(1).max(120) }
    },
    guard(async (t, a) => {
      await t.randomTables.refresh()
      return text(tableText(t.randomTables.find(a.table)))
    })
  )

  server.registerTool(
    'roll_table',
    {
      title: 'Roll on a random table',
      description:
        "Roll on a table with the physics dice, in the open: the player sees the dice land and the table's name. Dice in the result " +
        '(e.g. "2d4 wolves") and [[linked tables]] are thrown too, one after the other. reveal (default: the table\'s own): ' +
        'full = the player reads the result; roll = the player sees the dice and table name only, so you reveal it by playing it (encounters); ' +
        'secret = nothing shown. modifier: added to the roll (e.g. +2 at night), times: roll more than once. ' +
        "A table with a column per season (weather) uses the season on the campaign's calendar by itself. " +
        'What comes up is binding: build on it, interpret it to fit, never quietly reroll.',
      inputSchema: {
        table: z.string().min(1).max(120),
        reveal: z.enum(['full', 'roll', 'secret']).optional(),
        modifier: z.number().int().min(-20).max(20).optional(),
        times: z.number().int().min(1).max(6).optional(),
        season: z.string().max(30).optional().describe("Only to use another season's odds than the calendar's")
      }
    },
    guard(async (t, a) => {
      await t.randomTables.refresh()
      t.randomTables.find(a.table)
      return text(await t.stage.section(() => gmRollTable(t, a.table, { reveal: a.reveal, modifier: a.modifier, times: a.times, season: a.season }), 0, { anyTab: true }))
    })
  )

  server.registerTool(
    'write_table',
    {
      title: 'Write a random table for this campaign',
      description:
        "Make or replace a table file in the campaign's tables/ folder (a town's rumours, a dungeon's wandering monsters). " +
        'Markdown: a "## Title" heading, optional lines "die: d8" and "reveal: full|roll|secret" and "tags: …", then a pipe table ' +
        '"| d8 | Result |" with rows like "| 1-2 | … |" covering every number the die can roll. Put "(GM: …)" in a row for a ' +
        'note only you see (e.g. whether a rumour is true). "2d4" style dice and [[Other table]] links in results are rolled too. ' +
        'Odds that change with the season: "| Weather | Spring | Summer | Autumn | Winter |", the result first, then its roll in each season (— for never). ' +
        'Several tables can go in one file. Replaces the whole file.',
      inputSchema: {
        file: z.string().min(1).max(60).describe('File name, e.g. "millbrook-rumours"'),
        markdown: z.string().min(10).max(40000)
      }
    },
    guard(async (t, a) => {
      const r = await writeCampaignTable(t, a)
      const probs = r.tables.flatMap((x) => x.problems)
      return text(
        `Saved ${r.file}: ${r.tables.map((x) => `${x.id} (${x.die}, ${x.rows.length} rows)`).join(', ')}.` + (probs.length ? `\nProblems to fix: ${probs.join('; ')}` : '')
      )
    })
  )

  server.registerTool(
    'ask_oracle',
    {
      title: 'Ask the yes/no oracle',
      description:
        'When you are unsure how the world would go (is the guard awake? does the rope hold?), ask a yes/no question, pick how ' +
        'likely it is, and a d100 decides, in the open. Answers: Yes, and… / Yes / Yes, but… / No, but… / No / No, and…; doubles ' +
        'add a twist. The answer is binding. for_player: true answers the question the player asked you to judge the odds for. ' +
        'secret: the player sees nothing (not with for_player).',
      inputSchema: {
        question: z.string().min(3).max(200),
        likelihood: z.enum(LIKELIHOODS as unknown as [Likelihood, ...Likelihood[]]),
        secret: z.boolean().optional(),
        for_player: z.boolean().optional()
      }
    },
    guard(async (t, a) => {
      if (a.for_player && !t.oracleWait) return text('The player has no oracle question waiting for you. Ask it without for_player.')
      return text(await t.stage.section(() => gmAskOracle(t, a.question, a.likelihood, { secret: a.secret, forPlayer: a.for_player }), 0, { anyTab: true }))
    })
  )
}
