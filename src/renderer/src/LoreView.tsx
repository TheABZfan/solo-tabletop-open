import { useEffect, useRef, useState } from 'react'
import { useKept } from './keep'
import type { LoreHit, LoreRead, WorldView } from '../../shared/world'
import { Markdown } from './Markdown'

/**
 * The Lore tab: the public lore of the world this campaign is set in. Search it, browse each document's contents,
 * read a section. "GM only" files never reach this tab.
 */
export function LoreView(props: { open: { ref: string; n: number } | null; onToast: (m: string) => void }): JSX.Element {
  const [view, setView] = useState<WorldView | null>(null)
  const [query, setQuery] = useKept('lore:query', '')
  const [hits, setHits] = useState<LoreHit[] | null>(null)
  const [reading, setReading] = useKept<LoreRead | null>('lore:reading', null)
  const [expanded, setExpanded] = useKept<Set<string>>('lore:expanded', () => new Set())
  /** The last page asked for from elsewhere that was opened: coming back to the tab doesn't open it again. */
  const [opened, setOpened] = useKept<number | null>('lore:opened', null)
  const page = useRef<HTMLDivElement>(null)
  const seq = useRef(0)

  useEffect(() => {
    void window.tabletop.world.view().then(setView)
  }, [])

  const read = async (ref: string, quiet = false): Promise<void> => {
    const r = await window.tabletop.world.read(ref)
    if (!r) {
      if (!quiet) props.onToast(`There is no lore about "${ref}" yet.`)
      return
    }
    setReading(r)
    setExpanded((e) => new Set(e).add(r.id.split('/')[0]))
    page.current?.scrollTo({ top: 0 })
  }

  // Opened from somewhere else (a map place's "Read about it").
  useEffect(() => {
    if (!props.open || props.open.n === opened) return
    setOpened(props.open.n)
    void read(props.open.ref)
  }, [props.open?.n]) // eslint-disable-line react-hooks/exhaustive-deps

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setHits(null)
      return
    }
    const n = ++seq.current
    const t = setTimeout(() => {
      void window.tabletop.world.search(q).then((h) => n === seq.current && setHits(h))
    }, 200)
    return () => clearTimeout(t)
  }, [query])

  if (!view) return <div className="notes-view lore-view muted">Loading…</div>
  if (!view.name) {
    return (
      <div className="notes-view lore-view" data-testid="lore-view">
        <div className="notes-page lore-empty">
          <h2>No world for this campaign</h2>
          <p>
            This campaign isn't set in one of your worlds. To link one, open <b>Campaigns → This campaign</b> and pick a world. Your worlds live in{' '}
            <code>{view.worldsDir}</code>, one folder each.
          </p>
          {view.worlds.length > 0 && <p className="muted">Worlds found: {view.worlds.join(', ')}.</p>}
        </div>
      </div>
    )
  }

  const toggle = (id: string): void =>
    setExpanded((e) => {
      const n = new Set(e)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="notes-view journal lore-view" data-testid="lore-view">
      <aside className="notes-list">
        <div className="lore-world">{view.name}</div>
        <input className="notes-search" placeholder="Search the lore" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="lore-search" />
        {hits !== null ? (
          <>
            <div className="notes-group-title">{hits.length ? `${hits.length} match${hits.length === 1 ? '' : 'es'}` : 'Nothing matches'}</div>
            {hits.map((h) => (
              <button key={h.id} className={`notes-item lore-hit ${reading?.id === h.id ? 'active' : ''}`} onClick={() => void read(h.id)} data-testid="lore-hit">
                <b>{h.title}</b>
                <span className="muted small"> {h.trail.slice(1).join(' › ') || h.trail[0]}</span>
                <span className="lore-excerpt small">{h.excerpt}</span>
              </button>
            ))}
          </>
        ) : (
          <>
            <div className="notes-group-title">Documents</div>
            {view.docs.map((d) => (
              <div key={d.id} className="lore-doc">
                <button
                  className={`notes-item ${reading?.id === d.toc[0]?.id ? 'active' : ''}`}
                  onClick={() => {
                    toggle(d.id)
                    if (d.toc[0]) void read(d.toc[0].id, true)
                  }}
                  title={d.error ? `Could not be read: ${d.error}` : `${d.file} · ${d.words.toLocaleString('en-GB')} words`}
                  data-testid={`lore-doc-${d.id}`}
                >
                  <span className="lore-caret">{expanded.has(d.id) ? '▾' : '▸'}</span> {d.title}
                  {d.error && <span className="muted small"> (can't be read)</span>}
                </button>
                {expanded.has(d.id) && (
                  <div className="lore-toc">
                    {d.toc.slice(1).map((t) => (
                      <button
                        key={t.id}
                        className={`notes-item lore-toc-item ${reading?.id === t.id ? 'active' : ''}`}
                        style={{ paddingLeft: 8 + Math.max(0, t.level - 2) * 12 }}
                        onClick={() => void read(t.id)}
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {!view.docs.length && <div className="muted small">No lore files yet. Put .md, .txt, .docx or .pdf files in the world's folder.</div>}
          </>
        )}
      </aside>
      <div className="notes-page lore-page" ref={page} data-testid="lore-page">
        {reading ? (
          <>
            <div className="lore-trail muted small">
              {reading.trail.map((t, i) => (
                <span key={i}>
                  {t}
                  {' › '}
                </span>
              ))}
            </div>
            <Markdown source={reading.text.replace(/^<!-- page \d+ -->\s*$/gm, '')} className="lore-text" />
            {reading.cut && (
              <div className="lore-more">
                <div className="notes-group-title">This part is long. Read on, one section at a time:</div>
                {reading.children.map((c) => (
                  <button key={c.id} className="notes-item" onClick={() => void read(c.id)}>
                    {c.title}
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="lore-empty">
            <h2>{view.name}</h2>
            <p className="muted">
              {view.docs.length} document{view.docs.length === 1 ? '' : 's'}, {view.docs.reduce((n, d) => n + d.words, 0).toLocaleString('en-GB')} words. Pick one on the left, or search
              for a place, person or faith.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
