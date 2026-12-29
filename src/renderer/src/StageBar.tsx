import { useEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { beginDrag, floatsOverWindow, isFloating, justDragged, roomBelow, usePanelPlace } from './panelLayout'
import { PanelTools, ResizeGrips } from './TablePanels'
import { NarrationWords } from './NarratorControls'
import { TiredListButton } from './TiredPhrases'
import { STAGE_SPEEDS, type StageSpeed, type StageState } from '../../shared/stage'

export interface Narration {
  id: string
  text: string
  speaker?: string
  /** What the narrator read aloud (set only for spoken lines): the replay button reads it again. */
  voice?: string
  /** Which GM turn the line belongs to: lines from earlier turns are shown dimmed. */
  turn: number
}

const PACES: Record<StageSpeed, string> = { slow: 'Slow', normal: 'Normal', fast: 'Fast', click: 'Click to continue' }

/** While the GM's steps play: how far along, pause, skip and pace. In the narration's title bar, or by itself when there are no words. */
function TurnControls(props: { stage: StageState; speed: StageSpeed; onSpeed: (s: StageSpeed) => void; said?: string }): JSX.Element {
  const { stage } = props
  const control = window.tabletop.stage.control
  // What is happening now, unless the words under it say the same.
  const now = stage.paused ? 'Paused' : stage.held ? 'Waiting: come back to the Table to watch it' : (stage.current ?? '…')
  const repeats = !stage.paused && !stage.held && !!props.said && now.includes(props.said.slice(0, 30))
  return (
    <span className={`stage-bar ${stage.paused ? 'paused' : ''}`} role="status" data-testid="stage-bar">
      <span className="stage-label">GM&apos;s turn</span>
      {stage.total > 1 && (
        <span className="stage-progress" data-testid="stage-progress">
          {Math.max(1, Math.min(stage.done, stage.total))}/{stage.total}
        </span>
      )}
      <span className="stage-current" data-testid="stage-current" title={now}>
        {repeats ? '' : now}
      </span>
      <button onClick={() => control({ type: stage.paused ? 'resume' : 'pause' })} data-testid={stage.paused ? 'stage-resume' : 'stage-pause'}>
        {stage.paused ? 'Resume' : 'Pause'}
      </button>
      <button onClick={() => control({ type: 'skip' })} title="Show everything that's left at once" data-testid="stage-skip">
        Skip
      </button>
      <select value={props.speed} onChange={(e) => props.onSpeed(e.target.value as StageSpeed)} aria-label="GM pace" title="How fast the GM's turns play" data-testid="stage-pace">
        {STAGE_SPEEDS.map((s) => (
          <option key={s} value={s}>
            {PACES[s]}
          </option>
        ))}
      </select>
    </span>
  )
}

/**
 * The GM's narration, on every tab. Lines stack up (newest at the bottom) instead of replacing each other, and stay
 * until the player hides them; lines from earlier turns are dimmed. On the "Click" pace the newest line waits for Continue.
 * While the GM's turn plays, its controls are in the title bar. Over a page (any tab but the Table) it starts folded, as a
 * small tag in the corner that opens with a click.
 */
export function NarrationPanel(props: {
  lines: Narration[]
  turn: number
  awaiting: string | null
  hidden: boolean
  stage?: StageState
  speed: StageSpeed
  onSpeed: (s: StageSpeed) => void
  /** Over a page: folded away to the small tag. */
  tag: boolean
  onContinue: () => void
  onHide: () => void
  onShow: () => void
  /** Read a spoken line aloud again. */
  onReplay?: (n: Narration) => void
}): JSX.Element | null {
  const { lines, turn, awaiting, hidden } = props
  const body = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const place = usePanelPlace('narration')
  const floating = isFloating(place)
  const locked = !!place.locked
  const last = lines[lines.length - 1]?.id
  useEffect(() => {
    const el = body.current
    if (el) el.scrollTop = el.scrollHeight
  }, [last, hidden, awaiting, floating])
  const busy = !!props.stage?.busy
  const newest = lines[lines.length - 1]
  const controls = busy && props.stage && <TurnControls stage={props.stage} speed={props.speed} onSpeed={props.onSpeed} said={hidden ? undefined : newest?.text} />
  if (props.tag && !floating) {
    if (!newest && !busy) return null
    return (
      <button key={last} className={`narration-show narration-tag${awaiting ? ' waiting' : ''}`} onClick={props.onShow} disabled={!newest} title="Open the GM's narration here" data-testid="narration-show">
        <b>{awaiting ? 'GM, waiting for you' : "GM"}</b>
        <em>{newest ? newest.text : (props.stage?.current ?? '…')}</em>
        {newest && <span aria-hidden="true">▴</span>}
      </button>
    )
  }
  if (hidden || !newest) {
    if (!newest && !busy) return null
    return (
      <>
        {controls && <div className="stage-strip">{controls}</div>}
        {newest && (
          <button className="narration-show" onClick={props.onShow} data-testid="narration-show" title="Show the GM's narration again">
            ✦ Narration{awaiting ? ' · waiting for you' : ''}
          </button>
        )}
      </>
    )
  }
  // Moved by the player: it floats where they left it (out of the bottom dock), at the size they gave it, anywhere in the window,
  // over the GM console too.
  const frame: CSSProperties = floating
    ? { position: 'fixed', left: place.x, top: place.y, width: place.w, height: place.h, maxHeight: roomBelow(place.y!, 'narration') }
    : { width: place.w, height: place.h }
  const panel = (
    <div
      ref={box}
      className={`narration ${floating ? 'floating' : ''} ${locked ? 'locked' : ''} ${place.h ? 'sized' : ''}`}
      style={frame}
      data-testid="narration-panel"
      data-panel-id="narration"
      data-floating={floating ? 'true' : 'false'}
      data-locked={locked ? 'true' : 'false'}
    >
      <div
        className="narration-grip"
        onMouseDown={(e) => beginDrag(e, 'narration', box.current, 'move')}
        title={locked ? undefined : 'Drag to move'}
        data-testid="panel-head-narration"
      >
        {controls || <span className="narration-grip-label">✦ Narration</span>}
        <TiredListButton />
        <PanelTools id="narration" name="the narration" floating={floating} locked={locked} />
        <button
          className="narration-hide"
          onClick={() => {
            if (!justDragged()) props.onHide()
          }}
          title="Hide the narration (it comes back with the next line)"
          data-testid="narration-hide"
        >
          ×
        </button>
      </div>
      <div className="narration-lines" ref={body} data-testid="narration">
        {lines.map((n) => (
          <p key={n.id} className={`narr-line ${n.turn < turn ? 'old' : ''} ${n.id === last ? 'newest' : ''}`} data-testid="narration-line">
            {n.speaker ? (
              <>
                <span className="speaker">{n.speaker}</span> “<NarrationWords text={n.text} />”
              </>
            ) : (
              <NarrationWords text={n.text} />
            )}
            {n.voice && props.onReplay && (
              <button className="narr-replay" onClick={() => props.onReplay?.(n)} title="Hear this line again" aria-label="Hear this line again" data-testid="narration-replay">
                ↻
              </button>
            )}
          </p>
        ))}
      </div>
      {awaiting && (
        <button className="narration-continue" onClick={props.onContinue} data-testid="narration-continue">
          Continue ▸ <span className="muted">(Space)</span>
        </button>
      )}
      {!locked && <ResizeGrips id="narration" box={box} />}
    </div>
  )
  // The bottom dock is shifted with a transform, which would pin a "fixed" box to the dock, and the table pane would
  // keep it under the console: float it from the page itself instead.
  if (floating && floatsOverWindow('narration')) return createPortal(panel, document.body)
  const stage = floating ? document.querySelector('.stage-area') : null
  return stage ? createPortal(panel, stage) : panel
}
