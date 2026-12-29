import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { STATUS_PRESETS } from '../shared/statuses'
import { playOne, text, type Guard } from './mcpToolKit'
import { StatusAddShape, StatusUpdateShape, describeStatuses, updateStatus, type StatusAdd, type StatusUpdate } from './tableStatuses'

/** Statuses: lasting spells and conditions with durations, repeating saves and concentration. */
export function registerStatusTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'add_status',
    {
      title: 'Add a status (spell or condition with a duration)',
      description:
        'Put a lasting spell or condition on creatures and let the app keep the books: Hold Person, Bless, Hex, Faerie ' +
        'Fire, Frightened until a save. It shows as chips in the initiative tracker, puts its conditions on the targets, ' +
        'counts rounds down at the start of the caster\'s turn and ends it at 0, ends short ones at the start/end of a ' +
        'turn (until), rolls the repeating save for your creatures at the start/end of each of their turns (from their ' +
        'sheet, or save_bonus) and asks the player to roll their own, and takes the conditions off again when it ends (only ' +
        'the ones nothing else still causes). concentration: true ties it to the caster: casting another concentration ' +
        'spell, a failed concentration save, 0 HP or Incapacitated (also Paralyzed, Stunned, Unconscious, Petrified) ends ' +
        'it, with its aura. Damage to a concentrating creature of yours makes the app roll its Constitution save at once ' +
        '(give con_save for a caster without a sheet). aura: an add_aura that goes with it. ' +
        `Presets: ${Object.keys(STATUS_PRESETS).join(', ')} (give save.dc where they have a save). ` +
        'Whenever someone or something is set ablaze (a creature, a wagon, a door), give it preset "on-fire": flames burn on ' +
        'its token until you end_status it when the fire is put out or burns out. ' +
        'Statuses lasting a minute or less end when initiative_end is called. Plays as steps (use a status step inside play_sequence).',
      inputSchema: StatusAddShape
    },
    guard(async (t, a: StatusAdd) => text(await playOne(t, { type: 'status', ...a } as never)))
  )

  server.registerTool(
    'end_status',
    {
      title: 'End a status',
      description:
        'End a status early (the spell is dismissed, the grapple broken): its conditions come off, its aura fades and the ' +
        'caster stops concentrating on it. target: free only that creature. Plays as a step.',
      inputSchema: {
        id: z.string().min(1).max(80).describe('The status id or name'),
        target: z.string().max(80).optional().describe('Free only this creature from it')
      }
    },
    guard(async (t, a: { id: string; target?: string }) => text(await playOne(t, { type: 'end_status', ...a })))
  )

  server.registerTool(
    'update_status',
    {
      title: 'Change a status',
      description: 'Change a running status: rounds (null = no duration), add_targets (they get its conditions), hidden, note, effect, save_dc.',
      inputSchema: StatusUpdateShape
    },
    guard(async (t, a: StatusUpdate) => text(await t.stage.single(async () => ({ result: await updateStatus(t, a), secret: true }))))
  )

  server.registerTool(
    'list_statuses',
    {
      title: 'List statuses',
      description: 'Every running status: who cast it, who is under it and with which conditions, how and when it ends, notes.',
      inputSchema: {}
    },
    guard(async (t) => text(describeStatuses(t)))
  )
}
