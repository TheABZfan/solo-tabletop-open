import { PinIcon } from './Icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import { groupPeople } from '../../shared/people'
import type { ArtRecipe } from '../../shared/tokenArt'
import type { PlacesState } from '../../shared/ipc'
import { ArtThumb } from './TokenLook'
import { PaperPage, usePapers } from './Handouts'
import { drawnWords } from '../../shared/handouts'
import { readWords } from '../../shared/handwriting'
import { useKept } from './keep'
import type { JournalTab, NpcCard, NpcNote } from '../../shared/notes'
import { NPC_NOTE_MAX, initials } from '../../shared/notes'
import type { LogLine } from '../../shared/stage'
import { Markdown, assetUrl } from './Markdown'

// ---------------------------------------------------------------- journal

function groupTabs(tabs: JournalTab[]): { group: string; tabs: JournalTab[] }[] {
  const groups = new Map<string, JournalTab[]>()
  for (const t of tabs) groups.set(t.group, [...(groups.get(t.group) ?? []), t])
  return [...groups.entries()]
    .map(([group, list]) => ({ group, tabs: list, min: Math.min(...list.map((t) => (t.pinned ? -1e9 : t.order))) }))
    .sort((a, b) => a.min - b.min || a.group.localeCompare(b.group))
    .map(({ group, tabs }) => ({ group, tabs }))
}

function matches(t: { title?: string; name?: string; body: string; tags?: string[] }, q: string): boolean {
  if (!q) return true
  const k = q.toLowerCase()
  return [t.title, t.name, t.body, ...(t.tags ?? [])].some((x) => x?.toLowerCase().includes(k))
}

/** Which journal groups the player has folded, per campaign, kept on this PC. */
const foldKey = (scope: string): string => `journal-folded:${scope}`
function readFolded(scope: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(foldKey(scope)) ?? '[]') as unknown
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}
function writeFolded(scope: string, folded: Set<string>): void {
  try {
    if (folded.size) localStorage.setItem(foldKey(scope), JSON.stringify([...folded]))
    else localStorage.removeItem(foldKey(scope))
  } catch {
    // storage off: folding just isn't remembered
  }
}

/** Unsaved journal edits are kept on this PC until saved or discarded (autosave of drafts). */
interface JournalDraft {
  body: string
  base: string | null
  time: number
}
const draftKey = (scope: string, id: string): string => `journal-draft:${scope}:${id}`
function readDraft(scope: string, id: string): JournalDraft | null {
  try {
    const v = JSON.parse(localStorage.getItem(draftKey(scope, id)) ?? 'null') as JournalDraft | null
    return v && typeof v.body === 'string' ? v : null
  } catch {
    return null
  }
}
function writeDraft(scope: string, id: string, d: JournalDraft | null): void {
  try {
    if (d) localStorage.setItem(draftKey(scope, id), JSON.stringify(d))
    else localStorage.removeItem(draftKey(scope, id))
  } catch {
    // storage full or off: the draft just isn't kept
  }
}

/** Handouts, listed above the pages: those they have, and those they put down. */
const PAPERS = 'Letters and papers'
const READ = 'Read, not kept'

export function JournalView(props: {
  tabs: JournalTab[]
  /** Which campaign the drafts belong to. */
  draftScope: string
  openId: string | null
  onOpen: (id: string) => void
  onLink: (target: string) => void
  onError: (m: string) => void
  /** Whom a letter can be shown to. */
  people: string[]
}): JSX.Element {
  const { tabs } = props
  const { kept, read } = usePapers()
  const papers = [...kept, ...read]
  const [paperId, setPaperId] = useKept<string | null>('journal:paper', null)
  const paper = papers.find((p) => p.id === paperId) ?? null
  // Opening a page (here or from a link) puts the letter away.
  const pageWas = useRef(props.openId)
  useEffect(() => {
    if (pageWas.current === props.openId) return
    pageWas.current = props.openId
    setPaperId(null)
  }, [props.openId, setPaperId])
  const [q, setQ] = useKept('journal:query', '')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [base, setBase] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const [conflict, setConflict] = useState<{ body: string; version: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [restored, setRestored] = useState<number | null>(null)
  const tab = tabs.find((t) => t.id === props.openId) ?? tabs[0] ?? null
  const shown = tabs.filter((t) => matches(t, q))
  const shownPapers = papers.filter((p) => !q || `${p.name} ${p.heading ?? ''} ${readWords(p.text)} ${p.sign ?? ''} ${drawnWords(p)}`.toLowerCase().includes(q.trim().toLowerCase()))
  const scope = props.draftScope
  const groups = groupTabs(shown)

  // Folded groups (LEDGER with eighty sessions...). Searching shows every match; opening a page opens its group.
  const [folded, setFolded] = useState<Set<string>>(() => readFolded(scope))
  const foldScope = useRef(scope)
  useEffect(() => {
    if (foldScope.current !== scope) {
      foldScope.current = scope
      setFolded(readFolded(scope))
    }
  }, [scope])
  const setFold = (next: Set<string>): void => {
    setFolded(next)
    writeFolded(scope, next)
  }
  const toggleGroup = (group: string): void => {
    const next = new Set(folded)
    if (next.has(group)) next.delete(group)
    else next.add(group)
    setFold(next)
  }
  const openGroup = tab?.group
  const lastOpened = useRef<string | null>(tab?.id ?? null)
  useEffect(() => {
    if (!tab || lastOpened.current === tab.id) return
    lastOpened.current = tab.id
    if (openGroup && folded.has(openGroup)) {
      const next = new Set(folded)
      next.delete(openGroup)
      setFold(next)
    }
    // Only when another page is opened here (a link, a new page), not when the player folds the group they're reading
    // or comes back to the Journal tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab?.id])
  const allFolded = groups.length > 1 && groups.every((g) => folded.has(g.group))

  // Switching pages leaves edit mode; unsaved edits stay as a draft and come back when the page is opened again.
  const lastId = useRef<string | null>(null)
  useEffect(() => {
    const key = `${scope}|${tab?.id ?? ''}`
    if (key !== lastId.current) {
      lastId.current = key
      setConflict(null)
      setPreview(false)
      const d = tab ? readDraft(scope, tab.id) : null
      if (tab && d && d.body !== tab.body) {
        setDraft(d.body)
        setBase(d.base)
        setEditing(true)
        setRestored(d.time)
      } else {
        if (tab && d) writeDraft(scope, tab.id, null)
        setEditing(false)
        setRestored(null)
      }
    }
  }, [tab?.id, tab, scope])

  // Keep the draft while typing (a moment after the last key).
  useEffect(() => {
    if (!editing || !tab) return
    const id = tab.id
    const t = setTimeout(() => writeDraft(scope, id, draft !== tab.body || (base && base !== tab.version) ? { body: draft, base, time: Date.now() } : null), 600)
    return () => clearTimeout(t)
  }, [editing, draft, base, tab, scope])

  const stopEditing = (): void => {
    if (tab) writeDraft(scope, tab.id, null)
    setEditing(false)
    setRestored(null)
  }

  /** The text the editor opened with: until the player types, a newer page simply replaces it. */
  const startBody = useRef<string | null>(null)

  // The GM (or anyone) changed the page while the player is editing it.
  useEffect(() => {
    if (editing && tab && base && tab.version !== base && !conflict && tab.body !== draft) {
      if (startBody.current !== null && draft === startBody.current) {
        // Nothing typed yet (e.g. their own tick landed just after they pressed Edit): take the new page, no question.
        startBody.current = tab.body
        setDraft(tab.body)
        setBase(tab.version)
        return
      }
      setConflict({ body: tab.body, version: tab.version })
    }
  }, [editing, tab, base, conflict, draft])

  const startEdit = (): void => {
    if (!tab) return
    startBody.current = tab.body
    setDraft(tab.body)
    setBase(tab.version)
    // Start from the page as it is on disk now (a tick or a GM change may not have reached the window yet).
    const id = tab.id
    void window.tabletop.notes.get().then((n) => {
      const fresh = n.journal.find((t) => t.id === id)
      if (!fresh || fresh.version === tab.version) return
      setDraft((d) => {
        if (d !== startBody.current) return d
        startBody.current = fresh.body
        setBase(fresh.version)
        return fresh.body
      })
    })
    setPreview(false)
    setConflict(null)
    setRestored(null)
    setEditing(true)
  }

  const save = async (force = false): Promise<void> => {
    if (!tab) return
    setBusy(true)
    const r = await window.tabletop.notes.saveTab(tab.id, draft, force ? null : base)
    setBusy(false)
    if (r.ok) {
      stopEditing()
      setConflict(null)
      return
    }
    if (r.conflict) setConflict(r.conflict)
    else props.onError(r.error)
  }

  const [newTitle, setNewTitle] = useState<string | null>(null)
  const newPage = async (): Promise<void> => {
    const title = newTitle?.trim()
    setNewTitle(null)
    if (!title) return
    const r = await window.tabletop.notes.newTab(title)
    if (!r.ok) props.onError(r.error)
    else if (r.id) props.onOpen(r.id)
  }

  return (
    <div className="notes-view journal" data-testid="journal-view">
      <aside className="notes-list">
        <input className="notes-search" placeholder="Search the journal" value={q} onChange={(e) => setQ(e.target.value)} data-testid="journal-search" />
        {newTitle === null ? (
          <button className="new-page" onClick={() => setNewTitle('')} data-testid="journal-new">
            + New page
          </button>
        ) : (
          <form
            className="new-page-form"
            onSubmit={(e) => {
              e.preventDefault()
              void newPage()
            }}
          >
            <input autoFocus placeholder="Title of the new page" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setNewTitle(null)} data-testid="journal-new-title" />
            <button type="submit">Add</button>
          </form>
        )}
        {groups.length > 1 && !q && (
          <button className="fold-all" onClick={() => setFold(allFolded ? new Set() : new Set(groups.map((g) => g.group)))} data-testid="journal-fold-all">
            {allFolded ? 'Open all groups' : 'Fold all groups'}
          </button>
        )}
        {[
          { title: PAPERS, id: 'papers', list: shownPapers.filter((p) => p.kept) },
          { title: READ, id: 'papers-read', list: shownPapers.filter((p) => !p.kept) }
        ].map(
          ({ title, id, list }) =>
            list.length > 0 && (
              <div key={id} className={`notes-group ${folded.has(title) && !q ? 'folded' : ''}`} data-testid={`${id}-group`}>
                <button className="notes-group-title" onClick={() => toggleGroup(title)} aria-expanded={!folded.has(title)} data-testid={`${id}-title`}>
                  <span className="caret">{folded.has(title) && !q ? '▸' : '▾'}</span>
                  <span className="name">{title}</span>
                  <span className="count">{list.length}</span>
                </button>
                {(!folded.has(title) || q) &&
                  list.map((p) => (
                    <button key={p.id} className={`notes-item ${p.id === paper?.id ? 'active' : ''} ${p.gone ? 'gone' : ''}`} onClick={() => setPaperId(p.id)} data-testid="paper-item">
                      {p.name}
                    </button>
                  ))}
              </div>
            )
        )}
        {groups.map((g) => {
          const isFolded = folded.has(g.group) && !q
          return (
            <div key={g.group} className={`notes-group ${isFolded ? 'folded' : ''}`}>
              <button
                className="notes-group-title"
                onClick={() => toggleGroup(g.group)}
                aria-expanded={!isFolded}
                title={isFolded ? 'Show these pages' : 'Fold these pages away'}
                data-testid="journal-group"
                data-group={g.group}
              >
                <span className="caret">{isFolded ? '▸' : '▾'}</span>
                <span className="name">{g.group}</span>
                <span className="count">{g.tabs.length}</span>
              </button>
              {!isFolded && g.tabs.map((t) => (
                <button
                  key={t.id}
                  className={`notes-item ${t.id === tab?.id && !paper ? 'active' : ''}`}
                  onClick={() => {
                    setPaperId(null)
                    props.onOpen(t.id)
                  }}
                  data-testid="journal-tab"
                  data-tab-id={t.id}
                >
                  {t.pinned && <span className="pin" title="Pinned"><PinIcon /></span>}
                  {t.title}
                </button>
              ))}
            </div>
          )
        })}
        {!shown.length && !shownPapers.length && <div className="muted small">{tabs.length ? 'Nothing matches.' : 'No journal pages yet. The GM writes them as the story goes.'}</div>}
      </aside>
      <article className="notes-page">
        {paper ? (
          <PaperPage paper={paper} kept={kept} people={props.people} onError={props.onError} />
        ) : tab ? (
          <>
            <header className="page-head">
              <h1 data-testid="journal-title">{tab.title}</h1>
              <span className="muted small">{tab.group}</span>
              <span className="spacer" />
              {!editing ? (
                <button onClick={startEdit} data-testid="journal-edit">
                  Edit
                </button>
              ) : (
                <>
                  <button onClick={() => setPreview((p) => !p)} data-testid="journal-preview">
                    {preview ? 'Write' : 'Preview'}
                  </button>
                  <button onClick={stopEditing} title="Throw away your changes to this page" data-testid="journal-cancel">
                    Cancel
                  </button>
                  <button className="primary" disabled={busy} onClick={() => void save()} data-testid="journal-save">
                    Save
                  </button>
                </>
              )}
            </header>
            {restored !== null && editing && !conflict && (
              <div className="banner info" role="status" data-testid="journal-restored">
                Your unsaved changes from {new Date(restored).toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })} are back. Save
                them, or
                <button onClick={stopEditing} data-testid="journal-discard">
                  Discard them
                </button>
              </div>
            )}
            {conflict && editing && (
              <div className="banner warn conflict" role="alert" data-testid="journal-conflict">
                This page changed while you were editing. Keep mine, or load theirs?
                <button onClick={() => void save(true)} data-testid="conflict-keep">
                  Keep mine
                </button>
                <button
                  onClick={() => {
                    setDraft(conflict.body)
                    setBase(conflict.version)
                    setConflict(null)
                  }}
                  data-testid="conflict-theirs"
                >
                  Load theirs
                </button>
              </div>
            )}
            {editing && !preview ? (
              <textarea className="page-editor" value={draft} onChange={(e) => setDraft(e.target.value)} spellCheck data-testid="journal-editor" />
            ) : (
              <Markdown
                source={editing ? draft : tab.body}
                onLink={props.onLink}
                onToggleTask={
                  editing
                    ? undefined
                    : (line, checked, el) => {
                        void window.tabletop.notes.toggleTask(tab.id, line, checked, tab.version).then((r) => {
                          if (!r.ok) {
                            el.checked = !checked
                            props.onError(r.error)
                          }
                        })
                      }
                }
              />
            )}
          </>
        ) : (
          <div className="muted">No page open.</div>
        )}
      </article>
    </div>
  )
}

// ---------------------------------------------------------------- NPCs

/** A person's picture: the portrait on their card, their sprite, or their initials. */
export function Portrait({ card, size, face }: { card: Pick<NpcCard, 'name' | 'portrait' | 'attitude'>; size: number; face?: ArtRecipe }): JSX.Element {
  const url = card.portrait ? assetUrl(card.portrait) : null
  const [broken, setBroken] = useState(false)
  if (url && !broken) return <img className="portrait" src={url} alt="" width={size} height={size} onError={() => setBroken(true)} />
  const letters = (
    <div className={`portrait initials ${card.attitude ?? ''}`} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(card.name)}
    </div>
  )
  if (!face) return letters
  return (
    <span className="face" style={{ width: size, height: size }}>
      <ArtThumb art={face} fallback={letters} />
    </span>
  )
}

const GROUP_BY = { place: 'Place', attitude: 'Attitude', faction: 'Group they belong to', none: 'Nothing' } as const
const SHOW = { all: 'Everyone', friendly: 'Friendly', neutral: 'Neutral', hostile: 'Hostile', alive: 'The living', gone: 'Dead or missing' } as const
const SORT = { name: 'Name', met: 'Met most recently' } as const

export function NpcView(props: {
  cards: NpcCard[]
  faces: Record<string, ArtRecipe>
  companions: string[]
  places: PlacesState | null
  openId: string | null
  fresh: Set<string>
  onOpen: (id: string | null) => void
  onLink: (target: string) => void
  onError: (m: string) => void
}): JSX.Element {
  const [q, setQ] = useKept('npcs:query', '')
  const [tag, setTag] = useKept<string | null>('npcs:tag', null)
  const [by, setBy] = useKept<keyof typeof GROUP_BY>('npcs:by', 'place')
  const [show, setShow] = useKept<keyof typeof SHOW>('npcs:show', 'all')
  const [sort, setSort] = useKept<keyof typeof SORT>('npcs:sort', 'name')
  const tags = useMemo(() => [...new Set(props.cards.flatMap((c) => c.tags))].sort(), [props.cards])
  const gone = (c: NpcCard): boolean => c.status === 'dead' || c.status === 'missing'
  const shown = props.cards.filter(
    (c) => matches(c, q) && (!tag || c.tags.includes(tag)) && (show === 'all' || (show === 'alive' ? !gone(c) : show === 'gone' ? gone(c) : (c.attitude ?? 'neutral') === show))
  )
  if (sort === 'met') shown.sort((a, b) => (b.met ?? 0) - (a.met ?? 0) || a.name.localeCompare(b.name))
  const groups = groupPeople(shown, { by, companions: props.companions, places: props.places, everyone: props.cards })
  const card = props.cards.find((c) => c.id === props.openId) ?? null

  return (
    <div className="notes-view npcs" data-testid="npc-view">
      {card ? (
        <NpcDetail key={card.id} card={card} face={props.faces[card.id]} onBack={() => props.onOpen(null)} onLink={props.onLink} onError={props.onError} />
      ) : (
        <div className="npc-browser">
          <div className="npc-filters">
            <input className="notes-search" placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} data-testid="npc-search" />
            <Pick label="Group by" value={by} options={GROUP_BY} onChange={setBy} testId="npc-by" />
            <Pick label="Show" value={show} options={SHOW} onChange={setShow} testId="npc-show" />
            <Pick label="Sort" value={sort} options={SORT} onChange={setSort} testId="npc-sort" />
            {tags.length > 0 && (
              <label>
                Tag
                <select value={tag ?? ''} onChange={(e) => setTag(e.target.value || null)} data-testid="npc-tag">
                  <option value="">Any</option>
                  {tags.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {groups.map((g) => (
            <section key={g.name} data-testid="npc-group" data-group={g.name}>
              {g.name && (
                <h2 className="npc-group-title">
                  {g.name} <span className="muted small">{g.here ? 'you are here' : ''}</span>
                </h2>
              )}
              <div className="npc-grid">
                {g.cards.map((c) => (
                  <button
                    key={c.id}
                    className={`npc-card ${props.fresh.has(c.id) ? 'fresh' : ''} ${c.status === 'dead' ? 'dead' : ''}`}
                    onClick={() => props.onOpen(c.id)}
                    title={c.met ? `Met on day ${c.met}` : undefined}
                    data-testid="npc-card"
                    data-card-id={c.id}
                  >
                    <Portrait card={c} size={72} face={props.faces[c.id]} />
                    <div className="npc-name">{c.name}</div>
                    <div className="npc-meta">
                      {c.attitude && <span className={`att ${c.attitude}`}>{c.attitude}</span>}
                      {c.status && c.status !== 'alive' && <span className="status-tag">{c.status}</span>}
                    </div>
                    {c.tags.length > 0 && <div className="npc-tags">{c.tags.join(' · ')}</div>}
                  </button>
                ))}
              </div>
            </section>
          ))}
          {!shown.length && props.cards.length > 0 && <div className="muted empty">Nobody matches.</div>}
          {!props.cards.length && <div className="muted empty">No one yet. People you meet appear here when the GM reveals them.</div>}
        </div>
      )}
    </div>
  )
}

function Pick<K extends string>(props: { label: string; value: K; options: Record<K, string>; onChange: (v: K) => void; testId: string }): JSX.Element {
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value as K)} data-testid={props.testId}>
        {(Object.keys(props.options) as K[]).map((k) => (
          <option key={k} value={k}>
            {props.options[k]}
          </option>
        ))}
      </select>
    </label>
  )
}

function NoteLine(props: { note: NpcNote; index: number; cardId: string; onError: (m: string) => void }): JSX.Element {
  const { note } = props
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note.text)
  useEffect(() => {
    if (!editing) setText(note.text)
  }, [note.text, editing])
  const send = async (edit: Parameters<typeof window.tabletop.notes.npcNote>[1]): Promise<boolean> => {
    const r = await window.tabletop.notes.npcNote(props.cardId, edit)
    if (!r.ok) props.onError(r.error)
    return r.ok
  }
  return (
    <li className={`npc-note by-${note.by}`} data-testid="npc-note">
      <span className={`note-by ${note.by}`}>{note.by === 'gm' ? 'GM' : 'You'}</span>
      {editing ? (
        <form
          className="note-edit"
          onSubmit={(e) => {
            e.preventDefault()
            void send({ action: 'edit', index: props.index, text, was: note.text }).then((ok) => ok && setEditing(false))
          }}
        >
          <input value={text} maxLength={NPC_NOTE_MAX} autoFocus onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setEditing(false)} data-testid="npc-note-edit" />
          <button type="submit" className="small primary">
            Save
          </button>
          <button type="button" className="small" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          <span className="note-text">{note.text}</span>
          <button className="icon tiny" title="Edit" onClick={() => setEditing(true)} data-testid="npc-note-edit-btn">
            ✎
          </button>
          <button
            className="icon tiny"
            title="Delete"
            onClick={() => window.confirm(`Delete this note?\n\n${note.text}`) && void send({ action: 'delete', index: props.index, was: note.text })}
            data-testid="npc-note-delete"
          >
            ×
          </button>
        </>
      )}
    </li>
  )
}

function NpcNotesTab(props: { card: NpcCard; onError: (m: string) => void }): JSX.Element {
  const [text, setText] = useState('')
  const add = async (): Promise<void> => {
    if (!text.trim()) return
    const r = await window.tabletop.notes.npcNote(props.card.id, { action: 'add', text })
    if (!r.ok) props.onError(r.error)
    else setText('')
  }
  return (
    <section className="npc-notes">
      <form
        className="note-add"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          value={text}
          maxLength={NPC_NOTE_MAX}
          placeholder={`Add a note about ${props.card.name}…`}
          onChange={(e) => setText(e.target.value)}
          data-testid="npc-note-input"
        />
        <button type="submit" className="primary" disabled={!text.trim()} data-testid="npc-note-add">
          Add
        </button>
      </form>
      <ul className="npc-note-list">
        {props.card.notes.map((n, i) => (
          <NoteLine key={`${i}-${n.text}`} note={n} index={i} cardId={props.card.id} onError={props.onError} />
        ))}
      </ul>
      {!props.card.notes.length && <div className="muted small">No notes yet. Short reminders work best, one per line. The GM can add and change them too.</div>}
    </section>
  )
}

function NpcDetail(props: { card: NpcCard; face?: ArtRecipe; onBack: () => void; onLink: (t: string) => void; onError: (m: string) => void }): JSX.Element {
  const { card } = props
  const [tab, setTab] = useState<'card' | 'notes'>('card')
  return (
    <div className="npc-detail" data-testid="npc-detail" data-card-id={card.id}>
      <button className="back" onClick={props.onBack}>
        ← All people
      </button>
      <header className="npc-head">
        <Portrait card={card} size={96} face={props.face} />
        <div>
          <h1>{card.name}</h1>
          <div className="npc-facts">
            {card.attitude && <span className={`att ${card.attitude}`}>{card.attitude}</span>}
            {card.status && <span className="status-tag">{card.status}</span>}
            {card.faction && <span>Faction: {card.faction}</span>}
            {card.location && <span>Location: {card.location}</span>}
          </div>
          {card.tags.length > 0 && <div className="npc-tags">{card.tags.join(' · ')}</div>}
        </div>
      </header>
      <nav className="npc-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'card'} className={tab === 'card' ? 'active' : ''} onClick={() => setTab('card')} data-testid="npc-tab-card">
          Card
        </button>
        <button role="tab" aria-selected={tab === 'notes'} className={tab === 'notes' ? 'active' : ''} onClick={() => setTab('notes')} data-testid="npc-tab-notes">
          Notes{card.notes.length ? <span className="badge quiet">{card.notes.length}</span> : null}
        </button>
      </nav>
      {tab === 'card' ? <Markdown source={card.body} onLink={props.onLink} /> : <NpcNotesTab card={card} onError={props.onError} />}
    </div>
  )
}

// ---------------------------------------------------------------- log

function clock(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const LOG_KINDS = [
  ['all', 'Everything'],
  ['rolls', 'Rolls'],
  ['story', 'Narration'],
  ['events', 'What happened']
] as const
type LogKind = (typeof LOG_KINDS)[number][0]

const logKind = (l: LogLine): LogKind => (l.kind === 'roll' ? 'rolls' : l.kind === 'say' ? 'story' : 'events')

export function LogView({ lines: all }: { lines: LogLine[] }): JSX.Element {
  const [only, setOnly] = useKept<LogKind>('log:only', 'all')
  const lines = only === 'all' ? all : all.filter((l) => logKind(l) === only)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Newer Chromium returns a promise from scrollIntoView; an effect must not return it.
    void end.current?.scrollIntoView({ block: 'end' })
  }, [lines.length, only])
  return (
    <div className="notes-view log-view" data-testid="log-view">
      <h1>Table log</h1>
      <p className="muted small">Everything that happened at the table, in order. Also saved in the journal as the day's Session log.</p>
      <div className="log-filter" role="group" aria-label="Show">
        {LOG_KINDS.map(([k, label]) => (
          <button key={k} className={`chip ${only === k ? 'active' : ''}`} aria-pressed={only === k} onClick={() => setOnly(k)} data-testid={`log-${k}`}>
            {label}
          </button>
        ))}
      </div>
      <ol className="log-lines">
        {lines.map((l) => (
          <li key={l.seq} className={`log-line ${l.who} ${l.kind}`} data-testid="log-line">
            <span className="time">{clock(l.time)}</span>
            <span className="text">{l.text}</span>
          </li>
        ))}
      </ol>
      {!lines.length && <div className="muted">{all.length ? 'None of these lately.' : 'Nothing yet.'}</div>}
      <div ref={end} />
    </div>
  )
}
