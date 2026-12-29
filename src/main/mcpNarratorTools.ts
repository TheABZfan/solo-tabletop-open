import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { text, type Guard } from './mcpToolKit'
import { deletePronunciation, lexicon, setPronunciation } from './pronunciations'
import type { LexiconEntry } from '../shared/pronunciations'

const line = (p: LexiconEntry): string => `- ${p.word} → "${p.say}"${p.ipa ? ` /${p.ipa}/` : ''}${p.from === 'world' ? ' (world)' : ''}`

/** The narrator voice's pronunciation list. */
export function registerNarratorTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'set_pronunciation',
    {
      title: 'Teach the narrator a name',
      description:
        "How the player's narrator voice (when they have it on) should say an invented name: word, say (a sounds-like respelling, " +
        'e.g. "Frieda" → "Freeda", "Aeloria" → "Ay-LOR-ee-uh"), optional ipa (exact sounds, used instead of say, e.g. ' +
        '"xɹˈɒk" for a throaty Hrok). Whole words, case ignored, possessives too. Only the voice changes, never the text. ' +
        'world: true saves it for the linked world (every campaign set there). remove: true deletes the entry. ' +
        "Don't change entries the player made unless they ask.",
      inputSchema: {
        word: z.string().min(1).max(60),
        say: z.string().max(80).optional(),
        ipa: z.string().max(120).optional(),
        world: z.boolean().optional(),
        remove: z.boolean().optional()
      }
    },
    guard(async (t, a: { word: string; say?: string; ipa?: string; world?: boolean; remove?: boolean }) => {
      if (a.remove) {
        await deletePronunciation(t, a.word, { world: a.world })
        return text(`Removed "${a.word}" from the ${a.world ? "world's" : "campaign's"} pronunciation list.`)
      }
      if (!a.say?.trim()) return text('Give say: how the name sounds, spelled out (e.g. "Freeda").')
      await setPronunciation(t, { word: a.word, say: a.say, ...(a.ipa?.trim() ? { ipa: a.ipa.trim() } : {}) }, { world: a.world })
      return text(`The narrator now says "${a.word}" as "${a.say}"${a.ipa ? ` (/${a.ipa}/)` : ''}.`)
    })
  )

  server.registerTool(
    'list_pronunciations',
    {
      title: "List the narrator's pronunciations",
      description: "Every name the narrator voice has been taught (this campaign's list over the linked world's).",
      inputSchema: {}
    },
    guard(async (t) => {
      const all = lexicon(t)
      return text(all.length ? all.map(line).join('\n') : 'No pronunciations yet.')
    })
  )
}
