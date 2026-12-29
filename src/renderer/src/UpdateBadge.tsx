import { useEffect, useRef, useState } from 'react'
import type { UpdateView } from '../../shared/updates'

const SHOW_LINES = 8

/**
 * "Update ready" in the top bar: what the new version brings, Restart now, and whether it installs when the app
 * closes. A live update (GM instructions, rules text, classes, tables) swaps in by itself and shows a short note.
 */
export function UpdateBadge(): JSX.Element | null {
  const [view, setView] = useState<UpdateView | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [liveNote, setLiveNote] = useState<UpdateView['lastLive']>(null)
  const seenLive = useRef<string | null | undefined>(undefined)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const take = (v: UpdateView | null): void => {
      setView(v)
      const id = v?.lastLive?.id ?? null
      // The first view only says where things stand; a pack that arrives later gets the note.
      if (seenLive.current !== undefined && id && id !== seenLive.current) setLiveNote(v?.lastLive ?? null)
      seenLive.current = id
    }
    void window.tabletop.updates.get().then(take)
    return window.tabletop.updates.onState(take)
  }, [])

  useEffect(() => {
    if (!liveNote) return
    const t = setTimeout(() => setLiveNote(null), 9000)
    return () => clearTimeout(t)
  }, [liveNote])

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent): void => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const ready = view?.ready ?? null
  const restart = async (): Promise<void> => {
    setError(null)
    const r = await window.tabletop.updates.restartNow()
    if (!r.ok) setError(r.error ?? 'The update could not start.')
  }

  return (
    <>
      {liveNote && (
        <div className="live-update-note" role="status" data-testid="live-update-note">
          <b>Updated while you play</b>
          <span>No restart needed. The GM is told what changed with your next message.</span>
          {liveNote.summary.slice(0, 3).map((l, i) => (
            <span key={i} className="line">
              {l}
            </span>
          ))}
        </div>
      )}
      {ready && (
        <div className="update-ready" ref={boxRef}>
          <button
            className={`update-button${view?.restarting ? ' busy' : ''}`}
            onClick={() => setOpen((o) => !o)}
            disabled={view?.restarting}
            title="A new version of the app is ready"
            data-testid="update-ready"
          >
            {view?.restarting ? 'Restarting…' : 'Update ready'}
          </button>
          {open && !view?.restarting && (
            <div className="update-popover" role="dialog" aria-label="Update ready" data-testid="update-popover">
              <h3>A new version is ready</h3>
              {ready.summary.length > 0 && (
                <ul>
                  {ready.summary.slice(0, SHOW_LINES).map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                  {ready.summary.length > SHOW_LINES && <li className="more">and {ready.summary.length - SHOW_LINES} more</li>}
                </ul>
              )}
              <p>
                Keep playing if you like. {view?.installOnClose ? 'It installs by itself when you close the app.' : 'It waits until you choose Restart now.'}
              </p>
              <p className="muted">Restart now takes a few seconds and opens this campaign again, with the GM carrying on the same conversation.</p>
              <label className="install-on-close">
                <input
                  type="checkbox"
                  checked={view?.installOnClose ?? true}
                  onChange={(e) => {
                    const on = e.target.checked
                    // Show the new state at once; otherwise the box springs back until the main process answers.
                    setView((v) => (v ? { ...v, installOnClose: on } : v))
                    void window.tabletop.updates.installOnClose(on).then((v) => v && setView(v))
                  }}
                  data-testid="install-on-close"
                />
                Install when I close the app
              </label>
              {view?.dev && <p className="muted">This copy runs from the code folder, so it doesn't install updates.</p>}
              {(error || view?.error) && <p className="update-error">{error ?? view?.error}</p>}
              <div className="update-actions">
                <button onClick={() => setOpen(false)}>Later</button>
                <button className="primary" onClick={() => void restart()} disabled={view?.dev} data-testid="update-restart">
                  Restart now
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}
