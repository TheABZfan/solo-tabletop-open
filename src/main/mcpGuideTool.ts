import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { stepGuide } from './stepsBrief'
import { text, type Guard } from './mcpToolKit'

/** The app-wide guides sit beside the systems (systems/shared/guide); a system's own guide adds to them. */
function guideDirs(systemDir: string): string[] {
  return [path.join(systemDir, '..', 'shared', 'guide'), path.join(systemDir, 'guide')]
}

async function guideFile(dir: string, topic: string): Promise<string | null> {
  try {
    return (await readFile(path.join(dir, `${topic}.md`), 'utf8')).replace(/\r\n/g, '\n').trim()
  } catch {
    return null
  }
}

/** The how-to guides of a game system plus the app-wide ones: topic id and title, in name order. */
export async function guideTopics(systemDir: string): Promise<{ id: string; title: string }[]> {
  const ids = new Set<string>()
  for (const d of guideDirs(systemDir)) {
    try {
      for (const n of await readdir(d)) if (/^[a-z0-9-]+\.md$/.test(n)) ids.add(n.slice(0, -3))
    } catch {
      // no guides here
    }
  }
  const out: { id: string; title: string }[] = []
  for (const id of [...ids].sort()) {
    const body = (await readGuide(systemDir, id)) ?? ''
    const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? id
    out.push({ id, title })
  }
  return out
}

/**
 * One guide's text, or null when there is no such topic. An app-wide guide comes first and the system's guide of
 * the same name follows it (without its title line), so a session zero is the shared steps plus the system's part.
 */
export async function readGuide(systemDir: string, topic: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(topic)) return null
  const [shared, own] = await Promise.all(guideDirs(systemDir).map((d) => guideFile(d, topic)))
  if (shared && own) return `${shared}\n\n${own.replace(/^#\s+.*\n+/, '')}`
  return shared ?? own
}

/** gm_guide: the how-to sections kept out of the always-loaded GM brief, read when they're needed. */
export function registerGuideTool(server: McpServer, guard: Guard): void {
  server.registerTool(
    'gm_guide',
    {
      title: 'How-to guide',
      description:
        'Read one of the how-to guides that are kept out of your instructions to save room: session-zero, levelling, ' +
        'token-art, boss-visuals (sprites and signature moves of your own), scene-cards (drawing a card\'s picture), papers (handwriting and drawings on letters), books (covers and pages they turn), sound, random-tables, maps (drawing and generating battle maps), ' +
        'region-maps, encounters (draw_encounter in depth), treasure, living-world, class-features (5e class features on the map), eidolons (5e). Your instructions say when to read each. ' +
        'step-<type> (step-effect, step-status, step-aura, step-cast_spell...) explains every field of a play_sequence step. ' +
        'Leave out topic to list them.',
      inputSchema: { topic: z.string().max(60).optional().describe('e.g. "maps"') }
    },
    guard(async (t, a: { topic?: string }) => {
      const step = a.topic ? stepGuide(a.topic.trim().toLowerCase()) : null
      if (step) return text(step)
      const dir = t.systemDir()
      if (!dir) return text('This campaign has no game system folder, so there are no guides.')
      const topics = await guideTopics(dir)
      const list = topics.map((g) => `- ${g.id}: ${g.title}`).join('\n')
      if (!a.topic) return text(topics.length ? `Guides:\n${list}` : 'This game system has no guides.')
      const body = await readGuide(dir, a.topic.trim().toLowerCase())
      if (!body) return text(`No guide called "${a.topic}". Guides:\n${list}`)
      return text(body)
    })
  )
}
