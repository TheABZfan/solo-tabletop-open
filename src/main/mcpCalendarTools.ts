import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Guard, ToolResult } from './mcpToolKit'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { downtimeFor, switchesOf } from './downtime'
import { describeProjects, passTime } from './downtimeRun'
import { addEntry, calendarFor, closeEntry, describeCalendarFor, dueAfterDayChange, editEntry, removeEntry, reopenEntry } from './calendar'
import { advanceClock, type TimeOfDay } from '../shared/downtime'
import { WEATHER, type Weather } from '../shared/places'
import { ENTRY_KINDS, REPEAT_UNITS, dayFor, worldDate, type EntryInput } from '../shared/calendar'

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

export interface PassArgs {
  days?: number
  hours?: number
  time?: TimeOfDay
  /** The weather now, or on the day it becomes. */
  weather?: Weather
  reason?: string
}

/**
 * Time passes. With Downtime on, projects move on too; otherwise only the clock moves.
 * Either way the answer ends with what is now due on the calendar.
 */
export async function passTimeCore(t: Table, a: PassArgs): Promise<string> {
  const fromDay = t.campaign.current?.day ?? 1
  const setWeather = async (): Promise<string> => {
    if (!a.weather) return ''
    await t.campaign.update((c) => ({ next: { ...c, weather: { day: c.day ?? 1, is: a.weather! } }, result: null }))
    t.emit('change')
    return ` Weather: ${a.weather}.`
  }
  if (a.weather && !a.days && !a.hours && !a.time) return `No time passes.${await setWeather()}`
  let out: string
  if (switchesOf(t).downtime) out = await passTime(t, await downtimeFor(t), a)
  else {
    const days = a.days ?? 0
    const hours = a.hours ?? 0
    if (!(days >= 0 && days <= 3650 && hours >= 0 && hours <= 24 * 30)) throw new TableError('Pass between 0 and 3650 days (or up to 720 hours).')
    if (!days && !hours && !a.time) throw new TableError('Say how many days or hours pass (or the time of day it becomes).')
    const c = t.campaign.current
    const to = advanceClock({ day: fromDay, ...(c?.time ? { time: c.time as TimeOfDay } : {}) }, { days, hours, time: a.time })
    const cal = await calendarFor(t)
    const span = to.daysPassed ? `${to.daysPassed} day${to.daysPassed === 1 ? '' : 's'} pass` : hours ? `${hours} hour${hours === 1 ? '' : 's'} pass` : 'Time passes'
    out = `${span}${a.reason ? ` (${a.reason})` : ''}. It is now ${worldDate(to.day, cal.calendar).label} (day ${to.day})${to.time ? `, ${to.time}` : ''}.`
    await t.stage.step(
      async () => {
        await t.campaign.update((cur) => ({ next: { ...cur, day: to.day, ...(to.time ? { time: to.time } : {}) }, result: null }))
        return { result: null, log: { kind: 'note', text: out } }
      },
      { map: false }
    )
  }
  out += await setWeather()
  const due = await dueAfterDayChange(t, fromDay)
  return due ? `${out}\n\n${due}` : out
}

/** A day given as a campaign day, or as "days from today", or as year + day of year. */
function dayFrom(t: Table, a: { day?: number; in_days?: number }): number | undefined {
  if (a.day !== undefined && a.in_days !== undefined) throw new TableError('Give day or in_days, not both.')
  if (a.in_days !== undefined) return (t.campaign.current?.day ?? 1) + a.in_days
  return a.day
}

const Repeat = z.object({
  every: z.enum(REPEAT_UNITS),
  n: z.number().int().min(1).max(1000).optional(),
  until: z.number().int().min(1).optional().describe('Campaign day of the last occurrence')
})

/** The calendar and its entries: core tools, in every campaign of every system. */
export function registerCalendarTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'calendar',
    {
      title: 'Calendar',
      description:
        "Today's date in the world's calendar and what is due: OVERDUE entries (still open, day past), due today, the next 14 days, " +
        'entries with no date, and feasts. from/to list every entry on a run of campaign days instead. Projects too, when those optional rules are on. ' +
        'Read it at the start of play and whenever you are unsure what is pending; the app also tells you whenever the day changes.',
      inputSchema: {
        from: z.number().int().min(-100000).optional().describe('First campaign day of a range'),
        to: z.number().int().optional().describe('Last campaign day of a range'),
        ahead: z.number().int().min(1).max(365).optional().describe('Days ahead to list (default 14)'),
        closed: z.boolean().optional().describe('Also show closed entries'),
        date: z.object({ year: z.number().int(), dayOfYear: z.number().int().min(1) }).optional().describe('Which campaign day a world date is (answer only)')
      }
    },
    guard(async (t, a: { from?: number; to?: number; ahead?: number; closed?: boolean; date?: { year: number; dayOfYear: number } }) => {
      const cal = await calendarFor(t)
      const lines = [describeCalendarFor(t, cal, a)]
      if (a.date) {
        const d = dayFor(a.date.year, a.date.dayOfYear, cal.calendar)
        lines.push(`Day ${a.date.dayOfYear} of ${a.date.year} is campaign day ${d}: ${worldDate(d, cal.calendar).label}.`)
      }
      if (switchesOf(t).downtime) lines.push(describeProjects(t, await downtimeFor(t)))
      return text(lines.join('\n'))
    })
  )

  server.registerTool(
    'calendar_entry',
    {
      title: 'Calendar entry',
      description:
        'Put on the calendar anything that must happen on or by a day, so you never forget it: a build or smithy job finishing, recruits ' +
        'arriving, a payment or rent, a letter or answer expected, a deadline someone set, a festival plan. add: title, day (campaign day) or ' +
        'in_days (from today), due "on" or "by", about (rough: give or take that many days), kind, links (card or project ids, or a few words), repeat ' +
        '(every days|weeks|months|seasons|years). hidden: true keeps it from the player (secret plans). update changes fields; close marks it ' +
        'done (a repeating one moves to its next occurrence), missed or cancelled, with outcome; reopen; remove (mistakes only: close real ones). ' +
        "The player sees and can add entries too; theirs are tagged the player's.",
      inputSchema: {
        action: z.enum(['add', 'update', 'close', 'reopen', 'remove']),
        id: z.string().max(64).optional().describe('Entry id (all but add)'),
        title: z.string().max(200).optional(),
        details: z.string().max(2000).optional(),
        day: z.number().int().min(1).optional().describe('Campaign day it falls on or is due by'),
        in_days: z.number().int().min(-36500).max(36500).optional().describe('Or: days from today (negative for a day already past)'),
        due: z.enum(['on', 'by']).optional(),
        about: z.number().int().min(0).max(120).optional().describe('A rough date: give or take this many days'),
        kind: z.enum(ENTRY_KINDS).optional(),
        links: z.array(z.string().min(1).max(80)).max(12).optional(),
        repeat: Repeat.nullable().optional().describe('null stops it repeating'),
        hidden: z.boolean().optional(),
        status: z.enum(['done', 'missed', 'cancelled']).optional().describe('close: how it ended (default done)'),
        outcome: z.string().max(500).optional().describe('close: what happened')
      }
    },
    guard(
      async (
        t,
        a: {
          action: 'add' | 'update' | 'close' | 'reopen' | 'remove'
          id?: string
          title?: string
          details?: string
          day?: number
          in_days?: number
          due?: 'on' | 'by'
          about?: number
          kind?: EntryInput['kind']
          links?: string[]
          repeat?: { every: (typeof REPEAT_UNITS)[number]; n?: number; until?: number } | null
          hidden?: boolean
          status?: 'done' | 'missed' | 'cancelled'
          outcome?: string
        }
      ) => {
        const cal = await calendarFor(t)
        const c = cal.calendar
        const day = dayFrom(t, a)
        const input: Partial<EntryInput> = {
          ...(a.title !== undefined ? { title: a.title } : {}),
          ...(a.details !== undefined ? { details: a.details } : {}),
          ...(day !== undefined ? { day } : {}),
          ...(a.due ? { due: a.due } : {}),
          ...(a.about !== undefined ? { about: a.about } : {}),
          ...(a.kind ? { kind: a.kind } : {}),
          ...(a.links ? { links: a.links } : {}),
          ...(a.repeat !== undefined ? { repeat: a.repeat ? { every: a.repeat.every, n: a.repeat.n ?? 1, ...(a.repeat.until ? { until: a.repeat.until } : {}) } : null } : {})
        }
        const when = (d?: number): string => (d !== undefined ? `${worldDate(d, c).label} (day ${d})` : 'no date yet')
        const need = (): string => {
          if (!a.id) throw new TableError('Give the entry id.')
          return a.id
        }
        switch (a.action) {
          case 'add': {
            if (!a.title) throw new TableError('Give the entry a title.')
            const e = await addEntry(t, cal, { title: a.title, ...input } as EntryInput, 'gm', { ...(a.hidden ? { hidden: true } : {}) })
            return text(`Added [${e.id}] ${e.due === 'by' ? 'by ' : ''}${when(e.day)}${e.hidden ? ' (secret)' : ''}: ${e.title}.`)
          }
          case 'update': {
            const e = await editEntry(cal, need(), input, { ...(a.hidden !== undefined ? { hidden: a.hidden } : {}) })
            return text(`Updated [${e.id}] ${e.due === 'by' ? 'by ' : ''}${when(e.day)}${e.hidden ? ' (secret)' : ''}: ${e.title}.`)
          }
          case 'close': {
            const r = await closeEntry(t, cal, need(), { ...(a.status ? { status: a.status } : {}), ...(a.outcome ? { outcome: a.outcome } : {}), ...(day !== undefined ? { day } : {}) })
            return text(r.text)
          }
          case 'reopen': {
            const e = await reopenEntry(cal, need())
            return text(`Reopened [${e.id}] ${e.title}.`)
          }
          case 'remove': {
            const e = await removeEntry(cal, need())
            return text(`Removed [${e.id}] ${e.title}.`)
          }
        }
      }
    )
  )

  server.registerTool(
    'pass_time',
    {
      title: 'Pass time',
      description:
        'Move the clock on (only you do this). Use it for rests, waiting, work and time off; travel on a region map uses travel instead. ' +
        'With the optional project rules on, active projects get a day of work per day and holdings settle each season. ' +
        'weather sets the sky for the day (alone, no time passes): scene cards outdoors show it. ' +
        'The answer ends with what is now due or overdue on the calendar: deal with it.',
      inputSchema: {
        days: z.number().int().min(0).max(3650).optional().describe('Whole days that pass'),
        hours: z.number().int().min(0).max(720).optional().describe('Hours that pass (from the current time of day)'),
        time: z.enum(['dawn', 'day', 'dusk', 'night']).optional().describe('Time of day at the end'),
        weather: z.enum(WEATHER).optional().describe('The weather now; it lasts until the day changes or you set another'),
        reason: z.string().max(200).optional().describe('What the time is spent on, for the log')
      }
    },
    guard(async (t, a: PassArgs) => text(await passTimeCore(t, a)))
  )
}
