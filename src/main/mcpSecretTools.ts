import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import { deleteSecret, editSecret, MAX_NOTE, readSecret, writeSecret } from './secretNotes'

/**
 * secret_write and secret_edit: the only way to change gm-secrets/, and secret_read to look something up there.
 * Claude Code prints what its own file tools write, and what shell commands read, right in the player's console; these
 * calls fold into one line, so they never see the secret.
 */
export function registerSecretTools(server: McpServer, guard: Guard): void {
  const file = z
    .string()
    .min(1)
    .max(160)
    .describe('The note inside gm-secrets/, e.g. "handover.md" or "bosses/the-ram.md" (.md, .txt or .json)')

  server.registerTool(
    'secret_read',
    {
      title: 'Read a secret note',
      description:
        'Read a note in gm-secrets/ without the player seeing it: the whole note, the part under one heading (section), or from_line to ' +
        'to_line. Without file: the list of notes. Use this, never a shell command (cat, sed, grep, a script): a shell prints the ' +
        'note in the console in front of the player, and may be refused. To search every note for a name, use recall (where: "secrets").',
      inputSchema: {
        file: file.optional(),
        section: z.string().min(1).max(200).optional().describe('Words from the heading, e.g. "The old mill". A wrong one lists the headings'),
        from_line: z.number().int().min(1).optional(),
        to_line: z.number().int().min(1).optional()
      }
    },
    guard(async (t, a: { file?: string; section?: string; from_line?: number; to_line?: number }) => text(await readSecret(t.dir, a)))
  )

  server.registerTool(
    'secret_write',
    {
      title: 'Write a secret note',
      description:
        'Write a note in gm-secrets/ without the player seeing it. Your own file tools are blocked there, because the console shows the player ' +
        'everything they write. mode replace (default): the whole note becomes text (makes it if new). append: text goes on the end ' +
        '(a new paragraph). create: only if the note does not exist yet. Read notes with secret_read. The answer never ' +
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
        'exactly (spaces and line breaks too) and be unique, unless replace_all. new_text "" deletes it. Read the note first (secret_read).',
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
