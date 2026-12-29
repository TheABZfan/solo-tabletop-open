import { useEffect, useState } from 'react'
import type { DowntimeAction, DowntimeView, ProjectView } from '../../shared/downtime'
import { Dialog } from './SheetParts'
import './downtime.css'

const gp = (n: number): string => `${Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString('en-GB') : (Math.round(n * 100) / 100).toLocaleString('en-GB')} gp`
const KIND_ICON: Record<string, string> = { craft: '⚒', train: '✎', research: '❦', work: '⚖', build: '⛫', recruit: '⚑', carouse: '♜', other: '✦' }

async function run(action: DowntimeAction, onToast: (m: string) => void): Promise<boolean> {
  const r = await window.tabletop.downtime.act(action)
  if (!r.ok) onToast(r.error ?? 'That did not work.')
  else if (r.message) onToast(r.message)
  return r.ok
}

/** The downtime projects as the main process sees them. */
export function useDowntime(): DowntimeView | null {
  const [v, setV] = useState<DowntimeView | null>(null)
  useEffect(() => {
    void window.tabletop.downtime.get().then(setV)
    return window.tabletop.downtime.onChange(setV)
  }, [])
  return v
}

// ---------------------------------------------------------------- projects

function Progress(props: { done: number; need: number; label?: string }): JSX.Element {
  const pct = Math.min(100, Math.round((props.done / Math.max(1, props.need)) * 100))
  return (
    <div className="dt-progress" role="progressbar" aria-valuenow={props.done} aria-valuemax={props.need} aria-label={props.label}>
      <span style={{ width: `${pct}%` }} />
      <b>
        {props.done} / {props.need} days
      </b>
    </div>
  )
}

function resultText(p: ProjectView): string | null {
  const r = p.result
  switch (r.type) {
    case 'item':
      return `${r.name ?? p.title}${r.qty && r.qty > 1 ? ` ×${r.qty}` : ''}`
    case 'proficiency':
      return `Proficiency: ${r.name ?? '?'}`
    case 'language':
      return `Language: ${r.name ?? '?'}`
    case 'feature':
      return r.name ?? 'A new feature'
    case 'gold':
      return r.gold ? gp(r.gold) : 'Pay'
    default:
      return null
  }
}

function ProjectCard(props: { p: ProjectView; onToast: (m: string) => void }): JSX.Element {
  const { p } = props
  const res = resultText(p)
  return (
    <article className={`dt-card project ${p.status}`} data-testid="project-card" data-id={p.id}>
      <header>
        <span className="dt-icon" aria-hidden>
          {KIND_ICON[p.kind] ?? '✦'}
        </span>
        <div>
          <h3>{p.title}</h3>
          <div className="muted small">
            {p.whoName} · {p.kind}
            {p.where ? ` · ${p.where}` : ''}
            {p.tools ? ` · ${p.tools}` : ''}
          </div>
        </div>
        <span className={`dt-status ${p.status}`}>{p.status}</span>
      </header>
      <Progress done={p.daysDone} need={p.daysNeeded} label={p.title} />
      <div className="dt-facts">
        {p.cost > 0 && (
          <span>
            Paid <b>{gp(p.spent)}</b> of {gp(p.cost)}
          </span>
        )}
        {res && (
          <span>
            Yields <b>{res}</b>
          </span>
        )}
        {p.rules && <span className="dt-rules">{p.rules}</span>}
      </div>
      {p.pausedReason && <div className="dt-warning">{p.pausedReason}</div>}
      {p.notes && <p className="dt-notes">{p.notes}</p>}
      {p.mine && (p.status === 'active' || p.status === 'paused' || p.status === 'planned') && (
        <div className="dt-buttons">
          {p.status === 'active' ? (
            <button onClick={() => void run({ type: 'pause', id: p.id }, props.onToast)} data-testid="project-pause">
              Pause
            </button>
          ) : (
            <button onClick={() => void run({ type: 'resume', id: p.id }, props.onToast)} data-testid="project-resume">
              Resume
            </button>
          )}
          <button
            onClick={() => {
              if (window.confirm(`Call off "${p.title}"? The gold already spent is gone.`)) void run({ type: 'cancel', id: p.id }, props.onToast)
            }}
            data-testid="project-cancel"
          >
            Cancel
          </button>
        </div>
      )}
    </article>
  )
}

function NewProjectDialog(props: { v: DowntimeView; onClose: () => void; onToast: (m: string) => void }): JSX.Element {
  const presets = props.v.presets
  const [presetId, setPresetId] = useState(presets[0]?.id ?? '')
  const [input, setInput] = useState('')
  const [title, setTitle] = useState('')
  const [days, setDays] = useState('')
  const [cost, setCost] = useState('')
  const [what, setWhat] = useState('')
  const preset = presets.find((p) => p.id === presetId)
  const custom = !!preset && !preset.input && preset.id === 'custom'
  useEffect(() => setInput(preset?.input?.choices?.[0]?.value ?? ''), [presetId]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog title="New downtime project" onClose={props.onClose} testId="new-project-dialog">
      <form
        className="dt-form"
        onSubmit={(e) => {
          e.preventDefault()
          void run(
            {
              type: 'start',
              preset: presetId,
              ...(input ? { input } : {}),
              ...(title.trim() ? { title: title.trim() } : {}),
              ...(days ? { days: Number(days) } : {}),
              ...(cost ? { cost: Number(cost) } : {}),
              ...(what.trim() ? { resultName: what.trim() } : {})
            },
            props.onToast
          ).then((ok) => ok && props.onClose())
        }}
      >
        <label>
          Activity
          <select value={presetId} onChange={(e) => setPresetId(e.target.value)} data-testid="project-preset">
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        {preset && (
          <div className="dt-preset">
            <p>{preset.summary}</p>
            {preset.needs && <p className="small">Needs: {preset.needs}</p>}
            <p className="dt-rules small">{preset.rules}</p>
          </div>
        )}
        {preset?.input && (
          <label>
            {preset.input.label[0].toUpperCase() + preset.input.label.slice(1)}
            {preset.input.choices ? (
              <select value={input} onChange={(e) => setInput(e.target.value)} data-testid="project-input">
                {preset.input.choices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            ) : (
              <input value={input} onChange={(e) => setInput(e.target.value)} inputMode="numeric" data-testid="project-input" />
            )}
          </label>
        )}
        <label>
          Title <span className="muted small">(optional)</span>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={preset?.name} data-testid="project-title" />
        </label>
        {(preset?.id === 'craft-gear' || preset?.id === 'craft-magic') && (
          <label>
            What you make
            <input value={what} maxLength={80} onChange={(e) => setWhat(e.target.value)} placeholder="Longsword" data-testid="project-result" />
          </label>
        )}
        {custom && (
          <div className="dt-row">
            <label>
              Days
              <input value={days} onChange={(e) => setDays(e.target.value)} inputMode="numeric" data-testid="project-days" />
            </label>
            <label>
              Cost (gp)
              <input value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" data-testid="project-cost" />
            </label>
          </div>
        )}
        <p className="muted small">The GM checks the numbers. Work moves on only when the GM passes time.</p>
        <div className="dialog-buttons">
          <button type="submit" className="primary" data-testid="project-start">
            Start project
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function SpendDialog(props: { v: DowntimeView; onClose: () => void; onToast: (m: string) => void }): JSX.Element {
  const [days, setDays] = useState(String(props.v.workweek))
  const [text, setText] = useState('')
  return (
    <Dialog title="Spend downtime" onClose={props.onClose} testId="spend-dialog">
      <form
        className="dt-form"
        onSubmit={(e) => {
          e.preventDefault()
          void run({ type: 'ask', days: Number(days), text }, props.onToast).then((ok) => ok && props.onClose())
        }}
      >
        <p>The GM decides when time passes, so something can happen while you work. This asks the GM.</p>
        <label>
          Days
          <input value={days} onChange={(e) => setDays(e.target.value)} inputMode="numeric" data-testid="spend-days" />
        </label>
        <label>
          On what <span className="muted small">(optional)</span>
          <textarea value={text} maxLength={500} rows={3} onChange={(e) => setText(e.target.value)} placeholder="Finish the longsword, then rest at the inn." data-testid="spend-text" />
        </label>
        <div className="dialog-buttons">
          <button type="submit" className="primary" data-testid="spend-send">
            Ask the GM
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** Downtime projects, shown on the Calendar tab when the campaign has Downtime on. */
export function DowntimeProjects(props: { v: DowntimeView; onToast: (m: string) => void }): JSX.Element {
  const { v } = props
  const [dialog, setDialog] = useState<null | 'spend' | 'new'>(null)
  const open = v.projects.filter((p) => p.status === 'active' || p.status === 'paused' || p.status === 'planned')
  const done = v.projects.filter((p) => p.status === 'done' || p.status === 'failed' || p.status === 'cancelled').reverse()
  return (
    <div className="dt-view dt-projects" data-testid="downtime-view">
      <div className="dt-heading">
        <h2>Downtime projects</h2>
        <button onClick={() => setDialog('new')} data-testid="new-project" disabled={!v.pc}>
          New project…
        </button>
        <button className="primary" onClick={() => setDialog('spend')} data-testid="spend-downtime">
          Spend downtime…
        </button>
      </div>
      {!open.length && <p className="muted">No projects under way. Start one, then ask the GM for some downtime.</p>}
      <div className="dt-grid">
        {open.map((p) => (
          <ProjectCard key={p.id} p={p} onToast={props.onToast} />
        ))}
      </div>
      {done.length > 0 && (
        <>
          <h2>Finished</h2>
          <table className="dt-done" data-testid="projects-done">
            <tbody>
              {done.map((p) => (
                <tr key={p.id} className={p.status}>
                  <td>{KIND_ICON[p.kind]}</td>
                  <td>
                    <b>{p.title}</b> <span className="muted small">{p.whoName}</span>
                  </td>
                  <td>{p.status === 'done' ? (resultText(p) ?? 'done') : p.status}</td>
                  <td className="muted small">{p.finishedDay ? `day ${p.finishedDay}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {v.problems.length > 0 && (
        <div className="dt-warning" role="alert">
          {v.problems.join(' ')}
        </div>
      )}
      {dialog === 'spend' && <SpendDialog v={v} onClose={() => setDialog(null)} onToast={props.onToast} />}
      {dialog === 'new' && <NewProjectDialog v={v} onClose={() => setDialog(null)} onToast={props.onToast} />}
    </div>
  )
}
