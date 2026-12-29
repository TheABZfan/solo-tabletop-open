/**
 * The world calendar and the campaign's calendar entries: file formats, date maths and what is due when.
 * No Node, no DOM: the main process, the GM tools and the window all use it.
 *
 * The table still counts days from campaign day 1 (campaign.json "day"); a world calendar says how those days
 * read in the world (weekday, month or season, year, feasts). Entries are things that have to happen on or by
 * a day (a payment, an arrival, a build finishing); the app reminds the GM of what is due as days pass.
 */
import { z } from 'zod'

// ---------------------------------------------------------------- the world calendar (Worlds/<world>/calendar.json)

const Name = z.string().min(1).max(60)

export const MonthSchema = z.object({
  name: Name,
  days: z.number().int().min(1).max(400),
  /** Days that belong to no month (festival days between two months): shown as "Spare Day 3", not "3 Spare Days". */
  intercalary: z.boolean().optional()
})
export type Month = z.infer<typeof MonthSchema>

export const SeasonSchema = z.object({
  name: Name,
  /** Day of the year the season starts on (1 = the year's first day). */
  start: z.number().int().min(1).max(1000)
})

export const FeastSchema = z.object({
  name: Name,
  /** Day of the year (1 = the year's first day)... */
  dayOfYear: z.number().int().min(1).max(1000).optional(),
  /** ...or a month and its day ("Meltmonth", 15). */
  month: z.string().max(60).optional(),
  day: z.number().int().min(1).max(400).optional(),
  /** One line on what happens. */
  text: z.string().max(300).optional()
})
export type Feast = z.infer<typeof FeastSchema>

export const WorldCalendarSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    /** "The Eastmere reckoning". */
    name: z.string().max(80).optional(),
    /** Months in order. Without months, give yearDays and the year is shown by season. */
    months: z.array(MonthSchema).max(40).optional(),
    yearDays: z.number().int().min(1).max(1000).optional(),
    weekdays: z.array(Name).min(1).max(14),
    seasons: z.array(SeasonSchema).max(12).default([]),
    feasts: z.array(FeastSchema).max(200).default([]),
    /** What years are called: "AS" gives "317 AS". */
    era: z.string().max(30).optional(),
    /** How campaign days line up: campaign day `day` is day `dayOfYear` of year `year`, a `weekday`. */
    anchor: z.object({
      day: z.number().int().min(1),
      year: z.number().int().min(-100000).max(100000),
      dayOfYear: z.number().int().min(1).max(1000).default(1),
      /** Index into weekdays (0 = the first). */
      weekday: z.number().int().min(0).max(13).default(0)
    }),
    /** Notes for the GM (approximate dates, moveable feasts). */
    notes: z.string().max(2000).optional()
  })
  .superRefine((c, ctx) => {
    if (!c.months?.length && !c.yearDays) ctx.addIssue({ code: 'custom', message: 'Give months, or yearDays for a year without months.' })
    if (c.anchor.weekday >= c.weekdays.length) ctx.addIssue({ code: 'custom', path: ['anchor', 'weekday'], message: 'anchor.weekday is past the last weekday.' })
    const len = yearLength(c as WorldCalendar)
    if (c.anchor.dayOfYear > len) ctx.addIssue({ code: 'custom', path: ['anchor', 'dayOfYear'], message: `The year has only ${len} days.` })
    for (const s of c.seasons) if (s.start > len) ctx.addIssue({ code: 'custom', path: ['seasons'], message: `${s.name} starts after the year's last day.` })
    for (const f of c.feasts) {
      if (f.dayOfYear === undefined && !(f.month && f.day)) ctx.addIssue({ code: 'custom', path: ['feasts'], message: `${f.name}: give dayOfYear, or month and day.` })
      if (f.month && !c.months?.some((m) => m.name.toLowerCase() === f.month!.toLowerCase())) ctx.addIssue({ code: 'custom', path: ['feasts'], message: `${f.name}: there is no month "${f.month}".` })
    }
  })
export type WorldCalendar = z.infer<typeof WorldCalendarSchema>

/** A plain calendar for a campaign with no world calendar: 12 months of 30 days, a 7-day week, starting on day 1. */
export const DEFAULT_CALENDAR: WorldCalendar = {
  schemaVersion: 1,
  name: 'Plain calendar',
  months: Array.from({ length: 12 }, (_, i) => ({ name: `Month ${i + 1}`, days: 30 })),
  weekdays: ['First day', 'Second day', 'Third day', 'Fourth day', 'Fifth day', 'Sixth day', 'Seventh day'],
  seasons: [
    { name: 'Winter', start: 1 },
    { name: 'Spring', start: 91 },
    { name: 'Summer', start: 181 },
    { name: 'Autumn', start: 271 }
  ],
  feasts: [],
  anchor: { day: 1, year: 1, dayOfYear: 1, weekday: 0 }
}

export function yearLength(c: Pick<WorldCalendar, 'months' | 'yearDays'>): number {
  return c.months?.length ? c.months.reduce((n, m) => n + m.days, 0) : Math.max(1, c.yearDays ?? 360)
}

/** Where the calendar came from, for the window and the GM. */
export type CalendarSource = 'world' | 'campaign' | 'default'

export interface WorldDate {
  day: number
  year: number
  /** 1-based. */
  dayOfYear: number
  weekday: number
  weekdayName: string
  month?: { index: number; name: string; day: number; days: number; intercalary: boolean }
  season?: { index: number; name: string; day: number }
  feasts: string[]
  /** "Thursday, 9 Leafturn 611 AC" or "Thursday, spring day 34, 320 AS". */
  label: string
  /** The same without the weekday: "9 Leafturn 611 AC". */
  short: string
}

const mod = (a: number, n: number): number => ((a % n) + n) % n

/** Year and day of year (1-based) for a campaign day. */
export function yearOf(day: number, c: WorldCalendar): { year: number; dayOfYear: number } {
  const len = yearLength(c)
  const offset = c.anchor.dayOfYear - 1 + (Math.floor(day) - c.anchor.day)
  return { year: c.anchor.year + Math.floor(offset / len), dayOfYear: mod(offset, len) + 1 }
}

/** The campaign day for a year and day of year (may be below 1 for dates before the campaign). */
export function dayFor(year: number, dayOfYear: number, c: WorldCalendar): number {
  const len = yearLength(c)
  return c.anchor.day + (year - c.anchor.year) * len + (dayOfYear - c.anchor.dayOfYear)
}

/** Day of year (1-based) a month starts on. */
export function monthStart(c: WorldCalendar, index: number): number {
  let n = 1
  for (let i = 0; i < index; i++) n += c.months![i].days
  return n
}

function monthAt(c: WorldCalendar, dayOfYear: number): WorldDate['month'] {
  if (!c.months?.length) return undefined
  let start = 1
  for (let i = 0; i < c.months.length; i++) {
    const m = c.months[i]
    if (dayOfYear < start + m.days) return { index: i, name: m.name, day: dayOfYear - start + 1, days: m.days, intercalary: !!m.intercalary }
    start += m.days
  }
  return undefined
}

/** The season a day of the year falls in (the last one to start on or before it; before the first, the year's last). */
export function seasonAt(c: WorldCalendar, dayOfYear: number): WorldDate['season'] {
  if (!c.seasons.length) return undefined
  const sorted = c.seasons.map((s, index) => ({ ...s, index })).sort((a, b) => a.start - b.start)
  let s = sorted[sorted.length - 1]
  for (const x of sorted) if (x.start <= dayOfYear) s = x
  const len = yearLength(c)
  const into = s.start <= dayOfYear ? dayOfYear - s.start + 1 : dayOfYear + len - s.start + 1
  return { index: s.index, name: s.name, day: into }
}

/** Day of year a feast falls on, or null if the calendar can't place it. */
export function feastDay(c: WorldCalendar, f: Feast): number | null {
  if (f.dayOfYear !== undefined) return f.dayOfYear
  const i = c.months?.findIndex((m) => m.name.toLowerCase() === (f.month ?? '').toLowerCase()) ?? -1
  if (i < 0 || !f.day) return null
  return monthStart(c, i) + Math.min(f.day, c.months![i].days) - 1
}

export function feastsOn(c: WorldCalendar, dayOfYear: number): string[] {
  return c.feasts.filter((f) => feastDay(c, f) === dayOfYear).map((f) => f.name)
}

const ordinalSeason = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1)

export function worldDate(day: number, c: WorldCalendar = DEFAULT_CALENDAR): WorldDate {
  const d = Math.floor(day)
  const { year, dayOfYear } = yearOf(d, c)
  const weekday = mod(c.anchor.weekday + (d - c.anchor.day), c.weekdays.length)
  const weekdayName = c.weekdays[weekday]
  const month = monthAt(c, dayOfYear)
  const season = seasonAt(c, dayOfYear)
  const yearText = `${year}${c.era ? ` ${c.era}` : ''}`
  let short: string
  if (month && month.intercalary) short = `${month.name.replace(/s$/i, '')} ${month.day}, ${yearText}`
  else if (month) short = `${month.day} ${month.name} ${yearText}`
  else if (season) short = `${ordinalSeason(season.name)} day ${season.day}, ${yearText}`
  else short = `day ${dayOfYear} of ${yearText}`
  return { day: d, year, dayOfYear, weekday, weekdayName, ...(month ? { month } : {}), ...(season ? { season } : {}), feasts: feastsOn(c, dayOfYear), short, label: `${weekdayName}, ${short}` }
}

/** The days from new moon to new moon, about. */
const MOON = 29.53

/**
 * How the moon stands on a campaign day: 0 new, 0.25 waxing half, 0.5 full, 0.75 waning half. It goes by the calendar: new on the first of
 * every month and full in its middle. A few days that stand between two months (Spare Days) belong to the month before them, and a year
 * without months has as many moons in a season as fit it, the first of them new on the season's first day.
 */
export function moonOn(day: number, c: WorldCalendar): number {
  const d = Math.floor(day)
  const page = pageFor(d, c)
  let { first, last } = page
  if (c.months?.length) {
    const short = (p: CalendarPage): boolean => p.last - p.first < 13
    // Short months join the one before; the loop ends even when every month is short.
    for (let i = 0, p = page; i < c.months.length && short(p); i++) first = (p = stepPage(p, -1, c)).first
    for (let i = 0, p = stepPage(page, 1, c); i < c.months.length && short(p); i++, p = stepPage(p, 1, c)) last = p.last
  }
  const days = last - first + 1
  const moons = Math.max(1, Math.round(days / MOON))
  return mod(((d - first) * moons) / days, 1)
}

/** The moon in words, as it is drawn. */
export function moonWords(phase: number): string {
  if (phase < 0.035 || phase > 0.965) return 'new moon'
  if (Math.abs(phase - 0.5) < 0.05) return 'full moon'
  const how = phase < 0.5 ? 'waxing' : 'waning'
  const lit = (1 - Math.cos(phase * 2 * Math.PI)) / 2
  return lit < 0.4 ? `${how} crescent moon` : lit < 0.62 ? `${how} half moon` : phase < 0.5 ? 'waxing moon, nearly full' : 'waning moon, just past full'
}

/**
 * The pages the Calendar tab shows: a month at a time when the calendar has months, else a season at a time,
 * else a block of 5 weeks. Each page is a run of campaign days.
 */
export interface CalendarPage {
  title: string
  first: number
  last: number
}

export function pageFor(day: number, c: WorldCalendar): CalendarPage {
  const { year, dayOfYear } = yearOf(day, c)
  const len = yearLength(c)
  const yearText = `${year}${c.era ? ` ${c.era}` : ''}`
  if (c.months?.length) {
    const m = monthAt(c, dayOfYear)!
    const start = monthStart(c, m.index)
    const first = dayFor(year, start, c)
    return { title: `${m.name} ${yearText}`, first, last: first + m.days - 1 }
  }
  if (c.seasons.length) {
    const s = seasonAt(c, dayOfYear)!
    const sorted = [...c.seasons].sort((a, b) => a.start - b.start)
    const k = sorted.findIndex((x) => x.name === s.name && x.start === c.seasons[s.index].start)
    const start = sorted[k].start
    const end = k + 1 < sorted.length ? sorted[k + 1].start - 1 : len + (sorted[0].start - 1)
    // A season that started last year (before the year's first season) belongs to last year's page.
    const startYear = start <= dayOfYear ? year : year - 1
    const first = dayFor(startYear, start, c)
    return { title: `${s.name} ${startYear}${c.era ? ` ${c.era}` : ''}`, first, last: first + (end - start) }
  }
  const block = 35
  const first = dayFor(year, Math.floor((dayOfYear - 1) / block) * block + 1, c)
  return { title: yearText, first, last: Math.min(first + block - 1, dayFor(year, len, c)) }
}

/** The page before or after the one a day is on. */
export function stepPage(page: CalendarPage, dir: -1 | 1, c: WorldCalendar): CalendarPage {
  return pageFor(dir < 0 ? page.first - 1 : page.last + 1, c)
}

// ---------------------------------------------------------------- calendar entries (calendar/entries.json)

export const ENTRY_KINDS = ['deadline', 'payment', 'arrival', 'work', 'recruits', 'letter', 'event', 'reminder'] as const
export type EntryKind = (typeof ENTRY_KINDS)[number]
export const ENTRY_KIND_LABELS: Record<EntryKind, string> = {
  deadline: 'Deadline',
  payment: 'Payment',
  arrival: 'Arrival',
  work: 'Build or craft',
  recruits: 'Recruits',
  letter: 'Letter or answer',
  event: 'Event',
  reminder: 'Reminder'
}
export const ENTRY_STATUS = ['open', 'done', 'missed', 'moved', 'cancelled'] as const
export type EntryStatus = (typeof ENTRY_STATUS)[number]
export const REPEAT_UNITS = ['days', 'weeks', 'months', 'seasons', 'years'] as const

export const ENTRY_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

export const RepeatSchema = z.object({
  every: z.enum(REPEAT_UNITS),
  /** Every n units (default 1). */
  n: z.number().int().min(1).max(1000).default(1),
  /** No occurrences after this day. */
  until: z.number().int().min(1).optional()
})
export type Repeat = z.infer<typeof RepeatSchema>

export const EntrySchema = z.object({
  id: z.string().regex(ENTRY_ID_RE),
  title: z.string().min(1).max(200),
  details: z.string().max(2000).optional(),
  /** Campaign day it falls on (or is due by). Missing: no date yet. */
  day: z.number().int().min(1).optional(),
  /** "on" the day, or "by" the day (a deadline). */
  due: z.enum(['on', 'by']).default('on'),
  /** A rough date, give or take this many days: the reminder starts that much early. */
  about: z.number().int().min(0).max(120).optional(),
  kind: z.enum(ENTRY_KINDS).default('reminder'),
  /** Who or what it is about: NPC card ids, project ids, or a few words. */
  links: z.array(z.string().min(1).max(80)).max(12).optional(),
  repeat: RepeatSchema.optional(),
  /** For a repeating entry: occurrences on or before this day are dealt with. */
  doneThrough: z.number().int().min(0).optional(),
  status: z.enum(ENTRY_STATUS).default('open'),
  /** What happened, when it was closed. */
  outcome: z.string().max(500).optional(),
  closedDay: z.number().int().min(1).optional(),
  by: z.enum(['gm', 'player']).default('gm'),
  /** Only the GM sees it. */
  hidden: z.boolean().optional(),
  createdDay: z.number().int().min(1).optional(),
  /** Where it came from: "old note" (the Downtime calendar), "sweep" (made from the Continuity tab). */
  source: z.string().max(40).optional()
})
export type CalendarEntry = z.infer<typeof EntrySchema>

export const EntriesFileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  entries: z.array(EntrySchema).max(5000).default([])
})
export type EntriesFile = z.infer<typeof EntriesFileSchema>

/** Campaign day n units on from a day (months and years keep the day of the month or year where they can). */
export function addUnits(day: number, unit: Repeat['every'], n: number, c: WorldCalendar): number {
  switch (unit) {
    case 'days':
      return day + n
    case 'weeks':
      return day + n * c.weekdays.length
    case 'years': {
      const { year, dayOfYear } = yearOf(day, c)
      return dayFor(year + n, Math.min(dayOfYear, yearLength(c)), c)
    }
    case 'months': {
      if (!c.months?.length) return day + n * 30
      const { year, dayOfYear } = yearOf(day, c)
      const m = monthAt(c, dayOfYear)!
      // Step over intercalary days: they are no one's month.
      const regular = c.months.map((x, i) => ({ ...x, i })).filter((x) => !x.intercalary)
      let k = regular.findIndex((x) => x.i === m.index)
      if (k < 0) k = 0
      const total = k + n
      const y = year + Math.floor(total / regular.length)
      const target = regular[mod(total, regular.length)]
      return dayFor(y, monthStart(c, target.i) + Math.min(m.day, target.days) - 1, c)
    }
    case 'seasons': {
      const len = yearLength(c)
      const per = c.seasons.length ? len / c.seasons.length : len / 4
      return day + Math.round(n * per)
    }
  }
}

/** The occurrences of an entry from `from` to `to` (inclusive). A one-off entry is its own day. */
export function occurrences(e: CalendarEntry, from: number, to: number, c: WorldCalendar): number[] {
  if (e.day === undefined) return []
  if (!e.repeat) return e.day >= from && e.day <= to ? [e.day] : []
  const out: number[] = []
  let d = e.day
  let k = 0
  const until = Math.min(to, e.repeat.until ?? Number.POSITIVE_INFINITY)
  while (d <= until && k < 5000) {
    if (d >= from) out.push(d)
    k++
    d = addUnits(e.day, e.repeat.every, e.repeat.n * k, c)
  }
  return out
}

/** The next occurrence of a repeating entry not yet dealt with (or the entry's own day). */
export function nextOccurrence(e: CalendarEntry, c: WorldCalendar): number | null {
  if (e.day === undefined) return null
  if (!e.repeat) return e.day
  const after = e.doneThrough ?? 0
  if (e.day > after) return e.day
  const until = e.repeat.until ?? Number.POSITIVE_INFINITY
  let k = 1
  let d = addUnits(e.day, e.repeat.every, e.repeat.n * k, c)
  while (d <= after && k < 100000) {
    k++
    d = addUnits(e.day, e.repeat.every, e.repeat.n * k, c)
  }
  return d <= until ? d : null
}

export interface DueItem {
  entry: CalendarEntry
  /** The day of this occurrence. */
  day: number
  /** overdue: its day is past and it is still open; today: due today (or "about now" for rough dates); soon: within the window. */
  when: 'overdue' | 'today' | 'soon'
}

export interface DueList {
  overdue: DueItem[]
  today: DueItem[]
  soon: DueItem[]
  /** Open entries with no date yet. */
  undated: CalendarEntry[]
}

/** What is due as of `today`: overdue (open, day past), today (or about now), and the next `ahead` days. */
export function dueList(entries: CalendarEntry[], today: number, c: WorldCalendar, ahead = 7): DueList {
  const out: DueList = { overdue: [], today: [], soon: [], undated: [] }
  for (const e of entries) {
    if (e.status !== 'open') continue
    if (e.day === undefined) {
      out.undated.push(e)
      continue
    }
    const next = nextOccurrence(e, c)
    if (next === null) continue
    const about = e.about ?? 0
    if (next < today) out.overdue.push({ entry: e, day: next, when: 'overdue' })
    else if (next === today || (about > 0 && next - about <= today)) out.today.push({ entry: e, day: next, when: 'today' })
    else if (next <= today + ahead) out.soon.push({ entry: e, day: next, when: 'soon' })
    // A repeating entry also shows its later occurrences in the window when it is behind.
    if (e.repeat && next < today) {
      const more = occurrences(e, next + 1, today + ahead, c)
      for (const d of more) {
        if (d < today) continue
        if (d === today) out.today.push({ entry: e, day: d, when: 'today' })
        else out.soon.push({ entry: e, day: d, when: 'soon' })
      }
    }
  }
  const by = (a: DueItem, b: DueItem): number => a.day - b.day || a.entry.title.localeCompare(b.entry.title)
  out.overdue.sort(by)
  out.today.sort(by)
  out.soon.sort(by)
  return out
}

/** Every occurrence on a run of days, for drawing the grid (any status, so finished ones show struck through). */
export function entriesInRange(entries: CalendarEntry[], first: number, last: number, c: WorldCalendar): { entry: CalendarEntry; day: number; done: boolean }[] {
  const out: { entry: CalendarEntry; day: number; done: boolean }[] = []
  for (const e of entries) {
    for (const d of occurrences(e, first, last, c)) {
      const done = e.status !== 'open' || (e.repeat ? d <= (e.doneThrough ?? 0) : false)
      out.push({ entry: e, day: d, done })
    }
  }
  return out.sort((a, b) => a.day - b.day)
}

/** One line for an entry, for the GM ("[e12] by Thursday, 9 Leafturn (day 2814): Kessler's last third due — work; links thekla"). */
export function entryLine(e: CalendarEntry, day: number | null, c: WorldCalendar, opts: { secretTag?: boolean } = {}): string {
  const when = day === null ? 'no date yet' : `${e.due === 'by' ? 'by ' : ''}${e.about ? 'about ' : ''}${worldDate(day, c).label} (day ${day})`
  const bits = [ENTRY_KIND_LABELS[e.kind].toLowerCase()]
  if (e.repeat) bits.push(`repeats every ${e.repeat.n > 1 ? `${e.repeat.n} ` : ''}${e.repeat.n > 1 ? e.repeat.every : e.repeat.every.replace(/s$/, '')}`)
  if (e.links?.length) bits.push(`about ${e.links.join(', ')}`)
  if (e.by === 'player') bits.push('the player added it')
  if (opts.secretTag && e.hidden) bits.push('SECRET')
  return `[${e.id}] ${when}: ${e.title}${e.details ? ` (${e.details.slice(0, 200)})` : ''} — ${bits.join('; ')}`
}

/** The due list as text for the GM. Empty string when nothing is due or coming. */
export function dueText(d: DueList, c: WorldCalendar, opts: { undated?: boolean; secretTag?: boolean } = {}): string {
  const lines: string[] = []
  const section = (title: string, items: DueItem[]): void => {
    if (!items.length) return
    lines.push(title)
    for (const i of items.slice(0, 25)) lines.push(`- ${entryLine(i.entry, i.day, c, opts)}`)
    if (items.length > 25) lines.push(`- …and ${items.length - 25} more (calendar tool).`)
  }
  section('OVERDUE (still open):', d.overdue)
  section('Due today:', d.today)
  section('Coming up:', d.soon)
  if (opts.undated && d.undated.length) {
    lines.push(`No date yet (${d.undated.length}): ${d.undated.slice(0, 15).map((e) => `[${e.id}] ${e.title}`).join('; ')}${d.undated.length > 15 ? '; …' : ''}`)
  }
  return lines.join('\n')
}

/** A fresh id for a new entry ("e1", "e2"...). */
export function nextEntryId(entries: CalendarEntry[]): string {
  let n = 0
  for (const e of entries) {
    const m = /^e(\d+)$/.exec(e.id)
    if (m) n = Math.max(n, Number(m[1]))
  }
  return `e${n + 1}`
}

// ---------------------------------------------------------------- what the window gets

export interface CalendarView {
  /** A campaign is open. */
  open: boolean
  calendar: WorldCalendar
  source: CalendarSource
  /** The world's name when the calendar is the world's. */
  world?: string
  today: number
  time?: string
  date: WorldDate
  /** Every entry the player may see (the GM's secret ones left out). */
  entries: CalendarEntry[]
  /** Overdue, due today and in the next 14 days (the player's view). */
  due: DueList
  /** Downtime projects are shown on the tab (the campaign has Downtime switched on). */
  downtime: boolean
  problems: string[]
}

export const EMPTY_CALENDAR_VIEW: CalendarView = {
  open: false,
  calendar: DEFAULT_CALENDAR,
  source: 'default',
  today: 1,
  date: worldDate(1, DEFAULT_CALENDAR),
  entries: [],
  due: { overdue: [], today: [], soon: [], undated: [] },
  downtime: false,
  problems: []
}

export const EntryInputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  details: z.string().max(2000).optional(),
  day: z.number().int().min(1).optional(),
  due: z.enum(['on', 'by']).optional(),
  about: z.number().int().min(0).max(120).optional(),
  kind: z.enum(ENTRY_KINDS).optional(),
  links: z.array(z.string().min(1).max(80)).max(12).optional(),
  repeat: RepeatSchema.nullable().optional()
})
export type EntryInput = z.infer<typeof EntryInputSchema>

/** What the player can do from the Calendar tab. */
export type CalendarAction =
  | { type: 'add'; entry: EntryInput }
  | { type: 'edit'; id: string; entry: EntryInput }
  | { type: 'remove'; id: string }
  | { type: 'close'; id: string; day?: number; status?: 'done' | 'cancelled'; outcome?: string }
  | { type: 'reopen'; id: string }
  | { type: 'settings'; calendar: WorldCalendar | null }
