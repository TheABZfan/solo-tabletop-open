import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  DEFAULT_CALENDAR,
  EntrySchema,
  WorldCalendarSchema,
  addUnits,
  dayFor,
  dueList,
  dueText,
  entriesInRange,
  nextEntryId,
  nextOccurrence,
  pageFor,
  stepPage,
  worldDate,
  type CalendarEntry,
  type WorldCalendar,
  moonOn,
  moonWords
} from '../../src/shared/calendar'

const load = (name: string): WorldCalendar =>
  WorldCalendarSchema.parse(JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'calendars', name), 'utf8')))
const eastmere = load('eastmere.json')
const vaskar = load('vaskar.json')
const real = load('real-months.json')

const entry = (e: Partial<CalendarEntry> & { id: string; title: string }): CalendarEntry => EntrySchema.parse(e)

describe('world calendars', () => {
  it('reads Eastmere dates the way the lore gives them (and 4 more)', () => {
    // reads Eastmere dates the way the lore gives them
    {
      const fd = worldDate(1591, eastmere)
      expect(fd.year).toBe(317)
      expect(fd.dayOfYear).toBe(1)
      expect(fd.feasts).toContain('Midwinter (first dawn)')
      expect(worldDate(1226, eastmere).dayOfYear).toBe(1) // first dawn of 316
      expect(worldDate(1226, eastmere).year).toBe(316)
      expect(worldDate(1067, eastmere).weekdayName).toBe('Monday')
      expect(worldDate(1070, eastmere).weekdayName).toBe('Thursday')
      expect(worldDate(1661, eastmere).weekdayName).toBe('Sunday')
      expect(worldDate(1661, eastmere).season?.name).toBe('Winter')
      expect(worldDate(1, eastmere).weekdayName).toBe('Saturday')
      expect(worldDate(1, eastmere).year).toBe(312)
      expect(worldDate(1, eastmere).season?.name).toBe('Summer') // "late summer of 312 AS"
      expect(worldDate(2321, eastmere).dayOfYear).toBe(1) // first dawn of 319
      expect(worldDate(2321, eastmere).weekdayName).toBe('Tuesday')
      const now = worldDate(2810, eastmere)
      expect(now.year).toBe(320)
      expect(now.season?.name).toBe('Spring')
      expect(now.label).toMatch(/^\w+day, spring day \d+, 320 AS$/)
      expect(worldDate(1591 + 39, eastmere).feasts).toContain('Candlemas')
    }

    // reads Vaskar months, weekdays and Spare Days
    {
      const d1 = worldDate(1, vaskar)
      expect(d1.label).toBe('Kingsday, 1 Leafturn 611 AC')
      expect(worldDate(30, vaskar).feasts).toContain('Lantern Night')
      expect(worldDate(7, vaskar).weekdayName).toBe('Kingsday')
      // Leafturn, Fogmonth, Deepwinter = 90 days; then 5 Spare Days; then Firstfrost 612.
      const crown = worldDate(91, vaskar)
      expect(crown.label).toBe(`${crown.weekdayName}, Spare Day 1, 611 AC`)
      expect(worldDate(95, vaskar).short).toBe('Spare Day 5, 611 AC')
      expect(worldDate(96, vaskar).short).toBe('1 Firstfrost 612 AC')
      expect(dayFor(612, 1, vaskar)).toBe(96)
    }

    // the moon is new as a month begins and full in its middle; Spare Days wane on with the month before; three moons to a season without months
    {
      expect([1, 8, 16, 24, 31].map((d) => moonWords(moonOn(d, vaskar)))).toEqual(['new moon', 'waxing half moon', 'full moon', 'waning half moon', 'new moon'])
      expect(moonOn(95, vaskar)).toBeGreaterThan(moonOn(90, vaskar))
      expect(moonOn(96, vaskar)).toBe(0)
      const spring = dayFor(320, 92, eastmere)
      expect(moonOn(spring, eastmere)).toBe(0)
      const news = Array.from({ length: 365 }, (_, i) => moonOn(spring + i, eastmere)).filter((p, i, all) => i && p < all[i - 1]).length
      expect(news).toBe(11)
    }

    // reads the PF2e campaign real-world months (Oct 31, 611 AC was a Sunday)
    expect(worldDate(2, real).label).toBe('Sunday, 31 October 611 AC')
    expect(worldDate(1, real).feasts).toContain('Lantern Night')
    expect(worldDate(-4, real).label).toBe('Monday, 25 October 611 AC')
    expect(worldDate(63, real).short).toBe('31 December 611 AC')
    expect(worldDate(64, real).short).toBe('1 January 612 AC')

    // pages by month, by season, or in blocks
    {
      const p = pageFor(5, vaskar)
      expect(p).toEqual({ title: 'Leafturn 611 AC', first: 1, last: 30 })
      expect(stepPage(p, 1, vaskar).title).toBe('Fogmonth 611 AC')
      expect(stepPage(stepPage(stepPage(p, 1, vaskar), 1, vaskar), 1, vaskar)).toEqual({ title: 'Spare Days 611 AC', first: 91, last: 95 })
      const s = pageFor(2810, eastmere)
      expect(s.title).toBe('Spring 320 AS')
      expect(worldDate(s.first, eastmere).season).toMatchObject({ name: 'Spring', day: 1 })
      expect(stepPage(s, -1, eastmere).title).toBe('Winter 320 AS')
      // A day in the Summer that began in 312 (before the campaign).
      expect(pageFor(1, eastmere).title).toBe('Summer 312 AS')
      expect(pageFor(1, DEFAULT_CALENDAR)).toEqual({ title: 'Month 1 1', first: 1, last: 30 })
    }

    // refuses a calendar it cannot read
    expect(WorldCalendarSchema.safeParse({ weekdays: ['A'], anchor: { day: 1, year: 1 } }).success).toBe(false)
    expect(WorldCalendarSchema.safeParse({ yearDays: 10, weekdays: ['A'], anchor: { day: 1, year: 1, weekday: 3 } }).success).toBe(false)
    expect(
      WorldCalendarSchema.safeParse({ months: [{ name: 'A', days: 10 }], weekdays: ['A'], feasts: [{ name: 'X', month: 'B', day: 1 }], anchor: { day: 1, year: 1 } }).success
    ).toBe(false)
  })
})

describe('calendar entries', () => {
  it('steps months over Spare Days and keeps the day of the month (and 3 more)', () => {
    // steps months over Spare Days and keeps the day of the month
    expect(addUnits(15, 'months', 1, vaskar)).toBe(45) // 15 Leafturn -> 15 Fogmonth
    expect(addUnits(75, 'months', 1, vaskar)).toBe(110) // 15 Deepwinter -> 15 Firstfrost 612
    expect(worldDate(addUnits(75, 'months', 1, vaskar), vaskar).short).toBe('15 Firstfrost 612 AC')
    expect(addUnits(2810, 'years', 1, eastmere)).toBe(3175)
    expect(addUnits(2810, 'weeks', 2, vaskar)).toBe(2822)

    // lists overdue, today, about-now, soon and undated
    {
      const entries = [
        entry({ id: 'e1', title: 'Smithy order ready', day: 2805, due: 'by', kind: 'work' }),
        entry({ id: 'e2', title: 'Recruits arrive', day: 2810, kind: 'recruits' }),
        entry({ id: 'e3', title: 'Letter from the Abbess', day: 2814, about: 5, kind: 'letter' }),
        entry({ id: 'e4', title: 'Builders finish the hall', day: 2815, kind: 'work' }),
        entry({ id: 'e5', title: 'Far off', day: 2900 }),
        entry({ id: 'e6', title: 'Pay the masons', day: 2790, repeat: { every: 'weeks', n: 1 }, doneThrough: 2797, kind: 'payment' }),
        entry({ id: 'e7', title: 'Find a cooper' }),
        entry({ id: 'e8', title: 'Done already', day: 2800, status: 'done' })
      ]
      const d = dueList(entries, 2810, eastmere)
      expect(d.overdue.map((i) => [i.entry.id, i.day])).toEqual([['e6', 2804], ['e1', 2805]])
      expect(d.today.map((i) => i.entry.id)).toEqual(['e2', 'e3'])
      expect(d.soon.map((i) => [i.entry.id, i.day])).toEqual([['e6', 2811], ['e4', 2815]])
      expect(d.undated.map((e) => e.id)).toEqual(['e7'])
      const text = dueText(d, eastmere, { undated: true })
      expect(text).toContain('OVERDUE (still open):')
      expect(text).toContain('[e1] by ')
      expect(text).toContain('No date yet (1): [e7] Find a cooper')
      expect(dueText(dueList([], 2810, eastmere), eastmere)).toBe('')
    }

    // finds the next occurrence of a repeating entry and stops at until
    {
      const e = entry({ id: 'r', title: 'Rent', day: 10, repeat: { every: 'days', n: 10, until: 40 }, doneThrough: 30 })
      expect(nextOccurrence(e, vaskar)).toBe(40)
      expect(nextOccurrence({ ...e, doneThrough: 40 }, vaskar)).toBeNull()
      const grid = entriesInRange([e], 1, 50, vaskar)
      expect(grid.map((g) => [g.day, g.done])).toEqual([[10, true], [20, true], [30, true], [40, false]])
    }

    // gives fresh ids
    expect(nextEntryId([])).toBe('e1')
    expect(nextEntryId([entry({ id: 'e9', title: 'x' }), entry({ id: 'old-1', title: 'y' })])).toBe('e10')
  })
})
