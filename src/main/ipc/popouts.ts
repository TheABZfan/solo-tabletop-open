import { ipcMain } from 'electron'
import type { IpcContext } from './context'
import { isPopoutView, type PopoutAsk, type PopoutMessage, type PopoutNav } from '../../shared/popouts'

/** Questions a pop-out sent to the main window (aim an attack on the map), waiting for its answer. */
const asks = new Map<string, (v: string | null) => void>()
let nextAsk = 1

/** Pop-out tabs: open, dock, find a page wherever its tab is, and aim from a popped-out sheet. */
export function registerPopoutsIpc(ctx: IpcContext): void {
  const pop = ctx.popouts
  const main = (): Electron.BrowserWindow | null => {
    const w = ctx.win()
    return w && !w.isDestroyed() ? w : null
  }
  const focusMain = (): void => {
    const w = main()
    if (!w) return
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
  }

  ipcMain.handle('popouts:get', () => pop.state())
  // ↗ on a tab (drag: false), or a tab dragged out and let go (drag: true; it opens where the pointer is, if that is
  // outside the main window).
  ipcMain.handle('popouts:open', (_e, view: unknown, drag: unknown) => {
    if (!isPopoutView(view)) return { ok: false, error: 'Bad request.' }
    if (drag === true) return { ok: pop.dragOut(view) }
    pop.open(view)
    return { ok: true }
  })
  ipcMain.handle('popouts:dock', (_e, view: unknown) => {
    if (isPopoutView(view)) pop.dock(view)
    return { ok: true }
  })
  ipcMain.handle('popouts:dockAll', () => {
    pop.dockAll()
    return { ok: true }
  })
  // The main window's tab bar moved or changed size (CSS pixels in its page).
  ipcMain.on('popouts:strip', (e, r: unknown) => {
    if (e.sender !== main()?.webContents) return
    pop.setStrip(r === null ? null : cleanStrip(r))
  })
  // Show a tab (and a page in it) wherever it is: in its own window, or in the main window.
  ipcMain.on('popouts:navigate', (_e, nav: unknown) => {
    const n = cleanNav(nav)
    if (!n) return
    if (n.view !== 'map' && pop.windowFor(n.view)) {
      pop.windowFor(n.view)!.webContents.send('popouts:navigate', n)
      pop.focus(n.view)
      return
    }
    main()?.webContents.send('popouts:navigate', n)
    focusMain()
  })
  ipcMain.on('popouts:focusMain', () => focusMain())
  // The main window passes something on to a pop-out (a sheet the GM just changed).
  ipcMain.on('popouts:relay', (e, view: unknown, msg: unknown) => {
    if (e.sender !== main()?.webContents || !isPopoutView(view)) return
    const m = msg as PopoutMessage
    if (!m || m.type !== 'flash' || typeof m.sheetId !== 'string' || !Array.isArray(m.keys)) return
    pop.windowFor(view)?.webContents.send('popouts:message', m)
  })
  // A popped-out sheet aims an attack or spell: the player picks the target on the main window's map.
  ipcMain.handle('popouts:ask', (_e, ask: unknown) => {
    const a = cleanAsk(ask)
    const w = main()
    if (!a || !w) return null
    const id = `ask-${nextAsk++}`
    focusMain()
    return new Promise<string | null>((resolve) => {
      asks.set(id, resolve)
      w.webContents.send('popouts:ask', { id, ask: a })
      // Never left hanging: no answer in ten minutes is no target.
      setTimeout(() => {
        if (asks.delete(id)) resolve(null)
      }, 600_000)
    })
  })
  ipcMain.on('popouts:answer', (e, id: unknown, value: unknown) => {
    if (e.sender !== main()?.webContents || typeof id !== 'string') return
    const done = asks.get(id)
    if (!done) return
    asks.delete(id)
    done(typeof value === 'string' ? value : null)
  })
}

function cleanStrip(v: unknown): { x: number; y: number; width: number; height: number } | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const n = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
  if (!n(r.x) || !n(r.y) || !n(r.width) || !n(r.height) || r.width <= 0 || r.height <= 0) return null
  if (r.width > 20000 || r.height > 2000) return null
  return { x: r.x, y: r.y, width: r.width, height: r.height }
}

function cleanNav(v: unknown): PopoutNav | null {
  if (!v || typeof v !== 'object') return null
  const n = v as Record<string, unknown>
  if (n.view !== 'map' && !isPopoutView(n.view)) return null
  if (n.id !== undefined && (typeof n.id !== 'string' || n.id.length > 300)) return null
  return { view: n.view as PopoutNav['view'], ...(typeof n.id === 'string' ? { id: n.id } : {}) }
}

function cleanAsk(v: unknown): PopoutAsk | null {
  if (!v || typeof v !== 'object') return null
  const a = v as Record<string, unknown>
  if (typeof a.label !== 'string' || a.label.length > 200) return null
  if (a.kind === 'aim') return { kind: 'aim', label: a.label }
  if (a.kind === 'choice' && Array.isArray(a.options) && a.options.length <= 40 && a.options.every((o) => typeof o === 'string' && o.length < 100)) {
    const prompt = typeof a.prompt === 'string' && a.prompt.length <= 100 ? { prompt: a.prompt } : {}
    return { kind: 'choice', label: a.label, options: a.options as string[], ...prompt }
  }
  return null
}
