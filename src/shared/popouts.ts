/**
 * Pop-out tabs: any tab but the Table can be dragged out of the main window into a window of its own, to sit on
 * another monitor. The player docks it again with its Dock button, the Dock all button, or by dragging it back onto the
 * main window's tab bar. Which tabs are out, and where, is remembered on this PC.
 */

export const POPOUT_VIEWS = ['maps', 'sheets', 'journal', 'npcs', 'log', 'calendar', 'lore', 'rules'] as const
export type PopoutView = (typeof POPOUT_VIEWS)[number]

export const POPOUT_LABELS: Record<PopoutView, string> = {
  maps: 'Maps',
  sheets: 'Sheets',
  journal: 'Journal',
  npcs: 'NPCs',
  log: 'Log',
  calendar: 'Calendar',
  lore: 'Lore',
  rules: 'Rules'
}

export function isPopoutView(v: unknown): v is PopoutView {
  return typeof v === 'string' && (POPOUT_VIEWS as readonly string[]).includes(v)
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/** Kept in the app's settings file: the tabs that are out, and the last place of each pop-out window. */
export interface PopoutSettings {
  open: PopoutView[]
  bounds: Partial<Record<PopoutView, Rect>>
}

/** What the windows are told: which tabs are out, and whether a pop-out is being dragged over the tab bar. */
export interface PopoutsState {
  open: PopoutView[]
  /** A pop-out window is over the main window's tab bar: letting go there docks it. */
  hover: PopoutView | null
}

/** Open another tab (and the page in it) wherever that tab is: the main window or its own window. */
export interface PopoutNav {
  view: PopoutView | 'map'
  /** The sheet, NPC card, journal page or lore page to show. */
  id?: string
}

/** A pop-out asks the main window to aim an attack (pick a target on the map) or pick an option. */
export type PopoutAsk = { kind: 'aim'; label: string } | { kind: 'choice'; label: string; options: string[]; prompt?: string }

/** A message from the main window to a pop-out: a sheet the GM just changed (highlighted for a moment). */
export type PopoutMessage = { type: 'flash'; sheetId: string; keys: string[]; text: string; ms: number }

export const POPOUT_MIN = { width: 420, height: 320 }
export const POPOUT_DEFAULT = { width: 900, height: 820 }

const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

export function cleanRect(v: unknown): Rect | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  if (!num(r.x) || !num(r.y) || !num(r.width) || !num(r.height)) return null
  if (r.width < POPOUT_MIN.width || r.height < POPOUT_MIN.height || r.width > 20000 || r.height > 20000) return null
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }
}

/** The settings as read from disk, with anything odd dropped. */
export function cleanPopoutSettings(v: unknown): PopoutSettings {
  const out: PopoutSettings = { open: [], bounds: {} }
  if (!v || typeof v !== 'object') return out
  const s = v as Record<string, unknown>
  if (Array.isArray(s.open)) for (const x of s.open) if (isPopoutView(x) && !out.open.includes(x)) out.open.push(x)
  if (s.bounds && typeof s.bounds === 'object') {
    for (const [k, r] of Object.entries(s.bounds as Record<string, unknown>)) {
      const c = cleanRect(r)
      if (isPopoutView(k) && c) out.bounds[k] = c
    }
  }
  return out
}

export function inside(p: Point, r: Rect): boolean {
  return p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height
}

/**
 * A window is usable on these screens when a good part of its title strip is on one of them (so the player can grab it).
 * A window left on a monitor that is unplugged now is not.
 */
export function onScreen(r: Rect, workAreas: Rect[]): boolean {
  return workAreas.some((a) => {
    const left = Math.max(r.x, a.x)
    const right = Math.min(r.x + r.width, a.x + a.width)
    const titleY = r.y + 15
    return right - left >= 120 && titleY >= a.y && titleY < a.y + a.height
  })
}

/** Where a tab dragged out to this point opens: its title strip under the pointer, kept inside that screen. */
export function placeAt(p: Point, size: { width: number; height: number }, workAreas: Rect[]): Rect {
  const area = workAreas.find((a) => inside(p, a)) ?? workAreas[0] ?? { x: 0, y: 0, width: 1920, height: 1080 }
  const width = Math.min(size.width, area.width)
  const height = Math.min(size.height, area.height)
  const x = Math.min(Math.max(p.x - Math.round(width / 2), area.x), area.x + area.width - width)
  const y = Math.min(Math.max(p.y - 15, area.y), area.y + area.height - height)
  return { x, y, width, height }
}

/** The tab bar's place on screen: its place in the window (CSS pixels) moved by where the window's page sits. */
export function stripOnScreen(strip: Rect, content: Rect, zoom = 1): Rect {
  return { x: content.x + strip.x * zoom, y: content.y + strip.y * zoom, width: strip.width * zoom, height: strip.height * zoom }
}

/** The tab bar with a little room around it, so a pop-out dropped roughly on it still docks. */
export function dockZone(strip: Rect): Rect {
  const padX = 20
  const padY = 24
  return { x: strip.x - padX, y: strip.y - padY, width: strip.width + padX * 2, height: strip.height + padY * 2 }
}
