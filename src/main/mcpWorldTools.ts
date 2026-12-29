import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { WorldLibrary } from './world'
import type { ToolResult } from './mcpToolKit'

// The GM's tools for the player's own world (Documents\Solo Tabletop\Worlds\<world>): read-only.

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })
const fail = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }], isError: true })

const NO_WORLD =
  "This campaign isn't linked to one of the player's worlds, so there is no world lore to read. (The player links one in Campaigns → This campaign → World.)"

export function registerWorldTools(server: McpServer, world: () => WorldLibrary | null): void {
  server.registerTool(
    'world_overview',
    {
      title: "The campaign's world: what lore exists",
      description:
        "The player's own world that this campaign is set in: every lore document with its outline (section ids in [brackets]), " +
        'the pictures and the ready-made maps. Call it at the start of a session and before inventing anything about the setting. ' +
        'Documents marked GM ONLY are secret: they shape what happens but are never revealed directly. depth: heading levels to list (2-6).',
      inputSchema: { depth: z.number().int().min(2).max(6).default(3) }
    },
    async (a: { depth: number }): Promise<ToolResult> => {
      const w = world()
      if (!w) return fail(NO_WORLD)
      await w.refresh()
      return text(
        `${w.overview(a.depth)}\n\nRead a section with read_lore {id}, search with search_lore {query}. Pictures can be viewed with the Read tool at ${w.root}.`
      )
    }
  )

  server.registerTool(
    'search_lore',
    {
      title: "Search the world's lore",
      description:
        "Search the player's world lore by words or names (a place, person, faction, god, law, event). Returns the best sections " +
        'with their ids and a short excerpt; read one with read_lore. Includes GM ONLY sections (marked) unless public_only is true. ' +
        'Check the lore before describing any named place, person, faith, law or bit of history, and never contradict it.',
      inputSchema: {
        query: z.string().min(1).max(200),
        doc: z.string().max(80).optional().describe('Only this document (its id from world_overview)'),
        public_only: z.boolean().default(false),
        limit: z.number().int().min(1).max(25).default(8)
      }
    },
    async (a: { query: string; doc?: string; public_only: boolean; limit: number }): Promise<ToolResult> => {
      const w = world()
      if (!w) return fail(NO_WORLD)
      await w.refresh()
      const hits = w.search(a.query, { limit: a.limit, secret: !a.public_only, doc: a.doc })
      if (!hits.length) return text(`Nothing in ${w.name}'s lore matches "${a.query}". If you add something new about it, keep it consistent and note it in the campaign (journal or gm-secrets/world-additions.md).`)
      return text(
        hits
          .map((h) => `- [${h.id}] ${[...h.trail.slice(1), h.title].join(' › ')}${h.secret ? ' (GM ONLY)' : ''} · ${h.words} words\n  ${h.excerpt}`)
          .join('\n')
      )
    }
  )

  server.registerTool(
    'read_lore',
    {
      title: "Read a section of the world's lore",
      description:
        "The full text of one section of the player's world lore, with everything under it: an id from world_overview or " +
        'search_lore (e.g. "greenmoor/highspire"), a section title or name ("Highspire"), or a document id for the whole document. ' +
        'Long sections are cut short and list the sections inside them to read one by one.',
      inputSchema: { id: z.string().min(1).max(200) }
    },
    async (a: { id: string }): Promise<ToolResult> => {
      const w = world()
      if (!w) return fail(NO_WORLD)
      await w.refresh()
      const r = w.read(a.id, { secret: true })
      if (!r) {
        const hits = w.search(a.id, { limit: 5, secret: true })
        return fail(`There is no lore section "${a.id}".${hits.length ? ` Closest: ${hits.map((h) => `${h.id} (${h.title})`).join(', ')}.` : ''}`)
      }
      const head = `[${r.id}] ${[...r.trail, r.title].join(' › ')}${r.secret ? '\n(GM ONLY: secret lore. Let it shape what happens; never reveal it directly.)' : ''}`
      const more = r.cut ? `\n\n…(cut short; read the parts one by one: ${r.children.map((c) => c.id).join(', ')})` : ''
      return text(`${head}\n\n${r.text}${more}`)
    }
  )
}

/**
 * Lore hints for the GM with each of the player's messages: the names in it that have their own lore section, and once per
 * GM session a reminder that the campaign has a world. Names hinted in the last few messages aren't repeated.
 */
export class LoreHints {
  private sessions = new Map<string, { seen: Map<string, number>; count: number }>()

  constructor(private readonly repeatAfter = 8) {}

  forPrompt(w: WorldLibrary | null, prompt: string, sessionId: string): string | null {
    if (!w) return null
    let s = this.sessions.get(sessionId)
    const first = !s
    if (!s) {
      s = { seen: new Map(), count: 0 }
      this.sessions.set(sessionId, s)
      if (this.sessions.size > 50) this.sessions.delete(this.sessions.keys().next().value as string)
    }
    s.count++
    const lines: string[] = []
    if (first)
      lines.push(
        `This campaign is set in ${w.name}, the player's own world. Its lore is canon: call world_overview if you haven't this session, and search_lore / read_lore before describing named places, people, faiths, laws or history.`
      )
    const found = w.namesIn(prompt).filter((n) => {
      const last = s!.seen.get(n.name.toLowerCase())
      return last === undefined || s!.count - last >= this.repeatAfter
    })
    for (const n of found) s.seen.set(n.name.toLowerCase(), s.count)
    if (found.length) {
      lines.push(
        `Lore for names in this message: ${found
          .map((n) => {
            const info = w.sectionInfo(n.ids[0])
            return `${n.name} → read_lore "${n.ids[0]}"${info ? ` (${[...info.trail.slice(1), info.title].join(' › ')})` : ''}${n.ids.length > 1 ? ` (+${n.ids.length - 1} more: ${n.ids.slice(1, 4).join(', ')})` : ''}`
          })
          .join('; ')}.`
      )
    }
    return lines.length ? lines.join('\n') : null
  }
}
