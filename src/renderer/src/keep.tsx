import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'

/**
 * Where the player was on each tab: the search they typed, the page they had open, how far they had scrolled. A tab's page is
 * taken down when they leave it, so it is kept here until the app closes (or another campaign opens).
 */
const kept = new Map<string, unknown>()

export function forgetKept(): void {
  kept.clear()
}

/** useState that remembers its value while the app is open. `name` must be the tab's own ("rules:query"). */
export function useKept<T>(name: string, first: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const [v, setV] = useState<T>(() => (kept.has(name) ? (kept.get(name) as T) : typeof first === 'function' ? (first as () => T)() : first))
  const nameRef = useRef(name)
  const set = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    setV((was) => {
      const now = typeof next === 'function' ? (next as (w: T) => T)(was) : next
      kept.set(nameRef.current, now)
      return now
    })
  }, [])
  // Another page under the same component (the next sheet): its own memory.
  useEffect(() => {
    if (nameRef.current === name) return
    nameRef.current = name
    setV(kept.has(name) ? (kept.get(name) as T) : typeof first === 'function' ? (first as () => T)() : first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name])
  return [v, set]
}

/** How long a page may take to fill in (rules and lore are fetched) before the old scroll place is given up. */
const RESTORE_MS = 2000

/** Puts the page's scroll boxes back where they were. `name` says which page (the tab, and what is open on it). */
export function KeepScroll(props: { name: string; children: ReactNode }): JSX.Element {
  const { name } = props
  const box = useRef<HTMLDivElement>(null)
  const id = (el: Element): string => {
    const same = [...(box.current?.querySelectorAll(`.${CSS.escape(el.classList[0] ?? 'x')}`) ?? [])]
    return `scroll:${name}:${el.classList[0] ?? el.tagName}:${same.indexOf(el)}`
  }
  const restoring = useRef(false)
  useEffect(() => {
    const root = box.current
    if (!root) return
    const want = [...kept.entries()].filter(([k, v]) => k.startsWith(`scroll:${name}:`) && (v as number) > 0) as [string, number][]
    if (!want.length) return
    restoring.current = true
    const until = Date.now() + RESTORE_MS
    let frame = 0
    const stop = (): void => {
      restoring.current = false
      cancelAnimationFrame(frame)
    }
    const place = (): void => {
      let missing = false
      for (const [k, top] of want) {
        const el = [...root.querySelectorAll('*')].find((x) => x.classList.length && k === id(x))
        if (el) el.scrollTop = top
        if (!el || Math.abs(el.scrollTop - top) > 2) missing = true
      }
      if (missing && Date.now() < until) frame = requestAnimationFrame(place)
      else stop()
    }
    place()
    // They scroll or click themselves: their choice wins.
    root.addEventListener('wheel', stop, { once: true, passive: true })
    root.addEventListener('pointerdown', stop, { once: true })
    return () => {
      stop()
      root.removeEventListener('wheel', stop)
      root.removeEventListener('pointerdown', stop)
    }
  }, [name])
  return (
    <div
      ref={box}
      className="keep-scroll"
      onScrollCapture={(e) => {
        if (!restoring.current) kept.set(id(e.target as Element), (e.target as Element).scrollTop)
      }}
    >
      {props.children}
    </div>
  )
}
