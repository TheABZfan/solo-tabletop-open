import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { effectItemFor, requestAim, requestChoice } from './aim'
import type { SheetAction, SheetRoll, SheetView } from '../../shared/sheet'

/** Send one sheet action; problems go to the toast. */
export function useSheetAct(sheet: SheetView, onError: (m: string) => void): (a: SheetAction) => Promise<boolean> {
  return async (a) => {
    // An attack or spell with an animation: pick the target on the map, then act as usual.
    // An attack waits for its roll to show the hit or miss; a teleport asks for a square; a spell
    // on yourself needs no aim.
    const fx = effectItemFor(sheet, a)
    if (fx) {
      // A spell that takes an element (Chromatic Orb) asks for it first: it colours the animation.
      // Only one pick (one that names its element): no need to ask.
      const element = fx.elements ? (fx.elements.length === 1 ? fx.elements[0] : await requestChoice(fx.name, fx.elements)) : null
      const target = fx.self ? 'self' : await requestAim(fx.square ? `${fx.name}: pick the square` : fx.name)
      if (target) {
        const r = await window.tabletop.table.effect(sheet.id, fx.id, target, element ?? undefined)
        if (!r.ok && r.error) onError(r.error)
      }
    }
    const r = await window.tabletop.sheets.act(sheet.id, a)
    if (!r.ok) onError(r.error ?? 'That did not work.')
    return r.ok
  }
}

export function signed(n: number | undefined): string {
  if (n === undefined || !Number.isFinite(n)) return '?'
  return n >= 0 ? `+${n}` : `${n}`
}

/** Shift = advantage, Ctrl = disadvantage (or a critical hit for damage). */
export function rollMode(e: { shiftKey: boolean; ctrlKey: boolean }): 'normal' | 'advantage' | 'disadvantage' {
  return e.shiftKey ? 'advantage' : e.ctrlKey ? 'disadvantage' : 'normal'
}

export const ROLL_TIP = 'Click to roll. Shift-click: advantage. Ctrl-click: disadvantage.'
export const DAMAGE_TIP = 'Click to roll damage. Shift-click: critical hit.'

export function RollButton(props: {
  sheet: SheetView
  what: SheetRoll
  label: string
  act: (a: SheetAction) => Promise<boolean>
  damage?: boolean
  className?: string
  testId?: string
}): JSX.Element {
  const { sheet } = props
  if (!sheet.editable) return <span className={`calc-value ${props.className ?? ''}`}>{props.label}</span>
  return (
    <button
      className={`roll-btn ${props.className ?? ''}`}
      title={props.damage ? DAMAGE_TIP : ROLL_TIP}
      data-testid={props.testId}
      onClick={(e) =>
        void props.act(props.damage ? { type: 'roll', what: props.what, crit: e.shiftKey } : { type: 'roll', what: props.what, mode: rollMode(e) })
      }
    >
      {props.label}
    </button>
  )
}

/** A number you can click to type over. Commit on Enter or leaving the box; Esc cancels. */
export function NumberEdit(props: {
  value: number
  onCommit: (n: number) => void
  disabled?: boolean
  className?: string
  min?: number
  testId?: string
  title?: string
}): JSX.Element {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(String(props.value))
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!editing) setText(String(props.value))
  }, [props.value, editing])
  useEffect(() => {
    if (editing) ref.current?.select()
  }, [editing])
  if (props.disabled) return <span className={`num ${props.className ?? ''}`} data-testid={props.testId}>{props.value}</span>
  if (!editing) {
    return (
      <button className={`num editable ${props.className ?? ''}`} onClick={() => setEditing(true)} title={props.title ?? 'Click to change'} data-testid={props.testId}>
        {props.value}
      </button>
    )
  }
  const commit = (): void => {
    setEditing(false)
    const n = Number(text.trim())
    if (Number.isFinite(n) && n !== props.value && (props.min === undefined || n >= props.min)) props.onCommit(Math.round(n))
  }
  return (
    <input
      ref={ref}
      className={`num-input ${props.className ?? ''}`}
      value={text}
      inputMode="numeric"
      autoFocus
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') {
          setText(String(props.value))
          setEditing(false)
        }
      }}
      data-testid={props.testId ? `${props.testId}-input` : undefined}
    />
  )
}

/** Text that saves when you leave the box. */
export function TextEdit(props: { value: string; onCommit: (s: string) => void; disabled?: boolean; placeholder?: string; multiline?: boolean; className?: string; testId?: string }): JSX.Element {
  const [text, setText] = useState(props.value)
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setText(props.value)
  }, [props.value, focus])
  if (props.disabled) return <span className={`text-value ${props.className ?? ''}`}>{props.value || '—'}</span>
  const common = {
    className: `text-input ${props.className ?? ''}`,
    value: text,
    placeholder: props.placeholder,
    onFocus: () => setFocus(true),
    onBlur: () => {
      setFocus(false)
      if (text !== props.value) props.onCommit(text)
    },
    'data-testid': props.testId
  }
  return props.multiline ? (
    <textarea {...common} onChange={(e) => setText(e.target.value)} />
  ) : (
    <input {...common} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
  )
}

/** Filled and empty pips; clicking pip i sets the value to i+1 (or back to i if it was already i+1). */
export function Pips(props: { value: number; max: number; onSet?: (n: number) => void; className?: string; testId?: string; label?: string }): JSX.Element {
  const pips = []
  for (let i = 0; i < props.max; i++) {
    const on = i < props.value
    pips.push(
      <button
        key={i}
        className={`pip ${on ? 'on' : ''}`}
        disabled={!props.onSet}
        aria-label={`${props.label ?? ''} ${i + 1}`}
        onClick={() => props.onSet?.(props.value === i + 1 ? i : i + 1)}
      />
    )
  }
  return (
    <span className={`pips ${props.className ?? ''}`} data-testid={props.testId} data-value={props.value}>
      {pips}
    </span>
  )
}

/** A small modal box. With `free`, see FreeDialog: no cover, so the rest of the app (the GM console) stays usable. */
export function Dialog(props: { title: string; onClose: () => void; children: React.ReactNode; testId?: string; wide?: boolean; free?: boolean }): JSX.Element {
  if (props.free) return <FreeDialog {...props} />
  return <ModalDialog {...props} />
}

function ModalDialog(props: { title: string; onClose: () => void; children: React.ReactNode; testId?: string; wide?: boolean }): JSX.Element {
  // One listener for as long as it is open: swapped on each render, it could miss an Escape pressed as the app redraws.
  const close = useRef(props.onClose)
  useEffect(() => {
    close.current = props.onClose
  })
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className={`dialog ${props.wide ? 'wide' : ''}`} role="dialog" aria-label={props.title} data-testid={props.testId}>
        <div className="dialog-head">
          <span>{props.title}</span>
          <button className="icon" onClick={props.onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="dialog-body">{props.children}</div>
      </div>
    </div>
  )
}

const FREE_MARGIN = 8

/**
 * A window that floats over the app without a dark cover (the level-up wizard): the player can still type to the GM in the
 * console while it is open. It opens over the area left of the console, moves by its title bar, and closes only
 * with its own buttons, or Escape while they are working inside it (never while they type to the GM).
 */
function FreeDialog(props: { title: string; onClose: () => void; children: React.ReactNode; testId?: string; wide?: boolean }): JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const { onClose } = props

  const clamp = (x: number, y: number): { x: number; y: number } => {
    const el = box.current
    const w = el?.offsetWidth ?? 400
    const h = el?.offsetHeight ?? 48
    return {
      // It may be pushed aside, but part of its title bar stays on screen, so it can always be grabbed again.
      x: Math.round(Math.min(Math.max(FREE_MARGIN, x), window.innerWidth - Math.min(w, 160) - FREE_MARGIN)),
      // Its bottom (the Next button) never leaves the screen; the stylesheet keeps it shorter than the window.
      y: Math.round(Math.max(FREE_MARGIN, Math.min(y, window.innerHeight - h - FREE_MARGIN)))
    }
  }

  // First place: centred over the part of the window left of the GM console, near the top.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const consoleLeft = document.querySelector('.console-pane')?.getBoundingClientRect().left ?? window.innerWidth
    const room = consoleLeft > el.offsetWidth + 2 * FREE_MARGIN ? consoleLeft : window.innerWidth
    setPos(clamp((room - el.offsetWidth) / 2, Math.max(48, (window.innerHeight - el.offsetHeight) / 4)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep it on screen when its content grows (a wizard step with more on it) or the app's window shrinks.
  useEffect(() => {
    const el = box.current
    const fit = (): void => setPos((p) => (p ? clamp(p.x, p.y) : p))
    window.addEventListener('resize', fit)
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null
    if (el) ro?.observe(el)
    return () => {
      window.removeEventListener('resize', fit)
      ro?.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Escape closes it only when the keyboard is inside it: Escape typed in the console belongs to the GM.
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      const el = box.current
      if (el && document.activeElement && el.contains(document.activeElement)) onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const onHeadDown = (e: ReactMouseEvent): void => {
    if (e.button !== 0 || !pos) return
    if ((e.target as HTMLElement).closest('button, input, select')) return
    e.preventDefault()
    const dx = e.clientX - pos.x
    const dy = e.clientY - pos.y
    document.body.classList.add('panel-moving')
    const move = (ev: MouseEvent): void => setPos(clamp(ev.clientX - dx, ev.clientY - dy))
    const up = (): void => {
      document.body.classList.remove('panel-moving')
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  return createPortal(
    <div
      ref={box}
      className={`dialog free ${props.wide ? 'wide' : ''}`}
      role="dialog"
      aria-label={props.title}
      data-testid={props.testId}
      data-free="true"
      tabIndex={-1}
      style={pos ? { left: pos.x, top: pos.y } : { left: 0, top: 0, visibility: 'hidden' }}
    >
      <div className="dialog-head drag-handle" onMouseDown={onHeadDown} title="Drag to move" data-testid={props.testId ? `${props.testId}-head` : undefined}>
        <span>{props.title}</span>
        <button className="icon" onClick={props.onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="dialog-body">{props.children}</div>
    </div>,
    document.body
  )
}
