import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { text, type Guard } from './mcpToolKit'
import { MarkPlaceShape, describeMarks, placeMarkStep, removeMarkStep, type MarkPlace } from './tableMarks'
import { TableError } from './jsonStore'

/** Shapes on the battlemap: markers the player (or you) put down. Markers only: they never block, roll or damage. */
export function registerMarkTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'place_shape',
    {
      title: 'Put a shape on the map',
      description:
        'Put a marker shape on the battlemap that the player sees: a circle, square, rect, cone, line or custom outline (a breath ' +
        'weapon\'s cone before it lands, the room a trap covers, a no-go zone). The result says which tokens are inside ' +
        '(a square counts when its centre is inside). The player puts shapes down too (from the map\'s Shapes tool) and you hear ' +
        'about each one with who is inside; when they say "I cast it there", use their shape. Shapes are markers only: for a ' +
        'lasting spell area use add_aura, for a spell animation cast_spell. Plays as a step.',
      inputSchema: MarkPlaceShape
    },
    guard(async (t, a: MarkPlace) => text(await t.stage.single(() => placeMarkStep(t, a))))
  )

  server.registerTool(
    'remove_shape',
    {
      title: 'Remove a shape from the map',
      description: 'Remove a shape by id or name, or "all" (only: "gm" for just yours, "player" for just the player\'s).',
      inputSchema: {
        id: z.string().min(1).max(80).describe('The shape id or name, or "all"'),
        only: z.enum(['gm', 'player']).optional().describe('With "all": only your shapes or only the player\'s')
      }
    },
    guard(async (t, a: { id: string; only?: 'gm' | 'player' }) => text(await t.stage.single(() => removeMarkStep(t, a.id, a.only))))
  )

  server.registerTool(
    'list_shapes',
    {
      title: 'List the shapes on the map',
      description: 'Every shape on the current battlemap: kind, size, where, who put it down, and who is inside now.',
      inputSchema: {}
    },
    guard(async (t) => {
      if (!t.scene) throw new TableError('No scene is loaded.')
      const lines = describeMarks(t.scene, t.playerName)
      return text(lines.length ? lines.join('\n') : 'There are no shapes on this map.')
    })
  )
}
