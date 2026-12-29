import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import type { WorldLibrary } from './world'
import { RECALL_WHERE, formatHits, recallSearch, recentLogLines, type RecallWhere } from './continuity'

/** recall (one search over the campaign's whole record) and recent_log (the session log's last stretch). */
export function registerRecallTools(server: McpServer, guard: Guard, world: () => WorldLibrary | null): void {
  server.registerTool(
    'recall',
    {
      title: 'Recall from the campaign record',
      description:
        'Search everything the campaign has written down for a name, place, thing or phrase: journal tabs (session digests, ' +
        "session journals and ledgers, the app's session logs, quests, Story so far), NPC cards, gm-secrets/ (GM ONLY) and an " +
        "imported old campaign's files, plus the linked world's lore. Returns short quotes, best and newest first, each with its " +
        'file, session and in-game day. Use it BEFORE anyone mentions the past: a relative, an old promise or debt, a date or ' +
        'feast, a quote, an item, a rank, who was where. Then read the file it points at if you need more. If nothing is found, ' +
        "keep the detail vague rather than invent it, or ask the player ((in brackets)).",
      inputSchema: {
        query: z.string().min(2).max(200).describe('A name or a few words, e.g. "Hedda mother" or "silver signet ring"'),
        where: z.enum(RECALL_WHERE).default('all').describe('Narrow to journal, cards, secrets or old (the imported old campaign)'),
        limit: z.number().int().min(1).max(40).default(12)
      }
    },
    guard(async (t, a: { query: string; where: RecallWhere; limit: number }) => {
      const hits = await recallSearch(t.dir, a.query, { where: a.where, limit: a.limit })
      const parts: string[] = []
      if (hits.length) parts.push(formatHits(hits))
      const w = world()
      if (w && (a.where === 'all' || a.where === 'old')) {
        await w.refresh().catch(() => undefined)
        const lore = w.search(a.query, { limit: 4, secret: true })
        if (lore.length)
          parts.push(
            `World lore (${w.name}; read_lore for more):\n` +
              lore.map((h) => `- [${h.id}] ${[...h.trail.slice(1), h.title].join(' › ')}${h.secret ? ' (GM ONLY)' : ''}\n  ${h.excerpt}`).join('\n')
          )
      }
      if (!parts.length)
        return text(
          `Nothing in the campaign record matches "${a.query}". Don't invent a past detail to fill the gap: keep it vague, or ask the player ((in brackets)). If you settle something new, write it down (the card's Fixed facts, or the session digest).`
        )
      return text(parts.join('\n\n'))
    })
  )

  server.registerTool(
    'recent_log',
    {
      title: 'The last stretch of the session log',
      description:
        "The last lines of the app's session log (everything the player saw happen, newest last), across days if needed. Use it at " +
        'start-up or after a compaction for the exact latest moment, instead of reading a whole session-log tab, which can be ' +
        'very long.',
      inputSchema: { lines: z.number().int().min(10).max(400).default(80) }
    },
    guard(async (t, a: { lines: number }) => {
      const out = recentLogLines(t.notes.tabs(), a.lines)
      return text(out || 'There is no session log yet.')
    })
  )
}
