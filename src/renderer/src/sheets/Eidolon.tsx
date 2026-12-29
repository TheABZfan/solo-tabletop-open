import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog } from '../SheetParts'
import { type Ctx } from './context'
import type { AspectView, EidolonSetupView, EidolonView } from '../../../shared/eidolon'
import type { EidolonRecord, TakenAspect } from '../../../shared/eidolonRules'
import type { LevelUpReply } from '../../../shared/levelUp'
import { SKILLS, skillName } from '../../../shared/classes'

// The Eidolon's own parts of a sheet: its aspects (changed after a Long Rest), what it carries into a fight, and the
// page that sets one up. The level-up wizard uses the same picker. What each change does is worked out by the main
// process, from the class file's rules; nothing here knows an aspect by name.

/** A draft of an Eidolon, with what it comes to. `ask` works a draft out. */
export function useEidolonDraft<V extends EidolonView>(ask: (draft?: EidolonRecord) => Promise<LevelUpReply<V | null>>, key: string): { view: V | null | undefined; draft: EidolonRecord | null; error: string | null; change: (d: EidolonRecord | null) => void; dirty: boolean } {
  const [draft, setDraft] = useState<EidolonRecord | null>(null)
  const [view, setView] = useState<V | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const seq = useRef(0)
  const askRef = useRef(ask)
  askRef.current = ask
  const run = useCallback((d: EidolonRecord | null) => {
    const n = ++seq.current
    void askRef.current(d ?? undefined).then((r) => {
      if (n !== seq.current) return
      if (r.ok) {
        setView(r.value)
        setError(null)
      } else setError(r.error)
    })
  }, [])
  // The sheet changed under the draft (a rest, the GM, a level): start again from it.
  useEffect(() => {
    setDraft(null)
    run(null)
  }, [key, run])
  const change = (d: EidolonRecord | null): void => {
    setDraft(d)
    run(d)
  }
  return { view, draft: draft ?? view?.draft ?? null, error, change, dirty: draft !== null }
}

function Pool({ label, p, utility }: { label: string; p: { have: number; used: number }; utility?: boolean }): JSX.Element {
  return (
    <span className="eid-pool" data-testid={utility ? 'eid-pool-utility' : 'eid-pool-regular'}>
      {label} <b className={p.used > p.have ? 'over' : ''}>{p.used}</b> of {p.have} spent
      <span className="eid-dots" aria-hidden="true">
        {Array.from({ length: Math.min(20, p.have) }, (_, i) => (
          <span key={i} className={`eid-dot${utility ? ' utility' : ''}${i < p.used ? ' on' : ''}`} />
        ))}
      </span>
    </span>
  )
}

/** Before and after, for the numbers that change (or all of them). */
export function EidolonStats({ view, all }: { view: EidolonView; all?: boolean }): JSX.Element | null {
  const rows = view.stats.filter((s) => all || s.before !== s.after)
  if (!rows.length) return null
  return (
    <table className="eid-stats" data-testid="eid-stats">
      <tbody>
        {rows.map((s) => (
          <tr key={s.label}>
            <th>{s.label}</th>
            {s.before !== s.after ? (
              <>
                <td>{s.before}</td>
                <td>
                  → <b>{s.after}</b>
                </td>
              </>
            ) : (
              <td colSpan={2}>{s.after}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

type Mode = 'free' | 'add' | 'read'

function AspectRow({ a, mode, set }: { a: AspectView; mode: Mode; set: (rank: number, choices?: string[]) => void }): JSX.Element {
  const least = mode === 'add' ? a.had : 0
  const cost = `${a.points} ${a.utility ? 'utility' : a.points === 1 ? 'point' : 'points'}${a.ranks > 1 ? (a.rank ? ` each · taken ${a.rank} of ${a.ranks} times` : ` each · up to ${a.ranks} times`) : ''}`
  const canTake = mode !== 'read' && !a.bar
  const canDrop = mode !== 'read' && a.rank > least
  const why = a.bar && a.bar !== 'Taken' ? a.bar : ''
  return (
    <div className={`eid-aspect${a.rank ? ' on' : ''}${!a.rank && a.bar ? ' off' : ''}`} data-testid={`aspect-${a.id}`} data-rank={a.rank}>
      <label>
        <input
          type="checkbox"
          checked={a.rank > 0}
          disabled={a.rank ? !canDrop || least > 0 : !canTake}
          onChange={() => (a.rank ? set(0) : set(1))}
          aria-label={a.name}
          data-testid={`aspect-${a.id}-take`}
        />
        <strong>{a.name}</strong>
      </label>
      <span className="eid-cost">
        {cost}
        {why && !a.rank ? ` · ${why}` : ''}
        {a.ranks > 1 && a.rank > 0 && mode !== 'read' && (
          <>
            {' '}
            <button className="small" disabled={a.rank <= Math.max(1, least)} onClick={() => set(a.rank - 1)} aria-label={`${a.name}: one rank less`}>
              −
            </button>
            <button className="small" disabled={!canTake} onClick={() => set(a.rank + 1)} aria-label={`${a.name}: one rank more`} data-testid={`aspect-${a.id}-more`}>
              +
            </button>
          </>
        )}
      </span>
      {a.choose &&
        Array.from({ length: a.rank }, (_, i) => {
          const locked = mode === 'read' || (mode === 'add' && i < a.had && !!a.choices[i])
          const put = (v: string): void => set(a.rank, Array.from({ length: a.rank }, (_x, j) => (j === i ? v : (a.choices[j] ?? ''))))
          return (
            <label key={i} className="eid-choose">
              {a.choose!.label}{' '}
              {a.choose!.options.length ? (
                <select value={a.choices[i] ?? ''} disabled={locked} onChange={(e) => put(e.target.value)} data-testid={`aspect-${a.id}-choice-${i}`}>
                  <option value="">choose…</option>
                  {a.choose!.options.map((o) => (
                    <option key={o.value} value={o.value} disabled={o.value !== a.choices[i] && a.choices.includes(o.value)}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <ChoiceText value={a.choices[i] ?? ''} disabled={locked} onCommit={put} testId={`aspect-${a.id}-choice-${i}`} />
              )}
            </label>
          )
        })}
      <div className="eid-text">{a.text}</div>
    </div>
  )
}

function ChoiceText(p: { value: string; disabled: boolean; onCommit: (v: string) => void; testId: string }): JSX.Element {
  const [v, setV] = useState(p.value)
  useEffect(() => setV(p.value), [p.value])
  return <input value={v} disabled={p.disabled} maxLength={120} placeholder="Write it here" onChange={(e) => setV(e.target.value)} onBlur={() => v !== p.value && p.onCommit(v.trim())} data-testid={p.testId} />
}

/** The aspects with their points: free to move, only adding (a new level), or only to read. */
export function AspectPicker({ view, draft, mode, onChange }: { view: EidolonView; draft: EidolonRecord; mode: Mode; onChange: (d: EidolonRecord) => void }): JSX.Element {
  const [later, setLater] = useState(false)
  const set = (id: string, rank: number, choices?: string[]): void => {
    const old = draft.aspects.find((x) => x.id === id)
    const next: TakenAspect = { id, rank, ...((choices ?? old?.choices)?.length ? { choices: (choices ?? old!.choices!).slice(0, rank) } : {}) }
    const at = draft.aspects.findIndex((x) => x.id === id)
    const list = draft.aspects.filter((x) => x.id !== id)
    if (rank) list.splice(at < 0 ? list.length : at, 0, next)
    onChange({ ...draft, aspects: list })
  }
  // Aspects of other forms never fit this one; those of later levels are shown when asked for.
  const fits = view.aspects.filter((a) => a.rank || !a.bar?.startsWith('Only for the '))
  const shown = fits.filter((a) => (mode === 'read' ? a.rank > 0 || a.bar?.startsWith('Free from') : later || a.rank || a.level <= view.level))
  const column = (utility: boolean): JSX.Element => {
    const list = shown.filter((a) => a.utility === utility)
    const groups = [...new Set(list.map((a) => a.group))]
    return (
      <section className="sheet-section eid-column" data-testid={utility ? 'eid-utility' : 'eid-regular'}>
        <h2>{utility ? 'Utility aspects' : 'Aspects'}</h2>
        {groups.map((g) => (
          <div key={g}>
            {groups.length > 1 && <h3>{g}</h3>}
            {list
              .filter((a) => a.group === g)
              .map((a) => (
                <AspectRow key={a.id} a={a} mode={mode} set={(rank, choices) => set(a.id, rank, choices)} />
              ))}
          </div>
        ))}
        {!list.length && <div className="muted small">None yet.</div>}
      </section>
    )
  }
  return (
    <div className="eid-picker">
      <div className="eid-pools">
        <Pool label="Aspect points" p={view.points.regular} />
        <Pool label="Utility points" p={view.points.utility} utility />
        {mode !== 'read' && (
          <label className="small">
            <input type="checkbox" checked={later} onChange={(e) => setLater(e.target.checked)} data-testid="eid-later" /> Show aspects for later levels
          </label>
        )}
      </div>
      <Problems view={view} />
      <div className="eid-columns">
        {column(false)}
        {column(true)}
      </div>
    </div>
  )
}

function Problems({ view }: { view: EidolonView }): JSX.Element | null {
  if (!view.problems.length) return null
  return (
    <ul className="eid-problems" data-testid="eid-problems">
      {view.problems.map((p) => (
        <li key={p}>{p}</li>
      ))}
    </ul>
  )
}

/** The Aspects tab: what it has, and after a Long Rest the picker. */
export function AspectsSection({ c }: { c: Ctx }): JSX.Element {
  const id = c.sheet.id
  const e = useEidolonDraft((d) => window.tabletop.eidolon.view(id, d), JSON.stringify([c.sheet.eidolon, c.sheet.values.level, c.sheet.calc.spell_mod]))
  const [busy, setBusy] = useState(false)
  if (!e.view || !e.draft) return e.error ? <p className="warn-text">{e.error}</p> : <p className="muted">Reading the aspects…</p>
  const v = e.view
  const open = c.sheet.editable && v.unlocked
  const save = (): void => {
    setBusy(true)
    void window.tabletop.eidolon.set(id, e.draft!, true).then((r) => {
      setBusy(false)
      if (!r.ok) c.onError(r.error)
    })
  }
  return (
    <div className="eid-aspects">
      <p className={open ? 'eid-ribbon' : 'muted small'} data-testid="eid-state">
        {open ? (
          <>
            <b>Long Rest finished.</b> Spend 10 minutes in communion to change {v.name}'s aspects. The form stays the same, and uses already spent stay spent. This closes when you settle them, or when a fight starts.
          </>
        ) : (
          <>These can be changed after a Long Rest{v.masterName ? ` (rest on ${v.masterName}'s sheet)` : ''}. The GM can open them too.</>
        )}
      </p>
      {e.error && <p className="warn-text">{e.error}</p>}
      <AspectPicker view={v} draft={e.draft} mode={open ? 'free' : 'read'} onChange={e.change} />
      {open && (
        <>
          <EidolonStats view={v} />
          <div className="dialog-buttons">
            <button disabled={!e.dirty} onClick={() => e.change(null)} data-testid="eid-reset">
              Put back as it was
            </button>
            <button className="primary" disabled={busy} onClick={save} data-testid="eid-save">
              Settle the aspects
            </button>
          </div>
        </>
      )}
    </div>
  )
}

/** Weapon, Shield, size and the name of its natural attack. */
function GearFields({ view, draft, onChange, disabled }: { view: EidolonView; draft: EidolonRecord; onChange: (d: EidolonRecord) => void; disabled?: boolean }): JSX.Element {
  const armed = view.weapons.length > 0
  const set = (more: Partial<EidolonRecord>): void => onChange({ ...draft, ...more })
  const about = view.weapons.find((w) => w.name === draft.weapon)?.about
  return (
    <div className="eid-gear">
      {armed && (
        <>
          <label className="field">
            <span className="field-label">Weapon</span>
            <select value={draft.weapon ?? ''} disabled={disabled} onChange={(e) => set({ weapon: e.target.value || undefined })} data-testid="eid-weapon">
              <option value="">none</option>
              {view.weapons.map((w) => (
                <option key={w.name} value={w.name}>
                  {w.name}
                </option>
              ))}
            </select>
            {about && <span className="muted small">{about}</span>}
          </label>
          <label className="field">
            <span className="field-label">Shield</span>
            <input type="checkbox" checked={!!draft.shield} disabled={disabled} onChange={(e) => set({ shield: e.target.checked || undefined })} data-testid="eid-shield" />
          </label>
        </>
      )}
      <label className="field">
        <span className="field-label">Size</span>
        <select value={view.stats.find((s) => s.label === 'Size')?.after ?? 'Medium'} disabled={disabled || view.sizes.length < 2} onChange={(e) => set({ size: e.target.value as EidolonRecord['size'] })} data-testid="eid-size">
          {view.sizes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Natural attack is called</span>
        <ChoiceText value={draft.attackName ?? ''} disabled={!!disabled} onCommit={(t) => set({ attackName: t || undefined })} testId="eid-attack-name" />
      </label>
    </div>
  )
}

/** On the sheet each change is saved at once. */
export function EquipmentSection({ c }: { c: Ctx }): JSX.Element {
  const id = c.sheet.id
  const e = useEidolonDraft((d) => window.tabletop.eidolon.view(id, d), JSON.stringify([c.sheet.eidolon, c.sheet.values.level]))
  if (!e.view || !e.draft) return e.error ? <p className="warn-text">{e.error}</p> : <p className="muted">…</p>
  return (
    <>
      <GearFields view={e.view} draft={e.view.draft} disabled={!c.sheet.editable} onChange={(d) => void window.tabletop.eidolon.set(id, d).then((r) => !r.ok && c.onError(r.error))} />
      {e.view.weapons.length > 0 && <p className="muted small">Manifested weapons and Shields are chosen again after a Long Rest. Real ones can be swapped as in any fight. A magic weapon goes among its attacks on the Main tab.</p>}
    </>
  )
}

/** The Eidolon page of the level-up wizard. */
export function EidolonStep({ view, draft, onChange }: { view: EidolonView; draft: EidolonRecord; onChange: (d: EidolonRecord) => void }): JSX.Element {
  const left = view.points.regular.have - view.points.regular.used
  const util = view.points.utility.have - view.points.utility.used
  return (
    <div data-testid="levelup-eidolon">
      <p>
        <b>{view.name}</b> grows with you to {view.className} {view.level}.
      </p>
      <EidolonStats view={view} />
      <p>
        {left + util > 0 ? (
          <>
            Points left to spend: <b>{Math.max(0, left)}</b> aspect and <b>{util}</b> utility. You can keep them for later.
          </>
        ) : (
          'All its points are spent.'
        )}{' '}
        {view.unlocked ? 'You have just rested, so its older aspects can change too.' : 'Older aspects can change after a Long Rest.'}
      </p>
      <AspectPicker view={view} draft={draft} mode={view.unlocked ? 'free' : 'add'} onChange={onChange} />
    </div>
  )
}

/** Setting up the sheet: from the one the GM wrote by hand, or a new Eidolon. */
export function EidolonSetupDialog({ c, onClose }: { c: Ctx; onClose: () => void }): JSX.Element {
  const id = c.sheet.id
  const e = useEidolonDraft<EidolonSetupView>((d) => window.tabletop.eidolon.setupView(id, d), id)
  const [name, setName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const v = e.view
  const d = e.draft
  const title = `Eidolon sheet for ${c.sheet.name}`
  if (!v || !d)
    return (
      <Dialog title={title} onClose={onClose} testId="eidolon-setup" wide free>
        {e.error ? <p className="warn">{e.error}</p> : <p className="muted">Reading the class files…</p>}
      </Dialog>
    )
  const form = v.forms.find((f) => f.id === d.form)
  const from = v.from
  const named = (name ?? from?.name ?? '').trim()
  return (
    <Dialog title={title} onClose={onClose} testId="eidolon-setup" wide free>
      <div className="levelup-page">
        <p>
          {from ? (
            <>
              This was read from {from.name}'s sheet. Check it. The name, token look, belongings, notes and current hit points stay as they are; the rest then follows {c.sheet.name}'s level, Charisma and bond.
            </>
          ) : (
            <>Choose the form and aspects. The numbers follow {c.sheet.name}'s level, Charisma and bond from now on.</>
          )}
        </p>
        <div className="eid-gear">
          <label className="field">
            <span className="field-label">Name</span>
            <input value={name ?? from?.name ?? ''} maxLength={80} onChange={(x) => setName(x.target.value)} data-testid="eid-name" />
          </label>
          <label className="field">
            <span className="field-label">Form</span>
            <select value={d.form} onChange={(x) => e.change({ ...d, form: x.target.value })} data-testid="eid-form">
              {v.forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <span className="muted small">{form?.summary}</span>
          </label>
          {form?.anySkill && (
            <label className="field">
              <span className="field-label">Skill of its form</span>
              <select value={d.skill ?? ''} onChange={(x) => e.change({ ...d, skill: x.target.value || undefined })} data-testid="eid-skill">
                <option value="">choose…</option>
                {SKILLS.map((s) => (
                  <option key={s} value={s}>
                    {skillName(s)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <GearFields view={v} draft={d} onChange={e.change} />
        {from ? (
          <table className="eid-stats" data-testid="eid-compare">
            <tbody>
              {from.numbers.map((n) => {
                const now = v.stats.find((s) => s.label === n.label)?.after ?? '?'
                return (
                  <tr key={n.label}>
                    <th>{n.label}</th>
                    <td>on the sheet now: {n.value}</td>
                    <td>{now === n.value ? 'the same' : <>→ <b>{now}</b></>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : (
          <EidolonStats view={v} all />
        )}
        <AspectPicker view={v} draft={d} mode="free" onChange={e.change} />
        {(failed ?? e.error) && <p className="warn">{failed ?? e.error}</p>}
      </div>
      <div className="dialog-buttons">
        <button onClick={onClose}>Cancel</button>
        <button
          className="primary"
          disabled={busy || !named || v.problems.length > 0}
          onClick={() => {
            setBusy(true)
            void window.tabletop.eidolon.setup(id, { ...(from ? { sheet: from.id } : {}), name: named, record: d }).then((r) => {
              setBusy(false)
              if (r.ok) onClose()
              else setFailed(r.error)
            })
          }}
          data-testid="eid-setup-confirm"
        >
          {from ? 'Use this' : 'Make the sheet'}
        </button>
      </div>
    </Dialog>
  )
}
