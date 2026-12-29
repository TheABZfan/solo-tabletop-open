import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebLinksAddon } from '@xterm/addon-web-links'
import type { ConsoleInfo } from '../../shared/ipc'
import { GmBar } from './GmBar'
import { prefs, theme, usePrefs, useTheme } from './prefs'

export interface ConsolePaneHandle {
  restart(): void
  /** The GM's program shows a question with numbered answers (may it write this file?), which only the console can answer. */
  asking(): boolean
}

export const ConsolePane = forwardRef<ConsolePaneHandle, { campaignDir: string }>(function ConsolePane(
  { campaignDir },
  ref
) {
  const host = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const fit = useRef<FitAddon | null>(null)
  const [info, setInfo] = useState<ConsoleInfo>({ running: false, error: null })

  const size = (): { cols: number; rows: number } => ({
    cols: term.current?.cols ?? 100,
    rows: term.current?.rows ?? 30
  })

  useImperativeHandle(ref, () => ({
    asking: () => {
      const b = term.current?.buffer.active
      if (!b) return false
      for (let y = b.length - 1; y >= Math.max(0, b.length - (term.current?.rows ?? 30)); y--)
        if (/^\W*[❯›>]\s*\d\.\s/.test(b.getLine(y)?.translateToString(true) ?? '')) return true
      return false
    },
    restart: () => {
      term.current?.reset()
      const { cols, rows } = size()
      void window.tabletop.console.restart(cols, rows).then(setInfo)
    }
  }))

  // Create the terminal once.
  useEffect(() => {
    const t = new Terminal({
      fontFamily: '"Cascadia Mono", Consolas, "Courier New", monospace',
      fontSize: prefs().console,
      cursorBlink: true,
      scrollback: 10000,
      allowProposedApi: false,
      theme: theme().console
    })
    const f = new FitAddon()
    t.loadAddon(f)
    t.loadAddon(new WebLinksAddon((_e, uri) => window.tabletop.openExternal(uri)))
    t.open(host.current!)
    f.fit()
    term.current = t
    fit.current = f

    // Copy with Ctrl+C when text is selected (otherwise Ctrl+C goes to Claude); paste with Ctrl+Shift+V.
    t.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'c' && t.hasSelection()) {
        void navigator.clipboard.writeText(t.getSelection())
        t.clearSelection()
        return false
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'v') {
        void navigator.clipboard.readText().then((text) => t.paste(text))
        return false
      }
      return true
    })

    const sub = t.onData((d) => window.tabletop.console.write(d))
    const offData = window.tabletop.console.onData((d) => t.write(d))
    const offExit = window.tabletop.console.onExit((i) => setInfo(i))
    // A fresh conversation (New session, or any restart): clear the old one off the screen.
    const offStarted = window.tabletop.console.onStarted((i) => {
      t.reset()
      setInfo(i)
      try {
        f.fit()
        window.tabletop.console.resize(t.cols, t.rows)
      } catch {
        // pane hidden
      }
    })

    const ro = new ResizeObserver(() => {
      try {
        f.fit()
        window.tabletop.console.resize(t.cols, t.rows)
      } catch {
        // pane hidden or zero-sized
      }
    })
    ro.observe(host.current!)

    return () => {
      ro.disconnect()
      sub.dispose()
      offData()
      offExit()
      offStarted()
      t.dispose()
      term.current = null
    }
  }, [])

  // Text size (Settings).
  const { console: fontSize } = usePrefs()
  useEffect(() => {
    const t = term.current
    if (!t || t.options.fontSize === fontSize) return
    t.options.fontSize = fontSize
    try {
      fit.current?.fit()
      window.tabletop.console.resize(t.cols, t.rows)
    } catch {
      // pane hidden
    }
  }, [fontSize])

  const look = useTheme()
  useEffect(() => {
    if (term.current) term.current.options.theme = look.console
  }, [look])

  // Start (or restart) the GM whenever the campaign changes.
  useEffect(() => {
    if (!campaignDir || !term.current) return
    term.current.reset()
    const { cols, rows } = size()
    void window.tabletop.console.start(cols, rows).then((i) => {
      setInfo(i)
      term.current?.focus()
    })
  }, [campaignDir])

  return (
    <div className="console">
      <GmBar />
      {info.error && (
        <div className="banner warn" role="alert" data-testid="console-error">
          {info.error}
        </div>
      )}
      <div className="terminal-host" ref={host} data-testid="terminal" />
    </div>
  )
})
