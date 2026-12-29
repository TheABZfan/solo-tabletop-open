import { useSyncExternalStore, type MouseEvent as ReactMouseEvent } from 'react'

/**
 * Where the player has put the Table's panels (side panels and the narration window): a panel with no x/y sits in its usual
 * place (the right-hand column, or the bottom dock); one they dragged floats where they left it. Sizes, positions and
 * locks are kept on this PC (localStorage), the same for every campaign.
 */
export interface PanelPlace {
  x?: number
  y?: number
  w?: number
  h?: number
  locked?: boolean
  z?: number
}

const KEY = 'panel-layout'
/** Every movable panel on the Table. */
export const PANEL_IDS = ['sheet', 'companions', 'rolls', 'dice', 'oracle', 'narration']
const MARGIN = 4
const MIN_W = 190
const MIN_H = 70
const DRAG_START = 4

function load(): Record<string, PanelPlace> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    return raw && typeof raw === 'object' ? (raw as Record<string, PanelPlace>) : {}
  } catch {
    return {}
  }
}

let places: Record<string, PanelPlace> = load()
let topZ = Math.max(0, ...Object.values(places).map((p) => p.z ?? 0))
const listeners = new Set<() => void>()
const NONE: PanelPlace = {}

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(places))
  } catch {
    // a full or blocked store only loses the layout
  }
}

function emit(): void {
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function getPlace(id: string): PanelPlace {
  return places[id] ?? NONE
}

export function setPlace(id: string, patch: Partial<PanelPlace>, persist = true): void {
  places = { ...places, [id]: { ...places[id], ...patch } }
  if (persist) save()
  emit()
}

export function isFloating(p: PanelPlace): boolean {
  return p.x !== undefined && p.y !== undefined
}

/** Put one panel back in its usual place (and its usual size); a lock stays. */
export function dockPanel(id: string): void {
  const p = places[id]
  if (!p) return
  setPlace(id, { x: undefined, y: undefined, w: undefined, h: undefined })
}

/** Every panel back in its usual place and size; locks stay. */
export function resetPanels(): void {
  const next: Record<string, PanelPlace> = {}
  for (const [id, p] of Object.entries(places)) if (p.locked) next[id] = { locked: true }
  places = next
  save()
  emit()
}

export function usePanelPlace(id: string): PanelPlace {
  return useSyncExternalStore(subscribe, () => getPlace(id))
}

/** Whether any panel is floating (for the "Reset panels" button). */
export function useAnyFloating(ids: string[]): boolean {
  return useSyncExternalStore(subscribe, () => ids.some((id) => isFloating(getPlace(id))))
}

/** Panels that may float anywhere in the app window, over the GM console too (the player, 2026-12-16). */
const WINDOW_WIDE = new Set(['narration'])

/** Whether a panel floats over the whole window (drawn on top of the console) instead of inside the table. */
export function floatsOverWindow(id: string): boolean {
  return WINDOW_WIDE.has(id)
}

/** The area a panel is kept inside: the table's area, or the whole window for the narration. */
function area(id?: string): DOMRect {
  if (id && WINDOW_WIDE.has(id)) return new DOMRect(0, 0, window.innerWidth, window.innerHeight)
  return document.querySelector('.stage-area')?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
}

/** Keep a box inside the table's area, or the window for the narration (as much of it as fits; its top-left corner always). */
export function clampBox(x: number, y: number, w: number, h: number, id?: string): { x: number; y: number } {
  const a = area(id)
  return {
    x: Math.round(Math.max(a.left + MARGIN, Math.min(x, a.right - w - MARGIN))),
    y: Math.round(Math.max(a.top + MARGIN, Math.min(y, a.bottom - Math.min(h, a.height / 2) - MARGIN)))
  }
}

/** The tallest a floating panel at y can be and still end inside its area. */
export function roomBelow(y: number, id?: string): number {
  return Math.max(MIN_H, area(id).bottom - y - MARGIN)
}

/** Bring a floating panel to the front. */
export function raise(id: string): void {
  const p = places[id]
  if (!p || !isFloating(p) || p.z === topZ) return
  setPlace(id, { z: ++topZ })
}

/** Set when a drag has just moved something, so the click that ends it doesn't also fold the panel. */
let dragged = false
export function justDragged(): boolean {
  return dragged
}

/**
 * Drag a panel by its title bar (mode "move") or by its corner (mode "resize"). A docked panel comes out of its
 * place the moment the mouse has moved a few pixels, keeping its size. Nothing happens while it's locked.
 */
export function beginDrag(e: ReactMouseEvent, id: string, el: HTMLElement | null, mode: 'move' | 'resize' | 'resize-left'): void {
  if (e.button !== 0 || !el) return
  const start = places[id] ?? NONE
  if (start.locked) return
  if (mode === 'move' && (e.target as HTMLElement).closest('input, select, textarea, .panel-tools, .stage-bar button, a')) return
  if (mode !== 'move') e.preventDefault()
  const sx = e.clientX
  const sy = e.clientY
  let began = false
  let base = { x: 0, y: 0, w: 0, h: 0 }
  const move = (ev: MouseEvent): void => {
    const dx = ev.clientX - sx
    const dy = ev.clientY - sy
    if (!began) {
      if (mode === 'move' && Math.abs(dx) < DRAG_START && Math.abs(dy) < DRAG_START) return
      began = true
      dragged = true
      document.body.classList.add(mode === 'move' ? 'panel-moving' : mode === 'resize' ? 'panel-resizing' : 'panel-resizing-left')
      const r = el.getBoundingClientRect()
      base = { x: r.left, y: r.top, w: r.width, h: r.height }
      const cur = places[id] ?? NONE
      // Coming out of the column: keep the width it had there; the height follows the content unless resized.
      setPlace(id, { x: base.x, y: base.y, w: cur.w ?? Math.round(r.width), z: ++topZ }, false)
    }
    if (mode === 'move') {
      const p = clampBox(base.x + dx, base.y + dy, base.w, base.h, id)
      setPlace(id, p, false)
    } else if (mode === 'resize-left') {
      // The left corner: the right edge stays put (handy for panels against the right side).
      const a = area(id)
      const right = base.x + base.w
      const x = Math.round(Math.max(a.left + MARGIN, Math.min(base.x + dx, right - MIN_W)))
      const h = Math.round(Math.max(MIN_H, Math.min(base.h + dy, a.bottom - base.y - MARGIN)))
      setPlace(id, { x, w: Math.round(right - x), h }, false)
    } else {
      const a = area(id)
      const w = Math.round(Math.max(MIN_W, Math.min(base.w + dx, a.right - base.x - MARGIN)))
      const h = Math.round(Math.max(MIN_H, Math.min(base.h + dy, a.bottom - base.y - MARGIN)))
      setPlace(id, { w, h }, false)
    }
  }
  const up = (): void => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
    document.body.classList.remove('panel-moving', 'panel-resizing', 'panel-resizing-left')
    if (began) {
      save()
      setTimeout(() => {
        dragged = false
      }, 0)
    }
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
}

/** When the window shrinks, pull floating panels back inside the table's area. */
export function keepPanelsOnScreen(): () => void {
  const fit = (): void => {
    let changed = false
    for (const [id, p] of Object.entries(places)) {
      if (!isFloating(p)) continue
      const el = document.querySelector<HTMLElement>(`[data-panel-id="${CSS.escape(id)}"]`)
      const w = el?.offsetWidth ?? p.w ?? 250
      const h = el?.offsetHeight ?? p.h ?? 100
      const c = clampBox(p.x!, p.y!, w, h, id)
      if (c.x !== p.x || c.y !== p.y) {
        places = { ...places, [id]: { ...p, ...c } }
        changed = true
      }
    }
    if (changed) emit()
  }
  window.addEventListener('resize', fit)
  const t = setTimeout(fit, 300)
  return () => {
    window.removeEventListener('resize', fit)
    clearTimeout(t)
  }
}
