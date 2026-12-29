import { BrowserWindow, screen } from 'electron'
import {
  POPOUT_DEFAULT,
  POPOUT_LABELS,
  POPOUT_MIN,
  cleanPopoutSettings,
  dockZone,
  inside,
  onScreen,
  placeAt,
  stripOnScreen,
  type PopoutSettings,
  type PopoutView,
  type PopoutsState,
  type Point,
  type Rect
} from '../shared/popouts'

export interface PopoutDeps {
  /** The main window (the Table and the GM console). */
  main(): BrowserWindow | null
  /** Read and replace the remembered pop-outs in the app's settings. */
  read(): unknown
  write(s: PopoutSettings): void
  save(): Promise<void>
  /** Options every pop-out window shares with the main window (preload, sandbox, icon...). */
  windowOptions(): Electron.BrowserWindowConstructorOptions
  /** Load the app's page in a window, showing only this tab. */
  load(w: BrowserWindow, view: PopoutView): void
  /** Test runs: windows appear without taking the keyboard focus. */
  quiet: boolean
}

/**
 * The pop-out windows: one per tab that the player dragged out of the main window. Each shows the same live page as the
 * tab did. Closing one (or Dock) puts the tab back; the main window closing keeps them remembered for next time.
 */
export class PopoutWindows {
  private wins = new Map<PopoutView, BrowserWindow>()
  private loaded: PopoutSettings | null = null
  /** The main window's tab bar, in CSS pixels of its page (the main window reports it as it changes). */
  private strip: Rect | null = null
  private hover: PopoutView | null = null
  /** Closing for good (the app is quitting): windows closing now stay remembered as open. */
  private closingAll = false
  private saveTimer: NodeJS.Timeout | null = null
  private lastSave: Promise<void> = Promise.resolve()

  constructor(private deps: PopoutDeps) {}

  /** The remembered pop-outs, read from the settings the first time they're needed (after the app has read them). */
  private get settings(): PopoutSettings {
    return (this.loaded ??= cleanPopoutSettings(this.deps.read()))
  }

  state(): PopoutsState {
    return { open: [...this.wins.keys()], hover: this.hover }
  }

  windows(): BrowserWindow[] {
    return [...this.wins.values()].filter((w) => !w.isDestroyed())
  }

  windowFor(view: PopoutView): BrowserWindow | null {
    const w = this.wins.get(view)
    return w && !w.isDestroyed() ? w : null
  }

  setStrip(r: Rect | null): void {
    this.strip = r
  }

  private workAreas(): Rect[] {
    return screen.getAllDisplays().map((d) => d.workArea)
  }

  /** Tell every window which tabs are out (the main window greys their tabs; each pop-out knows it is one). */
  private push(): void {
    const s = this.state()
    for (const w of [this.deps.main(), ...this.windows()]) if (w && !w.isDestroyed()) w.webContents.send('popouts:state', s)
  }

  private remember(): void {
    this.settings.open = [...this.wins.keys()]
    this.deps.write(this.settings)
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      void this.deps.save().catch(() => undefined)
    }, 300)
  }

  /**
   * Pop a tab out. `at`: where the player let go of the dragged tab (the window opens there); otherwise where that tab's
   * window was last time, or beside the main window.
   */
  open(view: PopoutView, at?: Point): BrowserWindow {
    const have = this.windowFor(view)
    if (have) {
      if (at) have.setBounds(placeAt(at, have.getBounds(), this.workAreas()))
      this.focus(view)
      return have
    }
    const areas = this.workAreas()
    const last = this.settings.bounds[view]
    let bounds: Rect
    if (at) bounds = placeAt(at, last ?? POPOUT_DEFAULT, areas)
    else if (last && onScreen(last, areas)) bounds = last
    else {
      const m = this.deps.main()?.getBounds()
      const p = m ? { x: m.x + Math.round(m.width / 2), y: m.y + 80 } : { x: 400, y: 200 }
      bounds = placeAt(p, POPOUT_DEFAULT, areas)
    }
    const w = new BrowserWindow({
      ...this.deps.windowOptions(),
      ...bounds,
      minWidth: POPOUT_MIN.width,
      minHeight: POPOUT_MIN.height,
      title: `Solo Tabletop · ${POPOUT_LABELS[view]}`,
      show: false
    })
    this.wins.set(view, w)
    this.settings.bounds[view] = bounds
    w.once('ready-to-show', () => (this.deps.quiet ? w.showInactive() : w.show()))
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    // The page keeps its own title (the tab's name), not the one in the HTML.
    w.on('page-title-updated', (e) => e.preventDefault())
    w.webContents.on('render-process-gone', (_e, d) => {
      if (d.reason !== 'clean-exit' && !w.isDestroyed()) setTimeout(() => !w.isDestroyed() && w.webContents.reload(), 500)
    })
    const keep = (): void => {
      if (w.isDestroyed() || w.isMinimized() || w.isMaximized()) return
      const b = w.getNormalBounds()
      this.settings.bounds[view] = b
      this.remember()
    }
    w.on('resized', keep)
    // Dragged over the main window's tab bar: show where it will dock, and dock it when the player lets go (keeping the
    // place it had before the drag for next time).
    w.on('move', () => this.dragging(view))
    w.on('moved', () => {
      if (!this.dropped(view)) keep()
    })
    w.on('closed', () => {
      if (this.wins.get(view) === w) this.wins.delete(view)
      if (this.hover === view) this.hover = null
      if (this.closingAll) return
      this.remember()
      this.push()
    })
    this.deps.load(w, view)
    this.remember()
    this.push()
    return w
  }

  /** Bring a pop-out to the front (restoring it if minimised). */
  focus(view: PopoutView): boolean {
    const w = this.windowFor(view)
    if (!w) return false
    if (w.isMinimized()) w.restore()
    if (this.deps.quiet) w.showInactive()
    else {
      w.show()
      w.focus()
    }
    return true
  }

  /** Put a tab back in the main window. */
  dock(view: PopoutView): void {
    const w = this.windowFor(view)
    if (w) w.close()
  }

  dockAll(): void {
    for (const w of this.windows()) w.close()
  }

  /** The app is closing: close the pop-outs but remember them, so they open again next time. */
  closeAll(): Promise<void> {
    if (this.closingAll && !this.wins.size) return this.lastSave
    this.closingAll = true
    for (const [view, w] of this.wins) {
      if (w.isDestroyed()) continue
      if (!w.isMinimized() && !w.isMaximized()) this.settings.bounds[view] = w.getNormalBounds()
      w.destroy()
    }
    this.wins.clear()
    this.deps.write(this.settings)
    this.lastSave = this.deps.save().catch(() => undefined)
    return this.lastSave
  }

  /** Open again the tabs that were out last time, where they were. One left on a monitor that's gone stays docked. */
  restore(): void {
    const areas = this.workAreas()
    const want = [...this.settings.open]
    for (const view of want) {
      const b = this.settings.bounds[view]
      if (!b || onScreen(b, areas)) this.open(view)
    }
    this.remember()
    this.push()
  }

  /** Where the pointer is over the main window's tab bar (screen pixels), or null. */
  private overStrip(p: Point): boolean {
    const m = this.deps.main()
    if (!m || m.isDestroyed() || m.isMinimized() || !m.isVisible() || !this.strip) return false
    const zone = dockZone(stripOnScreen(this.strip, m.getContentBounds(), m.webContents.getZoomFactor()))
    return inside(p, zone)
  }

  private dragging(view: PopoutView): void {
    const over = this.overStrip(screen.getCursorScreenPoint())
    const next = over ? view : this.hover === view ? null : this.hover
    if (next !== this.hover) {
      this.hover = next
      this.push()
    }
  }

  /** A pop-out was let go after a move: docked (true) when that was over the main window's tab bar. */
  private dropped(view: PopoutView): boolean {
    const over = this.overStrip(screen.getCursorScreenPoint())
    if (this.hover === view) this.hover = null
    if (over) {
      this.dock(view)
      const m = this.deps.main()
      if (m && !m.isDestroyed() && !this.deps.quiet) m.focus()
    }
    this.push()
    return over
  }

  /** A tab dragged out of the main window was let go: pop it out there, unless that is still over the main window. */
  dragOut(view: PopoutView): boolean {
    const p = screen.getCursorScreenPoint()
    const m = this.deps.main()
    if (m && !m.isDestroyed() && inside(p, m.getBounds()) && !m.isMinimized()) return false
    this.open(view, p)
    return true
  }
}
