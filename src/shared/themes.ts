/**
 * The looks the player can swap between (Settings > Look, or T). The first is the usual one: its colours are the ones written
 * in the CSS files. scripts/themeCss.ts recolours those files for the others when the app is built, from the `mix` here;
 * lettering and small touches are in src/renderer/src/themes.css.
 */
export const THEME_IDS = ['brass', 'candle', 'frost', 'green', 'crypt', 'astral', 'day'] as const
export type ThemeId = (typeof THEME_IDS)[number]

export interface Theme {
  id: ThemeId
  name: string
  about: string
  /** Pages (sheets, journal) are dark too: offered for the evening. */
  darkPages: boolean
  /** The little picture in Settings: frame, page, trim, headings. */
  swatch: [string, string, string, string]
  /** The GM's console, and the AI player's. */
  console: { background: string; foreground: string; cursor: string; selectionBackground: string }
  player: { background: string; foreground: string; cursor: string; selectionBackground: string }
  /** The player's 3D dice. The GM's stay red in every theme. */
  die: { body: string; ink: string }
}

export const THEMES: Record<ThemeId, Theme> = {
  brass: {
    id: 'brass',
    name: 'Brass and parchment',
    about: 'Dark wood, leather and warm paper.',
    darkPages: false,
    swatch: ['#2b1d11', '#ead9b3', '#d9ae4a', '#7d2a1a'],
    console: { background: '#120d08', foreground: '#eadfc8', cursor: '#d4a73c', selectionBackground: '#4a3820' },
    player: { background: '#0f1110', foreground: '#e3e6d8', cursor: '#8fb36a', selectionBackground: '#2f4026' },
    die: { body: '#c9a227', ink: '#1a1405' }
  },
  candle: {
    id: 'candle',
    name: 'Candlelight',
    about: 'The same wood and brass with dark pages, easy on the eyes at night.',
    darkPages: true,
    swatch: ['#24180c', '#33271c', '#e2a94a', '#eda083'],
    console: { background: '#15100a', foreground: '#eadfc8', cursor: '#e2a94a', selectionBackground: '#4a3820' },
    player: { background: '#11120d', foreground: '#e3e6d8', cursor: '#8fb36a', selectionBackground: '#2f4026' },
    die: { body: '#d99a3a', ink: '#1d1205' }
  },
  frost: {
    id: 'frost',
    name: 'Winter Court',
    about: 'Deep blue and silver, with pale, cold paper.',
    darkPages: false,
    swatch: ['#1d2b3b', '#e6eaef', '#a9c4da', '#2d4a7c'],
    console: { background: '#0e151f', foreground: '#dfe7ef', cursor: '#a9c4da', selectionBackground: '#2b4260' },
    player: { background: '#0c1619', foreground: '#dfeae8', cursor: '#86b9ae', selectionBackground: '#21454a' },
    die: { body: '#b5cbdc', ink: '#14202e' }
  },
  green: {
    id: 'green',
    name: 'Greenwood',
    about: 'Forest green and old gold, with paper the colour of birch.',
    darkPages: false,
    swatch: ['#12291d', '#ece7cb', '#d3ab50', '#2c5a3e'],
    console: { background: '#0b1710', foreground: '#e4e6d3', cursor: '#d3ab50', selectionBackground: '#28482f' },
    player: { background: '#0f1512', foreground: '#dfe6da', cursor: '#8fb36a', selectionBackground: '#2f4026' },
    die: { body: '#3f7a4f', ink: '#f4efd8' }
  },
  crypt: {
    id: 'crypt',
    name: 'Crypt',
    about: 'Black stone, old bone and blood red.',
    darkPages: true,
    swatch: ['#100e0e', '#241f1e', '#cbbfae', '#e0555a'],
    console: { background: '#0c0b0b', foreground: '#ddd6cd', cursor: '#e0555a', selectionBackground: '#4a2325' },
    player: { background: '#0b0d0c', foreground: '#d6d9d2', cursor: '#8fa878', selectionBackground: '#2b3827' },
    die: { body: '#d8cdbb', ink: '#5a1015' }
  },
  astral: {
    id: 'astral',
    name: 'Astral',
    about: 'Night violet and starlight, with dark pages.',
    darkPages: true,
    swatch: ['#1f1c48', '#2c2a5e', '#ddbf6d', '#cf9be0'],
    console: { background: '#100f24', foreground: '#e4e1f3', cursor: '#ddbf6d', selectionBackground: '#3a3674' },
    player: { background: '#0e1420', foreground: '#dde5ee', cursor: '#86b9ae', selectionBackground: '#27425a' },
    die: { body: '#6a4fb0', ink: '#fff3cf' }
  },
  day: {
    id: 'day',
    name: 'Daylight',
    about: 'Light, plain and clear, for a bright room.',
    darkPages: false,
    swatch: ['#dfe5e7', '#ffffff', '#2a7f8a', '#1a6470'],
    console: { background: '#20262b', foreground: '#eef1f2', cursor: '#6fc3cd', selectionBackground: '#3d5560' },
    player: { background: '#1f2826', foreground: '#ecf1ee', cursor: '#8fcf9f', selectionBackground: '#3a554a' },
    die: { body: '#2a7f8a', ink: '#ffffff' }
  }
}

export const isTheme = (v: unknown): v is ThemeId => THEME_IDS.includes(v as ThemeId)

/**
 * Is it dark outside? The app doesn't know where the player lives, so this is the sun at 42 degrees north (or south, where the
 * clocks go forward the other way round): right within about half an hour for most people.
 */
export function isAfterSunset(d: Date): boolean {
  const offset = (month: number): number => -new Date(d.getFullYear(), month, 1).getTimezoneOffset()
  const [jan, jul] = [offset(0), offset(6)]
  const south = jan > jul
  const summerTime = (-d.getTimezoneOffset() - Math.min(jan, jul)) / 60
  const day = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5
  const tilt = ((-23.44 * Math.PI) / 180) * Math.cos((2 * Math.PI * (day + 10)) / 365.25) * (south ? -1 : 1)
  const half = (Math.acos(Math.min(1, Math.max(-1, -Math.tan((42 * Math.PI) / 180) * Math.tan(tilt)))) * 12) / Math.PI
  const noon = 12 + summerTime
  const hour = d.getHours() + d.getMinutes() / 60
  return hour >= noon + half || hour < noon - half
}

/** The player's choices about the look, kept with their other settings on this PC. */
export interface ThemePrefs {
  /** The theme for every campaign, and any campaign's own (by its folder). */
  theme: ThemeId
  campaignThemes: Record<string, ThemeId>
  /** From sunset to sunrise, this one instead; null: off. */
  evening: ThemeId | null
  /** Plain letters in every theme, instead of the theme's own. */
  plainLetters: boolean
}

/** Only known themes: an odd or damaged setting falls back to the usual one. */
export function cleanThemes(p: Record<string, unknown>): ThemePrefs {
  const own = p.campaignThemes && typeof p.campaignThemes === 'object' ? Object.entries(p.campaignThemes) : []
  return {
    theme: isTheme(p.theme) ? p.theme : 'brass',
    campaignThemes: Object.fromEntries(own.filter((e): e is [string, ThemeId] => isTheme(e[1]))),
    evening: isTheme(p.evening) ? p.evening : null,
    plainLetters: p.plainLetters === true
  }
}

/** Where the theme on screen comes from, so a change goes to the same place. */
export function themeSource(p: ThemePrefs, campaign: string, at: Date): 'evening' | 'campaign' | 'all' {
  if (p.evening && isAfterSunset(at)) return 'evening'
  return p.campaignThemes[campaign] ? 'campaign' : 'all'
}

export function themeIdOf(p: ThemePrefs, campaign: string, at: Date): ThemeId {
  const from = themeSource(p, campaign, at)
  return from === 'evening' ? p.evening! : from === 'campaign' ? p.campaignThemes[campaign] : p.theme
}

/** The change that puts this theme on screen now: the evening's after sunset, else this campaign's own or everybody's. */
export function pickTheme(p: ThemePrefs, campaign: string, id: ThemeId, at: Date): Partial<ThemePrefs> {
  const from = themeSource(p, campaign, at)
  if (from === 'evening') return { evening: id }
  return from === 'campaign' ? { campaignThemes: { ...p.campaignThemes, [campaign]: id } } : { theme: id }
}
