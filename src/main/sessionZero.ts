import path from 'node:path'
import { atomicWriteText } from './fileStore'
import { TableError } from './jsonStore'
import { moveNewCampaign } from './campaign'
import { WorldLibrary } from './world'
import type { IpcContext } from './ipc/context'
import type { Table } from './table'
import {
  FORM_PROMPT,
  TALK_PROMPT,
  chosenWorld,
  cleanSessionZero,
  remember,
  sessionZeroFile,
  startingAnswers,
  type Answers,
  type SessionZero,
  type SessionZeroView
} from '../shared/sessionZero'

/** The session zero form (campaign.json "sessionZero"): keeping the answers, and starting the GM with them. */

/** The answers in full, for the GM to read as it starts. */
export const SESSION_ZERO_FILE = 'session-zero.md'

export const sessionZeroOf = (t: Table): SessionZero | null => cleanSessionZero(t.campaign.current?.sessionZero)

const waiting = (s: SessionZero | null): boolean => s?.state === 'open' || s?.state === 'later'
const empty = (a: Answers): boolean => !Object.keys(a.pick).length && !Object.keys(a.text).length && !a.mix && !a.limits && !a.world

const systemName = (ctx: IpcContext, t: Table): string => ctx.systems().find((s) => s.id === t.campaign.current?.system)?.name ?? 'this game'

export async function sessionZeroView(ctx: IpcContext, t: Table): Promise<SessionZeroView> {
  const s = sessionZeroOf(t)
  const family = t.family()
  // A form nobody has touched starts with what they said last time.
  const fresh = waiting(s) && empty(s!.answers) ? startingAnswers(ctx.settings().sessionZero, family) : null
  return {
    state: s?.state ?? null,
    answers: fresh ?? s?.answers ?? { pick: {}, text: {} },
    remembered: !!fresh && !empty(fresh),
    family,
    system: systemName(ctx, t),
    campaign: t.campaign.current?.name ?? '',
    linked: t.campaign.current?.world ?? null,
    worlds: await WorldLibrary.list(ctx.worldsDir())
  }
}

const write = (t: Table, next: SessionZero, more: { world?: string | null } = {}): Promise<null> =>
  t.campaign.update((c) => {
    const { world: was, ...rest } = c
    const world = 'world' in more ? more.world : was
    return { next: { ...rest, ...(world ? { world } : {}), sessionZero: next }, result: null }
  })

/** Keep a half-filled form. `closed`: they put it away for later. */
export async function keepAnswers(t: Table, answers: Answers, closed: boolean): Promise<void> {
  if (!waiting(sessionZeroOf(t))) throw new TableError('Session zero has already been sent to the GM.')
  await write(t, { state: closed ? 'later' : 'open', answers })
  t.emit('change')
}

/** Changed after session zero: the GM's instructions follow by themselves, and a running GM is told the changed lines. */
export async function changeAnswers(t: Table, answers: Answers): Promise<void> {
  if (waiting(sessionZeroOf(t))) throw new TableError('Finish session zero first.')
  await write(t, { state: 'sent', answers })
  t.emit('change')
}

/**
 * The form is done (or skipped for the chat): settle the world, write the answers down, and have the GM begin. A GM they have
 * talked to already is told in its console; one that hasn't heard a word starts afresh with the answers.
 */
export async function sendSessionZero(ctx: IpcContext, t: Table, answers: Answers, talk: boolean): Promise<'started' | 'told' | 'waiting' | 'off'> {
  if (!waiting(sessionZeroOf(t))) throw new TableError('Session zero has already been sent to the GM.')
  const family = t.family()
  if (talk) await write(t, { state: 'talk', answers })
  else {
    const linked = t.campaign.current?.world ?? null
    const world = chosenWorld(answers, linked)
    const moves = world !== linked
    if (moves && world && !(await WorldLibrary.list(ctx.worldsDir())).includes(world)) throw new TableError(`There is no world "${world}" in your Worlds folder any more. Pick another.`)
    if (moves) {
      await ctx.keepBriefCurrent()
      await moveNewCampaign(t.dir, ctx.systems(), ctx.worldsDir(), linked, world)
    }
    await atomicWriteText(path.join(t.dir, SESSION_ZERO_FILE), sessionZeroFile(answers, { family, linked, system: systemName(ctx, t), campaign: t.campaign.current?.name ?? '' }))
    await write(t, { state: 'sent', answers }, { world })
    if (moves) {
      await ctx.reloadWorld()
      await t.maps.load()
    }
    ctx.settings().sessionZero = remember(ctx.settings().sessionZero, answers, family)
    // Only their next form misses out if this fails, and the window warns (watchSaves).
    await ctx.saveSettings().catch(() => undefined)
  }
  await ctx.keepBriefCurrent()
  ctx.pushState()
  const prompt = talk ? TALK_PROMPT : FORM_PROMPT
  if (ctx.gmHasTalked()) {
    const told = ctx.aiPlayer.relay.tableSend(prompt)
    return told === 'sent' ? 'told' : told
  }
  const info = await ctx.consoleService.restart(undefined, undefined, prompt)
  return info.running ? 'started' : 'off'
}
