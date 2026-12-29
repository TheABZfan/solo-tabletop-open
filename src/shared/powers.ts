import { z } from 'zod'

// The living world: a secret roster of rivals, bigger fish and threats who act whether or not the party is
// looking, their clocks, and the news of what they do on its way to the party. Pure logic; the file and the
// tools are in main/powers.ts and main/mcpPowerTools.ts.

export const POWER_KINDS = ['rival', 'bigger-fish', 'threat', 'wildcard'] as const
export type PowerKind = (typeof POWER_KINDS)[number]
export const POWER_STATUSES = ['active', 'dormant', 'gone'] as const
export const PACES = ['slow', 'steady', 'fast'] as const
export type Pace = (typeof PACES)[number]
export const NEWS_STATUSES = ['pending', 'told', 'dropped'] as const

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/, 'ids are lower-case words joined by hyphens, e.g. "the-grey-company"')
const day = z.number().int().min(0).max(10_000_000)

export const ClockSchema = z.object({
  goal: z.string().min(2).max(300),
  size: z.number().int().min(2).max(12),
  filled: z.number().int().min(0).max(12),
  onFill: z.string().max(400).default('')
})
export type Clock = z.infer<typeof ClockSchema>

export const PowerSchema = z.object({
  id,
  name: z.string().min(2).max(80),
  aliases: z.array(z.string().min(3).max(60)).max(8).default([]),
  kind: z.enum(POWER_KINDS),
  status: z.enum(POWER_STATUSES).default('active'),
  /** How strong, in game terms: "CR 24 ancient red dragon", "level 18 wizard and 300 hired pike". */
  scale: z.string().min(2).max(160),
  /** One line: what they are doing now. */
  summary: z.string().min(2).max(240),
  /** What ordinary people say about them (the version that reaches taverns). */
  public: z.string().max(600).default(''),
  wants: z.string().max(400).default(''),
  /** Deeds on the scale that makes them who they are, done or being done. */
  deeds: z.array(z.string().min(2).max(300)).max(8).default([]),
  /** Why and when they would ever take notice of the party (most bigger fish never do). */
  notices: z.string().max(400).default(''),
  /** Places where they or their people are active (named in play, they bring a note). */
  places: z.array(z.string().min(3).max(60)).max(10).default([]),
  /** Where the stat block is written (a gm-secrets file). Required before they ever fight. */
  stats: z.string().max(200).default(''),
  clock: ClockSchema.nullable().default(null),
  pace: z.enum(PACES).default('steady'),
  lastSeenDay: day.nullable().default(null),
  lastSeenSession: z.number().int().min(0).nullable().default(null),
  notes: z.string().max(1500).default('')
})
export type Power = z.infer<typeof PowerSchema>

export const NewsSchema = z.object({
  id,
  text: z.string().min(2).max(400),
  power: z.string().max(60).nullable().default(null),
  arrivesDay: day,
  where: z.string().max(120).default(''),
  via: z.string().max(120).default(''),
  status: z.enum(NEWS_STATUSES).default('pending'),
  toldDay: day.nullable().default(null)
})
export type News = z.infer<typeof NewsSchema>

export const TurnSchema = z.object({
  day: day.nullable(),
  session: z.number().int().min(0).nullable().default(null),
  lines: z.array(z.string().max(400)).max(40).default([])
})
export type Turn = z.infer<typeof TurnSchema>

export const PowersFileSchema = z
  .object({
    version: z.literal(1).default(1),
    lastTurnDay: day.nullable().default(null),
    lastTurnSession: z.number().int().min(0).nullable().default(null),
    lastSignDay: day.nullable().default(null),
    lastSignSession: z.number().int().min(0).nullable().default(null),
    powers: z.array(PowerSchema).max(24).default([]),
    news: z.array(NewsSchema).max(300).default([]),
    turns: z.array(TurnSchema).max(40).default([])
  })
  .superRefine((f, ctx) => {
    const seen = new Set<string>()
    for (const p of f.powers) {
      if (seen.has(p.id)) ctx.addIssue({ code: 'custom', message: `Two powers share the id "${p.id}".` })
      seen.add(p.id)
      if (p.clock && p.clock.filled > p.clock.size) ctx.addIssue({ code: 'custom', message: `${p.name}'s clock has ${p.clock.filled} of ${p.clock.size} filled.` })
    }
  })
export type PowersFile = z.infer<typeof PowersFileSchema>

export function emptyPowers(): PowersFile {
  return PowersFileSchema.parse({})
}

export const KIND_LABEL: Record<PowerKind, string> = { rival: 'rival', 'bigger-fish': 'bigger fish', threat: 'threat', wildcard: 'wildcard' }

function clockText(c: Clock | null): string {
  if (!c) return 'no clock'
  return c.filled >= c.size ? `CLOCK FULL (${c.size}/${c.size}): ${c.goal}` : `${c.goal} ${c.filled}/${c.size}`
}

/** One line per active power, the dormant ones counted: the start-of-session picture. */
export function summaryLines(f: PowersFile): string[] {
  const out = f.powers.filter((p) => p.status === 'active').map((p) => `- ${p.name} [${p.id}] (${KIND_LABEL[p.kind]}, ${p.scale}): ${p.summary} Clock: ${clockText(p.clock)}.`)
  const dormant = f.powers.filter((p) => p.status === 'dormant').length
  if (dormant) out.push(`- (${dormant} dormant: world_powers lists them.)`)
  return out
}

/** A power's whole entry, as the GM reads it. */
export function describePower(p: Power): string {
  const lines = [
    `${p.name} [${p.id}]: ${KIND_LABEL[p.kind]}, ${p.status}. Scale: ${p.scale}.`,
    p.aliases.length ? `Also called: ${p.aliases.join(', ')}.` : '',
    `Now: ${p.summary}`,
    p.wants ? `Wants: ${p.wants}` : '',
    p.deeds.length ? `Deeds:\n${p.deeds.map((d) => `- ${d}`).join('\n')}` : '',
    p.public ? `People say: ${p.public}` : '',
    `Would notice the party: ${p.notices || 'not written (write why, or that they never would)'}`,
    p.places.length ? `Active at: ${p.places.join(', ')}.` : '',
    `Clock: ${clockText(p.clock)}${p.clock?.onFill ? `. When it fills: ${p.clock.onFill}` : ''}. Pace: ${p.pace}.`,
    `Stats: ${p.stats || 'NOT WRITTEN: write the stat block in gm-secrets/ before they ever fight'}.`,
    p.lastSeenDay !== null || p.lastSeenSession !== null
      ? `Last onscreen: ${p.lastSeenSession !== null ? `session ${p.lastSeenSession}` : ''}${p.lastSeenDay !== null ? ` (day ${p.lastSeenDay})` : ''}.`
      : 'Not yet seen onscreen.',
    p.notes ? `Notes: ${p.notes}` : ''
  ]
  return lines.filter(Boolean).join('\n')
}

/** The shape the Fixed-facts hints and the line check read: each power as a card with Fixed facts. */
export interface PowerCard {
  id: string
  name: string
  aliases: string[]
  body: string
  status: string
  exact: true
}

export const POWER_CARD_PREFIX = 'power-'

export function powerCards(f: PowersFile): PowerCard[] {
  return f.powers.map((p) => ({
      id: `${POWER_CARD_PREFIX}${p.id}`,
      name: p.name,
      // "The Grey Company" is "the Grey Company" mid-sentence: the name without its "The" answers too.
      aliases: [...new Set([...p.aliases, ...(/^the\s+\S/i.test(p.name) ? [p.name.replace(/^the\s+/i, '')] : [])])],
      status: p.status === 'gone' ? 'gone' : 'alive',
      exact: true as const,
      body: [
        '## Fixed facts',
        `- SECRET ROSTER (world_powers id "${p.id}"): ${KIND_LABEL[p.kind]}, ${p.scale}.`,
        `- Now: ${p.summary}`,
        p.public ? `- People say: ${p.public}` : '',
        `- Would notice the party: ${p.notices || 'not written'}`,
        p.clock ? `- Working on: ${clockText(p.clock)}` : ''
      ]
        .filter(Boolean)
        .join('\n')
    }))
}

// ------------------------------------------------------------------ the world's turn

/** The d6 a clock step needs, by pace: slow 5+, steady 4+, fast 3+. */
export const PACE_TARGET: Record<Pace, number> = { slow: 5, steady: 4, fast: 3 }
export const TURN_DAYS = 7
export const MAX_ROLLS = 6

export interface TurnResult {
  day: number | null
  periods: number
  lines: string[]
  full: string[]
  longGap: boolean
}

/** How many week-long steps a turn covers: one per 7 days since the last turn (at least one, at most six). */
export function turnPeriods(lastDay: number | null, today: number | null): { periods: number; longGap: boolean } {
  if (today === null || lastDay === null) return { periods: 1, longGap: false }
  const weeks = Math.floor(Math.max(0, today - lastDay) / TURN_DAYS)
  return { periods: Math.min(MAX_ROLLS, Math.max(1, weeks)), longGap: weeks > MAX_ROLLS }
}

/**
 * Move every active power's clock: one d6 per week since the last turn, a step on the pace's target or better.
 * Returns the new file and what happened. `d6` gives 1..6 (real dice in the app, fixed in tests).
 */
export function advanceWorld(f: PowersFile, today: number | null, session: number | null, d6: () => number): { next: PowersFile; result: TurnResult } {
  const { periods, longGap } = turnPeriods(f.lastTurnDay, today)
  const lines: string[] = []
  const full: string[] = []
  const powers = f.powers.map((p) => {
    if (p.status !== 'active') return p
    if (!p.clock) {
      lines.push(`${p.name}: no clock (give them a goal with write_power).`)
      return p
    }
    if (p.clock.filled >= p.clock.size) {
      lines.push(`${p.name}: clock already full, "${p.clock.goal}". Decide what happened and set a new goal.`)
      full.push(p.id)
      return p
    }
    const rolls = Array.from({ length: periods }, () => d6())
    const target = PACE_TARGET[p.pace]
    const steps = rolls.filter((r) => r >= target).length
    const filled = Math.min(p.clock.size, p.clock.filled + steps)
    const done = filled >= p.clock.size
    if (done) full.push(p.id)
    lines.push(
      `${p.name}: d6 ${rolls.join(', ')} (${target}+) → ${steps ? `+${filled - p.clock.filled}` : 'no progress'}, "${p.clock.goal}" ${filled}/${p.clock.size}${done ? `. FULL: ${p.clock.onFill || 'decide what it means'}` : ''}.`
    )
    return { ...p, clock: { ...p.clock, filled } }
  })
  const turn: Turn = { day: today, session, lines: lines.map((l) => l.slice(0, 400)).slice(0, 40) }
  const next: PowersFile = { ...f, powers, lastTurnDay: today ?? f.lastTurnDay, lastTurnSession: session ?? f.lastTurnSession, turns: [...f.turns, turn].slice(-40) }
  return { next, result: { day: today, periods, lines, full, longGap } }
}

// ------------------------------------------------------------------ news, places and pace

export function dueNews(f: PowersFile, today: number | null): News[] {
  return f.news.filter((n) => n.status === 'pending' && (today === null || n.arrivesDay <= today))
}

export function pendingNews(f: PowersFile): News[] {
  return f.news.filter((n) => n.status === 'pending')
}

export function newsLine(n: News, today: number | null): string {
  const when = today !== null && n.arrivesDay > today ? `from day ${n.arrivesDay}` : `due${today !== null && n.arrivesDay < today ? ` since day ${n.arrivesDay}` : ''}`
  return `- [${n.id}] ${n.text} (${when}${n.where ? `, at ${n.where}` : ''}${n.via ? `, by ${n.via}` : ''})`
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Active powers whose places are named in a text (case-sensitive, whole words). */
export function placesNamedIn(f: PowersFile, text: string): { power: Power; place: string }[] {
  if (!text) return []
  const out: { power: Power; place: string }[] = []
  for (const p of f.powers) {
    if (p.status !== 'active') continue
    const hit = p.places.find((pl) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(pl)}(?![\\p{L}\\p{N}])`, 'u').test(text))
    if (hit) out.push({ power: p, place: hit })
  }
  return out
}

/** The session being played now: one past the newest session digest. */
export function currentSessionFrom(tabIds: string[]): number | null {
  let max = -1
  for (const t of tabIds) {
    const m = /^digest-s(\d+)$/.exec(t)
    if (m) max = Math.max(max, Number(m[1]))
  }
  return max >= 0 ? max + 1 : null
}

export interface PaceStatus {
  /** Sessions since the party last heard or saw any sign of the wider world (null: never). */
  sinceSign: number | null
  /** Sessions since a power was last onscreen (null: never). */
  sinceOnscreen: number | null
  signOverdue: boolean
  onscreenOverdue: boolean
}

export const SIGN_EVERY = 1
export const ONSCREEN_EVERY = 3

export function paceStatus(f: PowersFile, session: number | null): PaceStatus {
  const seen = f.powers.map((p) => p.lastSeenSession).filter((s): s is number => s !== null)
  const lastSeen = seen.length ? Math.max(...seen) : null
  const sinceSign = session !== null && f.lastSignSession !== null ? session - f.lastSignSession : null
  const sinceOnscreen = session !== null && lastSeen !== null ? session - lastSeen : null
  const active = f.powers.some((p) => p.status === 'active')
  return {
    sinceSign,
    sinceOnscreen,
    signOverdue: active && session !== null && (sinceSign === null || sinceSign > SIGN_EVERY),
    onscreenOverdue: active && session !== null && (sinceOnscreen === null ? f.lastSignSession !== null || f.lastTurnSession !== null : sinceOnscreen >= ONSCREEN_EVERY)
  }
}

export function paceLines(s: PaceStatus): string[] {
  const out: string[] = []
  if (s.signOverdue)
    out.push(
      s.sinceSign === null
        ? 'No sign of the wider world has reached the party yet: work one into this session (news, an aftermath, a traveller, a visitor), not a job offer.'
        : `${s.sinceSign} sessions since the last sign of the wider world: work one into this session (news, an aftermath, a traveller, a visitor), not a job offer.`
    )
  if (s.onscreenOverdue)
    out.push(
      s.sinceOnscreen === null
        ? 'No power has crossed the party\'s path in person yet: plan an onscreen moment soon, a deed at their scale, for a reason that fits them.'
        : `${s.sinceOnscreen} sessions since a power was last onscreen: plan one soon, a deed at their scale, for a reason that fits them (power_seen after).`
    )
  return out
}
