import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '../SheetParts'
import type { Ctx } from './context'
import type { Pf2eWizardView, Picks, Slot } from '../../../shared/pf2eBuild'
import { PF2E_ATTRS, PF2E_ATTR_NAMES } from '../../../shared/pf2eClasses'

// 2e's Level up wizard. On a sheet with no build yet it is the level 1 character builder (ancestry, background,
// class, boosts, skills, feats, spells); afterwards it takes one level at a time. Nothing changes until the last page.

type Page = 'origins' | 'class' | 'attributes' | 'skills' | 'feats' | 'finish' | 'features' | 'choices' | 'review'
const BUILD_PAGES: { id: Page; label: string }[] = [
  { id: 'origins', label: 'Origins' },
  { id: 'class', label: 'Class' },
  { id: 'attributes', label: 'Attributes' },
  { id: 'skills', label: 'Skills' },
  { id: 'feats', label: 'Feats and spells' },
  { id: 'finish', label: 'Finish' },
  { id: 'review', label: 'Review' }
]
const LEVEL_PAGES: { id: Page; label: string }[] = [
  { id: 'features', label: 'What you gain' },
  { id: 'choices', label: 'Choices' },
  { id: 'review', label: 'Review' }
]

const signed = (n: number): string => (n >= 0 ? `+${n}` : `${n}`)
const listOf = (v: string | string[] | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : [])

function answered(s: Slot, v: string | string[] | undefined): boolean {
  const got = listOf(v).filter((x) => x.trim())
  if (s.optional) return s.kind === 'spells' ? got.length <= (s.count ?? 1) : true
  if (s.kind === 'multi') return got.length === (s.count ?? 1) && (!s.distinct || new Set(got).size === got.length)
  return got.length > 0
}

export function Pf2eLevelUpDialog({ c, onClose }: { c: Ctx; onClose: () => void }): JSX.Element {
  const sheetId = c.sheet.id
  const [view, setView] = useState<Pf2eWizardView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picks, setPicks] = useState<Picks>({})
  const [page, setPage] = useState<Page | null>(null)
  const [preview, setPreview] = useState<{ lines: string[]; hpGain: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const seq = useRef(0)
  const [force, setForce] = useState<'build' | undefined>(undefined)
  const mode = force ?? view?.mode

  useEffect(() => {
    const n = ++seq.current
    void window.tabletop.pf2eLevelUp.view(sheetId, picks, mode).then((r) => {
      if (n !== seq.current) return
      if (r.ok) {
        setView(r.value)
        setError(null)
        setPage((p) => p ?? (r.value.mode === 'build' ? 'origins' : 'features'))
      } else setError(r.error)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetId, JSON.stringify(picks), force])

  const order = mode === 'build' ? BUILD_PAGES : LEVEL_PAGES
  const slots: Slot[] = useMemo(() => (view?.mode === 'build' ? view.build?.slots : view?.plan?.slots) ?? [], [view])
  const pageSlots = (p: Page): Slot[] => (mode === 'build' ? slots.filter((s) => s.page === p) : p === 'choices' ? slots : [])
  const pageOk = (p: Page): boolean => pageSlots(p).every((s) => answered(s, picks[s.key]))
  const idx = order.findIndex((p) => p.id === page)
  const canReach = (i: number): boolean => order.slice(0, i).every((p) => pageOk(p.id))

  useEffect(() => {
    if (page !== 'review' || !mode) return
    setPreview(null)
    void window.tabletop.pf2eLevelUp.preview(sheetId, picks, mode).then((r) => (r.ok ? setPreview(r.value) : setError(r.error)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  const setPick = (key: string, v: string | string[] | undefined): void =>
    setPicks((old) => {
      const next = { ...old }
      if (v === undefined || (Array.isArray(v) && !v.length) || v === '') delete next[key]
      else next[key] = v
      return next
    })

  const title = mode === 'build' ? `Build a character: ${c.sheet.name}` : `Level up: ${c.sheet.name}`
  if (!view || !page) {
    return (
      <Dialog title={title} onClose={onClose} testId="pf2e-levelup-dialog" wide free>
        {error ? <p className="warn">{error}</p> : <p className="muted">Reading the class files…</p>}
        <div className="dialog-buttons">
          <button onClick={onClose}>Close</button>
        </div>
      </Dialog>
    )
  }
  const attrs = view.build?.attributes
  return (
    <Dialog title={title} onClose={onClose} testId="pf2e-levelup-dialog" wide free>
      <nav className="levelup-steps" aria-label="Steps">
        {order.map((p, i) => (
          <button key={p.id} className={p.id === page ? 'active' : ''} disabled={!canReach(i)} onClick={() => setPage(p.id)} data-testid={`pf2e-step-${p.id}`}>
            {i + 1}. {p.label}
          </button>
        ))}
      </nav>
      {error && (
        <p className="warn" data-testid="pf2e-error">
          {error}
        </p>
      )}
      {mode === 'build' && page === 'origins' && (
        <p className="muted small">This builds a new level 1 character on this sheet. Its numbers, features, actions and spells are replaced; the inventory, notes and picture stay. You can Undo it in one step.</p>
      )}
      {mode === 'build' && attrs && (page === 'attributes' || page === 'skills') && (
        <p className="pf2e-attrs" data-testid="pf2e-attrs">
          {PF2E_ATTRS.map((a) => (
            <span key={a}>
              {PF2E_ATTR_NAMES[a].slice(0, 3)} <strong>{signed(attrs[a])}</strong>{' '}
            </span>
          ))}
          <span className="muted">· HP {view.build!.hp}</span>
        </p>
      )}

      {page === 'features' && view.plan && (
        <div className="levelup-page levelup-features">
          <p>
            {view.plan.className} {view.plan.level}: <strong>+{view.plan.hpGain}</strong> hit points{view.plan.ranks.length ? '.' : ''}
          </p>
          {view.plan.ranks.length > 0 && (
            <ul>
              {view.plan.ranks.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
          {view.plan.features.map((f, i) => (
            <details key={i} open={!!f.text && f.text.length < 500}>
              <summary>
                <strong>{f.name}</strong> {f.ref && <span className="muted small">{f.ref}</span>}
              </summary>
              {f.text && <p className="levelup-text">{f.text}</p>}
            </details>
          ))}
          {view.plan.notes.length > 0 && (
            <ul className="levelup-notes">
              {view.plan.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          {view.plan.level === 2 && (
            <p className="muted small">
              New character, or this one was made by hand?{' '}
              <button
                className="link"
                onClick={() => {
                  setForce('build')
                  setPicks({})
                  setPage('origins')
                }}
                data-testid="pf2e-rebuild"
              >
                Build a new level 1 character instead
              </button>
            </p>
          )}
        </div>
      )}

      {page !== 'features' && page !== 'review' && (
        <div className="levelup-page">
          {pageSlots(page).map((s) => (
            <SlotBox key={s.key} s={s} value={picks[s.key]} set={(v) => setPick(s.key, v)} />
          ))}
          {pageSlots(page).length === 0 && <p className="muted">Nothing to choose here.</p>}
          {page === 'finish' && view.build?.notes.map((n) => <p key={n} className="muted small">{n}</p>)}
        </div>
      )}

      {page === 'review' && (
        <div className="levelup-page" data-testid="pf2e-review">
          {!preview ? (
            <p className="muted">Working it out…</p>
          ) : (
            <>
              <ul>
                {preview.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              <p className="muted small">The GM is told. You can Undo this in one step.</p>
            </>
          )}
        </div>
      )}
      {view.problems?.length ? <p className="muted small">Some files couldn't be read (the GM can fix them): {view.problems.join('; ')}</p> : null}

      <div className="dialog-buttons">
        <button onClick={onClose}>Cancel</button>
        {idx > 0 && <button onClick={() => setPage(order[idx - 1].id)}>Back</button>}
        {page !== 'review' ? (
          <button className="primary" disabled={!pageOk(page)} onClick={() => setPage(order[idx + 1].id)} data-testid="pf2e-next">
            Next
          </button>
        ) : (
          <button
            className="primary"
            disabled={!preview || busy}
            onClick={() => {
              setBusy(true)
              void window.tabletop.pf2eLevelUp.apply(sheetId, picks, mode!).then((r) => {
                setBusy(false)
                if (r.ok) onClose()
                else setError(r.error)
              })
            }}
            data-testid="pf2e-confirm"
          >
            {mode === 'build' ? 'Make the character' : 'Level up'}
          </button>
        )}
      </div>
    </Dialog>
  )
}

/** One question: radio list, several picks, a searchable feat or spell list, or free text. */
function SlotBox({ s, value, set }: { s: Slot; value: string | string[] | undefined; set: (v: string | string[] | undefined) => void }): JSX.Element {
  const [filter, setFilter] = useState('')
  const list = listOf(value)
  const need = s.count ?? 1
  const multi = s.kind === 'multi' || s.kind === 'spells'
  const opts = s.options ?? []
  const long = opts.length > 12
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase()
    const hits = f ? opts.filter((o) => o.label.toLowerCase().includes(f) || (o.note ?? '').toLowerCase().includes(f)) : opts
    // Keep the picked ones visible.
    const picked = opts.filter((o) => list.includes(o.value) && !hits.includes(o))
    return [...picked, ...hits].slice(0, 120)
  }, [filter, opts, list])
  const toggle = (v: string): void => {
    if (!multi) return set(v)
    if (list.includes(v)) set(list.filter((x) => x !== v))
    else if (list.length < need) set([...list, v])
  }
  return (
    <section className={`levelup-choice ${answered(s, value) ? 'done' : ''}`} data-testid={`pf2e-slot-${s.key}`}>
      <div className="levelup-choice-head">
        <strong>{s.label}</strong>
        {s.optional && <span className="muted small"> (optional)</span>}
        {multi && (
          <span className="muted small">
            {' '}
            {list.length}/{need}
          </span>
        )}
        {s.help && <div className="muted small">{s.help}</div>}
      </div>
      {s.kind === 'text' ? (
        <input className="pf2e-text" value={list[0] ?? ''} placeholder="Write it here" onChange={(e) => set(e.target.value || undefined)} data-testid={`pf2e-text-${s.key}`} />
      ) : (
        <>
          {long && <input className="pf2e-filter" value={filter} placeholder="Search…" onChange={(e) => setFilter(e.target.value)} data-testid={`pf2e-filter-${s.key}`} />}
          {opts.length === 0 && <p className="muted small">Nothing in the library fits here. Ask the GM.</p>}
          <div className={`levelup-options ${long ? 'pf2e-long' : ''}`}>
            {shown.map((o) => {
              const on = list.includes(o.value)
              return (
                <label key={o.value} className={`levelup-option ${on ? 'active' : ''}`}>
                  <input
                    type={multi ? 'checkbox' : 'radio'}
                    name={s.key}
                    checked={on}
                    disabled={multi && !on && list.length >= need}
                    onChange={() => toggle(o.value)}
                    data-testid={`pf2e-opt-${s.key}-${o.value}`}
                  />
                  <span>
                    <strong>{o.label}</strong>
                    {o.note && <span className="levelup-text small"> {o.note}</span>}
                  </span>
                </label>
              )
            })}
            {shown.length < opts.length && !filter && <p className="muted small">{opts.length - shown.length} more: search to find them.</p>}
          </div>
        </>
      )}
    </section>
  )
}
