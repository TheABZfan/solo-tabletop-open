import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Guard, ToolDeps, ToolResult } from './mcpToolKit'
import { downtimeFor, switchesOf } from './downtime'
import { projectAction } from './downtimeRun'
import { PROJECT_KINDS, RESULT_TYPES } from '../shared/downtime'

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

/**
 * The optional module's tools. They are registered only when the open campaign has the module switched on
 * (campaign.json "options"), so a campaign without them sees exactly the core tool list. Read fresh on every
 * request: the MCP server builds a new server per request.
 */
export function registerModuleTools(server: McpServer, guard: Guard, deps: ToolDeps): void {
  const table = deps.table()
  if (!table) return
  const sw = switchesOf(table)
  if (sw.downtime) registerDowntimeTools(server, guard)
}

function registerDowntimeTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'downtime_project',
    {
      title: 'Downtime project',
      description:
        'Start, change, finish, pause, resume, fail or cancel a downtime project (crafting, training, research, work, building…). ' +
        'start with a preset (see the calendar tool) and its input works out days and gp from the rules; give days and cost to set them yourself. ' +
        'result says what the project gives at the end: item (to the sheet inventory), proficiency, language, feature, gold, note.',
      inputSchema: {
        action: z.enum(['start', 'update', 'finish', 'cancel', 'pause', 'resume', 'fail']),
        id: z.string().max(64).optional().describe('Project id (all but start)'),
        title: z.string().max(120).optional(),
        who: z.string().max(64).optional().describe("Sheet id of the worker (default the player's PC)"),
        kind: z.enum(PROJECT_KINDS).optional(),
        preset: z.string().max(64).optional(),
        input: z.string().max(60).optional().describe("The preset's input: an item's price in gp, a spell level, a rarity…"),
        days: z.number().int().min(1).max(100000).optional().describe('Days of work needed'),
        daysDone: z.number().int().min(0).optional(),
        cost: z.number().min(0).optional().describe('Total cost in gp'),
        pay: z.enum(['sheet', 'none']).optional(),
        tools: z.string().max(120).optional(),
        where: z.string().max(120).optional(),
        rules: z.string().max(200).optional().describe('Rules reference, e.g. "SRD: Crafting Magic Items"'),
        result: z
          .object({ type: z.enum(RESULT_TYPES).optional(), name: z.string().max(80).optional(), qty: z.number().int().min(1).optional(), gold: z.number().min(0).optional(), text: z.string().max(2000).optional() })
          .optional(),
        status: z.enum(['planned', 'active']).optional(),
        notes: z.string().max(4000).optional().describe('The player sees these'),
        gmNotes: z.string().max(4000).optional().describe('Only you see these')
      }
    },
    guard(async (t, a: Parameters<typeof projectAction>[2]) => text(await projectAction(t, await downtimeFor(t), a)))
  )
}
