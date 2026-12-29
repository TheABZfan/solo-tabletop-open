import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { text, type Guard, type ToolResult } from './mcpToolKit'
import { highlightKeys } from '../shared/sheetOps'
import type { StepOutcome } from './stage'
import { HERO_POINT_MAX, heroChecksFor, heroPointsOf, playerSheet, tableState, usesHeroPoints } from './heroPoints'

/** Award one Hero Point to the player's character (up to the most they can hold), shown on the table. */
async function award(t: Table, reason: string): Promise<string> {
  const pc = playerSheet(t)!
  const before = heroPointsOf(pc)
  if (before >= HERO_POINT_MAX) return `${pc.name} already has ${HERO_POINT_MAX} Hero Points, the most they can hold; nothing to add. Check answered.`
  return t.stage.single(async (): Promise<StepOutcome<string>> => {
    const ch = await t.sheets.update(pc.id, (s) => ({ ...s, values: { ...s.values, hero_points: before + 1 } }))
    const now = heroPointsOf(ch.after)
    const line = `${ch.after.name} earns a Hero Point (${now} of ${HERO_POINT_MAX}): ${reason}`
    const keys = highlightKeys(ch.patches)
    return {
      result: `Awarded. ${ch.after.name} has ${now} of ${HERO_POINT_MAX} Hero Points. Say it in the story or in a short aside, in your own words.`,
      log: { kind: 'sheet', text: line },
      cue: { kind: 'sheet', sheetId: ch.after.id, keys: keys.length ? keys : ['hero_points'], text: line }
    }
  }, { map: false })
}

export function registerHeroTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'hero_point',
    {
      title: 'Hero Point check',
      description:
        "Answer the app's Hero Point check (2e): award the player's character one Hero Point (most 3), or skip with a one-line " +
        'reason. Use it whenever they earn one, too, not only when asked. Award shows on the table with the reason; skip is never shown.',
      inputSchema: {
        action: z.enum(['award', 'skip']),
        reason: z.string().min(3).max(160).describe('Award: what they did, in a few words ("held the Cut against the flood"). Skip: why not, one line')
      }
    },
    guard(async (t, a: { action: 'award' | 'skip'; reason: string }): Promise<ToolResult> => {
      if (!usesHeroPoints(t)) return text('This campaign has no Hero Points (they are a 2e rule).')
      if (!playerSheet(t)) return text("There is no player character sheet (kind pc) yet, so there is no one to give a Hero Point to.")
      const out = a.action === 'award' ? await award(t, a.reason.trim()) : 'Skipped; nothing shown to the player. Check answered.'
      heroChecksFor(t).checked(tableState(t))
      return text(out)
    })
  )
}
