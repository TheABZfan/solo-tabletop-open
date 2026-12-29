import { useCallback, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Width of the side panels column on the table (plus its margin). The dialog opens clear of it. */
const SIDE_PANELS = 270
const MARGIN = 8

/**
 * A small dialog drawn over the whole window (never under the side panels), opened over the table's own area
 * left of the side panels, and moved by dragging its title bar. Clicking outside closes it.
 */
export function FloatingDialog(props: {
  title: ReactNode
  label: string
  className?: string
  testId?: string
  onClose: () => void
  children: ReactNode
}): JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const drag = useRef<{ dx: number; dy: number } | null>(null)

  const clamp = useCallback((x: number, y: number): { x: number; y: number } => {
    const el = box.current
    const w = el?.offsetWidth ?? 300
    const h = el?.offsetHeight ?? 200
    return {
      x: Math.round(Math.min(Math.max(MARGIN, x), window.innerWidth - w - MARGIN)),
      y: Math.round(Math.min(Math.max(MARGIN, y), window.innerHeight - h - MARGIN))
    }
  }, [])

  // First place: centred over the table area left of the side panels, a third of the way down.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const area = document.querySelector('.stage-area')?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
    const right = Math.max(area.left + el.offsetWidth + 2 * MARGIN, area.right - SIDE_PANELS)
    setPos(clamp(area.left + (right - area.left - el.offsetWidth) / 2, area.top + (area.height - el.offsetHeight) / 3))
  }, [clamp])

  const onHeadDown = (e: ReactMouseEvent): void => {
    if (e.button !== 0 || !pos) return
    if ((e.target as HTMLElement).closest('button, input, select')) return
    e.preventDefault()
    drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }
    const move = (ev: MouseEvent): void => {
      const d = drag.current
      if (d) setPos(clamp(ev.clientX - d.dx, ev.clientY - d.dy))
    }
    const up = (): void => {
      drag.current = null
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
  }

  return createPortal(
    <div className="dialog-back floating" onMouseDown={props.onClose}>
      <div
        ref={box}
        className={`dialog floating ${props.className ?? ''}`}
        role="dialog"
        aria-label={props.label}
        style={pos ? { left: pos.x, top: pos.y } : { visibility: 'hidden' }}
        onMouseDown={(e) => e.stopPropagation()}
        data-testid={props.testId}
        data-x={pos?.x}
        data-y={pos?.y}
      >
        <div className="dialog-head drag-handle" onMouseDown={onHeadDown} title="Drag to move" data-testid={props.testId ? `${props.testId}-head` : undefined}>
          {props.title}
        </div>
        {props.children}
      </div>
    </div>,
    document.body
  )
}
