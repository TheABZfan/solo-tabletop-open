import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type RefObject, type ReactNode } from 'react'
import { beginDrag, dockPanel, keepPanelsOnScreen, isFloating, justDragged, raise, roomBelow, setPlace, usePanelPlace } from './panelLayout'
import type { RollRecord } from '../../shared/ipc'
import { applyAdvantage } from '../../shared/dice'

/** Side panels fold to their title with a click; remembered on this PC. */
export function useFold(key: string, first = false): [boolean, () => void] {
  const [folded, setFolded] = useState(() => (localStorage.getItem(`fold:${key}`) ?? (first ? '1' : '0')) === '1')
  const toggle = (): void =>
    setFolded((f) => {
      localStorage.setItem(`fold:${key}`, f ? '0' : '1')
      return !f
    })
  return [folded, toggle]
}

export function FoldTitle(props: { folded: boolean; onToggle: () => void; children: ReactNode; testId?: string }): JSX.Element {
  return (
    <button
      className="fold-title"
      onClick={() => {
        if (!justDragged()) props.onToggle()
      }}
      aria-expanded={!props.folded}
      title={props.folded ? 'Show' : 'Fold away'}
      data-testid={props.testId}
    >
      {props.children}
      <span className="fold-mark">{props.folded ? '+' : '−'}</span>
    </button>
  )
}

/** A small brass padlock, open or shut. */
export function LockIcon({ locked }: { locked: boolean }): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
      <path
        d={locked ? 'M4.5 7V5a3.5 3.5 0 0 1 7 0v2' : 'M4.5 7V5a3.5 3.5 0 0 1 6.8-1.2'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect x="2.5" y="7" width="11" height="7.5" rx="1.5" fill="currentColor" />
      <circle cx="8" cy="10.6" r="1.2" fill="rgba(0,0,0,0.55)" />
    </svg>
  )
}

/** The buttons at the right of a movable panel's title bar: back to its place (when moved), and the lock. */
export function PanelTools({ id, name, floating, locked }: { id: string; name: string; floating: boolean; locked: boolean }): JSX.Element {
  return (
    <span className="panel-tools">
      {floating && !locked && (
        <button className="panel-tool" title={`Put ${name} back in its place`} aria-label={`Put ${name} back`} onClick={() => dockPanel(id)} data-testid={`panel-dock-${id}`}>
          ⇲
        </button>
      )}
      <button
        className={`panel-tool panel-lock ${locked ? 'on' : ''}`}
        title={locked ? `Unlock ${name} so it can be moved and resized` : `Lock ${name} where it is`}
        aria-label={locked ? `Unlock ${name}` : `Lock ${name}`}
        aria-pressed={locked}
        onClick={() => setPlace(id, { locked: !locked })}
        data-testid={`panel-lock-${id}`}
      >
        <LockIcon locked={locked} />
      </button>
    </span>
  )
}

/**
 * Every panel on the Table: folds to its title bar, drags anywhere by its title bar, resizes from its bottom-right
 * corner, and locks (top right) so it can't be moved or resized by accident. A panel the player hasn't moved stays in the
 * right-hand column. `title` is the title bar's content (usually a FoldTitle).
 */
export function MovablePanel(
  props: {
    id: string
    name: string
    className: string
    folded: boolean
    title: ReactNode
    titleClass?: string
    testId?: string
    children: ReactNode
  } & Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'className' | 'children'>
): JSX.Element {
  const { id, name, className, folded, title, titleClass, testId, children, style, ...rest } = props
  const place = usePanelPlace(id)
  const box = useRef<HTMLDivElement>(null)
  const floating = isFloating(place)
  const locked = !!place.locked
  const frame: CSSProperties = floating
    ? {
        position: 'fixed',
        left: place.x,
        top: place.y,
        width: place.w,
        height: folded ? undefined : place.h,
        maxHeight: folded ? undefined : roomBelow(place.y!),
        zIndex: 10 + (place.z ?? 0) % 1000,
        margin: 0
      }
    : { width: place.w, height: folded ? undefined : place.h }
  return (
    <div
      ref={box}
      {...rest}
      className={`panel movable ${className} ${folded ? 'folded' : ''} ${floating ? 'floating' : ''} ${locked ? 'locked' : ''} ${place.h && !folded ? 'sized' : ''}`}
      style={{ ...style, ...frame }}
      data-testid={testId}
      data-panel-id={id}
      data-floating={floating ? 'true' : 'false'}
      data-locked={locked ? 'true' : 'false'}
      onMouseDownCapture={() => raise(id)}
    >
      <div
        className={`panel-title panel-head ${titleClass ?? ''}`}
        onMouseDown={(e) => beginDrag(e, id, box.current, 'move')}
        title={locked ? undefined : 'Drag to move'}
        data-testid={`panel-head-${id}`}
      >
        {title}
        <PanelTools id={id} name={name} floating={floating} locked={locked} />
      </div>
      {children}
      {!locked && !folded && <ResizeGrips id={id} box={box} />}
    </div>
  )
}

/** The two bottom corners: drag either to resize (the left one keeps the right edge where it is). */
export function ResizeGrips({ id, box }: { id: string; box: RefObject<HTMLElement> }): JSX.Element {
  return (
    <span className="panel-grips">
      <span className="panel-resize left" title="Drag to resize" onMouseDown={(e) => beginDrag(e, id, box.current, 'resize-left')} data-testid={`panel-resize-left-${id}`} />
      <span className="panel-resize" title="Drag to resize" onMouseDown={(e) => beginDrag(e, id, box.current, 'resize')} data-testid={`panel-resize-${id}`} />
    </span>
  )
}

/** Keep the panels' layout tidy when the window is resized (floating ones are pulled back inside the table). */
export function usePanelsOnScreen(): void {
  useEffect(() => keepPanelsOnScreen(), [])
}

export function DiceTray(props: {
  /** Open the dice workshop. */
  onWorkshop: () => void
  animate: boolean
  onAnimate: (v: boolean) => void
  onError: (m: string) => void
}): JSX.Element {
  const [formula, setFormula] = useState('')
  const [reason, setReason] = useState('')
  const [adv, setAdv] = useState<'none' | 'advantage' | 'disadvantage'>('none')
  const [busy, setBusy] = useState(false)

  const roll = async (f: string): Promise<void> => {
    if (!f.trim() || busy) return
    let text = f
    try {
      text = applyAdvantage(f, adv)
    } catch {
      // let the main process explain the problem
    }
    setBusy(true)
    const r = await window.tabletop.table.roll(text, reason || undefined)
    setBusy(false)
    if (!r.ok) props.onError(r.error ?? 'That roll did not work.')
    else {
      setReason('')
      setAdv('none')
    }
  }

  return (
    <>
      <div className="dice-buttons">
        {['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd%'].map((d) => (
          <button key={d} onClick={() => void roll(d)} disabled={busy} data-testid={`roll-${d}`}>
            {d}
          </button>
        ))}
      </div>
      <form
        className="dice-form"
        onSubmit={(e) => {
          e.preventDefault()
          void roll(formula)
        }}
      >
        <input
          value={formula}
          onChange={(e) => setFormula(e.target.value)}
          placeholder="2d6+3, 1d20+5…"
          aria-label="Dice formula"
          data-testid="dice-formula"
        />
        <button type="submit" disabled={busy || !formula.trim()} data-testid="dice-roll">
          Roll
        </button>
      </form>
      <input
        className="dice-reason"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="What for? (optional, e.g. Stealth)"
        aria-label="Reason"
        data-testid="dice-reason"
      />
      <div className="dice-options">
        <label>
          <input type="checkbox" checked={adv === 'advantage'} onChange={(e) => setAdv(e.target.checked ? 'advantage' : 'none')} />
          Advantage
        </label>
        <label>
          <input
            type="checkbox"
            checked={adv === 'disadvantage'}
            onChange={(e) => setAdv(e.target.checked ? 'disadvantage' : 'none')}
          />
          Disadvantage
        </label>
        <label title="Turn off to see results instantly. The physics still decides.">
          <input type="checkbox" checked={props.animate} onChange={(e) => props.onAnimate(e.target.checked)} data-testid="dice-animate" />
          3D dice
        </label>
        <button onClick={props.onWorkshop} title="Colours, materials, patterns and sounds for your dice" data-testid="dice-workshop-open">
          Dice workshop
        </button>
      </div>
    </>
  )
}

function RollLine({ r }: { r: RollRecord }): JSX.Element {
  const dice = r.terms.flatMap((t) => t.dice)
  return (
    <li className={`roll ${r.who}`} data-testid="roll-entry" data-roll-id={r.id} data-total={r.total}>
      <div className="roll-head">
        <span className="who">{r.who === 'player' ? 'You' : 'GM'}</span>
        {r.reason && <span className="reason">{r.reason}</span>}
        <span className="total">{r.total}</span>
      </div>
      <div className="roll-detail">
        <span className="formula">{r.formula}</span>{' '}
        {dice.map((d, i) => (
          <span key={i} className={`die ${d.kept ? '' : 'dropped'} ${d.value === d.sides && d.sides === 20 ? 'crit' : ''} ${d.value === 1 && d.sides === 20 ? 'fumble' : ''}`}>
            {d.value}
          </span>
        ))}
      </div>
      {r.result && (
        <div className={`roll-outcome ${r.tag ?? ''}`} data-testid="roll-result">
          {r.result}
        </div>
      )}
    </li>
  )
}

export function RollLog({ rolls, pending }: { rolls: RollRecord[]; pending: Set<string> }): JSX.Element {
  const shown = rolls.filter((r) => !pending.has(r.id)).slice(-12).reverse()
  return shown.length === 0 ? <div className="muted small">No rolls yet.</div> : <ul>{shown.map((r) => <RollLine key={r.id} r={r} />)}</ul>
}
