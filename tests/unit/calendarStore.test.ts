import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign } from './helpers'
import { CalendarHints, calendarFor, calendarView, closeCalendar, playerCalendar } from '../../src/main/calendar'
import { closeDowntime } from '../../src/main/downtime'

let dir: string
let worldDir: string
let cleanup: () => Promise<void>
let table: Table
let mcp: RunningMcpServer
let client: Client | null = null

async function setCampaign(patch: Record<string, unknown>): Promise<void> {
  const file = path.join(dir, 'campaign.json')
  const c = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>
  await writeFile(file, JSON.stringify({ ...c, ...patch }, null, 2))
  await table.campaign.load()
}

async function call(name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> {
  if (!client) {
    client = new Client({ name: 'test', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  }
  const r = await client.callTool({ name, arguments: args })
  const content = r.content as { type: string; text?: string }[]
  return { text: content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), isError: !!r.isError }
}

async function open(world: string | null): Promise<void> {
  table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, worldRoot: () => world })
  mcp = await startMcpServer({ table: () => table })
}

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  worldDir = path.join(path.dirname(dir), 'Worlds', 'Vaskar')
  await mkdir(worldDir, { recursive: true })
  await copyFile(path.join(__dirname, 'fixtures', 'calendars', 'vaskar.json'), path.join(worldDir, 'calendar.json'))
})

afterEach(async () => {
  await client?.close()
  client = null
  await mcp.close()
  await closeCalendar(table)
  await closeDowntime(table)
  await table.close()
  await cleanup()
})

describe('the campaign calendar', () => {
  it("reads the world's calendar, and the campaign's own over it", async () => {
    await open(worldDir)
    await setCampaign({ day: 30, world: 'Vaskar' })
    const cal = await calendarFor(table)
    expect(cal.resolved().source).toBe('world')
    const v = calendarView(table, cal, false)
    expect(v.date.label).toBe('Quietday, 30 Leafturn 611 AC')
    expect(v.date.feasts).toContain('Lantern Night')
    const real = JSON.parse(await readFile(path.join(__dirname, 'fixtures', 'calendars', 'real-months.json'), 'utf8'))
    expect(await playerCalendar(table, cal, { type: 'settings', calendar: real })).toBe('Calendar saved.')
    expect(cal.resolved().source).toBe('campaign')
    expect(calendarView(table, cal, false).date.short).toBe('28 November 611 AC')
    // The pictures' moon goes by the same calendar.
    expect(table.moon()).toBeCloseTo(27 / 30)
    await playerCalendar(table, cal, { type: 'settings', calendar: null })
    expect(table.moon()).toBeCloseTo(29 / 30)
    expect(cal.resolved().source).toBe('world')
  })

  it('uses a plain calendar without a world, and keeps old Downtime names', async () => {
    await mkdir(path.join(dir, 'downtime'), { recursive: true })
    await writeFile(path.join(dir, 'downtime', 'calendar.json'), JSON.stringify({ weekdayNames: ['Moonday', 'Tyrsday'], marks: [] }))
    await open(null)
    const cal = await calendarFor(table)
    expect(cal.resolved().source).toBe('campaign')
    expect(calendarView(table, cal, false).date.weekdayName).toBe('Moonday')
  })

  it('moves the old marked days over once (past ones done) and never writes for a campaign without them', async () => {
    await mkdir(path.join(dir, 'downtime'), { recursive: true })
    await writeFile(
      path.join(dir, 'downtime', 'calendar.json'),
      JSON.stringify({ marks: [{ day: 1, text: 'Old fair', by: 'gm' }, { day: 9, text: 'Rent due', by: 'player' }, { day: 12, text: 'Spy reports', by: 'gm', hidden: true }] })
    )
    await open(null)
    await setCampaign({ day: 5 })
    const cal = await calendarFor(table)
    const e = cal.list()
    expect(e.map((x) => [x.title, x.status, x.by, !!x.hidden])).toEqual([
      ['Old fair', 'done', 'gm', false],
      ['Rent due', 'open', 'player', false],
      ['Spy reports', 'open', 'gm', true]
    ])
    // The window never sees the secret one.
    expect(calendarView(table, cal, false).entries.map((x) => x.title)).toEqual(['Old fair', 'Rent due'])
  })

  it('writes nothing for a campaign that has no calendar entries', async () => {
    await open(null)
    await calendarFor(table)
    await expect(readFile(path.join(dir, 'calendar', 'entries.json'), 'utf8')).rejects.toThrow()
  })
})

describe('the GM calendar tools', () => {
  it('adds, lists, closes (repeating moves on) and reports what is due when time passes', async () => {
    await open(worldDir)
    await setCampaign({ day: 1, world: 'Vaskar' })
    const add = await call('calendar_entry', { action: 'add', title: 'Longsword ready at Hesk the smith', in_days: 3, due: 'by', kind: 'work', links: ['hesk'] })
    expect(add.isError).toBe(false)
    expect(add.text).toMatch(/Added \[e1\] by Mootday, 4 Leafturn 611 AC \(day 4\)/)
    await call('calendar_entry', { action: 'add', title: 'Pay the barge crew', day: 2, kind: 'payment', repeat: { every: 'weeks' } })
    await call('calendar_entry', { action: 'add', title: 'Assassin moves', day: 6, hidden: true })
    await call('calendar_entry', { action: 'add', title: 'Find a cooper' })
    const cal1 = await call('calendar')
    expect(cal1.text).toContain('Today is Kingsday, 1 Leafturn 611 AC (day 1)')
    expect(cal1.text).toContain('Coming up:')
    expect(cal1.text).toContain('SECRET')
    expect(cal1.text).toContain('No date yet (1): [e4] Find a cooper')
    expect(cal1.text).toContain('Lantern Night on')

    const passed = await call('pass_time', { days: 5, reason: 'waiting on the river' })
    expect(passed.isError).toBe(false)
    expect(passed.text).toMatch(/5 days pass \(waiting on the river\)\. It is now Quietday, 6 Leafturn 611 AC \(day 6\)/)
    expect(passed.text).toContain('OVERDUE (still open):')
    expect(passed.text).toMatch(/\[e2\].*Pay the barge crew/)
    expect(passed.text).toMatch(/\[e1\] by Mootday, 4 Leafturn/)
    expect(passed.text).toMatch(/Due today:\n- \[e3\]/)
    expect(table.campaign.current!.day).toBe(6)

    const tick = await call('calendar_entry', { action: 'close', id: 'e2' })
    expect(tick.text).toMatch(/Ticked "Pay the barge crew" for 2 Leafturn 611 AC\. Next: Worksday, 8 Leafturn 611 AC \(day 8\)/)
    const done = await call('calendar_entry', { action: 'close', id: 'e1', outcome: 'Hesk delivered it a day late' })
    expect(done.text).toBe('"Longsword ready at Hesk the smith" is done.')
    const bad = await call('calendar_entry', { action: 'close', id: 'nope' })
    expect(bad.isError).toBe(true)
    expect(bad.text).toMatch(/no calendar entry "nope"/)
    // The same day again: nothing new to report.
    // Weather alone takes no time.
    const day = table.campaign.current!.day
    expect((await call('pass_time', { weather: 'snow' })).text).toContain('No time passes. Weather: snow.')
    expect(table.campaign.current).toMatchObject({ day, weather: { day, is: 'snow' } })
    const again = await call('pass_time', { hours: 2 })
    expect(again.text).not.toContain('Calendar:')
  })

  it('pass_time works in a 2e campaign too', async () => {
    await open(null)
    await setCampaign({ system: 'pf2e-remaster', day: 3 })
    const r = await call('pass_time', { days: 1 })
    expect(r.isError).toBe(false)
    expect(table.campaign.current!.day).toBe(4)
  })
})

describe('telling the GM', () => {
  it('gives the full list once per conversation, then only when the day moves on', async () => {
    await open(worldDir)
    await setCampaign({ day: 10, world: 'Vaskar' })
    const cal = await calendarFor(table)
    const hints = new CalendarHints()
    const first = hints.forPrompt(table, cal, 's1')
    expect(first).toContain('Nothing on the calendar is due or coming')
    expect(hints.forPrompt(table, cal, 's1')).toBeNull()
    await playerCalendar(table, cal, { type: 'add', entry: { title: 'Meet Tara at the lock', day: 12 } })
    await setCampaign({ day: 12 })
    const moved = hints.forPrompt(table, cal, 's1')
    expect(moved).toMatch(/^The day has moved on\. Calendar: Today is/)
    expect(moved).toContain('Due today:')
    expect(moved).toContain('the player added it')
    expect(hints.forPrompt(table, cal, 's1')).toBeNull()
    // A new conversation gets the full list.
    expect(hints.forPrompt(table, cal, 's2')).toContain('Meet Tara at the lock')
  })

  it("lets the player change only their own entries, and tick anyone's", async () => {
    await open(null)
    const cal = await calendarFor(table)
    await call('calendar_entry', { action: 'add', title: 'Council vote', day: 5 })
    await expect(playerCalendar(table, cal, { type: 'edit', id: 'e1', entry: { title: 'Mine now' } })).rejects.toThrow(/GM's/)
    await expect(playerCalendar(table, cal, { type: 'remove', id: 'e1' })).rejects.toThrow(/GM's/)
    expect(await playerCalendar(table, cal, { type: 'close', id: 'e1', status: 'done' })).toMatch(/is done/)
    await call('calendar_entry', { action: 'add', title: 'Secret', day: 5, hidden: true })
    await expect(playerCalendar(table, cal, { type: 'close', id: 'e2' })).rejects.toThrow(/gone/)
  })
})
