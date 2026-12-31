import { useEffect, useMemo, useRef, useState } from 'react'
import { bookText, marksOn, pageKey, withEmpty, type Book } from '../../shared/book'
import type { HandoutView } from '../../shared/handouts'
import { audio } from './audio/engine'
import { BookWriting } from './BookWriting'
import { layBook } from './bookPicture'
import { BookScene, type BookSound, type Told } from './bookScene'

/** The recordings are Kenney's (CC0, audio/book/LICENSE.txt). */
const sounds = import.meta.glob<string>('./audio/book/*.mp3', { eager: true, query: '?inline', import: 'default' })
const WHICH: Record<BookSound, [names: string[], volume: number]> = {
  turn: [['bookFlip1', 'bookFlip2', 'bookFlip3'], 0.55],
  riffle: [['bookFlip2', 'bookFlip3'], 0.3],
  open: [['bookOpen'], 0.6],
  close: [['bookClose'], 0.7],
  clasp: [['bookPlace1'], 0.6]
}
const hear = (s: BookSound): void => {
  const [names, volume] = WHICH[s]
  audio.playOwn(sounds[`./audio/book/${names[Math.floor(Math.random() * names.length)]}.mp3`], volume * (0.85 + Math.random() * 0.3))
}

/** Where they left off: the number of the page, or its place among those at the front. */
const markOf = (p: HandoutView): string => `book-place:${p.id}:${p.name}`
const findPlace = (b: Book, mark: string | null): number => Math.max(0, mark ? b.pages.findIndex((_, i) => pageKey(b, i) === mark) : 0)

/** A book they open and leaf through. onFail: this window can't draw it. */
export function BookView({ paper, onFail, onError }: { paper: HandoutView; onFail: () => void; onError: (m: string) => void }): JSX.Element {
  // The same words again are the same book: every change at the table sends all papers anew.
  const words = JSON.stringify([paper.id, paper.name, paper.book])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const book = useMemo(() => withEmpty(paper.book!), [words])
  const room = useRef<HTMLDivElement>(null)
  const scene = useRef<BookScene | null>(null)
  const [told, setTold] = useState<Told>({ state: 'closed', pages: [], note: '', looseOut: false })
  const [closer, setCloser] = useState(false)
  const [ready, setReady] = useState(false)
  const [writing, setWriting] = useState(false)
  const latest = useRef({ mark: '', book })
  latest.current = { mark: markOf(paper), book }

  useEffect(() => {
    let s: BookScene
    try {
      s = new BookScene(room.current!)
    } catch {
      return onFail()
    }
    scene.current = s
    s.onSound = hear
    s.onTell = (t) => {
      setTold(t)
      const p = latest.current
      if (t.pages.length) localStorage.setItem(p.mark, pageKey(p.book, t.pages[0]))
    }
    return () => {
      scene.current = null
      s.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const had = useRef({ id: '', open_at: undefined as number | undefined })
  useEffect(() => {
    let live = true
    void layBook(book).then((pieces) => {
      const s = scene.current
      if (!live || !s) return
      const keep = had.current.id === paper.id
      const sent = book.open_at !== undefined && (!keep || had.current.open_at !== book.open_at) ? book.pages.findIndex((p) => p.number === book.open_at) : -1
      had.current = { id: paper.id, open_at: book.open_at }
      s.setBook(book, paper.name, pieces, sent >= 0 ? sent : findPlace(book, localStorage.getItem(markOf(paper))), keep)
      if (keep && sent >= 0 && s.openTo) s.page(sent)
      setReady(true)
    })
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words])

  useEffect(() => setWriting(false), [paper.id])
  useEffect(() => {
    if (!writing) room.current?.focus({ preventScroll: true })
  }, [paper.id, writing])

  const turn = (way: 1 | -1): void => (way > 0 ? scene.current?.next() : scene.current?.prev())
  const texts = bookText({ ...book, empty: undefined, inside: undefined, loose: undefined, pages: told.pages.flatMap((i) => book.pages[i] ?? []) })
  const marks = book.pages.flatMap((p, i) => (p.find || p.heading || p.title || (p.number && (p.text || p.drawings || marksOn(book, i).length)) ? [{ i, name: p.find ?? p.heading ?? p.title ?? `Page ${p.number}`, no: p.number }] : []))
  return (
    <div className="book-view" data-testid="book" data-state={told.state} data-ready={ready}>
      <div
        className="book-room"
        ref={room}
        tabIndex={0}
        role="application"
        aria-label={`${paper.name}. Turn the pages with the arrow keys.`}
        onKeyDown={(e) => {
          const way = { ArrowRight: 1, PageDown: 1, ' ': 1, ArrowLeft: -1, PageUp: -1 }[e.key] as 1 | -1 | undefined
          if (!way) return
          e.preventDefault()
          e.stopPropagation()
          turn(way)
        }}
      />
      <div className="book-tools">
        <button onClick={() => turn(-1)} disabled={told.state === 'closed'} data-testid="book-prev">
          ‹ Back
        </button>
        <span className="muted small" data-testid="book-note">
          {told.state === 'closed' ? 'Click the book to open it' : told.looseOut ? 'A loose paper' : told.state === 'back' ? 'The back' : told.note}
        </span>
        <button onClick={() => turn(1)} disabled={told.state === 'back'} data-testid="book-next">
          {told.state === 'closed' ? 'Open' : 'Turn'} ›
        </button>
        {marks.length > 1 && (
          <select value="" onChange={(e) => scene.current?.page(Number(e.target.value))} aria-label="Turn to a page" data-testid="book-find">
            <option value="">Turn to…</option>
            {marks.map((m) => (
              <option key={m.i} value={m.i}>
                {m.no && m.name !== `Page ${m.no}` ? `${m.no}: ${m.name}` : m.name}
              </option>
            ))}
          </select>
        )}
        <button
          onClick={() => {
            const s = scene.current
            if (!s) return
            s.closer = !closer
            s.tell()
            setCloser(!closer)
          }}
          aria-pressed={closer}
          data-testid="book-closer"
        >
          Closer
        </button>
        {paper.kept && !paper.gone && (
          <button onClick={() => setWriting(true)} disabled={!told.pages.length} data-testid="book-write">
            Write in it
          </button>
        )}
      </div>
      {writing && <BookWriting key={paper.id} paper={paper} book={book} pages={told.pages} onError={onError} onDone={() => setWriting(false)} />}
      <div className="book-words" aria-live="polite" data-testid="book-text">
        {told.looseOut && book.loose ? book.loose.text : texts.map((p) => p.words).join('\n\n')}
      </div>
    </div>
  )
}
