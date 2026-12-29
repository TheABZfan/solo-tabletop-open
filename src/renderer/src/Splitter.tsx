import { useRef } from 'react'

export function Splitter(props: { width: number; onChange: (w: number) => void }): JSX.Element {
  const drag = useRef<{ x: number; w: number } | null>(null)
  return (
    <div
      className="splitter"
      role="separator"
      aria-orientation="vertical"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, w: props.width }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        const max = window.innerWidth - 300
        const next = Math.min(max, Math.max(320, drag.current.w - (e.clientX - drag.current.x)))
        props.onChange(next)
      }}
      onPointerUp={() => {
        drag.current = null
      }}
    />
  )
}
