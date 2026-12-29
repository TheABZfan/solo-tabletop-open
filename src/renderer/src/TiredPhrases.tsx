import { WornIcon } from './Icons'
import { useEffect, useRef, useState } from 'react'
import { entryLabel, phraseFromSelection, PROSE_WINDOW, type ProseView, type TiredEntry } from '../../shared/freshProse'
import { FloatingDialog } from './FloatingDialog'
import './tired.css'

// Fresh prose on the player's side: pick a phrase in the narration and mark it as tired, see and edit the list, and add or
// dismiss what the app's scan found. The GM is nudged about what's on the list after lines it has already shown.

const EMPTY: ProseView = { entries: [], suggestions: [], off: false }

function useProse(): [ProseView, (v: ProseView) => void] {
  const [view, setView] = useState<ProseView>(EMPTY)
  useEffect(() => {
    void window.tabletop.prose.view().then(setView)
    return window.tabletop.prose.onChange(setView)
  }, [])
  return [view, setView]
}

const LIMITS: { value: number; label: string }[] = [
  { value: 0, label: 'never' },
  { value: 1, label: `once per ${PROSE_WINDOW} lines` },
  { value: 2, label: `twice per ${PROSE_WINDOW} lines` },
  { value: 3, label: `3 times per ${PROSE_WINDOW} lines` },
  { value: 5, label: `5 times per ${PROSE_WINDOW} lines` }
]

function limitOptions(current: number): { value: number; label: string }[] {
  return LIMITS.some((l) => l.value === current) ? LIMITS : [...LIMITS, { value: current, label: `${current} times per ${PROSE_WINDOW} lines` }]
}

/** The narration panel's button: opens the tired list (with a count of new suggestions). */
export function TiredListButton(): JSX.Element {
  const [view, setView] = useProse()
  const [open, setOpen] = useState(false)
  const n = view.suggestions.length
  return (
    <>
      <button
        className="tired-open"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={() => setOpen(true)}
        title={`Tired phrases: what the GM is nudged to stop overusing${n ? ` (${n} new suggestion${n === 1 ? '' : 's'})` : ''}`}
        data-testid="tired-open"
      >
        <WornIcon />
        {n > 0 && <span className="tired-badge">{n}</span>}
      </button>
      {open && <TiredList view={view} setView={setView} onClose={() => setOpen(false)} />}
    </>
  )
}

function TiredList(props: { view: ProseView; setView: (v: ProseView) => void; onClose: () => void }): JSX.Element {
  const { view, setView } = props
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const run = async (p: Promise<{ ok: boolean; error?: string; view: ProseView }>): Promise<boolean> => {
    const r = await p
    setView(r.view)
    setProblem(r.ok ? null : (r.error ?? 'Could not change it.'))
    return r.ok
  }
  const add = async (): Promise<void> => {
    if (text.trim() && (await run(window.tabletop.prose.add(text.trim())))) setText('')
  }
  const scan = async (): Promise<void> => {
    setScanning(true)
    await run(window.tabletop.prose.scan())
    setScanning(false)
  }
  return (
    <FloatingDialog title="Tired phrases" label="Tired phrases" className="tired-dialog parchment" testId="tired-list" onClose={props.onClose}>
      <p className="muted small">
        Words and phrases the GM leans on too often. Lines always show as written; afterwards the GM gets a quiet note to vary them from then on. Select
        words in the narration and press <b>Tired of this</b> to add more.
      </p>
      {view.off && <p className="narrator-problem">The nudges are switched off for this campaign (campaign.json, options, proseNudge).</p>}
      <ul className="tired-entries">
        {view.entries.map((e) => (
          <EntryRow key={e.phrase} e={e} run={run} />
        ))}
      </ul>
      <div className="tired-add">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void add()
          }}
          placeholder="Add a word or phrase (* = any words)"
          data-testid="tired-add-text"
        />
        <button onClick={() => void add()} disabled={!text.trim()} data-testid="tired-add">
          Add
        </button>
      </div>
      <h4>Found in the log</h4>
      {view.suggestions.length ? (
        <ul className="tired-suggestions">
          {view.suggestions.map((s) => (
            <li key={s.phrase} data-testid="tired-suggestion">
              <div>
                <b>{s.phrase}</b>{' '}
                <span className="muted small">
                  in {s.count} of the last {s.outOf} lines{s.max ? ` (limit ${s.max} per ${PROSE_WINDOW})` : ''}
                </span>
                {s.example && <div className="tired-example">“{s.example}”</div>}
              </div>
              <div className="tired-buttons">
                <button onClick={() => void run(window.tabletop.prose.accept(s.phrase))} data-testid="tired-accept">
                  Add
                </button>
                <button onClick={() => void run(window.tabletop.prose.dismiss(s.phrase))} title="It's fine: never suggest it again" data-testid="tired-dismiss">
                  Fine
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Nothing new. The app looks through the log every thousand lines or so.</p>
      )}
      <div className="narrator-buttons">
        <button onClick={() => void scan()} disabled={scanning} data-testid="tired-scan">
          {scanning ? 'Looking…' : 'Look through the log now'}
        </button>
        <button onClick={props.onClose}>Close</button>
      </div>
      {problem && <p className="narrator-problem">{problem}</p>}
    </FloatingDialog>
  )
}

function EntryRow(props: { e: TiredEntry; run: (p: Promise<{ ok: boolean; error?: string; view: ProseView }>) => Promise<boolean> }): JSX.Element {
  const { e, run } = props
  return (
    <li data-testid="tired-entry">
      <span className="tired-phrase" title={e.instead ?? e.phrase}>
        {e.shape ? e.phrase : entryLabel(e)}
        {e.from === 'starter' && <span className="pron-tag">starter</span>}
      </span>
      <select
        value={e.max}
        onChange={(ev) => void run(window.tabletop.prose.setMax(e.phrase, Number(ev.target.value)))}
        title="How often it's fine before the GM is nudged"
        data-testid="tired-limit"
      >
        {limitOptions(e.max).map((l) => (
          <option key={l.value} value={l.value}>
            {l.label}
          </option>
        ))}
      </select>
      <button title="Take it off the list" aria-label={`Remove ${entryLabel(e)}`} onClick={() => void run(window.tabletop.prose.remove(e.phrase))} data-testid="tired-remove">
        ✕
      </button>
    </li>
  )
}

// ---------------------------------------------------------------- picking a phrase in the narration

/** Put a phrase on the tired list; returns what to tell the player. */
export async function markTired(phrase: string): Promise<string> {
  const r = await window.tabletop.prose.add(phrase)
  return r.ok ? `“${phraseFromSelection(phrase) ?? phrase}” is on the tired list. The GM will be told when it comes up again.` : (r.error ?? 'Could not add it.')
}

/** The small "Tired of this" button that appears over words the player selects in the narration (mounted once). */
export function TiredSelectionHost(): JSX.Element | null {
  const [pick, setPick] = useState<{ phrase: string; x: number; y: number } | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const up = (e: MouseEvent): void => {
      if (box.current?.contains(e.target as Node)) return
      // Wait a moment: the selection settles after mouseup.
      setTimeout(() => {
        const sel = window.getSelection()
        const text = sel?.toString() ?? ''
        const node = sel?.anchorNode
        const el = node instanceof Element ? node : node?.parentElement
        if (!sel || sel.isCollapsed || !el?.closest('.narration-lines') || !phraseFromSelection(text)) {
          setPick(null)
          return
        }
        const r = sel.getRangeAt(0).getBoundingClientRect()
        setNote(null)
        setPick({ phrase: text, x: r.left + r.width / 2, y: r.top })
      }, 10)
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPick(null)
    }
    window.addEventListener('mouseup', up)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mouseup', up)
      window.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => {
      setNote(null)
      setPick(null)
    }, 2600)
    return () => clearTimeout(t)
  }, [note])
  if (!pick) return null
  const left = Math.max(8, Math.min(pick.x - 70, window.innerWidth - 300))
  const top = Math.max(8, pick.y - 40)
  return (
    <div ref={box} className="tired-pick" style={{ left, top }} data-testid="tired-pick">
      {note ? (
        <span className="small">{note}</span>
      ) : (
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            void markTired(pick.phrase).then((n) => {
              window.getSelection()?.removeAllRanges()
              setNote(n)
            })
          }}
          title="Put this on the tired list: the GM is nudged to stop using it"
          data-testid="tired-pick-add"
        >
          <WornIcon /> Tired of this
        </button>
      )}
    </div>
  )
}
