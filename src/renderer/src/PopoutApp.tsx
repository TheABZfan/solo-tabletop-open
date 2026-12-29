import { setThemeCampaign } from './prefs'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { TableState } from '../../shared/ipc'
import type { NotesState } from '../../shared/notes'
import type { SheetsState } from '../../shared/sheet'
import { POPOUT_LABELS, type PopoutNav, type PopoutView } from '../../shared/popouts'
import { TabContent } from './TabContent'
import { ViewBoundary } from './ViewBoundary'
import { RulesPopup } from './sheets/RulesPopup'
import { QtyPromptHost } from './LootPanel'
import { useDowntime } from './DowntimeViews'
import { useCalendar } from './CalendarViews'
import { setAimHandler, setChoiceHandler } from './aim'
import { usePopouts } from './popoutsClient'

/**
 * One tab in a window of its own (dragged out of the main window, to sit on another monitor). It shows the same
 * live page as the tab did; links to other tabs open them wherever they are. The Table, the dice, the sounds and the
 * GM console stay in the main window.
 */
export function PopoutApp(props: { view: PopoutView }): JSX.Element {
  const view = props.view
  const label = POPOUT_LABELS[view]
  const [state, setState] = useState<TableState | null>(null)
  const [notes, setNotes] = useState<NotesState>({ journal: [], npcs: [], problems: [] })
  const notesRef = useRef(notes)
  notesRef.current = notes
  const [sheets, setSheets] = useState<SheetsState>({ sheets: [], system: null, problems: [], undo: null })
  const downtime = useDowntime()
  const calendar = useCalendar()
  const popped = usePopouts()
  const [toast, setToast] = useState<string | null>(null)
  const [journalId, setJournalId] = useState<string | null>(null)
  const [npcId, setNpcId] = useState<string | null>(null)
  const [sheetId, setSheetId] = useState<string | null>(null)
  const [loreOpen, setLoreOpen] = useState<{ ref: string; n: number } | null>(null)
  const [rulesFor, setRulesFor] = useState<{ name: string; kind?: string } | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const [freshMaps, setFreshMaps] = useState<Set<string>>(new Set())
  const [flash, setFlash] = useState<{ sheetId: string; keys: Set<string> } | null>(null)
  const [sheetNote, setSheetNote] = useState<{ id: string; text: string } | null>(null)

  useEffect(() => {
    document.title = `Solo Tabletop · ${label}`
    void window.tabletop.getState().then(setState)
    void window.tabletop.notes.get().then(setNotes)
    void window.tabletop.sheets.get().then(setSheets)
    const offs = [
      window.tabletop.onState(setState),
      window.tabletop.sheets.onChange(setSheets),
      window.tabletop.notes.onChange(setNotes),
      window.tabletop.notes.onTab((tab) => {
        if (!notesRef.current.journal.some((t) => t.id === tab.id)) return void window.tabletop.notes.get().then(setNotes)
        setNotes((n) => ({ ...n, journal: n.journal.map((t) => (t.id === tab.id ? tab : t)) }))
      }),
      window.tabletop.notes.onReveal((ids) => {
        setFresh((f) => new Set([...f, ...ids]))
        setTimeout(() => setFresh((f) => new Set([...f].filter((x) => !ids.includes(x)))), 8000)
      }),
      window.tabletop.places.onUnlocked((ids) => setFreshMaps((f) => new Set([...f, ...ids]))),
      // A sheet the GM just changed: highlighted here as on the main window.
      window.tabletop.popouts.onMessage((m) => {
        if (m.type !== 'flash') return
        const id = `${m.sheetId}-${Date.now()}`
        setFlash({ sheetId: m.sheetId, keys: new Set(m.keys) })
        setSheetNote({ id, text: m.text })
        setTimeout(() => {
          setFlash((f) => (f?.sheetId === m.sheetId ? null : f))
          setSheetNote((n) => (n?.id === id ? null : n))
        }, m.ms)
      })
    ]
    // Attacks and spells from a popped-out sheet: the player picks the target on the main window's map.
    setAimHandler((l) => window.tabletop.popouts.ask({ kind: 'aim', label: l }))
    setChoiceHandler((l, options, prompt) => window.tabletop.popouts.ask({ kind: 'choice', label: l, options: [...options], ...(prompt ? { prompt } : {}) }))
    return () => {
      offs.forEach((off) => off())
      setAimHandler(null)
      setChoiceHandler(null)
    }
  }, [label])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  /** Show a page here (this tab) or wherever its own tab is (the main window, or another pop-out). */
  const go = useCallback(
    (nav: PopoutNav) => {
      if (nav.view !== view) return window.tabletop.popouts.navigate(nav)
      if (!nav.id) return
      if (view === 'sheets') setSheetId(nav.id)
      else if (view === 'npcs') setNpcId(nav.id)
      else if (view === 'journal') setJournalId(nav.id)
      else if (view === 'lore') setLoreOpen((o) => ({ ref: nav.id!, n: (o?.n ?? 0) + 1 }))
    },
    [view]
  )
  useEffect(() => window.tabletop.popouts.onNavigate(go), [go])

  /** [[Name]] links: an NPC card first, then a journal page. */
  const followLink = useCallback(
    (target: string) => {
      const key = target.trim().toLowerCase()
      const n = notesRef.current
      const card = n.npcs.find((c) => c.id.toLowerCase() === key || c.name.toLowerCase() === key)
      if (card) return go({ view: 'npcs', id: card.id })
      const tab = n.journal.find((t) => t.id.toLowerCase() === key || t.title.toLowerCase() === key)
      if (tab) return go({ view: 'journal', id: tab.id })
      setToast(`There is no page or card called "${target}" yet.`)
    },
    [go]
  )
  const openRules = useCallback((name: string, kind?: string) => setRulesFor({ name, kind }), [])
  const hovering = popped.hover === view
  useEffect(() => setThemeCampaign(state?.campaignDir ?? ''), [state?.campaignDir])

  return (
    <div className="app popout-app" data-testid="popout" data-view={view}>
      <header className="topbar">
        <span className="brand">Solo Tabletop</span>
        <span className="campaign" title={state?.campaignDir}>
          {state?.campaignName ?? 'Loading…'}
        </span>
        <span className="spacer" />
        <button onClick={() => window.tabletop.popouts.focusMain()} title="Bring the main window (the Table and the GM) to the front" data-testid="popout-show-table">
          Show the Table
        </button>
        <button
          className="primary"
          onClick={() => void window.tabletop.popouts.dock(view)}
          title={`Put ${label} back in the main window (or drag this window onto the main window's tabs)`}
          data-testid="popout-dock"
        >
          Dock
        </button>
      </header>
      <main className="panes">
        <section className="pane map-pane">
          <nav className="view-tabs" role="tablist">
            <button role="tab" aria-selected className="active" data-testid={`popout-tab-${view}`}>
              {label}
            </button>
            <span className="popout-hint">Drag this window onto the main window's tabs to put it back</span>
          </nav>
          <div className="stage-area">
            {hovering && (
              <div className="popout-dock-hint" role="status" data-testid="popout-dock-hint">
                Let go here to put {label} back in the main window
              </div>
            )}
            <ViewBoundary key={view} onBack={() => void window.tabletop.popouts.dock(view)}>
              <TabContent
                view={view}
                state={state}
                notes={notes}
                sheets={sheets}
                downtime={downtime}
                calendar={calendar}
                journalId={journalId}
                onJournal={setJournalId}
                npcId={npcId}
                onNpc={setNpcId}
                sheetId={sheetId}
                onSheet={setSheetId}
                fresh={fresh}
                freshMaps={freshMaps}
                loreOpen={loreOpen}
                flash={flash}
                onLink={followLink}
                onLore={(ref) => go({ view: 'lore', id: ref })}
                onRules={openRules}
                onToast={setToast}
              />
            </ViewBoundary>
            <QtyPromptHost />
            <div className="bottom-dock">
              {sheetNote && (
                <div className="sheet-note" role="status" key={sheetNote.id} data-testid="sheet-note">
                  {sheetNote.text}
                </div>
              )}
            </div>
            {rulesFor && <RulesPopup name={rulesFor.name} kind={rulesFor.kind} onClose={() => setRulesFor(null)} onLink={(n) => setRulesFor({ name: n })} />}
            {toast && (
              <div className="toast" role="status" data-testid="toast">
                {toast}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
