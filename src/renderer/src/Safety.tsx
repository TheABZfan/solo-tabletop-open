import { useEffect, useState } from 'react'
import type { CampaignTrouble, SafetyView } from '../../shared/safety'
import { App } from './App'
import { CampaignsDialog, type CampaignsTab } from './CampaignsDialog'

const clock = (ms: number): string => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
/** "today at 21:40", "yesterday at 21:40", "Sat 12 Dec at 21:40" */
function when(ms: number, now = new Date()): string {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000)
  const day = days === 0 ? 'today' : days === 1 ? 'yesterday' : new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  return `${day} at ${clock(ms)}`
}

/** A campaign couldn't be opened: what happened, and the way back (its newest good autosave, or another campaign). */
function TroubleDialog(props: { trouble: CampaignTrouble; onChoose: () => void }): JSX.Element {
  const t = props.trouble
  const [older, setOlder] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const act = async (fn: () => ReturnType<typeof window.tabletop.safety.retry>): Promise<void> => {
    setBusy(true)
    setError(null)
    const r = await fn()
    setBusy(false)
    if (!r.ok) setError(r.error)
  }
  const rest = t.copies.filter((c) => c.file !== t.best?.file)
  return (
    <div className="dialog-back safety-back">
      <div className="dialog safety-dialog" role="alertdialog" aria-label="A campaign couldn't be opened" data-testid="campaign-trouble">
        <div className="dialog-head">
          <span>{t.kind === 'settings' ? "The app's settings couldn't be read" : "This campaign couldn't be opened"}</span>
        </div>
        <div className="dialog-body">
          {t.kind === 'damaged' && (
            <p>
              <b>{t.name}</b> has a damaged file. Nothing has been deleted, and no other campaign has been opened in its place.
            </p>
          )}
          {t.kind === 'missing' && (
            <p>
              The folder of <b>{t.name}</b> can't be found. It may have been moved or renamed, or its drive isn't connected. No other campaign has been opened in
              its place.
            </p>
          )}
          {t.kind === 'settings' && <p>So the app doesn't know which campaign you had open. Your campaigns are not affected: choose the one to open.</p>}
          {t.best && (
            <p>
              The newest autosave that opens properly is from <b>{when(t.best.time)}</b>. Opening it makes a new copy
              {t.kind === 'damaged' ? ', and the damaged campaign stays where it is.' : '.'}
            </p>
          )}
          {!t.best && t.kind !== 'settings' && <p>{t.copies.length ? 'None of its autosaves or backups opens properly.' : 'It has no autosaves or backups.'}</p>}
          <p className="muted small">{t.reason}</p>
          {error && (
            <p className="campaign-message error" role="status">
              {error}
            </p>
          )}
          {older && (
            <ul className="backup-list" data-testid="trouble-older">
              {rest.map((c) => (
                <li key={c.file}>
                  <span>{when(c.time)}</span>
                  <button disabled={busy} onClick={() => void act(() => window.tabletop.safety.recover(c.file))}>
                    Open as a copy
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="dialog-buttons">
            {t.open && (
              <button disabled={busy} onClick={() => window.tabletop.safety.dismiss('trouble')} data-testid="trouble-stay">
                Stay in {t.open}
              </button>
            )}
            {t.dir && (
              <button disabled={busy} onClick={() => void act(() => window.tabletop.safety.retry())} data-testid="trouble-retry">
                Try again
              </button>
            )}
            <button className={t.best ? '' : 'primary'} disabled={busy} onClick={props.onChoose} data-testid="trouble-choose">
              {t.kind === 'settings' ? 'Choose a campaign' : 'Choose another campaign'}
            </button>
            {rest.length > 0 && !older && (
              <button disabled={busy} onClick={() => setOlder(true)}>
                Other autosaves
              </button>
            )}
            {t.best && (
              <button className="primary" disabled={busy} onClick={() => void act(() => window.tabletop.safety.recover(t.best!.file))} data-testid="trouble-open-best">
                {busy ? 'Opening…' : `Open the ${clock(t.best.time)} autosave`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * The main window: the table, with any message about a campaign that couldn't be opened, damaged settings or a failed
 * save over it. While no campaign is open at all there is no table to show, only the message.
 */
export function MainWindow(): JSX.Element | null {
  const [safety, setSafety] = useState<SafetyView | null>(null)
  const [choosing, setChoosing] = useState<CampaignsTab | null>(null)
  useEffect(() => {
    void window.tabletop.safety.get().then(setSafety)
    return window.tabletop.safety.onChange(setSafety)
  }, [])
  const trouble = safety?.trouble ?? null
  useEffect(() => {
    if (!trouble) setChoosing(null)
  }, [trouble])
  if (!safety) return null
  return (
    <>
      {trouble && !trouble.open ? <div className="app safety-empty" /> : <App />}
      {trouble && !choosing && <TroubleDialog key={trouble.dir} trouble={trouble} onChoose={() => setChoosing('list')} />}
      {trouble && choosing && <CampaignsDialog tab={choosing} onTab={setChoosing} onClose={() => setChoosing(null)} onRestartConsole={() => undefined} onSessionZero={() => undefined} />}
      {safety.warnings.length > 0 && (
        <div className="safety-warnings">
          {safety.warnings.map((w) => (
            <div key={w.id} className="safety-warning" role="alert" data-testid={`warning-${w.id}`}>
              <div>
                <b>{w.title}</b>
                <span>{w.text}</span>
              </div>
              <button onClick={() => window.tabletop.safety.dismiss(w.id)}>OK</button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
