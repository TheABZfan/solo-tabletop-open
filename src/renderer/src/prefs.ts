import { useEffect, useState } from 'react'
import { cleanThemes, pickTheme, themeIdOf, THEMES, THEME_IDS, type Theme, type ThemeId, type ThemePrefs } from '../../shared/themes'

/** The player's own choices for this PC (the Settings window). The GM pace, effects and 3D dice have their own older keys. */
export interface Prefs extends ThemePrefs {
  /** Everything in the window, as a percentage. */
  zoom: 90 | 100 | 115 | 130
  /** The GM's narration, in pixels. */
  narration: 14 | 16 | 19 | 22
  /** The GM and Player consoles, in pixels. */
  console: number
  /** When the GM has finished and the player isn't looking at the app. */
  chime: boolean
  flash: boolean
  /** Rain, snow, fires and lamps move in the pictures of places. */
  moving: boolean
  /** Battlemaps with raised walls, roofs, light and weather; off: the flat map as it was before. */
  raised: boolean
}

export const ZOOMS = [
  [90, 'Small'],
  [100, 'Normal'],
  [115, 'Large'],
  [130, 'Larger']
] as const
export const NARRATION_SIZES = [
  [14, 'Small'],
  [16, 'Normal'],
  [19, 'Large'],
  [22, 'Larger']
] as const
export const CONSOLE_MIN = 10
export const CONSOLE_MAX = 26

const KEY = 'prefs'
const USUAL: Prefs = { zoom: 100, narration: 16, console: 14, chime: true, flash: true, moving: true, raised: true, ...cleanThemes({}) }

/** Only known values: an odd or damaged setting falls back to the usual one. */
export function cleanPrefs(raw: unknown): Prefs {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const one = <T,>(list: readonly (readonly [T, string])[], v: unknown, usual: T): T => (list.some(([x]) => x === v) ? (v as T) : usual)
  return {
    zoom: one(ZOOMS, p.zoom, USUAL.zoom),
    narration: one(NARRATION_SIZES, p.narration, USUAL.narration),
    console: typeof p.console === 'number' && Number.isFinite(p.console) ? Math.min(CONSOLE_MAX, Math.max(CONSOLE_MIN, Math.round(p.console))) : USUAL.console,
    chime: p.chime !== false,
    flash: p.flash !== false,
    moving: p.moving !== false,
    raised: p.raised !== false,
    ...cleanThemes(p)
  }
}

function load(): Prefs {
  try {
    return cleanPrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return USUAL
  }
}

let now: Prefs | null = null
const watchers = new Set<(p: Prefs) => void>()

export const prefs = (): Prefs => (now ??= load())

// ---- the look

let campaign = ''

/** The theme on screen now. */
export const theme = (): Theme => THEMES[themeIdOf(prefs(), campaign, new Date())]

export const showTheme = (id: ThemeId): void => setPrefs(pickTheme(prefs(), campaign, id, new Date()))

/** T: the next theme round. */
export function nextTheme(): Theme {
  showTheme(THEME_IDS[(THEME_IDS.indexOf(theme().id) + 1) % THEME_IDS.length])
  return theme()
}

/** This campaign keeps a theme of its own (the one it has now), or follows the rest again. */
export function ownTheme(own: boolean): void {
  const { [campaign]: had, ...rest } = prefs().campaignThemes
  setPrefs({ campaignThemes: own ? { ...rest, [campaign]: had ?? prefs().theme } : rest })
}

/** Each window says which campaign it shows. */
export function setThemeCampaign(dir: string): void {
  if (dir === campaign) return
  campaign = dir
  paint()
  watchers.forEach((w) => w(prefs()))
}
export const themeCampaign = (): string => campaign

function paint(): void {
  const root = document.documentElement
  root.dataset.theme = theme().id
  root.dataset.letters = prefs().plainLetters ? 'plain' : 'storybook'
  root.style.setProperty('--console-bg', theme().console.background)
  root.style.setProperty('--player-bg', theme().player.background)
}

function apply(p: Prefs): void {
  now = p
  window.tabletop.zoom(p.zoom / 100)
  document.documentElement.style.setProperty('--narration-size', `${p.narration}px`)
  paint()
  watchers.forEach((w) => w(p))
}

export function setPrefs(change: Partial<Prefs>): void {
  const next = cleanPrefs({ ...prefs(), ...change })
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage unavailable; it lasts until the app closes
  }
  apply(next)
}

/** Call once per window: applies the sizes, and follows changes made in another window (a popped-out tab). */
export function startPrefs(): void {
  apply(load())
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) apply(load())
  })
  // Sunset and sunrise.
  setInterval(() => {
    if (document.documentElement.dataset.theme !== theme().id) apply(prefs())
  }, 30_000)
}

export function usePrefs(): Prefs {
  const [p, setP] = useState(prefs)
  useEffect(() => {
    watchers.add(setP)
    setP(prefs())
    return () => void watchers.delete(setP)
  }, [])
  return p
}

/** The theme on screen, kept up to date. */
export function useTheme(): Theme {
  const [t, setT] = useState(theme)
  useEffect(() => {
    const w = (): void => setT(theme())
    watchers.add(w)
    w()
    return () => void watchers.delete(w)
  }, [])
  return t
}
