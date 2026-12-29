import { useEffect, useRef, useState } from 'react'
import type { RelayView } from '../../shared/aiPlayer'
import { audio } from './audio/engine'
import { prefs } from './prefs'

/** A reply this short after the player's message needs no sign. */
const SHOW_AFTER_MS = 800

/** On the table while the GM works on its answer, and while something the player did at the table waits to reach it. */
export function GmSign(props: { relay: RelayView; playing: boolean }): JSX.Element | null {
  const { relay, playing } = props
  const [long, setLong] = useState(false)
  const thinking = relay.thinking && !playing
  useEffect(() => {
    if (!thinking) return setLong(false)
    const t = setTimeout(() => setLong(true), SHOW_AFTER_MS)
    return () => clearTimeout(t)
  }, [thinking])
  if (relay.waiting) {
    const typing = relay.waiting.for === 'typing'
    return (
      <div className="gm-sign waiting" role="status" data-testid="gm-waiting">
        <span>{typing ? 'Not told to the GM yet: you have a message half written to it.' : 'The GM will hear this as soon as it has finished.'}</span>
        {typing && (
          <button onClick={() => window.tabletop.table.waiting('send')} title="Types it onto the end of your message and sends both" data-testid="gm-waiting-send">
            Send both now
          </button>
        )}
        <button onClick={() => window.tabletop.table.waiting('drop')} data-testid="gm-waiting-drop">
          Don't send
        </button>
      </div>
    )
  }
  if (!thinking || !long) return null
  return (
    <div className="gm-sign" role="status" data-testid="gm-thinking">
      <span className="quill" aria-hidden="true">
        ✒
      </span>
      The GM is thinking
      <span className="dots" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
    </div>
  )
}

/** When the GM has finished (its words and its moves on the table) and the player is looking at another program: a chime and the taskbar. */
export function useFinishedSignal(gmBusy: boolean, connected: boolean): void {
  const was = useRef(false)
  useEffect(() => {
    if (gmBusy) {
      was.current = true
      return
    }
    if (!was.current) return
    // A moment's grace: the GM often starts its next step right after the last.
    const t = setTimeout(() => {
      was.current = false
      const p = prefs()
      if (!connected || (!p.chime && !p.flash)) return
      void window.tabletop.attention(p.flash).then((away) => {
        if (away && p.chime) audio.playNamed('heal-chime', 0.6)
      })
    }, 600)
    return () => clearTimeout(t)
  }, [gmBusy, connected])
}
