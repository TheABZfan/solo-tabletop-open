import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { DICE_MATERIALS, DICE_PATTERNS, DICE_PRESETS, darker, diceLookSchema, drain, outlineFor, preset, readable, type DiceLook } from '../shared/diceLook'
import { TableError } from './jsonStore'
import { text, type Guard } from './mcpToolKit'

const colour = z.string().regex(/^#[0-9a-f]{6}$/i)
const names = (o: object): string => Object.keys(o).join(', ')

/** npc_dice: a villain's own dice. */
export function registerDiceTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'npc_dice',
    {
      title: "An NPC's own dice",
      description: 'Give a villain or important NPC a set of dice for the whole campaign, thrown on their public rolls. Looks only. The player sees them, so they must give nothing away.',
      inputSchema: {
        name: z.string().trim().min(1).max(80).describe("The name on their token (and at the start of a roll's reason)"),
        set: z.enum(DICE_PRESETS.map((p) => p.id) as [string]).optional().describe('A ready-made set to start from'),
        material: z.enum(Object.keys(DICE_MATERIALS) as [string]).optional(),
        pattern: z.enum(Object.keys(DICE_PATTERNS).filter((p) => p !== 'picture') as [string]).optional(),
        colours: z.array(colour).length(4).optional().describe('Body, second, accent, numbers (on a liquid set: shell, liquid, flakes, numbers): "#rrggbb" each'),
        glow: z.number().min(0).max(1.5).optional(),
        remove: z.boolean().optional()
      }
    },
    guard(async (t, a: { name: string; set?: string; material?: string; pattern?: string; colours?: string[]; glow?: number; remove?: boolean }) => {
      if (a.remove) return text((await t.diceLooks.setNpc(a.name, null)) ? `${a.name} rolls the ordinary dice again.` : `${a.name} had no dice of their own.`)
      const key = a.name.toLowerCase()
      const had = t.diceLooks.npcs.current?.npcs[key]?.look
      if (!a.set && !a.material && !a.pattern && !a.colours && a.glow === undefined) throw new TableError(`Say what they look like: set (${DICE_PRESETS.map((p) => p.id).join(', ')}), or material (${names(DICE_MATERIALS)}), pattern and colours.`)
      const was = a.set ? preset(a.set) : (had ?? preset('oxblood'))
      const base = a.material || a.pattern ? drain(was) : was
      const [body, second, accent, ink] = a.colours ?? []
      const look = diceLookSchema.parse({
        ...base,
        ...(a.material ? { material: a.material, sound: undefined } : {}),
        ...(a.pattern ? { pattern: a.pattern } : {}),
        ...(a.colours ? { body, second, accent, ink, outline: '', ...(base.core ? { core: { ...base.core, deep: darker(second) } } : {}) } : {}),
        ...(a.glow !== undefined ? { glow: a.glow } : {})
      }) as DiceLook
      if (!readable(look)) look.outline = outlineFor(look.ink)
      await t.diceLooks.setNpc(a.name, look)
      return text(`${a.name} has their own dice now: ${look.core ? 'a ball of liquid in clear resin' : `${DICE_MATERIALS[look.material].toLowerCase()}, ${DICE_PATTERNS[look.pattern].toLowerCase()}`}. They show on public rolls whose reason starts with "${a.name}".`)
    })
  )
}
