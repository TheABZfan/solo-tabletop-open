import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import { deleteSecret, editSecret, MAX_NOTE, writeSecret } from './secretNotes'

/**
 * secret_write and secret_edit: the only way to change gm-secrets/. Claude Code prints what its own file tools
 * write right in the player's console; these calls fold into one line, so they never see the secret.
 */
export function registerSecretTools(server: McpServer, guard: Guard): void {
  const file = z
    .string()
    .min(1)
    .max(160)
    .describe('The note inside gm-secrets/, e.g. "handover.md" or "bosses/the-ram.md" (.md, .txt or .json)')

  server.registerTool(
    'secret_write',
    {
      title: 'Write a secret note',
      description:
        'Write a note in gm-secrets/ without the player seeing it. Your own file tools are blocked there, because the console shows the player ' +
        'everything they write. mode replace (default): the whole note becomes text (makes it if new). append: text goes on the end ' +
        '(a new paragraph). create: only if the note does not exist yet. Read notes with your Read tool as usual. The answer never ' +
        'repeats the note. powers.json and the .jsonl logs are kept by the app: use their own tools.',
      inputSchema: {
        file,
        text: z.string().max(MAX_NOTE),
        mode: z.enum(['replace', 'append', 'create']).default('replace'),
        delete: z.boolean().optional().describe('Delete the note instead (text is ignored)')
      }
    },
    guard(async (t, a: { file: string; text: string; mode: 'replace' | 'append' | 'create'; delete?: boolean }) =>
      text(a.delete ? await deleteSecret(t.dir, a.file) : await writeSecret(t.dir, a))
    )
  )

  server.registerTool(
    'secret_edit',
    {
      title: 'Change part of a secret note',
      description:
        'Replace one exact piece of a gm-secrets/ note, like your Edit tool but out of the player\'s sight. old_text must match the note ' +
        'exactly (spaces and line breaks too) and be unique, unless replace_all. new_text "" deletes it. Read the note first.',
      inputSchema: {
        file,
        old_text: z.string().min(1).max(MAX_NOTE),
        new_text: z.string().max(MAX_NOTE),
        replace_all: z.boolean().optional()
      }
    },
    guard(async (t, a: { file: string; old_text: string; new_text: string; replace_all?: boolean }) => text(await editSecret(t.dir, a)))
  )
}
