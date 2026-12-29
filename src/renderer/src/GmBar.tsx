import { useEffect, useState } from 'react'
import { memoryLevel, type GmSessionView } from '../../shared/gmSession'

const IDLE: GmSessionView = { handover: { phase: 'idle', since: null, forceAt: null }, memory: null }

/** The GM's conversation as the main process reports it. */
export function useGmSession(): GmSessionView {
  const [v, setV] = useState<GmSessionView>(IDLE)
  useEffect(() => {
    void window.tabletop.gm.get().then(setV)
    return window.tabletop.gm.onState(setV)
  }, [])
  return v
}

/** In-app confirmation for New session (no native dialogs). */
export function NewSessionDialog(props: { onClose(): void }): JSX.Element {
  const [busy, setBusy] = useState(false)
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="dialog new-session-dialog" role="dialog" aria-label="Start a new GM session" data-testid="new-session-dialog">
        <div className="dialog-head">Start a new GM session?</div>
        <div className="dialog-body">
          <p>
            The GM writes a hand-over to the journal, makes a backup, then the console restarts fresh and catches up.
          </p>
          <p className="hint">
            Use this when the GM memory bar gets full, or whenever the GM seems to lose track. Nothing on the table changes.
          </p>
        </div>
        <div className="dialog-buttons">
          <button onClick={props.onClose} disabled={busy}>
            Not now
          </button>
          <button
            className="primary"
            disabled={busy}
            data-testid="new-session-confirm"
            onClick={() => {
              setBusy(true)
              void window.tabletop.gm.newSession().finally(props.onClose)
            }}
          >
            Start a new session
          </button>
        </div>
      </div>
    </div>
  )
}

/** Whisper to the GM: a private word the AI player never sees (nor the GM's answer to it). */
export function WhisperDialog(props: { onClose(): void }): JSX.Element {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = (): void => {
    if (!text.trim() || busy) return
    setBusy(true)
    void window.tabletop.aiPlayer
      .whisper(text)
      .then((r) => {
        if (r.ok) props.onClose()
        else setError(r.error ?? 'The whisper was not sent.')
      })
      .finally(() => setBusy(false))
  }
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="dialog whisper-dialog" role="dialog" aria-label="Whisper to the GM" data-testid="whisper-dialog">
        <div className="dialog-head">Whisper to the GM</div>
        <div className="dialog-body">
          <p className="hint">
            Only the GM reads this. The AI player never sees it, or the GM's answer to it. In the console, starting a message with ((secret)) does the same.
          </p>
          <textarea
            autoFocus
            rows={6}
            maxLength={4000}
            value={text}
            data-testid="whisper-text"
            placeholder="Something the players must not know…"
            onChange={(e) => {
              setText(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send()
            }}
          />
          {error && <p className="error">{error}</p>}
        </div>
        <div className="dialog-buttons">
          <button onClick={props.onClose} disabled={busy}>
            Cancel
          </button>
          <button className="primary" disabled={busy || !text.trim()} data-testid="whisper-send" onClick={send}>
            Whisper
          </button>
        </div>
      </div>
    </div>
  )
}

function fmt(n: number): string {
  return n >= 1000 ? `${Math.round(n / 1000).toLocaleString()}k` : String(n)
}

/** The bar above the console: the GM memory gauge and the hand-over state. */
export function GmBar(): JSX.Element {
  const { handover, memory } = useGmSession()
  const [now, setNow] = useState(Date.now())
  const [whisper, setWhisper] = useState(false)
  useEffect(() => {
    if (handover.phase !== 'handing-over') return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(t)
  }, [handover.phase])

  const pct = memory?.percent ?? 0
  const level = memory ? memoryLevel(pct) : 'ok'
  const tip = memory
    ? `GM memory: ${memory.used.toLocaleString()} of ${memory.size.toLocaleString()} tokens used (${pct}%)` +
      `${memory.model ? `, ${memory.model}` : ''}.${memory.compacted ? ' The conversation was compacted (summarised) once already.' : ''}` +
      ' When it gets full, press New session.'
    : "GM memory: shows how full the GM's conversation is, after the GM's first reply."

  return (
    <div className="gm-bar" data-testid="gm-bar">
      <span className={`gm-memory ${level}`} title={tip} data-testid="gm-memory" data-percent={memory ? pct : ''}>
        <span className="label">GM memory {memory ? `${pct}%` : '–'}</span>
        <span className="meter">
          <span className="fill" style={{ width: `${pct}%` }} />
        </span>
        {memory && handover.phase === 'idle' && <span className="tokens">{fmt(memory.used)} / {fmt(memory.size)}</span>}
        {memory?.compacted && <span className="compacted">compacted</span>}
      </span>
      {level === 'red' && handover.phase === 'idle' && <span className="gm-hint" data-testid="gm-memory-hint">Time for a New session</span>}
      <span className="spacer" />
      <button
        className="gm-whisper"
        data-testid="gm-whisper"
        title="Tell the GM something in private. The AI player never sees it, or the GM's answer."
        onClick={() => setWhisper(true)}
      >
        Whisper
      </button>
      {whisper && <WhisperDialog onClose={() => setWhisper(false)} />}
      {handover.phase === 'handing-over' && (
        <span className="handover" data-testid="handover-state" title="The GM is writing the hand-over. The console restarts by itself when it's done.">
          Handing over…
          <button onClick={() => void window.tabletop.gm.cancelHandover()} data-testid="handover-cancel">
            Cancel
          </button>
          {handover.forceAt !== null && now >= handover.forceAt && (
            <button onClick={() => void window.tabletop.gm.restartAnyway()} data-testid="handover-force" title="The GM hasn't finished. Restart the console with a fresh conversation anyway.">
              Restart anyway
            </button>
          )}
        </span>
      )}
      {handover.phase === 'restarting' && (
        <span className="handover" data-testid="handover-state">
          Starting a new GM session…
        </span>
      )}
    </div>
  )
}
