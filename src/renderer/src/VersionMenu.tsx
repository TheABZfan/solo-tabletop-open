import { useEffect, useRef, useState } from 'react'
import type { UpdateView } from '../../shared/updates'

const day = (iso: string): string => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** The app's name in the top bar: click it for this version, what it brought, and "Go back to the last version". */
export function VersionMenu(): JSX.Element {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<UpdateView | null>(null)
  const [sure, setSure] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    setSure(false)
    setError(null)
    void window.tabletop.updates.get().then(setView)
    const off = window.tabletop.updates.onState(setView)
    const away = (e: MouseEvent): void => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      off()
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const goBack = async (): Promise<void> => {
    const r = await window.tabletop.updates.goBack()
    if (!r.ok) setError(r.error ?? "That didn't work.")
  }
  const other = view?.other
  return (
    <span className="version-menu" ref={box}>
      <button className="brand" onClick={() => setOpen((o) => !o)} title="This version of the app" data-testid="version-button">
        Solo Tabletop
      </button>
      {open && (
        <div className="update-popover" role="dialog" aria-label="This version" data-testid="version-popover">
          <h3>This version</h3>
          {view?.running ? (
            <>
              <p>Made on {day(view.running.builtAt)}.</p>
              <ul>
                {view.running.summary.slice(0, 8).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
                {view.running.summary.length > 8 && <li className="more">and {view.running.summary.length - 8} more</li>}
              </ul>
            </>
          ) : (
            <p className="muted">What it brought isn't recorded.</p>
          )}
          {!other && <p className="muted">There is no earlier version to go back to yet. After the next update, this one is kept here.</p>}
          {other && !sure && (
            <div className="update-actions">
              <button onClick={() => setSure(true)} disabled={view?.restarting} data-testid="go-back">
                {other.newer ? 'Return to the newer version' : 'Go back to the last version'}
              </button>
            </div>
          )}
          {other && sure && (
            <>
              <p>
                The app closes, puts back the version from {day(other.builtAt)}, and opens this campaign again. Your campaigns stay as they are now. You can return
                from here in the same way.
              </p>
              <div className="update-actions">
                <button onClick={() => setSure(false)}>Cancel</button>
                <button className="primary" onClick={() => void goBack()} disabled={view?.restarting} data-testid="go-back-sure">
                  {view?.restarting ? 'Restarting…' : other.newer ? 'Return and restart' : 'Go back and restart'}
                </button>
              </div>
            </>
          )}
          {error && <p className="update-error">{error}</p>}
        </div>
      )}
    </span>
  )
}
