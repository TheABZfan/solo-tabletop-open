import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { fail, text, type Guard } from './mcpToolKit'
import { changeSetup, partyFor, readSetup } from './aiPlayer'
import { NOTE_MAX, WHO_LABEL } from '../shared/aiPlayer'

/**
 * The GM's side of the AI player: who plays whom (read only; that is the player's choice) and the note on each
 * character that keeps the AI player's characters distinct people.
 */
export function registerAiPlayerGmTools(server: McpServer, guard: Guard, changed?: () => void): void {
  server.registerTool(
    'player_note',
    {
      title: "A character's player note",
      description:
        'Who plays each party member (the player, the AI player or you) and the note the AI player follows to keep each of its characters a ' +
        'distinct person. With no arguments: the list. With character and note: write that note (it replaces the old one): how they talk, ' +
        'what they want, what they fear, habits and flaws, and how they differ from the rest of the party, in a paragraph (no secrets: the ' +
        'AI player and the player both read it). An empty note clears it. You cannot change who plays whom; that is the player\'s choice in "Who plays". ' +
        'Write notes when the player asks, or at session zero for a party the AI player will run.',
      inputSchema: {
        character: z.string().max(80).optional().describe('Name or sheet id of a party member'),
        note: z.string().max(NOTE_MAX).optional()
      }
    },
    guard(async (t, a: { character?: string; note?: string }) => {
      const party = partyFor(t, await readSetup(t.dir))
      const line = (m: (typeof party)[number]): string => `- ${m.name} (sheet ${m.sheet}): played by ${m.who === 'player' ? 'The player' : WHO_LABEL[m.who]}${m.note ? `. Note: ${m.note}` : '. No note yet.'}`
      if (!a.character) return text(party.length ? `Who plays whom:\n${party.map(line).join('\n')}` : 'There are no party sheets (pc or companion) yet.')
      const key = a.character.trim().toLowerCase()
      const m = party.find((x) => x.sheet.toLowerCase() === key || x.name.toLowerCase() === key)
      if (!m) return fail(`No party member "${a.character}". The party: ${party.map((x) => x.name).join(', ') || 'nobody yet'}.`)
      if (a.note === undefined) return text(line(m))
      await changeSetup(t, { sheet: m.sheet, note: a.note })
      changed?.()
      const tail =
        m.who === 'ai'
          ? ' If the Player console is already running, it learns of the change when the player restarts it (Player tab).'
          : ` ${m.name} is played by ${m.who === 'player' ? 'The player' : 'you'} for now; the note is used once the player hands ${m.name} to the AI player in "Who plays".`
      return text(`${a.note.trim() ? 'Saved' : 'Cleared'} the note for ${m.name}.${tail}`)
    })
  )
}
