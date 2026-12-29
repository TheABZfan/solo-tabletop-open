/**
 * Makes the other themes out of the one the CSS files are written in (brass and parchment).
 *
 * Nobody has to write a colour seven times: every fixed colour in src/renderer/src/*.css is sorted by what it does (wood,
 * paper, ink, gold trim, red headings, borders) from its hue, the property and the selector, and replaced by a variable
 * that holds its own value in the usual theme and a recoloured one in each other theme. The rules themselves stay as
 * written, so which rule wins never changes. Greens, blues and violets keep their meaning (health, conditions, magic).
 *
 * New CSS is themed by itself. To keep a colour the same in every theme, put a comment saying "same in every theme" on the line
 * above the rule. What this can't work out (fonts, a few touches) is in src/renderer/src/themes.css, which it leaves alone.
 */
import { basename } from 'node:path'
import { createHash } from 'node:crypto'
// Vite's own CSS parser (it comes with it).
import postcss, { type Declaration, type Rule } from 'postcss'
import type { ThemeId } from '../src/shared/themes'

interface Mix {
  /** A light frame too. */
  light?: boolean
  surf: { h: number; c: number; lm: number; la?: number }
  page: { dark: boolean; h: number; l?: number; c?: number; th?: number; tc?: number; cm?: number; ca?: number; edge?: number; dl?: number; ih?: number; ic?: number }
  gold: { h: number; c: number; cm: number; lm?: number; tl?: number }
  red: { h: number; cm: number; lm?: number; tl?: number; tc?: number }
  text: { h: number; c: number }
  line: { h: number; c: number }
}

const MIXES: Record<Exclude<ThemeId, 'brass'>, Mix> = {
  candle: {
    surf: { h: 62, c: 0.045, lm: 0.92 },
    page: { dark: true, l: 0.245, c: 0.022, h: 62, th: 80, tc: 0.035 },
    gold: { h: 78, c: 0.11, cm: 1 },
    red: { h: 38, cm: 0.95, tl: 0.76, tc: 0.115 },
    text: { h: 80, c: 0.03 },
    line: { h: 72, c: 0.05 }
  },
  frost: {
    surf: { h: 250, c: 0.05, lm: 1.02, la: 0.03 },
    page: { dark: false, cm: 0.16, ca: 0.004, edge: 0.8, h: 240, dl: 0.012, ih: 258, ic: 0.035 },
    gold: { h: 235, cm: 0.38, c: 0.05, lm: 1.08 },
    red: { h: 255, cm: 0.85 },
    text: { h: 235, c: 0.012 },
    line: { h: 240, c: 0.035 }
  },
  green: {
    surf: { h: 155, c: 0.05, lm: 0.98, la: 0.01 },
    page: { dark: false, cm: 0.75, h: 105, dl: 0.015, ih: 150, ic: 0.035 },
    gold: { h: 82, cm: 0.95, c: 0.1 },
    red: { h: 150, cm: 0.62, lm: 0.98 },
    text: { h: 110, c: 0.025 },
    line: { h: 110, c: 0.05 }
  },
  crypt: {
    surf: { h: 20, c: 0.008, lm: 0.78 },
    page: { dark: true, l: 0.205, c: 0.006, h: 20, th: 70, tc: 0.012 },
    gold: { h: 75, cm: 0.28, c: 0.03, lm: 1.02 },
    red: { h: 22, cm: 1.15, tl: 0.68, tc: 0.17 },
    text: { h: 75, c: 0.014 },
    line: { h: 25, c: 0.02 }
  },
  astral: {
    surf: { h: 285, c: 0.075, lm: 1, la: 0.01 },
    page: { dark: true, l: 0.265, c: 0.05, h: 285, th: 290, tc: 0.02 },
    gold: { h: 88, cm: 0.85, c: 0.095, lm: 1.03 },
    red: { h: 315, cm: 0.85, tl: 0.8, tc: 0.1 },
    text: { h: 290, c: 0.02 },
    line: { h: 290, c: 0.07 }
  },
  day: {
    light: true,
    surf: { h: 220, c: 0.006, lm: 1 },
    page: { dark: false, cm: 0.05, ca: 0.001, h: 220, dl: 0.06, edge: 0.12, ih: 240, ic: 0.012 },
    gold: { h: 205, cm: 0.6, c: 0.075, tl: 0.42, lm: 0.72 },
    red: { h: 205, cm: 0.6 },
    text: { h: 220, c: 0.005 },
    line: { h: 220, c: 0.01 }
  }
}

type Lch = [number, number, number, number]

/** sRGB (0-255) to OKLCH, where lightness, strength and hue can be changed one at a time. */
function toLch(r8: number, g8: number, b8: number): [number, number, number] {
  const [r, g, b] = [r8, g8, b8].map((v8) => {
    const v = v8 / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360]
}

const write = ([l, c, h, a]: Lch): string => `oklch(${l.toFixed(4)} ${c.toFixed(4)} ${h.toFixed(1)}${a < 1 ? ` / ${+a.toFixed(3)}` : ''})`
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** Selectors of things that lie on, or are, a page of paper. */
const PAGE =
  /hp-|head-box|ability|roll-card|place-|quest|image|chip|notes-|dialog|narration|sheet|npc|card|letter|handout|md|log|cal|lore|rules|explain|safety|album|loot|shop|sound-(pop|row|check|playing|folder)|music-|pron|tired|inv-|narr|level|dt-|stronghold|who-|look-|campaign-|update-/
/** Strips of the dark frame across the top of a page. */
const FRAME = /cal-(head|date|nav|page-title|settings)|almanac/
/** In the light theme, these stay filled with the strong colour and keep light text. */
const FILLED = /primary|roll-btn|badge|turn-waiting|\.active.*tab|act-end/
/** Another surface filled with a strong colour: its text stays light. */
const STRONG_BACK = /oxblood|accent|#(7d2a1a|9a3a24|a07a2e|8|6e|2f|1f|3)/

/** One colour in one theme, or null where it stays as it is. */
function recolour(t: Mix, l: number, c: number, h: number, a: number, prop: string, sel: string, onStrong: boolean): Lch | null {
  const isText = prop === 'color' || prop === 'caret-color' || /^--(text|ink|muted|warn-text|ok|oxblood)$/.test(prop)
  const isBack = /^background/.test(prop) || /^--(bg|panel|panel-2|parchment|warn-bg|paper|page)$/.test(prop)
  const isEdge = /^(border|outline|box-shadow)/.test(prop) || /^--(border|brass-dark)$/.test(prop)
  const page = PAGE.test(sel) && !FRAME.test(sel)
  const dark = t.page.dark
  const warm = c < 0.012 || (h > 12 && h < 112)
  const gold = c > 0.075 && h > 62 && h < 112 && l > 0.4 && l < 0.9
  const red = c > 0.075 && (h < 62 || h > 340) && l < 0.75
  if (a === 0) return null
  if (!warm && !red) {
    // Greens, blues and violets mean something. Only their lightness turns, on a dark page.
    if (dark && isText && l < 0.62 && page) return [clamp(1.12 - l, 0.72, 0.88), c * 0.9, h, a]
    if (dark && isBack && l > 0.72) return [0.32, Math.min(c * 1.2, 0.06), h, a]
    return null
  }
  if (dark && page && isEdge && !red && l > 0.5 && !/quick|chip/.test(sel)) return [0.46, t.line.c * 0.9, t.line.h, /shadow/.test(prop) ? a * 0.25 : a]
  if (prop === '--parchment' && l < 0.8) return dark ? [0.5, t.page.c! * 1.4, t.page.h, a * 0.55] : [l, c * t.page.cm!, t.page.h, a * (t.page.edge ?? 1)]
  // The trim is used for letters on the frame too, so on a light frame it is as dark as they are.
  if (t.light && prop === '--accent' && gold) return [t.gold.tl!, t.gold.c, t.gold.h, a]
  if (t.light) {
    const filled = FILLED.test(sel)
    if (l >= 0.66 && !page && isText && !filled && !onStrong) {
      if (gold) return [t.gold.tl!, t.gold.c, t.gold.h, a]
      return [l > 0.8 ? 0.29 : 0.47, 0.012, t.surf.h, a]
    }
    if (l < 0.45 && !isText && !red && !(a < 1 && l < 0.12) && !filled) return [clamp(0.985 - l * 0.28 + (/button/.test(sel) ? 0.045 : 0), 0.8, 0.995), 0.006, t.surf.h, a]
    if (a < 1 && l < 0.12) return [0.3, 0.01, t.surf.h, a * 0.22]
    if (isEdge && l >= 0.45 && !red && !filled) return [0.8, 0.012, t.surf.h, a]
  }
  if (red) {
    if (!isText) return [l * (t.red.lm ?? 1), c * t.red.cm, t.red.h, a]
    if (dark && l < 0.6) return [t.red.tl!, t.red.tc!, t.red.h, a]
    return [l, c * t.red.cm, l > 0.62 ? h : t.red.h, a]
  }
  if (gold) {
    if (isText && l < 0.62 && dark) return [0.8, t.gold.c, t.gold.h, a]
    return [clamp(l * (t.gold.lm ?? 1), 0, 0.95), c * t.gold.cm, t.gold.h, a]
  }
  if (l >= 0.72) {
    // Cream: letters on the frame, or paper.
    if (isText) return [clamp(l, 0, 0.985), t.text.c, t.text.h, a]
    if (isBack || (/shadow/.test(prop) && a < 0.7 && page && l > 0.9)) {
      if (!dark) return [clamp(l + (t.page.dl ?? 0), 0, 0.995), c * t.page.cm! + (t.page.ca ?? 0), t.page.h, a]
      if (a < 0.95) return [0.9, 0.02, t.page.h, a * (l > 0.9 ? 0.075 : 0.12)]
      return [t.page.l! + (l - 0.88) * 0.55, t.page.c!, t.page.h, a]
    }
    return [l, c * 0.8, t.gold.h, a]
  }
  if (l < 0.45) {
    // Dark brown: ink when it is text; wood, leather or a shade otherwise.
    if (isText) return dark ? [clamp(1.08 - l * 0.75, 0.78, 0.92), t.page.tc!, t.page.th!, a] : [l * 0.95, t.page.ic!, t.page.ih!, a]
    if (a < 1 && l < 0.12) return null
    if (dark && page && a < 0.6 && isBack) return [0.75, 0.04, t.page.h, a * 0.5]
    return [clamp(l * t.surf.lm + (t.surf.la ?? 0), 0, 0.6), t.surf.c * (0.5 + l), t.surf.h, a]
  }
  // In between: borders and quiet text.
  if (isText) return dark && page ? [0.74, 0.035, t.page.h, a] : [l, Math.min(c, 0.05), page ? (t.page.ih ?? t.page.h) : t.surf.h, a]
  if (dark && isBack && page) return a < 1 ? [0.7, 0.03, t.page.h, a * 0.5] : [0.34, 0.03, t.page.h, a]
  return [dark && page ? l * 0.72 : l, t.line.c, t.line.h, a]
}

const COLOUR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g
/** "#abc", "#aabbccdd" or "rgb(1, 2, 3)" / "rgba(1, 2, 3, 0.4)" as numbers. */
function parse(colour: string): [number, number, number, number] {
  if (colour[0] === '#') {
    let x = colour.slice(1)
    if (x.length < 5) x = [...x].map((d) => d + d).join('')
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16))
    return [r, g, b, x.length === 8 ? parseInt(x.slice(6), 16) / 255 : 1]
  }
  const n = colour.match(/[\d.]+%?/g)!.map((v) => (v.endsWith('%') ? parseFloat(v) / 100 : Number(v)))
  return [n[0], n[1], n[2], n[3] ?? 1]
}

/** A filling whose colour means something and stays dark: green, blue, violet. */
const coolAndDark = (value: string): boolean =>
  (value.match(COLOUR) ?? []).some((x) => {
    const [r, g, b, a] = parse(x)
    const [l, c, h] = toLch(r, g, b)
    return a > 0.5 && l < 0.6 && c >= 0.03 && h >= 112 && h <= 340
  })

const OTHERS = Object.keys(MIXES) as (keyof typeof MIXES)[]

/** The terminal's own rules, a creature's own colour, the drawn country, and letters the GM hands out: the same in every theme. */
const ALWAYS_SAME = /xterm|region-map|\.face-letters|\.paper\b/

export function themeCss(css: string): string {
  const root = postcss.parse(css)
  const vars = new Map<string, { usual: string; themed: (string | null)[] }>()
  root.walkDecls((d: Declaration) => {
    const rule = d.parent as Rule
    const sel = rule.selector ?? ''
    const above = rule.prev?.()
    if (ALWAYS_SAME.test(sel) || (above?.type === 'comment' && /same in every theme/i.test(above.text))) return
    // Red as a filling stays dark enough for light letters where red letters turn light.
    if (/^background/.test(d.prop)) d.value = d.value.replace(/var\(--oxblood\)/g, 'var(--oxblood-fill)')
    if (/url\(/.test(d.value)) return
    const onStrong = (rule.nodes ?? []).some((n) => n.type === 'decl' && /^background/.test(n.prop) && (STRONG_BACK.test(n.value) || coolAndDark(n.value)))
    d.value = d.value.replace(COLOUR, (usual) => {
      const [r, g, b, a] = parse(usual)
      const lch = toLch(r, g, b)
      const themed = OTHERS.map((id) => {
        const o = recolour(MIXES[id], ...lch, a, d.prop, sel, onStrong)
        return o && write(o)
      })
      if (themed.every((v) => v === null)) return usual
      const name = `--t-${createHash('sha1').update(`${usual}|${themed.join('|')}`).digest('hex').slice(0, 8)}`
      vars.set(name, { usual, themed })
      return `var(${name})`
    })
  })
  if (vars.size === 0) return root.toString()
  const block = (sel: string, pick: (v: { usual: string; themed: (string | null)[] }) => string | null): string =>
    `${sel}{${[...vars].map(([n, v]) => (pick(v) === null ? '' : `${n}:${pick(v)};`)).join('')}}`
  return [root.toString(), block(':root', (v) => v.usual), ...OTHERS.map((id, i) => block(`:root[data-theme='${id}']`, (v) => v.themed[i]))].join('\n')
}

/** For Vite: themes the app's own stylesheets on their way in. */
export function themesPlugin(): { name: string; enforce: 'pre'; transform(code: string, id: string): { code: string; map: null } | null } {
  return {
    name: 'solo-tabletop-themes',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0]
      if (!file.endsWith('.css') || !/[\\/]src[\\/]renderer[\\/]src[\\/]/.test(file) || basename(file) === 'themes.css') return null
      return { code: themeCss(code), map: null }
    }
  }
}
