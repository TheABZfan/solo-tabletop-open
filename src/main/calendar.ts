import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { watch, type FSWatcher } from 'chokidar'
import { JsonStore, TableError } from './jsonStore'
import { atomicWriteJson, exists, readText } from './fileStore'
import type { Table } from './table'
import { CalendarSchema as LegacyCalendarSchema, type Calendar as LegacyCalendar } from '../shared/downtime'
import {
  moonOn,
  moonWords,
  DEFAULT_CALENDAR,
  EntriesFileSchema,
  EntryInputSchema,
  WorldCalendarSchema,
  dueList,
  dueText,
  entriesInRange,
  entryLine,
  feastDay,
  nextEntryId,
  nextOccurrence,
  worldDate,
  yearOf,
  type CalendarAction,
  type CalendarEntry,
  type CalendarSource,
  type CalendarView,
  type EntryInput,
  type WorldCalendar
} from '../shared/calendar'

/**
 * The campaign's calendar, in every campaign whatever its system:
 *   calendar/entries.json   what is due on or by a day (the GM's and the player's entries)
 *   calendar/settings.json  this campaign's own calendar, when it differs from its world's
 *   Worlds/<world>/calendar.json  the world's calendar (months, weekdays, feasts, year)
 * Which calendar counts: the campaign's own, else the world's, else the old Downtime calendar names, else a plain one.
 * Nothing is written until someone adds an entry (or the old Downtime marks are moved over).
 */
export const SettingsFileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  calendar: WorldCalendarSchema.optional()
})
export type SettingsFile = z.infer<typeof SettingsFileSchema>

export class CampaignCalendar extends EventEmitter {
  readonly entries: JsonStore<typeof EntriesFileSchema>
  readonly settings: JsonStore<typeof SettingsFileSchema>
  private world: WorldCalendar | null = null
  private worldProblem: string | null = null
  private legacy: WorldCalendar | null = null
  private worldWatcher: FSWatcher | null = null
  private watching = false
  /** The last day the GM was told what is due (by a tool after time passed, or by the prompt hook). */
  reportedDay: number | null = null

  constructor(
    readonly dir: string,
    private readonly worldRoot: () => string | null,
    private readonly worldName: () => string | null
  ) {
    super()
    this.entries = new JsonStore(path.join(dir, 'calendar', 'entries.json'), EntriesFileSchema, { whenMissing: () => ({ schemaVersion: 1, entries: [] }) })
    this.settings = new JsonStore(path.join(dir, 'calendar', 'settings.json'), SettingsFileSchema, { whenMissing: () => ({ schemaVersion: 1 }) })
    for (const s of [this.entries, this.settings]) s.on('change', () => this.emit('change'))
  }

  get worldFile(): string | null {
    const root = this.worldRoot()
    return root ? path.join(root, 'calendar.json') : null
  }

  async load(today = 1): Promise<void> {
    await this.migrate(today)
    await this.entries.load(true)
    await this.settings.load(true)
    await this.loadWorld()
    this.legacy = await readLegacy(this.dir)
    this.emit('change')
  }

  private async loadWorld(): Promise<void> {
    this.world = null
    this.worldProblem = null
    const file = this.worldFile
    if (!file) return
    let text: string
    try {
      text = await readText(file)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.worldProblem = `Can't read the world's calendar.json: ${(err as Error).message}`
      return
    }
    try {
      const parsed = WorldCalendarSchema.safeParse(JSON.parse(text))
      if (parsed.success) this.world = parsed.data
      else this.worldProblem = `The world's calendar.json has problems: ${parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.') || '(file)'}: ${i.message}`).join('; ')}`
    } catch (err) {
      this.worldProblem = `The world's calendar.json is not valid JSON: ${(err as Error).message}`
    }
  }

  /** First open after the update: the Downtime calendar's marked days become entries (past ones done). */
  private async migrate(today: number): Promise<void> {
    if (await exists(this.entries.file)) return
    const legacy = await readLegacyFile(this.dir)
    if (!legacy?.marks.length) return
    const entries: CalendarEntry[] = legacy.marks.map((m, i) => ({
      id: `e${i + 1}`,
      title: m.text,
      day: m.day,
      due: 'on' as const,
      kind: 'reminder' as const,
      status: m.day < today ? ('done' as const) : ('open' as const),
      by: m.by,
      ...(m.hidden ? { hidden: true } : {}),
      ...(m.day < today ? { closedDay: m.day, outcome: 'Moved from the old Downtime calendar (day already past).' } : {}),
      source: 'old note'
    }))
    await fs.mkdir(path.dirname(this.entries.file), { recursive: true })
    await atomicWriteJson(this.entries.file, EntriesFileSchema.parse({ schemaVersion: 1, entries }))
  }

  /** Make the calendar folder (before the first write). */
  async ensureDir(): Promise<void> {
    await fs.mkdir(path.join(this.dir, 'calendar'), { recursive: true })
  }

  async watch(): Promise<void> {
    if (this.watching) return
    this.watching = true
    await this.entries.watch()
    await this.settings.watch()
    await this.watchWorld()
  }

  /** Follow the world's calendar.json (a new world linked, or the file edited). */
  async watchWorld(): Promise<void> {
    await this.worldWatcher?.close()
    this.worldWatcher = null
    const file = this.worldFile
    if (!file || !this.watching) return
    this.worldWatcher = watch(file, { ignoreInitial: true, awaitWriteFinish: { stabilityThreshold: 80, pollInterval: 20 } })
    const reload = (): void => void this.loadWorld().then(() => this.emit('change'))
    this.worldWatcher.on('add', reload).on('change', reload).on('unlink', reload)
  }

  /** The world may have changed (campaign.json "world"). */
  async worldChanged(): Promise<void> {
    await this.loadWorld()
    await this.watchWorld()
    this.emit('change')
  }

  async close(): Promise<void> {
    this.watching = false
    await this.entries.close()
    await this.settings.close()
    await this.worldWatcher?.close()
    this.worldWatcher = null
    this.removeAllListeners()
  }

  /** The calendar in use and where it came from. */
  resolved(): { calendar: WorldCalendar; source: CalendarSource; world?: string } {
    const own = this.settings.current?.calendar
    if (own) return { calendar: own, source: 'campaign' }
    if (this.world) return { calendar: this.world, source: 'world', world: this.worldName() ?? undefined }
    if (this.legacy) return { calendar: this.legacy, source: 'campaign' }
    return { calendar: DEFAULT_CALENDAR, source: 'default' }
  }

  get calendar(): WorldCalendar {
    return this.resolved().calendar
  }

  list(): CalendarEntry[] {
    return this.entries.current?.entries ?? []
  }

  problems(): string[] {
    return [this.worldProblem, this.entries.lastError, this.settings.lastError].filter((x): x is string => !!x)
  }
}

async function readLegacyFile(dir: string): Promise<LegacyCalendar | null> {
  try {
    const parsed = LegacyCalendarSchema.safeParse(JSON.parse(await readText(path.join(dir, 'downtime', 'calendar.json'))))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** A campaign that named its seasons, months or weekdays in the old Downtime calendar keeps those names (360-day year). */
async function readLegacy(dir: string): Promise<WorldCalendar | null> {
  const old = await readLegacyFile(dir)
  if (!old || (!old.seasonNames?.length && !old.monthNames?.length && !old.weekdayNames?.length && old.startYear === undefined)) return null
  return legacyCalendar(old)
}

export function legacyCalendar(old: LegacyCalendar): WorldCalendar {
  const names = old.monthNames ?? []
  const per = names.length ? Math.floor(360 / names.length) : 0
  const weekdays = DEFAULT_CALENDAR.weekdays.map((d, i) => old.weekdayNames?.[i] ?? d)
  return WorldCalendarSchema.parse({
    schemaVersion: 1,
    name: 'The campaign calendar',
    ...(names.length ? { months: names.map((name, i) => ({ name, days: i === names.length - 1 ? 360 - per * (names.length - 1) : per })) } : { yearDays: 360 }),
    weekdays,
    seasons: [0, 1, 2, 3].map((i) => ({ name: old.seasonNames?.[i] ?? `Season ${i + 1}`, start: 1 + i * 90 })),
    feasts: [],
    ...(old.yearSuffix ? { era: old.yearSuffix } : {}),
    anchor: { day: 1, year: old.startYear ?? 1, dayOfYear: 1, weekday: 0 }
  })
}

// ---------------------------------------------------------------- one store per open campaign

const stores = new WeakMap<Table, Promise<CampaignCalendar>>()

export function calendarFor(table: Table): Promise<CampaignCalendar> {
  let p = stores.get(table)
  if (!p) {
    p = (async () => {
      const c = new CampaignCalendar(table.dir, table.worldRoot, () => (table.campaign.current as { world?: string | null } | null)?.world ?? null)
      await c.load(table.campaign.current?.day ?? 1)
      // townsfolk on the map dress for the season on this calendar, and the moon in the pictures follows its months
      table.setWearCalendar(() => c.calendar)
      c.on('change', () => table.emit('change'))
      return c
    })()
    stores.set(table, p)
    p.catch(() => stores.delete(table))
  }
  return p
}

export async function closeCalendar(table: Table): Promise<void> {
  const p = stores.get(table)
  stores.delete(table)
  if (p) await (await p.catch(() => null))?.close()
}

// ---------------------------------------------------------------- changing entries

const today = (table: Table): number => table.campaign.current?.day ?? 1

/** Turn a date the GM gave ("day" number, or year + day of year) into a campaign day. */
function cleanInput(input: EntryInput): EntryInput {
  const parsed = EntryInputSchema.safeParse(input)
  if (!parsed.success) throw new TableError(`That entry has problems: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(entry)'}: ${i.message}`).join('; ')}`)
  return parsed.data
}

export async function addEntry(table: Table, cal: CampaignCalendar, raw: EntryInput, by: 'gm' | 'player', extra: { hidden?: boolean; source?: string } = {}): Promise<CalendarEntry> {
  const input = cleanInput(raw)
  await cal.ensureDir()
  return cal.entries.update((cur) => {
    const e: CalendarEntry = {
      id: nextEntryId(cur.entries),
      title: input.title,
      ...(input.details ? { details: input.details } : {}),
      ...(input.day !== undefined ? { day: input.day } : {}),
      due: input.due ?? 'on',
      ...(input.about ? { about: input.about } : {}),
      kind: input.kind ?? 'reminder',
      ...(input.links?.length ? { links: input.links } : {}),
      ...(input.repeat ? { repeat: input.repeat } : {}),
      status: 'open',
      by,
      ...(extra.hidden ? { hidden: true } : {}),
      createdDay: today(table),
      ...(extra.source ? { source: extra.source } : {})
    }
    return { next: { ...cur, entries: [...cur.entries, e] }, result: e }
  })
}

function find(cal: CampaignCalendar, entries: CalendarEntry[], id: string): number {
  const i = entries.findIndex((e) => e.id === id.trim().toLowerCase())
  if (i < 0) throw new TableError(`There is no calendar entry "${id}". Entries: ${entries.slice(-12).map((e) => e.id).join(', ') || 'none yet'}.`)
  return i
}

export async function editEntry(cal: CampaignCalendar, id: string, raw: Partial<EntryInput>, opts: { hidden?: boolean; onlyBy?: 'player' } = {}): Promise<CalendarEntry> {
  return cal.entries.update((cur) => {
    const i = find(cal, cur.entries, id)
    const old = cur.entries[i]
    if (opts.onlyBy && old.by !== opts.onlyBy) throw new TableError("That entry is the GM's; you can tick it done, but not change it.")
    const input = EntryInputSchema.partial().parse(raw)
    const next: CalendarEntry = { ...old }
    if (input.title !== undefined) next.title = input.title
    if (input.details !== undefined) {
      if (input.details) next.details = input.details
      else delete next.details
    }
    if (input.day !== undefined) next.day = input.day
    if (input.due !== undefined) next.due = input.due
    if (input.about !== undefined) {
      if (input.about) next.about = input.about
      else delete next.about
    }
    if (input.kind !== undefined) next.kind = input.kind
    if (input.links !== undefined) {
      if (input.links.length) next.links = input.links
      else delete next.links
    }
    if (input.repeat !== undefined) {
      if (input.repeat) next.repeat = input.repeat
      else {
        delete next.repeat
        delete next.doneThrough
      }
    }
    if (opts.hidden !== undefined) {
      if (opts.hidden) next.hidden = true
      else delete next.hidden
    }
    const entries = [...cur.entries]
    entries[i] = next
    return { next: { ...cur, entries }, result: next }
  })
}

export async function removeEntry(cal: CampaignCalendar, id: string, opts: { onlyBy?: 'player' } = {}): Promise<CalendarEntry> {
  return cal.entries.update((cur) => {
    const i = find(cal, cur.entries, id)
    const old = cur.entries[i]
    if (opts.onlyBy && old.by !== opts.onlyBy) throw new TableError("That entry is the GM's; you can't remove it.")
    return { next: { ...cur, entries: cur.entries.filter((_, k) => k !== i) }, result: old }
  })
}

/**
 * Close an entry: done, cancelled or missed. For a repeating entry, "done" deals with the next open occurrence
 * (or every occurrence up to `day`) and the entry stays open for the next one; "cancelled" stops it for good.
 */
export async function closeEntry(
  table: Table,
  cal: CampaignCalendar,
  id: string,
  a: { status?: 'done' | 'cancelled' | 'missed'; outcome?: string; day?: number } = {}
): Promise<{ entry: CalendarEntry; text: string }> {
  return cal.entries.update((cur) => {
    const i = find(cal, cur.entries, id)
    const old = cur.entries[i]
    const status = a.status ?? 'done'
    const c = cal.calendar
    let next: CalendarEntry
    let text: string
    if (old.repeat && status === 'done') {
      const occ = nextOccurrence(old, c)
      if (occ === null) throw new TableError(`"${old.title}" has no occurrences left.`)
      const through = Math.max(a.day ?? occ, occ)
      next = { ...old, doneThrough: through, ...(a.outcome ? { outcome: a.outcome } : {}) }
      const after = nextOccurrence(next, c)
      text = `Ticked "${old.title}" for ${worldDate(occ, c).short}${through > occ ? ` through ${worldDate(through, c).short}` : ''}.${after !== null ? ` Next: ${worldDate(after, c).label} (day ${after}).` : ' No more occurrences.'}`
      if (after === null) next = { ...next, status: 'done', closedDay: today(table) }
    } else {
      next = { ...old, status, closedDay: today(table), ...(a.outcome ? { outcome: a.outcome } : {}) }
      text = `"${old.title}" is ${status}.`
    }
    const entries = [...cur.entries]
    entries[i] = next
    return { next: { ...cur, entries }, result: { entry: next, text } }
  })
}

export async function reopenEntry(cal: CampaignCalendar, id: string): Promise<CalendarEntry> {
  return cal.entries.update((cur) => {
    const i = find(cal, cur.entries, id)
    const next: CalendarEntry = { ...cur.entries[i], status: 'open' }
    delete next.closedDay
    delete next.outcome
    const entries = [...cur.entries]
    entries[i] = next
    return { next: { ...cur, entries }, result: next }
  })
}

export async function setOwnCalendar(cal: CampaignCalendar, calendar: WorldCalendar | null): Promise<void> {
  await cal.ensureDir()
  await cal.settings.update((cur) => {
    const next: SettingsFile = calendar ? { schemaVersion: 1, calendar: WorldCalendarSchema.parse(calendar) } : { schemaVersion: 1 }
    void cur
    return { next, result: null }
  })
}

// ---------------------------------------------------------------- what the GM is told

/** "Today is Tuesday, spring day 34, 320 AS (day 2810), night." */
export function todayLine(table: Table, cal: CampaignCalendar): string {
  const c = table.campaign.current
  const day = c?.day ?? 1
  const { calendar } = cal.resolved()
  return `Today is ${worldDate(day, calendar).label} (day ${day})${c?.time ? `, ${c.time}` : ''}; ${moonWords(moonOn(day, calendar))}.`
}

/** Feasts and holy days in the next `days` days. */
export function feastsAhead(calendar: WorldCalendar, from: number, days: number): string[] {
  const out: string[] = []
  for (let d = from; d <= from + days && out.length < 6; d++) {
    const { dayOfYear } = yearOf(d, calendar)
    for (const f of calendar.feasts) if (feastDay(calendar, f) === dayOfYear) out.push(`${f.name} ${d === from ? 'today' : `on ${worldDate(d, calendar).label} (day ${d})`}`)
  }
  return out
}

/**
 * What is due, for the GM: overdue, today, the next week, and feasts coming. Empty string when there is nothing.
 * `full` also lists entries with no date and says so when the calendar is empty.
 */
export function dueReport(table: Table, cal: CampaignCalendar, opts: { full?: boolean; ahead?: number } = {}): string {
  const day = today(table)
  const { calendar } = cal.resolved()
  const d = dueList(cal.list(), day, calendar, opts.ahead ?? 7)
  const body = dueText(d, calendar, { undated: opts.full, secretTag: true })
  const feasts = feastsAhead(calendar, day, 7)
  const lines: string[] = []
  if (body) lines.push(body)
  if (feasts.length) lines.push(`Feasts coming: ${feasts.join('; ')}.`)
  if (!lines.length && !opts.full) return ''
  if (!lines.length) lines.push('Nothing on the calendar is due or coming. Put what must happen on or by a day on it with calendar_entry.')
  if (d.overdue.length) lines.push('Deal with each OVERDUE entry in the story now or soon, then calendar_entry close it (done, missed or cancelled, with what happened) or move its day.')
  return [`Calendar: ${todayLine(table, cal)}`, ...lines].join('\n')
}

/** The calendar tool's text. */
export function describeCalendarFor(table: Table, cal: CampaignCalendar, a: { from?: number; to?: number; ahead?: number; closed?: boolean; player?: boolean } = {}): string {
  const day = today(table)
  const r = cal.resolved()
  const c = r.calendar
  const secretTag = !a.player
  const lines = [todayLine(table, cal)]
  const src = r.source === 'world' ? `the world ${r.world ?? ''}'s calendar` : r.source === 'campaign' ? "this campaign's own calendar" : 'a plain calendar (the world has no calendar.json)'
  const weekText = `${c.weekdays.length}-day week (${c.weekdays.join(', ')})`
  const yearText = c.months?.length ? `months ${c.months.map((m) => `${m.name} ${m.days}`).join(', ')}` : `${c.yearDays} days a year, no months (seasons: ${c.seasons.map((s) => `${s.name} from day ${s.start} of the year`).join(', ')})`
  lines.push(`Calendar: ${c.name ?? 'unnamed'} (${src}); ${weekText}; ${yearText}.${c.notes ? ` Notes: ${c.notes}` : ''}`)
  // The player's view (the AI player's tool): the GM's secret entries are left out, as on the player's Calendar tab.
  const all = a.player ? cal.list().filter((e) => !e.hidden) : cal.list()
  if (a.from !== undefined || a.to !== undefined) {
    const first = a.from ?? day
    const last = a.to ?? first + 30
    if (last < first || last - first > 3650) throw new TableError('Give a range of up to 3650 days (from ≤ to).')
    const rows = entriesInRange(all, first, last, c).filter((x) => a.closed || !x.done)
    lines.push(`Entries from ${worldDate(first, c).short} to ${worldDate(last, c).short} (days ${first}–${last}):`)
    lines.push(...(rows.length ? rows.map((x) => `- ${x.done ? '(closed) ' : ''}${entryLine(x.entry, x.day, c, { secretTag })}`) : ['- none']))
  } else {
    const due = dueText(dueList(all, day, c, a.ahead ?? 14), c, { undated: true, secretTag })
    lines.push(due || 'Nothing open is due, coming in the next fortnight, or undated.')
    const later = all.filter((e) => e.status === 'open' && e.day !== undefined && (nextOccurrence(e, c) ?? 0) > day + (a.ahead ?? 14))
    if (later.length) lines.push(`Later (${later.length}): ${later.slice(0, 20).map((e) => `[${e.id}] ${e.title} (${worldDate(nextOccurrence(e, c)!, c).short})`).join('; ')}${later.length > 20 ? '; …' : ''}`)
    const feasts = feastsAhead(c, day, 30)
    if (feasts.length) lines.push(`Feasts in the next 30 days: ${feasts.join('; ')}.`)
    if (a.closed) {
      const closed = all.filter((e) => e.status !== 'open').slice(-20)
      if (closed.length) lines.push(`Recently closed: ${closed.map((e) => `[${e.id}] ${e.title}: ${e.status}${e.outcome ? ` (${e.outcome})` : ''}`).join('; ')}`)
    }
  }
  if (!a.player) for (const p of cal.problems()) lines.push(`WARNING: ${p}`)
  return lines.join('\n')
}

// ---------------------------------------------------------------- the prompt hook

/**
 * Tells the GM what is due: the whole list at the start of a conversation, then again whenever the day has
 * moved on since it was last told (unless a tool that moved the day already said it).
 */
export class CalendarHints {
  private sessions = new Map<string, number | null>()

  forget(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  forPrompt(table: Table, cal: CampaignCalendar, sessionId: string): string | null {
    if (!sessionId) return null
    const day = today(table)
    const fresh = !this.sessions.has(sessionId)
    const last = this.sessions.get(sessionId) ?? null
    this.sessions.set(sessionId, day)
    if (this.sessions.size > 50) this.sessions.delete(this.sessions.keys().next().value as string)
    if (fresh) {
      cal.reportedDay = day
      return dueReport(table, cal, { full: true })
    }
    if (last === day) return null
    if (cal.reportedDay === day) return null
    cal.reportedDay = day
    const text = dueReport(table, cal)
    return text ? `The day has moved on. ${text}` : null
  }
}

/** After a tool moved the day: the due report to add to its answer (and the hook won't repeat it). */
export async function dueAfterDayChange(table: Table, fromDay: number): Promise<string> {
  const day = today(table)
  if (day === fromDay) return ''
  const cal = await calendarFor(table)
  cal.reportedDay = day
  return dueReport(table, cal)
}

// ---------------------------------------------------------------- the window

export function calendarView(table: Table, cal: CampaignCalendar, downtime: boolean): CalendarView {
  const c = table.campaign.current
  const day = c?.day ?? 1
  const r = cal.resolved()
  const entries = cal.list().filter((e) => !e.hidden)
  return {
    open: true,
    calendar: r.calendar,
    source: r.source,
    ...(r.world ? { world: r.world } : {}),
    today: day,
    ...(c?.time ? { time: c.time } : {}),
    date: worldDate(day, r.calendar),
    entries,
    due: dueList(entries, day, r.calendar, 14),
    downtime,
    problems: cal.problems()
  }
}

/** What the player does on the Calendar tab. The GM hears about each change. */
export async function playerCalendar(table: Table, cal: CampaignCalendar, action: CalendarAction): Promise<string> {
  const me = table.playerName
  const tell = async (text: string): Promise<void> => {
    await table.events.append('other', text)
  }
  const c = cal.calendar
  const when = (e: CalendarEntry): string => (e.day !== undefined ? `${e.due === 'by' ? 'by ' : ''}${worldDate(e.day, c).label} (day ${e.day})` : 'no date')
  const visible = (id: string): CalendarEntry => {
    const e = cal.list().find((x) => x.id === id)
    if (!e || e.hidden) throw new TableError('That entry is gone.')
    return e
  }
  switch (action.type) {
    case 'add': {
      const e = await addEntry(table, cal, action.entry, 'player')
      await tell(`${me} put on the calendar [${e.id}] ${when(e)}: "${e.title}"${e.details ? ` (${e.details})` : ''}. Keep it in mind; it will come up as due.`)
      return 'Added to the calendar.'
    }
    case 'edit': {
      visible(action.id)
      const e = await editEntry(cal, action.id, action.entry, { onlyBy: 'player' })
      await tell(`${me} changed a calendar entry [${e.id}]: now ${when(e)}: "${e.title}".`)
      return 'Saved.'
    }
    case 'remove': {
      visible(action.id)
      const e = await removeEntry(cal, action.id, { onlyBy: 'player' })
      await tell(`${me} took the entry "${e.title}" off the calendar.`)
      return 'Removed.'
    }
    case 'close': {
      const old = visible(action.id)
      const r = await closeEntry(table, cal, action.id, { status: action.status ?? 'done', ...(action.outcome ? { outcome: action.outcome } : {}), ...(action.day ? { day: action.day } : {}) })
      await tell(`${me} ticked "${old.title}" on the calendar as ${action.status === 'cancelled' ? 'cancelled' : 'done'}${action.outcome ? `: ${action.outcome}` : ''}. ${r.text}`)
      return r.text
    }
    case 'reopen': {
      const old = visible(action.id)
      await reopenEntry(cal, action.id)
      await tell(`${me} reopened "${old.title}" on the calendar.`)
      return 'Reopened.'
    }
    case 'settings': {
      await setOwnCalendar(cal, action.calendar)
      const r = cal.resolved()
      await tell(
        action.calendar
          ? `${me} set this campaign's own calendar (${r.calendar.name ?? 'unnamed'}). Today now reads ${worldDate(today(table), r.calendar).label}.`
          : `${me} went back to the ${r.source === 'world' ? "world's" : 'plain'} calendar. Today reads ${worldDate(today(table), r.calendar).label}.`
      )
      return 'Calendar saved.'
    }
    default:
      throw new TableError('Unknown calendar action.')
  }
}
