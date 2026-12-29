import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { AURA_LOOKS, AURA_PRESETS } from '../shared/auras'
import { playOne, text, type Guard } from './mcpToolKit'
import { AuraAddShape, AuraMoveShape, AuraUpdateShape, describeAuras, updateAuraStep, type AuraUpdate } from './tableAuras'
import { TableError } from './jsonStore'

/** Auras and zones: lasting spell areas that follow tokens or sit on squares. */
export function registerAuraTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'add_aura',
    {
      title: 'Add an aura or zone',
      description:
        'Put a lasting spell area on the battlemap, drawn and animated by the app. on: a token it follows every step ' +
        '(Spirit Guardians, Aura of Protection, a held torch or lantern, a dragon\'s presence). at: a square it sits on ' +
        '(Moonbeam, Wall of Fire, Darkness, Web, Spike Growth); move it later with move_aura. ' +
        `Presets: ${Object.keys(AURA_PRESETS).join(', ')}. Looks: ${AURA_LOOKS.join(', ')}. ` +
        'Shapes: circle (size = radius; from the token\'s edge when on a token), square (size = side), cone and line ' +
        '(size = length; point it with toward or facing). concentration: true ends it by itself when the caster\'s sheet ' +
        'stops concentrating (cast the spell from the sheet first). rounds counts down at the start of the caster\'s turn. ' +
        'obscures hides creatures inside from the player unless their own token is in it. light_bright/light_dim make it ' +
        'light the dark. The app reports who is inside, who enters or leaves when anything moves, and who starts their ' +
        'turn inside; it never rolls or applies damage. Add one for every lasting spell and every carried light, so the player ' +
        'can see them. Plays as a step (use an aura step inside play_sequence).',
      inputSchema: AuraAddShape
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'aura', ...a } as never)))
  )

  server.registerTool(
    'move_aura',
    {
      title: 'Move an aura or zone',
      description:
        'Move a zone to another square (Moonbeam, Flaming Sphere, a spiritual weapon\'s glow), attach it to a token so it ' +
        'follows them (follow: true), or turn a cone or line (toward or facing). It glides there on the map, as a step, ' +
        'and the result says who is now inside or no longer inside. Auras on a token move by themselves when the token moves.',
      inputSchema: AuraMoveShape
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'move_aura', ...a } as never)))
  )

  server.registerTool(
    'update_aura',
    {
      title: 'Change an aura or zone',
      description: 'Change an aura: name, size, look, colours, strength, rounds (null = no duration), auto_end, concentration, hidden, obscures, tag, light, note.',
      inputSchema: AuraUpdateShape
    },
    guard(async (t, a: AuraUpdate) => text(await t.stage.single(() => updateAuraStep(t, a))))
  )

  server.registerTool(
    'end_aura',
    {
      title: 'End an aura or zone',
      description: 'End an aura (it fades from the map, as a step). Concentration auras end by themselves when the caster\'s sheet stops concentrating.',
      inputSchema: { id: z.string().min(1).max(80).describe('The aura id or name') }
    },
    guard(async (t, a: { id: string }) => text(await playOne(t, { type: 'end_aura', id: a.id })))
  )

  server.registerTool(
    'list_auras',
    {
      title: 'List auras and zones',
      description: 'Every aura and zone on the current map: where, shape and size, time left, concentration, and who is inside now.',
      inputSchema: {}
    },
    guard(async (t) => {
      if (!t.scene) throw new TableError('No scene is loaded.')
      return text(describeAuras(t))
    })
  )
}
