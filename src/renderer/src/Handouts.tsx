import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { bookText } from '../../shared/book'
import { drawnWords, NO_HANDOUTS, type HandoutsState, type HandoutView } from '../../shared/handouts'
import { markedParts } from '../../shared/handwriting'
import { paperClass, paperHtml, paragraphs } from '../../shared/paperHtml'
import type { SheetsState } from '../../shared/sheet'
import type { TableState } from '../../shared/ipc'

const BookView = lazy(() => import('./BookView').then((m) => ({ default: m.BookView })))

/** Letters and papers, live, in whichever window asks. */
export function usePapers(): HandoutsState {
  const [papers, setPapers] = useState<HandoutsState>(NO_HANDOUTS)
  useEffect(() => {
    let live = true
    let pushed = false
    const off = window.tabletop.handouts.onChange((s) => {
      pushed = true
      setPapers(s)
    })
    void window.tabletop.handouts.get().then((s) => live && !pushed && setPapers(s))
    return () => {
      live = false
      off()
    }
  }, [])
  return papers
}

/** Whom a paper can be shown to: the companions, and the people in the scene the player can see. */
export function peopleHere(state: TableState | null, sheets: SheetsState): string[] {
  const names = new Set(sheets.sheets.filter((s) => s.kind === 'companion').map((s) => s.name))
  if (state?.places.view.kind === 'card') for (const n of state.places.card?.npcs ?? []) names.add(n.name)
  else for (const t of state?.scene?.tokens ?? []) if (t.owner !== 'player' && (t.companion || t.npc)) names.add(t.name)
  return [...names]
}

/** The words with what was done to them, in easy type. */
function PlainWords({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split('\n').flatMap((line, i) => [
        ...(i ? ['\n'] : []),
        ...markedParts(line).map((p, k) => {
          const key = `${i}-${k}`
          return p.mark === 'struck' ? <s key={key}>{p.text}</s> : p.mark === 'under' ? <u key={key}>{p.text}</u> : p.mark === 'blotted' ? <i key={key}>(blotted out)</i> : p.text
        })
      ])}
    </>
  )
}

/** Narrower than this a paper is shown smaller, not written anew on a strip. */
const NARROWEST = 460

/** The paper itself. plain: easy type, the same words. where: tells two papers on one screen apart. */
export function Paper({ paper, plain, where = 'paper' }: { paper: HandoutView; plain?: boolean; where?: string }): JSX.Element {
  const room = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, high: 0 })
  useEffect(() => {
    const el = room.current
    if (!el) return
    // Scaled, not zoomed: a zoom leaves the filters at full strength, and small letters become unreadable.
    const seen = new ResizeObserver(() => {
      if (!el.clientWidth || !sheet.current) return
      const scale = Math.min(1, el.clientWidth / NARROWEST)
      const high = scale < 1 ? Math.ceil(sheet.current.offsetHeight * scale) : 0
      setFit((was) => (was.scale === scale && was.high === high ? was : { scale, high }))
    })
    seen.observe(el)
    if (sheet.current) seen.observe(sheet.current)
    return () => seen.disconnect()
  }, [plain])
  const html = useMemo(() => (plain ? '' : paperHtml(paper, where)), [paper, plain, where])
  // Everything the GM wrote is escaped in paperHtml.
  if (!plain)
    return (
      <div className="paper-room" ref={room} style={fit.high ? { height: fit.high } : undefined}>
        <div ref={sheet} className={paperClass(paper)} style={fit.scale < 1 ? { width: NARROWEST, transform: `scale(${fit.scale})`, transformOrigin: '0 0' } : undefined} data-testid="paper" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    )
  const also = drawnWords(paper)
  return (
    <div className={paperClass(paper, true)} data-testid="paper">
      {paper.heading && <h2><PlainWords text={paper.heading} /></h2>}
      {paragraphs(paper.text).map((p, i) => (
        <p key={i}><PlainWords text={p} /></p>
      ))}
      {paper.sign && <p className="sign"><PlainWords text={paper.sign} /></p>}
      {also && <p className="also">{also}</p>}
    </div>
  )
}

/** A book to leaf through, or all its words in easy type. */
function BookPages({ paper, plain, onError }: { paper: HandoutView; plain: boolean; onError: (m: string) => void }): JSX.Element {
  const [cannot, setCannot] = useState(false)
  if (!plain && !cannot)
    return (
      <Suspense fallback={<div className="book-view" />}>
        <BookView paper={paper} onFail={() => setCannot(true)} onError={onError} />
      </Suspense>
    )
  return (
    <div className="handout-scroll book-plain">
      <div className="paper plainly" data-testid="paper">
        {paper.book!.cover.title && <h2>{paper.book!.cover.title}</h2>}
        {bookText(paper.book!).map((p, i) => (
          <section key={i}>
            {p.number && <h3>Page {p.number}</h3>}
            {paragraphs(p.words).map((t, k) => (
              <p key={k}>{t}</p>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}

/** Pick another paper they have, to lay beside this one. */
function CompareWith(props: { paper: HandoutView; kept: HandoutView[]; value: string; onPick: (id: string) => void }): JSX.Element | null {
  const others = props.kept.filter((p) => p.id !== props.paper.id && !p.gone && !p.book)
  if (props.paper.book || !others.length) return null
  return (
    <select className="compare-with" value={props.value} onChange={(e) => props.onPick(e.target.value)} aria-label="Lay another paper beside it" data-testid="paper-compare">
      <option value="">{props.value ? 'Only this paper' : 'Compare with…'}</option>
      {others.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
}

function ShowTo(props: { paper: HandoutView; people: string[]; onError: (m: string) => void; onDone?: () => void }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [other, setOther] = useState('')
  const show = (to: string): void => {
    setOpen(false)
    void window.tabletop.handouts.act(props.paper.id, { type: 'show', to }).then((r) => {
      if (!r.ok) props.onError(r.error ?? 'That did not work.')
      else if (r.gm === 'off') props.onError("The GM console isn't running, so the GM didn't hear that.")
      else props.onDone?.()
    })
  }
  return (
    <>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} data-testid="paper-show">
        Show it to someone…
      </button>
      {open && (
        <div className="send-who">
          {props.people.map((n) => (
            <button key={n} onClick={() => show(n)}>
              {n}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (other.trim()) show(other.trim())
            }}
          >
            <input value={other} maxLength={80} onChange={(e) => setOther(e.target.value)} placeholder="Someone else…" data-testid="paper-show-other" />
          </form>
        </div>
      )}
    </>
  )
}

/** The papers the GM has put in their hands, one at a time, over whatever tab they are on. */
export function HandoutOverlay(props: { state: TableState | null; sheets: SheetsState; onError: (m: string) => void }): JSX.Element | null {
  const { open, kept } = usePapers()
  const [topId, setTopId] = useState('')
  const paper = open.find((p) => p.id === topId) ?? open[0]
  const [plain, setPlain] = useState(false)
  const [besideId, setBesideId] = useState('')
  useEffect(() => {
    setPlain(false)
    setBesideId('')
  }, [paper?.id])
  if (!paper) return null
  const beside = kept.find((p) => p.id === besideId && p.id !== paper.id && !p.gone)
  const act = (type: 'keep' | 'leave'): void => {
    void window.tabletop.handouts.act(paper.id, { type }).then((r) => {
      if (!r.ok) props.onError(r.error ?? 'That did not work.')
    })
  }
  return (
    <div className={`handout-back ${beside ? 'two' : ''} ${paper.book ? 'book' : ''}`} data-testid="handout">
      {paper.book ? (
        <BookPages paper={paper} plain={plain} onError={props.onError} />
      ) : (
        <div className="handout-scroll">
          <Paper paper={paper} plain={plain} where="open" />
        </div>
      )}
      {beside && (
        <div className="handout-scroll">
          <Paper paper={beside} plain={plain} where="beside" />
        </div>
      )}
      <aside className="handout-side">
        <h4>{paper.name}</h4>
        {paper.look && <p>{paper.look}</p>}
        {open.length > 1 && (
          <button onClick={() => setTopId(open[(open.indexOf(paper) + 1) % open.length].id)} data-testid="paper-next">
            Paper {open.indexOf(paper) + 1} of {open.length}: see the next
          </button>
        )}
        <button className="primary" onClick={() => act('keep')} data-testid="paper-keep">
          {paper.kept ? 'Put it away' : 'Keep it'}
        </button>
        <ShowTo paper={paper} people={peopleHere(props.state, props.sheets)} onError={props.onError} onDone={() => act('keep')} />
        <button onClick={() => setPlain((p) => !p)} aria-pressed={plain} data-testid="paper-plain">
          {plain ? `Show the ${paper.book ? 'book' : 'paper'}` : 'Plain text'}
        </button>
        <CompareWith paper={paper} kept={kept} value={beside?.id ?? ''} onPick={setBesideId} />
        {!paper.kept && (
          <button onClick={() => act('leave')} data-testid="paper-leave">
            Put it down
          </button>
        )}
        <p className="muted hint">You can read them all again in the Journal, also those you put down.</p>
      </aside>
    </div>
  )
}

/** One paper they have or has read, as a journal page. */
export function PaperPage(props: { paper: HandoutView; kept: HandoutView[]; people: string[]; onError: (m: string) => void }): JSX.Element {
  const { paper } = props
  const [plain, setPlain] = useState(false)
  const [besideId, setBesideId] = useState('')
  useEffect(() => setBesideId(''), [paper.id])
  const beside = props.kept.find((p) => p.id === besideId && p.id !== paper.id && !p.gone)
  return (
    <>
      <header className="page-head">
        <h1 data-testid="journal-title">{paper.name}</h1>
        <span className="muted small">
          {paper.day ? `Day ${paper.day}` : ''}
          {paper.gone ? ` · you no longer have it: ${paper.gone}` : paper.kept ? '' : " · you read it and didn't keep it"}
        </span>
        <span className="spacer" />
        <button onClick={() => setPlain((p) => !p)} aria-pressed={plain}>
          {plain ? `Show the ${paper.book ? 'book' : 'paper'}` : 'Plain text'}
        </button>
        <CompareWith paper={paper} kept={props.kept} value={beside?.id ?? ''} onPick={setBesideId} />
        {paper.kept && !paper.gone && <ShowTo paper={paper} people={props.people} onError={props.onError} />}
      </header>
      {paper.look && <p className="muted">{paper.look}</p>}
      {beside ? (
        <div className="paper-pair">
          <section>
            <h4>{paper.name}</h4>
            <Paper paper={paper} plain={plain} where="page" />
          </section>
          <section>
            <h4>{beside.name}</h4>
            <Paper paper={beside} plain={plain} where="beside" />
          </section>
        </div>
      ) : paper.book ? (
        <BookPages paper={paper} plain={plain} onError={props.onError} />
      ) : (
        <Paper paper={paper} plain={plain} where="page" />
      )}
    </>
  )
}
