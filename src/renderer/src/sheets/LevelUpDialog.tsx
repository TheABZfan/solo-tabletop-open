import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '../SheetParts'
import type { Ctx } from './context'
import { EidolonStep, useEidolonDraft } from './Eidolon'
import type { ChoiceView, LevelUpPreview, LevelUpView, Pick } from '../../../shared/levelUp'
import type { SheetClass } from '../../../shared/sheet'
import { ABILITIES, ABILITY_NAMES, classesSummary, skillName, type Ability } from '../../../shared/classes'

// The Level up wizard: class, hit points, what's new, choices, then a review. Nothing changes on
// the sheet until "Level up" on the last page, and that is one change you can Undo.

type Page = 'class' | 'hp' | 'features' | 'choices' | 'eidolon' | 'review'
const PAGES: { id: Page; label: string }[] = [
  { id: 'class', label: 'Class' },
  { id: 'hp', label: 'Hit points' },
  { id: 'features', label: 'New features' },
  { id: 'choices', label: 'Choices' },
  { id: 'eidolon', label: 'Eidolon' },
  { id: 'review', label: 'Review' }
]

const signed = (n: number): string => (n >= 0 ? `+${n}` : `${n}`)

/** Is this choice answered well enough to go on? */
function answered(c: ChoiceView, p: Pick | undefined): boolean {
  const need = c.count ?? 1
  if (c.kind === 'asi' || c.kind === 'feat') {
    if (!p || Array.isArray(p)) return !!c.optional
    if ('asi' in p) return Object.values(p.asi).reduce((n, v) => n + (v ?? 0), 0) === 2
    return !!p.feat.trim()
  }
  const list = Array.isArray(p) ? p.filter((x) => x.trim()) : []
  if (!list.length && c.optional) return true
  if ((c.kind === 'skill' || c.kind === 'expertise') && c.skills) return list.length === Math.min(need, c.skills.length)
  return list.length === need
}

export function LevelUpDialog({ c, onClose }: { c: Ctx; onClose: () => void }): JSX.Element {
  const sheetId = c.sheet.id
  const [view, setView] = useState<LevelUpView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState<Page>('class')
  const [classId, setClassId] = useState<string | null>(null)
  const [classes, setClasses] = useState<SheetClass[] | null>(null)
  // The sheet listed no classes, so they were read from its subtitle: keep showing them to check.
  const [guessed, setGuessed] = useState(false)
  const [allowed, setAllowed] = useState<Set<string>>(new Set())
  const [picks, setPicks] = useState<Record<string, Pick>>({})
  const [hpMode, setHpMode] = useState<'fixed' | 'roll'>('fixed')
  const [rolling, setRolling] = useState(false)
  const [preview, setPreview] = useState<LevelUpPreview | null>(null)
  const [busy, setBusy] = useState(false)

  // The subclass picked changes what the level brings, so ask again when it changes.
  const subKey = useMemo(() => view?.choices?.find((x) => x.kind === 'subclass')?.key, [view])
  const subPick = subKey ? JSON.stringify(picks[subKey] ?? null) : ''
  const skillPicks = JSON.stringify(Object.entries(picks).filter(([k]) => view?.choices?.find((x) => x.key === k)?.kind === 'skill'))
  const seq = useRef(0)
  useEffect(() => {
    const n = ++seq.current
    void window.tabletop.levelUp
      .view(sheetId, { ...(classId ? { classId } : {}), picks, ...(classes ? { classes } : {}) })
      .then((r) => {
        if (n !== seq.current) return
        if (r.ok) {
          setView(r.value)
          setError(null)
          if (!classes && r.value.guessed) {
            setClasses(r.value.classes)
            setGuessed(true)
          }
          if (r.value.hpRoll !== undefined) setHpMode('roll')
        } else setError(r.error)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetId, classId, subPick, skillPicks, JSON.stringify(classes)])

  const base = () => ({ classId: classId!, hp: hpMode === 'roll' ? ({ mode: 'roll' } as const) : ({ mode: 'fixed' } as const), picks, ...(classes ? { classes } : {}) })
  const choices = view?.classId ? (view.choices ?? []) : []
  const missing = choices.filter((x) => !answered(x, picks[x.key]))
  // A Summoner's Eidolon grows too: worked out once this level's own choices are made (they can raise Charisma or give a bond).
  const ready = !!classId && view?.classId === classId && missing.length === 0 && (hpMode === 'fixed' || view?.hpRoll !== undefined)
  const eid = useEidolonDraft((d) => (ready ? window.tabletop.levelUp.eidolon(sheetId, { ...base(), ...(d ? { eidolon: d } : {}) } as never) : Promise.resolve({ ok: true as const, value: null })), JSON.stringify([ready, classId, hpMode, picks, classes]))
  const req = () => ({ ...base(), ...(eid.view && eid.dirty ? { eidolon: eid.draft } : {}) })
  useEffect(() => {
    if (page !== 'review' || !classId) return
    setPreview(null)
    void window.tabletop.levelUp.preview(sheetId, req() as never).then((r) => (r.ok ? setPreview(r.value) : setError(r.error)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  const pageOk = (p: Page): boolean => {
    if (p === 'class') return !!classId && view?.classId === classId
    if (p === 'hp') return hpMode === 'fixed' || view?.hpRoll !== undefined
    if (p === 'choices') return missing.length === 0
    if (p === 'eidolon') return !!eid.view && (!eid.dirty || eid.view.problems.length === 0)
    return true
  }
  const order = PAGES.filter((p) => (p.id === 'choices' ? choices.length > 0 : p.id === 'eidolon' ? !!eid.view : true))
  const idx = order.findIndex((p) => p.id === page)
  const canReach = (i: number): boolean => order.slice(0, i).every((p) => pageOk(p.id))
  const go = (d: number) => setPage(order[Math.max(0, Math.min(order.length - 1, idx + d))].id)
  const setPick = (key: string, p: Pick | undefined) =>
    setPicks((old) => {
      const next = { ...old }
      if (p === undefined) delete next[key]
      else next[key] = p
      return next
    })

  const title = `Level up: ${c.sheet.name}`
  if (!view) {
    return (
      <Dialog title={title} onClose={onClose} testId="levelup-dialog" wide free>
        {error ? <p className="warn">{error}</p> : <p className="muted">Reading the class files…</p>}
        <div className="dialog-buttons">
          <button onClick={onClose}>Close</button>
        </div>
      </Dialog>
    )
  }

  const hpGain = (view.hpRoll !== undefined && hpMode === 'roll' ? view.hpRoll : (view.fixedHp ?? 0)) + (view.conMod ?? 0)
  return (
    <Dialog title={title} onClose={onClose} testId="levelup-dialog" wide free>
      <nav className="levelup-steps" aria-label="Steps">
        {order.map((p, i) => (
          <button key={p.id} className={p.id === page ? 'active' : ''} disabled={!canReach(i)} onClick={() => setPage(p.id)} data-testid={`levelup-step-${p.id}`}>
            {i + 1}. {p.label}
          </button>
        ))}
      </nav>
      {error && <p className="warn" data-testid="levelup-error">{error}</p>}

      {page === 'class' && (
        <div className="levelup-page">
          {guessed && classes && (
            <div className="levelup-guess" data-testid="levelup-guess">
              <p>
                Your sheet doesn't list its classes yet, so this was read from the subtitle. Check it; it's saved with this level.
              </p>
              {classes.map((k, i) => (
                <div key={i} className="levelup-row">
                  <strong>{k.name}</strong>
                  <label>
                    level{' '}
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={k.level}
                      onChange={(e) => setClasses(classes.map((x, j) => (j === i ? { ...x, level: Math.max(1, Math.min(20, Number(e.target.value) || 1)) } : x)))}
                      data-testid={`levelup-guess-level-${k.id}`}
                    />
                  </label>
                  {k.subclassName && <span className="muted">({k.subclassName})</span>}
                </div>
              ))}
            </div>
          )}
          <p>
            Now: <strong>{classesSummary(view.classes)}</strong>. Which class gets the new level?
          </p>
          <div className="levelup-classes">
            {view.classChoices.map((k) => {
              const ok = k.ok || allowed.has(k.id)
              return (
                <div key={k.id} className={`levelup-class ${classId === k.id ? 'active' : ''} ${ok ? '' : 'blocked'}`}>
                  <button
                    disabled={!ok}
                    onClick={() => {
                      setClassId(k.id)
                      setPicks({})
                      setPreview(null)
                    }}
                    data-testid={`levelup-class-${k.id}`}
                  >
                    <span className="levelup-class-name">{k.name}</span>
                    <span className="muted small">{k.current ? `level ${k.level} → ${k.level + 1}` : `new class (${k.source})`}</span>
                  </button>
                  {!k.ok && (
                    <label className="small muted">
                      {k.why}.{' '}
                      <input type="checkbox" checked={allowed.has(k.id)} onChange={(e) => setAllowed((s) => (e.target.checked ? new Set([...s, k.id]) : new Set([...s].filter((x) => x !== k.id))))} /> the GM
                      allows it
                    </label>
                  )}
                </div>
              )
            })}
          </div>
          {view.problems?.length ? <p className="muted small">Some class files couldn't be read (the GM can fix them): {view.problems.join('; ')}</p> : null}
        </div>
      )}

      {page === 'hp' && view.classId && (
        <div className="levelup-page">
          <p>
            {view.className} {view.newClassLevel}: hit die <strong>{view.hitDie}</strong>. Throw it, or take the fixed {view.fixedHp}. Your Constitution modifier ({signed(view.conMod ?? 0)})
            is added{view.hpBonus ? `, and ${view.hpBonus} from your house rules` : ''}.
          </p>
          <div className="levelup-hp">
            <button className={hpMode === 'fixed' ? 'active' : ''} disabled={view.hpRoll !== undefined} onClick={() => setHpMode('fixed')} data-testid="levelup-hp-fixed">
              Take {view.fixedHp}
            </button>
            <button
              className={hpMode === 'roll' ? 'active' : ''}
              disabled={rolling}
              onClick={() => {
                setHpMode('roll')
                if (view.hpRoll !== undefined) return
                setRolling(true)
                void window.tabletop.levelUp.roll(sheetId, view.classId!).then((r) => {
                  setRolling(false)
                  if (r.ok) setView({ ...view, hpRoll: r.value })
                  else setError(r.error)
                })
              }}
              data-testid="levelup-hp-roll"
            >
              {view.hpRoll !== undefined ? `Rolled ${view.hpRoll}` : rolling ? 'Rolling…' : `Throw the ${view.hitDie}`}
            </button>
          </div>
          {view.hpRoll !== undefined && <p className="muted small">The die is thrown; it stays thrown for this level even if you close the wizard.</p>}
          {(hpMode === 'fixed' || view.hpRoll !== undefined) && (
            <p data-testid="levelup-hp-total">
              Hit point maximum <strong>+{Math.max(1, hpGain) + (view.hpBonus ?? 0)}</strong> (more if this level raises your Constitution).
            </p>
          )}
        </div>
      )}

      {page === 'features' && (
        <div className="levelup-page levelup-features">
          {(view.features ?? []).length === 0 && <p className="muted">Nothing new at this level in the class file.</p>}
          {(view.features ?? []).map((f, i) => (
            <details key={i} open={!f.marker && !!f.text && f.text.length < 400}>
              <summary>
                <strong>{f.name}</strong> <span className="muted small">{f.source}{f.page ? `, ${f.page}` : ''}{f.have ? ', already on your sheet' : ''}</span>
              </summary>
              {f.text && <p className="levelup-text">{f.text}</p>}
            </details>
          ))}
          {view.notes?.length ? (
            <ul className="levelup-notes">
              {view.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      {page === 'choices' && (
        <div className="levelup-page">
          {choices.map((ch) => (
            <ChoiceBox key={ch.key} ch={ch} pick={picks[ch.key]} setPick={(p) => setPick(ch.key, p)} c={c} />
          ))}
        </div>
      )}

      {page === 'eidolon' && eid.view && eid.draft && (
        <div className="levelup-page">
          {eid.error && <p className="warn">{eid.error}</p>}
          <EidolonStep view={eid.view} draft={eid.draft} onChange={eid.change} />
        </div>
      )}

      {page === 'review' && (
        <div className="levelup-page" data-testid="levelup-review">
          {!preview ? (
            <p className="muted">Working it out…</p>
          ) : (
            <>
              <p>
                You become <strong>{preview.summary}</strong>, with <strong>+{preview.hpGain}</strong> hit points.
              </p>
              <ul>
                {preview.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
              {!!preview.eidolon?.length && (
                <ul data-testid="levelup-review-eidolon">
                  {preview.eidolon.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              )}
              {preview.kept.length > 0 && (
                <>
                  <div className="muted small">Left as they are on your sheet:</div>
                  <ul className="muted small">
                    {preview.kept.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </>
              )}
              <p className="muted small">The GM is told. You can Undo this in one step.</p>
            </>
          )}
        </div>
      )}

      <div className="dialog-buttons">
        <button onClick={onClose}>Cancel</button>
        {idx > 0 && <button onClick={() => go(-1)}>Back</button>}
        {page !== 'review' ? (
          <button className="primary" disabled={!pageOk(page) || view.classId !== classId} onClick={() => go(1)} data-testid="levelup-next">
            Next
          </button>
        ) : (
          <button
            className="primary"
            disabled={!preview || busy}
            onClick={() => {
              setBusy(true)
              void window.tabletop.levelUp.apply(sheetId, req() as never).then((r) => {
                setBusy(false)
                if (r.ok) onClose()
                else setError(r.error)
              })
            }}
            data-testid="levelup-confirm"
          >
            Level up
          </button>
        )}
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- one choice

function ChoiceBox({ ch, pick, setPick, c }: { ch: ChoiceView; pick: Pick | undefined; setPick: (p: Pick | undefined) => void; c: Ctx }): JSX.Element {
  const need = ch.count ?? 1
  const list = Array.isArray(pick) ? pick : []
  const head = (
    <div className="levelup-choice-head">
      <strong>{ch.feature}</strong>: {ch.label}
      {ch.optional && <span className="muted small"> (optional)</span>}
      {ch.note && <div className="muted small">{ch.note}</div>}
    </div>
  )
  const toggle = (name: string, max = need) => {
    const has = list.includes(name)
    if (has) setPick(list.filter((x) => x !== name))
    else if (max === 1) setPick([name])
    else if (list.length < max) setPick([...list, name])
  }
  let body: JSX.Element
  switch (ch.kind) {
    case 'subclass':
      body = (
        <div className="levelup-options">
          {(ch.subclasses ?? []).map((s) => (
            <label key={s.id} className={`levelup-option ${list[0] === s.id ? 'active' : ''}`}>
              <input type="radio" name={ch.key} checked={list[0] === s.id} onChange={() => setPick([s.id])} data-testid={`levelup-sub-${s.id}`} />
              <span>
                <strong>{s.name}</strong> <span className="muted small">{s.source}</span>
                {s.summary && <span className="levelup-text small"> {s.summary}</span>}
              </span>
            </label>
          ))}
        </div>
      )
      break
    case 'asi':
    case 'feat':
      body = <AsiOrFeat ch={ch} pick={pick} setPick={setPick} c={c} />
      break
    case 'skill':
    case 'expertise': {
      const max = Math.min(need, (ch.skills ?? []).length)
      body = (
        <div className="levelup-skills">
          {(ch.skills ?? []).map((k) => (
            <label key={k}>
              <input type="checkbox" checked={list.includes(k)} disabled={!list.includes(k) && list.length >= max} onChange={() => toggle(k, max)} data-testid={`levelup-skill-${ch.kind}-${k}`} />{' '}
              {skillName(k)}
            </label>
          ))}
          {!(ch.skills ?? []).length && <span className="muted small">Nothing left to pick here.</span>}
        </div>
      )
      break
    }
    case 'option':
      if (ch.options?.length || ch.from?.length) {
        const opts = ch.options?.length ? ch.options : ch.from!.map((n) => ({ name: n, text: undefined as string | undefined }))
        body = (
          <div className="levelup-options">
            {opts.map((o) => (
              <label key={o.name} className={`levelup-option ${list.includes(o.name) ? 'active' : ''}`}>
                <input type={need === 1 ? 'radio' : 'checkbox'} name={ch.key} checked={list.includes(o.name)} onChange={() => toggle(o.name)} />
                <span>
                  <strong>{o.name}</strong>
                  {o.text && <span className="levelup-text small"> {o.text}</span>}
                </span>
              </label>
            ))}
          </div>
        )
      } else body = <NamePicker need={need} list={list} setList={(l) => setPick(l)} search={{ group: 'classes', tagQuery: ch.tag }} placeholder={`Search ${ch.tag ?? 'options'}…`} />
      break
    case 'spell':
    case 'cantrip':
      // A class that carries its own list (homebrew): tick from exactly those spells.
      if (ch.from?.length) {
        body = (
          <div className="levelup-options">
            {ch.from.map((n) => (
              <label key={n} className={`levelup-option ${list.includes(n) ? 'active' : ''}`}>
                <input type={need === 1 ? 'radio' : 'checkbox'} name={ch.key} checked={list.includes(n)} onChange={() => toggle(n)} data-testid={`levelup-spell-${n}`} />
                <span>
                  <strong>{n}</strong>
                </span>
              </label>
            ))}
          </div>
        )
        break
      }
      body = (
        <NamePicker
          need={need}
          list={list}
          setList={(l) => setPick(l)}
          search={{ group: 'spells', className: ch.list, minLevel: ch.kind === 'cantrip' ? 0 : 1, maxLevel: ch.kind === 'cantrip' ? 0 : (ch.maxSpellLevel ?? 9) }}
          known={c.sheet.spells.map((s) => s.name)}
          placeholder={`Search ${ch.list ?? ''} ${ch.kind === 'cantrip' ? 'cantrips' : `spells up to level ${ch.maxSpellLevel}`}…`}
        />
      )
      break
    default:
      body = (
        <div className="levelup-texts">
          {Array.from({ length: need }, (_, i) => (
            <input
              key={i}
              value={list[i] ?? ''}
              placeholder="Write it here"
              onChange={(e) => {
                const next = Array.from({ length: need }, (_, j) => (j === i ? e.target.value : (list[j] ?? '')))
                setPick(next.some((x) => x.trim()) ? next : undefined)
              }}
            />
          ))}
        </div>
      )
  }
  return (
    <section className={`levelup-choice ${answered(ch, pick) ? 'done' : ''}`} data-testid={`levelup-choice-${ch.kind}`}>
      {head}
      {body}
    </section>
  )
}

function AsiOrFeat({ ch, pick, setPick, c }: { ch: ChoiceView; pick: Pick | undefined; setPick: (p: Pick | undefined) => void; c: Ctx }): JSX.Element {
  const isFeat = ch.kind === 'feat' || (!!pick && !Array.isArray(pick) && 'feat' in pick)
  const asi = pick && !Array.isArray(pick) && 'asi' in pick ? pick.asi : {}
  const feat = pick && !Array.isArray(pick) && 'feat' in pick ? pick : { feat: '', ability: null }
  const used = Object.values(asi).reduce((n, v) => n + (v ?? 0), 0)
  const score = (a: Ability): number => c.sheet.calc[a] ?? Number(c.sheet.values[a] ?? 10)
  return (
    <div>
      {ch.kind === 'asi' && (
        <div className="seg levelup-seg">
          <button className={!isFeat ? 'active' : ''} onClick={() => setPick({ asi: {} })} data-testid="levelup-asi-mode">
            Ability scores
          </button>
          <button className={isFeat ? 'active' : ''} onClick={() => setPick({ feat: '', ability: null })} data-testid="levelup-feat-mode">
            A feat instead
          </button>
        </div>
      )}
      {!isFeat ? (
        <div className="levelup-asi">
          <p className="muted small">+2 to one score, or +1 to two ({2 - used} left).</p>
          {ABILITIES.map((a) => (
            <div key={a} className="levelup-row">
              <span className="levelup-abil">{ABILITY_NAMES[a]}</span>
              <span>{score(a)}</span>
              <button disabled={!asi[a]} onClick={() => setPick({ asi: { ...asi, [a]: (asi[a] ?? 0) - 1 } })} aria-label={`less ${a}`}>
                −
              </button>
              <strong>{asi[a] ? `+${asi[a]}` : ''}</strong>
              <button disabled={used >= 2 || (asi[a] ?? 0) >= 2} onClick={() => setPick({ asi: { ...asi, [a]: (asi[a] ?? 0) + 1 } })} aria-label={`more ${a}`} data-testid={`levelup-asi-${a}`}>
                +
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div>
          <NamePicker
            need={1}
            list={feat.feat ? [feat.feat] : []}
            setList={(l) => setPick({ feat: l[0] ?? '', ability: feat.ability ?? null })}
            search={{ group: 'feats', featCategory: ch.featCategory ?? (ch.kind === 'asi' ? 'General' : undefined) }}
            placeholder={`Search ${ch.featCategory ?? (ch.kind === 'asi' ? 'General' : '')} feats…`}
          />
          <label className="small">
            The feat raises{' '}
            <select value={feat.ability ?? ''} onChange={(e) => setPick({ feat: feat.feat, ability: (e.target.value || null) as Ability | null })} data-testid="levelup-feat-ability">
              <option value="">nothing (or not by 1)</option>
              {ABILITIES.map((a) => (
                <option key={a} value={a}>
                  {ABILITY_NAMES[a]} +1
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  )
}

/** Search the rules library and pick names; anything can also be written in by hand (homebrew). */
function NamePicker(props: {
  need: number
  list: string[]
  setList: (l: string[]) => void
  search: { group: string; className?: string; featCategory?: string; tagQuery?: string; minLevel?: number; maxLevel?: number }
  known?: string[]
  placeholder: string
}): JSX.Element {
  const { need, list, setList, search } = props
  const [q, setQ] = useState('')
  const [rows, setRows] = useState<{ name: string; book: string; summary: string; level?: number }[]>([])
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      const query = [search.tagQuery, q].filter(Boolean).join(' ')
      void window.tabletop.rules
        .browse({ group: search.group, ...(query ? { query } : {}), ...(search.featCategory ? { featCategory: search.featCategory } : {}), sort: search.group === 'spells' ? 'level' : 'name', limit: 300 })
        .then((r) => {
          if (!live || !r) return
          const cls = search.className?.toLowerCase()
          const out = r.rows
            .filter((x) => search.minLevel === undefined || (x.level ?? 0) >= search.minLevel)
            .filter((x) => search.maxLevel === undefined || (x.level ?? 0) <= search.maxLevel)
            // A spell list filter only when the library knows the spell's classes.
            .filter((x) => !cls || !x.classes?.length || x.classes.some((k) => k.toLowerCase() === cls))
            .slice(0, 60)
          setRows(out.map((x) => ({ name: x.name, book: x.book, summary: x.summary, level: x.level })))
        })
    }, 200)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, search.group, search.className, search.featCategory, search.tagQuery, search.minLevel, search.maxLevel])
  const add = (n: string) => {
    if (!n.trim() || list.some((x) => x.toLowerCase() === n.toLowerCase())) return
    setList(need === 1 ? [n] : list.length < need ? [...list, n] : list)
  }
  return (
    <div className="levelup-picker">
      <div className="levelup-chosen">
        {list.map((n) => (
          <span key={n} className="chip active">
            {n}{' '}
            <button className="icon" onClick={() => setList(list.filter((x) => x !== n))} aria-label={`remove ${n}`}>
              ×
            </button>
          </span>
        ))}
        <span className="muted small">
          {list.length}/{need}
        </span>
      </div>
      <div className="levelup-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={props.placeholder} data-testid="levelup-search" />
        <button disabled={!q.trim()} onClick={() => add(q.trim())} title="For homebrew, or anything the rules library doesn't have">
          Add as written
        </button>
      </div>
      <div className="levelup-results">
        {rows.map((r) => {
          const has = list.some((x) => x.toLowerCase() === r.name.toLowerCase())
          const known = props.known?.some((x) => x.toLowerCase() === r.name.toLowerCase())
          return (
            <button key={`${r.name}|${r.book}`} className={`levelup-result ${has ? 'active' : ''}`} disabled={known || (!has && need > 1 && list.length >= need)} onClick={() => (has ? setList(list.filter((x) => x.toLowerCase() !== r.name.toLowerCase())) : add(r.name))}>
              <strong>{r.name}</strong>
              <span className="muted small">
                {r.level !== undefined && search.group === 'spells' ? (r.level ? ` L${r.level}` : ' cantrip') : ''} {r.book}
                {known ? ', known' : ''}
              </span>
              {r.summary && <span className="levelup-text small">{r.summary.slice(0, 160)}</span>}
            </button>
          )
        })}
        {!rows.length && <span className="muted small">Nothing found{q ? '' : ' (is the rules library set up?)'}. You can still add a name as written.</span>}
      </div>
    </div>
  )
}
