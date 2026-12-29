import { useEffect, useRef, useState } from 'react'
import type { ExplainEntry, ExplainOpen, ExplainRequest, Explanation } from '../../shared/explain'
import './explain.css'

// Double-click a word in the narration: a small parchment window saying what the table already knows about it
// (people the player has met, places on their maps, the world's lore, their journal, the rules). It stays until the player closes
// it, can be dragged anywhere by its title bar, and the next double-click fills it again where they left it.

interface Target extends ExplainRequest {
  x: number
  y: number
}

let showExplain: ((t: Target) => void) | null = null

/** Open the explanation for a word the player double-clicked in a narration line. */
export function openExplanation(t: Target): void {
  showExplain?.(t)
}

const POS_KEY = 'explain-pos'
const WIDTH = 380

function savedPos(): { x: number; y: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as unknown
    if (v && typeof v === 'object' && typeof (v as { x: unknown }).x === 'number' && typeof (v as { y: unknown }).y === 'number') return v as { x: number; y: number }
  } catch {
    // ignore
  }
  return null
}

function onScreen(p: { x: number; y: number }): { x: number; y: number } {
  return { x: Math.max(4, Math.min(p.x, window.innerWidth - 120)), y: Math.max(4, Math.min(p.y, window.innerHeight - 60)) }
}

const KIND_LABEL: Record<ExplainEntry['kind'], string> = {
  person: 'Person',
  character: 'Party',
  place: 'Place',
  lore: 'Lore',
  journal: 'Journal',
  rules: 'Rules'
}

/** The window itself (mounted once). `onOpen` takes the player to the full page (card, sheet, lore, journal, rules). */
export function ExplainHost({ onOpen }: { onOpen: (o: ExplainOpen) => void }): JSX.Element | null {
  const [target, setTarget] = useState<Target | null>(null)
  const [result, setResult] = useState<Explanation | null>(null)
  const [busy, setBusy] = useState(false)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  /** The player dragged it somewhere: later words open there too (this window and the next time the app starts). */
  const moved = useRef<boolean>(savedPos() !== null)
  const seq = useRef(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    showExplain = (t) => {
      const n = ++seq.current
      setTarget(t)
      setBusy(true)
      setResult(null)
      setPos((p) => {
        if (moved.current) return onScreen(p ?? savedPos() ?? { x: t.x, y: t.y })
        const x = Math.max(8, Math.min(t.x - 40, window.innerWidth - WIDTH - 8))
        const y = t.y + 340 > window.innerHeight ? Math.max(8, t.y - 340) : t.y + 16
        return { x, y }
      })
      void window.tabletop.narrator
        .explain({ word: t.word, line: t.line, ...(t.at !== undefined ? { at: t.at } : {}) })
        .then((r) => {
          if (n !== seq.current) return
          setResult(r ?? { word: t.word, phrase: t.word, entries: [] })
          setBusy(false)
        })
        .catch(() => {
          if (n !== seq.current) return
          setResult({ word: t.word, phrase: t.word, entries: [] })
          setBusy(false)
        })
    }
    return () => {
      showExplain = null
    }
  }, [])

  useEffect(() => {
    if (!target) return
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setTarget(null)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [target])

  if (!target || !pos) return null

  const drag = (e: React.MouseEvent): void => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    const start = { mx: e.clientX, my: e.clientY, x: pos.x, y: pos.y }
    let last = pos
    const move = (ev: MouseEvent): void => {
      last = onScreen({ x: start.x + ev.clientX - start.mx, y: start.y + ev.clientY - start.my })
      setPos(last)
    }
    const up = (): void => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      moved.current = true
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(last))
      } catch {
        // ignore
      }
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  const title = result?.phrase || target.word
  return (
    <div
      ref={box}
      className="explain parchment"
      style={{ left: pos.x, top: pos.y, width: WIDTH }}
      role="dialog"
      aria-label={`About ${title}`}
      data-testid="explain"
    >
      <div className="explain-head" onMouseDown={drag} title="Drag to move" data-testid="explain-head">
        <span className="explain-title">✦ {title}</span>
        <button className="explain-close" onClick={() => setTarget(null)} title="Close (Esc)" aria-label="Close" data-testid="explain-close">
          ×
        </button>
      </div>
      <div className="explain-body" data-testid="explain-body">
        {busy && <p className="muted small">Looking it up…</p>}
        {!busy && result && result.entries.length === 0 && (
          <p className="explain-none" data-testid="explain-none">
            Nothing about “{result.phrase || target.word}” yet in your NPC cards, maps, lore, journal or rules.
          </p>
        )}
        {!busy &&
          result?.entries.map((e, i) => (
            <section key={`${e.kind}:${e.title}:${i}`} className={`explain-entry ${e.kind}`} data-testid="explain-entry" data-kind={e.kind}>
              <h4>
                <span className="explain-kind">{KIND_LABEL[e.kind]}</span>
                {e.title}
              </h4>
              {e.meta && <p className="explain-meta">{e.meta}</p>}
              {e.lines.map((l, j) => (
                <p key={j} className={l.startsWith('• ') ? 'explain-bullet' : undefined}>
                  {l.startsWith('• ') ? l.slice(2) : l}
                </p>
              ))}
              <div className="explain-foot">
                <span className="muted small">{e.source}</span>
                {e.open && (
                  <button
                    onClick={() => {
                      onOpen(e.open!)
                      if (e.open!.to !== 'rules') setTarget(null)
                    }}
                    data-testid="explain-open"
                  >
                    Open ▸
                  </button>
                )}
              </div>
            </section>
          ))}
      </div>
    </div>
  )
}
