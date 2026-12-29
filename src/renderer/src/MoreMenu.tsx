import { useEffect, useRef, useState, type ReactNode } from 'react'

/** "More" in the top bar: what the player needs now and then. Choosing something closes it. */
export function MoreMenu(props: { children: ReactNode }): JSX.Element {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent): void => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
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
  return (
    <span className="more-menu" ref={box}>
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" data-testid="more-button">
        More ▾
      </button>
      {open && (
        <div className="more-list" role="menu" onClick={() => setOpen(false)} data-testid="more-list">
          {props.children}
        </div>
      )}
    </span>
  )
}
