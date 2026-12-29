import { ipcMain } from 'electron'
import type { Table } from '../table'
import { TableError } from '../jsonStore'
import { closeDowntime, downtimeFor, switchesOf, type Downtime } from '../downtime'
import { downtimeView } from '../downtimeRun'
import { playerDowntime } from '../downtimePlayer'
import { EMPTY_DOWNTIME_VIEW, type DowntimeView } from '../../shared/downtime'
import type { IpcContext } from './context'

/** The window's view of the optional modules (empty, with both switches off, when they are off). */
export async function currentDowntimeView(table: Table | null): Promise<DowntimeView> {
  if (!table) return EMPTY_DOWNTIME_VIEW
  const sw = switchesOf(table)
  if (!sw.downtime) return { ...EMPTY_DOWNTIME_VIEW, switches: sw }
  return downtimeView(table, await downtimeFor(table))
}

/**
 * Follow one open campaign: load and watch the module files once a module is switched on (never before, so a
 * campaign without them gets no new folders), and send the window a fresh view when anything changes.
 * Returns a function that stops it.
 */
export function attachDowntime(table: Table, send: (v: DowntimeView) => void): () => Promise<void> {
  let watched: Downtime | null = null
  let timer: NodeJS.Timeout | null = null
  let closed = false
  const push = (): void => {
    if (timer || closed) return
    timer = setTimeout(() => {
      timer = null
      if (closed) return
      void currentDowntimeView(table)
        .then((v) => !closed && send(v))
        .catch((err) => console.error('downtime view', err))
    }, 30)
  }
  const follow = async (): Promise<void> => {
    if (closed) return
    if (switchesOf(table).downtime && !watched) {
      const dt = await downtimeFor(table)
      if (closed) return
      watched = dt
      dt.on('change', push)
      await dt.watch()
    }
    push()
  }
  table.campaign.on('change', () => void follow().catch((err) => console.error('downtime', err)))
  table.on('sheets', push)
  void follow().catch((err) => console.error('downtime', err))
  return async () => {
    closed = true
    if (timer) clearTimeout(timer)
    await closeDowntime(table)
  }
}

export function registerDowntimeIpc(ctx: IpcContext): void {
  ipcMain.handle('downtime:get', () => currentDowntimeView(ctx.table()))
  ipcMain.handle('downtime:act', async (_e, action: unknown) => {
    const table = ctx.table()
    if (!table) return { ok: false, error: 'No campaign is open.' }
    try {
      if (!switchesOf(table).downtime) throw new TableError('Downtime is switched off for this campaign.')
      const message = await playerDowntime(table, await downtimeFor(table), action)
      return { ok: true, message }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  })
}
