import path from 'node:path'
import { promises as fs } from 'node:fs'
import { randomInt } from 'node:crypto'
import { atomicWriteJson, exists, readText } from './fileStore'
import { TableError, describeIssues } from './jsonStore'
import type { Table } from './table'
import {
  PowerSchema,
  PowersFileSchema,
  advanceWorld,
  currentSessionFrom,
  describePower,
  dueNews,
  emptyPowers,
  newsLine,
  paceLines,
  paceStatus,
  pendingNews,
  placesNamedIn,
  powerCards,
  summaryLines,
  TURN_DAYS,
  type News,
  type Power,
  type PowerCard,
  type PowersFile
} from '../shared/powers'

// The living world, wired to the open campaign: gm-secrets/powers.json (the secret roster, its clocks and the
// news on its way), the GM's tools, and the short notes the app adds to the GM's prompts so it never has to
// keep the roster in its head.

export const POWERS_FILE = path.join('gm-secrets', 'powers.json')

const file = (dir: string): string => path.join(dir, POWERS_FILE)

/** Parsed roster per campaign folder, re-read only when the file changes (the prompt hook reads it every turn). */
const cache = new Map<string, { mtime: number; data: PowersFile; error: string | null }>()

async function mtimeOf(f: string): Promise<number> {
  try {
    return (await fs.stat(f)).mtimeMs
  } catch {
    return -1
  }
}

/** The roster, or null when the campaign has none yet. Throws TableError when the file is broken. */
export async function readPowers(dir: string): Promise<PowersFile | null> {
  const f = file(dir)
  const mtime = await mtimeOf(f)
  if (mtime < 0) return null
  const hit = cache.get(f)
  if (hit && hit.mtime === mtime) {
    if (hit.error) throw new TableError(hit.error)
    return hit.data
  }
  let json: unknown
  try {
    json = JSON.parse(await readText(f))
  } catch (err) {
    const error = `${POWERS_FILE} is not valid JSON: ${(err as Error).message}`
    cache.set(f, { mtime, data: emptyPowers(), error })
    throw new TableError(error)
  }
  const parsed = PowersFileSchema.safeParse(json)
  if (!parsed.success) {
    const error = `${POWERS_FILE} has problems: ${describeIssues(parsed.error.issues, json)}`
    cache.set(f, { mtime, data: emptyPowers(), error })
    throw new TableError(error)
  }
  cache.set(f, { mtime, data: parsed.data, error: null })
  return parsed.data
}

/** The roster, quietly: null when there is none or it can't be read (for prompt notes, which must never fail). */
export async function peekPowers(dir: string): Promise<PowersFile | null> {
  try {
    return await readPowers(dir)
  } catch {
    return null
  }
}

const queues = new Map<string, Promise<unknown>>()

/** Change the roster, one change at a time per campaign, re-reading the file first. */
export function updatePowers<R>(dir: string, fn: (cur: PowersFile) => { next: PowersFile; result: R }): Promise<R> {
  const f = file(dir)
  const run = async (): Promise<R> => {
    const cur = (await readPowers(dir)) ?? emptyPowers()
    const { next, result } = fn(cur)
    const parsed = PowersFileSchema.safeParse(next)
    if (!parsed.success) throw new TableError(`That would break ${POWERS_FILE}: ${describeIssues(parsed.error.issues, next)}`)
    await atomicWriteJson(f, parsed.data)
    cache.delete(f)
    return result
  }
  const prev = queues.get(f) ?? Promise.resolve()
  const p = prev.then(run, run)
  queues.set(
    f,
    p.catch(() => undefined)
  )
  return p
}

/** The campaign's in-game day (campaign.json "day"), or null when it doesn't keep one. */
export function campaignDay(t: Table): number | null {
  const d = t.campaign.current?.day
  return typeof d === 'number' && Number.isFinite(d) ? Math.round(d) : null
}

/** The session being played (one past the newest session digest), or null before the first digest. */
export function campaignSession(t: Table): number | null {
  return currentSessionFrom(t.notes.tabs().map((x) => x.id))
}

/** Each power as a card for the Fixed-facts hints and the line check. */
export async function powerFactCards(dir: string): Promise<PowerCard[]> {
  const f = await peekPowers(dir)
  return f ? powerCards(f) : []
}

/** Real dice for the world's clocks (nobody sees them). */
const d6 = (): number => randomInt(1, 7)

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'news'
  )
}

function uniqueId(base: string, taken: Set<string>): string {
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  return id
}

// ------------------------------------------------------------------ what the tools do

function turnStatus(f: PowersFile, today: number | null, session: number | null): string {
  const last =
    f.lastTurnDay === null && f.lastTurnSession === null
      ? 'The world has never turned.'
      : `Last world turn: ${f.lastTurnDay !== null ? `day ${f.lastTurnDay}` : ''}${f.lastTurnSession !== null ? ` (session ${f.lastTurnSession})` : ''}.`
  return `${last}${today !== null ? ` Today is day ${today}.` : ''}${session !== null ? ` This is session ${session}.` : ''}`
}

export async function gmWorldPowers(t: Table, a: { id?: string }): Promise<string> {
  const f = await readPowers(t.dir)
  if (!f || !f.powers.length)
    return `There is no living-world roster yet (${POWERS_FILE}). Build one with write_power: 6 to 10 rivals, bigger fish and threats at or above the party's tier (gm_guide topic "living-world").`
  const today = campaignDay(t)
  const session = campaignSession(t)
  if (a.id) {
    const p = f.powers.find((x) => x.id === a.id || x.name.toLowerCase() === a.id!.toLowerCase())
    if (!p) throw new TableError(`No power "${a.id}". Ids: ${f.powers.map((x) => x.id).join(', ')}.`)
    const news = f.news.filter((n) => n.power === p.id && n.status === 'pending')
    return [describePower(p), news.length ? `News on its way:\n${news.map((n) => newsLine(n, today)).join('\n')}` : ''].filter(Boolean).join('\n')
  }
  const dormant = f.powers.filter((p) => p.status !== 'active')
  const pending = pendingNews(f)
  return [
    `The living world (secret; ${POWERS_FILE}):`,
    ...summaryLines(f).filter((l) => !l.includes('dormant: world_powers')),
    dormant.length ? `Not active: ${dormant.map((p) => `${p.name} [${p.id}] (${p.status})`).join(', ')}.` : '',
    turnStatus(f, today, session),
    pending.length ? `News on its way:\n${pending.map((n) => newsLine(n, today)).join('\n')}` : 'No news on its way.',
    ...paceLines(paceStatus(f, session))
  ]
    .filter(Boolean)
    .join('\n')
}

type PowerInput = Partial<Omit<Power, 'clock'>> & {
  id: string
  clock?: Partial<Power['clock'] & object> | null
  add_deed?: string
  remove?: boolean
}

export async function gmWritePower(t: Table, a: PowerInput): Promise<string> {
  return updatePowers(t.dir, (cur) => {
    const i = cur.powers.findIndex((p) => p.id === a.id)
    if (a.remove) {
      if (i < 0) throw new TableError(`No power "${a.id}".`)
      return { next: { ...cur, powers: cur.powers.filter((p) => p.id !== a.id) }, result: `Removed ${cur.powers[i].name} from the roster. (To keep their history, set status "gone" instead.)` }
    }
    const old = i >= 0 ? cur.powers[i] : null
    const { add_deed, remove: _r, clock, ...rest } = a
    void _r
    const defined = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))
    let nextClock = old?.clock ?? null
    if (clock === null) nextClock = null
    else if (clock) {
      const merged = { ...(old?.clock ?? { goal: '', size: 6, filled: 0, onFill: '' }), ...Object.fromEntries(Object.entries(clock).filter(([, v]) => v !== undefined)) }
      // A new goal starts empty unless told otherwise.
      if (old?.clock && clock.goal && clock.goal !== old.clock.goal && clock.filled === undefined) merged.filled = 0
      merged.filled = Math.min(merged.filled, merged.size)
      nextClock = merged as Power['clock']
    }
    const candidate = { ...(old ?? {}), ...defined, clock: nextClock, deeds: [...((defined.deeds as string[] | undefined) ?? old?.deeds ?? []), ...(add_deed ? [add_deed] : [])].slice(-8) }
    const parsed = PowerSchema.safeParse(candidate)
    if (!parsed.success) {
      const need = old ? '' : ' A new power needs name, kind, scale and summary (and should have wants, notices and a clock).'
      throw new TableError(`That power has problems: ${describeIssues(parsed.error.issues, candidate)}.${need}`)
    }
    const p = parsed.data
    const powers = [...cur.powers]
    if (i >= 0) powers[i] = p
    else powers.push(p)
    const warn: string[] = []
    if (!p.notices) warn.push('Write `notices`: why and when they would ever take notice of the party (or that they never would).')
    if (!p.clock && p.status === 'active') warn.push('Give them a clock (goal, size, onFill) so the world turn moves them.')
    if (!p.stats && (p.kind === 'rival' || p.kind === 'threat')) warn.push('No stats yet: write their stat block in gm-secrets/ before they ever fight.')
    return { next: { ...cur, powers }, result: `${old ? 'Updated' : 'Added'} ${p.name} [${p.id}].${warn.length ? '\n' + warn.join('\n') : ''}` }
  })
}

export async function gmWorldTurn(t: Table, a: { force?: boolean }): Promise<string> {
  const today = campaignDay(t)
  const session = campaignSession(t)
  return updatePowers(t.dir, (cur) => {
    if (!cur.powers.some((p) => p.status === 'active')) throw new TableError('There are no active powers to move. Build the roster first (write_power).')
    const sameDay = today !== null && cur.lastTurnDay === today
    const sameSession = today === null && session !== null && cur.lastTurnSession === session
    if ((sameDay || sameSession) && !a.force)
      throw new TableError(`The world already turned ${sameDay ? `today (day ${today})` : 'this session'}. Pass force: true only if a lot has truly happened since.`)
    const { next, result } = advanceWorld(cur, today, session, d6)
    const lines = [
      `The world turns (${result.periods} week${result.periods === 1 ? '' : 's'}${today !== null ? `, to day ${today}` : ''}; secret, the player saw nothing):`,
      ...result.lines.map((l) => `- ${l}`)
    ]
    if (result.longGap) lines.push(`More than ${result.periods} weeks passed: add what else plausibly happened yourself.`)
    lines.push(
      'Now, for each power that moved: decide in a line what they actually did (write_power summary, add_deed; a full clock: what happens, then a new goal). ' +
        'For anything the party could hear of, queue_news with the day it would reach them and where, at the speed of riders, carts and boats. ' +
        'Not every step makes news; most bigger-fish business never reaches the party at all.'
    )
    return { next, result: lines.join('\n') }
  })
}

export async function gmQueueNews(t: Table, a: { text: string; power?: string; arrives_day?: number; in_days?: number; where?: string; via?: string; told?: boolean }): Promise<string> {
  const today = campaignDay(t)
  const session = campaignSession(t)
  return updatePowers(t.dir, (cur) => {
    if (a.power && !cur.powers.some((p) => p.id === a.power)) throw new TableError(`No power "${a.power}". Ids: ${cur.powers.map((p) => p.id).join(', ') || 'none yet'}.`)
    const arrives = a.arrives_day ?? (today !== null ? today + Math.max(0, a.in_days ?? 0) : 0)
    const id = uniqueId(slug(a.text.split(/\s+/).slice(0, 5).join(' ')), new Set(cur.news.map((n) => n.id)))
    const n: News = { id, text: a.text, power: a.power ?? null, arrivesDay: arrives, where: a.where ?? '', via: a.via ?? '', status: a.told ? 'told' : 'pending', toldDay: a.told ? today : null }
    const news = [...cur.news, n].slice(-300)
    const next: PowersFile = a.told ? { ...cur, news, lastSignDay: today ?? cur.lastSignDay, lastSignSession: session ?? cur.lastSignSession } : { ...cur, news }
    return {
      next,
      result: a.told
        ? `Logged as told [${id}]. That counts as this session's sign of the wider world.`
        : `Queued [${id}]: reaches the party ${today !== null && arrives <= today ? 'now' : `on day ${arrives}`}${n.where ? ` at ${n.where}` : ''}. The app reminds you when it is due; mark_news when you have played it.`
    }
  })
}

export async function gmMarkNews(t: Table, a: { id: string; status: 'told' | 'dropped' | 'pending'; arrives_day?: number }): Promise<string> {
  const today = campaignDay(t)
  const session = campaignSession(t)
  return updatePowers(t.dir, (cur) => {
    const i = cur.news.findIndex((n) => n.id === a.id)
    if (i < 0) throw new TableError(`No news "${a.id}". Pending: ${pendingNews(cur).map((n) => n.id).join(', ') || 'none'}.`)
    const news = [...cur.news]
    news[i] = { ...news[i], status: a.status, toldDay: a.status === 'told' ? today : null, arrivesDay: a.arrives_day ?? news[i].arrivesDay }
    const next: PowersFile = a.status === 'told' ? { ...cur, news, lastSignDay: today ?? cur.lastSignDay, lastSignSession: session ?? cur.lastSignSession } : { ...cur, news }
    return { next, result: a.status === 'told' ? `Marked told: ${news[i].text}` : a.status === 'dropped' ? 'Dropped: it never reaches the party.' : `Back on its way (day ${news[i].arrivesDay}).` }
  })
}

export async function gmPowerSeen(t: Table, a: { id: string; what?: string }): Promise<string> {
  const today = campaignDay(t)
  const session = campaignSession(t)
  return updatePowers(t.dir, (cur) => {
    const i = cur.powers.findIndex((p) => p.id === a.id)
    if (i < 0) throw new TableError(`No power "${a.id}". Ids: ${cur.powers.map((p) => p.id).join(', ')}.`)
    const powers = [...cur.powers]
    const p = powers[i]
    powers[i] = { ...p, lastSeenDay: today ?? p.lastSeenDay, lastSeenSession: session ?? p.lastSeenSession, deeds: a.what ? [...p.deeds, a.what.slice(0, 300)].slice(-8) : p.deeds }
    return { next: { ...cur, powers, lastSignDay: today ?? cur.lastSignDay, lastSignSession: session ?? cur.lastSignSession }, result: `Noted: ${p.name} was onscreen${session !== null ? ` in session ${session}` : ''}.` }
  })
}

// ------------------------------------------------------------------ the notes in the GM's prompts

/**
 * What the app tells the GM about the living world with the player's messages: at the start of a conversation the
 * roster in a line per power, whether the world needs to turn, the pace and the news due; later only what is
 * new (news that fell due, a week or more passed, a place where a power is active named, an overdue pace).
 */
export class WorldHints {
  private sessions = new Map<string, { count: number; news: Set<string>; places: Map<string, number>; turnNudgeDay: number | null; paceAt: number; started: boolean }>()

  constructor(
    private readonly placeRepeat = 12,
    private readonly paceRepeat = 25
  ) {}

  forget(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  forPrompt(f: PowersFile | null, ctx: { sessionId: string; text: string; today: number | null; session: number | null }): string | null {
    if (!ctx.sessionId) return null
    let s = this.sessions.get(ctx.sessionId)
    const fresh = !s
    if (!s) {
      s = { count: 0, news: new Set(), places: new Map(), turnNudgeDay: null, paceAt: 0, started: false }
      this.sessions.set(ctx.sessionId, s)
      if (this.sessions.size > 50) this.sessions.delete(this.sessions.keys().next().value as string)
    }
    s.count++
    if (!f || !f.powers.some((p) => p.status === 'active')) {
      if (!fresh) return null
      return 'Living world: this campaign has no roster of rivals and bigger fish yet. When it suits, build one (gm_guide topic "living-world", write_power).'
    }
    const out: string[] = []
    const { today, session } = ctx
    const gap = today !== null && f.lastTurnDay !== null ? today - f.lastTurnDay : null
    const turnDue = f.lastTurnSession === null && f.lastTurnDay === null ? true : session !== null && f.lastTurnSession !== session ? true : gap !== null && gap >= TURN_DAYS
    if (fresh) {
      s.started = true
      out.push('Living world (secret roster; never shown to the player):', ...summaryLines(f))
      if (turnDue) out.push(`Turn the world before play: world_turn. (${f.lastTurnDay !== null ? `Last turn day ${f.lastTurnDay}` : 'Never turned'}${today !== null ? `, today day ${today}` : ''}.)`)
      s.turnNudgeDay = today
    } else if (gap !== null && gap >= TURN_DAYS && s.turnNudgeDay !== today) {
      out.push(`Living world: ${gap} days since the world last turned. Call world_turn before you go on.`)
      s.turnNudgeDay = today
    }
    const due = dueNews(f, today).filter((n) => !s!.news.has(n.id))
    if (due.length) {
      out.push(`News due now (play it when the party could hear it, then mark_news told):\n${due.slice(0, 4).map((n) => newsLine(n, today)).join('\n')}`)
      for (const n of due.slice(0, 4)) s.news.add(n.id)
    }
    const near = placesNamedIn(f, ctx.text).filter((h) => {
      const last = s!.places.get(h.power.id)
      return last === undefined || s!.count - last >= this.placeRepeat
    })
    for (const h of near.slice(0, 3)) {
      out.push(`${h.place}: ${h.power.name} is active there (${h.power.summary}). Signs of them can show, if it fits.`)
      s.places.set(h.power.id, s.count)
    }
    if (fresh || s.count - s.paceAt >= this.paceRepeat) {
      const pace = paceLines(paceStatus(f, session))
      if (pace.length) {
        out.push(...pace.map((l) => `Living world: ${l}`))
        s.paceAt = s.count
      }
    }
    return out.length ? out.join('\n') : null
  }
}
