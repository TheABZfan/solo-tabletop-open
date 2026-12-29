import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { EFFECT_SOUNDS } from './audio'
import { placedSound } from './audioSteps'
import { TableError } from './jsonStore'
import { text, type Content, type Guard, type ToolDeps } from './mcpToolKit'
import { deleteMove, listMoves, parseMove, saveMove, savedEffect } from './moveStore'
import { blowOf, moveMs, readyPart, type SignatureMove } from '../shared/signatureMoves'
import { impactMs } from '../shared/effectTiming'
import { effectDuration, resolveEffect } from '../shared/effects'
import type { ArtRecipe } from '../shared/tokenArt'

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

/** How long it is and when it strikes, over a usual distance. */
function timing(m: SignatureMove): { total: number; land: number } {
  const lay = m.parts.map((p) => ({ fx: resolveEffect(readyPart(m, p), { x: 0, y: 0 }, p.at === 'caster' && p.from !== 'target' ? { x: 0, y: 0 } : { x: 6, y: 0 }), start: p.start ?? 0 }))
  const blow = lay[blowOf(m)]
  return { total: moveMs(lay), land: blow.start + Math.min(impactMs(blow.fx), effectDuration(blow.fx)) }
}

/** make_move: signature animations the GM makes itself, kept out of the player's sight until they play. */
export function registerMoveTools(server: McpServer, guard: Guard, deps: Pick<ToolDeps, 'filmMove'>): void {
  server.registerTool(
    'make_move',
    {
      title: 'Make a signature move',
      description:
        'Make an animation of your own for a creature that matters: an attack, an entrance, a change of form, a death. Several timed parts, each a retuned effect or a ' +
        'picture you draw. READ gm_guide boss-visuals FIRST. Saved in gm-secrets/, unseen by the player until it plays; you get stills to check. Then its id works as ' +
        'preset in play_effect, effect steps and the effect of an attack on a sheet. With id alone: shows it again. Without id: lists yours. Use ids that give nothing away.',
      inputSchema: {
        id: z.string().max(60).optional(),
        move: z.record(z.string(), z.unknown()).optional().describe('{label, pictures: {name: [shapes]}, parts: [...], blow, harm}: see the guide'),
        sprite: z.string().max(64).optional().describe('The sprite that does it in the stills'),
        squares: z.number().int().min(1).max(6).optional().describe('How many squares wide that creature is (default 2)'),
        then: z.string().max(64).optional().describe('In the stills, as the blow lands the creature "appears", "vanishes", or wears this other sprite'),
        miss: z.boolean().optional().describe('Show it missing'),
        open: z.boolean().optional().describe('Not a secret (a hero’s own move): saved in effects/'),
        delete: z.boolean().optional()
      }
    },
    guard(async (t, a: { id?: string; move?: Record<string, unknown>; sprite?: string; squares?: number; then?: string; miss?: boolean; open?: boolean; delete?: boolean }) => {
      const id = a.id?.trim().toLowerCase()
      if (!id) {
        if (a.move) throw new TableError('Give the move an id.')
        const all = await listMoves(t.dir)
        return text(all.length ? `Your signature moves:\n${all.map((m) => `- ${m.id}: ${m.label}${m.secret ? '' : ' (not secret)'}`).join('\n')}` : 'No signature moves yet. gm_guide boss-visuals explains how to make one.')
      }
      if (a.delete) {
        await deleteMove(t.dir, id)
        return text(`Deleted "${id}".`)
      }
      const lookUp = (ref: string): ArtRecipe => {
        const art = t.art.get(ref)?.art
        if (!art) throw new TableError(`There is no sprite "${ref}".`)
        return art
      }
      const art = a.sprite ? lookUp(a.sprite) : undefined
      const plain = a.then === 'appears' || a.then === 'vanishes' ? a.then : undefined
      const becomes = a.then && !plain ? lookUp(a.then) : undefined
      let m: SignatureMove
      let said = `"${id}"`
      if (a.move) {
        m = parseMove({ schemaVersion: 1, ...a.move })
        // A sound that doesn't exist is found out now, not in the middle of the fight.
        for (const p of m.parts) for (const s of [p.sound, p.hit_sound]) if (s && s !== 'none') await placedSound(t, s, undefined)
        said = `Saved ${await saveMove(t.dir, id, m, a.open)}.`
      } else {
        const got = await savedEffect(t.dir, id)
        if (!('parts' in got)) throw new TableError(`"${id}" is a saved effect, not a signature move.`)
        m = got
      }
      const { total, land } = timing(m)
      const silent = !m.parts.some((p) => p.sound || p.hit_sound || (p.preset && EFFECT_SOUNDS[p.preset]))
      const r = text(`${said} "${m.label}" lasts about ${seconds(total)} and strikes at ${seconds(land)}.${total > 4500 ? ' That is long for something seen every round: keep an attack under 3 s.' : ''}${silent ? ' It has no sound yet.' : ''}`)
      const png = await deps.filmMove?.({ move: m, squares: a.squares ?? 2, ...(art ? { art } : {}), ...(becomes ? { becomes } : {}), ...(plain ? { then: plain } : {}), ...(a.miss ? { miss: true } : {}) }).catch(() => null)
      if (png?.length) r.content.push({ type: 'text', text: 'Stills, left to right, top to bottom. Is each picture easy to read, the right size, and does it reach its target?' }, { type: 'image', data: png.toString('base64'), mimeType: 'image/png' } as Content)
      else r.content.push({ type: 'text', text: '(No stills: the app window can\'t draw right now. Look again later with the id alone.)' })
      return r
    })
  )
}
