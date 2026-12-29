import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { TableState } from '../../shared/ipc'
import { floorName, floorOf } from '../../shared/floors'
import { howFar, onWhichFloor, squareName } from '../../shared/squareName'

/** Right-click on the battlemap: say something about that square, and the GM gets the exact spot with it. */
export function SquareMenu(props: {
  state: TableState
  cell: string
  tokenId: string | null
  at: { x: number; y: number }
  /** A house stands there: its roof is on, or taken off. */
  roof?: 'on' | 'off'
  onClose: () => void
  onError: (m: string) => void
}): JSX.Element | null {
  const { cell, onClose } = props
  const scene = props.state.scene
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [pos, setPos] = useState({ left: props.at.x + 18, top: props.at.y })
  const [asking, setAsking] = useState(false)
  const [sending, setSending] = useState(false)
  const [words, setWords] = useState('')

  useLayoutEffect(() => {
    const el = box.current
    const area = el?.parentElement
    if (!el || !area) return
    const right = props.at.x + 18
    setPos({
      left: right + el.offsetWidth > area.clientWidth - 8 ? Math.max(8, props.at.x - el.offsetWidth - 18) : right,
      top: Math.max(8, Math.min(area.clientHeight - el.offsetHeight - 8, props.at.y - 40))
    })
  }, [props.at.x, props.at.y, sending])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    const down = (e: PointerEvent): void => {
      if (!box.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', down, true)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', down, true)
    }
  }, [onClose])

  if (!scene) return null
  const hero = scene.tokens.find((t) => t.owner === 'player')
  const name = squareName(scene, cell, props.tokenId)
  const at = onWhichFloor(cell)
  const shown = scene.floors ? `${at.cell}, ${floorName(scene, at.floor)}` : at.cell
  const sameFloor = !!hero && floorOf(hero) === at.floor
  const token = props.tokenId ? scene.tokens.find((t) => t.id === props.tokenId) : undefined
  const spot = name ? `${name} (${cell})` : `the spot at ${cell}`
  const companions = scene.tokens.filter((t) => t.companion && t.id !== token?.id)
  const tell = (text: string): void => {
    onClose()
    void window.tabletop.table.tell(text).then((r) => {
      if (r === 'off') props.onError("The GM console isn't running, so the GM didn't hear that.")
    })
  }
  const go = (): void => {
    onClose()
    if (hero)
      void window.tabletop.table.moveToken(hero.id, [at.cell]).then((r) => {
        if (!r.ok && r.error) props.onError(r.error)
      })
  }
  const turnRoof = (on: boolean): void => {
    onClose()
    void window.tabletop.table.roof(on, cell).then((r) => {
      if (!r.ok && r.error) props.onError(r.error)
    })
  }
  const say = (): void => {
    const t = words.trim()
    if (!t) return
    tell(asking ? `About ${spot}: ${t}` : `${/[.!?…]$/.test(t) ? t : `${t}.`} (I mean ${spot}.)`)
  }
  return (
    <div className="square-menu" ref={box} style={pos} role="dialog" aria-label={`Square ${shown}`} data-testid="square-menu" data-cell={cell}>
      <h4>
        {shown}
        {name ? ` · ${name}` : ''}
      </h4>
      {hero && (
        <p className="muted">
          {token?.id === hero.id ? hero.name : `${howFar(scene, hero, cell)}${at.cell === hero.cell && sameFloor ? '' : ` from ${hero.name}`}`}
        </p>
      )}
      <button className="primary" onClick={() => tell(`I look closely at ${spot}.`)} data-testid="square-look">
        Look closely at {token ? 'them' : 'this'}
      </button>
      {hero && !token && sameFloor && (
        <button onClick={go} data-testid="square-go">
          Go here
        </button>
      )}
      {props.roof && (
        <button onClick={() => turnRoof(props.roof === 'off')} data-testid="square-roof">
          {props.roof === 'on' ? 'Take the roof off this house' : 'Put the roof back on'}
        </button>
      )}
      <button
        onClick={() => {
          setAsking(true)
          input.current?.focus()
        }}
        aria-pressed={asking}
        data-testid="square-ask"
      >
        Ask the GM about {token ? 'them' : 'this'}
      </button>
      {companions.length > 0 && (
        <button onClick={() => setSending((s) => !s)} aria-expanded={sending} data-testid="square-send">
          Send someone {token ? 'to them' : 'here'} {sending ? '▾' : '▸'}
        </button>
      )}
      {sending && (
        <div className="send-who">
          {companions.map((c) => (
            <button key={c.id} onClick={() => tell(`${c.name}, go to ${spot}.`)} data-testid={`send-${c.id}`}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          say()
        }}
      >
        <input ref={input} value={words} maxLength={400} onChange={(e) => setWords(e.target.value)} placeholder={asking ? 'What do you want to know?' : 'Or say what you do here…'} data-testid="square-words" />
      </form>
      <p className="muted hint">Enter sends it to the GM with the square.</p>
    </div>
  )
}
