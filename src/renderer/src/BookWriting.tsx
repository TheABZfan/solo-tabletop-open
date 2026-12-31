import { useEffect, useRef, useState } from 'react'
import { bookLeaves, marksOn, pageKey, type Book } from '../../shared/book'
import { MARK_INK, PH, PW, sketchPath } from '../../shared/bookHtml'
import type { HandoutAction, HandoutView } from '../../shared/handouts'
import { penFont } from '../../shared/handwriting'
import { isPiece, layBook, leafSide, picture } from './bookPicture'

const TELL = 'book-tell'

/** One page of a book they have, laid flat, to write or sketch on. book: with its empty pages. */
export function BookWriting(props: { paper: HandoutView; book: Book; pages: number[]; onError: (m: string) => void; onDone: () => void }): JSX.Element {
  const { paper, book, pages } = props
  const [page, setPage] = useState(pages[pages.length - 1])
  const [draw, setDraw] = useState(false)
  const [spot, setSpot] = useState<[number, number] | null>(null)
  const [words, setWords] = useState('')
  const [lines, setLines] = useState<number[][]>([])
  const [tell, setTell] = useState(() => localStorage.getItem(TELL) === 'yes')
  const [busy, setBusy] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const pen = useRef<number[] | null>(null)
  const key = pageKey(book, page)
  const hand = book.mine?.find((m) => m.pen)?.pen
  const mine = marksOn(book, page).length

  const words_ = JSON.stringify(book)
  useEffect(() => {
    let live = true
    void layBook(book).then(async (pieces) => {
      const leaves = bookLeaves(book, pieces)
      for (const [i, l] of leaves.entries())
        for (const front of [true, false]) {
          const s = front ? l.front : l.back
          if (!isPiece(s) || s.page !== page || s.more) continue
          const c = await picture(leafSide(book, leaves, i, front), PW, PH, 2, () => live)
          if (live && c) {
            ground.current?.replaceChildren(c)
            // What they drew is on the page now.
            setLines([])
          }
          return
        }
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words_, page])

  const at = (e: React.PointerEvent): [number, number] => {
    const b = sheet.current!.getBoundingClientRect()
    const r = (v: number): number => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10
    return [r(((e.clientX - b.left) / b.width) * 100), r(((e.clientY - b.top) / b.height) * 100)]
  }
  const act = async (a: HandoutAction): Promise<boolean> => {
    setBusy(true)
    const r = await window.tabletop.handouts.act(paper.id, a)
    setBusy(false)
    if (!r.ok) props.onError(r.error ?? 'That did not work.')
    else if (r.gm === 'off') props.onError("It is written, but the GM console isn't running, so the GM didn't hear of it.")
    return r.ok
  }
  /** Put what is there on the page. True when nothing is left undone. */
  const save = async (): Promise<boolean> => {
    if (words.trim() && spot) {
      if (!(await act({ type: 'write', page: key, text: words, at: spot, tell }))) return false
      setWords('')
      setSpot(null)
    }
    if (lines.length && !(await act({ type: 'write', page: key, lines, tell }))) return false
    return true
  }
  const leave = (then: () => void): void => void save().then((ok) => ok && then())
  const nothing = !lines.length && !(words.trim() && spot)
  return (
    <div className="book-writing" data-testid="book-writing">
      <div className="book-sheet-room">
        <div
          className={`book-sheet ${draw ? 'draw' : ''}`}
          ref={sheet}
          data-testid="book-sheet"
          onPointerDown={(e) => {
            if (busy || (e.target as HTMLElement).tagName === 'TEXTAREA') return
            const [x, y] = at(e)
            if (!draw) {
              e.preventDefault()
              return setSpot([Math.min(x, 80), Math.max(0, y - 2)])
            }
            e.currentTarget.setPointerCapture(e.pointerId)
            pen.current = [x, y, x + 0.1, y]
            setLines((l) => [...l, pen.current!])
          }}
          onPointerMove={(e) => {
            const p = pen.current
            if (!p) return
            const [x, y] = at(e)
            if (Math.hypot(x - p[p.length - 2], (y - p[p.length - 1]) * 1.4) < 0.7 || p.length > 780) return
            const next = [...p, x, y]
            pen.current = next
            setLines((l) => [...l.slice(0, -1), next])
          }}
          onPointerUp={() => (pen.current = null)}
          onPointerCancel={() => (pen.current = null)}
        >
          <div ref={ground} className="book-ground" />
          <svg viewBox={`0 0 ${PW} ${PH}`} fill="none" stroke={MARK_INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {lines.map((l, i) => (
              <path key={i} d={sketchPath(l)} />
            ))}
          </svg>
          {spot && (
            <textarea
              // A click elsewhere on the page moves the words there.
              key={spot.join()}
              autoFocus
              value={words}
              maxLength={600}
              onChange={(e) => setWords(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Write here…"
              style={{ left: `${spot[0]}%`, top: `${spot[1]}%`, width: `${94 - spot[0]}%`, color: MARK_INK, ...(hand ? { fontFamily: `'${penFont(hand.style)}', serif` } : {}) }}
              rows={Math.max(2, words.split('\n').length + Math.ceil(words.length / 34))}
              data-testid="book-words-in"
            />
          )}
        </div>
      </div>
      <div className="book-tools">
        <button onClick={() => setDraw(false)} aria-pressed={!draw} data-testid="book-type">
          Write
        </button>
        <button onClick={() => setDraw(true)} aria-pressed={draw} data-testid="book-draw">
          Sketch
        </button>
        <button
          disabled={busy || (nothing && !mine && !spot)}
          title="The last thing you put on this page"
          onClick={() => {
            if (lines.length) setLines((l) => l.slice(0, -1))
            else if (spot) {
              setSpot(null)
              setWords('')
            } else void act({ type: 'rub', page: key })
          }}
          data-testid="book-rub"
        >
          Rub out
        </button>
        {pages.length > 1 && (
          <button disabled={busy} onClick={() => leave(() => setPage(pages.find((p) => p !== page)!))}>
            Other page
          </button>
        )}
        <label className="small">
          <input
            type="checkbox"
            checked={tell}
            onChange={(e) => {
              setTell(e.target.checked)
              localStorage.setItem(TELL, e.target.checked ? 'yes' : 'no')
            }}
            data-testid="book-tell"
          />{' '}
          Tell the GM at once
        </label>
        <button className="primary" disabled={busy} onClick={() => leave(props.onDone)} data-testid="book-written">
          Done
        </button>
        {!draw && !spot && <span className="muted small">Click where you want to write</span>}
      </div>
    </div>
  )
}
