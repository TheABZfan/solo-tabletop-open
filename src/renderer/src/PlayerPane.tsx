import { useEffect, useRef, useState } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { NOTE_MAX, WHO_LABEL, WHO_PLAYS, type AiPlayerView, type PartyMember, type WhoPlays } from '../../shared/aiPlayer'
import './aiPlayer.css'
import { prefs, theme, usePrefs, useTheme } from './prefs'

const IDLE: AiPlayerView = {
  party: [],
  active: false,
  console: { running: false, error: null },
  relay: { phase: 'idle', gmBusy: false, note: null, exchanges: 0, auto: false, thinking: false, waiting: null },
  stale: false
}

/** The AI player as the main process reports it. */
export function useAiPlayer(campaignDir: string): AiPlayerView {
  const [v, setV] = useState<AiPlayerView>(IDLE)
  useEffect(() => {
    void window.tabletop.aiPlayer.get().then((x) => x && setV(x))
    return window.tabletop.aiPlayer.onState((x) => x && setV(x))
  }, [campaignDir])
  return v
}

function NoteBox(props: { member: PartyMember; onSave(note: string): void }): JSX.Element {
  const [text, setText] = useState(props.member.note)
  useEffect(() => setText(props.member.note), [props.member.note])
  return (
    <textarea
      className="who-note"
      data-testid={`who-note-${props.member.sheet}`}
      value={text}
      maxLength={NOTE_MAX}
      rows={4}
      placeholder={`What makes ${props.member.name} their own person: how they talk, what they want, what they fear, their habits and flaws, and how they differ from the rest of the party.`}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== props.member.note && props.onSave(text)}
    />
  )
}

/** One of the AI player's notebooks (or a character's bonds), which the player may edit too. Saved when they leave the box. */
function BookBox(props: {
  book: { key: string; name: string; text: string }
  onSaved(text: string): void
  onError(e: string | null): void
  bonds?: boolean
}): JSX.Element {
  const [text, setText] = useState(props.book.text)
  useEffect(() => setText(props.book.text), [props.book.text])
  const save = (): void => {
    if (text === props.book.text) return
    const write = props.bonds ? window.tabletop.aiPlayer.setBonds : window.tabletop.aiPlayer.setNotebook
    void write(props.book.key, text).then((r) => {
      props.onError(r.ok ? null : (r.error ?? 'That did not save.'))
      if (r.ok) props.onSaved(text.trim())
    })
  }
  return (
    <textarea
      className="who-note who-book"
      data-testid={`who-${props.bonds ? 'bonds' : 'book'}-text-${props.book.key}`}
      value={text}
      rows={8}
      placeholder={
        props.bonds
          ? 'No bonds yet. One line per person or faction, "Who: what they feel and why". The AI player keeps these as it plays; you can change any.'
          : 'Nothing written yet. The AI player writes here as it plays; you can add or change anything.'
      }
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
    />
  )
}

/** Who plays each party member, and the note that keeps each AI-played character distinct. */
export function WhoPlaysDialog(props: { view: AiPlayerView; onClose(): void }): JSX.Element {
  const [error, setError] = useState<string | null>(null)
  const set = (sheet: string, change: { who?: WhoPlays; note?: string }): void => {
    void window.tabletop.aiPlayer.set(sheet, change).then((r) => setError(r.ok ? null : (r.error ?? 'That did not work.')))
  }
  const { party } = props.view
  const [books, setBooks] = useState<{ key: string; name: string; text: string }[]>([])
  const [bonds, setBonds] = useState<{ key: string; name: string; text: string }[]>([])
  useEffect(() => {
    void window.tabletop.aiPlayer.notebooks().then(setBooks, () => undefined)
    void window.tabletop.aiPlayer.bonds().then(setBonds, () => undefined)
  }, [party.map((m) => `${m.sheet}:${m.who}`).join(',')])
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className="dialog who-plays-dialog" role="dialog" aria-label="Who plays" data-testid="who-plays-dialog">
        <div className="dialog-head">Who plays</div>
        <div className="dialog-body">
          <p className="hint">
            Choose who speaks and acts for each party member. The AI player is a second AI (Claude Code, or Codex if this campaign is set to it) that sits at the table as
            a player; it sees only what a player would. It uses your own plan for that agent while it plays.
          </p>
          {!party.length && <p>There are no characters in this campaign yet.</p>}
          {party.map((m) => (
            <div className="who-row" key={m.sheet} data-testid={`who-row-${m.sheet}`}>
              <div className="who-line">
                <span className="who-name">{m.name}</span>
                <span className="who-kind">{m.kind === 'pc' ? 'player character' : 'companion'}</span>
                <select value={m.who} data-testid={`who-select-${m.sheet}`} onChange={(e) => set(m.sheet, { who: e.target.value as WhoPlays })}>
                  {WHO_PLAYS.map((w) => (
                    <option key={w} value={w}>
                      {WHO_LABEL[w]}
                    </option>
                  ))}
                </select>
              </div>
              {m.who === 'ai' && <NoteBox member={m} onSave={(note) => set(m.sheet, { note })} />}
            </div>
          ))}
          {books.length > 1 && (
            <div className="who-books" data-testid="who-books">
              <div className="who-books-head">What the AI player has written down</div>
              <p className="hint">
                Its own memory between sessions, and each character&apos;s bonds: how they feel about people and factions, and why. It writes these
                itself, and you can change them too. Bonds are shown to it (and to the GM) whenever those people are in play.
              </p>
              {books.map((b) => (
                <details key={b.key} data-testid={`who-book-${b.key}`}>
                  <summary>
                    {b.name}
                    {b.text ? '' : ' (nothing yet)'}
                  </summary>
                  <BookBox book={b} onError={setError} onSaved={(text) => setBooks((all) => all.map((x) => (x.key === b.key ? { ...x, text } : x)))} />
                </details>
              ))}
              {bonds.map((b) => (
                <details key={`bonds-${b.key}`} data-testid={`who-bonds-${b.key}`}>
                  <summary>
                    {b.name}&apos;s bonds
                    {b.text ? '' : ' (none yet)'}
                  </summary>
                  <BookBox bonds book={b} onError={setError} onSaved={(text) => setBonds((all) => all.map((x) => (x.key === b.key ? { ...x, text } : x)))} />
                </details>
              ))}
            </div>
          )}
          {props.view.stale && (
            <p className="who-stale" data-testid="who-stale">
              The Player console started before these changes. Restart it (Player tab) so it learns of them.
            </p>
          )}
          {error && (
            <p className="who-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="dialog-buttons">
          <button className="primary" onClick={props.onClose} data-testid="who-plays-close">
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

/** The bar above the consoles: which console is on show, the Step button and what the relay is doing. */
export function AiPlayerBar(props: { view: AiPlayerView; tab: 'gm' | 'player'; onTab(t: 'gm' | 'player'): void; onWhoPlays(): void }): JSX.Element {
  const { view } = props
  const { relay } = view
  const busy = relay.phase !== 'idle'
  const stepTip = !view.console.running
    ? 'Start the Player console first (Player tab).'
    : relay.gmBusy
      ? 'The GM still seems to be writing. Step hands over what it has said so far.'
      : 'One exchange: the AI player reads what the GM said and answers, then the GM replies.'
  return (
    <div className="ai-bar" data-testid="ai-bar">
      <div className="ai-tabs" role="tablist">
        <button role="tab" aria-selected={props.tab === 'gm'} className={props.tab === 'gm' ? 'on' : ''} onClick={() => props.onTab('gm')} data-testid="console-tab-gm">
          GM
        </button>
        <button role="tab" aria-selected={props.tab === 'player'} className={props.tab === 'player' ? 'on' : ''} onClick={() => props.onTab('player')} data-testid="console-tab-player">
          Player{view.console.running ? ' ●' : ''}
        </button>
      </div>
      <span className="ai-note" data-testid="ai-note" title={relay.note ?? ''}>
        {relay.note ?? (view.active ? (view.console.running ? (relay.auto ? 'Auto is on: the AI player answers when the GM has finished.' : 'Ready. Press Step for one exchange.') : 'The AI player has characters. Start it in the Player tab.') : '')}
      </span>
      <span className="spacer" />
      {view.active && view.console.running && (
        <button
          className={relay.auto ? 'ai-auto on' : 'ai-auto'}
          aria-pressed={relay.auto}
          onClick={() => void window.tabletop.aiPlayer.auto(!relay.auto)}
          title={
            relay.auto
              ? 'Auto is on: each time the GM finishes and its narration has played, the AI player answers by itself. Click to go back to Step.'
              : 'Auto: keep playing without pressing Step. The AI player answers each time the GM finishes and its narration has played. It waits while you type to the GM.'
          }
          data-testid="ai-auto"
        >
          {relay.auto ? 'Auto: on' : 'Auto: off'}
        </button>
      )}
      {view.active && view.console.running && !busy && !relay.auto && (
        <button className="primary" onClick={() => void window.tabletop.aiPlayer.step()} title={stepTip} data-testid="ai-step">
          Step
        </button>
      )}
      {busy && (
        <button onClick={() => void window.tabletop.aiPlayer.cancel()} title="Stop waiting for this exchange. Nothing is undone; the consoles carry on." data-testid="ai-cancel">
          Stop waiting
        </button>
      )}
      <button onClick={props.onWhoPlays} data-testid="who-plays-open" title="Choose who plays each character: you, the AI player or the GM.">
        Who plays
      </button>
    </div>
  )
}

/** The Player console: a second terminal running claude as a player. Started by the player, never by itself. */
export function PlayerPane(props: { view: AiPlayerView; visible: boolean; onWhoPlays(): void }): JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const term = useRef<Terminal | null>(null)
  const fit = useRef<FitAddon | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { view } = props

  useEffect(() => {
    const t = new Terminal({
      fontFamily: '"Cascadia Mono", Consolas, "Courier New", monospace',
      fontSize: prefs().console,
      cursorBlink: true,
      scrollback: 10000,
      allowProposedApi: false,
      theme: theme().player
    })
    const f = new FitAddon()
    t.loadAddon(f)
    t.open(host.current!)
    term.current = t
    fit.current = f
    const refit = (): void => {
      try {
        f.fit()
        window.tabletop.player.resize(t.cols, t.rows)
      } catch {
        // pane hidden or zero-sized
      }
    }
    t.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'c' && t.hasSelection()) {
        void navigator.clipboard.writeText(t.getSelection())
        t.clearSelection()
        return false
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'v') {
        void navigator.clipboard.readText().then((text) => t.paste(text))
        return false
      }
      return true
    })
    const sub = t.onData((d) => window.tabletop.player.write(d))
    const offData = window.tabletop.player.onData((d) => t.write(d))
    const offExit = window.tabletop.player.onExit((i) => setError(i.error))
    const offStarted = window.tabletop.player.onStarted(() => {
      t.reset()
      setError(null)
      refit()
    })
    const ro = new ResizeObserver(refit)
    ro.observe(host.current!)
    return () => {
      ro.disconnect()
      sub.dispose()
      offData()
      offExit()
      offStarted()
      t.dispose()
      term.current = null
    }
  }, [])

  const look = useTheme()
  useEffect(() => {
    if (term.current) term.current.options.theme = look.player
  }, [look])
  const { console: fontSize } = usePrefs()
  useEffect(() => {
    if (term.current) term.current.options.fontSize = fontSize
    if (!props.visible) return
    try {
      fit.current?.fit()
      if (term.current) window.tabletop.player.resize(term.current.cols, term.current.rows)
    } catch {
      // not laid out yet
    }
  }, [props.visible, fontSize])

  const start = (restart: boolean): void => {
    const cols = term.current?.cols ?? 100
    const rows = term.current?.rows ?? 30
    void (restart ? window.tabletop.player.restart(cols, rows) : window.tabletop.player.start(cols, rows)).then((i) => {
      setError(i.error)
      if (i.running) term.current?.focus()
    })
  }

  const running = view.console.running
  return (
    <div className="console player-console" data-testid="player-console">
      <div className="gm-bar player-bar">
        <span className="label">AI player{view.party.some((m) => m.who === 'ai') ? `: ${view.party.filter((m) => m.who === 'ai').map((m) => m.name).join(', ')}` : ''}</span>
        <span className="spacer" />
        {view.stale && running && <span className="gm-hint">Who plays changed</span>}
        {running ? (
          <>
            <button onClick={() => start(true)} data-testid="player-restart" title="Start the Player again with fresh instructions (after changing who plays or a note).">
              Restart Player
            </button>
            <button onClick={() => void window.tabletop.player.stop()} data-testid="player-stop" title="Close the Player console. The GM carries on as before.">
              Stop Player
            </button>
          </>
        ) : (
          view.active && (
            <button className="primary" onClick={() => start(false)} data-testid="player-start">
              Start the Player
            </button>
          )
        )}
      </div>
      {error && (
        <div className="banner warn" role="alert" data-testid="player-error">
          {error}
        </div>
      )}
      {!running && (
        <div className="player-empty" data-testid="player-empty">
          {view.active ? (
            <>
              <p>The AI player is ready to join for {view.party.filter((m) => m.who === 'ai').map((m) => m.name).join(', ')}.</p>
              <p className="hint">
                The first time, the agent may ask whether you trust this folder: answer yes. Then press Step whenever you want the AI player to answer the GM.
              </p>
            </>
          ) : (
            <>
              <p>No character is set to the AI player.</p>
              <button onClick={props.onWhoPlays}>Who plays</button>
            </>
          )}
        </div>
      )}
      <div className={`terminal-host${running ? '' : ' idle'}`} ref={host} data-testid="player-terminal" />
    </div>
  )
}
