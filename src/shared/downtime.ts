/**
 * The optional rules module Downtime (calendar and projects).
 * File formats, calendar arithmetic, presets and the views the window gets. No Node, no DOM.
 */
import { z } from 'zod'
import { CalcError, evalNode, parseCalc } from './calc'

// ---------------------------------------------------------------- the switches

/** The optional modules, in the order their GM texts are added to AGENTS.md. */
export const MODULES = ['downtime'] as const
export type ModuleName = (typeof MODULES)[number]

export interface ModuleSwitches {
  downtime: boolean
}

/** What is really on. */
export function moduleSwitches(options: Record<string, unknown> | null | undefined): ModuleSwitches {
  return { downtime: options?.downtime === true }
}

/** The modules that are on, in order. */
export function activeModules(options: Record<string, unknown> | null | undefined): ModuleName[] {
  const s = moduleSwitches(options)
  return MODULES.filter((m) => s[m])
}

// ---------------------------------------------------------------- calendar

export const WEEK_DAYS = 7
export const SEASON_DAYS = 90
export const YEAR_DAYS = SEASON_DAYS * 4

const Name = z.string().min(1).max(40)

export const DayMarkSchema = z.object({
  day: z.number().int().min(1),
  text: z.string().min(1).max(200),
  by: z.enum(['gm', 'player']).default('gm'),
  /** Only the GM sees it. */
  hidden: z.boolean().optional()
})
export type DayMark = z.infer<typeof DayMarkSchema>

export const CalendarSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  /** Names for the four seasons, first season of the year first. */
  seasonNames: z.array(Name).max(4).optional(),
  /** Month names; the 360-day year is split evenly between them. */
  monthNames: z.array(Name).max(24).optional(),
  weekdayNames: z.array(Name).max(7).optional(),
  /** The year that day 1 falls in (default 1), and what years are called ("AV"). */
  startYear: z.number().int().min(-100000).max(100000).optional(),
  yearSuffix: z.string().max(20).optional(),
  marks: z.array(DayMarkSchema).max(2000).default([])
})
export type Calendar = z.infer<typeof CalendarSchema>
export const EMPTY_CALENDAR: Calendar = { schemaVersion: 1, marks: [] }

export interface DateInfo {
  day: number
  week: number
  weekday: number
  weekdayName?: string
  /** 0-3 within the year. */
  season: number
  seasonName: string
  dayOfSeason: number
  year: number
  month?: { index: number; name: string; day: number }
  /** "Day 143 · Week 21 · Summer, day 53 · Year 1". */
  label: string
}

/** Which season (counted from day 1, 0 = the first) a day falls in. */
export function seasonIndex(day: number): number {
  return Math.floor((Math.max(1, day) - 1) / SEASON_DAYS)
}

export type CalendarNames = Pick<Calendar, 'seasonNames' | 'monthNames' | 'weekdayNames' | 'startYear' | 'yearSuffix'>

export function dateInfo(day: number, cal: CalendarNames = EMPTY_CALENDAR): DateInfo {
  const d = Math.max(1, Math.floor(day))
  const week = Math.floor((d - 1) / WEEK_DAYS) + 1
  const weekday = ((d - 1) % WEEK_DAYS) + 1
  const sIdx = seasonIndex(d)
  const season = sIdx % 4
  const seasonName = cal.seasonNames?.[season] ?? `Season ${season + 1}`
  const dayOfSeason = ((d - 1) % SEASON_DAYS) + 1
  const year = (cal.startYear ?? 1) + Math.floor((d - 1) / YEAR_DAYS)
  let month: DateInfo['month']
  const names = cal.monthNames ?? []
  if (names.length) {
    const len = Math.floor(YEAR_DAYS / names.length)
    const inYear = (d - 1) % YEAR_DAYS
    const index = Math.min(names.length - 1, Math.floor(inYear / len))
    month = { index, name: names[index], day: inYear - index * len + 1 }
  }
  const weekdayName = cal.weekdayNames?.[weekday - 1]
  const yearText = `Year ${year}${cal.yearSuffix ? ` ${cal.yearSuffix}` : ''}`
  const parts = [`Day ${d}`, weekdayName ? `${weekdayName}, week ${week}` : `Week ${week}`, month ? `${month.day} ${month.name}` : `${seasonName}, day ${dayOfSeason}`]
  if (month) parts.push(seasonName)
  parts.push(yearText)
  return { day: d, week, weekday, ...(weekdayName ? { weekdayName } : {}), season, seasonName, dayOfSeason, year, ...(month ? { month } : {}), label: parts.join(' · ') }
}

export const TIME_HOURS = { dawn: 6, day: 12, dusk: 18, night: 22 } as const
export type TimeOfDay = keyof typeof TIME_HOURS

/** Time of day for an hour (0-23). */
export function timeAt(hour: number): TimeOfDay {
  const h = ((hour % 24) + 24) % 24
  if (h >= 5 && h < 8) return 'dawn'
  if (h >= 8 && h < 17) return 'day'
  if (h >= 17 && h < 20) return 'dusk'
  return 'night'
}

/** Move the clock on: whole days, or hours from the current time of day. */
export function advanceClock(from: { day: number; time?: TimeOfDay }, by: { days?: number; hours?: number; time?: TimeOfDay }): { day: number; time?: TimeOfDay; daysPassed: number } {
  let day = from.day
  let time = from.time
  const days = Math.max(0, Math.floor(by.days ?? 0))
  day += days
  if (by.hours && by.hours > 0) {
    const start = TIME_HOURS[time ?? 'day'] + Math.round(by.hours)
    day += Math.floor(start / 24)
    time = timeAt(start)
  }
  if (by.time) time = by.time
  return { day, ...(time ? { time } : {}), daysPassed: day - from.day }
}

// ---------------------------------------------------------------- downtime projects

export const PROJECT_KINDS = ['craft', 'train', 'research', 'work', 'build', 'recruit', 'carouse', 'other'] as const
export const PROJECT_STATUS = ['planned', 'active', 'paused', 'done', 'failed', 'cancelled'] as const
export const RESULT_TYPES = ['none', 'item', 'proficiency', 'language', 'gold', 'feature', 'note'] as const
export type ProjectStatus = (typeof PROJECT_STATUS)[number]

export const ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

export const ProjectResultSchema = z.object({
  type: z.enum(RESULT_TYPES).default('none'),
  /** Item, proficiency, language or feature name. */
  name: z.string().max(80).optional(),
  qty: z.number().int().min(1).max(10000).optional(),
  /** gp, for type gold. */
  gold: z.number().min(0).max(10_000_000).optional(),
  /** Item notes, feature text, or what the note says. */
  text: z.string().max(2000).optional()
})
export type ProjectResult = z.infer<typeof ProjectResultSchema>

export const ProjectSchema = z.object({
  id: z.string().regex(ID_RE, 'Use lower-case letters, digits, - and _'),
  title: z.string().min(1).max(120),
  /** Sheet id of whoever does the work. */
  who: z.string().min(1).max(64),
  kind: z.enum(PROJECT_KINDS).default('other'),
  preset: z.string().max(64).optional(),
  status: z.enum(PROJECT_STATUS).default('active'),
  daysNeeded: z.number().int().min(1).max(100000),
  daysDone: z.number().int().min(0).default(0),
  /** Total cost in gp, paid a little each day of work. */
  cost: z.number().min(0).max(10_000_000).default(0),
  spent: z.number().min(0).default(0),
  /** Who pays: the worker's sheet, or nobody. */
  pay: z.enum(['sheet', 'none']).default('sheet'),
  tools: z.string().max(120).optional(),
  where: z.string().max(120).optional(),
  /** Rules reference, e.g. "SRD: Crafting Nonmagical Items". */
  rules: z.string().max(200).optional(),
  result: ProjectResultSchema.default({ type: 'none' }),
  startedDay: z.number().int().min(1).optional(),
  finishedDay: z.number().int().min(1).optional(),
  /** Why it stopped (not enough coin…). */
  pausedReason: z.string().max(300).optional(),
  notes: z.string().max(4000).optional(),
  /** Who started it. The player may pause, resume and cancel their own PC's projects. */
  by: z.enum(['gm', 'player']).default('gm'),
  /** Never shown in the window. */
  gmNotes: z.string().max(4000).optional()
})
export type Project = z.infer<typeof ProjectSchema>

export const ProjectsFileSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  projects: z.array(ProjectSchema).max(1000).default([])
})
export type ProjectsFile = z.infer<typeof ProjectsFileSchema>

// ---------------------------------------------------------------- presets (systems/<id>/downtime.json)

export const PresetSchema = z.object({
  id: z.string().regex(ID_RE),
  name: z.string().min(1).max(80),
  kind: z.enum(PROJECT_KINDS),
  /** Our own words. */
  summary: z.string().max(600),
  rules: z.string().max(200),
  needs: z.string().max(200).optional(),
  /** What the worker types in: a price, a spell level, a rarity… */
  input: z
    .object({
      key: z.string().regex(/^[a-z_]+$/),
      label: z.string().max(60),
      choices: z.array(z.object({ value: z.string(), label: z.string(), days: z.number().int().min(1), cost: z.number().min(0) })).optional()
    })
    .optional(),
  /** A number or a formula of the input ("ceil(price / 10)"). */
  days: z.union([z.number().int().min(1), z.string().max(120)]).optional(),
  cost: z.union([z.number().min(0), z.string().max(120)]).optional(),
  /** Days are given in workweeks of this many days. */
  result: z.enum(RESULT_TYPES).default('none'),
  /** Default name for the result, with {input} filled in. */
  resultName: z.string().max(80).optional()
})
export type Preset = z.infer<typeof PresetSchema>

export const PresetsFileSchema = z.object({
  schemaVersion: z.literal(1),
  workweek: z.number().int().min(1).max(7).default(5),
  attribution: z.string().optional(),
  presets: z.array(PresetSchema)
})
export type PresetsFile = z.infer<typeof PresetsFileSchema>

export class PresetError extends Error {}

/** Days and gp for a preset with its input (a price in gp, a level, a rarity…). */
export function presetNumbers(p: Preset, input?: string | number): { days: number; cost: number; label?: string } {
  if (p.input?.choices) {
    const v = String(input ?? '').trim().toLowerCase()
    const c = p.input.choices.find((x) => x.value.toLowerCase() === v || x.label.toLowerCase() === v)
    if (!c) throw new PresetError(`${p.name}: pick ${p.input.label}: ${p.input.choices.map((x) => x.value).join(', ')}.`)
    return { days: c.days, cost: c.cost, label: c.label }
  }
  const n = input === undefined || input === '' ? NaN : Number(input)
  const val = (f: number | string | undefined, fallback: number): number => {
    if (f === undefined) return fallback
    if (typeof f === 'number') return f
    if (p.input && !Number.isFinite(n)) throw new PresetError(`${p.name} needs ${p.input.label}.`)
    try {
      return evalNode(parseCalc(f), (name) => {
        if (p.input && name === p.input.key) return n
        throw new CalcError(`unknown name ${name}`)
      })
    } catch (err) {
      throw new PresetError(`${p.name}: ${(err as Error).message}`)
    }
  }
  const days = Math.max(1, Math.ceil(val(p.days, 1)))
  const cost = Math.max(0, Math.round(val(p.cost, 0) * 100) / 100)
  return { days, cost }
}

// ---------------------------------------------------------------- what the window gets

export interface ProjectView {
  id: string
  title: string
  who: string
  whoName: string
  kind: Project['kind']
  status: ProjectStatus
  daysNeeded: number
  daysDone: number
  cost: number
  spent: number
  tools?: string
  where?: string
  rules?: string
  result: ProjectResult
  startedDay?: number
  finishedDay?: number
  pausedReason?: string
  notes?: string
  /** The player may pause, resume and cancel it (their own PC's project). */
  mine: boolean
}

export interface DowntimeView {
  switches: ModuleSwitches
  day: number
  time?: string
  date: DateInfo
  /** Upcoming and recent marked days (hidden ones left out). */
  marks: DayMark[]
  calendar: CalendarNames
  projects: ProjectView[]
  presets: { id: string; name: string; kind: string; summary: string; rules: string; needs?: string; input?: { key: string; label: string; choices?: { value: string; label: string }[] } }[]
  workweek: number
  /** The PC's sheet id, if there is one. */
  pc: string | null
  problems: string[]
}

export const EMPTY_DOWNTIME_VIEW: DowntimeView = {
  switches: { downtime: false },
  day: 1,
  date: dateInfo(1),
  marks: [],
  calendar: {},
  projects: [],
  presets: [],
  workweek: 5,
  pc: null,
  problems: []
}

/** The player's actions on the Calendar tab's Downtime section. */
export type DowntimeAction =
  | { type: 'ask'; days: number; text: string }
  | { type: 'start'; preset: string; input?: string; title?: string; days?: number; cost?: number; resultName?: string }
  | { type: 'pause' | 'resume' | 'cancel'; id: string }
  | { type: 'mark'; day: number; text: string }
  | { type: 'unmark'; day: number; text: string }
