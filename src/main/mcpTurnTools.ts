import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { TableError } from './jsonStore'
import { changesPlaces, checkStepFull, isMultiStep, runMultiStep, runStep, stepOnMap, strikesInto } from './steps'
import { HeldError } from './tableDamage'
import { stepsInput } from './stepsBrief'
import { expected, playOne, text, type Guard, type ToolDeps } from './mcpToolKit'
import { prepareNarration } from './narrator'
import { SAY_SOUNDS } from './sayShapes'
import type { Table } from './table'

/** The player's events, playing a turn step by step, and narration. */
export function registerTurnTools(server: McpServer, guard: Guard, speechCheck?: ToolDeps['speechCheck'], proseNudge?: ToolDeps['proseNudge']): void {
  // Shown lines are counted for fresh prose; the GM gets a short note to vary what it overuses (nothing is held).
  const nudged = async (t: Table, lines: string[], body: string): Promise<string> => {
    const note = lines.length && proseNudge ? await proseNudge(t, lines).catch(() => null) : null
    return note ? `${body}\n\n${note}` : body
  }
  server.registerTool(
    'get_events',
    {
      title: 'Get player events',
      description:
        "The player's actions at the table (token moves, rolls, initiative edits). Usually these reach you automatically " +
        'with each message. With no arguments, returns anything not yet delivered (and marks it delivered). ' +
        'With last: N, returns the last N events for review.',
      inputSchema: { last: z.number().int().min(1).max(500).optional() }
    },
    guard(async (t, a) => {
      if (a.last) {
        const evs = t.events.history(a.last)
        return text(evs.length ? evs.map((e) => `${e.time} ${e.text}`).join('\n') : 'No events yet.')
      }
      return text((await t.events.takeForGm(50000)) ?? 'Nothing new since your last turn.')
    })
  )

  // ------------------------------------------------------------ turns
  server.registerTool(
    'play_sequence',
    {
      title: 'Play a sequence of steps',
      description:
        'Play a whole turn for the player step by step: each is shown (token walks, dice land, damage pops up) and ' +
        'written to the table log before the next starts. Returns what happened, every roll result included, once all ' +
        'have played. The whole list is checked first; a bad step is refused before anything plays. ' +
        'Each step is {type, ...fields}. A step marked "As <tool>" takes that tool\'s fields; gm_guide step-<type> (e.g. ' +
        'step-status) explains every field of a step and lists its presets. ' +
        'attack settles a weapon attack whole and cast_spell with damage a spell, HP included. For any other roll that ' +
        'decides what happens next, send the roll first and the rest in a second call. ' +
        'A roll can come from a sheet: {sheet, check: "Stealth" | "Dex save" | "Shortbow" | "Shortbow damage", mode?}. ' +
        'hp and condition on a token linked to a sheet change the sheet; ' +
        'they also take {sheet} instead of {token} for someone not on the map. A condition with a duration or save ' +
        'becomes a status the app ends by itself. spend with spell casts it from the sheet. ' +
        'Hidden tokens and secret rolls happen instantly and are not logged.',
      inputSchema: { steps: stepsInput() }
    },
    guard(async (t, a) => {
      for (const [i, st] of a.steps.entries()) {
        try {
          await checkStepFull(t, st, a.steps.slice(0, i).some(changesPlaces))
        } catch (err) {
          // A question isn't a failed call.
          if (err instanceof HeldError) return text(`Step ${i + 1} (${st.type}) waits for you: ${err.message} Nothing was played.`)
          if (expected(err)) {
            throw new TableError(`Step ${i + 1} (${st.type}): ${(err as Error).message} Nothing was played.`)
          }
          throw err
        }
      }
      // Narration that names people or the past is checked against the record before anything plays.
      const said = a.steps.flatMap((st) => (st.type === 'say' ? [{ text: st.text, speaker: st.speaker }] : []))
      const held = said.length && speechCheck ? await speechCheck(t, said) : null
      // Not an error: the check is part of the work, and the console would count it as a failed call.
      if (held) return text(`${held}\n(The whole sequence was held; send it again once the lines are checked.)`)
      const lines: string[] = []
      let failed: string | null = null
      let waits: string | null = null
      let skipped = false
      // The narrator starts making the sequence's narration now, so each line is ready when its turn comes.
      prepareNarration(t, a.steps)
      await t.stage.section(async () => {
        for (let i = 0; i < a.steps.length; i++) {
          try {
            const st = a.steps[i]
            const join = strikesInto(st, a.steps[i + 1])
            lines.push(`${i + 1}. ${isMultiStep(st) ? await runMultiStep(t, st, join) : await t.stage.step((id) => runStep(t, st, id), { map: stepOnMap(st), join })}`)
          } catch (err) {
            if (err instanceof HeldError) {
              waits = `Step ${i + 1} (${a.steps[i].type}) waits for you: ${err.message}${i < a.steps.length - 1 ? ' The steps after it were not played.' : ''}`
              return
            }
            if (expected(err)) {
              failed = `Step ${i + 1} (${a.steps[i].type}) failed: ${(err as Error).message} The steps after it were not played.`
              return
            }
            throw err
          }
          if (t.stage.skipping) skipped = true
        }
      }, a.steps.length)
      const note = skipped ? '\n(the player pressed Skip, so the remaining steps were shown at once.)' : ''
      if (failed) return { content: [{ type: 'text', text: [...lines, failed].join('\n') }], isError: true }
      if (waits) lines.push(waits)
      return text(await nudged(t, said.map((l) => l.text), lines.join('\n') + note))
    })
  )

  server.registerTool(
    'say',
    {
      title: 'Say',
      description:
        'Show one line of narration or speech to the player and write it in the table log and the session log. ' +
        'A line naming someone whose facts you have not been shown lately, or talking about the past, is held once ' +
        'with what the record says; check it and send it again. ' +
        'Inside a turn, use a say step in play_sequence instead.',
      inputSchema: { text: z.string().min(1).max(600), speaker: z.string().max(60).optional(), sounds: SAY_SOUNDS }
    },
    guard(async (t, a) => {
      const held = speechCheck ? await speechCheck(t, [{ text: a.text, speaker: a.speaker }]) : null
      if (held) return text(held)
      return text(await nudged(t, [a.text], await playOne(t, { type: 'say', text: a.text, speaker: a.speaker, ...(a.sounds?.length ? { sounds: a.sounds } : {}) })))
    })
  )
}
