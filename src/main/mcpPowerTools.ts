import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import { gmMarkNews, gmPowerSeen, gmQueueNews, gmWorldPowers, gmWorldTurn, gmWritePower } from './powers'
import { PACES, POWER_KINDS, POWER_STATUSES } from '../shared/powers'

/** The living world: the secret roster of rivals, bigger fish and threats, their clocks, and their news. */
export function registerPowerTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'world_powers',
    {
      title: 'The living world: who else is out there',
      description:
        "The secret roster of rivals, bigger fish and threats (gm-secrets/powers.json; the player never sees it): one line each, the world's last turn, " +
        'news on its way and whether the party is overdue a sign of the wider world. id: one power in full (deeds, what people say, why they would ' +
        'notice the party, clock, where their stats are). The app already gives you the summary at the start of each conversation.',
      inputSchema: { id: z.string().max(80).optional() }
    },
    guard(async (t, a: { id?: string }) => text(await gmWorldPowers(t, a)))
  )

  const clock = z
    .object({
      goal: z.string().min(2).max(300).optional(),
      size: z.number().int().min(2).max(12).optional().describe('Steps to the goal: 4 to 8 is usual'),
      filled: z.number().int().min(0).max(12).optional(),
      onFill: z.string().max(400).optional().describe('What happens in the world when it fills')
    })
    .nullable()

  server.registerTool(
    'write_power',
    {
      title: 'Add or change a power',
      description:
        'Add a power to the secret roster, or change one (only the fields you pass change). A new one needs id, name, kind, scale and summary, and ' +
        'should have wants, notices (why and when they would ever take notice of the party: most bigger fish never would, unless the party walks into ' +
        'their business or does something that registers at their scale), deeds, places and a clock. kind: rival (a peer after the same work, ' +
        'renown or prizes), bigger-fish (a tier above; busy with their own affairs), threat (working toward a catastrophe), wildcard. scale: their ' +
        'power in game terms ("CR 24 ancient blue dragon", "level 18 wizard, seven lamps"). stats: the gm-secrets file with their stat block, ' +
        'written before they ever fight. add_deed: one more deed. status gone: dead or out of the game (kept for the record). remove: delete it.',
      inputSchema: {
        id: z.string().min(2).max(60).describe('Lower-case words with hyphens, e.g. "the-grey-company"'),
        name: z.string().min(2).max(80).optional(),
        aliases: z.array(z.string().min(3).max(60)).max(8).optional(),
        kind: z.enum(POWER_KINDS).optional(),
        status: z.enum(POWER_STATUSES).optional(),
        scale: z.string().max(160).optional(),
        summary: z.string().max(240).optional().describe('One line: what they are doing now'),
        public: z.string().max(600).optional().describe('What ordinary people say about them'),
        wants: z.string().max(400).optional(),
        deeds: z.array(z.string().min(2).max(300)).max(8).optional(),
        add_deed: z.string().min(2).max(300).optional(),
        notices: z.string().max(400).optional(),
        places: z.array(z.string().min(3).max(60)).max(10).optional(),
        stats: z.string().max(200).optional(),
        clock: clock.optional(),
        pace: z.enum(PACES).optional().describe('How fast their clock moves: slow, steady (default) or fast'),
        notes: z.string().max(1500).optional(),
        remove: z.boolean().optional()
      }
    },
    guard(async (t, a: Parameters<typeof gmWritePower>[1]) => text(await gmWritePower(t, a)))
  )

  server.registerTool(
    'world_turn',
    {
      title: 'Turn the world',
      description:
        "Move every active power's clock, with secret dice: one d6 per week since the last turn (slow 5+, steady 4+, fast 3+). Call it at the start " +
        'of each session (the app says when) and whenever a week or more passes. Then decide what each move meant (write_power), and queue_news for ' +
        'what could reach the party. Nothing is shown to the player.',
      inputSchema: { force: z.boolean().optional().describe('Turn again on the same day (only after a lot has happened)') }
    },
    guard(async (t, a: { force?: boolean }) => text(await gmWorldTurn(t, a)))
  )

  server.registerTool(
    'queue_news',
    {
      title: 'Send news on its way',
      description:
        'News of a power (or of the wider world) that will reach the party: the app holds it and tells you on the day it is due, so you never have ' +
        "to remember it. Write what reaches them, garbled as rumour would be, not the truth. arrives_day (campaign day) or in_days: when it gets " +
        'there at the speed of riders, carts and boats. where and via: where it can be heard and how ("Millfeld market", "carters", "a letter"). ' +
        'told: true to log a sign you have just played (an aftermath, a visitor), so the pace counter knows.',
      inputSchema: {
        text: z.string().min(2).max(400),
        power: z.string().max(60).optional().describe('The power it is about, by id'),
        arrives_day: z.number().int().min(0).optional(),
        in_days: z.number().int().min(0).max(400).optional(),
        where: z.string().max(120).optional(),
        via: z.string().max(120).optional(),
        told: z.boolean().optional()
      }
    },
    guard(async (t, a: Parameters<typeof gmQueueNews>[1]) => text(await gmQueueNews(t, a)))
  )

  server.registerTool(
    'mark_news',
    {
      title: 'Mark news played',
      description: 'After playing a piece of news: status told. dropped: it never reaches the party. pending (with arrives_day): delay it.',
      inputSchema: {
        id: z.string().min(2).max(60),
        status: z.enum(['told', 'dropped', 'pending']),
        arrives_day: z.number().int().min(0).optional()
      }
    },
    guard(async (t, a: { id: string; status: 'told' | 'dropped' | 'pending'; arrives_day?: number }) => text(await gmMarkNews(t, a)))
  )

  server.registerTool(
    'power_seen',
    {
      title: 'A power was onscreen',
      description: 'A power crossed the party\'s path in person (or its deed was seen first hand). what: the deed, in a line (added to their deeds).',
      inputSchema: { id: z.string().min(2).max(60), what: z.string().max(300).optional() }
    },
    guard(async (t, a: { id: string; what?: string }) => text(await gmPowerSeen(t, a)))
  )
}
