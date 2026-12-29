import { ipcMain } from 'electron'
import type { Table } from '../table'
import { TableError } from '../jsonStore'
import { switchesOf } from '../downtime'
import { calendarFor, calendarView, closeCalendar, playerCalendar, type CampaignCalendar } from '../calendar'
import { EMPTY_CALENDAR_VIEW, type CalendarAction, type CalendarView } from '../../shared/calendar'
import type { IpcContext } from './context'

/** The Calendar tab's view (every campaign has one). */
export async function currentCalendarView(table: Table | null): Promise<CalendarView> {
  if (!table) return EMPTY_CALENDAR_VIEW
  return calendarView(table, await calendarFor(table), switchesOf(table).downtime)
}

/**
 * Follow one open campaign's calendar: its entries, its own settings and its world's calendar.json, and the day
 * moving on (campaign.json). Sends the window a fresh view on every change. Returns a function that stops it.
 */
export function attachCalendar(table: Table, send: (v: CalendarView) => void): () => Promise<void> {
  let timer: NodeJS.Timeout | null = null
  let closed = false
  let cal: CampaignCalendar | null = null
  let worldFile: string | null = null
  const push = (): void => {
    if (timer || closed) return
    timer = setTimeout(() => {
      timer = null
      if (closed) return
      void currentCalendarView(table)
        .then((v) => !closed && send(v))
        .catch((err) => console.error('calendar view', err))
    }, 30)
  }
  void (async () => {
    const c = await calendarFor(table)
    if (closed) return
    cal = c
    worldFile = c.worldFile
    c.on('change', push)
    await c.watch()
    push()
  })().catch((err) => console.error('calendar', err))
  table.campaign.on('change', () => {
    // A world linked or changed: read its calendar.
    if (cal && cal.worldFile !== worldFile) {
      worldFile = cal.worldFile
      void cal.worldChanged().catch((err) => console.error('calendar world', err))
    }
    push()
  })
  return async () => {
    closed = true
    if (timer) clearTimeout(timer)
    await closeCalendar(table)
  }
}

export function registerCalendarIpc(ctx: IpcContext): void {
  ipcMain.handle('calendar:get', () => currentCalendarView(ctx.table()))
  ipcMain.handle('calendar:act', async (_e, action: CalendarAction) => {
    const table = ctx.table()
    if (!table) return { ok: false, error: 'No campaign is open.' }
    try {
      const message = await playerCalendar(table, await calendarFor(table), action)
      return { ok: true, message }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      if (err && typeof err === 'object' && 'issues' in err) return { ok: false, error: 'That calendar has problems: check the numbers.' }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  })
}
